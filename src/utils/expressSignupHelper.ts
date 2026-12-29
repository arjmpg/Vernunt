import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { ChildProfile, LocationSharing, VerificationStatus } from '../types.ts';
import { auth, db } from './firebase.ts';
import { isAdminUser } from './authRoleHelpers.ts';
import {
  BANGALORE_LOCALITIES_GPS,
  LocalityItem,
  autoDetectUserLocality,
  saveLocalityPreference,
} from './geolocation.ts';
import { captureUserTelemetry } from './telemetry.ts';

export interface ExpressLocationDefaults {
  localityName: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  lat: number;
  lng: number;
  detectionMethod: 'gps' | 'ip' | 'cached' | 'manual' | 'default';
  timezone: string;
  preferredLanguage: string;
  capturedAt: string;
  ipAddress?: string;
  capturedLocationInfo?: string;
}

export interface VerifiedReferralInfo {
  valid: boolean;
  referrerId?: string;
  referrerName?: string;
  referrerCode?: string;
}

export interface ExpressParentProfileInput {
  id: string;
  parentName?: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  authProvider: 'google' | 'phone_otp' | 'email_otp';
  locationDefaults: ExpressLocationDefaults;
  dpdpNoticeLang?: string;
  referralInfo?: VerifiedReferralInfo | null;
}

export type ExpressChildProfile = ChildProfile & {
  city?: string;
  state?: string;
  pincode?: string;
  preferredLanguage?: string;
  timezone?: string;
  profileComplete?: boolean;
  authProvider?: 'google' | 'phone_otp' | 'email_otp';
  emailVerified?: boolean;
  kycRequiredForShopOrSwap?: boolean;
  autoLocationMethod?: string;
  referredByVerifiedParent?: boolean;
  referredByParentId?: string;
  referredByParentName?: string;
};

const DEFAULT_LOCALITY = BANGALORE_LOCALITIES_GPS[0];
export const REFERRAL_STORAGE_KEY = 'vernunt_referral_code';

/**
 * Checks whether a parent/user is approved to browse and connect inside the Playmates tab.
 * Only Admins, VERIFIED profiles, or Aadhaar-verified parents pass this gate.
 */
export function isPlaymatesKycApproved(profile?: Partial<ChildProfile> | null): boolean {
  if (!profile) return false;
  if (isAdminUser(profile as any)) return true;
  if (String(profile.userRole || '').trim() === 'Admin') return true;
  const status = String(profile.verificationStatus || '').trim().toUpperCase();
  if (status === VerificationStatus.VERIFIED) return true;
  if (profile.aadhaarVerified === true) return true;
  return false;
}

/**
 * Returns true if the parent has already submitted KYC documents and is waiting on admin review.
 */
export function isPlaymatesKycPending(profile?: Partial<ChildProfile> | null): boolean {
  if (!profile || isPlaymatesKycApproved(profile)) return false;
  const status = String(profile.verificationStatus || '').trim().toUpperCase();
  const kycStatus = String(profile.kycStatus || '').trim().toLowerCase();
  return status === VerificationStatus.PENDING || kycStatus === 'pending';
}

/**
 * Returns true when an unverified parent signed up via a valid referral link
 * from a KYC-verified parent, allowing them to preview blocked/blurred Playmates profiles.
 * Connecting, messaging, and viewing unblurred details still require full KYC approval.
 */
export function hasVerifiedParentReferralPreview(profile?: Partial<ExpressChildProfile> | null): boolean {
  if (!profile || isPlaymatesKycApproved(profile)) return false;
  return Boolean(profile.referredByVerifiedParent && profile.referredByCode);
}

/**
 * Reads any captured referral code from the current URL, sessionStorage, or localStorage.
 */
export function readStoredReferralCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const urlRef = (params.get('ref') || params.get('referralCode') || '').trim();
    if (urlRef) {
      try {
        sessionStorage.setItem(REFERRAL_STORAGE_KEY, urlRef);
        localStorage.setItem(REFERRAL_STORAGE_KEY, urlRef);
      } catch {
        // ignore storage errors
      }
      return urlRef;
    }
  } catch {
    // ignore URL parse errors
  }

  try {
    const sessionRef = sessionStorage.getItem(REFERRAL_STORAGE_KEY);
    if (sessionRef && sessionRef.trim()) return sessionRef.trim();
  } catch {
    // ignore
  }

  try {
    const localRef = localStorage.getItem(REFERRAL_STORAGE_KEY);
    if (localRef && localRef.trim()) return localRef.trim();
  } catch {
    // ignore
  }

  return null;
}

export function clearStoredReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(REFERRAL_STORAGE_KEY);
    localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Builds a clean Playmates referral link for a KYC-verified parent to share.
 */
