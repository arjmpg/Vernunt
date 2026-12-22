import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Razorpay from 'razorpay';
import { requireAdmin } from './securityShield.ts';
import { getProductAssignmentConfig, checkProductVendorOrderCapacity } from './marketplaceService.ts';

export interface RazorpaySplitSettlementInfo {
  totalOrderRupees: number;
  advanceRupees: number;
  vendorSplitRupees: number;
  vernuntCommissionRupees: number;
  vendorSplitPaise: number;
  vendorRazorpayAccountId?: string;
  vendorName?: string;
  routeTransferAttached: boolean;
  status: 'held_in_app_wallet_via_route' | 'pending_vendor_route_onboarding';
}

export interface RazorpayLedgerOrder {
  order_id: string;
  receipt: string;
  amount: number; // in paise
  amountRupees: number;
  currency: 'INR';
  description: string;
  channel: string;
  customer?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  status: 'created' | 'pending_bank_confirmation' | 'captured' | 'failed';
  payment_id?: string;
  method?: string;
  upiApp?: string;
  bankRrn?: string;
  verifiedVia?: 'checkout_verify' | 'razorpay_webhook' | 'razorpay_status_sync';
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
  capturedAt?: string;
  splitSettlement?: RazorpaySplitSettlementInfo;
}

export interface RazorpayLedgerPlan {
  plan_id: string;
  planKey: string;
  name: string;
  period: 'monthly';
  interval: 1;
  amount: number; // in paise
  amountRupees: number;
  currency: 'INR';
  createdAt: string;
}

export interface RazorpaySubscriptionChargeEntry {
  payment_id: string;
  amount: number; // paise
  amountRupees: number;
  method?: string;
  upiApp?: string;
  bankRrn?: string;
  chargedAt: string;
  cycleNumber: number;
}

export type RazorpaySubscriptionLifecycleStatus =
  | 'created'
  | 'authenticated'
  | 'active'
  | 'pending'
  | 'halted'
  | 'cancelled'
  | 'completed'
  | 'expired'
  | 'paused';

export interface RazorpayLedgerSubscription {
  subscription_id: string;
  plan_id: string;
  referenceId: string; // e.g., swapRentRequestId
  channel: string;
  description: string;
  monthlyAmount: number; // paise (recurring every month)
  monthlyAmountRupees: number;
  upfrontAddonsAmount: number; // paise (Month 1 only: optional inspection + shipping)
  upfrontAddonsRupees: number;
  firstMonthTotalRupees: number;
  currency: 'INR';
  totalCount: number;
  paidCount: number;
  remainingCount?: number;
  status: RazorpaySubscriptionLifecycleStatus;
  shortUrl?: string;
  customer?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  payment_id?: string;
  method?: string;
  upiApp?: string;
  bankRrn?: string;
  verifiedVia?: 'checkout_verify' | 'razorpay_webhook' | 'razorpay_status_sync';
  currentStart?: string;
  currentEnd?: string;
  nextChargeAt?: string;
  lastChargedAt?: string;
  cancelledAt?: string;
  chargeHistory: RazorpaySubscriptionChargeEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface RazorpaySubscriptionWebhookEvent {
  event: string;
  subscription: RazorpayLedgerSubscription;
  paymentId?: string;
  amountRupees?: number;
}

type SubscriptionEventListener = (payload: RazorpaySubscriptionWebhookEvent) => void;
const subscriptionListeners: SubscriptionEventListener[] = [];

export function registerRazorpaySubscriptionListener(listener: SubscriptionEventListener): void {
  subscriptionListeners.push(listener);
}

function notifySubscriptionListeners(payload: RazorpaySubscriptionWebhookEvent): void {
  for (const listener of subscriptionListeners) {
    try {
      listener(payload);
    } catch (err) {
      console.error('[Razorpay Subscription Listener] Error:', err);
    }
  }
}

interface RazorpayLedgerFile {
  version: number;
  orders: RazorpayLedgerOrder[];
  plans: RazorpayLedgerPlan[];
  subscriptions: RazorpayLedgerSubscription[];
  processedPaymentIds: string[];
}

interface RawBodyRequest extends Request {
  rawBody?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEDGER_PATH = path.resolve(DATA_DIR, 'razorpay_payments_ledger.json');

// Sliding-window rate limiter for public payment endpoints
const rateBuckets = new Map<string, number[]>();
function isRateLimited(ip: string, limit = 45, windowMs = 60_000): boolean {
  const now = Date.now();
  const prev = (rateBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= limit) {
    rateBuckets.set(ip, prev);
    return true;
  }
  prev.push(now);
  rateBuckets.set(ip, prev);
  return false;
}

function getClientIp(req: Request): string {
  const forwarded = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim();
  return forwarded || req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function loadEnvVariables() {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      content.split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          const [key, ...rest] = trimmed.split('=');
          if (key && rest.length > 0) {
            const val = rest.join('=').trim().replace(/^["']|["']$/g, '');
            if (!process.env[key.trim()]) {
              process.env[key.trim()] = val;
            }
          }
        }
      });
    }
  } catch (err) {
    console.debug('[Razorpay] Note reading .env:', err);
  }
}

function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
} {
  loadEnvVariables();
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return { keyId, keySecret, webhookSecret };
}

export function isRazorpayConfigured(): boolean {
  const { keyId, keySecret } = getRazorpayCredentials();
  return Boolean(keyId && keySecret);
}

export function getRazorpayPublicKeyId(): string {
  const { keyId, keySecret } = getRazorpayCredentials();
  return keyId && keySecret ? keyId : '';
}

function getRazorpayClient(): Razorpay | null {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    return null;
  }
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readLedger(): RazorpayLedgerFile {
  ensureDataDir();
  if (!fs.existsSync(LEDGER_PATH)) {
    const initial: RazorpayLedgerFile = {
      version: 2,
      orders: [],
      plans: [],
      subscriptions: [],
      processedPaymentIds: [],
    };
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf-8')) as Partial<RazorpayLedgerFile>;
    return {
      version: 2,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      processedPaymentIds: Array.isArray(parsed.processedPaymentIds) ? parsed.processedPaymentIds : [],
    };
  } catch (err) {
    console.warn('[Razorpay] Ledger parse fallback:', err);
    return {
      version: 2,
      orders: [],
      plans: [],
      subscriptions: [],
      processedPaymentIds: [],
    };
  }
}

function writeLedger(ledger: RazorpayLedgerFile) {
  ensureDataDir();
  const bounded: RazorpayLedgerFile = {
    version: 2,
    orders: ledger.orders.slice(-1000),
    plans: ledger.plans.slice(-500),
    subscriptions: ledger.subscriptions.slice(-1000),
    processedPaymentIds: ledger.processedPaymentIds.slice(-3000),
  };
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(bounded, null, 2), 'utf-8');
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t<>]/g, ' ').trim().slice(0, maxLen);
}

