import { authFetch, downloadProtectedFile } from './adminAuthHeaders.ts';

export type CouponMode = 'shared' | 'unique_batch';
export type CouponDiscountType = 'percentage' | 'fixed_cart' | 'free_shipping';
export type CouponScope = 'both' | 'store' | 'events';

export interface AdminCouponCampaign {
  id: string;
  title: string;
  mode: CouponMode;
  code: string;
  discountType: CouponDiscountType;
  amount: number;
  minSpend: number;
  maxDiscount?: number;
  description: string;
  applicableTo: CouponScope;
  includeInGPay: boolean;
  isActive: boolean;
  isExpired?: boolean;
  expiresAt?: string;
  maxRedemptions?: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
  highlightText?: string;
  stats: {
    totalCodes: number;
    availableCodes: number;
    issuedCodes: number;
    redeemedCodes: number;
  };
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

export interface RedemptionLogEntry {
  id: string;
  code: string;
  campaignId: string;
  orderId: string;
  channel: 'store' | 'events';
  discountAmount: number;
  customerEmail?: string;
  redeemedAt: string;
}

export interface ValidateCouponResponse {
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

export interface AdminCouponsDashboardData {
  campaigns: AdminCouponCampaign[];
  kpis: {
    totalCampaigns: number;
    gpayIncludedCampaigns: number;
    gpayExcludedCampaigns: number;
    totalGPayIncludedCodes: number;
    availableGPayUniqueCodes: number;
    sharedGPayCodes: number;
    totalRedemptions: number;
  };
  gpayPartnerProfile: GPayMerchantPartnerProfile;
  recentRedemptions: RedemptionLogEntry[];
}

export interface PendingDeepLinkCoupon {
  code: string;
  source: string;
  title?: string;
  description?: string;
  applicableTo?: CouponScope;
  capturedAt: string;
}

const STORAGE_PENDING_COUPON_KEY = 'vernunt_pending_gpay_coupon_v1';

// =========================================================================
// CONSUMER CHECKOUT & GPAY DEEP-LINK AUTO-APPLY HELPERS
// =========================================================================

export async function fetchPublicCoupons(channel: 'store' | 'events' | 'all' = 'all'): Promise<any[]> {
  try {
    const res = await fetch(`/api/coupons/public?channel=${encodeURIComponent(channel)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.coupons) ? data.coupons : [];
  } catch {
    return [];
  }
}

export async function validateCouponOnServer(params: {
  code: string;
  channel: 'store' | 'events';
  subtotal: number;
  bypassMinSpend?: boolean;
}): Promise<ValidateCouponResponse> {
  try {
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    return data as ValidateCouponResponse;
  } catch {
    return { valid: false, error: 'Unable to validate coupon right now. Please retry.' };
  }
}

export async function redeemCouponOnServer(params: {
  code: string;
  orderId: string;
  channel: 'store' | 'events';
  subtotal: number;
  customerEmail?: string;
}): Promise<boolean> {
  try {
    const res = await fetch('/api/coupons/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    if (res.ok) {
      clearPendingDeepLinkCoupon(params.code);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getPendingDeepLinkCoupon(): PendingDeepLinkCoupon | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_PENDING_COUPON_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingDeepLinkCoupon;
  } catch {
    return null;
  }
}

export function setPendingDeepLinkCoupon(payload: PendingDeepLinkCoupon): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PENDING_COUPON_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('vernunt_pending_coupon_updated', { detail: payload }));
  } catch {
    // ignore
  }
}

export function clearPendingDeepLinkCoupon(onlyIfMatchesCode?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (onlyIfMatchesCode) {
      const existing = getPendingDeepLinkCoupon();
      if (existing && existing.code.toUpperCase() !== onlyIfMatchesCode.trim().toUpperCase()) {
        return;
      }
    }
    localStorage.removeItem(STORAGE_PENDING_COUPON_KEY);
    window.dispatchEvent(new CustomEvent('vernunt_pending_coupon_updated', { detail: null }));
  } catch {
    // ignore
  }
}

export function formatCouponOfferSummary(c: {
  discountType: CouponDiscountType;
  amount: number;
  maxDiscount?: number;
  minSpend?: number;
}): string {
  if (c.discountType === 'free_shipping') {
    return `Free Express Shipping${c.minSpend ? ` (Min ₹${c.minSpend})` : ''}`;
  }
  if (c.discountType === 'percentage') {
    const cap = c.maxDiscount ? ` up to ₹${c.maxDiscount}` : '';
    return `${c.amount}% Off${cap}${c.minSpend ? ` · Min ₹${c.minSpend}` : ''}`;
  }
  return `Flat ₹${c.amount} Off${c.minSpend ? ` · Min ₹${c.minSpend}` : ''}`;
}

// =========================================================================
// ADMIN COUPON & GPAY MERCHANT PARTNERSHIP API HELPERS
// =========================================================================

export async function fetchAdminCouponsDashboard(): Promise<AdminCouponsDashboardData> {
  const res = await authFetch('/api/coupons/admin/list');
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Admin sign-in required to load coupon campaigns.');
  }
  return {
    campaigns: data.campaigns || [],
    kpis: data.kpis,
    gpayPartnerProfile: data.gpayPartnerProfile,
    recentRedemptions: data.recentRedemptions || []
  };
}

export async function updateGPayMerchantPartnerProfile(
  updates: Partial<GPayMerchantPartnerProfile>
): Promise<GPayMerchantPartnerProfile> {
  const res = await authFetch('/api/coupons/admin/gpay-partner-profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to save Google Pay Merchant Partner profile.');
  }
  return data.gpayPartnerProfile;
}

export async function createAdminCouponCampaign(payload: {
  title: string;
  mode: CouponMode;
  code: string;
  discountType: CouponDiscountType;
  amount: number;
  minSpend: number;
  maxDiscount?: number;
  description: string;
  applicableTo: CouponScope;
  includeInGPay: boolean;
  expiresAt?: string;
  batchSize?: number;
  maxRedemptions?: number;
}): Promise<{ campaign: AdminCouponCampaign; generatedCount: number; sampleCodes: string[] }> {
  const res = await authFetch('/api/coupons/admin/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not create coupon campaign.');
  }
  return {
    campaign: data.campaign,
    generatedCount: data.generatedCount || 0,
    sampleCodes: data.sampleCodes || []
  };
}

export async function updateAdminCouponCampaign(
  id: string,
  updates: Partial<{
    includeInGPay: boolean;
    isActive: boolean;
    applicableTo: CouponScope;
    description: string;
    expiresAt: string;
  }>
): Promise<AdminCouponCampaign> {
  const res = await authFetch(`/api/coupons/admin/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to update coupon campaign.');
  }
  return data.campaign;
}

export async function generateMoreBatchCodes(id: string, count: number): Promise<AdminCouponCampaign> {
  const res = await authFetch(`/api/coupons/admin/${encodeURIComponent(id)}/generate-more`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count })
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to generate additional codes.');
  }
  return data.campaign;
}

export async function deleteAdminCouponCampaign(id: string): Promise<void> {
  const res = await authFetch(`/api/coupons/admin/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to delete campaign.');
  }
}

export async function fetchBatchCodesPreview(id: string, limit = 50): Promise<{ codes: any[]; total: number }> {
  const res = await authFetch(`/api/coupons/admin/${encodeURIComponent(id)}/codes?limit=${limit}`);
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load batch codes.');
  }
  return { codes: data.codes || [], total: data.total || 0 };
}

export async function downloadGPayCouponsCsv(campaignId?: string): Promise<void> {
  const query = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : '';
  const fallbackName = campaignId
    ? `vernunt-gpay-coupons-${campaignId}.csv`
    : `vernunt-google-pay-merchant-coupons.csv`;
  await downloadProtectedFile(`/api/coupons/admin/export-gpay-csv${query}`, fallbackName);
}

export async function downloadGPayPartnerKitJson(): Promise<void> {
  await downloadProtectedFile(
    '/api/coupons/admin/export-gpay-partner-kit',
    'vernunt-gpay-merchant-partner-kit.json'
  );
}
