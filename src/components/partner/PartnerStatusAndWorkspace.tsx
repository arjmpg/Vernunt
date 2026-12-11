import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileCheck2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  PartnerApplication,
  PartnerApplicationStatus,
  formatInrOrPending,
} from '../../types/partnerOnboarding.ts';
import {
  downloadAgreementPdf,
  downloadStatutoryComplianceCertificatePdf,
  formatDisplayDate,
} from '../../utils/partnerAgreements.ts';

interface PartnerStatusAndWorkspaceProps {
  initialApplication?: PartnerApplication | null;
  onBackToSelection: () => void;
  onEditResubmit: (application: PartnerApplication) => void;
}

const STATUS_STYLE: Record<
  PartnerApplicationStatus,
  { label: string; badgeClass: string; summary: string }
> = {
  PENDING_ADMIN_APPROVAL: {
    label: 'Pending Vernunt Verification',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    summary:
      'Your signed agreement and compliance documents are queued for Vernunt verification. You will receive an email once verified or if changes are requested.',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    badgeClass: 'bg-orange-50 text-orange-800 border border-orange-200',
    summary:
      'Vernunt has reviewed your submission and requested specific updates before final verification. Review the remarks below and resubmit.',
  },
  APPROVED_ACTIVE: {
    label: 'Vernunt Verified & Active',
    badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    summary:
      'Your onboarding is verified and live. Your unlocked partner workspace, confirmed commercial schedule, and official certificates are active below.',
  },
  REJECTED: {
    label: 'Rejected',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
    summary:
      'This application was not approved. Please review the Vernunt remarks below or contact Vernunt Partnerships.',
  },
};