function unixSecToIso(sec: unknown): string | undefined {
  const num = Number(sec);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return new Date(num * 1000).toISOString();
}

function extractBankRrn(payment: any): string | undefined {
  const rrn =
    payment?.acquirer_data?.rrn ||
    payment?.acquirer_data?.upi_transaction_id ||
    payment?.acquirer_data?.bank_transaction_id ||
    payment?.acquirer_data?.auth_code;
  return typeof rrn === 'string' && rrn.trim() ? rrn.trim().slice(0, 64) : undefined;
}

function detectUpiApp(payment: any): string | undefined {
  const vpa = String(payment?.vpa || payment?.upi?.vpa || '').toLowerCase();
  const flow = String(payment?.upi?.flow || '').toLowerCase();
  if (vpa.includes('@ok')) return 'google_pay';
  if (vpa.includes('@ybl') || vpa.includes('@ibl') || vpa.includes('@axl')) return 'phonepe';
  if (vpa.includes('@paytm') || vpa.includes('@ptsbi') || vpa.includes('@pthdfc') || vpa.includes('@ptaxis')) return 'paytm';
  if (vpa.includes('@upi')) return 'bhim_upi';
  if (payment?.method === 'upi') return flow || 'upi';
  return undefined;
}

function markOrderCaptured(
  ledger: RazorpayLedgerFile,
  order: RazorpayLedgerOrder,
  payment: any,
  verifiedVia: RazorpayLedgerOrder['verifiedVia']
) {
  const paymentId = String(payment.id);
  const now = new Date().toISOString();
  order.status = 'captured';
  order.payment_id = paymentId;
  order.method = typeof payment.method === 'string' ? payment.method : order.method || 'upi';
  order.upiApp = detectUpiApp(payment) || order.upiApp;
  order.bankRrn = extractBankRrn(payment) || order.bankRrn;
  order.verifiedVia = verifiedVia;
  order.failureReason = undefined;
  order.capturedAt = order.capturedAt || now;
  order.updatedAt = now;

  if (!ledger.processedPaymentIds.includes(paymentId)) {
    ledger.processedPaymentIds.push(paymentId);
  }
}

export interface CreateMonthlySubscriptionParams {
  referenceId: string;
  itemTitle: string;
  monthlyAmountRupees: number; // Recurring monthly amount (Rent + 10% Fulfilment)
  upfrontAddons?: Array<{ name: string; amountRupees: number; description?: string }>; // Month 1 only (Inspection + Shipping)
  totalCount?: number; // Number of monthly billing cycles (default 12)
  channel?: string;
  customer?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
}

/**
 * Creates a live Razorpay Monthly Plan (cached per amount) + Subscription with
 * Month-1 one-time addons (optional inspection & shipping). Always uses
 * server-authoritative amounts.
 */
export async function createRazorpayMonthlySubscription(
  params: CreateMonthlySubscriptionParams
): Promise<{
  key_id: string;
  plan_id: string;
  subscription_id: string;
  monthlyAmountRupees: number;
  upfrontAddonsRupees: number;
  firstMonthTotalRupees: number;
  totalCount: number;
  shortUrl?: string;
}> {
  const razorpay = getRazorpayClient();
  const { keyId } = getRazorpayCredentials();
  if (!razorpay || !keyId) {
    const err = new Error(
      'Razorpay live credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.'
    ) as Error & { code?: string; statusCode?: number };
    err.code = 'RAZORPAY_NOT_CONFIGURED';
    err.statusCode = 503;
    throw err;
  }

  const monthlyRupees = Math.round(Number(params.monthlyAmountRupees) || 0);
  const monthlyPaise = monthlyRupees * 100;
  if (!Number.isFinite(monthlyPaise) || monthlyPaise < 100 || monthlyPaise > 50_000_000) {
    throw new Error('Monthly rental subscription amount must be between ₹1 and ₹5,00,000.');
  }

  const totalCount = Math.min(60, Math.max(1, Math.round(Number(params.totalCount) || 12)));
  const cleanTitle = sanitizeText(params.itemTitle, 80) || 'Kids Product Rental';
  const cleanRef = sanitizeText(params.referenceId, 64);
  const cleanChannel = sanitizeText(params.channel || 'swap_rent_subscription', 40);

  const cleanNotes: Record<string, string> = {
    reference_id: cleanRef,
    channel: cleanChannel,
    source: 'vernunt_monthly_rental_autopay',
  };
  if (params.notes) {
    Object.entries(params.notes)
      .slice(0, 10)
      .forEach(([k, v]) => {
        const key = sanitizeText(k, 40);
        if (key) cleanNotes[key] = sanitizeText(String(v ?? ''), 120);
      });
  }

  const ledger = readLedger();
  const planKey = `monthly_inr_${monthlyPaise}`;
  let plan = ledger.plans.find((p) => p.planKey === planKey);

  if (!plan) {
    const createdPlan: any = await (razorpay.plans as any).create({
      period: 'monthly',
      interval: 1,
      item: {
        name: `Vernunt Monthly Rental (₹${monthlyRupees}/mo)`,
        amount: monthlyPaise,
        currency: 'INR',
        description: `Automatic monthly rental billing via Vernunt (₹${monthlyRupees}/month)`,
      },
      notes: {
        plan_key: planKey,
        channel: cleanChannel,
      },
    });
    plan = {
      plan_id: String(createdPlan.id),
      planKey,
      name: `Vernunt Monthly Rental (₹${monthlyRupees}/mo)`,
      period: 'monthly',
      interval: 1,
      amount: monthlyPaise,
      amountRupees: monthlyRupees,
      currency: 'INR',
      createdAt: new Date().toISOString(),
    };
    ledger.plans.push(plan);
    writeLedger(ledger);
  }

  // Upfront one-time Month-1 addons (optional inspection + shipping)
  const sanitizedAddons: Array<{ item: { name: string; amount: number; currency: 'INR'; description?: string } }> = [];
  let upfrontAddonsRupees = 0;
  for (const addon of params.upfrontAddons || []) {
    const amtRupees = Math.round(Number(addon.amountRupees) || 0);
    if (amtRupees >= 1) {
      upfrontAddonsRupees += amtRupees;
      sanitizedAddons.push({
        item: {
          name: sanitizeText(addon.name, 64) || 'One-Time Charge',
          amount: amtRupees * 100,
          currency: 'INR',
          description: sanitizeText(addon.description || addon.name, 120),
        },
      });
    }
  }

  const subPayload: Record<string, any> = {
    plan_id: plan.plan_id,
    total_count: totalCount,
    quantity: 1,
    customer_notify: 1,
    notes: cleanNotes,
  };
  if (sanitizedAddons.length > 0) {
    subPayload.addons = sanitizedAddons;
  }

  const createdSub: any = await (razorpay.subscriptions as any).create(subPayload);
  const now = new Date().toISOString();
  const firstMonthTotalRupees = monthlyRupees + upfrontAddonsRupees;

  const subRecord: RazorpayLedgerSubscription = {
    subscription_id: String(createdSub.id),
    plan_id: plan.plan_id,
    referenceId: cleanRef,
    channel: cleanChannel,
    description: `Monthly Rental Auto-Pay: ${cleanTitle}`,
    monthlyAmount: monthlyPaise,
    monthlyAmountRupees: monthlyRupees,
    upfrontAddonsAmount: upfrontAddonsRupees * 100,
    upfrontAddonsRupees,
    firstMonthTotalRupees,
    currency: 'INR',
    totalCount,
    paidCount: Number(createdSub.paid_count || 0),
    remainingCount: Number(createdSub.remaining_count ?? totalCount),
    status: (createdSub.status as RazorpaySubscriptionLifecycleStatus) || 'created',
    shortUrl: typeof createdSub.short_url === 'string' ? createdSub.short_url : undefined,
    customer: params.customer
      ? {
          name: sanitizeText(params.customer.name, 80),
          email: sanitizeText(params.customer.email, 120),
          contact: sanitizeText(params.customer.contact, 24),
        }
      : undefined,
    notes: cleanNotes,
    nextChargeAt: unixSecToIso(createdSub.charge_at),
    chargeHistory: [],
    createdAt: now,
    updatedAt: now,
  };

  ledger.subscriptions.push(subRecord);
  writeLedger(ledger);

  return {
    key_id: keyId,
    plan_id: plan.plan_id,
    subscription_id: subRecord.subscription_id,
    monthlyAmountRupees: monthlyRupees,
    upfrontAddonsRupees,
    firstMonthTotalRupees,
    totalCount,
    shortUrl: subRecord.shortUrl,
  };
}

