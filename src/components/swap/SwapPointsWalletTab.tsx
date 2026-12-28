import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  Lock,
  ShieldCheck,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  POINT_VALUE_INR,
  formatInrValue,
  formatPts,
  formatPtsInrHelper,
  type SwapPointsTxType,
  type SwapPointsWalletState,
} from '../../utils/swapPoints';

interface SwapPointsWalletTabProps {
  wallet: SwapPointsWalletState;
  onConfirmDelivery: (swapId: string) => void;
  onBrowseSwap: () => void;
}

type TxFilter = 'all' | 'earned' | 'spent' | 'topup' | 'shipping';

function formatRelativeDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getTxMeta(type: SwapPointsTxType): {
  label: string;
  badgeClass: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case 'earned':
    case 'escrow_release':
      return {
        label: 'Earned',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
        icon: <ArrowDownLeft className="w-4 h-4 text-teal-700" />,
      };
    case 'spent':
      return {
        label: 'Spent',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        icon: <ArrowUpRight className="w-4 h-4 text-rose-600" />,
      };
    case 'topup':
      return {
        label: 'UPI Top-Up',
        badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
        icon: <Coins className="w-4 h-4 text-amber-600" />,
      };
    case 'shipping':
      return {
        label: 'Shipping (₹)',
        badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
        icon: <Truck className="w-4 h-4 text-teal-700" />,
      };
    case 'escrow_hold':
    default:
      return {
        label: 'Escrow Hold',
        badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
        icon: <Lock className="w-4 h-4 text-amber-600" />,
      };
  }
}

