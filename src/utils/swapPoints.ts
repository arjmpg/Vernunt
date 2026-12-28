/**
 * Vernunt Swap Points Engine & Local Escrow Wallet
 * Strict pegged value: 1 Point = ₹10
 * Critical rule: Shipping & no-contact pickup charges are ALWAYS in ₹ ONLY (never Points).
 */

export const POINT_VALUE_INR = 10;
export const DEFAULT_SWAP_SHIPPING_INR = 119;
export const SWAP_POINTS_UPDATED_EVENT = 'vernunt_swap_points_wallet_updated';

export interface SwapPointsCalculation {
  mrp: number;
  conditionPct: number;
  conditionLabel: string;
  demandMultiplier: number;
  demandLabel: string;
  suggestedPoints: number;
  minPoints: number;
  maxPoints: number;
}

export type SwapPointsTxType =
  | 'earned'
  | 'spent'
  | 'topup'
  | 'shipping'
  | 'escrow_hold'
  | 'escrow_release';

export interface SwapPointsTransaction {
  id: string;
  type: SwapPointsTxType;
  pointsDelta: number;
  amountInr: number;
  title: string;
  subtitle: string;
  timestamp: string;
  swapId?: string;
  counterparty?: string;
}

export interface PendingSwapEscrowItem {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImageUrl: string;
  condition: string;
  swapPoints: number;
  pointsUsedFromWallet: number;
  topUpPoints: number;
  topUpInr: number;
  shippingInr: number;
  totalUpiInr: number;
  counterpartyName: string;
  status: 'PENDING_ESCROW' | 'DELIVERED_RELEASED';
  createdAt: string;
  releasedAt?: string;
}

export interface SwapPointsWalletState {
  availablePoints: number;
  pendingEscrowPoints: number;
  pendingSwaps: PendingSwapEscrowItem[];
  transactions: SwapPointsTransaction[];
  lastUpdated: string;
}

export function pointsToInr(pts: number): number {
  return Math.max(0, Math.round(pts)) * POINT_VALUE_INR;
}

export function formatPts(pts: number): string {
  return `${Math.max(0, Math.round(pts)).toLocaleString('en-IN')} pts`;
}