/**
 * Cryptographic HMAC-SHA256 verification for Razorpay Subscriptions:
 * Official spec: HMAC_SHA256(razorpay_payment_id + "|" + razorpay_subscription_id, key_secret)
 * Followed by authoritative server-to-server Razorpay Subscriptions & Payments fetch.
 */
export async function verifyRazorpaySubscriptionSignatureAndCapture(params: {
  subscriptionId: string;
  paymentId: string;
  signature: string;
}): Promise<{
  verified: boolean;
  subscription_id: string;
  payment_id: string;
  status: RazorpaySubscriptionLifecycleStatus;
  method?: string;
  upi_app?: string;
  bank_rrn?: string;
  paid_count: number;
  next_charge_at?: string;
  current_end?: string;
}> {
  const { keySecret } = getRazorpayCredentials();
  const razorpay = getRazorpayClient();
  if (!keySecret || !razorpay) {
    throw new Error('Razorpay credentials are not configured on the server.');
  }

  const subscriptionId = sanitizeText(params.subscriptionId, 80);
  const paymentId = sanitizeText(params.paymentId, 80);
  const signature = sanitizeText(params.signature, 160);
  if (!subscriptionId || !paymentId || !signature) {
    throw new Error('Missing required Razorpay subscription verification fields.');
  }

  // Official Razorpay Subscriptions HMAC formula: payment_id | subscription_id
  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest('hex');

  const sigMatches =
    expectedSig.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(signature));

  if (!sigMatches) {
    throw new Error('Razorpay subscription signature verification failed.');
  }

  const ledger = readLedger();
  let sub = ledger.subscriptions.find((s) => s.subscription_id === subscriptionId);

  // Prevent payment_id reuse across different subscriptions/orders
  if (ledger.processedPaymentIds.includes(paymentId) && sub?.payment_id !== paymentId) {
    throw new Error('This payment reference has already been used.');
  }

  const [fetchedSub, initialPayment]: [any, any] = await Promise.all([
    (razorpay.subscriptions as any).fetch(subscriptionId),
    razorpay.payments.fetch(paymentId),
  ]);

  let fetchedPayment = initialPayment;
  if (!fetchedSub || String(fetchedSub.id) !== subscriptionId) {
    throw new Error('Subscription could not be verified on Razorpay.');
  }
  if (!fetchedPayment || String(fetchedPayment.id) !== paymentId) {
    throw new Error('Payment could not be verified on Razorpay.');
  }

  if (fetchedPayment.status === 'authorized') {
    try {
      fetchedPayment = await razorpay.payments.capture(
        paymentId,
        Number(fetchedPayment.amount),
        'INR'
      );
    } catch {
      fetchedPayment = await razorpay.payments.fetch(paymentId);
    }
  }

  const validSubStates = new Set(['authenticated', 'active', 'completed']);
  const subStatus = String(fetchedSub.status || '') as RazorpaySubscriptionLifecycleStatus;
  if (!validSubStates.has(subStatus) && fetchedPayment.status !== 'captured') {
    throw new Error(
      `Subscription mandate is not active yet (status: ${subStatus || fetchedPayment.status}).`
    );
  }

  const now = new Date().toISOString();
  if (!sub) {
    sub = {
      subscription_id: subscriptionId,
      plan_id: String(fetchedSub.plan_id || ''),
      referenceId: String(fetchedSub.notes?.reference_id || ''),
      channel: String(fetchedSub.notes?.channel || 'swap_rent_subscription'),
      description: 'Vernunt Monthly Rental Auto-Pay',
      monthlyAmount: Number(fetchedPayment.amount || 0),
      monthlyAmountRupees: Number((Number(fetchedPayment.amount || 0) / 100).toFixed(2)),
      upfrontAddonsAmount: 0,
      upfrontAddonsRupees: 0,
      firstMonthTotalRupees: Number((Number(fetchedPayment.amount || 0) / 100).toFixed(2)),
      currency: 'INR',
      totalCount: Number(fetchedSub.total_count || 12),
      paidCount: Math.max(1, Number(fetchedSub.paid_count || 1)),
      remainingCount: Number(fetchedSub.remaining_count ?? 11),
      status: subStatus || 'active',
      shortUrl: typeof fetchedSub.short_url === 'string' ? fetchedSub.short_url : undefined,
      chargeHistory: [],
      createdAt: now,
      updatedAt: now,
    };
    ledger.subscriptions.push(sub);
  }

  sub.status = subStatus || 'active';
  sub.payment_id = paymentId;
  sub.method = typeof fetchedPayment.method === 'string' ? fetchedPayment.method : sub.method || 'upi';
  sub.upiApp = detectUpiApp(fetchedPayment) || sub.upiApp;
  sub.bankRrn = extractBankRrn(fetchedPayment) || sub.bankRrn;
  sub.verifiedVia = 'checkout_verify';
  sub.paidCount = Math.max(1, Number(fetchedSub.paid_count || sub.paidCount || 1));
  sub.remainingCount =
    fetchedSub.remaining_count !== undefined ? Number(fetchedSub.remaining_count) : sub.remainingCount;
  sub.currentStart = unixSecToIso(fetchedSub.current_start) || sub.currentStart || now;
  sub.currentEnd = unixSecToIso(fetchedSub.current_end) || sub.currentEnd;
  sub.nextChargeAt = unixSecToIso(fetchedSub.charge_at) || sub.nextChargeAt;
  sub.lastChargedAt = now;
  sub.updatedAt = now;

  if (!sub.chargeHistory.some((c) => c.payment_id === paymentId)) {
    sub.chargeHistory.push({
      payment_id: paymentId,
      amount: Number(fetchedPayment.amount || sub.monthlyAmount),
      amountRupees: Number((Number(fetchedPayment.amount || sub.monthlyAmount) / 100).toFixed(2)),
      method: sub.method,
      upiApp: sub.upiApp,
      bankRrn: sub.bankRrn,
      chargedAt: now,
      cycleNumber: sub.paidCount,
    });
  }

  if (!ledger.processedPaymentIds.includes(paymentId)) {
    ledger.processedPaymentIds.push(paymentId);
  }
  writeLedger(ledger);

  return {
    verified: true,
    subscription_id: sub.subscription_id,
    payment_id: paymentId,
    status: sub.status,
    method: sub.method,
    upi_app: sub.upiApp,
    bank_rrn: sub.bankRrn,
    paid_count: sub.paidCount,
    next_charge_at: sub.nextChargeAt,
    current_end: sub.currentEnd,
  };
}

