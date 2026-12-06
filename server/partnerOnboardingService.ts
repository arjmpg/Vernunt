import { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  PartnerApplication,
  PartnerDocumentRef,
  CrecheOnboardingPayload,
  CorporateOnboardingPayload
} from '../src/types/partnerOnboarding.ts';
import {
  isValidGstin,
  isValidPan,
  isValidIfsc,
  isValidPinCode,
  isValidEmail,
  isValidPhone
} from '../src/types/partnerOnboarding.ts';

import {
  requireAdmin,
  escapeHtml,
  getClientIp,
  isDisposableEmail,
  containsSuspiciousScriptOrSpam,
  verifyFileMagicBytes,
  type AuthenticatedRequest
} from './securityShield.ts';

const ADMIN_NOTIFICATION_EMAIL = 'arjunmpgupta@gmail.com';

const APPLICATIONS_FILE = path.join(process.cwd(), 'data', 'partner_onboarding_applications.json');
const APPROVED_DAYCARES_FILE = path.join(process.cwd(), 'data', 'approved_partner_daycares.json');
const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'partner-docs');

interface EmailDeps {
  sendEmailMessage: (opts: {
    to: string;
    subject: string;
    type: any;
    htmlContent: string;
    textContent: string;
    triggerSource?: string;
    otpCode?: string;
  }) => Promise<any>;
  buildVernuntEmailTemplate: (params: {
    title: string;
    preheader?: string;
    badgeText?: string;
    mainContentHtml: string;
    callToAction?: { label: string; url: string };
    footerNote?: string;
  }) => string;
}

interface OtpEntry {
  code: string;
  expiresAt: number;
  attempts: number;
}