export function formatInrValue(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatPtsInrHelper(pts: number): string {
  return `≈ ${formatInrValue(pointsToInr(pts))} value`;
}

export function getConditionPercent(condition?: string): { pct: number; label: string } {
  const c = String(condition || '').toLowerCase();
  if (
    c.includes('box piece') ||
    c.includes('brand new') ||
    c.includes('factory sealed') ||
    c.includes('boxed')
  ) {
    return { pct: 0.8, label: '80% · Box Piece / New' };
  }
  if (c.includes('likely new') || c.includes('like new')) {
    return { pct: 0.65, label: '65% · Like New' };
  }
  if (c.includes('needs repair') || c.includes('repair')) {
    return { pct: 0.25, label: '25% · Needs Repair' };
  }
  return { pct: 0.45, label: '45% · Gently Used' };
}

export function getDemandMultiplier(
  category?: string,
  title?: string,
  description?: string
): { multiplier: number; label: string } {
  const cat = String(category || '').toLowerCase();
  const text = `${cat} ${String(title || '')} ${String(description || '')}`.toLowerCase();

  if (
    /\b(cycle|bicycle|trike|tricycle|scooter|stroller|pram|buggy|montessori|balance bike|car seat|crib|high chair|highchair)\b/.test(
      text
    )
  ) {
    return { multiplier: 1.1, label: '1.1× High Demand (Cycles / Strollers / Montessori)' };
  }

  if (
    cat.includes('book') ||
    /\b(book|storybook|board book|novel|flashcard|comic|encyclopedia|soft toy|plush|teddy|stuffed|cuddle|doll)\b/.test(
      text
    )
  ) {
    return { multiplier: 0.8, label: '0.8× Standard (Books / Soft Toys)' };
  }

  return { multiplier: 1.0, label: '1.0× Standard (Toys / Walkers)' };
}

/**
 * Formula: Suggested Points = Math.round((MRP * Condition% * DemandMultiplier) / 10)
 * Locked slider range: ±10% of Suggested Points
 */
export function calculateSuggestedSwapPoints(params: {
  mrp: number;
  condition?: string;
  category?: string;
  title?: string;
  description?: string;
}): SwapPointsCalculation {
  const safeMrp = Math.max(0, Math.round(Number(params.mrp) || 0));
  const { pct: conditionPct, label: conditionLabel } = getConditionPercent(params.condition);
  const { multiplier: demandMultiplier, label: demandLabel } = getDemandMultiplier(
    params.category,
    params.title,
    params.description
  );

  const rawSuggested = Math.round((safeMrp * conditionPct * demandMultiplier) / POINT_VALUE_INR);
  const suggestedPoints = Math.max(1, rawSuggested);
  const minPoints = Math.max(1, Math.round(suggestedPoints * 0.9));
  const maxPoints = Math.max(minPoints, Math.round(suggestedPoints * 1.1));

  return {
    mrp: safeMrp,
    conditionPct,
    conditionLabel,
    demandMultiplier,
    demandLabel,
    suggestedPoints,
    minPoints,
    maxPoints,
  };
}

export function clampSwapPoints(points: number, calc: SwapPointsCalculation): number {
  const rounded = Math.round(Number(points) || calc.suggestedPoints);
  return Math.min(calc.maxPoints, Math.max(calc.minPoints, rounded));
}

export function getListingSwapPoints(listing: {
  swapPoints?: number;
  mrp: number;
  condition?: string;
  category?: string;
  title?: string;
  description?: string;
}): number {
  if (typeof listing.swapPoints === 'number' && Number.isFinite(listing.swapPoints) && listing.swapPoints > 0) {
    return Math.round(listing.swapPoints);
  }
  return calculateSuggestedSwapPoints({
    mrp: listing.mrp,
    condition: listing.condition,
    category: listing.category,
    title: listing.title,
    description: listing.description,
  }).suggestedPoints;
}

export function getSwapShippingInr(listing: { swapShippingCharge?: number }): number {
  const charge = Number(listing.swapShippingCharge);
  if (Number.isFinite(charge) && charge > 0) {
    return Math.round(charge);
  }
  return DEFAULT_SWAP_SHIPPING_INR;
}

export interface SwapCheckoutBreakdown {
  requiredPoints: number;
  requiredValueInr: number;
  availablePoints: number;
  pointsUsedFromWallet: number;
  shortfallPoints: number;
  topUpInr: number;
  shippingInr: number;
  totalUpiPayableInr: number;
}

export function computeSwapCheckoutBreakdown(
  requiredPoints: number,
  availablePoints: number,
  shippingInr: number
): SwapCheckoutBreakdown {
  const safeReq = Math.max(0, Math.round(requiredPoints));
  const safeAvail = Math.max(0, Math.round(availablePoints));
  const safeShip = Math.max(0, Math.round(shippingInr));

  const pointsUsedFromWallet = Math.min(safeReq, safeAvail);
  const shortfallPoints = Math.max(0, safeReq - pointsUsedFromWallet);
  const topUpInr = shortfallPoints * POINT_VALUE_INR;
  const totalUpiPayableInr = topUpInr + safeShip;

  return {
    requiredPoints: safeReq,
    requiredValueInr: safeReq * POINT_VALUE_INR,
    availablePoints: safeAvail,
    pointsUsedFromWallet,
    shortfallPoints,
    topUpInr,
    shippingInr: safeShip,
    totalUpiPayableInr,
  };
}

function getStorageKey(userId?: string): string {
  const safeId = String(userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `vernunt_swap_points_wallet_v1_${safeId}`;
}

export function createEmptySwapWallet(): SwapPointsWalletState {
  return {
    availablePoints: 0,
    pendingEscrowPoints: 0,
    pendingSwaps: [],
    transactions: [],
    lastUpdated: new Date().toISOString(),
  };
}

export function getSwapPointsWallet(userId?: string): SwapPointsWalletState {
  if (typeof window === 'undefined') return createEmptySwapWallet();
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return createEmptySwapWallet();
    const parsed = JSON.parse(raw) as Partial<SwapPointsWalletState>;
    if (
      typeof parsed.availablePoints === 'number' &&
      typeof parsed.pendingEscrowPoints === 'number' &&
      Array.isArray(parsed.pendingSwaps) &&
      Array.isArray(parsed.transactions)
    ) {
      return {
        availablePoints: Math.max(0, Math.round(parsed.availablePoints)),
        pendingEscrowPoints: Math.max(0, Math.round(parsed.pendingEscrowPoints)),
        pendingSwaps: parsed.pendingSwaps,
        transactions: parsed.transactions,
        lastUpdated: parsed.lastUpdated || new Date().toISOString(),
      };
    }
    return createEmptySwapWallet();
  } catch {
    return createEmptySwapWallet();
  }
}

export function saveSwapPointsWallet(userId: string | undefined, wallet: SwapPointsWalletState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(wallet));
    window.dispatchEvent(
      new CustomEvent(SWAP_POINTS_UPDATED_EVENT, {
        detail: { userId: userId || 'guest', wallet },
      })
    );
  } catch {
    // ignore storage quota failures
  }
}

