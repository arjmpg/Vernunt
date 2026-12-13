import type { VendorProfile, VendorWithdrawal, VendorInquiry, VendorAnnouncement } from '../types/vendor.ts';
import type { StoreSettings } from '../types/store.ts';
import { DEFAULT_STORE_SETTINGS } from '../types/store.ts';

// Legacy demo vendor IDs purged automatically from browser cache so only real accounts remain
const LEGACY_DEMO_VENDOR_IDS = new Set([
  'vend-montessori-minds',
  'vend-brainy-stem',
  'vend-kiddysafe',
  'vend-littlesprouts',
  'vend-eco-tots',
  'vend-crafty-kids',
]);

const LEGACY_DEMO_WITHDRAWAL_IDS = new Set([
  'wdr-2026-001',
  'wdr-2026-002',
  'wdr-2026-003',
]);

// Zero demo / sandbox data — only real registered vendors, withdrawals, inquiries, and announcements
export const INITIAL_VENDORS: VendorProfile[] = [];
export const INITIAL_WITHDRAWALS: VendorWithdrawal[] = [];
export const INITIAL_INQUIRIES: VendorInquiry[] = [];
export const INITIAL_ANNOUNCEMENTS: VendorAnnouncement[] = [];

// Helper to get Store Settings
export const getStoredStoreSettings = (): StoreSettings => {
  try {
    const saved = localStorage.getItem('vernunt_store_settings_v1');
    return saved ? { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(saved) } : DEFAULT_STORE_SETTINGS;
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
};

// Helper to save Store Settings
export const saveStoredStoreSettings = (settings: StoreSettings) => {
  try {
    localStorage.setItem('vernunt_store_settings_v1', JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('vernunt_store_settings_updated', { detail: settings }));
  } catch (err) {
    console.error('Error saving store settings:', err);
  }
};

// Helper to get Real Vendors (purging any legacy demo entries from cached storage)
export const getStoredVendors = (): VendorProfile[] => {
  try {
    const saved = localStorage.getItem('vernunt_store_vendors_v1');
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter((v: any) => v && v.id && !LEGACY_DEMO_VENDOR_IDS.has(v.id));
    if (cleaned.length !== parsed.length) {
      localStorage.setItem('vernunt_store_vendors_v1', JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
};

// Helper to save Vendors
export const saveStoredVendors = (vendors: VendorProfile[]) => {
  try {
    const cleaned = (Array.isArray(vendors) ? vendors : []).filter(
      (v: any) => v && v.id && !LEGACY_DEMO_VENDOR_IDS.has(v.id)
    );
    localStorage.setItem('vernunt_store_vendors_v1', JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent('vernunt_vendors_updated', { detail: cleaned }));
  } catch (err) {
    console.error('Error saving vendors:', err);
  }
};

// Helper to get Real Withdrawals (purging any legacy demo entries)
export const getStoredWithdrawals = (): VendorWithdrawal[] => {
  try {
    const saved = localStorage.getItem('vernunt_store_withdrawals_v1');
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter(
      (w: any) =>
        w &&
        w.id &&
        !LEGACY_DEMO_WITHDRAWAL_IDS.has(w.id) &&
        !LEGACY_DEMO_VENDOR_IDS.has(w.vendorId)
    );
    if (cleaned.length !== parsed.length) {
      localStorage.setItem('vernunt_store_withdrawals_v1', JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
};

// Helper to save Withdrawals
export const saveStoredWithdrawals = (withdrawals: VendorWithdrawal[]) => {
  try {
    const cleaned = (Array.isArray(withdrawals) ? withdrawals : []).filter(
      (w: any) =>
        w &&
        w.id &&
        !LEGACY_DEMO_WITHDRAWAL_IDS.has(w.id) &&
        !LEGACY_DEMO_VENDOR_IDS.has(w.vendorId)
    );
    localStorage.setItem('vernunt_store_withdrawals_v1', JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent('vernunt_withdrawals_updated', { detail: cleaned }));
  } catch (err) {
    console.error('Error saving withdrawals:', err);
  }
};