export function buildParentReferralLink(profile?: Partial<ChildProfile> | null): {
  code: string;
  url: string;
} {
  const firstWord = String(profile?.parentName || 'PARENT')
    .trim()
    .split(/\s+/)[0]
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase() || 'PARENT';
  const idSuffix = String(profile?.id || 'BLR')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-4)
    .toUpperCase() || 'BLR';
  const code = (profile?.referralCode || `REF-${firstWord}-${idSuffix}`).trim();
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://app.vernunt.com';
  return {
    code,
    url: `${origin}/?ref=${encodeURIComponent(code)}`,
  };
}

/**
 * Checks Firestore (and local cache fallback) to confirm whether a referral code
 * belongs to an existing KYC-verified parent or admin.
 */
export async function verifyReferrerIsKycVerified(
  rawCode?: string | null
): Promise<VerifiedReferralInfo> {
  const code = String(rawCode || '').trim();
  if (!code || code.length < 3) {
    return { valid: false };
  }

  // 1. Check Firestore /users where referralCode matches
  try {
    const q = query(
      collection(db, 'users'),
      where('referralCode', '==', code),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const refData = { id: snap.docs[0].id, ...snap.docs[0].data() } as Partial<ChildProfile>;
      if (isPlaymatesKycApproved(refData)) {
        return {
          valid: true,
          referrerId: refData.id,
          referrerName: refData.parentName || 'A verified parent',
          referrerCode: code,
        };
      }
      return { valid: false, referrerCode: code };
    }
  } catch (err) {
    console.debug('Referral Firestore check note:', err);
  }

  // 2. Fallback to local directory cache (offline / dev preview)
  try {
    const raw = localStorage.getItem('vernunt_users_directory');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const match = parsed.find((u: any) => {
          const uCode = String(u?.referralCode || '').trim();
          const generated = buildParentReferralLink(u).code;
          return uCode.toLowerCase() === code.toLowerCase() || generated.toLowerCase() === code.toLowerCase();
        });
        if (match && isPlaymatesKycApproved(match)) {
          return {
            valid: true,
            referrerId: match.id,
            referrerName: match.parentName || 'A verified parent',
            referrerCode: code,
          };
        }
      }
    }
  } catch {
    // ignore cache errors
  }

  return { valid: false, referrerCode: code };
}

export function getBrowserLocaleDefaults(): { timezone: string; preferredLanguage: string; capturedAt: string } {
  let timezone = 'Asia/Kolkata';
  let preferredLanguage = 'en-IN';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    timezone = 'Asia/Kolkata';
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.language) {
      preferredLanguage = navigator.language;
    }
  } catch {
    preferredLanguage = 'en-IN';
  }
  return {
    timezone,
    preferredLanguage,
    capturedAt: new Date().toISOString(),
  };
}

export function readCachedLocality(): LocalityItem | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  for (const key of ['vernunt_user_locality', 'vernunt_selected_locality']) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.name || parsed.city)) {
        return parsed as LocalityItem;
      }
    } catch {
      // Ignore malformed storage entries
    }
  }
  return null;
}

export function localityToExpressDefaults(
  loc: LocalityItem,
  methodOverride?: ExpressLocationDefaults['detectionMethod']
): ExpressLocationDefaults {
  const browser = getBrowserLocaleDefaults();
  const matched =
    BANGALORE_LOCALITIES_GPS.find(
      (b) => b.name.toLowerCase() === String(loc.name || '').toLowerCase()
    ) || DEFAULT_LOCALITY;

  const lat =
    typeof loc.lat === 'number' && Number.isFinite(loc.lat) ? loc.lat : matched.lat;
  const lng =
    typeof loc.lng === 'number' && Number.isFinite(loc.lng) ? loc.lng : matched.lng;

  const method: ExpressLocationDefaults['detectionMethod'] =
    methodOverride ||
    (loc.detectionMethod === 'gps' || loc.detectionMethod === 'ip' || loc.detectionMethod === 'manual'
      ? loc.detectionMethod
      : 'cached');

  return {
    localityName: loc.name || loc.city || matched.name,
    city: loc.city || matched.city,
    state: loc.state || matched.state || 'Karnataka',
    country: loc.country || 'India',
    pincode: loc.pincode || matched.pincode || '',
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    detectionMethod: method,
    timezone: browser.timezone,
    preferredLanguage: browser.preferredLanguage,
    capturedAt: browser.capturedAt,
    capturedLocationInfo:
      method === 'gps'
        ? `GPS (${loc.name || matched.name})`
        : method === 'ip'
        ? `IP Estimate (${loc.name || loc.city || matched.name})`
        : method === 'manual'
        ? `Selected (${loc.name || matched.name})`
        : `Cached (${loc.name || matched.name})`,
  };
}

