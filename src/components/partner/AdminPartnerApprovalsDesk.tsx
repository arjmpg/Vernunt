import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { authFetch } from '../../utils/adminAuthHeaders.ts';
import {
  AlertCircle,
  Award,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Home,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { ChildProfile } from '../../types.ts';
import {
  PartnerApplication,
  PartnerApplicationStatus,
  PartnerType,
  formatInrOrPending,
} from '../../types/partnerOnboarding.ts';
import {
  downloadAgreementPdf,
  downloadStatutoryComplianceCertificatePdf,
  formatDisplayDate,
} from '../../utils/partnerAgreements.ts';
import { isAuthorizedSystemAdmin } from '../../utils/security.ts';
import { auth } from '../../utils/firebase.ts';

interface AdminPartnerApprovalsDeskProps {
  userProfile: ChildProfile | null;
  standaloneMode?: boolean;
  onNavigateFullAdmin?: () => void;
  onRequestAdminSignIn?: () => void;
}

interface QueueSummary {
  total: number;
  pendingCreche: number;
  pendingCorporate: number;
  approvedActive: number;
  statutory500mHubs: number;
}

const STATUS_META: Record<
  PartnerApplicationStatus,
  { label: string; className: string }
> = {
  PENDING_ADMIN_APPROVAL: {
    label: 'Pending Approval',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    className: 'bg-orange-50 text-orange-800 border border-orange-200',
  },
  APPROVED_ACTIVE: {
    label: 'Approved & Active',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-50 text-rose-800 border border-rose-200',
  },
};

export default function AdminPartnerApprovalsDesk({
  userProfile,
  standaloneMode = false,
  onNavigateFullAdmin,
  onRequestAdminSignIn,
}: AdminPartnerApprovalsDeskProps) {
  const adminEmail =
    auth.currentUser?.email || userProfile?.email || '';
  const isAdmin =
    isAuthorizedSystemAdmin(adminEmail, userProfile?.userRole) ||
    userProfile?.userRole === 'Admin';

  const [applications, setApplications] = useState<PartnerApplication[]>([]);
  const [summary, setSummary] = useState<QueueSummary>({
    total: 0,
    pendingCreche: 0,
    pendingCorporate: 0,
    approvedActive: 0,
    statutory500mHubs: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<PartnerType>('creche');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PartnerApplicationStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Slide-Over Review Drawer State
  const [selectedApp, setSelectedApp] = useState<PartnerApplication | null>(null);
  const [rateDraft, setRateDraft] = useState<Record<string, string>>({});
  const [adminRemarks, setAdminRemarks] = useState('');
  const [showAgreementFull, setShowAgreementFull] = useState(false);
  const [savingRates, setSavingRates] = useState(false);
  const [actionBusy, setActionBusy] = useState<'approve' | 'changes' | 'reject' | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
    }),
    []
  );

  const loadQueue = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const res = await authFetch('/api/admin/partner-onboarding', {
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load partner onboarding queue.');
      }
      const list = (data.applications || []) as PartnerApplication[];
      setApplications(list);
      if (data.summary) setSummary(data.summary);

      // Keep open drawer synchronized with latest data
      setSelectedApp((prev) =>
        prev ? list.find((item) => item.id === prev.id) || prev : null
      );
    } catch (err: any) {
      setFetchError(err?.message || 'Unable to load partner onboarding queue.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, authHeaders]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const openReviewDrawer = (app: PartnerApplication) => {
    setSelectedApp(app);
    setAdminRemarks(app.adminRemarks || '');
    setShowAgreementFull(false);
    setDrawerNotice(null);
    if (app.partnerType === 'creche' && app.crecheData) {
      setRateDraft({
        monthlyPayoutRate: app.crecheData.monthlyPayoutRate || '',
        halfDayRate: app.crecheData.halfDayRate || '',
        dropInRate: app.crecheData.dropInRate || '',
        standbyRetainerAmount: app.crecheData.standbyRetainerAmount || '',
      });
    } else if (app.partnerType === 'corporate' && app.corporateData) {
      setRateDraft({
        monthlySeatFee: app.corporateData.monthlySeatFee || '',
        saasComplianceRetainer: app.corporateData.saasComplianceRetainer || '',
        estimatedActiveChildren: app.corporateData.estimatedActiveChildren || '',
      });
    }
  };

  const filteredApplications = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return applications.filter((app) => {
      if (app.partnerType !== activeTab) return false;
      if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        app.id,
        app.crecheData?.brandName,
        app.crecheData?.legalEntityName,
        app.crecheData?.facilityAddress,
        app.crecheData?.nearestTechParks,
        app.crecheData?.signatoryEmail,
        app.corporateData?.brandName,
        app.corporateData?.companyLegalName,
        app.corporateData?.officeAddress,
        app.corporateData?.pocEmail,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [applications, activeTab, statusFilter, searchTerm]);

  const handleSaveRates = async () => {
    if (!selectedApp) return;
    setSavingRates(true);
    setDrawerNotice(null);
    try {
      const res = await authFetch(
        `/api/admin/partner-onboarding/${encodeURIComponent(selectedApp.id)}/rates`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            rates: rateDraft,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not save commercial rates.');
      }
      setSelectedApp(data.application);
      setDrawerNotice({
        type: 'success',
        message: 'Commercial rates saved to application record.',
      });
      await loadQueue();
    } catch (err: any) {
      setDrawerNotice({
        type: 'error',
        message: err?.message || 'Failed to update commercial rates.',
      });
    } finally {
      setSavingRates(false);
    }
  };

  const handleApproveAndOnboard = async () => {
    if (!selectedApp) return;
    setActionBusy('approve');
    setDrawerNotice(null);
    try {
      const res = await authFetch(
        `/api/admin/partner-onboarding/${encodeURIComponent(selectedApp.id)}/approve`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            rates: rateDraft,
            adminRemarks: adminRemarks.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Approval failed.');
      }

      const updatedApp = data.application as PartnerApplication;
      setSelectedApp(updatedApp);

      // Immediately publish approved Crèche into live consumer Daycare directory state
      if (data.publishedDaycare && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('vernunt_partner_daycare_published', {
            detail: data.publishedDaycare,
          })
        );
      }

      const successText =
        updatedApp.partnerType === 'creche'
          ? `Approved & Published Live! "${updatedApp.crecheData?.brandName}" is now live in the Vernunt Daycare Directory with badge "${updatedApp.crecheActivation?.statutoryPartnerBadge}" (${updatedApp.crecheActivation?.statutoryPartnerCode}).`
          : `Corporate Portal Active! "${updatedApp.corporateData?.brandName}" credit pool (${updatedApp.corporateActivation?.activeSeats} seats) and 500m Compliance Certificate (${updatedApp.corporateActivation?.complianceCertificateNumber}) have been generated.`;

      setDrawerNotice({ type: 'success', message: successText });
      await loadQueue();
    } catch (err: any) {
      setDrawerNotice({
        type: 'error',
        message: err?.message || 'Approval request failed.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleRejectOrRequestChanges = async (actionType: 'CHANGES_REQUESTED' | 'REJECTED') => {
    if (!selectedApp) return;
    if (!adminRemarks.trim()) {
      setDrawerNotice({
        type: 'error',
        message:
          actionType === 'CHANGES_REQUESTED'
            ? 'Please enter Admin remarks describing the required changes before sending back.'
            : 'Please enter Admin remarks explaining the rejection reason.',
      });
      return;
    }

    setActionBusy(actionType === 'CHANGES_REQUESTED' ? 'changes' : 'reject');
    setDrawerNotice(null);
    try {
      const res = await authFetch(
        `/api/admin/partner-onboarding/${encodeURIComponent(selectedApp.id)}/reject`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            actionType,
            adminRemarks: adminRemarks.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not update application status.');
      }
      setSelectedApp(data.application);
      setDrawerNotice({
        type: 'success',
        message:
          actionType === 'CHANGES_REQUESTED'
            ? 'Changes requested. Automated email with Admin remarks dispatched to applicant.'
            : 'Application rejected and applicant notified via email.',
      });
      await loadQueue();
    } catch (err: any) {
      setDrawerNotice({
        type: 'error',
        message: err?.message || 'Action failed.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleDownloadSignedAgreement = (app: PartnerApplication) => {
    const isCreche = app.partnerType === 'creche';
    downloadAgreementPdf(
      isCreche
        ? 'Master Partner Crèche & Daycare Service Agreement (Executed)'
        : 'Corporate Childcare & Statutory Crèche MSA (Executed)',
      app.agreement.agreementTextSnapshot,
      `${app.id}-Executed-Agreement.pdf`,
      {
        applicationId: app.id,
        signedBy: app.agreement.signedByName,
        signedAt: app.agreement.signedAtIso,
        clientIp: app.agreement.clientIp,
        statusLabel: STATUS_META[app.status].label,
      }
    );
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-rose-600" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Admin Access Required</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            The B2B Partner &amp; Corporate Onboarding Approval Console is strictly restricted to authorized Vernunt Administrators.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {onRequestAdminSignIn && (
              <button
                type="button"
                onClick={onRequestAdminSignIn}
                className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                Admin Sign In
              </button>
            )}
            <a
              href="/"
              className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
            >
              Return to Vernunt Home
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={standaloneMode ? 'min-h-screen bg-slate-50 text-slate-900' : 'space-y-5'}>
      {standaloneMode && (
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-700" />
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Vernunt Admin · B2B Partner &amp; Corporate Approvals
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  /admin/partners · Protected Operations Console
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onNavigateFullAdmin && (
                <button
                  type="button"
                  onClick={onNavigateFullAdmin}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Open Full Admin Dashboard
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <div className={standaloneMode ? 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6' : 'space-y-5'}>
        {/* Header Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              B2B Partner &amp; Corporate Onboarding Approvals
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Review compliance uploads, confirm final commercial rates, verify signed agreements, and trigger one-click automated onboarding.
            </p>
          </div>
          <button
            type="button"
            onClick={loadQueue}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>

        {/* 4-Metric KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Pending Crèche Queue</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
              {summary.pendingCreche}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Pending Corporate Queue</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">
              {summary.pendingCorporate}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Approved &amp; Active</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {summary.approvedActive}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">500m Statutory Hubs</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {summary.statutory500mHubs}
            </div>
          </div>
        </div>

        {fetchError && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-2 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{fetchError}</span>
          </div>
        )}

        {/* Queue Tabs + Filter Controls */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="border-b border-slate-200 px-4 pt-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Crèche vs Corporate Tabs */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('creche')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                  activeTab === 'creche'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Crèche Applications</span>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {applications.filter((a) => a.partnerType === 'creche').length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('corporate')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                  activeTab === 'corporate'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Corporate Applications</span>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {applications.filter((a) => a.partnerType === 'corporate').length}
                </span>
              </button>
            </div>

            {/* Search & Status Filter */}
            <div className="flex flex-wrap items-center gap-2 pb-3 md:pb-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search entity, ID, location..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 w-52"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 font-medium text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_ADMIN_APPROVAL">Pending Approval</option>
                <option value="CHANGES_REQUESTED">Changes Requested</option>
                <option value="APPROVED_ACTIVE">Approved &amp; Active</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>

          {/* Applications Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Loading onboarding queue...</span>
              </div>
            ) : filteredApplications.length === 0 ? (
              <div className="py-14 text-center space-y-1.5 px-4">
                <div className="text-sm font-semibold text-slate-800">
                  No {activeTab === 'creche' ? 'Crèche' : 'Corporate'} applications match the current filter.
                </div>
                <p className="text-xs text-slate-500">
                  New submissions from the unlisted <span className="font-mono">/partner</span> portal appear here automatically.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Entity Name</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">
                      {activeTab === 'creche' ? 'Distance to Tech Park' : 'Headcount & Seats'}
                    </th>
                    <th className="px-4 py-3">Submission Date</th>
                    <th className="px-4 py-3">Agreement Signed</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredApplications.map((app) => {
                    const isCreche = app.partnerType === 'creche';
                    const brand = isCreche
                      ? app.crecheData?.brandName
                      : app.corporateData?.brandName;
                    const legal = isCreche
                      ? app.crecheData?.legalEntityName
                      : app.corporateData?.companyLegalName;
                    const location = isCreche
                      ? `${app.crecheData?.facilityAddress || ''}${app.crecheData?.pinCode ? ` - ${app.crecheData.pinCode}` : ''}`
                      : app.corporateData?.officeAddress || '';
                    const dist = Number(app.crecheData?.distanceMeters);
                    const within500 = isCreche && Number.isFinite(dist) && dist > 0 && dist <= 500;
                    const badge = STATUS_META[app.status];

                    return (
                      <tr
                        key={app.id}
                        className="hover:bg-slate-50/80 transition cursor-pointer"
                        onClick={() => openReviewDrawer(app)}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-bold text-slate-900">{brand || legal}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {legal} · <span className="font-mono">{app.id}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top max-w-[210px]">
                          <div className="text-slate-700 line-clamp-2">{location}</div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          {isCreche ? (
                            <div className="space-y-0.5">
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {app.crecheData?.distanceMeters || '—'}m
                                {within500 && (
                                  <span className="ml-1.5 text-[10px] font-sans font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                    500m Hub
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1">
                                {app.crecheData?.nearestTechParks}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {app.corporateData?.totalEmployeeHeadcount} emp ·{' '}
                                {app.corporateData?.estimatedActiveChildren} seats
                              </div>
                              {Number(app.corporateData?.totalEmployeeHeadcount) >= 50 && (
                                <div className="text-[10px] font-semibold text-blue-700">
                                  50+ Statutory Mandate
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatDisplayDate(app.submittedAt)}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-emerald-700 flex items-center gap-1">
                            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Accepted</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            {new Date(app.agreement.signedAtIso).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openReviewDrawer(app);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* SLIDE-OVER DETAILED REVIEW DRAWER */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex justify-end">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col">
            {/* Drawer Header */}
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-500">
                    {selectedApp.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      STATUS_META[selectedApp.status].className
                    }`}
                  >
                    {STATUS_META[selectedApp.status].label}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedApp.partnerType === 'creche'
                    ? selectedApp.crecheData?.brandName
                    : selectedApp.corporateData?.brandName}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedApp.partnerType === 'creche'
                    ? selectedApp.crecheData?.legalEntityName
                    : selectedApp.corporateData?.companyLegalName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-5 space-y-6 flex-1 text-xs">
              {drawerNotice && (
                <div
                  className={`rounded-xl p-4 border flex items-start gap-2.5 text-xs ${
                    drawerNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {drawerNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{drawerNotice.message}</span>
                </div>
              )}

              {/* Activation Badges if Approved */}
              {selectedApp.status === 'APPROVED_ACTIVE' && selectedApp.crecheActivation && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-emerald-600" />
                      <span>{selectedApp.crecheActivation.statutoryPartnerBadge}</span>
                    </div>
                    <div className="text-[11px] text-emerald-800 font-mono">
                      Code: {selectedApp.crecheActivation.statutoryPartnerCode} · Directory ID:{' '}
                      {selectedApp.crecheActivation.publishedDaycareId}
                    </div>
                  </div>
                </div>
              )}

              {selectedApp.status === 'APPROVED_ACTIVE' && selectedApp.corporateActivation && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-bold text-blue-900">
                      Portal Code: {selectedApp.corporateActivation.corporatePortalCode}
                    </div>
                    <div className="text-[11px] text-blue-800 font-mono">
                      Cert: {selectedApp.corporateActivation.complianceCertificateNumber} · Pool: ₹
                      {selectedApp.corporateActivation.totalMonthlyCreditPoolInr.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadStatutoryComplianceCertificatePdf(selectedApp)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>500m Cert PDF</span>
                  </button>
                </div>
              )}

              {/* Section 1: Submitted Profile, Tax & Bank / Billing */}
              {selectedApp.partnerType === 'creche' && selectedApp.crecheData && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
                    Crèche Center, Tax &amp; Settlement Bank Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-slate-500">Authorized Signatory</div>
                      <div className="font-semibold text-slate-900">
                        {selectedApp.crecheData.signatoryName} ({selectedApp.crecheData.signatoryDesignation})
                      </div>
                      <div className="text-slate-600 font-mono">
                        {selectedApp.crecheData.signatoryEmail} · {selectedApp.crecheData.signatoryMobile}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Facility Address</div>
                      <div className="font-semibold text-slate-900">
                        {selectedApp.crecheData.facilityAddress}, Bengaluru - {selectedApp.crecheData.pinCode}
                      </div>
                      <div className="text-slate-600">
                        Hours: {selectedApp.crecheData.operatingHours} · Ages: {selectedApp.crecheData.ageGroupAccepted}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Nearest Tech Park(s) &amp; Distance</div>
                      <div className="font-semibold text-slate-900">
                        {selectedApp.crecheData.nearestTechParks} (
                        <span className="font-mono">{selectedApp.crecheData.distanceMeters}m</span>)
                      </div>
                      <div className="text-slate-600">
                        Standby:{' '}
                        {selectedApp.crecheData.standbyOption === 'OPTION_B_NOMINAL_RETAINER'
                          ? 'Option B (Nominal Retainer)'
                          : 'Option A (Zero-Retainer Priority)'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">GST &amp; Entity PAN</div>
                      <div className="font-mono font-semibold text-slate-900">
                        PAN: {selectedApp.crecheData.panNumber}
                      </div>
                      <div className="font-mono text-slate-600">
                        GST:{' '}
                        {selectedApp.crecheData.gstRegistered
                          ? selectedApp.crecheData.gstin
                          : 'Unregistered'}
                      </div>
                    </div>
                    <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                      <div className="text-slate-500">Settlement Bank Account</div>
                      <div className="font-semibold text-slate-900">
                        {selectedApp.crecheData.bankAccountHolderName} ·{' '}
                        {selectedApp.crecheData.bankNameAndBranch}
                      </div>
                      <div className="font-mono text-slate-700">
                        A/C: {selectedApp.crecheData.bankAccountNumber} · IFSC:{' '}
                        {selectedApp.crecheData.ifscCode}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {selectedApp.partnerType === 'corporate' && selectedApp.corporateData && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
                    Corporate Employer, Tax &amp; Billing Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-slate-500">HR / Finance POC</div>
                      <div className="font-semibold text-slate-900">
                        {selectedApp.corporateData.pocName} ({selectedApp.corporateData.pocDesignation})
                      </div>
                      <div className="font-mono text-slate-600">
                        {selectedApp.corporateData.pocEmail} · {selectedApp.corporateData.pocPhone}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Primary Bengaluru Office</div>
                      <div className="font-semibold text-slate-900">
                        {selectedApp.corporateData.officeAddress}
                        {selectedApp.corporateData.officePinCode
                          ? ` - ${selectedApp.corporateData.officePinCode}`
                          : ''}
                      </div>
                      <div className="font-mono text-slate-600">
                        Headcount: {selectedApp.corporateData.totalEmployeeHeadcount} employees
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Corporate GSTIN &amp; PAN</div>
                      <div className="font-mono font-semibold text-slate-900">
                        GSTIN: {selectedApp.corporateData.gstin}
                      </div>
                      <div className="font-mono text-slate-600">
                        PAN: {selectedApp.corporateData.panNumber}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Billing Address</div>
                      <div className="text-slate-800">{selectedApp.corporateData.billingAddress}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Section 2: Uploaded Compliance Documents */}
              <div className="space-y-2.5">
                <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
                  Uploaded Compliance Documents ({Object.keys(selectedApp.documents || {}).length})
                </h3>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                  {Object.values(selectedApp.documents || {}).map((docRef) => (
                    <div
                      key={docRef.docKey}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{docRef.label}</div>
                        <div className="text-[11px] text-slate-500 truncate font-mono">
                          {docRef.fileName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={docRef.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-blue-700 font-semibold hover:bg-blue-50"
                        >
                          <span>Preview</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={docRef.url}
                          download={docRef.fileName}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                        >
                          <Download className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 3: Signed Master Agreement */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-700" />
                      <span>{selectedApp.agreement.agreementTitle}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                      Signed by {selectedApp.agreement.signedByName} ·{' '}
                      {new Date(selectedApp.agreement.signedAtIso).toLocaleString('en-IN')} · IP:{' '}
                      {selectedApp.agreement.clientIp || 'Recorded'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAgreementFull((v) => !v)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      {showAgreementFull ? 'Hide Text' : 'Inspect Full Text'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSignedAgreement(selectedApp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-blue-700 font-semibold hover:bg-blue-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Signed PDF</span>
                    </button>
                  </div>
                </div>

                {showAgreementFull && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 max-h-64 overflow-y-auto">
                    <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-800">
                      {selectedApp.agreement.agreementTextSnapshot}
                    </pre>
                  </div>
                )}
              </div>

              {/* Section 4: Editable Commercial Rates Confirmation */}
              <div className="bg-blue-50/40 border border-blue-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Confirm / Edit Final Commercial Rates (₹)
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Edit blank or negotiated commercial rates prior to clicking Approve &amp; Onboard.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingRates}
                    onClick={handleSaveRates}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-300 bg-white text-blue-800 font-semibold hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                  >
                    {savingRates ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save Rates</span>
                  </button>
                </div>

                {selectedApp.partnerType === 'creche' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Monthly / Child (₹)
                      </label>
                      <input
                        type="number"
                        value={rateDraft.monthlyPayoutRate ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, monthlyPayoutRate: e.target.value }))
                        }
                        placeholder="₹"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Half-Day (₹)
                      </label>
                      <input
                        type="number"
                        value={rateDraft.halfDayRate ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, halfDayRate: e.target.value }))
                        }
                        placeholder="₹"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Drop-In (₹)
                      </label>
                      <input
                        type="number"
                        value={rateDraft.dropInRate ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, dropInRate: e.target.value }))
                        }
                        placeholder="₹"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Standby Retainer (₹)
                      </label>
                      <input
                        type="number"
                        value={rateDraft.standbyRetainerAmount ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, standbyRetainerAmount: e.target.value }))
                        }
                        placeholder="₹"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Monthly Seat Fee (₹)
                      </label>
                      <input
                        type="number"
                        value={rateDraft.monthlySeatFee ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, monthlySeatFee: e.target.value }))
                        }
                        placeholder="₹"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        SaaS &amp; Compliance Retainer (₹)
                      </label>
                      <input
                        type="number"
                        value={rateDraft.saasComplianceRetainer ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, saasComplianceRetainer: e.target.value }))
                        }
                        placeholder="₹"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Active Credit Seats
                      </label>
                      <input
                        type="number"
                        value={rateDraft.estimatedActiveChildren ?? ''}
                        onChange={(e) =>
                          setRateDraft((p) => ({ ...p, estimatedActiveChildren: e.target.value }))
                        }
                        placeholder="Seats"
                        className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 5: Admin Remarks & Decision Triggers */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-800">
                  Admin Remarks (Optional on Approval · Required for Request Changes / Reject)
                </label>
                <textarea
                  rows={3}
                  value={adminRemarks}
                  onChange={(e) => setAdminRemarks(e.target.value)}
                  placeholder="Enter onboarding welcome note, rate confirmation notes, or specific document corrections needed..."
                  className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={handleApproveAndOnboard}
                    className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
                  >
                    {actionBusy === 'approve' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Approve &amp; Onboard</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleRejectOrRequestChanges('CHANGES_REQUESTED')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                  >
                    {actionBusy === 'changes' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>Request Changes</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => handleRejectOrRequestChanges('REJECTED')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                  >
                    {actionBusy === 'reject' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
