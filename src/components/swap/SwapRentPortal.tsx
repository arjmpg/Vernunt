import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { uploadAndCompressProductImage } from '../../utils/imageOptimizer';
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BookOpen,
  Box,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  HandCoins,
  ImagePlus,
  Inbox,
  Lock,
  Mail,
  MessageSquare,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Truck,
  Wallet,
  X,
  AlertCircle,
  Sparkles,
  MapPin,
  Store,
  BellRing,
  ArrowLeft,
} from 'lucide-react';
import type { ChildProfile } from '../../types';
import {
  isBangaloreLocation,
  reportNonBangaloreVisit,
  type LocalityItem,
} from '../../utils/geolocation';
import {
  cancelRentalRazorpaySubscription,
  completeRentPayment,
  createRentalRazorpaySubscription,
  fetchMySwapRentRequests,
  fetchSwapRentCatalog,
  resolveStage2Discrepancy,
  respondToSwapRentRequest,
  submitBuyRequest,
  submitRentRequest,
  submitSwapRequest,
  verifyRentalRazorpaySubscription,
  type PublicSwapRentListing,
  type PublicSwapRentRequest,
  type SwapRentCategory,
  type SwapRentCondition,
  type SwapRentGender,
  type VernuntLogisticsStatus,
} from '../../utils/swapRentApi';
import {
  fetchRazorpayConfig,
  openRazorpayCheckout,
  openRazorpaySubscriptionCheckout,
} from '../../utils/razorpayCheckout';
import {
  CONDITION_OPTIONS,
  SwapRentProductPage,
  formatAvailabilityLabel,
  formatSwapWorthRange,
  getConditionBadgeStyle,
  groupListingsByProduct,
  isQuoteBuyable,
  isQuoteRentable,
  isQuoteSwappable,
  normalizeConditionLabel,
} from './SwapRentProductPage';
import { SellerVerificationWizard } from './SellerVerificationWizard';
import { SwapPointsWalletTab } from './SwapPointsWalletTab';
import {
  POINT_VALUE_INR,
  SWAP_POINTS_UPDATED_EVENT,
  computeSwapCheckoutBreakdown,
  confirmSwapDeliveryAndReleaseEscrow,
  executePointSwapCheckout,
  formatPts,
  formatPtsInrHelper,
  getListingSwapPoints,
  getSwapPointsWallet,
  getSwapShippingInr,
  type SwapPointsWalletState,
} from '../../utils/swapPoints';
import { isAdminUser } from '../../utils/authRoleHelpers';
import { SoftCategoryNavHeader, type SoftCategoryItem } from '../common/SoftCategoryNavHeader';
import { CategoryCoverLinkModal } from '../common/CategoryCoverLinkModal';
import { buildSwapRentSoftCategories, SWAP_RENT_MODE_SUBCATEGORIES } from '../../data/categoryThemes';
import {
  fetchCategoryCovers,
  getCachedCategoryCovers,
  resetCategoryCover,
  saveCategoryCover,
  type CategoryCoverConfig,
} from '../../utils/categoryCoverApi';

interface SwapRentPortalProps {
  userProfile: ChildProfile | null;
  isAdmin?: boolean;
  onRequireAuth: () => void;
  selectedLocality?: LocalityItem | null;
  initialProductGroupKey?: string | null;
  onClearInitialProductGroupKey?: () => void;
  onExploreShop?: () => void;
  onOpenLocationPicker?: () => void;
}

const LOGISTICS_STEPS: { key: VernuntLogisticsStatus; label: string }[] = [
  { key: 'PICKUP_SCHEDULED', label: 'Pickup Scheduled' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'QUALITY_CHECKED', label: 'Sanitized & Checked' },
  { key: 'SHIPPED_TO_USER', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function matchesAgeBucket(ageGroupStr: string, bucket: string): boolean {
  if (bucket === 'All') return true;
  const nums = (String(ageGroupStr || '').match(/\d+/g) || []).map((n) => Number(n));
  if (nums.length === 0) return true;
  const itemMin = nums[0];
  const itemMax = nums.length > 1 ? nums[1] : itemMin + 3;
  if (bucket === '0-2') return itemMin <= 2 && itemMax >= 0;
  if (bucket === '2-5') return itemMin <= 5 && itemMax >= 2;
  if (bucket === '5-8') return itemMin <= 8 && itemMax >= 5;
  if (bucket === '8+') return itemMax >= 8;
  return true;
}

async function readFileAsDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a JPG, PNG, or WebP photo.');
  }
  const { url } = await uploadAndCompressProductImage(file);
  return url;
}