export default function PartnerStatusAndWorkspace({
  initialApplication,
  onBackToSelection,
  onEditResubmit,
}: PartnerStatusAndWorkspaceProps) {
  const [query, setQuery] = useState(initialApplication?.id || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<PartnerApplication[]>(
    initialApplication ? [initialApplication] : []
  );
  const [activeApp, setActiveApp] = useState<PartnerApplication | null>(
    initialApplication || null
  );

  const runLookup = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (!trimmed) {
      setError('Enter your Application ID (e.g. VRN-CRE-...) or registered email address.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/partner-onboarding/status?query=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not look up application status.');
      }
      const list = (data.applications || []) as PartnerApplication[];
      setMatches(list);
      setActiveApp(list[0] || null);
      if (list.length === 0) {
        setError('No application found matching that Application ID or email address.');
      }
    } catch (err: any) {
      setError(err?.message || 'Status lookup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLookup = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(query);
  };

  const getEntityDisplay = (app: PartnerApplication) => {
    if (app.partnerType === 'creche' && app.crecheData) {
      return {
        brand: app.crecheData.brandName || app.crecheData.legalEntityName,
        legal: app.crecheData.legalEntityName,
      };
    }
    if (app.corporateData) {
      return {
        brand: app.corporateData.brandName || app.corporateData.companyLegalName,
        legal: app.corporateData.companyLegalName,
      };
    }
    return { brand: app.id, legal: app.id };
  };

  const handleDownloadSignedAgreement = (app: PartnerApplication) => {
    const isCreche = app.partnerType === 'creche';
    const title = isCreche
      ? 'Master Partner Crèche & Daycare Service Agreement (Executed)'
      : 'Corporate Childcare & Statutory Crèche MSA (Executed)';
    downloadAgreementPdf(
      title,
      app.agreement.agreementTextSnapshot,
      `${app.id}-Signed-Agreement.pdf`,
      {
        applicationId: app.id,
        signedBy: app.agreement.signedByName,
        signedAt: app.agreement.signedAtIso,
        clientIp: app.agreement.clientIp,
        statusLabel: STATUS_STYLE[app.status].label,
      }
    );
  };

  const statusMeta = activeApp ? STATUS_STYLE[activeApp.status] : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToSelection}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Partner Onboarding</span>
          </button>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Application Status &amp; Partner Workspace
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track onboarding approval progress, respond to Admin requests, or open your unlocked Crèche / Corporate portal.
          </p>
        </div>
      </div>

      {/* Lookup Search Bar */}
      <form
        onSubmit={handleSubmitLookup}
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setError(null);
            }}
            placeholder="Enter Application ID (e.g. VRN-CRE-2026-...) or registered email"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 shrink-0 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking...</span>
            </>
          ) : (
            <span>Check Status</span>
          )}
        </button>
      </form>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-2.5 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Multiple matches selector if searched by email */}
      {matches.length > 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            Applications Found ({matches.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {matches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveApp(m)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  activeApp?.id === m.id
                    ? 'bg-blue-50 border-blue-600 text-blue-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="font-mono">{m.id}</span> · {getEntityDisplay(m).brand}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Application Details */}
      {activeApp && statusMeta && (
        <div className="space-y-6">
          {/* Status Summary Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {activeApp.id}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-xs font-semibold text-blue-700">
                    {activeApp.partnerType === 'creche'
                      ? 'Partner Crèche / Daycare'
                      : 'Corporate Employer / HR'}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {getEntityDisplay(activeApp).brand}
                  {getEntityDisplay(activeApp).legal !== getEntityDisplay(activeApp).brand && (
                    <span className="text-sm font-normal text-slate-500 ml-2">
                      ({getEntityDisplay(activeApp).legal})
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  Submitted {formatDisplayDate(activeApp.submittedAt)} · Signed digitally by{' '}
                  <strong className="text-slate-700">
                    {activeApp.agreement.signedByName}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold ${statusMeta.badgeClass}`}
                >
                  {activeApp.status === 'APPROVED_ACTIVE' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  <span>{statusMeta.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => runLookup(activeApp.id)}
                  title="Refresh status"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{statusMeta.summary}</p>

            {/* Admin Remarks (Changes Requested or Rejected) */}
            {activeApp.adminRemarks && (
              <div
                className={`rounded-lg p-4 border text-xs space-y-1.5 ${
                  activeApp.status === 'REJECTED'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : activeApp.status === 'CHANGES_REQUESTED'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="font-bold uppercase tracking-wider text-[11px]">
                  Vernunt Remarks
                </div>
                <p className="leading-relaxed text-sm">{activeApp.adminRemarks}</p>
              </div>
            )}

            {/* Action Row */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleDownloadSignedAgreement(activeApp)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" />
                <span>Download Signed Agreement PDF</span>
              </button>

              {activeApp.status === 'CHANGES_REQUESTED' && (
                <button
                  type="button"
                  onClick={() => onEditResubmit(activeApp)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit &amp; Resubmit Application</span>
                </button>
              )}
            </div>
          </div>

          {/* UNLOCKED CRECHE PARTNER WORKSPACE */}
          {activeApp.status === 'APPROVED_ACTIVE' &&
            activeApp.partnerType === 'creche' &&
            activeApp.crecheActivation &&
            activeApp.crecheData && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                      <Award className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{activeApp.crecheActivation.statutoryPartnerBadge}</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-900">
                      Partner Crèche Dashboard — Unlocked &amp; Live
                    </h3>
                    <p className="text-xs text-slate-500">
                      Partner Code:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {activeApp.crecheActivation.statutoryPartnerCode}
                      </span>{' '}
                      · Live Directory ID:{' '}
                      <span className="font-mono text-slate-700">
                        {activeApp.crecheActivation.publishedDaycareId}
                      </span>
                    </p>
                  </div>

                  <a
                    href="/care"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 shrink-0"
                  >
                    <span>View Live Daycare Directory</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* Confirmed 12-Month Fixed Rate Card */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Confirmed 12-Month Locked Commercial Rate Card
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Monthly Payout / Child</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatInrOrPending(activeApp.crecheActivation.confirmedMonthlyPayoutRate)}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Half-Day Rate</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatInrOrPending(activeApp.crecheActivation.confirmedHalfDayRate)}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Drop-In Rate</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatInrOrPending(activeApp.crecheActivation.confirmedDropInRate)}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Standby Retainer</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {activeApp.crecheData.standbyOption === 'OPTION_B_NOMINAL_RETAINER'
                          ? formatInrOrPending(activeApp.crecheActivation.confirmedStandbyRetainer)
                          : '₹0 (Option A)'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Facility Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-700" />
                      <span>Verified Bengaluru Facility</span>
                    </div>
                    <p className="text-slate-600">
                      {activeApp.crecheData.facilityAddress}, Bengaluru - {activeApp.crecheData.pinCode}
                    </p>
                    <p className="text-slate-500">
                      Nearest Tech Park(s): {activeApp.crecheData.nearestTechParks} (
                      <span className="font-mono font-semibold text-slate-800">
                        {activeApp.crecheData.distanceMeters}m
                      </span>
                      )
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Compliance &amp; Payout Status</span>
                    </div>
                    <p className="text-slate-600">
                      Operating Hours: {activeApp.crecheData.operatingHours} · Ages:{' '}
                      {activeApp.crecheData.ageGroupAccepted}
                    </p>
                    <p className="text-slate-500">
                      Settlement Account: {activeApp.crecheData.bankNameAndBranch} (IFSC{' '}
                      <span className="font-mono">{activeApp.crecheData.ifscCode}</span>)
                    </p>
                  </div>
                </div>
              </div>
            )}

          {/* UNLOCKED CORPORATE HR PORTAL */}
          {activeApp.status === 'APPROVED_ACTIVE' &&
            activeApp.partnerType === 'corporate' &&
            activeApp.corporateActivation &&
            activeApp.corporateData && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-5">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
                      <Building2 className="w-3.5 h-3.5 text-blue-700" />
                      <span>Corporate HR Childcare &amp; Compliance Portal Active</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-900">
                      Welcome to Vernunt Corporate HR Portal
                    </h3>
                    <p className="text-xs text-slate-500">
                      Corporate Account:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {activeApp.corporateActivation.corporatePortalCode}
                      </span>{' '}
                      · Certificate No:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {activeApp.corporateActivation.complianceCertificateNumber}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => downloadStatutoryComplianceCertificatePdf(activeApp)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download 500m Compliance Certificate (PDF)</span>
                  </button>
                </div>

                {/* Initialized Employee Monthly Credit Pool */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Wallet className="w-3.5 h-3.5 text-blue-700" />
                    <span>Initialized Monthly Employee Credit Pool</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Active Credit Seats</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {activeApp.corporateActivation.activeSeats} seats
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Confirmed Seat Fee</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatInrOrPending(activeApp.corporateActivation.confirmedMonthlySeatFee)}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">SaaS &amp; Compliance Retainer</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatInrOrPending(activeApp.corporateActivation.confirmedSaasRetainer)}
                      </div>
                    </div>
                    <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-4">
                      <div className="text-xs text-blue-800 font-medium">Total Monthly Credit Pool</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-blue-900 mt-1">
                        {activeApp.corporateActivation.totalMonthlyCreditPoolInr > 0
                          ? `₹${activeApp.corporateActivation.totalMonthlyCreditPoolInr.toLocaleString('en-IN')}`
                          : 'Configured on billing'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Assigned 500m Statutory Hub & Portability */}
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <FileCheck2 className="w-4 h-4 text-emerald-600" />
                      <span>Assigned 500m Statutory Crèche Hub (Karnataka Maternity Benefit Rules)</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {activeApp.corporateActivation.assigned500mHubName}
                    </div>
                    <p className="text-xs text-slate-600">
                      {activeApp.corporateActivation.assigned500mHubAddress} · Verified Distance:{' '}
                      <span className="font-mono font-semibold text-emerald-800">
                        {activeApp.corporateActivation.assigned500mHubDistanceMeters}m
                      </span>
                    </p>
                  </div>
                  <div className="text-xs text-emerald-900 font-medium shrink-0">
                    Bengaluru Network Portability: <strong>Enabled</strong>
                  </div>
                </div>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
