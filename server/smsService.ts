import fs from 'fs';
import path from 'path';
import { getAdminFirestore } from './firestoreAdmin.ts';

export type SmsProviderId = 'google_firebase';
export type SmsDeliveryStatus = 'queued_firebase' | 'failed' | 'skipped';

export interface FirebaseSmsNotificationDoc {
  id: string;
  userId: string;
  recipientPhone: string;
  message: string;
  category: string;
  provider: 'google_firebase';
  status: SmsDeliveryStatus;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface SmsLogEntry {
  id: string;
  to: string;
  body: string;
  type: 'kyc_approved' | 'kyc_rejected' | 'general';
  provider: SmsProviderId;
  status: SmsDeliveryStatus;
  firestoreSynced: boolean;
  error?: string;
  userId?: string;
  timestamp: string;
}

const SMS_LOGS_FILE = path.join(process.cwd(), 'data', 'sms_logs.json');
const MAX_SMS_LOGS = 200;

function loadSmsLogsFromDisk(): SmsLogEntry[] {
  try {
    if (fs.existsSync(SMS_LOGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SMS_LOGS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.slice(0, MAX_SMS_LOGS).map((item: any) => ({
          ...item,
          provider: 'google_firebase' as const
        }));
      }
    }
  } catch {
    // Ignore corrupt disk cache
  }
  return [];
}

const smsLogs: SmsLogEntry[] = loadSmsLogsFromDisk();

function saveSmsLogsToDisk() {
  try {
    const dir = path.dirname(SMS_LOGS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SMS_LOGS_FILE, JSON.stringify(smsLogs.slice(0, MAX_SMS_LOGS), null, 2), 'utf8');
  } catch (err) {
    console.warn('[FirebaseSmsService] Failed saving SMS logs to disk:', err);
  }
}

export function normalizeIndianPhone(raw: string): { valid: boolean; e164: string; digits12: string; digits10: string } {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) {
    return { valid: false, e164: '', digits12: '', digits10: '' };
  }
  if (digits.length === 10) {
    return { valid: true, e164: `+91${digits}`, digits12: `91${digits}`, digits10: digits };
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const d10 = digits.slice(1);
    return { valid: true, e164: `+91${d10}`, digits12: `91${d10}`, digits10: d10 };
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return { valid: true, e164: `+${digits}`, digits12: digits, digits10: digits.slice(2) };
  }
  if (digits.length <= 15) {
    return { valid: true, e164: `+${digits}`, digits12: digits, digits10: digits.slice(-10) };
  }
  return { valid: false, e164: '', digits12: '', digits10: '' };
}

export function getSmsRuntimeInfo() {
  return {
    smsConfigured: true,
    activeProvider: 'google_firebase' as SmsProviderId,
    supportedProviders: ['google_firebase'] as SmsProviderId[],
    collection: 'sms_notifications',
    note: 'Uses Vernunt cloud SMS service (sms_notifications collection). No third-party SMS providers are configured. Carrier SMS is dispatched natively for Phone Auth OTP; notification records are queued in the cloud database.'
  };
}

export function getSmsLogs(limit = 50): SmsLogEntry[] {
  return smsLogs.slice(0, Math.min(Math.max(1, limit), MAX_SMS_LOGS));
}

async function syncSmsDocToFirestore(adminInstance: any, docData: FirebaseSmsNotificationDoc): Promise<boolean> {
  if (!adminInstance) return false;
  try {
    const db = getAdminFirestore(adminInstance);
    await db.collection('sms_notifications').doc(docData.id).set(docData, { merge: true });
    return true;
  } catch (err: any) {
    console.warn('[FirebaseSmsService] Server Firestore sync skipped (client SDK fallback will persist):', err?.message || err);
    return false;
  }
}

export interface SendSmsResult {
  success: boolean;
  queued: boolean;
  status: SmsDeliveryStatus;
  provider: SmsProviderId;
  to: string;
  body: string;
  logId: string;
  firestoreSynced: boolean;
  firestoreDoc?: FirebaseSmsNotificationDoc;
  error?: string;
  timestamp: string;
}

