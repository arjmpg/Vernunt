import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  Truck,
  XCircle,
  AlertCircle,
  Save,
  IndianRupee,
  MapPin,
  Globe2,
} from 'lucide-react';
import {
  adminReviewSwapRentListing,
  adminUpdateListingShipping,
  adminUpdateSwapRentLogistics,
  adminUpdateSwapRentShippingSettings,
  cancelRentalRazorpaySubscription,
  fetchAdminSwapRentOverview,
  type AdminSwapRentListing,
  type AdminSwapRentRequest,
  type NonBangaloreCitySummary,
  type NonBangaloreVisitRecord,
  type SwapRentNotificationLog,
  type VernuntLogisticsStatus,
} from '../../utils/swapRentApi';
import { VernuntInspectorPortal } from './VernuntInspectorPortal';
import {
  formatAvailabilityLabel,
  formatSwapWorthRange,
  isQuoteBuyable,
  isQuoteRentable,
  isQuoteSwappable,
} from './SwapRentProductPage';

const LOGISTICS_STAGE_OPTIONS: { value: VernuntLogisticsStatus; label: string }[] = [
  { value: 'PICKUP_SCHEDULED', label: 'Pickup Scheduled' },
  { value: 'PICKED_UP', label: 'Picked Up' },
  { value: 'QUALITY_CHECKED', label: 'Quality Checked' },
  { value: 'SHIPPED_TO_USER', label: 'Shipped to User' },
  { value: 'DELIVERED', label: 'Delivered' },
];