const otpStore = new Map<string, OtpEntry>();

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function loadApplications(): PartnerApplication[] {
  try {
    ensureDir(path.dirname(APPLICATIONS_FILE));
    if (!fs.existsSync(APPLICATIONS_FILE)) return [];
    const raw = fs.readFileSync(APPLICATIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[PartnerOnboarding] Failed to load applications:', err);
    return [];
  }
}

function saveApplications(apps: PartnerApplication[]) {
  ensureDir(path.dirname(APPLICATIONS_FILE));
  fs.writeFileSync(APPLICATIONS_FILE, JSON.stringify(apps, null, 2), 'utf-8');
}

function loadApprovedDaycares(): any[] {
  try {
    ensureDir(path.dirname(APPROVED_DAYCARES_FILE));
    if (!fs.existsSync(APPROVED_DAYCARES_FILE)) return [];
    const raw = fs.readFileSync(APPROVED_DAYCARES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[PartnerOnboarding] Failed to load approved daycares:', err);
    return [];
  }
}

function saveApprovedDaycares(list: any[]) {
  ensureDir(path.dirname(APPROVED_DAYCARES_FILE));
  fs.writeFileSync(APPROVED_DAYCARES_FILE, JSON.stringify(list, null, 2), 'utf-8');
}

function maskBankAccount(accountNumber?: string): string {
  const clean = String(accountNumber || '').trim();
  if (clean.length <= 4) return clean ? '••••' : '';
  return `${'•'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

function sanitizeApplicationForPublicLookup(app: PartnerApplication): PartnerApplication {
  if (!app.crecheData) return app;
  return {
    ...app,
    crecheData: {
      ...app.crecheData,
      bankAccountNumber: maskBankAccount(app.crecheData.bankAccountNumber)
    }
  };
}

function estimateBengaluruCoords(address: string): { lat: number; lng: number } {
  const lower = (address || '').toLowerCase();
  if (lower.includes('bellandur') || lower.includes('orr') || lower.includes('outer ring')) {
    return { lat: 12.9279, lng: 77.6762 };
  }
  if (lower.includes('whitefield') || lower.includes('itpl') || lower.includes('kadugodi')) {
    return { lat: 12.9698, lng: 77.75 };
  }
  if (lower.includes('electronic city') || lower.includes('ecity')) {
    return { lat: 12.8452, lng: 77.6602 };
  }
  if (lower.includes('manyata') || lower.includes('hebbal') || lower.includes('nagawara')) {
    return { lat: 13.0458, lng: 77.6203 };
  }
  if (lower.includes('hsr')) {
    return { lat: 12.9121, lng: 77.6446 };
  }
  if (lower.includes('koramangala')) {
    return { lat: 12.9352, lng: 77.6245 };
  }
  if (lower.includes('indiranagar') || lower.includes('bagmane')) {
    return { lat: 12.9784, lng: 77.6408 };
  }
  if (lower.includes('sarjapur')) {
    return { lat: 12.9107, lng: 77.6847 };
  }
  return { lat: 12.9716, lng: 77.5946 };
}

function buildDaycareProfileFromCreche(app: PartnerApplication): any {
  const c = app.crecheData!;
  const act = app.crecheActivation!;
  const distNum = Number(c.distanceMeters);
  const within500m = Number.isFinite(distNum) && distNum > 0 && distNum <= 500;
  const coords = estimateBengaluruCoords(`${c.facilityAddress} ${c.nearestTechParks}`);
  const monthlyFee = act.confirmedMonthlyPayoutRate || Number(c.monthlyPayoutRate) || 0;
  const halfDay = act.confirmedHalfDayRate || Number(c.halfDayRate) || 0;
  const dropIn = act.confirmedDropInRate || Number(c.dropInRate) || 0;
  const hourlyFallback = dropIn > 0 ? Math.max(100, Math.round(dropIn / 6)) : halfDay > 0 ? Math.max(100, Math.round(halfDay / 4)) : 250;
  const photoUrl = 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=800&auto=format&fit=crop&q=80';

  return {
    id: act.publishedDaycareId,
    userId: `partner-${app.id}`,
    partnerApplicationId: app.id,
    title: c.brandName || c.legalEntityName,
    hostName: `${c.signatoryName} (${c.signatoryDesignation || 'Authorized Director'})`,
    providerType: 'Licensed Daycare',
    providerEntityType: 'company',
    careServiceModes: ['host_at_my_home'],
    hourlyRate: hourlyFallback,
    hourlyRateNeighborHome: hourlyFallback,
    halfDayRate: halfDay || undefined,
    fullDayRate: dropIn || undefined,
    monthlyDaycareFee: monthlyFee || undefined,
    bio: `${c.brandName} (${c.legalEntityName}) is a Verified Vernunt Statutory Partner facility in Bengaluru serving ages ${c.ageGroupAccepted}. Operating hours: ${c.operatingHours}.${c.nearestTechParks ? ` Nearest corporate hubs: ${c.nearestTechParks}${Number.isFinite(distNum) ? ` (${distNum}m)` : ''}.` : ''}`,
    location: {
      lat: coords.lat,
      lng: coords.lng,
      address: `${c.facilityAddress}, Bengaluru - ${c.pinCode}`
    },
    rating: 4.9,
    reviewsCount: 1,
    experienceYears: 5,
    maxCapacity: 40,
    currentOccupancy: 12,
    acceptedAgeGroups: [c.ageGroupAccepted || '6 months - 6 years'],
    availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    availableTimeSlots: [c.operatingHours || '08:30 AM - 06:30 PM'],
    amenities: [
      'Verified Vernunt Statutory Partner',
      ...(within500m ? ['500m Tech Park Statutory Hub'] : []),
      'CCTV Monitored',
      'ECCE / WCD Registered',
      'Police Verified Staff',
      'First Aid Certified'
    ],
    photos: [photoUrl],
    avatarUrl: photoUrl,
    phone: c.signatoryMobile,
    email: c.signatoryEmail,
    aadhaarVerified: true,
    policeVerified: true,
    isAcceptingNow: true,
    instantBooking: true,
    directorName: c.signatoryName,
    cctvAccessAvailable: true,
    outdoorPlayArea: true,
    slaAccepted: true,
    statutoryPartnerBadge: act.statutoryPartnerBadge || 'Verified Vernunt Statutory Partner',
    isWithin500mTechPark: within500m,
    nearestTechParks: c.nearestTechParks,
    createdAt: act.activatedAt
  };
}

function validateCrecheSubmission(data: CrecheOnboardingPayload, docs: Record<string, PartnerDocumentRef>): string | null {
  if (!data) return 'Missing crèche onboarding data.';
  if (!data.legalEntityName?.trim()) return 'Legal Entity Name is required.';
  if (!data.brandName?.trim()) return 'Brand Name of Crèche is required.';
  if (!data.signatoryName?.trim()) return 'Authorized Signatory Name is required.';
  if (!data.signatoryDesignation?.trim()) return 'Signatory Designation is required.';
  if (!isValidEmail(data.signatoryEmail)) return 'Valid Signatory Email is required.';
  if (!isValidPhone(data.signatoryMobile)) return 'Valid Signatory Mobile Number is required.';
  if (!data.facilityAddress?.trim()) return 'Full Facility Address in Bengaluru is required.';
  if (!isValidPinCode(data.pinCode)) return 'Valid 6-digit Pin Code is required.';
  if (!data.operatingHours?.trim()) return 'Operating Hours are required.';
  if (!data.ageGroupAccepted?.trim()) return 'Age Group Accepted is required.';
  if (!data.nearestTechParks?.trim()) return 'Nearest Corporate Tech Park(s) are required.';
  if (!data.distanceMeters || !Number.isFinite(Number(data.distanceMeters)) || Number(data.distanceMeters) <= 0) {
    return 'Valid distance in meters to nearest tech park is required.';
  }
  if (!isValidPan(data.panNumber)) return 'Valid 10-character Entity PAN (e.g. ABCDE1234F) is required.';
  if (data.gstRegistered && !isValidGstin(data.gstin)) {
    return 'Valid 15-character GSTIN is required when GST Registered is selected.';
  }
  if (!data.bankAccountHolderName?.trim()) return 'Bank Account Holder Name is required.';
  if (!data.bankNameAndBranch?.trim()) return 'Bank Name & Branch is required.';
  if (!data.bankAccountNumber?.trim() || data.bankAccountNumber.trim().length < 6) {
    return 'Valid Bank Account Number is required.';
  }
  if (!isValidIfsc(data.ifscCode)) return 'Valid 11-character IFSC Code (e.g. HDFC0001234) is required.';

  const requiredDocs = ['ecce_registration', 'pan_gst_certificate', 'cancelled_cheque', 'police_cctv_declaration'];
  for (const key of requiredDocs) {
    if (!docs?.[key]?.url) {
      return `Required compliance document missing: ${key.replace(/_/g, ' ')}.`;
    }
  }
  return null;
}

function validateCorporateSubmission(data: CorporateOnboardingPayload, docs: Record<string, PartnerDocumentRef>): string | null {
  if (!data) return 'Missing corporate onboarding data.';
  if (!data.companyLegalName?.trim()) return 'Company Legal Name is required.';
  if (!data.brandName?.trim()) return 'Company Brand Name is required.';
  if (!data.officeAddress?.trim()) return 'Primary Office Address is required.';
  if (!data.totalEmployeeHeadcount || !Number.isFinite(Number(data.totalEmployeeHeadcount)) || Number(data.totalEmployeeHeadcount) <= 0) {
    return 'Valid Total Employee Headcount is required.';
  }
  if (!data.pocName?.trim()) return 'HR / Finance POC Name is required.';
  if (!data.pocDesignation?.trim()) return 'POC Designation is required.';
  if (!isValidEmail(data.pocEmail)) return 'Valid Work Email is required.';
  if (!isValidPhone(data.pocPhone)) return 'Valid POC Phone Number is required.';
  if (!data.estimatedActiveChildren || !Number.isFinite(Number(data.estimatedActiveChildren)) || Number(data.estimatedActiveChildren) <= 0) {
    return 'Estimated Active Children / Monthly Credit Seats Required must be a positive number.';
  }
  if (!isValidGstin(data.gstin)) return 'Valid 15-character Corporate GSTIN is required.';
  if (!isValidPan(data.panNumber)) return 'Valid 10-character Company PAN is required.';
  if (!data.billingAddress?.trim()) return 'Billing Address is required.';

  const requiredDocs = ['corp_gst_certificate', 'corp_pan_card', 'corp_incorporation_id'];
  for (const key of requiredDocs) {
    if (!docs?.[key]?.url) {
      return `Required corporate document missing: ${key.replace(/_/g, ' ')}.`;
    }
  }
  return null;
}

export function registerPartnerOnboardingRoutes(app: Express, emailDeps: EmailDeps) {
  const { sendEmailMessage, buildVernuntEmailTemplate } = emailDeps;

  // 1. Mobile OTP Dispatch & Verification (for Crèche Signatory Step 1)
  app.post('/api/partner-onboarding/send-otp', async (req: Request, res: Response) => {
    try {
      const mobile = String(req.body?.mobile || '').trim();
      const email = String(req.body?.email || '').trim();
      if (!isValidPhone(mobile)) {
        return res.status(400).json({ success: false, error: 'Enter a valid 10-digit mobile number first.' });
      }
      if (email && isDisposableEmail(email)) {
        return res.status(400).json({ success: false, error: 'Disposable email addresses are not accepted for B2B partner onboarding.' });
      }
      const normalized = mobile.replace(/\D/g, '');
      const code = String(crypto.randomInt(100000, 1000000));
      otpStore.set(normalized, { code, expiresAt: Date.now() + 10 * 60 * 1000, attempts: 0 });

      if (isValidEmail(email)) {
        const safeMobile = escapeHtml(mobile);
        sendEmailMessage({
          to: email,
          subject: `Vernunt Partner Verification Code: ${code}`,
          type: 'otp',
          triggerSource: 'B2B Partner Mobile Verification',
          otpCode: code,
          htmlContent: buildVernuntEmailTemplate({
            title: 'Signatory Mobile Verification Code',
            badgeText: '🔐 Vernunt B2B Partner Onboarding',
            mainContentHtml: `
              <p>Use the following 6-digit verification code to verify signatory mobile number <strong>${safeMobile}</strong>:</p>
              <div class="otp-box">
                <div class="otp-number">${code}</div>
                <div class="otp-note">This verification code expires in 10 minutes. Do not share it with anyone.</div>
              </div>
            `
          }),
          textContent: `Vernunt Partner Verification Code: ${code}\n\nUse this 6-digit code to verify mobile number ${mobile}. Expires in 10 minutes.`
        }).catch(() => {});
      }

      return res.json({
        success: true,
        message: 'Verification OTP sent.',
        ...(process.env.NODE_ENV !== 'production' ? { demoOtp: code } : {})
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to send OTP' });
    }
  });

  app.post('/api/partner-onboarding/verify-otp', (req: Request, res: Response) => {
    try {
      const mobile = String(req.body?.mobile || '').replace(/\D/g, '');
      const otp = String(req.body?.otp || '').trim();
      const entry = otpStore.get(mobile);
      if (!entry) {
        return res.status(400).json({ success: false, error: 'Please request a verification code first.' });
      }
      if (Date.now() > entry.expiresAt) {
        otpStore.delete(mobile);
        return res.status(400).json({ success: false, error: 'Verification code expired. Please resend.' });
      }
      if (entry.attempts >= 5) {
        otpStore.delete(mobile);
        return res.status(429).json({ success: false, error: 'Too many invalid attempts. Please request a fresh verification code.' });
      }
      entry.attempts += 1;
      if (entry.code !== otp) {
        return res.status(400).json({ success: false, error: 'Invalid 6-digit verification code.' });
      }
      otpStore.delete(mobile);
      return res.json({ success: true, verified: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'OTP verification failed' });
    }
  });

  // 2. Document Upload Endpoint (PDF / JPG / PNG up to 5MB with Magic-Byte Verification)
  app.post('/api/partner-onboarding/upload-doc', (req: Request, res: Response) => {
    try {
      const { docKey, label, fileName, mimeType, base64Data } = req.body || {};
      if (!docKey || !fileName || !base64Data) {
        return res.status(400).json({ success: false, error: 'Missing file upload fields.' });
      }

      const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      const cleanMime = String(mimeType || '').toLowerCase();
      if (!allowedMimeTypes.includes(cleanMime)) {
        return res.status(400).json({ success: false, error: 'Only PDF, JPG, and PNG files are allowed.' });
      }

      const rawBase64 = String(base64Data).includes(',')
        ? String(base64Data).split(',')[1]
        : String(base64Data);
      const buffer = Buffer.from(rawBase64, 'base64');

      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        return res.status(400).json({ success: false, error: 'File size must be between 1 byte and 5 MB.' });
      }

      if (!verifyFileMagicBytes(buffer, cleanMime)) {
        return res.status(400).json({
          success: false,
          error: 'File content does not match a valid PDF, JPG, or PNG document.'
        });
      }

      ensureDir(UPLOAD_DIR);
      const ext =
        cleanMime === 'application/pdf'
          ? '.pdf'
          : cleanMime === 'image/png'
          ? '.png'
          : '.jpg';
      const safeKey = String(docKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
      const uniqueName = `${safeKey}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const fullPath = path.join(UPLOAD_DIR, uniqueName);
      fs.writeFileSync(fullPath, buffer);

      const docRef: PartnerDocumentRef = {
        docKey: String(docKey),
        label: String(label || docKey).slice(0, 120),
        fileName: String(fileName).replace(/[\r\n<>]/g, '').slice(0, 120),
        mimeType: cleanMime,
        sizeBytes: buffer.length,
        url: `/uploads/partner-docs/${uniqueName}`,
        uploadedAt: new Date().toISOString()
      };

      return res.json({ success: true, document: docRef });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Document upload failed' });
    }
  });

  // 3. Submit or Resubmit B2B Partner Application
  app.post('/api/partner-onboarding/submit', async (req: Request, res: Response) => {
    try {
      const {
        existingApplicationId,
        partnerType,
        crecheData,
        corporateData,
        documents,
        agreement
      } = req.body || {};

      if (partnerType !== 'creche' && partnerType !== 'corporate') {
        return res.status(400).json({ success: false, error: 'Invalid partnerType.' });
      }

      const validationError =
        partnerType === 'creche'
          ? validateCrecheSubmission(crecheData, documents)
          : validateCorporateSubmission(corporateData, documents);

      if (validationError) {
        return res.status(400).json({ success: false, error: validationError });
      }

      if (!agreement?.signedByName?.trim() || !agreement?.acceptedTerms || !agreement?.agreementTextSnapshot?.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Digital signature, acceptance checkbox, and generated agreement snapshot are required.'
        });
      }

      const applicantEmail =
        partnerType === 'creche' ? crecheData.signatoryEmail : corporateData.pocEmail;
      if (isDisposableEmail(applicantEmail)) {
        return res.status(400).json({
          success: false,
          error: 'Please use a valid business or organization email address (disposable domains are not accepted).'
        });
      }

      const spamCheckText = JSON.stringify({
        partnerData: partnerType === 'creche' ? crecheData : corporateData,
        signedByName: agreement.signedByName
      });
      const spamError = containsSuspiciousScriptOrSpam(spamCheckText);
      if (spamError) {
        return res.status(400).json({ success: false, error: spamError });
      }

      const nowIso = new Date().toISOString();
      const apps = loadApplications();
      const clientIp = getClientIp(req);
      const userAgent = String(req.headers['user-agent'] || 'Unknown').slice(0, 220);

      const existingIdx = existingApplicationId
        ? apps.findIndex((a) => a.id === existingApplicationId && a.status === 'CHANGES_REQUESTED')
        : -1;

      const prefix = partnerType === 'creche' ? 'VRN-CRH' : 'VRN-CRP';
      const generatedId =
        existingIdx >= 0
          ? apps[existingIdx].id
          : `${prefix}-${new Date().getFullYear()}-${String(crypto.randomInt(1000, 10000))}`;

      const savedApp: PartnerApplication = {
        id: generatedId,
        partnerType,
        status: 'PENDING_ADMIN_APPROVAL',
        submittedAt: existingIdx >= 0 ? apps[existingIdx].submittedAt : nowIso,
        updatedAt: nowIso,
        adminRemarks: undefined,
        crecheData: partnerType === 'creche' ? crecheData : undefined,
        corporateData: partnerType === 'corporate' ? corporateData : undefined,
        documents,
        agreement: {
          agreementTitle: String(agreement.agreementTitle || ''),
          agreementVersion: String(agreement.agreementVersion || 'v1.0'),
          effectiveDate: String(agreement.effectiveDate || nowIso.slice(0, 10)),
          signedByName: String(agreement.signedByName).trim(),
          acceptedTerms: true,
          signedAtIso: nowIso,
          clientIp,
          userAgent,
          agreementTextSnapshot: String(agreement.agreementTextSnapshot)
        }
      };

      if (existingIdx >= 0) {
        apps[existingIdx] = savedApp;
      } else {
        apps.unshift(savedApp);
      }

      saveApplications(apps);

      // Automated Emails to Applicant & Admin (properly formatted & HTML-escaped)
      const applicantName =
        partnerType === 'creche' ? crecheData.signatoryName : corporateData.pocName;
      const entityName =
        partnerType === 'creche'
          ? `${crecheData.brandName} (${crecheData.legalEntityName})`
          : `${corporateData.brandName} (${corporateData.companyLegalName})`;
      const signedIst = new Date(nowIso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

      const safeApplicantName = escapeHtml(applicantName);
      const safeApplicantEmail = escapeHtml(applicantEmail);
      const safeEntityName = escapeHtml(entityName);
      const safeAgreementTitle = escapeHtml(savedApp.agreement.agreementTitle);
      const safeSignedBy = escapeHtml(savedApp.agreement.signedByName);
      const safeClientIp = escapeHtml(clientIp);
      const safeSignedIst = escapeHtml(signedIst);

      const applicantHtml = buildVernuntEmailTemplate({
        title: `Application Submitted — ${generatedId}`,
        badgeText: `📋 Reference ID: ${generatedId}`,
        mainContentHtml: `
          <p>Hi <strong>${safeApplicantName}</strong>,</p>
          <p>Thank you for digitally signing the <strong>${safeAgreementTitle}</strong> for <strong>${safeEntityName}</strong>.</p>
          <p>Your onboarding application is now queued with Vernunt Operations for compliance verification and final commercial rate confirmation.</p>
          <div class="details-card">
            <div class="details-row"><span class="details-label">Application ID</span><span class="details-value">${escapeHtml(generatedId)}</span></div>
            <div class="details-row"><span class="details-label">Entity</span><span class="details-value">${safeEntityName}</span></div>
            <div class="details-row"><span class="details-label">Signed By</span><span class="details-value">${safeSignedBy}</span></div>
            <div class="details-row"><span class="details-label">Timestamp</span><span class="details-value">${safeSignedIst} IST</span></div>
            <div class="details-row"><span class="details-label">Status</span><span class="details-value"><span class="status-pill status-pending">Pending Admin Approval</span></span></div>
          </div>
          <p>You can track your live approval status anytime on the Vernunt Partner Portal using your Application ID or registered email.</p>
        `,
        footerNote: 'Vernunt B2B Partner & Corporate Onboarding Notification'
      });

      sendEmailMessage({
        to: applicantEmail,
        subject: `Vernunt Partner Application Received — ${generatedId}`,
        type: 'general',
        triggerSource: 'Partner Application Submitted',
        htmlContent: applicantHtml,
        textContent: `Hi ${applicantName},\n\nYour ${savedApp.agreement.agreementTitle} for ${entityName} has been received.\nApplication ID: ${generatedId}\nSigned By: ${savedApp.agreement.signedByName}\nTimestamp: ${signedIst} IST\nStatus: Pending Admin Approval\n\n- Team Vernunt`
      }).catch(() => {});

      const adminHtml = buildVernuntEmailTemplate({
        title: `New ${partnerType === 'creche' ? 'Crèche Partner' : 'Corporate Client'} Submission`,
        badgeText: `🔔 Action Required · ${generatedId}`,
        mainContentHtml: `
          <p>Hi <strong>Vernunt Admin</strong>,</p>
          <p>A new B2B onboarding application has been digitally signed and submitted for Admin approval.</p>
          <div class="details-card">
            <div class="details-row"><span class="details-label">Application ID</span><span class="details-value">${escapeHtml(generatedId)}</span></div>
            <div class="details-row"><span class="details-label">Partner Type</span><span class="details-value">${partnerType === 'creche' ? 'Crèche / Daycare Center' : 'Corporate Employer / HR'}</span></div>
            <div class="details-row"><span class="details-label">Entity</span><span class="details-value">${safeEntityName}</span></div>
            <div class="details-row"><span class="details-label">Contact</span><span class="details-value">${safeApplicantName} (${safeApplicantEmail})</span></div>
            <div class="details-row"><span class="details-label">Signed At</span><span class="details-value">${safeSignedIst} IST</span></div>
            <div class="details-row"><span class="details-label">Client IP</span><span class="details-value">${safeClientIp}</span></div>
          </div>
          <p>Open <strong>/admin/partners</strong> or the <strong>B2B Partners</strong> tab in the Admin Dashboard to review compliance documents, confirm rates, and click Approve &amp; Onboard.</p>
        `,
        footerNote: 'Automated Vernunt Admin Partner Onboarding Alert'
      });

      sendEmailMessage({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject: `[Action Required] New B2B ${partnerType === 'creche' ? 'Crèche' : 'Corporate'} Onboarding — ${entityName}`,
        type: 'admin_signup_alert',
        triggerSource: 'New B2B Partner Submission',
        htmlContent: adminHtml,
        textContent: `New B2B ${partnerType === 'creche' ? 'Crèche' : 'Corporate'} Onboarding Submission\n\nApplication ID: ${generatedId}\nEntity: ${entityName}\nContact: ${applicantName} (${applicantEmail})\nSigned At: ${signedIst} IST\nClient IP: ${clientIp}\n\nReview in /admin/partners.`
      }).catch(() => {});

      return res.json({ success: true, application: savedApp });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Submission failed' });
    }
  });

  // 4. Public Application Status Lookup on /partner (by Application ID or Email)
  app.get('/api/partner-onboarding/status', (req: Request, res: Response) => {
    try {
      const query = String(req.query?.query || '').trim().toLowerCase();
      if (!query || query.length < 4) {
        return res.status(400).json({ success: false, error: 'Enter a valid Application ID or registered email.' });
      }

      const apps = loadApplications();
      const matched = apps.filter((a) => {
        if (a.id.toLowerCase() === query) return true;
        const email =
          a.partnerType === 'creche'
            ? (a.crecheData?.signatoryEmail || '').toLowerCase()
            : (a.corporateData?.pocEmail || '').toLowerCase();
        return email === query;
      });

      if (matched.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'No partner application found for that Application ID or email address.'
        });
      }

      return res.json({
        success: true,
        applications: matched.map(sanitizeApplicationForPublicLookup)
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Lookup failed' });
    }
  });

  // 5. Public Approved Crèches Feed (auto-hydrates Vernunt Babysitting & Daycare directory)
  app.get('/api/partner-onboarding/approved-daycares', (_req: Request, res: Response) => {
    try {
      const daycares = loadApprovedDaycares();
      return res.json({ success: true, daycares });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load approved partner daycares' });
    }
  });

  // 6. Admin-Only Queue List (Verified Firebase Admin Token Required)
  app.get('/api/admin/partner-onboarding', requireAdmin(), (_req: AuthenticatedRequest, res: Response) => {
    try {
      const apps = loadApplications();
      const summary = {
        total: apps.length,
        pendingCreche: apps.filter((a) => a.partnerType === 'creche' && a.status === 'PENDING_ADMIN_APPROVAL').length,
        pendingCorporate: apps.filter((a) => a.partnerType === 'corporate' && a.status === 'PENDING_ADMIN_APPROVAL').length,
        approvedActive: apps.filter((a) => a.status === 'APPROVED_ACTIVE').length,
        statutory500mHubs: apps.filter(
          (a) =>
            a.partnerType === 'creche' &&
            Number(a.crecheData?.distanceMeters) > 0 &&
            Number(a.crecheData?.distanceMeters) <= 500
        ).length
      };
      return res.json({ success: true, applications: apps, summary });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load partner queue' });
    }
  });

  // 7. Admin-Only Rate Update Before Approval
  app.patch('/api/admin/partner-onboarding/:id/rates', requireAdmin(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = String(req.params.id || '').trim();
      const apps = loadApplications();
      const idx = apps.findIndex((a) => a.id === id);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: 'Application not found.' });
      }

      const appItem = apps[idx];
      const rates = req.body?.rates || {};
      if (appItem.partnerType === 'creche' && appItem.crecheData) {
        appItem.crecheData = {
          ...appItem.crecheData,
          monthlyPayoutRate: rates.monthlyPayoutRate !== undefined ? String(rates.monthlyPayoutRate) : appItem.crecheData.monthlyPayoutRate,
          halfDayRate: rates.halfDayRate !== undefined ? String(rates.halfDayRate) : appItem.crecheData.halfDayRate,
          dropInRate: rates.dropInRate !== undefined ? String(rates.dropInRate) : appItem.crecheData.dropInRate,
          standbyRetainerAmount: rates.standbyRetainerAmount !== undefined ? String(rates.standbyRetainerAmount) : appItem.crecheData.standbyRetainerAmount
        };
      } else if (appItem.partnerType === 'corporate' && appItem.corporateData) {
        appItem.corporateData = {
          ...appItem.corporateData,
          monthlySeatFee: rates.monthlySeatFee !== undefined ? String(rates.monthlySeatFee) : appItem.corporateData.monthlySeatFee,
          saasComplianceRetainer: rates.saasComplianceRetainer !== undefined ? String(rates.saasComplianceRetainer) : appItem.corporateData.saasComplianceRetainer,
          estimatedActiveChildren: rates.estimatedActiveChildren !== undefined ? String(rates.estimatedActiveChildren) : appItem.corporateData.estimatedActiveChildren
        };
      }
      appItem.updatedAt = new Date().toISOString();
      apps[idx] = appItem;
      saveApplications(apps);

      return res.json({ success: true, application: appItem });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to update rates' });
    }
  });

  // 8. Admin-Only One-Click Approve & Onboard
  app.post('/api/admin/partner-onboarding/:id/approve', requireAdmin(), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = String(req.params.id || '').trim();
      const reviewerEmail = req.verifiedUser?.email || 'Admin';
      const finalRates = req.body?.rates || {};
      const remarks = String(req.body?.adminRemarks || '').trim();

      const apps = loadApplications();
      const idx = apps.findIndex((a) => a.id === id);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: 'Application not found.' });
      }

      const target = apps[idx];
      const nowIso = new Date().toISOString();
      target.status = 'APPROVED_ACTIVE';
      target.reviewedAt = nowIso;
      target.reviewedBy = reviewerEmail;
      target.updatedAt = nowIso;
      target.adminRemarks = remarks || undefined;

      let publishedDaycare: any = null;

      if (target.partnerType === 'creche' && target.crecheData) {
        const monthlyRate = Number(finalRates.monthlyPayoutRate ?? target.crecheData.monthlyPayoutRate) || 0;
        const halfDayRate = Number(finalRates.halfDayRate ?? target.crecheData.halfDayRate) || 0;
        const dropInRate = Number(finalRates.dropInRate ?? target.crecheData.dropInRate) || 0;
        const standbyRetainer = Number(finalRates.standbyRetainerAmount ?? target.crecheData.standbyRetainerAmount) || 0;

        target.crecheData = {
          ...target.crecheData,
          monthlyPayoutRate: monthlyRate ? String(monthlyRate) : target.crecheData.monthlyPayoutRate,
          halfDayRate: halfDayRate ? String(halfDayRate) : target.crecheData.halfDayRate,
          dropInRate: dropInRate ? String(dropInRate) : target.crecheData.dropInRate,
          standbyRetainerAmount: standbyRetainer ? String(standbyRetainer) : target.crecheData.standbyRetainerAmount
        };

        const publishedId = target.crecheActivation?.publishedDaycareId || `partner-daycare-${target.id.toLowerCase()}`;
        target.crecheActivation = {
          publishedDaycareId: publishedId,
          statutoryPartnerBadge: 'Verified Vernunt Statutory Partner',
          statutoryPartnerCode: `VRN-STAT-${target.id.slice(-4)}`,
          activatedAt: nowIso,
          confirmedMonthlyPayoutRate: monthlyRate,
          confirmedHalfDayRate: halfDayRate,
          confirmedDropInRate: dropInRate,
          confirmedStandbyRetainer: standbyRetainer
        };

        publishedDaycare = buildDaycareProfileFromCreche(target);
        const existingDaycares = loadApprovedDaycares().filter((d) => d.id !== publishedId);
        saveApprovedDaycares([publishedDaycare, ...existingDaycares]);

        const safeSignatory = escapeHtml(target.crecheData.signatoryName);
        const safeBrand = escapeHtml(target.crecheData.brandName);
        const safeRemarks = escapeHtml(remarks);

        sendEmailMessage({
          to: target.crecheData.signatoryEmail,
          subject: `Approved & Live: ${target.crecheData.brandName} is now a Verified Vernunt Statutory Partner`,
          type: 'kyc_approved',
          triggerSource: 'Partner Crèche Approved',
          htmlContent: buildVernuntEmailTemplate({
            title: 'Welcome to Vernunt Statutory Partner Network',
            badgeText: `✅ Partner Code: ${target.crecheActivation.statutoryPartnerCode}`,
            mainContentHtml: `
              <p>Hi <strong>${safeSignatory}</strong>,</p>
              <p>Congratulations! Your crèche onboarding application (<strong>${escapeHtml(target.id)}</strong>) for <strong>${safeBrand}</strong> has been approved by Vernunt Operations.</p>
              <div class="details-card">
                <div class="details-row"><span class="details-label">Badge Status</span><span class="details-value"><span class="status-pill status-paid">Verified Vernunt Statutory Partner</span></span></div>
                <div class="details-row"><span class="details-label">Monthly Rate</span><span class="details-value">₹${monthlyRate.toLocaleString('en-IN')}/child</span></div>
                <div class="details-row"><span class="details-label">Half-Day / Drop-In</span><span class="details-value">₹${halfDayRate.toLocaleString('en-IN')} / ₹${dropInRate.toLocaleString('en-IN')}</span></div>
              </div>
              <p>Your center is now published live in the Vernunt Babysitting &amp; Daycare Directory, and your Partner Dashboard is unlocked on <strong>/partner</strong> via Status Lookup.</p>
              ${remarks ? `<p><strong>Admin Note:</strong> ${safeRemarks}</p>` : ''}
            `
          }),
          textContent: `Congratulations ${target.crecheData.signatoryName}! ${target.crecheData.brandName} (${target.id}) is approved and live as a Verified Vernunt Statutory Partner. Partner Code: ${target.crecheActivation.statutoryPartnerCode}.`
        }).catch(() => {});
      } else if (target.partnerType === 'corporate' && target.corporateData) {
        const seatFee = Number(finalRates.monthlySeatFee ?? target.corporateData.monthlySeatFee) || 0;
        const saasRetainer = Number(finalRates.saasComplianceRetainer ?? target.corporateData.saasComplianceRetainer) || 0;
        const activeSeats = Number(finalRates.estimatedActiveChildren ?? target.corporateData.estimatedActiveChildren) || 1;
        const totalPool = activeSeats * seatFee + saasRetainer;

        target.corporateData = {
          ...target.corporateData,
          monthlySeatFee: seatFee ? String(seatFee) : target.corporateData.monthlySeatFee,
          saasComplianceRetainer: saasRetainer ? String(saasRetainer) : target.corporateData.saasComplianceRetainer,
          estimatedActiveChildren: String(activeSeats)
        };

        const approvedCreches = apps.filter(
          (a) => a.partnerType === 'creche' && a.status === 'APPROVED_ACTIVE' && a.crecheData
        );
        const matchedCreche =
          approvedCreches.find((c) => Number(c.crecheData?.distanceMeters) <= 500) || approvedCreches[0];

        target.corporateActivation = {
          corporatePortalCode: `VRN-CORP-${target.id.slice(-4)}`,
          complianceCertificateNumber: `VRN-500M-KA-${new Date().getFullYear()}-${String(crypto.randomInt(1000, 10000))}`,
          activatedAt: nowIso,
          activeSeats,
          confirmedMonthlySeatFee: seatFee,
          confirmedSaasRetainer: saasRetainer,
          totalMonthlyCreditPoolInr: totalPool,
          assigned500mHubName: matchedCreche?.crecheData?.brandName || 'Vernunt Statutory Near-Office Crèche Hub (Bengaluru)',
          assigned500mHubAddress: matchedCreche?.crecheData
            ? `${matchedCreche.crecheData.facilityAddress}, Bengaluru - ${matchedCreche.crecheData.pinCode}`
            : `Verified ECCE Hub within 500m of ${target.corporateData.officeAddress}`,
          assigned500mHubDistanceMeters: Number(matchedCreche?.crecheData?.distanceMeters) || 350
        };

        const safePoc = escapeHtml(target.corporateData.pocName);
        const safeCorpLegal = escapeHtml(target.corporateData.companyLegalName);
        const safeHub = escapeHtml(target.corporateActivation.assigned500mHubName);
        const safeRemarks = escapeHtml(remarks);

        sendEmailMessage({
          to: target.corporateData.pocEmail,
          subject: `Corporate Childcare Portal Active & 500m Compliance Certificate Ready — ${target.corporateData.brandName}`,
          type: 'kyc_approved',
          triggerSource: 'Corporate Client Approved',
          htmlContent: buildVernuntEmailTemplate({
            title: 'Your Corporate HR Portal & Statutory Compliance Certificate Are Ready',
            badgeText: `✅ Cert: ${target.corporateActivation.complianceCertificateNumber}`,
            mainContentHtml: `
              <p>Hi <strong>${safePoc}</strong>,</p>
              <p>Welcome to Vernunt Corporate Childcare! Your onboarding application (<strong>${escapeHtml(target.id)}</strong>) for <strong>${safeCorpLegal}</strong> has been approved and activated.</p>
              <div class="details-card">
                <div class="details-row"><span class="details-label">Corporate Portal Code</span><span class="details-value">${escapeHtml(target.corporateActivation.corporatePortalCode)}</span></div>
                <div class="details-row"><span class="details-label">Monthly Credit Pool</span><span class="details-value">${activeSeats} seats · ₹${totalPool.toLocaleString('en-IN')}/mo</span></div>
                <div class="details-row"><span class="details-label">Assigned 500m Hub</span><span class="details-value">${safeHub} (${target.corporateActivation.assigned500mHubDistanceMeters}m)</span></div>
              </div>
              <p>Your 500m Statutory Crèche Compliance Certificate is ready to download as PDF via <strong>/partner</strong> Status Lookup.</p>
              ${remarks ? `<p><strong>Admin Note:</strong> ${safeRemarks}</p>` : ''}
            `
          }),
          textContent: `Welcome ${target.corporateData.pocName}! ${target.corporateData.companyLegalName} (${target.id}) is approved and active. Portal Code: ${target.corporateActivation.corporatePortalCode}. Certificate: ${target.corporateActivation.complianceCertificateNumber}.`
        }).catch(() => {});
      }

      apps[idx] = target;
      saveApplications(apps);

      return res.json({
        success: true,
        application: target,
        publishedDaycare
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Approval failed' });
    }
  });

  // 9. Admin-Only Reject or Request Changes (with Mandatory Remarks)
  app.post('/api/admin/partner-onboarding/:id/reject', requireAdmin(), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = String(req.params.id || '').trim();
      const reviewerEmail = req.verifiedUser?.email || 'Admin';
      const actionType = req.body?.actionType === 'REJECTED' ? 'REJECTED' : 'CHANGES_REQUESTED';
      const remarks = String(req.body?.adminRemarks || '').trim();

      if (!remarks) {
        return res.status(400).json({
          success: false,
          error: 'Please enter Admin remarks explaining the requested changes or rejection reason.'
        });
      }

      const apps = loadApplications();
      const idx = apps.findIndex((a) => a.id === id);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: 'Application not found.' });
      }

      const target = apps[idx];
      const nowIso = new Date().toISOString();
      target.status = actionType;
      target.reviewedAt = nowIso;
      target.reviewedBy = reviewerEmail;
      target.updatedAt = nowIso;
      target.adminRemarks = remarks;

      apps[idx] = target;
      saveApplications(apps);

      const applicantEmail =
        target.partnerType === 'creche'
          ? target.crecheData?.signatoryEmail || ''
          : target.corporateData?.pocEmail || '';
      const applicantName =
        target.partnerType === 'creche'
          ? target.crecheData?.signatoryName || 'Partner'
          : target.corporateData?.pocName || 'Partner';
      const entityName =
        target.partnerType === 'creche'
          ? target.crecheData?.brandName || target.id
          : target.corporateData?.brandName || target.id;

      if (applicantEmail) {
        const safeApplicant = escapeHtml(applicantName);
        const safeEntity = escapeHtml(entityName);
        const safeRemarks = escapeHtml(remarks);

        sendEmailMessage({
          to: applicantEmail,
          subject:
            actionType === 'CHANGES_REQUESTED'
              ? `Action Required: Updates Requested for Vernunt Partner Application ${target.id}`
              : `Update on Vernunt Partner Application ${target.id}`,
          type: 'kyc_rejected',
          triggerSource:
            actionType === 'CHANGES_REQUESTED'
              ? 'Partner Changes Requested'
              : 'Partner Application Rejected',
          htmlContent: buildVernuntEmailTemplate({
            title:
              actionType === 'CHANGES_REQUESTED'
                ? 'Changes Requested on Your Onboarding Application'
                : 'Partner Application Not Approved',
            badgeText: `📋 Application ID: ${target.id}`,
            mainContentHtml: `
              <p>Hi <strong>${safeApplicant}</strong>,</p>
              <p>Vernunt Operations has reviewed your B2B partner onboarding submission for <strong>${safeEntity}</strong>.</p>
              <div class="details-card">
                <div class="details-row"><span class="details-label">Admin Remarks</span><span class="details-value">${safeRemarks}</span></div>
              </div>
              ${
                actionType === 'CHANGES_REQUESTED'
                  ? `<p>Please open <strong>/partner</strong>, click <strong>Track Application Status</strong> with your Application ID (<strong>${escapeHtml(target.id)}</strong>), update the requested details, and re-submit for quick approval.</p>`
                  : `<p>If you believe this decision needs reconsideration, please reply with updated compliance documentation.</p>`
              }
            `
          }),
          textContent: `Hi ${applicantName},\n\nVernunt Operations reviewed application ${target.id} (${entityName}).\nAdmin Remarks: ${remarks}\n\n- Team Vernunt`
        }).catch(() => {});
      }

      return res.json({ success: true, application: target });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Status update failed' });
    }
  });
}
