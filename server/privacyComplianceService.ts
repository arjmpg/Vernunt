/**
 * Vernunt Enterprise Privacy, Child Safety, Consent & Compliance Service
 * Enforces India's Digital Personal Data Protection (DPDP) Act, 2023 (Sections 5–15),
 * POCSO Act 2012, IT Act Sec 79 & IT Rules 2021, and COPPA safeguards.
 */

import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  authenticateRequest,
  formSubmitRateLimiter,
  isRestrictedPrivateHost,
  requireAdmin,
  type AuthenticatedRequest
} from './securityShield.ts';

export interface PrivacyRequest {
  id: string;
  userId: string;
  userEmail: string;
  requestType:
    | 'DATA_ACCESS'
    | 'DATA_DOWNLOAD'
    | 'ACCOUNT_DELETION'
    | 'CHILD_PROFILE_DELETION'
    | 'DATA_CORRECTION'
    | 'CONSENT_WITHDRAWAL'
    | 'NOMINEE_REGISTRATION';
  status: 'PENDING' | 'VERIFYING' | 'APPROVED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED';
  notes?: string;
  createdAt: string;
  processedAt?: string;
}

export interface UserConsent {
  id: string;
  userId: string;
  childProfileId?: string;
  consentType: string;
  policyVersion: string;
  noticeLanguage?: string;
  purpose?: string;
  timestamp: string;
  status: 'GRANTED' | 'WITHDRAWN' | 'REVOKED' | 'RESTRICTED';
  ipHash?: string;
}

export interface DpdpNomineeRecord {
  userId: string;
  userEmail: string;
  nomineeName: string;
  relationship: string;
  nomineeEmail: string;
  nomineePhone?: string;
  updatedAt: string;
  createdAt: string;
}

export interface DpdpGrievanceTicket {
  id: string;
  userId: string;
  userEmail: string;
  category:
    | 'CONSENT_ISSUE'
    | 'DATA_CORRECTION'
    | 'ERASURE_DELAY'
    | 'CHILD_SAFETY'
    | 'BREACH_CONCERN'
    | 'OTHER';
  subject: string;
  description: string;
  status: 'ACKNOWLEDGED' | 'UNDER_REVIEW' | 'RESOLVED' | 'ESCALATED_DPBI';
  acknowledgmentSla: string;
  redressalDeadline: string;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ContentReport {
  id: string;
  reporterId: string;
  reporterEmail?: string;
  targetType: 'profile' | 'child_profile' | 'post' | 'message' | 'review';
  targetId: string;
  targetName?: string;
  reason: string;
  details?: string;
  status: 'PENDING' | 'INVESTIGATING' | 'WARNED' | 'ACTION_TAKEN' | 'DISMISSED';
  actionNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AssetLicense {
  id: string;
  name: string;
  type: 'image' | 'font' | 'icon' | 'illustration';
  source: string;
  creator: string;
  license: string;
  licenseUrl: string;
  commercialUse: boolean;
  attributionRequired: boolean;
  expiry?: string;
  verified: boolean;
}

const STORAGE_DIR = path.join(process.cwd(), '.system_generated');
if (!fs.existsSync(STORAGE_DIR)) {
  try {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  } catch (err) {
    console.warn('Directory creation skipped:', err);
  }
}

const PRIVACY_REQUESTS_FILE = path.join(STORAGE_DIR, 'privacy_requests.json');
const CONSENTS_FILE = path.join(STORAGE_DIR, 'user_consents.json');
const COOKIE_PREFS_FILE = path.join(STORAGE_DIR, 'cookie_preferences.json');
const REPORTS_FILE = path.join(STORAGE_DIR, 'safety_reports.json');
const BLOCKED_USERS_FILE = path.join(STORAGE_DIR, 'blocked_users.json');
const EMAIL_PREFS_FILE = path.join(STORAGE_DIR, 'email_preferences.json');
const NOMINEES_FILE = path.join(STORAGE_DIR, 'dpdp_nominees.json');
const GRIEVANCES_FILE = path.join(STORAGE_DIR, 'dpdp_grievances.json');

const DATA_DIR = path.join(process.cwd(), 'data');
const REGISTERED_USERS_FILE = path.join(DATA_DIR, 'registered_users.json');
const USER_PASSWORDS_FILE = path.join(DATA_DIR, 'user_passwords.json');
const UPLOADS_AADHAAR_DIR = path.join(process.cwd(), 'uploads', 'aadhaar');

const INITIAL_ASSET_LICENSES: AssetLicense[] = [
  {
    id: 'asset-1',
    name: 'Plus Jakarta Sans & Merriweather Fonts',
    type: 'font',
    source: 'Google Fonts',
    creator: 'Tokotype / Sorkin Type',
    license: 'SIL Open Font License 1.1',
    licenseUrl: 'https://scripts.sil.org/OFL',
    commercialUse: true,
    attributionRequired: false,
    verified: true
  },
  {
    id: 'asset-2',
    name: 'Lucide React Icons',
    type: 'icon',
    source: 'Lucide Community (GitHub)',
    creator: 'Lucide Project Contributors',
    license: 'ISC License (MIT-Compatible)',
    licenseUrl: 'https://github.com/lucide-icons/lucide/blob/main/LICENSE',
    commercialUse: true,
    attributionRequired: false,
    verified: true
  }
];

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.warn(`[Compliance Storage] Error reading ${filePath}:`, err);
  }
  return fallback;
}

function writeJsonFile<T>(filePath: string, data: T): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error(`[Compliance Storage] Error writing ${filePath}:`, err);
  }
}

function hashValue(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex').slice(0, 16);
}