export const SwapPointsWalletTab: React.FC<SwapPointsWalletTabProps> = ({
  wallet,
  onConfirmDelivery,
  onBrowseSwap,
}) => {
  const [txFilter, setTxFilter] = useState<TxFilter>('all');

  const pendingEscrowList = useMemo(
    () => wallet.pendingSwaps.filter((s) => s.status === 'PENDING_ESCROW'),
    [wallet.pendingSwaps]
  );
  const completedSwapList = useMemo(
    () => wallet.pendingSwaps.filter((s) => s.status === 'DELIVERED_RELEASED'),
    [wallet.pendingSwaps]
  );

  const filteredTransactions = useMemo(() => {
    if (txFilter === 'all') return wallet.transactions;
    if (txFilter === 'earned') {
      return wallet.transactions.filter(
        (tx) => tx.type === 'earned' || tx.type === 'escrow_release' || tx.type === 'escrow_hold'
      );
    }
    return wallet.transactions.filter((tx) => tx.type === txFilter);
  }, [wallet.transactions, txFilter]);

  return (
    <div className="space-y-5">
      {/* Warm Cream Balance Hero Strip */}
      <div className="rounded-3xl bg-[#FFFBF2] border border-amber-200/80 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-800">
              <Wallet className="w-3.5 h-3.5" />
              Vernunt Swap Points Wallet &amp; Escrow
            </p>
            <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-stone-900">
              Points for Products, Rupees for Shipping
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-200 text-xs font-extrabold text-amber-900 shadow-2xs">
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            1 Point = ₹{POINT_VALUE_INR}
          </span>
        </div>

        {/* Two Balance Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Available Points */}
          <div className="rounded-2xl bg-white border border-teal-200 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                <Sparkles className="w-3.5 h-3.5" />
                Available Points
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-stone-900 tabular-nums">
                  {wallet.availablePoints.toLocaleString('en-IN')}
                </span>
                <span className="text-sm font-extrabold text-amber-600">pts</span>
              </div>
              <p className="text-xs font-semibold text-stone-500 tabular-nums">
                {formatPtsInrHelper(wallet.availablePoints)} · Ready to spend
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
              <Coins className="w-6 h-6 text-amber-600" />
            </div>
          </div>

          {/* Pending Escrow Points */}
          <div className="rounded-2xl bg-white border border-amber-200 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                <Lock className="w-3.5 h-3.5" />
                Pending Escrow
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-stone-900 tabular-nums">
                  {wallet.pendingEscrowPoints.toLocaleString('en-IN')}
                </span>
                <span className="text-sm font-extrabold text-amber-600">pts</span>
              </div>
              <p className="text-xs font-semibold text-stone-500 tabular-nums">
                {formatPtsInrHelper(wallet.pendingEscrowPoints)} · Held until delivery confirmation
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6 text-teal-700" />
            </div>
          </div>
        </div>

        {/* Rule Callout */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-teal-50/80 border border-teal-200 text-xs text-teal-950">
          <span className="inline-flex items-center gap-2 font-semibold">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            Shipping &amp; no-contact pickup charges are always paid in <strong className="font-extrabold">Rupees (₹) ONLY</strong> — Points can never be used for shipping.
          </span>
        </div>
      </div>

      {/* Pending Escrow Swaps (with Simulated Confirm Delivery & Condition button) */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-stone-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" />
              Pending Escrow Swaps ({pendingEscrowList.length})
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Earned points stay safely in escrow until delivery and condition are confirmed.
            </p>
          </div>
          {pendingEscrowList.length === 0 && (
            <button
              type="button"
              onClick={onBrowseSwap}
              className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer transition-colors"
            >
              Browse Swap Items
            </button>
          )}
        </div>

        {pendingEscrowList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-[#FFFBF5] p-6 text-center space-y-1.5">
            <Coins className="w-8 h-8 text-amber-400 mx-auto" />
            <p className="text-sm font-bold text-stone-800">No swaps held in escrow right now</p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              Tap <strong>Swap Now</strong> on any swappable kids product, complete the <strong>Pay via UPI &amp; Confirm Swap</strong> checkout, and come back here to test releasing Escrow Points!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingEscrowList.map((swap) => (
              <div
                key={swap.id}
                className="rounded-2xl border border-amber-200 bg-[#FFFBF2] p-4 flex flex-col sm:flex-row gap-4 sm:items-center justify-between"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <img
                    src={swap.listingImageUrl}
                    alt={swap.listingTitle}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover bg-stone-200 shrink-0 border border-amber-200/80"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[10px] font-extrabold text-amber-900">
                        <Lock className="w-3 h-3" />
                        Pending Escrow · {formatPts(swap.swapPoints)}
                      </span>
                      <span className="text-[11px] font-semibold text-stone-500 tabular-nums">
                        {formatPtsInrHelper(swap.swapPoints)}
                      </span>
                    </div>
                    <h4 className="text-sm font-extrabold text-stone-900 truncate">
                      {swap.listingTitle}
                    </h4>
                    <p className="text-[11px] text-stone-600 tabular-nums">
                      Used <strong>{formatPts(swap.pointsUsedFromWallet)}</strong> from wallet
                      {swap.topUpInr > 0 && (
                        <>
                          {' · '}Top-Up <strong className="text-teal-800">{formatInrValue(swap.topUpInr)}</strong>
                        </>
                      )}
                      {' · '}Shipping <strong className="text-teal-800">{formatInrValue(swap.shippingInr)}</strong>
                      {' · '}With {swap.counterpartyName}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onConfirmDelivery(swap.id)}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm Delivery &amp; Condition
                </button>
              </div>
            ))}
          </div>
        )}

        {completedSwapList.length > 0 && (
          <div className="pt-3 border-t border-stone-100 space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800">
              Released Swaps ({completedSwapList.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {completedSwapList.slice(0, 4).map((swap) => (
                <div
                  key={swap.id}
                  className="p-3 rounded-xl bg-teal-50/50 border border-teal-100 flex items-center gap-3"
                >
                  <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-stone-900 truncate">{swap.listingTitle}</p>
                    <p className="text-[11px] text-teal-800 font-semibold tabular-nums">
                      Released +{formatPts(swap.swapPoints)} ({formatPtsInrHelper(swap.swapPoints)})
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-stone-900">Transaction History</h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Earned points, spent points, UPI point top-ups, and shipping paid in ₹.
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'earned', label: 'Earned' },
                { id: 'spent', label: 'Spent' },
                { id: 'topup', label: 'UPI Top-Up' },
                { id: 'shipping', label: 'Shipping (₹)' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTxFilter(f.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  txFilter === f.id
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-2xl">
            No transactions yet for this filter.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {filteredTransactions.map((tx) => {
              const meta = getTxMeta(tx.type);
              const isCashOnly = tx.type === 'shipping';
              const isTopUp = tx.type === 'topup';
              const isHold = tx.type === 'escrow_hold';
              return (
                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-center shrink-0 mt-0.5">
                      {meta.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                          {tx.title}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">{tx.subtitle}</p>
                      <p className="text-[10px] text-stone-400 mt-0.5">
                        {formatRelativeDate(tx.timestamp)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    {isCashOnly ? (
                      <>
                        <p className="text-xs sm:text-sm font-extrabold text-teal-800">
                          {formatInrValue(tx.amountInr)}
                        </p>
                        <p className="text-[10px] font-semibold text-teal-700">₹ Cash Only</p>
                      </>
                    ) : isTopUp ? (
                      <>
                        <p className="text-xs sm:text-sm font-extrabold text-amber-700">
                          +{formatPts(tx.pointsDelta)}
                        </p>
                        <p className="text-[10px] font-semibold text-teal-800">
                          Paid {formatInrValue(tx.amountInr)} UPI
                        </p>
                      </>
                    ) : isHold ? (
                      <>
                        <p className="text-xs sm:text-sm font-extrabold text-amber-700">
                          {formatPts(tx.pointsDelta)}
                        </p>
                        <p className="text-[10px] font-semibold text-amber-700">In Escrow</p>
                      </>
                    ) : (
                      <>
                        <p
                          className={`text-xs sm:text-sm font-extrabold ${
                            tx.pointsDelta >= 0 ? 'text-teal-700' : 'text-rose-600'
                          }`}
                        >
                          {tx.pointsDelta >= 0 ? '+' : '−'}
                          {formatPts(Math.abs(tx.pointsDelta))}
                        </p>
                        <p className="text-[10px] font-semibold text-stone-500">
                          {formatPtsInrHelper(Math.abs(tx.pointsDelta))}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default SwapPointsWalletTab;
