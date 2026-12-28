import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  CalendarClock,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Maximize2,
  PackageCheck,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import {
  extractSafeVideoEmbedUrl,
  type PublicSwapRentListing,
  type SwapRentCondition,
} from '../../utils/swapRentApi';
import {
  formatPts,
  formatPtsInrHelper,
  getListingSwapPoints,
  getSwapShippingInr,
} from '../../utils/swapPoints';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer';
import { ProductShareControl } from '../common/ProductShareControl';
import { SwapHowItWorksGuideModal } from './SwapHowItWorksGuideModal';

export interface GroupedSwapRentProduct {
  groupKey: string;
  brand: string;
  title: string;
  category: PublicSwapRentListing['category'];
  ageGroup: string;
  gender: string;
  quotes: PublicSwapRentListing[]; // Always sorted lowest quoted price first
  lowestRentPrice: number | null;
  highestRentPrice: number | null;
  lowestRentPeriod: string;
  lowestBuyPrice: number | null;
  highestBuyPrice: number | null;
  minMrp: number;
  maxMrp: number;
  hasSwap: boolean;
  hasRent: boolean;
  hasBuy: boolean;
  leadQuote: PublicSwapRentListing;
  availableConditions: CanonicalCondition[];
}

export function isQuoteSwappable(q: PublicSwapRentListing): boolean {
  if (typeof q.availableForSwap === 'boolean') return q.availableForSwap;
  return (
    q.listingMode === 'swap' ||
    q.listingMode === 'both' ||
    q.listingMode === 'swap_buy' ||
    q.listingMode === 'all'
  );
}

export function isQuoteRentable(q: PublicSwapRentListing): boolean {
  if (typeof q.availableForRent === 'boolean') return q.availableForRent && q.rentPrice > 0;
  return (
    (q.listingMode === 'rent' ||
      q.listingMode === 'both' ||
      q.listingMode === 'rent_buy' ||
      q.listingMode === 'all') &&
    q.rentPrice > 0
  );
}

export function isQuoteBuyable(q: PublicSwapRentListing): boolean {
  if (typeof q.availableForBuy === 'boolean') {
    return q.availableForBuy && (q.buyPrice || 0) > 0;
  }
  return (
    (q.listingMode === 'buy' ||
      q.listingMode === 'swap_buy' ||
      q.listingMode === 'rent_buy' ||
      q.listingMode === 'all') &&
    (q.buyPrice || 0) > 0
  );
}

export function formatAvailabilityLabel(hasSwap: boolean, hasRent: boolean, hasBuy: boolean): string {
  const parts: string[] = [];
  if (hasSwap) parts.push('Swap');
  if (hasRent) parts.push('Rent');
  if (hasBuy) parts.push('Buy');
  if (parts.length === 0) return 'Vernunt Listed';
  if (parts.length === 1) return `${parts[0]} Only`;
  return parts.join(' · ');
}

export type CanonicalCondition = 'Box Piece' | 'Likely New' | 'Regularly Used' | 'Needs Repair';

export const CONDITION_OPTIONS: CanonicalCondition[] = [
  'Box Piece',
  'Likely New',
  'Regularly Used',
  'Needs Repair',
];

export function normalizeConditionLabel(raw: SwapRentCondition | string): CanonicalCondition {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'box piece' || lower.includes('factory sealed') || lower.includes('brand new')) {
    return 'Box Piece';
  }
  if (lower === 'likely new' || lower === 'like new') return 'Likely New';
  if (lower === 'needs repair') return 'Needs Repair';
  return 'Regularly Used';
}

export function getConditionBadgeStyle(condition: CanonicalCondition): {
  badgeClass: string;
  dotColor: string;
} {
  switch (condition) {
    case 'Box Piece':
      return {
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dotColor: 'bg-emerald-600',
      };
    case 'Likely New':
      return {
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
        dotColor: 'bg-sky-600',
      };
    case 'Regularly Used':
      return {
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotColor: 'bg-amber-600',
      };
    case 'Needs Repair':
      return {
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        dotColor: 'bg-rose-600',
      };
  }
}

export function normalizeProductGroupKey(brand: string, title: string): string {
  const clean = (str: string) =>
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return `${clean(brand || 'verified')}::${clean(title)}`;
}