/**
 * Executes a Swap Points + UPI Top-Up checkout:
 * - Deducts Available Points first
 * - Records UPI Points Top-Up (₹10/pt) if shortfall exists
 * - Records No-Contact Shipping Paid in ₹ (NEVER Points)
 * - Places earned swap points into Pending Escrow until delivery & condition confirmation
 */
export function executePointSwapCheckout(params: {
  userId?: string;
  listingId: string;
  listingTitle: string;
  listingImageUrl: string;
  condition: string;
  swapPoints: number;
  shippingInr: number;
  counterpartyName: string;
}): {
  wallet: SwapPointsWalletState;
  swapItem: PendingSwapEscrowItem;
  breakdown: SwapCheckoutBreakdown;
} {
  const current = getSwapPointsWallet(params.userId);
  const breakdown = computeSwapCheckoutBreakdown(
    params.swapPoints,
    current.availablePoints,
    params.shippingInr
  );

  const now = new Date().toISOString();
  const swapId = `swp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const swapItem: PendingSwapEscrowItem = {
    id: swapId,
    listingId: params.listingId,
    listingTitle: params.listingTitle,
    listingImageUrl: params.listingImageUrl,
    condition: params.condition,
    swapPoints: breakdown.requiredPoints,
    pointsUsedFromWallet: breakdown.pointsUsedFromWallet,
    topUpPoints: breakdown.shortfallPoints,
    topUpInr: breakdown.topUpInr,
    shippingInr: breakdown.shippingInr,
    totalUpiInr: breakdown.totalUpiPayableInr,
    counterpartyName: params.counterpartyName,
    status: 'PENDING_ESCROW',
    createdAt: now,
  };

  const newTxs: SwapPointsTransaction[] = [];

  if (breakdown.pointsUsedFromWallet > 0) {
    newTxs.push({
      id: `tx_spent_${Date.now()}_1`,
      type: 'spent',
      pointsDelta: -breakdown.pointsUsedFromWallet,
      amountInr: pointsToInr(breakdown.pointsUsedFromWallet),
      title: `Swapped: ${params.listingTitle}`,
      subtitle: `Points redeemed from wallet (${formatPtsInrHelper(breakdown.pointsUsedFromWallet)})`,
      timestamp: now,
      swapId,
      counterparty: params.counterpartyName,
    });
  }

  if (breakdown.shortfallPoints > 0) {
    newTxs.push({
      id: `tx_topup_${Date.now()}_2`,
      type: 'topup',
      pointsDelta: breakdown.shortfallPoints,
      amountInr: breakdown.topUpInr,
      title: `UPI Points Top-Up (${formatPts(breakdown.shortfallPoints)})`,
      subtitle: `Shortfall for ${params.listingTitle} @ ₹${POINT_VALUE_INR}/pt`,
      timestamp: now,
      swapId,
      counterparty: params.counterpartyName,
    });
  }

  if (breakdown.shippingInr > 0) {
    newTxs.push({
      id: `tx_ship_${Date.now()}_3`,
      type: 'shipping',
      pointsDelta: 0,
      amountInr: breakdown.shippingInr,
      title: `No-Contact Delivery Fee (UPI)`,
      subtitle: `${params.listingTitle} · Charged in ₹ only`,
      timestamp: now,
      swapId,
      counterparty: params.counterpartyName,
    });
  }

  newTxs.push({
    id: `tx_escrow_${Date.now()}_4`,
    type: 'escrow_hold',
    pointsDelta: breakdown.requiredPoints,
    amountInr: breakdown.requiredValueInr,
    title: `Escrow Hold: ${params.listingTitle}`,
    subtitle: `Giver's ${formatPts(breakdown.requiredPoints)} held until delivery confirmation`,
    timestamp: now,
    swapId,
    counterparty: params.counterpartyName,
  });

  const updated: SwapPointsWalletState = {
    availablePoints: Math.max(0, current.availablePoints - breakdown.pointsUsedFromWallet),
    pendingEscrowPoints: current.pendingEscrowPoints + breakdown.requiredPoints,
    pendingSwaps: [swapItem, ...current.pendingSwaps],
    transactions: [...newTxs.reverse(), ...current.transactions].slice(0, 100),
    lastUpdated: now,
  };

  saveSwapPointsWallet(params.userId, updated);
  return { wallet: updated, swapItem, breakdown };
}

