import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Download,
  Search,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  Eye,
  X,
  ExternalLink,
  Layers,
  Tag,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  Building2,
  FileJson,
  Save,
} from 'lucide-react';
import {
  AdminCouponCampaign,
  AdminCouponsDashboardData,
  CouponDiscountType,
  CouponMode,
  CouponScope,
  GPayMerchantPartnerProfile,
  createAdminCouponCampaign,
  deleteAdminCouponCampaign,
  downloadGPayCouponsCsv,
  downloadGPayPartnerKitJson,
  fetchAdminCouponsDashboard,
  fetchBatchCodesPreview,
  formatCouponOfferSummary,
  generateMoreBatchCodes,
  updateAdminCouponCampaign,
  updateGPayMerchantPartnerProfile,
} from '../../utils/couponRewardsApi.ts';
import {
  type AdminRazorpaySettlementsData,
  fetchAdminRazorpaySettlements,
} from '../../utils/razorpayCheckout.ts';

type FilterView = 'all' | 'gpay_included' | 'gpay_excluded' | 'unique_batch' | 'shared';

interface BatchCodeEntry {
  code: string;
  status: 'available' | 'issued_gpay' | 'redeemed';
  issuedToEmail?: string;
  issuedAt?: string;
  redeemedAt?: string;
  redeemedOrderId?: string;
  redeemedChannel?: 'store' | 'events';
}

interface AdminCouponsGPayHubProps {
  onCountChange?: (count: number) => void;
}