export function groupListingsByProduct(listings: PublicSwapRentListing[]): GroupedSwapRentProduct[] {
  const map = new Map<string, PublicSwapRentListing[]>();

  for (const item of listings) {
    const brand = (item.brand || item.brandOrAuthor || 'Vernunt').trim();
    const key = normalizeProductGroupKey(brand, item.title);
    const arr = map.get(key);
    if (arr) {
      arr.push(item);
    } else {
      map.set(key, [item]);
    }
  }

  const groups: GroupedSwapRentProduct[] = [];

  for (const [groupKey, rawQuotes] of map.entries()) {
    // Sort quotes strictly by lowest quoted price first (rent price if rentable, else buy price, else MRP)
    const quotes = [...rawQuotes].sort((a, b) => {
      const aRentable = isQuoteRentable(a);
      const bRentable = isQuoteRentable(b);
      if (aRentable && bRentable && a.rentPrice !== b.rentPrice) {
        return a.rentPrice - b.rentPrice;
      }
      if (aRentable !== bRentable) return aRentable ? -1 : 1;
      const aBuy = isQuoteBuyable(a) ? a.buyPrice || 0 : Number.MAX_SAFE_INTEGER;
      const bBuy = isQuoteBuyable(b) ? b.buyPrice || 0 : Number.MAX_SAFE_INTEGER;
      if (aBuy !== bBuy) return aBuy - bBuy;
      return a.mrp - b.mrp;
    });

    const leadQuote = quotes[0];
    const rentableQuotes = quotes.filter((q) => isQuoteRentable(q));
    const buyableQuotes = quotes
      .filter((q) => isQuoteBuyable(q))
      .sort((a, b) => (a.buyPrice || 0) - (b.buyPrice || 0));
    const lowestRentPrice = rentableQuotes.length > 0 ? rentableQuotes[0].rentPrice : null;
    const highestRentPrice =
      rentableQuotes.length > 0 ? rentableQuotes[rentableQuotes.length - 1].rentPrice : null;
    const lowestRentPeriod = rentableQuotes.length > 0 ? rentableQuotes[0].rentPeriod : 'Monthly';
    const lowestBuyPrice = buyableQuotes.length > 0 ? buyableQuotes[0].buyPrice || null : null;
    const highestBuyPrice =
      buyableQuotes.length > 0
        ? buyableQuotes[buyableQuotes.length - 1].buyPrice || null
        : null;
    const mrps = quotes.map((q) => q.mrp);
    const conditionSet = new Set<CanonicalCondition>();
    for (const q of quotes) {
      conditionSet.add(normalizeConditionLabel(q.condition));
    }

    const availableConditions = CONDITION_OPTIONS.filter((c) => conditionSet.has(c));

    groups.push({
      groupKey,
      brand: (leadQuote.brand || leadQuote.brandOrAuthor || 'Vernunt').trim(),
      title: leadQuote.title,
      category: leadQuote.category,
      ageGroup: leadQuote.ageGroup,
      gender: leadQuote.gender || 'Unisex',
      quotes,
      lowestRentPrice,
      highestRentPrice,
      lowestRentPeriod,
      lowestBuyPrice,
      highestBuyPrice,
      minMrp: Math.min(...mrps),
      maxMrp: Math.max(...mrps),
      hasSwap: quotes.some((q) => isQuoteSwappable(q)),
      hasRent: rentableQuotes.length > 0,
      hasBuy: buyableQuotes.length > 0,
      leadQuote,
      availableConditions,
    });
  }

  return groups;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatSwapWorthRange(
  mrp: number,
  listing?: Partial<PublicSwapRentListing>
): string {
  const safeMrp = Math.max(0, Math.round(mrp || 0));
  if (safeMrp <= 0) return 'Swap pts';
  const pts = getListingSwapPoints({
    swapPoints: listing?.swapPoints,
    mrp: safeMrp,
    condition: listing?.condition,
    category: listing?.category,
    title: listing?.title,
    description: listing?.description,
  });
  return formatPts(pts);
}

export function getSwapInspectionAmount(quote: PublicSwapRentListing): number {
  const baseVal =
    quote.rentPrice > 0
      ? quote.rentPrice
      : Math.round((quote.mrp || 0) * 0.1);
  return Math.round(baseVal * 0.1);
}

interface SwapRentProductPageProps {
  group: GroupedSwapRentProduct;
  onBack: () => void;
  onRentNow: (quote: PublicSwapRentListing) => void;
  onMakeOffer: (quote: PublicSwapRentListing) => void;
  onBuyNow: (quote: PublicSwapRentListing) => void;
  onMakeBuyOffer?: (quote: PublicSwapRentListing) => void;
  onSwapQuote: (quote: PublicSwapRentListing) => void;
  includeInspection?: boolean;
  onToggleInspection?: (checked: boolean) => void;
}

export const SwapRentProductPage: React.FC<SwapRentProductPageProps> = ({
  group,
  onBack,
  onRentNow,
  onMakeOffer,
  onBuyNow,
  onMakeBuyOffer,
  onSwapQuote,
  includeInspection = true,
  onToggleInspection,
}) => {
  const [conditionFilter, setConditionFilter] = useState<'All' | CanonicalCondition>('All');
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>(group.quotes[0]?.id || '');
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [showSwapGuide, setShowSwapGuide] = useState<boolean>(false);

  const visibleQuotes = useMemo(() => {
    if (conditionFilter === 'All') return group.quotes;
    return group.quotes.filter((q) => normalizeConditionLabel(q.condition) === conditionFilter);
  }, [group.quotes, conditionFilter]);

  // Keep selected quote in sync with active filter / group change
  useEffect(() => {
    if (!visibleQuotes.some((q) => q.id === selectedQuoteId)) {
      setSelectedQuoteId(visibleQuotes[0]?.id || group.quotes[0]?.id || '');
    }
  }, [visibleQuotes, selectedQuoteId, group.quotes]);

  const selectedQuote = useMemo(() => {
    return (
      visibleQuotes.find((q) => q.id === selectedQuoteId) ||
      visibleQuotes[0] ||
      group.quotes[0]
    );
  }, [visibleQuotes, selectedQuoteId, group.quotes]);

  const selectedPhotos = useMemo(() => {
    if (!selectedQuote) return [];
    const urls = [selectedQuote.imageUrl, ...(selectedQuote.additionalImages || [])].filter(Boolean);
    return Array.from(new Set(urls));
  }, [selectedQuote]);

  const selectedVideoUrl = selectedQuote?.videoUrl || '';
  const totalMediaCount = selectedPhotos.length + (selectedVideoUrl ? 1 : 0);
  const isVideoActive = Boolean(selectedVideoUrl) && activePhotoIndex === selectedPhotos.length;

  useEffect(() => {
    setActivePhotoIndex(0);
  }, [selectedQuote?.id]);

  if (!selectedQuote) return null;

  const selectedCondition = normalizeConditionLabel(selectedQuote.condition);
  const selectedCondStyle = getConditionBadgeStyle(selectedCondition);
  const canRentSelected = isQuoteRentable(selectedQuote);
  const canSwapSelected = isQuoteSwappable(selectedQuote);
  const canBuySelected = isQuoteBuyable(selectedQuote);
  const hasMultipleQuotes = group.quotes.length > 1;
  const isFixedBarVisible =
    hasMultipleQuotes &&
    !selectedQuote.isMine &&
    (canRentSelected || canBuySelected || canSwapSelected);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('vernunt-action-bar-visible', { detail: isFixedBarVisible })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('vernunt-action-bar-visible', { detail: false })
      );
    };
  }, [isFixedBarVisible]);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const currentPhoto = selectedPhotos[activePhotoIndex] || selectedQuote.imageUrl;

  const swapShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?tab=swap_rent&swap=${encodeURIComponent(group.groupKey)}`
      : '';
  const swapSharePriceLabel =
    group.hasRent && group.lowestRentPrice !== null
      ? `${group.quotes.length > 1 ? 'From ' : ''}${formatInr(group.lowestRentPrice)}${
          group.lowestRentPeriod === 'Weekly'
            ? '/wk'
            : group.lowestRentPeriod === 'Bi-Weekly'
            ? '/2wk'
            : '/mo'
        }`
      : group.hasBuy && group.lowestBuyPrice !== null
      ? `${group.quotes.length > 1 ? 'From ' : ''}${formatInr(group.lowestBuyPrice)}`
      : 'Swap Available';

  const handleOpenPhotosForQuote = (quote: PublicSwapRentListing, openFullscreen = false) => {
    setSelectedQuoteId(quote.id);
    setActivePhotoIndex(0);
    if (openFullscreen) {
      setLightboxOpen(true);
    }
  };

  return (
    <div className={`space-y-6 animate-fade-in ${hasMultipleQuotes ? 'pb-28' : ''}`}>
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-stone-700 hover:text-stone-950 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Kids Products
        </button>

        <div className="flex items-center gap-2 text-xs text-stone-500">
          <span className="font-semibold text-stone-800">{group.brand}</span>
          <span aria-hidden="true">/</span>
          <span>{group.category}</span>
          <span aria-hidden="true">·</span>
          <span>Ages {group.ageGroup}</span>
          {group.gender && (
            <>
              <span aria-hidden="true">·</span>
              <span>{group.gender}</span>
            </>
          )}
        </div>
      </div>

      {/* Main 2-Column Split: Photo Gallery (Left) + Sorted Quotes & Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: Sticky Photo Viewer for Selected Quote */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            <div className="relative aspect-[4/3] min-h-[240px] bg-stone-100 overflow-hidden group">
              {isVideoActive && selectedVideoUrl ? (() => {
                const embedStreamUrl = extractSafeVideoEmbedUrl(selectedVideoUrl);
                if (embedStreamUrl) {
                  return (
                    <iframe
                      key={embedStreamUrl}
                      src={embedStreamUrl}
                      title={`${group.brand} ${group.title} video`}
                      className="w-full h-full border-0 bg-stone-950 relative z-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  );
                }
                return (
                  <video
                    key={selectedVideoUrl}
                    src={selectedVideoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain bg-stone-950"
                  />
                );
              })() : (
                <img
                  src={getOptimizedImageUrl(currentPhoto, 900, 82)}
                  alt={`${group.brand} ${group.title} - Quote photo ${activePhotoIndex + 1}`}
                  referrerPolicy="no-referrer"
                  {...({ fetchpriority: 'high' } as React.ImgHTMLAttributes<HTMLImageElement>)}
                  decoding="async"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.dataset.fallbackApplied !== '1' && currentPhoto) {
                      target.dataset.fallbackApplied = '1';
                      target.src = currentPhoto;
                    }
                  }}
                  className="w-full h-full object-cover object-center transition-opacity duration-200"
                />
              )}

              {/* Vernunt Verified Marker */}
              <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md bg-white/95 backdrop-blur-sm border border-emerald-200 text-[11px] font-bold text-emerald-800 inline-flex items-center gap-1.5 pointer-events-none">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                Vernunt Verified
              </div>

              {/* Media Counter + Fullscreen Zoom */}
              <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-md bg-stone-900/75 text-white text-[11px] font-semibold tabular-nums">
                  {activePhotoIndex + 1} / {Math.max(totalMediaCount, 1)}
                </span>
                {!isVideoActive && (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="p-1.5 rounded-md bg-white/95 hover:bg-white text-stone-800 border border-stone-200 shadow-xs cursor-pointer"
                    aria-label="Expand photos fullscreen"
                    title="Inspect photos larger"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Prev / Next Arrows if multiple photos or video */}
              {totalMediaCount > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIndex((prev) =>
                        prev === 0 ? totalMediaCount - 1 : prev - 1
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-stone-800 border border-stone-200 shadow-sm flex items-center justify-center cursor-pointer"
                    aria-label="Previous media"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIndex((prev) =>
                        prev === totalMediaCount - 1 ? 0 : prev + 1
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-stone-800 border border-stone-200 shadow-sm flex items-center justify-center cursor-pointer"
                    aria-label="Next media"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Active Quote Photo Caption & Thumbnails */}
            <div className="p-4 border-t border-stone-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-stone-700">
                  <Camera className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                  <span>
                    Showing photos for{' '}
                    <strong className="text-stone-900 tabular-nums">
                      {canRentSelected
                        ? `${formatInr(selectedQuote.rentPrice)}/${selectedQuote.rentPeriod}`
                        : `MRP ${formatInr(selectedQuote.mrp)}`}
                    </strong>
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${selectedCondStyle.badgeClass}`}
                >
                  {selectedCondition}
                </span>
              </div>

              {totalMediaCount > 1 && (
                <div className="grid grid-cols-5 gap-2">
                  {selectedPhotos.map((photoUrl, idx) => (
                    <button
                      key={`${selectedQuote.id}-gallery-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        activePhotoIndex === idx
                          ? 'border-stone-900 ring-1 ring-stone-900/20'
                          : 'border-stone-200 opacity-75 hover:opacity-100'
                      }`}
                      aria-label={`Select photo ${idx + 1}`}
                    >
                      <img
                        src={getOptimizedImageUrl(photoUrl, 200, 72)}
                        alt={`Thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (target.dataset.fallbackApplied !== '1') {
                            target.dataset.fallbackApplied = '1';
                            target.src = photoUrl;
                          }
                        }}
                        className="w-full h-full object-cover bg-stone-100"
                      />
                    </button>
                  ))}
                  {selectedVideoUrl && (
                    <button
                      key={`${selectedQuote.id}-gallery-video`}
                      type="button"
                      onClick={() => setActivePhotoIndex(selectedPhotos.length)}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 bg-stone-900 text-white ${
                        isVideoActive
                          ? 'border-indigo-500 ring-1 ring-indigo-400/40'
                          : 'border-stone-700 opacity-85 hover:opacity-100'
                      }`}
                      aria-label="Play product video"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span className="text-[10px] font-bold">Video</span>
                    </button>
                  )}
                </div>
              )}

              <ProductShareControl
                title={group.title}
                vendorOrBrand={group.brand}
                priceLabel={swapSharePriceLabel}
                shareUrl={swapShareUrl}
                onFeedback={(msg) => {
                  setShareFeedback(msg);
                  window.setTimeout(() => setShareFeedback(null), 3500);
                }}
              />
              {shareFeedback && (
                <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-center">
                  {shareFeedback}
                </p>
              )}

              <p className="text-xs text-stone-600 leading-relaxed pt-1">
                {selectedQuote.description}
              </p>

              <div className="pt-2.5 border-t border-stone-100 flex items-center gap-2 text-xs text-stone-600">
                <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  <strong className="text-stone-900">Vernunt Verify, Sanitize &amp; Deliver:</strong>{' '}
                  Vernunt will verify, sanitize, and deliver it straight to your doorstep.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Product Header + Lowest-Sorted Quotes List + Contiguous Buy/Offer Actions */}
        <div className="lg:col-span-7 space-y-5">
          {/* Product Header */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-700">
              {group.brand}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 text-balance">
              {group.title}
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Vernunt Verified
              </span>
              {selectedQuote.aiPreScreened && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Pre-Screened
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {group.quotes.length} {group.quotes.length === 1 ? 'Quote Available' : 'Quotes Available'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                MRP {group.minMrp === group.maxMrp ? formatInr(group.minMrp) : `${formatInr(group.minMrp)}–${formatInr(group.maxMrp)}`}
              </span>
              <span aria-hidden="true">·</span>
              <span>Ages {group.ageGroup}</span>
              <span aria-hidden="true">·</span>
              <span>{group.gender}</span>
            </div>

            {/* Stage 1 AI QA Metadata & 2-Step Verification Assurance */}
            <div className="mt-4 pt-3.5 border-t border-stone-100 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {selectedQuote.aiConditionGrade && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-xs font-bold text-stone-800">
                    AI Grade: <span className="text-stone-950">{selectedQuote.aiConditionGrade}</span>
                  </span>
                )}
                {selectedQuote.ecdAgeBracket && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-800">
                    ECD Age: {selectedQuote.ecdAgeBracket}
                  </span>
                )}
                {group.category === 'Consumables' && selectedQuote.sealIntact !== false && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                    <PackageCheck className="w-3.5 h-3.5" />
                    Factory Sealed Only
                  </span>
                )}
              </div>

              {/* Consumables OCR Verified Expiry & Batch Details */}
              {group.category === 'Consumables' && (selectedQuote.expiryDate || selectedQuote.batchNumber) && (
                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {selectedQuote.expiryDate && (
                      <span className="inline-flex items-center gap-1.5 font-extrabold">
                        <CalendarClock className="w-4 h-4 text-indigo-700" />
                        OCR Expiry: {selectedQuote.expiryDate}
                      </span>
                    )}
                    {selectedQuote.batchNumber && (
                      <span>
                        Batch: <strong className="font-bold">{selectedQuote.batchNumber}</strong>
                      </span>
                    )}
                  </div>
                  {typeof selectedQuote.shelfLifeMonthsRemaining === 'number' && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[11px] font-bold text-emerald-700 tabular-nums">
                      {selectedQuote.shelfLifeMonthsRemaining}+ months shelf life
                    </span>
                  )}
                </div>
              )}

              {/* Toys Choking Hazard Advisory (when flagged by Stage 1 AI) */}
              {selectedQuote.aiChokingHazardFlag && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Safety Advisory:</strong>{' '}
                    {selectedQuote.aiChokingHazardNote ||
                      'Contains small pieces; adult supervision recommended for children under 3 years.'}
                  </span>
                </div>
              )}

              {/* Protected by Vernunt 2-Step Verification Badge */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-950">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-emerald-900">
                    Protected by Vernunt 2-Step Verification
                  </p>
                  <p className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
                    <strong>Stage 1:</strong> AI Pre-Screened for condition, safety &amp; expiry.{' '}
                    <strong>Stage 2:</strong> Payment stays in Escrow while our Hub/Pickup Inspector physically verifies every item and issues a Digital Certificate before delivery.
                  </p>
                </div>
              </div>
            </div>

            {(group.lowestRentPrice !== null || group.lowestBuyPrice !== null || (group.hasSwap && group.minMrp > 0)) && (
              <div
                className={`mt-4 pt-4 border-t border-stone-100 grid grid-cols-1 gap-4 ${
                  [
                    group.lowestBuyPrice !== null,
                    group.lowestRentPrice !== null,
                    group.hasSwap && group.minMrp > 0,
                  ].filter(Boolean).length >= 3
                    ? 'sm:grid-cols-3'
                    : 'sm:grid-cols-2'
                }`}
              >
                {group.lowestBuyPrice !== null && (
                  <div>
                    <span className="text-xs text-emerald-700 font-semibold">Buy Pre-Owned from</span>
                    <p className="text-2xl font-extrabold text-emerald-800 tabular-nums">
                      {formatInr(group.lowestBuyPrice)}
                      <span className="text-xs font-semibold text-stone-400 line-through ml-2">
                        MRP {formatInr(group.minMrp)}
                      </span>
                    </p>
                    {group.quotes.length > 1 &&
                      group.highestBuyPrice !== null &&
                      group.highestBuyPrice > group.lowestBuyPrice && (
                        <p className="text-xs text-stone-500 tabular-nums mt-0.5">
                          Buy range: {formatInr(group.lowestBuyPrice)} – {formatInr(group.highestBuyPrice)}
                        </p>
                      )}
                  </div>
                )}

                {group.lowestRentPrice !== null && (
                  <div>
                    <span className="text-xs text-stone-500">Lowest quoted rent</span>
                    <p className="text-2xl font-extrabold text-stone-900 tabular-nums">
                      {formatInr(group.lowestRentPrice)}
                      <span className="text-sm font-semibold text-stone-500">
                        {' '}
                        / {group.lowestRentPeriod}
                      </span>
                    </p>
                    {group.quotes.length > 1 &&
                      group.highestRentPrice !== null &&
                      group.highestRentPrice > group.lowestRentPrice && (
                        <p className="text-xs text-stone-500 tabular-nums mt-0.5">
                          Range: {formatInr(group.lowestRentPrice)} – {formatInr(group.highestRentPrice)}
                        </p>
                      )}
                  </div>
                )}

                {group.hasSwap && group.minMrp > 0 && (
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-amber-700 font-semibold">Swap Price (Points)</span>
                      <button
                        type="button"
                        onClick={() => setShowSwapGuide(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[10px] font-extrabold text-amber-900 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3 text-amber-600" />
                        Swap Guide
                      </button>
                    </div>
                    <p className="text-xl sm:text-2xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                      {formatPts(getListingSwapPoints(group.leadQuote))}
                    </p>
                    <p className="text-xs text-stone-500 tabular-nums mt-0.5">
                      {formatPtsInrHelper(getListingSwapPoints(group.leadQuote))} · Shipping {formatInr(getSwapShippingInr(group.leadQuote))} (₹ only)
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quotes List Section (Sorted Lowest Quoted Price First) */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Compare All Quotes ({visibleQuotes.length})
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Sorted from lowest quoted amount first. Select any quote to inspect its photos and rent, make an offer, or swap.
                </p>
              </div>
            </div>

            {/* Condition Filter Buttons (when multiple conditions exist) */}
            {group.availableConditions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConditionFilter('All')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    conditionFilter === 'All'
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  All ({group.quotes.length})
                </button>
                {group.availableConditions.map((cond) => {
                  const count = group.quotes.filter(
                    (q) => normalizeConditionLabel(q.condition) === cond
                  ).length;
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setConditionFilter(cond)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        conditionFilter === cond
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {cond} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Compact Responsive Quotes Grid (2 per row on mobile, 3 per row on desktop) */}
            <div
              className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3"
              role="radiogroup"
              aria-label="Available product quotes"
            >
              {visibleQuotes.map((quote, idx) => {
                const isSelected = quote.id === selectedQuote.id;
                const cond = normalizeConditionLabel(quote.condition);
                const condStyle = getConditionBadgeStyle(cond);
                const quotePhotos = [quote.imageUrl, ...(quote.additionalImages || [])].filter(Boolean);
                const quoteCanRent = isQuoteRentable(quote);
                const quoteCanSwap = isQuoteSwappable(quote);
                const quoteCanBuy = isQuoteBuyable(quote);
                const isLowestQuote =
                  conditionFilter === 'All' && idx === 0 && group.quotes.length > 1;
                const shippingAmt = quoteCanRent
                  ? quote.rentShippingCharge
                  : quoteCanBuy
                  ? quote.buyShippingCharge ?? quote.rentShippingCharge
                  : quote.swapShippingCharge;

                return (
                  <div
                    key={quote.id}
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={0}
                    onClick={() => setSelectedQuoteId(quote.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedQuoteId(quote.id);
                      }
                    }}
                    className={`rounded-xl border p-2.5 sm:p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 min-w-0 ${
                      isSelected
                        ? 'border-stone-900 bg-stone-50/95 ring-1 ring-stone-900/20 shadow-2xs'
                        : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/50'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      {/* Top Row: Radio + Condition Badge */}
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'border-stone-900 bg-stone-900 text-white'
                                : 'border-stone-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-bold leading-tight truncate ${condStyle.badgeClass}`}
                          >
                            {cond}
                          </span>
                        </div>
                        {isLowestQuote && (
                          <span className="text-[9px] font-extrabold text-emerald-700 shrink-0 leading-tight">
                            Lowest
                          </span>
                        )}
                      </div>

                      {/* Primary Price + Buy / Swap Compact Pills */}
                      <div className="space-y-1">
                        {quoteCanRent ? (
                          <p className="text-sm sm:text-base font-extrabold text-stone-900 tabular-nums leading-tight">
                            {formatInr(quote.rentPrice)}
                            <span className="text-[10px] font-semibold text-stone-500">
                              /{quote.rentPeriod === 'Monthly' ? 'mo' : quote.rentPeriod.toLowerCase()}
                            </span>
                          </p>
                        ) : quoteCanBuy && quote.buyPrice ? (
                          <p className="text-sm sm:text-base font-extrabold text-emerald-800 tabular-nums leading-tight">
                            Buy {formatInr(quote.buyPrice)}
                          </p>
                        ) : (
                          <p className="text-sm sm:text-base font-extrabold text-amber-700 tabular-nums leading-tight">
                            {formatPts(getListingSwapPoints(quote))}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-1">
                          {quoteCanRent && quoteCanBuy && quote.buyPrice && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9px] sm:text-[10px] font-extrabold text-emerald-800 tabular-nums">
                              Buy {formatInr(quote.buyPrice)}
                            </span>
                          )}
                          {(quoteCanRent || quoteCanBuy) && quoteCanSwap && quote.mrp > 0 && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[9px] sm:text-[10px] font-extrabold text-amber-900 tabular-nums">
                              Swap {formatPts(getListingSwapPoints(quote))}
                            </span>
                          )}
                          {quote.isMine && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-[9px] font-bold text-indigo-700">
                              Yours
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Tiny Metadata */}
                      <div className="text-[10px] text-stone-500 leading-snug space-y-0.5 tabular-nums">
                        <p className="truncate font-medium text-stone-700">
                          {quote.ownerDisplayName}
                        </p>
                        <p className="truncate">
                          Ship: <strong className="text-stone-700">{shippingAmt > 0 ? formatInr(shippingAmt) : 'Free'}</strong>
                        </p>
                      </div>
                    </div>

                    {/* Compact View Photos Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPhotosForQuote(quote, true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-[10px] sm:text-[11px] font-bold text-stone-800 transition-colors cursor-pointer"
                    >
                      <Camera className="w-3 h-3 text-stone-600 shrink-0" />
                      <span className="truncate">Photos ({quotePhotos.length})</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Contiguous Action Bar for the Currently Selected Quote */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-stone-100">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Selected Quote Summary
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {canRentSelected && (
                    <span className="text-xl font-extrabold text-stone-900 tabular-nums">
                      {formatInr(selectedQuote.rentPrice)} / {selectedQuote.rentPeriod}
                    </span>
                  )}
                  {canBuySelected && selectedQuote.buyPrice && (
                    <span className="text-lg font-extrabold text-emerald-800 tabular-nums">
                      {canRentSelected ? '· ' : ''}Buy {formatInr(selectedQuote.buyPrice)}
                    </span>
                  )}
                  {canSwapSelected && selectedQuote.mrp > 0 && (
                    <span className="text-base sm:text-lg font-extrabold text-amber-700 tabular-nums">
                      {canRentSelected || canBuySelected ? '· ' : ''}Swap {formatPts(getListingSwapPoints(selectedQuote))}{' '}
                      <span className="text-xs font-medium text-stone-500">
                        ({formatPtsInrHelper(getListingSwapPoints(selectedQuote))})
                      </span>
                    </span>
                  )}
                  {!canRentSelected && !canBuySelected && !(canSwapSelected && selectedQuote.mrp > 0) && (
                    <span className="text-xl font-extrabold text-amber-700 tabular-nums">
                      {formatPts(getListingSwapPoints(selectedQuote))}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${selectedCondStyle.badgeClass}`}
                  >
                    {selectedCondition}
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-1 tabular-nums">
                  Available for {formatAvailabilityLabel(canSwapSelected, canRentSelected, canBuySelected)}
                  {' · '}Shipping:{' '}
                  <strong className="text-stone-700">
                    {(canRentSelected
                      ? selectedQuote.rentShippingCharge
                      : canBuySelected
                      ? selectedQuote.buyShippingCharge ?? selectedQuote.rentShippingCharge
                      : selectedQuote.swapShippingCharge) > 0
                      ? formatInr(
                          canRentSelected
                            ? selectedQuote.rentShippingCharge
                            : canBuySelected
                            ? selectedQuote.buyShippingCharge ?? selectedQuote.rentShippingCharge
                            : selectedQuote.swapShippingCharge
                        )
                      : 'Free'}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Inspect {selectedPhotos.length} {selectedPhotos.length === 1 ? 'Photo' : 'Photos'}
              </button>
            </div>

            {/* Optional Buyer Inspection Charge (10% with exact ₹ amount shown on frontend) */}
            {!selectedQuote.isMine && (
              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/90 cursor-pointer hover:bg-emerald-50 transition-colors">
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={includeInspection}
                    onChange={(e) => onToggleInspection?.(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-emerald-400 accent-emerald-700 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-stone-900">
                        Vernunt Physical Inspection (10%)
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-bold text-emerald-800">
                        Optional
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                      Add hands-on quality, safety &amp; sanitization check before doorstep delivery. Uncheck to skip.
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  {((canRentSelected ? 1 : 0) + (canBuySelected && selectedQuote.buyPrice ? 1 : 0) + (canSwapSelected ? 1 : 0)) > 1 ? (
                    <div className="space-y-0.5">
                      {canRentSelected && (
                        <p className="text-xs font-extrabold text-emerald-800">
                          Rent +{formatInr(Math.round(selectedQuote.rentPrice * 0.1))}
                        </p>
                      )}
                      {canBuySelected && selectedQuote.buyPrice && (
                        <p className="text-xs font-extrabold text-emerald-800">
                          Buy +{formatInr(Math.round(selectedQuote.buyPrice * 0.1))}
                        </p>
                      )}
                      {canSwapSelected && (
                        <p className="text-xs font-extrabold text-amber-800">
                          Swap +{formatInr(getSwapInspectionAmount(selectedQuote))}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm font-extrabold text-emerald-800">
                      +
                      {formatInr(
                        canRentSelected
                          ? Math.round(selectedQuote.rentPrice * 0.1)
                          : canBuySelected && selectedQuote.buyPrice
                          ? Math.round(selectedQuote.buyPrice * 0.1)
                          : getSwapInspectionAmount(selectedQuote)
                      )}
                    </p>
                  )}
                  <p className="text-[10px] text-stone-500">
                    {includeInspection ? 'Added' : 'Skipped'}
                  </p>
                </div>
              </label>
            )}

            {selectedQuote.isMine ? (
              <div className="py-3 px-4 rounded-xl bg-stone-100 text-stone-600 text-xs font-semibold text-center">
                This selected quote is your active listing. Select another quote above to buy, rent, or swap.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch gap-2.5">
                {canBuySelected && selectedQuote.buyPrice && (
                  <button
                    type="button"
                    onClick={() => onBuyNow(selectedQuote)}
                    className={`h-11 sm:h-12 sm:flex-1 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap ${
                      !canRentSelected && !onMakeBuyOffer && !canSwapSelected ? 'col-span-2' : ''
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>Buy Now</span>
                  </button>
                )}
                {canRentSelected && (
                  <button
                    type="button"
                    onClick={() => onRentNow(selectedQuote)}
                    className="h-11 sm:h-12 sm:flex-1 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#6EE200] hover:bg-[#5FD000] active:bg-[#52B800] text-[#0A2536] text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>Rent Now</span>
                  </button>
                )}
                {(canRentSelected || (canBuySelected && onMakeBuyOffer)) && (
                  <button
                    type="button"
                    onClick={() =>
                      canRentSelected
                        ? onMakeOffer(selectedQuote)
                        : onMakeBuyOffer?.(selectedQuote)
                    }
                    className={`h-11 sm:h-12 sm:flex-1 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#0B3558] hover:bg-[#082944] active:bg-[#061E33] text-white text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap ${
                      canBuySelected && canRentSelected && !canSwapSelected ? 'col-span-2' : ''
                    }`}
                  >
                    <HandCoins className="w-4 h-4 shrink-0" />
                    <span>Make Offer</span>
                  </button>
                )}
                {canSwapSelected && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSwapGuide(true)}
                      className="h-11 sm:h-12 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#FFFBF2] hover:bg-amber-50 border border-amber-300 text-amber-950 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Swap Guide</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwapQuote(selectedQuote)}
                      className={`h-11 sm:h-12 sm:flex-1 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                        canRentSelected || canBuySelected
                          ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                          : 'bg-rose-500 hover:bg-rose-600 text-white shadow-xs'
                      }`}
                    >
                      <ArrowLeftRight className="w-4 h-4 shrink-0" />
                      <span>Swap Now · {formatPts(getListingSwapPoints(selectedQuote))}</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Photo Lightbox Modal for Inspecting Selected Quote's Photos */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[95] bg-stone-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  {group.brand} · {selectedCondition}
                </p>
                <h4 className="text-sm font-extrabold text-stone-900 truncate">
                  {group.title} —{' '}
                  {canRentSelected
                    ? `${formatInr(selectedQuote.rentPrice)}/${selectedQuote.rentPeriod}`
                    : `MRP ${formatInr(selectedQuote.mrp)}`}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
                aria-label="Close photo viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-[4/3] bg-stone-100">
              <img
                src={currentPhoto}
                alt={`${group.title} photo ${activePhotoIndex + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-stone-950"
              />
              {selectedPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIndex((prev) =>
                        prev === 0 ? selectedPhotos.length - 1 : prev - 1
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 text-stone-900 shadow-md flex items-center justify-center cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIndex((prev) =>
                        prev === selectedPhotos.length - 1 ? 0 : prev + 1
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 text-stone-900 shadow-md flex items-center justify-center cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="p-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {selectedPhotos.map((url, idx) => (
                  <button
                    key={`lb-thumb-${idx}`}
                    type="button"
                    onClick={() => setActivePhotoIndex(idx)}
                    className={`w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      activePhotoIndex === idx ? 'border-stone-900' : 'border-stone-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`Photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>

              {!selectedQuote.isMine && canRentSelected && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxOpen(false);
                      onRentNow(selectedQuote);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#6EE200] hover:bg-[#5FD000] text-[#0A2536] text-xs font-extrabold cursor-pointer"
                  >
                    Rent Now ({formatInr(selectedQuote.rentPrice)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxOpen(false);
                      onMakeOffer(selectedQuote);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0B3558] hover:bg-[#082944] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Make Offer
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* FIXED BOTTOM ACTION BAR ABOVE FOOTER NAVIGATION — ONLY SHOWN WHEN VIEWING MULTIPLE QUOTES */}
      {hasMultipleQuotes && !selectedQuote.isMine && (canRentSelected || canBuySelected || canSwapSelected) && (
        <div
          id="multi-quote-fixed-action-bar"
          className="fixed left-0 right-0 bottom-[64px] sm:bottom-[68px] z-[45] bg-white/95 backdrop-blur-md border-t border-stone-200 shadow-[0_-6px_24px_rgba(15,23,42,0.10)]"
        >
          <div className="w-full px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
            {/* Selected Quote Price & Condition */}
            <div className="min-w-0 shrink hidden sm:block">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-extrabold text-stone-900 tabular-nums truncate">
                  {canRentSelected
                    ? `${formatInr(selectedQuote.rentPrice)}/${selectedQuote.rentPeriod}`
                    : canBuySelected && selectedQuote.buyPrice
                    ? `Buy ${formatInr(selectedQuote.buyPrice)}`
                    : `Swap w/ ${formatSwapWorthRange(selectedQuote.mrp)}`}
                </span>
                {canRentSelected && canBuySelected && selectedQuote.buyPrice && (
                  <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                    · Buy {formatInr(selectedQuote.buyPrice)}
                  </span>
                )}
                {(canRentSelected || canBuySelected) && canSwapSelected && selectedQuote.mrp > 0 && (
                  <span className="text-xs font-extrabold text-amber-800 tabular-nums">
                    · Swap w/ {formatSwapWorthRange(selectedQuote.mrp)}
                  </span>
                )}
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${selectedCondStyle.badgeClass}`}
                >
                  {selectedCondition}
                </span>
              </div>
              <p className="text-[10px] text-stone-500 truncate">
                {group.quotes.length} quotes · Selected quote
              </p>
            </div>

            {/* Action Buttons: Buy Now, Rent Now & Make Offer */}
            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              {canBuySelected && selectedQuote.buyPrice && (
                <button
                  type="button"
                  onClick={() => onBuyNow(selectedQuote)}
                  className="flex-1 sm:flex-initial h-10 sm:h-11 inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>Buy Now</span>
                </button>
              )}
              {canRentSelected && (
                <button
                  type="button"
                  onClick={() => onRentNow(selectedQuote)}
                  className="flex-1 sm:flex-initial h-10 sm:h-11 inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-xl bg-[#6EE200] hover:bg-[#5FD000] active:bg-[#52B800] text-[#0A2536] text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>Rent Now</span>
                </button>
              )}
              {(canRentSelected || (canBuySelected && onMakeBuyOffer)) && (
                <button
                  type="button"
                  onClick={() =>
                    canRentSelected
                      ? onMakeOffer(selectedQuote)
                      : onMakeBuyOffer?.(selectedQuote)
                  }
                  className="flex-1 sm:flex-initial h-10 sm:h-11 inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-xl bg-[#0B3558] hover:bg-[#082944] active:bg-[#061E33] text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <HandCoins className="w-3.5 h-3.5 shrink-0" />
                  <span>Make Offer</span>
                </button>
              )}
              {canSwapSelected && !canRentSelected && !canBuySelected && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowSwapGuide(true)}
                    className="h-10 sm:h-11 inline-flex items-center justify-center gap-1 px-3 rounded-xl bg-[#FFFBF2] hover:bg-amber-50 border border-amber-300 text-amber-950 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Guide</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwapQuote(selectedQuote)}
                    className="flex-1 sm:flex-initial h-10 sm:h-11 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-4 h-4 shrink-0" />
                    <span>Swap Now</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* How Swap Works Guide Modal with Live Worked Examples */}
      {showSwapGuide && (
        <SwapHowItWorksGuideModal
          listing={selectedQuote}
          onClose={() => setShowSwapGuide(false)}
          onStartSwap={!selectedQuote.isMine && canSwapSelected ? () => onSwapQuote(selectedQuote) : undefined}
        />
      )}
    </div>
  );
};

export default SwapRentProductPage;
