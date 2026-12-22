import React, { useEffect, useState } from 'react';
import {
  Wallet,
  AlertTriangle,
  CheckCircle2,
  Building,
  Clock,
  RefreshCw,
  IndianRupee,
  ShieldAlert,
  Send,
  Loader2,
  Calendar,
} from 'lucide-react';

interface VendorServiceBookingItem {
  id: string;
  orderNumber: string;
  productName: string;
  selectedPackage: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
  };
  appointmentDate?: string;
  appointmentTimeSlot?: string;
  selectedAddOns?: string[];
  totalBaseAmount: number;
  advancePaid50: number;
  expectedRemaining50: number;
  vendorHeldWalletAmount: number;
  reconciliationStatus: 'pending_delivery_submission' | 'submitted_and_settled';
  remainingAndCustomizationCharged?: number;
  finalTotalCharged100?: number;
  customizationNotes?: string;
  submittedAt?: string;
  bankSettlementStatus: 'held_in_wallet' | 'settled_to_bank';
  bankSettledAt?: string;
  bankSettlementReference?: string;
  confirmedAt: string;
}

interface VendorWalletSummary {
  heldInAppWalletTotal: number;
  settledToBankTotal: number;
  totalSubmittedCustomerBilling: number;
  unsubmittedCount: number;
  maxAllowedUnsubmitted: number;
  adminWarningThreshold: number;
  ordersPaused: boolean;
  nearThresholdWarning: boolean;
  pauseErrorMessage: string | null;
}

interface VendorServiceSettlementPanelProps {
  vendorPhone?: string;
  vendorId?: string;
  vendorEmail?: string;
  compactBannerOnly?: boolean;
  onJumpToSettlements?: () => void;
}

