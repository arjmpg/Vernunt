export type PartnerType = 'creche' | 'corporate';

export type PartnerApplicationStatus =
  | 'PENDING_ADMIN_APPROVAL'
  | 'CHANGES_REQUESTED'
  | 'APPROVED_ACTIVE'
  | 'REJECTED';

export type CrecheStandbyOption =
  | 'OPTION_A_ZERO_RETAINER'
  | 'OPTION_B_NOMINAL_RETAINER';

export interface PartnerDocumentRef {
  docKey: string;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

export interface CrecheOnboardingPayload {
  // Step 1: Center & Compliance Details
  legalEntityName: string;
  brandName: string;
  signatoryName: string;
  signatoryDesignation: string;
  signatoryEmail: string;
  signatoryMobile: string;
  mobileOtpVerified: boolean;
  facilityAddress: string;
  pinCode: string;
  operatingHours: string;
  ageGroupAccepted: string;
  nearestTechParks: string;
  distanceMeters: string; // Numeric string so field starts blank
  standbyOption: CrecheStandbyOption;
  standbyRetainerAmount: string; // Blank for applicant/Admin entry when Option B selected

  // Step 2: Commercials, Tax & Bank Details (rates start blank)
  monthlyPayoutRate: string;
  halfDayRate: string;
  dropInRate: string;
  gstRegistered: boolean;
  gstin: string;
  panNumber: string;
  bankAccountHolderName: string;
  bankNameAndBranch: string;
  bankAccountNumber: string;
  ifscCode: string;
}

export interface CorporateOnboardingPayload {
  // Step 1: Company & Office Details
  companyLegalName: string;
  brandName: string;
  officeAddress: string;
  officePinCode: string;
  totalEmployeeHeadcount: string; // Blank numeric string; >= 50 flags statutory mandate
  pocName: string;
  pocDesignation: string;
  pocEmail: string;
  pocPhone: string;
  estimatedActiveChildren: string; // Monthly credit seats required

  // Step 2: Billing & Tax Details (rates start blank)
  gstin: string;
  panNumber: string;
  billingAddress: string;
  planName: string;
  monthlySeatFee: string; // Blank for applicant/Admin entry
  saasComplianceRetainer: string; // Blank for applicant/Admin entry
}

export interface AgreementExecutionRecord {
  agreementTitle: string;
  agreementVersion: string;
  effectiveDate: string;
  signedByName: string;
  acceptedTerms: boolean;
  signedAtIso: string;
  clientIp?: string;
  userAgent?: string;
  agreementTextSnapshot: string;
}

export interface CrecheActivationRecord {
  publishedDaycareId: string;
  statutoryPartnerBadge: string;
  statutoryPartnerCode: string;
  activatedAt: string;
  confirmedMonthlyPayoutRate: number;
  confirmedHalfDayRate: number;
  confirmedDropInRate: number;
  confirmedStandbyRetainer: number;
}

export interface CorporateActivationRecord {
  corporatePortalCode: string;
  complianceCertificateNumber: string;
  activatedAt: string;
  activeSeats: number;
  confirmedMonthlySeatFee: number;
  confirmedSaasRetainer: number;
  totalMonthlyCreditPoolInr: number;
  assigned500mHubName: string;
  assigned500mHubAddress: string;
  assigned500mHubDistanceMeters: number;
}

export interface PartnerApplication {
  id: string;
  partnerType: PartnerType;
  status: PartnerApplicationStatus;
  submittedAt: string;
  updatedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminRemarks?: string;
  crecheData?: CrecheOnboardingPayload;
  corporateData?: CorporateOnboardingPayload;
  documents: Record<string, PartnerDocumentRef>;
  agreement: AgreementExecutionRecord;
  crecheActivation?: CrecheActivationRecord;
  corporateActivation?: CorporateActivationRecord;
}

// =========================================================================
// INDIAN STATUTORY & BANKING VALIDATION UTILITIES
// =========================================================================
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_REGEX = /^[+]?[0-9\s-]{10,15}$/;

export function isValidGstin(val: string): boolean {
  return GSTIN_REGEX.test((val || '').trim().toUpperCase());
}

export function isValidPan(val: string): boolean {
  return PAN_REGEX.test((val || '').trim().toUpperCase());
}

export function isValidIfsc(val: string): boolean {
  return IFSC_REGEX.test((val || '').trim().toUpperCase());
}

export function isValidPinCode(val: string): boolean {
  return PINCODE_REGEX.test((val || '').trim());
}

export function isValidEmail(val: string): boolean {
  return EMAIL_REGEX.test((val || '').trim());
}

export function isValidPhone(val: string): boolean {
  const digits = (val || '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function formatInrOrPending(val: string | number | undefined | null): string {
  if (val === undefined || val === null || String(val).trim() === '') {
    return 'To be finalized by Admin';
  }
  const num = Number(val);
  if (!Number.isFinite(num)) return 'To be finalized by Admin';
  return `₹${num.toLocaleString('en-IN')}`;
}
