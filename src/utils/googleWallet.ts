import { authFetch } from './adminAuthHeaders.ts';

export type GoogleWalletPassKind = 'event_ticket' | 'family_pass';

export interface GoogleWalletPassRecord {
  id: string;
  objectId: string;
  classId: string;
  kind: GoogleWalletPassKind;
  ownerId: string;
  title: string;
  subtitle: string;
  holderName: string;
  ticketNumber: string;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  locality?: string;
  tierName?: string;
  verificationBadge?: string;
  qrValue: string;
  configured: boolean;
  saveUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleWalletStatus {
  provider: string;
  exclusiveWallet: boolean;
  configured: boolean;
  issuerIdMasked: string | null;
  serviceAccountConfigured: boolean;
  privateKeyConfigured: boolean;
  missingEnvVars: string[];
  totalIssuedPasses: number;
}

export interface CreateEventTicketPassInput {
  userId?: string;
  ticketNumber: string;
  eventTitle: string;
  attendeeName?: string;
  parentName?: string;
  venue?: string;
  eventDate?: string;
  eventTime?: string;
  tierName?: string;
  qrPayload?: string;
}

export interface CreateFamilyPassInput {
  userId?: string;
  parentName: string;
  locality?: string;
  verificationBadge?: string;
  memberCode?: string;
}

export interface CreateGoogleWalletPassResponse {
  success: boolean;
  provider: string;
  configured: boolean;
  saveUrl: string | null;
  missingEnvVars: string[];
  passObject: Record<string, unknown>;
  passRecord: GoogleWalletPassRecord;
  error?: string;
}

const LOCAL_CACHE_KEY = 'vernunt_google_wallet_passes_cache';

export function getCachedGoogleWalletPasses(): GoogleWalletPassRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedGoogleWalletPasses(passes: GoogleWalletPassRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(passes.slice(0, 100)));
    window.dispatchEvent(new CustomEvent('vernunt_google_wallet_updated', { detail: passes }));
  } catch {
    // Ignore storage quota errors
  }
}

function upsertCachedPass(record: GoogleWalletPassRecord): void {
  const existing = getCachedGoogleWalletPasses();
  const next = [record, ...existing.filter((p) => p.id !== record.id && p.ticketNumber !== record.ticketNumber)];
  saveCachedGoogleWalletPasses(next);
}

export async function fetchGoogleWalletStatus(): Promise<GoogleWalletStatus> {
  const res = await fetch('/api/google-wallet/status');
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not check Google Wallet status.');
  }
  return data as GoogleWalletStatus;
}

export async function fetchGoogleWalletPasses(userId?: string): Promise<{
  configured: boolean;
  passes: GoogleWalletPassRecord[];
}> {
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await authFetch(`/api/google-wallet/passes${qs}`);
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not load Google Wallet passes.');
  }
  const passes = Array.isArray(data.passes) ? (data.passes as GoogleWalletPassRecord[]) : [];
  saveCachedGoogleWalletPasses(passes);
  return {
    configured: Boolean(data.configured),
    passes,
  };
}

export async function createGoogleWalletEventTicketPass(
  input: CreateEventTicketPassInput
): Promise<CreateGoogleWalletPassResponse> {
  const res = await authFetch('/api/google-wallet/passes/event-ticket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not generate Google Wallet event ticket pass.');
  }
  if (data.passRecord) {
    upsertCachedPass(data.passRecord as GoogleWalletPassRecord);
  }
  return data as CreateGoogleWalletPassResponse;
}

export async function createGoogleWalletFamilyPass(
  input: CreateFamilyPassInput
): Promise<CreateGoogleWalletPassResponse> {
  const res = await authFetch('/api/google-wallet/passes/family-pass', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not generate Google Wallet family pass.');
  }
  if (data.passRecord) {
    upsertCachedPass(data.passRecord as GoogleWalletPassRecord);
  }
  return data as CreateGoogleWalletPassResponse;
}

export async function removeGoogleWalletPass(passId: string, userId?: string): Promise<void> {
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await authFetch(`/api/google-wallet/passes/${encodeURIComponent(passId)}${qs}`, {
    method: 'DELETE',
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not remove Google Wallet pass.');
  }
  const next = getCachedGoogleWalletPasses().filter((p) => p.id !== passId);
  saveCachedGoogleWalletPasses(next);
}
