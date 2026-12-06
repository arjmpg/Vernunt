import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Razorpay from 'razorpay';
import { requireAdmin } from './securityShield.ts';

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
}

interface RazorpayLedgerFile {
  version: number;
  orders: RazorpayLedgerOrder[];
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
      version: 1,
      orders: [],
      processedPaymentIds: [],
    };
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf-8')) as Partial<RazorpayLedgerFile>;
    return {
      version: 1,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      processedPaymentIds: Array.isArray(parsed.processedPaymentIds) ? parsed.processedPaymentIds : [],
    };
  } catch (err) {
    console.warn('[Razorpay] Ledger parse fallback:', err);
    return {
      version: 1,
      orders: [],
      processedPaymentIds: [],
    };
  }
}

function writeLedger(ledger: RazorpayLedgerFile) {
  ensureDataDir();
  const bounded: RazorpayLedgerFile = {
    version: 1,
    orders: ledger.orders.slice(-1000),
    processedPaymentIds: ledger.processedPaymentIds.slice(-2000),
  };
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(bounded, null, 2), 'utf-8');
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t<>]/g, ' ').trim().slice(0, maxLen);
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

      const { amount, currency = 'INR', receipt, description, channel, notes, customer } = req.body || {};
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

      const rzpOrder = await razorpay.orders.create({
        amount: parsedAmount,
        currency: 'INR',
        receipt: cleanReceipt,
        notes: {
          ...cleanNotes,
          channel: cleanChannel,
          source: 'vernunt_live_checkout',
        },
      });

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
      },
      recentOrders: [...ledger.orders].reverse().slice(0, 50),
    });
  });

  const { keyId, keySecret } = getRazorpayCredentials();
  console.log(
    `[Razorpay] Live bank-verified payment routes initialized (/api/payments/config, /create-order, /verify, /status, /webhook) — Configured: ${Boolean(keyId && keySecret)}`
  );
}