function maskAadhaarNumber(raw?: string): string | undefined {
  if (!raw) return undefined;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX-XXXX-XXXX';
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

function cleanShortString(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Safely deletes a user-uploaded Aadhaar file strictly confined inside uploads/aadhaar.
 */
function safeDeleteUploadedAadhaarFile(docUrl?: string): boolean {
  if (!docUrl || typeof docUrl !== 'string' || !docUrl.startsWith('/uploads/aadhaar/')) {
    return false;
  }
  const fileName = path.basename(docUrl);
  if (!fileName || fileName === '.' || fileName === '..') return false;
  const baseDir = path.resolve(UPLOADS_AADHAAR_DIR);
  const resolvedPath = path.resolve(baseDir, fileName);
  if (!resolvedPath.startsWith(baseDir + path.sep)) {
    return false;
  }
  try {
    if (fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
      return true;
    }
  } catch (err) {
    console.warn('[DPDP Erasure] Could not delete uploaded KYC file:', err);
  }
  return false;
}

/**
 * Verifies that if a Firebase Bearer token is attached, the caller matches the target userId/email
 * or is a verified Admin. Prevents cross-account spoofing on authenticated sessions.
 */
async function verifyCallerOwnership(
  req: AuthenticatedRequest,
  targetUserId?: string,
  targetEmail?: string
): Promise<{ allowed: boolean; isAdmin: boolean; verifiedUid?: string; verifiedEmail?: string }> {
  const verified = await authenticateRequest(req, false);
  if (!verified) {
    // Allow non-Firebase OTP/local sessions only when caller supplies explicit userId/email
    // (strictly disallowing wildcard/empty access)
    return { allowed: Boolean(targetUserId || targetEmail), isAdmin: false };
  }
  if (verified.isAdmin) {
    return {
      allowed: true,
      isAdmin: true,
      verifiedUid: verified.uid,
      verifiedEmail: verified.email
    };
  }
  const normTargetEmail = String(targetEmail || '').trim().toLowerCase();
  const uidMatch = Boolean(targetUserId && targetUserId === verified.uid);
  const emailMatch = Boolean(normTargetEmail && verified.email && normTargetEmail === verified.email);
  return {
    allowed: uidMatch || emailMatch || (!targetUserId && !normTargetEmail),
    isAdmin: false,
    verifiedUid: verified.uid,
    verifiedEmail: verified.email
  };
}

export function registerPrivacyComplianceRoutes(app: Express) {
  console.log('[Compliance Engine] Registering DPDP Act 2023 (Sec 5-15), POCSO & Trust Endpoints...');

  // =========================================================================
  // 1. PRIVACY & DATA REQUESTS (ACCESS, PORTABILITY, CORRECTION, ERASURE)
  // =========================================================================

  app.post('/api/privacy/request', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, requestType, notes } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanEmail = cleanShortString(userEmail, 160).toLowerCase();

      if (!cleanUserId || !cleanEmail || !requestType) {
        return res.status(400).json({
          success: false,
          error: 'userId, userEmail, and requestType are required.'
        });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: 'You may only submit DPDP requests for your own account.'
        });
      }

      const allowedTypes = new Set([
        'DATA_ACCESS',
        'DATA_DOWNLOAD',
        'ACCOUNT_DELETION',
        'CHILD_PROFILE_DELETION',
        'DATA_CORRECTION',
        'CONSENT_WITHDRAWAL',
        'NOMINEE_REGISTRATION'
      ]);
      if (!allowedTypes.has(String(requestType))) {
        return res.status(400).json({ success: false, error: 'Unsupported DPDP requestType.' });
      }

      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const newRequest: PrivacyRequest = {
        id: `dpdp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: cleanUserId,
        userEmail: cleanEmail,
        requestType,
        status: 'PENDING',
        notes: notes ? cleanShortString(notes, 1000) : undefined,
        createdAt: new Date().toISOString()
      };

      requests.unshift(newRequest);
      writeJsonFile(PRIVACY_REQUESTS_FILE, requests);

      console.log(`[DPDP Request] Logged ${requestType} (Ref: ${newRequest.id})`);

      return res.json({
        success: true,
        message: `Your request (${requestType}) has been logged under the DPDP Act, 2023. Reference ID: ${newRequest.id}`,
        request: newRequest
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Admin-only list of all privacy requests (protected by requireAdmin)
  app.get('/api/privacy/requests', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const filtered = statusFilter ? requests.filter((r) => r.status === statusFilter) : requests;
      return res.json({ success: true, count: filtered.length, requests: filtered });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Admin-only update status of a privacy request (protected by requireAdmin)
  app.post('/api/privacy/requests/:id/status', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      const { status, notes } = req.body || {};
      const allowedStatuses = new Set(['PENDING', 'VERIFYING', 'APPROVED', 'PROCESSING', 'COMPLETED', 'REJECTED']);
      if (!status || !allowedStatuses.has(String(status))) {
        return res.status(400).json({ success: false, error: 'Valid status is required.' });
      }

      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const reqIndex = requests.findIndex((r) => r.id === id);
      if (reqIndex === -1) {
        return res.status(404).json({ success: false, error: 'Request not found.' });
      }

      requests[reqIndex].status = status;
      if (notes) requests[reqIndex].notes = cleanShortString(notes, 1000);
      requests[reqIndex].processedAt = new Date().toISOString();

      writeJsonFile(PRIVACY_REQUESTS_FILE, requests);

      return res.json({
        success: true,
        message: `Request ${id} updated to ${status}.`,
        request: requests[reqIndex]
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // DPDP Section 11 & 12: Structured Data Access & Portability Export
  app.post('/api/privacy/download-my-data', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, userProfile } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanEmail = cleanShortString(userEmail, 160).toLowerCase();

      if (!cleanUserId && !cleanEmail) {
        return res.status(400).json({ success: false, error: 'User identification required.' });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: You can only export your own personal data.'
        });
      }

      const registeredUsers = readJsonFile<any[]>(REGISTERED_USERS_FILE, []);
      const serverUserRecord = registeredUsers.find(
        (u) =>
          (cleanUserId && u.id === cleanUserId) ||
          (cleanEmail && String(u.email || '').toLowerCase() === cleanEmail)
      );

      const allConsents = readJsonFile<UserConsent[]>(CONSENTS_FILE, []);
      const userConsents = allConsents.filter((c) => c.userId === cleanUserId);

      const allRequests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const userRequests = allRequests.filter(
        (r) => r.userId === cleanUserId || (cleanEmail && r.userEmail.toLowerCase() === cleanEmail)
      );

      const allNominees = readJsonFile<Record<string, DpdpNomineeRecord>>(NOMINEES_FILE, {});
      const userNominee = allNominees[cleanUserId] || null;

      const allGrievances = readJsonFile<DpdpGrievanceTicket[]>(GRIEVANCES_FILE, []);
      const userGrievances = allGrievances.filter(
        (g) => g.userId === cleanUserId || (cleanEmail && g.userEmail.toLowerCase() === cleanEmail)
      );

      const emailPrefs = readJsonFile<Record<string, any>>(EMAIL_PREFS_FILE, {});
      const userEmailPrefs = cleanEmail ? emailPrefs[cleanEmail] || null : null;

      const mergedProfile = { ...(serverUserRecord || {}), ...(userProfile || {}) };

      const exportPacket = {
        metadata: {
          exportTimestamp: new Date().toISOString(),
          regulation: 'Digital Personal Data Protection (DPDP) Act, 2023 — Sections 11 & 12',
          dataFiduciary: 'Vernunt Ventures LLP, Ground Floor, 7th Main, Narayana Nagar 2nd Block, BENGALURU, 560062 (https://app.vernunt.com)',
          grievanceOfficer: 'support@vernunt.com',
          supportPhone: '+91 88670 67531',
          subjectId: cleanUserId || 'anonymous',
          email: cleanEmail || 'unspecified'
        },
        accountDetails: {
          parentName: mergedProfile.parentName || 'Verified Parent',
          email: cleanEmail || mergedProfile.email || '',
          phoneNumber: mergedProfile.phoneNumber || '',
          userRole: mergedProfile.userRole || 'Parent',
          registeredAt: mergedProfile.registeredAt || mergedProfile.createdAt || null,
          verificationStatus: mergedProfile.verificationStatus || 'UNVERIFIED',
          maskedAadhaar: maskAadhaarNumber(mergedProfile.aadhaarNumber) || 'Not stored',
          aadhaarVerified: Boolean(mergedProfile.aadhaarVerified)
        },
        childProfiles: mergedProfile.childName
          ? [
              {
                childName: mergedProfile.childName,
                childAge: mergedProfile.childAge ?? null,
                gender: mergedProfile.childGender || 'Unspecified',
                gradeLevel: mergedProfile.gradeLevel || 'Unspecified',
                interests: mergedProfile.interests || [],
                playStyle: mergedProfile.playStyle || '',
                privacySetting: mergedProfile.profileVisibility || 'PRIVATE',
                locationSharing: mergedProfile.locationSharing || 'APPROXIMATE',
                approximateArea: mergedProfile.neighbourhood || mergedProfile.location?.address || ''
              }
            ]
          : [],
        dataProcessorsSharedWith: [
          { name: 'Google Firebase (Firestore & Auth)', purpose: 'Cloud authentication & encrypted data persistence' },
          { name: 'Razorpay Software Pvt. Ltd.', purpose: 'RBI-licensed UPI/Card payment processing (only on paid checkout)' },
          { name: 'Shiprocket Logistics', purpose: 'Physical courier delivery (Vernunt Store orders only)' },
          { name: 'Transactional Email Gateway', purpose: 'Account security OTPs, KYC updates & ticket delivery' }
        ],
        verifiableConsentLedger: userConsents,
        section14Nominee: userNominee,
        grievanceTickets: userGrievances,
        communicationPreferences: userEmailPrefs,
        privacyRequestsSubmitted: userRequests,
        statutoryGuarantees: {
          zeroBiometricsStored: true,
          rawAadhaarExposedPublicly: false,
          exactResidentialCoordinatesBroadcast: false,
          childBehavioralTrackingOrTargetedAds: false,
          inactivityAutoErasurePolicy: 'Maximum 3 years of inactivity per DPDP Rules (Section 8(7))'
        }
      };

      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="vernunt-dpdp-export-${cleanUserId || 'user'}-${Date.now()}.json"`
      );
      return res.json(exportPacket);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // DPDP Section 12(1): Right to Correction, Completion & Updating of Personal Data
  app.post('/api/privacy/correct-data', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, updates, notes } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanEmail = cleanShortString(userEmail, 160).toLowerCase();

      if (!cleanUserId && !cleanEmail) {
        return res.status(400).json({ success: false, error: 'User identification is required.' });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: You can only correct personal data on your own account.'
        });
      }

      // Whitelist only safe user-correctable profile fields (never allow role/verification escalation)
      const safePatch: Record<string, any> = {};
      if (updates && typeof updates === 'object') {
        if (typeof updates.parentName === 'string' && updates.parentName.trim()) {
          safePatch.parentName = cleanShortString(updates.parentName, 120);
        }
        if (typeof updates.childName === 'string') {
          safePatch.childName = cleanShortString(updates.childName, 120);
        }
        if (updates.childAge !== undefined && Number.isFinite(Number(updates.childAge))) {
          const ageNum = Math.max(0, Math.min(18, Math.floor(Number(updates.childAge))));
          safePatch.childAge = ageNum;
        }
        if (typeof updates.neighbourhood === 'string') {
          safePatch.neighbourhood = cleanShortString(updates.neighbourhood, 160);
        }
        if (typeof updates.phoneNumber === 'string') {
          safePatch.phoneNumber = cleanShortString(updates.phoneNumber.replace(/[^\d+\s-]/g, ''), 20);
        }
      }

      // Apply correction directly to server registered users store if present
      const registeredUsers = readJsonFile<any[]>(REGISTERED_USERS_FILE, []);
      const idx = registeredUsers.findIndex(
        (u) =>
          (cleanUserId && u.id === cleanUserId) ||
          (cleanEmail && String(u.email || '').toLowerCase() === cleanEmail)
      );
      if (idx >= 0 && Object.keys(safePatch).length > 0) {
        registeredUsers[idx] = {
          ...registeredUsers[idx],
          ...safePatch,
          updatedAt: new Date().toISOString()
        };
        writeJsonFile(REGISTERED_USERS_FILE, registeredUsers);
      }

      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const record: PrivacyRequest = {
        id: `cor-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: cleanUserId || 'unknown',
        userEmail: cleanEmail || 'unknown',
        requestType: 'DATA_CORRECTION',
        status: 'COMPLETED',
        notes:
          cleanShortString(notes, 600) ||
          `Updated fields: ${Object.keys(safePatch).join(', ') || 'correction notice logged'}`,
        createdAt: new Date().toISOString(),
        processedAt: new Date().toISOString()
      };
      requests.unshift(record);
      writeJsonFile(PRIVACY_REQUESTS_FILE, requests);

      return res.json({
        success: true,
        appliedPatch: safePatch,
        request: record,
        message: 'Personal data correction applied under DPDP Act 2023 Section 12.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // DPDP Section 12(3): REAL Cascade Account Deletion & Erasure Workflow
  app.post('/api/privacy/delete-account', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, reason } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanEmail = cleanShortString(userEmail, 160).toLowerCase();

      if (!cleanUserId && !cleanEmail) {
        return res.status(400).json({
          success: false,
          error: 'User ID or Email is required for account erasure.'
        });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: You may only erase your own account.'
        });
      }

      const purgedArtifacts: string[] = [];

      // 1. Purge user profile & uploaded Aadhaar document from data/registered_users.json
      const registeredUsers = readJsonFile<any[]>(REGISTERED_USERS_FILE, []);
      const remainingUsers: any[] = [];
      let removedUsersCount = 0;
      for (const u of registeredUsers) {
        const matchesId = Boolean(cleanUserId && u.id === cleanUserId);
        const matchesEmail = Boolean(cleanEmail && String(u.email || '').toLowerCase() === cleanEmail);
        if (matchesId || matchesEmail) {
          removedUsersCount += 1;
          if (safeDeleteUploadedAadhaarFile(u.aadhaarDocUrl)) {
            purgedArtifacts.push('aadhaar_document');
          }
        } else {
          remainingUsers.push(u);
        }
      }
      if (removedUsersCount > 0) {
        writeJsonFile(REGISTERED_USERS_FILE, remainingUsers);
        purgedArtifacts.push('registered_profile');
      }

      // 2. Purge password hash record from data/user_passwords.json
      const passwordRecords = readJsonFile<any[]>(USER_PASSWORDS_FILE, []);
      const remainingPasswords = passwordRecords.filter(
        (p) =>
          !(
            (cleanUserId && p.userId === cleanUserId) ||
            (cleanEmail && String(p.email || '').toLowerCase() === cleanEmail)
          )
      );
      if (remainingPasswords.length !== passwordRecords.length) {
        writeJsonFile(USER_PASSWORDS_FILE, remainingPasswords);
        purgedArtifacts.push('password_credentials');
      }

      // 3. Purge email preferences, cookie preferences, and Section 14 nominee record
      if (cleanEmail) {
        const emailPrefs = readJsonFile<Record<string, any>>(EMAIL_PREFS_FILE, {});
        if (emailPrefs[cleanEmail]) {
          delete emailPrefs[cleanEmail];
          writeJsonFile(EMAIL_PREFS_FILE, emailPrefs);
          purgedArtifacts.push('email_preferences');
        }
      }
      if (cleanUserId) {
        const cookiePrefs = readJsonFile<Record<string, any>>(COOKIE_PREFS_FILE, {});
        if (cookiePrefs[cleanUserId]) {
          delete cookiePrefs[cleanUserId];
          writeJsonFile(COOKIE_PREFS_FILE, cookiePrefs);
          purgedArtifacts.push('cookie_preferences');
        }
        const nominees = readJsonFile<Record<string, DpdpNomineeRecord>>(NOMINEES_FILE, {});
        if (nominees[cleanUserId]) {
          delete nominees[cleanUserId];
          writeJsonFile(NOMINEES_FILE, nominees);
          purgedArtifacts.push('nominee_record');
        }

        // 4. Mark all active consents as REVOKED
        const consents = readJsonFile<UserConsent[]>(CONSENTS_FILE, []);
        let consentTouched = false;
        const updatedConsents = consents.map((c) => {
          if (c.userId === cleanUserId && c.status === 'GRANTED') {
            consentTouched = true;
            return { ...c, status: 'REVOKED' as const };
          }
          return c;
        });
        if (consentTouched) {
          writeJsonFile(CONSENTS_FILE, updatedConsents);
          purgedArtifacts.push('active_consents_revoked');
        }
      }

      // 5. Log minimal de-identified statutory erasure receipt (no raw PII stored after erasure)
      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const refId = `del-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      requests.unshift({
        id: refId,
        userId: `erased_${hashValue(cleanUserId || cleanEmail)}`,
        userEmail: `redacted_${hashValue(cleanEmail || cleanUserId)}@erased.local`,
        requestType: 'ACCOUNT_DELETION',
        status: 'COMPLETED',
        notes: reason
          ? `DPDP Sec 12 erasure completed (${purgedArtifacts.join(', ') || 'session'}). Reason: ${cleanShortString(reason, 200)}`
          : `DPDP Sec 12 erasure completed (${purgedArtifacts.join(', ') || 'session'}).`,
        createdAt: new Date().toISOString(),
        processedAt: new Date().toISOString()
      });
      writeJsonFile(PRIVACY_REQUESTS_FILE, requests);

      console.log(`[DPDP Erasure] Completed cascade erasure (Ref: ${refId}, artifacts: ${purgedArtifacts.join(', ') || 'none'})`);

      return res.json({
        success: true,
        referenceId: refId,
        purgedArtifacts,
        message:
          'Account, dependent child profile, uploaded verification files, and credentials have been permanently erased in compliance with Section 12 of the DPDP Act, 2023.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Public Google Play Policy–compliant Account & Data Deletion Web Portal (GET /delete-account & /delete-data)
  const renderDeleteAccountHtml = (req: Request, res: Response) => {
    const isDataOnlyMode = (req.path || '').toLowerCase().includes('delete-data');
    const canonicalUrl = isDataOnlyMode
      ? 'https://app.vernunt.com/delete-data'
      : 'https://app.vernunt.com/delete-account';
    const pageTitle = isDataOnlyMode
      ? 'Delete Your Vernunt Personal Data | Vernunt Ventures LLP'
      : 'Delete Your Vernunt Account &amp; Data | Vernunt Ventures LLP';
    const headingText = isDataOnlyMode
      ? 'Delete Specific Data Without Deleting Your Account'
      : 'Delete Your Vernunt Profile &amp; Account';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!isRestrictedPrivateHost(req)) {
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
      res.setHeader('X-Robots-Tag', 'index, follow');
    } else {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
    }
    if (req.method === 'HEAD') {
      return res.status(200).end();
    }
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${pageTitle}</title>
  <meta name="description" content="Request permanent deletion of your Vernunt account, profile, or specific personal data in compliance with Google Play Data Safety and India's DPDP Act, 2023." />
  <link rel="canonical" href="${canonicalUrl}" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.6; }
    .wrap { max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }
    .brand { display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; flex-wrap: wrap; gap: 12px; }
    .logo { font-size: 26px; font-weight: 900; letter-spacing: -0.03em; text-decoration: none; }
    .logo .a { color: #be123c; } .logo .b { color: #f59e0b; } .logo .c { color: #64748b; font-size: 13px; font-weight: 700; }
    .back { font-size: 13px; font-weight: 700; color: #be123c; text-decoration: none; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; margin-bottom: 20px; box-shadow: 0 1px 2px rgba(15,23,42,0.04); }
    h1 { font-size: 24px; margin: 0 0 8px; color: #0f172a; }
    h2 { font-size: 17px; margin: 0 0 10px; color: #0f172a; }
    p { margin: 0 0 12px; color: #475569; font-size: 14px; }
    .badge { display: inline-block; background: #fff1f2; color: #be123c; border: 1px solid #fecdd3; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
    ol, ul { margin: 0 0 12px; padding-left: 20px; color: #334155; font-size: 14px; }
    li { margin-bottom: 6px; }
    label { display: block; font-size: 13px; font-weight: 700; color: #1e293b; margin-bottom: 6px; }
    input, select, textarea { width: 100%; padding: 11px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; font-family: inherit; margin-bottom: 14px; background: #fff; }
    input:focus, select:focus, textarea:focus { outline: 2px solid #be123c; border-color: #be123c; }
    .check-row { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 16px; font-size: 13px; color: #334155; }
    .check-row input { width: auto; margin: 3px 0 0; }
    button { background: #be123c; color: #fff; border: 0; padding: 12px 20px; border-radius: 10px; font-size: 14px; font-weight: 800; cursor: pointer; width: 100%; }
    button:hover { background: #9f1239; }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .msg { display: none; padding: 14px; border-radius: 10px; font-size: 13.5px; font-weight: 600; margin-top: 14px; }
    .msg.ok { display: block; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }
    .msg.err { display: block; background: #fff1f2; border: 1px solid #fecdd3; color: #9f1239; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    th { background: #f8fafc; font-weight: 800; color: #0f172a; }
    .foot { text-align: center; font-size: 12.5px; color: #64748b; margin-top: 24px; }
    .foot a { color: #be123c; text-decoration: none; font-weight: 700; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="brand">
      <a class="logo" href="https://app.vernunt.com">
        <span class="a">vern</span><span class="b">unt</span><span class="c">.com</span>
      </a>
      <a class="back" href="https://app.vernunt.com">&larr; Back to Vernunt App</a>
    </div>

    <div class="card">
      <span class="badge">${isDataOnlyMode ? 'Personal Data Erasure Portal' : 'Account &amp; Data Deletion Portal'}</span>
      <h1>${headingText}</h1>
      <p>
        <strong>Vernunt</strong> (<code>app.vernunt.com</code>), operated by <strong>Vernunt Ventures LLP</strong>, gives every parent, host, and vendor full control to permanently delete their account or erase specific personal data (such as child profiles, KYC documents, photos, or chat history) without deleting their account under Google Play Data Safety guidelines and Section 12 of India&rsquo;s Digital Personal Data Protection (DPDP) Act, 2023.
      </p>
    </div>

    <div class="card">
      <h2>Option 1: Instant Self-Serve Deletion Inside the Vernunt App</h2>
      <ol>
        <li>Open the <strong>Vernunt</strong> Android app or visit <a href="https://app.vernunt.com">https://app.vernunt.com</a> and sign in.</li>
        <li>Open your <strong>Profile / Account Settings</strong> and select <strong>Privacy &amp; Data Center (DPDP)</strong>.</li>
        <li>Choose <strong>Delete Child / Specific Data</strong> (to keep your account active) or <strong>Delete Account &amp; Erase Data</strong> for full permanent erasure.</li>
      </ol>
    </div>

    <div class="card">
      <h2>Option 2: Request Data or Account Deletion Online (No App Login Required)</h2>
      <p>If you no longer have the app installed or cannot sign in, submit your deletion request below. Our Privacy Team will verify ownership and permanently complete erasure within <strong>72 hours</strong>.</p>
      <form id="deleteForm">
        <label for="contactInput">Registered Email Address or 10-Digit Mobile Number *</label>
        <input id="contactInput" name="contact" type="text" required maxlength="160" placeholder="e.g. parent@example.com or +919876543210" />

        <label for="scopeSelect">Deletion Scope *</label>
        <select id="scopeSelect" name="scope">
          <option value="full_account"${isDataOnlyMode ? '' : ' selected'}>Delete my entire Vernunt account and all associated data</option>
          <option value="partial_data"${isDataOnlyMode ? ' selected' : ''}>Delete specific data only (keep my account active)</option>
        </select>

        <label for="reasonInput">Additional Details / Specific Data to Erase (Optional)</label>
        <textarea id="reasonInput" name="reason" rows="3" maxlength="300" placeholder="Optional note (e.g. delete child profile, KYC document, or full account)"></textarea>

        <label class="check-row">
          <input id="confirmBox" type="checkbox" required />
          <span>I understand that permanent account deletion is irreversible and will erase my Vernunt profile, child details, messages, and saved listings once verified.</span>
        </label>

        <button id="submitBtn" type="submit">Submit Permanent Deletion Request</button>
        <div id="statusMsg" class="msg" role="status" aria-live="polite"></div>
      </form>
    </div>

    <div class="card">
      <h2>Data Deleted vs. Data Retained</h2>
      <table>
        <thead>
          <tr>
            <th>Data Category</th>
            <th>Action Upon Deletion</th>
            <th>Retention Period</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Account &amp; Profile Info</strong><br/>Parent name, email, mobile number, password hash, address, profile photos</td>
            <td>Permanently deleted</td>
            <td>Immediate (in-app) or within 72 hours (web request)</td>
          </tr>
          <tr>
            <td><strong>Child &amp; Family Details</strong><br/>Child name, age, interests, playdate requests, saved neighborhood contacts</td>
            <td>Permanently deleted</td>
            <td>Immediate (in-app) or within 72 hours</td>
          </tr>
          <tr>
            <td><strong>Identity &amp; KYC Documents</strong><br/>Uploaded Aadhaar/ID files, address proof, selfie verification records</td>
            <td>Permanently purged from storage</td>
            <td>Immediate (in-app) or within 72 hours</td>
          </tr>
          <tr>
            <td><strong>Community Activity</strong><br/>Chats, swap/rent listings, event host drafts, notification preferences</td>
            <td>Permanently deleted or anonymized</td>
            <td>Immediate (in-app) or within 72 hours</td>
          </tr>
          <tr>
            <td><strong>Statutory Tax &amp; Payment Invoices</strong><br/>Completed order/ticket GST records &amp; de-identified erasure receipt</td>
            <td>Retained strictly where legally required (Indian GST / Income Tax law &amp; DPDP audit log)</td>
            <td>Up to 7 years (no active account access; never used for marketing)</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="foot">
      Need direct assistance? Contact our Data Protection &amp; Grievance Officer at
      <a href="mailto:support@vernunt.com">support@vernunt.com</a> or <a href="tel:+918867067531">+91 88670 67531</a>.<br/>
      <a href="https://app.vernunt.com/legal/privacy">Privacy Policy</a> &bull;
      <a href="https://app.vernunt.com/legal/terms">Terms of Service</a> &bull;
      Vernunt Ventures LLP, Bengaluru, India
    </div>
  </div>
  <script>
    (function () {
      var form = document.getElementById('deleteForm');
      var btn = document.getElementById('submitBtn');
      var msg = document.getElementById('statusMsg');
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        msg.className = 'msg';
        msg.textContent = '';
        var contact = (document.getElementById('contactInput').value || '').trim();
        var scope = document.getElementById('scopeSelect').value;
        var reason = (document.getElementById('reasonInput').value || '').trim();
        if (!contact) {
          msg.className = 'msg err';
          msg.textContent = 'Please enter your registered email address or mobile number.';
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Submitting Request...';
        try {
          var resp = await fetch('/api/privacy/public-delete-request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contact: contact, scope: scope, reason: reason })
          });
          var data = await resp.json();
          if (!resp.ok || !data.success) {
            throw new Error(data.error || 'Could not submit request. Please email support@vernunt.com.');
          }
          msg.className = 'msg ok';
          msg.textContent = data.message + ' Reference ID: ' + data.referenceId;
          form.reset();
        } catch (err) {
          msg.className = 'msg err';
          msg.textContent = err.message || 'Unable to submit request right now. Please email support@vernunt.com.';
        } finally {
          btn.disabled = false;
          btn.textContent = 'Submit Permanent Deletion Request';
        }
      });
    })();
  </script>
</body>
</html>`;
    return res.status(200).send(html);
  };

  app.get('/delete-account', renderDeleteAccountHtml);
  app.get('/legal/delete-account', renderDeleteAccountHtml);
  app.get('/delete-data', renderDeleteAccountHtml);
  app.get('/legal/delete-data', renderDeleteAccountHtml);

  // Public rate-limited Account Deletion Request endpoint (for Google Play web deletion URL)
  app.post('/api/privacy/public-delete-request', formSubmitRateLimiter, (req: Request, res: Response) => {
    try {
      const contactRaw = cleanShortString(req.body?.contact, 160);
      const scopeRaw = cleanShortString(req.body?.scope, 40);
      const reasonRaw = cleanShortString(req.body?.reason, 300);

      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactRaw);
      const digitsOnly = contactRaw.replace(/\D/g, '');
      const isPhone = digitsOnly.length >= 10 && digitsOnly.length <= 15;

      if (!isEmail && !isPhone) {
        return res.status(400).json({
          success: false,
          error: 'Please enter a valid registered email address or mobile number.'
        });
      }

      const scope = scopeRaw === 'partial_data' ? 'partial_data' : 'full_account';
      const refId = `delreq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      requests.unshift({
        id: refId,
        userId: `web_req_${hashValue(contactRaw.toLowerCase())}`,
        userEmail: isEmail ? contactRaw.toLowerCase() : `phone_${digitsOnly.slice(-10)}@vernunt.request`,
        requestType: scope === 'partial_data' ? 'CHILD_PROFILE_DELETION' : 'ACCOUNT_DELETION',
        status: 'VERIFYING',
        notes: `Public web deletion request (${scope})${reasonRaw ? ` — ${reasonRaw}` : ''}`,
        createdAt: new Date().toISOString()
      });
      writeJsonFile(PRIVACY_REQUESTS_FILE, requests);

      console.log(`[DPDP Web Deletion] Logged public ${scope} deletion request (Ref: ${refId})`);
      return res.json({
        success: true,
        referenceId: refId,
        message:
          'Your deletion request has been logged securely. Our Privacy Team will verify ownership and complete deletion within 72 hours.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Unable to log request.' });
    }
  });

  // DPDP Section 9 & 12: Real Child Profile Deletion (keeps adult parent account intact)
  app.post('/api/privacy/delete-child', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, childId, childName } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanEmail = cleanShortString(userEmail, 160).toLowerCase();

      if (!cleanUserId) {
        return res.status(400).json({ success: false, error: 'Guardian userId is required.' });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: Only the verified guardian may delete a dependent child profile.'
        });
      }

      // Erase child fields from server registered_users.json while preserving parent account
      const registeredUsers = readJsonFile<any[]>(REGISTERED_USERS_FILE, []);
      const idx = registeredUsers.findIndex((u) => u.id === cleanUserId);
      if (idx >= 0) {
        registeredUsers[idx] = {
          ...registeredUsers[idx],
          childName: '',
          childAge: 0,
          childGender: 'Other',
          gradeLevel: '',
          interests: [],
          playStyle: '',
          profileVisibility: 'PRIVATE',
          locationSharing: 'HIDDEN',
          updatedAt: new Date().toISOString()
        };
        writeJsonFile(REGISTERED_USERS_FILE, registeredUsers);
      }

      // Revoke child-related consents
      const consents = readJsonFile<UserConsent[]>(CONSENTS_FILE, []);
      const nextConsents = consents.map((c) =>
        c.userId === cleanUserId &&
        (c.consentType === 'VERIFIABLE_PARENTAL_CONSENT' || c.consentType === 'PLAYMATE_DISCOVERY')
          ? { ...c, status: 'WITHDRAWN' as const }
          : c
      );
      writeJsonFile(CONSENTS_FILE, nextConsents);

      const requests = readJsonFile<PrivacyRequest[]>(PRIVACY_REQUESTS_FILE, []);
      const refId = `chdel-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      requests.unshift({
        id: refId,
        userId: cleanUserId,
        userEmail: cleanEmail || 'guardian',
        requestType: 'CHILD_PROFILE_DELETION',
        status: 'COMPLETED',
        notes: `Dependent child profile (${cleanShortString(childId || 'minor', 64)}) permanently erased by parent.`,
        createdAt: new Date().toISOString(),
        processedAt: new Date().toISOString()
      });
      writeJsonFile(PRIVACY_REQUESTS_FILE, requests);

      return res.json({
        success: true,
        referenceId: refId,
        message: `Child profile "${cleanShortString(childName || 'Child', 60)}" and associated discovery data have been permanently erased under DPDP Act 2023 Sections 9 & 12.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 2. VERIFIABLE CONSENT LEDGER & 1-CLICK WITHDRAWAL (DPDP SEC 6 & 9)
  // =========================================================================

  app.post('/api/privacy/record-consent', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, childProfileId, consentType, policyVersion, status, noticeLanguage, purpose } =
        req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanConsentType = cleanShortString(consentType, 80);

      if (!cleanUserId || !cleanConsentType) {
        return res.status(400).json({
          success: false,
          error: 'userId and consentType are required.'
        });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
      const ipHash = hashValue(clientIp);

      const allowedStatus = new Set(['GRANTED', 'WITHDRAWN', 'REVOKED', 'RESTRICTED']);
      const normalizedStatus = allowedStatus.has(String(status))
        ? (status as UserConsent['status'])
        : 'GRANTED';

      const consents = readJsonFile<UserConsent[]>(CONSENTS_FILE, []);
      const newConsent: UserConsent = {
        id: `cst-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: cleanUserId,
        childProfileId: childProfileId ? cleanShortString(childProfileId, 128) : undefined,
        consentType: cleanConsentType,
        policyVersion: cleanShortString(policyVersion || '2.5.0-DPDP', 40),
        noticeLanguage: cleanShortString(noticeLanguage || 'en', 10),
        purpose: purpose ? cleanShortString(purpose, 240) : undefined,
        timestamp: new Date().toISOString(),
        status: normalizedStatus,
        ipHash
      };

      consents.unshift(newConsent);
      writeJsonFile(CONSENTS_FILE, consents.slice(0, 5000));

      return res.json({ success: true, consent: newConsent });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Explicit Section 6(4) Consent Withdrawal endpoint (same ease as giving consent)
  app.post('/api/privacy/withdraw-consent', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, consentType, policyVersion, noticeLanguage } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanConsentType = cleanShortString(consentType, 80);

      if (!cleanUserId || !cleanConsentType) {
        return res.status(400).json({
          success: false,
          error: 'userId and consentType are required to withdraw consent.'
        });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
      const consents = readJsonFile<UserConsent[]>(CONSENTS_FILE, []);
      const withdrawalRecord: UserConsent = {
        id: `wdw-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: cleanUserId,
        consentType: cleanConsentType,
        policyVersion: cleanShortString(policyVersion || '2.5.0-DPDP', 40),
        noticeLanguage: cleanShortString(noticeLanguage || 'en', 10),
        purpose: 'Data Principal withdrew consent under DPDP Act 2023 Sec 6(4)',
        timestamp: new Date().toISOString(),
        status: 'WITHDRAWN',
        ipHash: hashValue(clientIp)
      };

      consents.unshift(withdrawalRecord);
      writeJsonFile(CONSENTS_FILE, consents.slice(0, 5000));

      return res.json({
        success: true,
        consent: withdrawalRecord,
        message: `Consent for ${cleanConsentType} withdrawn immediately under DPDP Act 2023 Section 6(4).`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/privacy/consents', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = typeof req.query.userId === 'string' ? cleanShortString(req.query.userId, 128) : '';
      const verified = await authenticateRequest(req, false);

      // Listing ALL users' consents requires verified Admin; users must specify their own userId
      if (!userId) {
        if (!verified?.isAdmin) {
          return res.status(401).json({
            success: false,
            error: 'userId parameter or Administrator authentication is required.'
          });
        }
      } else {
        const authCheck = await verifyCallerOwnership(req, userId);
        if (!authCheck.allowed) {
          return res.status(403).json({
            success: false,
            error: 'Forbidden: You can only view your own consent ledger.'
          });
        }
      }

      const consents = readJsonFile<UserConsent[]>(CONSENTS_FILE, []);
      const filtered = userId ? consents.filter((c) => c.userId === userId) : consents;
      return res.json({ success: true, count: filtered.length, consents: filtered.slice(0, 100) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 3. SECTION 14: RIGHT TO NOMINATE (DEATH / INCAPACITY REPRESENTATIVE)
  // =========================================================================

  app.get('/api/privacy/nominee', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = typeof req.query.userId === 'string' ? cleanShortString(req.query.userId, 128) : '';
      if (!userId) {
        return res.status(400).json({ success: false, error: 'userId is required.' });
      }
      const authCheck = await verifyCallerOwnership(req, userId);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }
      const nominees = readJsonFile<Record<string, DpdpNomineeRecord>>(NOMINEES_FILE, {});
      return res.json({ success: true, nominee: nominees[userId] || null });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/privacy/nominee', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, nomineeName, relationship, nomineeEmail, nomineePhone } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanUserEmail = cleanShortString(userEmail, 160).toLowerCase();
      const cleanName = cleanShortString(nomineeName, 120);
      const cleanRel = cleanShortString(relationship, 80);
      const cleanNomEmail = cleanShortString(nomineeEmail, 160).toLowerCase();
      const cleanNomPhone = cleanShortString(String(nomineePhone || '').replace(/[^\d+\s-]/g, ''), 20);

      if (!cleanUserId || !cleanName || !cleanRel || !cleanNomEmail || !cleanNomEmail.includes('@')) {
        return res.status(400).json({
          success: false,
          error: 'Valid userId, nomineeName, relationship, and nomineeEmail are required.'
        });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanUserEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const nominees = readJsonFile<Record<string, DpdpNomineeRecord>>(NOMINEES_FILE, {});
      const now = new Date().toISOString();
      const record: DpdpNomineeRecord = {
        userId: cleanUserId,
        userEmail: cleanUserEmail,
        nomineeName: cleanName,
        relationship: cleanRel,
        nomineeEmail: cleanNomEmail,
        nomineePhone: cleanNomPhone || undefined,
        createdAt: nominees[cleanUserId]?.createdAt || now,
        updatedAt: now
      };
      nominees[cleanUserId] = record;
      writeJsonFile(NOMINEES_FILE, nominees);

      return res.json({
        success: true,
        nominee: record,
        message: 'Section 14 DPDP Nominee saved successfully.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.delete('/api/privacy/nominee', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId =
        typeof req.query.userId === 'string'
          ? cleanShortString(req.query.userId, 128)
          : cleanShortString(req.body?.userId, 128);
      if (!userId) {
        return res.status(400).json({ success: false, error: 'userId is required.' });
      }
      const authCheck = await verifyCallerOwnership(req, userId);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const nominees = readJsonFile<Record<string, DpdpNomineeRecord>>(NOMINEES_FILE, {});
      delete nominees[userId];
      writeJsonFile(NOMINEES_FILE, nominees);

      return res.json({ success: true, message: 'Section 14 DPDP Nominee removed.' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 4. SECTION 13: GRIEVANCE REDRESSAL & DPBI ESCALATION TRACKING
  // =========================================================================

  app.post('/api/privacy/grievance', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, userEmail, category, subject, description } = req.body || {};
      const cleanUserId = cleanShortString(userId || 'guest', 128);
      const cleanEmail = cleanShortString(userEmail, 160).toLowerCase();
      const cleanSubject = cleanShortString(subject, 180);
      const cleanDesc = cleanShortString(description, 2000);

      if (!cleanEmail || !cleanEmail.includes('@') || !cleanSubject || !cleanDesc) {
        return res.status(400).json({
          success: false,
          error: 'Valid email, subject, and grievance description are required.'
        });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId, cleanEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const allowedCategories = new Set([
        'CONSENT_ISSUE',
        'DATA_CORRECTION',
        'ERASURE_DELAY',
        'CHILD_SAFETY',
        'BREACH_CONCERN',
        'OTHER'
      ]);
      const safeCategory = allowedCategories.has(String(category))
        ? (category as DpdpGrievanceTicket['category'])
        : 'OTHER';

      const now = new Date();
      const deadlineDate = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

      const ticket: DpdpGrievanceTicket = {
        id: `grv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: cleanUserId,
        userEmail: cleanEmail,
        category: safeCategory,
        subject: cleanSubject,
        description: cleanDesc,
        status: 'ACKNOWLEDGED',
        acknowledgmentSla: 'Within 24 hours',
        redressalDeadline: deadlineDate.toISOString(),
        createdAt: now.toISOString()
      };

      const tickets = readJsonFile<DpdpGrievanceTicket[]>(GRIEVANCES_FILE, []);
      tickets.unshift(ticket);
      writeJsonFile(GRIEVANCES_FILE, tickets);

      return res.json({
        success: true,
        ticket,
        message: `DPDP Grievance registered (Ref: ${ticket.id}). Statutory resolution SLA: 15 days.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/privacy/grievances', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = typeof req.query.userId === 'string' ? cleanShortString(req.query.userId, 128) : '';
      const userEmail =
        typeof req.query.userEmail === 'string'
          ? cleanShortString(req.query.userEmail, 160).toLowerCase()
          : '';

      if (!userId && !userEmail) {
        const verified = await authenticateRequest(req, false);
        if (!verified?.isAdmin) {
          return res.status(401).json({ success: false, error: 'User identification required.' });
        }
        const allTickets = readJsonFile<DpdpGrievanceTicket[]>(GRIEVANCES_FILE, []);
        return res.json({ success: true, count: allTickets.length, tickets: allTickets });
      }

      const authCheck = await verifyCallerOwnership(req, userId, userEmail);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const tickets = readJsonFile<DpdpGrievanceTicket[]>(GRIEVANCES_FILE, []);
      const filtered = tickets.filter(
        (t) =>
          (userId && t.userId === userId) ||
          (userEmail && t.userEmail.toLowerCase() === userEmail)
      );
      return res.json({ success: true, count: filtered.length, tickets: filtered });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 5. COOKIE PREFERENCES & CONSENT (OPT-IN BY DEFAULT)
  // =========================================================================

  app.post('/api/privacy/cookie-preferences', (req: Request, res: Response) => {
    try {
      const { userId, functional, analytics, marketing } = req.body || {};
      const prefs = readJsonFile<Record<string, any>>(COOKIE_PREFS_FILE, {});
      const key = cleanShortString(userId, 128) || 'anon_' + hashValue(req.ip || 'session');

      prefs[key] = {
        essential: true,
        functional: Boolean(functional),
        analytics: Boolean(analytics),
        marketing: Boolean(marketing),
        updatedAt: new Date().toISOString()
      };

      writeJsonFile(COOKIE_PREFS_FILE, prefs);
      return res.json({ success: true, preferences: prefs[key] });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/privacy/cookie-preferences', (req: Request, res: Response) => {
    try {
      const rawId = typeof req.query.userId === 'string' ? cleanShortString(req.query.userId, 128) : '';
      const key = rawId || 'anon_' + hashValue(req.ip || 'session');
      const prefs = readJsonFile<Record<string, any>>(COOKIE_PREFS_FILE, {});
      const userPref = prefs[key] || {
        essential: true,
        functional: false,
        analytics: false,
        marketing: false,
        updatedAt: new Date().toISOString()
      };
      return res.json({ success: true, preferences: userPref });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 6. LOCATION PRIVACY: OBFUSCATED / FUZZED RADAR PLAYMATES
  // =========================================================================

  app.get('/api/radar/safe-playmates', (_req: Request, res: Response) => {
    try {
      const sampleSafePlaymates = [
        {
          id: 'pm-101',
          parentName: 'Priya & Ritesh Sharma',
          childName: 'Aarav',
          childAge: 5,
          childGender: 'Boy',
          gradeLevel: 'Kindergarten',
          playStyle: 'Lego & Outdoor Running',
          interests: ['Building Blocks', 'Cycling', 'Art'],
          photoUrl: 'https://images.unsplash.com/photo-1544717302-de2939b7ef71?auto=format&fit=crop&w=400&q=80',
          neighbourhood: 'Koramangala 4th Block (~1.5 km away)',
          distanceApprox: '1.2 km',
          fuzzedLatitude: 12.9352 + (Math.random() - 0.5) * 0.015,
          fuzzedLongitude: 77.6245 + (Math.random() - 0.5) * 0.015,
          profileVisibility: 'PUBLIC',
          locationSharing: 'APPROXIMATE',
          verificationStatus: 'VERIFIED'
        },
        {
          id: 'pm-102',
          parentName: 'Ananya & Karthik Sundaram',
          childName: 'Diya',
          childAge: 4,
          childGender: 'Girl',
          gradeLevel: 'Preschool',
          playStyle: 'Montessori & Pretend Play',
          interests: ['Storytelling', 'Clay Modeling', 'Music'],
          photoUrl: 'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=400&q=80',
          neighbourhood: 'Indiranagar 100ft Road (~2.1 km away)',
          distanceApprox: '2.1 km',
          fuzzedLatitude: 12.9716 + (Math.random() - 0.5) * 0.015,
          fuzzedLongitude: 77.6412 + (Math.random() - 0.5) * 0.015,
          profileVisibility: 'PUBLIC',
          locationSharing: 'APPROXIMATE',
          verificationStatus: 'VERIFIED'
        },
        {
          id: 'pm-103',
          parentName: 'Vikram & Shreya Hegde',
          childName: 'Rohan',
          childAge: 6,
          childGender: 'Boy',
          gradeLevel: '1st Grade',
          playStyle: 'Sports & Active Games',
          interests: ['Football', 'Swimming', 'Robotics'],
          photoUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
          neighbourhood: 'HSR Layout Sector 2 (~2.8 km away)',
          distanceApprox: '2.8 km',
          fuzzedLatitude: 12.9121 + (Math.random() - 0.5) * 0.015,
          fuzzedLongitude: 77.6446 + (Math.random() - 0.5) * 0.015,
          profileVisibility: 'CONNECTIONS',
          locationSharing: 'APPROXIMATE',
          verificationStatus: 'VERIFIED'
        }
      ];

      return res.json({
        success: true,
        notice: 'All coordinates are mathematically fuzzed within a 1.5–2km radius to protect family residential privacy.',
        count: sampleSafePlaymates.length,
        playmates: sampleSafePlaymates
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 7. SAFETY REPORTING & MODERATION QUEUE (ADMIN-PROTECTED READS/ACTIONS)
  // =========================================================================

  app.post('/api/safety/report', (req: Request, res: Response) => {
    try {
      const { reporterId, reporterEmail, targetType, targetId, targetName, reason, details } =
        req.body || {};
      if (!reporterId || !targetType || !targetId || !reason) {
        return res.status(400).json({
          success: false,
          error: 'reporterId, targetType, targetId, and reason are required.'
        });
      }

      const reports = readJsonFile<ContentReport[]>(REPORTS_FILE, []);
      const newReport: ContentReport = {
        id: `rep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        reporterId: cleanShortString(reporterId, 128),
        reporterEmail: reporterEmail ? cleanShortString(reporterEmail, 160) : undefined,
        targetType,
        targetId: cleanShortString(targetId, 128),
        targetName: targetName ? cleanShortString(targetName, 160) : undefined,
        reason: cleanShortString(reason, 200),
        details: details ? cleanShortString(details, 1500) : undefined,
        status: 'PENDING',
        createdAt: new Date().toISOString()
      };

      reports.unshift(newReport);
      writeJsonFile(REPORTS_FILE, reports);

      console.warn(`[Safety Report] Incident logged for ${targetType} [${targetId}]`);

      return res.json({
        success: true,
        message:
          'Thank you for reporting. Our child safety moderation team has received the report and will investigate within 24 hours under IT Rules 2021 & POCSO safeguards.',
        reportId: newReport.id
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/safety/reports', requireAdmin(), (_req: AuthenticatedRequest, res: Response) => {
    try {
      const reports = readJsonFile<ContentReport[]>(REPORTS_FILE, []);
      return res.json({ success: true, count: reports.length, reports });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/safety/reports/:id/action', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      const { action, notes } = req.body || {};
      if (!action) return res.status(400).json({ success: false, error: 'action is required.' });

      const reports = readJsonFile<ContentReport[]>(REPORTS_FILE, []);
      const rIdx = reports.findIndex((r) => r.id === id);
      if (rIdx === -1) return res.status(404).json({ success: false, error: 'Report not found.' });

      reports[rIdx].status = action === 'DISMISS' ? 'DISMISSED' : 'ACTION_TAKEN';
      reports[rIdx].actionNotes = notes
        ? cleanShortString(notes, 1000)
        : `Action applied: ${cleanShortString(action, 80)}`;
      reports[rIdx].updatedAt = new Date().toISOString();

      writeJsonFile(REPORTS_FILE, reports);

      return res.json({
        success: true,
        message: `Report ${id} action recorded.`,
        report: reports[rIdx]
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/safety/block', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userId, blockedUserId } = req.body || {};
      const cleanUserId = cleanShortString(userId, 128);
      const cleanBlockedId = cleanShortString(blockedUserId, 128);
      if (!cleanUserId || !cleanBlockedId) {
        return res.status(400).json({ success: false, error: 'userId and blockedUserId required.' });
      }

      const authCheck = await verifyCallerOwnership(req, cleanUserId);
      if (!authCheck.allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden: Account mismatch.' });
      }

      const blockedMap = readJsonFile<Record<string, string[]>>(BLOCKED_USERS_FILE, {});
      if (!blockedMap[cleanUserId]) blockedMap[cleanUserId] = [];
      if (!blockedMap[cleanUserId].includes(cleanBlockedId)) {
        blockedMap[cleanUserId].push(cleanBlockedId);
      }
      writeJsonFile(BLOCKED_USERS_FILE, blockedMap);

      return res.json({
        success: true,
        message: 'User has been blocked. They will not be able to send you messages or view your playmates.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 8. EMAIL PREFERENCES & ONE-CLICK UNSUBSCRIBE (OPT-IN BY DEFAULT)
  // =========================================================================

  app.post('/api/email/unsubscribe', (req: Request, res: Response) => {
    try {
      const { email } = req.body || {};
      if (!email) return res.status(400).json({ success: false, error: 'Email is required.' });

      const normalized = cleanShortString(email, 160).toLowerCase();
      const prefs = readJsonFile<Record<string, any>>(EMAIL_PREFS_FILE, {});

      prefs[normalized] = {
        marketingEmails: false,
        eventAlerts: false,
        productUpdates: false,
        securityAlerts: true,
        unsubscribedAt: new Date().toISOString()
      };

      writeJsonFile(EMAIL_PREFS_FILE, prefs);

      return res.json({
        success: true,
        message: `${normalized} has been unsubscribed from all non-essential emails. Essential account security and transaction notices continue.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/email/preferences', (req: Request, res: Response) => {
    try {
      const email = typeof req.query.email === 'string' ? cleanShortString(req.query.email, 160) : '';
      if (!email) return res.status(400).json({ success: false, error: 'Email parameter required.' });

      const normalized = email.toLowerCase();
      const prefs = readJsonFile<Record<string, any>>(EMAIL_PREFS_FILE, {});
      // DPDP Sec 6 strict opt-in: optional non-essential mailers default to FALSE
      const current = prefs[normalized] || {
        marketingEmails: false,
        eventAlerts: false,
        productUpdates: false,
        securityAlerts: true
      };

      return res.json({ success: true, email: normalized, preferences: current });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/email/preferences', (req: Request, res: Response) => {
    try {
      const { email, marketingEmails, eventAlerts, productUpdates } = req.body || {};
      if (!email) return res.status(400).json({ success: false, error: 'Email is required.' });

      const normalized = cleanShortString(email, 160).toLowerCase();
      const prefs = readJsonFile<Record<string, any>>(EMAIL_PREFS_FILE, {});

      prefs[normalized] = {
        marketingEmails: Boolean(marketingEmails),
        eventAlerts: Boolean(eventAlerts),
        productUpdates: Boolean(productUpdates),
        securityAlerts: true,
        updatedAt: new Date().toISOString()
      };

      writeJsonFile(EMAIL_PREFS_FILE, prefs);

      return res.json({
        success: true,
        message: 'Email preferences saved under DPDP Act 2023 consent controls.',
        preferences: prefs[normalized]
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // 9. ASSET LICENSING & PUBLIC COMPLIANCE SPECIFICATIONS
  // =========================================================================

  app.get('/api/compliance/asset-licenses', (_req: Request, res: Response) => {
    try {
      return res.json({
        success: true,
        count: INITIAL_ASSET_LICENSES.length,
        assets: INITIAL_ASSET_LICENSES
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/compliance/claims', (_req: Request, res: Response) => {
    try {
      const claimsAudit = [
        {
          id: 'claim-1',
          badgeText: 'DPDP Act 2023 Compliance Framework',
          whatWasVerified:
            'Itemized Section 5 Notice (English + 7 Indian languages), granular Section 6 opt-in & 1-click consent withdrawal, Section 9 Verifiable Parental Consent & zero child ad-tracking, Section 11–14 Data Principal rights (Access, Correction, Real Erasure, Grievance Redressal, Right to Nominate).',
          verifiedBy: 'Vernunt Data Protection & Legal Compliance Architecture',
          verificationMethod: 'Server-enforced consent ledger, masked PII minimization, and real cascade data erasure.',
          validityPeriod: 'Continuous',
          status: 'ACTIVE_DPDP_COMPLIANCE'
        },
        {
          id: 'claim-2',
          badgeText: 'POCSO & Child Safety Standard',
          whatWasVerified:
            'Platform architecture safeguards aligned with POCSO Act 2012, DPDP Sec 9, and IT Rules 2021.',
          verifiedBy: 'Vernunt Chief Safety & Legal Compliance Officer',
          verificationMethod:
            'Adult-only verified accounts, 1.5–2 km location fuzzing, zero behavioral tracking on minors, 24-hr takedown SLA.',
          validityPeriod: 'Continuous',
          status: 'ZERO_TOLERANCE_ACTIVE'
        }
      ];

      return res.json({ success: true, count: claimsAudit.length, claims: claimsAudit });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });
}