/**
 * Simulated delivery confirmation: immediately releases Pending Escrow Points into Available Points.
 */
export function confirmSwapDeliveryAndReleaseEscrow(
  userId: string | undefined,
  swapId: string
): { wallet: SwapPointsWalletState; releasedPoints: number } {
  const current = getSwapPointsWallet(userId);
  const target = current.pendingSwaps.find((s) => s.id === swapId);
  if (!target || target.status === 'DELIVERED_RELEASED') {
    return { wallet: current, releasedPoints: 0 };
  }

  const now = new Date().toISOString();
  const releasedPoints = target.swapPoints;

  const updatedSwaps: PendingSwapEscrowItem[] = current.pendingSwaps.map((s) =>
    s.id === swapId ? { ...s, status: 'DELIVERED_RELEASED', releasedAt: now } : s
  );

  const releaseTx: SwapPointsTransaction = {
    id: `tx_rel_${Date.now()}`,
    type: 'earned',
    pointsDelta: releasedPoints,
    amountInr: pointsToInr(releasedPoints),
    title: `Escrow Released: ${target.listingTitle}`,
    subtitle: `Delivery & condition confirmed · Ready to spend (${formatPtsInrHelper(releasedPoints)})`,
    timestamp: now,
    swapId,
    counterparty: target.counterpartyName,
  };

  const updated: SwapPointsWalletState = {
    availablePoints: current.availablePoints + releasedPoints,
    pendingEscrowPoints: Math.max(0, current.pendingEscrowPoints - releasedPoints),
    pendingSwaps: updatedSwaps,
    transactions: [releaseTx, ...current.transactions].slice(0, 100),
    lastUpdated: now,
  };

  saveSwapPointsWallet(userId, updated);
  return { wallet: updated, releasedPoints };
}
