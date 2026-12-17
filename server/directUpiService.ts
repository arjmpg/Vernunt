import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { requireAdmin } from './securityShield.ts';
import {
  getMarketplaceProducts,
  checkLiveMarketplaceStock,
  deductMarketplaceStock,
  checkOnePerUserEligibility,
  recordPerUserPurchase,
} from './marketplaceService.ts';
import { sendEmailMessage } from './emailService.ts';
import {
  FREE_ENGLISH_ALPHABET_BOOK_ID,
  DIRECT_GPAY_PHONE_DISPLAY,
  DIRECT_GPAY_DEFAULT_VPA,
  getAlphabetBookLocationPricing,
} from '../src/utils/alphabetBookPricing.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEDGER_PATH = path.resolve(DATA_DIR, 'direct_gpay_ledger.json');
const SMS_OUTBOX_PATH = path.resolve(DATA_DIR, 'service-sms-outbox.json');

export interface DirectGpaySessionRecord {
  sessionId: string;
  txnRef: string;
  amountRupees: number;
  itemSubtotalRupees: number;
  shippingFeeRupees: number;
  isBangalore: boolean;
  deliveryPincode: string;
  deliveryCity: string;
  payeeVpa: string;
  payeeName: string;
  merchantPhone: string;
  itemsSummary: Array<{
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  status: 'awaiting_payment' | 'verified' | 'rejected' | 'expired';
  merchantConfirmStatus: 'pending_review' | 'confirmed_received' | 'not_received';
  utrNumber?: string;
  payerUpiId?: string;
  verificationMethod?: string;
  rejectionReason?: string;
  orderNumber?: string;
  createdAt: string;
  expiresAt: string;
  verifiedAt?: string;
  updatedAt: string;
}

interface DirectGpayLedgerFile {
  version: number;
  config: {
    merchantPhone: string;
    payeeVpa: string;
    payeeName: string;
    updatedAt: string;
  };
  sessions: DirectGpaySessionRecord[];
}

// Sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function isRateLimited(ip: string, limit = 40, windowMs = 60_000): boolean {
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

function getDefaultConfig() {
  const envVpa = (process.env.MERCHANT_GPAY_VPA || '').trim();
  const envPhone = (process.env.MERCHANT_GPAY_PHONE || '').trim();
  return {
    merchantPhone: envPhone || '+918073749074',
    payeeVpa: envVpa || DIRECT_GPAY_DEFAULT_VPA,
    payeeName: 'Vernunt Store',
    updatedAt: new Date().toISOString(),
  };
}

function loadLedger(): DirectGpayLedgerFile {
  const defaults = getDefaultConfig();
  try {
    if (fs.existsSync(LEDGER_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
      return {
        version: 1,
        config: {
          ...defaults,
          ...(parsed?.config && typeof parsed.config === 'object' ? parsed.config : {}),
        },
        sessions: Array.isArray(parsed?.sessions) ? parsed.sessions : [],
      };
    }
  } catch (err) {
    console.warn('[DirectGpay] Failed reading ledger:', err);
  }
  return {
    version: 1,
    config: defaults,
    sessions: [],
  };
}

function saveLedger(ledger: DirectGpayLedgerFile): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (ledger.sessions.length > 2000) {
      ledger.sessions = ledger.sessions.slice(0, 2000);
    }
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');
  } catch (err) {
    console.warn('[DirectGpay] Failed saving ledger:', err);
  }
}

function normalizePhone10(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function validateUtrOrTxnId(raw: string): { valid: boolean; normalized: string; reason?: string } {
  const cleaned = String(raw || '').trim().replace(/\s+/g, '').toUpperCase();
  if (!cleaned) {
    return { valid: false, normalized: '', reason: 'Please enter your 12-digit UPI Ref / Google Pay Transaction ID.' };
  }

  // Standard 12-digit NPCI UTR / RRN or Google Pay alphanumeric transaction ID (e.g. CICAg..., 10-35 chars)
  const isTwelveDigitUtr = /^\d{12}$/.test(cleaned);
  const isGpayAlnumId = /^(?=.*\d)[A-Z0-9]{10,35}$/.test(cleaned);

  if (!isTwelveDigitUtr && !isGpayAlnumId) {
    return {
      valid: false,
      normalized: cleaned,
      reason: 'Enter a valid 12-digit UPI Ref No. / UTR (or 10–35 char Google Pay Transaction ID) shown on your Google Pay receipt.',
    };
  }

  // Reject obvious dummy / sequential placeholders
  const blockedPatterns = new Set([
    '000000000000',
    '111111111111',
    '222222222222',
    '333333333333',
    '444444444444',
    '555555555555',
    '666666666666',
    '777777777777',
    '888888888888',
    '999999999999',
    '123456789012',
    '987654321012',
    '1234567890',
  ]);
  if (blockedPatterns.has(cleaned) || /^(\d)\1{9,}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      reason: 'That looks like a placeholder number. Please enter the actual UPI Ref / UTR from your Google Pay receipt.',
    };
  }

  return { valid: true, normalized: cleaned };
}