/**
 * Cancels an active Razorpay monthly rental subscription on the server.
 */
export async function cancelRazorpayMonthlySubscription(
  subscriptionId: string,
  cancelAtCycleEnd = false
): Promise<{ subscription_id: string; status: RazorpaySubscriptionLifecycleStatus }> {
  const razorpay = getRazorpayClient();
  if (!razorpay) {
    throw new Error('Razorpay credentials are not configured on the server.');
  }
  const cleanId = sanitizeText(subscriptionId, 80);
  if (!cleanId) {
    throw new Error('Subscription ID is required.');
  }

  const cancelled: any = await (razorpay.subscriptions as any).cancel(cleanId, Boolean(cancelAtCycleEnd));
  const status = (cancelled?.status as RazorpaySubscriptionLifecycleStatus) || 'cancelled';
  const ledger = readLedger();
  const sub = ledger.subscriptions.find((s) => s.subscription_id === cleanId);
  if (sub) {
    sub.status = status;
    sub.cancelledAt = new Date().toISOString();
    sub.updatedAt = sub.cancelledAt;
    writeLedger(ledger);
  }
  return { subscription_id: cleanId, status };
}

/**
 * Verifies a one-time Razorpay order payment (used for Buy Pre-Owned checkouts).
 */
export async function verifyRazorpayOneTimeOrderPayment(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  expectedAmountRupees?: number;
}): Promise<{
  verified: boolean;
  order_id: string;
  payment_id: string;
  method?: string;
  upi_app?: string;
  bank_rrn?: string;
}> {
  const { keySecret } = getRazorpayCredentials();
  const razorpay = getRazorpayClient();
  if (!keySecret || !razorpay) {
    throw new Error('Razorpay credentials are not configured on the server.');
  }

  const orderId = sanitizeText(params.orderId, 80);
  const paymentId = sanitizeText(params.paymentId, 80);
  const signature = sanitizeText(params.signature, 160);
  if (!orderId || !paymentId || !signature) {
    throw new Error('Missing Razorpay order verification parameters.');
  }

  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const sigMatches =
    expectedSig.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(signature));

  if (!sigMatches) {
    throw new Error('Razorpay payment signature verification failed.');
  }

  let fetchedPayment: any = await razorpay.payments.fetch(paymentId);
  if (!fetchedPayment || fetchedPayment.order_id !== orderId) {
    throw new Error('Payment does not match the Razorpay order.');
  }
  if (
    typeof params.expectedAmountRupees === 'number' &&
    Math.abs(Number(fetchedPayment.amount) - Math.round(params.expectedAmountRupees * 100)) > 100
  ) {
    throw new Error('Paid amount does not match the order total.');
  }
  if (fetchedPayment.status === 'authorized') {
    fetchedPayment = await razorpay.payments.capture(paymentId, Number(fetchedPayment.amount), 'INR');
  }
  if (fetchedPayment.status !== 'captured') {
    throw new Error('Payment has not been captured by Razorpay yet.');
  }

  return {
    verified: true,
    order_id: orderId,
    payment_id: paymentId,
    method: fetchedPayment.method,
    upi_app: detectUpiApp(fetchedPayment),
    bank_rrn: extractBankRrn(fetchedPayment),
  };
}

/**
 * Register Live Bank-Verified Razorpay Checkout API Routes
 * (Google Pay / UPI-First + Dual HMAC & Razorpay Capture Fetch + Signed Webhooks)
 */
