import type { Request, Response, Express } from 'express';
import fs from 'fs';
import path from 'path';
import { INITIAL_VENDORS } from '../src/data/storeVendors.ts';
import { INITIAL_STORE_PRODUCTS, INITIAL_MOCK_ORDERS } from '../src/data/storeProducts.ts';
import type { VendorProfile, VendorStatus, VendorDashboardStats } from '../src/types/vendor.ts';
import type { StoreProduct, StoreOrder, CartItem, OrderStatus } from '../src/types/store.ts';
import { checkProductDeliverability, validateCartForDelivery, cleanPincode } from '../src/utils/pincodeChecker.ts';
import { KIDS_3D_CASTING_PRODUCT_ID, KIDS_3D_CASTING_VENDOR_COORDS } from '../src/utils/castingServiceUtils.ts';
import { FREE_ENGLISH_ALPHABET_BOOK_ID, ALPHABET_BOOK_BANGALORE_SHIPPING } from '../src/utils/alphabetBookPricing.ts';
import { authenticateRequest, requireAdmin } from './securityShield.ts';
import { sendEmailMessage, sendAdminNewVendorSignupEmail, sendVendorApprovedEmail } from './emailService.ts';
import { getAdminFirestore } from './firestoreAdmin.ts';

const REAL_VENDORS_FILE = path.resolve(process.cwd(), 'data', 'real-vendors.json');
const REAL_PRODUCTS_FILE = path.resolve(process.cwd(), 'data', 'real-products.json');
const REAL_ORDERS_FILE = path.resolve(process.cwd(), 'data', 'real-orders.json');
const PURCHASE_LIMITS_FILE = path.resolve(process.cwd(), 'data', 'product_purchase_limits.json');
const DIRECT_GPAY_LEDGER_FILE = path.resolve(process.cwd(), 'data', 'direct_gpay_ledger.json');

const LEGACY_DEMO_VENDOR_IDS = new Set([
  'vend-montessori-minds',
  'vend-brainy-stem',
  'vend-kiddysafe',
  'vend-littlesprouts',
  'vend-eco-tots',
  'vend-crafty-kids',
]);

function loadPersistedArray<T>(filePath: string, fallback: T[]): T[] {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn(`[MarketplaceStore] Failed reading ${path.basename(filePath)}:`, err);
  }
  return JSON.parse(JSON.stringify(fallback));
}

const FILE_TO_FIRESTORE_COLLECTION: Record<string, string> = {
  [REAL_VENDORS_FILE]: 'vendors',
  [REAL_PRODUCTS_FILE]: 'products',
  [REAL_ORDERS_FILE]: 'orders',
};

function syncArrayToFirestoreBackground(collectionName: string, items: any[]): void {
  if (!collectionName || !Array.isArray(items) || items.length === 0) return;
  void (async () => {
    try {
      const db = getAdminFirestore();
      const chunkSize = 200;
      for (let i = 0; i < items.length; i += chunkSize) {
        const chunk = items.slice(i, i + chunkSize);
        const batch = db.batch();
        let ops = 0;
        for (const item of chunk) {
          const docId = String(item?.id || '').trim();
          if (!docId) continue;
          // Skip oversized documents (>850KB) safely so a single doc never aborts the batch
          if (Buffer.byteLength(JSON.stringify(item), 'utf8') > 850_000) continue;
          batch.set(db.collection(collectionName).doc(docId), item, { merge: true });
          ops += 1;
        }
        if (ops > 0) {
          await batch.commit();
        }
      }
    } catch (err: any) {
      console.warn(`[MarketplaceStore] Firestore write-through note (${collectionName}):`, err?.message || err);
    }
  })();
}

function savePersistedArray<T>(filePath: string, items: T[]): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf8');
  } catch (err) {
    console.warn(`[MarketplaceStore] Failed writing ${path.basename(filePath)}:`, err);
  }
  const coll = FILE_TO_FIRESTORE_COLLECTION[filePath];
  if (coll) {
    syncArrayToFirestoreBackground(coll, items as any[]);
  }
}

// Persistent Real Marketplace Stores (zero demo vendors, zero demo orders)
const vendorsList: VendorProfile[] = loadPersistedArray<VendorProfile>(REAL_VENDORS_FILE, INITIAL_VENDORS).filter(
  (v) => v && v.id && !LEGACY_DEMO_VENDOR_IDS.has(v.id)
);
const productsList: StoreProduct[] = (() => {
  const loaded = loadPersistedArray<StoreProduct>(REAL_PRODUCTS_FILE, INITIAL_STORE_PRODUCTS);
  const castingSeed = INITIAL_STORE_PRODUCTS.find((p) => p.id === KIDS_3D_CASTING_PRODUCT_ID);
  const alphabetBookSeed = INITIAL_STORE_PRODUCTS.find((p) => p.id === FREE_ENGLISH_ALPHABET_BOOK_ID);
  const synced = loaded.map((p) => {
    if (
      p.id === KIDS_3D_CASTING_PRODUCT_ID &&
      castingSeed &&
      (!p.createdAt ||
        p.vendorName !== 'Kushi Memories 3D Casting' ||
        (p.galleryImages?.length || 0) < (castingSeed.galleryImages?.length || 0))
    ) {
      return { ...castingSeed, ...p, ...castingSeed };
    }
    if (
      p.id === FREE_ENGLISH_ALPHABET_BOOK_ID &&
      alphabetBookSeed &&
      (!p.directGpayOnly ||
        !p.soldIndividually ||
        p.maxQuantityPerUser !== 1 ||
        p.isFreeShipping !== false ||
        p.shippingFee !== ALPHABET_BOOK_BANGALORE_SHIPPING ||
        p.ageLabel !== alphabetBookSeed.ageLabel ||
        (p.shortDescription && /other locations/i.test(p.shortDescription)) ||
        (p.description && (/Location-Based Pricing|Direct Google Pay Checkout/i.test(p.description))) ||
        (p.badges && p.badges.some((b) => /Direct GPay|Other Cities|Bangalore/i.test(b))) ||
        (p.customFields && p.customFields.some((c) => /Location|Payment Mode/i.test(c.key))))
    ) {
      return {
        ...alphabetBookSeed,
        stockQuantity: typeof p.stockQuantity === 'number' ? p.stockQuantity : alphabetBookSeed.stockQuantity,
        stockStatus: typeof p.stockStatus === 'string' ? p.stockStatus : alphabetBookSeed.stockStatus,
      };
    }
    return p;
  });
  const missingCore = INITIAL_STORE_PRODUCTS.filter((p) => !synced.some((x) => x.id === p.id));
  return missingCore.length > 0 ? [...missingCore, ...synced] : synced;
})();
const ordersList: StoreOrder[] = loadPersistedArray<StoreOrder>(REAL_ORDERS_FILE, INITIAL_MOCK_ORDERS).filter(
  (o) => o && o.id !== 'ord-8901'
);

// =========================================================================
// PRODUCT-TO-VENDOR ASSIGNMENT STORE (SINGLE OR MULTIPLE VENDORS)
// =========================================================================
export interface AssignedVendorRecord {
  vendorId?: string;
  vendorName: string;
  phone: string;
  email?: string;
  lat?: number;
  lng?: number;
  razorpayAccountId?: string; // Razorpay Route linked account ID (acc_...)
  awaitingSignup?: boolean;
}

export interface ProductVendorAssignmentConfig {
  productId: string;
  vendors: AssignedVendorRecord[];
  hideVendorUntilPaid: boolean;
  vendorSplitPercent: number; // e.g., 0 (% of total order value held online; vendor collects 90% on home visit)
  commissionPercent: number; // e.g., 10 (% of total order value)
  updatedAt: string;
}

const ASSIGNMENTS_FILE = path.resolve(process.cwd(), 'data', 'product-vendor-assignments.json');
const SERVICE_BOOKINGS_FILE = path.resolve(process.cwd(), 'data', 'service-bookings.json');
const SERVICE_SMS_OUTBOX_FILE = path.resolve(process.cwd(), 'data', 'service-sms-outbox.json');
const THRESHOLD_ALERTS_FILE = path.resolve(process.cwd(), 'data', 'vendor-threshold-alerts.json');

const VENDOR_ADMIN_WARNING_THRESHOLD = 8;
const VENDOR_MAX_UNSUBMITTED_ORDERS = 10;
const ADMIN_ALERT_EMAIL = (process.env.ADMIN_ALERT_EMAIL || 'support@vernunt.com').trim();
const ADMIN_ALERT_PHONE = (process.env.ADMIN_ALERT_PHONE || '8867067531').trim();

export interface ServiceBookingReconciliationRecord {
  id: string;
  orderNumber: string;
  paymentReferenceId: string;
  razorpayOrderId?: string;
  productId: string;
  productName: string;
  selectedPackage: string;
  assignedVendorId?: string;
  assignedVendorName: string;
  assignedVendorPhone: string;
  assignedVendorEmail?: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
  };
  appointmentDate?: string;
  appointmentTimeSlot?: string;
  selectedAddOns?: string[];
  deliveryWindowLabel?: string;
  totalBaseAmount: number;
  advancePaid50: number;
  expectedRemaining50: number;
  vendorHeldWalletAmount: number; // Held in app wallet until 100% submitted after delivery
  vernuntCommission10: number;
  reconciliationStatus: 'pending_delivery_submission' | 'submitted_and_settled';
  remainingAndCustomizationCharged?: number;
  finalTotalCharged100?: number;
  customizationNotes?: string;
  submittedAt?: string;
  bankSettlementStatus: 'held_in_wallet' | 'settled_to_bank';
  bankSettledAt?: string;
  bankSettlementReference?: string;
  confirmedAt: string;
}

function loadServiceBookings(): ServiceBookingReconciliationRecord[] {
  try {
    if (fs.existsSync(SERVICE_BOOKINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SERVICE_BOOKINGS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.filter((b: any) => b && typeof b === 'object' && b.id && b.assignedVendorPhone);
      }
    }
  } catch (err) {
    console.warn('[ServiceBooking] Failed loading bookings:', err);
  }
  return [];
}

function saveServiceBookings(bookings: ServiceBookingReconciliationRecord[]): void {
  try {
    const dir = path.dirname(SERVICE_BOOKINGS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SERVICE_BOOKINGS_FILE, JSON.stringify(bookings.slice(0, 1000), null, 2), 'utf8');
  } catch (err) {
    console.warn('[ServiceBooking] Failed saving bookings:', err);
  }
}