export const AdminCouponsGPayHub: React.FC<AdminCouponsGPayHubProps> = ({ onCountChange }) => {
  const [dashboard, setDashboard] = useState<AdminCouponsDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filters
  const [filterView, setFilterView] = useState<FilterView>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exportingCsv, setExportingCsv] = useState<boolean>(false);
  const [exportingKit, setExportingKit] = useState<boolean>(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Google Pay for Business Merchant Profile Form
  const [partnerForm, setPartnerForm] = useState<GPayMerchantPartnerProfile | null>(null);
  const [savingPartner, setSavingPartner] = useState<boolean>(false);

  // Live Razorpay Checkout & Bank Settlement Ledger State
  const [razorpaySettlements, setRazorpaySettlements] = useState<AdminRazorpaySettlementsData | null>(null);

  // Create Modal state
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [submittingCreate, setSubmittingCreate] = useState<boolean>(false);
  const [formTitle, setFormTitle] = useState<string>('');
  const [formMode, setFormMode] = useState<CouponMode>('unique_batch');
  const [formCode, setFormCode] = useState<string>('');
  const [formBatchSize, setFormBatchSize] = useState<number>(100);
  const [formDiscountType, setFormDiscountType] = useState<CouponDiscountType>('fixed_cart');
  const [formAmount, setFormAmount] = useState<number>(150);
  const [formMinSpend, setFormMinSpend] = useState<number>(499);
  const [formMaxDiscount, setFormMaxDiscount] = useState<string>('');
  const [formMaxRedemptions, setFormMaxRedemptions] = useState<string>('');
  const [formScope, setFormScope] = useState<CouponScope>('both');
  const [formIncludeInGPay, setFormIncludeInGPay] = useState<boolean>(true);
  const [formExpiresAt, setFormExpiresAt] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 90);
    return d.toISOString().slice(0, 10);
  });
  const [formDescription, setFormDescription] = useState<string>('');

  // Inspector Drawer state
  const [inspectCampaign, setInspectCampaign] = useState<AdminCouponCampaign | null>(null);
  const [inspectCodes, setInspectCodes] = useState<BatchCodeEntry[]>([]);
  const [inspectTotal, setInspectTotal] = useState<number>(0);
  const [inspectLoading, setInspectLoading] = useState<boolean>(false);
  const [topUpCount, setTopUpCount] = useState<number>(100);
  const [toppingUp, setToppingUp] = useState<boolean>(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4200);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, settlementData] = await Promise.all([
        fetchAdminCouponsDashboard(),
        fetchAdminRazorpaySettlements().catch(() => null),
      ]);
      setDashboard(data);
      if (data.gpayPartnerProfile) {
        setPartnerForm(data.gpayPartnerProfile);
      }
      if (settlementData) {
        setRazorpaySettlements(settlementData);
      }
      if (onCountChange) {
        onCountChange(data.campaigns.length);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load coupon campaigns.');
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCopy = (value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedText(value);
    window.setTimeout(() => {
      setCopiedText((prev) => (prev === value ? null : prev));
    }, 1800);
  };

  const handleSavePartnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerForm) return;
    setSavingPartner(true);
    try {
      const updated = await updateGPayMerchantPartnerProfile(partnerForm);
      setPartnerForm(updated);
      showToast('success', 'Saved Vernunt Google Pay for Business Merchant Profile.');
    } catch (err: any) {
      showToast('error', err?.message || 'Could not save Google Pay Merchant profile.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleToggleGPay = async (campaign: AdminCouponCampaign) => {
    const nextValue = !campaign.includeInGPay;
    setMutatingId(campaign.id);
    try {
      const updated = await updateAdminCouponCampaign(campaign.id, { includeInGPay: nextValue });
      setDashboard((prev) => {
        if (!prev) return prev;
        const campaigns = prev.campaigns.map((c) => (c.id === updated.id ? updated : c));
        return { ...prev, campaigns };
      });
      await loadDashboard();
      showToast(
        'success',
        nextValue
          ? `${campaign.code} is now INCLUDED in Google Pay Merchant CSV & Partner Offer Feed.`
          : `${campaign.code} is now EXCLUDED from Google Pay Merchant exports.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Could not update Google Pay eligibility.');
    } finally {
      setMutatingId(null);
    }
  };

  const handleToggleActive = async (campaign: AdminCouponCampaign) => {
    setMutatingId(campaign.id);
    try {
      await updateAdminCouponCampaign(campaign.id, { isActive: !campaign.isActive });
      await loadDashboard();
      showToast('success', `${campaign.code} ${campaign.isActive ? 'paused' : 'activated'}.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update coupon status.');
    } finally {
      setMutatingId(null);
    }
  };

  const handleDeleteCampaign = async (campaign: AdminCouponCampaign) => {
    setMutatingId(campaign.id);
    try {
      await deleteAdminCouponCampaign(campaign.id);
      if (inspectCampaign?.id === campaign.id) {
        setInspectCampaign(null);
      }
      await loadDashboard();
      showToast('success', `Deleted coupon campaign ${campaign.code}.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete campaign.');
    } finally {
      setMutatingId(null);
    }
  };

  const handleExportCsv = async (campaignId?: string) => {
    setExportingCsv(true);
    try {
      await downloadGPayCouponsCsv(campaignId);
      showToast(
        'success',
        campaignId
          ? 'Downloaded Google Pay Merchant CSV for this campaign.'
          : 'Downloaded Google Pay Merchant CSV with all GPay-included active coupons.'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Could not export Google Pay CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportPartnerKit = async () => {
    setExportingKit(true);
    try {
      await downloadGPayPartnerKitJson();
      showToast('success', 'Downloaded Google Pay Merchant Partnership Offer Kit JSON.');
    } catch (err: any) {
      showToast('error', err?.message || 'Could not export Google Pay Partner Kit JSON.');
    } finally {
      setExportingKit(false);
    }
  };

  const openInspector = async (campaign: AdminCouponCampaign) => {
    setInspectCampaign(campaign);
    setInspectLoading(true);
    try {
      const res = await fetchBatchCodesPreview(campaign.id, 100);
      setInspectCodes(res.codes || []);
      setInspectTotal(res.total || 0);
    } catch (err: any) {
      showToast('error', err?.message || 'Could not load batch codes.');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleTopUpBatch = async () => {
    if (!inspectCampaign) return;
    setToppingUp(true);
    try {
      const updated = await generateMoreBatchCodes(inspectCampaign.id, topUpCount);
      setInspectCampaign(updated);
      const res = await fetchBatchCodesPreview(updated.id, 100);
      setInspectCodes(res.codes || []);
      setInspectTotal(res.total || 0);
      await loadDashboard();
      showToast('success', `Generated ${topUpCount} fresh single-use codes for ${updated.code}.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to top up batch.');
    } finally {
      setToppingUp(false);
    }
  };

  const resetCreateForm = () => {
    setFormTitle('');
    setFormMode('unique_batch');
    setFormCode('');
    setFormBatchSize(100);
    setFormDiscountType('fixed_cart');
    setFormAmount(150);
    setFormMinSpend(499);
    setFormMaxDiscount('');
    setFormMaxRedemptions('');
    setFormScope('both');
    setFormIncludeInGPay(true);
    setFormDescription('');
    const d = new Date();
    d.setDate(d.getDate() + 90);
    setFormExpiresAt(d.toISOString().slice(0, 10));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = formCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanedCode.length < 3) {
      showToast('error', 'Enter a code or batch prefix with at least 3 alphanumeric characters.');
      return;
    }

    setSubmittingCreate(true);
    try {
      const result = await createAdminCouponCampaign({
        title: formTitle.trim() || `${cleanedCode} Offer`,
        mode: formMode,
        code: cleanedCode,
        discountType: formDiscountType,
        amount: formDiscountType === 'free_shipping' ? 0 : Number(formAmount),
        minSpend: Math.max(0, Number(formMinSpend) || 0),
        maxDiscount:
          formDiscountType === 'percentage' && formMaxDiscount.trim()
            ? Number(formMaxDiscount)
            : undefined,
        maxRedemptions:
          formMode === 'shared' && formMaxRedemptions.trim()
            ? Number(formMaxRedemptions)
            : undefined,
        description:
          formDescription.trim() ||
          formatCouponOfferSummary({
            discountType: formDiscountType,
            amount: Number(formAmount) || 0,
            maxDiscount: formMaxDiscount ? Number(formMaxDiscount) : undefined,
            minSpend: Number(formMinSpend) || 0,
          }),
        applicableTo: formScope,
        includeInGPay: formIncludeInGPay,
        expiresAt: formExpiresAt ? formExpiresAt : undefined,
        batchSize: formMode === 'unique_batch' ? Number(formBatchSize) : undefined,
      });

      await loadDashboard();
      setIsCreateOpen(false);
      resetCreateForm();
      showToast(
        'success',
        formMode === 'unique_batch'
          ? `Created batch ${result.campaign.code} with ${result.generatedCount} unique codes (${
              formIncludeInGPay ? 'Included in Google Pay' : 'Excluded from Google Pay'
            }).`
          : `Created coupon ${result.campaign.code} (${
              formIncludeInGPay ? 'Included in Google Pay' : 'Excluded from Google Pay'
            }).`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Could not create coupon.');
    } finally {
      setSubmittingCreate(false);
    }
  };

  const campaigns = useMemo(() => dashboard?.campaigns ?? [], [dashboard]);

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (filterView === 'gpay_included' && !c.includeInGPay) return false;
      if (filterView === 'gpay_excluded' && c.includeInGPay) return false;
      if (filterView === 'unique_batch' && c.mode !== 'unique_batch') return false;
      if (filterView === 'shared' && c.mode !== 'shared') return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [campaigns, filterView, searchQuery]);

  const sampleDeepLink = useMemo(() => {
    const firstGPay = campaigns.find((c) => c.includeInGPay && c.isActive);
    const sampleCode = firstGPay?.mode === 'shared' ? firstGPay.code : 'GPAY150';
    const origin =
      partnerForm?.websiteUrl?.replace(/\/$/, '') ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://app.vernunt.com');
    return `${origin}/?coupon=${encodeURIComponent(sampleCode)}&utm_source=gpay_rewards`;
  }, [campaigns, partnerForm?.websiteUrl]);

  const scopeLabel = (scope: CouponScope) => {
    if (scope === 'both') return 'Store & Events';
    if (scope === 'store') return 'Store Only';
    return 'Events Only';
  };

  if (loading && !dashboard) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
        <RefreshCw className="w-5 h-5 animate-spin text-teal-700 mx-auto" />
        <p className="text-xs font-semibold text-slate-600">Loading Coupons &amp; Google Pay Merchant Hub...</p>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Unable to load Coupons &amp; Google Pay Partner Hub</h3>
            <p className="text-xs text-slate-600 mt-0.5">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    );
  }

  const kpis = dashboard?.kpis;

  return (
    <div className="space-y-4">
      {/* Inline notification banner */}
      {toast && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            GPay Partner Campaigns
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis?.gpayIncludedCampaigns ?? 0}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              of {kpis?.totalCampaigns ?? 0} total
            </span>
          </div>
          <div className="mt-1 text-[11px] text-emerald-700 font-medium">
            {kpis?.totalGPayIncludedCodes ?? 0} exportable codes · {kpis?.gpayExcludedCampaigns ?? 0} excluded
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Unique Scratch-Card Pool
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-teal-700">
              {kpis?.availableGPayUniqueCodes ?? 0}
            </span>
            <span className="text-xs text-slate-500">single-use codes</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Ready to upload to Google Pay Offers
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Shared GPay Promos
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis?.sharedGPayCodes ?? 0}
            </span>
            <span className="text-xs text-slate-500">active shared codes</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Reusable across Google Pay campaigns
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Total Redemptions
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis?.totalRedemptions ?? 0}
            </span>
            <span className="text-xs text-slate-500">Store &amp; Events</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Auto-applied from Google Pay deep links
          </div>
        </div>
      </div>

      {/* Action Header + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Coupons &amp; Google Pay for Business Merchant Partnership
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose which Vernunt coupon codes are included for Google Pay Scratch-Card distribution when GPay users send money.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadDashboard}
              className="px-2.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
              title="Refresh coupon ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={exportingKit}
              onClick={handleExportPartnerKit}
              className="px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <FileJson className="w-3.5 h-3.5 text-teal-700" />
              {exportingKit ? 'Exporting...' : 'Partner Kit JSON'}
            </button>
            <button
              type="button"
              disabled={exportingCsv}
              onClick={() => handleExportCsv()}
              className="px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-teal-700" />
              {exportingCsv ? 'Exporting...' : 'Export GPay CSV'}
            </button>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              New Coupon / Batch
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
            {(
              [
                { id: 'all', label: `All (${campaigns.length})` },
                { id: 'gpay_included', label: `GPay Included (${kpis?.gpayIncludedCampaigns ?? 0})` },
                { id: 'gpay_excluded', label: `GPay Excluded (${kpis?.gpayExcludedCampaigns ?? 0})` },
                { id: 'unique_batch', label: 'Unique Batches' },
                { id: 'shared', label: 'Shared Codes' },
              ] as { id: FilterView; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterView(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  filterView === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, title, description..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-teal-600"
            />
          </div>
        </div>
      </div>

      {/* High-Density Campaigns Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10.5px] tracking-wide">
                <th className="py-3 px-4">Code / Campaign</th>
                <th className="py-3 px-4">Offer &amp; Min Spend</th>
                <th className="py-3 px-4">Redeem Scope</th>
                <th className="py-3 px-4">Pool &amp; Usage</th>
                <th className="py-3 px-4">Google Pay Partner Feed</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-xs">
                    No coupon campaigns match your current filter.
                  </td>
                </tr>
              ) : (
                filteredCampaigns.map((c) => {
                  const isBusy = mutatingId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {c.mode === 'unique_batch' ? `${c.code}-XXXX` : c.code}
                          </span>
                          <span className="text-[10.5px] text-slate-500 font-medium">
                            · {c.mode === 'unique_batch' ? 'Unique Batch' : 'Shared'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate max-w-[230px]">
                          {c.title}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900 tabular-nums">
                          {c.discountType === 'free_shipping'
                            ? 'Free Shipping'
                            : c.discountType === 'percentage'
                              ? `${c.amount}% Off${c.maxDiscount ? ` (cap ₹${c.maxDiscount})` : ''}`
                              : `₹${c.amount} Off`}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          Min ₹{(c.minSpend || 0).toLocaleString('en-IN')}
                          {c.expiresAt ? ` · Exp ${c.expiresAt.slice(0, 10)}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {scopeLabel(c.applicableTo)}
                      </td>

                      <td className="py-3 px-4 font-mono tabular-nums text-[11px]">
                        {c.mode === 'unique_batch' ? (
                          <div>
                            <div className="text-slate-900 font-semibold">
                              {c.stats.availableCodes} avail / {c.stats.totalCodes}
                            </div>
                            <div className="text-slate-500">
                              {c.stats.redeemedCodes} redeemed
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="text-slate-900 font-semibold">
                              {c.usageCount} used{c.maxRedemptions ? ` / ${c.maxRedemptions}` : ''}
                            </div>
                            <div className="text-slate-500">Multi-use promo</div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleGPay(c)}
                          role="switch"
                          aria-checked={c.includeInGPay}
                          className="inline-flex items-center gap-2 text-left group disabled:opacity-50"
                          title={
                            c.includeInGPay
                              ? 'Included in Google Pay Partner CSV & JSON Offer Feed — click to exclude'
                              : 'Excluded from Google Pay Partner exports — click to include'
                          }
                        >
                          <span
                            className={`w-8 h-4.5 rounded-full transition-colors relative inline-flex items-center ${
                              c.includeInGPay ? 'bg-teal-700' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transform transition-transform ${
                                c.includeInGPay ? 'translate-x-4' : 'translate-x-0.5'
                              }`}
                            />
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              c.includeInGPay ? 'text-teal-800' : 'text-slate-500'
                            }`}
                          >
                            {c.includeInGPay ? 'Included' : 'Excluded'}
                          </span>
                        </button>
                      </td>

                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleActive(c)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold disabled:opacity-50"
                          title="Click to pause or resume campaign"
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              c.isExpired
                                ? 'bg-amber-500'
                                : c.isActive
                                  ? 'bg-emerald-600'
                                  : 'bg-slate-400'
                            }`}
                          />
                          <span className="text-slate-700">
                            {c.isExpired ? 'Expired' : c.isActive ? 'Active' : 'Paused'}
                          </span>
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {c.mode === 'unique_batch' ? (
                            <button
                              type="button"
                              onClick={() => openInspector(c)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded-md transition"
                              title="Inspect unique codes & top-up batch"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleCopy(c.code)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded-md transition"
                              title="Copy coupon code"
                            >
                              {copiedText === c.code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}

                          {c.includeInGPay && (
                            <button
                              type="button"
                              onClick={() => handleExportCsv(c.id)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded-md transition"
                              title="Export Google Pay CSV for this campaign"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteCampaign(c)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition disabled:opacity-40"
                            title="Delete campaign"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Bank-Verified Razorpay Checkout & Settlements Desk */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold tracking-wide uppercase">
                Razorpay Checkout
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  razorpaySettlements?.config.configured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {razorpaySettlements?.config.configured
                  ? razorpaySettlements.config.isLiveKey
                    ? 'Live Key Connected · Google Pay / UPI Priority'
                    : 'Razorpay Key Connected · Switch to rzp_live_ for Production'
                  : 'Action Required · Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in Settings → Secrets'}
              </span>
            </div>
            <h4 className="text-sm font-bold text-slate-900 mt-1">
              Bank-Verified Settlements &amp; Webhook Reconciliation
            </h4>
            <p className="text-[11px] text-slate-500">
              All Store, Events, Wallet, Specialist, and VIP checkouts require server-side HMAC-SHA256 + Razorpay capture verification before any order is confirmed. Merchant bank credentials stay hidden from customer checkout screens.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadDashboard()}
            className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Ledger
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Settled Revenue
            </span>
            <span className="mt-1 block text-base font-bold text-slate-900 tabular-nums">
              ₹{(razorpaySettlements?.summary.totalSettledRupees ?? 0).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Captured Orders
            </span>
            <span className="mt-1 block text-base font-bold text-emerald-700 tabular-nums">
              {razorpaySettlements?.summary.capturedOrders ?? 0}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Pending Bank Sync
            </span>
            <span className="mt-1 block text-base font-bold text-amber-700 tabular-nums">
              {razorpaySettlements?.summary.pendingOrders ?? 0}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Failed / Retried
            </span>
            <span className="mt-1 block text-base font-bold text-rose-700 tabular-nums">
              {razorpaySettlements?.summary.failedOrders ?? 0}
            </span>
          </div>
        </div>

        {/* Gateway & Webhook Readiness */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700">Razorpay API Key Status</span>
              <span className="font-mono text-[11px] text-slate-600">
                {razorpaySettlements?.config.keyIdMasked || 'Not Configured'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Configured exclusively via server environment secrets (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET). Set your settlement bank account inside your Razorpay Dashboard.
            </p>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700">Signed Webhook Endpoint</span>
              <span
                className={`text-[10px] font-semibold uppercase ${
                  razorpaySettlements?.config.webhookConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {razorpaySettlements?.config.webhookConfigured ? 'Secret Active' : 'Add RAZORPAY_WEBHOOK_SECRET'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <code className="text-[11px] font-mono text-slate-700 truncate">
                {razorpaySettlements?.config.webhookEndpoint || '/api/payments/webhook'}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(razorpaySettlements?.config.webhookEndpoint || '/api/payments/webhook')}
                className="px-2 py-0.5 text-[10px] font-semibold border border-slate-200 rounded hover:bg-slate-50 text-slate-700 shrink-0 cursor-pointer"
              >
                {copiedText === (razorpaySettlements?.config.webhookEndpoint || '/api/payments/webhook')
                  ? 'Copied'
                  : 'Copy'}
              </button>
            </div>
            <p className="text-[10.5px] text-slate-500">
              Subscribe to <span className="font-mono">payment.captured</span>, <span className="font-mono">order.paid</span>, and <span className="font-mono">payment.failed</span> in Razorpay Dashboard.
            </p>
          </div>
        </div>

        {/* Recent Verified Orders Table */}
        {razorpaySettlements && razorpaySettlements.recentOrders.length > 0 && (
          <div className="pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold text-slate-700 mb-2">
              Recent Bank-Verified Razorpay Transactions
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                    <th className="py-2 px-3">Order ID</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3">Amount</th>
                    <th className="py-2 px-3">Payment ID / Bank RRN</th>
                    <th className="py-2 px-3">Method</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {razorpaySettlements.recentOrders.slice(0, 10).map((ord) => (
                    <tr key={ord.order_id}>
                      <td className="py-2 px-3 font-mono text-slate-700">{ord.order_id}</td>
                      <td className="py-2 px-3 text-slate-800 truncate max-w-[200px]">{ord.description}</td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-900 tabular-nums">
                        ₹{ord.amountRupees.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600">
                        <div>{ord.payment_id || 'Awaiting capture'}</div>
                        {ord.bankRrn && (
                          <div className="text-[10px] text-slate-400">RRN: {ord.bankRrn}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-700 uppercase text-[10px] font-semibold">
                        {ord.upiApp || ord.method || 'UPI'}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold uppercase text-[9.5px] ${
                            ord.status === 'captured'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ord.status === 'failed'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {ord.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 2-Column Google Pay for Business / Merchant Partnership Onboarding Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Vernunt Google Pay for Business Merchant Profile */}
        {partnerForm && (
          <form
            onSubmit={handleSavePartnerProfile}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-700" />
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    Google Pay for Business — Merchant Partnership Profile
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Included in your exported Partner Kit JSON for Google Pay Brand Offers onboarding.
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPartner}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3 h-3" />
                {savingPartner ? 'Saving...' : 'Save Profile'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Legal Business Name
                </label>
                <input
                  type="text"
                  value={partnerForm.legalBusinessName}
                  onChange={(e) => setPartnerForm({ ...partnerForm, legalBusinessName: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Google Pay Merchant ID (from Business Console)
                </label>
                <input
                  type="text"
                  value={partnerForm.gpayMerchantId}
                  onChange={(e) => setPartnerForm({ ...partnerForm, gpayMerchantId: e.target.value })}
                  placeholder="e.g. BCR2DN4T..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Google Pay Business UPI VPA
                </label>
                <input
                  type="text"
                  value={partnerForm.businessUpiVpa}
                  onChange={(e) => setPartnerForm({ ...partnerForm, businessUpiVpa: e.target.value })}
                  placeholder="e.g. vernunt@okicici"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Registered GSTIN
                </label>
                <input
                  type="text"
                  value={partnerForm.gstin}
                  onChange={(e) => setPartnerForm({ ...partnerForm, gstin: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Live Store / Redemption Domain
                </label>
                <input
                  type="url"
                  value={partnerForm.websiteUrl}
                  onChange={(e) => setPartnerForm({ ...partnerForm, websiteUrl: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Partnership Onboarding Status
                </label>
                <select
                  value={partnerForm.onboardingStatus}
                  onChange={(e) =>
                    setPartnerForm({
                      ...partnerForm,
                      onboardingStatus: e.target.value as GPayMerchantPartnerProfile['onboardingStatus'],
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-semibold"
                >
                  <option value="not_applied">1. Preparing Coupon Batches</option>
                  <option value="submitted_gpay_console">2. Registered on Google Pay Business Console</option>
                  <option value="partner_review">3. Scratch-Card Offer Under GPay Partner Review</option>
                  <option value="live_on_gpay">4. Live in Google Pay Rewards App</option>
                </select>
              </div>
            </div>
          </form>
        )}

        {/* Right: Official Google Pay Scratch-Card Onboarding Checklist & Deep-Link */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              <h4 className="text-xs font-bold text-slate-900">
                Onboard Vernunt Scratch Cards on Google Pay
              </h4>
            </div>
            <a
              href="https://pay.google.com/business/console"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1"
            >
              GPay Console <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="space-y-2 text-[11.5px] text-slate-600 leading-relaxed">
            <div className="flex items-start gap-2">
              <span className="font-mono font-bold text-teal-700">1.</span>
              <span>
                Verify Vernunt on the{' '}
                <a
                  href="https://pay.google.com/business/console"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal-700 font-semibold underline"
                >
                  Google Pay &amp; Wallet Business Console
                </a>{' '}
                with PAN, GSTIN, and bank KYC to receive your Merchant ID, then paste it on the left.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="font-mono font-bold text-teal-700">2.</span>
              <span>
                Generate a <strong>Unique Single-Use Bulk Batch</strong> (e.g. 500–1,000 codes) with{' '}
                <strong>Include in Google Pay</strong> enabled and click <strong>Export GPay CSV</strong> or{' '}
                <strong>Partner Kit JSON</strong>.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="font-mono font-bold text-teal-700">3.</span>
              <span>
                Submit the exported coupon CSV + auto-apply redemption URL below to Google Pay India Brand Offers (or an authorized Google Pay scratch-card distribution partner) so GPay users receive Vernunt scratch cards after sending money on GPay.
              </span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                Google Pay Redemption Deep Link (Auto-Applies on Vernunt)
              </span>
              <button
                type="button"
                onClick={() => handleCopy(sampleDeepLink)}
                className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1"
              >
                {copiedText === sampleDeepLink ? (
                  <>
                    <Check className="w-3 h-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <div className="font-mono text-[11px] text-slate-800 break-all select-all">
              {sampleDeepLink}
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODAL: CREATE COUPON / BULK BATCH (WITH GPAY INCLUDE/EXCLUDE TOGGLE)  */}
      {/* ===================================================================== */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-coupon-heading"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden my-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 id="create-coupon-heading" className="text-sm font-bold text-slate-900">
                  Create Coupon Code or Bulk Batch
                </h3>
                <p className="text-[11px] text-slate-500">
                  Configure redemption scope and Google Pay Merchant Partnership distribution.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Coupon Type Selector: Unique Bulk Batch vs Shared */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormMode('unique_batch')}
                  className={`p-3 rounded-lg border text-left transition ${
                    formMode === 'unique_batch'
                      ? 'border-teal-700 bg-teal-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Layers className="w-3.5 h-3.5 text-teal-700" />
                    Unique Bulk Batch
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    10–1,000 single-use codes for GPay scratch cards
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setFormMode('shared')}
                  className={`p-3 rounded-lg border text-left transition ${
                    formMode === 'shared'
                      ? 'border-teal-700 bg-teal-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Tag className="w-3.5 h-3.5 text-teal-700" />
                    Shared Promo Code
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Single reusable code (e.g. GPAY150)
                  </p>
                </button>
              </div>

              {/* Prominent Google Pay Include / Exclude Option */}
              <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                    Google Pay Scratch-Card Distribution
                  </span>
                  <span className="text-[10.5px] font-mono text-slate-500">Required choice</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                      formIncludeInGPay
                        ? 'border-teal-700 bg-white'
                        : 'border-slate-200 bg-white/60 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="includeInGPay"
                      checked={formIncludeInGPay}
                      onChange={() => setFormIncludeInGPay(true)}
                      className="mt-0.5 accent-teal-700"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">Include in Google Pay</div>
                      <div className="text-[10.5px] text-slate-500 leading-snug">
                        Exports in Google Pay Merchant CSV &amp; Partner Offer Kit JSON.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                      !formIncludeInGPay
                        ? 'border-slate-900 bg-white'
                        : 'border-slate-200 bg-white/60 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="includeInGPay"
                      checked={!formIncludeInGPay}
                      onChange={() => setFormIncludeInGPay(false)}
                      className="mt-0.5 accent-slate-900"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">Exclude from Google Pay</div>
                      <div className="text-[10.5px] text-slate-500 leading-snug">
                        Direct Vernunt checkout only; excluded from GPay partner exports.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Code / Prefix + Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {formMode === 'unique_batch' ? 'Batch Prefix *' : 'Coupon Code *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder={formMode === 'unique_batch' ? 'e.g. VERGPAY' : 'e.g. GPAY200'}
                    className="w-full px-3 py-2 text-xs font-mono font-bold uppercase border border-slate-300 rounded-lg focus:outline-hidden focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Campaign Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Google Pay Festive Reward"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:border-teal-600"
                  />
                </div>
              </div>

              {/* Discount Type, Amount, Batch Size / Max Uses */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Discount Type
                  </label>
                  <select
                    value={formDiscountType}
                    onChange={(e) => setFormDiscountType(e.target.value as CouponDiscountType)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-hidden focus:border-teal-600"
                  >
                    <option value="fixed_cart">Flat ₹ Off</option>
                    <option value="percentage">Percentage (%)</option>
                    <option value="free_shipping">Free Shipping</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {formDiscountType === 'percentage' ? 'Discount (%)' : 'Discount Value (₹)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={formDiscountType === 'percentage' ? 100 : 25000}
                    disabled={formDiscountType === 'free_shipping'}
                    value={formDiscountType === 'free_shipping' ? 0 : formAmount}
                    onChange={(e) => setFormAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>

                {formMode === 'unique_batch' ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Batch Size (1–1000)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={formBatchSize}
                      onChange={(e) => setFormBatchSize(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Max Uses (optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formMaxRedemptions}
                      onChange={(e) => setFormMaxRedemptions(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Min Spend, Scope, Expiry */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Min Spend (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formMinSpend}
                    onChange={(e) => setFormMinSpend(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Redeemable On
                  </label>
                  <select
                    value={formScope}
                    onChange={(e) => setFormScope(e.target.value as CouponScope)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="both">Store &amp; Events</option>
                    <option value="store">Vernunt Store Only</option>
                    <option value="events">Events Only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={formExpiresAt}
                    onChange={(e) => setFormExpiresAt(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {formDiscountType === 'percentage' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Max Discount Cap ₹ (optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formMaxDiscount}
                    onChange={(e) => setFormMaxDiscount(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Customer Offer Description
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="e.g. Flat ₹150 off Montessori toys or Bengaluru kids events"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold transition disabled:opacity-50"
                >
                  {submittingCreate
                    ? 'Creating...'
                    : formMode === 'unique_batch'
                      ? `Generate ${formBatchSize} Unique Codes`
                      : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: INSPECT UNIQUE BATCH CODES & TOP-UP                            */}
      {/* ===================================================================== */}
      {inspectCampaign && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-mono">
                  {inspectCampaign.code} · {inspectCampaign.title}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Showing {inspectCodes.length} of {inspectTotal} unique single-use codes ·{' '}
                  {inspectCampaign.includeInGPay ? 'Included in Google Pay' : 'Excluded from Google Pay'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectCampaign(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close batch inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top-up & Export Bar */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-700">Top-up codes:</label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={topUpCount}
                  onChange={(e) => setTopUpCount(Number(e.target.value))}
                  className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded-md bg-white"
                />
                <button
                  type="button"
                  disabled={toppingUp}
                  onClick={handleTopUpBatch}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-xs font-semibold disabled:opacity-50"
                >
                  {toppingUp ? 'Generating...' : '+ Generate'}
                </button>
              </div>

              {inspectCampaign.includeInGPay && (
                <button
                  type="button"
                  onClick={() => handleExportCsv(inspectCampaign.id)}
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 rounded-md text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-teal-700" />
                  Export Batch GPay CSV
                </button>
              )}
            </div>

            <div className="overflow-y-auto flex-1">
              {inspectLoading ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading batch codes...</div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-semibold text-slate-500 sticky top-0">
                      <th className="py-2 px-4">Code</th>
                      <th className="py-2 px-4">Status</th>
                      <th className="py-2 px-4">Redemption</th>
                      <th className="py-2 px-4 text-right">Deep Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inspectCodes.map((entry) => {
                      const origin =
                        partnerForm?.websiteUrl?.replace(/\/$/, '') ||
                        (typeof window !== 'undefined' ? window.location.origin : '');
                      const deepLink = `${origin}/?coupon=${encodeURIComponent(entry.code)}&utm_source=gpay_rewards`;
                      return (
                        <tr key={entry.code} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4 font-mono font-bold text-slate-900">{entry.code}</td>
                          <td className="py-2 px-4">
                            <span
                              className={`text-[11px] font-semibold ${
                                entry.status === 'available'
                                  ? 'text-teal-700'
                                  : entry.status === 'issued_gpay'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {entry.status === 'available'
                                ? 'Available for GPay'
                                : entry.status === 'issued_gpay'
                                  ? 'Allocated'
                                  : 'Redeemed'}
                            </span>
                          </td>
                          <td className="py-2 px-4 text-[11px] text-slate-500 font-mono">
                            {entry.redeemedOrderId
                              ? `Order ${entry.redeemedOrderId} (${entry.redeemedChannel || ''})`
                              : 'Unclaimed'}
                          </td>
                          <td className="py-2 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleCopy(deepLink)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:text-teal-900"
                            >
                              {copiedText === deepLink ? (
                                <>
                                  <Check className="w-3 h-3" /> Copied
                                </>
                              ) : (
                                <>
                                  <ExternalLink className="w-3 h-3" /> Copy Link
                                </>
                              )}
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
      )}
    </div>
  );
};