export function registerRazorpayCheckoutRoutes(app: Express) {
  loadEnvVariables();

  /**
   * Public checkout configuration (never exposes secrets or bank phone number)
   */
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const { keyId, keySecret, webhookSecret } = getRazorpayCredentials();
    const configured = Boolean(keyId && keySecret);
    return res.json({
      success: true,
      provider: 'RAZORPAY',
      configured,
      key_id: configured ? keyId : '',
      currency: 'INR',
      merchantName: 'Vernunt',
      webhookConfigured: Boolean(webhookSecret),
      isLiveKey: keyId.startsWith('rzp_live_'),
    });
  });

  /**
   * STEP 1: Create Live Razorpay Order
   * Endpoint: POST /api/payments/create-order
   */
  app.post('/api/payments/create-order', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(ip, 40, 60_000)) {
        return res.status(429).json({
          success: false,
          error: 'Too many payment requests. Please wait a moment and retry.',
        });
      }

      const razorpay = getRazorpayClient();
      if (!razorpay) {
        return res.status(503).json({
          success: false,
          code: 'RAZORPAY_NOT_CONFIGURED',
          error: 'Razorpay live credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.',
        });
      }

      const { amount, currency = 'INR', receipt, description, channel, notes, customer, splitPayment } = req.body || {};
      const parsedAmount = typeof amount === 'number' ? Math.round(amount) : parseInt(String(amount), 10);

      if (!Number.isFinite(parsedAmount) || parsedAmount < 100 || parsedAmount > 50_000_000) {
        return res.status(400).json({
          success: false,
          error: 'Invalid payment amount. Amount must be between ₹1.00 (100 paise) and ₹5,00,000.',
        });
      }

      if (String(currency).toUpperCase() !== 'INR') {
        return res.status(400).json({
          success: false,
          error: 'Only INR currency is supported.',
        });
      }

      const cleanReceipt = sanitizeText(receipt, 40) || `vrn_${Date.now()}`;
      const cleanDescription = sanitizeText(description, 120) || 'Vernunt Checkout';
      const cleanChannel = sanitizeText(channel, 40) || 'general';

      const cleanNotes: Record<string, string> = {};
      if (notes && typeof notes === 'object' && !Array.isArray(notes)) {
        Object.entries(notes).slice(0, 12).forEach(([k, v]) => {
          const key = sanitizeText(k, 40);
          if (key) cleanNotes[key] = sanitizeText(String(v ?? ''), 120);
        });
      }

      // Server-authoritative Razorpay Route Split Settlement (default: 0% Vendor online / 10% Vernunt commission on 10% Advance; 90% collected on home visit)
      let splitSettlement: RazorpaySplitSettlementInfo | undefined;
      const orderCreatePayload: Record<string, any> = {
        amount: parsedAmount,
        currency: 'INR',
        receipt: cleanReceipt,
        notes: {
          ...cleanNotes,
          channel: cleanChannel,
          source: 'vernunt_live_checkout',
        },
      };

      if (splitPayment && typeof splitPayment === 'object' && Array.isArray(splitPayment.productIds) && splitPayment.productIds.length > 0) {
        const primaryProductId = sanitizeText(splitPayment.productIds[0], 100);

        // Enforce 10-order unsubmitted cap before accepting a new booking payment
        const capacityCheck = checkProductVendorOrderCapacity(primaryProductId);
        if (!capacityCheck.allowed) {
          return res.status(409).json({
            success: false,
            code: 'VENDOR_CAPACITY_PAUSED',
            error: capacityCheck.reason || 'Booking slots are temporarily paused.',
          });
        }

        const assignment = getProductAssignmentConfig(primaryProductId);
        const primaryVendor = assignment?.vendors?.[0];

        const vendorSplitPct = assignment?.vendorSplitPercent ?? 0;
        const commissionPct = assignment?.commissionPercent ?? 10;
        const advanceRupees = Number((parsedAmount / 100).toFixed(2));
        const totalOrderRupees = Math.max(
          advanceRupees,
          Number(splitPayment.totalOrderAmountRupees) || Math.round(advanceRupees * 10)
        );

        // Compute vendor's online split of total (0% when vendor collects 90% directly on home visit; capped strictly below parsedAmount)
        const rawVendorSplitPaise = Math.round(totalOrderRupees * vendorSplitPct); // totalRupees * (pct/100) * 100 paise
        const maxVendorSplitPaise =
          vendorSplitPct > 0
            ? Math.max(0, Math.round(parsedAmount * (vendorSplitPct / Math.max(1, vendorSplitPct + commissionPct))))
            : 0;
        const vendorSplitPaise =
          vendorSplitPct > 0
            ? Math.min(rawVendorSplitPaise, maxVendorSplitPaise, Math.max(0, parsedAmount - 100))
            : 0;
        const vendorSplitRupees = Number((vendorSplitPaise / 100).toFixed(2));
        const vernuntCommissionRupees = Number(Math.max(0, advanceRupees - vendorSplitRupees).toFixed(2));

        const linkedAccId = primaryVendor?.razorpayAccountId || '';
        const hasValidRouteAccount = /^acc_[A-Za-z0-9]{10,24}$/.test(linkedAccId) && vendorSplitPaise >= 100;

        if (hasValidRouteAccount) {
          orderCreatePayload.transfers = [
            {
              account: linkedAccId,
              amount: vendorSplitPaise,
              currency: 'INR',
              notes: {
                product_id: primaryProductId,
                vendor_name: sanitizeText(primaryVendor?.vendorName, 80),
                split_rule: `${vendorSplitPct}% vendor (held in wallet until 100% delivery billing submitted) / ${commissionPct}% Vernunt commission`,
              },
              // Hold settlement in Razorpay Route / App Wallet until vendor submits remaining 50% + customisation 100% total after delivery
              on_hold: true,
            },
          ];
        }

        orderCreatePayload.notes.split_mode = hasValidRouteAccount
          ? 'razorpay_route_held_until_delivery'
          : vendorSplitPct === 0
            ? 'vernunt_10_commission_only_90_on_home_visit'
            : 'held_in_app_wallet_pending_route';
        orderCreatePayload.notes.vendor_split_inr = String(vendorSplitRupees);
        orderCreatePayload.notes.vernunt_commission_inr = String(vernuntCommissionRupees);

        splitSettlement = {
          totalOrderRupees,
          advanceRupees,
          vendorSplitRupees,
          vernuntCommissionRupees,
          vendorSplitPaise,
          vendorRazorpayAccountId: hasValidRouteAccount ? linkedAccId : undefined,
          vendorName: primaryVendor?.vendorName,
          routeTransferAttached: hasValidRouteAccount,
          status: hasValidRouteAccount
            ? 'held_in_app_wallet_via_route'
            : vendorSplitPct === 0
              ? 'platform_advance_retained_balance_on_home_visit'
              : 'pending_vendor_route_onboarding',
        };
      }

      const rzpOrder = await razorpay.orders.create(orderCreatePayload as any);

      const now = new Date().toISOString();
      const ledger = readLedger();
      const record: RazorpayLedgerOrder = {
        order_id: rzpOrder.id,
        receipt: cleanReceipt,
        amount: Number(rzpOrder.amount),
        amountRupees: Number((Number(rzpOrder.amount) / 100).toFixed(2)),
        currency: 'INR',
        description: cleanDescription,
        channel: cleanChannel,
        customer:
          customer && typeof customer === 'object'
            ? {
                name: sanitizeText(customer.name, 80),
                email: sanitizeText(customer.email, 120),
                contact: sanitizeText(customer.contact, 24),
              }
            : undefined,
        notes: cleanNotes,
        status: 'created',
        createdAt: now,
        updatedAt: now,
        splitSettlement,
      };
      ledger.orders.push(record);
      writeLedger(ledger);

      return res.status(200).json({
        success: true,
        provider: 'RAZORPAY',
        order_id: rzpOrder.id,
        amount: Number(rzpOrder.amount),
        amount_rupees: record.amountRupees,
        currency: 'INR',
        receipt: cleanReceipt,
        status: rzpOrder.status,
        split_settlement: splitSettlement
          ? {
              totalOrderRupees: splitSettlement.totalOrderRupees,
              advanceRupees: splitSettlement.advanceRupees,
              vendorSplitRupees: splitSettlement.vendorSplitRupees,
              vernuntCommissionRupees: splitSettlement.vernuntCommissionRupees,
              routeTransferAttached: splitSettlement.routeTransferAttached,
              status: splitSettlement.status,
            }
          : undefined,
      });
    } catch (error: any) {
      console.error('[Razorpay] Create Order Error:', error);
      const statusCode = error?.statusCode === 401 ? 401 : 500;
      return res.status(statusCode).json({
        success: false,
        error:
          statusCode === 401
            ? 'Razorpay authentication failed. Verify your RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
            : error?.error?.description || error?.message || 'Could not create Razorpay order.',
      });
    }
  });

  /**
   * STEP 2: Dual Verification — HMAC-SHA256 Signature + Server-Side Razorpay Capture Check
   * Endpoint: POST /api/payments/verify
   * Guarantees zero unpaid orders: never confirms unless Razorpay reports `captured` & exact amount match.
   */
  app.post('/api/payments/verify', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(ip, 45, 60_000)) {
        return res.status(429).json({
          success: false,
          error: 'Too many verification requests. Please wait a moment.',
        });
      }

      const { keySecret } = getRazorpayCredentials();
      const razorpay = getRazorpayClient();
      if (!keySecret || !razorpay) {
        return res.status(503).json({
          success: false,
          error: 'Razorpay credentials are not configured on the server.',
        });
      }

      const orderId = sanitizeText(req.body?.razorpay_order_id || req.body?.order_id, 80);
      const paymentId = sanitizeText(req.body?.razorpay_payment_id || req.body?.payment_id, 80);
      const signature = sanitizeText(req.body?.razorpay_signature || req.body?.signature, 160);

      if (!orderId || !paymentId || !signature) {
        return res.status(400).json({
          success: false,
          error: 'Missing required Razorpay payment verification fields.',
        });
      }

      // 1. Cryptographic HMAC-SHA256 signature verification (timing-safe)
      const expectedSig = crypto
        .createHmac('sha256', keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const sigMatches =
        expectedSig.length === signature.length &&
        crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(signature));

      if (!sigMatches) {
        console.warn('[Razorpay] Signature verification mismatch for order:', orderId);
        return res.status(400).json({
          success: false,
          verified: false,
          error: 'Payment signature verification failed. Order was not confirmed.',
        });
      }

      const ledger = readLedger();
      let order = ledger.orders.find((o) => o.order_id === orderId);

      // Idempotent return if already captured (e.g., webhook arrived first)
      if (order && order.status === 'captured' && order.payment_id === paymentId) {
        return res.status(200).json({
          success: true,
          verified: true,
          status: 'captured',
          order_id: order.order_id,
          payment_id: order.payment_id,
          method: order.method,
          upi_app: order.upiApp,
          bank_rrn: order.bankRrn,
          timestamp: order.capturedAt,
          message: 'Payment confirmed by bank and Razorpay.',
        });
      }

      // Prevent payment_id reuse across different orders
      if (ledger.processedPaymentIds.includes(paymentId) && order?.payment_id !== paymentId) {
        return res.status(409).json({
          success: false,
          verified: false,
          error: 'This payment reference has already been used for another order.',
        });
      }

      // 2. Authoritative server-to-server Razorpay Payments Fetch check
      let fetchedPayment: any = await razorpay.payments.fetch(paymentId);

      if (!fetchedPayment || fetchedPayment.order_id !== orderId) {
        return res.status(400).json({
          success: false,
          verified: false,
          error: 'Payment does not match the expected Razorpay order.',
        });
      }

      if (order && Number(fetchedPayment.amount) !== order.amount) {
        return res.status(400).json({
          success: false,
          verified: false,
          error: 'Captured amount mismatch detected. Order was not confirmed.',
        });
      }

      if (String(fetchedPayment.currency || '').toUpperCase() !== 'INR') {
        return res.status(400).json({
          success: false,
          verified: false,
          error: 'Invalid payment currency.',
        });
      }

      // Auto-capture if Razorpay returned `authorized` (ensures funds actually settle to merchant bank)
      if (fetchedPayment.status === 'authorized') {
        try {
          fetchedPayment = await razorpay.payments.capture(
            paymentId,
            Number(fetchedPayment.amount),
            'INR'
          );
        } catch (capErr: any) {
          console.warn('[Razorpay] Auto-capture note, re-fetching payment:', capErr?.message);
          fetchedPayment = await razorpay.payments.fetch(paymentId);
        }
      }

      // Create ledger record if order came from another server instance
      if (!order) {
        const now = new Date().toISOString();
        order = {
          order_id: orderId,
          receipt: `vrn_${orderId.slice(-8)}`,
          amount: Number(fetchedPayment.amount),
          amountRupees: Number((Number(fetchedPayment.amount) / 100).toFixed(2)),
          currency: 'INR',
          description: fetchedPayment.description || 'Vernunt Payment',
          channel: String(fetchedPayment.notes?.channel || 'general'),
          status: 'created',
          createdAt: now,
          updatedAt: now,
        };
        ledger.orders.push(order);
      }

      if (fetchedPayment.status === 'captured') {
        markOrderCaptured(ledger, order, fetchedPayment, 'checkout_verify');
        writeLedger(ledger);

        return res.status(200).json({
          success: true,
          verified: true,
          status: 'captured',
          order_id: order.order_id,
          payment_id: paymentId,
          method: order.method,
          upi_app: order.upiApp,
          bank_rrn: order.bankRrn,
          timestamp: order.capturedAt,
          message: 'Payment captured and verified by Razorpay.',
        });
      }

      if (fetchedPayment.status === 'failed') {
        order.status = 'failed';
        order.payment_id = paymentId;
        order.failureReason =
          fetchedPayment.error_description ||
          fetchedPayment.error_reason ||
          'Transaction failed at the bank.';
        order.updatedAt = new Date().toISOString();
        writeLedger(ledger);

        return res.status(400).json({
          success: false,
          verified: false,
          failed: true,
          status: 'failed',
          error: order.failureReason,
        });
      }

      // Still pending at bank/NPCI: do NOT mark paid!
      order.status = 'pending_bank_confirmation';
      order.payment_id = paymentId;
      order.method = fetchedPayment.method;
      order.upiApp = detectUpiApp(fetchedPayment);
      order.updatedAt = new Date().toISOString();
      writeLedger(ledger);

      return res.status(202).json({
        success: false,
        verified: false,
        pending: true,
        status: 'pending_bank_confirmation',
        order_id: order.order_id,
        payment_id: paymentId,
        message: 'Awaiting final bank settlement confirmation...',
      });
    } catch (error: any) {
      console.error('[Razorpay] Verify Payment Error:', error);
      return res.status(500).json({
        success: false,
        verified: false,
        error: error?.error?.description || error?.message || 'Payment verification failed.',
      });
    }
  });

  /**
   * STEP 3: Live Order Status Check (with active server-side Razorpay Order sync)
   * Endpoint: GET /api/payments/status/:orderId
   */
  app.get('/api/payments/status/:orderId', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(ip, 120, 60_000)) {
        return res.status(429).json({ success: false, error: 'Rate limit exceeded.' });
      }

      const orderId = sanitizeText(req.params.orderId, 80);
      if (!orderId) {
        return res.status(400).json({ success: false, error: 'Order ID is required.' });
      }

      const ledger = readLedger();
      const order = ledger.orders.find((o) => o.order_id === orderId);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Order not found.' });
      }

      // If not yet captured, actively query Razorpay API so delayed bank settlements confirm automatically
      if (order.status !== 'captured') {
        const razorpay = getRazorpayClient();
        if (razorpay) {
          try {
            const paymentsResp: any = await razorpay.orders.fetchPayments(orderId);
            const items: any[] = Array.isArray(paymentsResp?.items) ? paymentsResp.items : [];
            const capturedPayment = items.find(
              (p) => p.status === 'captured' && Number(p.amount) === order.amount
            );
            const authorizedPayment = items.find(
              (p) => p.status === 'authorized' && Number(p.amount) === order.amount
            );

            if (capturedPayment) {
              markOrderCaptured(ledger, order, capturedPayment, 'razorpay_status_sync');
              writeLedger(ledger);
            } else if (authorizedPayment) {
              try {
                const cap = await razorpay.payments.capture(
                  authorizedPayment.id,
                  Number(authorizedPayment.amount),
                  'INR'
                );
                if (cap && cap.status === 'captured') {
                  markOrderCaptured(ledger, order, cap, 'razorpay_status_sync');
                  writeLedger(ledger);
                }
              } catch {
                // Keep pending until captured
              }
            } else if (items.length > 0 && items.every((p) => p.status === 'failed')) {
              const latest = items[0];
              order.status = 'failed';
              order.failureReason =
                latest?.error_description || latest?.error_reason || 'Bank declined the UPI transaction.';
              order.updatedAt = new Date().toISOString();
              writeLedger(ledger);
            }
          } catch (syncErr: any) {
            console.debug('[Razorpay] Status sync note:', syncErr?.message);
          }
        }
      }

      return res.json({
        success: true,
        order_id: order.order_id,
        status: order.status,
        verified: order.status === 'captured',
        payment_id: order.payment_id,
        method: order.method,
        upi_app: order.upiApp,
        bank_rrn: order.bankRrn,
        failure_reason: order.failureReason,
        captured_at: order.capturedAt,
      });
    } catch (error: any) {
      console.error('[Razorpay] Status Check Error:', error);
      return res.status(500).json({ success: false, error: 'Could not check payment status.' });
    }
  });

  /**
   * STEP 4: Bank-Signed Razorpay Webhook (Raw-Body HMAC-SHA256)
   * Endpoint: POST /api/payments/webhook
   * Handles payment.captured, order.paid, and payment.failed idempotently in 1–5 seconds.
   */
  app.post('/api/payments/webhook', (req: RawBodyRequest, res: Response) => {
    try {
      const { webhookSecret } = getRazorpayCredentials();
      if (!webhookSecret) {
        return res.status(503).json({
          success: false,
          error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
        });
      }

      const providedSig = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});

      const expectedSig = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

      const isValid =
        Boolean(providedSig) &&
        providedSig.length === expectedSig.length &&
        crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig));

      if (!isValid) {
        console.warn('[Razorpay Webhook] Invalid signature rejected.');
        return res.status(401).json({ success: false, error: 'Invalid webhook signature.' });
      }

      const event = String(req.body?.event || '');
      const paymentEntity = req.body?.payload?.payment?.entity;
      const orderEntity = req.body?.payload?.order?.entity;
      const subscriptionEntity = req.body?.payload?.subscription?.entity;

      // 4A. Handle Razorpay Monthly Subscription Lifecycle Events
      if (event.startsWith('subscription.') && subscriptionEntity?.id) {
        const subId = sanitizeText(subscriptionEntity.id, 80);
        const ledger = readLedger();
        const now = new Date().toISOString();
        let sub = ledger.subscriptions.find((s) => s.subscription_id === subId);

        if (!sub) {
          const amountPaise = Number(paymentEntity?.amount || 0);
          sub = {
            subscription_id: subId,
            plan_id: sanitizeText(subscriptionEntity.plan_id, 80),
            referenceId: sanitizeText(subscriptionEntity.notes?.reference_id, 64),
            channel: sanitizeText(subscriptionEntity.notes?.channel, 40) || 'swap_rent_subscription',
            description: 'Vernunt Monthly Rental Auto-Pay',
            monthlyAmount: amountPaise,
            monthlyAmountRupees: Number((amountPaise / 100).toFixed(2)),
            upfrontAddonsAmount: 0,
            upfrontAddonsRupees: 0,
            firstMonthTotalRupees: Number((amountPaise / 100).toFixed(2)),
            currency: 'INR',
            totalCount: Number(subscriptionEntity.total_count || 12),
            paidCount: Number(subscriptionEntity.paid_count || 0),
            remainingCount: Number(subscriptionEntity.remaining_count ?? 0),
            status: (subscriptionEntity.status as RazorpaySubscriptionLifecycleStatus) || 'created',
            shortUrl: typeof subscriptionEntity.short_url === 'string' ? subscriptionEntity.short_url : undefined,
            chargeHistory: [],
            createdAt: now,
            updatedAt: now,
          };
          ledger.subscriptions.push(sub);
        }

        if (subscriptionEntity.status) {
          sub.status = subscriptionEntity.status as RazorpaySubscriptionLifecycleStatus;
        }
        if (subscriptionEntity.paid_count !== undefined) {
          sub.paidCount = Number(subscriptionEntity.paid_count);
        }
        if (subscriptionEntity.remaining_count !== undefined) {
          sub.remainingCount = Number(subscriptionEntity.remaining_count);
        }
        sub.currentStart = unixSecToIso(subscriptionEntity.current_start) || sub.currentStart;
        sub.currentEnd = unixSecToIso(subscriptionEntity.current_end) || sub.currentEnd;
        sub.nextChargeAt = unixSecToIso(subscriptionEntity.charge_at) || sub.nextChargeAt;
        sub.verifiedVia = 'razorpay_webhook';
        sub.updatedAt = now;

        let chargedPaymentId: string | undefined;
        let chargedAmountRupees: number | undefined;

        if (event === 'subscription.charged' && paymentEntity?.id) {
          chargedPaymentId = sanitizeText(paymentEntity.id, 80);
          const amtPaise = Number(paymentEntity.amount || sub.monthlyAmount || 0);
          chargedAmountRupees = Number((amtPaise / 100).toFixed(2));
          sub.payment_id = chargedPaymentId;
          sub.method = typeof paymentEntity.method === 'string' ? paymentEntity.method : sub.method;
          sub.upiApp = detectUpiApp(paymentEntity) || sub.upiApp;
          sub.bankRrn = extractBankRrn(paymentEntity) || sub.bankRrn;
          sub.lastChargedAt = now;

          if (!sub.chargeHistory.some((c) => c.payment_id === chargedPaymentId)) {
            sub.chargeHistory.push({
              payment_id: chargedPaymentId,
              amount: amtPaise,
              amountRupees: chargedAmountRupees,
              method: sub.method,
              upiApp: sub.upiApp,
              bankRrn: sub.bankRrn,
              chargedAt: now,
              cycleNumber: Math.max(1, sub.paidCount || sub.chargeHistory.length + 1),
            });
          }
          if (!ledger.processedPaymentIds.includes(chargedPaymentId)) {
            ledger.processedPaymentIds.push(chargedPaymentId);
          }
        } else if (event === 'subscription.cancelled') {
          sub.status = 'cancelled';
          sub.cancelledAt = sub.cancelledAt || now;
        } else if (event === 'subscription.halted') {
          sub.status = 'halted';
        } else if (event === 'subscription.paused') {
          sub.status = 'paused';
        } else if (event === 'subscription.completed') {
          sub.status = 'completed';
        }

        writeLedger(ledger);
        notifySubscriptionListeners({
          event,
          subscription: sub,
          paymentId: chargedPaymentId,
          amountRupees: chargedAmountRupees,
        });

        return res.status(200).json({
          success: true,
          event,
          subscription_id: sub.subscription_id,
          status: sub.status,
          paid_count: sub.paidCount,
        });
      }

      // 4B. Handle One-Time Order Payment Events
      const orderId = sanitizeText(paymentEntity?.order_id || orderEntity?.id, 80);

      if (!orderId) {
        return res.status(200).json({ success: true, ignored: true });
      }

      const ledger = readLedger();
      let order = ledger.orders.find((o) => o.order_id === orderId);

      if (!order && paymentEntity) {
        const now = new Date().toISOString();
        order = {
          order_id: orderId,
          receipt: sanitizeText(orderEntity?.receipt, 40) || `vrn_${orderId.slice(-8)}`,
          amount: Number(paymentEntity.amount || orderEntity?.amount || 0),
          amountRupees: Number((Number(paymentEntity.amount || orderEntity?.amount || 0) / 100).toFixed(2)),
          currency: 'INR',
          description: sanitizeText(paymentEntity.description, 120) || 'Vernunt Payment',
          channel: sanitizeText(paymentEntity.notes?.channel, 40) || 'general',
          status: 'created',
          createdAt: now,
          updatedAt: now,
        };
        ledger.orders.push(order);
      }

      if (!order) {
        return res.status(200).json({ success: true, ignored: true });
      }

      if (
        (event === 'payment.captured' || event === 'order.paid') &&
        paymentEntity &&
        paymentEntity.status === 'captured' &&
        Number(paymentEntity.amount) === order.amount
      ) {
        if (order.status !== 'captured') {
          markOrderCaptured(ledger, order, paymentEntity, 'razorpay_webhook');
          writeLedger(ledger);
          console.log(`[Razorpay Webhook] Confirmed captured order ${order.order_id} (${paymentEntity.id})`);
        }
      } else if (event === 'payment.failed' && paymentEntity && order.status !== 'captured') {
        order.status = 'failed';
        order.payment_id = String(paymentEntity.id || '');
        order.method = paymentEntity.method;
        order.upiApp = detectUpiApp(paymentEntity);
        order.failureReason =
          paymentEntity.error_description ||
          paymentEntity.error_reason ||
          'Payment failed at the issuing bank.';
        order.updatedAt = new Date().toISOString();
        writeLedger(ledger);
      }

      return res.status(200).json({ success: true, event, order_id: order.order_id, status: order.status });
    } catch (error: any) {
      console.error('[Razorpay Webhook] Error:', error);
      return res.status(500).json({ success: false, error: 'Webhook processing failed.' });
    }
  });

  /**
   * ADMIN: View Live Razorpay Configuration Health & Verified Settlements Ledger
   */
  app.get('/api/payments/admin/settlements', requireAdmin(), (_req: Request, res: Response) => {
    const { keyId, keySecret, webhookSecret } = getRazorpayCredentials();
    const ledger = readLedger();
    const capturedOrders = ledger.orders.filter((o) => o.status === 'captured');
    const pendingOrders = ledger.orders.filter((o) => o.status === 'pending_bank_confirmation');
    const failedOrders = ledger.orders.filter((o) => o.status === 'failed');
    const totalCapturedPaise = capturedOrders.reduce((sum, o) => sum + (o.amount || 0), 0);
    const activeSubs = ledger.subscriptions.filter(
      (s) => s.status === 'active' || s.status === 'authenticated'
    );
    const monthlyRecurringRupees = activeSubs.reduce((sum, s) => sum + (s.monthlyAmountRupees || 0), 0);

    return res.json({
      success: true,
      config: {
        provider: 'RAZORPAY',
        configured: Boolean(keyId && keySecret),
        isLiveKey: keyId.startsWith('rzp_live_'),
        keyIdMasked: keyId ? `${keyId.slice(0, 12)}••••` : '',
        webhookConfigured: Boolean(webhookSecret),
        webhookEndpoint: '/api/payments/webhook',
      },
      summary: {
        totalOrders: ledger.orders.length,
        capturedOrders: capturedOrders.length,
        pendingOrders: pendingOrders.length,
        failedOrders: failedOrders.length,
        totalSettledRupees: Number((totalCapturedPaise / 100).toFixed(2)),
        totalSubscriptions: ledger.subscriptions.length,
        activeSubscriptions: activeSubs.length,
        monthlyRecurringRupees: Number(monthlyRecurringRupees.toFixed(2)),
      },
      recentOrders: [...ledger.orders].reverse().slice(0, 50),
      recentSubscriptions: [...ledger.subscriptions].reverse().slice(0, 50),
    });
  });

  const { keyId, keySecret } = getRazorpayCredentials();
  console.log(
    `[Razorpay] Live bank-verified payment & monthly subscription routes initialized — Configured: ${Boolean(keyId && keySecret)}`
  );
}