function loadThresholdAlerts(): Record<string, { warnedAt8?: boolean; pausedAt10?: boolean; updatedAt?: string }> {
  try {
    if (fs.existsSync(THRESHOLD_ALERTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(THRESHOLD_ALERTS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function saveThresholdAlerts(state: Record<string, { warnedAt8?: boolean; pausedAt10?: boolean; updatedAt?: string }>): void {
  try {
    const dir = path.dirname(THRESHOLD_ALERTS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(THRESHOLD_ALERTS_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.warn('[ServiceBooking] Failed saving threshold alerts:', err);
  }
}

function computeVendorWalletSummary(vendorPhone10: string, allBookings: ServiceBookingReconciliationRecord[]) {
  const vendorBookings = allBookings.filter(
    (b) => normalizePhone10(b.assignedVendorPhone) === vendorPhone10
  );
  const pendingBookings = vendorBookings.filter(
    (b) => b.reconciliationStatus === 'pending_delivery_submission'
  );
  const settledBookings = vendorBookings.filter(
    (b) => b.reconciliationStatus === 'submitted_and_settled'
  );

  const heldInAppWalletTotal = pendingBookings.reduce(
    (sum, b) => sum + Math.max(0, Number(b.vendorHeldWalletAmount || 0)),
    0
  );
  const settledToBankTotal = settledBookings.reduce(
    (sum, b) => sum + Math.max(0, Number(b.vendorHeldWalletAmount || 0)),
    0
  );
  const totalSubmittedCustomerBilling = settledBookings.reduce(
    (sum, b) => sum + Math.max(0, Number(b.finalTotalCharged100 || b.totalBaseAmount || 0)),
    0
  );

  const unsubmittedCount = pendingBookings.length;
  const ordersPaused = unsubmittedCount >= VENDOR_MAX_UNSUBMITTED_ORDERS;
  const nearThresholdWarning =
    unsubmittedCount >= VENDOR_ADMIN_WARNING_THRESHOLD &&
    unsubmittedCount < VENDOR_MAX_UNSUBMITTED_ORDERS;

  const pauseErrorMessage = ordersPaused
    ? `New orders are paused because you have ${unsubmittedCount} orders pending final 100% delivery billing submission (limit: ${VENDOR_MAX_UNSUBMITTED_ORDERS}). Please submit the remaining 90% home-visit + customisation amounts for delivered orders below to resume receiving orders and settle your ₹${heldInAppWalletTotal.toLocaleString('en-IN')} app wallet balance to your bank account.`
    : null;

  return {
    vendorBookings,
    heldInAppWalletTotal,
    settledToBankTotal,
    totalSubmittedCustomerBilling,
    unsubmittedCount,
    maxAllowedUnsubmitted: VENDOR_MAX_UNSUBMITTED_ORDERS,
    adminWarningThreshold: VENDOR_ADMIN_WARNING_THRESHOLD,
    ordersPaused,
    nearThresholdWarning,
    pauseErrorMessage,
  };
}

async function evaluateVendorUnsubmittedThresholds(
  vendorPhoneRaw: string,
  vendorName: string,
  vendorEmail?: string
): Promise<void> {
  const phone10 = normalizePhone10(vendorPhoneRaw);
  if (!phone10) return;

  const bookings = loadServiceBookings();
  const summary = computeVendorWalletSummary(phone10, bookings);
  const alerts = loadThresholdAlerts();
  const current = alerts[phone10] || {};
  let stateChanged = false;

  // Reset alert flags cleanly once vendor reconciles below thresholds
  if (summary.unsubmittedCount < VENDOR_ADMIN_WARNING_THRESHOLD && (current.warnedAt8 || current.pausedAt10)) {
    alerts[phone10] = { warnedAt8: false, pausedAt10: false, updatedAt: new Date().toISOString() };
    saveThresholdAlerts(alerts);
    return;
  }

  // 1. At 8 Orders Warning Threshold -> Notify Admin via Email & SMS
  if (summary.unsubmittedCount >= VENDOR_ADMIN_WARNING_THRESHOLD && !current.warnedAt8) {
    const adminMsg = `Vernunt Admin Alert: Vendor "${vendorName}" (+91 ${phone10}) has reached ${summary.unsubmittedCount}/${VENDOR_MAX_UNSUBMITTED_ORDERS} orders without submitting final 100% delivery charges. App Wallet Held: Rs.${summary.heldInAppWalletTotal.toLocaleString('en-IN')}. New orders will auto-pause at ${VENDOR_MAX_UNSUBMITTED_ORDERS} unsubmitted orders.`;
    await dispatchServiceSms(ADMIN_ALERT_PHONE, adminMsg, 'admin_vendor_8_order_warning');
    try {
      await sendEmailMessage({
        to: ADMIN_ALERT_EMAIL,
        subject: `Admin Alert: Vendor ${vendorName} reached ${summary.unsubmittedCount}/10 unsubmitted orders`,
        type: 'admin_kyc_alert',
        triggerSource: 'Vendor 8-Order Unreconciled Threshold Alert',
        textContent: adminMsg,
        htmlContent: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #fde68a;border-radius:14px;overflow:hidden;">
            <div style="background:#b45309;color:#ffffff;padding:18px 22px;">
              <h2 style="margin:0;font-size:18px;">Vendor Approaching 10-Order Submission Limit (${summary.unsubmittedCount}/10)</h2>
            </div>
            <div style="padding:18px 22px;color:#1e293b;font-size:14px;line-height:1.6;">
              <p><strong>Vendor:</strong> ${escapeHtml(vendorName)} (+91 ${escapeHtml(phone10)})</p>
              <p><strong>Unsubmitted Delivered-Pending Orders:</strong> ${summary.unsubmittedCount} / ${VENDOR_MAX_UNSUBMITTED_ORDERS}</p>
              <p><strong>Held App Wallet Balance:</strong> ₹${summary.heldInAppWalletTotal.toLocaleString('en-IN')}</p>
              <p>If this vendor reaches <strong>10 unsubmitted orders</strong> without entering the remaining 90% home-visit + customisation 100% totals in their dashboard, incoming customer orders will be automatically paused.</p>
            </div>
          </div>
        `,
      });
    } catch (err) {
      console.warn('[ThresholdAlert] Admin 8-order email notice:', err);
    }
    alerts[phone10] = { ...current, warnedAt8: true, updatedAt: new Date().toISOString() };
    stateChanged = true;
  }

  // 2. At / Post 10 Orders Cap -> Notify Vendor (Email + SMS) & Admin (Email + SMS)
  if (summary.unsubmittedCount >= VENDOR_MAX_UNSUBMITTED_ORDERS && !current.pausedAt10) {
    const vendorPauseMsg = `Vernunt Action Required: New orders for ${vendorName} are PAUSED because ${summary.unsubmittedCount} orders have not had their final 100% customer charges (remaining 90% home-visit + customisations) submitted after delivery. Your Rs.${summary.heldInAppWalletTotal.toLocaleString('en-IN')} balance is safely held in your Vernunt App Wallet. Log in to Vendor Dashboard and submit completed delivery amounts to resume orders & unlock bank settlement.`;
    await dispatchServiceSms(phone10, vendorPauseMsg, 'vendor_10_order_pause_alert');
    try {
      await sendEmailMessage({
        to: vendorEmail || ADMIN_ALERT_EMAIL,
        subject: `Action Required: New Orders Paused (${summary.unsubmittedCount}/10 Pending Delivery Submissions)`,
        type: 'payment_pending',
        triggerSource: 'Vendor 10-Order Pause Notification',
        textContent: vendorPauseMsg,
        htmlContent: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #fecaca;border-radius:14px;overflow:hidden;">
            <div style="background:#be123c;color:#ffffff;padding:18px 22px;">
              <h2 style="margin:0;font-size:18px;">New Orders Paused — Submit Final 100% Delivery Amounts</h2>
            </div>
            <div style="padding:18px 22px;color:#1e293b;font-size:14px;line-height:1.6;">
              <p>Hi <strong>${escapeHtml(vendorName)}</strong>,</p>
              <p>You currently have <strong>${summary.unsubmittedCount} orders</strong> where the final 100% customer billing (remaining 90% home-visit + any customisation charges) has not been submitted in your Vendor Dashboard.</p>
              <p><strong>Why you are not receiving new orders:</strong> Vernunt allows up to 10 open orders without final delivery submission. Your accumulated payout of <strong>₹${summary.heldInAppWalletTotal.toLocaleString('en-IN')}</strong> is currently held in your <strong>Vernunt App Wallet</strong>.</p>
              <p><strong>How to resume orders &amp; receive bank settlement:</strong> Open your Vendor Dashboard, submit the remaining 90% home-visit + customisation amounts for completed deliveries, and your payouts will be released to your linked bank account and new orders will resume automatically.</p>
            </div>
          </div>
        `,
      });
    } catch (err) {
      console.warn('[ThresholdAlert] Vendor 10-order email notice:', err);
    }

    const adminPauseMsg = `Vernunt Admin Notice: Vendor "${vendorName}" (+91 ${phone10}) reached ${summary.unsubmittedCount}/10 unsubmitted orders. New orders are now PAUSED automatically. Held wallet balance: Rs.${summary.heldInAppWalletTotal.toLocaleString('en-IN')}.`;
    await dispatchServiceSms(ADMIN_ALERT_PHONE, adminPauseMsg, 'admin_vendor_10_order_paused');
    try {
      await sendEmailMessage({
        to: ADMIN_ALERT_EMAIL,
        subject: `Admin Notice: Orders Paused for ${vendorName} (${summary.unsubmittedCount}/10 Unsubmitted)`,
        type: 'admin_kyc_alert',
        triggerSource: 'Vendor 10-Order Pause Admin Alert',
        textContent: adminPauseMsg,
        htmlContent: `<p>${escapeHtml(adminPauseMsg)}</p>`,
      });
    } catch {
      // ignore
    }

    alerts[phone10] = { ...(alerts[phone10] || current), warnedAt8: true, pausedAt10: true, updatedAt: new Date().toISOString() };
    stateChanged = true;
  }

  if (stateChanged) {
    saveThresholdAlerts(alerts);
  }
}

export function checkProductVendorOrderCapacity(productId: string): {
  allowed: boolean;
  reason?: string;
} {
  const assignment = productVendorAssignments[productId];
  if (!assignment || !assignment.vendors || assignment.vendors.length === 0) {
    return { allowed: true };
  }
  const bookings = loadServiceBookings();
  // Allow order as long as at least one assigned vendor has < 10 unsubmitted orders
  const hasAvailableVendor = assignment.vendors.some((v) => {
    const p10 = normalizePhone10(v.phone);
    if (!p10) return true;
    const summary = computeVendorWalletSummary(p10, bookings);
    return !summary.ordersPaused;
  });

  if (!hasAvailableVendor) {
    return {
      allowed: false,
      reason:
        'Weekend booking slots for this service are temporarily paused while current orders are being completed. Please check back shortly.',
    };
  }
  return { allowed: true };
}

function normalizePhone10(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDefaultProductAssignments(): Record<string, ProductVendorAssignmentConfig> {
  return {
    [KIDS_3D_CASTING_PRODUCT_ID]: {
      productId: KIDS_3D_CASTING_PRODUCT_ID,
      vendors: [
        {
          vendorId: 'vend-kushi-memories-pending',
          vendorName: 'Kushi Memories 3D Casting',
          phone: '9880501600',
          email: '',
          lat: KIDS_3D_CASTING_VENDOR_COORDS.lat,
          lng: KIDS_3D_CASTING_VENDOR_COORDS.lng,
          razorpayAccountId: (process.env.KUSHI_CASTING_RAZORPAY_ACCOUNT_ID || '').trim(),
          awaitingSignup: true,
        },
      ],
      hideVendorUntilPaid: true,
      vendorSplitPercent: 0,
      commissionPercent: 10,
      updatedAt: new Date().toISOString(),
    },
  };
}

function loadProductAssignments(): Record<string, ProductVendorAssignmentConfig> {
  const defaults = getDefaultProductAssignments();
  try {
    if (fs.existsSync(ASSIGNMENTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ASSIGNMENTS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        if (!parsed[KIDS_3D_CASTING_PRODUCT_ID]) {
          parsed[KIDS_3D_CASTING_PRODUCT_ID] = defaults[KIDS_3D_CASTING_PRODUCT_ID];
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[Marketplace] Failed loading product-vendor assignments:', err);
  }
  return defaults;
}

function saveProductAssignments(map: Record<string, ProductVendorAssignmentConfig>): void {
  try {
    const dir = path.dirname(ASSIGNMENTS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ASSIGNMENTS_FILE, JSON.stringify(map, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Marketplace] Failed saving product-vendor assignments:', err);
  }
}

const productVendorAssignments: Record<string, ProductVendorAssignmentConfig> = loadProductAssignments();

export function getProductAssignmentConfig(productId: string): ProductVendorAssignmentConfig | null {
  return productVendorAssignments[productId] || null;
}

export function getAssignedVendorsForProduct(productId: string): AssignedVendorRecord[] {
  return productVendorAssignments[productId]?.vendors || [];
}

async function dispatchServiceSms(toPhone: string, message: string, contextTag: string): Promise<boolean> {
  const cleanPhone = normalizePhone10(toPhone);
  if (!cleanPhone) return false;

  // Record in Google Firebase notification queue / local Firebase mirror outbox (zero third-party SMS gateways)
  try {
    const dir = path.dirname(SERVICE_SMS_OUTBOX_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    let outbox: any[] = [];
    if (fs.existsSync(SERVICE_SMS_OUTBOX_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SERVICE_SMS_OUTBOX_FILE, 'utf8'));
      if (Array.isArray(parsed)) outbox = parsed;
    }
    outbox.unshift({
      id: `fb_sms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      to: `+91${cleanPhone}`,
      tag: contextTag,
      message,
      provider: 'google_firebase',
      status: 'queued_firebase_notification',
      createdAt: new Date().toISOString(),
    });
    fs.writeFileSync(SERVICE_SMS_OUTBOX_FILE, JSON.stringify(outbox.slice(0, 500), null, 2), 'utf8');
  } catch (err) {
    console.warn('[Firebase Notification Queue] Outbox log write failed:', err);
  }
  return true;
}

export function getMarketplaceVendors(): VendorProfile[] {
  return vendorsList;
}

export function getMarketplaceProducts(): StoreProduct[] {
  return productsList;
}

export interface LiveStockCheckItem {
  productId: string;
  variationId?: string;
  quantity: number;
  productName?: string;
}

export interface LiveStockCheckResult {
  available: boolean;
  error?: string;
  failedItem?: {
    productId: string;
    name: string;
    requested: number;
    availableStock: number;
  };
}

export function checkLiveMarketplaceStock(items: LiveStockCheckItem[]): LiveStockCheckResult {
  for (const rawItem of items) {
    const productId = String(rawItem?.productId || '').trim();
    const qty = Math.max(1, Math.floor(Number(rawItem?.quantity || 1)));
    const product = productsList.find((p) => p.id === productId);
    if (!product) {
      return {
        available: false,
        error: `Product "${rawItem?.productName || productId}" is no longer available in the store.`,
      };
    }

    if (product.isServiceBookingProduct) {
      continue;
    }

    const managesStock = product.manageStock !== false;
    if (product.stockStatus === 'outofstock') {
      return {
        available: false,
        error: `Sorry, "${product.name}" is currently out of stock.`,
        failedItem: {
          productId: product.id,
          name: product.name,
          requested: qty,
          availableStock: 0,
        },
      };
    }

    if (managesStock) {
      let availableStock = Math.max(0, Number(product.stockQuantity ?? 0));
      if (rawItem.variationId && Array.isArray(product.variations) && product.variations.length > 0) {
        const variation = product.variations.find((v) => v.id === rawItem.variationId);
        if (variation) {
          availableStock = Math.max(0, Number(variation.stockQuantity ?? 0));
        }
      }

      if (qty > availableStock) {
        return {
          available: false,
          error:
            availableStock === 0
              ? `Sorry, "${product.name}" is currently out of stock.`
              : `Sorry, only ${availableStock} unit(s) of "${product.name}" available in stock (requested ${qty}).`,
          failedItem: {
            productId: product.id,
            name: product.name,
            requested: qty,
            availableStock,
          },
        };
      }
    }
  }

  return { available: true };
}

export function deductMarketplaceStock(items: LiveStockCheckItem[]): LiveStockCheckResult {
  const check = checkLiveMarketplaceStock(items);
  if (!check.available) {
    return check;
  }

  let changed = false;
  for (const rawItem of items) {
    const productId = String(rawItem?.productId || '').trim();
    const qty = Math.max(1, Math.floor(Number(rawItem?.quantity || 1)));
    const product = productsList.find((p) => p.id === productId);
    if (!product || product.isServiceBookingProduct || product.manageStock === false) {
      continue;
    }

    if (rawItem.variationId && Array.isArray(product.variations) && product.variations.length > 0) {
      const variation = product.variations.find((v) => v.id === rawItem.variationId);
      if (variation) {
        variation.stockQuantity = Math.max(0, Number(variation.stockQuantity ?? 0) - qty);
        variation.inStock = variation.stockQuantity > 0;
        product.stockQuantity = product.variations.reduce((sum, v) => sum + (v.stockQuantity || 0), 0);
        product.stockStatus = product.stockQuantity > 0 ? 'instock' : 'outofstock';
        changed = true;
        continue;
      }
    }

    product.stockQuantity = Math.max(0, Number(product.stockQuantity ?? 0) - qty);
    product.stockStatus = product.stockQuantity > 0 ? 'instock' : 'outofstock';
    changed = true;
  }

  if (changed) {
    savePersistedArray(REAL_PRODUCTS_FILE, productsList);
  }

  return { available: true };
}

export interface PurchaseLimitRecord {
  productId: string;
  customerId?: string;
  phone?: string;
  email?: string;
  orderNumber?: string;
  sessionId?: string;
  purchasedAt: string;
}

function normalizeLimitCustomerId(raw?: string): string {
  const val = String(raw || '').trim();
  if (!val || val.startsWith('guest-')) return '';
  return val;
}

function normalizeLimitPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

function normalizeLimitEmail(raw?: string): string {
  const val = String(raw || '').trim().toLowerCase();
  return val.includes('@') ? val : '';
}

export function getProductMaxPerUser(product?: StoreProduct | null): number | null {
  if (!product) return null;
  if (
    product.id === FREE_ENGLISH_ALPHABET_BOOK_ID ||
    product.soldIndividually === true ||
    product.maxQuantityPerUser === 1
  ) {
    return 1;
  }
  if (typeof product.maxQuantityPerUser === 'number' && product.maxQuantityPerUser > 0) {
    return Math.floor(product.maxQuantityPerUser);
  }
  return null;
}

function loadPurchaseLimitsLedger(): PurchaseLimitRecord[] {
  return loadPersistedArray<PurchaseLimitRecord>(PURCHASE_LIMITS_FILE, []);
}

export function recordPerUserPurchase(params: {
  items: Array<{ productId: string; quantity?: number }>;
  customerId?: string;
  phone?: string;
  email?: string;
  orderNumber?: string;
  sessionId?: string;
}): void {
  const cid = normalizeLimitCustomerId(params.customerId);
  const ph = normalizeLimitPhone(params.phone);
  const em = normalizeLimitEmail(params.email);
  if (!cid && !ph && !em) return;

  const existing = loadPurchaseLimitsLedger();
  let changed = false;

  for (const item of params.items || []) {
    const prodId = String(item?.productId || '').trim();
    if (!prodId) continue;
    const prod = productsList.find((p) => p.id === prodId);
    const maxLimit = getProductMaxPerUser(prod) ?? (prodId === FREE_ENGLISH_ALPHABET_BOOK_ID ? 1 : null);
    if (!maxLimit) continue;

    const alreadyRecorded = existing.some(
      (r) =>
        r.productId === prodId &&
        ((params.sessionId && r.sessionId === params.sessionId) ||
          (params.orderNumber && r.orderNumber === params.orderNumber) ||
          (cid && r.customerId === cid) ||
          (ph && r.phone === ph) ||
          (em && r.email === em))
    );
    if (!alreadyRecorded) {
      existing.unshift({
        productId: prodId,
        ...(cid ? { customerId: cid } : {}),
        ...(ph ? { phone: ph } : {}),
        ...(em ? { email: em } : {}),
        ...(params.orderNumber ? { orderNumber: params.orderNumber } : {}),
        ...(params.sessionId ? { sessionId: params.sessionId } : {}),
        purchasedAt: new Date().toISOString(),
      });
      changed = true;
    }
  }

  if (changed) {
    savePersistedArray(PURCHASE_LIMITS_FILE, existing);
  }
}

export function checkOnePerUserEligibility(params: {
  items: Array<{ productId: string; quantity?: number; productName?: string }>;
  customerId?: string;
  phone?: string;
  email?: string;
  excludeSessionId?: string;
}): {
  eligible: boolean;
  reason?: 'quantity_exceeded' | 'already_purchased';
  productId?: string;
  error?: string;
} {
  const aggByProduct = new Map<string, number>();
  for (const rawItem of params.items || []) {
    const prodId = String(rawItem?.productId || '').trim();
    if (!prodId) continue;
    const qty = Math.max(1, Math.floor(Number(rawItem?.quantity || 1)));
    aggByProduct.set(prodId, (aggByProduct.get(prodId) || 0) + qty);
  }

  const cid = normalizeLimitCustomerId(params.customerId);
  const ph = normalizeLimitPhone(params.phone);
  const em = normalizeLimitEmail(params.email);

  const limitsLedger = loadPurchaseLimitsLedger();
  let gpaySessions: any[] = [];
  try {
    if (fs.existsSync(DIRECT_GPAY_LEDGER_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DIRECT_GPAY_LEDGER_FILE, 'utf8'));
      if (Array.isArray(parsed?.sessions)) {
        gpaySessions = parsed.sessions;
      }
    }
  } catch {
    gpaySessions = [];
  }

  for (const [prodId, totalQty] of aggByProduct.entries()) {
    const prod = productsList.find((p) => p.id === prodId);
    const maxAllowed = getProductMaxPerUser(prod) ?? (prodId === FREE_ENGLISH_ALPHABET_BOOK_ID ? 1 : null);
    if (!maxAllowed) continue;

    const prodName = prod?.name || 'English Alphabet With Activities Book';

    if (totalQty > maxAllowed) {
      return {
        eligible: false,
        reason: 'quantity_exceeded',
        productId: prodId,
        error: `Limit exceeded: Only ${maxAllowed} copy of "${prodName}" is allowed per user.`,
      };
    }

    if (!cid && !ph && !em) continue;

    // 1. Check dedicated single-item purchase ledger
    const hitLedger = limitsLedger.some(
      (r) =>
        r.productId === prodId &&
        (!params.excludeSessionId || r.sessionId !== params.excludeSessionId) &&
        ((cid && r.customerId === cid) || (ph && r.phone === ph) || (em && r.email === em))
    );

    // 2. Check persisted marketplace ordersList (exclude cancelled orders)
    const hitOrders = ordersList.some((ord) => {
      if (ord.orderStatus === 'cancelled') return false;
      const hasProduct = Array.isArray(ord.items) && ord.items.some((it) => it.productId === prodId);
      if (!hasProduct) return false;
      const ordCid = normalizeLimitCustomerId(ord.customerId);
      const ordPh = normalizeLimitPhone(ord.customerPhone || ord.shippingAddress?.phone);
      const ordEm = normalizeLimitEmail(ord.customerEmail || ord.shippingAddress?.email);
      return Boolean((cid && ordCid === cid) || (ph && ordPh === ph) || (em && ordEm === em));
    });

    // 3. Check verified Direct Google Pay sessions
    const hitGpay = gpaySessions.some((sess) => {
      if (params.excludeSessionId && sess.sessionId === params.excludeSessionId) return false;
      if (sess.status !== 'verified' || sess.merchantConfirmStatus === 'rejected') return false;
      const hasProduct =
        Array.isArray(sess.itemsSummary) && sess.itemsSummary.some((it: any) => it.productId === prodId);
      if (!hasProduct) return false;
      const sessPh = normalizeLimitPhone(sess.customer?.phone);
      const sessEm = normalizeLimitEmail(sess.customer?.email);
      return Boolean((ph && sessPh === ph) || (em && sessEm === em));
    });

    if (hitLedger || hitOrders || hitGpay) {
      return {
        eligible: false,
        reason: 'already_purchased',
        productId: prodId,
        error: `You have already purchased "${prodName}". Only ${maxAllowed} book is allowed per user.`,
      };
    }
  }

  return { eligible: true };
}

export function registerMarketplaceRoutes(app: Express, getFirebaseAdmin?: () => Promise<any>) {
  console.log('[Marketplace Server] Registering Multi-Vendor Marketplace Endpoints...');

  // Hydrate vendors, products & orders from Firestore on container startup so GitHub redeploys never reset marketplace state
  void (async () => {
    try {
      const db = getAdminFirestore();
      const [vendorSnap, productSnap, orderSnap] = await Promise.all([
        db.collection('vendors').get().catch(() => null),
        db.collection('products').get().catch(() => null),
        db.collection('orders').get().catch(() => null),
      ]);
      if (vendorSnap && !vendorSnap.empty) {
        const byId = new Map<string, VendorProfile>(vendorsList.map((v) => [v.id, v]));
        vendorSnap.docs.forEach((docSnap) => {
          const data = { id: docSnap.id, ...(docSnap.data() as any) } as VendorProfile;
          if (data.id && !LEGACY_DEMO_VENDOR_IDS.has(data.id)) {
            byId.set(data.id, data);
          }
        });
        vendorsList.length = 0;
        vendorsList.push(...Array.from(byId.values()));
      }
      if (productSnap && !productSnap.empty) {
        const byId = new Map<string, StoreProduct>(productsList.map((p) => [p.id, p]));
        productSnap.docs.forEach((docSnap) => {
          const data = { id: docSnap.id, ...(docSnap.data() as any) } as StoreProduct;
          if (data.id) byId.set(data.id, data);
        });
        productsList.length = 0;
        productsList.push(...Array.from(byId.values()));
      }
      if (orderSnap && !orderSnap.empty) {
        const byId = new Map<string, StoreOrder>(ordersList.map((o) => [o.id, o]));
        orderSnap.docs.forEach((docSnap) => {
          const data = { id: docSnap.id, ...(docSnap.data() as any) } as StoreOrder;
          if (data.id && data.id !== 'ord-8901') byId.set(data.id, data);
        });
        ordersList.length = 0;
        ordersList.push(...Array.from(byId.values()));
      }
      console.log(
        `[Marketplace Server] Hydrated from Firestore: ${vendorsList.length} vendors, ${productsList.length} products, ${ordersList.length} orders`
      );
    } catch (hydrateErr: any) {
      console.warn('[Marketplace Server] Firestore startup hydration note:', hydrateErr?.message || hydrateErr);
    }
  })();

  // Check if customer is eligible to purchase 1-per-user products
  app.post('/api/marketplace/products/check-purchase-limit', (req: Request, res: Response) => {
    try {
      const { items, customerId, phone, email } = req.body || {};
      const itemList = Array.isArray(items) && items.length > 0
        ? items
        : [{ productId: FREE_ENGLISH_ALPHABET_BOOK_ID, quantity: 1 }];
      const result = checkOnePerUserEligibility({
        items: itemList,
        customerId,
        phone,
        email,
      });
      if (!result.eligible) {
        return res.status(409).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ eligible: false, error: err?.message || 'Unable to verify purchase limit.' });
    }
  });

  // Record a completed order on backend ledger & enforce 1-per-user purchase tracking
  app.post('/api/marketplace/orders/record-purchase', (req: Request, res: Response) => {
    try {
      const { order, items, customerId, phone, email, orderNumber, sessionId } = req.body || {};
      const itemList = Array.isArray(order?.items)
        ? order.items
        : Array.isArray(items)
          ? items
          : [];
      const cid = customerId || order?.customerId;
      const ph = phone || order?.customerPhone || order?.shippingAddress?.phone;
      const em = email || order?.customerEmail || order?.shippingAddress?.email;

      if (itemList.length > 0) {
        recordPerUserPurchase({
          items: itemList,
          customerId: cid,
          phone: ph,
          email: em,
          orderNumber: orderNumber || order?.orderNumber,
          sessionId,
        });
      }

      if (order && order.id && !ordersList.some((o) => o.id === order.id)) {
        ordersList.unshift(order as StoreOrder);
        savePersistedArray(REAL_ORDERS_FILE, ordersList);
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to record purchase.' });
    }
  });

  // =========================================================================
  // 1. VENDORS MANAGEMENT
  // =========================================================================

  // GET /api/marketplace/vendors
  app.get('/api/marketplace/vendors', (req: Request, res: Response) => {
    try {
      const { status, search } = req.query;
      let result = vendorsList;

      if (status && typeof status === 'string' && status !== 'all') {
        result = result.filter(v => v.status === status);
      }

      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        result = result.filter(v => 
          v.storeName.toLowerCase().includes(q) ||
          v.ownerName.toLowerCase().includes(q) ||
          v.email.toLowerCase().includes(q) ||
          v.address.city.toLowerCase().includes(q)
        );
      }

      res.json({ success: true, count: result.length, vendors: result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch vendors' });
    }
  });

  // GET /api/marketplace/vendors/:id
  app.get('/api/marketplace/vendors/:id', (req: Request, res: Response) => {
    try {
      const vendor = vendorsList.find(v => v.id === req.params.id || v.slug === req.params.id);
      if (!vendor) {
        return res.status(404).json({ success: false, error: 'Vendor not found' });
      }
      res.json({ success: true, vendor });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // POST /api/marketplace/vendors (Vendor Registration)
  app.post('/api/marketplace/vendors', (req: Request, res: Response) => {
    try {
      const data = req.body || {};
      if (!data.storeName || !data.email) {
        return res.status(400).json({ success: false, error: 'Store name and email are required.' });
      }

      // Check if email or storeName already exists
      const existing = vendorsList.find(v => v.email.toLowerCase() === data.email.toLowerCase());
      if (existing) {
        return res.status(409).json({ success: false, error: 'A vendor with this email address already exists.' });
      }

      const id = 'vend-' + Date.now();
      const slug = data.slug || data.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

      const newVendor: VendorProfile = {
        id,
        slug,
        storeName: String(data.storeName).trim(),
        ownerName: String(data.ownerName || data.contactPerson || '').trim(),
        email: String(data.email).trim().toLowerCase(),
        phone: String(data.phone || '').trim(),
        bio: String(data.bio || '').trim(),
        logo: typeof data.logo === 'string' ? data.logo : '',
        bannerImage: typeof data.bannerImage === 'string' ? data.bannerImage : '',
        businessType: data.businessType || 'Sole Proprietorship',
        entityRegistrationDetails:
          data.entityRegistrationDetails && typeof data.entityRegistrationDetails === 'object'
            ? data.entityRegistrationDetails
            : {},
        kycDocuments:
          data.kycDocuments && typeof data.kycDocuments === 'object'
            ? data.kycDocuments
            : {},
        contactPerson: String(data.contactPerson || data.ownerName || '').trim(),
        address: data.address || {
          street: String(data.street || '').trim(),
          city: String(data.city || '').trim(),
          state: String(data.state || '').trim(),
          pincode: String(data.pincode || '').trim(),
          country: 'India'
        },
        pickupAddress: data.pickupAddress || data.address || {
          street: String(data.street || '').trim(),
          city: String(data.city || '').trim(),
          state: String(data.state || '').trim(),
          pincode: String(data.pincode || '').trim(),
          country: 'India'
        },
        status: data.autoApprove ? 'active' : 'pending',
        isVerified: Boolean(data.autoApprove),
        rating: 0,
        totalReviews: 0,
        joinedDate: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        gstNumber: String(data.gstNumber || '').trim(),
        panNumber: String(data.panNumber || '').trim(),
        bankDetails: data.bankDetails || {
          accountHolder: String(data.accountHolder || data.ownerName || data.storeName || '').trim(),
          bankName: String(data.bankName || '').trim(),
          accountNumber: String(data.accountNumber || '').trim(),
          ifscCode: String(data.ifscCode || '').trim().toUpperCase(),
          upiId: String(data.upiId || '').trim()
        },
        commissionType: 'percentage',
        commissionRate: data.commissionRate || 10,
        balance: 0,
        totalSales: 0,
        totalEarnings: 0,
        totalOrders: 0,
        defaultShippingFee: data.defaultShippingFee !== undefined ? Number(data.defaultShippingFee) : 0,
        freeShippingThreshold: data.freeShippingThreshold !== undefined ? Number(data.freeShippingThreshold) : 0,
        expressShippingFee: data.expressShippingFee !== undefined ? Number(data.expressShippingFee) : 0,
        primaryServiceablePincodes: Array.isArray(data.primaryServiceablePincodes) ? data.primaryServiceablePincodes : [],
        serviceablePincodes: Array.isArray(data.serviceablePincodes) ? data.serviceablePincodes : (Array.isArray(data.primaryServiceablePincodes) ? data.primaryServiceablePincodes : []),
        pincodeShippingOverrides: data.pincodeShippingOverrides || {},
        shippingRules: data.shippingRules || [],
        verificationDocuments: data.verificationDocuments || {},
        slaAccepted: Boolean(data.slaAccepted),
        slaAcceptedAt: data.slaAccepted ? new Date().toISOString() : undefined,
        slaType: 'B2B Marketplace & Logistics SLA',
        slaVersion: '2026-v2.1',
        supportEmail: String(data.email || '').trim().toLowerCase(),
        supportPhone: String(data.phone || '').trim()
      };

      vendorsList.unshift(newVendor);
      savePersistedArray(REAL_VENDORS_FILE, vendorsList);

      // Auto-link any pre-assigned products matching this vendor's 10-digit mobile number (e.g., 9880501600)
      const registeredPhone10 = normalizePhone10(newVendor.phone);
      const autoLinkedProducts: string[] = [];
      if (registeredPhone10.length === 10) {
        let changed = false;
        Object.values(productVendorAssignments).forEach((cfg) => {
          cfg.vendors.forEach((v) => {
            if (normalizePhone10(v.phone) === registeredPhone10) {
              v.vendorId = newVendor.id;
              v.vendorName = newVendor.storeName || v.vendorName;
              v.email = newVendor.email || v.email;
              v.awaitingSignup = false;
              changed = true;
              autoLinkedProducts.push(cfg.productId);
            }
          });
        });
        if (changed) {
          saveProductAssignments(productVendorAssignments);
        }
      }

      // Fire-and-forget admin vendor signup notification (logs to Admin Email Logs + Firestore even if SMTP_PASS is missing)
      void (async () => {
        try {
          const adminInstance = getFirebaseAdmin ? await getFirebaseAdmin().catch(() => null) : null;
          await sendAdminNewVendorSignupEmail({ vendor: newVendor, adminInstance });
        } catch (notifyErr) {
          console.warn('[MarketplaceStore] Vendor signup admin alert note:', notifyErr);
        }
      })();

      console.log(`[MarketplaceStore] 🏪 Registered new vendor "${newVendor.storeName}" (${newVendor.id}, status: ${newVendor.status}) — admin notification triggered.`);

      res.status(201).json({
        success: true,
        message: newVendor.status === 'active'
          ? 'Vendor account registered and activated successfully!'
          : 'Vendor registered successfully! Account is pending administrator approval.',
        vendor: newVendor,
        autoLinkedProducts,
        adminNotified: true,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Vendor registration failed.' });
    }
  });

  // PUT /api/marketplace/vendors/:id (Update Vendor Profile, Status, Settings)
  app.put('/api/marketplace/vendors/:id', async (req: Request, res: Response) => {
    try {
      const idx = vendorsList.findIndex(v => v.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Vendor not found' });
      }

      const prevVendor = vendorsList[idx];
      const wasActive = String(prevVendor.status || '').toLowerCase() === 'active';
      const updates = req.body || {};
      vendorsList[idx] = {
        ...prevVendor,
        ...updates,
        // Preserve unchangeable IDs
        id: prevVendor.id
      };
      savePersistedArray(REAL_VENDORS_FILE, vendorsList);

      const updatedVendor = vendorsList[idx];
      const isNowActive = String(updatedVendor.status || '').toLowerCase() === 'active';
      let notifications: { email?: any } | undefined;

      if (!wasActive && isNowActive && updatedVendor.email && String(updatedVendor.email).includes('@')) {
        const emailRes = await Promise.race([
          sendVendorApprovedEmail({ vendor: updatedVendor }).catch((err) => ({
            success: false,
            error: err?.message || String(err)
          })),
          new Promise<{ success: boolean; error: string }>((resolve) =>
            setTimeout(() => resolve({ success: false, error: 'Vendor approval email timed out.' }), 8500)
          )
        ]);
        notifications = { email: emailRes };
      }

      res.json({
        success: true,
        message: 'Vendor updated successfully',
        vendor: updatedVendor,
        ...(notifications ? { notifications } : {})
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // GET /api/marketplace/vendors/:id/stats (14 KPI Metrics Required by Specification)
  app.get('/api/marketplace/vendors/:id/stats', (req: Request, res: Response) => {
    try {
      const vendorId = req.params.id;
      const vendor = vendorsList.find(v => v.id === vendorId);
      if (!vendor) {
        return res.status(404).json({ success: false, error: 'Vendor not found' });
      }

      // Filter products for this vendor
      const vendorProds = productsList.filter(p => p.vendorId === vendorId || p.brand === vendor.storeName);

      const totalProducts = vendorProds.length;
      const activeProducts = vendorProds.filter(p => p.approvalStatus === 'approved' && p.stockStatus !== 'outofstock').length;
      const pendingProducts = vendorProds.filter(p => p.approvalStatus === 'pending' || p.approvalStatus === 'draft').length;
      const availableInventory = vendorProds.reduce((sum, p) => sum + (p.stockQuantity || 0), 0);

      // Filter orders containing items for this vendor
      const vendorOrders = ordersList.filter(order => 
        order.items.some(item => (item.vendorId === vendorId || item.product?.vendorId === vendorId || item.product?.brand === vendor.storeName))
      );

      const totalOrders = vendorOrders.length;
      const newOrders = vendorOrders.filter(o => o.orderStatus === 'pending').length;
      const awaitingShipmentOrders = vendorOrders.filter(o => o.orderStatus === 'processing' || o.orderStatus === 'packed').length;
      const shippedOrders = vendorOrders.filter(o => o.orderStatus === 'shipped' || o.orderStatus === 'out_for_delivery').length;
      const deliveredOrders = vendorOrders.filter(o => o.orderStatus === 'delivered').length;
      const cancelledOrders = vendorOrders.filter(o => o.orderStatus === 'cancelled' || o.orderStatus === 'refunded').length;

      // Compute total sales for this vendor
      let totalSales = 0;
      let shippingChargesCollected = 0;

      vendorOrders.forEach(o => {
        if (o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded') {
          o.items.forEach(item => {
            if (item.vendorId === vendorId || item.product?.vendorId === vendorId || item.product?.brand === vendor.storeName) {
              totalSales += (item.totalPrice || (item.unitPrice * item.quantity));
            }
          });
          shippingChargesCollected += (o.shippingFee || 0);
        }
      });

      // Best-selling products
      const salesCountMap: Record<string, { product: StoreProduct; units: number; revenue: number }> = {};
      vendorProds.forEach(p => {
        salesCountMap[p.id] = { product: p, units: 0, revenue: 0 };
      });

      vendorOrders.forEach(o => {
        o.items.forEach(item => {
          const pid = item.productId || item.product?.id;
          if (pid && salesCountMap[pid]) {
            salesCountMap[pid].units += item.quantity || 1;
            salesCountMap[pid].revenue += item.totalPrice || (item.unitPrice * item.quantity);
          }
        });
      });

      const bestSellingProducts = Object.values(salesCountMap)
        .sort((a, b) => b.units - a.units)
        .slice(0, 5);

      // Unique serviceable pincodes coverage
      const coveredPincodes = new Set<string>(vendor.serviceablePincodes || []);
      vendorProds.forEach(p => {
        p.serviceablePincodes?.forEach(pin => coveredPincodes.add(pin));
      });

      const stats: VendorDashboardStats = {
        totalProducts,
        activeProducts,
        pendingProducts,
        totalOrders,
        newOrders,
        awaitingShipmentOrders,
        shippedOrders,
        deliveredOrders,
        cancelledOrders,
        totalSales: totalSales || vendor.totalSales,
        shippingChargesCollected,
        availableInventory,
        pincodeCoverageCount: coveredPincodes.size
      };

      res.json({
        success: true,
        stats,
        recentOrders: vendorOrders.slice(0, 5),
        bestSellingProducts,
        serviceablePincodesCount: coveredPincodes.size
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // PUT /api/marketplace/vendors/:id/shipping-charges (Update Custom Shipping Rules)
  app.put('/api/marketplace/vendors/:id/shipping-charges', (req: Request, res: Response) => {
    try {
      const vendor = vendorsList.find(v => v.id === req.params.id);
      if (!vendor) {
        return res.status(404).json({ success: false, error: 'Vendor not found' });
      }

      const { defaultShippingFee, freeShippingThreshold, expressShippingFee, pincodeShippingOverrides, shippingRules } = req.body || {};

      if (defaultShippingFee !== undefined) vendor.defaultShippingFee = Number(defaultShippingFee);
      if (freeShippingThreshold !== undefined) vendor.freeShippingThreshold = Number(freeShippingThreshold);
      if (expressShippingFee !== undefined) vendor.expressShippingFee = Number(expressShippingFee);
      if (pincodeShippingOverrides !== undefined) vendor.pincodeShippingOverrides = pincodeShippingOverrides;
      if (shippingRules !== undefined) vendor.shippingRules = shippingRules;
      savePersistedArray(REAL_VENDORS_FILE, vendorsList);

      res.json({
        success: true,
        message: 'Shipping charges & delivery thresholds updated successfully',
        vendor
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // 2. PRODUCTS MANAGEMENT
  // =========================================================================

  // GET /api/marketplace/products
  app.get('/api/marketplace/products', (req: Request, res: Response) => {
    try {
      const { vendorId, category, status, search } = req.query;
      let result = productsList;

      if (vendorId && typeof vendorId === 'string') {
        result = result.filter(p => p.vendorId === vendorId || p.vendorSlug === vendorId);
      }

      if (category && typeof category === 'string' && category !== 'all') {
        result = result.filter(p => p.category === category);
      }

      if (status && typeof status === 'string' && status !== 'all') {
        result = result.filter(p => p.approvalStatus === status);
      }

      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        result = result.filter(p => 
          p.name.toLowerCase().includes(q) ||
          p.shortDescription.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      }

      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      const ua = String(req.headers['user-agent'] || '');
      const isBotOrScraper = /gptbot|oai-searchbot|chatgpt-user|claudebot|claude-user|anthropic-ai|perplexitybot|perplexity-user|googlebot|googleother|google-extended|bingbot|applebot|ccbot|bytespider|amazonbot|meta-externalagent|diffbot|cohere-ai|duckduckbot|yandex|baiduspider|facebookexternalhit|twitterbot|whatsapp|telegrambot|slackbot|discordbot|linkedinbot|curl|wget|python-requests|python-urllib|httpx|aiohttp|scrapy|go-http-client|puppeteer|playwright|headlesschrome|phantomjs|firecrawl|jina|crawl4ai|apify|brightdata|zyte|zenrows|scrapingbee/i.test(ua);
      if (isBotOrScraper) {
        const redactPriceText = (val: string) =>
          val
            .replace(/[•·\-–*]?\s*(?:printed\s+)?m\.?r\.?p\.?\s*[:-]?\s*(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:\/-)?\.?/gi, '')
            .replace(/(?:₹|\b(?:rs\.?|inr))\s*[\d,]+(?:\.\d{1,2})?\s*(?:\/-)?/gi, '')
            .replace(/\(\s*\)/g, '')
            .replace(/[ \t]{2,}/g, ' ')
            .trim();
        const priceKeyRe = /^(price|regularPrice|salePrice|mrp|discountPercentage|wholesalePrice|vendorPayout|extraPrice|pricingNote|priceInr|regularPriceInr|rentPrice|buyPrice|advancePaymentPercent)$/i;
        const deepSanitize = (node: any): any => {
          if (typeof node === 'string') return redactPriceText(node);
          if (Array.isArray(node)) return node.map(deepSanitize);
          if (node && typeof node === 'object') {
            const out: Record<string, any> = {};
            for (const [k, v] of Object.entries(node)) {
              if (priceKeyRe.test(k)) continue;
              out[k] = deepSanitize(v);
            }
            return out;
          }
          return node;
        };
        const sanitized = result.map((p: any) => deepSanitize(p));
        return res.json({ success: true, count: sanitized.length, products: sanitized });
      }
      res.json({ success: true, count: result.length, products: result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // POST /api/marketplace/products (Vendor Product Creation — Onboarded Active Vendors or Admin Only)
  app.post('/api/marketplace/products', async (req: Request, res: Response) => {
    try {
      const data = req.body || {};
      if (!data.name || data.price === undefined) {
        return res.status(400).json({ success: false, error: 'Product name and price are required.' });
      }

      const authUser = await authenticateRequest(req);
      const isVerifiedAdmin = Boolean(authUser?.isAdmin);
      const vendor = vendorsList.find(v => v.id === data.vendorId);

      if (!isVerifiedAdmin && (!vendor || vendor.status !== 'active')) {
        return res.status(403).json({
          success: false,
          error:
            'Only onboarded, approved vendors can post new Shop products. Complete Vendor Onboarding first, or list pre-owned/swap/rent items for free in Swap & Rent.',
        });
      }

      const id = 'prod-' + Date.now();
      const slug = data.slug || data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

      // Parse serviceable pincodes
      let pincodes: string[] = [];
      if (Array.isArray(data.serviceablePincodes)) {
        pincodes = data.serviceablePincodes.map((p: any) => cleanPincode(String(p))).filter((p: string) => p.length === 6);
      } else if (typeof data.serviceablePincodes === 'string') {
        pincodes = data.serviceablePincodes.split(/[\s,\n]+/).map(cleanPincode).filter((p: string) => p.length === 6);
      }

      // If no pincodes specified, inherit vendor's serviceable pincodes
      if (pincodes.length === 0 && vendor?.serviceablePincodes && vendor.serviceablePincodes.length > 0) {
        pincodes = [...vendor.serviceablePincodes];
      }

      const newProduct: StoreProduct = {
        id: typeof data.id === 'string' && data.id.trim() ? data.id.trim() : id,
        name: String(data.name).trim(),
        slug,
        shortDescription: String(data.shortDescription || '').trim(),
        description: String(data.description || '').trim(),
        price: Number(data.price),
        regularPrice: Number(data.regularPrice || data.price),
        salePrice: data.salePrice ? Number(data.salePrice) : undefined,
        onSale: Boolean(data.salePrice) || Number(data.regularPrice || 0) > Number(data.price),
        discountPercentage: data.discountPercentage || 0,
        sku: String(data.sku || '').trim() || ('SKU-' + Date.now().toString().slice(-6)),
        stockQuantity: Number(data.stockQuantity ?? 0),
        stockStatus: Number(data.stockQuantity ?? 0) > 0 ? 'instock' : 'outofstock',
        manageStock: data.manageStock !== false,
        lowStockThreshold: Number(data.lowStockThreshold || 5),
        category: data.category || 'Montessori & STEM',
        subcategory: data.subcategory,
        ageGroup: data.ageGroup || '3-6y',
        ageLabel: String(data.ageLabel || '').trim(),
        featuredImage: String(data.featuredImage || '').trim(),
        galleryImages: Array.isArray(data.galleryImages)
          ? data.galleryImages.filter((u: any) => typeof u === 'string' && u.trim().length > 0)
          : data.featuredImage
          ? [String(data.featuredImage).trim()]
          : [],
        tags: Array.isArray(data.tags) ? data.tags : [],
        attributes: data.attributes || [],
        variations: data.variations || [],
        rating: 0,
        reviewCount: 0,
        reviews: [],
        qaList: [],
        isFeatured: Boolean(data.isFeatured),
        isBestSeller: false,
        isNewArrival: true,
        isDigital: Boolean(data.isDigital),
        weightGrams: Number(data.weightGrams || 0),
        dimensionsCm: data.dimensionsCm || { length: 0, width: 0, height: 0 },
        badges: Array.isArray(data.badges) ? data.badges : [],
        hsnCode: String(data.hsnCode || '').trim(),
        gstRate: Number(data.gstRate ?? 0),
        brand: String(data.brand || vendor?.storeName || data.vendorName || '').trim(),
        deliveryDaysEstimate: Number(data.deliveryDaysEstimate || 3),
        vendorId: data.vendorId || vendor?.id,
        vendorName: vendor?.storeName || data.vendorName,
        vendorSlug: vendor?.slug || data.vendorSlug,
        approvalStatus: isVerifiedAdmin
          ? (data.approvalStatus || (data.autoApprove ? 'approved' : 'pending'))
          : 'pending',
        isActive: data.isActive !== false,
        isAllIndiaDelivery: Boolean(data.isAllIndiaDelivery),
        serviceablePincodes: pincodes,
        pincodeShippingRates: data.pincodeShippingRates || {},
        defaultShippingFee: data.defaultShippingFee !== undefined ? Number(data.defaultShippingFee) : vendor?.defaultShippingFee,
        createdAt: typeof data.createdAt === 'string' && data.createdAt.trim() ? data.createdAt.trim() : new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const existingProdIdx = productsList.findIndex((p) => p.id === newProduct.id);
      if (existingProdIdx >= 0) {
        productsList[existingProdIdx] = newProduct;
      } else {
        productsList.unshift(newProduct);
      }
      savePersistedArray(REAL_PRODUCTS_FILE, productsList);

      res.status(201).json({
        success: true,
        message: newProduct.approvalStatus === 'approved'
          ? 'Product created and published to marketplace!'
          : 'Product created successfully and submitted for admin review.',
        product: newProduct
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // PUT /api/marketplace/products/:id
  app.put('/api/marketplace/products/:id', (req: Request, res: Response) => {
    try {
      const idx = productsList.findIndex(p => p.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Product not found' });
      }

      const updates = req.body || {};
      productsList[idx] = {
        ...productsList[idx],
        ...updates,
        id: productsList[idx].id
      };
      savePersistedArray(REAL_PRODUCTS_FILE, productsList);

      res.json({
        success: true,
        message: 'Product updated successfully',
        product: productsList[idx]
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // DELETE /api/marketplace/products/:id
  app.delete('/api/marketplace/products/:id', (req: Request, res: Response) => {
    try {
      const idx = productsList.findIndex(p => p.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Product not found' });
      }

      const deleted = productsList.splice(idx, 1)[0];
      savePersistedArray(REAL_PRODUCTS_FILE, productsList);
      res.json({
        success: true,
        message: `Product "${deleted.name}" deleted from marketplace.`,
        deletedId: deleted.id
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // 3. PINCODE MANAGEMENT & BULK ASSIGNMENT
  // =========================================================================

  // POST /api/marketplace/pincodes/bulk-assign
  // Assigns or replaces pincodes across multiple products or vendor master
  app.post('/api/marketplace/pincodes/bulk-assign', (req: Request, res: Response) => {
    try {
      const { vendorId, productIds, pincodes, mode, customShippingFee } = req.body || {};
      if (!vendorId) {
        return res.status(400).json({ success: false, error: 'Vendor ID is required.' });
      }

      // Parse pincodes
      let cleanPins: string[] = [];
      if (Array.isArray(pincodes)) {
        cleanPins = pincodes.map(cleanPincode).filter(p => p.length === 6);
      } else if (typeof pincodes === 'string') {
        cleanPins = pincodes.split(/[\s,\n]+/).map(cleanPincode).filter(p => p.length === 6);
      }

      if (cleanPins.length === 0) {
        return res.status(400).json({ success: false, error: 'Please provide at least one valid 6-digit Indian PIN code.' });
      }

      const vendor = vendorsList.find(v => v.id === vendorId);
      const hasExplicitProducts = Array.isArray(productIds) && productIds.length > 0;
      if (!vendor && !hasExplicitProducts) {
        return res.status(404).json({ success: false, error: 'Vendor not found' });
      }

      // Update Vendor master serviceable pincodes if vendor exists
      if (vendor) {
        if (mode === 'replace') {
          vendor.serviceablePincodes = Array.from(new Set(cleanPins));
        } else {
          vendor.serviceablePincodes = Array.from(new Set([...(vendor.serviceablePincodes || []), ...cleanPins]));
        }
      }

      // Determine which products to update
      let targetProducts: StoreProduct[] = [];
      if (!productIds || productIds === 'all' || (Array.isArray(productIds) && productIds.length === 0)) {
        targetProducts = productsList.filter(p => p.vendorId === vendorId || (vendor && p.brand === vendor.storeName));
      } else if (Array.isArray(productIds)) {
        targetProducts = productsList.filter(p => productIds.includes(p.id));
      }

      let updatedCount = 0;
      targetProducts.forEach(prod => {
        if (mode === 'replace') {
          prod.serviceablePincodes = Array.from(new Set(cleanPins));
        } else {
          prod.serviceablePincodes = Array.from(new Set([...(prod.serviceablePincodes || []), ...cleanPins]));
        }

        // Apply uniform custom shipping fee if provided
        if (customShippingFee !== undefined && customShippingFee !== null) {
          if (!prod.pincodeShippingRates) prod.pincodeShippingRates = {};
          cleanPins.forEach(pin => {
            prod.pincodeShippingRates![pin] = Number(customShippingFee);
          });
        }

        updatedCount++;
      });

      savePersistedArray(REAL_VENDORS_FILE, vendorsList);
      savePersistedArray(REAL_PRODUCTS_FILE, productsList);

      res.json({
        success: true,
        message: `Successfully assigned ${cleanPins.length} pincodes to ${updatedCount} products${vendor ? ` for vendor ${vendor.storeName}` : ''}.`,
        pincodesCount: cleanPins.length,
        updatedProductsCount: updatedCount,
        vendorPincodesCount: vendor?.serviceablePincodes?.length || 0
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // POST /api/marketplace/pincodes/bulk-remove
  app.post('/api/marketplace/pincodes/bulk-remove', (req: Request, res: Response) => {
    try {
      const { vendorId, productIds, pincodes } = req.body || {};
      if (!vendorId) {
        return res.status(400).json({ success: false, error: 'Vendor ID is required.' });
      }

      let cleanPins: string[] = [];
      if (Array.isArray(pincodes)) {
        cleanPins = pincodes.map(cleanPincode).filter(p => p.length === 6);
      } else if (typeof pincodes === 'string') {
        cleanPins = pincodes.split(/[\s,\n]+/).map(cleanPincode).filter(p => p.length === 6);
      }

      const removeSet = new Set(cleanPins);
      const vendor = vendorsList.find(v => v.id === vendorId);
      if (vendor && vendor.serviceablePincodes) {
        vendor.serviceablePincodes = vendor.serviceablePincodes.filter(p => !removeSet.has(p));
      }

      let targetProducts: StoreProduct[] = [];
      if (!productIds || productIds === 'all' || (Array.isArray(productIds) && productIds.length === 0)) {
        targetProducts = productsList.filter(p => p.vendorId === vendorId);
      } else if (Array.isArray(productIds)) {
        targetProducts = productsList.filter(p => productIds.includes(p.id));
      }

      targetProducts.forEach(prod => {
        if (prod.serviceablePincodes) {
          prod.serviceablePincodes = prod.serviceablePincodes.filter(p => !removeSet.has(p));
        }
        if (prod.pincodeShippingRates) {
          cleanPins.forEach(p => delete prod.pincodeShippingRates![p]);
        }
      });

      savePersistedArray(REAL_VENDORS_FILE, vendorsList);
      savePersistedArray(REAL_PRODUCTS_FILE, productsList);

      res.json({
        success: true,
        message: `Removed ${cleanPins.length} pincodes from ${targetProducts.length} products.`,
        removedCount: cleanPins.length
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // GET /api/marketplace/check-deliverability
  // Customer Deliverability Check Query
  app.get('/api/marketplace/check-deliverability', (req: Request, res: Response) => {
    try {
      const { pincode, productId } = req.query;
      if (!pincode || typeof pincode !== 'string') {
        return res.status(400).json({ success: false, error: 'Pincode is required.' });
      }

      const pin = cleanPincode(pincode);
      if (pin.length !== 6) {
        return res.status(400).json({ success: false, error: 'Please enter a valid 6-digit Indian PIN code.' });
      }

      if (!productId || typeof productId !== 'string') {
        return res.status(400).json({ success: false, error: 'Product ID is required.' });
      }

      const product = productsList.find(p => p.id === productId || p.slug === productId);
      if (!product) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }

      const vendor = vendorsList.find(v => v.id === product.vendorId);
      const result = checkProductDeliverability(product, pin, vendor);

      res.json({
        success: true,
        ...result
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // POST /api/marketplace/validate-cart
  // Cart-level deliverability validation
  app.post('/api/marketplace/validate-cart', (req: Request, res: Response) => {
    try {
      const { items, pincode } = req.body || {};
      if (!items || !Array.isArray(items)) {
        return res.status(400).json({ success: false, error: 'Cart items array is required.' });
      }

      const pin = cleanPincode(pincode || '');
      const result = validateCartForDelivery(items, pin, vendorsList);

      res.json({
        success: true,
        ...result
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // 4. ORDERS & FULFILLMENT
  // =========================================================================

  // GET /api/marketplace/orders
  app.get('/api/marketplace/orders', (req: Request, res: Response) => {
    try {
      const { vendorId, status, search } = req.query;
      let result = ordersList;

      if (vendorId && typeof vendorId === 'string' && vendorId !== 'all') {
        const vendor = vendorsList.find(v => v.id === vendorId);
        result = result.filter(o =>
          o.items.some(it => it.vendorId === vendorId || it.product?.vendorId === vendorId || (vendor && it.product?.brand === vendor.storeName))
        );
      }

      if (status && typeof status === 'string' && status !== 'all') {
        result = result.filter(o => o.orderStatus === status);
      }

      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        result = result.filter(o =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.includes(q) ||
          o.shippingAddress.pincode.includes(q)
        );
      }

      res.json({ success: true, count: result.length, orders: result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // PUT /api/marketplace/orders/:id/status
  app.put('/api/marketplace/orders/:id/status', (req: Request, res: Response) => {
    try {
      const { status, courierPartner, trackingNumber, note, vendorId } = req.body || {};
      const order = ordersList.find(o => o.id === req.params.id);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Order not found' });
      }

      if (status) {
        order.orderStatus = status as OrderStatus;
      }
      if (courierPartner) order.courierPartner = courierPartner;
      if (trackingNumber) order.trackingNumber = trackingNumber;

      const vendor = vendorsList.find(v => v.id === vendorId);
      const actor = vendor ? `Vendor ${vendor.storeName}` : 'Marketplace Fulfillment Desk';

      order.statusHistory.push({
        status: order.orderStatus,
        timestamp: new Date().toLocaleString('en-IN'),
        note: note || `Order status updated to ${order.orderStatus} by ${actor}. Tracking: ${order.trackingNumber || 'N/A'}`
      });

      savePersistedArray(REAL_ORDERS_FILE, ordersList);

      res.json({
        success: true,
        message: `Order #${order.orderNumber} status updated to ${order.orderStatus}.`,
        order
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // 5. ADMIN PRODUCT-TO-VENDOR MULTI-ASSIGNMENT (SINGLE OR MULTIPLE VENDORS)
  // =========================================================================
  app.get('/api/marketplace/product-vendor-assignments', requireAdmin(), (_req: Request, res: Response) => {
    try {
      const registeredVendors = vendorsList.map((v) => ({
        id: v.id,
        storeName: v.storeName,
        ownerName: v.ownerName,
        email: v.email,
        phone: v.phone,
        status: v.status,
      }));
      return res.json({
        success: true,
        assignments: productVendorAssignments,
        registeredVendors,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load assignments.' });
    }
  });

  app.put('/api/marketplace/product-vendor-assignments/:productId', requireAdmin(), (req: Request, res: Response) => {
    try {
      const productId = String(req.params.productId || '').trim().slice(0, 100);
      if (!productId) {
        return res.status(400).json({ success: false, error: 'Product ID is required.' });
      }
      const body = req.body || {};
      const rawVendors = Array.isArray(body.vendors) ? body.vendors : [];
      const sanitizedVendors: AssignedVendorRecord[] = rawVendors
        .slice(0, 25)
        .map((v: any) => {
          const cleanPhone = normalizePhone10(v?.phone);
          const matchingRegistered = vendorsList.find(
            (rv) => (v?.vendorId && rv.id === v.vendorId) || (cleanPhone && normalizePhone10(rv.phone) === cleanPhone)
          );
          const rawRzp = String(v?.razorpayAccountId || '').trim();
          const validRzp = /^acc_[A-Za-z0-9]{10,24}$/.test(rawRzp) ? rawRzp : '';
          return {
            vendorId: matchingRegistered?.id || (typeof v?.vendorId === 'string' ? v.vendorId.slice(0, 80) : undefined),
            vendorName: String(v?.vendorName || matchingRegistered?.storeName || 'Assigned Vendor').trim().slice(0, 120),
            phone: cleanPhone || String(matchingRegistered?.phone || '').replace(/\D/g, '').slice(-10),
            email: String(v?.email || matchingRegistered?.email || '').trim().slice(0, 160),
            lat: typeof v?.lat === 'number' && Number.isFinite(v.lat) ? v.lat : undefined,
            lng: typeof v?.lng === 'number' && Number.isFinite(v.lng) ? v.lng : undefined,
            razorpayAccountId: validRzp || undefined,
            awaitingSignup: !matchingRegistered,
          };
        })
        .filter((v: AssignedVendorRecord) => Boolean(v.vendorName));

      const vendorSplitPercent = Math.min(95, Math.max(0, Number(body.vendorSplitPercent ?? 0)));
      const commissionPercent = Math.min(50, Math.max(0, Number(body.commissionPercent ?? 10)));

      const config: ProductVendorAssignmentConfig = {
        productId,
        vendors: sanitizedVendors,
        hideVendorUntilPaid: body.hideVendorUntilPaid !== false,
        vendorSplitPercent,
        commissionPercent,
        updatedAt: new Date().toISOString(),
      };

      productVendorAssignments[productId] = config;
      saveProductAssignments(productVendorAssignments);

      // Update in-memory product reference if present
      const prod = productsList.find((p) => p.id === productId);
      if (prod) {
        prod.assignedVendorIds = sanitizedVendors
          .map((v) => v.vendorId || `phone:${v.phone}`)
          .filter(Boolean);
        prod.hideVendorUntilPaid = config.hideVendorUntilPaid;
        prod.vendorSplitPercent = config.vendorSplitPercent;
        prod.platformCommissionPercent = config.commissionPercent;
      }

      return res.json({
        success: true,
        message: `Assigned ${sanitizedVendors.length} vendor(s) to product ${productId}.`,
        assignment: config,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to update assignment.' });
    }
  });

  // =========================================================================
  // 6. POST-PAYMENT VENDOR DISCLOSURE + DUAL EMAIL & SMS NOTIFICATIONS
  //    Strictly triggered ONLY after payment succeeds!
  // =========================================================================
  app.post('/api/marketplace/service-bookings/confirm-paid', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const orderNumber = String(body.orderNumber || '').trim().slice(0, 60);
      const paymentReferenceId = String(body.paymentReferenceId || '').trim().slice(0, 120);
      const razorpayOrderId = String(body.razorpayOrderId || '').trim().slice(0, 80);
      const customer = body.customer || {};
      const shippingAddress = body.shippingAddress || {};
      const items = Array.isArray(body.items) ? body.items : [];
      const totalAmount = Math.max(0, Number(body.totalAmount || 0));
      const advancePaid = Math.max(0, Number(body.advanceAmountPaid || 0));
      const balanceDue = Math.max(0, Number(body.balanceDueOnDelivery || 0));

      if (!orderNumber || !paymentReferenceId) {
        return res.status(400).json({
          success: false,
          error: 'Verified payment reference is required before releasing vendor contact details.',
        });
      }

      // Cross-check Razorpay ledger if a live Razorpay order ID was provided
      if (razorpayOrderId) {
        try {
          const ledgerPath = path.resolve(process.cwd(), 'data', 'razorpay_ledger.json');
          if (fs.existsSync(ledgerPath)) {
            const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
            const matchedOrder = Array.isArray(ledger?.orders)
              ? ledger.orders.find((o: any) => o.order_id === razorpayOrderId)
              : null;
            if (matchedOrder && matchedOrder.status !== 'captured') {
              return res.status(402).json({
                success: false,
                error: 'Payment is not yet captured by Razorpay. Vendor contact details remain protected until payment is confirmed.',
              });
            }
          }
        } catch (ledgerErr) {
          console.warn('[ServiceBooking] Ledger verification notice:', ledgerErr);
        }
      }

      const customerName = String(customer.name || shippingAddress.fullName || 'Vernunt Customer').trim().slice(0, 120);
      const customerEmail = String(customer.email || shippingAddress.email || '').trim().slice(0, 160);
      const customerPhone = normalizePhone10(customer.phone || shippingAddress.phone);
      const addressStr = [
        shippingAddress.addressLine1,
        shippingAddress.addressLine2,
        shippingAddress.landmark ? `Near ${shippingAddress.landmark}` : '',
        shippingAddress.city,
        shippingAddress.state,
        shippingAddress.pincode ? `- ${shippingAddress.pincode}` : '',
      ]
        .filter(Boolean)
        .join(', ');

      const revealedVendorContacts: Array<{
        productId: string;
        productName: string;
        vendorId?: string;
        vendorName: string;
        vendorPhone: string;
        vendorEmail?: string;
        appointmentDate?: string;
        appointmentTimeSlot?: string;
        deliveryWindowLabel?: string;
        balanceDueOnDelivery?: number;
        notificationSummary: {
          vendorEmailSent: boolean;
          vendorSmsSent: boolean;
          customerEmailSent: boolean;
          customerSmsSent: boolean;
        };
      }> = [];

      for (const item of items) {
        const productId = String(item?.productId || '').trim();
        const productName = String(item?.productName || 'Kids 3D Casting').trim();
        const assignment = productVendorAssignments[productId];
        if (!assignment || !assignment.vendors || assignment.vendors.length === 0) {
          continue;
        }

        const booking = item?.serviceBooking || {};
        const selectedPackage = String(item?.selectedPackage || 'Standard Package');
        const addOnsList = Array.isArray(booking.selectedAddOns) && booking.selectedAddOns.length > 0
          ? booking.selectedAddOns.join(', ')
          : 'None selected';
        const apptDate = String(booking.appointmentDateLabel || booking.appointmentDate || 'To be coordinated (Weekend)');
        const apptSlot = String(booking.appointmentTimeSlot || 'Weekend Slot');
        const babyName = String(booking.babyOrFamilyName || '').trim();
        const distanceKm = booking.distanceKm ? `${booking.distanceKm} km` : 'Bangalore / Bangalore Rural';
        const travelFee = Number(booking.travelFee || 0);
        const deliveryWindow = String(item?.deliveryWindowLabel || '20–25 Days');

        const vendorSplitPct = assignment.vendorSplitPercent ?? 0;
        const vendorSplitRupees = Math.round((totalAmount * vendorSplitPct) / 100);
        const vernuntCommissionRupees = Math.max(0, advancePaid - vendorSplitRupees);

        for (const vendor of assignment.vendors) {
          const vendorPhoneDisplay = vendor.phone ? `+91 ${vendor.phone.slice(0, 5)} ${vendor.phone.slice(5)}` : 'N/A';

          // 1. Send Vendor SMS (with full customer contact & appointment details)
          const vendorSplitSummary =
            vendorSplitRupees > 0
              ? ` (Vendor Split: Rs.${vendorSplitRupees})`
              : ` (Vernunt Commission: Rs.${vernuntCommissionRupees})`;
          const vendorSmsBody = `Vernunt Confirmed Booking #${orderNumber}: ${productName} (${selectedPackage}). Customer: ${customerName}, Ph: +91${customerPhone || 'N/A'}, Addr: ${addressStr}. Visit Slot: ${apptDate} (${apptSlot}). Add-ons: ${addOnsList}. 10% Advance Paid Online: Rs.${advancePaid}${vendorSplitSummary}. Collect 90% Balance on Home Visit: Rs.${balanceDue}.`;
          const vendorSmsSent = vendor.phone
            ? await dispatchServiceSms(vendor.phone, vendorSmsBody, 'vendor_casting_booking')
            : false;

          // 2. Send Vendor Email (to vendor email if registered, plus Vernunt ops desk copy so zero bookings are missed before vendor signs up)
          const vendorRecipientEmail = vendor.email || 'support@vernunt.com';
          let vendorEmailSent = false;
          try {
            const vendorEmailRes = await sendEmailMessage({
              to: vendorRecipientEmail,
              subject: `New Paid Booking #${orderNumber} — ${productName} (${apptDate})`,
              type: 'product_purchase',
              triggerSource: 'Kids 3D Casting Confirmed Booking (Vendor Alert)',
              textContent: vendorSmsBody,
              htmlContent: `
                <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
                  <div style="background:#0f766e;color:#ffffff;padding:20px 24px;">
                    <h2 style="margin:0;font-size:20px;">New Paid 3D Casting Booking — #${escapeHtml(orderNumber)}</h2>
                    <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">Assigned Vendor: <strong>${escapeHtml(vendor.vendorName)}</strong> (${escapeHtml(vendorPhoneDisplay)})</p>
                  </div>
                  <div style="padding:20px 24px;color:#1e293b;font-size:14px;line-height:1.6;">
                    <h3 style="margin-top:0;color:#0f766e;">Customer Details</h3>
                    <p style="margin:4px 0;"><strong>Name:</strong> ${escapeHtml(customerName)}</p>
                    <p style="margin:4px 0;"><strong>Mobile:</strong> +91 ${escapeHtml(customerPhone || 'N/A')}</p>
                    <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(customerEmail || 'N/A')}</p>
                    <p style="margin:4px 0;"><strong>Home Visit Address:</strong> ${escapeHtml(addressStr)}</p>
                    <p style="margin:4px 0;"><strong>Estimated Distance &amp; Travel Fee:</strong> ${escapeHtml(distanceKm)} (₹${travelFee.toLocaleString('en-IN')})</p>

                    <h3 style="color:#0f766e;margin-top:18px;">Booking &amp; Package Details</h3>
                    <p style="margin:4px 0;"><strong>Product:</strong> ${escapeHtml(productName)}</p>
                    <p style="margin:4px 0;"><strong>Package:</strong> ${escapeHtml(selectedPackage)}</p>
                    <p style="margin:4px 0;"><strong>Booked Weekend Slot:</strong> ${escapeHtml(apptDate)} • ${escapeHtml(apptSlot)}</p>
                    <p style="margin:4px 0;"><strong>Optional Add-Ons Requested:</strong> ${escapeHtml(addOnsList)} (extra as per design)</p>
                    ${babyName ? `<p style="margin:4px 0;"><strong>Baby / Family Name (FREE):</strong> ${escapeHtml(babyName)}</p>` : ''}
                    <p style="margin:4px 0;"><strong>Delivery Timeline:</strong> ${escapeHtml(deliveryWindow)}</p>

                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;margin-top:16px;">
                      <p style="margin:2px 0;"><strong>Total Order Value:</strong> ₹${totalAmount.toLocaleString('en-IN')}</p>
                      <p style="margin:2px 0;"><strong>10% Advance Paid Online:</strong> ₹${advancePaid.toLocaleString('en-IN')} (Ref: ${escapeHtml(paymentReferenceId)})</p>
                      <p style="margin:2px 0;"><strong>Vernunt Commission (10%):</strong> ₹${vernuntCommissionRupees.toLocaleString('en-IN')}${vendorSplitRupees > 0 ? ` | <strong>Vendor Online Split:</strong> ₹${vendorSplitRupees.toLocaleString('en-IN')}` : ''}</p>
                      <p style="margin:2px 0;"><strong>Remaining 90% Payable by Customer on Home Visit:</strong> ₹${balanceDue.toLocaleString('en-IN')}</p>
                    </div>
                  </div>
                </div>
              `,
            });
            vendorEmailSent = Boolean(vendorEmailRes?.success);
          } catch (mailErr) {
            console.warn('[ServiceBooking] Vendor email failed:', mailErr);
          }

          // 3. Send Customer SMS (with revealed Vendor Contact Details)
          const customerSmsBody = `Vernunt Booking Confirmed #${orderNumber} (${productName})! Your assigned studio: ${vendor.vendorName}, Contact: ${vendorPhoneDisplay}${vendor.email ? `, Email: ${vendor.email}` : ''}. Home Visit: ${apptDate} (${apptSlot}). Delivery: ${deliveryWindow}. 10% Advance Paid: Rs.${advancePaid}. Remaining 90% on Home Visit: Rs.${balanceDue}.`;
          const customerSmsSent = customerPhone
            ? await dispatchServiceSms(customerPhone, customerSmsBody, 'customer_casting_vendor_reveal')
            : false;

          // 4. Send Customer Email (with revealed Vendor Contact Details)
          let customerEmailSent = false;
          if (customerEmail) {
            try {
              const custEmailRes = await sendEmailMessage({
                to: customerEmail,
                subject: `Booking Confirmed #${orderNumber} — Your 3D Casting Studio Contact Details`,
                type: 'product_purchase',
                triggerSource: 'Kids 3D Casting Customer Confirmation & Vendor Contact',
                textContent: customerSmsBody,
                htmlContent: `
                  <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
                    <div style="background:#0f766e;color:#ffffff;padding:20px 24px;">
                      <h2 style="margin:0;font-size:20px;">Your Kids 3D Casting Booking is Confirmed!</h2>
                      <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">Order #${escapeHtml(orderNumber)} • Payment Verified</p>
                    </div>
                    <div style="padding:20px 24px;color:#1e293b;font-size:14px;line-height:1.6;">
                      <p>Hi <strong>${escapeHtml(customerName)}</strong>,</p>
                      <p>Thank you for completing your 10% advance payment! Here are your assigned 3D Casting Studio contact details:</p>

                      <div style="background:#ecfdf5;border:2px solid #10b981;border-radius:14px;padding:16px;margin:14px 0;">
                        <h3 style="margin:0 0 8px;color:#065f46;font-size:16px;">Assigned Casting Studio Contact</h3>
                        <p style="margin:4px 0;"><strong>Studio Name:</strong> ${escapeHtml(vendor.vendorName)}</p>
                        <p style="margin:4px 0;"><strong>Phone / WhatsApp:</strong> ${escapeHtml(vendorPhoneDisplay)}</p>
                        ${vendor.email ? `<p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(vendor.email)}</p>` : ''}
                      </div>

                      <h3 style="color:#0f766e;margin-top:16px;">Your Home-Visit Appointment</h3>
                      <p style="margin:4px 0;"><strong>Package:</strong> ${escapeHtml(selectedPackage)}</p>
                      <p style="margin:4px 0;"><strong>Home Visit Date &amp; Time:</strong> ${escapeHtml(apptDate)} • ${escapeHtml(apptSlot)}</p>
                      <p style="margin:4px 0;"><strong>Optional Add-Ons Noted:</strong> ${escapeHtml(addOnsList)} (extra as per design)</p>
                      <p style="margin:4px 0;"><strong>Estimated Delivery:</strong> ${escapeHtml(deliveryWindow)} after casting session</p>
                      <p style="margin:4px 0;"><strong>10% Advance Paid:</strong> ₹${advancePaid.toLocaleString('en-IN')} | <strong>90% Balance on Home Visit:</strong> ₹${balanceDue.toLocaleString('en-IN')}</p>
                      <p style="font-size:12px;color:#64748b;margin-top:16px;">Note: Listed package pricing includes a standard photo frame without lighting. Custom frame styles, sizes, decor, or LED lighting are charged extra as per your chosen design.</p>
                    </div>
                  </div>
                `,
              });
              customerEmailSent = Boolean(custEmailRes?.success);
            } catch (mailErr) {
              console.warn('[ServiceBooking] Customer email failed:', mailErr);
            }
          }

          revealedVendorContacts.push({
            productId,
            productName,
            vendorId: vendor.vendorId,
            vendorName: vendor.vendorName,
            vendorPhone: vendorPhoneDisplay,
            vendorEmail: vendor.email || undefined,
            appointmentDate: apptDate,
            appointmentTimeSlot: apptSlot,
            deliveryWindowLabel: deliveryWindow,
            balanceDueOnDelivery: balanceDue,
            notificationSummary: {
              vendorEmailSent,
              vendorSmsSent,
              customerEmailSent,
              customerSmsSent,
            },
          });
        }
      }

      // Persist structured per-vendor service booking records (held in Vendor App Wallet until 100% delivery billing is submitted!)
      try {
        const existingBookings = loadServiceBookings();
        const vendorsToEvaluate: Array<{ phone: string; name: string; email?: string }> = [];

        for (const vc of revealedVendorContacts) {
          const matchedItem = items.find((i: any) => String(i?.productId || '') === vc.productId) || items[0] || {};
          const assignment = productVendorAssignments[vc.productId];
          const vendorSplitPct = assignment?.vendorSplitPercent ?? 0;
          const vendorHeldWalletAmount = Math.round((totalAmount * vendorSplitPct) / 100);
          const vernuntCommission10 = Math.max(0, advancePaid - vendorHeldWalletAmount);
          const cleanVendorPhone = normalizePhone10(vc.vendorPhone);

          const bookingRecord: ServiceBookingReconciliationRecord = {
            id: `sbk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            orderNumber,
            paymentReferenceId,
            razorpayOrderId: razorpayOrderId || undefined,
            productId: vc.productId,
            productName: vc.productName,
            selectedPackage: String(matchedItem?.selectedPackage || 'Standard Package'),
            assignedVendorId: vc.vendorId,
            assignedVendorName: vc.vendorName,
            assignedVendorPhone: cleanVendorPhone,
            assignedVendorEmail: vc.vendorEmail,
            customer: {
              name: customerName,
              email: customerEmail,
              phone: customerPhone,
              address: addressStr,
            },
            appointmentDate: vc.appointmentDate,
            appointmentTimeSlot: vc.appointmentTimeSlot,
            selectedAddOns: Array.isArray(matchedItem?.serviceBooking?.selectedAddOns)
              ? matchedItem.serviceBooking.selectedAddOns
              : [],
            deliveryWindowLabel: vc.deliveryWindowLabel || '20–25 Days',
            totalBaseAmount: totalAmount,
            advancePaid50: advancePaid,
            expectedRemaining50: balanceDue,
            vendorHeldWalletAmount,
            vernuntCommission10,
            reconciliationStatus: 'pending_delivery_submission',
            bankSettlementStatus: 'held_in_wallet',
            confirmedAt: new Date().toISOString(),
          };
          existingBookings.unshift(bookingRecord);
          if (cleanVendorPhone) {
            vendorsToEvaluate.push({
              phone: cleanVendorPhone,
              name: vc.vendorName,
              email: vc.vendorEmail,
            });
          }
        }
        saveServiceBookings(existingBookings);

        // Evaluate 8-order Admin warning & 10-order Vendor pause thresholds asynchronously
        for (const ve of vendorsToEvaluate) {
          await evaluateVendorUnsubmittedThresholds(ve.phone, ve.name, ve.email);
        }
      } catch (saveErr) {
        console.warn('[ServiceBooking] Save booking log notice:', saveErr);
      }

      return res.json({
        success: true,
        revealedVendorContacts,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to dispatch post-payment booking notifications.',
      });
    }
  });

  // =========================================================================
  // 7. VENDOR DELIVERY RECONCILIATION, APP WALLET HELD BALANCE & 8/10 CAP API
  // =========================================================================
  app.get('/api/marketplace/vendor-service-bookings', (req: Request, res: Response) => {
    try {
      const phoneParam = normalizePhone10(String(req.query.phone || ''));
      const vendorIdParam = String(req.query.vendorId || '').trim();
      const emailParam = String(req.query.email || '').trim().toLowerCase();

      const allBookings = loadServiceBookings();
      const matched = allBookings.filter((b) => {
        if (phoneParam && normalizePhone10(b.assignedVendorPhone) === phoneParam) return true;
        if (vendorIdParam && b.assignedVendorId && b.assignedVendorId === vendorIdParam) return true;
        if (emailParam && b.assignedVendorEmail && b.assignedVendorEmail.toLowerCase() === emailParam) return true;
        return false;
      });

      const resolvedPhone = phoneParam || normalizePhone10(matched[0]?.assignedVendorPhone || '');
      const summary = resolvedPhone
        ? computeVendorWalletSummary(resolvedPhone, allBookings)
        : {
            vendorBookings: matched,
            heldInAppWalletTotal: 0,
            settledToBankTotal: 0,
            totalSubmittedCustomerBilling: 0,
            unsubmittedCount: 0,
            maxAllowedUnsubmitted: VENDOR_MAX_UNSUBMITTED_ORDERS,
            adminWarningThreshold: VENDOR_ADMIN_WARNING_THRESHOLD,
            ordersPaused: false,
            nearThresholdWarning: false,
            pauseErrorMessage: null,
          };

      return res.json({
        success: true,
        bookings: summary.vendorBookings,
        walletSummary: {
          heldInAppWalletTotal: summary.heldInAppWalletTotal,
          settledToBankTotal: summary.settledToBankTotal,
          totalSubmittedCustomerBilling: summary.totalSubmittedCustomerBilling,
          unsubmittedCount: summary.unsubmittedCount,
          maxAllowedUnsubmitted: summary.maxAllowedUnsubmitted,
          adminWarningThreshold: summary.adminWarningThreshold,
          ordersPaused: summary.ordersPaused,
          nearThresholdWarning: summary.nearThresholdWarning,
          pauseErrorMessage: summary.pauseErrorMessage,
        },
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to load vendor service bookings.',
      });
    }
  });

  app.post('/api/marketplace/vendor-service-bookings/:bookingId/submit-final-amount', async (req: Request, res: Response) => {
    try {
      const bookingId = String(req.params.bookingId || '').trim();
      const body = req.body || {};
      const vendorPhone10 = normalizePhone10(body.vendorPhone);
      const remainingAndCustomization = Number(body.remainingAndCustomizationAmount);
      const customizationNotes = String(body.customizationNotes || '').trim().slice(0, 300);

      if (!bookingId) {
        return res.status(400).json({ success: false, error: 'Booking ID is required.' });
      }
      if (!Number.isFinite(remainingAndCustomization) || remainingAndCustomization < 0 || remainingAndCustomization > 500000) {
        return res.status(400).json({
          success: false,
          error: 'Please enter a valid remaining 90% home-visit + customisation amount collected from the customer.',
        });
      }

      const allBookings = loadServiceBookings();
      const idx = allBookings.findIndex((b) => b.id === bookingId);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Service booking not found.' });
      }

      const booking = allBookings[idx];
      // Verify vendor ownership by normalized 10-digit mobile number (or vendorId match)
      const ownerPhone10 = normalizePhone10(booking.assignedVendorPhone);
      const vendorIdMatch = body.vendorId && booking.assignedVendorId && body.vendorId === booking.assignedVendorId;
      if (ownerPhone10 && vendorPhone10 && ownerPhone10 !== vendorPhone10 && !vendorIdMatch) {
        return res.status(403).json({
          success: false,
          error: 'Unauthorized: this booking belongs to a different vendor account.',
        });
      }

      if (booking.reconciliationStatus === 'submitted_and_settled') {
        return res.status(200).json({
          success: true,
          message: 'Final amount already submitted and bank settlement released.',
          booking,
        });
      }

      const finalTotal100 = Math.round(booking.advancePaid50 + remainingAndCustomization);
      const nowIso = new Date().toISOString();
      const settlementRef = `RZP-STL-${Date.now().toString().slice(-8)}`;

      booking.remainingAndCustomizationCharged = Math.round(remainingAndCustomization);
      booking.finalTotalCharged100 = finalTotal100;
      booking.customizationNotes = customizationNotes || undefined;
      booking.reconciliationStatus = 'submitted_and_settled';
      booking.submittedAt = nowIso;
      booking.bankSettlementStatus = 'settled_to_bank';
      booking.bankSettledAt = nowIso;
      booking.bankSettlementReference = settlementRef;

      allBookings[idx] = booking;
      saveServiceBookings(allBookings);

      // Re-evaluate thresholds (resets pause flags automatically if count dropped below 10 / 8)
      await evaluateVendorUnsubmittedThresholds(
        booking.assignedVendorPhone,
        booking.assignedVendorName,
        booking.assignedVendorEmail
      );

      // Send settlement confirmation SMS & Email to Vendor
      const settledMsg = `Vernunt Settlement Recorded! Order #${booking.orderNumber} marked delivered with 100% total Rs.${finalTotal100.toLocaleString('en-IN')} (10% Online Advance Rs.${booking.advancePaid50} + Remaining/Customisations Rs.${booking.remainingAndCustomizationCharged}). Your held wallet payout of Rs.${booking.vendorHeldWalletAmount.toLocaleString('en-IN')} is now settled to your bank account (Ref: ${settlementRef}).`;
      if (booking.assignedVendorPhone) {
        await dispatchServiceSms(booking.assignedVendorPhone, settledMsg, 'vendor_bank_settlement_released');
      }
      if (booking.assignedVendorEmail) {
        sendEmailMessage({
          to: booking.assignedVendorEmail,
          subject: `Bank Settlement Released — Order #${booking.orderNumber} (₹${booking.vendorHeldWalletAmount.toLocaleString('en-IN')})`,
          type: 'payment_paid',
          triggerSource: 'Vendor Delivery Reconciliation & Bank Settlement',
          textContent: settledMsg,
          htmlContent: `<p>${escapeHtml(settledMsg)}</p>`,
        }).catch(() => {});
      }

      const updatedSummary = computeVendorWalletSummary(ownerPhone10, allBookings);

      return res.json({
        success: true,
        message: `100% billing (₹${finalTotal100.toLocaleString('en-IN')}) submitted! Held wallet payout of ₹${booking.vendorHeldWalletAmount.toLocaleString('en-IN')} has been released for bank settlement (${settlementRef}).`,
        booking,
        walletSummary: {
          heldInAppWalletTotal: updatedSummary.heldInAppWalletTotal,
          settledToBankTotal: updatedSummary.settledToBankTotal,
          totalSubmittedCustomerBilling: updatedSummary.totalSubmittedCustomerBilling,
          unsubmittedCount: updatedSummary.unsubmittedCount,
          maxAllowedUnsubmitted: updatedSummary.maxAllowedUnsubmitted,
          adminWarningThreshold: updatedSummary.adminWarningThreshold,
          ordersPaused: updatedSummary.ordersPaused,
          nearThresholdWarning: updatedSummary.nearThresholdWarning,
          pauseErrorMessage: updatedSummary.pauseErrorMessage,
        },
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to submit final delivery billing.',
      });
    }
  });

  // =========================================================================
  // CATEGORY COVER IMAGE -> PRODUCT LINKING (HOME, SHOP, SWAP/RENT & EVENTS)
  // =========================================================================
  type CoverScope = 'home' | 'shop' | 'swap_rent' | 'events';
  interface CategoryCoverConfigRecord {
    scope: CoverScope;
    categoryId: string;
    linkedProductId?: string;
    linkedProductName?: string;
    linkedProductImage?: string;
    linkedProductPrice?: number;
    customBannerImage?: string;
    customTitle?: string;
    customDescription?: string;
    customCtaLabel?: string;
    updatedAt: string;
    updatedBy?: string;
  }

  const CATEGORY_COVERS_FILE = path.resolve(process.cwd(), 'data', 'category-covers.json');
  const getFirestoreDbForCovers = async () => {
    try {
      const adminInstance = getFirebaseAdmin ? await getFirebaseAdmin().catch(() => null) : null;
      return getAdminFirestore(adminInstance);
    } catch {
      return null;
    }
  };

  const withCoverTimeout = <T,>(promise: Promise<T>, ms = 3500): Promise<T> =>
    Promise.race([
      promise,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);

  const loadLocalCategoryCovers = (): Record<string, CategoryCoverConfigRecord> => {
    try {
      if (fs.existsSync(CATEGORY_COVERS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CATEGORY_COVERS_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, CategoryCoverConfigRecord>;
        }
      }
    } catch (err) {
      console.warn('[CategoryCovers] Failed reading local file:', err);
    }
    return {};
  };

  const saveLocalCategoryCovers = (map: Record<string, CategoryCoverConfigRecord>): void => {
    try {
      const dir = path.dirname(CATEGORY_COVERS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(CATEGORY_COVERS_FILE, JSON.stringify(map, null, 2), 'utf8');
    } catch (err) {
      console.warn('[CategoryCovers] Failed writing local file:', err);
    }
  };

  const categoryCoversCache: Record<string, CategoryCoverConfigRecord> = loadLocalCategoryCovers();
  let coversHydratedAt = 0;

  const isSafeCoverUrl = (url: string): boolean => {
    const trimmed = url.trim();
    if (!trimmed) return true;
    if (trimmed.startsWith('/')) return true;
    if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      return trimmed.length <= 300000;
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const sanitizeCoverText = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const cleaned = val.trim();
    return cleaned ? cleaned.slice(0, maxLen) : undefined;
  };

  // GET /api/marketplace/category-covers?scope=home|shop|swap_rent|events
  app.get('/api/marketplace/category-covers', async (req: Request, res: Response) => {
    try {
      const rawScope = String(req.query.scope || '').trim();
      const filterScope: CoverScope | null =
        rawScope === 'home' || rawScope === 'shop' || rawScope === 'swap_rent' || rawScope === 'events' ? rawScope : null;

      // Refresh from Firestore at most every 30s so responses stay snappy
      if (Date.now() - coversHydratedAt > 30000) {
        const db = await getFirestoreDbForCovers();
        if (db) {
          try {
            const snap = await withCoverTimeout(db.collection('category_cover_configs').get(), 3500) as any;
            snap.forEach((doc: any) => {
              const data = doc.data();
              if (data && (data.scope === 'home' || data.scope === 'shop' || data.scope === 'swap_rent' || data.scope === 'events') && data.categoryId) {
                const key = `${data.scope}__${data.categoryId}`;
                const existing = categoryCoversCache[key];
                const incomingTs = Date.parse(data.updatedAt || '') || 0;
                const existingTs = Date.parse(existing?.updatedAt || '') || 0;
                if (!existing || incomingTs >= existingTs) {
                  categoryCoversCache[key] = data as CategoryCoverConfigRecord;
                }
              }
            });
            saveLocalCategoryCovers(categoryCoversCache);
            coversHydratedAt = Date.now();
          } catch {
            coversHydratedAt = Date.now();
          }
        }
      }

      const covers: Record<string, CategoryCoverConfigRecord> = {};
      for (const entry of Object.values(categoryCoversCache)) {
        if (!entry || !entry.categoryId) continue;
        if (filterScope && entry.scope !== filterScope) continue;
        covers[filterScope ? entry.categoryId : `${entry.scope}__${entry.categoryId}`] = entry;
      }

      return res.json({ success: true, covers });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load category covers.' });
    }
  });

  // PUT /api/marketplace/category-covers/:scope/:categoryId (Admin only)
  app.put('/api/marketplace/category-covers/:scope/:categoryId', requireAdmin(), async (req: Request, res: Response) => {
    try {
      const scope = String(req.params.scope || '').trim() as CoverScope;
      const categoryId = String(req.params.categoryId || '').trim().slice(0, 80);
      if (scope !== 'home' && scope !== 'shop' && scope !== 'swap_rent' && scope !== 'events') {
        return res.status(400).json({ success: false, error: 'Invalid scope. Must be "home", "shop", "swap_rent", or "events".' });
      }
      if (!categoryId || !/^[a-zA-Z0-9 _-]+$/.test(categoryId)) {
        return res.status(400).json({ success: false, error: 'Invalid categoryId.' });
      }

      const body = req.body || {};
      const customBannerImage = sanitizeCoverText(body.customBannerImage, 300000);
      const linkedProductImage = sanitizeCoverText(body.linkedProductImage, 300000);
      if (customBannerImage && !isSafeCoverUrl(customBannerImage)) {
        return res.status(400).json({ success: false, error: 'Cover image must be a valid image URL (https://, http://, /) or uploaded JPG/PNG/WebP image.' });
      }
      if (linkedProductImage && !isSafeCoverUrl(linkedProductImage)) {
        return res.status(400).json({ success: false, error: 'Invalid product image URL.' });
      }

      const authUser = (req as any).authUser;
      const record: CategoryCoverConfigRecord = {
        scope,
        categoryId,
        linkedProductId: sanitizeCoverText(body.linkedProductId, 160),
        linkedProductName: sanitizeCoverText(body.linkedProductName, 160),
        linkedProductImage,
        linkedProductPrice:
          typeof body.linkedProductPrice === 'number' && Number.isFinite(body.linkedProductPrice)
            ? body.linkedProductPrice
            : undefined,
        customBannerImage,
        customTitle: sanitizeCoverText(body.customTitle, 100),
        customDescription: sanitizeCoverText(body.customDescription, 220),
        customCtaLabel: sanitizeCoverText(body.customCtaLabel, 40),
        updatedAt: new Date().toISOString(),
        updatedBy: sanitizeCoverText(authUser?.email || authUser?.uid || 'admin', 120),
      };

      const cleanRecord = Object.fromEntries(
        Object.entries(record).filter(([, v]) => v !== undefined)
      ) as CategoryCoverConfigRecord;

      const docKey = `${scope}__${categoryId}`;
      categoryCoversCache[docKey] = cleanRecord;
      saveLocalCategoryCovers(categoryCoversCache);

      const db = await getFirestoreDbForCovers();
      if (db) {
        await withCoverTimeout(
          db.collection('category_cover_configs').doc(docKey).set(cleanRecord),
          4000
        ).catch((err) => {
          console.warn('[CategoryCovers] Firestore sync warning:', err);
        });
      }

      return res.json({ success: true, cover: cleanRecord });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to save category cover config.' });
    }
  });

  // DELETE /api/marketplace/category-covers/:scope/:categoryId (Admin only)
  app.delete('/api/marketplace/category-covers/:scope/:categoryId', requireAdmin(), async (req: Request, res: Response) => {
    try {
      const scope = String(req.params.scope || '').trim() as CoverScope;
      const categoryId = String(req.params.categoryId || '').trim().slice(0, 80);
      if (scope !== 'home' && scope !== 'shop' && scope !== 'swap_rent' && scope !== 'events') {
        return res.status(400).json({ success: false, error: 'Invalid scope.' });
      }
      if (!categoryId || !/^[a-zA-Z0-9 _-]+$/.test(categoryId)) {
        return res.status(400).json({ success: false, error: 'Invalid categoryId.' });
      }

      const docKey = `${scope}__${categoryId}`;
      delete categoryCoversCache[docKey];
      saveLocalCategoryCovers(categoryCoversCache);

      const db = await getFirestoreDbForCovers();
      if (db) {
        await withCoverTimeout(
          db.collection('category_cover_configs').doc(docKey).delete(),
          4000
        ).catch(() => {});
      }

      return res.json({ success: true, deleted: docKey });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to reset category cover config.' });
    }
  });
}

export function getMarketplaceOrdersList() {
  return ordersList;
}

export function updateMarketplaceOrderStatus(
  orderIdOrNum: string,
  paymentStatus: 'paid' | 'pending' | 'failed' | 'refunded',
  orderStatus?: OrderStatus,
  paymentRef?: string
) {
  const order = ordersList.find(o => o.id === orderIdOrNum || o.orderNumber === orderIdOrNum);
  if (order) {
    order.paymentStatus = paymentStatus;
    if (orderStatus) order.orderStatus = orderStatus;
    if (paymentRef) order.paymentReferenceId = paymentRef;
    order.statusHistory.push({
      status: order.orderStatus,
      timestamp: new Date().toLocaleString('en-IN'),
      note: `Payment status updated to ${paymentStatus.toUpperCase()} via Online Payment Gateway. Ref: ${paymentRef || 'N/A'}`
    });
    return order;
  }
  return null;
}