function formatRemainingTime(expiresAtIso: string | undefined, nowMs: number): string | null {
  if (!expiresAtIso) return null;
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m left`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;
}

function getRequestStatusMeta(req: PublicSwapRentRequest): { label: string; tone: string } {
  switch (req.status) {
    case 'PENDING':
      return { label: 'Awaiting Owner Decision', tone: 'text-amber-700 bg-amber-50 border-amber-200' };
    case 'AWAITING_PAYMENT':
      return { label: 'Approved · Pay Within 30m', tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' };
    case 'ACCEPTED':
      return {
        label: req.type === 'rent' || req.type === 'buy' ? 'Confirmed & Paid' : 'Approved',
        tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      };
    case 'REJECTED':
      return { label: 'Declined', tone: 'text-rose-700 bg-rose-50 border-rose-200' };
    case 'EXPIRED':
      return { label: 'Expired (24h Reset)', tone: 'text-stone-600 bg-stone-100 border-stone-200' };
    case 'PAYMENT_EXPIRED':
      return { label: 'Payment Window Expired', tone: 'text-stone-600 bg-stone-100 border-stone-200' };
    case 'CLOSED_ITEM_TAKEN':
      return { label: 'Item Taken (First-to-Pay)', tone: 'text-stone-600 bg-stone-100 border-stone-200' };
    default:
      return { label: req.status, tone: 'text-stone-600 bg-stone-100 border-stone-200' };
  }
}

function getListingStatusMeta(status: PublicSwapRentListing['status']): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'APPROVED':
      return { label: 'Vernunt Verified & Live', tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
    case 'PENDING_ADMIN_APPROVAL':
      return { label: 'Pending Vernunt Review', tone: 'text-amber-700 bg-amber-50 border-amber-200' };
    case 'INFO_REQUESTED':
      return { label: 'Vernunt Requested Details', tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' };
    case 'SWAPPED':
      return { label: 'Swapped via Vernunt', tone: 'text-slate-700 bg-slate-100 border-slate-200' };
    case 'RENTED':
      return { label: 'Rented via Vernunt', tone: 'text-slate-700 bg-slate-100 border-slate-200' };
    case 'SOLD':
      return { label: 'Sold via Vernunt', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' };
    case 'REJECTED':
      return { label: 'Not Approved', tone: 'text-rose-700 bg-rose-50 border-rose-200' };
    default:
      return { label: status, tone: 'text-slate-700 bg-slate-100 border-slate-200' };
  }
}

export const SwapRentPortal: React.FC<SwapRentPortalProps> = ({
  userProfile,
  isAdmin = false,
  onRequireAuth,
  selectedLocality,
  initialProductGroupKey,
  onClearInitialProductGroupKey,
  onExploreShop,
  onOpenLocationPicker,
}) => {
  const resolvedIsAdmin = Boolean(isAdmin || isAdminUser(userProfile));
  const [activeSubTab, setActiveSubTab] = useState<'browse' | 'my-listings' | 'requests' | 'wallet'>('browse');
  const [categoryFilter, setCategoryFilter] = useState<'All' | SwapRentCategory>('All');
  const [modeFilter, setModeFilter] = useState<'all' | 'swap' | 'rent' | 'buy'>('all');
  const [brandFilter, setBrandFilter] = useState<string>('All');
  const [ageFilter, setAgeFilter] = useState<string>('All');
  const [genderFilter, setGenderFilter] = useState<'All' | SwapRentGender>('All');
  const [priceFilter, setPriceFilter] = useState<'All' | 'under-400' | '400-700' | 'above-700'>('All');
  const [sortBy, setSortBy] = useState<'quotes' | 'price-low' | 'price-high' | 'mrp-low' | 'newest'>('quotes');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSwapFilters, setShowSwapFilters] = useState(false);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [activeProductGroupKey, setActiveProductGroupKey] = useState<string | null>(() => {
    if (initialProductGroupKey) return initialProductGroupKey;
    try {
      const saved = sessionStorage.getItem('vernunt_swap_return_product_key');
      if (saved) {
        sessionStorage.removeItem('vernunt_swap_return_product_key');
        return saved;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [waitlistNotifiedCity, setWaitlistNotifiedCity] = useState<string | null>(null);
  const subTabContentRef = useRef<HTMLDivElement | null>(null);

  const isInBangalore = useMemo(() => isBangaloreLocation(selectedLocality), [selectedLocality]);

  const [listings, setListings] = useState<PublicSwapRentListing[]>([]);
  const [myListings, setMyListings] = useState<PublicSwapRentListing[]>([]);
  const [requests, setRequests] = useState<PublicSwapRentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals
  const [showListModal, setShowListModal] = useState(false);
  const [swapTarget, setSwapTarget] = useState<PublicSwapRentListing | null>(null);
  const [rentTarget, setRentTarget] = useState<PublicSwapRentListing | null>(null);
  const [buyTarget, setBuyTarget] = useState<PublicSwapRentListing | null>(null);

  // Swap Modal State
  const [swapCheckoutMode, setSwapCheckoutMode] = useState<'points' | 'item'>('points');
  const [swapSourceMode, setSwapSourceMode] = useState<'existing' | 'upload'>('existing');
  const [selectedOwnListingId, setSelectedOwnListingId] = useState<string>('');
  const [swapOfferTitle, setSwapOfferTitle] = useState('');
  const [swapOfferCategory, setSwapOfferCategory] = useState<SwapRentCategory>('Kids Gear');
  const [swapOfferCondition, setSwapOfferCondition] = useState<SwapRentCondition>('Likely New');
  const [swapOfferMrp, setSwapOfferMrp] = useState('');
  const [swapOfferDescription, setSwapOfferDescription] = useState('');
  const [swapOfferImage, setSwapOfferImage] = useState('');
  const [swapNote, setSwapNote] = useState('');
  const [swapSubmitting, setSwapSubmitting] = useState(false);
  const [swapError, setSwapError] = useState('');
  const swapFileInputRef = useRef<HTMLInputElement | null>(null);

  // Rent Modal State (always asks user whether to proceed with listed price or negotiate)
  const [rentChoice, setRentChoice] = useState<'choose' | 'listed' | 'negotiate'>('choose');
  const [proposedRentInput, setProposedRentInput] = useState('');
  const [rentNote, setRentNote] = useState('');
  const [rentSubmitting, setRentSubmitting] = useState(false);
  const [rentError, setRentError] = useState('');

  // Buy Pre-Owned Modal State (Buy Now at listed selling price OR Make Offer)
  const [buyChoice, setBuyChoice] = useState<'choose' | 'listed' | 'negotiate'>('choose');
  const [proposedBuyInput, setProposedBuyInput] = useState('');
  const [buyNote, setBuyNote] = useState('');
  const [buySubmitting, setBuySubmitting] = useState(false);
  const [buyError, setBuyError] = useState('');

  // Rent & Buy Payment Modal State (30-minute first-to-pay checkout)
  const [paymentTargetReq, setPaymentTargetReq] = useState<PublicSwapRentRequest | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI AutoPay (GPay / PhonePe / Paytm)');
  const [subscriptionCycles, setSubscriptionCycles] = useState<number>(12);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState('');
  const [cancellingSubId, setCancellingSubId] = useState<string | null>(null);
  const [confirmCancelSubId, setConfirmCancelSubId] = useState<string | null>(null);

  // Buyer optional 10% physical inspection toggle (shared across Product Page & Cart/Checkout)
  const [buyerIncludeInspection, setBuyerIncludeInspection] = useState<boolean>(true);

  // Live 1-second clock for 24h approval & 30m payment countdowns
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Respond inline note per request & Stage 2 discrepancy resolution busy state
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [resolvingDiscrepancyId, setResolvingDiscrepancyId] = useState<string | null>(null);

  const currentUserId = userProfile?.id || '';
  const currentUserName = userProfile?.parentName || 'Vernunt Parent';
  const currentUserEmail = userProfile?.email || '';
  const currentUserPhone = userProfile?.phoneNumber || userProfile?.phone || '';
  const [swapWallet, setSwapWallet] = useState<SwapPointsWalletState>(() =>
    getSwapPointsWallet(currentUserId || 'guest')
  );
  const [swapCategoryCounts, setSwapCategoryCounts] = useState<Record<string, number>>({});
  const [swapCoverConfigs, setSwapCoverConfigs] = useState<Record<string, CategoryCoverConfig>>(
    () => getCachedCategoryCovers('swap_rent')
  );
  const [editingSwapCoverItem, setEditingSwapCoverItem] = useState<SoftCategoryItem | null>(null);

  useEffect(() => {
    setSwapWallet(getSwapPointsWallet(currentUserId || 'guest'));
    const handleWalletUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ userId?: string; wallet?: SwapPointsWalletState }>).detail;
      if (!detail?.wallet || detail.userId === (currentUserId || 'guest')) {
        setSwapWallet(detail?.wallet || getSwapPointsWallet(currentUserId || 'guest'));
      }
    };
    window.addEventListener(SWAP_POINTS_UPDATED_EVENT, handleWalletUpdate);
    return () => window.removeEventListener(SWAP_POINTS_UPDATED_EVENT, handleWalletUpdate);
  }, [currentUserId]);

  useEffect(() => {
    let active = true;
    void fetchCategoryCovers('swap_rent').then((covers) => {
      if (active) setSwapCoverConfigs(covers);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catalogRes, reqRes] = await Promise.all([
        fetchSwapRentCatalog({
          userId: currentUserId || undefined,
          category: categoryFilter,
          mode: modeFilter,
          brand: brandFilter,
          q: searchQuery,
        }),
        currentUserId ? fetchMySwapRentRequests(currentUserId) : Promise.resolve([]),
      ]);
      setListings(catalogRes.listings);
      setMyListings(catalogRes.myListings);
      if (
        categoryFilter === 'All' &&
        modeFilter === 'all' &&
        brandFilter === 'All' &&
        !searchQuery.trim()
      ) {
        const counts: Record<string, number> = { All: catalogRes.listings.length };
        for (const item of catalogRes.listings) {
          counts[item.category] = (counts[item.category] || 0) + 1;
        }
        setSwapCategoryCounts(counts);
      }
      if (Array.isArray(catalogRes.availableBrands) && catalogRes.availableBrands.length > 0) {
        setAvailableBrands(catalogRes.availableBrands);
      }
      setRequests(reqRes);
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load Swap & Rent catalog.',
      });
    } finally {
      setLoading(false);
    }
  }, [currentUserId, categoryFilter, modeFilter, brandFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    try {
      const pendingOpen = sessionStorage.getItem('vernunt_open_list_modal');
      if (pendingOpen === '1') {
        sessionStorage.removeItem('vernunt_open_list_modal');
        if (userProfile) {
          setShowListModal(true);
        } else {
          onRequireAuth();
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [userProfile, onRequireAuth]);

  // Log when a visitor from outside Bangalore opens Swap / Rent / Buy Pre-Owned
  useEffect(() => {
    if (!isInBangalore && selectedLocality) {
      void reportNonBangaloreVisit(selectedLocality, {
        source: 'swap_rent_buy_click',
        userId: currentUserId || undefined,
        userName: userProfile?.parentName || undefined,
        userEmail: currentUserEmail || undefined,
        userPhone: currentUserPhone || undefined,
      });
    }
  }, [isInBangalore, selectedLocality, currentUserId, userProfile?.parentName, currentUserEmail, currentUserPhone]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const navigateToSubTab = useCallback(
    (tab: 'browse' | 'my-listings' | 'requests' | 'wallet', shouldScroll = true) => {
      setActiveProductGroupKey(null);
      setActiveSubTab(tab);
      if (shouldScroll) {
        window.requestAnimationFrame(() => {
          window.setTimeout(() => {
            subTabContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 40);
        });
      }
    },
    []
  );

  const actionableRequestCount = useMemo(
    () =>
      requests.filter(
        (r) =>
          (r.direction === 'incoming' && r.status === 'PENDING') ||
          (r.direction === 'outgoing' && r.status === 'AWAITING_PAYMENT' && r.canPay)
      ).length,
    [requests]
  );

  // Track how many active incoming rent/buy quotes exist per listing so owner sees simultaneous-quote notice
  const incomingRentQuoteCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of requests) {
      if (
        r.direction === 'incoming' &&
        (r.type === 'rent' || r.type === 'buy') &&
        (r.status === 'PENDING' || r.status === 'AWAITING_PAYMENT')
      ) {
        counts[r.targetListingId] = (counts[r.targetListingId] || 0) + 1;
      }
    }
    return counts;
  }, [requests]);

  // Eligible own listings for swap modal (all user's active listings, with flag for ₹500 range)
  const ownSwappablePool = useMemo(() => {
    return myListings.filter(
      (item) =>
        item.status !== 'SWAPPED' &&
        item.status !== 'RENTED' &&
        item.status !== 'SOLD' &&
        item.status !== 'REJECTED'
    );
  }, [myListings]);

  // Group identical Brand + Product listings so e.g. 8 R for Rabbit Car Seat quotes show as ONE card
  const allProductGroups = useMemo(() => groupListingsByProduct(listings), [listings]);

  const swapSoftCategories = useMemo(
    () =>
      buildSwapRentSoftCategories(
        {
          All: swapCategoryCounts.All ?? allProductGroups.length,
          'Kids Gear': swapCategoryCounts['Kids Gear'] ?? (categoryFilter === 'Kids Gear' ? listings.length : 0),
          Toys: swapCategoryCounts.Toys ?? (categoryFilter === 'Toys' ? listings.length : 0),
          Books: swapCategoryCounts.Books ?? (categoryFilter === 'Books' ? listings.length : 0),
          Consumables: swapCategoryCounts.Consumables ?? (categoryFilter === 'Consumables' ? listings.length : 0),
        },
        swapCoverConfigs
      ),
    [swapCategoryCounts, allProductGroups.length, categoryFilter, listings.length, swapCoverConfigs]
  );

  const filteredAndSortedGroups = useMemo(() => {
    const filtered = allProductGroups.filter((group) => {
      if (ageFilter !== 'All' && !matchesAgeBucket(group.ageGroup, ageFilter)) {
        return false;
      }
      if (genderFilter !== 'All') {
        const g = (group.gender || 'Unisex').toLowerCase();
        if (genderFilter === 'Unisex') {
          if (g !== 'unisex') return false;
        } else {
          if (g !== genderFilter.toLowerCase() && g !== 'unisex') return false;
        }
      }
      if (priceFilter !== 'All') {
        const refPrice = group.lowestRentPrice ?? group.minMrp;
        if (priceFilter === 'under-400' && refPrice >= 400) return false;
        if (priceFilter === '400-700' && (refPrice < 400 || refPrice > 700)) return false;
        if (priceFilter === 'above-700' && refPrice <= 700) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'price-low') {
        return (a.lowestRentPrice ?? a.minMrp) - (b.lowestRentPrice ?? b.minMrp);
      }
      if (sortBy === 'price-high') {
        return (b.lowestRentPrice ?? b.minMrp) - (a.lowestRentPrice ?? a.minMrp);
      }
      if (sortBy === 'mrp-low') {
        return a.minMrp - b.minMrp;
      }
      if (sortBy === 'newest') {
        const aTime = Math.max(...a.quotes.map((q) => new Date(q.createdAt).getTime() || 0));
        const bTime = Math.max(...b.quotes.map((q) => new Date(q.createdAt).getTime() || 0));
        return bTime - aTime;
      }
      // Default 'quotes': multi-quote popular products first, then lowest starting price
      if (b.quotes.length !== a.quotes.length) return b.quotes.length - a.quotes.length;
      return (a.lowestRentPrice ?? a.minMrp) - (b.lowestRentPrice ?? b.minMrp);
    });
  }, [allProductGroups, ageFilter, genderFilter, priceFilter, sortBy]);

  const activeProductGroup = useMemo(
    () => allProductGroups.find((g) => g.groupKey === activeProductGroupKey) || null,
    [allProductGroups, activeProductGroupKey]
  );

  // Auto-open a specific Swap & Rent product page when navigated from Home carousel or shared link (?swap=...)
  useEffect(() => {
    if (allProductGroups.length === 0) return;
    let targetKey = initialProductGroupKey || '';
    if (!targetKey && typeof window !== 'undefined') {
      try {
        targetKey = new URLSearchParams(window.location.search).get('swap') || '';
      } catch {
        targetKey = '';
      }
    }
    if (!targetKey) return;
    const normalizedTarget = targetKey.trim().toLowerCase();
    const matched = allProductGroups.find(
      (g) =>
        g.groupKey.toLowerCase() === normalizedTarget ||
        g.quotes.some((q) => q.id.toLowerCase() === normalizedTarget) ||
        g.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') === normalizedTarget
    );
    if (matched) {
      setActiveSubTab('browse');
      setActiveProductGroupKey(matched.groupKey);
      if (initialProductGroupKey && onClearInitialProductGroupKey) {
        onClearInitialProductGroupKey();
      }
    }
  }, [initialProductGroupKey, allProductGroups, onClearInitialProductGroupKey]);

  const hasActiveFilters =
    categoryFilter !== 'All' ||
    modeFilter !== 'all' ||
    brandFilter !== 'All' ||
    ageFilter !== 'All' ||
    genderFilter !== 'All' ||
    priceFilter !== 'All' ||
    searchQuery.trim() !== '';

  const resetAllFilters = () => {
    setCategoryFilter('All');
    setModeFilter('all');
    setBrandFilter('All');
    setAgeFilter('All');
    setGenderFilter('All');
    setPriceFilter('All');
    setSearchQuery('');
    setSortBy('quotes');
  };

  const triggerAuthWithReturn = () => {
    if (activeProductGroupKey) {
      try {
        sessionStorage.setItem('vernunt_swap_return_product_key', activeProductGroupKey);
      } catch {
        // ignore
      }
    }
    onRequireAuth();
  };

  const openListItemModal = () => {
    if (!userProfile) {
      triggerAuthWithReturn();
      return;
    }
    setShowListModal(true);
  };

  const openSwapModal = (item: PublicSwapRentListing) => {
    if (!userProfile) {
      triggerAuthWithReturn();
      return;
    }
    setSwapTarget(item);
    setSwapCheckoutMode('points');
    setSwapError('');
    setSwapNote('');
    setSwapOfferMrp(String(item.mrp));
    setSwapOfferTitle('');
    setSwapOfferDescription('');
    setSwapOfferImage('');
    const firstEligible = ownSwappablePool.find(
      (own) => own.id !== item.id && own.mrp >= item.mrp && own.mrp <= item.mrp + 500
    );
    if (ownSwappablePool.length > 0) {
      setSwapSourceMode('existing');
      setSelectedOwnListingId(firstEligible?.id || '');
    } else {
      setSwapSourceMode('upload');
      setSelectedOwnListingId('');
    }
  };

  const openRentModal = (item: PublicSwapRentListing, initialChoice: 'choose' | 'negotiate' = 'choose') => {
    if (!userProfile) {
      triggerAuthWithReturn();
      return;
    }
    setRentTarget(item);
    setRentError('');
    setRentNote('');
    setRentChoice(initialChoice);
    setProposedRentInput('');
  };

  const openBuyModal = (item: PublicSwapRentListing, initialChoice: 'choose' | 'negotiate' = 'choose') => {
    if (!userProfile) {
      triggerAuthWithReturn();
      return;
    }
    setBuyTarget(item);
    setBuyError('');
    setBuyNote('');
    setBuyChoice(initialChoice);
    setProposedBuyInput('');
  };

  const handleSwapPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setSwapError('');
      const dataUrl = await readFileAsDataUrl(file);
      setSwapOfferImage(dataUrl);
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Invalid image.');
    }
  };

  const handleResolveBuyerDiscrepancy = async (
    reqId: string,
    choice: 'CANCEL_FULL_REFUND' | 'ACCEPT_ADJUSTMENT'
  ) => {
    if (!userProfile) return;
    setResolvingDiscrepancyId(reqId);
    try {
      const res = await resolveStage2Discrepancy({
        requestId: reqId,
        requesterId: currentUserId,
        choice,
      });
      setBannerMessage({ type: 'success', text: res.message });
      await loadData();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not submit your choice.',
      });
    } finally {
      setResolvingDiscrepancyId(null);
    }
  };

  const handleSubmitSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !swapTarget) return;
    setSwapError('');

    if (swapSourceMode === 'existing') {
      if (!selectedOwnListingId) {
        setSwapError(
          `Please select one of your listed products priced between ${formatInr(swapTarget.mrp)} and ${formatInr(swapTarget.mrp + 500)}, or switch to uploading a new item.`
        );
        return;
      }
    } else {
      const parsedOfferMrp = Math.round(Number(swapOfferMrp));
      if (!swapOfferTitle.trim()) {
        setSwapError('Please enter the title of the item you are offering.');
        return;
      }
      if (!swapOfferImage) {
        setSwapError('Please upload a photo of the item you want to swap.');
        return;
      }
      if (
        !Number.isFinite(parsedOfferMrp) ||
        parsedOfferMrp < swapTarget.mrp ||
        parsedOfferMrp > swapTarget.mrp + 500
      ) {
        setSwapError(
          `Swap items must have an MRP between ${formatInr(swapTarget.mrp)} and ${formatInr(swapTarget.mrp + 500)}.`
        );
        return;
      }
    }

    setSwapSubmitting(true);
    try {
      const res = await submitSwapRequest(
        swapSourceMode === 'existing'
          ? {
              targetListingId: swapTarget.id,
              requesterId: currentUserId,
              requesterName: currentUserName,
              requesterEmail: currentUserEmail,
              requesterPhone: currentUserPhone,
              offeredListingId: selectedOwnListingId,
              includeInspection: buyerIncludeInspection,
              note: swapNote.trim(),
            }
          : {
              targetListingId: swapTarget.id,
              requesterId: currentUserId,
              requesterName: currentUserName,
              requesterEmail: currentUserEmail,
              requesterPhone: currentUserPhone,
              offeredTitle: swapOfferTitle.trim(),
              offeredCategory: swapOfferCategory,
              offeredCondition: swapOfferCondition,
              offeredDescription: swapOfferDescription.trim(),
              offeredImageDataUrl: swapOfferImage,
              offeredMrp: Math.round(Number(swapOfferMrp)),
              includeInspection: buyerIncludeInspection,
              note: swapNote.trim(),
            }
      );

      setSwapTarget(null);
      setBannerMessage({ type: 'success', text: res.message });
      navigateToSubTab('requests', true);
      await loadData();
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Could not send swap request.');
    } finally {
      setSwapSubmitting(false);
    }
  };

  const executeRentRequest = async (mode: 'listed' | 'negotiate') => {
    if (!userProfile || !rentTarget) return;
    setRentError('');

    const finalAmount =
      mode === 'listed' ? rentTarget.rentPrice : Math.round(Number(proposedRentInput));
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      setRentError('Please enter a valid rent amount.');
      return;
    }

    setRentSubmitting(true);
    try {
      const res = await submitRentRequest({
        targetListingId: rentTarget.id,
        requesterId: currentUserId,
        requesterName: currentUserName,
        requesterEmail: currentUserEmail,
        requesterPhone: currentUserPhone,
        rentMode: mode,
        proposedRentPrice: finalAmount,
        includeInspection: buyerIncludeInspection,
        note: rentNote.trim(),
      });
      setRentTarget(null);
      setBannerMessage({ type: 'success', text: res.message });
      navigateToSubTab('requests', true);
      await loadData();
      if (res.request && res.request.status === 'AWAITING_PAYMENT' && res.request.canPay) {
        setPaymentError('');
        setBuyerIncludeInspection(res.request.includeInspection !== false);
        setPaymentTargetReq(res.request);
      }
    } catch (err) {
      // Server validates negotiation floor secretly and returns a neutral prompt if too low
      setRentError(err instanceof Error ? err.message : 'Could not submit rent request.');
    } finally {
      setRentSubmitting(false);
    }
  };

  const handleSubmitRent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rentChoice === 'choose') {
      setRentError('Please choose Rent Now or Make Offer.');
      return;
    }
    await executeRentRequest(rentChoice);
  };

  const executeBuyRequest = async (mode: 'listed' | 'negotiate') => {
    if (!userProfile || !buyTarget) return;
    setBuyError('');

    const listedBuy = buyTarget.buyPrice || 0;
    const finalAmount =
      mode === 'listed' ? listedBuy : Math.round(Number(proposedBuyInput));
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      setBuyError('Please enter a valid offer amount.');
      return;
    }

    setBuySubmitting(true);
    try {
      const res = await submitBuyRequest({
        targetListingId: buyTarget.id,
        requesterId: currentUserId,
        requesterName: currentUserName,
        requesterEmail: currentUserEmail,
        requesterPhone: currentUserPhone,
        buyMode: mode,
        proposedBuyPrice: finalAmount,
        includeInspection: buyerIncludeInspection,
        note: buyNote.trim(),
      });
      setBuyTarget(null);
      setBannerMessage({ type: 'success', text: res.message });
      navigateToSubTab('requests', true);
      await loadData();
      if (res.request && res.request.status === 'AWAITING_PAYMENT' && res.request.canPay) {
        setPaymentError('');
        setBuyerIncludeInspection(res.request.includeInspection !== false);
        setPaymentTargetReq(res.request);
      }
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : 'Could not submit buy request.');
    } finally {
      setBuySubmitting(false);
    }
  };

  const handleSubmitBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (buyChoice === 'choose') {
      setBuyError('Please choose Buy Now or Make Offer.');
      return;
    }
    await executeBuyRequest(buyChoice);
  };

  const handleCompleteRentPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !paymentTargetReq) return;
    setPaymentError('');
    setPayingId(paymentTargetReq.id);

    try {
      // RENT FLOW -> Automatic Monthly Subscription via Razorpay (UPI AutoPay / Card / eMandate)
      if (paymentTargetReq.type === 'rent') {
        const subData = await createRentalRazorpaySubscription({
          requestId: paymentTargetReq.id,
          requesterId: currentUserId,
          includeInspection: buyerIncludeInspection,
          totalCycles: subscriptionCycles,
        });

        await new Promise<void>((resolve, reject) => {
          openRazorpaySubscriptionCheckout({
            keyId: subData.key_id,
            subscriptionId: subData.subscription_id,
            name: 'Vernunt',
            description: `Monthly Rental Auto-Pay: ${paymentTargetReq.targetTitle} (₹${subData.monthlyRecurringAmount}/mo)`,
            customer: {
              name: subData.customer?.name || currentUserName,
              email: subData.customer?.email || currentUserEmail,
              contact: subData.customer?.contact || currentUserPhone,
            },
            notes: {
              swapRentRequestId: paymentTargetReq.id,
              monthlyRecurringAmount: String(subData.monthlyRecurringAmount),
            },
            onSuccess: async (rzpResp) => {
              try {
                const verifyRes = await verifyRentalRazorpaySubscription({
                  requestId: paymentTargetReq.id,
                  requesterId: currentUserId,
                  razorpay_subscription_id: rzpResp.razorpay_subscription_id,
                  razorpay_payment_id: rzpResp.razorpay_payment_id,
                  razorpay_signature: rzpResp.razorpay_signature,
                });
                setPaymentTargetReq(null);
                setBannerMessage({ type: 'success', text: verifyRes.message });
                setActiveSubTab('requests');
                await loadData();
                resolve();
              } catch (verErr) {
                reject(verErr);
              }
            },
            onError: (err) => {
              const msg =
                err instanceof Error
                  ? err.message
                  : err?.description || err?.message || 'Razorpay monthly subscription authorization failed.';
              reject(new Error(msg));
            },
            onDismiss: () => {
              reject(new Error('Razorpay subscription authorization was closed before completion.'));
            },
          });
        });
        return;
      }

      // BUY PRE-OWNED FLOW -> One-time Razorpay checkout (if configured)
      const isBuy = paymentTargetReq.type === 'buy';
      const itemBase =
        paymentTargetReq.proposedBuyPrice || paymentTargetReq.listedBuyPrice || 0;
      const inspFee = buyerIncludeInspection ? Math.round(itemBase * 0.1) : 0;
      const fulfFee = Math.round(itemBase * 0.1);
      const shipFee = paymentTargetReq.shippingCharge || 0;
      const buyTotal = itemBase + inspFee + fulfFee + shipFee;

      let rzpConfigured = false;
      try {
        const cfg = await fetchRazorpayConfig();
        rzpConfigured = Boolean(cfg?.configured);
      } catch {
        rzpConfigured = false;
      }

      if (isBuy && rzpConfigured && buyTotal >= 1) {
        await new Promise<void>((resolve, reject) => {
          openRazorpayCheckout({
            amountInPaise: Math.round(buyTotal * 100),
            receipt: `vrn_buy_${paymentTargetReq.id.slice(-10)}`,
            channel: 'store',
            name: 'Vernunt',
            description: `Buy Pre-Owned: ${paymentTargetReq.targetTitle}`,
            customer: {
              name: currentUserName,
              email: currentUserEmail,
              contact: currentUserPhone,
            },
            notes: {
              swapRentRequestId: paymentTargetReq.id,
              orderType: 'buy_pre_owned',
            },
            onSuccess: async (_verifyResult, paymentResponse) => {
              try {
                const res = await completeRentPayment({
                  requestId: paymentTargetReq.id,
                  requesterId: currentUserId,
                  paymentMethod: 'Razorpay Checkout',
                  includeInspection: buyerIncludeInspection,
                  razorpay_order_id: paymentResponse.razorpay_order_id,
                  razorpay_payment_id: paymentResponse.razorpay_payment_id,
                  razorpay_signature: paymentResponse.razorpay_signature,
                });
                setPaymentTargetReq(null);
                setBannerMessage({ type: 'success', text: res.message });
                setActiveSubTab('requests');
                await loadData();
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            onError: (err) => {
              const msg =
                err instanceof Error
                  ? err.message
                  : err?.description || err?.message || 'Razorpay checkout failed.';
              reject(new Error(msg));
            },
            onDismiss: () => {
              reject(new Error('Payment checkout was closed before completion.'));
            },
          });
        });
        return;
      }

      const res = await completeRentPayment({
        requestId: paymentTargetReq.id,
        requesterId: currentUserId,
        paymentMethod,
        includeInspection: buyerIncludeInspection,
      });
      setPaymentTargetReq(null);
      setBannerMessage({ type: 'success', text: res.message });
      setActiveSubTab('requests');
      await loadData();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Could not complete payment.');
      await loadData();
    } finally {
      setPayingId(null);
    }
  };

  const handleCancelMonthlySubscription = async (reqId: string) => {
    setCancellingSubId(reqId);
    try {
      const res = await cancelRentalRazorpaySubscription({
        requestId: reqId,
        requesterId: currentUserId,
        cancelAtCycleEnd: false,
      });
      setConfirmCancelSubId(null);
      setBannerMessage({ type: 'success', text: res.message });
      await loadData();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not cancel monthly auto-pay subscription.',
      });
    } finally {
      setCancellingSubId(null);
    }
  };

  const handleOwnerDecision = async (reqId: string, decision: 'ACCEPTED' | 'REJECTED') => {
    if (!userProfile) return;
    setRespondingId(reqId);
    try {
      const res = await respondToSwapRentRequest({
        requestId: reqId,
        ownerId: currentUserId,
        decision,
        note: decisionNotes[reqId]?.trim() || undefined,
      });
      setBannerMessage({ type: 'success', text: res.message });
      await loadData();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update request.',
      });
    } finally {
      setRespondingId(null);
    }
  };

  // Non-Bangalore Service Area Gate: Show coming-soon message + Explore Shop (New Products)
  if (!isInBangalore && selectedLocality) {
    const detectedCityLabel = selectedLocality.city || selectedLocality.name || 'your city';
    const detectedLocationDisplay =
      selectedLocality.name &&
      selectedLocality.city &&
      selectedLocality.name.toLowerCase() !== selectedLocality.city.toLowerCase()
        ? `${selectedLocality.name}, ${selectedLocality.city}`
        : detectedCityLabel;

    return (
      <div className="min-h-[82vh] bg-[#FAFAF9] pb-28 px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        <div className="max-w-2xl mx-auto">
          <div className="bg-white rounded-3xl border border-stone-200 shadow-xs overflow-hidden">
            <div className="px-6 sm:px-8 pt-8 pb-6 bg-gradient-to-b from-amber-50/70 via-white to-white border-b border-stone-100 text-center">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold mb-4">
                <MapPin className="w-3.5 h-3.5 text-rose-600" />
                <span>Detected Location: {detectedLocationDisplay}</span>
              </div>

              <div className="w-14 h-14 rounded-2xl bg-stone-900 text-white flex items-center justify-center mx-auto mb-4 shadow-sm">
                <ArrowLeftRight className="w-7 h-7" />
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900">
                Pre-Owned Swap, Rent &amp; Buy Is Coming Soon to {detectedCityLabel}
              </h1>

              <p className="mt-3 text-sm sm:text-base text-stone-600 leading-relaxed max-w-lg mx-auto">
                Currently we operate pre-owned items only in <strong className="text-stone-900">Bangalore (Bengaluru)</strong> and soon will come to your city as well.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-3 text-left">
                <Store className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-extrabold text-emerald-950">
                    Shop Brand-New Kids Products Nationwide
                  </p>
                  <p className="text-xs text-emerald-900 mt-1 leading-relaxed">
                    While pre-owned Swap, Rent &amp; Buy expands to {detectedCityLabel}, you can explore Vernunt Shop for brand-new baby gear, Montessori toys, books, and kids essentials delivered to {detectedCityLabel}.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onExploreShop?.()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-extrabold shadow-xs transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Explore Shop (New Products)</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await reportNonBangaloreVisit(selectedLocality, {
                      source: 'notify_waitlist',
                      userId: currentUserId || undefined,
                      userName: userProfile?.parentName || undefined,
                      userEmail: currentUserEmail || undefined,
                      userPhone: currentUserPhone || undefined,
                      force: true,
                    });
                    setWaitlistNotifiedCity(detectedCityLabel);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-900 text-sm font-bold transition-colors cursor-pointer"
                >
                  <BellRing className="w-4 h-4 text-indigo-600" />
                  <span>
                    {waitlistNotifiedCity === detectedCityLabel
                      ? `Waitlist Logged for ${detectedCityLabel}`
                      : `Notify Me in ${detectedCityLabel}`}
                  </span>
                </button>
              </div>

              {waitlistNotifiedCity === detectedCityLabel && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-700 shrink-0" />
                  <span>
                    Thanks! Your visit from {detectedCityLabel} is logged so Vernunt prioritizes launching pre-owned Swap, Rent &amp; Buy in your city next.
                  </span>
                </div>
              )}

              <div className="pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
                <span>Ordering for a family address in Bengaluru?</span>
                {onOpenLocationPicker && (
                  <button
                    type="button"
                    onClick={onOpenLocationPicker}
                    className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Switch Location to Bangalore
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAF9] pb-28">
      {/* Soft-Tinted FirstClub-Style Header with Sub-tabs, Scrollable Circular Icon Categories & Cover Banner */}
      <SoftCategoryNavHeader
        categories={swapSoftCategories}
        selectedId={categoryFilter}
        onSelect={(catId) => {
          setCategoryFilter(catId as 'All' | SwapRentCategory);
          if (activeSubTab !== 'browse' || activeProductGroupKey) {
            setActiveProductGroupKey(null);
            setActiveSubTab('browse');
          }
        }}
        subcategories={SWAP_RENT_MODE_SUBCATEGORIES}
        selectedSubcategoryId={modeFilter}
        onSelectSubcategory={(subId) => {
          setModeFilter(subId as 'all' | 'swap' | 'rent' | 'buy');
          if (activeSubTab !== 'browse' || activeProductGroupKey) {
            setActiveProductGroupKey(null);
            setActiveSubTab('browse');
          }
        }}
        subcategoryAriaLabel="Swap, Rent and Buy modes"
        onBannerCtaClick={(item) => {
          if (item.linkedProductId) {
            const group = allProductGroups.find(
              (g) =>
                g.groupKey === item.linkedProductId ||
                g.quotes.some((q) => q.id === item.linkedProductId)
            );
            if (group) {
              setActiveSubTab('browse');
              setActiveProductGroupKey(group.groupKey);
              subTabContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              return;
            }
          }
          setActiveSubTab('browse');
          setActiveProductGroupKey(null);
          subTabContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        showBanner={activeSubTab === 'browse' && !activeProductGroup && !searchQuery.trim()}
        isAdmin={resolvedIsAdmin}
        onAdminEditBanner={(item) => setEditingSwapCoverItem(item)}
        topBar={
          <div className="flex items-center gap-2 sm:gap-3">
            {/* White Pill Search Input */}
            <div className="flex-1 relative min-w-0">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeSubTab !== 'browse') setActiveSubTab('browse');
                }}
                placeholder="Search car seats, strollers, Montessori toys, books..."
                className="w-full pl-10 pr-9 py-2.5 bg-white rounded-full text-xs sm:text-sm text-stone-900 placeholder:text-stone-400 outline-hidden shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition focus:ring-2 focus:ring-stone-900/15 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-1 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Primary Circular/Pill Header Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Swap Points Wallet Pill */}
              <button
                type="button"
                onClick={() => navigateToSubTab('wallet', true)}
                className={`flex items-center gap-1.5 h-10 px-2.5 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-extrabold border shadow-[0_2px_8px_rgba(15,23,42,0.06)] transition cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'wallet'
                    ? 'bg-teal-800 border-teal-800 text-white'
                    : 'bg-[#FFFBF2] hover:bg-amber-50 border-amber-200 text-stone-900'
                }`}
                title="Open Swap Points Wallet & Escrow"
              >
                <Coins className={`w-3.5 h-3.5 shrink-0 ${activeSubTab === 'wallet' ? 'text-amber-300' : 'text-amber-500'}`} />
                <span className="tabular-nums">
                  <span className="hidden sm:inline">Wallet: </span>
                  {swapWallet.availablePoints} pts
                </span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  activeSubTab === 'wallet'
                    ? 'bg-white/20 text-white'
                    : 'bg-teal-50 text-teal-800 border border-teal-200'
                }`}>
                  Pending: {swapWallet.pendingEscrowPoints} pts
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigateToSubTab('requests', true)}
                className={`relative flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:px-3.5 rounded-full text-xs font-bold shadow-[0_2px_8px_rgba(15,23,42,0.06)] transition cursor-pointer ${
                  activeSubTab === 'requests'
                    ? 'bg-stone-900 text-white'
                    : 'bg-white/85 hover:bg-white text-stone-800'
                }`}
                title="My Requests"
                aria-label="My Requests"
              >
                <Inbox className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">My Requests</span>
                {actionableRequestCount > 0 && (
                  <span className={`text-[10px] font-bold tabular-nums ${activeSubTab === 'requests' ? 'text-white/90' : 'text-indigo-700'} sm:static absolute -top-1 -right-1 sm:bg-transparent bg-indigo-600 sm:text-current text-white rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center`}>
                    {actionableRequestCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={openListItemModal}
                className="flex items-center justify-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer whitespace-nowrap"
                title="List your kids items free with 0% seller commission"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">List Free</span>
              </button>
            </div>
          </div>
        }
        subTabStrip={
          <div className="flex items-center justify-between gap-4 border-b border-black/10 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-5 sm:gap-7">
              {[
                { id: 'browse', label: `Browse (${filteredAndSortedGroups.length})` },
                { id: 'my-listings', label: `My Listings (${myListings.length})` },
                { id: 'requests', label: `My Requests (${requests.length})` },
                { id: 'wallet', label: `Wallet (${swapWallet.availablePoints} pts)` },
              ].map((tab) => {
                const active = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigateToSubTab(tab.id as typeof activeSubTab, tab.id !== 'browse')}
                    className={`pb-2.5 pt-1 text-xs sm:text-[13px] whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-stone-900 text-stone-950 font-extrabold'
                        : 'border-transparent text-stone-700/75 hover:text-stone-950 font-semibold'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="hidden lg:inline-flex items-center gap-1.5 pb-2 text-[11px] font-semibold text-stone-800/80 whitespace-nowrap shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              0% seller fee · Bengaluru{selectedLocality?.name ? ` · ${selectedLocality.name}` : ''}
            </span>
          </div>
        }
      />

      {/* Admin Cover Image -> Product Link Modal for Swap & Rent */}
      {resolvedIsAdmin && editingSwapCoverItem && (
        <CategoryCoverLinkModal
          scope="swap_rent"
          categoryId={editingSwapCoverItem.id}
          categoryName={editingSwapCoverItem.label}
          defaultBannerImage={editingSwapCoverItem.bannerImage}
          defaultTitle={editingSwapCoverItem.fullName}
          defaultDescription={editingSwapCoverItem.description}
          defaultCtaLabel="Browse catalog"
          themeBg={editingSwapCoverItem.themeBg}
          themeAccent={editingSwapCoverItem.themeAccent}
          ctaBg={editingSwapCoverItem.ctaBg}
          ctaText={editingSwapCoverItem.ctaText}
          bannerPosition={editingSwapCoverItem.bannerPosition}
          isStudioSplitBanner={editingSwapCoverItem.isStudioSplitBanner}
          currentConfig={swapCoverConfigs[editingSwapCoverItem.id] || null}
          products={allProductGroups.map((g) => ({
            id: g.groupKey,
            name: g.title,
            categoryLabel: `${g.category} · ${g.quotes.length} ${g.quotes.length === 1 ? 'listing' : 'listings'}`,
            image: g.leadQuote?.imageUrl,
            priceLabel:
              g.lowestRentPrice != null
                ? `From ₹${Math.round(g.lowestRentPrice).toLocaleString('en-IN')}/${g.lowestRentPeriod || 'mo'}`
                : g.lowestBuyPrice != null
                  ? `₹${Math.round(g.lowestBuyPrice).toLocaleString('en-IN')}`
                  : undefined,
            priceValue: g.lowestRentPrice ?? g.lowestBuyPrice ?? undefined,
          }))}
          onSave={async (payload) => {
            const res = await saveCategoryCover('swap_rent', editingSwapCoverItem.id, payload);
            if (res.success && res.cover) {
              setSwapCoverConfigs((prev) => ({
                ...prev,
                [editingSwapCoverItem.id]: res.cover!,
              }));
              setBannerMessage({
                type: 'success',
                text: res.cover.linkedProductName
                  ? `Linked cover image to "${res.cover.linkedProductName}".`
                  : 'Cover banner updated.',
              });
            }
            return { success: res.success, error: res.error };
          }}
          onReset={async () => {
            const res = await resetCategoryCover('swap_rent', editingSwapCoverItem.id);
            if (res.success) {
              setSwapCoverConfigs((prev) => {
                const next = { ...prev };
                delete next[editingSwapCoverItem.id];
                return next;
              });
              setBannerMessage({
                type: 'success',
                text: 'Cover banner reset to default.',
              });
            }
            return res;
          }}
          onClose={() => setEditingSwapCoverItem(null)}
        />
      )}

      <div ref={subTabContentRef} className="w-full px-3 sm:px-6 lg:px-8 pt-4 scroll-mt-24">
        {/* Status Toast / Feedback Banner */}
        {bannerMessage && (
          <div
            className={`mb-6 flex items-start justify-between gap-3 px-4 py-3.5 rounded-xl border text-sm ${
              bannerMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {bannerMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              )}
              <p className="font-medium leading-snug">{bannerMessage.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-current opacity-60 hover:opacity-100 p-0.5 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: BROWSE CATALOG (GROUPED PRODUCTS + MULTI-QUOTE PRODUCT PAGE) */}
        {activeSubTab === 'browse' && (
          <div>
            {activeProductGroup ? (
              <SwapRentProductPage
                group={activeProductGroup}
                onBack={() => setActiveProductGroupKey(null)}
                onRentNow={(quote) => openRentModal(quote, 'choose')}
                onMakeOffer={(quote) => openRentModal(quote, 'negotiate')}
                onBuyNow={(quote) => openBuyModal(quote, 'choose')}
                onMakeBuyOffer={(quote) => openBuyModal(quote, 'negotiate')}
                onSwapQuote={(quote) => openSwapModal(quote)}
                includeInspection={buyerIncludeInspection}
                onToggleInspection={setBuyerIncludeInspection}
              />
            ) : (
              <>
                {/* Collapsible Filters & Sort Bar (hidden by default; expands on demand) */}
                {(() => {
                  const activeSwapFilterCount =
                    (modeFilter !== 'all' ? 1 : 0) +
                    (brandFilter !== 'All' ? 1 : 0) +
                    (ageFilter !== 'All' ? 1 : 0) +
                    (genderFilter !== 'All' ? 1 : 0) +
                    (priceFilter !== 'All' ? 1 : 0) +
                    (sortBy !== 'quotes' ? 1 : 0);
                  return (
                    <div className="bg-white border border-stone-200 rounded-2xl mb-6 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowSwapFilters((prev) => !prev)}
                        aria-expanded={showSwapFilters}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-stone-50 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-stone-700" />
                          <span className="text-xs font-extrabold text-stone-900">Filters &amp; Sort</span>
                          {activeSwapFilterCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-stone-900 text-white text-[10px] font-bold tabular-nums">
                              {activeSwapFilterCount}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-medium text-stone-500">
                          <span className="hidden sm:inline">Optional 10% Vernunt inspection</span>
                          <ChevronDown
                            className={`w-4 h-4 text-stone-500 transition-transform duration-200 ${
                              showSwapFilters ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {showSwapFilters && (
                        <div className="px-4 pb-4 pt-3 border-t border-stone-100 space-y-3">
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {(
                              [
                                { id: 'all', label: 'All Modes' },
                                { id: 'swap', label: 'Swap Eligible' },
                                { id: 'rent', label: 'Available to Rent' },
                                { id: 'buy', label: 'Buy Pre-Owned' },
                              ] as const
                            ).map((mode) => (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => setModeFilter(mode.id)}
                                className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  modeFilter === mode.id
                                    ? mode.id === 'buy'
                                      ? 'bg-emerald-700 text-white shadow-xs'
                                      : 'bg-stone-900 text-white shadow-xs'
                                    : 'bg-stone-50 border border-stone-200 text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {mode.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            {/* Brand Filter */}
                            <select
                              aria-label="Filter by Brand"
                              value={brandFilter}
                              onChange={(e) => setBrandFilter(e.target.value)}
                              className="px-3 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-stone-900 cursor-pointer"
                            >
                              <option value="All">Brand: All</option>
                              {availableBrands.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>

                            {/* Age Filter */}
                            <select
                              aria-label="Filter by Age"
                              value={ageFilter}
                              onChange={(e) => setAgeFilter(e.target.value)}
                              className="px-3 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-stone-900 cursor-pointer"
                            >
                              <option value="All">Age: All</option>
                              <option value="0-2">0 - 2 yrs</option>
                              <option value="2-5">2 - 5 yrs</option>
                              <option value="5-8">5 - 8 yrs</option>
                              <option value="8+">8+ yrs</option>
                            </select>

                            {/* Gender Filter */}
                            <select
                              aria-label="Filter by Gender"
                              value={genderFilter}
                              onChange={(e) => setGenderFilter(e.target.value as 'All' | SwapRentGender)}
                              className="px-3 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-stone-900 cursor-pointer"
                            >
                              <option value="All">Gender: All</option>
                              <option value="Unisex">Unisex</option>
                              <option value="Boys">Boys</option>
                              <option value="Girls">Girls</option>
                            </select>

                            {/* Price Filter */}
                            <select
                              aria-label="Filter by Price"
                              value={priceFilter}
                              onChange={(e) =>
                                setPriceFilter(e.target.value as 'All' | 'under-400' | '400-700' | 'above-700')
                              }
                              className="px-3 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-stone-900 cursor-pointer"
                            >
                              <option value="All">Price: All</option>
                              <option value="under-400">Under ₹400 / mo</option>
                              <option value="400-700">₹400 – ₹700 / mo</option>
                              <option value="above-700">Above ₹700 / mo</option>
                            </select>

                            {/* Sort By */}
                            <div className="sm:ml-auto flex items-center gap-2">
                              <select
                                aria-label="Sort Products"
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                                className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-900 focus:outline-none focus:border-stone-900 cursor-pointer"
                              >
                                <option value="quotes">Sort: Most Quotes</option>
                                <option value="price-low">Price: Low to High</option>
                                <option value="price-high">Price: High to Low</option>
                                <option value="mrp-low">MRP: Low to High</option>
                                <option value="newest">Newest First</option>
                              </select>

                              {hasActiveFilters && (
                                <button
                                  type="button"
                                  onClick={resetAllFilters}
                                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-[11px] font-medium text-stone-500 flex items-center gap-1.5 sm:hidden">
                            <Truck className="w-3.5 h-3.5 text-stone-700 shrink-0" />
                            <span>Optional 10% Vernunt physical inspection before delivery</span>
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {loading ? (
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="bg-white rounded-xl sm:rounded-2xl border border-stone-200 overflow-hidden animate-pulse">
                        <div className="aspect-[4/3] bg-stone-100" />
                        <div className="p-2.5 sm:p-5 space-y-2 sm:space-y-3">
                          <div className="h-2.5 sm:h-3 bg-stone-100 rounded w-1/3" />
                          <div className="h-4 sm:h-5 bg-stone-100 rounded w-4/5" />
                          <div className="h-3 sm:h-4 bg-stone-100 rounded w-2/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredAndSortedGroups.length === 0 ? (
                  <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center">
                    <Package className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                    <h3 className="text-base font-bold text-stone-900">No matching kids products yet</h3>
                    <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
                      Try adjusting your brand, age, gender, or price filters—or list your family’s gently used kids products to start swapping and renting.
                    </p>
                    <div className="mt-5 flex items-center justify-center gap-3">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-stone-300 text-stone-800 text-sm font-semibold hover:bg-stone-50 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" /> Clear Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openListItemModal}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> List Products
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                    {filteredAndSortedGroups.map((group) => {
                      const quoteCount = group.quotes.length;
                      const lead = group.leadQuote;
                      const modeLabel = formatAvailabilityLabel(
                        group.hasSwap,
                        group.hasRent,
                        group.hasBuy
                      );

                      return (
                        <article
                          key={group.groupKey}
                          onClick={() => {
                            setActiveProductGroupKey(group.groupKey);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="bg-white rounded-xl sm:rounded-2xl border border-stone-200 overflow-hidden flex flex-col hover:border-stone-400 hover:shadow-md transition-all cursor-pointer group"
                        >
                          {/* Uniform 4:3 Studio Image Frame */}
                          <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
                            <img
                              src={lead.imageUrl}
                              alt={`${group.brand} ${group.title}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                            <div className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded sm:rounded-md bg-white/95 backdrop-blur-sm border border-stone-200/80 text-[9px] sm:text-[11px] font-bold text-stone-800 leading-tight max-w-[62%] truncate">
                              {modeLabel}
                            </div>
                            <div
                              title="Vernunt Verified"
                              className="absolute top-1.5 right-1.5 sm:top-3 sm:right-3 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded sm:rounded-md bg-emerald-50/95 backdrop-blur-sm border border-emerald-200/80 text-[9px] sm:text-[10px] font-bold text-emerald-800 inline-flex items-center gap-0.5 sm:gap-1 leading-tight"
                            >
                              <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                              <span className="hidden sm:inline">Vernunt </span>Verified
                            </div>
                            {quoteCount > 1 && (
                              <div className="absolute bottom-1.5 left-1.5 sm:bottom-3 sm:left-3 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded sm:rounded-md bg-stone-900/90 backdrop-blur-sm text-white text-[9px] sm:text-[11px] font-bold tabular-nums leading-tight">
                                <span className="sm:hidden">{quoteCount} Quotes</span>
                                <span className="hidden sm:inline">{quoteCount} User Quotes Available</span>
                              </div>
                            )}
                          </div>

                          <div className="p-2.5 sm:p-5 flex-1 flex flex-col">
                            {/* Brand Kicker & Metadata */}
                            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.08em] sm:tracking-[0.12em] text-indigo-700 truncate">
                                {group.brand}
                              </span>
                              <span className="hidden sm:inline text-[11px] font-medium text-stone-500 shrink-0">
                                {group.category} · {group.gender}
                              </span>
                            </div>

                            <h3 className="mt-1 sm:mt-1.5 text-xs sm:text-base font-bold text-stone-900 leading-snug line-clamp-2 group-hover:text-indigo-800 transition-colors">
                              {group.title}
                            </h3>

                            <div className="mt-0.5 sm:mt-1 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[10px] sm:text-xs text-stone-500">
                              <span>Ages {group.ageGroup}</span>
                              {lead.ecdAgeBracket && (
                                <span className="hidden sm:inline font-semibold text-indigo-700">
                                  · ECD {lead.ecdAgeBracket}
                                </span>
                              )}
                              {lead.aiPreScreened && (
                                <span className="hidden sm:inline font-semibold text-emerald-700">
                                  · AI Pre-Screened
                                </span>
                              )}
                            </div>

                            {group.category === 'Consumables' && lead.expiryDate && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-indigo-700 truncate">
                                <CalendarClock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                <span className="truncate">Sealed · Exp {lead.expiryDate}</span>
                              </p>
                            )}

                            {/* Condition Tags Available */}
                            <div className="mt-1.5 sm:mt-2.5 flex flex-wrap gap-1 sm:gap-1.5">
                              {group.availableConditions.slice(0, 2).map((cond) => {
                                const style = getConditionBadgeStyle(cond);
                                return (
                                  <span
                                    key={`${group.groupKey}-${cond}`}
                                    className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded sm:rounded-md border text-[9px] sm:text-[10px] font-semibold ${style.badgeClass}`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${style.dotColor}`} />
                                    {cond}
                                  </span>
                                );
                              })}
                              {group.availableConditions.length > 2 && (
                                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md border border-stone-200 bg-stone-50 text-[10px] font-semibold text-stone-600">
                                  +{group.availableConditions.length - 2} more
                                </span>
                              )}
                            </div>

                            {/* Pricing Grid: Stacked clean rows on 2-col mobile, 2 columns on sm+ */}
                            <div className="mt-2.5 sm:mt-4 pt-2 sm:pt-3.5 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3">
                              <div className="flex items-baseline justify-between gap-1 sm:block">
                                {group.hasBuy && group.lowestBuyPrice !== null ? (
                                  <>
                                    <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-emerald-700 shrink-0">
                                      <span className="sm:hidden">Buy</span>
                                      <span className="hidden sm:inline">Buy Pre-Owned</span>
                                    </p>
                                    <div className="text-right sm:text-left">
                                      <p className="text-xs sm:text-base font-extrabold text-emerald-800 tabular-nums leading-tight">
                                        {quoteCount > 1
                                          ? `From ${formatInr(group.lowestBuyPrice)}`
                                          : formatInr(group.lowestBuyPrice)}
                                      </p>
                                      <p className="hidden sm:block text-[11px] text-stone-400 tabular-nums">
                                        <span className="line-through">MRP {formatInr(group.minMrp)}</span>
                                      </p>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-stone-400 shrink-0">
                                      <span className="sm:hidden">MRP</span>
                                      <span className="hidden sm:inline">Listed MRP</span>
                                    </p>
                                    <div className="text-right sm:text-left">
                                      <p className="text-xs sm:text-base font-extrabold text-stone-900 tabular-nums leading-tight">
                                        {formatInr(group.minMrp)}
                                      </p>
                                    </div>
                                  </>
                                )}
                              </div>

                              <div className="flex items-baseline justify-between gap-1 sm:block sm:text-right">
                                <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-stone-400 shrink-0">
                                  {group.hasRent ? (
                                    <>
                                      <span className="sm:hidden">Rent</span>
                                      <span className="hidden sm:inline">{`Rent (${group.lowestRentPeriod})`}</span>
                                    </>
                                  ) : (
                                    'Mode'
                                  )}
                                </p>
                                {group.hasRent && group.lowestRentPrice !== null ? (
                                  <div className="text-right">
                                    <p className="text-xs sm:text-lg font-extrabold text-indigo-700 tabular-nums leading-tight">
                                      {quoteCount > 1
                                        ? `From ${formatInr(group.lowestRentPrice)}`
                                        : formatInr(group.lowestRentPrice)}
                                      <span className="sm:hidden text-[10px] font-semibold text-indigo-500">
                                        /{group.lowestRentPeriod === 'Monthly' ? 'mo' : group.lowestRentPeriod.toLowerCase()}
                                      </span>
                                    </p>
                                    {quoteCount > 1 && group.highestRentPrice && group.highestRentPrice > group.lowestRentPrice ? (
                                      <p className="hidden sm:block text-[11px] text-stone-500 tabular-nums">
                                        Up to {formatInr(group.highestRentPrice)}/{group.lowestRentPeriod.toLowerCase()}
                                      </p>
                                    ) : (
                                      <p className="hidden sm:block text-[11px] text-stone-500">
                                        Per {group.lowestRentPeriod.toLowerCase()}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <p className="text-[11px] sm:text-xs font-semibold text-stone-600 sm:mt-1">
                                    {group.hasSwap && group.hasBuy
                                      ? 'Swap / Buy'
                                      : group.hasBuy
                                      ? 'Buy Now'
                                      : 'Swap Only'}
                                  </p>
                                )}
                              </div>

                              {group.hasSwap && group.minMrp > 0 && (() => {
                                const pts = getListingSwapPoints(lead);
                                const shipInr = getSwapShippingInr(lead);
                                return (
                                  <div className="sm:col-span-2 rounded-xl bg-[#FFFBF2] border border-amber-200/80 px-2.5 py-2 space-y-1">
                                    <div className="flex items-baseline justify-between gap-1.5">
                                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-900 shrink-0">
                                        <Coins className="w-3 h-3 text-amber-500" />
                                        Swap
                                      </span>
                                      <div className="text-right leading-tight">
                                        <span className="text-xs sm:text-sm font-extrabold text-amber-800 tabular-nums">
                                          {formatPts(pts)}
                                        </span>
                                        <span className="hidden sm:inline ml-1 text-[10px] font-medium text-stone-500 tabular-nums">
                                          {formatPtsInrHelper(pts)}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-between text-[10px] tabular-nums">
                                      <span className="sm:hidden text-stone-500 font-medium">
                                        {formatPtsInrHelper(pts)}
                                      </span>
                                      <span className="inline-flex items-center gap-1 font-bold text-teal-800 sm:ml-auto">
                                        <Truck className="w-3 h-3 text-teal-600 shrink-0" />
                                        Shipping: {formatInr(shipInr)}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>

                            {/* Action Button — Swap Now (Points Checkout) or View Details */}
                            <div className="mt-auto pt-2.5 sm:pt-4 flex flex-col sm:flex-row gap-1.5 sm:gap-2">
                              {group.hasSwap && group.minMrp > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSwapModal(lead);
                                  }}
                                  className="sm:flex-1 inline-flex items-center justify-center gap-1 py-2 px-2.5 sm:py-2.5 sm:px-3 rounded-lg sm:rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer shadow-2xs"
                                >
                                  <Coins className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Swap Now</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveProductGroupKey(group.groupKey);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className={`${
                                  group.hasSwap && group.minMrp > 0 ? 'sm:flex-1' : 'w-full'
                                } inline-flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:py-2.5 sm:px-3 rounded-lg sm:rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-[11px] sm:text-xs font-bold transition-colors cursor-pointer`}
                              >
                                <span className="sm:hidden truncate">
                                  {quoteCount > 1
                                    ? `Compare (${quoteCount})`
                                    : 'Details'}
                                </span>
                                <span className="hidden sm:inline truncate">
                                  {group.hasSwap && group.minMrp > 0
                                    ? quoteCount > 1
                                      ? `Compare (${quoteCount})`
                                      : 'Details'
                                    : quoteCount > 1
                                    ? `Compare ${quoteCount} Quotes & Photos`
                                    : 'View Details'}
                                </span>
                                <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: MY LISTINGS */}
        {activeSubTab === 'my-listings' && (
          <div>
            {!userProfile ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
                <h3 className="text-base font-bold text-stone-900">Sign in to manage your listed products</h3>
                <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
                  No KYC verification required — sign up or log in with Mobile Number or Email OTP to list kids products for Swap or Rent.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold cursor-pointer"
                >
                  Sign In / Sign Up with OTP
                </button>
              </div>
            ) : myListings.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
                <BookOpen className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-stone-900">You haven’t listed any products yet</h3>
                <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
                  Upload 1 main photo (plus up to 2 optional photos &amp; 1 optional video), enter the Retail MRP, and choose Swap, Rent, or Both. Vernunt verifies and approves it before going live.
                </p>
                <button
                  type="button"
                  onClick={openListItemModal}
                  className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> List Products
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {myListings.map((item) => {
                  const statusMeta = getListingStatusMeta(item.status);
                  const photoCount = 1 + (item.additionalImages?.length || 0);
                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-stone-200 p-4 flex gap-4 items-start"
                    >
                      <div className="relative w-28 h-24 rounded-xl bg-stone-100 overflow-hidden shrink-0">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {photoCount > 1 && (
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-stone-900/80 text-white text-[10px] font-bold">
                            {photoCount} photos
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                          {item.brand || item.brandOrAuthor}
                        </p>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-stone-900 leading-snug">{item.title}</h3>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${statusMeta.tone}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 mt-1">
                          {item.category} · {normalizeConditionLabel(item.condition)} · {item.gender || 'Unisex'} · MRP{' '}
                          <strong className="text-stone-800 tabular-nums">{formatInr(item.mrp)}</strong>
                          {isQuoteRentable(item) && (
                            <>
                              {' '}
                              · Rent{' '}
                              <strong className="text-indigo-700 tabular-nums">
                                {formatInr(item.rentPrice)}/{item.rentPeriod}
                              </strong>
                            </>
                          )}
                          {isQuoteBuyable(item) && (item.buyPrice || 0) > 0 && (
                            <>
                              {' '}
                              · Buy{' '}
                              <strong className="text-emerald-700 tabular-nums">
                                {formatInr(item.buyPrice || 0)}
                              </strong>
                            </>
                          )}
                          {isQuoteSwappable(item) && item.mrp > 0 && (
                            <>
                              {' '}
                              · Swap{' '}
                              <strong className="text-amber-800 tabular-nums">
                                {formatPts(getListingSwapPoints(item))}
                              </strong>
                              <span className="text-stone-400">
                                {' '}({formatPtsInrHelper(getListingSwapPoints(item))})
                              </span>
                            </>
                          )}
                        </p>
                        <p className="text-[11px] text-stone-500 mt-1 tabular-nums">
                          <span className="font-semibold text-stone-700">
                            {formatAvailabilityLabel(
                              isQuoteSwappable(item),
                              isQuoteRentable(item),
                              isQuoteBuyable(item)
                            )}
                          </span>
                          {' · '}
                          <span>
                            Shipping:{' '}
                            <strong className="text-stone-700">
                              {item.rentShippingCharge > 0
                                ? formatInr(item.rentShippingCharge)
                                : 'Free'}
                            </strong>
                          </span>
                        </p>
                        {item.adminNote && (
                          <div className="mt-2.5 p-2.5 rounded-lg bg-indigo-50 border border-indigo-100 text-xs text-indigo-900">
                            <strong className="font-semibold">Vernunt Note:</strong> {item.adminNote}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SWAP POINTS WALLET & ESCROW */}
        {activeSubTab === 'wallet' && (
          <SwapPointsWalletTab
            wallet={swapWallet}
            onConfirmDelivery={(swapId) => {
              const { releasedPoints } = confirmSwapDeliveryAndReleaseEscrow(
                currentUserId || 'guest',
                swapId
              );
              if (releasedPoints > 0) {
                setBannerMessage({
                  type: 'success',
                  text: `Delivery & condition confirmed! ${formatPts(releasedPoints)} (${formatPtsInrHelper(releasedPoints)}) released from Escrow into your Available Points.`,
                });
              }
            }}
            onBrowseSwap={() => navigateToSubTab('browse', true)}
          />
        )}

        {/* TAB 3: MY REQUESTS (INCOMING + OUTGOING + VERNUNT LOGISTICS) */}
        {activeSubTab === 'requests' && (
          <div className="space-y-4">
            {/* Dedicated My Requests Navigation Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-stone-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
                  <Inbox className="w-5 h-5 text-indigo-600" />
                  My Requests ({requests.length})
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Manage your incoming &amp; sent Swap, Rent, and Buy Pre-Owned orders, escrow payments, and Vernunt doorstep delivery.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToSubTab('browse', false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-800 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Catalog
              </button>
            </div>

            {!userProfile ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
                <h3 className="text-base font-bold text-stone-900">Sign in to view your Swap, Rent &amp; Buy requests</h3>
                <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
                  No KYC verification required — sign up or log in with Mobile Number or Email OTP to manage requests and track Vernunt doorstep pickup &amp; delivery.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold cursor-pointer"
                >
                  Sign In / Sign Up with OTP
                </button>
              </div>
            ) : requests.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
                <Inbox className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-stone-900">No swap, rent, or buy requests yet</h3>
                <p className="text-sm text-stone-500 mt-1">
                  When you send a swap, rent, or buy pre-owned request—or another family requests your listed kids product—it appears here with SMS &amp; Email updates.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {requests.map((req) => {
                  const isPaidFlow = req.type === 'rent' || req.type === 'buy';
                  const activeStepIdx = LOGISTICS_STEPS.findIndex((s) => s.key === req.logisticsStatus);
                  const statusMeta = getRequestStatusMeta(req);
                  const decisionRemaining =
                    isPaidFlow && req.status === 'PENDING'
                      ? formatRemainingTime(req.decisionExpiresAt, nowMs)
                      : null;
                  const paymentRemaining =
                    isPaidFlow && req.status === 'AWAITING_PAYMENT'
                      ? formatRemainingTime(req.paymentExpiresAt, nowMs)
                      : null;
                  const hasCompetingIncomingQuotes =
                    req.direction === 'incoming' &&
                    isPaidFlow &&
                    (incomingRentQuoteCounts[req.targetListingId] || 0) >= 2;
                  const basePriceAmount =
                    req.type === 'buy'
                      ? req.proposedBuyPrice || req.listedBuyPrice || 0
                      : req.proposedRentPrice || req.listedRentPrice || 0;

                  return (
                    <div
                      key={req.id}
                      className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                            {req.direction === 'incoming' ? 'Incoming Request' : 'Sent Request'} ·{' '}
                            {req.type === 'swap'
                              ? 'Product Swap'
                              : req.type === 'buy'
                              ? req.isNegotiated
                                ? 'Negotiated Buy Pre-Owned Offer'
                                : 'Buy Pre-Owned'
                              : req.isNegotiated
                              ? 'Negotiated Rent'
                              : 'Rent'}
                          </p>
                          <h3 className="text-base font-bold text-stone-900 mt-0.5">
                            {req.targetTitle}
                          </h3>
                          <p className="text-xs text-stone-500 mt-0.5">
                            {req.direction === 'incoming' ? (
                              <>
                                Requested by <strong className="text-stone-800">{req.requesterDisplayName}</strong>
                              </>
                            ) : (
                              <>
                                Listed by <strong className="text-stone-800">{req.targetOwnerDisplayName}</strong>
                              </>
                            )}
                            {' · '}Vernunt Verified &amp; Managed
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-3 py-1 rounded-md border text-xs font-bold ${statusMeta.tone}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                      </div>

                      {/* Details Comparison */}
                      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 flex gap-3.5">
                          <img
                            src={req.targetImageUrl}
                            alt={req.targetTitle}
                            referrerPolicy="no-referrer"
                            className="w-20 h-20 rounded-lg object-cover bg-stone-200 shrink-0"
                          />
                          <div className="text-xs">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                              Listed Item
                            </p>
                            <p className="font-bold text-stone-900 mt-0.5">{req.targetTitle}</p>
                            <p className="text-stone-600 mt-1 tabular-nums">
                              MRP {formatInr(req.targetMrp)}
                              {req.type === 'rent' && req.listedRentPrice
                                ? ` · Listed Rent ${formatInr(req.listedRentPrice)}/${req.targetRentPeriod}`
                                : ''}
                              {req.type === 'buy' && req.listedBuyPrice
                                ? ` · Listed Buy ${formatInr(req.listedBuyPrice)}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {req.type === 'swap' ? (
                          <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 flex gap-3.5">
                            {req.offeredImageUrl && (
                              <img
                                src={req.offeredImageUrl}
                                alt={req.offeredTitle || 'Offered swap item'}
                                referrerPolicy="no-referrer"
                                className="w-20 h-20 rounded-lg object-cover bg-stone-200 shrink-0"
                              />
                            )}
                            <div className="text-xs">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                                Offered in Swap
                              </p>
                              <p className="font-bold text-stone-900 mt-0.5">{req.offeredTitle}</p>
                              <p className="text-stone-600 mt-1 tabular-nums">
                                MRP {formatInr(req.offeredMrp || 0)} · {req.offeredCondition}
                              </p>
                              <p className="text-[11px] text-indigo-800 font-semibold mt-1 tabular-nums">
                                Vernunt Shipping Charge:{' '}
                                {(req.shippingCharge ?? 0) > 0 ? formatInr(req.shippingCharge ?? 0) : 'Free'}
                              </p>
                              {req.offeredDescription && (
                                <p className="text-stone-500 mt-1 line-clamp-2">{req.offeredDescription}</p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className={`p-3.5 rounded-xl border flex flex-col justify-center ${
                            req.type === 'buy'
                              ? 'bg-emerald-50/50 border-emerald-200/80'
                              : 'bg-indigo-50/50 border-indigo-100'
                          }`}>
                            <p className={`text-[10px] font-bold uppercase tracking-wider ${
                              req.type === 'buy' ? 'text-emerald-700' : 'text-indigo-600'
                            }`}>
                              {req.type === 'buy'
                                ? req.isNegotiated
                                  ? 'Negotiated Buy Pre-Owned Offer'
                                  : 'Buy Pre-Owned Price'
                                : req.isNegotiated
                                ? 'Negotiated Rent Quote'
                                : 'Listed Rent Price'}
                            </p>
                            <p className="text-xl font-extrabold text-stone-900 mt-1 tabular-nums">
                              {formatInr(basePriceAmount)}
                              {req.type === 'rent' ? (
                                <span className="text-xs font-medium text-stone-500">
                                  {' '}
                                  / {req.rentDurationLabel || req.targetRentPeriod}
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-emerald-700">
                                  {' '}
                                  · One-Time Purchase
                                </span>
                              )}
                            </p>
                            {req.isOwner ? (
                              <p className="text-[11px] text-emerald-800 font-semibold mt-1 tabular-nums">
                                0% Seller Fee · Your Payout:{' '}
                                <strong>{formatInr(req.sellerPayout ?? basePriceAmount)}</strong> (100%)
                              </p>
                            ) : (
                              <div className="text-[11px] text-stone-600 mt-1.5 space-y-0.5 tabular-nums">
                                <p>
                                  Inspection (10% · Optional):{' '}
                                  <strong className="text-stone-800">
                                    {req.includeInspection !== false
                                      ? formatInr(req.inspectionCharge ?? Math.round(basePriceAmount * 0.1))
                                      : 'Skipped (₹0)'}
                                  </strong>
                                  {' · '}Fulfilment (10%):{' '}
                                  <strong className="text-stone-800">
                                    {formatInr(req.fulfilmentCharge ?? Math.round(basePriceAmount * 0.1))}
                                  </strong>
                                </p>
                                <p>
                                  Shipping:{' '}
                                  <strong className="text-stone-800">
                                    {(req.shippingCharge || 0) > 0 ? formatInr(req.shippingCharge || 0) : 'Free'}
                                  </strong>
                                  {' · '}Total Payable:{' '}
                                  <strong className="text-indigo-800">
                                    {formatInr(
                                      req.totalPayable ??
                                        basePriceAmount +
                                          (req.includeInspection !== false ? Math.round(basePriceAmount * 0.1) : 0) +
                                          Math.round(basePriceAmount * 0.1) +
                                          (req.shippingCharge || 0)
                                    )}
                                  </strong>
                                </p>
                              </div>
                            )}
                            {req.paymentStatus === 'PAID' && req.paymentReference && (
                              <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                                Paid via {req.paymentMethod || 'Vernunt Checkout'} · Ref {req.paymentReference}
                              </p>
                            )}
                            {req.type === 'rent' && req.razorpaySubscriptionId && (
                              <div className="mt-2 p-2.5 rounded-lg bg-emerald-50/90 border border-emerald-200 text-[11px] text-emerald-950 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold inline-flex items-center gap-1 text-emerald-900">
                                    <CalendarClock className="w-3.5 h-3.5 text-emerald-700" />
                                    Razorpay Monthly Auto-Pay ({req.razorpaySubscriptionStatus || 'active'})
                                  </span>
                                  <span className="font-extrabold tabular-nums text-emerald-800">
                                    {formatInr(
                                      req.monthlyRecurringAmount ??
                                        basePriceAmount + (req.fulfilmentCharge ?? Math.round(basePriceAmount * 0.1))
                                    )}
                                    /mo
                                  </span>
                                </div>
                                <p className="text-[10px] text-emerald-800 tabular-nums">
                                  Sub ID: <strong>{req.razorpaySubscriptionId}</strong>
                                  {' · '}Cycles Paid: <strong>{req.subscriptionPaidCycles || 1}</strong>
                                  {req.subscriptionNextChargeAt && (
                                    <>
                                      {' · '}Next Auto-Debit:{' '}
                                      <strong>
                                        {new Date(req.subscriptionNextChargeAt).toLocaleDateString('en-IN', {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric',
                                        })}
                                      </strong>
                                    </>
                                  )}
                                </p>
                                {req.isRequester &&
                                  req.razorpaySubscriptionStatus !== 'cancelled' &&
                                  req.razorpaySubscriptionStatus !== 'completed' && (
                                    <div className="pt-1 flex flex-wrap items-center gap-2">
                                      {confirmCancelSubId === req.id ? (
                                        <>
                                          <span className="text-[10px] font-semibold text-rose-800">
                                            Stop future monthly auto-debits?
                                          </span>
                                          <button
                                            type="button"
                                            disabled={cancellingSubId === req.id}
                                            onClick={() => handleCancelMonthlySubscription(req.id)}
                                            className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                          >
                                            {cancellingSubId === req.id ? 'Cancelling...' : 'Yes, Cancel Auto-Pay'}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmCancelSubId(null)}
                                            className="px-2 py-1 rounded-md bg-white border border-stone-300 text-stone-700 text-[10px] font-semibold cursor-pointer"
                                          >
                                            Keep Active
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmCancelSubId(req.id)}
                                          className="text-[10px] font-bold text-rose-700 hover:text-rose-900 underline cursor-pointer"
                                        >
                                          Cancel Monthly Auto-Pay
                                        </button>
                                      )}
                                    </div>
                                  )}
                              </div>
                            )}
                            {req.note && (
                              <p className="text-xs text-stone-600 mt-1.5">Note: “{req.note}”</p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 24-Hour Approval Countdown & Hourly Reminder Status (for pending rent/buy offers) */}
                      {isPaidFlow && req.status === 'PENDING' && (
                        <div className="mt-3.5 p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                            <span>
                              <strong>24-Hour Approval Window:</strong>{' '}
                              {decisionRemaining || '24h window active'} (auto-resets if no decision within 24 hrs)
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-amber-800 tabular-nums">
                            Reminders sent: {req.remindersSent || 0}/{req.maxReminders || 24}
                          </span>
                        </div>
                      )}

                      {/* Simultaneous Multi-Quote Notice for Owner */}
                      {hasCompetingIncomingQuotes &&
                        (req.status === 'PENDING' || req.status === 'AWAITING_PAYMENT') && (
                          <div className="mt-3 p-3 rounded-xl bg-indigo-50 border border-indigo-200/80 text-xs text-indigo-950 flex items-start gap-2">
                            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>Multiple quotes received for this item:</strong> You can approve more than one quote (or reject them). Once approved, whoever completes payment first within 30 minutes receives the item.
                            </span>
                          </div>
                        )}

                      {/* 30-Minute Payment Window Action Banner (Buyer / Renter View) */}
                      {isPaidFlow && req.status === 'AWAITING_PAYMENT' && req.canPay && (() => {
                        const shipPart = req.shippingCharge || 0;
                        const inspIncluded = req.includeInspection !== false;
                        const inspPart = inspIncluded
                          ? (req.inspectionCharge ?? Math.round(basePriceAmount * 0.1))
                          : 0;
                        const fulfPart = req.fulfilmentCharge ?? Math.round(basePriceAmount * 0.1);
                        const totalDue =
                          req.totalPayable ?? basePriceAmount + inspPart + fulfPart + shipPart;
                        return (
                          <div className="mt-4 p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                                <Clock className="w-4 h-4 text-indigo-700" />
                                Complete payment within 30 mins ({paymentRemaining || '30:00 left'})
                              </p>
                              <p className="text-[11px] text-indigo-800 mt-0.5">
                                {req.type === 'buy' ? 'Buy Price' : 'Rent'}{' '}
                                <strong>{formatInr(basePriceAmount)}</strong>
                                {inspIncluded && inspPart > 0 && (
                                  <>
                                    {' '}
                                    + Inspection (10%) <strong>{formatInr(inspPart)}</strong>
                                  </>
                                )}
                                {' '}
                                + Fulfilment (10%) <strong>{formatInr(fulfPart)}</strong> + Shipping{' '}
                                <strong>{shipPart > 0 ? formatInr(shipPart) : 'Free'}</strong> ={' '}
                                <strong>{formatInr(totalDue)}</strong>. Held safely in Vernunt Escrow until delivery.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={paymentRemaining === 'Expired'}
                              onClick={() => {
                                setPaymentError('');
                                setBuyerIncludeInspection(inspIncluded);
                                setPaymentTargetReq(req);
                              }}
                              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <CreditCard className="w-4 h-4" />
                              Pay {formatInr(totalDue)} Now
                            </button>
                          </div>
                        );
                      })()}

                      {/* 30-Minute Payment Window Status (Owner View) */}
                      {isPaidFlow && req.status === 'AWAITING_PAYMENT' && req.direction === 'incoming' && (
                        <div className="mt-4 p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong>Offer Approved!</strong> Waiting for{' '}
                            <strong>{req.requesterDisplayName}</strong> to complete payment within 30 minutes. First approved buyer/renter to pay secures the item.
                          </span>
                          <span className="font-bold text-indigo-700 tabular-nums">
                            {paymentRemaining || '30:00 left'}
                          </span>
                        </div>
                      )}

                      {/* Terminal Expiry / Outbid Notes */}
                      {(req.status === 'EXPIRED' ||
                        req.status === 'PAYMENT_EXPIRED' ||
                        req.status === 'CLOSED_ITEM_TAKEN') &&
                        req.ownerDecisionNote && (
                          <div className="mt-3 p-3 rounded-xl bg-stone-100 border border-stone-200 text-xs text-stone-700">
                            {req.ownerDecisionNote}
                          </div>
                        )}

                      {/* Dual Notification Confirmation */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-4 text-[11px] text-stone-500">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-emerald-700" />
                          Email notification dispatched
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                          SMS notification dispatched
                        </span>
                      </div>

                      {/* Owner Accept / Reject Controls */}
                      {req.canRespond && (
                        <div className="mt-4 pt-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center gap-3">
                          <input
                            type="text"
                            value={decisionNotes[req.id] || ''}
                            onChange={(e) =>
                              setDecisionNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder={
                              isPaidFlow
                                ? 'Optional note (buyer/renter gets 30 mins to complete payment once approved)'
                                : 'Optional note (e.g., Ready for pickup tomorrow morning)'
                            }
                            className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={respondingId === req.id}
                              onClick={() => handleOwnerDecision(req.id, 'ACCEPTED')}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {respondingId === req.id
                                ? 'Processing...'
                                : req.type === 'buy'
                                ? 'Approve Buy Offer (30m Pay)'
                                : req.type === 'rent'
                                ? 'Approve Quote (30m Pay)'
                                : 'Approve & Schedule Pickup'}
                            </button>
                            <button
                              type="button"
                              disabled={respondingId === req.id}
                              onClick={() => handleOwnerDecision(req.id, 'REJECTED')}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Stage 2 Physical QA, Escrow Status, Digital Certificate & Buyer Discrepancy Resolution */}
                      {(req.escrowStatus && req.escrowStatus !== 'NOT_APPLICABLE') || req.stage2Inspection ? (
                        <div className="mt-4 pt-4 border-t border-stone-100 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-900">
                              <Lock className="w-3.5 h-3.5 text-emerald-700" />
                              Stage 2 Escrow &amp; Physical QA
                            </span>
                            {req.escrowStatus && req.escrowStatus !== 'NOT_APPLICABLE' && (
                              <span
                                className={`px-2.5 py-0.5 rounded-md border text-[11px] font-extrabold ${
                                  req.escrowStatus === 'RELEASED_TO_SELLER'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : req.escrowStatus === 'DISCREPANCY_HOLD'
                                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                                    : req.escrowStatus === 'REFUNDED_TO_BUYER'
                                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                }`}
                              >
                                {req.escrowStatus === 'HELD_IN_ESCROW'
                                  ? `Held in Escrow (${formatInr(req.escrowAmount || req.totalPayable || 0)})`
                                  : req.escrowStatus === 'DISCREPANCY_HOLD'
                                  ? 'Discrepancy Found · Buyer Action Required'
                                  : req.escrowStatus === 'PARTIAL_ADJUSTMENT_APPROVED'
                                  ? `Adjusted to ${formatInr(req.escrowAdjustedAmount || 0)}`
                                  : req.escrowStatus === 'RELEASED_TO_SELLER'
                                  ? 'Delivered · Escrow Released'
                                  : `100% Refunded (${formatInr(req.escrowRefundAmount || req.escrowAmount || 0)})`}
                              </span>
                            )}
                          </div>

                          {/* Digital Verification Certificate when Stage 2 Passed */}
                          {req.stage2Inspection?.certificate && (
                            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                              <div className="flex items-start gap-2.5">
                                <Award className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-extrabold text-emerald-900">
                                    Vernunt Verified · Digital Certificate {req.stage2Inspection.certificate.certificateId}
                                  </p>
                                  <p className="text-[11px] text-emerald-800 mt-0.5">
                                    Verified by {req.stage2Inspection.certificate.verifiedBy} ({req.stage2Inspection.certificate.hubOrAgent}) · Grade: {req.stage2Inspection.certificate.verifiedGrade}
                                    {req.stage2Inspection.certificate.expiryVerified
                                      ? ` · Expiry Confirmed: ${req.stage2Inspection.certificate.expiryVerified}`
                                      : ''}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Failed Consumable Auto-Cancelled Card */}
                          {req.stage2Inspection?.status === 'AUTO_CANCELLED_CONSUMABLE' && (
                            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
                              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-extrabold">
                                  Consumable Failed Physical Inspection — Auto-Cancelled &amp; 100% Refunded
                                </p>
                                <p className="mt-0.5 text-[11px]">
                                  {req.stage2Inspection.discrepancySummary ||
                                    'Broken tamper seal or expiry mismatch detected during Stage 2 physical check.'}{' '}
                                  Full escrow refund of {formatInr(req.escrowRefundAmount || req.escrowAmount || 0)} has been triggered automatically.
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Buyer Discrepancy Action Card (Toys & Books only) */}
                          {req.escrowStatus === 'DISCREPANCY_HOLD' &&
                            req.stage2Inspection?.status === 'FAILED_DISCREPANCY' && (
                              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3 text-xs text-amber-950">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                                  <div>
                                    <p className="font-extrabold">
                                      Delivery Paused — Inspector Found a Discrepancy
                                    </p>
                                    <p className="mt-0.5 text-amber-900">
                                      {req.stage2Inspection.discrepancySummary ||
                                        'Minor wear or discrepancy detected during Stage 2 Trust Hub check.'}
                                    </p>
                                  </div>
                                </div>

                                {req.stage2Inspection.discrepancyPhotos &&
                                  req.stage2Inspection.discrepancyPhotos.length > 0 && (
                                    <div className="grid grid-cols-3 gap-2">
                                      {req.stage2Inspection.discrepancyPhotos.map((pUrl, idx) => (
                                        <img
                                          key={`req-disc-${req.id}-${idx}`}
                                          src={pUrl}
                                          alt={`Inspector discrepancy ${idx + 1}`}
                                          className="aspect-[4/3] w-full rounded-lg object-cover border border-amber-200 bg-white"
                                        />
                                      ))}
                                    </div>
                                  )}

                                {req.isRequester ? (
                                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                                    <button
                                      type="button"
                                      disabled={resolvingDiscrepancyId === req.id}
                                      onClick={() =>
                                        handleResolveBuyerDiscrepancy(req.id, 'CANCEL_FULL_REFUND')
                                      }
                                      className="flex-1 py-2.5 px-3.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                                    >
                                      Cancel for Instant 100% Refund (
                                      {formatInr(req.escrowAmount || req.totalPayable || 0)})
                                    </button>
                                    {req.stage2Inspection.category !== 'Consumables' && (
                                      <button
                                        type="button"
                                        disabled={resolvingDiscrepancyId === req.id}
                                        onClick={() =>
                                          handleResolveBuyerDiscrepancy(req.id, 'ACCEPT_ADJUSTMENT')
                                        }
                                        className="flex-1 py-2.5 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                                      >
                                        Accept{' '}
                                        {formatInr(
                                          req.stage2Inspection.suggestedPriceAdjustment || 100
                                        )}{' '}
                                        Price Adjustment &amp; Deliver
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <p className="text-[11px] font-semibold text-amber-800">
                                    Waiting for buyer to either cancel for a 100% escrow refund or accept the partial price adjustment.
                                  </p>
                                )}
                              </div>
                            )}
                        </div>
                      ) : null}

                      {/* Vernunt Pickup & Shipping Progress Tracker */}
                      {req.status === 'ACCEPTED' && (
                        <div className="mt-4 pt-4 border-t border-stone-100">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                              <Truck className="w-4 h-4 text-emerald-700" />
                              Vernunt Doorstep Pickup &amp; Shipping
                            </div>
                            {req.logisticsTrackingId && (
                              <span className="text-xs font-mono font-semibold text-stone-600">
                                Tracking: {req.logisticsTrackingId}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {LOGISTICS_STEPS.map((step, idx) => {
                              const done = activeStepIdx >= idx;
                              return (
                                <div
                                  key={step.key}
                                  className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
                                    done
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : 'bg-stone-50 border-stone-200 text-stone-400'
                                  }`}
                                >
                                  {done ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span className="truncate">{step.label}</span>
                                </div>
                              );
                            })}
                          </div>
                          {req.logisticsNote && (
                            <p className="mt-2.5 text-xs text-stone-600">{req.logisticsNote}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL 1: STAGE 1 AI PRE-SCREENING SELLER LISTING WIZARD */}
      {showListModal && userProfile && (
        <SellerVerificationWizard
          ownerId={currentUserId}
          ownerName={currentUserName}
          ownerEmail={currentUserEmail}
          ownerPhone={currentUserPhone}
          isAdmin={resolvedIsAdmin}
          onClose={() => setShowListModal(false)}
          onCreated={async (message) => {
            setShowListModal(false);
            setBannerMessage({ type: 'success', text: message });
            setActiveProductGroupKey(null);
            setActiveSubTab('my-listings');
            await loadData();
          }}
        />
      )}

      {/* MODAL 2: SWAP NOW CHECKOUT (POINTS + UPI TOP-UP) OR ITEM-FOR-ITEM SWAP */}
      {swapTarget && (() => {
        const targetPts = getListingSwapPoints(swapTarget);
        const shipInr = getSwapShippingInr(swapTarget);
        const checkoutBreakdown = computeSwapCheckoutBreakdown(
          targetPts,
          swapWallet.availablePoints,
          shipInr
        );
        return (
        <div className="fixed inset-0 z-[80] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#FFFBF5] rounded-3xl border border-amber-200/80 max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-stone-200 flex items-center justify-between z-10 rounded-t-3xl">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                  <Coins className="w-3.5 h-3.5 text-amber-500" />
                  Swap Checkout · 1 pt = ₹{POINT_VALUE_INR}
                </div>
                <h2 className="text-lg font-extrabold text-stone-900 truncate">
                  {swapTarget.title}
                </h2>
                <p className="text-xs text-stone-500">
                  Listed by <strong className="text-stone-800">{swapTarget.ownerDisplayName}</strong> · {swapTarget.condition}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher: Pay with Points (Default) vs Offer Item Swap */}
            <div className="px-6 pt-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-stone-200/70">
                <button
                  type="button"
                  onClick={() => setSwapCheckoutMode('points')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    swapCheckoutMode === 'points'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 text-amber-500" />
                  Swap with Points
                </button>
                <button
                  type="button"
                  onClick={() => setSwapCheckoutMode('item')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    swapCheckoutMode === 'item'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-teal-700" />
                  Offer Item Swap
                </button>
              </div>
            </div>

            {swapCheckoutMode === 'points' ? (
              <div className="p-6 space-y-4">
                {/* Product Snapshot */}
                <div className="bg-white rounded-2xl border border-stone-200 p-3.5 flex items-center gap-3.5">
                  <img
                    src={swapTarget.imageUrl}
                    alt={swapTarget.title}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover bg-stone-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-stone-900 truncate">{swapTarget.title}</p>
                    <p className="text-[11px] text-stone-500 mt-0.5">{swapTarget.condition} · {swapTarget.category}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-xs font-extrabold text-amber-900 tabular-nums">
                        <Coins className="w-3 h-3 text-amber-600" />
                        {formatPts(targetPts)}
                      </span>
                      <span className="text-[11px] font-medium text-stone-500 tabular-nums">
                        {formatPtsInrHelper(targetPts)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2-Part Breakdown Card */}
                <div className="space-y-3">
                  {/* PART 1: Product Value (Points First, Auto UPI Top-Up for Shortfall) */}
                  <div className="bg-white rounded-2xl border border-amber-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                        <Coins className="w-4 h-4 text-amber-500" />
                        1. Product Value (Points)
                      </span>
                      <span className="text-sm font-extrabold text-amber-800 tabular-nums">
                        {formatPts(checkoutBreakdown.requiredPoints)}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs tabular-nums border-t border-amber-100 pt-2">
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Your Available Wallet Balance</span>
                        <span className="font-bold text-stone-800">
                          {formatPts(checkoutBreakdown.availablePoints)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Deducted from Wallet</span>
                        <span className="font-bold text-rose-600">
                          −{formatPts(checkoutBreakdown.pointsUsedFromWallet)}
                        </span>
                      </div>
                      {checkoutBreakdown.shortfallPoints > 0 ? (
                        <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-amber-950">
                          <div>
                            <p className="font-extrabold">Points Top-Up (₹)</p>
                            <p className="text-[10px] text-amber-800">
                              Shortfall: {formatPts(checkoutBreakdown.shortfallPoints)} × ₹{POINT_VALUE_INR}/pt
                            </p>
                          </div>
                          <span className="text-sm font-extrabold tabular-nums">
                            {formatInr(checkoutBreakdown.topUpInr)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between rounded-xl bg-teal-50 border border-teal-200 px-3 py-1.5 text-teal-900 font-bold">
                          <span>Points Top-Up Needed</span>
                          <span>₹0 (Fully Covered!)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* PART 2: No-Contact Delivery Fee (ALWAYS ₹ ONLY) */}
                  <div className="bg-white rounded-2xl border border-teal-200 p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-950">
                        <Truck className="w-4 h-4 text-teal-700" />
                        2. No-Contact Delivery Fee
                      </div>
                      <p className="text-[11px] text-teal-800 mt-0.5">
                        Always charged in <strong>Rupees (₹) ONLY</strong> — Points can never pay for shipping.
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-base font-extrabold text-teal-900 tabular-nums">
                        {formatInr(checkoutBreakdown.shippingInr)}
                      </span>
                      <p className="text-[10px] font-bold text-teal-700">₹ Cash / UPI</p>
                    </div>
                  </div>

                  {/* Total Payable Now (UPI) */}
                  <div className="rounded-2xl bg-stone-900 text-white p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        Total Payable Now (UPI)
                      </p>
                      <p className="text-[11px] text-stone-300 mt-0.5 tabular-nums">
                        Points Top-Up ({formatInr(checkoutBreakdown.topUpInr)}) + Shipping ({formatInr(checkoutBreakdown.shippingInr)})
                      </p>
                    </div>
                    <span className="text-2xl font-extrabold tabular-nums">
                      {formatInr(checkoutBreakdown.totalUpiPayableInr)}
                    </span>
                  </div>
                </div>

                {/* Escrow Notice */}
                <div className="p-3 rounded-xl bg-teal-50/80 border border-teal-200 flex items-start gap-2 text-[11px] text-teal-950">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>
                    After confirmation, the giver’s <strong>{formatPts(targetPts)}</strong> ({formatPtsInrHelper(targetPts)}) are placed safely in <strong>Pending Escrow</strong> and released upon delivery &amp; condition check.
                  </span>
                </div>

                <div className="pt-1 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSwapTarget(null)}
                    className="px-4 py-3 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const { swapItem } = executePointSwapCheckout({
                        userId: currentUserId || 'guest',
                        listingId: swapTarget.id,
                        listingTitle: swapTarget.title,
                        listingImageUrl: swapTarget.imageUrl,
                        condition: swapTarget.condition,
                        swapPoints: targetPts,
                        shippingInr: shipInr,
                        counterpartyName: swapTarget.ownerDisplayName,
                      });
                      setSwapTarget(null);
                      setBannerMessage({
                        type: 'success',
                        text: `Swap confirmed! Paid ${formatInr(swapItem.totalUpiInr)} via UPI. ${formatPts(swapItem.swapPoints)} are now in Pending Escrow — open Wallet to test confirming delivery!`,
                      });
                      navigateToSubTab('wallet', true);
                    }}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rose-500 hover:bg-rose-600 active:scale-[0.99] text-white text-xs sm:text-sm font-extrabold shadow-sm transition cursor-pointer"
                  >
                    <Wallet className="w-4 h-4" />
                    Pay via UPI &amp; Confirm Swap ({formatInr(checkoutBreakdown.totalUpiPayableInr)})
                  </button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleSubmitSwap} className="p-6 space-y-5">
              {/* Eligible Swap Points & Shipping Charge Summary */}
              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200/80 text-xs text-indigo-950 space-y-2">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Target Swap Value: {formatPts(targetPts)} ({formatPtsInrHelper(targetPts)})
                    </p>
                    <p className="text-indigo-800 mt-0.5">
                      Offer an item of equal or slightly higher value ({formatPts(Math.round(swapTarget.mrp / POINT_VALUE_INR))}–{formatPts(Math.round((swapTarget.mrp + 500) / POINT_VALUE_INR))} MRP eq.). Vernunt verifies, sanitizes, and delivers it.
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-indigo-200/70 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900">
                    <Truck className="w-3.5 h-3.5 text-indigo-700" />
                    Vernunt Swap Shipping Charge
                  </span>
                  <span className="font-extrabold text-stone-900 tabular-nums">
                    {swapTarget.swapShippingCharge > 0
                      ? formatInr(swapTarget.swapShippingCharge)
                      : 'Free'}
                  </span>
                </div>
              </div>

              {swapError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {swapError}
                </div>
              )}

              {/* Switch between Choosing from User's Listed Products vs Uploading a New Product */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100">
                <button
                  type="button"
                  onClick={() => setSwapSourceMode('existing')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    swapSourceMode === 'existing'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Choose From My Listings ({ownSwappablePool.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSwapSourceMode('upload')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    swapSourceMode === 'upload'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Upload New Item to Swap
                </button>
              </div>

              {swapSourceMode === 'existing' ? (
                <div className="space-y-2.5">
                  {ownSwappablePool.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-600">
                      <Box className="w-7 h-7 text-stone-300 mx-auto mb-2" />
                      <p className="font-semibold text-stone-800">No listed products in your account yet.</p>
                      <p className="mt-1">
                        Switch to <strong>Upload New Item to Swap</strong> above to upload a photo and details right now.
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-stone-700">
                        Select which of your listed products you want to swap:
                      </p>
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {ownSwappablePool.map((own) => {
                          const isEligible = own.mrp >= swapTarget.mrp && own.mrp <= swapTarget.mrp + 500;
                          const isSelected = selectedOwnListingId === own.id;
                          return (
                            <button
                              key={own.id}
                              type="button"
                              disabled={!isEligible}
                              onClick={() => isEligible && setSelectedOwnListingId(own.id)}
                              className={`w-full p-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                                !isEligible
                                  ? 'border-stone-200 bg-stone-50 opacity-55 cursor-not-allowed'
                                  : isSelected
                                  ? 'border-stone-900 bg-stone-50 ring-1 ring-stone-900 cursor-pointer'
                                  : 'border-stone-200 bg-white hover:border-stone-400 cursor-pointer'
                              }`}
                            >
                              <img
                                src={own.imageUrl}
                                alt={own.title}
                                referrerPolicy="no-referrer"
                                className="w-14 h-14 rounded-lg object-cover bg-stone-200 shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-stone-900 truncate">{own.title}</p>
                                <p className="text-[11px] text-stone-600 mt-0.5 tabular-nums">
                                  MRP {formatInr(own.mrp)} · {own.condition} · {own.category}
                                </p>
                                {!isEligible && (
                                  <p className="text-[10px] font-semibold text-rose-700 mt-0.5">
                                    Outside eligible ₹500 swap range ({formatInr(swapTarget.mrp)}–
                                    {formatInr(swapTarget.mrp + 500)})
                                  </p>
                                )}
                              </div>
                              {isEligible && (
                                <div
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                    isSelected
                                      ? 'bg-stone-900 border-stone-900 text-white'
                                      : 'border-stone-300'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3" />}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Upload photo for new swap item */}
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">
                      Photo of Your Product (JPG, PNG, WebP · Max 2 MB) *
                    </label>
                    <input
                      ref={swapFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleSwapPhotoPick}
                      className="hidden"
                    />
                    {swapOfferImage ? (
                      <div className="relative rounded-xl overflow-hidden border border-stone-200 aspect-[16/9] bg-stone-100">
                        <img
                          src={swapOfferImage}
                          alt="Swap offer preview"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => swapFileInputRef.current?.click()}
                          className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-white/95 border border-stone-200 text-xs font-bold text-stone-800 cursor-pointer"
                        >
                          Change Photo
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => swapFileInputRef.current?.click()}
                        className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-stone-300 hover:border-stone-400 bg-stone-50 flex flex-col items-center justify-center text-stone-600 cursor-pointer"
                      >
                        <ImagePlus className="w-6 h-6 text-stone-400 mb-1.5" />
                        <span className="text-xs font-bold text-stone-800">Upload Photo of Swap Item</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Your Product Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={swapOfferTitle}
                      onChange={(e) => setSwapOfferTitle(e.target.value)}
                      placeholder="e.g., Lego Duplo Deluxe Brick Box"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">Category</label>
                      <select
                        value={swapOfferCategory}
                        onChange={(e) => setSwapOfferCategory(e.target.value as SwapRentCategory)}
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-stone-900"
                      >
                        <option value="Kids Gear">Kids Gear</option>
                        <option value="Toys">Toys</option>
                        <option value="Books">Books</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">Condition</label>
                      <select
                        value={swapOfferCondition}
                        onChange={(e) => setSwapOfferCondition(e.target.value as SwapRentCondition)}
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-stone-900"
                      >
                        {CONDITION_OPTIONS.map((cond) => (
                          <option key={cond} value={cond}>
                            {cond}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Your MRP *
                      </label>
                      <input
                        type="number"
                        min={swapTarget.mrp}
                        max={swapTarget.mrp + 500}
                        step={1}
                        required
                        value={swapOfferMrp}
                        onChange={(e) => setSwapOfferMrp(e.target.value)}
                        placeholder={`${swapTarget.mrp} – ${swapTarget.mrp + 500}`}
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-900 tabular-nums"
                      />
                      <p className="text-[10px] text-stone-500 mt-1">
                        Eligible: {formatInr(swapTarget.mrp)} – {formatInr(swapTarget.mrp + 500)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Product Details</label>
                    <textarea
                      rows={2}
                      value={swapOfferDescription}
                      onChange={(e) => setSwapOfferDescription(e.target.value)}
                      placeholder="Condition, age range, missing pieces (if any)..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Optional Pickup Note for Vernunt
                </label>
                <input
                  type="text"
                  value={swapNote}
                  onChange={(e) => setSwapNote(e.target.value)}
                  placeholder="Do not share phone numbers or addresses here—Vernunt handles logistics."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:border-stone-900"
                />
              </div>

              {/* Swap Cart Fee Summary (Optional 10% Inspection + 10% Fulfilment + Shipping) */}
              {(() => {
                const swapBaseVal =
                  swapTarget.rentPrice > 0
                    ? swapTarget.rentPrice
                    : Math.round((swapTarget.mrp || 0) * 0.1);
                const swapInspectionAmt = Math.round(swapBaseVal * 0.1);
                const swapFulfilmentAmt = Math.round(swapBaseVal * 0.1);
                const swapShipAmt = swapTarget.swapShippingCharge || 0;
                const swapTotal =
                  (buyerIncludeInspection ? swapInspectionAmt : 0) +
                  swapFulfilmentAmt +
                  swapShipAmt;
                return (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                    <label className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-white border border-emerald-200 cursor-pointer">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={buyerIncludeInspection}
                          onChange={(e) => setBuyerIncludeInspection(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded border-emerald-400 accent-emerald-700 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-stone-900">
                            Inspection Charges (10% · Optional)
                          </span>
                          <p className="text-[10px] text-stone-500">
                            Physical quality &amp; sanitization check before delivery
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-800 tabular-nums shrink-0">
                        {buyerIncludeInspection ? formatInr(swapInspectionAmt) : '₹0'}
                      </span>
                    </label>
                    <div className="space-y-1 text-xs tabular-nums">
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Inspection Charges (10% · Optional)</span>
                        <span className="font-semibold text-stone-800">
                          {buyerIncludeInspection ? formatInr(swapInspectionAmt) : '₹0 (Skipped)'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Fulfilment Charges (10%)</span>
                        <span className="font-semibold text-stone-800">{formatInr(swapFulfilmentAmt)}</span>
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Shipping Charges</span>
                        <span className="font-semibold text-stone-800">
                          {swapShipAmt > 0 ? formatInr(swapShipAmt) : 'Free'}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-stone-200 flex items-center justify-between text-stone-900 font-extrabold">
                        <span>Swap Cart Total</span>
                        <span>{formatInr(swapTotal)}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSwapTarget(null)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={swapSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  {swapSubmitting ? 'Sending...' : 'Send Swap Request (SMS & Email)'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
        );
      })()}

      {/* MODAL 3: RENT (ASKS USER TO PROCEED WITH CURRENT PRICE OR NEGOTIATE; ZERO PERCENTAGE DISCLOSURE) */}
      {rentTarget && (
        <div className="fixed inset-0 z-[80] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-stone-200 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-stone-200 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">Rent This Item</h2>
                <p className="text-xs text-stone-500">
                  {rentTarget.title} · Listed by {rentTarget.ownerDisplayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRentTarget(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const activeRentBase =
                rentChoice === 'negotiate' && Number(proposedRentInput) > 0
                  ? Math.round(Number(proposedRentInput))
                  : rentTarget.rentPrice;
              const rentInspectionAmt = Math.round(activeRentBase * 0.1);
              const rentFulfilmentAmt = Math.round(activeRentBase * 0.1);
              const rentShipAmt = rentTarget.rentShippingCharge || 0;
              const rentCartTotal =
                activeRentBase +
                (buyerIncludeInspection ? rentInspectionAmt : 0) +
                rentFulfilmentAmt +
                rentShipAmt;
              return (
            <form onSubmit={handleSubmitRent} className="p-6 space-y-4">
              {/* Cart & Fee Summary (Fulfilment Charges shown only in Cart) */}
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Rent Cart Summary ({rentTarget.rentPeriod})
                    </p>
                    <p className="text-2xl font-extrabold text-stone-900 tabular-nums mt-0.5">
                      {formatInr(activeRentBase)}
                    </p>
                  </div>
                  <div className="text-right text-xs text-stone-500">
                    <p className="font-semibold text-stone-700">Vernunt Shipped</p>
                    <p>0% seller fee</p>
                  </div>
                </div>

                {/* Optional 10% Buyer Inspection Toggle */}
                <label className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-white border border-emerald-200 cursor-pointer">
                  <div className="flex items-start gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={buyerIncludeInspection}
                      onChange={(e) => setBuyerIncludeInspection(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-emerald-400 accent-emerald-700 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-stone-900">
                        Inspection Charges (10% · Optional)
                      </span>
                      <p className="text-[10px] text-stone-500">
                        Physical quality &amp; sanitization check before delivery
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-800 tabular-nums shrink-0">
                    {buyerIncludeInspection ? formatInr(rentInspectionAmt) : '₹0'}
                  </span>
                </label>

                <div className="pt-2 border-t border-stone-200/80 space-y-1 text-xs tabular-nums">
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Rent Price</span>
                    <span className="font-semibold text-stone-800">{formatInr(activeRentBase)}</span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Inspection Charges (10% · Optional)</span>
                    <span className="font-semibold text-stone-800">
                      {buyerIncludeInspection ? formatInr(rentInspectionAmt) : '₹0 (Skipped)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Fulfilment Charges (10%)</span>
                    <span className="font-semibold text-stone-800">{formatInr(rentFulfilmentAmt)}</span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Shipping Charges</span>
                    <span className="font-semibold text-stone-800">
                      {rentShipAmt > 0 ? formatInr(rentShipAmt) : 'Free'}
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-stone-200 flex items-center justify-between text-stone-900 font-extrabold text-sm">
                    <span>Month 1 Total Payable Today</span>
                    <span>{formatInr(rentCartTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-emerald-800 font-bold text-[11px] pt-1">
                    <span>Auto-Charged Monthly (Razorpay Subscription)</span>
                    <span>{formatInr(activeRentBase + rentFulfilmentAmt)} / month</span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-900 flex items-start gap-2">
                <CalendarClock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Automatic Monthly Razorpay Subscription:</strong> Pay {formatInr(rentCartTotal)} today (includes one-time shipping{buyerIncludeInspection ? ' & inspection' : ''}), then {formatInr(activeRentBase + rentFulfilmentAmt)} auto-debits every month via UPI AutoPay or Card. Cancel anytime when you return the product.
                </span>
              </div>

              {rentChoice !== 'negotiate' ? (
                <div className="space-y-3 pt-1">
                  {rentError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{rentError}</span>
                    </div>
                  )}

                  {/* Side-by-Side Primary Action Buttons: Rent Now & Make Offer */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={rentSubmitting}
                      onClick={() => {
                        setRentChoice('listed');
                        setProposedRentInput(String(rentTarget.rentPrice));
                        void executeRentRequest('listed');
                      }}
                      className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#6EE200] hover:bg-[#5FD000] active:bg-[#52B800] text-[#0A2536] text-sm font-extrabold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4 shrink-0" />
                      <span>{rentSubmitting ? 'Opening...' : 'Rent Now'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={rentSubmitting}
                      onClick={() => {
                        setRentChoice('negotiate');
                        setProposedRentInput('');
                        setRentError('');
                      }}
                      className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#0B3558] hover:bg-[#082944] active:bg-[#061E33] text-white text-sm font-extrabold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <HandCoins className="w-4 h-4 shrink-0" />
                      <span>Make Offer</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Enter the rent amount you are willing to pay (₹ / {rentTarget.rentPeriod}) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={rentTarget.rentPrice}
                      required
                      autoFocus
                      value={proposedRentInput}
                      onChange={(e) => {
                        setProposedRentInput(e.target.value);
                        if (rentError) setRentError('');
                      }}
                      placeholder={`Enter amount up to ₹${rentTarget.rentPrice}`}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-base font-bold text-stone-900 tabular-nums focus:outline-none ${
                        rentError
                          ? 'border-rose-400 bg-rose-50/30 focus:border-rose-600'
                          : 'border-stone-300 focus:border-[#0B3558]'
                      }`}
                    />
                    {rentError && (
                      <div
                        role="alert"
                        className="mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{rentError}</span>
                      </div>
                    )}
                    {Number(proposedRentInput) > 0 && (
                      <div className="mt-2 px-3 py-2 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between text-[11px] text-stone-700 tabular-nums">
                        <span>
                          Offer {formatInr(activeRentBase)}
                          {buyerIncludeInspection ? ` + Insp. ${formatInr(rentInspectionAmt)}` : ''}
                          {` + Fulf. ${formatInr(rentFulfilmentAmt)}`}
                          {rentShipAmt > 0 ? ` + Ship ${formatInr(rentShipAmt)}` : ''}
                        </span>
                        <strong className="text-stone-900">
                          Cart Total {formatInr(rentCartTotal)}
                        </strong>
                      </div>
                    )}
                    <p className="text-[11px] text-stone-500 mt-1.5 leading-relaxed">
                      {rentTarget.ownerDisplayName} has <strong>24 hours</strong> to approve or reject (resets automatically after 24 hours). Once approved, you get <strong>30 minutes</strong> to pay—if multiple quotes are approved, whoever pays first gets the item.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Optional Note (No personal contact details)
                    </label>
                    <input
                      type="text"
                      value={rentNote}
                      onChange={(e) => setRentNote(e.target.value)}
                      placeholder="e.g., Needed for a 1-month school break"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:border-stone-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      disabled={rentSubmitting}
                      onClick={() => {
                        setRentChoice('choose');
                        setRentError('');
                      }}
                      className="py-3 px-4 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={rentSubmitting}
                      className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0B3558] hover:bg-[#082944] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                    >
                      <HandCoins className="w-4 h-4 shrink-0" />
                      <span>{rentSubmitting ? 'Sending...' : 'Submit Offer'}</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL 3B: BUY PRE-OWNED (BUY NOW AT LISTED PRICE OR MAKE OFFER) */}
      {buyTarget && (
        <div className="fixed inset-0 z-[80] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-stone-200 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-stone-200 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">Buy Pre-Owned</h2>
                <p className="text-xs text-stone-500">
                  {buyTarget.title} · Listed by {buyTarget.ownerDisplayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuyTarget(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const listedBuy = buyTarget.buyPrice || 0;
              const activeBuyBase =
                buyChoice === 'negotiate' && Number(proposedBuyInput) > 0
                  ? Math.round(Number(proposedBuyInput))
                  : listedBuy;
              const buyShip = buyTarget.buyShippingCharge ?? buyTarget.rentShippingCharge ?? 0;
              const buyInspectionAmt = Math.round(activeBuyBase * 0.1);
              const buyFulfilmentAmt = Math.round(activeBuyBase * 0.1);
              const buyCartTotal =
                activeBuyBase +
                (buyerIncludeInspection ? buyInspectionAmt : 0) +
                buyFulfilmentAmt +
                buyShip;
              return (
                <form onSubmit={handleSubmitBuy} className="p-6 space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                          Buy Cart Summary
                        </p>
                        <p className="text-2xl font-extrabold text-stone-900 tabular-nums mt-0.5">
                          {formatInr(activeBuyBase)}
                        </p>
                        <p className="text-[11px] text-stone-500 line-through tabular-nums">
                          Retail MRP {formatInr(buyTarget.mrp)}
                        </p>
                      </div>
                      <div className="text-right text-xs text-stone-600">
                        <p className="font-bold text-emerald-800">Escrow Protected</p>
                        <p>0% seller fee</p>
                      </div>
                    </div>

                    {/* Optional 10% Buyer Inspection Toggle */}
                    <label className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-white border border-emerald-200 cursor-pointer">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={buyerIncludeInspection}
                          onChange={(e) => setBuyerIncludeInspection(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded border-emerald-400 accent-emerald-700 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-stone-900">
                            Inspection Charges (10% · Optional)
                          </span>
                          <p className="text-[10px] text-stone-500">
                            Physical quality &amp; sanitization check before delivery
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-800 tabular-nums shrink-0">
                        {buyerIncludeInspection ? formatInr(buyInspectionAmt) : '₹0'}
                      </span>
                    </label>

                    <div className="pt-2 border-t border-emerald-200/80 space-y-1 text-xs tabular-nums">
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Item Price</span>
                        <span className="font-semibold text-stone-800">{formatInr(activeBuyBase)}</span>
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Inspection Charges (10% · Optional)</span>
                        <span className="font-semibold text-stone-800">
                          {buyerIncludeInspection ? formatInr(buyInspectionAmt) : '₹0 (Skipped)'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Fulfilment Charges (10%)</span>
                        <span className="font-semibold text-stone-800">{formatInr(buyFulfilmentAmt)}</span>
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Shipping Charges</span>
                        <span className="font-semibold text-stone-800">
                          {buyShip > 0 ? formatInr(buyShip) : 'Free'}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-emerald-200 flex items-center justify-between text-stone-900 font-extrabold text-sm">
                        <span>Cart Total Payable</span>
                        <span>{formatInr(buyCartTotal)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-700 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>
                      Your payment stays in Vernunt Escrow while our team physically inspects, sanitizes, and delivers this item in Bengaluru.
                    </span>
                  </div>

                  {buyChoice !== 'negotiate' ? (
                    <div className="space-y-3 pt-1">
                      {buyError && (
                        <div
                          role="alert"
                          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-start gap-2"
                        >
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>{buyError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={buySubmitting}
                          onClick={() => {
                            setBuyChoice('listed');
                            setProposedBuyInput(String(listedBuy));
                            void executeBuyRequest('listed');
                          }}
                          className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-extrabold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4 shrink-0" />
                          <span>{buySubmitting ? 'Opening...' : 'Buy Now'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={buySubmitting}
                          onClick={() => {
                            setBuyChoice('negotiate');
                            setProposedBuyInput('');
                            setBuyError('');
                          }}
                          className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#0B3558] hover:bg-[#082944] text-white text-sm font-extrabold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <HandCoins className="w-4 h-4 shrink-0" />
                          <span>Make Offer</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-1">
                          Enter the amount you want to offer to buy (₹) *
                        </label>
                        <input
                          type="number"
                          min={50}
                          max={listedBuy}
                          required
                          autoFocus
                          value={proposedBuyInput}
                          onChange={(e) => {
                            setProposedBuyInput(e.target.value);
                            if (buyError) setBuyError('');
                          }}
                          placeholder={`Enter offer up to ₹${listedBuy}`}
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-base font-bold text-stone-900 tabular-nums focus:outline-none ${
                            buyError
                              ? 'border-rose-400 bg-rose-50/30 focus:border-rose-600'
                              : 'border-stone-300 focus:border-[#0B3558]'
                          }`}
                        />
                        {buyError && (
                          <div
                            role="alert"
                            className="mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-start gap-2"
                          >
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>{buyError}</span>
                          </div>
                        )}
                        {Number(proposedBuyInput) > 0 && (
                          <div className="mt-2 px-3 py-2 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between text-[11px] text-stone-700 tabular-nums">
                            <span>
                              Offer {formatInr(activeBuyBase)}
                              {buyerIncludeInspection ? ` + Insp. ${formatInr(buyInspectionAmt)}` : ''}
                              {` + Fulf. ${formatInr(buyFulfilmentAmt)}`}
                              {buyShip > 0 ? ` + Ship ${formatInr(buyShip)}` : ''}
                            </span>
                            <strong className="text-stone-900">
                              Cart Total {formatInr(buyCartTotal)}
                            </strong>
                          </div>
                        )}
                        <p className="text-[11px] text-stone-500 mt-1.5 leading-relaxed">
                          {buyTarget.ownerDisplayName} has <strong>24 hours</strong> to approve or decline your offer. Once approved, you get <strong>30 minutes</strong> to complete escrow checkout.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-1">
                          Optional Note (No personal contact details)
                        </label>
                        <input
                          type="text"
                          value={buyNote}
                          onChange={(e) => setBuyNote(e.target.value)}
                          placeholder="e.g., Looking to buy for my 2-year-old"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:border-stone-900"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <button
                          type="button"
                          disabled={buySubmitting}
                          onClick={() => {
                            setBuyChoice('choose');
                            setBuyError('');
                          }}
                          className="py-3 px-4 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={buySubmitting}
                          className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0B3558] hover:bg-[#082944] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                        >
                          <HandCoins className="w-4 h-4 shrink-0" />
                          <span>{buySubmitting ? 'Sending...' : 'Submit Offer'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL 4: RENT / BUY PRE-OWNED PAYMENT CHECKOUT (30-MINUTE FIRST-TO-PAY ESCROW WINDOW) */}
      {paymentTargetReq && (
        <div className="fixed inset-0 z-[85] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-stone-200 max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">
                  {paymentTargetReq.type === 'buy'
                    ? 'Complete Buy Pre-Owned Checkout'
                    : 'Activate Monthly Rent Auto-Pay'}
                </h2>
                <p className="text-xs text-stone-500">
                  {paymentTargetReq.targetTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTargetReq(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="Close payment modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const isBuy = paymentTargetReq.type === 'buy';
              const itemBase = isBuy
                ? paymentTargetReq.proposedBuyPrice || paymentTargetReq.listedBuyPrice || 0
                : paymentTargetReq.proposedRentPrice || paymentTargetReq.listedRentPrice || 0;
              const inspectionFee = Math.round(itemBase * 0.1);
              const fulfilmentFee = Math.round(itemBase * 0.1);
              const shipCharge = paymentTargetReq.shippingCharge || 0;
              const monthlyAutoDebit = itemBase + fulfilmentFee;
              const totalDue =
                itemBase +
                (buyerIncludeInspection ? inspectionFee : 0) +
                fulfilmentFee +
                shipCharge;
              return (
                <form onSubmit={handleCompleteRentPayment} className="p-6 space-y-4">
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                          {isBuy
                            ? 'Cart Total Payable (Vernunt Escrow)'
                            : 'Month 1 Payable Today (Razorpay Auto-Pay)'}
                        </p>
                        <p className="text-2xl font-extrabold text-stone-900 tabular-nums mt-0.5">
                          {formatInr(totalDue)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                          30-Min Timer
                        </p>
                        <p className="text-sm font-extrabold text-indigo-900 tabular-nums mt-0.5 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatRemainingTime(paymentTargetReq.paymentExpiresAt, nowMs) || '30:00 left'}
                        </p>
                      </div>
                    </div>

                    {/* Optional 10% Inspection Toggle inside Cart Checkout */}
                    <label className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-white border border-indigo-200 cursor-pointer">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={buyerIncludeInspection}
                          onChange={(e) => setBuyerIncludeInspection(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded border-indigo-400 accent-indigo-700 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-stone-900">
                            Inspection Charges (10% · Optional{!isBuy ? ' · One-Time' : ''})
                          </span>
                          <p className="text-[10px] text-stone-500">
                            Uncheck to skip Vernunt physical inspection
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-indigo-800 tabular-nums shrink-0">
                        {buyerIncludeInspection ? formatInr(inspectionFee) : '₹0'}
                      </span>
                    </label>

                    <div className="pt-2 border-t border-indigo-200/80 text-xs text-indigo-950 space-y-1 tabular-nums">
                      <div className="flex items-center justify-between">
                        <span>
                          {isBuy
                            ? 'Item Purchase Price'
                            : 'Monthly Rent (100% to Seller)'}
                        </span>
                        <span className="font-semibold">{formatInr(itemBase)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>
                          Inspection Charges (10% · Optional{!isBuy ? ' · One-Time' : ''})
                        </span>
                        <span className="font-semibold">
                          {buyerIncludeInspection ? formatInr(inspectionFee) : '₹0 (Skipped)'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Fulfilment Charges (10%{!isBuy ? ' / mo' : ''})</span>
                        <span className="font-semibold">{formatInr(fulfilmentFee)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Shipping Charges{!isBuy ? ' (One-Time)' : ''}</span>
                        <span className="font-semibold">
                          {shipCharge > 0 ? formatInr(shipCharge) : 'Free'}
                        </span>
                      </div>
                    </div>

                    {!isBuy && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-950">
                        <span className="font-bold">
                          Auto-Debited Monthly (Month 2+)
                        </span>
                        <span className="font-extrabold text-emerald-800 tabular-nums shrink-0">
                          {formatInr(monthlyAutoDebit)} / mo
                        </span>
                      </div>
                    )}
                  </div>

                  {!isBuy ? (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-1.5">
                          Maximum Auto-Pay Duration (Cancel Anytime Earlier)
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[3, 6, 12].map((months) => (
                            <button
                              key={months}
                              type="button"
                              onClick={() => setSubscriptionCycles(months)}
                              className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                subscriptionCycles === months
                                  ? 'border-stone-900 bg-stone-900 text-white'
                                  : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                              }`}
                            >
                              Up to {months} Mo
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        Powered by <strong>Razorpay Subscriptions</strong> (UPI AutoPay, Debit/Credit Card, or eMandate). Pay {formatInr(totalDue)} today, then {formatInr(monthlyAutoDebit)} auto-debits monthly until you return the product and cancel. Sellers pay <strong>0% commission</strong>.
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        Complete payment before the 30-minute timer expires. Sellers pay <strong>0% commission</strong> (100% payout); your order is fulfilled and delivered by Vernunt across Bengaluru.
                      </p>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-2">
                          Select Payment Method
                        </label>
                        <div className="space-y-2">
                          {[
                            'UPI (GPay / PhonePe / Paytm)',
                            'Debit / Credit Card',
                            'NetBanking',
                          ].map((method) => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setPaymentMethod(method)}
                              className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                paymentMethod === method
                                  ? 'border-stone-900 bg-stone-900 text-white'
                                  : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                              }`}
                            >
                              <span>{method}</span>
                              {paymentMethod === method && <Check className="w-4 h-4" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {paymentError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                      {paymentError}
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentTargetReq(null)}
                      className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      Pay Later (30m Limit)
                    </button>
                    <button
                      type="submit"
                      disabled={payingId === paymentTargetReq.id}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {payingId === paymentTargetReq.id
                        ? isBuy
                          ? 'Confirming Payment...'
                          : 'Opening Razorpay Auto-Pay...'
                        : isBuy
                          ? `Pay ${formatInr(totalDue)} & Confirm`
                          : `Authorize Monthly Auto-Pay (${formatInr(totalDue)})`}
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

export default SwapRentPortal;
