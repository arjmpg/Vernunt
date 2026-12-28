import React, { useState, useMemo, useEffect } from 'react';
import {
  Search, MapPin, Bell, ChevronRight, ArrowLeftRight,
  Calendar, ShoppingBag, Users, X, ChevronDown, Navigation
} from 'lucide-react';
import VernuntLogo from '../VernuntLogo.tsx';
import type { ChildProfile, CommunityEvent } from '../../types.ts';
import type { StoreProduct, CartItem, StoreCoupon } from '../../types/store.ts';
import { CartSlideOverDrawer } from '../store/CartSlideOverDrawer.tsx';
import { getStoredProducts, saveStoredProducts, getStoredOrders } from '../../data/storeProducts.ts';
import { LanguageCode } from '../../utils/dictionary.ts';
import { autoDetectUserLocality, BANGALORE_LOCALITIES_GPS, LocalityItem } from '../../utils/geolocation.ts';
import { deduplicatePlaymates } from '../../utils/deduplicatePlaymates.ts';
import { isBangaloreOrRuralLocation } from '../../utils/castingServiceUtils.ts';
import { fetchSwapRentCatalog, type PublicSwapRentListing } from '../../utils/swapRentApi.ts';
import { loadRealProductsFromFirestore, mergeProductsWithFirestore } from '../../utils/firebaseMarketplaceSync.ts';
import { groupListingsByProduct, type GroupedSwapRentProduct } from '../swap/SwapRentProductPage.tsx';
import { SoftCategoryNavHeader, type SoftCategoryItem } from '../common/SoftCategoryNavHeader.tsx';
import { CategoryCoverLinkModal } from '../common/CategoryCoverLinkModal.tsx';
import {
  buildHomeSoftCategories,
  buildHomeSubcategoryItems,
  type HomeSoftCategoryId,
} from '../../data/categoryThemes.tsx';
import {
  fetchCategoryCovers,
  getCachedCategoryCovers,
  saveCategoryCover,
  resetCategoryCover,
  type CategoryCoverConfig,
} from '../../utils/categoryCoverApi.ts';
import { isAdminUser } from '../../utils/authRoleHelpers.ts';
import PlaytimeHomeSections from './PlaytimeHomeSections.tsx';

export interface VernuntHomepageProps {
  userProfile: ChildProfile | null;
  playmates: ChildProfile[];
  events: CommunityEvent[];
  banners?: any[];
  onStartSignUp: (
    role: 'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Influencer' | 'Vendor',
    details?: { phone?: string; email?: string; phoneVerified?: boolean }
  ) => void;
  onQuickStart: () => void;
  onGoogleSignIn?: () => void;
  onSelectGoogleAccount?: (account: { email: string; displayName: string; photoURL?: string; role?: string }) => void;
  onOpenStore?: (categoryOrProductId?: string) => void;
  onOpenSwapRent?: (productGroupKey?: string) => void;
  onOpenEvents?: (eventIdOrCategory?: string) => void;
  onOpenPlaymates?: (playmateId?: string) => void;
  onOpenParks?: () => void;
  onOpenPlanner?: () => void;
  onOpenCreches?: () => void;
  onOpenGroups?: () => void;
  onOpenTracker?: () => void;
  onOpenCommunity?: () => void;
  onOpenContactUs?: () => void;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
  onSelectPlaymate?: (playmate: ChildProfile) => void;
  onOpenAuthModal?: () => void;
  language?: LanguageCode;
  unreadNotificationsCount?: number;
  hideHeader?: boolean;
  selectedLocality?: LocalityItem;
}

// Curated Bangalore Localities for Pincode/Location Selector
export const POPULAR_LOCALITIES = BANGALORE_LOCALITIES_GPS;

// Curated Community Playtime & Parent Groups for Section 9
interface PlaytimeGroup {
  id: string;
  title: string;
  ageSuitability: string;
  neighborhood: string;
  suggestedSchedule: string;
  confirmedCount: number;
  activityType: 'Park Play' | 'Sensory Circle' | 'Music & Rhymes' | 'Lego Builders';
  organizer: string;
}

const LOCAL_PLAYTIME_GROUPS: PlaytimeGroup[] = [
  {
    id: 'grp-indiranagar-park',
    title: 'Indiranagar Toddler Park & Walk Club',
    ageSuitability: '1–4 yrs',
    neighborhood: 'Indiranagar Defense Colony Park',
    suggestedSchedule: 'Every Sat & Sun • 9:30 AM',
    confirmedCount: 14,
    activityType: 'Park Play',
    organizer: 'Pooja & Rohan (Parents of Kiara)'
  },
  {
    id: 'grp-koramangala-sensory',
    title: 'Koramangala Sensory Play & Clay Circle',
    ageSuitability: '2–5 yrs',
    neighborhood: 'Koramangala 4th Block Community Hall',
    suggestedSchedule: 'This Saturday • 11:00 AM',
    confirmedCount: 9,
    activityType: 'Sensory Circle',
    organizer: 'Ananya S. (Early Childhood Educator)'
  },
  {
    id: 'grp-hsr-story-rhymes',
    title: 'HSR Sunday Storytelling & Rhymes Picnic',
    ageSuitability: '0–3 yrs',
    neighborhood: 'HSR Sector 2 Central Park',
    suggestedSchedule: 'Sunday Morning • 10:00 AM',
    confirmedCount: 18,
    activityType: 'Music & Rhymes',
    organizer: 'Kavita Murthy (Parent & Storyteller)'
  },
  {
    id: 'grp-whitefield-lego',
    title: 'Whitefield Little STEM & Lego Explorers',
    ageSuitability: '4–8 yrs',
    neighborhood: 'Prestige Ozone Clubhouse, Whitefield',
    suggestedSchedule: 'Friday Evening • 5:00 PM',
    confirmedCount: 12,
    activityType: 'Lego Builders',
    organizer: 'Vikram Joshi (Parent)'
  }
];

