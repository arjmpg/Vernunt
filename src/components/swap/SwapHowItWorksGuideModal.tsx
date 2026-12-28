import React from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Coins,
  Lock,
  ShieldCheck,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type { PublicSwapRentListing } from '../../utils/swapRentApi';
import {
  POINT_VALUE_INR,
  calculateSuggestedSwapPoints,
  computeSwapCheckoutBreakdown,
  formatInrValue,
  formatPts,
  formatPtsInrHelper,
  getListingSwapPoints,
  getSwapShippingInr,
} from '../../utils/swapPoints';

interface SwapHowItWorksGuideModalProps {
  listing: PublicSwapRentListing;
  onClose: () => void;
  onStartSwap?: () => void;
}

export const SwapHowItWorksGuideModal: React.FC<SwapHowItWorksGuideModalProps> = ({
  listing,
  onClose,
  onStartSwap,
}) => {
  const pts = getListingSwapPoints(listing);
  const shipInr = getSwapShippingInr(listing);
  const calc = calculateSuggestedSwapPoints({
    mrp: listing.mrp,
    condition: listing.condition,
    category: listing.category,
    title: listing.title,
    description: listing.description,
  });

  // Worked example balances tailored to this exact product
  const exZero = computeSwapCheckoutBreakdown(pts, 0, shipInr);
  const partialWalletPts = Math.max(10, Math.round(pts * 0.4));
  const exPartial = computeSwapCheckoutBreakdown(pts, Math.min(pts, partialWalletPts), shipInr);
  const exFull = computeSwapCheckoutBreakdown(pts, pts, shipInr);

  return (
    <div
      className="fixed inset-0 z-[95] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFBF5] rounded-3xl border border-amber-200/90 max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white px-5 sm:px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-3 rounded-t-3xl">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
              <BookOpen className="w-3.5 h-3.5 text-amber-500" />
              Swap Points Guide · 1 pt = ₹{POINT_VALUE_INR}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 mt-0.5 leading-snug">
              How Swap Works for This Product
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 truncate">
              Live example for <strong className="text-stone-800">{listing.title}</strong> ({formatPts(pts)} · {formatPtsInrHelper(pts)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-800 hover:bg-stone-100 cursor-pointer shrink-0"
            aria-label="Close swap guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Core Golden Rules */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-amber-950">Products Use Points</p>
                <p className="text-[11px] text-amber-900/90 mt-0.5 leading-relaxed">
                  Every swap item is pegged at <strong>1 Point = ₹{POINT_VALUE_INR}</strong>. You spend Wallet Points first and only top up any shortfall in ₹.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-teal-950">Shipping is ₹ Cash Only</p>
                <p className="text-[11px] text-teal-900/90 mt-0.5 leading-relaxed">
                  No-contact doorstep pickup &amp; delivery ({formatInrValue(shipInr)}) is <strong>always paid in Rupees (₹)</strong> — Points can never pay for shipping.
                </p>
              </div>
            </div>
          </div>

          {/* Live Formula Breakdown for THIS Product */}
          <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-stone-900">
                How This Product’s Points Are Calculated
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-[11px] font-extrabold text-amber-900 tabular-nums">
                <Coins className="w-3 h-3 text-amber-600" />
                {formatPts(pts)} ({formatPtsInrHelper(pts)})
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#FFFBF2] border border-amber-200/80 text-xs text-stone-800 space-y-1.5 tabular-nums">
              <p className="font-semibold">
                <span className="text-stone-500">Formula:</span>{' '}
                <strong>MRP</strong> ({formatInrValue(listing.mrp)}) ×{' '}
                <strong>Condition</strong> ({Math.round(calc.conditionPct * 100)}%) ×{' '}
                <strong>Demand</strong> ({calc.demandMultiplier}×) ÷ ₹{POINT_VALUE_INR}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
                <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 font-semibold">
                  {calc.conditionLabel}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 font-semibold">
                  {calc.demandLabel}
                </span>
              </div>
              <p className="text-[11px] text-teal-800 font-semibold flex items-center gap-1 pt-0.5">
                <Lock className="w-3 h-3 shrink-0" />
                Sellers can only adjust within ±10% ({formatPts(calc.minPoints)} – {formatPts(calc.maxPoints)}) so prices stay fair.
              </p>
            </div>
          </div>

          {/* Real Worked Examples for THIS Exact Product */}
          <div className="space-y-2.5">
            <h3 className="text-xs sm:text-sm font-extrabold text-stone-900">
              Real Checkout Examples for This Product ({formatPts(pts)})
            </h3>

            <div className="grid grid-cols-1 gap-2.5">
              {/* Scenario A: 0 pts */}
              <div className="rounded-2xl bg-white border border-stone-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-stone-900">
                    Example 1: You have 0 pts in your Wallet
                  </p>
                  <p className="text-[11px] text-stone-600 tabular-nums">
                    Top-Up {formatPts(exZero.shortfallPoints)} × ₹{POINT_VALUE_INR} = <strong>{formatInrValue(exZero.topUpInr)}</strong> + Shipping <strong>{formatInrValue(exZero.shippingInr)}</strong>
                  </p>
                </div>
                <span className="shrink-0 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-extrabold text-rose-800 tabular-nums">
                  Pay via UPI: {formatInrValue(exZero.totalUpiPayableInr)}
                </span>
              </div>

              {/* Scenario B: Partial pts */}
              <div className="rounded-2xl bg-white border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-stone-900">
                    Example 2: You already have {formatPts(exPartial.availablePoints)}
                  </p>
                  <p className="text-[11px] text-stone-600 tabular-nums">
                    Uses {formatPts(exPartial.pointsUsedFromWallet)} from Wallet + Top-Up <strong>{formatInrValue(exPartial.topUpInr)}</strong> ({formatPts(exPartial.shortfallPoints)}) + Shipping <strong>{formatInrValue(exPartial.shippingInr)}</strong>
                  </p>
                </div>
                <span className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-900 tabular-nums">
                  Pay via UPI: {formatInrValue(exPartial.totalUpiPayableInr)}
                </span>
              </div>

              {/* Scenario C: Full pts */}
              <div className="rounded-2xl bg-white border border-teal-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-stone-900">
                    Example 3: You have {formatPts(exFull.availablePoints)} or more
                  </p>
                  <p className="text-[11px] text-stone-600 tabular-nums">
                    Uses {formatPts(exFull.pointsUsedFromWallet)} from Wallet + <strong>₹0 Top-Up</strong> + Shipping <strong>{formatInrValue(exFull.shippingInr)}</strong> (₹ only)
                  </p>
                </div>
                <span className="shrink-0 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-xs font-extrabold text-teal-900 tabular-nums">
                  Pay via UPI: {formatInrValue(exFull.totalUpiPayableInr)}
                </span>
              </div>
            </div>
          </div>

          {/* 4-Step Flow */}
          <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
            <h3 className="text-xs sm:text-sm font-extrabold text-stone-900">
              4 Simple Steps From Swap to Delivery
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                {
                  step: '1',
                  icon: <ArrowLeftRight className="w-3.5 h-3.5 text-rose-600" />,
                  title: 'Tap “Swap Now”',
                  desc: 'Pay with Points (plus auto UPI Top-Up if short) or propose a direct item-for-item swap.',
                },
                {
                  step: '2',
                  icon: <Wallet className="w-3.5 h-3.5 text-amber-600" />,
                  title: 'Pay Top-Up + Shipping via UPI',
                  desc: 'Your Wallet Points are used first, and no-contact shipping is always paid separately in ₹.',
                },
                {
                  step: '3',
                  icon: <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />,
                  title: 'Held Safely in Escrow',
                  desc: `The giver’s ${formatPts(pts)} stay in Pending Escrow until pickup, quality check & delivery finish.`,
                },
                {
                  step: '4',
                  icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />,
                  title: 'Confirm Delivery & Unlock',
                  desc: 'Tap “Confirm Delivery & Condition” in your Wallet tab to release Escrow Points for future swaps!',
                },
              ].map((s) => (
                <div key={s.step} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                  <span className="w-6 h-6 rounded-full bg-stone-900 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    {s.step}
                  </span>
                  <div className="min-w-0">
                    <p className="font-extrabold text-stone-900 flex items-center gap-1">
                      {s.icon}
                      <span>{s.title}</span>
                    </p>
                    <p className="text-[11px] text-stone-600 mt-0.5 leading-snug">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-white px-5 sm:px-6 py-3.5 border-t border-stone-200 flex items-center justify-between gap-3 rounded-b-3xl">
          <span className="text-[11px] font-semibold text-stone-500 hidden sm:inline">
            Need help? View your balance anytime in the <strong>Wallet</strong> tab.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              Close
            </button>
            {onStartSwap && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartSwap();
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-extrabold shadow-xs cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                Got it · Swap Now ({formatPts(pts)})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SwapHowItWorksGuideModal;
