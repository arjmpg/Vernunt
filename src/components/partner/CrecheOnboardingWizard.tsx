import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import {
  CrecheOnboardingPayload,
  PartnerApplication,
  PartnerDocumentRef,
  isValidEmail,
  isValidGstin,
  isValidIfsc,
  isValidPan,
  isValidPhone,
  isValidPinCode,
} from '../../types/partnerOnboarding.ts';
import {
  downloadAgreementPdf,
  generateCrecheMasterAgreementText,
} from '../../utils/partnerAgreements.ts';
import PartnerDocumentUploader from './PartnerDocumentUploader.tsx';

interface CrecheOnboardingWizardProps {
  initialApplication?: PartnerApplication | null;
  onBackToSelection: () => void;
  onSubmitted: (application: PartnerApplication) => void;
}

const DEFAULT_CRECHE_DATA: CrecheOnboardingPayload = {
  legalEntityName: '',
  brandName: '',
  signatoryName: '',
  signatoryDesignation: '',
  signatoryEmail: '',
  signatoryMobile: '',
  mobileOtpVerified: false,
  facilityAddress: '',
  pinCode: '',
  operatingHours: '',
  ageGroupAccepted: '',
  nearestTechParks: '',
  distanceMeters: '',
  standbyOption: 'OPTION_A_ZERO_RETAINER',
  standbyRetainerAmount: '',
  monthlyPayoutRate: '',
  halfDayRate: '',
  dropInRate: '',
  gstRegistered: true,
  gstin: '',
  panNumber: '',
  bankAccountHolderName: '',
  bankNameAndBranch: '',
  bankAccountNumber: '',
  ifscCode: '',
};

const STEPS = [
  { id: 1, title: 'Center & Compliance' },
  { id: 2, title: 'Commercials, Tax & Bank' },
  { id: 3, title: 'Required Documents' },
  { id: 4, title: 'Agreement & Signature' },
];