export async function sendSmsMessage(options: {
  to: string;
  body: string;
  type?: SmsLogEntry['type'];
  userId?: string;
  metadata?: Record<string, any>;
  adminInstance?: any;
}): Promise<SendSmsResult> {
  const timestamp = new Date().toISOString();
  const logId = `fbsms_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const body = String(options.body || '').trim().slice(0, 1500);
  const type: SmsLogEntry['type'] = options.type || 'general';

  const normalized = normalizeIndianPhone(options.to);
  if (!normalized.valid) {
    const errMsg = options.to
      ? `Invalid mobile number format: "${options.to}".`
      : 'User mobile number is missing.';
    const entry: SmsLogEntry = {
      id: logId,
      to: String(options.to || ''),
      body,
      type,
      provider: 'google_firebase',
      status: 'skipped',
      firestoreSynced: false,
      error: errMsg,
      userId: options.userId,
      timestamp
    };
    smsLogs.unshift(entry);
    if (smsLogs.length > MAX_SMS_LOGS) smsLogs.length = MAX_SMS_LOGS;
    saveSmsLogsToDisk();
    return {
      success: false,
      queued: false,
      status: 'skipped',
      provider: 'google_firebase',
      to: entry.to,
      body,
      logId,
      firestoreSynced: false,
      error: errMsg,
      timestamp
    };
  }

  // Matches firebase-blueprint.json SmsNotification schema and firestore.rules isValidSmsNotification
  const firestoreDoc: FirebaseSmsNotificationDoc = {
    id: logId.slice(0, 128),
    userId: String(options.userId || 'system').slice(0, 128),
    recipientPhone: normalized.e164.slice(0, 30),
    message: body.slice(0, 2000),
    category: type.slice(0, 100),
    provider: 'google_firebase',
    status: 'queued_firebase',
    metadata: options.metadata || {},
    createdAt: timestamp
  };

  const firestoreSynced = await syncSmsDocToFirestore(options.adminInstance, firestoreDoc);

  const entry: SmsLogEntry = {
    id: firestoreDoc.id,
    to: firestoreDoc.recipientPhone,
    body: firestoreDoc.message,
    type,
    provider: 'google_firebase',
    status: 'queued_firebase',
    firestoreSynced,
    userId: firestoreDoc.userId,
    timestamp
  };
  smsLogs.unshift(entry);
  if (smsLogs.length > MAX_SMS_LOGS) smsLogs.length = MAX_SMS_LOGS;
  saveSmsLogsToDisk();

  console.log(`[FirebaseSmsService] ✓ Queued Firebase SMS notification (${firestoreDoc.id}) for ${firestoreDoc.recipientPhone} [firestoreSynced=${firestoreSynced}]`);
  return {
    success: true,
    queued: true,
    status: 'queued_firebase',
    provider: 'google_firebase',
    to: firestoreDoc.recipientPhone,
    body: firestoreDoc.message,
    logId: firestoreDoc.id,
    firestoreSynced,
    firestoreDoc,
    timestamp
  };
}

export async function sendUserKycApprovedSms(options: {
  user: Record<string, any>;
  loginUrl?: string;
  adminInstance?: any;
}): Promise<SendSmsResult> {
  const u = options.user || {};
  const targetName = String(u.parentName || u.name || 'Verified Member').trim();
  const phone = String(u.phoneNumber || u.phone || '').trim();
  const loginLink = String(options.loginUrl || `https://app.vernunt.com/?action=login&user=${encodeURIComponent(u.id || u.userId || 'member')}`);
  const body = `Vernunt: Hi ${targetName}, your profile & KYC verification are APPROVED! Log in now to access playdates, events & family services: ${loginLink}`;
  return sendSmsMessage({
    to: phone,
    body,
    type: 'kyc_approved',
    userId: String(u.id || u.userId || ''),
    metadata: { event: 'kyc_approved', name: targetName, loginUrl: loginLink },
    adminInstance: options.adminInstance
  });
}

export async function sendUserKycRejectedSms(options: {
  user: Record<string, any>;
  adminNotes?: string;
  loginUrl?: string;
  adminInstance?: any;
}): Promise<SendSmsResult> {
  const u = options.user || {};
  const targetName = String(u.parentName || u.name || 'Member').trim();
  const phone = String(u.phoneNumber || u.phone || '').trim();
  const loginLink = String(options.loginUrl || `https://app.vernunt.com/?tab=profile&reuploadKyc=1`);
  const reason = String(options.adminNotes || 'Please re-upload a clear ID document').trim().slice(0, 120);
  const body = `Vernunt KYC Update: Hi ${targetName}, we need a quick update on your verification (${reason}). Re-upload here: ${loginLink}`;
  return sendSmsMessage({
    to: phone,
    body,
    type: 'kyc_rejected',
    userId: String(u.id || u.userId || ''),
    metadata: { event: 'kyc_rejected', name: targetName, reason, loginUrl: loginLink },
    adminInstance: options.adminInstance
  });
}
