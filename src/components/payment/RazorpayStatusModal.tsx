import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Smartphone,
  ArrowRight,
  Lock,
} from 'lucide-react';
import {
  type ActiveRazorpayStatusState,
  dismissRazorpayStatusOverlay,
  fetchRazorpayOrderStatus,
  subscribeRazorpayStatus,
} from '../../utils/razorpayCheckout.ts';

export const RazorpayStatusModal: React.FC = () => {
  const [state, setState] = useState<ActiveRazorpayStatusState | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [checkingNow, setCheckingNow] = useState<boolean>(false);

  useEffect(() => {
    return subscribeRazorpayStatus((next) => {
      setState(next);
      setElapsedSeconds(0);
      setCheckingNow(false);
    });
  }, []);

  // Elapsed timer + automatic transition to pending_bank_confirmation after 30s
  useEffect(() => {
    if (!state || (state.phase !== 'verifying_bank' && state.phase !== 'pending_bank_confirmation')) {
      return;
    }

    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
      setElapsedSeconds(elapsed);
      if (elapsed >= 30 && state.phase === 'verifying_bank') {
        setState((prev) =>
          prev && prev.phase === 'verifying_bank'
            ? { ...prev, phase: 'pending_bank_confirmation' }
            : prev
        );
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [state?.phase, state?.startedAt]);

  // Live 2-second bank settlement polling (catches webhooks + Razorpay Order sync automatically)
  useEffect(() => {
    if (!state || (state.phase !== 'verifying_bank' && state.phase !== 'pending_bank_confirmation')) {
      return;
    }

    let cancelled = false;
    const poll = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const status = await fetchRazorpayOrderStatus(state.orderId);
        if (cancelled) return;
        if (status.verified && status.status === 'captured') {
          if (state.onConfirmed) {
            state.onConfirmed(status);
          }
        } else if (status.status === 'failed') {
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  phase: 'failed_retry_other_upi',
                  failureReason:
                    status.failure_reason ||
                    'Bank declined or could not complete this UPI attempt. Try another UPI app below.',
                }
              : prev
          );
        }
      } catch {
        // Keep polling gracefully on transient hiccups
      }
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [state]);

  const handleManualStatusRecheck = async () => {
    if (!state || checkingNow) return;
    setCheckingNow(true);
    try {
      const status = await fetchRazorpayOrderStatus(state.orderId);
      if (status.verified && status.status === 'captured' && state.onConfirmed) {
        state.onConfirmed(status);
      } else if (status.status === 'failed') {
        setState((prev) =>
          prev
            ? {
                ...prev,
                phase: 'failed_retry_other_upi',
                failureReason: status.failure_reason || 'Bank reported that the transaction failed.',
              }
            : prev
        );
      }
    } finally {
      setCheckingNow(false);
    }
  };

  if (!state) return null;

  const formattedAmount = state.amountRupees.toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });

  const handleClose = () => {
    if (state.phase === 'verifying_bank' || state.phase === 'confirmed') return;
    if (state.onClose) {
      state.onClose();
    } else {
      dismissRazorpayStatusOverlay();
    }
  };

  return (
    <div
      id="razorpay-status-overlay"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
    >
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-300">
              {state.merchantName} Checkout
            </span>
            <h3 className="text-sm font-semibold text-white truncate">{state.description}</h3>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-base font-bold font-mono tabular-nums text-white">
              {formattedAmount}
            </span>
            {state.phase !== 'verifying_bank' && state.phase !== 'confirmed' && (
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close payment status"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* VERIFYING BANK (0–30s) */}
          {state.phase === 'verifying_bank' && (
            <div className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-full border-3 border-slate-200 border-t-slate-900 animate-spin mx-auto" />
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-slate-900">
                  Verifying Bank Confirmation
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                  Confirming that <strong>{formattedAmount}</strong> has been captured by your bank before placing your order. Usually completes in 1–5 seconds.
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500">
                Elapsed: {elapsedSeconds}s · Order {state.orderId}
              </div>
            </div>
          )}

          {/* PENDING BANK CONFIRMATION (> 30s) */}
          {state.phase === 'pending_bank_confirmation' && (
            <div className="space-y-4">
              <div className="text-center space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
                  <Clock className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-slate-900">
                  Pending Bank Confirmation
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Your bank is taking longer than usual to confirm <strong>{formattedAmount}</strong>. Your order is safely held and will confirm automatically the moment your bank settles—you will not be double-charged.
                </p>
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>Order Reference</span>
                <span className="font-semibold text-slate-800">{state.orderId}</span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={checkingNow}
                  onClick={handleManualStatusRecheck}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingNow ? 'animate-spin' : ''}`} />
                  <span>{checkingNow ? 'Checking Bank Status...' : 'Check Bank Status Again'}</span>
                </button>

                {state.onRetryOtherUpi && (
                  <button
                    type="button"
                    onClick={state.onRetryOtherUpi}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Amount not debited? Pay via Other UPI Apps</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TECHNICAL FAILURE -> RETRY WITH OTHER UPI APPS */}
          {state.phase === 'failed_retry_other_upi' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Payment Not Completed</div>
                  <p className="leading-relaxed text-rose-800">
                    {state.failureReason ||
                      'Google Pay could not complete this transaction due to a technical issue. No order was placed.'}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {state.onRetryOtherUpi && (
                  <button
                    type="button"
                    onClick={state.onRetryOtherUpi}
                    className="w-full py-3 px-4 rounded-xl bg-slate-950 hover:bg-black text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Pay {formattedAmount} via PhonePe, Paytm or Other UPI</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                )}

                {state.onRetryGooglePay && (
                  <button
                    type="button"
                    onClick={state.onRetryGooglePay}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition cursor-pointer"
                  >
                    Retry with Google Pay
                  </button>
                )}
              </div>
            </div>
          )}

          {/* CONFIRMED & CAPTURED BY BANK */}
          {state.phase === 'confirmed' && (
            <div className="py-4 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900">
                  Payment Confirmed — Placing Order
                </h4>
                <p className="text-xs text-slate-600">
                  Bank settlement verified for <strong>{formattedAmount}</strong>.
                </p>
              </div>
              {state.paymentId && (
                <div className="text-xs font-mono tabular-nums text-slate-500">
                  Ref: {state.paymentId}
                  {state.bankRrn ? ` · UTR ${state.bankRrn}` : ''}
                </div>
              )}
            </div>
          )}

          {/* Quiet Footer */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Bank-Verified Razorpay Checkout</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>256-bit TLS</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RazorpayStatusModal;
