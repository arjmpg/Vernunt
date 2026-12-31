import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Download,
  FileCheck2,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  CorporateOnboardingPayload,
  PartnerApplication,
  PartnerDocumentRef,
  isValidEmail,
  isValidGstin,
  isValidPan,
  isValidPhone,
  isValidPinCode,
} from '../../types/partnerOnboarding.ts';
import {
  downloadAgreementPdf,
  generateCorporateMsaText,
} from '../../utils/partnerAgreements.ts';
import PartnerDocumentUploader from './PartnerDocumentUploader.tsx';

interface CorporateOnboardingWizardProps {
  initialApplication?: PartnerApplication | null;
  onBackToSelection: () => void;
  onSubmitted: (application: PartnerApplication) => void;
}

const DEFAULT_CORPORATE_DATA: CorporateOnboardingPayload = {
  companyLegalName: '',
  brandName: '',
  officeAddress: '',
  officePinCode: '',
  totalEmployeeHeadcount: '',
  pocName: '',
  pocDesignation: '',
  pocEmail: '',
  pocPhone: '',
  estimatedActiveChildren: '',
  gstin: '',
  panNumber: '',
  billingAddress: '',
  planName: 'Statutory 500m Near-Office Hub + Bengaluru Network Portability',
  monthlySeatFee: '',
  saasComplianceRetainer: '',
};

const STEPS = [
  { id: 1, title: 'Company & Office' },
  { id: 2, title: 'Billing, Tax & Plan' },
  { id: 3, title: 'Corporate Documents' },
  { id: 4, title: 'MSA & Acceptance' },
];

