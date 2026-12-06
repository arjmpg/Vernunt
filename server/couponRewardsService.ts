import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getClientIp, requireAdmin, type AuthenticatedRequest } from './securityShield.ts';

export type CouponMode = 'shared' | 'unique_batch';
export type CouponDiscountType = 'percentage' | 'fixed_cart' | 'free_shipping';
export type CouponScope = 'both' | 'store' | 'events';
export type UniqueCodeStatus = 'available' | 'issued_gpay' | 'redeemed' | 'expired';

export interface CouponCampaign {
  id: string;
  title: string;
  mode: CouponMode;
  code: string; // Shared coupon code OR prefix for unique batches (e.g. VERGPAY)
  discountType: CouponDiscountType;
  amount: number;
  minSpend: number;
  maxDiscount?: number;
  description: string;
  applicableTo: CouponScope;
  includeInGPay: boolean;
  isActive: boolean;
  expiresAt?: string; // YYYY-MM-DD
  maxRedemptions?: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
  gpayTermsUrl?: string;
  gpayLandingChannel?: 'store' | 'events';
  highlightText?: string;
}

export interface UniqueCouponCodeRecord {
  code: string;
  campaignId: string;
  status: UniqueCodeStatus;
  issuedToEmail?: string;
  issuedOrderId?: string;
  issuedPaymentId?: string;
  issuedAt?: string;
  redeemedByEmail?: string;
  redeemedOrderId?: string;
  redeemedChannel?: 'store' | 'events';
  redeemedAt?: string;
}

export interface CustomerGPayReward {
  id: string;
  code: string;
  campaignId: string;
  campaignTitle: string;
  mode: CouponMode;
  discountType: CouponDiscountType;
  amount: number;
  minSpend: number;
  maxDiscount?: number;
  applicableTo: CouponScope;
  description: string;
  expiresAt?: string;
  paymentId: string;
  orderId: string;
  channel: 'store' | 'events';
  customerEmail?: string;
  upiVpa?: string;
  paymentMethod?: string;
  issuedAt: string;
  redeemed: boolean;
}

interface RedemptionLogEntry {
  id: string;
  code: string;
  campaignId: string;
  orderId: string;
  channel: 'store' | 'events';
  discountAmount: number;
  customerEmail?: string;
  redeemedAt: string;
}

export interface GPayMerchantPartnerProfile {
  legalBusinessName: string;
  brandDisplayName: string;
  gpayMerchantId: string;
  businessUpiVpa: string;
  gstin: string;
  websiteUrl: string;
  supportEmail: string;
  onboardingStatus: 'not_applied' | 'submitted_gpay_console' | 'partner_review' | 'live_on_gpay';
  notes: string;
  updatedAt: string;
}

interface CouponLedgerFile {
  version: number;
  campaigns: CouponCampaign[];
  uniqueCodes: UniqueCouponCodeRecord[];
  gpayRewards: CustomerGPayReward[];
  redemptions: RedemptionLogEntry[];
  gpayPartnerProfile?: GPayMerchantPartnerProfile;
}