export default function VernuntHomepage({
  userProfile,
  playmates = [],
  events = [],
  banners: _banners = [],
  onStartSignUp,
  onQuickStart,
  onGoogleSignIn,
  onSelectGoogleAccount,
  onOpenStore,
  onOpenSwapRent,
  onOpenEvents,
  onOpenPlaymates,
  onOpenParks,
  onOpenPlanner,
  onOpenCreches,
  onOpenGroups,
  onOpenTracker: _onOpenTracker,
  onOpenCommunity,
  onOpenContactUs,
  onOpenPrivacy,
  onOpenTerms,
  onSelectPlaymate,
  onOpenAuthModal,
  language = 'en',
  unreadNotificationsCount = 0,
  hideHeader = false,
  selectedLocality: propLocality
}: VernuntHomepageProps) {
  // ----------------------------------------------------
  // 1. Location & Pincode State
  // ----------------------------------------------------
  const [selectedLocality, setSelectedLocality] = useState(() => {
    if (propLocality) return propLocality;
    try {
      const saved = localStorage.getItem('vernunt_user_locality');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.debug('Locality load error:', e);
    }
    return POPULAR_LOCALITIES[0];
  });

  useEffect(() => {
    if (propLocality) {
      setSelectedLocality(propLocality);
    }
  }, [propLocality]);

  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [isLocalityDetecting, setIsLocalityDetecting] = useState(false);
  const [customPincodeInput, setCustomPincodeInput] = useState('');

  // Proximity-sorted unique playmates strictly nearest to the selected locality (each profile shown once)
  const nearestPlaymates = useMemo(() => {
    const uLat = selectedLocality?.lat ?? 12.9716;
    const uLng = selectedLocality?.lng ?? 77.5946;
    const uniquePlaymates = deduplicatePlaymates(playmates, { excludeInvalidChildren: true });
    return [...uniquePlaymates].sort((a, b) => {
      const latA = a.location?.lat ?? (a as any).lat ?? 12.9716;
      const lngA = a.location?.lng ?? (a as any).lng ?? 77.5946;
      const latB = b.location?.lat ?? (b as any).lat ?? 12.9716;
      const lngB = b.location?.lng ?? (b as any).lng ?? 77.5946;
      const distA = Math.hypot(latA - uLat, lngA - uLng);
      const distB = Math.hypot(latB - uLat, lngB - uLng);
      return distA - distB;
    });
  }, [playmates, selectedLocality]);

  // Auto-capture device GPS location and listen for locality sync
  useEffect(() => {
    const handleLocalityChanged = (e: any) => {
      if (e.detail) {
        setSelectedLocality(e.detail);
      }
    };
    window.addEventListener('vernunt-locality-changed', handleLocalityChanged);

    try {
      const saved = localStorage.getItem('vernunt_user_locality');
      const parsed = saved ? JSON.parse(saved) : null;
      if (!parsed || !parsed.isAutoCaptured) {
        autoDetectUserLocality().then((captured) => {
          if (captured) {
            setSelectedLocality(captured);
          }
        });
      }
    } catch {
      autoDetectUserLocality().then((captured) => {
        if (captured) setSelectedLocality(captured);
      });
    }

    return () => {
      window.removeEventListener('vernunt-locality-changed', handleLocalityChanged);
    };
  }, []);

  // ----------------------------------------------------
  // 2. Search & Filter State
  // ----------------------------------------------------
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<
    'all' | 'products' | 'playmates' | 'events' | 'classes' | 'activities'
  >('all');
  const [searchAgeFilter, setSearchAgeFilter] = useState<'all' | '0-2' | '2-5' | '5-8' | '8+'>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('vernunt_recent_searches_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.debug('Recent searches load error:', e);
    }
    return ['Organic Cotton Clothing', 'Bhagavad Gita Classes', 'Indoor Playtime', 'Montessori Toys', 'Toddler Playdate'];
  });

  // ----------------------------------------------------
  // 3. Products Catalog from existing Store data
  // ----------------------------------------------------
  const [allProducts, setAllProducts] = useState<StoreProduct[]>(() => {
    try {
      return getStoredProducts();
    } catch {
      return [];
    }
  });

  // Sync products if updated in localStorage AND hydrate newly onboarded vendor/admin products on mount
  useEffect(() => {
    const handleProductsUpdated = () => {
      try {
        setAllProducts(getStoredProducts());
      } catch (e) {
        console.debug('Products update error:', e);
      }
    };
    window.addEventListener('vernunt_products_updated', handleProductsUpdated);

    let mounted = true;
    const syncLiveProducts = async () => {
      try {
        const [fsProds, apiRes] = await Promise.all([
          loadRealProductsFromFirestore().catch(() => []),
          fetch('/api/marketplace/products').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        const apiProds: StoreProduct[] = apiRes?.success && Array.isArray(apiRes.products) ? apiRes.products : [];
        if (!mounted || (fsProds.length === 0 && apiProds.length === 0)) return;

        setAllProducts((prev) => {
          const merged = mergeProductsWithFirestore(prev, apiProds, fsProds, { includeDrafts: false });
          saveStoredProducts(merged);
          return merged;
        });
      } catch {
        // non-blocking
      }
    };
    syncLiveProducts();

    return () => {
      mounted = false;
      window.removeEventListener('vernunt_products_updated', handleProductsUpdated);
    };
  }, []);

  const visibleProducts = useMemo(() => {
    const isBlr = isBangaloreOrRuralLocation(selectedLocality);
    return allProducts.filter((p) => {
      if (p.catalogVisibility === 'hidden') return false;
      if (p.approvalStatus && p.approvalStatus !== 'approved') return false;
      if (p.serviceAreaType === 'bangalore_and_rural') return isBlr;
      return true;
    });
  }, [allProducts, selectedLocality]);

  // Top-selling products ONLY for homepage "Little Essentials" section
  const topSellingProducts = useMemo(() => {
    if (visibleProducts.length === 0) return [];
    const soldCounts: Record<string, number> = {};
    try {
      const orders = getStoredOrders();
      orders.forEach((order) => {
        if (order.orderStatus === 'cancelled' || order.orderStatus === 'refunded' || order.paymentStatus === 'refunded') {
          return;
        }
        (order.items || []).forEach((item) => {
          const pid = item?.product?.id;
          if (!pid) return;
          soldCounts[pid] = (soldCounts[pid] || 0) + Math.max(1, Number(item.quantity) || 1);
        });
      });
    } catch {
      // ignore storage read errors
    }

    const bestSellersOnly = visibleProducts.filter(
      (p) => Boolean(p.isBestSeller) || (soldCounts[p.id] || 0) > 0
    );

    return [...bestSellersOnly]
      .sort((a, b) => {
        const aSold = soldCounts[a.id] || 0;
        const bSold = soldCounts[b.id] || 0;
        if (bSold !== aSold) return bSold - aSold;
        const aBest = a.isBestSeller ? 1 : 0;
        const bBest = b.isBestSeller ? 1 : 0;
        if (bBest !== aBest) return bBest - aBest;
        const aReviews = Number(a.reviewCount) || 0;
        const bReviews = Number(b.reviewCount) || 0;
        if (bReviews !== aReviews) return bReviews - aReviews;
        return (Number(b.rating) || 0) - (Number(a.rating) || 0);
      })
      .slice(0, 10);
  }, [visibleProducts]);

  // Newly onboarded products (up to 10 across all categories, strictly sorted newest onboarded first)
  const newProductsList = useMemo(() => {
    if (visibleProducts.length === 0) return [];
    const getOnboardTimestamp = (p: StoreProduct): number => {
      if (p.createdAt) {
        const ts = new Date(p.createdAt).getTime();
        if (Number.isFinite(ts) && ts > 0) return ts;
      }
      if (p.updatedAt) {
        const ts = new Date(p.updatedAt).getTime();
        if (Number.isFinite(ts) && ts > 0) return ts;
      }
      // Vendor/Admin created products often use `prod-<epochMs>` IDs
      const idEpochMatch = String(p.id || '').match(/(\d{13})$/);
      if (idEpochMatch) {
        const ts = Number(idEpochMatch[1]);
        if (Number.isFinite(ts) && ts > 1_600_000_000_000) return ts;
      }
      return 0;
    };

    const sortedByNewest = [...visibleProducts]
      .map((product, index) => ({
        product,
        index,
        onboardTs: getOnboardTimestamp(product),
      }))
      .sort((a, b) => {
        if (b.onboardTs !== a.onboardTs) return b.onboardTs - a.onboardTs;
        const aNew = a.product.isNewArrival ? 1 : 0;
        const bNew = b.product.isNewArrival ? 1 : 0;
        if (bNew !== aNew) return bNew - aNew;
        return a.index - b.index;
      })
      .map((entry) => entry.product);

    return sortedByNewest.slice(0, 10);
  }, [visibleProducts]);

  // Swap & Rent live listings for Homepage Carousel (grouped into unique products without showing variations)
  const [swapRentListings, setSwapRentListings] = useState<PublicSwapRentListing[]>([]);
  const [isLoadingSwapRent, setIsLoadingSwapRent] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingSwapRent(true);
    fetchSwapRentCatalog({
      userId: userProfile?.id,
      category: 'All',
      mode: 'all',
    })
      .then((res) => {
        if (!cancelled) {
          setSwapRentListings(res.listings || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSwapRentListings([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSwapRent(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userProfile?.id]);

  // Deduplicate Swap & Rent variations into single products (e.g., Jack N Jill Grand Baby Car Seat shown ONCE)
  const groupedSwapRentProducts = useMemo<GroupedSwapRentProduct[]>(() => {
    if (swapRentListings.length === 0) return [];
    const grouped = groupListingsByProduct(swapRentListings);
    return grouped.slice(0, 10);
  }, [swapRentListings]);

  // ----------------------------------------------------
  // 4. Wishlist & Cart Persistence
  // ----------------------------------------------------
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('vernunt_store_wishlist_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => prev === msg ? null : prev);
    }, 2800);
  };

  const handleToggleWishlist = (productId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setWishlist(prev => {
      const exists = prev.includes(productId);
      const updated = exists ? prev.filter(id => id !== productId) : [...prev, productId];
      try {
        localStorage.setItem('vernunt_store_wishlist_v1', JSON.stringify(updated));
      } catch (err) {
        console.debug('Wishlist store error:', err);
      }
      showToast(exists ? 'Removed from wishlist' : '❤️ Saved to your wishlist!');
      return updated;
    });
  };

  // Shopping Cart Slide-Over Drawer State
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('vernunt_store_cart_v1') || localStorage.getItem('vernunt_cart_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [appliedCoupon, setAppliedCoupon] = useState<StoreCoupon | null>({
    code: 'VERNUNT15',
    discountType: 'percentage',
    discountValue: 15,
    description: '15% Off Your Entire Order',
    minOrderAmount: 0
  });
  const [couponMessage, setCouponMessage] = useState<{ type: 'success' | 'error'; text: string } | null>({
    type: 'success',
    text: 'Code VERNUNT15 applied (15% OFF)!'
  });

  // Cross-tab and cross-component cart synchronization
  useEffect(() => {
    const handleCartSync = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setCart(e.detail);
      } else {
        try {
          const saved = localStorage.getItem('vernunt_store_cart_v1') || localStorage.getItem('vernunt_cart_v1');
          if (saved) setCart(JSON.parse(saved));
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('vernunt_cart_updated', handleCartSync);
    return () => window.removeEventListener('vernunt_cart_updated', handleCartSync);
  }, []);

  const handleAddToCart = (product: StoreProduct, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const cartKey = 'vernunt_store_cart_v1';
      const existingStr = localStorage.getItem(cartKey) || localStorage.getItem('vernunt_cart_v1');
      const currentCart: CartItem[] = existingStr ? JSON.parse(existingStr) : [];
      const matchIndex = currentCart.findIndex(c => c.productId === product.id);

      if (matchIndex >= 0) {
        currentCart[matchIndex].quantity += 1;
        currentCart[matchIndex].totalPrice = currentCart[matchIndex].quantity * currentCart[matchIndex].unitPrice;
      } else {
        const newItem: CartItem = {
          id: `${product.id}-default`,
          productId: product.id,
          product: product,
          selectedAttributes: {},
          quantity: 1,
          unitPrice: product.price,
          unitRegularPrice: product.regularPrice,
          gstRate: (product as any).gstRate || 5,
          totalPrice: product.price,
          vendorId: (product as any).vendorId,
          vendorName: product.brand || 'Vernunt'
        };
        currentCart.push(newItem);
      }
      setCart([...currentCart]);
      localStorage.setItem(cartKey, JSON.stringify(currentCart));
      localStorage.setItem('vernunt_cart_v1', JSON.stringify(currentCart));
      window.dispatchEvent(new CustomEvent('vernunt_cart_updated', { detail: currentCart }));
      setIsCartOpen(true);
      showToast(`🛍️ Added "${product.name}" to cart!`);
    } catch (err) {
      console.warn('Cart update note:', err);
      showToast(`Added "${product.name}" to cart!`);
    }
  };

  const handleUpdateQuantity = (cartItemId: string, newQty: number) => {
    let updatedCart: CartItem[] = [];
    if (newQty <= 0) {
      updatedCart = cart.filter(item => item.id !== cartItemId);
      showToast('Item removed from cart');
    } else {
      updatedCart = cart.map(item =>
        item.id === cartItemId
          ? { ...item, quantity: newQty, totalPrice: newQty * item.unitPrice }
          : item
      );
    }
    setCart(updatedCart);
    localStorage.setItem('vernunt_store_cart_v1', JSON.stringify(updatedCart));
    localStorage.setItem('vernunt_cart_v1', JSON.stringify(updatedCart));
    window.dispatchEvent(new CustomEvent('vernunt_cart_updated', { detail: updatedCart }));
  };

  const handleApplyCoupon = (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setCouponMessage({ type: 'error', text: 'Please enter a valid coupon code.' });
      return;
    }
    if (trimmed === 'VERNUNT15') {
      setAppliedCoupon({
        code: 'VERNUNT15',
        discountType: 'percentage',
        discountValue: 15,
        description: '15% Off Your Entire Order',
        minOrderAmount: 0
      });
      setCouponMessage({ type: 'success', text: 'Code VERNUNT15 applied (15% OFF)!' });
    } else if (trimmed === 'WELCOME50') {
      setAppliedCoupon({
        code: 'WELCOME50',
        discountType: 'fixed',
        discountValue: 50,
        description: '₹50 Off Welcome Coupon',
        minOrderAmount: 199
      });
      setCouponMessage({ type: 'success', text: 'Code WELCOME50 applied (₹50 OFF)!' });
    } else {
      setCouponMessage({ type: 'error', text: `Coupon code "${trimmed}" is invalid or expired.` });
    }
  };

  // ----------------------------------------------------
  // 5. Soft-Tinted Two-Row Home Navigation & Admin Cover Editor
  // ----------------------------------------------------
  const [activeHomeCategory, setActiveHomeCategory] = useState<HomeSoftCategoryId>('all');
  const [activeHomeSubcategory, setActiveHomeSubcategory] = useState<string>('home-overview');
  const [homeCoverConfigs, setHomeCoverConfigs] = useState<Record<string, CategoryCoverConfig>>(() =>
    getCachedCategoryCovers('home')
  );
  const [editingHomeCoverItem, setEditingHomeCoverItem] = useState<SoftCategoryItem | null>(null);
  const [showStandaloneFooterNav, setShowStandaloneFooterNav] = useState(false);
  const isHomeAdmin = useMemo(() => isAdminUser(userProfile), [userProfile]);

  useEffect(() => {
    if (hideHeader) return;
    const handleScrollCheck = () => {
      const target = document.getElementById('home-subcategory-tabs-container');
      if (target) {
        const topNavInner =
          (target.firstElementChild?.firstElementChild as HTMLElement | null) || target;
        setShowStandaloneFooterNav(topNavInner.getBoundingClientRect().bottom <= 16);
      } else {
        setShowStandaloneFooterNav(window.scrollY >= 200);
      }
    };
    handleScrollCheck();
    window.addEventListener('scroll', handleScrollCheck, { passive: true, capture: true });
    window.addEventListener('resize', handleScrollCheck);
    return () => {
      window.removeEventListener('scroll', handleScrollCheck, true);
      window.removeEventListener('resize', handleScrollCheck);
    };
  }, [hideHeader]);

  useEffect(() => {
    let cancelled = false;
    fetchCategoryCovers('home')
      .then((covers) => {
        if (!cancelled) setHomeCoverConfigs(covers);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const homeCategoryCounts = useMemo<Partial<Record<HomeSoftCategoryId, number>>>(
    () => ({
      playtime: nearestPlaymates.length || undefined,
      events: events.length || undefined,
      shop: visibleProducts.length || undefined,
      swap_rent: groupedSwapRentProducts.length || undefined,
    }),
    [nearestPlaymates.length, events.length, visibleProducts.length, groupedSwapRentProducts.length]
  );

  const homeSoftCategories = useMemo(
    () => buildHomeSoftCategories(homeCoverConfigs, homeCategoryCounts),
    [homeCoverConfigs, homeCategoryCounts]
  );

  const homeSubcategories = useMemo(
    () => buildHomeSubcategoryItems(activeHomeCategory),
    [activeHomeCategory]
  );

  const scrollToHomeSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    }
    return false;
  };

  const handleSelectHomeCategory = (id: string) => {
    const nextId = id as HomeSoftCategoryId;
    setActiveHomeCategory(nextId);
    const nextSubs = buildHomeSubcategoryItems(nextId);
    if (nextSubs.length > 0) {
      setActiveHomeSubcategory(nextSubs[0].id);
    }
  };

  const handleSelectHomeSubcategory = (subId: string) => {
    setActiveHomeSubcategory(subId);
    switch (subId) {
      case 'home-overview':
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'home-playmates':
        if (!scrollToHomeSection('section-playmates')) onOpenPlaymates?.();
        break;
      case 'home-parks':
        if (!scrollToHomeSection('section-play-parks')) onOpenParks?.();
        break;
      case 'home-planner':
        if (onOpenPlanner) onOpenPlanner();
        else onOpenPlaymates?.();
        break;
      case 'home-activities':
        if (!scrollToHomeSection('section-play-activities')) onOpenParks?.();
        break;
      case 'home-circles':
        if (!scrollToHomeSection('section-community')) onOpenGroups?.();
        break;
      case 'home-stories':
        if (!scrollToHomeSection('section-parent-growth-stories')) onOpenCommunity?.();
        break;
      case 'home-events':
        onOpenEvents?.();
        break;
      case 'home-shop':
        onOpenStore?.();
        break;
      case 'home-swap':
        onOpenSwapRent?.();
        break;
      case 'nav-events-all':
      case 'nav-events-popup':
      case 'nav-events-sports':
      case 'nav-events-classes':
      case 'nav-events-comps':
        onOpenEvents?.(subId === 'nav-events-all' ? undefined : subId);
        break;
      case 'nav-shop-all':
        onOpenStore?.();
        break;
      case 'nav-shop-clothing':
        onOpenStore?.('category:kids-clothing');
        break;
      case 'nav-shop-baby':
        onOpenStore?.('category:baby-care');
        break;
      case 'nav-shop-food':
        onOpenStore?.('category:kids-food');
        break;
      case 'nav-shop-stem':
        onOpenStore?.('category:montessori-stem');
        break;
      case 'nav-shop-books':
        onOpenStore?.('category:kids-books');
        break;
      case 'nav-shop-digital':
        onOpenStore?.('category:digital-kits');
        break;
      case 'nav-swap-all':
      case 'nav-swap-points':
      case 'nav-swap-rent':
      case 'nav-swap-buy':
        onOpenSwapRent?.();
        break;
      default:
        break;
    }
  };

  const handleHomeBannerCta = (item: SoftCategoryItem) => {
    switch (item.id as HomeSoftCategoryId) {
      case 'all':
      case 'playtime':
        if (!scrollToHomeSection('section-playmates')) onOpenPlaymates?.();
        break;
      case 'events':
        onOpenEvents?.();
        break;
      case 'shop':
        onOpenStore?.();
        break;
      case 'swap_rent':
        onOpenSwapRent?.();
        break;
      default:
        if (!scrollToHomeSection('section-playmates')) onOpenPlaymates?.();
        break;
    }
  };

  // ----------------------------------------------------
  // 6. Discounted Products for Compact Deals Tab
  // ----------------------------------------------------
  const discountedProducts = useMemo(() => {
    return visibleProducts
      .filter((p) => {
        const discount =
          p.discountPercentage ||
          (p.regularPrice > p.price
            ? Math.round(((p.regularPrice - p.price) / p.regularPrice) * 100)
            : 0);
        return discount >= 10;
      })
      .slice(0, 8);
  }, [visibleProducts]);

  // ----------------------------------------------------
  // 9. Unified Search Results Calculation
  // ----------------------------------------------------
  const searchResults = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];

    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      type: 'product' | 'playmate' | 'event' | 'class';
      badge: string;
      image?: string;
      action: () => void;
    }> = [];

    // Search Products
    if (searchCategory === 'all' || searchCategory === 'products') {
      for (const p of visibleProducts) {
        if (p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.tags.some(t => t.toLowerCase().includes(q))) {
          list.push({
            id: p.id,
            title: p.name,
            subtitle: `₹${p.price} • ${p.category} (${p.brand || 'Vernunt'})`,
            type: 'product',
            badge: 'Product',
            image: p.featuredImage,
            action: () => {
              setIsSearchOpen(false);
              onOpenStore && onOpenStore(p.id);
            }
          });
          if (list.length >= 25) break;
        }
      }
    }

    // Search Events & Classes
    if (searchCategory === 'all' || searchCategory === 'events' || searchCategory === 'classes' || searchCategory === 'activities') {
      for (const e of events) {
        if (e.title.toLowerCase().includes(q) || e.location.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)) {
          list.push({
            id: e.id,
            title: e.title,
            subtitle: `${e.date} • ${e.location} • ${e.ticketPrice === 0 ? 'Free' : `₹${e.ticketPrice}`}`,
            type: e.category === 'Class' ? 'class' : 'event',
            badge: e.category,
            image: e.photoUrl,
            action: () => {
              setIsSearchOpen(false);
              onOpenEvents && onOpenEvents(e.id);
            }
          });
          if (list.length >= 25) break;
        }
      }
    }

    // Search Playmates (Privacy-safe display)
    if (searchCategory === 'all' || searchCategory === 'playmates') {
      for (const p of playmates) {
        const loc = typeof p.location === 'string' ? p.location : (p.location?.address || p.area || p.city || 'Bengaluru');
        if (p.childName.toLowerCase().includes(q) || loc.toLowerCase().includes(q) || p.interests?.some(i => i.toLowerCase().includes(q))) {
          const isVerified = userProfile?.verificationStatus === 'VERIFIED';
          list.push({
            id: p.id,
            title: `${p.childName} (${p.childAge} yrs)`,
            subtitle: isVerified ? `Parent: ${p.parentName} • ${loc}` : `Verified Parent Network • ${p.area || 'Neighborhood'}`,
            type: 'playmate',
            badge: 'Playmate',
            image: isVerified ? p.photoUrl : undefined,
            action: () => {
              setIsSearchOpen(false);
              if (onSelectPlaymate) onSelectPlaymate(p);
              else onOpenPlaymates && onOpenPlaymates(p.id);
            }
          });
          if (list.length >= 25) break;
        }
      }
    }

    return list;
  }, [searchQuery, searchCategory, allProducts, events, playmates, userProfile, onOpenStore, onOpenEvents, onSelectPlaymate, onOpenPlaymates]);

  // Handle Search Submission
  const handleExecuteSearch = (term: string) => {
    setSearchQuery(term);
    if (!recentSearches.includes(term)) {
      const updated = [term, ...recentSearches.slice(0, 7)];
      setRecentSearches(updated);
      try {
        localStorage.setItem('vernunt_recent_searches_v1', JSON.stringify(updated));
      } catch (e) {
        console.debug('Recent search save error:', e);
      }
    }
  };

  // Keyboard shortcut for Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      } else if (e.key === 'Escape' && isSearchOpen) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen]);

  const isVerifiedUser = userProfile?.verificationStatus === 'VERIFIED';

  return (
    <div id="vernunt-homepage" className="w-full bg-[#FAF8F5] text-slate-900 font-sans pb-2 selection:bg-rose-100 selection:text-rose-900">
      
      {/* Toast Notification Container */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-2xl shadow-xl backdrop-blur-md flex items-center gap-2 animate-fade-in border border-slate-700/60">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. TOP NAVIGATION AND SEARCH (COMPACT, RESPONSIVE HEADER)    */}
      {/* ============================================================ */}
      {!hideHeader && (
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs">
        <div className="w-full px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          
          {/* Logo on Left */}
          <div 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2 cursor-pointer shrink-0 select-none group"
            title="Vernunt - Play Time Connect"
          >
            <VernuntLogo size="sm" showText={false} animated={true} />
            <div className="flex flex-col">
              <span className="text-lg sm:text-xl font-black tracking-tight leading-none text-slate-900 font-serif">
                <span className="text-rose-600">vern</span>
                <span className="text-amber-500">unt</span>
              </span>
              <span className="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">
                Play Time Connect
              </span>
            </div>
          </div>

          {/* Prominent Search Bar (Click opens unified search overlay) */}
          <div className="flex-1 max-w-xl mx-2 hidden sm:block">
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="w-full h-10 px-3.5 bg-slate-100/90 hover:bg-slate-100 border border-slate-200/90 rounded-2xl text-left flex items-center justify-between text-xs sm:text-sm text-slate-500 transition shadow-2xs group cursor-pointer"
            >
              <div className="flex items-center gap-2 truncate">
                <Search className="w-4 h-4 text-slate-400 group-hover:text-rose-500 transition" />
                <span className="truncate">Search products, playmates, events, classes...</span>
              </div>
              <kbd className="hidden md:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-mono font-medium text-slate-400 bg-white border border-slate-200 rounded-md shadow-2xs">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Header Cluster: Location, Mobile Search Icon, Notifications, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            
            {/* Mobile Search Icon Trigger */}
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="sm:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Open Search"
            >
              <Search className="w-5 h-5 text-slate-700" />
            </button>

            {/* Location / Pincode Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowLocationPicker(!showLocationPicker)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-rose-50/80 hover:bg-rose-100/80 border border-rose-200/70 rounded-xl text-xs font-bold text-rose-900 transition cursor-pointer"
                title="Change location or pincode"
              >
                <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span className="max-w-[85px] sm:max-w-[120px] truncate">{selectedLocality.name}</span>
                <ChevronDown className="w-3 h-3 text-rose-500 shrink-0" />
              </button>

              {/* Location Dropdown Modal */}
              {showLocationPicker && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 animate-fade-in text-left">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="text-xs font-black uppercase text-slate-500 tracking-wider">Select Neighborhood</span>
                    <button 
                      onClick={() => setShowLocationPicker(false)}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 1-Tap GPS Auto-Detection Button */}
                  <button
                    type="button"
                    disabled={isLocalityDetecting}
                    onClick={async () => {
                      setIsLocalityDetecting(true);
                      const captured = await autoDetectUserLocality();
                      setIsLocalityDetecting(false);
                      if (captured) {
                        setSelectedLocality(captured);
                        setShowLocationPicker(false);
                        showToast(`📍 Auto-captured: ${captured.name} (${captured.pincode})`);
                      }
                    }}
                    className="w-full mb-2.5 p-2 bg-gradient-to-r from-rose-50 to-amber-50 hover:from-rose-100 hover:to-amber-100 border border-rose-200 rounded-xl flex items-center justify-between text-xs font-bold text-rose-950 transition cursor-pointer shadow-2xs active:scale-98"
                  >
                    <div className="flex items-center gap-2">
                      <Navigation className={`w-3.5 h-3.5 text-rose-600 ${isLocalityDetecting ? 'animate-spin' : ''}`} />
                      <span>{isLocalityDetecting ? 'Detecting GPS...' : '📍 Auto-Detect My Location (GPS)'}</span>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 bg-white px-2 py-0.5 rounded-md border border-rose-200">
                      GPS
                    </span>
                  </button>

                  <div className="space-y-1 max-h-48 overflow-y-auto no-scrollbar">
                    {POPULAR_LOCALITIES.map((loc) => (
                      <button
                        key={loc.pincode}
                        type="button"
                        onClick={() => {
                          setSelectedLocality(loc);
                          try {
                            localStorage.setItem('vernunt_user_locality', JSON.stringify(loc));
                          } catch (e) {
                            console.debug('Locality save error:', e);
                          }
                          setShowLocationPicker(false);
                          showToast(`📍 Location updated to ${loc.name} (${loc.pincode})`);
                        }}
                        className={`w-full px-2.5 py-1.5 text-xs text-left rounded-xl font-medium flex items-center justify-between transition cursor-pointer ${
                          selectedLocality.pincode === loc.pincode ? 'bg-rose-50 text-rose-900 font-bold' : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{loc.name}, {loc.city}</span>
                        <span className="text-[11px] text-slate-400 font-mono">{loc.pincode}</span>
                      </button>
                    ))}
                  </div>

                  {/* Custom Pincode Input */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Enter your Pincode:</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="e.g. 560001"
                        value={customPincodeInput}
                        onChange={(e) => setCustomPincodeInput(e.target.value.replace(/\D/g, ''))}
                        className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:border-rose-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (customPincodeInput.length === 6) {
                            const newLoc = { name: `Pincode ${customPincodeInput}`, pincode: customPincodeInput, city: 'Bengaluru' };
                            setSelectedLocality(newLoc);
                            try {
                              localStorage.setItem('vernunt_user_locality', JSON.stringify(newLoc));
                            } catch (e) {
                              console.debug('Locality custom save error:', e);
                            }
                            setShowLocationPicker(false);
                            showToast(`📍 Pincode set to ${customPincodeInput}`);
                          }
                        }}
                        disabled={customPincodeInput.length !== 6}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notifications Icon (with unread indicator when genuine count > 0) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => onOpenContactUs && onOpenContactUs()}
                className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition relative cursor-pointer"
                title="Notifications"
                aria-label="View notifications"
              >
                <Bell className="w-5 h-5 text-slate-700" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>
            </div>

            {/* Profile / Avatar Menu or Sign In */}
            {userProfile ? (
              <button
                type="button"
                onClick={() => onOpenAuthModal ? onOpenAuthModal() : onStartSignUp('Parent')}
                className="flex items-center gap-1.5 p-1 sm:px-2.5 sm:py-1.5 bg-slate-100 hover:bg-slate-200/80 rounded-2xl transition cursor-pointer"
                title={`Logged in as ${userProfile.parentName}`}
              >
                {userProfile.photoUrl ? (
                  <img src={userProfile.photoUrl} alt={userProfile.parentName} className="w-7 h-7 rounded-full object-cover border border-white" />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center font-bold text-xs">
                    {userProfile.parentName?.charAt(0) || 'P'}
                  </div>
                )}
                <span className="hidden md:inline text-xs font-bold text-slate-800 max-w-[90px] truncate">
                  {userProfile.parentName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuthModal ? onOpenAuthModal() : onStartSignUp('Parent')}
                className="px-3 sm:px-4 py-1.5 sm:py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold rounded-2xl transition shadow-xs active:scale-95 cursor-pointer"
              >
                Sign In
              </button>
            )}

          </div>
        </div>
      </header>
      )}

      {/* ============================================================ */}
      {/* UNIFIED SEARCH MODAL / OVERLAY                                */}
      {/* ============================================================ */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center p-3 sm:p-6 overflow-y-auto animate-fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 my-8 text-left animate-slide-up">
            
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <Search className="w-5 h-5 text-rose-500 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search products, child playmates, events, classes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-transparent text-sm sm:text-base font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="p-1 text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="px-2.5 py-1 text-xs font-bold text-slate-500 hover:text-slate-800 bg-slate-100 rounded-lg cursor-pointer"
              >
                Esc
              </button>
            </div>

            {/* Category Suggestion Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs font-bold">
              {[
                { id: 'all', label: 'All Categories' },
                { id: 'products', label: 'Kids Products' },
                { id: 'playmates', label: 'Play Partners' },
                { id: 'events', label: 'Events' },
                { id: 'classes', label: 'Classes' },
                { id: 'activities', label: 'Activities' },
              ].map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setSearchCategory(cat.id as any)}
                  className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition cursor-pointer ${
                    searchCategory === cat.id 
                      ? 'bg-rose-600 text-white shadow-2xs font-black' 
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Recent Searches Pills when query is empty */}
            {!searchQuery && (
              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Recent Searches</span>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term, i) => (
                    <button
                      key={i}
                      onClick={() => handleExecuteSearch(term)}
                      className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-xs font-medium text-slate-700 transition cursor-pointer flex items-center gap-1.5"
                    >
                      <span>🔍</span>
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Real Search Results List */}
            {searchQuery && (
              <div className="space-y-1.5 max-h-80 overflow-y-auto no-scrollbar divide-y divide-slate-100">
                {searchResults.length > 0 ? (
                  searchResults.map((item) => (
                    <button
                      key={`${item.type}-${item.id}`}
                      type="button"
                      onClick={item.action}
                      className="w-full p-2.5 rounded-2xl hover:bg-rose-50/60 transition text-left flex items-center justify-between gap-3 group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden border border-slate-200">
                          {item.image ? (
                            <img src={item.image} alt={item.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-base">
                              {item.type === 'product' ? '🧸' : item.type === 'playmate' ? '👶' : '🎈'}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm text-slate-900 truncate group-hover:text-rose-600 transition">
                              {item.title}
                            </span>
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 uppercase">
                              {item.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-rose-500 group-hover:translate-x-0.5 transition shrink-0" />
                    </button>
                  ))
                ) : (
                  <div className="py-8 text-center space-y-1">
                    <p className="text-sm font-bold text-slate-700">No matching results found for "{searchQuery}"</p>
                    <p className="text-xs text-slate-500">Try searching for "Montessori", "Clothing", "Gita", or "Bangalore".</p>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. UNIFIED SOFT-TINTED TWO-ROW NAVIGATION HEADER (HOME)      */}
      {/*    Matches Events, Shop & Swap/Rent folder tabs + icon strip */}
      {/* ============================================================ */}
      <div id="home-subcategory-tabs-container" className="w-full">
        <SoftCategoryNavHeader
          topBar={
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Crisp White Pill Search Trigger (opens unified Cmd+K search) */}
              <button
                id="home-search-pill-trigger"
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="flex-1 min-w-0 flex items-center justify-between gap-2 pl-3.5 pr-3 py-2.5 bg-white border border-black/10 hover:border-slate-300 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] text-xs sm:text-sm text-slate-400 hover:text-slate-600 transition cursor-pointer text-left"
              >
                <span className="flex items-center gap-2 truncate">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">Search playmates, events, toys, swap...</span>
                </span>
                <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-slate-50 border border-slate-200 rounded-md shrink-0">
                  ⌘K
                </kbd>
              </button>

              {/* Compact Primary Action Pills */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsCartOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/95 hover:bg-white text-slate-800 rounded-full text-xs font-bold border border-black/10 shadow-2xs transition cursor-pointer whitespace-nowrap"
                    title="Open Shopping Cart"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-rose-600" />
                    <span className="tabular-nums">{cart.reduce((sum, i) => sum + (i.quantity || 1), 0)}</span>
                  </button>
                )}

                <button
                  id="btn-home-find-playmates"
                  type="button"
                  onClick={() => onOpenPlaymates?.()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-full text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap"
                  title="Find verified playmates near your neighborhood"
                >
                  <Users className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>Playmates</span>
                </button>
              </div>
            </div>
          }
          categories={homeSoftCategories}
          selectedId={activeHomeCategory}
          onSelect={handleSelectHomeCategory}
          subcategories={homeSubcategories}
          selectedSubcategoryId={activeHomeSubcategory}
          onSelectSubcategory={handleSelectHomeSubcategory}
          subcategoryAriaLabel="Home quick sections"
          showBanner={true}
          isAdmin={isHomeAdmin}
          onAdminEditBanner={(item) => setEditingHomeCoverItem(item)}
          onBannerCtaClick={handleHomeBannerCta}
        />
      </div>

      {/* Main Content Feed Container */}
      <main className="w-full px-3 sm:px-6 lg:px-8 pt-2 sm:pt-4 space-y-8 sm:space-y-12">

        <PlaytimeHomeSections
          userProfile={userProfile}
          isVerifiedUser={isVerifiedUser}
          selectedLocality={selectedLocality}
          nearestPlaymates={nearestPlaymates}
          playtimeGroups={LOCAL_PLAYTIME_GROUPS}
          events={events}
          topSellingProducts={topSellingProducts}
          newProductsList={newProductsList}
          discountedProducts={discountedProducts}
          groupedSwapRentProducts={groupedSwapRentProducts}
          isLoadingSwapRent={isLoadingSwapRent}
          wishlist={wishlist}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
          onOpenPlaymates={onOpenPlaymates}
          onSelectPlaymate={onSelectPlaymate}
          onOpenParks={onOpenParks}
          onOpenGroups={onOpenGroups}
          onOpenCommunity={onOpenCommunity}
          onOpenEvents={onOpenEvents}
          onOpenStore={onOpenStore}
          onOpenSwapRent={onOpenSwapRent}
          onOpenAuthModal={onOpenAuthModal}
          onStartSignUp={onStartSignUp}
          onShowToast={showToast}
          hideQuickActions={true}
        />

        {/* ============================================================ */}
        {/* 10. ABOUT VERNUNT — APP PURPOSE                              */}
        {/* ============================================================ */}
        <section
          id="section-about-vernunt-purpose"
          aria-labelledby="vernunt-app-purpose-heading"
          className="pt-4 pb-6"
        >
          <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-5 sm:p-8 space-y-6">
            {/* Header & Plain-English Purpose Statement */}
            <div className="space-y-2.5 max-w-4xl">
              <p className="text-[11px] font-black uppercase tracking-[0.14em] text-rose-600">
                About Vernunt &bull; Application Purpose
              </p>
              <h2
                id="vernunt-app-purpose-heading"
                className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight"
              >
                What Vernunt Does for Parents &amp; Families
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                <strong className="text-slate-900">Vernunt</strong> (<span className="font-semibold text-slate-800">app.vernunt.com</span>), operated by <strong className="text-slate-900">Vernunt Ventures LLP</strong>, is a neighborhood parenting and early childhood community web application designed to help verified families in Bengaluru reduce children&apos;s screen time, connect safely for real-world peer play, and circulate pre-owned kids&apos; essentials within their local community.
              </p>
            </div>

            {/* 4 Core Capabilities */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-rose-600">
                  <Users className="w-4 h-4 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">Verified Playmates &amp; Parks</h3>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  Connect with age-matched neighborhood playmates, explore verified local parks, and coordinate safe parent-supervised outdoor playdates.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-600">
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">Toys Swap, Rent &amp; Resale</h3>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  Swap, rent monthly, or buy and sell pre-owned toys, books, strollers, and kids&apos; gear with neighborhood families at zero listing charges.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-indigo-600">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">Events, Classes &amp; Groups</h3>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  Discover and book local children&apos;s workshops, weekend camps, hobby classes, and moderated neighborhood parent community groups.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-600">
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">Kids Store &amp; Parenting Guides</h3>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  Shop curated non-toxic kids&apos; essentials, storybooks, STEM activity kits, and read community parenting &amp; early learning guides.
                </p>
              </div>
            </div>

            {/* Direct Legal Links */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <a
                href="https://app.vernunt.com/legal/privacy"
                onClick={(e) => {
                  if (onOpenPrivacy) {
                    e.preventDefault();
                    onOpenPrivacy();
                  }
                }}
                className="font-bold text-slate-800 hover:text-rose-600 underline underline-offset-2 transition"
              >
                Privacy Policy
              </a>
              <a
                href="https://app.vernunt.com/legal/terms"
                onClick={(e) => {
                  if (onOpenTerms) {
                    e.preventDefault();
                    onOpenTerms();
                  }
                }}
                className="font-bold text-slate-800 hover:text-rose-600 underline underline-offset-2 transition"
              >
                Terms of Service
              </a>
            </div>
          </div>
        </section>

      </main>

      {/* ============================================================ */}
      {/* 11. BOTTOM NAVIGATION FOR MOBILE (standalone mode only;      */}
      {/*     shown only after scrolling past the top navigation)      */}
      {/* ============================================================ */}
      {!hideHeader && (
      <nav
        aria-label="Mobile Bottom Navigation"
        aria-hidden={!showStandaloneFooterNav}
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg px-2 py-1 flex items-center justify-around transition-all duration-300 ease-out ${
          showStandaloneFooterNav
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex flex-col items-center justify-center py-1 px-3 text-rose-600 font-bold min-h-[44px] cursor-pointer"
        >
          <span className="text-lg">🏠</span>
          <span className="text-[10px] mt-0.5 font-black text-rose-600">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenStore && onOpenStore()}
          className="flex flex-col items-center justify-center py-1 px-3 text-slate-600 hover:text-slate-900 font-bold min-h-[44px] cursor-pointer"
        >
          <span className="text-lg">🛍️</span>
          <span className="text-[10px] mt-0.5">Explore</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenPlaymates && onOpenPlaymates()}
          className="flex flex-col items-center justify-center py-1 px-2 text-slate-600 hover:text-slate-900 font-bold min-h-[44px] cursor-pointer"
        >
          <span className="text-lg">👶</span>
          <span className="text-[10px] mt-0.5">Playtime</span>
        </button>

        {onOpenCreches && (
          <button
            type="button"
            onClick={() => onOpenCreches()}
            className="flex flex-col items-center justify-center py-1 px-2 text-slate-600 hover:text-slate-900 font-bold min-h-[44px] cursor-pointer"
          >
            <span className="text-lg">🏫</span>
            <span className="text-[10px] mt-0.5">Crèches</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenEvents && onOpenEvents()}
          className="flex flex-col items-center justify-center py-1 px-2 text-slate-600 hover:text-slate-900 font-bold min-h-[44px] cursor-pointer"
        >
          <span className="text-lg">🎪</span>
          <span className="text-[10px] mt-0.5">Events</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenAuthModal ? onOpenAuthModal() : onStartSignUp('Parent')}
          className="flex flex-col items-center justify-center py-1 px-2 text-slate-600 hover:text-slate-900 font-bold min-h-[44px] cursor-pointer"
        >
          <span className="text-lg">{userProfile ? '👤' : '🔑'}</span>
          <span className="text-[10px] mt-0.5">{userProfile ? 'Profile' : 'Sign In'}</span>
        </button>
      </nav>
      )}

      {/* Shopping Cart Slide-Over Drawer */}
      <CartSlideOverDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          if (onOpenStore) {
            onOpenStore('checkout');
          }
        }}
        appliedCoupon={appliedCoupon}
        onApplyCoupon={handleApplyCoupon}
        couponMessage={couponMessage}
      />

      {/* Admin-only Home Category Cover Image Editor */}
      {isHomeAdmin && editingHomeCoverItem && (
        <CategoryCoverLinkModal
          scope="home"
          categoryId={editingHomeCoverItem.id}
          categoryName={editingHomeCoverItem.label}
          defaultBannerImage={editingHomeCoverItem.bannerImage}
          defaultTitle={editingHomeCoverItem.fullName}
          defaultDescription={editingHomeCoverItem.description}
          defaultCtaLabel={editingHomeCoverItem.ctaLabel || 'Explore now'}
          themeBg={editingHomeCoverItem.themeBg}
          themeAccent={editingHomeCoverItem.themeAccent}
          ctaBg={editingHomeCoverItem.ctaBg}
          ctaText={editingHomeCoverItem.ctaText}
          bannerPosition={editingHomeCoverItem.bannerPosition}
          isStudioSplitBanner={editingHomeCoverItem.isStudioSplitBanner}
          currentConfig={homeCoverConfigs[editingHomeCoverItem.id] || null}
          products={[]}
          onSave={async (payload) => {
            const res = await saveCategoryCover('home', editingHomeCoverItem.id, payload);
            if (res.success && res.cover) {
              setHomeCoverConfigs((prev) => ({
                ...prev,
                [editingHomeCoverItem.id]: res.cover!,
              }));
            }
            return { success: res.success, error: res.error };
          }}
          onReset={async () => {
            const res = await resetCategoryCover('home', editingHomeCoverItem.id);
            if (res.success) {
              setHomeCoverConfigs((prev) => {
                const next = { ...prev };
                delete next[editingHomeCoverItem.id];
                return next;
              });
            }
            return res;
          }}
          onClose={() => setEditingHomeCoverItem(null)}
        />
      )}

    </div>
  );
}