export function getInitialExpressLocationDefaults(): ExpressLocationDefaults {
  const cached = readCachedLocality();
  if (cached) {
    return localityToExpressDefaults(cached, 'cached');
  }
  return localityToExpressDefaults(DEFAULT_LOCALITY, 'default');
}

/**
 * Silently detects user location via GPS (with timeout guard), falling back to cached locality,
 * IP lookup, and finally default Bengaluru locality so sign-up never freezes.
 */
export async function detectExpressSignupDefaults(options?: {
  timeoutMs?: number;
}): Promise<ExpressLocationDefaults> {
  const timeoutMs = Math.max(1500, Math.min(6000, options?.timeoutMs ?? 3000));
  const cached = readCachedLocality();

  let detected: LocalityItem | null = null;
  try {
    detected = await Promise.race<LocalityItem | null>([
      autoDetectUserLocality(),
      new Promise<LocalityItem | null>((resolve) =>
        setTimeout(() => resolve(null), timeoutMs)
      ),
    ]);
  } catch {
    detected = null;
  }

  let base: ExpressLocationDefaults;
  if (detected) {
    base = localityToExpressDefaults(
      detected,
      detected.detectionMethod === 'gps' ? 'gps' : 'ip'
    );
  } else if (cached) {
    base = localityToExpressDefaults(cached, 'cached');
  } else {
    base = localityToExpressDefaults(DEFAULT_LOCALITY, 'default');
  }

  // Non-blocking quick IP / telemetry enrichment (never stalls UI beyond 2s)
  try {
    const telemetry = await Promise.race([
      captureUserTelemetry(`${base.localityName}, ${base.city}`, { gpsTimeoutMs: 1800 }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
    ]);
    if (telemetry) {
      base = {
        ...base,
        ipAddress: telemetry.ipAddress,
        capturedAt: telemetry.capturedAt || base.capturedAt,
        capturedLocationInfo: telemetry.capturedLocationInfo || base.capturedLocationInfo,
      };
    }
  } catch {
    // Telemetry is optional
  }

  return base;
}

export function applyManualLocalityOverride(name: string): ExpressLocationDefaults {
  const found =
    BANGALORE_LOCALITIES_GPS.find(
      (b) => b.name.toLowerCase() === String(name || '').toLowerCase()
    ) || DEFAULT_LOCALITY;
  const loc: LocalityItem = {
    name: found.name,
    pincode: found.pincode,
    city: found.city,
    state: found.state || 'Karnataka',
    country: found.country || 'India',
    lat: found.lat,
    lng: found.lng,
    isAutoCaptured: false,
    detectionMethod: 'manual',
  };
  saveLocalityPreference(loc);
  return localityToExpressDefaults(loc, 'manual');
}

export function inferGradeLevelFromAge(age: number): string {
  const safeAge = Number.isFinite(age) ? age : 0;
  if (safeAge <= 1) return 'Infant';
  if (safeAge <= 2) return 'Toddler';
  if (safeAge <= 4) return 'Preschool';
  if (safeAge === 5) return 'Kindergarten';
  if (safeAge <= 11) return `Grade ${safeAge - 5}`;
  return `Grade ${Math.min(12, safeAge - 5)}`;
}

/**
 * Recursively strips undefined values so Firestore setDoc never rejects the payload.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => (typeof item === 'object' && item !== null ? stripUndefinedDeep(item) : item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = typeof v === 'object' && v !== null ? stripUndefinedDeep(v) : v;
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Builds a Firestore-rules-compliant lightweight parent profile from express sign-up.
 * Always keeps verificationStatus UNVERIFIED and aadhaarVerified false until Admin approves KYC.
 */
export function buildExpressParentProfile(input: ExpressParentProfileInput): ExpressChildProfile {
  const nowIso = new Date().toISOString();
  const loc = input.locationDefaults;
  const cleanPhone = (input.phone || '').replace(/\D/g, '').slice(-10);
  const cleanEmail = (input.email || '').trim().toLowerCase();

  const resolvedName =
    (input.parentName || '').trim() ||
    (cleanEmail
      ? cleanEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : '') ||
    (cleanPhone ? `Vernunt Parent ${cleanPhone.slice(-4)}` : 'Vernunt Parent');

  const formattedAddress = [
    loc.localityName,
    loc.city,
    loc.pincode ? `${loc.pincode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const refInfo = input.referralInfo?.valid ? input.referralInfo : null;
  const ownRefCode = buildParentReferralLink({ id: input.id, parentName: resolvedName }).code;

  return {
    id: input.id,
    parentName: resolvedName,
    childName: '',
    childAge: 0,
    childGender: 'Other',
    gradeLevel: 'Pending',
    playStyle: 'Exploring',
    bio: '',
    location: {
      lat: loc.lat,
      lng: loc.lng,
      address: formattedAddress || 'Bengaluru, Karnataka',
    },
    locationSharing: LocationSharing.APPROXIMATE,
    profileVisibility: 'PRIVATE',
    neighbourhood: loc.localityName,
    city: loc.city,
    state: loc.state,
    pincode: loc.pincode,
    verificationStatus: VerificationStatus.UNVERIFIED,
    interests: [],
    photoUrl: input.photoUrl || '',
    parentPhotoUrl: input.photoUrl || '',
    phoneNumber: cleanPhone || undefined,
    phone: cleanPhone || undefined,
    phoneVerified: Boolean(input.phoneVerified),
    email: cleanEmail || undefined,
    emailVerified: Boolean(input.emailVerified),
    userRole: 'Parent',
    aadhaarVerified: false,
    kycSubmitted: false,
    kycStatus: 'none',
    profileComplete: false,
    authProvider: input.authProvider,
    preferredLanguage: loc.preferredLanguage,
    timezone: loc.timezone,
    ipAddress: loc.ipAddress,
    capturedLat: loc.lat,
    capturedLng: loc.lng,
    capturedLocationInfo: loc.capturedLocationInfo,
    capturedAt: loc.capturedAt || nowIso,
    autoLocationMethod: loc.detectionMethod,
    referralCode: ownRefCode,
    referredByCode: refInfo?.referrerCode,
    referredByVerifiedParent: Boolean(refInfo),
    referredByParentId: refInfo?.referrerId,
    referredByParentName: refInfo?.referrerName,
    createdAt: nowIso,
    registeredAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Persists an express parent profile to local cache, backend API, and Firestore (non-blocking).
 */
export async function persistExpressProfile(profile: ExpressChildProfile): Promise<ExpressChildProfile> {
  // 1. Ensure Firebase Auth session exists before writing Firestore doc
  let targetId = profile.id;
  if (!auth.currentUser) {
    try {
      const anonCred = await Promise.race([
        signInAnonymously(auth),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (anonCred && 'user' in anonCred && anonCred.user?.uid) {
        targetId = anonCred.user.uid;
      }
    } catch {
      // Proceed even if anonymous sign-in unavailable
    }
  } else if (profile.authProvider !== 'google' && !profile.id.startsWith('admin-')) {
    targetId = auth.currentUser.uid;
  } else if (profile.authProvider === 'google' && auth.currentUser.uid) {
    targetId = auth.currentUser.uid;
  }

  const finalProfile: ExpressChildProfile = {
    ...profile,
    id: targetId,
  };

  // 2. Update local directory cache right away using the canonical final ID
  try {
    const raw = localStorage.getItem('vernunt_users_directory');
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const idx = list.findIndex((u: any) => u?.id === finalProfile.id || u?.id === profile.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...finalProfile };
    } else {
      list.unshift(finalProfile);
    }
    localStorage.setItem('vernunt_users_directory', JSON.stringify(list));
  } catch {
    // Ignore local cache write errors
  }

  // 3. Persist to Firestore /users/{uid} respecting security rules (with short timeout so sign-up stays snappy)
  const fsWritePromise = (async () => {
    if (!auth.currentUser?.uid) return;
    try {
      const cleanDoc = stripUndefinedDeep({
        ...finalProfile,
        id: auth.currentUser.uid,
      });
      await setDoc(doc(db, 'users', auth.currentUser.uid), cleanDoc, { merge: true });
    } catch (err) {
      console.debug('Express profile Firestore write note:', err);
    }
  })();

  // 4. Await backend registration sync (bounded timeout) so Admin Dashboard sees initial sign-up immediately
  const apiWritePromise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finalProfile),
        signal: controller.signal,
      });
    } catch {
      // Non-fatal; Firestore write or next sync handles persistence
    } finally {
      window.clearTimeout(timer);
    }
  })();

  await Promise.allSettled([fsWritePromise, apiWritePromise]);

  return finalProfile;
}

export function formatAreaSummary(loc: ExpressLocationDefaults): string {
  const parts = [loc.localityName, loc.city].filter(Boolean);
  const base = parts.join(', ');
  return loc.pincode ? `${base} · ${loc.pincode}` : base;
}

export function recordExpressDpdpConsent(identifier: string, language = 'en'): void {
  void fetch('/api/privacy/record-consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: identifier || 'express_signup_parent',
      consentType: 'DPDP_PRIVACY',
      policyVersion: '2.5.0-DPDP',
      noticeLanguage: language,
      purpose: 'Section 5 & Section 9 verifiable parental consent acknowledged during express sign-up',
      status: 'GRANTED',
    }),
  }).catch(() => {});
}