function getDefaultPartnerProfile(): GPayMerchantPartnerProfile {
  return {
    legalBusinessName: 'Vernunt Kids & Parenting Technologies',
    brandDisplayName: 'Vernunt',
    gpayMerchantId: '',
    businessUpiVpa: '8073749074@upi',
    gstin: '29AAACV2026R1ZM',
    websiteUrl: 'https://app.vernunt.com',
    supportEmail: 'support@vernunt.com',
    onboardingStatus: 'not_applied',
    notes: 'Submit exported GPay-included CSV & Offer Feed JSON via Google Pay for Business Console or an authorized Google Pay India Brand Offers partner.',
    updatedAt: new Date().toISOString()
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEDGER_PATH = path.resolve(DATA_DIR, 'coupon_rewards_ledger.json');
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Lightweight per-IP sliding-window limiter for public validate/redeem endpoints
const publicCouponHits = new Map<string, number[]>();
function isCouponRateLimited(ip: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const prev = (publicCouponHits.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= limit) {
    publicCouponHits.set(ip, prev);
    return true;
  }
  prev.push(now);
  publicCouponHits.set(ip, prev);
  return false;
}

function generateSecureCode(prefix: string, existingSet: Set<string>): string {
  const cleanPrefix = prefix
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'VERGPAY';

  for (let attempt = 0; attempt < 25; attempt++) {
    const bytes = crypto.randomBytes(8);
    let part1 = '';
    let part2 = '';
    for (let i = 0; i < 4; i++) {
      part1 += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      part2 += CODE_ALPHABET[bytes[i + 4] % CODE_ALPHABET.length];
    }
    const candidate = `${cleanPrefix}-${part1}-${part2}`;
    if (!existingSet.has(candidate)) {
      existingSet.add(candidate);
      return candidate;
    }
  }

  const fallback = `${cleanPrefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  existingSet.add(fallback);
  return fallback;
}

function createInitialSeedLedger(): CouponLedgerFile {
  const nowIso = new Date().toISOString();
  const existingSet = new Set<string>();

  const defaultCampaigns: CouponCampaign[] = [
    {
      id: 'camp-gpay-scratch-batch',
      title: 'Google Pay Scratch Card — 15% Off Store & Events',
      mode: 'unique_batch',
      code: 'VERGPAY',
      discountType: 'percentage',
      amount: 15,
      minSpend: 499,
      maxDiscount: 400,
      description: 'Exclusive single-use Google Pay reward: 15% off up to ₹400 on Vernunt Store orders or Event bookings (Min ₹499).',
      applicableTo: 'both',
      includeInGPay: true,
      isActive: true,
      expiresAt: '2027-06-30',
      maxRedemptions: 30,
      usageCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      gpayLandingChannel: 'store',
      highlightText: 'Google Pay Exclusive'
    },
    {
      id: 'camp-gpay-shared-10',
      title: 'Google Pay UPI Instant Reward — ₹150 Off',
      mode: 'shared',
      code: 'GPAY150',
      discountType: 'fixed_cart',
      amount: 150,
      minSpend: 699,
      description: 'Flat ₹150 off on Vernunt Store or Event bookings above ₹699 for Google Pay customers.',
      applicableTo: 'both',
      includeInGPay: true,
      isActive: true,
      expiresAt: '2027-06-30',
      maxRedemptions: 5000,
      usageCount: 18,
      createdAt: nowIso,
      updatedAt: nowIso,
      gpayLandingChannel: 'store',
      highlightText: 'Google Pay Reward'
    },
    {
      id: 'camp-vernunt15',
      title: 'Vernunt 15% Welcome Offer',
      mode: 'shared',
      code: 'VERNUNT15',
      discountType: 'percentage',
      amount: 15,
      minSpend: 999,
      maxDiscount: 450,
      description: '15% Off across all products on orders above ₹999',
      applicableTo: 'both',
      includeInGPay: true,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 412,
      createdAt: nowIso,
      updatedAt: nowIso,
      gpayLandingChannel: 'store',
      highlightText: 'Best Value'
    },
    {
      id: 'camp-firstplay200',
      title: 'First Play ₹200 Off',
      mode: 'shared',
      code: 'FIRSTPLAY200',
      discountType: 'fixed_cart',
      amount: 200,
      minSpend: 800,
      description: 'Flat ₹200 Off for your child’s first purchase (Min order ₹800)',
      applicableTo: 'store',
      includeInGPay: true,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 890,
      createdAt: nowIso,
      updatedAt: nowIso,
      gpayLandingChannel: 'store',
      highlightText: 'New Parent Welcome'
    },
    {
      id: 'camp-freeship',
      title: 'Free Express Shipping',
      mode: 'shared',
      code: 'FREESHIP',
      discountType: 'free_shipping',
      amount: 0,
      minSpend: 499,
      description: 'Free Express 24-Hour Shipping on any store order above ₹499',
      applicableTo: 'store',
      includeInGPay: false,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 1250,
      createdAt: nowIso,
      updatedAt: nowIso,
      highlightText: 'Express Courier'
    },
    {
      id: 'camp-vipfamily500',
      title: 'VIP Family Club ₹500 Off',
      mode: 'shared',
      code: 'VIPFAMILY500',
      discountType: 'fixed_cart',
      amount: 500,
      minSpend: 2000,
      description: 'Internal VIP Family Club offer — excluded from Google Pay distribution',
      applicableTo: 'store',
      includeInGPay: false,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 165,
      createdAt: nowIso,
      updatedAt: nowIso,
      highlightText: 'VIP Exclusive'
    },
    {
      id: 'camp-vernunt10',
      title: 'Community Events 10% Off',
      mode: 'shared',
      code: 'VERNUNT10',
      discountType: 'percentage',
      amount: 10,
      minSpend: 0,
      maxDiscount: 300,
      description: '10% Off on all Community Events & Kids Workshops',
      applicableTo: 'events',
      includeInGPay: true,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 74,
      createdAt: nowIso,
      updatedAt: nowIso,
      gpayLandingChannel: 'events',
      highlightText: 'Events Favorite'
    },
    {
      id: 'camp-earlybird',
      title: 'Early Bird ₹50 Event Discount',
      mode: 'shared',
      code: 'EARLYBIRD',
      discountType: 'fixed_cart',
      amount: 50,
      minSpend: 0,
      description: '₹50 Flat Early Bird Discount on Event Ticket Bookings',
      applicableTo: 'events',
      includeInGPay: false,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 52,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'camp-family20',
      title: 'Family Events 20% Off',
      mode: 'shared',
      code: 'FAMILY20',
      discountType: 'percentage',
      amount: 20,
      minSpend: 500,
      maxDiscount: 500,
      description: '20% Off on event bookings over ₹500',
      applicableTo: 'events',
      includeInGPay: false,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 39,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'camp-kidsfree',
      title: 'Internal Sponsor Pass (100% Off)',
      mode: 'shared',
      code: 'KIDSFREE',
      discountType: 'percentage',
      amount: 100,
      minSpend: 0,
      description: 'Internal 100% Free Sponsor Pass — excluded from Google Pay',
      applicableTo: 'events',
      includeInGPay: false,
      isActive: true,
      expiresAt: '2027-12-31',
      usageCount: 12,
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];

  const uniqueCodes: UniqueCouponCodeRecord[] = [];
  for (let i = 0; i < 30; i++) {
    uniqueCodes.push({
      code: generateSecureCode('VERGPAY', existingSet),
      campaignId: 'camp-gpay-scratch-batch',
      status: 'available'
    });
  }

  return {
    version: 1,
    campaigns: defaultCampaigns,
    uniqueCodes,
    gpayRewards: [],
    redemptions: []
  };
}

let cachedLedger: CouponLedgerFile | null = null;

function loadLedger(): CouponLedgerFile {
  if (cachedLedger) return cachedLedger;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(LEDGER_PATH)) {
      const raw = fs.readFileSync(LEDGER_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.campaigns)) {
        cachedLedger = {
          version: parsed.version || 1,
          campaigns: parsed.campaigns || [],
          uniqueCodes: Array.isArray(parsed.uniqueCodes) ? parsed.uniqueCodes : [],
          gpayRewards: Array.isArray(parsed.gpayRewards) ? parsed.gpayRewards : [],
          redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : []
        };
        return cachedLedger;
      }
    }
  } catch (err) {
    console.warn('[Coupons] Failed to read ledger, initializing seed:', err);
  }

  cachedLedger = createInitialSeedLedger();
  saveLedger(cachedLedger);
  return cachedLedger;
}

function saveLedger(ledger: CouponLedgerFile): void {
  cachedLedger = ledger;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(ledger, null, 2), 'utf-8');
    fs.renameSync(tmpPath, LEDGER_PATH);
  } catch (err) {
    console.error('[Coupons] Failed to persist ledger:', err);
  }
}

function isCampaignExpired(campaign: CouponCampaign): boolean {
  if (!campaign.expiresAt) return false;
  const trimmed = campaign.expiresAt.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return trimmed < todayStr;
}

function computeDiscount(campaign: CouponCampaign, subtotal: number): number {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (campaign.discountType === 'free_shipping') {
    return 0;
  }
  if (campaign.discountType === 'percentage') {
    const raw = Math.round((safeSubtotal * campaign.amount) / 100);
    return campaign.maxDiscount && campaign.maxDiscount > 0 ? Math.min(raw, campaign.maxDiscount) : raw;
  }
  return Math.min(Math.round(campaign.amount), safeSubtotal);
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildDeepLink(origin: string, code: string, campaign: CouponCampaign): string {
  const base = origin.replace(/\/$/, '');
  const targetTab = campaign.applicableTo === 'events' || campaign.gpayLandingChannel === 'events' ? 'events' : 'store';
  return `${base}/?coupon=${encodeURIComponent(code)}&tab=${targetTab}&utm_source=gpay_rewards&utm_medium=scratch_card`;
}

export interface ValidateCouponResult {
  valid: boolean;
  error?: string;
  code?: string;
  campaignId?: string;
  title?: string;
  mode?: CouponMode;
  discountType?: CouponDiscountType;
  amount?: number;
  discountAmount?: number;
  minSpend?: number;
  maxDiscount?: number;
  applicableTo?: CouponScope;
  includeInGPay?: boolean;
  description?: string;
  expiresAt?: string;
}

export function validateCouponCode(
  rawCode: string,
  channel: 'store' | 'events',
  subtotal: number,
  bypassMinSpend = false
): ValidateCouponResult {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code || code.length > 48 || !/^[A-Z0-9_-]+$/.test(code)) {
    return { valid: false, error: 'Please enter a valid alphanumeric coupon code.' };
  }

  const ledger = loadLedger();
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);

  // 1. Check unique single-use codes first
  const uniqueRec = ledger.uniqueCodes.find((u) => u.code.toUpperCase() === code);
  if (uniqueRec) {
    const campaign = ledger.campaigns.find((c) => c.id === uniqueRec.campaignId);
    if (!campaign || !campaign.isActive) {
      return { valid: false, error: `Coupon "${code}" is no longer active.` };
    }
    if (isCampaignExpired(campaign) || uniqueRec.status === 'expired') {
      return { valid: false, error: `Coupon "${code}" has expired.` };
    }
    if (uniqueRec.status === 'redeemed') {
      return { valid: false, error: `Single-use coupon "${code}" has already been redeemed.` };
    }
    if (campaign.applicableTo !== 'both' && campaign.applicableTo !== channel) {
      const targetLabel = campaign.applicableTo === 'store' ? 'Vernunt Store orders' : 'Event ticket bookings';
      return { valid: false, error: `Coupon "${code}" is valid for ${targetLabel} only.` };
    }
    if (!bypassMinSpend && campaign.minSpend > 0 && safeSubtotal < campaign.minSpend) {
      const diff = Math.max(1, Math.ceil(campaign.minSpend - safeSubtotal));
      return {
        valid: false,
        error: `Minimum order of ₹${campaign.minSpend} required for "${code}". Add ₹${diff} more.`
      };
    }

    return {
      valid: true,
      code: uniqueRec.code,
      campaignId: campaign.id,
      title: campaign.title,
      mode: 'unique_batch',
      discountType: campaign.discountType,
      amount: campaign.amount,
      discountAmount: computeDiscount(campaign, safeSubtotal),
      minSpend: campaign.minSpend,
      maxDiscount: campaign.maxDiscount,
      applicableTo: campaign.applicableTo,
      includeInGPay: campaign.includeInGPay,
      description: campaign.description,
      expiresAt: campaign.expiresAt
    };
  }

  // 2. Check shared promo codes
  const sharedCamp = ledger.campaigns.find(
    (c) => c.mode === 'shared' && c.code.toUpperCase() === code
  );
  if (!sharedCamp) {
    return { valid: false, error: `Invalid or unrecognized coupon code "${code}".` };
  }
  if (!sharedCamp.isActive) {
    return { valid: false, error: `Coupon "${code}" is currently paused.` };
  }
  if (isCampaignExpired(sharedCamp)) {
    return { valid: false, error: `Coupon "${code}" has expired.` };
  }
  if (sharedCamp.maxRedemptions && sharedCamp.maxRedemptions > 0 && sharedCamp.usageCount >= sharedCamp.maxRedemptions) {
    return { valid: false, error: `Coupon "${code}" has reached its redemption limit.` };
  }
  if (sharedCamp.applicableTo !== 'both' && sharedCamp.applicableTo !== channel) {
    const targetLabel = sharedCamp.applicableTo === 'store' ? 'Vernunt Store orders' : 'Event ticket bookings';
    return { valid: false, error: `Coupon "${code}" is valid for ${targetLabel} only.` };
  }
  if (!bypassMinSpend && sharedCamp.minSpend > 0 && safeSubtotal < sharedCamp.minSpend) {
    const diff = Math.max(1, Math.ceil(sharedCamp.minSpend - safeSubtotal));
    return {
      valid: false,
      error: `Minimum order of ₹${sharedCamp.minSpend} required for "${code}". Add ₹${diff} more.`
    };
  }

  return {
    valid: true,
    code: sharedCamp.code,
    campaignId: sharedCamp.id,
    title: sharedCamp.title,
    mode: 'shared',
    discountType: sharedCamp.discountType,
    amount: sharedCamp.amount,
    discountAmount: computeDiscount(sharedCamp, safeSubtotal),
    minSpend: sharedCamp.minSpend,
    maxDiscount: sharedCamp.maxDiscount,
    applicableTo: sharedCamp.applicableTo,
    includeInGPay: sharedCamp.includeInGPay,
    description: sharedCamp.description,
    expiresAt: sharedCamp.expiresAt
  };
}

/**
 * Atomically claims a Google Pay reward coupon after a cryptographically verified
 * Razorpay UPI / Google Pay payment. Strictly draws ONLY from active campaigns with
 * `includeInGPay === true`. Idempotent per `paymentId`.
 */
export function issueGPayRewardForVerifiedPayment(params: {
  paymentId: string;
  orderId: string;
  channel: 'store' | 'events';
  customerEmail?: string;
  upiVpa?: string;
  paymentMethod?: string;
  isGooglePayOrUpi: boolean;
}): CustomerGPayReward | null {
  if (!params.isGooglePayOrUpi || !params.paymentId) {
    return null;
  }

  const ledger = loadLedger();

  // Idempotency check: same verified paymentId always returns the same reward
  const existingReward = ledger.gpayRewards.find((r) => r.paymentId === params.paymentId);
  if (existingReward) {
    return existingReward;
  }

  const eligibleCampaigns = ledger.campaigns.filter(
    (c) => c.includeInGPay && c.isActive && !isCampaignExpired(c)
  );

  if (eligibleCampaigns.length === 0) {
    return null;
  }

  const nowIso = new Date().toISOString();

  // Priority 1: Claim an unissued unique single-use code from an active GPay-included batch
  const gpayBatchIds = new Set(
    eligibleCampaigns.filter((c) => c.mode === 'unique_batch').map((c) => c.id)
  );
  const availableUnique = ledger.uniqueCodes.find(
    (u) => gpayBatchIds.has(u.campaignId) && u.status === 'available'
  );

  if (availableUnique) {
    const campaign = eligibleCampaigns.find((c) => c.id === availableUnique.campaignId)!;
    availableUnique.status = 'issued_gpay';
    availableUnique.issuedToEmail = params.customerEmail?.trim().toLowerCase();
    availableUnique.issuedOrderId = params.orderId;
    availableUnique.issuedPaymentId = params.paymentId;
    availableUnique.issuedAt = nowIso;

    const reward: CustomerGPayReward = {
      id: `gpay-rew-${crypto.randomBytes(5).toString('hex')}`,
      code: availableUnique.code,
      campaignId: campaign.id,
      campaignTitle: campaign.title,
      mode: 'unique_batch',
      discountType: campaign.discountType,
      amount: campaign.amount,
      minSpend: campaign.minSpend,
      maxDiscount: campaign.maxDiscount,
      applicableTo: campaign.applicableTo,
      description: campaign.description,
      expiresAt: campaign.expiresAt,
      paymentId: params.paymentId,
      orderId: params.orderId,
      channel: params.channel,
      customerEmail: params.customerEmail?.trim().toLowerCase(),
      upiVpa: params.upiVpa,
      paymentMethod: params.paymentMethod || 'upi',
      issuedAt: nowIso,
      redeemed: false
    };

    ledger.gpayRewards.unshift(reward);
    if (ledger.gpayRewards.length > 2000) {
      ledger.gpayRewards = ledger.gpayRewards.slice(0, 2000);
    }
    saveLedger(ledger);
    return reward;
  }

  // Priority 2: Fall back to an active GPay-included shared coupon campaign
  const sharedEligible = eligibleCampaigns.find(
    (c) =>
      c.mode === 'shared' &&
      (!c.maxRedemptions || c.maxRedemptions <= 0 || c.usageCount < c.maxRedemptions)
  );
  if (!sharedEligible) {
    return null;
  }

  const reward: CustomerGPayReward = {
    id: `gpay-rew-${crypto.randomBytes(5).toString('hex')}`,
    code: sharedEligible.code,
    campaignId: sharedEligible.id,
    campaignTitle: sharedEligible.title,
    mode: 'shared',
    discountType: sharedEligible.discountType,
    amount: sharedEligible.amount,
    minSpend: sharedEligible.minSpend,
    maxDiscount: sharedEligible.maxDiscount,
    applicableTo: sharedEligible.applicableTo,
    description: sharedEligible.description,
    expiresAt: sharedEligible.expiresAt,
    paymentId: params.paymentId,
    orderId: params.orderId,
    channel: params.channel,
    customerEmail: params.customerEmail?.trim().toLowerCase(),
    upiVpa: params.upiVpa,
    paymentMethod: params.paymentMethod || 'upi',
    issuedAt: nowIso,
    redeemed: false
  };

  ledger.gpayRewards.unshift(reward);
  if (ledger.gpayRewards.length > 2000) {
    ledger.gpayRewards = ledger.gpayRewards.slice(0, 2000);
  }
  saveLedger(ledger);
  return reward;
}

function enrichCampaignWithStats(campaign: CouponCampaign, ledger: CouponLedgerFile) {
  const codes = ledger.uniqueCodes.filter((u) => u.campaignId === campaign.id);
  const totalCodes = campaign.mode === 'unique_batch' ? codes.length : 1;
  const availableCodes =
    campaign.mode === 'unique_batch'
      ? codes.filter((u) => u.status === 'available').length
      : campaign.isActive
      ? 1
      : 0;
  const issuedCodes =
    campaign.mode === 'unique_batch'
      ? codes.filter((u) => u.status === 'issued_gpay').length
      : ledger.gpayRewards.filter((r) => r.campaignId === campaign.id).length;
  const redeemedCodes =
    campaign.mode === 'unique_batch'
      ? codes.filter((u) => u.status === 'redeemed').length
      : campaign.usageCount;

  return {
    ...campaign,
    isExpired: isCampaignExpired(campaign),
    stats: {
      totalCodes,
      availableCodes,
      issuedCodes,
      redeemedCodes
    }
  };
}

export function registerCouponRewardsRoutes(app: Express): void {
  // Ensure ledger initializes cleanly at startup
  loadLedger();

  // =========================================================================
  // PUBLIC / CONSUMER ROUTES
  // =========================================================================

  // Public list of active shared coupons (for Store/Events promo hints; NEVER leaks unique batch codes)
  app.get('/api/coupons/public', (req: Request, res: Response) => {
    const channel = req.query.channel === 'events' ? 'events' : req.query.channel === 'store' ? 'store' : 'all';
    const ledger = loadLedger();
    const list = ledger.campaigns
      .filter((c) => {
        if (!c.isActive || isCampaignExpired(c)) return false;
        if (c.mode !== 'shared') return false;
        if (channel !== 'all' && c.applicableTo !== 'both' && c.applicableTo !== channel) return false;
        return true;
      })
      .map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        discountType: c.discountType,
        amount: c.amount,
        minSpend: c.minSpend,
        maxDiscount: c.maxDiscount,
        description: c.description,
        applicableTo: c.applicableTo,
        includeInGPay: c.includeInGPay,
        expiresAt: c.expiresAt,
        highlightText: c.highlightText,
        isActive: c.isActive,
        usageCount: c.usageCount
      }));

    return res.json({ success: true, coupons: list });
  });

  // Public rate-limited coupon validator (works for both shared and single-use unique codes)
  app.post('/api/coupons/validate', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isCouponRateLimited(ip, 30, 60_000)) {
      return res.status(429).json({
        valid: false,
        error: 'Too many coupon attempts. Please wait a minute and try again.'
      });
    }

    const { code, channel = 'store', subtotal = 0, bypassMinSpend = false } = req.body || {};
    const safeChannel: 'store' | 'events' = channel === 'events' ? 'events' : 'store';
    const result = validateCouponCode(String(code || ''), safeChannel, Number(subtotal) || 0, Boolean(bypassMinSpend));

    if (!result.valid) {
      return res.status(200).json(result);
    }
    return res.status(200).json(result);
  });

  // Public rate-limited atomic redemption endpoint called upon Store or Event order completion
  app.post('/api/coupons/redeem', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isCouponRateLimited(ip, 20, 60_000)) {
      return res.status(429).json({
        success: false,
        error: 'Too many redemption attempts. Please retry shortly.'
      });
    }

    const { code, orderId, channel = 'store', subtotal = 0, customerEmail } = req.body || {};
    const cleanCode = String(code || '').trim().toUpperCase();
    const safeOrderId = String(orderId || '').trim().slice(0, 120);
    const safeChannel: 'store' | 'events' = channel === 'events' ? 'events' : 'store';

    if (!cleanCode || !safeOrderId) {
      return res.status(400).json({ success: false, error: 'Coupon code and orderId are required.' });
    }

    const ledger = loadLedger();

    // Idempotent check: if this order already redeemed this code, return success
    const alreadyLogged = ledger.redemptions.find(
      (r) => r.orderId === safeOrderId && r.code === cleanCode
    );
    if (alreadyLogged) {
      return res.json({ success: true, alreadyRedeemed: true, redemption: alreadyLogged });
    }

    const validation = validateCouponCode(cleanCode, safeChannel, Number(subtotal) || 0, true);
    if (!validation.valid || !validation.campaignId) {
      return res.status(400).json({ success: false, error: validation.error || 'Coupon invalid.' });
    }

    const nowIso = new Date().toISOString();
    const campaign = ledger.campaigns.find((c) => c.id === validation.campaignId);
    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Campaign not found.' });
    }

    if (validation.mode === 'unique_batch') {
      const rec = ledger.uniqueCodes.find((u) => u.code === cleanCode);
      if (!rec || rec.status === 'redeemed') {
        return res.status(409).json({ success: false, error: 'Coupon code has already been redeemed.' });
      }
      rec.status = 'redeemed';
      rec.redeemedOrderId = safeOrderId;
      rec.redeemedChannel = safeChannel;
      rec.redeemedByEmail = customerEmail ? String(customerEmail).trim().toLowerCase().slice(0, 160) : undefined;
      rec.redeemedAt = nowIso;
    }

    campaign.usageCount = (campaign.usageCount || 0) + 1;
    campaign.updatedAt = nowIso;

    // Mark matching customer reward as redeemed if applicable
    ledger.gpayRewards.forEach((rew) => {
      if (rew.code === cleanCode) {
        rew.redeemed = true;
      }
    });

    const entry: RedemptionLogEntry = {
      id: `red-${crypto.randomBytes(5).toString('hex')}`,
      code: cleanCode,
      campaignId: campaign.id,
      orderId: safeOrderId,
      channel: safeChannel,
      discountAmount: validation.discountAmount || 0,
      customerEmail: customerEmail ? String(customerEmail).trim().toLowerCase().slice(0, 160) : undefined,
      redeemedAt: nowIso
    };
    ledger.redemptions.unshift(entry);
    if (ledger.redemptions.length > 5000) {
      ledger.redemptions = ledger.redemptions.slice(0, 5000);
    }

    saveLedger(ledger);
    return res.json({ success: true, redemption: entry });
  });

  // =========================================================================
  // ADMIN ROUTES (Protected by requireAdmin())
  // =========================================================================

  // List all campaigns, stats, KPIs, and recent GPay reward issuances
  app.get('/api/coupons/admin/list', requireAdmin(), (_req: AuthenticatedRequest, res: Response) => {
    const ledger = loadLedger();
    const campaigns = ledger.campaigns.map((c) => enrichCampaignWithStats(c, ledger));

    const gpayIncludedCampaigns = campaigns.filter((c) => c.includeInGPay && c.isActive && !c.isExpired);
    const totalGPayIncludedCodes = gpayIncludedCampaigns.reduce((sum, c) => sum + c.stats.totalCodes, 0);
    const availableGPayUniqueCodes = gpayIncludedCampaigns
      .filter((c) => c.mode === 'unique_batch')
      .reduce((sum, c) => sum + c.stats.availableCodes, 0);
    const totalRedemptions = campaigns.reduce((sum, c) => sum + c.stats.redeemedCodes, 0);

    const sharedGPayCodes = gpayIncludedCampaigns.filter((c) => c.mode === 'shared').length;

    return res.json({
      success: true,
      campaigns,
      kpis: {
        totalCampaigns: campaigns.length,
        gpayIncludedCampaigns: gpayIncludedCampaigns.length,
        gpayExcludedCampaigns: campaigns.filter((c) => !c.includeInGPay).length,
        totalGPayIncludedCodes,
        availableGPayUniqueCodes,
        sharedGPayCodes,
        totalRedemptions
      },
      gpayPartnerProfile: ledger.gpayPartnerProfile || getDefaultPartnerProfile(),
      recentRedemptions: ledger.redemptions.slice(0, 25)
    });
  });

  // Update Vernunt's Google Pay for Business / Merchant Offers Partnership onboarding profile
  app.patch('/api/coupons/admin/gpay-partner-profile', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const ledger = loadLedger();
    const current = ledger.gpayPartnerProfile || getDefaultPartnerProfile();
    const allowedStatuses = new Set(['not_applied', 'submitted_gpay_console', 'partner_review', 'live_on_gpay']);

    const updated: GPayMerchantPartnerProfile = {
      legalBusinessName: typeof body.legalBusinessName === 'string' ? body.legalBusinessName.trim().slice(0, 140) : current.legalBusinessName,
      brandDisplayName: typeof body.brandDisplayName === 'string' ? body.brandDisplayName.trim().slice(0, 80) : current.brandDisplayName,
      gpayMerchantId: typeof body.gpayMerchantId === 'string' ? body.gpayMerchantId.trim().slice(0, 80) : current.gpayMerchantId,
      businessUpiVpa: typeof body.businessUpiVpa === 'string' ? body.businessUpiVpa.trim().slice(0, 100) : current.businessUpiVpa,
      gstin: typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase().slice(0, 25) : current.gstin,
      websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl.trim().slice(0, 200) : current.websiteUrl,
      supportEmail: typeof body.supportEmail === 'string' ? body.supportEmail.trim().slice(0, 120) : current.supportEmail,
      onboardingStatus: allowedStatuses.has(body.onboardingStatus) ? body.onboardingStatus : current.onboardingStatus,
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : current.notes,
      updatedAt: new Date().toISOString()
    };

    ledger.gpayPartnerProfile = updated;
    saveLedger(ledger);
    return res.json({ success: true, gpayPartnerProfile: updated });
  });

  // Create a Shared Promo Code OR Unique Bulk Batch with explicit includeInGPay control
  app.post('/api/coupons/admin/create', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const mode: CouponMode = body.mode === 'unique_batch' ? 'unique_batch' : 'shared';
    const rawCode = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const title = String(body.title || '').trim().slice(0, 140);
    const discountType: CouponDiscountType =
      body.discountType === 'fixed_cart' || body.discountType === 'free_shipping'
        ? body.discountType
        : 'percentage';
    const amount = discountType === 'free_shipping' ? 0 : Math.max(1, Math.min(100000, Number(body.amount) || 0));
    const minSpend = Math.max(0, Math.min(500000, Number(body.minSpend) || 0));
    const maxDiscount = body.maxDiscount ? Math.max(0, Math.min(100000, Number(body.maxDiscount))) : undefined;
    const applicableTo: CouponScope =
      body.applicableTo === 'store' || body.applicableTo === 'events' ? body.applicableTo : 'both';
    const includeInGPay = Boolean(body.includeInGPay);
    const description = String(body.description || '').trim().slice(0, 400);
    const expiresAt =
      typeof body.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt.trim())
        ? body.expiresAt.trim()
        : undefined;
    const batchSize =
      mode === 'unique_batch'
        ? Math.max(1, Math.min(1000, Math.floor(Number(body.batchSize) || 50)))
        : undefined;
    const maxRedemptions =
      mode === 'unique_batch'
        ? batchSize
        : body.maxRedemptions && Number(body.maxRedemptions) > 0
        ? Math.floor(Number(body.maxRedemptions))
        : undefined;

    if (!rawCode || rawCode.length < 3) {
      return res.status(400).json({
        success: false,
        error: mode === 'unique_batch'
          ? 'Please enter a valid code prefix (at least 3 alphanumeric characters, e.g. VERGPAY).'
          : 'Please enter a valid coupon code (at least 3 alphanumeric characters).'
      });
    }

    if (discountType === 'percentage' && amount > 100) {
      return res.status(400).json({
        success: false,
        error: 'Percentage discount cannot exceed 100%.'
      });
    }

    const ledger = loadLedger();

    if (mode === 'shared') {
      const duplicate = ledger.campaigns.some(
        (c) => c.mode === 'shared' && c.code.toUpperCase() === rawCode
      );
      if (duplicate) {
        return res.status(409).json({
          success: false,
          error: `Shared coupon code "${rawCode}" already exists.`
        });
      }
    }

    const nowIso = new Date().toISOString();
    const campaignId = `camp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const campaign: CouponCampaign = {
      id: campaignId,
      title: title || (mode === 'unique_batch' ? `${rawCode} Bulk Batch (${batchSize} Codes)` : `${rawCode} Promo Offer`),
      mode,
      code: rawCode,
      discountType,
      amount,
      minSpend,
      maxDiscount,
      description:
        description ||
        (discountType === 'percentage'
          ? `${amount}% Off${minSpend > 0 ? ` on orders above ₹${minSpend}` : ''}`
          : discountType === 'free_shipping'
          ? `Free Shipping${minSpend > 0 ? ` on orders above ₹${minSpend}` : ''}`
          : `Flat ₹${amount} Off${minSpend > 0 ? ` on orders above ₹${minSpend}` : ''}`),
      applicableTo,
      includeInGPay,
      isActive: true,
      expiresAt,
      maxRedemptions,
      usageCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      gpayLandingChannel: applicableTo === 'events' ? 'events' : 'store',
      highlightText: includeInGPay ? 'Google Pay Eligible' : undefined
    };

    const existingCodeSet = new Set(ledger.uniqueCodes.map((u) => u.code.toUpperCase()));
    ledger.campaigns.forEach((c) => {
      if (c.mode === 'shared') existingCodeSet.add(c.code.toUpperCase());
    });

    const newlyGeneratedCodes: UniqueCouponCodeRecord[] = [];
    if (mode === 'unique_batch' && batchSize) {
      for (let i = 0; i < batchSize; i++) {
        newlyGeneratedCodes.push({
          code: generateSecureCode(rawCode, existingCodeSet),
          campaignId,
          status: 'available'
        });
      }
      ledger.uniqueCodes.unshift(...newlyGeneratedCodes);
    }

    ledger.campaigns.unshift(campaign);
    saveLedger(ledger);

    return res.status(201).json({
      success: true,
      campaign: enrichCampaignWithStats(campaign, ledger),
      generatedCount: newlyGeneratedCodes.length,
      sampleCodes: newlyGeneratedCodes.slice(0, 5).map((u) => u.code)
    });
  });

  // Top up an existing unique_batch campaign with additional single-use codes
  app.post('/api/coupons/admin/:id/generate-more', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const campaignId = String(req.params.id || '').trim();
    const count = Math.max(1, Math.min(1000, Math.floor(Number(req.body?.count) || 50)));
    const ledger = loadLedger();
    const campaign = ledger.campaigns.find((c) => c.id === campaignId);

    if (!campaign || campaign.mode !== 'unique_batch') {
      return res.status(404).json({ success: false, error: 'Unique batch campaign not found.' });
    }

    const existingSet = new Set(ledger.uniqueCodes.map((u) => u.code.toUpperCase()));
    const added: UniqueCouponCodeRecord[] = [];
    for (let i = 0; i < count; i++) {
      added.push({
        code: generateSecureCode(campaign.code, existingSet),
        campaignId: campaign.id,
        status: 'available'
      });
    }

    ledger.uniqueCodes.unshift(...added);
    campaign.maxRedemptions = (campaign.maxRedemptions || 0) + added.length;
    campaign.updatedAt = new Date().toISOString();
    saveLedger(ledger);

    return res.json({
      success: true,
      addedCount: added.length,
      campaign: enrichCampaignWithStats(campaign, ledger)
    });
  });

  // Toggle Include/Exclude for Google Pay, active status, scope, or metadata
  app.patch('/api/coupons/admin/:id', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const campaignId = String(req.params.id || '').trim();
    const body = req.body || {};
    const ledger = loadLedger();
    const campaign = ledger.campaigns.find((c) => c.id === campaignId);

    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Coupon campaign not found.' });
    }

    if (typeof body.includeInGPay === 'boolean') {
      campaign.includeInGPay = body.includeInGPay;
    }
    if (typeof body.isActive === 'boolean') {
      campaign.isActive = body.isActive;
    }
    if (body.applicableTo === 'both' || body.applicableTo === 'store' || body.applicableTo === 'events') {
      campaign.applicableTo = body.applicableTo;
    }
    if (typeof body.description === 'string') {
      campaign.description = body.description.trim().slice(0, 400);
    }
    if (typeof body.expiresAt === 'string') {
      const trimmed = body.expiresAt.trim();
      campaign.expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
    }

    campaign.updatedAt = new Date().toISOString();
    saveLedger(ledger);

    return res.json({
      success: true,
      campaign: enrichCampaignWithStats(campaign, ledger)
    });
  });

  // Delete a campaign and its unused unique codes
  app.delete('/api/coupons/admin/:id', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const campaignId = String(req.params.id || '').trim();
    const ledger = loadLedger();
    const idx = ledger.campaigns.findIndex((c) => c.id === campaignId);
    if (idx === -1) {
      return res.status(404).json({ success: false, error: 'Coupon campaign not found.' });
    }
    ledger.campaigns.splice(idx, 1);
    ledger.uniqueCodes = ledger.uniqueCodes.filter((u) => u.campaignId !== campaignId);
    saveLedger(ledger);
    return res.json({ success: true });
  });

  // Inspect unique codes inside a batch
  app.get('/api/coupons/admin/:id/codes', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const campaignId = String(req.params.id || '').trim();
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
    const ledger = loadLedger();
    const campaign = ledger.campaigns.find((c) => c.id === campaignId);
    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Campaign not found.' });
    }
    const codes = ledger.uniqueCodes
      .filter((u) => u.campaignId === campaignId)
      .slice(0, limit);
    return res.json({ success: true, codes, total: ledger.uniqueCodes.filter((u) => u.campaignId === campaignId).length });
  });

  // Export Google Pay India Rewards Partner CSV — STRICTLY exports ONLY includeInGPay === true coupons!
  app.get('/api/coupons/admin/export-gpay-csv', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const ledger = loadLedger();
    const targetCampaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId.trim() : '';

    const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'app.vernunt.com';
    const origin = `${protocol}://${host}`;

    const eligibleCampaigns = ledger.campaigns.filter((c) => {
      if (!c.includeInGPay || !c.isActive || isCampaignExpired(c)) return false;
      if (targetCampaignId && c.id !== targetCampaignId) return false;
      return true;
    });

    const headers = [
      'Unique_Coupon_Code',
      'Campaign_Title',
      'Code_Mode',
      'Discount_Type',
      'Discount_Value',
      'Min_Spend_INR',
      'Max_Discount_INR',
      'Applicable_On',
      'Expiry_Date',
      'Deep_Link_URL',
      'Terms_URL',
      'Code_Status'
    ];

    const rows: string[] = [headers.join(',')];

    for (const camp of eligibleCampaigns) {
      const termsUrl = camp.gpayTermsUrl || `${origin}/?tab=store&terms=gpay_coupons`;
      const applicableLabel =
        camp.applicableTo === 'both'
          ? 'Store & Events'
          : camp.applicableTo === 'store'
          ? 'Vernunt Store'
          : 'Vernunt Events';

      if (camp.mode === 'unique_batch') {
        const availableOrIssued = ledger.uniqueCodes.filter(
          (u) => u.campaignId === camp.id && u.status !== 'redeemed' && u.status !== 'expired'
        );
        for (const rec of availableOrIssued) {
          rows.push(
            [
              rec.code,
              camp.title,
              'SINGLE_USE_UNIQUE',
              camp.discountType,
              camp.amount,
              camp.minSpend || 0,
              camp.maxDiscount || '',
              applicableLabel,
              camp.expiresAt || '2027-12-31',
              buildDeepLink(origin, rec.code, camp),
              termsUrl,
              rec.status.toUpperCase()
            ]
              .map(escapeCsvCell)
              .join(',')
          );
        }
      } else {
        rows.push(
          [
            camp.code,
            camp.title,
            'SHARED_PROMO',
            camp.discountType,
            camp.amount,
            camp.minSpend || 0,
            camp.maxDiscount || '',
            applicableLabel,
            camp.expiresAt || '2027-12-31',
            buildDeepLink(origin, camp.code, camp),
            termsUrl,
            'ACTIVE'
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }
    }

    const csvContent = rows.join('\n');
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = targetCampaignId
      ? `vernunt-gpay-coupons-${targetCampaignId}-${dateStamp}.csv`
      : `vernunt-google-pay-rewards-coupons-${dateStamp}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csvContent);
  });

  // Export Google Pay Merchant Partnership Offer Feed JSON Package (for Google Pay Brand Offers onboarding)
  app.get('/api/coupons/admin/export-gpay-partner-kit', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    const ledger = loadLedger();
    const profile = ledger.gpayPartnerProfile || getDefaultPartnerProfile();
    const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'app.vernunt.com';
    const origin = profile.websiteUrl || `${protocol}://${host}`;

    const eligibleCampaigns = ledger.campaigns.filter(
      (c) => c.includeInGPay && c.isActive && !isCampaignExpired(c)
    );

    const partnerOffers = eligibleCampaigns.map((camp) => {
      const codes =
        camp.mode === 'unique_batch'
          ? ledger.uniqueCodes
              .filter((u) => u.campaignId === camp.id && u.status !== 'redeemed' && u.status !== 'expired')
              .map((u) => ({
                code: u.code,
                deepLinkUrl: buildDeepLink(origin, u.code, camp)
              }))
          : [
              {
                code: camp.code,
                deepLinkUrl: buildDeepLink(origin, camp.code, camp)
              }
            ];

      return {
        offerId: camp.id,
        title: camp.title,
        description: camp.description,
        distributionMode: camp.mode === 'unique_batch' ? 'SINGLE_USE_UNIQUE_BATCH' : 'SHARED_PROMO_CODE',
        discountType: camp.discountType,
        discountValue: camp.amount,
        maxDiscountInr: camp.maxDiscount || null,
        minSpendInr: camp.minSpend || 0,
        applicableOn: camp.applicableTo,
        expiresAt: camp.expiresAt || '2027-12-31',
        totalAvailableCodes: codes.length,
        redemptionEndpoint: `${origin}/api/coupons/validate`,
        codes
      };
    });

    const payload = {
      schema: 'vernunt.gpay.merchant_offers.v1',
      generatedAt: new Date().toISOString(),
      merchantProfile: profile,
      redemptionIntegration: {
        autoApplyUrlPattern: `${origin}/?coupon={COUPON_CODE}&utm_source=gpay_rewards`,
        supportedChannels: ['store', 'events'],
        validationApi: `${origin}/api/coupons/validate`
      },
      activeGPayOffersCount: partnerOffers.length,
      offers: partnerOffers
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="vernunt-gpay-merchant-partner-kit-${dateStamp}.json"`);
    return res.status(200).send(JSON.stringify(payload, null, 2));
  });

  console.log('[Coupons & GPay Partner Hub] Engine initialized (/api/coupons/validate, /api/coupons/redeem, /api/coupons/admin/*)');
}