export default function CorporateOnboardingWizard({
  initialApplication,
  onBackToSelection,
  onSubmitted,
}: CorporateOnboardingWizardProps) {
  const [step, setStep] = useState<number>(1);
  const [form, setForm] = useState<CorporateOnboardingPayload>(() =>
    initialApplication?.corporateData
      ? { ...DEFAULT_CORPORATE_DATA, ...initialApplication.corporateData }
      : { ...DEFAULT_CORPORATE_DATA }
  );
  const [documents, setDocuments] = useState<Record<string, PartnerDocumentRef>>(
    () => ({ ...(initialApplication?.documents || {}) })
  );
  const [sameAsOfficeAddress, setSameAsOfficeAddress] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 4 signature
  const [digitalSignatureName, setDigitalSignatureName] = useState(
    initialApplication?.agreement?.signedByName || ''
  );
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hpWebsite, setHpWebsite] = useState('');
  const formOpenedAt = useMemo(() => Date.now(), []);

  const effectiveDate = useMemo(() => new Date().toISOString(), []);

  const headcountNum = Number(form.totalEmployeeHeadcount);
  const isStatutoryMandated = Number.isFinite(headcountNum) && headcountNum >= 50;

  const msaText = useMemo(
    () => generateCorporateMsaText(form, effectiveDate),
    [form, effectiveDate]
  );

  const updateField = <K extends keyof CorporateOnboardingPayload>(
    key: K,
    value: CorporateOnboardingPayload[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'officeAddress' && sameAsOfficeAddress ? { billingAddress: String(value) } : {}),
    }));
    setStepError(null);
  };

  const handleToggleSameAddress = (checked: boolean) => {
    setSameAsOfficeAddress(checked);
    if (checked) {
      const fullOffice = form.officePinCode
        ? `${form.officeAddress.trim()}, Bengaluru - ${form.officePinCode.trim()}`
        : form.officeAddress.trim();
      setForm((prev) => ({ ...prev, billingAddress: fullOffice }));
    }
  };

  const validateStep = (targetStep: number): string | null => {
    if (targetStep === 1) {
      if (!form.companyLegalName.trim()) return 'Company Legal Name is required.';
      if (!form.brandName.trim()) return 'Company Brand Name is required.';
      if (!form.officeAddress.trim()) return 'Primary Office Address in Bengaluru is required.';
      if (form.officePinCode.trim() && !isValidPinCode(form.officePinCode)) {
        return 'Enter a valid 6-digit Bengaluru Pin Code.';
      }
      if (!form.totalEmployeeHeadcount || !Number.isFinite(Number(form.totalEmployeeHeadcount)) || Number(form.totalEmployeeHeadcount) <= 0) {
        return 'Enter a valid Total Employee Headcount.';
      }
      if (!form.pocName.trim()) return 'HR / Finance Point of Contact Name is required.';
      if (!form.pocDesignation.trim()) return 'POC Designation is required.';
      if (!isValidEmail(form.pocEmail)) return 'Enter a valid Work Email address.';
      if (!isValidPhone(form.pocPhone)) return 'Enter a valid 10-digit Phone Number.';
      if (!form.estimatedActiveChildren || !Number.isFinite(Number(form.estimatedActiveChildren)) || Number(form.estimatedActiveChildren) <= 0) {
        return 'Enter Estimated Active Children / Monthly Credit Seats Required.';
      }
    }

    if (targetStep === 2) {
      if (!isValidGstin(form.gstin)) {
        return 'Enter a valid 15-character Corporate GSTIN (e.g. 29AABCU9603R1ZM).';
      }
      if (!isValidPan(form.panNumber)) {
        return 'Enter a valid 10-character Company PAN (e.g. AABCU9603R).';
      }
      if (!form.billingAddress.trim()) return 'Billing Address is required.';
      for (const [label, raw] of [
        ['Monthly Seat Fee', form.monthlySeatFee],
        ['Corporate SaaS & Compliance Retainer', form.saasComplianceRetainer],
      ] as const) {
        if (raw.trim() !== '' && (!Number.isFinite(Number(raw)) || Number(raw) < 0)) {
          return `${label} must be a valid INR amount (or left blank for Admin entry).`;
        }
      }
    }

    if (targetStep === 3) {
      const requiredKeys = [
        ['corp_gst_certificate', 'GST Registration Certificate'],
        ['corp_pan_card', 'Company PAN Card'],
        ['corp_incorporation_id', 'Certificate of Incorporation / Authorized Signatory ID'],
      ] as const;
      for (const [k, label] of requiredKeys) {
        if (!documents[k]?.url) {
          return `Please upload required corporate document: ${label}.`;
        }
      }
    }

    if (targetStep === 4) {
      if (!digitalSignatureName.trim() || digitalSignatureName.trim().length < 3) {
        return 'Enter your Full Name as Authorized Corporate Signatory.';
      }
      if (!acceptedTerms) {
        return 'You must accept the Corporate Childcare & Statutory Crèche Master Service Agreement (MSA).';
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
    const slug = (form.brandName || form.companyLegalName || 'Corporate').replace(/[^a-zA-Z0-9]+/g, '-');
    downloadAgreementPdf(
      'Corporate Childcare & Statutory Crèche MSA (Draft)',
      msaText,
      `Vernunt-Corporate-MSA-Draft-${slug}.pdf`,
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
      const signedMsa = generateCorporateMsaText(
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
          partnerType: 'corporate',
          corporateData: {
            ...form,
            gstin: form.gstin.trim().toUpperCase(),
            panNumber: form.panNumber.trim().toUpperCase(),
          },
          documents,
          agreement: {
            agreementTitle: 'Corporate Childcare & Statutory Crèche Master Service Agreement (MSA)',
            agreementVersion: 'v1.0',
            effectiveDate: effectiveDate.slice(0, 10),
            signedByName: digitalSignatureName.trim(),
            acceptedTerms: true,
            slaAccepted: true,
            slaAcceptedAt: signedAtIso,
            slaVersion: '2026-v2.1',
            agreementTextSnapshot: signedMsa,
          },
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success || !payload?.application) {
        throw new Error(payload?.error || 'Could not submit corporate application.');
      }
      onSubmitted(payload.application as PartnerApplication);
    } catch (e: any) {
      setStepError(e?.message || 'Submission failed. Please check all required fields.');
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
      {/* Header */}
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
            {initialApplication ? 'Edit & Resubmit Corporate Application' : 'Corporate Employer / HR Onboarding'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Statutory 500m Crèche Compliance &amp; Bengaluru Employee Childcare Portability
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500">
          Step {step} of 4
        </div>
      </div>

      {/* Resubmission Admin Remarks */}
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

      {/* STEP 1: Company & Office Details */}
      {step === 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Step 1: Company &amp; Bengaluru Office Details</h2>
            <p className="text-xs text-slate-500 mt-1">
              Provide corporate entity information, primary Bengaluru office location, workforce headcount, and HR/Finance contact details.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Company Legal Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.companyLegalName}
                onChange={(e) => updateField('companyLegalName', e.target.value)}
                placeholder="e.g. Acme Cloud Technologies India Pvt. Ltd."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Brand Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.brandName}
                onChange={(e) => updateField('brandName', e.target.value)}
                placeholder="e.g. Acme Cloud"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Bengaluru Office Address <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.officeAddress}
                onChange={(e) => updateField('officeAddress', e.target.value)}
                placeholder="e.g. Tower B, Embassy TechVillage, ORR, Bellandur, Bengaluru"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Office Pin Code
              </label>
              <input
                type="text"
                maxLength={6}
                value={form.officePinCode}
                onChange={(e) => updateField('officePinCode', e.target.value.replace(/\D/g, ''))}
                placeholder="560103"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Total Employee Headcount (Bengaluru Office) <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                min={1}
                value={form.totalEmployeeHeadcount}
                onChange={(e) => updateField('totalEmployeeHeadcount', e.target.value)}
                placeholder="e.g. 240"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Estimated Active Children / Monthly Credit Seats Required <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                min={1}
                value={form.estimatedActiveChildren}
                onChange={(e) => updateField('estimatedActiveChildren', e.target.value)}
                placeholder="e.g. 15"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          {isStatutoryMandated && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-950 flex items-start gap-2.5">
              <Users className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Karnataka Maternity Benefit Act Mandate Triggered (50+ Employees):</span>{' '}
                With <span className="font-mono font-bold">{headcountNum}</span> employees, your establishment is statutorily required to provide a verified crèche facility within 500m of the workplace. Vernunt&apos;s onboarding includes automatic 500m Hub assignment and monthly compliance certification.
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              HR / Finance Point of Contact
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Point of Contact Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.pocName}
                  onChange={(e) => updateField('pocName', e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Designation <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.pocDesignation}
                  onChange={(e) => updateField('pocDesignation', e.target.value)}
                  placeholder="e.g. VP Human Resources / Head of Workplace Ops"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Work Email <span className="text-rose-600">*</span>
                </label>
                <input
                  type="email"
                  value={form.pocEmail}
                  onChange={(e) => updateField('pocEmail', e.target.value)}
                  placeholder="hr@company.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Phone Number <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  value={form.pocPhone}
                  onChange={(e) => updateField('pocPhone', e.target.value)}
                  placeholder="10-digit phone number"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Billing & Tax Details */}
      {step === 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Step 2: Billing, Tax &amp; Program Commercials</h2>
            <p className="text-xs text-slate-500 mt-1">
              Provide Corporate GSTIN, PAN, and billing address for direct B2B GST invoicing and tax deduction documentation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Corporate GSTIN (15 Characters) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                maxLength={15}
                value={form.gstin}
                onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
                placeholder="29AABCU9603R1ZM"
                className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Company PAN (10 Characters) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                maxLength={10}
                value={form.panNumber}
                onChange={(e) => updateField('panNumber', e.target.value.toUpperCase())}
                placeholder="AABCU9603R"
                className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Corporate Billing Address <span className="text-rose-600">*</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sameAsOfficeAddress}
                  onChange={(e) => handleToggleSameAddress(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>Same as Primary Office Address</span>
              </label>
            </div>
            <textarea
              rows={2}
              value={form.billingAddress}
              onChange={(e) => {
                setSameAsOfficeAddress(false);
                updateField('billingAddress', e.target.value);
              }}
              placeholder="Registered billing address for B2B GST tax invoices"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {/* Plan Selection */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Selected Corporate Childcare &amp; Compliance Plan
            </h3>

            <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Building2 className="w-4 h-4 text-blue-700" />
                <span>Statutory 500m Near-Office Hub + Bengaluru Network Portability</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Includes guaranteed ECCE-compliant crèche coverage within 500m of your Bengaluru office, monthly Labour Department audit certificate, direct B2B GST invoicing, and voluntary employee portability across verified Vernunt daycares near home.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Monthly Seat Fee per Child (₹) — Optional / Blank for Admin Entry
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.monthlySeatFee}
                  onChange={(e) => updateField('monthlySeatFee', e.target.value)}
                  placeholder="Enter agreed monthly seat fee (₹)"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Corporate SaaS &amp; Compliance Retainer (₹ / month) — Optional
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.saasComplianceRetainer}
                  onChange={(e) => updateField('saasComplianceRetainer', e.target.value)}
                  placeholder="Enter monthly SaaS retainer (₹)"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Both rate fields intentionally start blank. Leave blank if you prefer Vernunt Admin to confirm final negotiated pricing prior to activation.
            </p>
          </div>
        </div>
      )}

      {/* STEP 3: Corporate Document Uploads */}
      {step === 3 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Step 3: Required Corporate Document Uploads</h2>
            <p className="text-xs text-slate-500 mt-1">
              Upload verification documents (PDF, JPG, or PNG, max 5 MB each) to generate your Corporate Master Service Agreement.
            </p>
          </div>

          <div className="space-y-3.5">
            <PartnerDocumentUploader
              docKey="corp_gst_certificate"
              label="1. GST Registration Certificate"
              helperText="Official REG-06 GST Registration Certificate matching your submitted Corporate GSTIN."
              value={documents.corp_gst_certificate}
              onChange={handleDocChange}
            />
            <PartnerDocumentUploader
              docKey="corp_pan_card"
              label="2. Company PAN Card"
              helperText="Clear copy of the corporate entity PAN card for B2B tax invoicing and TDS compliance."
              value={documents.corp_pan_card}
              onChange={handleDocChange}
            />
            <PartnerDocumentUploader
              docKey="corp_incorporation_id"
              label="3. Certificate of Incorporation / Authorized Signatory ID"
              helperText="MCA Certificate of Incorporation or Corporate Authorized Signatory ID / Authorization Letter."
              value={documents.corp_incorporation_id}
              onChange={handleDocChange}
            />
          </div>
        </div>
      )}

      {/* STEP 4: Auto-Generated Corporate MSA & Digital Acceptance */}
      {step === 4 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Step 4: Corporate Childcare &amp; Statutory Crèche MSA
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Pre-filled with your legal company details, GSTIN, Statutory 500m Hub &amp; Bengaluru Portability Clause, and billing schedule.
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

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 max-h-[420px] overflow-y-auto">
            <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-slate-800">
              {msaText}
            </pre>
          </div>

          <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FileCheck2 className="w-4 h-4 text-blue-700" />
              <span>Corporate Digital Signature &amp; MSA Acceptance</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Authorized Corporate Signatory Full Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={digitalSignatureName}
                  onChange={(e) => {
                    setDigitalSignatureName(e.target.value);
                    setStepError(null);
                  }}
                  placeholder={form.pocName || 'Type your full legal name'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div className="text-xs text-slate-600 flex flex-col justify-end pb-1">
                <span>Timestamp, IP metadata, and the executed MSA snapshot are stored permanently for statutory and B2B audit verification.</span>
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
                I confirm that I am authorized on behalf of {form.companyLegalName || 'this organization'} to accept the Corporate Childcare &amp; Statutory Crèche Master Service Agreement (MSA) and Vernunt Service Level Agreement (SLA) Compliance, and submit this onboarding application for Vernunt Admin approval. <span className="text-rose-600 font-bold">*</span>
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