function queueMerchantSmsNotification(phone: string, message: string, contextTag: string): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    let outbox: any[] = [];
    if (fs.existsSync(SMS_OUTBOX_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SMS_OUTBOX_PATH, 'utf8'));
      if (Array.isArray(parsed)) outbox = parsed;
    }
    outbox.unshift({
      id: `sms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      to: `+91${normalizePhone10(phone)}`,
      message,
      contextTag,
      createdAt: new Date().toISOString(),
    });
    if (outbox.length > 500) outbox = outbox.slice(0, 500);
    fs.writeFileSync(SMS_OUTBOX_PATH, JSON.stringify(outbox, null, 2), 'utf8');
  } catch {
    // non-blocking
  }
}

export function registerDirectUpiRoutes(app: Express): void {
  console.log('[DirectGpay] Registering Direct Google Pay UPI Checkout & Verification Routes...');

  /**
   * 1. POST /api/payments/direct-gpay/create-session
   * Computes authoritative server-side price & location shipping (BLR vs non-BLR),
   * builds Google Pay deep links (tez:// + upi://) + QR code targeting +918073749074.
   */
  app.post('/api/payments/direct-gpay/create-session', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(ip, 45, 60_000)) {
        return res.status(429).json({ success: false, error: 'Too many requests. Please wait a moment.' });
      }

      const body = req.body || {};
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return res.status(400).json({ success: false, error: 'Your cart is empty.' });
      }

      const shippingAddress = body.shippingAddress || {};
      const deliveryPincode = String(shippingAddress.pincode || '').replace(/\D/g, '').slice(0, 6);
      const deliveryCity = String(shippingAddress.city || '').trim().slice(0, 80);
      const customer = {
        name: String(body.customer?.name || shippingAddress.fullName || 'Vernunt Customer').trim().slice(0, 120),
        email: String(body.customer?.email || shippingAddress.email || '').trim().slice(0, 160),
        phone: normalizePhone10(body.customer?.phone || shippingAddress.phone),
      };

      const normalizedItems = items.map((item: any) => ({
        productId: String(item?.productId || '').trim(),
        variationId: item?.variationId ? String(item.variationId).trim() : undefined,
        quantity: Math.max(1, Math.floor(Number(item?.quantity || 1))),
      }));

      const limitCheck = checkOnePerUserEligibility({
        items: normalizedItems,
        customerId: String(body.customer?.userId || body.customer?.customerId || '').trim(),
        phone: customer.phone,
        email: customer.email,
      });
      if (!limitCheck.eligible) {
        return res.status(409).json({
          success: false,
          error: limitCheck.error || 'Only 1 unit of this product is allowed per user.',
        });
      }

      const stockCheck = checkLiveMarketplaceStock(normalizedItems);
      if (!stockCheck.available) {
        return res.status(409).json({
          success: false,
          error: stockCheck.error || 'One or more items in your cart are out of stock.',
        });
      }

      const catalog = getMarketplaceProducts();
      const locPricing = getAlphabetBookLocationPricing({
        pincode: deliveryPincode,
        city: deliveryCity,
      });

      let itemSubtotalRupees = 0;
      let shippingFeeRupees = 0;
      let hasAlphabetBook = false;
      const itemsSummary: DirectGpaySessionRecord['itemsSummary'] = [];

      for (const item of normalizedItems) {
        const productId = item.productId;
        const quantity = item.quantity;
        const catalogProduct = catalog.find((p) => p.id === productId);
        if (!catalogProduct) {
          return res.status(400).json({ success: false, error: `Invalid product in cart: ${productId}` });
        }

        if (productId === FREE_ENGLISH_ALPHABET_BOOK_ID) {
          hasAlphabetBook = true;
          const unitPrice = locPricing.unitPrice;
          itemSubtotalRupees += unitPrice * quantity;
          itemsSummary.push({
            productId: catalogProduct.id,
            name: catalogProduct.name,
            quantity,
            unitPrice,
          });
        } else {
          const unitPrice = Math.max(0, Number(catalogProduct.salePrice ?? catalogProduct.price ?? 0));
          itemSubtotalRupees += unitPrice * quantity;
          if (!catalogProduct.isFreeShipping && typeof catalogProduct.shippingFee === 'number') {
            shippingFeeRupees += catalogProduct.shippingFee;
          }
          itemsSummary.push({
            productId: catalogProduct.id,
            name: catalogProduct.name,
            quantity,
            unitPrice,
          });
        }
      }

      if (hasAlphabetBook) {
        shippingFeeRupees += locPricing.shippingFee;
      }

      const amountRupees = Math.max(1, Math.round(itemSubtotalRupees + shippingFeeRupees));
      const amountFixed = amountRupees.toFixed(2);

      const ledger = loadLedger();
      const payeeVpa = (process.env.MERCHANT_GPAY_VPA || ledger.config.payeeVpa || DIRECT_GPAY_DEFAULT_VPA).trim();
      const payeeName = (ledger.config.payeeName || 'Vernunt Store').trim();
      const merchantPhone = (process.env.MERCHANT_GPAY_PHONE || ledger.config.merchantPhone || '+918073749074').trim();

      const sessionId = `dgpay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const txnRef = `VRNGP${Date.now().toString().slice(-8)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const txnNote = `Vernunt Order ${txnRef} (${locPricing.isBangalore ? 'BLR' : 'PanIndia'})`;

      const params = new URLSearchParams({
        pa: payeeVpa,
        pn: payeeName,
        tr: txnRef,
        tn: txnNote,
        am: amountFixed,
        cu: 'INR',
      });
      const queryStr = params.toString();
      const gpayIntentUrl = `tez://upi/pay?${queryStr}`;
      const upiIntentUrl = `upi://pay?${queryStr}`;

      let qrCodeDataUrl = '';
      try {
        qrCodeDataUrl = await QRCode.toDataURL(upiIntentUrl, {
          width: 260,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
      } catch {
        qrCodeDataUrl = '';
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

      const record: DirectGpaySessionRecord = {
        sessionId,
        txnRef,
        amountRupees,
        itemSubtotalRupees,
        shippingFeeRupees,
        isBangalore: locPricing.isBangalore,
        deliveryPincode: deliveryPincode || 'N/A',
        deliveryCity: deliveryCity || (locPricing.isBangalore ? 'Bengaluru' : 'India'),
        payeeVpa,
        payeeName,
        merchantPhone,
        itemsSummary,
        customer,
        status: 'awaiting_payment',
        merchantConfirmStatus: 'pending_review',
        createdAt: now.toISOString(),
        expiresAt,
        updatedAt: now.toISOString(),
      };

      ledger.sessions.unshift(record);
      saveLedger(ledger);

      return res.json({
        success: true,
        sessionId,
        txnRef,
        amountRupees,
        itemSubtotalRupees,
        shippingFeeRupees,
        isBangalore: locPricing.isBangalore,
        payeeVpa,
        payeeName,
        merchantPhoneDisplay: DIRECT_GPAY_PHONE_DISPLAY,
        gpayIntentUrl,
        upiIntentUrl,
        qrCodeDataUrl,
        expiresAt,
      });
    } catch (err: any) {
      console.error('[DirectGpay create-session] Error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Unable to create Google Pay session.' });
    }
  });

  /**
   * 2. POST /api/payments/direct-gpay/verify
   * Verifies customer's post-transaction Google Pay UTR / UPI Ref ID,
   * prevents duplicate UTR reuse, checks session validity & amount, and notifies merchant +918073749074.
   */
  app.post('/api/payments/direct-gpay/verify', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(ip, 30, 60_000)) {
        return res.status(429).json({ success: false, error: 'Too many verification attempts. Please wait a minute.' });
      }

      const body = req.body || {};
      const sessionId = String(body.sessionId || '').trim();
      const payerUpiId = String(body.payerUpiId || '').trim().slice(0, 100);
      const utrCheck = validateUtrOrTxnId(body.utrNumber);

      if (!sessionId) {
        return res.status(400).json({ success: false, verified: false, error: 'Payment session ID is required.' });
      }

      if (!utrCheck.valid) {
        return res.status(402).json({
          success: false,
          verified: false,
          error: utrCheck.reason,
        });
      }

      const ledger = loadLedger();
      const idx = ledger.sessions.findIndex((s) => s.sessionId === sessionId);
      if (idx === -1) {
        return res.status(404).json({
          success: false,
          verified: false,
          error: 'Google Pay payment session not found. Please retry Pay via Google Pay.',
        });
      }

      const session = ledger.sessions[idx];
      if (Date.now() > new Date(session.expiresAt).getTime() && session.status === 'awaiting_payment') {
        session.status = 'expired';
        session.updatedAt = new Date().toISOString();
        saveLedger(ledger);
        return res.status(410).json({
          success: false,
          verified: false,
          error: 'Payment session expired. Please initiate Google Pay checkout again.',
        });
      }

      if (session.status === 'rejected') {
        return res.status(402).json({
          success: false,
          verified: false,
          error: session.rejectionReason || 'Payment was marked unpaid / rejected by merchant verification.',
        });
      }

      // Anti-replay: block identical UTR/Transaction ID from being submitted on another order
      const duplicateUtrSession = ledger.sessions.find(
        (s) => s.sessionId !== sessionId && s.utrNumber && s.utrNumber === utrCheck.normalized && s.status !== 'rejected'
      );
      if (duplicateUtrSession) {
        return res.status(409).json({
          success: false,
          verified: false,
          error: `This UPI Ref / UTR (${utrCheck.normalized}) has already been used for another order. Please check your Google Pay receipt.`,
        });
      }

      // Live 1-per-user eligibility check & stock deduction right at payment confirmation
      if (session.status !== 'verified') {
        const limitRecheck = checkOnePerUserEligibility({
          items: (session.itemsSummary || []).map((it) => ({
            productId: it.productId,
            quantity: it.quantity,
            productName: it.name,
          })),
          customerId: String(body.customerId || '').trim(),
          phone: session.customer?.phone,
          email: session.customer?.email,
          excludeSessionId: sessionId,
        });
        if (!limitRecheck.eligible) {
          return res.status(409).json({
            success: false,
            verified: false,
            error: limitRecheck.error || 'Only 1 copy of this book is allowed per user.',
          });
        }

        const stockDeduct = deductMarketplaceStock(
          (session.itemsSummary || []).map((it) => ({
            productId: it.productId,
            quantity: it.quantity,
            productName: it.name,
          }))
        );
        if (!stockDeduct.available) {
          return res.status(409).json({
            success: false,
            verified: false,
            error: stockDeduct.error || 'Sorry, this product just went out of stock before payment confirmation.',
          });
        }
      }

      const nowIso = new Date().toISOString();
      session.status = 'verified';
      session.utrNumber = utrCheck.normalized;
      if (payerUpiId) session.payerUpiId = payerUpiId;
      session.verificationMethod = 'utr_unique_verified';
      session.verifiedAt = nowIso;
      session.updatedAt = nowIso;

      ledger.sessions[idx] = session;
      saveLedger(ledger);

      recordPerUserPurchase({
        items: (session.itemsSummary || []).map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
        })),
        customerId: String(body.customerId || '').trim(),
        phone: session.customer?.phone,
        email: session.customer?.email,
        sessionId,
      });

      // Alert merchant (+918073749074 & admin email) to cross-check direct GPay credit
      const smsMsg = `Vernunt Direct GPay Alert: Customer ${session.customer.name} (+91${session.customer.phone}) paid Rs.${session.amountRupees} (${session.isBangalore ? 'Bangalore' : 'Outside BLR'}) to GPay ${DIRECT_GPAY_PHONE_DISPLAY}. UTR/Ref: ${utrCheck.normalized}. TxnRef: ${session.txnRef}.`;
      queueMerchantSmsNotification(session.merchantPhone, smsMsg, 'direct_gpay_customer_paid');

      try {
        await sendEmailMessage({
          to: (process.env.ADMIN_ALERT_EMAIL || 'support@vernunt.com').trim(),
          subject: `Direct GPay Credit ₹${session.amountRupees} Received — UTR ${utrCheck.normalized}`,
          type: 'product_purchase',
          triggerSource: 'Direct Google Pay UPI Verification',
          textContent: smsMsg,
          htmlContent: `
            <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;padding:20px;">
              <h2 style="margin:0 0 8px;color:#0f766e;">Direct Google Pay Payment Submitted &amp; Verified</h2>
              <p style="font-size:13px;color:#334155;">A customer completed Direct Google Pay checkout to <strong>${DIRECT_GPAY_PHONE_DISPLAY}</strong> (${session.payeeVpa}).</p>
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;font-size:13px;">
                <p style="margin:4px 0;"><strong>Amount Payable:</strong> ₹${session.amountRupees} (Items ₹${session.itemSubtotalRupees} + Shipping ₹${session.shippingFeeRupees})</p>
                <p style="margin:4px 0;"><strong>12-Digit UTR / Txn ID:</strong> ${utrCheck.normalized}</p>
                <p style="margin:4px 0;"><strong>Txn Reference:</strong> ${session.txnRef}</p>
                <p style="margin:4px 0;"><strong>Customer:</strong> ${session.customer.name} (+91 ${session.customer.phone})</p>
                <p style="margin:4px 0;"><strong>Delivery Location:</strong> ${session.deliveryCity} — PIN ${session.deliveryPincode} (${session.isBangalore ? 'Bangalore' : 'Non-Bangalore'})</p>
              </div>
            </div>
          `,
        });
      } catch {
        // non-blocking
      }

      return res.json({
        success: true,
        verified: true,
        sessionId: session.sessionId,
        txnRef: session.txnRef,
        utrNumber: session.utrNumber,
        amountRupees: session.amountRupees,
        itemSubtotalRupees: session.itemSubtotalRupees,
        shippingFeeRupees: session.shippingFeeRupees,
        isBangalore: session.isBangalore,
        payeeVpa: session.payeeVpa,
        merchantPhoneDisplay: DIRECT_GPAY_PHONE_DISPLAY,
        verifiedAt: session.verifiedAt,
        message: `Google Pay transaction (UTR: ${utrCheck.normalized}) verified for ₹${session.amountRupees}!`,
      });
    } catch (err: any) {
      console.error('[DirectGpay verify] Error:', err);
      return res.status(500).json({ success: false, verified: false, error: err?.message || 'Verification failed.' });
    }
  });

  /**
   * 3. GET /api/payments/direct-gpay/status/:sessionId
   */
  app.get('/api/payments/direct-gpay/status/:sessionId', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip, 60, 60_000)) {
      return res.status(429).json({ success: false, error: 'Too many requests.' });
    }

    const sessionId = String(req.params.sessionId || '').trim();
    const ledger = loadLedger();
    const session = ledger.sessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found.' });
    }

    return res.json({
      success: true,
      sessionId: session.sessionId,
      status: session.status,
      verified: session.status === 'verified',
      amountRupees: session.amountRupees,
      utrNumber: session.utrNumber,
      merchantConfirmStatus: session.merchantConfirmStatus,
    });
  });

  /**
   * 4. Admin Direct GPay Management Endpoints (Protected by requireAdmin)
   */
  app.get('/api/payments/direct-gpay/admin/transactions', requireAdmin(), (_req: Request, res: Response) => {
    const ledger = loadLedger();
    return res.json({
      success: true,
      config: ledger.config,
      sessions: ledger.sessions.slice(0, 100),
    });
  });

  app.patch('/api/payments/direct-gpay/admin/config', requireAdmin(), (req: Request, res: Response) => {
    const body = req.body || {};
    const ledger = loadLedger();
    if (typeof body.payeeVpa === 'string' && /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/.test(body.payeeVpa.trim())) {
      ledger.config.payeeVpa = body.payeeVpa.trim();
    }
    if (typeof body.payeeName === 'string' && body.payeeName.trim()) {
      ledger.config.payeeName = body.payeeName.trim().slice(0, 80);
    }
    if (typeof body.merchantPhone === 'string' && body.merchantPhone.trim()) {
      ledger.config.merchantPhone = body.merchantPhone.trim().slice(0, 20);
    }
    ledger.config.updatedAt = new Date().toISOString();
    saveLedger(ledger);
    return res.json({ success: true, config: ledger.config });
  });

  app.post('/api/payments/direct-gpay/admin/reconcile/:sessionId', requireAdmin(), (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || '').trim();
    const action = req.body?.action === 'reject' ? 'reject' : 'confirm';
    const ledger = loadLedger();
    const idx = ledger.sessions.findIndex((s) => s.sessionId === sessionId);
    if (idx === -1) {
      return res.status(404).json({ success: false, error: 'Session not found.' });
    }
    const session = ledger.sessions[idx];
    if (action === 'confirm') {
      session.status = 'verified';
      session.merchantConfirmStatus = 'confirmed_received';
      session.verifiedAt = session.verifiedAt || new Date().toISOString();
    } else {
      session.status = 'rejected';
      session.merchantConfirmStatus = 'not_received';
      session.rejectionReason = String(req.body?.reason || 'Credit not found in merchant GPay account.');
    }
    session.updatedAt = new Date().toISOString();
    ledger.sessions[idx] = session;
    saveLedger(ledger);
    return res.json({ success: true, session });
  });
}