export default function CrecheOnboardingWizard({
  initialApplication,
  onBackToSelection,
  onSubmitted,
}: CrecheOnboardingWizardProps) {
  const [step, setStep] = useState<number>(1);
  const [form, setForm] = useState<CrecheOnboardingPayload>(() =>
    initialApplication?.crecheData
      ? { ...DEFAULT_CRECHE_DATA, ...initialApplication.crecheData }
      : { ...DEFAULT_CRECHE_DATA }
  );
  const [documents, setDocuments] = useState<Record<string, PartnerDocumentRef>>(
    () => ({ ...(initialApplication?.documents || {}) })
  );
  const [stepError, setStepError] = useState<string | null>(null);

  // OTP state
  const [otpCode, setOtpCode] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<string | null>(null);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Step 4 Signature state
  const [digitalSignatureName, setDigitalSignatureName] = useState(
    initialApplication?.agreement?.signedByName || ''
  );
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hpWebsite, setHpWebsite] = useState('');
  const formOpenedAt = useMemo(() => Date.now(), []);

  const effectiveDate = useMemo(() => new Date().toISOString(), []);

  const distNum = Number(form.distanceMeters);
  const isWithin500m = Number.isFinite(distNum) && distNum > 0 && distNum <= 500;

  const agreementText = useMemo(
    () => generateCrecheMasterAgreementText(form, effectiveDate),
    [form, effectiveDate]
  );

  const updateField = <K extends keyof CrecheOnboardingPayload>(
    key: K,
    value: CrecheOnboardingPayload[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'signatoryMobile' ? { mobileOtpVerified: false } : {}),
    }));
    setStepError(null);
  };

  const handleSendOtp = async () => {
    setOtpError(null);
    setOtpSentInfo(null);
    if (!isValidPhone(form.signatoryMobile)) {
      setOtpError('Enter a valid 10-digit Indian mobile number before requesting OTP.');
      return;
    }
    setOtpSending(true);
    try {
      const res = await fetch('/api/partner-onboarding/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: form.signatoryMobile,
          email: form.signatoryEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not dispatch OTP.');
      }
      setOtpSentInfo(
        data.demoOtp
          ? `Verification code sent (Dev verification code: ${data.demoOtp}).`
          : 'Verification code dispatched to your signatory contact.'
      );
    } catch (err: any) {
      setOtpError(err?.message || 'Failed to send OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError(null);
    if (!otpCode.trim() || otpCode.trim().length < 6) {
      setOtpError('Enter the 6-digit OTP verification code.');
      return;
    }
    setOtpVerifying(true);
    try {
      const res = await fetch('/api/partner-onboarding/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: form.signatoryMobile,
          otp: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Invalid OTP code.');
      }
      setForm((prev) => ({ ...prev, mobileOtpVerified: true }));
      setOtpSentInfo('Mobile number verified.');
    } catch (err: any) {
      setOtpError(err?.message || 'OTP verification failed.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const validateStep = (targetStep: number): string | null => {
    if (targetStep === 1) {
      if (!form.legalEntityName.trim()) return 'Legal Entity Name is required.';
      if (!form.brandName.trim()) return 'Brand Name of Crèche is required.';
      if (!form.signatoryName.trim()) return 'Authorized Signatory Name is required.';
      if (!form.signatoryDesignation.trim()) return 'Authorized Signatory Designation is required.';
      if (!isValidEmail(form.signatoryEmail)) return 'Enter a valid Signatory Email address.';
      if (!isValidPhone(form.signatoryMobile)) return 'Enter a valid 10-digit Signatory Mobile Number.';
      if (!form.mobileOtpVerified) return 'Please complete Mobile OTP Verification for the Authorized Signatory.';
      if (!form.facilityAddress.trim()) return 'Full Facility Address in Bengaluru is required.';
      if (!isValidPinCode(form.pinCode)) return 'Enter a valid 6-digit Bengaluru Pin Code.';
      if (!form.operatingHours.trim()) return 'Operating Hours are required (e.g. 8:30 AM – 6:30 PM, Mon–Fri).';
      if (!form.ageGroupAccepted.trim()) return 'Age Group Accepted is required (e.g. 6 months – 6 years).';
      if (!form.nearestTechParks.trim()) return 'Nearest Corporate Tech Park(s) are required.';
      if (!form.distanceMeters || !Number.isFinite(Number(form.distanceMeters)) || Number(form.distanceMeters) <= 0) {
        return 'Enter a valid positive distance in meters to the nearest tech park.';
      }
      if (
        form.standbyOption === 'OPTION_B_NOMINAL_RETAINER' &&
        form.standbyRetainerAmount.trim() !== '' &&
        (!Number.isFinite(Number(form.standbyRetainerAmount)) || Number(form.standbyRetainerAmount) < 0)
      ) {
        return 'Nominal Standby Retainer must be a valid INR figure (or left blank for Admin confirmation).';
      }
    }

    if (targetStep === 2) {
      for (const [label, raw] of [
        ['Monthly Payout Rate', form.monthlyPayoutRate],
        ['Half-Day Rate', form.halfDayRate],
        ['Drop-In Rate', form.dropInRate],
      ] as const) {
        if (raw.trim() !== '' && (!Number.isFinite(Number(raw)) || Number(raw) <= 0)) {
          return `${label} must be a positive INR amount (or left blank for Admin entry).`;
        }
      }
      if (!isValidPan(form.panNumber)) {
        return 'Enter a valid 10-character Entity PAN (e.g. ABCDE1234F).';
      }
      if (form.gstRegistered && !isValidGstin(form.gstin)) {
        return 'Enter a valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5) or switch GST Status to Unregistered.';
      }
      if (!form.bankAccountHolderName.trim()) return 'Bank Account Holder Name is required.';
      if (!form.bankNameAndBranch.trim()) return 'Bank Name & Branch is required.';
      if (!form.bankAccountNumber.trim() || form.bankAccountNumber.trim().length < 6) {
        return 'Enter a valid Bank Account Number.';
      }
      if (!isValidIfsc(form.ifscCode)) return 'Enter a valid 11-character IFSC Code (e.g. HDFC0001234).';
    }

    if (targetStep === 3) {
      const requiredKeys = [
        ['ecce_registration', 'Municipal / ECCE / Women & Child Development Registration Certificate'],
        ['pan_gst_certificate', 'PAN Card & GST Certificate'],
        ['cancelled_cheque', 'Cancelled Cheque / Bank Proof'],
        ['police_cctv_declaration', 'Staff Police Verification & CCTV Safety Declaration'],
      ] as const;
      for (const [k, label] of requiredKeys) {
        if (!documents[k]?.url) {
          return `Please upload required document: ${label}.`;
        }
      }
    }

    if (targetStep === 4) {
      if (!digitalSignatureName.trim() || digitalSignatureName.trim().length < 3) {
        return 'Enter your Full Name as a binding Digital Signature.';
      }
      if (!acceptedTerms) {
        return 'You must check the acceptance box confirming you have read and accept the Master Partner Crèche Agreement.';
      }
    }

    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    setStep((s) => Math.min(4, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDocChange = (docKey: string, docRef: PartnerDocumentRef | undefined) => {
    setDocuments((prev) => {
      const next = { ...prev };
      if (!docRef) delete next[docKey];
      else next[docKey] = docRef;
      return next;
    });
    setStepError(null);
  };

  const handleDownloadDraft = () => {
    const slug = (form.brandName || form.legalEntityName || 'Creche').replace(/[^a-zA-Z0-9]+/g, '-');
    downloadAgreementPdf(
      'Master Partner Crèche & Daycare Service Agreement (Draft)',
      agreementText,
      `Vernunt-Creche-Master-Agreement-Draft-${slug}.pdf`,
      {
        applicationId: initialApplication?.id || 'DRAFT',
        signedBy: digitalSignatureName.trim() || 'Draft Preview',
        statusLabel: 'Draft Preview',
      }
    );
  };

  const handleSubmit = async () => {
    const err = validateStep(4);
    if (err) {
      setStepError(err);
      return;
    }
    setSubmitting(true);
    setStepError(null);
    try {
      const signedAtIso = new Date().toISOString();
      const signedAgreementText = generateCrecheMasterAgreementText(
        form,
        effectiveDate,
        digitalSignatureName.trim(),
        signedAtIso
      );

      const response = await fetch('/api/partner-onboarding/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          _hp_website: hpWebsite,
          _formOpenedAt: formOpenedAt,
          existingApplicationId: initialApplication?.id,
          partnerType: 'creche',
          crecheData: {
            ...form,
            gstin: form.gstRegistered ? form.gstin.trim().toUpperCase() : '',
            panNumber: form.panNumber.trim().toUpperCase(),
            ifscCode: form.ifscCode.trim().toUpperCase(),
          },
          documents,
          agreement: {
            agreementTitle: 'Master Partner Crèche & Daycare Service Agreement',
            agreementVersion: 'v1.0',
            effectiveDate: effectiveDate.slice(0, 10),
            signedByName: digitalSignatureName.trim(),
            acceptedTerms: true,
            slaAccepted: true,
            slaAcceptedAt: signedAtIso,
            slaVersion: '2026-v2.1',
            agreementTextSnapshot: signedAgreementText,
          },
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success || !payload?.application) {
        throw new Error(payload?.error || 'Could not submit application.');
      }
      onSubmitted(payload.application as PartnerApplication);
    } catch (e: any) {
      setStepError(e?.message || 'Submission failed. Please review your entries and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Hidden anti-spam honeypot field (invisible to human users) */}
      <input
        type="text"
        name="_hp_website"
        value={hpWebsite}
        onChange={(e) => setHpWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="sr-only pointer-events-none"
      />
      {/* Header & Stepper */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToSelection}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Onboarding Selection</span>
          </button>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {initialApplication ? 'Edit & Resubmit Crèche Application' : 'Partner Crèche / Daycare Onboarding'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Bengaluru Statutory Hub &amp; Verified Daycare Network Enrollment
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500">
          Step {step} of 4
        </div>
      </div>

      {/* Resubmission Admin Remarks Notice */}
      {initialApplication?.adminRemarks && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-950">
          <div className="font-semibold text-amber-900 mb-1">Admin Requested Changes</div>
          <p className="text-xs leading-relaxed text-amber-900">{initialApplication.adminRemarks}</p>
        </div>
      )}

      {/* Horizontal Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const isActive = step === s.id;
            const isComplete = step > s.id;
            return (
              <div
                key={s.id}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                  isActive
                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                    : isComplete
                    ? 'bg-emerald-50/70 text-emerald-800 border border-emerald-200/70'
                    : 'bg-slate-50 text-slate-500 border border-transparent'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono shrink-0 ${
                    isActive
                      ? 'bg-blue-700 text-white'
                      : isComplete
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isComplete ? '✓' : s.id}
                </span>
                <span className="truncate">{s.title}</span>
              </div>
            );
          })}
        </div>
      </div>

      {stepError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-2.5 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{stepError}</span>
        </div>
      )}

      {/* STEP 1: Center & Compliance Details */}
      {step === 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Step 1: Center &amp; Compliance Details</h2>
            <p className="text-xs text-slate-500 mt-1">
              Provide registered entity identity, authorized signatory contact, Bengaluru facility location, and tech park proximity.
            </p>
          </div>

          {/* Entity Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Legal Entity Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.legalEntityName}
                onChange={(e) => updateField('legalEntityName', e.target.value)}
                placeholder="e.g. Little Horizon Early Learning Pvt. Ltd."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Brand Name of Crèche <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.brandName}
                onChange={(e) => updateField('brandName', e.target.value)}
                placeholder="e.g. Little Horizon Crèche & Daycare"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          {/* Signatory + OTP Verification */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Authorized Signatory &amp; Mobile Verification
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Authorized Signatory Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.signatoryName}
                  onChange={(e) => updateField('signatoryName', e.target.value)}
                  placeholder="Full legal name of Director / Owner"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Designation <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.signatoryDesignation}
                  onChange={(e) => updateField('signatoryDesignation', e.target.value)}
                  placeholder="e.g. Founder & Center Director"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Work / Official Email <span className="text-rose-600">*</span>
                </label>
                <input
                  type="email"
                  value={form.signatoryEmail}
                  onChange={(e) => updateField('signatoryEmail', e.target.value)}
                  placeholder="director@yourcreche.in"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number (OTP Required) <span className="text-rose-600">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={form.signatoryMobile}
                    onChange={(e) => updateField('signatoryMobile', e.target.value)}
                    placeholder="10-digit mobile number"
                    className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    disabled={otpSending}
                    onClick={handleSendOtp}
                    className="px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 shrink-0 cursor-pointer flex items-center gap-1.5"
                  >
                    {otpSending && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{otpSending ? 'Sending OTP...' : form.mobileOtpVerified ? 'Re-send OTP' : 'Send OTP'}</span>
                  </button>
                </div>
                {otpSending && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center gap-2 animate-pulse"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
                    <span>Sending OTP to {form.signatoryMobile}... Please wait a few seconds.</span>
                  </div>
                )}
              </div>
            </div>

            {/* OTP Verification Strip */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {form.mobileOtpVerified ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Signatory mobile number verified via OTP.</span>
                </div>
              ) : (
                <>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div className="font-semibold text-slate-800">Enter 6-Digit Signatory OTP</div>
                    {otpSentInfo && <div className="text-blue-700 font-medium">{otpSentInfo}</div>}
                    {otpError && <div className="text-rose-700 font-medium">{otpError}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit OTP"
                      className="w-32 px-3 py-2 text-sm font-mono tracking-widest bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      disabled={otpVerifying}
                      onClick={handleVerifyOtp}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      {otpVerifying ? 'Checking...' : 'Verify OTP'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Bengaluru Facility & Proximity */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Bengaluru Facility &amp; 500m Tech Park Proximity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Facility Address in Bengaluru <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.facilityAddress}
                  onChange={(e) => updateField('facilityAddress', e.target.value)}
                  placeholder="Building, Street, Area (e.g. Outer Ring Road, Bellandur, Bengaluru)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pin Code <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={form.pinCode}
                  onChange={(e) => updateField('pinCode', e.target.value.replace(/\D/g, ''))}
                  placeholder="560103"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Operating Hours <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.operatingHours}
                  onChange={(e) => updateField('operatingHours', e.target.value)}
                  placeholder="e.g. 8:30 AM – 6:30 PM (Mon – Fri)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Age Group Accepted <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.ageGroupAccepted}
                  onChange={(e) => updateField('ageGroupAccepted', e.target.value)}
                  placeholder="e.g. 6 months – 6 years"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nearest Corporate Tech Park(s) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.nearestTechParks}
                  onChange={(e) => updateField('nearestTechParks', e.target.value)}
                  placeholder="e.g. RMZ Ecospace, Embassy TechVillage, Prestige Tech Park"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Distance (in meters) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.distanceMeters}
                  onChange={(e) => updateField('distanceMeters', e.target.value)}
                  placeholder="e.g. 350"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            {form.distanceMeters && Number.isFinite(distNum) && distNum > 0 && (
              <div
                className={`rounded-lg px-4 py-3 border text-xs flex items-start gap-2.5 ${
                  isWithin500m
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <MapPin className={`w-4 h-4 shrink-0 mt-0.5 ${isWithin500m ? 'text-emerald-600' : 'text-slate-500'}`} />
                <div>
                  {isWithin500m ? (
                    <>
                      <span className="font-bold">500m Statutory Compliance Qualified ({distNum}m):</span>{' '}
                      Your facility meets Karnataka Maternity Benefit Rules proximity criteria and qualifies for designation as a Near-Office Statutory Crèche Hub.
                    </>
                  ) : (
                    <>
                      <span className="font-semibold">Bengaluru Portability Network Hub ({distNum}m):</span>{' '}
                      Facilities beyond 500m participate in Vernunt&apos;s Bengaluru Residential Portability Network for corporate employees redeeming credits near home.
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Standby Option Selection */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Corporate Standby Allocation Model <span className="text-rose-600">*</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => updateField('standbyOption', 'OPTION_A_ZERO_RETAINER')}
                className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                  form.standbyOption === 'OPTION_A_ZERO_RETAINER'
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">Option A: Zero-Retainer Priority Model</div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  No fixed monthly standby retainer; priority corporate enrollment with payouts earned on active child enrollments, half-day, and drop-in care.
                </p>
              </button>
              <button
                type="button"
                onClick={() => updateField('standbyOption', 'OPTION_B_NOMINAL_RETAINER')}
                className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                  form.standbyOption === 'OPTION_B_NOMINAL_RETAINER'
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">Option B: Nominal Standby Retainer</div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Dedicated corporate standby capacity against a mutually agreed nominal monthly retainer (confirmed by Vernunt Admin).
                </p>
              </button>
            </div>

            {form.standbyOption === 'OPTION_B_NOMINAL_RETAINER' && (
              <div className="max-w-sm pt-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Proposed Monthly Standby Retainer (₹) — Optional / Blank for Admin Entry
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.standbyRetainerAmount}
                  onChange={(e) => updateField('standbyRetainerAmount', e.target.value)}
                  placeholder="Enter proposed monthly retainer (₹)"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: Commercials, Tax & Bank Details */}
      {step === 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Step 2: Commercials, Tax &amp; Bank Details</h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your proposed commercial rates (or leave blank for Vernunt Admin confirmation prior to activation) along with mandatory PAN/GST and payout bank details.
            </p>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Agreed Payout Rate Card (12-Month Fixed Lock-In)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Monthly Payout Rate / Child (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.monthlyPayoutRate}
                  onChange={(e) => updateField('monthlyPayoutRate', e.target.value)}
                  placeholder="Enter rate in ₹"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Half-Day Rate (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.halfDayRate}
                  onChange={(e) => updateField('halfDayRate', e.target.value)}
                  placeholder="Enter rate in ₹"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Drop-In Rate (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.dropInRate}
                  onChange={(e) => updateField('dropInRate', e.target.value)}
                  placeholder="Enter rate in ₹"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              All rate fields start blank by design. Any blank field will appear as &ldquo;To be confirmed by Admin&rdquo; in Schedule A and can be finalized by Vernunt Admin during approval.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              GST &amp; Entity Tax Registration
            </h3>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => updateField('gstRegistered', true)}
                className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  form.gstRegistered
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                GST Registered
              </button>
              <button
                type="button"
                onClick={() => {
                  updateField('gstRegistered', false);
                  updateField('gstin', '');
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  !form.gstRegistered
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                GST Unregistered
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {form.gstRegistered && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    GSTIN (15 Characters) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={form.gstin}
                    onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
                    placeholder="29ABCDE1234F1Z5"
                    className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mandatory Entity PAN (10 Characters) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={form.panNumber}
                  onChange={(e) => updateField('panNumber', e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              NEFT / IMPS Settlement Bank Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bank Account Holder Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.bankAccountHolderName}
                  onChange={(e) => updateField('bankAccountHolderName', e.target.value)}
                  placeholder="Legal entity or proprietor account title"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bank Name &amp; Branch <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.bankNameAndBranch}
                  onChange={(e) => updateField('bankNameAndBranch', e.target.value)}
                  placeholder="e.g. HDFC Bank, Bellandur Branch, Bengaluru"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bank Account Number <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.bankAccountNumber}
                  onChange={(e) => updateField('bankAccountNumber', e.target.value.replace(/\s/g, ''))}
                  placeholder="Account number"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  IFSC Code (11 Characters) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={form.ifscCode}
                  onChange={(e) => updateField('ifscCode', e.target.value.toUpperCase())}
                  placeholder="HDFC0001234"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Required Document Uploads */}
      {step === 3 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Step 3: Required Compliance Document Uploads</h2>
            <p className="text-xs text-slate-500 mt-1">
              Upload clear scans or PDFs (max 5 MB per file). All four documents are required before generating your Master Partner Agreement.
            </p>
          </div>

          <div className="space-y-3.5">
            <PartnerDocumentUploader
              docKey="ecce_registration"
              label="1. Municipal / ECCE / Women & Child Development Registration Certificate"
              helperText="Valid BBMP trade / ECCE / Karnataka WCD Crèche or Early Childhood Registration proof."
              value={documents.ecce_registration}
              onChange={handleDocChange}
            />
            <PartnerDocumentUploader
              docKey="pan_gst_certificate"
              label="2. PAN Card & GST Certificate (if applicable)"
              helperText="Entity PAN card copy (or combined PDF with GST Registration Certificate if GST registered)."
              value={documents.pan_gst_certificate}
              onChange={handleDocChange}
            />
            <PartnerDocumentUploader
              docKey="cancelled_cheque"
              label="3. Cancelled Cheque / Bank Proof"
              helperText="Cancelled cheque leaf or signed bank letterhead matching your Schedule A bank details."
              value={documents.cancelled_cheque}
              onChange={handleDocChange}
            />
            <PartnerDocumentUploader
              docKey="police_cctv_declaration"
              label="4. Staff Police Verification & CCTV Safety Declaration"
              helperText="Signed declaration confirming 100% staff police verification and continuous CCTV surveillance."
              value={documents.police_cctv_declaration}
              onChange={handleDocChange}
            />
          </div>
        </div>
      )}

      {/* STEP 4: Auto-Generated Agreement & Digital Acceptance */}
      {step === 4 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Step 4: Master Partner Crèche &amp; Daycare Service Agreement
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Dynamically populated from your submitted entity, compliance, tax, and Schedule A bank details.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-blue-700" />
              <span>Download Draft PDF</span>
            </button>
          </div>

          {/* Scrollable Legal Document Container */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 max-h-[420px] overflow-y-auto">
            <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-slate-800">
              {agreementText}
            </pre>
          </div>

          {/* Digital Signature & Acceptance */}
          <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FileCheck2 className="w-4 h-4 text-blue-700" />
              <span>Digital Signature &amp; Legally Binding Acceptance</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Authorized Signatory Full Name (Digital Signature) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={digitalSignatureName}
                  onChange={(e) => {
                    setDigitalSignatureName(e.target.value);
                    setStepError(null);
                  }}
                  placeholder={form.signatoryName || 'Type your full legal name'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div className="text-xs text-slate-600 flex flex-col justify-end pb-1">
                <span>Execution audit metadata (UTC/IST timestamp, session IP, and signed snapshot) is automatically recorded upon submission.</span>
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  setStepError(null);
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="text-xs font-medium text-slate-800 leading-relaxed">
                I have read and accept the Master Partner Crèche &amp; Daycare Service Agreement and Vernunt Service Level Agreement (SLA) Compliance, including the 500m Statutory Hub terms, 12-Month Fixed Rate Lock-In, Child Safety &amp; CCTV obligations, 24-Month Non-Circumvention clause, and Schedule A. <span className="text-rose-600 font-bold">*</span>
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => {
            setStepError(null);
            if (step === 1) onBackToSelection();
            else setStep((s) => s - 1);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{step === 1 ? 'Cancel' : 'Previous Step'}</span>
        </button>

        {step < 4 ? (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition cursor-pointer"
          >
            <span>Continue to {STEPS[step].title}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Submitting for Admin Approval...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Accept Agreement &amp; Submit for Admin Approval</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