export const VendorServiceSettlementPanel: React.FC<VendorServiceSettlementPanelProps> = ({
  vendorPhone,
  vendorId,
  vendorEmail,
  compactBannerOnly = false,
  onJumpToSettlements,
}) => {
  const [loading, setLoading] = useState(false);
  const [bookings, setBookings] = useState<VendorServiceBookingItem[]>([]);
  const [walletSummary, setWalletSummary] = useState<VendorWalletSummary | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [remainingInputs, setRemainingInputs] = useState<Record<string, string>>({});
  const [notesInputs, setNotesInputs] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchBookings = async () => {
    if (!vendorPhone && !vendorId && !vendorEmail) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (vendorPhone) params.set('phone', vendorPhone);
      if (vendorId) params.set('vendorId', vendorId);
      if (vendorEmail) params.set('email', vendorEmail);
      const res = await fetch(`/api/marketplace/vendor-service-bookings?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data?.success) {
        const list: VendorServiceBookingItem[] = Array.isArray(data.bookings) ? data.bookings : [];
        setBookings(list);
        setWalletSummary(data.walletSummary || null);
        // Pre-fill expected remaining 50% for open orders
        setRemainingInputs((prev) => {
          const next = { ...prev };
          list.forEach((b) => {
            if (b.reconciliationStatus === 'pending_delivery_submission' && next[b.id] === undefined) {
              next[b.id] = String(b.expectedRemaining50 || 0);
            }
          });
          return next;
        });
      }
    } catch (err) {
      console.warn('[VendorServiceSettlementPanel] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [vendorPhone, vendorId, vendorEmail]);

  const handleSubmitFinalAmount = async (booking: VendorServiceBookingItem) => {
    setFeedback(null);
    const rawVal = remainingInputs[booking.id] ?? String(booking.expectedRemaining50 || 0);
    const parsedAmount = Number(rawVal);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid remaining 90% home-visit + customisation amount collected from the customer.',
      });
      return;
    }

    setSubmittingId(booking.id);
    try {
      const res = await fetch(
        `/api/marketplace/vendor-service-bookings/${encodeURIComponent(booking.id)}/submit-final-amount`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vendorPhone,
            vendorId,
            remainingAndCustomizationAmount: parsedAmount,
            customizationNotes: notesInputs[booking.id] || '',
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not submit final delivery charges.');
      }
      setFeedback({
        type: 'success',
        text: data.message || '100% billing submitted & payout released to your bank account!',
      });
      if (data.walletSummary) setWalletSummary(data.walletSummary);
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? data.booking : b)));
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Submission failed.' });
    } finally {
      setSubmittingId(null);
    }
  };

  // Compact global alert banner mode (always shown at top of Vendor Dashboard when paused or near 8-order limit)
  if (compactBannerOnly) {
    if (!walletSummary || (!walletSummary.ordersPaused && !walletSummary.nearThresholdWarning)) {
      return null;
    }
    return (
      <div
        className={`rounded-2xl p-4 border-2 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
          walletSummary.ordersPaused
            ? 'bg-rose-50 border-rose-400 text-rose-950'
            : 'bg-amber-50 border-amber-400 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-3">
          {walletSummary.ordersPaused ? (
            <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <h4 className="text-sm font-black">
              {walletSummary.ordersPaused
                ? `Orders Paused (${walletSummary.unsubmittedCount}/${walletSummary.maxAllowedUnsubmitted} Unsubmitted Delivery Orders)`
                : `Approaching Order Limit (${walletSummary.unsubmittedCount}/${walletSummary.maxAllowedUnsubmitted} Pending Delivery Submissions)`}
            </h4>
            <p className="text-xs leading-relaxed">
              {walletSummary.ordersPaused
                ? walletSummary.pauseErrorMessage
                : `You have ${walletSummary.unsubmittedCount} open orders without final 100% delivery billing submission. Submit completed orders (remaining 90% home-visit + customisations) before reaching ${walletSummary.maxAllowedUnsubmitted} orders to avoid automatic order pause and to settle your ₹${walletSummary.heldInAppWalletTotal.toLocaleString('en-IN')} app wallet balance to your bank account.`}
            </p>
          </div>
        </div>
        {onJumpToSettlements && (
          <button
            type="button"
            onClick={onJumpToSettlements}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white shrink-0 cursor-pointer ${
              walletSummary.ordersPaused
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            Submit Pending Orders →
          </button>
        )}
      </div>
    );
  }

  const pendingOrders = bookings.filter((b) => b.reconciliationStatus === 'pending_delivery_submission');
  const settledOrders = bookings.filter((b) => b.reconciliationStatus === 'submitted_and_settled');

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-teal-600" />
            App Wallet Balance &amp; Delivery 100% Billing Settlement
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Customers pay 10% advance online and the remaining 90% on home visit. Submit completed delivery + customisation charges (100% total) here to keep receiving new orders and release any held wallet payouts.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchBookings}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Prominent Pause / Warning Alerts */}
      {walletSummary?.ordersPaused && (
        <div className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-4 text-rose-950 flex items-start gap-3">
          <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-black">
              Why You Are Not Receiving New Orders ({walletSummary.unsubmittedCount}/{walletSummary.maxAllowedUnsubmitted} Limit Reached)
            </p>
            <p className="text-xs leading-relaxed">{walletSummary.pauseErrorMessage}</p>
            <p className="text-[11px] font-bold text-rose-700">
              Email &amp; SMS notification has also been dispatched to your registered contact.
            </p>
          </div>
        </div>
      )}

      {walletSummary?.nearThresholdWarning && !walletSummary.ordersPaused && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 text-amber-950 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Warning ({walletSummary.unsubmittedCount} / 10 Pending Orders):</strong> You are nearing the 10-order submission cap (Admin has been notified at 8 orders). Submit completed delivery charges below so your new orders are never paused.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 App Wallet & Settlement KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-gradient-to-br from-teal-900 to-slate-900 text-white rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-200 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> App Wallet Held Balance
          </span>
          <p className="text-2xl font-black font-mono mt-1">
            ₹{(walletSummary?.heldInAppWalletTotal || 0).toLocaleString('en-IN')}
          </p>
          <span className="text-[10px] text-teal-200/90">
            Held across open orders until 100% delivery amount is submitted
          </span>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
            <Building className="w-3.5 h-3.5" /> Settled to Bank Account
          </span>
          <p className="text-2xl font-black font-mono text-emerald-900 mt-1">
            ₹{(walletSummary?.settledToBankTotal || 0).toLocaleString('en-IN')}
          </p>
          <span className="text-[10px] text-emerald-700">
            Released after 100% delivery billing submission
          </span>
        </div>

        <div
          className={`rounded-2xl p-4 border ${
            walletSummary?.ordersPaused
              ? 'bg-rose-50 border-rose-300'
              : walletSummary?.nearThresholdWarning
                ? 'bg-amber-50 border-amber-300'
                : 'bg-slate-50 border-slate-200'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Unsubmitted Orders Quota
          </span>
          <p className="text-2xl font-black font-mono text-slate-900 mt-1">
            {walletSummary?.unsubmittedCount || 0} / {walletSummary?.maxAllowedUnsubmitted || 10}
          </p>
          <span className="text-[10px] text-slate-600">
            Admin alert at 8 • Orders pause at 10
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1">
            <IndianRupee className="w-3.5 h-3.5" /> Incoming Orders Status
          </span>
          <p
            className={`text-lg font-black mt-1.5 ${
              walletSummary?.ordersPaused ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {walletSummary?.ordersPaused ? 'PAUSED (Submit Orders)' : 'ACTIVE & RECEIVING'}
          </p>
          <span className="text-[10px] text-slate-500">
            100% submitted billing: ₹{(walletSummary?.totalSubmittedCustomerBilling || 0).toLocaleString('en-IN')}
          </span>
        </div>
      </div>

      {/* Pending Delivery Orders Requiring Final 90% Home-Visit + Customisation Submission */}
      <div className="space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
          Orders Pending Delivery &amp; Final 100% Amount Submission ({pendingOrders.length})
        </h4>

        {pendingOrders.length === 0 ? (
          <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
            No open 10%-advance service bookings pending delivery submission right now. Once customers pay 10% advance for Kids 3D Casting, orders appear here with the remaining 90% due on home visit.
          </div>
        ) : (
          <div className="space-y-3">
            {pendingOrders.map((b) => {
              const remainingVal = Number(remainingInputs[b.id] ?? b.expectedRemaining50 ?? 0);
              const computed100Total = Math.round(b.advancePaid50 + (Number.isFinite(remainingVal) ? remainingVal : 0));
              return (
                <div
                  key={b.id}
                  className="bg-amber-50/40 border border-amber-200 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-black text-slate-900">#{b.orderNumber}</span>
                        <span className="text-xs font-extrabold text-teal-800">{b.productName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          Held in App Wallet: ₹{b.vendorHeldWalletAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        <strong>Package:</strong> {b.selectedPackage} • <strong>Customer:</strong> {b.customer.name} (+91 {b.customer.phone})
                      </p>
                      {b.appointmentDate && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-teal-600" />
                          Weekend Visit: {b.appointmentDate} ({b.appointmentTimeSlot})
                          {b.selectedAddOns && b.selectedAddOns.length > 0 && ` • Add-Ons: ${b.selectedAddOns.join(', ')}`}
                        </p>
                      )}
                    </div>
                    <div className="text-right text-xs">
                      <span className="block text-[10px] text-slate-500">10% Online Advance Paid</span>
                      <span className="font-mono font-black text-emerald-700">₹{b.advancePaid50.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  {/* Vendor Delivery Completion Form */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="block text-[10.5px] font-extrabold text-slate-700 mb-1">
                        Remaining 90% (Home Visit) + Customisation Collected (₹) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={remainingInputs[b.id] ?? String(b.expectedRemaining50 || 0)}
                        onChange={(e) =>
                          setRemainingInputs((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 focus:outline-none focus:border-teal-500"
                      />
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        100% Final Customer Total: <strong className="text-slate-900">₹{computed100Total.toLocaleString('en-IN')}</strong>
                      </span>
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-extrabold text-slate-700 mb-1">
                        Customisation / Frame / Lighting Details
                      </label>
                      <input
                        type="text"
                        value={notesInputs[b.id] || ''}
                        onChange={(e) =>
                          setNotesInputs((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        placeholder="e.g., LED lighting + Flower decor ₹1,200"
                        maxLength={200}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={submittingId === b.id}
                      onClick={() => handleSubmitFinalAmount(b)}
                      className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {submittingId === b.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Complete Delivery &amp; Release to Bank</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Settled Orders History */}
      {settledOrders.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <h4 className="text-xs font-black uppercase tracking-wider text-emerald-800">
            Delivered &amp; Settled to Bank Account ({settledOrders.length})
          </h4>
          <div className="space-y-2">
            {settledOrders.slice(0, 10).map((b) => (
              <div
                key={b.id}
                className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">#{b.orderNumber}</span> •{' '}
                  <span className="font-bold text-slate-800">{b.customer.name}</span> ({b.selectedPackage})
                  <span className="block text-[10.5px] text-slate-600">
                    100% Final Billed: <strong>₹{(b.finalTotalCharged100 || 0).toLocaleString('en-IN')}</strong> (Advance ₹{b.advancePaid50.toLocaleString('en-IN')} + Remaining/Custom ₹{(b.remainingAndCustomizationCharged || 0).toLocaleString('en-IN')})
                    {b.customizationNotes ? ` • ${b.customizationNotes}` : ''}
                  </span>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Settled ₹{b.vendorHeldWalletAmount.toLocaleString('en-IN')}
                  </span>
                  <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                    {b.bankSettlementReference}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