export const AdminSwapRentDesk: React.FC = () => {
  const [subTab, setSubTab] = useState<'listings' | 'inspector' | 'logistics' | 'notifications' | 'locations'>('listings');
  const [listings, setListings] = useState<AdminSwapRentListing[]>([]);
  const [requests, setRequests] = useState<AdminSwapRentRequest[]>([]);
  const [notifications, setNotifications] = useState<SwapRentNotificationLog[]>([]);
  const [nonBangaloreVisits, setNonBangaloreVisits] = useState<NonBangaloreVisitRecord[]>([]);
  const [nonBangaloreCityBreakdown, setNonBangaloreCityBreakdown] = useState<NonBangaloreCitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [logisticsNotes, setLogisticsNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Global & per-listing shipping charge controls
  const [defaultSwapShipping, setDefaultSwapShipping] = useState<string>('99');
  const [defaultRentShipping, setDefaultRentShipping] = useState<string>('99');
  const [savingSettings, setSavingSettings] = useState(false);
  const [listingShippingDrafts, setListingShippingDrafts] = useState<
    Record<string, { swap: string; rent: string }>
  >({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminSwapRentOverview();
      setListings(data.listings || []);
      setRequests(data.requests || []);
      setNotifications(data.notifications || []);
      setNonBangaloreVisits(data.nonBangaloreVisits || []);
      setNonBangaloreCityBreakdown(data.nonBangaloreCityBreakdown || []);
      if (data.settings) {
        setDefaultSwapShipping(String(data.settings.swapShippingCharge ?? 99));
        setDefaultRentShipping(String(data.settings.rentShippingCharge ?? 99));
      }
      setListingShippingDrafts(() => {
        const next: Record<string, { swap: string; rent: string }> = {};
        for (const l of data.listings || []) {
          next[l.id] = {
            swap: String(l.swapShippingCharge ?? data.settings?.swapShippingCharge ?? 99),
            rent: String(l.rentShippingCharge ?? data.settings?.rentShippingCharge ?? 99),
          };
        }
        return next;
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load Swap & Rent Vernunt data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSaveGlobalShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMsg(null);
    try {
      const swapVal = Math.max(0, Math.round(Number(defaultSwapShipping) || 0));
      const rentVal = Math.max(0, Math.round(Number(defaultRentShipping) || 0));
      const res = await adminUpdateSwapRentShippingSettings({
        swapShippingCharge: swapVal,
        rentShippingCharge: rentVal,
      });
      setStatusMsg({ type: 'success', text: res.message });
      await loadOverview();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save shipping charges.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveListingShipping = async (listingId: string) => {
    setBusyId(`ship-${listingId}`);
    setStatusMsg(null);
    try {
      const draft = listingShippingDrafts[listingId];
      const swapVal = Math.max(0, Math.round(Number(draft?.swap) || 0));
      const rentVal = Math.max(0, Math.round(Number(draft?.rent) || 0));
      const res = await adminUpdateListingShipping({
        listingId,
        swapShippingCharge: swapVal,
        rentShippingCharge: rentVal,
      });
      setStatusMsg({ type: 'success', text: res.message });
      await loadOverview();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update listing shipping charges.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewListing = async (
    listingId: string,
    action: 'APPROVED' | 'INFO_REQUESTED' | 'REJECTED'
  ) => {
    setBusyId(listingId);
    setStatusMsg(null);
    try {
      const draft = listingShippingDrafts[listingId];
      const res = await adminReviewSwapRentListing({
        listingId,
        action,
        adminNote: adminNotes[listingId]?.trim() || undefined,
        swapShippingCharge:
          draft && draft.swap !== '' ? Math.max(0, Math.round(Number(draft.swap) || 0)) : undefined,
        rentShippingCharge:
          draft && draft.rent !== '' ? Math.max(0, Math.round(Number(draft.rent) || 0)) : undefined,
      });
      setStatusMsg({ type: 'success', text: res.message });
      await loadOverview();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Review action failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleLogisticsUpdate = async (
    requestId: string,
    logisticsStatus: VernuntLogisticsStatus
  ) => {
    setBusyId(requestId);
    setStatusMsg(null);
    try {
      await adminUpdateSwapRentLogistics({
        requestId,
        logisticsStatus,
        logisticsNote: logisticsNotes[requestId]?.trim() || undefined,
      });
      setStatusMsg({
        type: 'success',
        text: `Logistics updated to ${logisticsStatus.replace(/_/g, ' ')}. Both families notified via SMS & Email.`,
      });
      await loadOverview();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Logistics update failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = listings.filter(
    (l) => l.status === 'PENDING_ADMIN_APPROVAL' || l.status === 'INFO_REQUESTED'
  ).length;
  const activeLogisticsCount = requests.filter((r) => r.status === 'ACCEPTED').length;
  const pendingQaCount = requests.filter(
    (r) =>
      r.stage2Inspection &&
      (r.stage2Inspection.status === 'PENDING' ||
        r.stage2Inspection.status === 'IN_PROGRESS' ||
        r.stage2Inspection.status === 'FAILED_DISCREPANCY')
  ).length;

  return (
    <div className="bg-white border border-[#c3c4c7] rounded-xs p-4 sm:p-5 space-y-5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dcdcde] pb-3.5">
        <div>
          <h2 className="text-base font-bold text-[#1d2327] flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#2271b1]" />
            Swap &amp; Rent Products — Vernunt Verification &amp; Logistics Desk
          </h2>
          <p className="text-xs text-[#646970] mt-0.5">
            Verify product listings, configure Swap &amp; Rent shipping charges, manage Vernunt sanitization &amp; delivery, and audit SMS + Email alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs border border-[#c3c4c7] bg-[#f6f7f7] hover:bg-[#f0f0f1] text-xs font-semibold text-[#2c3338] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Global Vernunt Shipping Charges Config */}
      <form
        onSubmit={handleSaveGlobalShipping}
        className="p-3.5 rounded-xs border border-[#c3c4c7] bg-[#f6f7f7] flex flex-col md:flex-row md:items-end justify-between gap-3"
      >
        <div>
          <p className="text-xs font-bold text-[#1d2327] flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[#2271b1]" />
            Default Shipping Charges (Swap &amp; Rent)
          </p>
          <p className="text-[11px] text-[#646970] mt-0.5">
            Applied automatically across products unless a custom per-product shipping charge is set below.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#2c3338] mb-1">
              Swap Shipping (₹)
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              value={defaultSwapShipping}
              onChange={(e) => setDefaultSwapShipping(e.target.value)}
              className="w-28 px-2.5 py-1.5 rounded-xs border border-[#8c8f94] bg-white text-xs font-bold text-[#1d2327] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#2c3338] mb-1">
              Rent Shipping (₹)
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              value={defaultRentShipping}
              onChange={(e) => setDefaultRentShipping(e.target.value)}
              className="w-28 px-2.5 py-1.5 rounded-xs border border-[#8c8f94] bg-white text-xs font-bold text-[#1d2327] tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xs bg-[#2271b1] hover:bg-[#135e96] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Saving...' : 'Save Shipping Charges'}
          </button>
        </div>
      </form>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('listings')}
          className={`px-3 py-1.5 rounded-xs text-xs font-bold border cursor-pointer ${
            subTab === 'listings'
              ? 'bg-[#2271b1] text-white border-[#2271b1]'
              : 'bg-[#f6f7f7] text-[#2c3338] border-[#c3c4c7]'
          }`}
        >
          Listings Approval Queue ({pendingCount} pending / {listings.length} total)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('inspector')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-bold border cursor-pointer ${
            subTab === 'inspector'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-[#f6f7f7] text-[#2c3338] border-[#c3c4c7]'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          Stage 2 Physical QA Inspector ({pendingQaCount} open)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logistics')}
          className={`px-3 py-1.5 rounded-xs text-xs font-bold border cursor-pointer ${
            subTab === 'logistics'
              ? 'bg-[#2271b1] text-white border-[#2271b1]'
              : 'bg-[#f6f7f7] text-[#2c3338] border-[#c3c4c7]'
          }`}
        >
          Vernunt Pickup &amp; Shipping ({activeLogisticsCount} active / {requests.length} requests)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('notifications')}
          className={`px-3 py-1.5 rounded-xs text-xs font-bold border cursor-pointer ${
            subTab === 'notifications'
              ? 'bg-[#2271b1] text-white border-[#2271b1]'
              : 'bg-[#f6f7f7] text-[#2c3338] border-[#c3c4c7]'
          }`}
        >
          SMS &amp; Email Dispatch Log ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('locations')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-bold border cursor-pointer ${
            subTab === 'locations'
              ? 'bg-rose-700 text-white border-rose-700'
              : 'bg-[#f6f7f7] text-[#2c3338] border-[#c3c4c7]'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          Non-Bangalore Visitor Log ({nonBangaloreVisits.length})
        </button>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-xs border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* SUBTAB 1: LISTINGS APPROVAL QUEUE */}
      {subTab === 'listings' && (
        <div className="space-y-4">
          {listings.length === 0 ? (
            <p className="text-xs text-[#646970] py-6 text-center">No Swap &amp; Rent listings yet.</p>
          ) : (
            listings.map((item) => {
              const shipDraft = listingShippingDrafts[item.id] || {
                swap: String(item.swapShippingCharge ?? defaultSwapShipping),
                rent: String(item.rentShippingCharge ?? defaultRentShipping),
              };
              const extraPhotos = item.additionalImages || [];
              return (
              <div
                key={item.id}
                className="border border-[#dcdcde] rounded-xs p-4 bg-[#fafafa] flex flex-col lg:flex-row gap-4"
              >
                <div className="w-full lg:w-44 shrink-0 space-y-1.5">
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-32 rounded-xs object-cover bg-slate-200"
                  />
                  {extraPhotos.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {extraPhotos.map((extraUrl, idx) => (
                        <img
                          key={`${item.id}-extra-${idx}`}
                          src={extraUrl}
                          alt={`${item.title} extra ${idx + 2}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-11 rounded-xs object-cover bg-slate-200 border border-[#dcdcde]"
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#2271b1]">
                        {item.brand || item.brandOrAuthor}
                      </p>
                      <h3 className="text-sm font-bold text-[#1d2327]">{item.title}</h3>
                      <p className="text-xs text-[#646970]">
                        {item.category} · {item.condition} · {item.gender || 'Unisex'} · Ages {item.ageGroup} ·{' '}
                        <strong className="text-[#1d2327]">
                          {formatAvailabilityLabel(
                            isQuoteSwappable(item),
                            isQuoteRentable(item),
                            isQuoteBuyable(item)
                          )}
                        </strong>{' '}
                        · MRP{' '}
                        <strong className="text-[#1d2327] tabular-nums">
                          ₹{item.mrp.toLocaleString('en-IN')}
                        </strong>
                        {isQuoteRentable(item) && (
                          <>
                            {' '}
                            · Rent{' '}
                            <strong className="text-[#2271b1] tabular-nums">
                              ₹{item.rentPrice.toLocaleString('en-IN')}/{item.rentPeriod}
                            </strong>
                          </>
                        )}
                        {isQuoteBuyable(item) && (item.buyPrice || 0) > 0 && (
                          <>
                            {' '}
                            · Buy{' '}
                            <strong className="text-emerald-700 tabular-nums">
                              ₹{(item.buyPrice || 0).toLocaleString('en-IN')}
                            </strong>
                          </>
                        )}
                        {isQuoteSwappable(item) && item.mrp > 0 && (
                          <>
                            {' '}
                            · Swap w/{' '}
                            <strong className="text-amber-800 tabular-nums">
                              {formatSwapWorthRange(item.mrp)}
                            </strong>
                          </>
                        )}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-xs text-[10px] font-bold uppercase ${
                        item.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.status === 'PENDING_ADMIN_APPROVAL'
                          ? 'bg-amber-100 text-amber-800'
                          : item.status === 'INFO_REQUESTED'
                          ? 'bg-indigo-100 text-indigo-800'
                          : item.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {item.status === 'APPROVED'
                        ? 'VERNUNT VERIFIED'
                        : item.status === 'PENDING_ADMIN_APPROVAL'
                        ? 'PENDING VERNUNT REVIEW'
                        : item.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-[#3c434a]">{item.description}</p>

                  {/* Stage 1 AI Pre-Screening Summary Strip */}
                  {(item.aiPreScreened || item.aiConditionGrade || item.expiryDate) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {item.aiPreScreened && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs bg-indigo-100 text-indigo-900 font-bold">
                          <Sparkles className="w-3 h-3" />
                          AI Pre-Screened
                        </span>
                      )}
                      {item.aiConditionGrade && (
                        <span className="px-2 py-0.5 rounded-xs bg-stone-200 text-stone-800 font-semibold">
                          AI Grade: {item.aiConditionGrade}
                        </span>
                      )}
                      {item.ecdAgeBracket && (
                        <span className="px-2 py-0.5 rounded-xs bg-sky-100 text-sky-900 font-semibold">
                          ECD {item.ecdAgeBracket}
                        </span>
                      )}
                      {item.expiryDate && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs bg-emerald-100 text-emerald-900 font-bold">
                          <CalendarClock className="w-3 h-3" />
                          OCR Exp: {item.expiryDate}
                          {item.batchNumber ? ` · Batch ${item.batchNumber}` : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Vernunt Internal Owner Contact Info for Follow-up */}
                  <div className="p-2.5 rounded-xs bg-white border border-[#dcdcde] flex flex-wrap items-center gap-4 text-[11px] text-[#3c434a]">
                    <span>
                      <strong>Owner (Vernunt Internal Contact):</strong> {item.ownerDisplayName}
                    </span>
                    {item.ownerEmail && (
                      <a
                        href={`mailto:${item.ownerEmail}`}
                        className="inline-flex items-center gap-1 text-[#2271b1] hover:underline"
                      >
                        <Mail className="w-3 h-3" /> {item.ownerEmail}
                      </a>
                    )}
                    {item.ownerPhone && (
                      <a
                        href={`tel:${item.ownerPhone}`}
                        className="inline-flex items-center gap-1 text-[#2271b1] hover:underline"
                      >
                        <Phone className="w-3 h-3" /> {item.ownerPhone}
                      </a>
                    )}
                  </div>

                  {/* Per-Listing Shipping Charges Editor */}
                  <div className="p-2.5 rounded-xs bg-white border border-[#dcdcde] flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold text-[#1d2327] inline-flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5 text-[#2271b1]" />
                      Shipping Charges:
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3c434a]">
                      Swap (₹)
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={shipDraft.swap}
                        onChange={(e) =>
                          setListingShippingDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...shipDraft, swap: e.target.value },
                          }))
                        }
                        className="w-20 px-2 py-1 rounded-xs border border-[#8c8f94] bg-white text-xs font-bold text-[#1d2327] tabular-nums"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3c434a]">
                      Rent (₹)
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={shipDraft.rent}
                        onChange={(e) =>
                          setListingShippingDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...shipDraft, rent: e.target.value },
                          }))
                        }
                        className="w-20 px-2 py-1 rounded-xs border border-[#8c8f94] bg-white text-xs font-bold text-[#1d2327] tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyId === `ship-${item.id}`}
                      onClick={() => handleSaveListingShipping(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xs border border-[#2271b1] text-[#2271b1] hover:bg-[#f0f6fc] text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      {busyId === `ship-${item.id}` ? 'Saving...' : 'Save Shipping'}
                    </button>
                  </div>

                  {/* Vernunt Review Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={adminNotes[item.id] ?? item.adminNote ?? ''}
                      onChange={(e) =>
                        setAdminNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Message to owner (e.g., Please share MRP bill or second angle photo)..."
                      className="flex-1 px-2.5 py-1.5 rounded-xs border border-[#8c8f94] bg-white text-xs text-[#1d2327]"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleReviewListing(item.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xs bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Vernunt Verify &amp; Live
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleReviewListing(item.id, 'INFO_REQUESTED')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xs bg-[#2271b1] hover:bg-[#135e96] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Request Details (SMS+Email)
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleReviewListing(item.id, 'REJECTED')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xs bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              );
            })
          )}
        </div>
      )}

      {/* SUBTAB 2: STAGE 2 PHYSICAL QA INSPECTOR PORTAL */}
      {subTab === 'inspector' && (
        <VernuntInspectorPortal
          requests={requests}
          onRefresh={loadOverview}
          onStatusMessage={(msg) => setStatusMsg(msg)}
        />
      )}

      {/* SUBTAB 3: VERNUNT LOGISTICS & REQUESTS */}
      {subTab === 'logistics' && (
        <div className="space-y-4">
          {requests.length === 0 ? (
            <p className="text-xs text-[#646970] py-6 text-center">No swap or rent requests recorded yet.</p>
          ) : (
            requests.map((req) => (
              <div key={req.id} className="border border-[#dcdcde] rounded-xs p-4 bg-[#fafafa] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase text-[#2271b1]">
                      {req.type === 'swap'
                        ? 'Swap Request'
                        : req.type === 'buy'
                        ? req.isNegotiated
                          ? 'Negotiated Buy Pre-Owned Offer'
                          : 'Buy Pre-Owned Order'
                        : req.isNegotiated
                        ? 'Negotiated Rent'
                        : 'Rent Request'}
                      {req.logisticsTrackingId ? ` · Tracking ${req.logisticsTrackingId}` : ''}
                    </p>
                    <h3 className="text-sm font-bold text-[#1d2327]">{req.targetTitle}</h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-xs text-[10px] font-bold uppercase ${
                      req.status === 'ACCEPTED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : req.status === 'AWAITING_PAYMENT'
                        ? 'bg-indigo-100 text-indigo-800'
                        : req.status === 'REJECTED'
                        ? 'bg-rose-100 text-rose-800'
                        : req.status === 'EXPIRED' ||
                          req.status === 'PAYMENT_EXPIRED' ||
                          req.status === 'CLOSED_ITEM_TAKEN'
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {req.status.replace(/_/g, ' ')} · {req.logisticsStatus.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Rent / Buy Timer / Reminder / Payment Metadata */}
                {(req.type === 'rent' || req.type === 'buy') && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#3c434a] bg-white border border-[#dcdcde] rounded-xs px-2.5 py-1.5">
                    <span>
                      <strong>Hourly Reminders:</strong> {req.remindersSent || 0}/{req.maxReminders || 24}
                    </span>
                    {req.decisionExpiresAt && req.status === 'PENDING' && (
                      <span>
                        <strong>24h Cutoff:</strong> {new Date(req.decisionExpiresAt).toLocaleString()}
                      </span>
                    )}
                    {req.paymentExpiresAt && req.status === 'AWAITING_PAYMENT' && (
                      <span className="text-indigo-700 font-semibold">
                        <strong>30m Pay Cutoff:</strong> {new Date(req.paymentExpiresAt).toLocaleTimeString()}
                      </span>
                    )}
                    {req.paymentStatus && req.paymentStatus !== 'NOT_APPLICABLE' && (
                      <span className={req.paymentStatus === 'PAID' ? 'text-emerald-700 font-semibold' : ''}>
                        <strong>Payment:</strong> {req.paymentStatus}
                        {req.paymentReference ? ` (${req.paymentReference})` : ''}
                      </span>
                    )}
                  </div>
                )}

                {/* Admin-Only Both Parties Contact (Strictly Hidden from End Users) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-2.5 rounded-xs bg-white border border-[#dcdcde]">
                    <p className="font-bold text-[#1d2327]">
                      Owner (User A): {req.targetOwnerDisplayName}
                    </p>
                    <p className="text-[#646970]">
                      {req.targetOwnerEmail || 'No email'} · {req.targetOwnerPhone || 'No phone'}
                    </p>
                    <p className="text-[#3c434a] mt-1">
                      Listed MRP ₹{req.targetMrp.toLocaleString('en-IN')}
                      {req.type === 'rent' ? ` · Listed Rent ₹${req.listedRentPrice}/${req.targetRentPeriod}` : ''}
                      {req.type === 'buy' ? ` · Listed Buy ₹${(req.listedBuyPrice || 0).toLocaleString('en-IN')}` : ''}
                    </p>
                  </div>

                  <div className="p-2.5 rounded-xs bg-white border border-[#dcdcde]">
                    <p className="font-bold text-[#1d2327]">
                      Requester (User B): {req.requesterDisplayName}
                    </p>
                    <p className="text-[#646970]">
                      {req.requesterEmail || 'No email'} · {req.requesterPhone || 'No phone'}
                    </p>
                    <p className="text-[#3c434a] mt-1">
                      {(() => {
                        const listedRent = req.listedRentPrice ?? 0;
                        const baseAmt =
                          (req.type === 'buy'
                            ? req.proposedBuyPrice || req.listedBuyPrice || 0
                            : req.type === 'rent'
                            ? req.proposedRentPrice || 0
                            : listedRent > 0
                            ? listedRent
                            : Math.round((req.targetMrp || 0) * 0.1)) || 0;
                        const inspAmt =
                          req.includeInspection === false
                            ? 0
                            : req.inspectionCharge ?? Math.round(baseAmt * 0.1);
                        const fulfAmt = req.fulfilmentCharge ?? Math.round(baseAmt * 0.1);
                        const shipAmt = req.shippingCharge || 0;
                        const totalAmt =
                          req.totalPayable ??
                          (req.type === 'swap' ? inspAmt + fulfAmt + shipAmt : baseAmt + inspAmt + fulfAmt + shipAmt);
                        const inspText =
                          req.includeInspection === false
                            ? 'Inspection Skipped'
                            : `Inspection (10%) ₹${inspAmt.toLocaleString('en-IN')}`;
                        if (req.type === 'swap') {
                          return `Offered: ${req.offeredTitle} (MRP ₹${(req.offeredMrp || 0).toLocaleString('en-IN')}) · ${inspText} · Fulfilment (10%) ₹${fulfAmt.toLocaleString('en-IN')} · Shipping ₹${shipAmt.toLocaleString('en-IN')} · Total ₹${totalAmt.toLocaleString('en-IN')} · Seller Fee ₹0`;
                        }
                        const label =
                          req.type === 'buy'
                            ? `Buy Offer ₹${baseAmt.toLocaleString('en-IN')}`
                            : `Quoted Rent ₹${baseAmt.toLocaleString('en-IN')}/${req.targetRentPeriod}`;
                        const payout = req.sellerPayout ?? baseAmt;
                        return `${label} + ${inspText} + Fulfilment (10%) ₹${fulfAmt.toLocaleString('en-IN')} + Shipping ₹${shipAmt.toLocaleString('en-IN')} = Total ₹${totalAmt.toLocaleString('en-IN')} · Seller Payout ₹${payout.toLocaleString('en-IN')} (0% fee)`;
                      })()}
                    </p>
                    {req.type === 'rent' && req.razorpaySubscriptionId && (
                      <div className="mt-2 pt-2 border-t border-[#e5e5e5] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-emerald-800 font-semibold">
                          Razorpay Auto-Pay: <strong>{req.razorpaySubscriptionId}</strong> · Status:{' '}
                          <strong className="uppercase">{req.razorpaySubscriptionStatus || 'active'}</strong> · Monthly: ₹
                          {(req.monthlyRecurringAmount || 0).toLocaleString('en-IN')}/mo · Cycles Paid:{' '}
                          {req.subscriptionPaidCycles || 1}
                        </span>
                        {req.razorpaySubscriptionStatus !== 'cancelled' &&
                          req.razorpaySubscriptionStatus !== 'completed' && (
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={async () => {
                                setBusyId(req.id);
                                try {
                                  const res = await cancelRentalRazorpaySubscription({
                                    requestId: req.id,
                                    cancelAtCycleEnd: false,
                                  });
                                  setStatusMsg({ type: 'success', text: res.message });
                                  await loadOverview();
                                } catch (err) {
                                  setStatusMsg({
                                    type: 'error',
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Could not cancel Razorpay subscription.',
                                  });
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="px-2 py-1 rounded-xs bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              Cancel Razorpay Auto-Pay
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                </div>

                {req.status === 'ACCEPTED' && (
                  <div className="pt-2 border-t border-[#dcdcde] space-y-2">
                    <input
                      type="text"
                      value={logisticsNotes[req.id] ?? req.logisticsNote ?? ''}
                      onChange={(e) =>
                        setLogisticsNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Vernunt courier / sanitization / delivery update note..."
                      className="w-full px-2.5 py-1.5 rounded-xs border border-[#8c8f94] bg-white text-xs text-[#1d2327]"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#1d2327] mr-1 inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-emerald-700" />
                        Update Shipment Stage:
                      </span>
                      {LOGISTICS_STAGE_OPTIONS.map((stage) => (
                        <button
                          key={stage.value}
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleLogisticsUpdate(req.id, stage.value)}
                          className={`px-2.5 py-1 rounded-xs text-[11px] font-bold border cursor-pointer ${
                            req.logisticsStatus === stage.value
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-[#2c3338] border-[#c3c4c7] hover:bg-[#f0f0f1]'
                          }`}
                        >
                          {stage.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBTAB 3: SMS & EMAIL NOTIFICATION AUDIT LOG */}
      {subTab === 'notifications' && (
        <div className="space-y-2.5">
          {notifications.length === 0 ? (
            <p className="text-xs text-[#646970] py-6 text-center">No Swap &amp; Rent alerts dispatched yet.</p>
          ) : (
            notifications.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xs border border-[#dcdcde] bg-[#fafafa] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#1d2327]">{log.subject}</span>
                    <span className="px-1.5 py-0.5 rounded-xs bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                      {log.recipientRole} · {log.recipientName}
                    </span>
                  </div>
                  <p className="text-[#3c434a] text-[11px]">{log.smsPreview}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <MessageSquare className="w-3 h-3" /> SMS {log.smsDispatched ? 'Sent' : 'Queued'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                    <Mail className="w-3 h-3" /> Email {log.emailDispatched ? 'Sent' : 'Logged'}
                  </span>
                  <span className="text-[#646970] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBTAB 5: NON-BANGALORE VISITOR LOCATION LOG & CITY DEMAND */}
      {subTab === 'locations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xs border border-[#dcdcde] bg-[#fafafa]">
              <p className="text-[11px] font-bold uppercase text-[#646970]">
                Total Non-Bangalore Visits
              </p>
              <p className="text-2xl font-extrabold text-[#1d2327] tabular-nums mt-1">
                {nonBangaloreVisits.length}
              </p>
            </div>
            <div className="p-3.5 rounded-xs border border-[#dcdcde] bg-[#fafafa]">
              <p className="text-[11px] font-bold uppercase text-[#646970]">
                Unique Cities Outside Bangalore
              </p>
              <p className="text-2xl font-extrabold text-rose-700 tabular-nums mt-1">
                {nonBangaloreCityBreakdown.length}
              </p>
            </div>
            <div className="p-3.5 rounded-xs border border-[#dcdcde] bg-[#fafafa]">
              <p className="text-[11px] font-bold uppercase text-[#646970]">
                Swap / Rent / Buy Clicks Outside BLR
              </p>
              <p className="text-2xl font-extrabold text-[#2271b1] tabular-nums mt-1">
                {nonBangaloreVisits.filter((v) => v.source === 'swap_rent_buy_click').length}
              </p>
            </div>
          </div>

          {nonBangaloreCityBreakdown.length > 0 && (
            <div className="border border-[#dcdcde] rounded-xs bg-white p-3.5 space-y-2.5">
              <h3 className="text-xs font-bold text-[#1d2327] flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-rose-700" />
                Top Cities Visiting From Outside Bangalore
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {nonBangaloreCityBreakdown.map((cityItem) => (
                  <div
                    key={cityItem.city}
                    className="p-2.5 rounded-xs border border-[#dcdcde] bg-[#fafafa] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#1d2327]">
                        {cityItem.city}
                        {cityItem.state ? `, ${cityItem.state}` : ''}
                      </p>
                      <p className="text-[11px] text-[#646970]">
                        Swap/Rent Clicks: {cityItem.swapRentClicks} · Waitlist: {cityItem.waitlistSignups}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-xs bg-rose-100 text-rose-800 font-extrabold text-xs tabular-nums">
                      {cityItem.totalVisits}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {nonBangaloreVisits.length === 0 ? (
            <p className="text-xs text-[#646970] py-6 text-center">
              No visitor logs from outside Bangalore recorded yet. Visits from other cities will appear here automatically.
            </p>
          ) : (
            <div className="overflow-x-auto border border-[#dcdcde] rounded-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f6f7f7] border-b border-[#dcdcde] text-[11px] font-bold text-[#2c3338]">
                    <th className="py-2 px-3">Date &amp; Time</th>
                    <th className="py-2 px-3">City / Locality</th>
                    <th className="py-2 px-3">State / Country</th>
                    <th className="py-2 px-3">Trigger</th>
                    <th className="py-2 px-3">Method</th>
                    <th className="py-2 px-3">User / IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dcdcde] bg-white">
                  {nonBangaloreVisits.map((visit) => (
                    <tr key={visit.id} className="hover:bg-[#fafafa]">
                      <td className="py-2 px-3 text-[11px] text-[#646970] whitespace-nowrap">
                        {new Date(visit.visitedAt).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-bold text-[#1d2327]">
                        {visit.city}
                        {visit.locality && visit.locality.toLowerCase() !== visit.city.toLowerCase()
                          ? ` (${visit.locality})`
                          : ''}
                        {visit.pincode ? ` · ${visit.pincode}` : ''}
                      </td>
                      <td className="py-2 px-3 text-[#3c434a]">
                        {[visit.state, visit.country].filter(Boolean).join(', ') || 'India'}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded-xs text-[10px] font-bold uppercase ${
                            visit.source === 'swap_rent_buy_click'
                              ? 'bg-amber-100 text-amber-900'
                              : visit.source === 'notify_waitlist'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-sky-100 text-sky-900'
                          }`}
                        >
                          {visit.source.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2 px-3 uppercase text-[10px] font-semibold text-[#646970]">
                        {visit.detectionMethod}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#3c434a]">
                        {visit.userName || visit.userEmail || visit.ip || 'Guest'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminSwapRentDesk;
