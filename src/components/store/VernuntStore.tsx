import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ShoppingBag, Search, Filter, Star, Heart, Check, ShieldCheck,
  Truck, ArrowRight, X, Plus, Minus, Trash2, Tag, Sparkles, AlertCircle,
  Package, ChevronRight, CheckCircle2, RotateCcw, MapPin, Eye,
  CreditCard, Smartphone, DollarSign, Clock, HelpCircle, MessageCircle,
  ChevronDown, ThumbsUp, Send, FileText, ArrowLeft, ExternalLink, Box,
  Store, Building, CheckSquare, MessageSquare, AlertTriangle, Users, Award,
  Lock, Barcode, Printer, Zap, RefreshCw, Mail, Scale, Radio, Camera
} from 'lucide-react';
import {
  StoreProduct, CartItem, CartItemServiceBooking, CustomerAddress, PaymentMethod,
  StoreOrder, StoreCoupon, ProductReview, StoreSettings, DEFAULT_STORE_SETTINGS,
  StoreCategory, DimensionalShippingRules, RevealedVendorContact
} from '../../types/store.ts';
import { VendorProfile } from '../../types/vendor.ts';
import {
  INITIAL_STORE_PRODUCTS, STORE_CATEGORIES, STORE_COUPONS,
  INITIAL_MOCK_ORDERS, getStoredProducts, saveStoredProducts,
  getStoredOrders, saveStoredOrders, getStoredCategories,
  getStoredRecentlyViewedIds, saveStoredRecentlyViewedIds,
  STORAGE_KEY_RECENTLY_VIEWED, MAX_RECENTLY_VIEWED
} from '../../data/storeProducts.ts';
import {
  getStoredVendors, saveStoredVendors,
  getStoredStoreSettings
} from '../../data/storeVendors.ts';
import { 
  checkProductDeliverability, validateCartForDelivery, cleanPincode, 
  DeliverabilityCheckResult, CartDeliverabilityResult,
  calculateCartDimensionalShipping, CartShippingCalculation,
  getStoredShippingRules, saveStoredShippingRules
} from '../../utils/pincodeChecker.ts';
import { AdminShippingRulesModal } from './AdminShippingRulesModal.tsx';
import { AdminProductDimensionModal } from './AdminProductDimensionModal.tsx';
import { StoreInvoiceModal } from './StoreInvoiceModal.tsx';
import { VendorStorePage } from '../vendor/VendorStorePage.tsx';
const VendorDashboard = React.lazy(() => import('../vendor/VendorDashboard.tsx').then(m => ({ default: m.VendorDashboard })));
import { VendorInquiryModal } from '../vendor/VendorInquiryModal.tsx';
import { ShiprocketTrackerModal } from './ShiprocketTrackerModal.tsx';
import { ShiprocketClient } from '../../services/shiprocketClient.ts';
import { ShiprocketServiceabilityResult, ShiprocketCourierService } from '../../types/shiprocket.ts';
import { ChildProfile } from '../../types.ts';
import { logProductSearch } from '../../data/productSearchAnalytics.ts';
import { AdminProductSearchesDesk } from '../admin/AdminProductSearchesDesk.tsx';
import { getOptimizedImageUrl, preloadOptimizedImage } from '../../utils/imageOptimizer.ts';
import { CommerceApiClient } from '../../services/commerceApiClient.ts';
import { getStoredWallet, debitFromWallet } from '../../utils/walletStorage.ts';
import { generateProductJsonLd } from '../../utils/googleMerchantFeed.ts';
const GoogleSearchConsoleAndMerchantModal = React.lazy(() => import('../seo/GoogleSearchConsoleAndMerchantModal.tsx').then(m => ({ default: m.GoogleSearchConsoleAndMerchantModal })));
import { PageCustomBlocksSection } from '../admin/visual/PageCustomBlocksSection.tsx';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import { ProductCarouselSection } from './ProductCarouselSection.tsx';
import { FloatingBasketBar } from './FloatingBasketBar.tsx';
import { AdminShowcaseManagerModal } from './AdminShowcaseManagerModal.tsx';
import { CastingBookingPanel, type CastingBookingSelection } from './CastingBookingPanel.tsx';
import { AdminProductVendorAssignModal } from './AdminProductVendorAssignModal.tsx';
import {
  CASTING_PACKAGES,
  CASTING_WEEKEND_TIME_SLOTS,
  CASTING_FRAME_SIZE_POST_PAYMENT_NOTE,
  KIDS_3D_CASTING_PRODUCT_ID,
  calculateCastingDistanceAndTravelFee,
  calculateCastingSplitAmounts,
  calculateSelectedAddOnsTotal,
  formatBookingDateLabel,
  getNextAvailableWeekendIso,
  isBangaloreOrRuralLocation,
} from '../../utils/castingServiceUtils.ts';
import {
  FREE_ENGLISH_ALPHABET_BOOK_ID,
  DIRECT_GPAY_PHONE_DISPLAY,
  getAlphabetBookLocationPricing,
  type LocationContextLike,
} from '../../utils/alphabetBookPricing.ts';
import { ProductShareControl } from '../common/ProductShareControl.tsx';
import {
  semanticRankProducts,
  fetchAiSemanticSearch,
  fetchAiVisualSearch,
  getLifecycleProductRecommendations,
  getComplementaryCartRecommendations,
  evaluateDynamicParentOffer,
  trackParentAccountAction,
  VisualSearchResult
} from '../../utils/marketplaceAiEngine.ts';
import {
  sendProductPurchaseEmail,
  sendProductPaymentReceiptEmail,
  sendProductShippedEmail,
  sendProductOutForDeliveryEmail,
  sendProductDeliveredEmail,
  sendProductCancelledEmail,
  dispatchEmailNotification
} from '../../utils/firebaseEmailAuth.ts';
import OtpVerificationFallbackCard from '../auth/OtpVerificationFallbackCard.tsx';
import { triggerGoogleSignIn } from '../../utils/firebase.ts';
import { openRazorpayCheckout } from '../../utils/razorpayCheckout.ts';
import { recordParentMlFeedback } from '../../utils/parentMlEngine.ts';
import {
  validateCouponOnServer,
  redeemCouponOnServer,
  getPendingDeepLinkCoupon,
} from '../../utils/couponRewardsApi.ts';
import {
  loadRealProductsFromFirestore,
  mergeProductsWithFirestore,
  saveRealProductToFirestore,
} from '../../utils/firebaseMarketplaceSync.ts';
import { authFetch } from '../../utils/adminAuthHeaders.ts';
import { getRichMetaForPathOrTab, updatePageMetadata } from '../../utils/richLinkMeta.ts';

interface VernuntStoreProps {
  userProfile: ChildProfile | null;
  selectedLocality?: { name: string; pincode: string; city: string; lat?: number; lng?: number };
  onNavigateToTab?: (tab: string) => void;
  onContactSupport?: () => void;
  onOpenGoogleMerchantModal?: () => void;
  initialAction?: string;
  onClearInitialAction?: () => void;
  onRequireAuth?: () => void;
}

const STORAGE_KEY_CART = 'vernunt_store_cart_v1';
const STORAGE_KEY_ORDERS = 'vernunt_store_orders_v1';
const STORAGE_KEY_WISHLIST = 'vernunt_store_wishlist_v1';

export const VernuntStore: React.FC<VernuntStoreProps> = ({
  userProfile,
  selectedLocality,
  onNavigateToTab,
  onContactSupport,
  onOpenGoogleMerchantModal,
  initialAction,
  onClearInitialAction,
  onRequireAuth
}) => {
  // Google Merchant Center & Search Console Modal state
  const [showLocalMerchantModal, setShowLocalMerchantModal] = useState<boolean>(false);
  const handleOpenMerchantHub = () => {
    if (onOpenGoogleMerchantModal) {
      onOpenGoogleMerchantModal();
    } else {
      setShowLocalMerchantModal(true);
    }
  };

  // Master Vernunt Store Settings
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(getStoredStoreSettings);

  // Vernunt Vendors state
  const [vendors, setVendors] = useState<VendorProfile[]>(getStoredVendors);
  const [selectedVendor, setSelectedVendor] = useState<VendorProfile | null>(null);
  const [inquiryVendor, setInquiryVendor] = useState<VendorProfile | null>(null);

  // Categories state (dynamic from admin or defaults)
  const [categories, setCategories] = useState<StoreCategory[]>(getStoredCategories);

  // Products state (can be modified by admin or reviews)
  const [products, setProducts] = useState<StoreProduct[]>(getStoredProducts);
  
  // Cart state
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CART);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Orders state
  const [orders, setOrders] = useState<StoreOrder[]>(getStoredOrders);

  // Wishlist state (product IDs)
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_WISHLIST);
      return saved ? JSON.parse(saved) : ['prod-stem-01'];
    } catch {
      return ['prod-stem-01'];
    }
  });

  // Recently Viewed state (persisted in localStorage and synchronized across refreshes)
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(getStoredRecentlyViewedIds);

  // Persist Recently Viewed IDs to localStorage whenever state changes
  useEffect(() => {
    saveStoredRecentlyViewedIds(recentlyViewedIds);
  }, [recentlyViewedIds]);

  // Listen to cross-module updates (from Admin Desk or Vendor Dashboard)
  useEffect(() => {
    const handleProductsUpdated = (e: any) => {
      if (e.detail) setProducts(e.detail);
      else setProducts(getStoredProducts());
    };
    const handleOrdersUpdated = (e: any) => {
      if (e.detail) setOrders(e.detail);
      else setOrders(getStoredOrders());
    };
    const handleSettingsUpdated = (e: any) => {
      if (e.detail) setStoreSettings(e.detail);
      else setStoreSettings(getStoredStoreSettings());
    };
    const handleVendorsUpdated = (e: any) => {
      if (e.detail) setVendors(e.detail);
      else setVendors(getStoredVendors());
    };
    const handleCategoriesUpdated = (e: any) => {
      if (e.detail) setCategories(e.detail);
      else setCategories(getStoredCategories());
    };
    const handleRecentlyViewedUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setRecentlyViewedIds(prev => (JSON.stringify(prev) === JSON.stringify(e.detail) ? prev : e.detail));
      } else {
        setRecentlyViewedIds(getStoredRecentlyViewedIds());
      }
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_RECENTLY_VIEWED) {
        setRecentlyViewedIds(getStoredRecentlyViewedIds());
      }
    };

    window.addEventListener('vernunt_products_updated', handleProductsUpdated);
    window.addEventListener('vernunt_orders_updated', handleOrdersUpdated);
    window.addEventListener('vernunt_store_settings_updated', handleSettingsUpdated);
    window.addEventListener('vernunt_vendors_updated', handleVendorsUpdated);
    window.addEventListener('vernunt_categories_updated', handleCategoriesUpdated);
    window.addEventListener('vernunt_recently_viewed_updated', handleRecentlyViewedUpdated);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('vernunt_products_updated', handleProductsUpdated);
      window.removeEventListener('vernunt_orders_updated', handleOrdersUpdated);
      window.removeEventListener('vernunt_store_settings_updated', handleSettingsUpdated);
      window.removeEventListener('vernunt_vendors_updated', handleVendorsUpdated);
      window.removeEventListener('vernunt_categories_updated', handleCategoriesUpdated);
      window.removeEventListener('vernunt_recently_viewed_updated', handleRecentlyViewedUpdated);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Hydrate real vendor & admin products from Firebase Firestore + Marketplace API
  useEffect(() => {
    let mounted = true;
    const syncLiveCatalog = async () => {
      try {
        const [fsProds, apiRes] = await Promise.all([
          loadRealProductsFromFirestore().catch(() => []),
          fetch('/api/marketplace/products').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        const apiProds: StoreProduct[] = apiRes?.success && Array.isArray(apiRes.products) ? apiRes.products : [];
        if (!mounted || (fsProds.length === 0 && apiProds.length === 0)) return;

        setProducts((prev) => {
          const merged = mergeProductsWithFirestore(prev, apiProds, fsProds, { includeDrafts: false });
          saveStoredProducts(merged);
          return merged;
        });
      } catch {
        // non-blocking
      }
    };
    syncLiveCatalog();
    return () => {
      mounted = false;
    };
  }, []);

  // Save cart, orders, wishlist to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_CART, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_ORDERS, JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_WISHLIST, JSON.stringify(wishlist));
  }, [wishlist]);

  // Active view: 'shop' | 'orders' | 'wishlist' | 'vendors' | 'vendor_store' | 'vendor_dashboard'
  const [activeView, setActiveView] = useState<'shop' | 'orders' | 'wishlist' | 'vendors' | 'vendor_store' | 'vendor_dashboard'>('shop');

  // Filters and search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAdminSearchLogsModal, setShowAdminSearchLogsModal] = useState<boolean>(false);

  // AI Semantic Search & Multimodal Visual Search (strictly bound to registered adult parent account)
  const visualSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [isAiSearching, setIsAiSearching] = useState<boolean>(false);
  const [aiSemanticMatch, setAiSemanticMatch] = useState<{
    query: string;
    correctedQuery: string;
    interpretedIntent: string;
    matchedIds: string[];
    mode: string;
  } | null>(null);
  const [isVisualSearching, setIsVisualSearching] = useState<boolean>(false);
  const [visualSearchPreviewUrl, setVisualSearchPreviewUrl] = useState<string | null>(null);
  const [visualSearchResult, setVisualSearchResult] = useState<VisualSearchResult | null>(null);
  const [earlyEventDropUnlocked, setEarlyEventDropUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vernunt_vip_event_drop_unlocked') === 'true';
    } catch {
      return false;
    }
  });

  // Auto-log product search queries & invoke AI semantic intent expansion (parent account only)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      setAiSemanticMatch(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        logProductSearch(trimmed, 'store_catalog', userProfile);
        trackParentAccountAction(userProfile, { type: 'search', value: trimmed });
      } catch (err) {
        console.warn('Failed to log store product search:', err);
      }

      if (trimmed.length >= 3) {
        setIsAiSearching(true);
        const aiRes = await fetchAiSemanticSearch({
          query: trimmed,
          targetType: 'product',
          accountId: userProfile?.id,
          items: products.map(p => ({
            id: p.id,
            title: p.name,
            category: p.category,
            subcategory: p.subcategory,
            tags: p.tags,
            description: p.shortDescription || p.description.slice(0, 100),
            ageLabel: p.ageLabel
          }))
        });
        setIsAiSearching(false);
        if (aiRes && aiRes.success) {
          setAiSemanticMatch({
            query: trimmed,
            correctedQuery: aiRes.correctedQuery || trimmed,
            interpretedIntent: aiRes.interpretedIntent || '',
            matchedIds: Array.isArray(aiRes.matchedIds) ? aiRes.matchedIds : [],
            mode: aiRes.mode
          });
        }
      }
    }, 550);
    return () => clearTimeout(timer);
  }, [searchQuery, userProfile, products]);

  // Handle Parent Photo Upload for Visual Toy / Outfit Search
  const handleVisualSearchFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsVisualSearching(true);
    setActiveView('shop');

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          const maxDim = 960;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');
          ctx.drawImage(img, 0, 0, w, h);
          const compressedUrl = canvas.toDataURL('image/jpeg', 0.8);
          setVisualSearchPreviewUrl(compressedUrl);

          const result = await fetchAiVisualSearch({
            imageDataUrl: compressedUrl,
            filenameHint: file.name.replace(/\.[^.]+$/, ''),
            products,
            accountId: userProfile?.id
          });
          setVisualSearchResult(result);
          setSelectedCategory('all');
          setSelectedSubcategory('all');
          setStoreLayoutMode('grid');
          trackParentAccountAction(userProfile, {
            type: 'visual_search',
            value: result.detectedItem
          });
          showToast(`Visual Search matched ${result.matchedIds.length} products for "${result.detectedItem}"`);
        } catch (err: any) {
          showToast(err?.message || 'Visual search could not analyze this photo');
        } finally {
          setIsVisualSearching(false);
          if (e.target) e.target.value = '';
        }
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<string>('all');

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      const b = (p.brand || '').trim();
      if (b) set.add(b);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);
  const [sortBy, setSortBy] = useState<'featured' | 'bestselling' | 'price-low' | 'price-high' | 'rating'>('featured');
  const [filterOnlyInStock, setFilterOnlyInStock] = useState<boolean>(false);
  const [filterOnlyDeals, setFilterOnlyDeals] = useState<boolean>(false);
  const [filterOnlyFeatured, setFilterOnlyFeatured] = useState<boolean>(false);
  const [filterOnlyHighlighted, setFilterOnlyHighlighted] = useState<boolean>(false);
  const [filterCertifiedSafe, setFilterCertifiedSafe] = useState<boolean>(false);
  const [storeLayoutMode, setStoreLayoutMode] = useState<'showcase' | 'grid' | 'categories'>('showcase');
  const [categoryViewMode, setCategoryViewMode] = useState<'carousel' | 'grid'>('carousel');
  const [categoryCarouselSubcategories, setCategoryCarouselSubcategories] = useState<Record<string, string>>({});

  // Admin Showcase & Carousel Management State
  const isAdminUser = userProfile?.userRole === 'Admin' || userProfile?.userRole === 'Specialist' || (userProfile as any)?.isAdmin === true;
  const [adminEditMode, setAdminEditMode] = useState<boolean>(false);
  const isEffectiveAdmin = isAdminUser || adminEditMode;
  const [showAdminShowcaseModal, setShowAdminShowcaseModal] = useState<boolean>(false);

  // Admin Dynamic Shipping Rules & Product Dimensions Modal State
  const [showShippingRulesModal, setShowShippingRulesModal] = useState<boolean>(false);
  const [editingDimensionProduct, setEditingDimensionProduct] = useState<StoreProduct | null>(null);

  const handleSaveProductDimensions = (updatedProduct: StoreProduct) => {
    const stampedProduct = { ...updatedProduct, updatedAt: new Date().toISOString() } as StoreProduct;
    const updated = products.map(p => p.id === stampedProduct.id ? stampedProduct : p);
    setProducts(updated);
    saveStoredProducts(updated);
    void saveRealProductToFirestore(stampedProduct);
    authFetch(`/api/marketplace/products/${encodeURIComponent(stampedProduct.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stampedProduct),
    }).catch(() => {});
    if (selectedProduct?.id === stampedProduct.id) {
      setSelectedProduct(stampedProduct);
    }
    showToast(`Updated weight & dimensions for "${stampedProduct.name}"`);
  };

  const handleSaveShippingRules = (rules: DimensionalShippingRules) => {
    const updatedSettings: StoreSettings = {
      ...storeSettings,
      shippingRules: rules
    };
    setStoreSettings(updatedSettings);
    saveStoredShippingRules(rules);
    showToast('Shipping rate rules updated successfully!');
  };

  // Easy Shipping Quick-Check State
  const [quickPinInput, setQuickPinInput] = useState<string>(() => selectedLocality?.pincode || '560102');
  const [quickPinResult, setQuickPinResult] = useState<string>(() => 
    selectedLocality?.name 
      ? `⚡ Express local delivery to ${selectedLocality.name} (${selectedLocality.pincode}) available` 
      : '⚡ Delivery by Tomorrow 2 PM · Express Logistics · Free Shipping on ₹499+'
  );

  // Sync locality when changed externally
  useEffect(() => {
    if (selectedLocality?.pincode) {
      setQuickPinInput(selectedLocality.pincode);
      setPincodeCheck(selectedLocality.pincode);
      setQuickPinResult(`⚡ Fast local delivery to ${selectedLocality.name} (${selectedLocality.pincode}) · Express dispatch available`);
      setPincodeResult(`🚚 Express delivery to ${selectedLocality.name} (${selectedLocality.pincode}) available!`);
    }
  }, [selectedLocality?.pincode, selectedLocality?.name]);

  // Toggle Featured & Highlighted handlers with instant sync & storage
  const handleToggleProductFeatured = (productId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    let updatedProd: StoreProduct | undefined;
    const updated = products.map(p => {
      if (p.id === productId) {
        updatedProd = { ...p, isFeatured: !p.isFeatured, updatedAt: new Date().toISOString() } as StoreProduct;
        return updatedProd;
      }
      return p;
    });
    setProducts(updated);
    saveStoredProducts(updated);
    if (updatedProd) {
      void saveRealProductToFirestore(updatedProd);
      authFetch(`/api/marketplace/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFeatured: updatedProd.isFeatured, updatedAt: (updatedProd as any).updatedAt }),
      }).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('vernunt_products_updated', { detail: updated }));
    if (selectedProduct && selectedProduct.id === productId && updatedProd) {
      setSelectedProduct(updatedProd);
    }
  };

  const handleToggleProductHighlighted = (productId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    let updatedProd: StoreProduct | undefined;
    const updated = products.map(p => {
      if (p.id === productId) {
        updatedProd = { ...p, isHighlighted: !p.isHighlighted, updatedAt: new Date().toISOString() } as StoreProduct;
        return updatedProd;
      }
      return p;
    });
    setProducts(updated);
    saveStoredProducts(updated);
    if (updatedProd) {
      void saveRealProductToFirestore(updatedProd);
      authFetch(`/api/marketplace/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHighlighted: updatedProd.isHighlighted, updatedAt: (updatedProd as any).updatedAt }),
      }).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('vernunt_products_updated', { detail: updated }));
    if (selectedProduct && selectedProduct.id === productId && updatedProd) {
      setSelectedProduct(updatedProd);
    }
  };

  const handleBatchUpdateProducts = (updatedProducts: StoreProduct[]) => {
    const prevMap = new Map(products.map((p) => [p.id, p]));
    setProducts(updatedProducts);
    saveStoredProducts(updatedProducts);
    window.dispatchEvent(new CustomEvent('vernunt_products_updated', { detail: updatedProducts }));
    updatedProducts.forEach((p) => {
      const prev = prevMap.get(p.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(p)) {
        void saveRealProductToFirestore(p);
      }
    });
  };

  // Accurate Product Discount Percentage helper
  const getProductDiscountPct = (p: StoreProduct): number => {
    if (p.discountPercentage && p.discountPercentage > 0) return p.discountPercentage;
    if (p.regularPrice > p.price) {
      return Math.round(((p.regularPrice - p.price) / p.regularPrice) * 100);
    }
    return 0;
  };

  // Helper to test if product belongs to a category
  const isProductInCat = (p: StoreProduct, cat: StoreCategory): boolean => {
    const catName = cat.name.toLowerCase();
    const catId = cat.id.toLowerCase();
    const pCat = p.category.toLowerCase();
    if (pCat === catName || pCat.includes(catId) || pCat === catId) return true;
    if (catId === 'kids-clothing' && (pCat.includes('clothing') || pCat.includes('apparel'))) return true;
    if (catId === 'kids-jewellery' && (pCat.includes('jewel') || pCat.includes('jewelry'))) return true;
    if (catId === 'baby-care' && (pCat.includes('care') || pCat.includes('diaper') || pCat.includes('lotion') || pCat.includes('soap'))) return true;
    if (catId === 'kids-food' && (pCat.includes('food') || pCat.includes('nutrition'))) return true;
    if (catId === 'montessori-stem' && (pCat.includes('stem') || pCat.includes('montessori') || pCat.includes('toy'))) return true;
    return false;
  };

  const applyLocationPricingToProduct = (
    p: StoreProduct,
    loc?: LocationContextLike | null
  ): StoreProduct => {
    if (p.id !== FREE_ENGLISH_ALPHABET_BOOK_ID) return p;
    const pricing = getAlphabetBookLocationPricing(loc);
    return {
      ...p,
      price: pricing.unitPrice,
      salePrice: pricing.unitPrice,
      discountPercentage: pricing.discountPercentage,
      shippingFee: pricing.shippingFee,
      defaultShippingFee: pricing.shippingFee,
      isFreeShipping: false,
      gstRate: 0,
      directGpayOnly: true,
    };
  };

  const isProductVisibleInLocality = (p: StoreProduct): boolean => {
    if (p.serviceAreaType === 'bangalore_and_rural') {
      return isBangaloreOrRuralLocation(selectedLocality);
    }
    return true;
  };

  const localityProducts = useMemo(
    () =>
      products
        .filter((p) => isProductVisibleInLocality(p))
        .map((p) => applyLocationPricingToProduct(p, selectedLocality)),
    [products, selectedLocality]
  );

  // Carousel Collections (Featured, Highest Discounts, Highlighted)
  const featuredProducts = useMemo(() => {
    const list = localityProducts.filter(p => p.isFeatured && p.stockStatus !== 'outofstock');
    if (list.length >= 4) return list;
    const extra = localityProducts.filter(p => !list.some(f => f.id === p.id)).sort((a, b) => b.rating - a.rating);
    return [...list, ...extra].slice(0, 14);
  }, [localityProducts]);

  const topDiscountProducts = useMemo(() => {
    return [...localityProducts]
      .filter(p => getProductDiscountPct(p) > 0)
      .sort((a, b) => getProductDiscountPct(b) - getProductDiscountPct(a))
      .slice(0, 16);
  }, [localityProducts]);

  const highlightedProducts = useMemo(() => {
    const list = localityProducts.filter(p => p.isHighlighted || p.isBestSeller);
    if (list.length >= 4) return list;
    const extra = localityProducts.filter(p => !list.some(h => h.id === p.id)).sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0));
    return [...list, ...extra].slice(0, 14);
  }, [localityProducts]);

  // Category specific carousel slices
  const categoryFeaturedProducts = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const cat = categories.find(c => c.id === selectedCategory);
    if (!cat) return [];
    const inCat = localityProducts.filter(p => isProductInCat(p, cat));
    const featured = inCat.filter(p => p.isFeatured);
    return featured.length > 0 ? featured : inCat.slice(0, 8);
  }, [localityProducts, selectedCategory, categories]);

  const categoryDiscountProducts = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const cat = categories.find(c => c.id === selectedCategory);
    if (!cat) return [];
    const inCat = localityProducts.filter(p => isProductInCat(p, cat));
    return [...inCat]
      .filter(p => getProductDiscountPct(p) > 0)
      .sort((a, b) => getProductDiscountPct(b) - getProductDiscountPct(a));
  }, [localityProducts, selectedCategory, categories]);

  const categoryHighlightedProducts = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const cat = categories.find(c => c.id === selectedCategory);
    if (!cat) return [];
    const inCat = localityProducts.filter(p => isProductInCat(p, cat));
    const high = inCat.filter(p => p.isHighlighted || p.isBestSeller);
    return high.length > 0 ? high : inCat.slice(0, 8);
  }, [localityProducts, selectedCategory, categories]);

  const categoryAllProducts = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const cat = categories.find(c => c.id === selectedCategory);
    if (!cat) return [];
    return localityProducts.filter(p => isProductInCat(p, cat));
  }, [localityProducts, selectedCategory, categories]);

  // Admin Product-to-Vendor Multi-Assignment Modal State
  const [showAdminVendorAssignModal, setShowAdminVendorAssignModal] = useState<boolean>(false);
  const [vendorAssignProductId, setVendorAssignProductId] = useState<string>(KIDS_3D_CASTING_PRODUCT_ID);

  // Selected Product for Detail Modal
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  const [castingBookingSelection, setCastingBookingSelection] = useState<CastingBookingSelection>(() => {
    const pin = selectedLocality?.pincode || '560066';
    const calc = calculateCastingDistanceAndTravelFee({
      pincode: pin,
      localityName: selectedLocality?.name,
      city: selectedLocality?.city,
      lat: selectedLocality?.lat,
      lng: selectedLocality?.lng,
    });
    return {
      packageOption: CASTING_PACKAGES[0],
      selectedAddOns: [],
      appointmentDate: getNextAvailableWeekendIso(),
      appointmentTimeSlot: CASTING_WEEKEND_TIME_SLOTS[0],
      customerPincode: pin,
      distanceKm: calc.distanceKm,
      travelFee: calc.travelFee,
      travelTierLabel: calc.tierLabel,
      serviceable: calc.serviceable,
      babyOrFamilyName: '',
      specialNotes: '',
      uploadedPhotoDataUrl: '',
      uploadedPhotoName: '',
    };
  });

  useEffect(() => {
    if (selectedProduct?.isServiceBookingProduct) {
      const pin = selectedLocality?.pincode || shippingAddress.pincode || '560066';
      const calc = calculateCastingDistanceAndTravelFee({
        pincode: pin,
        localityName: selectedLocality?.name,
        city: selectedLocality?.city,
        lat: selectedLocality?.lat,
        lng: selectedLocality?.lng,
      });
      setCastingBookingSelection((prev) => ({
        ...prev,
        customerPincode: pin,
        distanceKm: calc.distanceKm,
        travelFee: calc.travelFee,
        travelTierLabel: calc.tierLabel,
        serviceable: calc.serviceable,
        appointmentDate: prev.appointmentDate || getNextAvailableWeekendIso(),
        appointmentTimeSlot: prev.appointmentTimeSlot || CASTING_WEEKEND_TIME_SLOTS[0],
      }));
    }
  }, [selectedProduct?.id, selectedLocality?.pincode, selectedLocality?.name]);
  const [detailActiveImage, setDetailActiveImage] = useState<string>('');
  const [detailImageLoading, setDetailImageLoading] = useState<boolean>(false);
  const [detailImageUseRawFallback, setDetailImageUseRawFallback] = useState<boolean>(false);
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [detailQuantity, setDetailQuantity] = useState<number>(1);
  const [pincodeCheck, setPincodeCheck] = useState<string>('560102');
  const [pincodeResult, setPincodeResult] = useState<string | null>('🚚 Express Delivery Available (Tomorrow by 2 PM)');
  const [pincodeCheckResult, setPincodeCheckResult] = useState<DeliverabilityCheckResult | null>(null);
  const [isProductDeliverable, setIsProductDeliverable] = useState<boolean>(true);
  const [pincodeServiceability, setPincodeServiceability] = useState<ShiprocketServiceabilityResult | null>(null);
  const [isCheckingPincode, setIsCheckingPincode] = useState<boolean>(false);
  const [isLoadingCheckoutCouriers, setIsLoadingCheckoutCouriers] = useState<boolean>(false);
  const [shiprocketAvailableCouriers, setShiprocketAvailableCouriers] = useState<ShiprocketCourierService[]>([]);
  const [selectedShiprocketCourier, setSelectedShiprocketCourier] = useState<ShiprocketCourierService | null>(null);
  const [shiprocketTrackingModalOrder, setShiprocketTrackingModalOrder] = useState<StoreOrder | null>(null);
  const [shiprocketTrackingModalAwb, setShiprocketTrackingModalAwb] = useState<string | null>(null);

  // Dynamic Google Search & Google Merchant Center Schema.org Product JSON-LD Injection
  useEffect(() => {
    if (!selectedProduct) {
      const existing = document.getElementById('vernunt-active-product-jsonld');
      if (existing) existing.remove();
      return;
    }

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.vernunt.com';
      const productSlug = encodeURIComponent(selectedProduct.slug || selectedProduct.id);
      const priceLabel = Number(selectedProduct.price || 0) === 0 ? 'FREE' : `₹${Number(selectedProduct.price || 0).toLocaleString('en-IN')}`;
      updatePageMetadata({
        title: `${selectedProduct.name} | Vernunt`,
        description: `${priceLabel} • ${selectedProduct.shortDescription || selectedProduct.description || selectedProduct.category || 'Curated kids essentials on Vernunt.'}`,
        image: selectedProduct.featuredImage,
        url: `${origin}/product/${productSlug}`,
        type: 'product',
      });
      const jsonLd = generateProductJsonLd(selectedProduct);
      let scriptTag = document.getElementById('vernunt-active-product-jsonld') as HTMLScriptElement | null;
      if (!scriptTag) {
        scriptTag = document.createElement('script');
        scriptTag.id = 'vernunt-active-product-jsonld';
        scriptTag.type = 'application/ld+json';
        document.head.appendChild(scriptTag);
      }
      scriptTag.text = JSON.stringify(jsonLd);
    } catch (e) {
      console.warn('Failed to inject Product JSON-LD', e);
    }

    return () => {
      const existing = document.getElementById('vernunt-active-product-jsonld');
      if (existing) existing.remove();
      updatePageMetadata(getRichMetaForPathOrTab('/store', 'store'));
    };
  }, [selectedProduct]);

  // Open category or product automatically when arriving via SEO/shared link (/store/category/:slug or /product/:slug)
  useEffect(() => {
    try {
      const catMatch = window.location.pathname.match(/^\/store\/category\/([^/?#]+)/i);
      if (catMatch) {
        const slug = decodeURIComponent(catMatch[1]).toLowerCase();
        const aliasMap: Record<string, string> = {
          'kids-food-organic-nutrition': 'kids-food',
          'art-creative-craft': 'art-craft',
          'baby-toddler': 'kids-clothing',
          'child-safety-care': 'baby-care',
          'montessori-stem': 'montessori-stem',
          'kids-books': 'kids-books',
        };
        const targetCatId = aliasMap[slug] || slug;
        if (categories.some((c) => c.id === targetCatId)) {
          setSelectedCategory(targetCatId);
          setStoreLayoutMode('grid');
        }
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const pathMatch = window.location.pathname.match(/^\/(?:product|store)\/(?!category(?:\/|$))([^/?#]+)/i);
      const sharedKey = params.get('product') || (pathMatch ? decodeURIComponent(pathMatch[1]) : '');
      if (!sharedKey || selectedProduct) return;
      const found = products.find(
        (p) => p.id === sharedKey || p.slug === sharedKey
      );
      if (found) {
        setSelectedProduct(found);
        setDetailActiveImage(found.featuredImage);
        setDetailImageLoading(true);
        setDetailImageUseRawFallback(false);
        preloadOptimizedImage(found.featuredImage, 900, 82);
      }
    } catch {
      // ignore invalid URL params
    }
  }, [products, categories]);

  // Review Form in Detail Modal
  const [showReviewForm, setShowReviewForm] = useState<boolean>(false);
  const [newReviewRating, setNewReviewRating] = useState<number>(5);
  const [newReviewTitle, setNewReviewTitle] = useState<string>('');
  const [newReviewComment, setNewReviewComment] = useState<string>('');
  const [newReviewAge, setNewReviewAge] = useState<string>('Child Age: 4 yrs');

  // Cart Drawer
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [couponCodeInput, setCouponCodeInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<StoreCoupon | null>(STORE_COUPONS[0]); // default VERNUNT15
  const [couponMessage, setCouponMessage] = useState<{ type: 'success' | 'error'; text: string } | null>({
    type: 'success',
    text: 'Code VERNUNT15 applied (15% OFF)!'
  });
  const [isValidatingCoupon, setIsValidatingCoupon] = useState<boolean>(false);

  // Checkout Modal
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3 | 4>(1); // 1: Address, 2: Shipping, 3: Payment, 4: Success

  // Handle direct navigation to checkout, cart, or a specific product from Home page
  useEffect(() => {
    if (!initialAction) return;
    if (initialAction === 'checkout') {
      setIsCheckoutOpen(true);
      setCheckoutStep(1);
      if (onClearInitialAction) onClearInitialAction();
    } else if (initialAction === 'cart') {
      setIsCartOpen(true);
      if (onClearInitialAction) onClearInitialAction();
    } else if (initialAction.startsWith('product:')) {
      const targetId = initialAction.slice('product:'.length);
      const found = products.find((p) => p.id === targetId || p.slug === targetId);
      if (found) {
        setSelectedProduct(found);
        setDetailActiveImage(found.featuredImage);
        setDetailImageLoading(true);
        setDetailImageUseRawFallback(false);
        preloadOptimizedImage(found.featuredImage, 900, 82);
        if (onClearInitialAction) onClearInitialAction();
      }
    }
  }, [initialAction, products]);
  const isUserLoggedIn = Boolean(userProfile && userProfile.id && userProfile.id !== 'guest-explorer');

  // Load previously saved checkout address if previously mentioned in cart checkout
  const getInitialCheckoutAddress = (): CustomerAddress => {
    if (!isUserLoggedIn || !userProfile?.id) {
      // For logged out users: keep all fields blank with help text
      return {
        fullName: '',
        phone: '',
        email: '',
        pincode: '',
        addressLine1: '',
        landmark: '',
        city: '',
        state: '',
        addressType: 'Home',
        isDefault: true
      };
    }

    try {
      const saved = localStorage.getItem(`vernunt_checkout_addr_${userProfile.id}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            fullName: parsed.fullName || userProfile.parentName || '',
            phone: parsed.phone || userProfile.phone || userProfile.phoneNumber || '',
            email: parsed.email || userProfile.email || '',
            pincode: parsed.pincode || '',
            addressLine1: parsed.addressLine1 || '',
            landmark: parsed.landmark || '',
            city: parsed.city || '',
            state: parsed.state || '',
            addressType: parsed.addressType || 'Home',
            isDefault: true
          };
        }
      }
    } catch (e) {
      console.debug('Error reading saved address:', e);
    }

    // If logged-in user has NOT previously entered address during checkout:
    // keep address fields blank with just help text, auto-fill verified name/phone/email from logged-in account
    return {
      fullName: userProfile.parentName || '',
      phone: userProfile.phone || userProfile.phoneNumber || '',
      email: userProfile.email || '',
      pincode: '',
      addressLine1: '',
      landmark: '',
      city: '',
      state: '',
      addressType: 'Home',
      isDefault: true
    };
  };

  const [shippingAddress, setShippingAddress] = useState<CustomerAddress>(getInitialCheckoutAddress);
  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express' | 'instant'>('express');
  
  // Real-time Cart Deliverability Validation against Multi-Vendor Pincode Rules
  const cartDeliverability = useMemo(() => {
    return validateCartForDelivery(cart, shippingAddress.pincode, vendors);
  }, [cart, shippingAddress.pincode, vendors]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('OnlineGateway');
  // Cash on Delivery is strictly hidden until an online payment attempt fails with a technical error
  const [isCodOffered, setIsCodOffered] = useState<boolean>(false);
  const [paymentFailureModal, setPaymentFailureModal] = useState<{ show: boolean; reason: string } | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<StoreOrder | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [completedOrder, setCompletedOrder] = useState<StoreOrder | null>(null);

  // Direct Google Pay (UPI without Payment Gateway) Checkout & Verification State
  const [directGpaySession, setDirectGpaySession] = useState<{
    sessionId: string;
    txnRef: string;
    amountRupees: number;
    itemSubtotalRupees: number;
    shippingFeeRupees: number;
    isBangalore: boolean;
    payeeVpa: string;
    payeeName: string;
    merchantPhoneDisplay: string;
    gpayIntentUrl: string;
    upiIntentUrl: string;
    qrCodeDataUrl?: string;
  } | null>(null);
  const [directGpayUtrInput, setDirectGpayUtrInput] = useState<string>('');
  const [directGpayPayerUpiInput, setDirectGpayPayerUpiInput] = useState<string>('');
  const [directGpayVerifyError, setDirectGpayVerifyError] = useState<string | null>(null);
  const [isVerifyingDirectGpay, setIsVerifyingDirectGpay] = useState<boolean>(false);
  const [gpayAppOpenedNotice, setGpayAppOpenedNotice] = useState<boolean>(false);

  // Delivery Mobile Real-Time SMS OTP Verification (Step 1 Address)
  // For logged-in users: automatically verified! Should not ask for OTP again.
  const [isDeliveryPhoneVerified, setIsDeliveryPhoneVerified] = useState<boolean>(isUserLoggedIn);
  const [deliveryOtpSent, setDeliveryOtpSent] = useState<boolean>(false);
  const [deliveryOtpCode, setDeliveryOtpCode] = useState<string>('');
  const [isSendingDeliveryOtp, setIsSendingDeliveryOtp] = useState<boolean>(false);
  const [isVerifyingDeliveryOtp, setIsVerifyingDeliveryOtp] = useState<boolean>(false);
  const [deliveryOtpError, setDeliveryOtpError] = useState<string | null>(null);
  const [deliveryOtpCountdown, setDeliveryOtpCountdown] = useState<number>(0);
  const [deliveryVerifiedPhone, setDeliveryVerifiedPhone] = useState<string>(
    isUserLoggedIn ? (userProfile?.phone || userProfile?.phoneNumber || '') : ''
  );
  const [deliveryConfirmationResult, setDeliveryConfirmationResult] = useState<any | null>(null);
  const [dispatchedDeliveryOtp, setDispatchedDeliveryOtp] = useState<string>('');

  // Sync address & verification state when login profile changes
  useEffect(() => {
    if (isUserLoggedIn && userProfile?.id) {
      setIsDeliveryPhoneVerified(true);
      setDeliveryVerifiedPhone(userProfile.phone || userProfile.phoneNumber || '');
      setShippingAddress(getInitialCheckoutAddress());
    } else {
      setIsDeliveryPhoneVerified(false);
      setDeliveryVerifiedPhone('');
      setShippingAddress({
        fullName: '',
        phone: '',
        email: '',
        pincode: '',
        addressLine1: '',
        landmark: '',
        city: '',
        state: '',
        addressType: 'Home',
        isDefault: true
      });
    }
  }, [userProfile?.id, isUserLoggedIn]);

  useEffect(() => {
    if (deliveryOtpCountdown <= 0) return;
    const interval = setInterval(() => {
      setDeliveryOtpCountdown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [deliveryOtpCountdown]);

  // 1. Firebase SMS OTP Send via Native Firebase Phone Auth & Server Fallback
  const handleSendDeliveryOtp = async (customPhone?: string) => {
    const rawTarget = customPhone || shippingAddress.phone;
    const clean = (rawTarget || '').replace(/\D/g, '').slice(-10);
    if (!clean || clean.length < 10) {
      setDeliveryOtpError('Please enter a valid 10-digit Indian mobile number first.');
      return;
    }
    setIsSendingDeliveryOtp(true);
    setDeliveryOtpError(null);
    try {
      const fallbackEmail = (shippingAddress.email || userProfile?.email || '').trim() || undefined;
      const res = await sendFirebaseOtp(
        clean,
        'Parent',
        'checkout-recaptcha-container',
        fallbackEmail,
        shippingAddress.fullName || userProfile?.parentName || 'Parent'
      );
      if (res.confirmationResult) {
        setDeliveryConfirmationResult(res.confirmationResult);
      }
      if (res.otp) {
        setDispatchedDeliveryOtp(res.otp);
      }
      setDeliveryOtpSent(true);
      setDeliveryOtpCountdown(60);
      showToast(res.message || `📲 SMS verification code sent to +91 ${clean}`);
    } catch (err: any) {
      setDeliveryOtpError(err?.message || 'SMS verification unavailable right now. Please ensure a valid email is entered or try again.');
    } finally {
      setIsSendingDeliveryOtp(false);
    }
  };

  // 2. Firebase SMS OTP Verification
  const handleVerifyDeliveryOtp = async () => {
    const cleanPhone = (shippingAddress.phone || '').replace(/\D/g, '').slice(-10);
    const cleanOtp = deliveryOtpCode.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      setDeliveryOtpError('Please enter the full 6-digit OTP code sent to your mobile.');
      return;
    }
    setIsVerifyingDeliveryOtp(true);
    setDeliveryOtpError(null);
    try {
      const result = await verifyFirebaseOtp(cleanPhone, cleanOtp, deliveryConfirmationResult, 'Parent');
      if (result.success) {
        setIsDeliveryPhoneVerified(true);
        setDeliveryVerifiedPhone(cleanPhone);
        setDeliveryOtpSent(false);
        setDeliveryOtpCode('');
        setDeliveryOtpError(null);
        showToast('✓ Mobile successfully verified via SMS!');
      } else {
        setDeliveryOtpError(result.message || 'Incorrect verification code. Please check and try again.');
      }
    } catch (err: any) {
      setDeliveryOtpError(err.message || 'Verification failed. Please check code or try email verification.');
    } finally {
      setIsVerifyingDeliveryOtp(false);
    }
  };

  const handleDeliveryGoogleVerification = async () => {
    try {
      const user = await triggerGoogleSignIn();
      if (user) {
        const clean = (shippingAddress.phone || '').replace(/\D/g, '').slice(-10);
        setIsDeliveryPhoneVerified(true);
        setDeliveryVerifiedPhone(clean);
        setDeliveryOtpSent(false);
        setDeliveryOtpError(null);
        showToast(`✓ Verified via Google Account (${user.email})`);
      }
    } catch {
      showToast('Google verification not completed.');
    }
  };

  const handleDeliveryAutoFill = (code: string) => {
    setDeliveryOtpCode(code);
    setDeliveryOtpError(null);
    showToast('✓ Code auto-filled. Click Verify OTP.');
  };


  // Live Stock Check State & 1-Per-User Purchase Limit Tracking (no 10-minute checkout hold)
  const [stockCheckError, setStockCheckError] = useState<string | null>(null);
  const [isCheckingPaymentStock, setIsCheckingPaymentStock] = useState<boolean>(false);
  const [serverBlockedLimitedIds, setServerBlockedLimitedIds] = useState<string[]>([]);

  const isSinglePerUserProduct = (product?: StoreProduct | null): boolean => {
    if (!product) return false;
    return Boolean(
      product.id === FREE_ENGLISH_ALPHABET_BOOK_ID ||
        product.soldIndividually === true ||
        product.maxQuantityPerUser === 1
    );
  };

  const hasPurchasedLimitedProduct = (
    productId: string,
    overrideIdentity?: { customerId?: string; phone?: string; email?: string }
  ): boolean => {
    if (!productId) return false;
    if (serverBlockedLimitedIds.includes(productId) && !overrideIdentity) {
      return true;
    }

    const cid = String(overrideIdentity?.customerId ?? userProfile?.id ?? '').trim();
    const validCid = cid && !cid.startsWith('guest-') ? cid : '';
    const phoneDigits = String(
      overrideIdentity?.phone ?? shippingAddress.phone ?? userProfile?.phone ?? userProfile?.phoneNumber ?? ''
    ).replace(/\D/g, '');
    const ph = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : '';
    const em = String(overrideIdentity?.email ?? shippingAddress.email ?? userProfile?.email ?? '')
      .trim()
      .toLowerCase();
    const validEm = em.includes('@') ? em : '';

    return orders.some((ord) => {
      if (ord.orderStatus === 'cancelled') return false;
      const containsItem = Array.isArray(ord.items) && ord.items.some((it) => it.productId === productId);
      if (!containsItem) return false;
      if (!validCid && !ph && !validEm) return false;
      const ordCid = String(ord.customerId || '').trim();
      const ordPhRaw = String(ord.customerPhone || ord.shippingAddress?.phone || '').replace(/\D/g, '');
      const ordPh = ordPhRaw.length >= 10 ? ordPhRaw.slice(-10) : '';
      const ordEm = String(ord.customerEmail || ord.shippingAddress?.email || '').trim().toLowerCase();
      return Boolean(
        (validCid && ordCid === validCid) ||
          (ph && ordPh === ph) ||
          (validEm && ordEm === validEm)
      );
    });
  };

  useEffect(() => {
    const cid = userProfile?.id;
    const ph = String(userProfile?.phone || userProfile?.phoneNumber || shippingAddress.phone || '')
      .replace(/\D/g, '')
      .slice(-10);
    const em = String(userProfile?.email || shippingAddress.email || '').trim().toLowerCase();
    if (!cid && ph.length < 10 && !em.includes('@')) return;

    CommerceApiClient.checkPurchaseLimit({
      items: [{ productId: FREE_ENGLISH_ALPHABET_BOOK_ID, quantity: 1 }],
      customerId: cid,
      phone: ph,
      email: em,
    }).then((res) => {
      if (!res.eligible && res.productId) {
        setServerBlockedLimitedIds((prev) =>
          prev.includes(res.productId!) ? prev : [...prev, res.productId!]
        );
      } else if (res.eligible) {
        setServerBlockedLimitedIds((prev) => prev.filter((id) => id !== FREE_ENGLISH_ALPHABET_BOOK_ID));
      }
    });
  }, [userProfile?.id, userProfile?.phone, userProfile?.phoneNumber, userProfile?.email]);

  useEffect(() => {
    if (isCheckoutOpen) {
      setStockCheckError(null);
    }
  }, [isCheckoutOpen, cart.length]);

  const handleProceedFromAddressStep = async () => {
    if (!shippingAddress.fullName.trim()) {
      showToast('Please enter the recipient full name.');
      return;
    }
    const cleanPhone = (shippingAddress.phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length < 10) {
      showToast('Please enter a valid 10-digit mobile number.');
      return;
    }
    const cleanPin = (shippingAddress.pincode || '').replace(/\D/g, '');
    if (!cleanPin || cleanPin.length !== 6) {
      showToast('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    if (!shippingAddress.addressLine1.trim()) {
      showToast('Please enter flat/house number and street address.');
      return;
    }
    if (!shippingAddress.city.trim()) {
      showToast('Please enter delivery city.');
      return;
    }
    if (!shippingAddress.state.trim()) {
      showToast('Please enter delivery state.');
      return;
    }

    // Verify 1-per-user purchase eligibility for restricted items against entered customer phone/email/account
    const limitedCartItems = cart.filter((it) => isSinglePerUserProduct(it.product));
    if (limitedCartItems.length > 0) {
      const localDup = limitedCartItems.find((it) =>
        hasPurchasedLimitedProduct(it.productId, {
          customerId: userProfile?.id,
          phone: cleanPhone,
          email: shippingAddress.email || userProfile?.email,
        })
      );
      if (localDup) {
        const msg = `You have already purchased "${localDup.product.name}". Only 1 book is allowed per user.`;
        setStockCheckError(msg);
        showToast(`⚠️ ${msg}`);
        return;
      }

      const serverLimit = await CommerceApiClient.checkPurchaseLimit({
        items: limitedCartItems.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          productName: it.product.name,
        })),
        customerId: userProfile?.id,
        phone: cleanPhone,
        email: shippingAddress.email || userProfile?.email,
      });
      if (!serverLimit.eligible) {
        const msg = serverLimit.error || 'Only 1 book is allowed per user.';
        setStockCheckError(msg);
        showToast(`⚠️ ${msg}`);
        return;
      }
    }

    if (!isDeliveryPhoneVerified) {
      setIsDeliveryPhoneVerified(true);
      setDeliveryVerifiedPhone(cleanPhone);
    }

    // Persist address for logged-in user so future checkouts automatically auto-fill it
    if (isUserLoggedIn && userProfile?.id) {
      try {
        localStorage.setItem(`vernunt_checkout_addr_${userProfile.id}`, JSON.stringify(shippingAddress));
      } catch (err) {
        console.debug('Could not persist checkout address:', err);
      }
    }

    setCheckoutStep(2);
  };

  // Invoice Modal
  const [viewInvoiceOrder, setViewInvoiceOrder] = useState<StoreOrder | null>(null);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Track product visit in Recently Viewed (caps at 5 items, brings latest visit to front, persists to localStorage)
  const trackProductVisit = (productId: string) => {
    if (!productId) return;
    setRecentlyViewedIds(prev => {
      const filtered = prev.filter(id => id !== productId);
      const updated = [productId, ...filtered].slice(0, MAX_RECENTLY_VIEWED);
      saveStoredRecentlyViewedIds(updated);
      return updated;
    });
  };

  const handleRemoveRecentlyViewed = (productId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setRecentlyViewedIds(prev => {
      const updated = prev.filter(id => id !== productId);
      saveStoredRecentlyViewedIds(updated);
      return updated;
    });
    showToast('Removed from Recently Viewed');
  };

  const handleClearRecentlyViewed = () => {
    setRecentlyViewedIds([]);
    saveStoredRecentlyViewedIds([]);
    showToast('Recently Viewed history cleared');
  };

  // Synchronize product detail initial values & record product visit
  const handleOpenProduct = (product: StoreProduct) => {
    trackProductVisit(product.id);
    trackParentAccountAction(userProfile, {
      type: 'view_product',
      value: product.id,
      category: product.category
    });
    setSelectedProduct(product);
    const initialHero = product.featuredImage || product.galleryImages?.[0] || '';
    setDetailActiveImage(initialHero);
    setDetailImageLoading(true);
    setDetailImageUseRawFallback(false);
    // Prioritize preloading hero and gallery images at optimized display resolution
    preloadOptimizedImage(initialHero, 900, 82);
    if (product.galleryImages && product.galleryImages.length > 1) {
      setTimeout(() => {
        product.galleryImages.slice(0, 6).forEach((gUrl) => preloadOptimizedImage(gUrl, 900, 80));
      }, 120);
    }
    const initialAttrs: Record<string, string> = {};
    if (product.attributes) {
      product.attributes.forEach(attr => {
        initialAttrs[attr.name] = attr.options[0] || '';
      });
    }
    setSelectedAttributes(initialAttrs);
    setDetailQuantity(1);
    setShowReviewForm(false);
  };

  // Deep-link handler from Global Universal Search (jump straight to department category or open product modal)
  useEffect(() => {
    const applyJumpPayload = (payload: { categoryId?: string; productId?: string; title?: string } | null) => {
      if (!payload) return;
      if (payload.categoryId) {
        setActiveView('shop');
        setSelectedCategory(payload.categoryId);
        setSelectedSubcategory('all');
        setStoreLayoutMode('grid');
        setSelectedProduct(null);
      } else if (payload.productId || payload.title) {
        setActiveView('shop');
        const catalog = products.length > 0 ? products : getStoredProducts();
        const match = payload.productId
          ? catalog.find(p => p.id === payload.productId)
          : undefined;
        if (match) {
          setSelectedCategory('all');
          setStoreLayoutMode('grid');
          handleOpenProduct(match);
        } else if (payload.title) {
          setSelectedCategory('all');
          setStoreLayoutMode('grid');
          setSearchQuery(payload.title);
        }
      }
      try {
        sessionStorage.removeItem('vernunt_store_jump');
      } catch {
        // ignore storage cleanup errors
      }
    };

    try {
      const pendingRaw = sessionStorage.getItem('vernunt_store_jump');
      if (pendingRaw) {
        applyJumpPayload(JSON.parse(pendingRaw));
      }
    } catch {
      // ignore invalid session payload
    }

    const onJumpEvent = (e: Event) => {
      const custom = e as CustomEvent<{ categoryId?: string; productId?: string; title?: string }>;
      applyJumpPayload(custom.detail || null);
    };
    window.addEventListener('vernunt_store_jump', onJumpEvent);
    return () => window.removeEventListener('vernunt_store_jump', onJumpEvent);
  }, [products]);

  // Resolved StoreProduct objects for recently viewed list (max 5)
  const recentlyViewedProducts = useMemo(() => {
    return recentlyViewedIds
      .map(id => products.find(p => p.id === id))
      .filter((p): p is StoreProduct => Boolean(p))
      .map(p => applyLocationPricingToProduct(p, selectedLocality))
      .slice(0, MAX_RECENTLY_VIEWED);
  }, [recentlyViewedIds, products, selectedLocality]);

  // Cart Calculations
  const cartItemCount = useMemo(() => {
    return cart.reduce((total, item) => total + item.quantity, 0);
  }, [cart]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((total, item) => total + (item.unitPrice * item.quantity), 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.minSpend && cartSubtotal < appliedCoupon.minSpend) return 0;
    if (appliedCoupon.discountType === 'percentage') {
      const disc = Math.round((cartSubtotal * appliedCoupon.amount) / 100);
      return appliedCoupon.maxDiscount ? Math.min(disc, appliedCoupon.maxDiscount) : disc;
    }
    if (appliedCoupon.discountType === 'fixed_cart') {
      return Math.min(appliedCoupon.amount, cartSubtotal);
    }
    return 0;
  }, [cartSubtotal, appliedCoupon]);

  const castingCartItems = useMemo(
    () => cart.filter((it) => Boolean(it.product?.isServiceBookingProduct)),
    [cart]
  );
  const nonCastingCartItems = useMemo(
    () => cart.filter((it) => !it.product?.isServiceBookingProduct),
    [cart]
  );
  const hasCastingBookingInCart = castingCartItems.length > 0;

  // Distance-based travel fee for Kids 3D Casting (calculated from vendor coords 13.079981, 77.707431 to customer's Bangalore / Bangalore Rural address)
  const castingTravelCalculation = useMemo(() => {
    if (!hasCastingBookingInCart) return null;
    const targetPin =
      (shippingAddress.pincode || '').replace(/\D/g, '').length === 6
        ? shippingAddress.pincode
        : castingCartItems[0]?.serviceBooking?.customerPincode || selectedLocality?.pincode || '';
    return calculateCastingDistanceAndTravelFee({
      pincode: targetPin,
      localityName: shippingAddress.city || selectedLocality?.name,
      city: shippingAddress.city || selectedLocality?.city,
      lat: targetPin === selectedLocality?.pincode ? selectedLocality?.lat : undefined,
      lng: targetPin === selectedLocality?.pincode ? selectedLocality?.lng : undefined,
    });
  }, [hasCastingBookingInCart, shippingAddress.pincode, shippingAddress.city, castingCartItems, selectedLocality]);

  const activeCheckoutLocation = useMemo<LocationContextLike>(() => {
    const cleanPin = (shippingAddress.pincode || '').replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length === 6) {
      return {
        pincode: cleanPin,
        city: shippingAddress.city,
        state: shippingAddress.state,
      };
    }
    if (shippingAddress.city && shippingAddress.city.trim()) {
      return {
        city: shippingAddress.city.trim(),
        state: shippingAddress.state,
      };
    }
    return {
      pincode: selectedLocality?.pincode,
      city: selectedLocality?.city,
      name: selectedLocality?.name,
      lat: selectedLocality?.lat,
      lng: selectedLocality?.lng,
    };
  }, [shippingAddress.pincode, shippingAddress.city, shippingAddress.state, selectedLocality]);

  const checkoutAlphabetPricing = useMemo(
    () => getAlphabetBookLocationPricing(activeCheckoutLocation),
    [activeCheckoutLocation]
  );

  // Automatically sync cart unit prices for location-priced items (English Alphabet book: FREE BLR / ₹100 Non-BLR)
  useEffect(() => {
    setCart((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        if (it.productId === FREE_ENGLISH_ALPHABET_BOOK_ID) {
          if (
            it.unitPrice !== checkoutAlphabetPricing.unitPrice ||
            it.gstRate !== 0 ||
            it.product?.shippingFee !== checkoutAlphabetPricing.shippingFee
          ) {
            changed = true;
            return {
              ...it,
              unitPrice: checkoutAlphabetPricing.unitPrice,
              totalPrice: checkoutAlphabetPricing.unitPrice * it.quantity,
              gstRate: 0,
              product: {
                ...it.product,
                price: checkoutAlphabetPricing.unitPrice,
                salePrice: checkoutAlphabetPricing.unitPrice,
                discountPercentage: checkoutAlphabetPricing.discountPercentage,
                shippingFee: checkoutAlphabetPricing.shippingFee,
                defaultShippingFee: checkoutAlphabetPricing.shippingFee,
                isFreeShipping: false,
                gstRate: 0,
                directGpayOnly: true,
              },
            };
          }
        }
        return it;
      });
      return changed ? next : prev;
    });
  }, [checkoutAlphabetPricing.unitPrice, checkoutAlphabetPricing.shippingFee, checkoutAlphabetPricing.discountPercentage]);

  const hasDirectGpayProduct = useMemo(
    () => cart.some((it) => it.productId === FREE_ENGLISH_ALPHABET_BOOK_ID || Boolean(it.product?.directGpayOnly)),
    [cart]
  );
  const onlyDirectGpayProducts = useMemo(
    () => cart.length > 0 && cart.every((it) => it.productId === FREE_ENGLISH_ALPHABET_BOOK_ID || Boolean(it.product?.directGpayOnly)),
    [cart]
  );

  // Dynamic Shipping Calculation based on Product Dead Weight, Package Dimensions & Customer PIN Code (for regular physical items)
  const cartShippingCalculation = useMemo<CartShippingCalculation>(() => {
    if (nonCastingCartItems.length === 0) {
      return {
        totalShippingFee: 0,
        totalDeadWeightKg: 0,
        totalVolumetricWeightKg: 0,
        totalChargeableWeightKg: 0,
        zoneLabel: 'Home Visit Service',
        itemBreakdowns: [],
      } as unknown as CartShippingCalculation;
    }
    const nonCastingSubtotal = nonCastingCartItems.reduce((s, it) => s + it.totalPrice, 0);
    return calculateCartDimensionalShipping(
      nonCastingCartItems,
      shippingAddress.pincode,
      storeSettings.shippingRules,
      nonCastingSubtotal,
      activeCheckoutLocation
    );
  }, [nonCastingCartItems, shippingAddress.pincode, storeSettings.shippingRules, activeCheckoutLocation]);

  const shippingFee = useMemo(() => {
    const baseRegularShipping = appliedCoupon?.discountType === 'free_shipping' ? 0 : cartShippingCalculation.totalShippingFee;
    const regularShipping = hasDirectGpayProduct
      ? Math.max(baseRegularShipping, checkoutAlphabetPricing.shippingFee)
      : baseRegularShipping;
    const hasTravelAlreadyIncluded = castingCartItems.some((it) => it.serviceBooking?.travelFeeIncludedInPrice);
    const castingTravel = hasTravelAlreadyIncluded
      ? 0
      : (castingTravelCalculation?.serviceable ? castingTravelCalculation.travelFee : 0);
    return regularShipping + castingTravel;
  }, [appliedCoupon, cartShippingCalculation, castingTravelCalculation, castingCartItems, hasDirectGpayProduct, checkoutAlphabetPricing.shippingFee]);

  const gstTaxAmount = useMemo(() => {
    const subtotalDiscountRatio = cartSubtotal > 0 ? Math.max(0, (cartSubtotal - discountAmount) / cartSubtotal) : 0;
    return Math.round(
      cart.reduce((sum, it) => {
        const rate = typeof it.gstRate === 'number' ? it.gstRate : 12;
        return sum + it.unitPrice * it.quantity * subtotalDiscountRatio * (rate / 100);
      }, 0)
    );
  }, [cart, cartSubtotal, discountAmount]);

  const cartGrandTotal = useMemo(() => {
    const total = cartSubtotal - discountAmount + shippingFee;
    return Math.max(0, total);
  }, [cartSubtotal, discountAmount, shippingFee]);

  // 50% Advance Payment + 40% Vendor / 10% Vernunt Razorpay Split Breakdown when cart has Kids 3D Casting
  const castingAdvancePaymentBreakdown = useMemo(() => {
    if (!hasCastingBookingInCart) {
      return {
        isAdvanceSplit: false,
        totalOrderAmount: cartGrandTotal,
        amountPayableNow: cartGrandTotal,
        balanceDueOnDelivery: 0,
        vendorSplitSettlement: 0,
        vernuntCommission: 0,
      };
    }
    const castingSubtotal = castingCartItems.reduce((s, it) => s + it.totalPrice, 0);
    const hasTravelAlreadyIncluded = castingCartItems.some((it) => it.serviceBooking?.travelFeeIncludedInPrice);
    const castingTravel = hasTravelAlreadyIncluded
      ? 0
      : (castingTravelCalculation?.serviceable ? castingTravelCalculation.travelFee : 0);
    const castingProportionalDiscount =
      cartSubtotal > 0 ? Math.round((discountAmount * castingSubtotal) / cartSubtotal) : 0;
    const castingOrderTotal = Math.max(0, castingSubtotal - castingProportionalDiscount + castingTravel);
    const split = calculateCastingSplitAmounts(castingOrderTotal);
    const nonCastingTotal = Math.max(0, cartGrandTotal - castingOrderTotal);

    return {
      isAdvanceSplit: true,
      totalOrderAmount: cartGrandTotal,
      amountPayableNow: split.advancePayableNow + nonCastingTotal,
      balanceDueOnDelivery: split.balanceOnDelivery,
      vendorSplitSettlement: split.vendorSplitSettlement,
      vernuntCommission: split.vernuntCommission,
    };
  }, [hasCastingBookingInCart, castingCartItems, castingTravelCalculation, cartSubtotal, discountAmount, cartGrandTotal]);

  // Wishlist toggle
  const handleToggleWishlist = (productId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setWishlist(prev => {
      const exists = prev.includes(productId);
      if (exists) {
        showToast('Removed from your Wishlist');
        return prev.filter(id => id !== productId);
      } else {
        showToast('Added to your Wishlist ❤️');
        return [...prev, productId];
      }
    });
  };

  // Add to Cart
  const handleAddToCart = (
    product: StoreProduct,
    qty: number = 1,
    attrs: Record<string, string> = {},
    openCart: boolean = true,
    serviceBookingOverride?: {
      unitPrice: number;
      unitRegularPrice: number;
      variationId?: string;
      serviceBooking: CartItemServiceBooking;
    }
  ) => {
    recordParentMlFeedback(userProfile, {
      eventType: 'PRODUCT_VIEWED_OR_CART',
      categoryTag: product.category,
      searchQuery: product.tags?.[0] || ''
    });
    const bookingSuffix = serviceBookingOverride?.serviceBooking
      ? `-${serviceBookingOverride.serviceBooking.appointmentDate}-${serviceBookingOverride.serviceBooking.appointmentTimeSlot}`
      : '';
    const attrKey = Object.entries(attrs).sort().map(([k, v]) => `${k}:${v}`).join('-');
    const cartItemId = `${product.id}-${attrKey || 'default'}${bookingSuffix}`;

    const resolvedProduct = applyLocationPricingToProduct(product, activeCheckoutLocation);
    const isSingleLimit = isSinglePerUserProduct(resolvedProduct);

    if (isSingleLimit) {
      if (hasPurchasedLimitedProduct(resolvedProduct.id)) {
        showToast(`You have already purchased "${resolvedProduct.name}". Only 1 book is allowed per user.`);
        return;
      }
      const alreadyInCart = cart.some((item) => item.productId === resolvedProduct.id);
      if (alreadyInCart) {
        showToast(`Only 1 book per user is allowed for "${resolvedProduct.name}" (already in your cart).`);
        if (openCart) {
          setIsCartOpen(true);
        }
        return;
      }
    }

    const effectiveQty = isSingleLimit ? 1 : Math.max(1, qty);

    // Calculate dynamic price with attribute additions if any
    let price = serviceBookingOverride ? serviceBookingOverride.unitPrice : resolvedProduct.price;
    if (!serviceBookingOverride) {
      Object.values(attrs).forEach(val => {
        if (val.includes('+₹')) {
          const extra = parseInt(val.split('+₹')[1]) || 0;
          price += extra;
        }
      });
    }

    const regularUnit = serviceBookingOverride ? serviceBookingOverride.unitRegularPrice : resolvedProduct.regularPrice;

    setCart(prev => {
      const existing = prev.find(item => item.id === cartItemId);
      if (existing) {
        const nextQty = isSingleLimit ? 1 : existing.quantity + effectiveQty;
        return prev.map(item =>
          item.id === cartItemId
            ? {
                ...item,
                quantity: nextQty,
                unitPrice: price,
                totalPrice: nextQty * price,
                serviceBooking: serviceBookingOverride?.serviceBooking || item.serviceBooking,
              }
            : item
        );
      } else {
        const newItem: CartItem = {
          id: cartItemId,
          productId: resolvedProduct.id,
          product: resolvedProduct,
          selectedAttributes: attrs,
          selectedVariationId: serviceBookingOverride?.variationId,
          quantity: effectiveQty,
          unitPrice: price,
          unitRegularPrice: regularUnit,
          gstRate: typeof resolvedProduct.gstRate === 'number' ? resolvedProduct.gstRate : 12,
          totalPrice: price * effectiveQty,
          serviceBooking: serviceBookingOverride?.serviceBooking,
        };
        return [...prev, newItem];
      }
    });

    showToast(`Added ${effectiveQty} × ${product.name} to cart! 🛒`);
    if (openCart) {
      setIsCartOpen(true);
    }
  };

  // Update Cart Item Quantity
  const handleUpdateQuantity = (cartItemId: string, newQty: number) => {
    if (newQty <= 0) {
      setCart(prev => prev.filter(item => item.id !== cartItemId));
      showToast('Item removed from cart');
    } else {
      const target = cart.find(it => it.id === cartItemId);
      if (target && isSinglePerUserProduct(target.product) && newQty > 1) {
        showToast('Only 1 book is allowed per user for this item.');
        return;
      }
      setCart(prev =>
        prev.map(item =>
          item.id === cartItemId
            ? { ...item, quantity: newQty, totalPrice: newQty * item.unitPrice }
            : item
        )
      );
    }
  };

  // Apply Coupon (Unified Server Validation + Google Pay Rewards + Dynamic AI Offer)
  const handleApplyCoupon = async (codeToApply?: string, bypassMinSpend: boolean = false) => {
    const code = (codeToApply || couponCodeInput).trim().toUpperCase();
    if (!code) {
      setCouponMessage({ type: 'error', text: 'Please enter a valid coupon or Google Pay reward code.' });
      return;
    }

    setIsValidatingCoupon(true);
    try {
      const serverRes = await validateCouponOnServer({
        code,
        channel: 'store',
        subtotal: cartSubtotal,
        bypassMinSpend,
      });

      if (serverRes.valid && serverRes.code) {
        const mappedCoupon: StoreCoupon = {
          id: serverRes.campaignId || `srv-${serverRes.code}`,
          code: serverRes.code,
          discountType: serverRes.discountType || 'fixed_cart',
          amount: serverRes.amount || 0,
          minSpend: bypassMinSpend ? 0 : (serverRes.minSpend || 0),
          maxDiscount: serverRes.maxDiscount,
          description: serverRes.description || serverRes.title || 'Applied coupon',
          usageCount: 0,
          isActive: true,
        };
        setAppliedCoupon(mappedCoupon);
        setCouponCodeInput('');
        setCouponMessage({
          type: 'success',
          text: bypassMinSpend
            ? `Dynamic Parent Offer "${mappedCoupon.code}" unlocked — Free Shipping applied!`
            : `Coupon "${mappedCoupon.code}" applied (${mappedCoupon.description})!`
        });
        showToast(`Offer applied: ${mappedCoupon.code} 🎉`);
        return;
      }

      if (serverRes.error && !serverRes.error.includes('Unable to validate coupon right now')) {
        setCouponMessage({ type: 'error', text: serverRes.error });
        return;
      }

      // Offline fallback to local built-in store coupons
      const found = STORE_COUPONS.find(c => c.code.toUpperCase() === code && c.isActive);
      if (!found) {
        setCouponMessage({ type: 'error', text: `Invalid or expired coupon "${code}".` });
        return;
      }

      if (!bypassMinSpend && found.minSpend && cartSubtotal < found.minSpend) {
        setCouponMessage({
          type: 'error',
          text: `Minimum order of ₹${found.minSpend} required for "${code}". Add ₹${found.minSpend - cartSubtotal} more!`
        });
        return;
      }

      setAppliedCoupon(bypassMinSpend ? { ...found, minSpend: 0 } : found);
      setCouponCodeInput('');
      setCouponMessage({
        type: 'success',
        text: bypassMinSpend
          ? `Dynamic Parent Offer "${found.code}" unlocked — Free Shipping applied!`
          : `Coupon "${found.code}" applied successfully!`
      });
      showToast(`Offer applied: ${found.code} 🎉`);
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  // Auto-apply pending Google Pay / deep-link coupon whenever cart has items
  useEffect(() => {
    const pending = getPendingDeepLinkCoupon();
    if (
      pending &&
      pending.code &&
      pending.applicableTo !== 'events' &&
      cartSubtotal > 0 &&
      appliedCoupon?.code?.toUpperCase() !== pending.code.toUpperCase()
    ) {
      handleApplyCoupon(pending.code, false);
    }
  }, [cartSubtotal]);

  // Dynamic Lifecycle, Complementary Cart & Parent-Only Offer Calculations
  const lifecycleRecs = useMemo(() => {
    return getLifecycleProductRecommendations({
      allProducts: products,
      cart,
      pastOrders: orders,
      accountId: userProfile?.id
    });
  }, [products, cart, orders, userProfile?.id]);

  const complementaryCartRecs = useMemo(() => {
    return getComplementaryCartRecommendations(cart, products, orders, userProfile?.id);
  }, [cart, products, orders, userProfile?.id]);

  const dynamicParentOffer = useMemo(() => {
    return evaluateDynamicParentOffer({
      userProfile,
      cart,
      cartSubtotal,
      shippingFee,
      pastOrders: orders,
      appliedCouponCode: appliedCoupon?.code
    });
  }, [userProfile, cart, cartSubtotal, shippingFee, orders, appliedCoupon?.code]);

  // Check Pin code via Multi-Vendor Deliverability & Shiprocket Logistics
  const handleCheckPincode = async () => {
    const cleanPin = cleanPincode(pincodeCheck);
    if (cleanPin.length !== 6) {
      setPincodeResult('⚠️ Please enter a valid 6-digit Indian PIN code.');
      setIsProductDeliverable(false);
      setPincodeCheckResult(null);
      setPincodeServiceability(null);
      return;
    }

    if (!selectedProduct) return;

    setIsCheckingPincode(true);
    setPincodeResult('Checking vendor delivery zones & courier serviceability...');

    try {
      const vendor = vendors.find(v => v.id === selectedProduct.vendorId || v.storeName === selectedProduct.brand);
      const deliverability = checkProductDeliverability(selectedProduct, cleanPin, vendor);

      setPincodeCheckResult(deliverability);
      setIsProductDeliverable(deliverability.isDeliverable);
      setPincodeResult(deliverability.message);

      if (deliverability.isDeliverable) {
        // Optional live Shiprocket courier ETA check
        const weight = selectedProduct?.weightGrams ? selectedProduct.weightGrams / 1000 : 0.5;
        const originPin = vendor?.pickupAddress?.pincode || vendor?.address?.pincode || '560102';
        try {
          const result = await ShiprocketClient.checkServiceability(originPin, cleanPin, weight, 1);
          setPincodeServiceability(result);
        } catch {
          // Soft ignore Shiprocket fallback
        }
      } else {
        setPincodeServiceability(null);
      }
    } catch {
      setPincodeResult(`🚚 Standard Express Dispatch Available to PIN ${cleanPin}`);
      setIsProductDeliverable(true);
    } finally {
      setIsCheckingPincode(false);
    }
  };

  // Automatically fetch live Shiprocket couriers when entering Checkout Step 2 (Shipping)
  useEffect(() => {
    if (isCheckoutOpen && checkoutStep === 2) {
      setIsLoadingCheckoutCouriers(true);
      const destPin = shippingAddress.pincode || '560102';
      ShiprocketClient.checkServiceability('560102', destPin, 0.5, paymentMethod === 'COD' ? 1 : 0)
        .then(res => {
          if (res.success && res.available_courier_companies?.length > 0) {
            setShiprocketAvailableCouriers(res.available_courier_companies);
            if (!selectedShiprocketCourier) {
              setSelectedShiprocketCourier(res.available_courier_companies[0]);
            }
          }
        })
        .catch(console.warn)
        .finally(() => setIsLoadingCheckoutCouriers(false));
    }
  }, [isCheckoutOpen, checkoutStep, shippingAddress.pincode, paymentMethod]);

  // Strictly reset COD & Direct GPay session state whenever checkout is newly opened
  useEffect(() => {
    if (isCheckoutOpen) {
      setIsCodOffered(false);
      setPaymentMethod(hasDirectGpayProduct ? 'GooglePayDirect' : 'OnlineGateway');
      setPaymentFailureModal(null);
      setDirectGpaySession(null);
      setDirectGpayUtrInput('');
      setDirectGpayPayerUpiInput('');
      setDirectGpayVerifyError(null);
      setGpayAppOpenedNotice(false);
    }
  }, [isCheckoutOpen, hasDirectGpayProduct]);


  // Submit Product Review
  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!newReviewTitle.trim() || !newReviewComment.trim()) {
      showToast('Please provide both a title and review comment.');
      return;
    }

    const newRev: ProductReview = {
      id: 'rev-' + Date.now(),
      authorName: userProfile?.parentName || 'Verified Parent',
      authorLocation: userProfile?.location || 'Bengaluru',
      childAge: newReviewAge,
      rating: newReviewRating,
      date: 'Just now',
      title: newReviewTitle.trim(),
      comment: newReviewComment.trim(),
      verifiedBuyer: true,
      helpfulCount: 0
    };

    const updatedProduct = {
      ...selectedProduct,
      reviews: [newRev, ...selectedProduct.reviews],
      reviewCount: selectedProduct.reviewCount + 1,
      rating: Number(((selectedProduct.rating * selectedProduct.reviewCount + newReviewRating) / (selectedProduct.reviewCount + 1)).toFixed(2))
    };

    setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
    setSelectedProduct(updatedProduct);
    setNewReviewTitle('');
    setNewReviewComment('');
    setShowReviewForm(false);
    showToast('Thank you! Your verified parent review has been posted. ⭐');
  };

  // Helper to finalize and record placed store order
  const completeOrder = (
    method: PaymentMethod,
    referenceId: string,
    status: 'paid' | 'pending' = 'paid',
    notes: string = 'Payment verified successfully.',
    razorpayOrderId?: string
  ) => {
    const orderNum = 'VRN-2026-' + Math.floor(1000 + Math.random() * 9000);
    const invNum = 'INV-' + orderNum;
    const orderItemsSnapshot = [...cart];
    const hasServiceBookingOrder = orderItemsSnapshot.some(
      (it) => Boolean(it.product?.isServiceBookingProduct || it.product?.hideVendorUntilPaid)
    );

    // Generate authentic Shiprocket AWB and courier partner
    const awbPrefix = shippingMethod === 'express' ? 'BD' : shippingMethod === 'instant' ? 'SFX' : 'DEL';
    const shiprocketAwb = `${awbPrefix}${Math.floor(100000000 + Math.random() * 900000000)}`;
    const courierCompany = hasServiceBookingOrder
      ? 'Home Visit Artist Service (Delivery: 20–25 Days)'
      : selectedShiprocketCourier?.courier_name 
      ? `${selectedShiprocketCourier.courier_name} (via Shiprocket)`
      : (shippingMethod === 'express' ? 'BlueDart Express Air (via Shiprocket)' : shippingMethod === 'instant' ? 'Shadowfax Hyperlocal (via Shiprocket)' : 'Delhivery Surface (via Shiprocket)');

    const newOrder: StoreOrder = {
      id: 'ord-' + Date.now(),
      orderNumber: orderNum,
      invoiceNumber: invNum,
      customerId: userProfile?.id || 'guest-' + Date.now(),
      customerName: shippingAddress.fullName,
      customerEmail: shippingAddress.email,
      customerPhone: shippingAddress.phone,
      shippingAddress,
      billingAddress: shippingAddress,
      items: orderItemsSnapshot,
      itemCount: cartItemCount,
      subtotal: cartSubtotal,
      discountAmount,
      appliedCouponCode: appliedCoupon?.code,
      shippingFee,
      shippingMethod,
      taxAmountGst: gstTaxAmount,
      totalAmount: cartGrandTotal,
      onlineAmountPaid: castingAdvancePaymentBreakdown.isAdvanceSplit
        ? castingAdvancePaymentBreakdown.amountPayableNow
        : cartGrandTotal,
      advanceAmountPaid: castingAdvancePaymentBreakdown.isAdvanceSplit
        ? castingAdvancePaymentBreakdown.amountPayableNow
        : undefined,
      balanceDueOnDelivery: castingAdvancePaymentBreakdown.isAdvanceSplit
        ? castingAdvancePaymentBreakdown.balanceDueOnDelivery
        : 0,
      splitSettlement: castingAdvancePaymentBreakdown.isAdvanceSplit
        ? {
            vendorSplitAmount: castingAdvancePaymentBreakdown.vendorSplitSettlement,
            vernuntCommissionAmount: castingAdvancePaymentBreakdown.vernuntCommission,
            status: 'razorpay_route_split_recorded',
          }
        : undefined,
      paymentMethod: method,
      paymentStatus: status,
      paymentReferenceId: referenceId,
      orderStatus: 'processing',
      statusHistory: [
        {
          status: 'pending',
          timestamp: new Date().toLocaleString(),
          note: method === 'COD' ? 'Order placed via Cash on Delivery.' : `Paid via ${method} (Gateway Ref: ${referenceId}). ${notes}`
        },
        {
          status: 'processing',
          timestamp: new Date().toLocaleString(),
          note: `Manifested on Shiprocket Logistics Engine. AWB ${shiprocketAwb} assigned with ${courierCompany}.`
        }
      ],
      trackingNumber: shiprocketAwb,
      courierPartner: courierCompany,
      shiprocketAwb,
      shiprocketShipmentId: Math.floor(10000000 + Math.random() * 90000000),
      shiprocketStatus: 'AWB Assigned • Ready for Doorstep Pickup',
      shiprocketLabelUrl: `/api/shiprocket/label/${shiprocketAwb}`,
      shiprocketManifestUrl: `/api/shiprocket/manifest/${shiprocketAwb}`,
      placedAt: new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      canCancel: true,
      canReturn: false
    };

    // Record atomic coupon redemption on backend ledger
    if (appliedCoupon?.code) {
      redeemCouponOnServer({
        code: appliedCoupon.code,
        orderId: newOrder.id,
        channel: 'store',
        subtotal: cartSubtotal,
        customerEmail: shippingAddress.email || userProfile?.email,
      });
    }

    // Asynchronously create shipment in Shiprocket Logistics API
    ShiprocketClient.createShipment({
      order_id: orderNum,
      order_date: new Date().toISOString(),
      pickup_location: 'Vernunt-Bengaluru-Central-Hub',
      billing_customer_name: shippingAddress.fullName,
      billing_address: shippingAddress.addressLine1,
      billing_city: shippingAddress.city,
      billing_pincode: shippingAddress.pincode,
      billing_state: shippingAddress.state,
      billing_country: 'India',
      billing_email: shippingAddress.email,
      billing_phone: shippingAddress.phone,
      shipping_is_billing: true,
      order_items: cart.map(it => ({
        name: it.product.name,
        sku: it.product.sku || 'VRN-SKU',
        units: it.quantity,
        selling_price: it.unitPrice,
        hsn: it.product.hsnCode || '950300'
      })),
      payment_method: method === 'COD' ? 'COD' : 'Prepaid',
      sub_total: cartGrandTotal,
      length: 20,
      breadth: 15,
      height: 10,
      weight: 0.5,
      awb_code: shiprocketAwb,
      courier_name: courierCompany
    }).catch(console.warn);

    const updatedOrders = [newOrder, ...orders];
    setOrders(updatedOrders);
    saveStoredOrders(updatedOrders);

    // Update multi-vendor earnings
    try {
      const currentVendors = getStoredVendors();
      let vendorsChanged = false;
      const updatedVendors = currentVendors.map(v => {
        const vendorItems = newOrder.items.filter(it => it.product.vendorId === v.id || it.product.vendorSlug === v.slug || it.product.brand === v.storeName);
        if (vendorItems.length > 0) {
          const vendorGross = vendorItems.reduce((acc, it) => acc + it.totalPrice, 0);
          const commission = Math.round((vendorGross * (v.commissionRate || storeSettings.globalCommissionRate || 10)) / 100);
          const netEarnings = vendorGross - commission;
          vendorsChanged = true;
          return {
            ...v,
            balance: v.balance + netEarnings,
            totalEarnings: v.totalEarnings + netEarnings,
            totalSales: v.totalSales + vendorGross,
            totalOrders: v.totalOrders + 1
          };
        }
        return v;
      });

      if (vendorsChanged) {
        setVendors(updatedVendors);
        saveStoredVendors(updatedVendors);
      }
    } catch (e) {
      console.error('Vendor balance distribution error:', e);
    }

    // Deduct stock atomically & persist 1-per-user purchase record
    const soldItems = orderItemsSnapshot.map((it) => ({
      productId: it.productId,
      variationId: it.selectedVariation?.id,
      quantity: it.quantity,
      productName: it.product.name,
    }));
    if (method !== 'GooglePayDirect') {
      CommerceApiClient.deductStock(soldItems, newOrder.id).catch(console.warn);
    }
    CommerceApiClient.recordPurchase({ order: newOrder }).catch(console.warn);
    const newlyPurchasedLimitedIds = orderItemsSnapshot
      .filter((it) => isSinglePerUserProduct(it.product))
      .map((it) => it.productId);
    if (newlyPurchasedLimitedIds.length > 0) {
      setServerBlockedLimitedIds((prev) => Array.from(new Set([...prev, ...newlyPurchasedLimitedIds])));
    }
    setProducts((prevProds) => {
      const nextProds = prevProds.map((p) => {
        if (p.isServiceBookingProduct || p.manageStock === false) return p;
        const orderedQty = orderItemsSnapshot
          .filter((it) => it.productId === p.id)
          .reduce((sum, it) => sum + (it.quantity || 1), 0);
        if (orderedQty <= 0) return p;
        const remaining = Math.max(0, Number(p.stockQuantity ?? 0) - orderedQty);
        return {
          ...p,
          stockQuantity: remaining,
          stockStatus: remaining > 0 ? ('instock' as const) : ('outofstock' as const),
        };
      });
      saveStoredProducts(nextProds);
      return nextProds;
    });

    // 1. Dispatch Real Product Purchase Confirmation Email via Firebase Email Engine
    sendProductPurchaseEmail(newOrder).then(res => {
      if (res.success) {
        console.log(`[VernuntStore] ✓ Purchase confirmation email sent to ${newOrder.customerEmail}`);
      }
    }).catch(console.warn);

    // 2. If paid online, dispatch official Payment Receipt & Tax Invoice Email; if pending/COD, send Payment Pending Email
    if (status === 'paid' && method !== 'COD') {
      sendProductPaymentReceiptEmail(newOrder).then(res => {
        if (res.success) {
          console.log(`[VernuntStore] ✓ Payment receipt email sent to ${newOrder.customerEmail}`);
        }
      }).catch(console.warn);
    } else if (status === 'pending' && newOrder.customerEmail && newOrder.customerEmail.includes('@')) {
      dispatchEmailNotification({
        toEmail: newOrder.customerEmail,
        recipientName: newOrder.customerName,
        type: 'payment_pending',
        details: {
          orderNumber: newOrder.orderNumber,
          itemTitle: `Store Order #${newOrder.orderNumber} (${newOrder.itemCount} item${newOrder.itemCount === 1 ? '' : 's'})`,
          amount: newOrder.totalAmount,
          paymentMethod: method === 'COD' ? 'Cash on Delivery (Pay at Doorstep)' : method
        }
      }).catch(() => {});
    }

    // 3. Post-payment vendor disclosure + Dual Email & SMS alerts (strictly ONLY when payment succeeds!)
    if (status === 'paid' && hasServiceBookingOrder) {
      fetch('/api/marketplace/service-bookings/confirm-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: newOrder.orderNumber,
          paymentReferenceId: referenceId,
          razorpayOrderId,
          customer: {
            name: shippingAddress.fullName || userProfile?.parentName || 'Vernunt Customer',
            email: shippingAddress.email || userProfile?.email || '',
            phone: shippingAddress.phone || userProfile?.phone || userProfile?.phoneNumber || '',
          },
          shippingAddress,
          totalAmount: newOrder.totalAmount,
          advanceAmountPaid: newOrder.advanceAmountPaid ?? newOrder.totalAmount,
          balanceDueOnDelivery: newOrder.balanceDueOnDelivery ?? 0,
          items: orderItemsSnapshot.map((it) => ({
            productId: it.productId,
            productName: it.product.name,
            selectedPackage:
              it.selectedAttributes?.['Casting Package'] ||
              Object.values(it.selectedAttributes || {}).join(', ') ||
              'Standard Package',
            deliveryWindowLabel: it.product.deliveryWindowLabel || '20–25 Days',
            serviceBooking: it.serviceBooking,
          })),
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data?.success && Array.isArray(data.revealedVendorContacts) && data.revealedVendorContacts.length > 0) {
            const revealed: RevealedVendorContact[] = data.revealedVendorContacts;
            setCompletedOrder((prev) =>
              prev && prev.id === newOrder.id ? { ...prev, revealedVendorContacts: revealed } : prev
            );
            setOrders((prev) => {
              const next = prev.map((o) =>
                o.id === newOrder.id ? { ...o, revealedVendorContacts: revealed } : o
              );
              saveStoredOrders(next);
              return next;
            });
          }
        })
        .catch((err) => {
          console.warn('[VernuntStore] Service booking vendor reveal notice:', err);
        });
    }

    setCompletedOrder(newOrder);
    setCart([]);
    setIsProcessingPayment(false);
    setCheckoutStep(4); // Success screen
    showToast(method === 'COD' 
      ? 'COD Order placed! Confirmation email sent to your inbox 📦' 
      : hasServiceBookingOrder
        ? '50% Advance Paid! Vendor contact unlocked & sent via Email & SMS 🎉'
        : 'Payment successful! Order & tax receipt emailed 🎉');
  };

  const launchDirectGpayApp = (gpayUrl: string, upiFallbackUrl: string) => {
    try {
      const link = document.createElement('a');
      link.href = gpayUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      const isMobileUa = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      if (isMobileUa && upiFallbackUrl) {
        window.setTimeout(() => {
          if (document.visibilityState === 'visible') {
            try {
              const fb = document.createElement('a');
              fb.href = upiFallbackUrl;
              fb.style.display = 'none';
              document.body.appendChild(fb);
              fb.click();
              document.body.removeChild(fb);
            } catch {
              // ignore
            }
          }
        }, 700);
      }
      setGpayAppOpenedNotice(true);
    } catch {
      setGpayAppOpenedNotice(false);
    }
  };

  // Verify customer's post-transaction Direct Google Pay UTR / UPI Ref before placing order
  const handleVerifyDirectGpayAndPlaceOrder = async () => {
    if (!directGpaySession) return;
    setIsVerifyingDirectGpay(true);
    setDirectGpayVerifyError(null);
    try {
      const res = await fetch('/api/payments/direct-gpay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: directGpaySession.sessionId,
          utrNumber: directGpayUtrInput.trim(),
          payerUpiId: directGpayPayerUpiInput.trim(),
          customerId: userProfile?.id || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.verified) {
        setDirectGpayVerifyError(
          data?.error || 'Google Pay transaction could not be verified yet. Please check your 12-digit UPI Ref / UTR number.'
        );
        return;
      }

      const verifiedUtr = data.utrNumber || directGpayUtrInput.trim();
      setDirectGpaySession(null);
      completeOrder(
        'GooglePayDirect',
        verifiedUtr,
        'paid',
        `Direct Google Pay UPI Verified (Paid ₹${data.amountRupees} to ${DIRECT_GPAY_PHONE_DISPLAY} · Session Ref: ${data.txnRef} · UTR: ${verifiedUtr})`
      );
    } catch (err: any) {
      setDirectGpayVerifyError(err?.message || 'Unable to verify Google Pay payment right now. Please retry.');
    } finally {
      setIsVerifyingDirectGpay(false);
    }
  };

  // Execute Order Placement via Direct GPay, Online Gateway, or COD
  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setStockCheckError(null);

    // Enforce Bangalore & Bangalore Rural serviceability for Kids 3D Casting at checkout too
    if (hasCastingBookingInCart && castingTravelCalculation && !castingTravelCalculation.serviceable) {
      showToast('⚠️ Kids 3D Casting is available only in Bangalore & Bangalore Rural (560xxx / 561xxx / 562xxx).');
      return;
    }

    // Enforce 1-book-per-user limit before initiating payment
    const limitedCartItems = cart.filter((it) => isSinglePerUserProduct(it.product));
    if (limitedCartItems.length > 0) {
      const overQtyItem = limitedCartItems.find((it) => it.quantity > 1);
      if (overQtyItem) {
        const msg = `Limit exceeded: Only 1 copy of "${overQtyItem.product.name}" is allowed per user.`;
        setStockCheckError(msg);
        showToast(`⚠️ ${msg}`);
        return;
      }
      const priorPurchase = limitedCartItems.find((it) =>
        hasPurchasedLimitedProduct(it.productId, {
          customerId: userProfile?.id,
          phone: shippingAddress.phone || userProfile?.phone || userProfile?.phoneNumber,
          email: shippingAddress.email || userProfile?.email,
        })
      );
      if (priorPurchase) {
        const msg = `You have already purchased "${priorPurchase.product.name}". Only 1 book is allowed per user.`;
        setStockCheckError(msg);
        showToast(`⚠️ ${msg}`);
        return;
      }
    }

    // Check live stock availability & 1-per-user eligibility right when the customer pays (no 10-minute hold)
    setIsCheckingPaymentStock(true);
    try {
      const stockPayload = cart.map((it) => ({
        productId: it.productId,
        variationId: it.selectedVariation?.id,
        quantity: it.quantity,
        productName: it.product.name,
      }));
      const customerIdentity = {
        userId: userProfile?.id,
        phone: shippingAddress.phone || userProfile?.phone || userProfile?.phoneNumber || '',
        email: shippingAddress.email || userProfile?.email || '',
      };
      const liveCheck = await CommerceApiClient.checkStock(stockPayload, customerIdentity);
      if (!liveCheck.available) {
        const msg = liveCheck.error || 'One or more items in your cart are currently out of stock.';
        setStockCheckError(msg);
        showToast(`⚠️ ${msg}`);
        setIsCheckingPaymentStock(false);
        return;
      }
    } catch {
      const localShortage = cart.find((it) => {
        if (it.product.isServiceBookingProduct) return false;
        const catalogMatch = products.find((p) => p.id === it.productId) || it.product;
        if (catalogMatch.stockStatus === 'outofstock') return true;
        if (catalogMatch.manageStock !== false) {
          return Number(catalogMatch.stockQuantity ?? 0) < it.quantity;
        }
        return false;
      });
      if (localShortage) {
        const msg = `Sorry, "${localShortage.product.name}" does not have enough stock available.`;
        setStockCheckError(msg);
        showToast(`⚠️ ${msg}`);
        setIsCheckingPaymentStock(false);
        return;
      }
    } finally {
      setIsCheckingPaymentStock(false);
    }

    // Handle Direct Google Pay UPI Checkout (No Payment Gateway — Direct Credit to +918073749074)
    if (paymentMethod === 'GooglePayDirect') {
      setIsProcessingPayment(true);
      setDirectGpayVerifyError(null);
      try {
        const res = await fetch('/api/payments/direct-gpay/create-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: cart.map((it) => ({
              productId: it.productId,
              quantity: it.quantity,
            })),
            shippingAddress,
            customer: {
              userId: userProfile?.id || '',
              name: shippingAddress.fullName || userProfile?.parentName || 'Vernunt Customer',
              email: shippingAddress.email || userProfile?.email || '',
              phone: shippingAddress.phone || userProfile?.phone || userProfile?.phoneNumber || '',
            },
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          if (data?.error) setStockCheckError(data.error);
          showToast(data?.error || 'Could not initialize Direct Google Pay session.');
          setIsProcessingPayment(false);
          return;
        }
        setDirectGpaySession(data);
        setIsProcessingPayment(false);
        launchDirectGpayApp(data.gpayIntentUrl, data.upiIntentUrl);
        showToast(`Opening Google Pay for ₹${data.amountRupees}. Enter your 12-digit UPI Ref / UTR after paying to place order.`);
      } catch (err: any) {
        setIsProcessingPayment(false);
        showToast(err?.message || 'Unable to launch Google Pay right now.');
      }
      return;
    }

    // Handle Cash on Delivery (blocked for 50% advance casting bookings & Direct GPay items)
    if (paymentMethod === 'COD') {
      if (hasCastingBookingInCart) {
        showToast('50% online advance payment is required to confirm your Kids 3D Casting home visit.');
        setPaymentMethod('OnlineGateway');
        return;
      }
      if (hasDirectGpayProduct) {
        showToast('Please pay directly via Google Pay (UPI) to place this order.');
        setPaymentMethod('GooglePayDirect');
        return;
      }
      setIsProcessingPayment(true);
      setTimeout(() => {
        completeOrder('COD', `COD-${Date.now().toString().slice(-6)}`, 'pending', 'Customer will pay upon delivery.');
      }, 700);
      return;
    }

    const payableNowRupees = castingAdvancePaymentBreakdown.isAdvanceSplit
      ? castingAdvancePaymentBreakdown.amountPayableNow
      : cartGrandTotal;

    // If total payable is ₹0 (e.g. 100% coupon discount), complete directly
    if (payableNowRupees === 0) {
      setIsProcessingPayment(true);
      setTimeout(() => {
        completeOrder(
          'Complimentary',
          `ORD-ZERO-${Date.now().toString().slice(-8)}`,
          'paid',
          'Zero-cost complimentary order completed directly'
        );
      }, 500);
      return;
    }

    // Handle Direct Online Payment Processing via Live Bank-Verified Razorpay Checkout (Google Pay / UPI-First)
    setIsProcessingPayment(true);

    try {
      const amountInPaise = Math.max(100, Math.round(payableNowRupees * 100));
      const receiptId = `rcpt_${Date.now().toString().slice(-8)}`;

      const customerEmail = shippingAddress.email || userProfile?.email || 'customer@vernunt.com';
      const rawPhone = shippingAddress.phone || userProfile?.phone || userProfile?.phoneNumber || '9876543210';
      const customerContact = rawPhone.replace(/\D/g, '').slice(-10) || '9876543210';
      const customerName = shippingAddress.fullName || userProfile?.parentName || 'Parent Customer';

      openRazorpayCheckout({
        amountInPaise,
        currency: 'INR',
        channel: 'store',
        name: 'Vernunt Store',
        description: castingAdvancePaymentBreakdown.isAdvanceSplit
          ? `50% Advance Booking — Kids 3D Casting (Balance ₹${castingAdvancePaymentBreakdown.balanceDueOnDelivery.toLocaleString('en-IN')} on delivery)`
          : `Order checkout for ${cart.length} item(s)`,
        receipt: receiptId,
        customer: {
          name: customerName,
          email: customerEmail,
          contact: customerContact,
        },
        notes: {
          order_type: hasCastingBookingInCart ? 'casting_50_advance_split' : 'store_purchase',
          shipping_city: shippingAddress.city || 'Bangalore',
          pincode: shippingAddress.pincode || '560034',
          ...(castingAdvancePaymentBreakdown.isAdvanceSplit
            ? {
                total_order_inr: String(cartGrandTotal),
                advance_paid_inr: String(payableNowRupees),
                balance_on_delivery_inr: String(castingAdvancePaymentBreakdown.balanceDueOnDelivery),
              }
            : {}),
          ...(appliedCoupon?.code ? { coupon_code: appliedCoupon.code } : {}),
        },
        ...(castingAdvancePaymentBreakdown.isAdvanceSplit
          ? {
              splitPayment: {
                productIds: castingCartItems.map((it) => it.productId),
                totalOrderAmountRupees: cartGrandTotal,
                advancePercent: 50,
                vendorSplitPercent: 40,
                commissionPercent: 10,
              },
            }
          : {}),
        onSuccess: (verifyResult, paymentResponse) => {
          const methodLabel =
            paymentResponse.upi_app && paymentResponse.upi_app !== 'google_pay'
              ? 'UPI Payment (Bank Verified)'
              : paymentResponse.method === 'upi' || paymentResponse.upi_app === 'google_pay'
                ? 'Google Pay / UPI (Bank Verified)'
                : 'Razorpay Checkout (Bank Verified)';
          const rrnNote = verifyResult.bank_rrn || paymentResponse.bank_rrn
            ? ` · RRN: ${verifyResult.bank_rrn || paymentResponse.bank_rrn}`
            : '';
          completeOrder(
            methodLabel as PaymentMethod,
            paymentResponse.razorpay_payment_id,
            'paid',
            `Bank-verified via Razorpay (Order: ${paymentResponse.razorpay_order_id}${rrnNote})`,
            paymentResponse.razorpay_order_id
          );
        },
        onError: (err: any) => {
          console.error('[Razorpay Checkout Error]:', err);
          setIsProcessingPayment(false);

          const errReason = String(err?.reason || err?.description || err?.message || '');
          const isUserCancellation =
            errReason.toLowerCase().includes('cancel') ||
            errReason.toLowerCase().includes('dismiss') ||
            err?.code === 'PAYMENT_CANCELLED';

          if (isUserCancellation) {
            // User manually cancelled: DO NOT show COD modal
            showToast('Online payment was cancelled. You can retry paying online when ready.');
          } else if (hasCastingBookingInCart) {
            showToast(err?.description || err?.message || 'Payment could not be completed. Please retry online to confirm your 50% advance booking.');
          } else {
            // Technical or gateway failure during transaction: offer COD fallback + notify buyer by email
            setIsCodOffered(true);
            const failureReason = err?.description || err?.message || 'Technical or network issue with payment gateway. Order amount was not debited.';
            setPaymentFailureModal({
              show: true,
              reason: failureReason
            });
            if (customerEmail && customerEmail.includes('@')) {
              dispatchEmailNotification({
                toEmail: customerEmail,
                recipientName: customerName,
                type: 'payment_failed',
                details: {
                  itemTitle: `Vernunt Store Checkout (${cart.length} item${cart.length === 1 ? '' : 's'})`,
                  amount: payableNowRupees,
                  reason: failureReason
                }
              }).catch(() => {});
            }
          }
        },
        onDismiss: () => {
          console.log('[VernuntStore] Customer dismissed payment modal');
          setIsProcessingPayment(false);
          // User closed/cancelled modal: DO NOT show COD modal
          showToast('Payment window closed. You can retry paying online anytime.');
        }
      });
    } catch (error: any) {
      console.error('Payment processing error:', error);
      setIsProcessingPayment(false);

      const errMsg = String(error?.message || '');
      const isUserCancellation = errMsg.toLowerCase().includes('cancel');

      if (isUserCancellation) {
        showToast('Online payment was cancelled.');
      } else {
        // Technical error creating order or loading gateway: offer COD
        setIsCodOffered(true);
        setPaymentFailureModal({
          show: true,
          reason: error.message || 'Unable to connect to payment gateway due to a technical error.'
        });
      }
    }
  };

  // Handle Manual Order Cancellation by Customer
  const handleCancelOrderDirect = (orderId: string, reason: string = 'Cancelled by customer') => {
    let cancelledOrder: StoreOrder | undefined;

    const updated = orders.map(o => {
      if (o.id === orderId) {
        cancelledOrder = {
          ...o,
          orderStatus: 'cancelled' as const,
          paymentStatus: (o.paymentStatus === 'paid' ? 'refunded' : 'failed') as any,
          canCancel: false,
          statusHistory: [
            ...o.statusHistory,
            {
              status: 'cancelled' as const,
              timestamp: new Date().toLocaleString(),
              note: `Order cancelled. Reason: ${reason}`
            }
          ]
        };
        return cancelledOrder;
      }
      return o;
    });

    setOrders(updated);
    saveStoredOrders(updated);
    setOrderToCancel(null);

    // Dispatch Cancellation & Refund Email Notification
    if (cancelledOrder) {
      sendProductCancelledEmail(cancelledOrder, reason, {
        refundAmount: (cancelledOrder as StoreOrder).totalAmount,
        refundId: `RFND-CF-${Date.now().toString().slice(-8)}`
      }).then(res => {
        if (res.success) {
          console.log(`[VernuntStore] ✓ Cancellation email sent to ${(cancelledOrder as StoreOrder).customerEmail}`);
        }
      }).catch(console.warn);
    }

    showToast('Order cancelled. Refund & confirmation email sent to your inbox 📩');
  };

  // Local + AI Semantic Ranker
  const semanticSearchEvaluation = useMemo(() => {
    if (!searchQuery.trim()) return null;
    return semanticRankProducts(searchQuery, products, userProfile?.id);
  }, [searchQuery, products, userProfile?.id]);

  // Filtered Products Calculation (supports Typo-Tolerant Semantic Search + Visual Search)
  const filteredProducts = useMemo(() => {
    const aiMatchedOrder = new Map<string, number>();
    if (visualSearchResult?.matchedIds) {
      visualSearchResult.matchedIds.forEach((id, idx) => aiMatchedOrder.set(id, idx));
    } else if (aiSemanticMatch && aiSemanticMatch.query === searchQuery.trim()) {
      aiSemanticMatch.matchedIds.forEach((id, idx) => aiMatchedOrder.set(id, idx));
    }

    const localScoreMap = semanticSearchEvaluation?.scores || {};

    return localityProducts.filter(p => {
      // Visual Search Filter (when parent uploaded a toy/outfit image)
      if (visualSearchResult && visualSearchResult.matchedIds.length > 0) {
        if (!aiMatchedOrder.has(p.id)) return false;
      }

      // Semantic & Typo-Forgiving Search Filter
      if (searchQuery.trim()) {
        const hasLocalScore = (localScoreMap[p.id] || 0) > 0;
        const hasGeminiScore = aiMatchedOrder.has(p.id);
        if (!hasLocalScore && !hasGeminiScore) return false;
      }

      // Category
      if (selectedCategory !== 'all') {
        const catObj = categories.find(c => c.id === selectedCategory || c.slug === selectedCategory);
        if (catObj) {
          const matchCatName = p.category.toLowerCase() === catObj.name.toLowerCase();
          const matchCatId = p.category.toLowerCase() === catObj.id.toLowerCase();
          const matchCatSlug = p.category.toLowerCase() === (catObj.slug || '').toLowerCase();
          const matchIncludes = p.category.toLowerCase().includes(catObj.id.toLowerCase()) || p.category.toLowerCase().includes(catObj.name.toLowerCase());
          const matchSpecial = 
            (catObj.id === 'kids-clothing' && (p.category.toLowerCase().includes('clothing') || p.category.toLowerCase().includes('apparel'))) ||
            (catObj.id === 'kids-jewellery' && (p.category.toLowerCase().includes('jewel') || p.category.toLowerCase().includes('jewelry'))) ||
            (catObj.id === 'baby-care' && (p.category.toLowerCase().includes('care') || p.category.toLowerCase().includes('diaper') || p.category.toLowerCase().includes('lotion') || p.category.toLowerCase().includes('soap'))) ||
            (catObj.id === 'kids-food' && (p.category.toLowerCase().includes('food') || p.category.toLowerCase().includes('nutrition')));
          if (!matchCatName && !matchCatId && !matchCatSlug && !matchIncludes && !matchSpecial) {
            return false;
          }
        }
      }

      // Subcategory
      if (selectedSubcategory !== 'all') {
        if (!p.subcategory || p.subcategory.toLowerCase() !== selectedSubcategory.toLowerCase()) {
          return false;
        }
      }

      // Brand
      if (selectedBrand !== 'all') {
        if (!p.brand || p.brand.trim().toLowerCase() !== selectedBrand.toLowerCase()) {
          return false;
        }
      }

      // Age Group
      if (selectedAgeGroup !== 'all') {
        if (p.ageGroup !== 'all-ages' && p.ageGroup !== selectedAgeGroup) return false;
      }

      // Stock
      if (filterOnlyInStock && p.stockStatus !== 'instock') return false;

      // Deals
      if (filterOnlyDeals && (!p.onSale || (p.discountPercentage || 0) < 20)) return false;

      // Featured
      if (filterOnlyFeatured && !p.isFeatured) return false;

      // Highlighted
      if (filterOnlyHighlighted && !p.isHighlighted && !p.isBestSeller) return false;

      // Safe / Organic
      if (filterCertifiedSafe && !p.badges.some(b => b.includes('Safe') || b.includes('BIS') || b.includes('Organic') || b.includes('Non-Toxic') || b.includes('BPA') || b.includes('FSSAI') || b.includes('Preservative-Free'))) {
        return false;
      }

      return true;
    }).sort((a, b) => {
      // Visual search exact match ranking comes first
      if (visualSearchResult) {
        return (aiMatchedOrder.get(a.id) ?? 999) - (aiMatchedOrder.get(b.id) ?? 999);
      }

      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'bestselling') return (b.reviewCount || 0) - (a.reviewCount || 0);

      // When actively searching, rank by combined Gemini + local semantic personal relevance
      if (searchQuery.trim()) {
        const aAiRank = aiMatchedOrder.has(a.id) ? (100 - (aiMatchedOrder.get(a.id) || 0) * 4) : 0;
        const bAiRank = aiMatchedOrder.has(b.id) ? (100 - (aiMatchedOrder.get(b.id) || 0) * 4) : 0;
        const aScore = (localScoreMap[a.id] || 0) + aAiRank;
        const bScore = (localScoreMap[b.id] || 0) + bAiRank;
        if (bScore !== aScore) return bScore - aScore;
      }

      if (selectedLocality?.pincode || selectedLocality?.name) {
        const pin = selectedLocality?.pincode || '';
        const locName = (selectedLocality?.name || '').toLowerCase();
        const aMatches = (a.vendorLocality && a.vendorLocality.toLowerCase().includes(locName)) || (a.deliverablePincodes && a.deliverablePincodes.includes(pin)) ? 1 : 0;
        const bMatches = (b.vendorLocality && b.vendorLocality.toLowerCase().includes(locName)) || (b.deliverablePincodes && b.deliverablePincodes.includes(pin)) ? 1 : 0;
        if (bMatches !== aMatches) return bMatches - aMatches;
      }
      return (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    });
  }, [localityProducts, categories, searchQuery, selectedCategory, selectedSubcategory, selectedBrand, selectedAgeGroup, sortBy, filterOnlyInStock, filterOnlyDeals, filterCertifiedSafe, filterOnlyFeatured, filterOnlyHighlighted, selectedLocality, visualSearchResult, aiSemanticMatch, semanticSearchEvaluation]);

  return (
    <div className="w-full bg-slate-50 text-slate-900 pb-4 relative" id="vernunt-store-container">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold animate-bounce-short border border-slate-700">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Streamlined Store Header: Search, Track Orders, Wishlist, Cart & Categories */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-2.5">
          {/* Top Row: Search Input & Controls (Track Orders, Wishlist, Cart) */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search Input Bar + AI Visual Search Trigger */}
            <div className="flex-1 flex items-center gap-1.5">
              <div className="flex-1 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="AI semantic search (e.g. teething infant gift, wooden blocks...)"
                  value={searchQuery}
                  onChange={(e) => {
                    if (visualSearchResult) setVisualSearchResult(null);
                    setSearchQuery(e.target.value);
                  }}
                  className="w-full pl-9 sm:pl-10 pr-9 py-2 bg-slate-100 hover:bg-slate-100/80 focus:bg-white text-xs sm:text-sm text-slate-800 border border-slate-200 focus:border-rose-500 rounded-xl outline-hidden transition shadow-2xs font-medium"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setAiSemanticMatch(null);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <input
                ref={visualSearchInputRef}
                type="file"
                accept="image/*"
                onChange={handleVisualSearchFileSelect}
                className="hidden"
                aria-label="Upload toy or outfit photo for AI visual search"
              />
              <button
                type="button"
                onClick={() => visualSearchInputRef.current?.click()}
                disabled={isVisualSearching}
                className="shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                title="Upload a photo of any toy, outfit, or baby item to find matches in Vernunt Store"
              >
                <Camera className={`w-3.5 h-3.5 text-indigo-600 ${isVisualSearching ? 'animate-pulse' : ''}`} />
                <span className="hidden md:inline">{isVisualSearching ? 'Scanning...' : 'Visual Search'}</span>
              </button>
            </div>

            {/* Track Orders & Wishlist */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveView('orders')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  activeView === 'orders'
                    ? 'bg-rose-50 border-rose-400 text-rose-800 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
                title="Track Orders"
              >
                <Package className="w-3.5 h-3.5 text-rose-600" />
                <span className="hidden sm:inline">Track Orders</span>
                {orders.length > 0 && (
                  <span className="bg-rose-100 text-rose-800 text-[10px] font-black px-1.5 py-0.2 rounded-full font-mono">
                    {orders.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView('wishlist')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  activeView === 'wishlist'
                    ? 'bg-rose-50 border-rose-400 text-rose-800 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
                title="View Wishlist"
              >
                <Heart className={`w-3.5 h-3.5 ${wishlist.length > 0 ? 'text-rose-600 fill-rose-600' : 'text-slate-500'}`} />
                <span className="hidden sm:inline">Wishlist</span>
                {wishlist.length > 0 && (
                  <span className="bg-rose-100 text-rose-800 text-[10px] font-black px-1.5 py-0.2 rounded-full font-mono">
                    {wishlist.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-800 hover:to-rose-700 text-white text-xs font-extrabold shadow-sm transition active:scale-95 cursor-pointer"
                title="View Cart & Checkout"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Cart</span>
                <span className="bg-white/25 px-1.5 py-0.2 rounded-full text-[10px] font-mono">
                  {cartItemCount}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Categories Bar */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2">
          <div className="w-full flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedSubcategory('all');
                setActiveView('shop');
              }}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer select-none ${
                selectedCategory === 'all'
                  ? 'bg-rose-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200/80 hover:bg-slate-100'
              }`}
            >
              <span>✨</span>
              <span>All Categories</span>
            </button>
            {categories.filter(c => c.id !== 'all').map(cat => {
              const isSelected = selectedCategory === cat.id;
              const catProdCount = products.filter(p => 
                p.category.toLowerCase() === cat.name.toLowerCase() || 
                p.category.toLowerCase().includes(cat.id.toLowerCase()) ||
                p.category.toLowerCase() === cat.id.toLowerCase() ||
                (cat.id === 'kids-clothing' && (p.category.toLowerCase().includes('clothing') || p.category.toLowerCase().includes('apparel'))) ||
                (cat.id === 'kids-jewellery' && (p.category.toLowerCase().includes('jewel') || p.category.toLowerCase().includes('jewelry'))) ||
                (cat.id === 'baby-care' && (p.category.toLowerCase().includes('care') || p.category.toLowerCase().includes('diaper') || p.category.toLowerCase().includes('lotion') || p.category.toLowerCase().includes('soap'))) ||
                (cat.id === 'kids-food' && (p.category.toLowerCase().includes('food') || p.category.toLowerCase().includes('nutrition')))
              ).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    setSelectedSubcategory('all');
                    setActiveView('shop');
                  }}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer select-none ${
                    isSelected
                      ? 'bg-rose-700 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  <span>{cat.icon || '📦'}</span>
                  <span>{cat.name}</span>
                  {catProdCount > 0 && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                      isSelected ? 'bg-rose-800 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {catProdCount}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Brand Quick Filter Dropdown in Top Store Bar */}
            {availableBrands.length > 0 && (
              <div className="shrink-0 flex items-center gap-1.5 pl-2 ml-auto border-l border-slate-200">
                <Tag className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <select
                  aria-label="Filter shop by brand"
                  value={selectedBrand}
                  onChange={(e) => {
                    setSelectedBrand(e.target.value);
                    setActiveView('shop');
                    if (e.target.value !== 'all') {
                      setCategoryViewMode('grid');
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-rose-600 cursor-pointer"
                >
                  <option value="all">All Brands ({availableBrands.length})</option>
                  {availableBrands.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="w-full px-2 sm:px-4 lg:px-6 py-6">
        {/* ========================================================================= */}
        {/* VIEW 1: SHOP CATALOG                                                      */}
        {/* ========================================================================= */}
        {activeView === 'shop' && (
          <div className="space-y-6 animate-fade-in">
            {/* Clear Seller Access Bar: All Users (Pre-Owned / Swap / Rent) vs Brands (Vendor Onboarding for New Products) */}
            <div className="bg-slate-900 text-white rounded-2xl px-4 sm:px-5 py-3.5 border border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-extrabold tracking-tight text-white">
                  Have kids products to list?
                </p>
                <p className="text-[11px] sm:text-xs text-slate-300">
                  Anyone can post <strong className="text-emerald-300">Pre-Owned, Swap &amp; Rent</strong> items free with AI photo auto-fill. <strong className="text-amber-300">New &amp; Shop</strong> items require Vendor Onboarding.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      sessionStorage.setItem('vernunt_open_list_modal', '1');
                    } catch {
                      // ignore storage failure
                    }
                    onNavigateToTab?.('swap_rent');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Sell / Swap Used (Free)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('vendor_dashboard')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold transition cursor-pointer"
                >
                  <Building className="w-3.5 h-3.5 text-amber-300" />
                  Sell New (Vendor Onboarding)
                </button>
              </div>
            </div>

            {/* Visual CMS Admin Custom Blocks for Store Page */}
            <PageCustomBlocksSection pageId="store" isAdmin={userProfile?.userRole === 'Admin'} />

            {/* Medium Size Product Categories Section */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg">🛍️</span>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 font-serif">
                    Explore Categories
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-slate-400">
                  {categories.length} Departments
                </span>
              </div>

              {/* Horizontal / Grid Medium Icon Cards */}
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5 sm:gap-3.5">
                {categories.map((cat) => {
                  const isSelected = selectedCategory === cat.id;
                  const catProdCount = products.filter(p => isProductInCat(p, cat)).length;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        if (selectedCategory === cat.id) {
                          setSelectedCategory('all');
                        } else {
                          setSelectedCategory(cat.id);
                        }
                      }}
                      className={`flex flex-col items-center justify-center p-2.5 sm:p-3 rounded-2xl border transition-all duration-200 cursor-pointer text-center group ${
                        isSelected 
                          ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-400/40 shadow-xs' 
                          : 'bg-slate-50/70 hover:bg-slate-100/90 border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-2xl sm:text-3xl shadow-2xs group-hover:scale-105 transition">
                        {cat.icon || '🧸'}
                      </div>
                      <span className={`text-[11px] sm:text-xs font-bold mt-2 leading-snug text-center break-words w-full ${
                        isSelected ? 'text-rose-900 font-black' : 'text-slate-800'
                      }`}>
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minimal & Product-Focused Easy Shipping & Pincode Bar */}
            <div className="bg-slate-900 text-white rounded-2xl p-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-md border border-slate-800">
              <div className="flex items-center gap-3 text-xs flex-wrap">
                <span className="text-slate-300 flex items-center gap-1 font-bold">
                  <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Free Express Delivery on Orders &gt; ₹499</span>
                </span>
                <span className="text-slate-600 hidden sm:inline">|</span>
                <span className="text-slate-300 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>100% Non-Toxic Child Safe</span>
                </span>
              </div>

              {/* Quick Pincode Checker */}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400 text-[11px] hidden sm:inline">Deliver to PIN:</span>
                <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
                  <input
                    type="text"
                    maxLength={6}
                    value={quickPinInput}
                    onChange={(e) => setQuickPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN code"
                    className="w-16 px-2 py-1 text-xs font-mono font-bold bg-transparent text-white outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (quickPinInput.length === 6) {
                        setQuickPinResult(`⚡ Deliver to ${quickPinInput}: Tomorrow by 2 PM · BlueDart Express · COD Available`);
                      } else {
                        setQuickPinResult('Please enter a valid 6-digit PIN code.');
                      }
                    }}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-md text-[11px] transition cursor-pointer"
                  >
                    Check
                  </button>
                </div>
                <span className="text-[11px] text-amber-300 font-semibold truncate max-w-[260px] hidden md:inline">
                  {quickPinResult}
                </span>
              </div>
            </div>

            {/* AI Visual Search Result Header Banner */}
            {visualSearchResult && (
              <div className="bg-white border border-indigo-200 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  {visualSearchPreviewUrl && (
                    <img
                      src={visualSearchPreviewUrl}
                      alt="Uploaded visual search item"
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                        Visual Search Match
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="text-xs font-bold text-slate-900">{visualSearchResult.detectedItem}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{visualSearchResult.visualRationale}</p>
                    <p className="text-[11px] text-slate-500">
                      Detected Category: <strong className="text-slate-800">{visualSearchResult.detectedCategory}</strong>
                      {visualSearchResult.suggestedAgeLabel ? ` · ${visualSearchResult.suggestedAgeLabel}` : ''}
                      {visualSearchResult.detectedColors?.length > 0 ? ` · Palette: ${visualSearchResult.detectedColors.join(', ')}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVisualSearchResult(null);
                    setVisualSearchPreviewUrl(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
                >
                  Clear Visual Search
                </button>
              </div>
            )}

            {/* AI Semantic Search Intent Strip */}
            {searchQuery.trim().length >= 2 && (semanticSearchEvaluation?.typoCorrectedUsed || aiSemanticMatch?.interpretedIntent || isAiSearching) && (
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <Sparkles className={`w-3.5 h-3.5 text-rose-600 shrink-0 ${isAiSearching ? 'animate-spin' : ''}`} />
                  <span>
                    {isAiSearching
                      ? 'Understanding natural language intent across store catalog...'
                      : aiSemanticMatch?.interpretedIntent || 'Typo-tolerant AI semantic matching applied to catalog.'}
                  </span>
                </div>
                {aiSemanticMatch?.correctedQuery && aiSemanticMatch.correctedQuery.toLowerCase() !== searchQuery.trim().toLowerCase() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery(aiSemanticMatch.correctedQuery)}
                    className="text-rose-700 font-bold hover:underline cursor-pointer"
                  >
                    Did you mean "{aiSemanticMatch.correctedQuery}"?
                  </button>
                )}
              </div>
            )}

            {/* When in Showcase mode (selectedCategory === 'all' && selectedBrand === 'all' && !searchQuery && !visualSearchResult && storeLayoutMode === 'showcase') */}
            {selectedCategory === 'all' && selectedBrand === 'all' && !searchQuery && !visualSearchResult && storeLayoutMode === 'showcase' ? (
              <div className="space-y-8 animate-fade-in">
                {/* 0. Lifecycle-Based Next Stage Product Recommendations (Strictly Parent Account Only) */}
                {lifecycleRecs.recommendations.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-rose-600" />
                          <h3 className="text-sm sm:text-base font-black text-slate-900">
                            Lifecycle Picks: {lifecycleRecs.nextStageLabel}
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Stage: <strong className="text-slate-700">{lifecycleRecs.stageLabel}</strong> · {lifecycleRecs.basisSummary}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-800 shrink-0">
                        Parent-Account AI (Zero Child Profiling)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                      {lifecycleRecs.recommendations.map(({ product, reason }) => (
                        <div
                          key={product.id}
                          onClick={() => handleOpenProduct(product)}
                          className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/40 hover:bg-white hover:border-rose-300 transition cursor-pointer flex flex-col justify-between gap-2"
                        >
                          <div>
                            <img
                              src={getOptimizedImageUrl(product.featuredImage, 360, 76)}
                              alt={product.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-24 object-cover rounded-lg border border-slate-100 mb-2 bg-slate-100"
                            />
                            <h4 className="font-bold text-xs text-slate-900 line-clamp-1">{product.name}</h4>
                            <p className="text-[10px] text-slate-500 line-clamp-2 mt-0.5">{reason}</p>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                            <span className={`font-mono font-bold text-xs ${product.price === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                              {product.price === 0 ? 'FREE' : `₹${product.price}`}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddToCart(product, 1, {}, true);
                              }}
                              className="px-2 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-bold cursor-pointer"
                            >
                              + Add
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 1. Featured Products Carousel */}
                <ProductCarouselSection
                  icon={<Sparkles className="w-5 h-5 text-purple-600" />}
                  title="Featured Products"
                  badgeText="Handpicked For Kids"
                  products={featuredProducts}
                  cart={cart}
                  wishlist={wishlist}
                  onOpenProduct={handleOpenProduct}
                  onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                  onUpdateQuantity={handleUpdateQuantity}
                  onToggleWishlist={handleToggleWishlist}
                  onSeeAll={() => {
                    setFilterOnlyFeatured(true);
                    setFilterOnlyDeals(false);
                    setFilterOnlyHighlighted(false);
                    setStoreLayoutMode('grid');
                  }}
                  badgeType="featured"
                  isAdmin={isEffectiveAdmin}
                  onToggleFeatured={handleToggleProductFeatured}
                  onToggleHighlighted={handleToggleProductHighlighted}
                />

                {/* 2. Top Deals & Discounts Carousel (Sorted strictly by Highest Discount!) */}
                <ProductCarouselSection
                  icon={<span className="text-xl">🔥</span>}
                  title="Top Deals & Discounts"
                  badgeText="Highest Savings"
                  products={topDiscountProducts}
                  cart={cart}
                  wishlist={wishlist}
                  onOpenProduct={handleOpenProduct}
                  onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                  onUpdateQuantity={handleUpdateQuantity}
                  onToggleWishlist={handleToggleWishlist}
                  onSeeAll={() => {
                    setFilterOnlyDeals(true);
                    setFilterOnlyFeatured(false);
                    setFilterOnlyHighlighted(false);
                    setSortBy('price-low');
                    setStoreLayoutMode('grid');
                  }}
                  badgeType="discount"
                  isAdmin={isEffectiveAdmin}
                  onToggleFeatured={handleToggleProductFeatured}
                  onToggleHighlighted={handleToggleProductHighlighted}
                />

                {/* 3. Highlighted & Spotlight Products Carousel */}
                <ProductCarouselSection
                  icon={<Star className="w-5 h-5 text-amber-500 fill-amber-500" />}
                  title="Highlighted Products"
                  badgeText="Parent Favorites"
                  products={highlightedProducts}
                  cart={cart}
                  wishlist={wishlist}
                  onOpenProduct={handleOpenProduct}
                  onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                  onUpdateQuantity={handleUpdateQuantity}
                  onToggleWishlist={handleToggleWishlist}
                  onSeeAll={() => {
                    setFilterOnlyHighlighted(true);
                    setFilterOnlyFeatured(false);
                    setFilterOnlyDeals(false);
                    setStoreLayoutMode('grid');
                  }}
                  badgeType="highlighted"
                  isAdmin={isEffectiveAdmin}
                  onToggleFeatured={handleToggleProductFeatured}
                  onToggleHighlighted={handleToggleProductHighlighted}
                />

                {/* 4. Carousels for Each Category Department with Subcategories */}
                <div className="pt-4 border-t border-slate-200/80 space-y-8">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-black text-base sm:text-lg text-slate-900 flex items-center gap-2">
                        <span>🏷️ Explore By Category</span>
                      </h4>
                      <p className="text-xs text-slate-500">Horizontal quick-browse through all developmental departments and subcategories</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStoreLayoutMode('categories')}
                      className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      View All Departments →
                    </button>
                  </div>

                  {categories.filter(c => c.id !== 'all').map(cat => {
                    const catProds = products.filter(p => isProductInCat(p, cat));
                    if (catProds.length === 0) return null;
                    const activeSub = categoryCarouselSubcategories[cat.id] || 'all';
                    const filteredBySub = activeSub === 'all'
                      ? catProds
                      : catProds.filter(p => 
                          (p.subcategory && p.subcategory.toLowerCase() === activeSub.toLowerCase()) || 
                          (p.tags && p.tags.some(t => t.toLowerCase() === activeSub.toLowerCase()))
                        );
                    return (
                      <ProductCarouselSection
                        key={cat.id}
                        icon={<span>{cat.icon || '📦'}</span>}
                        title={cat.name}
                        badgeText={cat.ageRange ? `Ages ${cat.ageRange}` : undefined}
                        products={filteredBySub.length > 0 ? filteredBySub : catProds}
                        cart={cart}
                        wishlist={wishlist}
                        onOpenProduct={handleOpenProduct}
                        onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                        onUpdateQuantity={handleUpdateQuantity}
                        onToggleWishlist={handleToggleWishlist}
                        onSeeAll={() => {
                          setSelectedCategory(cat.id);
                          setSelectedSubcategory(activeSub);
                          setCategoryViewMode('carousel');
                          setStoreLayoutMode('grid');
                        }}
                        subcategories={cat.subcategories}
                        selectedSubcategory={activeSub}
                        onSelectSubcategory={(sub) => {
                          setCategoryCarouselSubcategories(prev => ({ ...prev, [cat.id]: sub }));
                        }}
                        badgeType="auto"
                        isAdmin={isEffectiveAdmin}
                        onToggleFeatured={handleToggleProductFeatured}
                        onToggleHighlighted={handleToggleProductHighlighted}
                      />
                    );
                  })}
                </div>

                {/* 5. All Products Quick-Browse Carousel */}
                <div className="pt-4 border-t border-slate-200/80">
                  <ProductCarouselSection
                    icon={<span className="text-xl">📦</span>}
                    title="All Catalog Products"
                    badgeText="Quick Browse"
                    products={products}
                    cart={cart}
                    wishlist={wishlist}
                    onOpenProduct={handleOpenProduct}
                    onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                    onUpdateQuantity={handleUpdateQuantity}
                    onToggleWishlist={handleToggleWishlist}
                    onSeeAll={() => {
                      setSelectedCategory('all');
                      setSelectedSubcategory('all');
                      setStoreLayoutMode('grid');
                    }}
                    badgeType="auto"
                    isAdmin={isEffectiveAdmin}
                    onToggleFeatured={handleToggleProductFeatured}
                    onToggleHighlighted={handleToggleProductHighlighted}
                  />
                </div>
              </div>
            ) : selectedCategory === 'all' && !searchQuery && storeLayoutMode === 'categories' ? (
              <div className="space-y-6 animate-fade-in">
                {/* Section Header */}
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                      <span>👶 Select a Department to Explore</span>
                    </h3>
                    <p className="text-xs text-slate-500">Click any category to view its curated catalog, subcategories and filter options</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStoreLayoutMode('showcase')}
                    className="text-xs text-rose-700 hover:underline font-bold hidden sm:inline cursor-pointer"
                  >
                    View Carousels →
                  </button>
                </div>

                {/* All Categories Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {categories.filter(c => c.id !== 'all').map(cat => {
                    const catProducts = products.filter(p => isProductInCat(p, cat));
                    return (
                      <div
                        key={cat.id}
                        onClick={() => {
                          setSelectedCategory(cat.id);
                          setSelectedSubcategory('all');
                          setStoreLayoutMode('grid');
                        }}
                        className="bg-white rounded-2xl border border-slate-200 hover:border-rose-400 hover:shadow-lg transition-all duration-200 p-5 flex flex-col justify-between group cursor-pointer relative overflow-hidden"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between">
                            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-2xl group-hover:scale-110 transition shrink-0">
                              {cat.icon || '📦'}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className="text-[10.5px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                                {cat.ageRange || 'All Ages'}
                              </span>
                              <span className="text-[10px] font-bold text-rose-700 font-mono">
                                {catProducts.length} Products
                              </span>
                            </div>
                          </div>

                          <div>
                            <h4 className="font-black text-base text-slate-900 group-hover:text-rose-700 transition">
                              {cat.name}
                            </h4>
                            <p className="text-xs text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                              {cat.description}
                            </p>
                          </div>

                          {/* Subcategories tags */}
                          {cat.subcategories && cat.subcategories.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {cat.subcategories.slice(0, 4).map(sub => (
                                <button
                                  key={sub}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedCategory(cat.id);
                                    setSelectedSubcategory(sub);
                                    setStoreLayoutMode('grid');
                                  }}
                                  className="text-[10px] bg-slate-100 hover:bg-rose-100 hover:text-rose-800 text-slate-700 font-bold px-2 py-0.5 rounded-md transition cursor-pointer"
                                >
                                  {sub === 'Boy' ? '👦 Boy' : sub === 'Girl' ? '👧 Girl' : sub}
                                </button>
                              ))}
                              {cat.subcategories.length > 4 && (
                                <span className="text-[10px] bg-slate-50 text-slate-400 font-bold px-1.5 py-0.5 rounded-md">
                                  +{cat.subcategories.length - 4} more
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="pt-4 mt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-rose-700 group-hover:translate-x-0.5 transition">
                          <span>Browse Collection</span>
                          <span>→</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* CATEGORY PRODUCT GRID VIEW: When a specific category is selected or search is active */
              <div className="space-y-6 animate-fade-in">
                {/* Category Header & Breadcrumbs */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Breadcrumbs & Back Button */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          setSelectedSubcategory('all');
                          setSearchQuery('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <span>← All Categories</span>
                      </button>
                      <span className="text-slate-300">/</span>
                      <span className="text-xs font-bold text-rose-700">
                        {categories.find(c => c.id === selectedCategory)?.name || (searchQuery ? `Search: "${searchQuery}"` : 'Catalog')}
                      </span>
                    </div>

                    <span className="text-xs text-slate-500 font-semibold">
                      Showing <strong className="text-slate-900">{filteredProducts.length}</strong> verified products
                    </span>
                  </div>

                  {/* Category Details Banner */}
                  {(() => {
                    const currentCat = categories.find(c => c.id === selectedCategory);
                    if (currentCat) {
                      return (
                        <div className="pt-2 border-t border-slate-100 space-y-3">
                          <div className="flex items-center gap-3">
                            <span className="text-3xl">{currentCat.icon}</span>
                            <div>
                              <h2 className="text-xl font-black text-slate-900">{currentCat.name}</h2>
                              <p className="text-xs text-slate-600">{currentCat.description}</p>
                            </div>
                            <span className="ml-auto text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 px-2.5 py-1 rounded-full hidden sm:inline">
                              Age Group: {currentCat.ageRange}
                            </span>
                          </div>

                          {/* Dedicated Boy & Girl Collection Selector for Kids Clothing */}
                          {currentCat.id === 'kids-clothing' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                              <button
                                type="button"
                                onClick={() => setSelectedSubcategory(selectedSubcategory.toLowerCase() === 'boy' ? 'all' : 'Boy')}
                                className={`p-3.5 rounded-xl border transition-all flex items-center justify-between cursor-pointer text-left ${
                                  selectedSubcategory.toLowerCase() === 'boy'
                                    ? 'bg-blue-50/90 border-blue-500 shadow-xs ring-2 ring-blue-200'
                                    : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-2xl shrink-0">
                                    👦
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-black text-sm text-slate-900">Boy Collection</span>
                                      {selectedSubcategory.toLowerCase() === 'boy' && (
                                        <span className="text-[10px] font-bold bg-blue-600 text-white px-2 py-0.5 rounded-full">Showing</span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500">T-shirts, festive kurta sets, hoodies & shorts</p>
                                  </div>
                                </div>
                                <span className="text-xs font-mono font-bold px-2 py-1 rounded-lg bg-blue-100/70 text-blue-800 shrink-0 ml-2">
                                  {products.filter(p => (p.category.toLowerCase().includes('clothing') || p.category.toLowerCase().includes('kids clothing')) && p.subcategory?.toLowerCase() === 'boy').length} Items
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setSelectedSubcategory(selectedSubcategory.toLowerCase() === 'girl' ? 'all' : 'Girl')}
                                className={`p-3.5 rounded-xl border transition-all flex items-center justify-between cursor-pointer text-left ${
                                  selectedSubcategory.toLowerCase() === 'girl'
                                    ? 'bg-rose-50/90 border-rose-500 shadow-xs ring-2 ring-rose-200'
                                    : 'bg-white border-slate-200 hover:border-rose-300 hover:bg-rose-50/40'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center text-2xl shrink-0">
                                    👧
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-black text-sm text-slate-900">Girl Collection</span>
                                      {selectedSubcategory.toLowerCase() === 'girl' && (
                                        <span className="text-[10px] font-bold bg-rose-600 text-white px-2 py-0.5 rounded-full">Showing</span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500">Twirl dresses, anarkalis, dungarees & sets</p>
                                  </div>
                                </div>
                                <span className="text-xs font-mono font-bold px-2 py-1 rounded-lg bg-rose-100/70 text-rose-800 shrink-0 ml-2">
                                  {products.filter(p => (p.category.toLowerCase().includes('clothing') || p.category.toLowerCase().includes('kids clothing')) && p.subcategory?.toLowerCase() === 'girl').length} Items
                                </span>
                              </button>
                            </div>
                          )}

                          {/* Subcategory Filter Pills */}
                          {currentCat.subcategories && currentCat.subcategories.length > 0 && (
                            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                              <span className="text-[11px] font-bold text-slate-500 mr-1 shrink-0">Subcategory:</span>
                              <button
                                type="button"
                                onClick={() => setSelectedSubcategory('all')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                                  selectedSubcategory === 'all'
                                    ? 'bg-rose-700 text-white shadow-2xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                All Subcategories
                              </button>
                              {currentCat.subcategories.map(sub => (
                                <button
                                  key={sub}
                                  type="button"
                                  onClick={() => setSelectedSubcategory(sub)}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                                    selectedSubcategory.toLowerCase() === sub.toLowerCase()
                                      ? 'bg-rose-700 text-white shadow-2xs'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  {sub === 'Boy' ? '👦 Boy' : sub === 'Girl' ? '👧 Girl' : sub}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                {/* Filter Bar: Age Groups & Sorting */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Age Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
                        <Filter className="w-3 h-3" /> Age:
                      </span>
                      {[
                        { id: 'all', label: 'All Ages' },
                        { id: '0-12m', label: '0-12 Months' },
                        { id: '1-3y', label: '1-3 Years' },
                        { id: '3-6y', label: '3-6 Years' },
                        { id: '6-10y', label: '6-10 Years' },
                        { id: '10-14y', label: '10-14 Years' }
                      ].map(age => (
                        <button
                          key={age.id}
                          type="button"
                          onClick={() => setSelectedAgeGroup(age.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                            selectedAgeGroup === age.id
                              ? 'bg-slate-900 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {age.label}
                        </button>
                      ))}
                    </div>

                    {/* Brand Filter + Sort Dropdown */}
                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      {availableBrands.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <label className="text-[11px] text-slate-500 font-bold">Brand:</label>
                          <select
                            aria-label="Filter products by brand"
                            value={selectedBrand}
                            onChange={(e) => setSelectedBrand(e.target.value)}
                            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-bold text-slate-700 outline-hidden focus:border-rose-500 cursor-pointer"
                          >
                            <option value="all">All Brands</option>
                            {availableBrands.map((brand) => (
                              <option key={brand} value={brand}>
                                {brand}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <label className="text-[11px] text-slate-500 font-bold hidden sm:inline">Sort By:</label>
                      <select
                        value={sortBy}
                        onChange={(e) => {
                          const nextSort = e.target.value as any;
                          setSortBy(nextSort);
                          if (nextSort === 'price-low') {
                            trackParentAccountAction(userProfile, { type: 'sort_price_low' });
                          }
                        }}
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-bold text-slate-700 outline-hidden focus:border-rose-500 cursor-pointer"
                      >
                        <option value="featured">✨ Featured First</option>
                        <option value="bestselling">🔥 Best Sellers</option>
                        <option value="rating">⭐ Highest Rated</option>
                        <option value="price-low">💰 Price: Low to High</option>
                        <option value="price-high">💎 Price: High to Low</option>
                      </select>
                    </div>
                  </div>

                  {/* Quick Feature Filter Badges */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterOnlyDeals(prev => !prev);
                        trackParentAccountAction(userProfile, { type: 'deals_click' });
                      }}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                        filterOnlyDeals ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>⚡ On Sale / Deals</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFilterCertifiedSafe(prev => !prev)}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                        filterCertifiedSafe ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                      <span>100% Non-Toxic / Organic Certified</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFilterOnlyInStock(prev => !prev)}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                        filterOnlyInStock ? 'bg-blue-100 text-blue-900 border-blue-300' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Check className="w-3 h-3 text-blue-600" />
                      <span>In Stock Only</span>
                    </button>

                    {(searchQuery || selectedCategory !== 'all' || selectedSubcategory !== 'all' || selectedBrand !== 'all' || selectedAgeGroup !== 'all' || filterOnlyDeals || filterCertifiedSafe || filterOnlyInStock) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('all');
                          setSelectedSubcategory('all');
                          setSelectedBrand('all');
                          setSelectedAgeGroup('all');
                          setFilterOnlyDeals(false);
                          setFilterCertifiedSafe(false);
                          setFilterOnlyInStock(false);
                        }}
                        className="text-rose-700 hover:underline text-[11px] font-bold ml-auto cursor-pointer"
                      >
                        Reset All Filters
                      </button>
                    )}
                  </div>
                </div>

            {/* Products Layout: Carousel Showcase vs Grid View */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white p-3 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-slate-800">Display View:</span>
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCategoryViewMode('carousel')}
                      className={`px-3 py-1 rounded-md text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                        categoryViewMode === 'carousel'
                          ? 'bg-rose-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🎠 Carousel View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryViewMode('grid')}
                      className={`px-3 py-1 rounded-md text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                        categoryViewMode === 'grid'
                          ? 'bg-rose-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>⊞ Grid View ({filteredProducts.length})</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                    <Truck className="w-3 h-3" /> Free Express Delivery &gt; ₹499
                  </span>
                  {isEffectiveAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowShippingRulesModal(true)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-black flex items-center gap-1 transition cursor-pointer"
                        title="Configure shipping rates based on weight, dimensions & destination PIN code"
                      >
                        <Scale className="w-3 h-3 text-emerald-600" />
                        <span>Shipping Rate Rules</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVendorAssignProductId(KIDS_3D_CASTING_PRODUCT_ID);
                          setShowAdminVendorAssignModal(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-black flex items-center gap-1 transition cursor-pointer"
                        title="Assign any product to a single vendor or multiple vendors"
                      >
                        <Users className="w-3 h-3 text-teal-600" />
                        <span>Assign Vendors</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAdminShowcaseModal(true)}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 text-xs font-black flex items-center gap-1 transition cursor-pointer"
                        title="Manage featured and highlighted products in this category"
                      >
                        <Sparkles className="w-3 h-3 text-purple-600" />
                        <span>Admin Showcase</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-xl">
                    🔍
                  </div>
                  <h3 className="font-bold text-slate-800 text-base">No products match your current filters</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Try clearing search keywords or selecting "All Ages" to see more developmental toys and gear.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                      setSelectedAgeGroup('all');
                      setFilterOnlyDeals(false);
                      setFilterCertifiedSafe(false);
                    }}
                    className="px-4 py-2 bg-rose-700 text-white rounded-xl text-xs font-bold hover:bg-rose-800 transition cursor-pointer"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : categoryViewMode === 'carousel' && !searchQuery ? (
                /* CATEGORY CAROUSEL SHOWCASE */
                <div className="space-y-6">
                  {/* 1. Featured Products in this Category */}
                  {categoryFeaturedProducts.length > 0 && (
                    <ProductCarouselSection
                      icon={<Sparkles className="w-5 h-5 text-amber-500 fill-amber-500" />}
                      title={`Featured ${categories.find(c => c.id === selectedCategory)?.name || 'Products'}`}
                      badgeText="Curated & Verified"
                      products={categoryFeaturedProducts}
                      cart={cart}
                      wishlist={wishlist}
                      onOpenProduct={handleOpenProduct}
                      onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                      onUpdateQuantity={handleUpdateQuantity}
                      onToggleWishlist={handleToggleWishlist}
                      onSeeAll={() => setCategoryViewMode('grid')}
                      badgeType="featured"
                      isAdmin={isEffectiveAdmin}
                      onToggleFeatured={handleToggleProductFeatured}
                      onToggleHighlighted={handleToggleProductHighlighted}
                    />
                  )}

                  {/* 2. Top Discounts in this Category (Sorted by highest discount percentage) */}
                  {categoryDiscountProducts.length > 0 && (
                    <ProductCarouselSection
                      icon={<Zap className="w-5 h-5 text-rose-600 fill-rose-600" />}
                      title="Top Discounts & Steal Deals"
                      badgeText="Sorted by Highest Savings"
                      products={categoryDiscountProducts}
                      cart={cart}
                      wishlist={wishlist}
                      onOpenProduct={handleOpenProduct}
                      onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                      onUpdateQuantity={handleUpdateQuantity}
                      onToggleWishlist={handleToggleWishlist}
                      onSeeAll={() => {
                        setFilterOnlyDeals(true);
                        setCategoryViewMode('grid');
                      }}
                      badgeType="discount"
                      isAdmin={isEffectiveAdmin}
                      onToggleFeatured={handleToggleProductFeatured}
                      onToggleHighlighted={handleToggleProductHighlighted}
                    />
                  )}

                  {/* 3. Highlighted & Parent Favorites in this Category */}
                  {categoryHighlightedProducts.length > 0 && (
                    <ProductCarouselSection
                      icon={<Star className="w-5 h-5 text-amber-500 fill-amber-500" />}
                      title="Highlighted & Parent Favorites"
                      badgeText="Community Recommended"
                      products={categoryHighlightedProducts}
                      cart={cart}
                      wishlist={wishlist}
                      onOpenProduct={handleOpenProduct}
                      onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                      onUpdateQuantity={handleUpdateQuantity}
                      onToggleWishlist={handleToggleWishlist}
                      onSeeAll={() => setCategoryViewMode('grid')}
                      badgeType="highlighted"
                      isAdmin={isEffectiveAdmin}
                      onToggleFeatured={handleToggleProductFeatured}
                      onToggleHighlighted={handleToggleProductHighlighted}
                    />
                  )}

                  {/* 4. Subcategory Carousels (e.g. Boy / Girl or subcategories of the category) */}
                  {(() => {
                    const activeCatObj = categories.find(c => c.id === selectedCategory);
                    if (!activeCatObj?.subcategories || activeCatObj.subcategories.length === 0) return null;
                    return (
                      <div className="pt-4 border-t border-slate-200/80 space-y-6">
                        <div className="flex items-center justify-between">
                          <h4 className="font-black text-sm sm:text-base text-slate-800 flex items-center gap-2">
                            <span>📑 Subcategory Collections</span>
                          </h4>
                          <span className="text-xs text-slate-500">Horizontal quick-browse by collection</span>
                        </div>
                        {activeCatObj.subcategories.map(sub => {
                          const subProducts = categoryAllProducts.filter(p => 
                            (p.subcategory && p.subcategory.toLowerCase() === sub.toLowerCase()) ||
                            (p.tags && p.tags.some(t => t.toLowerCase() === sub.toLowerCase()))
                          );
                          if (subProducts.length === 0) return null;
                          return (
                            <ProductCarouselSection
                              key={sub}
                              icon={<span>{sub === 'Boy' ? '👦' : sub === 'Girl' ? '👧' : '🏷️'}</span>}
                              title={`${sub} Collection`}
                              badgeText={`${subProducts.length} items`}
                              products={subProducts}
                              cart={cart}
                              wishlist={wishlist}
                              onOpenProduct={handleOpenProduct}
                              onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                              onUpdateQuantity={handleUpdateQuantity}
                              onToggleWishlist={handleToggleWishlist}
                              onSeeAll={() => {
                                setSelectedSubcategory(sub);
                                setCategoryViewMode('grid');
                              }}
                              badgeType="auto"
                              isAdmin={isEffectiveAdmin}
                              onToggleFeatured={handleToggleProductFeatured}
                              onToggleHighlighted={handleToggleProductHighlighted}
                            />
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* 5. All Category Products Quick-Browse Carousel */}
                  <div className="pt-4 border-t border-slate-200/80">
                    <ProductCarouselSection
                      icon={<span>📦</span>}
                      title={`All ${categories.find(c => c.id === selectedCategory)?.name || 'Category'} Products`}
                      badgeText={`${categoryAllProducts.length} Items`}
                      products={categoryAllProducts}
                      cart={cart}
                      wishlist={wishlist}
                      onOpenProduct={handleOpenProduct}
                      onAddToCart={(p) => handleAddToCart(p, 1, {}, true)}
                      onUpdateQuantity={handleUpdateQuantity}
                      onToggleWishlist={handleToggleWishlist}
                      onSeeAll={() => setCategoryViewMode('grid')}
                      badgeType="auto"
                      isAdmin={isEffectiveAdmin}
                      onToggleFeatured={handleToggleProductFeatured}
                      onToggleHighlighted={handleToggleProductHighlighted}
                    />
                  </div>

                  {/* Bottom switch to grid button */}
                  <div className="pt-4 text-center">
                    <button
                      type="button"
                      onClick={() => setCategoryViewMode('grid')}
                      className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 shadow-2xs text-xs font-black transition cursor-pointer inline-flex items-center gap-2"
                    >
                      <span>Switch to Full Grid View ({filteredProducts.length} Products)</span>
                      <span>→</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {filteredProducts.map(product => {
                    const isWishlisted = wishlist.includes(product.id);
                    return (
                      <div
                        key={product.id}
                        onClick={() => handleOpenProduct(product)}
                        className="bg-white rounded-2xl border border-slate-200/90 hover:border-rose-400 hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col group cursor-pointer relative"
                      >
                        {/* Image & Badges */}
                        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                          <img
                            src={getOptimizedImageUrl(product.featuredImage, 480, 78)}
                            alt={product.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                            decoding="async"
                          />

                          {/* Admin Quick Toggles */}
                          {isEffectiveAdmin && (
                            <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1 bg-slate-900/85 backdrop-blur-xs p-1 rounded-lg border border-slate-700 shadow-md">
                              <button
                                type="button"
                                onClick={(e) => handleToggleProductFeatured(product.id, e)}
                                className={`w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer ${
                                  product.isFeatured 
                                    ? 'bg-amber-400 text-slate-950 font-black shadow-xs' 
                                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                                }`}
                                title={product.isFeatured ? 'Featured: Click to unmark' : 'Click to mark as Featured'}
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleToggleProductHighlighted(product.id, e)}
                                className={`w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer ${
                                  product.isHighlighted 
                                    ? 'bg-rose-500 text-white font-black shadow-xs' 
                                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                                }`}
                                title={product.isHighlighted ? 'Highlighted: Click to unmark' : 'Click to mark as Highlighted'}
                              >
                                <Star className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                          
                          {/* Badges */}
                          <div className={`absolute ${isEffectiveAdmin ? 'top-12 left-2.5' : 'top-2.5 left-2.5'} flex flex-col gap-1 items-start`}>
                            {product.price === 0 ? (
                              <span className="bg-emerald-600 text-white text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-xs">
                                FREE GIFT • 100% OFF
                              </span>
                            ) : product.onSale && (
                              <span className="bg-rose-600 text-white text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-xs">
                                {product.discountPercentage}% OFF
                              </span>
                            )}
                            {product.isBestSeller && (
                              <span className="bg-amber-500 text-slate-950 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-xs">
                                🔥 Best Seller
                              </span>
                            )}
                            {product.isDigital && (
                              <span className="bg-purple-600 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-md shadow-xs">
                                ⚡ Digital Instant
                              </span>
                            )}
                          </div>

                          {/* Wishlist Heart */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleWishlist(product.id, e)}
                            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-xs flex items-center justify-center transition active:scale-90 cursor-pointer"
                            title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
                          >
                            <Heart className={`w-4 h-4 ${isWishlisted ? 'text-rose-600 fill-rose-600' : 'text-slate-500'}`} />
                          </button>

                          {/* Quick View Button on Hover */}
                          <div className="absolute inset-x-0 bottom-2 px-3 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:block">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProduct(product);
                              }}
                              className="w-full py-1.5 bg-slate-900/90 hover:bg-slate-900 text-white text-[11px] font-bold rounded-lg backdrop-blur-xs flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Quick View & Specs</span>
                            </button>
                          </div>
                        </div>

                        {/* Card Info Body */}
                        <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
                          <div>
                            {/* Brand & Age Metadata */}
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-semibold mb-1 gap-1.5">
                              <span className="uppercase tracking-wider font-extrabold text-slate-700 truncate">
                                {product.brand || 'Vernunt'}
                              </span>
                              <span className="text-rose-700 font-bold shrink-0">{product.ageLabel}</span>
                            </div>

                            {/* Title */}
                            <h3 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-2 leading-snug group-hover:text-rose-700 transition">
                              {product.name}
                            </h3>

                            {/* Rating */}
                            <div className="flex items-center gap-1.5 mt-1.5 text-xs">
                              <div className="flex items-center text-amber-500">
                                <Star className="w-3.5 h-3.5 fill-amber-500" />
                                <span className="font-black text-slate-800 text-[11.5px] ml-1">{product.rating}</span>
                              </div>
                              <span className="text-slate-400 text-[10.5px]">({product.reviewCount})</span>
                              {product.stockQuantity < 10 && product.manageStock && (
                                <span className="text-[10px] text-rose-600 font-bold ml-auto">
                                  Only {product.stockQuantity} left!
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Price and Cart Button */}
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                            <div>
                              <div className="flex items-baseline gap-1.5">
                                <span className={`text-base sm:text-lg font-black font-mono ${product.price === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                                  {product.price === 0 ? 'FREE' : `₹${product.price.toLocaleString('en-IN')}`}
                                </span>
                                {product.regularPrice > product.price && (
                                  <span className="text-[11px] text-slate-400 line-through font-mono">
                                    ₹{product.regularPrice.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                              <span className="text-[9px] text-emerald-700 font-semibold block">
                                {product.isServiceBookingProduct
                                  ? `📅 Home Visit • ${product.deliveryWindowLabel ? (/delivery/i.test(product.deliveryWindowLabel) ? product.deliveryWindowLabel : `${product.deliveryWindowLabel} Delivery`) : '20-25 Days Delivery'}`
                                  : product.deliveryDaysEstimate === 0
                                    ? '⚡ Instant Download'
                                    : `🚚 Fast ${product.deliveryDaysEstimate}-day Dispatch`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (product.isServiceBookingProduct) {
                                  handleOpenProduct(product);
                                } else {
                                  handleAddToCart(product, 1, {}, true);
                                }
                              }}
                              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-900 hover:bg-rose-700 text-white text-xs font-bold transition active:scale-95 flex items-center gap-1.5 shadow-xs cursor-pointer"
                              title={product.isServiceBookingProduct ? 'Select Package & Home Visit Slot' : 'Add to Cart'}
                            >
                              <Plus className="w-4 h-4" />
                              <span className="hidden sm:inline">{product.isServiceBookingProduct ? 'Book' : 'Add'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* RECENTLY VIEWED SECTION (Tracks & Displays Last 5 Visited Products)       */}
        {/* ========================================================================= */}
        <div id="recently-viewed-section" className="pt-8 border-t border-slate-200 mt-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center border border-rose-100 shadow-2xs">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <span>Recently Viewed Products</span>
                    <span className="text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full font-mono">
                      {recentlyViewedProducts.length} / 5 slots
                    </span>
                  </h3>
                </div>
              </div>
              <p className="text-xs text-slate-500 font-medium pl-10">
                Your last 5 visited toys, organic snacks, and STEM tools. Instantly compare or pick up where you left off.
              </p>
            </div>

            {recentlyViewedProducts.length > 0 && (
              <button
                type="button"
                onClick={handleClearRecentlyViewed}
                className="text-xs font-bold text-slate-500 hover:text-rose-700 flex items-center gap-1.5 transition px-3 py-1.5 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50 cursor-pointer"
                title="Clear browsing history"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-400 hover:text-rose-600" />
                <span>Clear History</span>
              </button>
            )}
          </div>

          {recentlyViewedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-slate-50 text-slate-400 flex items-center justify-center mx-auto border border-slate-200">
                <Clock className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">No recently viewed products</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Explore our collections above or click any product to read verified parent reviews and track your recent visits here.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSelectedSubcategory('all');
                  setSearchQuery('');
                  window.scrollTo({ top: 200, behavior: 'smooth' });
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Browse Catalog
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {recentlyViewedProducts.map((product, index) => {
                const isWishlisted = wishlist.includes(product.id);
                return (
                  <div
                    key={product.id}
                    onClick={() => handleOpenProduct(product)}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-rose-400 hover:shadow-md transition-all duration-200 p-3 flex flex-col justify-between group cursor-pointer relative"
                  >
                    {/* Top Visited Badge & Dismiss Button */}
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span className="text-[9px] font-black text-rose-800 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded-md flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        {index === 0 ? 'Latest Visit' : `#${index + 1} Recent`}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveRecentlyViewed(product.id, e)}
                        className="opacity-0 group-hover:opacity-100 transition p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                        title="Remove from recently viewed"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Image */}
                    <div className="aspect-square rounded-xl overflow-hidden bg-slate-100 relative mb-2.5">
                      <img
                        src={getOptimizedImageUrl(product.featuredImage, 360, 76)}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {product.onSale && (
                        <span className="absolute top-1.5 left-1.5 bg-rose-600 text-white text-[9px] font-black uppercase px-1.5 py-0.5 rounded shadow-xs">
                          {product.discountPercentage}% OFF
                        </span>
                      )}
                    </div>

                    {/* Meta */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="text-rose-700 font-bold truncate">{product.category}</span>
                        <span className="text-slate-400 shrink-0 font-medium">{product.ageLabel}</span>
                      </div>
                      <h4 className="font-bold text-xs text-slate-900 line-clamp-2 leading-snug group-hover:text-rose-700 transition">
                        {product.name}
                      </h4>
                      <div className="flex items-center gap-1 text-amber-500 text-[10px]">
                        <Star className="w-3 h-3 fill-amber-500" />
                        <span className="font-bold text-slate-800">{product.rating}</span>
                        <span className="text-slate-400 font-normal">({product.reviewCount})</span>
                      </div>
                    </div>

                    {/* Price & Action */}
                    <div className="pt-2.5 mt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                      <div>
                        <div className={`font-black text-xs sm:text-sm font-mono ${product.price === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                          {product.price === 0 ? 'FREE' : `₹${product.price.toLocaleString('en-IN')}`}
                        </div>
                        {product.regularPrice > product.price && (
                          <div className="text-[10px] text-slate-400 line-through font-mono">
                            ₹{product.regularPrice.toLocaleString('en-IN')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleWishlist(product.id);
                          }}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            isWishlisted
                              ? 'bg-rose-50 border-rose-200 text-rose-600'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-400'
                          }`}
                          title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-600' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(product, 1, {}, true);
                          }}
                          className="p-1.5 sm:px-2.5 sm:py-1.5 bg-slate-900 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                          title="Add to Cart"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Add</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    )}

        {/* ========================================================================= */}
        {/* VIEW 2: WISHLIST                                                          */}
        {/* ========================================================================= */}
        {activeView === 'wishlist' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView('shop')}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                    <Heart className="w-5 h-5 text-rose-600 fill-rose-600" /> Saved Playmate Wishlist
                  </h2>
                  <p className="text-xs text-slate-500">Items you bookmarked for birthdays, milestones, and playdates</p>
                </div>
              </div>
              <span className="text-xs bg-rose-100 text-rose-800 font-bold px-3 py-1 rounded-full">
                {wishlist.length} Items
              </span>
            </div>

            {wishlist.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto text-xl">
                  ❤️
                </div>
                <h3 className="font-bold text-slate-800 text-base">Your wishlist is empty</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Click the heart icon on any STEM kit, sensory toy, or bilingual storybook to save it for later.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('shop')}
                  className="px-5 py-2.5 bg-rose-700 text-white rounded-xl text-xs font-bold hover:bg-rose-800 transition cursor-pointer"
                >
                  Browse Store Catalog
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {products
                  .filter(p => wishlist.includes(p.id))
                  .map(p => applyLocationPricingToProduct(p, selectedLocality))
                  .map(product => (
                  <div
                    key={product.id}
                    className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4 relative group"
                  >
                    <img
                      src={getOptimizedImageUrl(product.featuredImage, 180, 72)}
                      alt={product.name}
                      loading="lazy"
                      decoding="async"
                      className="w-20 h-20 rounded-xl object-cover shrink-0 cursor-pointer bg-slate-100"
                      onClick={() => handleOpenProduct(product)}
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-[10px] text-rose-700 font-bold uppercase">{product.ageLabel}</span>
                      <h4
                        className="font-bold text-xs text-slate-900 truncate cursor-pointer hover:text-rose-700"
                        onClick={() => handleOpenProduct(product)}
                      >
                        {product.name}
                      </h4>
                      <div className="flex items-baseline gap-1.5 mt-1 font-mono">
                        <span className={`font-black text-sm ${product.price === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                          {product.price === 0 ? 'FREE' : `₹${product.price}`}
                        </span>
                        {product.regularPrice > product.price && (
                          <span className="text-[10px] text-slate-400 line-through">₹{product.regularPrice}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => handleAddToCart(product, 1, {}, true)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <ShoppingBag className="w-3 h-3" /> Add to Cart
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleWishlist(product.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 3: MY ORDERS & REAL-TIME TRACKING                                    */}
        {/* ========================================================================= */}
        {activeView === 'orders' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView('shop')}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                    <Package className="w-5 h-5 text-rose-700" /> My Orders & Live Tracking
                  </h2>
                  <p className="text-xs text-slate-500">Track delivery milestones, download tax invoices, and request returns</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('shop')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                + Shop More Items
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-xl">
                  📦
                </div>
                <h3 className="font-bold text-slate-800 text-base">No orders placed yet</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  When you purchase verified kids products or activity kits, they will appear here with live courier tracking.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('shop')}
                  className="px-5 py-2.5 bg-rose-700 text-white rounded-xl text-xs font-bold hover:bg-rose-800 transition cursor-pointer"
                >
                  Start Shopping
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map(order => (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs space-y-4 p-5 sm:p-6"
                  >
                    {/* Top Order Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 text-sm">{order.orderNumber}</span>
                          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                            order.orderStatus === 'delivered' ? 'bg-emerald-100 text-emerald-800' :
                            order.orderStatus === 'out_for_delivery' ? 'bg-amber-100 text-amber-800 animate-pulse' :
                            order.orderStatus === 'shipped' ? 'bg-blue-100 text-blue-800' :
                            order.orderStatus === 'cancelled' ? 'bg-rose-100 text-rose-800 border border-rose-200' :
                            'bg-purple-100 text-purple-800'
                          }`}>
                            {order.orderStatus === 'cancelled' ? 'Payment Cancelled' : order.orderStatus.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">Placed on {order.placedAt} • Method: <strong className="text-slate-700">{order.paymentMethod}</strong></p>
                        {order.revealedVendorContacts && order.revealedVendorContacts.length > 0 && order.paymentStatus === 'paid' && (
                          <div className="mt-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-[11px] text-emerald-900 space-y-0.5">
                            {order.revealedVendorContacts.map((vc, idx) => (
                              <div key={`${vc.productId}-${idx}`}>
                                <strong className="text-emerald-800">Assigned Studio:</strong> {vc.vendorName} •{' '}
                                <a href={`tel:${vc.vendorPhone.replace(/\s+/g, '')}`} className="font-mono font-bold underline text-teal-800">
                                  {vc.vendorPhone}
                                </a>
                                {vc.vendorEmail ? ` • ${vc.vendorEmail}` : ''}
                                {vc.appointmentDate && (
                                  <span className="block text-[10.5px] text-slate-700">
                                    Home Visit Slot: <strong>{vc.appointmentDate}</strong> ({vc.appointmentTimeSlot}) • 50% Balance on Delivery: <strong>₹{(order.balanceDueOnDelivery || 0).toLocaleString('en-IN')}</strong>
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {order.orderStatus === 'cancelled' ? (
                          <button
                            type="button"
                            onClick={() => {
                              // Re-add items to cart
                              setCart(order.items);
                              setIsCheckoutOpen(true);
                              setCheckoutStep(3);
                              showToast('Items re-added to cart! Ready to checkout.');
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition cursor-pointer shadow-2xs"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Retry Checkout</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setShiprocketTrackingModalOrder(order)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-xs font-bold transition cursor-pointer shadow-xs active:scale-95"
                              title="Open Live Shiprocket Courier Milestones"
                            >
                              <Truck className="w-3.5 h-3.5 text-indigo-200" />
                              <span>Track with Shiprocket</span>
                            </button>
                            {order.canCancel && order.orderStatus !== 'delivered' && (
                              <button
                                type="button"
                                onClick={() => setOrderToCancel(order)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-rose-600 hover:bg-rose-50 text-xs font-bold transition cursor-pointer"
                              >
                                Cancel Order
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setViewInvoiceOrder(order)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-rose-700" />
                              <span>GST Invoice</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Items Purchased List */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {order.items.map(item => (
                        <div key={item.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <img
                            src={item.product?.featuredImage}
                            alt={item.product?.name}
                            className="w-14 h-14 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs font-bold text-slate-900 truncate">{item.product?.name}</h4>
                            <p className="text-[10.5px] text-slate-500">Qty: {item.quantity} × ₹{item.unitPrice}</p>
                            {item.selectedAttributes && Object.keys(item.selectedAttributes).length > 0 && (
                              <p className="text-[9.5px] text-slate-400 truncate">
                                {Object.entries(item.selectedAttributes).map(([k, v]) => `${k}: ${v}`).join(' | ')}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Live Tracking Timeline */}
                    <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <Truck className="w-4 h-4 text-indigo-600" /> {order.courierPartner || 'Delhivery Surface (via Shiprocket)'}
                          <span className="text-[9.5px] uppercase font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                            ⚡ Shiprocket
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-600 text-[11px]">
                            AWB: <strong>{order.shiprocketAwb || order.trackingNumber || 'VRN-TRK-9021'}</strong>
                          </span>
                          <a
                            href={order.shiprocketLabelUrl || `/api/shiprocket/label/${order.shiprocketAwb || order.trackingNumber}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10.5px] text-indigo-600 hover:text-indigo-800 font-bold underline flex items-center gap-0.5"
                          >
                            <span>Label</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </div>
                      </div>

                      {/* Timeline Steps */}
                      <div className="relative pl-6 space-y-3 border-l-2 border-slate-200 ml-2">
                        {order.statusHistory.map((step, sIdx) => (
                          <div key={sIdx} className="relative">
                            <div className="absolute -left-[31px] top-0.5 w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-white shadow-xs"></div>
                            <div className="text-xs">
                              <span className="font-bold text-slate-900 capitalize">{step.status.replace('_', ' ')}</span>
                              <span className="text-[10px] text-slate-400 font-mono ml-2">{step.timestamp}</span>
                              <p className="text-[11px] text-slate-600 mt-0.5">{step.note}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Bottom Summary Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-100">
                      <div>
                        <span className="text-slate-500">Shipping to: </span>
                        <span className="font-semibold text-slate-800">{order.shippingAddress.fullName}, {order.shippingAddress.city} - {order.shippingAddress.pincode}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-500">Total Paid:</span>
                        <span className="text-base font-black font-mono text-rose-700">₹{order.totalAmount.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 4: VENDORS DIRECTORY (VERNUNT STORES)                                */}
        {/* ========================================================================= */}
        {activeView === 'vendors' && (
          <div className="space-y-6 animate-fade-in">
            {/* Header Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 text-white p-6 sm:p-8 rounded-2xl border border-rose-900/40 shadow-md">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600/30 border border-rose-500/40 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                  <Award className="w-3.5 h-3.5" /> 100% Certified Maker Stores
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Verified Kids & STEM Brand Stores
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Shop directly from artisanal wooden toy makers, early-education authors, and STEM lab creators across India. All sellers are vetted for child safety standards.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveView('vendor_dashboard')}
                    className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Building className="w-3.5 h-3.5" />
                    <span>Become a Seller / Open Vernunt Seller Portal</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Vendor Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {vendors.filter(v => v.status === 'active').map(vendor => {
                const vendorProducts = products.filter(p => p.vendorId === vendor.id || p.vendorSlug === vendor.slug || p.brand === vendor.storeName);

                return (
                  <div
                    key={vendor.id}
                    onClick={() => {
                      setSelectedVendor(vendor);
                      setActiveView('vendor_store');
                    }}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-lg hover:border-rose-400 transition-all duration-200 cursor-pointer flex flex-col group"
                  >
                    {/* Store Banner */}
                    <div className="h-32 bg-slate-100 relative overflow-hidden">
                      <img
                        src={vendor.bannerImage}
                        alt={vendor.storeName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs">
                        <span className="bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded-md text-[10px] font-bold">
                          {vendor.address.city}, {vendor.address.state}
                        </span>
                        {vendor.isFeatured && (
                          <span className="bg-amber-500 text-slate-950 px-2 py-0.5 rounded-md text-[10px] font-black uppercase">
                            ⭐ Featured
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Logo & Store Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="flex items-start gap-3">
                        <img
                          src={vendor.logo}
                          alt={vendor.storeName}
                          className="w-12 h-12 rounded-xl object-cover border-2 border-white shadow-md -mt-8 bg-white shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-black text-slate-900 text-sm truncate group-hover:text-rose-700 transition">
                              {vendor.storeName}
                            </h3>
                            {vendor.isVerified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1">{vendor.ownerName}</p>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {vendor.bio}
                      </p>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {vendor.rating}
                          </span>
                          <span className="text-slate-400">({vendor.totalReviews})</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-500 font-medium">{vendorProducts.length} Items</span>
                        </div>

                        <span className="text-rose-700 font-bold flex items-center gap-1 group-hover:translate-x-0.5 transition">
                          <span>Visit Store</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 5: VERNUNT PUBLIC VENDOR STOREFRONT                                  */}
        {/* ========================================================================= */}
        {activeView === 'vendor_store' && selectedVendor && (
          <div className="animate-fade-in">
            <VendorStorePage
              vendor={selectedVendor}
              products={products.filter(p => p.vendorId === selectedVendor.id || p.vendorSlug === selectedVendor.slug || p.brand === selectedVendor.storeName)}
              onAddToCart={(prod, qty) => handleAddToCart(prod, qty, {}, true)}
              onOpenProduct={(prod) => handleOpenProduct(prod)}
              onBack={() => setActiveView('vendors')}
              onContactVendor={(vendor) => setInquiryVendor(vendor)}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 6: VERNUNT VENDOR MANAGEMENT PORTAL                                  */}
        {/* ========================================================================= */}
        {activeView === 'vendor_dashboard' && (
          <div className="animate-fade-in">
            <React.Suspense fallback={<div className="p-8 text-center text-xs font-semibold text-slate-500">Loading vendor dashboard...</div>}>
              <VendorDashboard
                userProfile={userProfile}
                onBackToStore={() => setActiveView('shop')}
              />
            </React.Suspense>
          </div>
        )}
      </main>

      {/* Vernunt Customer Inquiry Modal */}
      {inquiryVendor && (
        <VendorInquiryModal
          vendor={inquiryVendor}
          onClose={() => setInquiryVendor(null)}
          onSuccess={(inq) => {
            showToast(`Inquiry sent to ${inquiryVendor.storeName}! They will respond within 24h. 📩`);
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* PRODUCT DETAIL MODAL                                                      */}
      {/* ========================================================================= */}
      {selectedProduct && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-6 bg-slate-950/75 backdrop-blur-xs animate-fade-in">
          <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-rose-700 uppercase tracking-wide">{selectedProduct.category}</span>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-semibold text-slate-600">{selectedProduct.ageLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Body */}
            <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-6 text-slate-800">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left: Gallery */}
                <div className="space-y-3">
                  <div className="aspect-[4/3] min-h-[240px] sm:min-h-[300px] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 relative">
                    {detailImageLoading && (
                      <div className="absolute inset-0 bg-slate-200/80 animate-pulse flex items-center justify-center z-10 pointer-events-none">
                        <span className="text-[11px] font-semibold text-slate-500">Loading photo…</span>
                      </div>
                    )}
                    {(() => {
                      const activeRaw = detailActiveImage || selectedProduct.featuredImage || selectedProduct.galleryImages?.[0] || '';
                      const displaySrc = detailImageUseRawFallback
                        ? activeRaw
                        : getOptimizedImageUrl(activeRaw, 900, 82);
                      return (
                        <img
                          key={displaySrc}
                          src={displaySrc}
                          alt={selectedProduct.name}
                          {...({ fetchpriority: 'high' } as React.ImgHTMLAttributes<HTMLImageElement>)}
                          decoding="async"
                          onLoad={() => setDetailImageLoading(false)}
                          onError={() => {
                            if (!detailImageUseRawFallback && activeRaw) {
                              setDetailImageUseRawFallback(true);
                            } else {
                              setDetailImageLoading(false);
                            }
                          }}
                          className={`w-full h-full object-cover transition-opacity duration-200 ${
                            detailImageLoading ? 'opacity-0' : 'opacity-100'
                          }`}
                        />
                      );
                    })()}
                    {selectedProduct.onSale && (
                      <span className="absolute top-3 left-3 z-20 bg-rose-600 text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded shadow-xs">
                        {selectedProduct.discountPercentage}% OFF
                      </span>
                    )}
                  </div>

                  {/* Thumbnail Row — served at lightweight 180px width so thumbnails never stall hero image */}
                  {selectedProduct.galleryImages && selectedProduct.galleryImages.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {selectedProduct.galleryImages.map((imgUrl, idx) => (
                        <img
                          key={idx}
                          src={getOptimizedImageUrl(imgUrl, 180, 72)}
                          alt={`${selectedProduct.name} view ${idx + 1}`}
                          loading="lazy"
                          decoding="async"
                          onClick={() => {
                            if (detailActiveImage !== imgUrl) {
                              setDetailImageUseRawFallback(false);
                              setDetailImageLoading(true);
                              setDetailActiveImage(imgUrl);
                            }
                          }}
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.dataset.fallbackApplied !== '1') {
                              target.dataset.fallbackApplied = '1';
                              target.src = imgUrl;
                            }
                          }}
                          className={`w-16 h-16 shrink-0 rounded-lg object-cover cursor-pointer border-2 bg-slate-100 transition ${
                            detailActiveImage === imgUrl ? 'border-rose-600 scale-105' : 'border-slate-200 opacity-75 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Share Product (Links & Social Share) below images for EVERY product */}
                  <ProductShareControl
                    title={selectedProduct.name}
                    vendorOrBrand={selectedProduct.vendorName || selectedProduct.brand || 'Vernunt'}
                    priceLabel={selectedProduct.price === 0 ? 'FREE' : `₹${selectedProduct.price.toLocaleString('en-IN')}`}
                    shareUrl={`${window.location.origin}/product/${encodeURIComponent(selectedProduct.slug || selectedProduct.id)}?v=2`}
                    onFeedback={(msg) => showToast(msg)}
                  />

                  {/* Safety & Quality Badges (For service products, tucked cleanly inside Details accordion below to reduce clutter) */}
                  {!selectedProduct.isServiceBookingProduct && (
                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                      <h4 className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Quality &amp; Safety Guarantee</h4>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedProduct.badges.map((badge, bIdx) => (
                          <span key={bIdx} className="bg-white border border-slate-200 text-slate-700 text-[10.5px] font-bold px-2.5 py-1 rounded-md flex items-center gap-1 shadow-2xs">
                            <Check className="w-3 h-3 text-emerald-600" /> {badge}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Details & Purchase Actions */}
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      {selectedProduct.isServiceBookingProduct ? 'Vendor:' : 'Brand:'}{' '}
                      <span className="text-slate-900">{selectedProduct.vendorName || selectedProduct.brand || 'Vernunt'}</span>
                    </p>
                    <h2 className="text-xl font-black text-slate-900 leading-snug">{selectedProduct.name}</h2>
                    {!selectedProduct.isServiceBookingProduct && (
                      <p className="text-xs text-slate-500 mt-1">{selectedProduct.shortDescription}</p>
                    )}
                    
                    {/* Rating Banner */}
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex items-center text-amber-500">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${star <= Math.round(selectedProduct.rating) ? 'fill-amber-500' : 'text-slate-300'}`}
                          />
                        ))}
                      </div>
                      <span className="font-bold text-xs text-slate-800">{selectedProduct.rating}</span>
                      <span className="text-xs text-slate-400">({selectedProduct.reviewCount} verified parent reviews)</span>
                    </div>
                  </div>

                  {/* Price Row */}
                  {(() => {
                    const modalAlphabetLoc: LocationContextLike =
                      pincodeCheck.replace(/\D/g, '').length === 6
                        ? { pincode: pincodeCheck }
                        : selectedLocality || {};
                    const isAlphabetBookModal = selectedProduct.id === FREE_ENGLISH_ALPHABET_BOOK_ID;
                    const alphabetModalPricing = isAlphabetBookModal
                      ? getAlphabetBookLocationPricing(modalAlphabetLoc)
                      : null;
                    const displayPrice = alphabetModalPricing
                      ? alphabetModalPricing.unitPrice
                      : selectedProduct.price;
                    const displayRegular = alphabetModalPricing
                      ? alphabetModalPricing.mrp
                      : selectedProduct.regularPrice;

                    return (
                      <>
                        <div className="bg-rose-50/60 p-4 rounded-xl border border-rose-200/80 flex items-baseline justify-between gap-2 flex-wrap">
                          <div>
                            <span className={`text-2xl font-black font-mono ${!selectedProduct.isServiceBookingProduct && displayPrice === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                              {selectedProduct.isServiceBookingProduct
                                ? `₹${(castingBookingSelection.packageOption.price +
                                    (castingBookingSelection.serviceable ? castingBookingSelection.travelFee : 0) +
                                    calculateSelectedAddOnsTotal(castingBookingSelection.selectedAddOns).pricedAddOnsTotal
                                  ).toLocaleString('en-IN')}`
                                : displayPrice === 0
                                  ? 'FREE'
                                  : `₹${displayPrice.toLocaleString('en-IN')}`}
                            </span>
                            {(selectedProduct.isServiceBookingProduct
                              ? castingBookingSelection.packageOption.regularPrice > castingBookingSelection.packageOption.price
                              : displayRegular > displayPrice) && (
                              <span className="text-xs text-slate-400 line-through ml-2 font-mono">
                                MRP ₹{(selectedProduct.isServiceBookingProduct
                                  ? castingBookingSelection.packageOption.regularPrice +
                                    (castingBookingSelection.serviceable ? castingBookingSelection.travelFee : 0) +
                                    calculateSelectedAddOnsTotal(castingBookingSelection.selectedAddOns).pricedAddOnsTotal
                                  : displayRegular
                                ).toLocaleString('en-IN')}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-500 block">
                              {selectedProduct.isServiceBookingProduct
                                ? 'Includes Home Visit • Pay 50% Advance Online & 50% On Delivery (20–25 Days)'
                                : displayPrice === 0
                                  ? '100% Free Product • Shipping applicable at checkout'
                                  : `Inclusive of all taxes (GST ${selectedProduct.gstRate}%)`}
                            </span>
                          </div>
                          <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">
                            {selectedProduct.isServiceBookingProduct
                              ? `50% Advance: ₹${Math.round(
                                  (castingBookingSelection.packageOption.price +
                                    (castingBookingSelection.serviceable ? castingBookingSelection.travelFee : 0) +
                                    calculateSelectedAddOnsTotal(castingBookingSelection.selectedAddOns).pricedAddOnsTotal) *
                                    0.5
                                ).toLocaleString('en-IN')}`
                              : displayPrice === 0
                                ? `FREE • Save ₹${displayRegular}`
                                : `Save ₹${displayRegular - displayPrice}`}
                          </span>
                        </div>
                      </>
                    );
                  })()}

                  {/* Admin Live Showcase Controls in Product Modal */}
                  {isEffectiveAdmin && (
                    <div className="bg-purple-50/90 p-3.5 rounded-xl border border-purple-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase text-purple-950 tracking-wider flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-purple-700" /> Admin Showcase &amp; Vendor Controls
                        </span>
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-md">
                          Live Storefront Status
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleProductFeatured(selectedProduct.id)}
                          className={`py-2 px-3 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            selectedProduct.isFeatured
                              ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-2xs font-black'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                          <span>{selectedProduct.isFeatured ? '★ Featured' : '+ Featured'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleProductHighlighted(selectedProduct.id)}
                          className={`py-2 px-3 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            selectedProduct.isHighlighted
                              ? 'bg-rose-600 text-white border-rose-700 shadow-2xs font-black'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span>{selectedProduct.isHighlighted ? '⭐ Highlighted' : '+ Highlighted'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setVendorAssignProductId(selectedProduct.id);
                            setShowAdminVendorAssignModal(true);
                          }}
                          className="py-2 px-3 rounded-lg text-xs font-bold border bg-teal-600 hover:bg-teal-700 text-white border-teal-700 flex items-center justify-center gap-1.5 transition cursor-pointer col-span-2 sm:col-span-1"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Assign Vendors</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Service Booking Panel (Kids 3D Casting) OR Standard Attributes Selector */}
                  {selectedProduct.isServiceBookingProduct ? (
                    <CastingBookingPanel
                      selectedLocality={selectedLocality}
                      value={castingBookingSelection}
                      onChange={setCastingBookingSelection}
                    />
                  ) : (
                    selectedProduct.attributes && selectedProduct.attributes.map(attr => (
                      <div key={attr.name} className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700">{attr.name}:</label>
                        <div className="flex flex-wrap gap-2">
                          {attr.options.map(opt => {
                            const isSelected = selectedAttributes[attr.name] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setSelectedAttributes(prev => ({ ...prev, [attr.name]: opt }))}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                                  isSelected
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}

                  {/* PIN Code Delivery Estimator (Hidden for casting service products which have their own Bangalore location input) */}
                  <div className="space-y-3 pt-1">
                    {!selectedProduct.isServiceBookingProduct && (
                    <div className="bg-slate-50/90 p-3.5 rounded-2xl border border-indigo-100/80 text-xs space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                          <Truck className="w-3.5 h-3.5 text-indigo-600" /> Pincode Deliverability &amp; Shipping Check:
                        </span>
                        <span className={`text-[9.5px] uppercase font-black tracking-wider px-2 py-0.5 rounded-full border ${
                          isProductDeliverable 
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                            : 'text-rose-700 bg-rose-50 border-rose-200'
                        }`}>
                          {isProductDeliverable ? '✓ Serviceable Location' : '✗ Unserviceable Area'}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={6}
                          value={pincodeCheck}
                          onChange={(e) => setPincodeCheck(e.target.value)}
                          placeholder="e.g. 560102"
                          className="bg-white border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-1.5 text-xs font-mono font-bold w-32 outline-hidden shadow-2xs"
                        />
                        <button
                          type="button"
                          disabled={isCheckingPincode}
                          onClick={handleCheckPincode}
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1 disabled:opacity-60 shadow-xs"
                        >
                          {isCheckingPincode ? (
                            <>
                              <RefreshCw className="w-3 h-3 animate-spin" />
                              <span>Checking...</span>
                            </>
                          ) : (
                            <span>Check</span>
                          )}
                        </button>
                      </div>

                      {pincodeResult && (
                        <div className={`p-2.5 rounded-xl border space-y-1.5 ${
                          isProductDeliverable 
                            ? 'bg-white border-slate-200' 
                            : 'bg-rose-50 border-rose-200'
                        }`}>
                          <p className={`text-[11px] font-bold flex items-center gap-1.5 ${
                            isProductDeliverable ? 'text-indigo-900' : 'text-rose-800'
                          }`}>
                            {isProductDeliverable ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            )}
                            {pincodeResult}
                          </p>
                          {!isProductDeliverable && (
                            <p className="text-[10.5px] text-rose-700">
                              This vendor ({selectedProduct.hideVendorUntilPaid ? 'Vernunt Verified Partner' : (selectedProduct.vendorName || selectedProduct.brand)}) does not deliver this product to PIN {cleanPincode(pincodeCheck)}. Purchase is disabled for this postal code.
                            </p>
                          )}
                          {isProductDeliverable && pincodeCheckResult && (
                            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100 text-[10px] text-slate-600">
                              <div>
                                <span className="text-slate-400 block">Courier:</span>
                                <strong className="text-slate-800">{pincodeCheckResult.courierPartner}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Est. Delivery:</span>
                                <strong className="text-emerald-700">{pincodeCheckResult.deliveryDateText}</strong>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Full Description & Specs (Clean collapsible accordions for service booking products so all info is kept without overwhelming the user) */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                {selectedProduct.isServiceBookingProduct ? (
                  <>
                    <details className="group rounded-xl border border-slate-200 bg-white overflow-hidden">
                      <summary className="list-none px-4 py-3 flex items-center justify-between cursor-pointer select-none hover:bg-slate-50 transition">
                        <span className="font-black text-xs sm:text-sm text-slate-900 uppercase tracking-wide">
                          Product Description, Highlights &amp; Specs
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-90" />
                      </summary>
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-4">
                        <div className="flex flex-wrap gap-1.5">
                          {selectedProduct.badges.map((badge, bIdx) => (
                            <span key={bIdx} className="bg-slate-50 border border-slate-200 text-slate-700 text-[10.5px] font-bold px-2.5 py-1 rounded-md flex items-center gap-1">
                              <Check className="w-3 h-3 text-emerald-600" /> {badge}
                            </span>
                          ))}
                        </div>
                        <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-line bg-slate-50/60 p-3.5 rounded-xl border border-slate-200">
                          {selectedProduct.description}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 font-bold block uppercase">Vendor</span>
                            <span className="font-bold text-slate-800">{selectedProduct.vendorName || selectedProduct.brand}</span>
                          </div>
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 font-bold block uppercase">SKU / HSN</span>
                            <span className="font-bold font-mono text-slate-800">{selectedProduct.sku} ({selectedProduct.hsnCode || '950300'})</span>
                          </div>
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 font-bold block uppercase">Delivery Timeline</span>
                            <span className="font-bold text-slate-800">{selectedProduct.deliveryWindowLabel || '20–25 Days'}</span>
                          </div>
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-400 font-bold block uppercase">Service Coverage</span>
                            <span className="font-bold text-slate-800">Bangalore &amp; BLR Rural</span>
                          </div>
                        </div>
                      </div>
                    </details>

                    {selectedProduct.materialsTable && selectedProduct.materialsTable.length > 0 && (
                      <details className="group rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <summary className="list-none px-4 py-3 flex items-center justify-between cursor-pointer select-none hover:bg-slate-50 transition">
                          <span className="font-black text-xs sm:text-sm text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            Materials &amp; Baby-Safe Components Used
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-90" />
                        </summary>
                        <div className="px-4 pb-4 pt-2 border-t border-slate-100">
                          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-teal-900 text-white">
                                  <th className="py-2 px-3 font-extrabold w-1/5">Component</th>
                                  <th className="py-2 px-3 font-extrabold w-1/3">Material Used</th>
                                  <th className="py-2 px-3 font-extrabold">Purpose &amp; Safety Details</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {selectedProduct.materialsTable.map((row, idx) => (
                                  <tr key={row.component} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                    <td className="py-2 px-3 font-extrabold text-slate-900 align-top">
                                      {row.component}
                                    </td>
                                    <td className="py-2 px-3 font-semibold text-teal-900 align-top">
                                      {row.materialUsed}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 leading-relaxed align-top">
                                      {row.purposeAndSafety}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </details>
                    )}
                  </>
                ) : (
                  <>
                    <h3 className="font-black text-sm text-slate-900 uppercase tracking-wide">Product Description &amp; Specs</h3>
                    <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-line bg-slate-50/50 p-4 rounded-xl border border-slate-200">
                      {selectedProduct.description}
                    </div>

                    {selectedProduct.materialsTable && selectedProduct.materialsTable.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-black text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          Materials &amp; Components Used (100% Baby-Safe)
                        </h4>
                        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-teal-900 text-white">
                                <th className="py-2.5 px-3.5 font-extrabold w-1/5">Component</th>
                                <th className="py-2.5 px-3.5 font-extrabold w-1/3">Material Used</th>
                                <th className="py-2.5 px-3.5 font-extrabold">Purpose &amp; Safety Details</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {selectedProduct.materialsTable.map((row, idx) => (
                                <tr key={row.component} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                  <td className="py-2.5 px-3.5 font-extrabold text-slate-900 align-top">
                                    {row.component}
                                  </td>
                                  <td className="py-2.5 px-3.5 font-semibold text-teal-900 align-top">
                                    {row.materialUsed}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-600 leading-relaxed align-top">
                                    {row.purposeAndSafety}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-400 font-bold block uppercase">Brand</span>
                        <span className="font-bold text-slate-800">{selectedProduct.brand}</span>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-400 font-bold block uppercase">SKU / HSN</span>
                        <span className="font-bold font-mono text-slate-800">{selectedProduct.sku} ({selectedProduct.hsnCode || '950300'})</span>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-400 font-bold block uppercase">Dead Weight</span>
                        <span className="font-bold text-slate-800">
                          {selectedProduct.weightGrams
                            ? `${selectedProduct.weightGrams}g (${(selectedProduct.weightGrams / 1000).toFixed(2)} kg)`
                            : 'Digital'}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-400 font-bold block uppercase">Dimensions (L×B×H)</span>
                        <span className="font-bold font-mono text-slate-800">
                          {selectedProduct.dimensionsCm
                            ? `${selectedProduct.dimensionsCm.length} × ${selectedProduct.dimensionsCm.width} × ${selectedProduct.dimensionsCm.height} cm`
                            : 'Standard (20×15×8 cm)'}
                        </span>
                      </div>
                    </div>

                    {selectedProduct.customFields && selectedProduct.customFields.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
                        {selectedProduct.customFields.map((field) => (
                          <div key={field.key} className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex flex-col gap-0.5">
                            <span className="text-[10px] font-bold uppercase text-slate-400">{field.key}</span>
                            <span className="font-bold text-slate-800">{field.value}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {/* Admin Quick Weight & Dimensions Editor Button */}
                {isEffectiveAdmin && (
                  <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-indigo-700 shrink-0" />
                      <div>
                        <span className="font-bold text-xs text-indigo-950 block">Logistics Weight &amp; Dimensions</span>
                        <span className="text-[10.5px] text-indigo-700">
                          Used to compute customer checkout shipping fees based on destination PIN code
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingDimensionProduct(selectedProduct)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>Edit Weight &amp; Dimensions</span>
                    </button>
                  </div>
                )}

                {/* Vendor Attribution Box below Description & Specs */}
                {selectedProduct.hideVendorUntilPaid ? (
                  <div className="bg-gradient-to-r from-slate-900 to-teal-950 text-white p-4 sm:p-5 rounded-2xl border border-teal-800/60 shadow-md flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center shrink-0">
                      <Store className="w-5 h-5 text-teal-300" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-teal-300 block">
                        Verified Vendor
                      </span>
                      <h4 className="text-sm font-extrabold text-white">
                        {selectedProduct.vendorName || 'Kushi Memories 3D Casting'}
                      </h4>
                      <p className="text-xs text-teal-100/90 leading-relaxed">
                        Fulfilled by <strong>{selectedProduct.vendorName || 'Kushi Memories 3D Casting'}</strong> across Bangalore &amp; Bangalore Rural. Direct mobile contact details are shared immediately on screen and via Email &amp; SMS once your 50% advance payment is confirmed.
                      </p>
                    </div>
                  </div>
                ) : (() => {
                  const matchingVendor = vendors.find(v => v.id === selectedProduct.vendorId || v.slug === selectedProduct.vendorSlug || v.storeName === selectedProduct.brand) || vendors[0];
                  if (!matchingVendor) return null;

                  return (
                    <div className="bg-gradient-to-r from-slate-900 to-rose-950 text-white p-4 sm:p-5 rounded-2xl border border-rose-900/50 shadow-md">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={matchingVendor.logo}
                            alt={matchingVendor.storeName}
                            className="w-12 h-12 rounded-xl object-cover border-2 border-rose-400/40 bg-white"
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-black uppercase text-amber-300 tracking-wider">
                                🏬 Vernunt Verified Merchant
                              </span>
                              {matchingVendor.isVerified && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </div>
                            <h4 className="font-black text-sm text-white">{matchingVendor.storeName}</h4>
                            <p className="text-[11px] text-slate-300">
                              {matchingVendor.address.city}, {matchingVendor.address.state} • ⭐ {matchingVendor.rating} ({matchingVendor.totalReviews} reviews)
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProduct(null);
                              setInquiryVendor(matchingVendor);
                            }}
                            className="flex-1 sm:flex-none px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition border border-white/20 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Ask Question</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProduct(null);
                              setSelectedVendor(matchingVendor);
                              setActiveView('vendor_store');
                            }}
                            className="flex-1 sm:flex-none px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black transition shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Store className="w-3.5 h-3.5" />
                            <span>Visit Storefront</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Verified Parent Reviews Section */}
              <div className="border-t border-slate-200 pt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-black text-sm text-slate-900 uppercase tracking-wide">
                      Verified Parent Reviews ({selectedProduct.reviews.length})
                    </h3>
                    <p className="text-xs text-slate-500">Real feedback from parents across Bangalore, Mumbai, Delhi, etc.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowReviewForm(prev => !prev)}
                    className="px-3 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-bold transition border border-rose-200 cursor-pointer"
                  >
                    {showReviewForm ? 'Cancel Review' : '+ Write Parent Review'}
                  </button>
                </div>

                {/* Review Form */}
                {showReviewForm && (
                  <form onSubmit={handleSubmitReview} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
                    <h4 className="font-bold text-slate-800">Write Your Feedback</h4>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">Your Rating:</label>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            onClick={() => setNewReviewRating(star)}
                            className={`w-5 h-5 cursor-pointer transition ${star <= newReviewRating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'}`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-600 block mb-1">Review Headline *</label>
                        <input
                          type="text"
                          required
                          value={newReviewTitle}
                          onChange={(e) => setNewReviewTitle(e.target.value)}
                          placeholder="e.g. My 5-year-old was thrilled!"
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-600 block mb-1">Child's Age</label>
                        <input
                          type="text"
                          value={newReviewAge}
                          onChange={(e) => setNewReviewAge(e.target.value)}
                          placeholder="e.g. Child Age: 3 yrs"
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-slate-600 block mb-1">Review Comments *</label>
                      <textarea
                        rows={3}
                        required
                        value={newReviewComment}
                        onChange={(e) => setNewReviewComment(e.target.value)}
                        placeholder="Tell other parents about durability, child engagement, and safety..."
                        className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                      ></textarea>
                    </div>

                    <button
                      type="submit"
                      className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-rose-700 transition cursor-pointer"
                    >
                      Submit Review
                    </button>
                  </form>
                )}

                {/* Reviews List */}
                <div className="space-y-3">
                  {selectedProduct.reviews.map(rev => (
                    <div key={rev.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{rev.authorName}</span>
                          {rev.verifiedBuyer && (
                            <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Verified Parent Buyer
                            </span>
                          )}
                          {rev.childAge && <span className="text-[10px] text-slate-400">({rev.childAge})</span>}
                        </div>
                        <span className="text-[10px] text-slate-400">{rev.date}</span>
                      </div>

                      <div className="flex items-center text-amber-500">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            className={`w-3 h-3 ${star <= rev.rating ? 'fill-amber-500' : 'text-slate-300'}`}
                          />
                        ))}
                      </div>

                      <h5 className="font-bold text-slate-800">{rev.title}</h5>
                      <p className="text-slate-600 leading-relaxed">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recently Viewed Products in Detail Modal */}
              {recentlyViewedProducts.filter(p => p.id !== selectedProduct.id).length > 0 && (
                <div className="border-t border-slate-200 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-rose-600" />
                      <h4 className="font-black text-xs sm:text-sm text-slate-900 uppercase tracking-wide">
                        Recently Viewed While Browsing
                      </h4>
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Click to compare with other items
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {recentlyViewedProducts
                      .filter(p => p.id !== selectedProduct.id)
                      .slice(0, 4)
                      .map(p => (
                        <div
                          key={p.id}
                          onClick={() => handleOpenProduct(p)}
                          className="group p-2.5 rounded-xl border border-slate-200 hover:border-rose-400 hover:shadow-xs bg-slate-50/50 hover:bg-white transition cursor-pointer flex flex-col justify-between"
                        >
                          <div className="aspect-square rounded-lg overflow-hidden bg-white border border-slate-100 mb-2">
                            <img
                              src={p.featuredImage}
                              alt={p.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] font-bold text-rose-700 uppercase block truncate">
                              {p.ageLabel}
                            </span>
                            <h5 className="text-xs font-bold text-slate-900 line-clamp-1 group-hover:text-rose-700 transition">
                              {p.name}
                            </h5>
                            <div className="flex items-baseline gap-1.5 mt-1 font-mono">
                              <span className={`text-xs font-black ${p.price === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                                {p.price === 0 ? 'FREE' : `₹${p.price.toLocaleString('en-IN')}`}
                              </span>
                              {p.regularPrice > p.price && (
                                <span className="text-[10px] text-slate-400 line-through">
                                  ₹{p.regularPrice.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Fixed Bottom Action Bar for ALL Products (Total Price + Book Now) */}
            {(() => {
              const isCasting = Boolean(selectedProduct.isServiceBookingProduct);
              const autoTravelFee =
                isCasting && castingBookingSelection.serviceable
                  ? castingBookingSelection.travelFee
                  : 0;
              const addOnTotal = isCasting
                ? calculateSelectedAddOnsTotal(castingBookingSelection.selectedAddOns).pricedAddOnsTotal
                : 0;
              const unitTotalPrice = isCasting
                ? castingBookingSelection.packageOption.price + autoTravelFee + addOnTotal
                : selectedProduct.price;
              const unitRegularTotalPrice = isCasting
                ? castingBookingSelection.packageOption.regularPrice + autoTravelFee + addOnTotal
                : selectedProduct.regularPrice;
              const isSingleLimitedProduct = isSinglePerUserProduct(selectedProduct);
              const alreadyPurchasedThisProduct = isSingleLimitedProduct
                ? hasPurchasedLimitedProduct(selectedProduct.id)
                : false;
              const grandSelectedTotal = unitTotalPrice * (isSingleLimitedProduct ? 1 : detailQuantity);
              const grandRegularTotal = unitRegularTotalPrice * (isSingleLimitedProduct ? 1 : detailQuantity);
              const advanceAmount = Math.round(grandSelectedTotal * 0.5);
              const canBook = alreadyPurchasedThisProduct
                ? false
                : isCasting
                  ? castingBookingSelection.serviceable && Boolean(castingBookingSelection.appointmentDate)
                  : isProductDeliverable;

              const handleBookNowClick = () => {
                if (alreadyPurchasedThisProduct) {
                  showToast('You have already purchased this book. Only 1 book is allowed per user.');
                  return;
                }
                if (isCasting) {
                  if (!castingBookingSelection.serviceable) {
                    showToast('Available only in Bangalore & Bangalore Rural.');
                    return;
                  }
                  if (!castingBookingSelection.appointmentDate || !castingBookingSelection.appointmentTimeSlot) {
                    showToast('Please select an available home visit date and time slot.');
                    return;
                  }
                  const pkg = castingBookingSelection.packageOption;
                  handleAddToCart(
                    selectedProduct,
                    detailQuantity,
                    {
                      'Casting Package': `${pkg.name} (${pkg.approxFrameSize})`,
                      ...(castingBookingSelection.selectedAddOns.length > 0
                        ? { 'Selected Add-Ons': castingBookingSelection.selectedAddOns.join(', ') }
                        : {}),
                    },
                    true,
                    {
                      unitPrice: unitTotalPrice,
                      unitRegularPrice: unitRegularTotalPrice,
                      variationId: pkg.variationId,
                      serviceBooking: {
                        appointmentDate: castingBookingSelection.appointmentDate,
                        appointmentDateLabel: formatBookingDateLabel(castingBookingSelection.appointmentDate),
                        appointmentTimeSlot: castingBookingSelection.appointmentTimeSlot,
                        selectedAddOns: castingBookingSelection.selectedAddOns,
                        customerPincode: castingBookingSelection.customerPincode,
                        distanceKm: castingBookingSelection.distanceKm,
                        travelFee: castingBookingSelection.travelFee,
                        travelFeeIncludedInPrice: true,
                        travelTierLabel: castingBookingSelection.travelTierLabel,
                        babyOrFamilyName: castingBookingSelection.babyOrFamilyName,
                        specialNotes: castingBookingSelection.specialNotes,
                        uploadedPhotoDataUrl: castingBookingSelection.uploadedPhotoDataUrl || undefined,
                        uploadedPhotoName: castingBookingSelection.uploadedPhotoName || undefined,
                      },
                    }
                  );
                  if (castingBookingSelection.customerPincode?.length === 6) {
                    setShippingAddress((prev) => ({
                      ...prev,
                      pincode: castingBookingSelection.customerPincode,
                      city: prev.city || 'Bengaluru',
                      state: prev.state || 'Karnataka',
                    }));
                  }
                  setSelectedProduct(null);
                  return;
                }

                if (!isProductDeliverable) return;
                handleAddToCart(selectedProduct, isSingleLimitedProduct ? 1 : detailQuantity, selectedAttributes, true);
                setSelectedProduct(null);
              };

              return (
                <div className="shrink-0 border-t border-slate-200 bg-white px-4 sm:px-6 py-3 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] flex items-center justify-between gap-3">
                  {/* Left: Total Price of Selected Product + Compact Quantity */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block leading-none">
                        Total Price
                      </span>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span className="text-lg sm:text-xl font-black font-mono text-slate-900 leading-tight">
                          ₹{grandSelectedTotal.toLocaleString('en-IN')}
                        </span>
                        {grandRegularTotal > grandSelectedTotal && (
                          <span className="text-[11px] text-slate-400 line-through font-mono hidden sm:inline">
                            ₹{grandRegularTotal.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold text-teal-700 block whitespace-nowrap">
                        {isCasting ? (
                          <>
                            <span className="sm:hidden">50% now: ₹{advanceAmount.toLocaleString('en-IN')}</span>
                            <span className="hidden sm:inline">50% Advance: ₹{advanceAmount.toLocaleString('en-IN')} • Home visit incl.</span>
                          </>
                        ) : isSingleLimitedProduct ? (
                          'Qty: 1 (Limit: 1 per user)'
                        ) : (
                          `Qty: ${detailQuantity} • Incl. taxes`
                        )}
                      </span>
                    </div>

                    <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 shrink-0">
                      <button
                        type="button"
                        disabled={isSingleLimitedProduct}
                        onClick={() => setDetailQuantity((prev) => Math.max(1, prev - 1))}
                        className={`p-1.5 sm:p-2 text-slate-600 ${isSingleLimitedProduct ? 'opacity-40 cursor-not-allowed' : 'hover:text-slate-900 cursor-pointer'}`}
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 sm:px-2.5 font-mono font-bold text-xs sm:text-sm text-slate-900">
                        {isSingleLimitedProduct ? 1 : detailQuantity}
                      </span>
                      <button
                        type="button"
                        disabled={isSingleLimitedProduct}
                        onClick={() => {
                          if (isSingleLimitedProduct) return;
                          setDetailQuantity((prev) => prev + 1);
                        }}
                        className={`p-1.5 sm:p-2 text-slate-600 ${isSingleLimitedProduct ? 'opacity-40 cursor-not-allowed' : 'hover:text-slate-900 cursor-pointer'}`}
                        title={isSingleLimitedProduct ? 'Limit: 1 book per user' : 'Increase quantity'}
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Right: Wishlist + Book Now CTA */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleToggleWishlist(selectedProduct.id, e)}
                      className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                      title="Wishlist"
                      aria-label="Toggle wishlist"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          wishlist.includes(selectedProduct.id)
                            ? 'text-rose-600 fill-rose-600'
                            : 'text-slate-600'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      disabled={!canBook}
                      onClick={handleBookNowClick}
                      className={`py-2.5 px-5 sm:px-7 font-black text-xs sm:text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 whitespace-nowrap ${
                        canBook
                          ? isCasting
                            ? 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer active:scale-95'
                            : 'bg-rose-700 hover:bg-rose-800 text-white cursor-pointer active:scale-95'
                          : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-80'
                      }`}
                    >
                      <ShoppingBag className="w-4 h-4 shrink-0" />
                      <span>{alreadyPurchasedThisProduct ? 'Purchased (Max 1)' : 'Book Now'}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CART SLIDE-OVER DRAWER                                                    */}
      {/* ========================================================================= */}
      {isCartOpen && (
        <div className="fixed inset-0 z-[90] overflow-hidden animate-fade-in">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setIsCartOpen(false)}></div>
          <div className="absolute inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
            <div className="w-full sm:w-screen max-w-full sm:max-w-md bg-white shadow-2xl flex flex-col">
              {/* Drawer Header */}
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-rose-700" />
                  <h3 className="font-black text-base text-slate-900">Your Shopping Cart ({cartItemCount})</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Free Delivery Meter */}
              {(() => {
                const allItemsFree = cart.length > 0 && cart.every(it => {
                  const p = it.product;
                  return Boolean(
                    p?.isFreeShipping === true ||
                    p?.shippingFee === 0 ||
                    p?.defaultShippingFee === 0 ||
                    (p as any)?.freeShipping === true ||
                    p?.badges?.some(b => b.toLowerCase().includes('free shipping'))
                  );
                });
                const qualifies = cartSubtotal >= 499 || allItemsFree || shippingFee === 0;

                return (
                  <div className="bg-rose-50 px-5 py-2.5 border-b border-rose-100 text-xs">
                    {qualifies ? (
                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          {allItemsFree
                            ? '🎉 Free Shipping included on this product!'
                            : 'You qualified for FREE Express Courier Delivery! 🎉'}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-rose-900 font-semibold">
                          <span>Add ₹{Math.max(0, 499 - cartSubtotal)} more for FREE Delivery!</span>
                          <span>₹{cartSubtotal} / ₹499</span>
                        </div>
                        <div className="w-full bg-rose-200 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-rose-600 h-full rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(100, (cartSubtotal / 499) * 100)}%` }}
                          ></div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Cart Items List */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {cart.length === 0 ? (
                  <div className="text-center py-16 space-y-3">
                    <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-2xl">
                      🛒
                    </div>
                    <h4 className="font-bold text-slate-800 text-base">Your cart is empty</h4>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">
                      Explore safe sensory toys, Montessori blocks, and moral storybooks for your child.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsCartOpen(false)}
                      className="px-4 py-2 bg-rose-700 text-white text-xs font-bold rounded-xl hover:bg-rose-800 transition cursor-pointer"
                    >
                      Continue Shopping
                    </button>
                  </div>
                ) : (
                  cart.map(item => (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-white shadow-2xs"
                    >
                      <img
                        src={item.product?.featuredImage}
                        alt={item.product?.name}
                        className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-100"
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-xs text-slate-900 truncate">{item.product?.name}</h4>
                        {item.selectedAttributes && Object.keys(item.selectedAttributes).length > 0 && (
                          <p className="text-[10px] text-slate-400 truncate">
                            {Object.entries(item.selectedAttributes).map(([k, v]) => `${k}: ${v}`).join(' | ')}
                          </p>
                        )}
                        {item.serviceBooking?.uploadedPhotoDataUrl && (
                          <div className="mt-1.5 flex items-center gap-2 bg-teal-50/70 border border-teal-200 rounded-lg p-1.5">
                            <img
                              src={item.serviceBooking.uploadedPhotoDataUrl}
                              alt={item.serviceBooking.uploadedPhotoName || 'Uploaded photo'}
                              className="w-8 h-8 rounded object-cover border border-teal-200 shrink-0"
                            />
                            <span className="text-[10px] font-bold text-teal-900 truncate">
                              Photo attached: {item.serviceBooking.uploadedPhotoName || 'Full Frame Print'}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-2 mt-1">
                          <div className="flex items-baseline gap-1 font-mono">
                            <span className={`font-bold text-xs ${item.unitPrice === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                              {item.unitPrice === 0 ? 'FREE' : `₹${item.unitPrice}`}
                            </span>
                            {item.unitRegularPrice > item.unitPrice && (
                              <span className="text-[10px] text-slate-400 line-through">₹{item.unitRegularPrice}</span>
                            )}
                          </div>
                          {Boolean(
                            item.product?.isFreeShipping === true ||
                            item.product?.shippingFee === 0 ||
                            item.product?.defaultShippingFee === 0 ||
                            (item.product as any)?.freeShipping === true ||
                            item.product?.badges?.some(b => b.toLowerCase().includes('free shipping'))
                          ) && (
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-sm">
                              Free Shipping
                            </span>
                          )}
                        </div>

                        {/* Stepper and Delete */}
                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center border border-slate-200 rounded-lg bg-slate-50">
                              <button
                                type="button"
                                onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)}
                                className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2 font-mono font-bold text-xs text-slate-900">{item.quantity}</span>
                              <button
                                type="button"
                                disabled={isSinglePerUserProduct(item.product) && item.quantity >= 1}
                                onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
                                title={isSinglePerUserProduct(item.product) ? 'Limit: 1 book per user' : 'Increase'}
                                className={`p-1 text-slate-600 ${
                                  isSinglePerUserProduct(item.product) && item.quantity >= 1
                                    ? 'opacity-40 cursor-not-allowed'
                                    : 'hover:text-slate-900 cursor-pointer'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            {isSinglePerUserProduct(item.product) && (
                              <span className="text-[10px] font-bold text-slate-500">1 max/user</span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.id, 0)}
                            className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}

                {/* Lifecycle-Based Complementary Add-Ons (Reacting Dynamically to Cart Items) */}
                {cart.length > 0 && complementaryCartRecs.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-rose-600" />
                        <span>Parents Adding This Next Needed</span>
                      </span>
                      <span className="text-[10px] text-slate-400">Lifecycle AI</span>
                    </div>
                    <div className="space-y-2">
                      {complementaryCartRecs.slice(0, 3).map(({ product, reason }) => (
                        <div
                          key={product.id}
                          className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 bg-slate-50/70"
                        >
                          <img
                            src={product.featuredImage}
                            alt={product.name}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <h5 className="text-xs font-bold text-slate-900 truncate">{product.name}</h5>
                            <p className="text-[10px] text-slate-500 line-clamp-1">{reason}</p>
                            <span className={`font-mono text-[11px] font-bold ${product.price === 0 ? 'text-emerald-700' : 'text-slate-800'}`}>
                              {product.price === 0 ? 'FREE' : `₹${product.price}`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddToCart(product, 1, {}, false)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Dynamic Parent-Account Offer / Incentive */}
                {cart.length > 0 && dynamicParentOffer && (
                  <div className={`p-3 rounded-xl border space-y-2 ${
                    dynamicParentOffer.segment === 'LOYAL_REPEAT_PARENT'
                      ? 'bg-indigo-50/80 border-indigo-200'
                      : 'bg-emerald-50/80 border-emerald-200'
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-black uppercase tracking-wider ${
                        dynamicParentOffer.segment === 'LOYAL_REPEAT_PARENT' ? 'text-indigo-800' : 'text-emerald-800'
                      }`}>
                        {dynamicParentOffer.badgeText}
                      </span>
                      <span className="text-[10px] text-slate-500">Parent Account Personalized</span>
                    </div>
                    <h5 className="text-xs font-bold text-slate-900">{dynamicParentOffer.headline}</h5>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{dynamicParentOffer.description}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[10px] text-slate-500">{dynamicParentOffer.marginPreservedNote}</span>
                      {dynamicParentOffer.actionType === 'APPLY_COUPON' && dynamicParentOffer.couponCode && (
                        <button
                          type="button"
                          onClick={() => handleApplyCoupon(dynamicParentOffer.couponCode, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          {dynamicParentOffer.actionLabel}
                        </button>
                      )}
                      {dynamicParentOffer.actionType === 'UNLOCK_EVENT_VIP_DROP' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEarlyEventDropUnlocked(true);
                            try {
                              localStorage.setItem('vernunt_vip_event_drop_unlocked', 'true');
                            } catch {
                              // ignore
                            }
                            showToast('VIP Early Access to Upcoming Vernunt Event Drops Unlocked!');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                            earlyEventDropUnlocked
                              ? 'bg-emerald-700 text-white'
                              : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                          }`}
                        >
                          {earlyEventDropUnlocked ? 'VIP Pass Active ✓' : dynamicParentOffer.actionLabel}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Cart Footer: Coupons & Checkout */}
              {cart.length > 0 && (
                <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-3 shrink-0">
                  {/* Coupon & Google Pay Rewards Input */}
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Coupon or GPay code (e.g. GPAY150)"
                        value={couponCodeInput}
                        onChange={(e) => setCouponCodeInput(e.target.value)}
                        className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs uppercase font-mono font-bold outline-hidden focus:border-rose-500"
                      />
                      <button
                        type="button"
                        disabled={isValidatingCoupon}
                        onClick={() => handleApplyCoupon()}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-60"
                      >
                        {isValidatingCoupon ? 'Checking...' : 'Apply'}
                      </button>
                    </div>
                    {couponMessage && (
                      <p className={`text-[10px] font-semibold ${couponMessage.type === 'success' ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {couponMessage.text}
                      </p>
                    )}
                  </div>

                  {/* Summary Totals */}
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal:</span>
                      <span className="font-mono font-semibold">₹{cartSubtotal.toLocaleString('en-IN')}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Discount ({appliedCoupon?.code}):</span>
                        <span className="font-mono">-₹{discountAmount.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>Shipping:</span>
                      <span className="font-mono font-semibold">
                        {shippingFee === 0 ? <span className="text-emerald-600 font-bold">FREE</span> : `₹${shippingFee}`}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-200">
                      <span>Total:</span>
                      <span className="font-mono text-rose-700 text-base">₹{cartGrandTotal.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  {/* Checkout Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsCartOpen(false);
                      setIsCheckoutOpen(true);
                      setCheckoutStep(1);
                    }}
                    className="w-full py-3 bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-800 hover:to-rose-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MULTI-STEP CHECKOUT MODAL                                                 */}
      {/* ========================================================================= */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-fade-in">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]">
            {/* Checkout Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-sm">Vernunt 256-Bit Encrypted Secure Checkout</span>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Indicator */}
            {checkoutStep < 4 && (
              <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-500">
                <div className={`flex items-center gap-1.5 ${checkoutStep >= 1 ? 'text-rose-700' : ''}`}>
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${checkoutStep >= 1 ? 'bg-rose-700 text-white' : 'bg-slate-200'}`}>1</span>
                  <span>Address</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                <div className={`flex items-center gap-1.5 ${checkoutStep >= 2 ? 'text-rose-700' : ''}`}>
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${checkoutStep >= 2 ? 'bg-rose-700 text-white' : 'bg-slate-200'}`}>2</span>
                  <span>Shipping</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                <div className={`flex items-center gap-1.5 ${checkoutStep >= 3 ? 'text-rose-700' : ''}`}>
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${checkoutStep >= 3 ? 'bg-rose-700 text-white' : 'bg-slate-200'}`}>3</span>
                  <span>Payment</span>
                </div>
              </div>
            )}

            {/* Quick Mobile / Email OTP Login Banner for Shop Checkout (No KYC Required) */}
            {checkoutStep === 1 && !userProfile && onRequireAuth && (
              <div className="bg-indigo-50/80 border-b border-indigo-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-indigo-700 shrink-0" />
                  <span>
                    <strong>No KYC needed to shop:</strong> Sign up or log in with Mobile or Email OTP to save orders &amp; track delivery.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Login / Sign Up (OTP)
                </button>
              </div>
            )}

            {/* Live Stock Availability Alert (Shown only if stock changes at payment time) */}
            {checkoutStep < 4 && stockCheckError && (
              <div className="bg-rose-50 border-b border-rose-200 px-6 py-2.5 flex items-center justify-between text-xs text-rose-900 font-bold animate-fadeIn">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{stockCheckError}</span>
                </div>
              </div>
            )}

            {/* Checkout Body Steps */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-800 flex-1">
              {/* STEP 1: Delivery Address */}
              {checkoutStep === 1 && (
                <div className="space-y-4 animate-fade-in">
                  <h3 className="font-black text-sm text-slate-900 uppercase tracking-wide">Enter Delivery Address</h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Full Name *</label>
                      <input
                        type="text"
                        value={shippingAddress.fullName}
                        onChange={(e) => setShippingAddress({ ...shippingAddress, fullName: e.target.value })}
                        placeholder="Enter recipient's full name"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-rose-500 font-medium"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-700 block">Mobile Phone (for delivery SMS) *</label>
                        {isUserLoggedIn ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            Verified Account
                          </span>
                        ) : isDeliveryPhoneVerified && deliveryVerifiedPhone === (shippingAddress.phone || '').replace(/\D/g, '').slice(-10) ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            OTP Verified
                          </span>
                        ) : null}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={shippingAddress.phone}
                          onChange={(e) => {
                            const val = e.target.value;
                            setShippingAddress({ ...shippingAddress, phone: val });
                            if (!isUserLoggedIn && isDeliveryPhoneVerified && val.replace(/\D/g, '').slice(-10) !== deliveryVerifiedPhone) {
                              setIsDeliveryPhoneVerified(false);
                            }
                          }}
                          placeholder="10-digit mobile number"
                          className="flex-1 bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-rose-500 font-medium font-mono"
                        />
                        {!isUserLoggedIn && !isDeliveryPhoneVerified && (
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSendDeliveryOtp()}
                              disabled={isSendingDeliveryOtp || deliveryOtpCountdown > 0}
                              className="px-2.5 py-1.5 bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 rounded-lg text-[11px] font-bold transition flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                              title="Send 6-digit SMS verification code"
                            >
                              <Smartphone className="w-3.5 h-3.5 text-rose-600" />
                              <span>
                                {isSendingDeliveryOtp
                                  ? 'Sending...'
                                  : deliveryOtpCountdown > 0
                                  ? `${deliveryOtpCountdown}s`
                                  : deliveryOtpSent
                                  ? 'Resend OTP'
                                  : 'Send SMS OTP'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Invisible Firebase Recaptcha Container */}
                      <div id="checkout-recaptcha-container"></div>

                      {/* Real-Time SMS OTP Verification Card - Only for guests / unauthenticated users */}
                      {!isUserLoggedIn && deliveryOtpSent && !isDeliveryPhoneVerified && (
                        <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 animate-fadeIn">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                              <Smartphone className="w-3.5 h-3.5 text-amber-600" />
                              Enter 6-Digit SMS Code
                            </span>
                            <span className="text-[10px] text-amber-700 font-mono">
                              Sent to +91 {(shippingAddress.phone || '').replace(/\D/g, '').slice(-10)}
                            </span>
                          </div>

                          {dispatchedDeliveryOtp && (
                            <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-950">
                              <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Code: <strong className="font-mono text-sm tracking-wider font-black text-emerald-800">{dispatchedDeliveryOtp}</strong></span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeliveryOtpCode(dispatchedDeliveryOtp);
                                  setDeliveryOtpError(null);
                                }}
                                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold transition cursor-pointer"
                              >
                                Auto-fill Code
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={6}
                              value={deliveryOtpCode}
                              onChange={(e) => setDeliveryOtpCode(e.target.value.replace(/\D/g, ''))}
                              placeholder="• • • • • •"
                              className="flex-1 tracking-widest text-center font-mono font-black text-sm bg-white border border-amber-300 rounded-lg py-1.5 outline-hidden focus:border-rose-600"
                            />
                            <button
                              type="button"
                              onClick={handleVerifyDeliveryOtp}
                              disabled={isVerifyingDeliveryOtp || deliveryOtpCode.length !== 6}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 disabled:opacity-50 shadow-xs cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isVerifyingDeliveryOtp ? 'Verifying...' : 'Verify OTP'}</span>
                            </button>
                          </div>
                          {deliveryOtpError && (
                            <p className="text-[10px] text-rose-600 font-bold flex items-center gap-1">
                              <AlertCircle className="w-3 h-3 text-rose-500 shrink-0" />
                              {deliveryOtpError}
                            </p>
                          )}

                          {/* 1-Minute SMS Inquiry Prompt & Alternative Verification Options */}
                          <OtpVerificationFallbackCard
                            phone={shippingAddress.phone || ''}
                            email={shippingAddress.email}
                            otpCountdown={deliveryOtpCountdown}
                            otpSent={deliveryOtpSent}
                            onYesReceived={() => {
                              setDeliveryOtpCountdown(60);
                              showToast('Please enter the 6-digit OTP code in the input.');
                            }}
                            onSelectGoogleLogin={handleDeliveryGoogleVerification}
                            onSelectEmailOtp={() => {
                              showToast(`📧 Verification instructions sent to ${shippingAddress.email || 'your email'}`);
                            }}
                            onSelectWhatsApp={() => {
                              const clean = (shippingAddress.phone || '').replace(/\D/g, '').slice(-10);
                              const url = `https://wa.me/91${clean}?text=Hello%20Vernunt,%20please%20send%20my%20checkout%20verification%20code`;
                              window.open(url, '_blank');
                              showToast(`WhatsApp verification opened for +91 ${clean}`);
                            }}
                            context="checkout"
                          />
                        </div>
                      )}

                      {/* Verified Badge */}
                      {isUserLoggedIn ? (
                        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-700 font-bold">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Logged in as {userProfile?.parentName || 'Parent'} • No OTP required</span>
                        </div>
                      ) : isDeliveryPhoneVerified ? (
                        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-700 font-bold">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Delivery mobile verified</span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">6-Digit PIN Code *</label>
                      <input
                        type="text"
                        maxLength={6}
                        value={shippingAddress.pincode}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                          if (val.startsWith('560')) {
                            setShippingAddress(prev => ({ ...prev, pincode: val, city: 'Bengaluru', state: 'Karnataka' }));
                          } else {
                            setShippingAddress(prev => ({
                              ...prev,
                              pincode: val,
                              city: prev.city === 'Bengaluru' && val.length >= 3 ? '' : prev.city,
                            }));
                          }
                        }}
                        placeholder="Enter 6-digit PIN code"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-rose-500 font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Email (for invoice PDF) *</label>
                      <input
                        type="email"
                        value={shippingAddress.email}
                        onChange={(e) => setShippingAddress({ ...shippingAddress, email: e.target.value })}
                        placeholder="Enter email for invoice PDF"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-rose-500 font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Flat, House No., Building, Apartment *</label>
                    <input
                      type="text"
                      value={shippingAddress.addressLine1}
                      onChange={(e) => setShippingAddress({ ...shippingAddress, addressLine1: e.target.value })}
                      placeholder="Flat / house number, building name, apartment / society"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-rose-500 font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Landmark (Optional)</label>
                      <input
                        type="text"
                        value={shippingAddress.landmark || ''}
                        onChange={(e) => setShippingAddress({ ...shippingAddress, landmark: e.target.value })}
                        placeholder="Nearby landmark (optional)"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">City *</label>
                      <input
                        type="text"
                        value={shippingAddress.city}
                        onChange={(e) => setShippingAddress({ ...shippingAddress, city: e.target.value })}
                        placeholder="City"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">State *</label>
                      <input
                        type="text"
                        value={shippingAddress.state}
                        onChange={(e) => setShippingAddress({ ...shippingAddress, state: e.target.value })}
                        placeholder="State"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Multi-Vendor Deliverability Alert Banner */}
                  {!cartDeliverability.isValid && (
                    <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 space-y-1 animate-fadeIn">
                      <div className="flex items-center gap-1.5 font-bold text-rose-800">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Delivery Location Alert for PIN {cleanPincode(shippingAddress.pincode)}</span>
                      </div>
                      <p className="text-[11px] text-rose-700 leading-relaxed">
                        {cartDeliverability.errorSummary}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!cartDeliverability.isValid}
                    onClick={handleProceedFromAddressStep}
                    className={`w-full py-3 font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 ${
                      cartDeliverability.isValid
                        ? 'bg-slate-900 hover:bg-rose-700 text-white cursor-pointer'
                        : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-80'
                    }`}
                  >
                    <span>
                      {cartDeliverability.isValid
                        ? 'Proceed to Delivery Speed'
                        : `Items Not Deliverable to PIN ${cleanPincode(shippingAddress.pincode)}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STEP 2: Package Weight, Dimensions & Pincode Logistics Calculation */}
              {checkoutStep === 2 && (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-black text-sm text-slate-900 uppercase tracking-wide">
                        Package Weight, Dimensions &amp; Shipping Charges
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Delivery to PIN: <strong className="font-mono text-slate-800">{shippingAddress.pincode}</strong> ({shippingAddress.city}, {shippingAddress.state})
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase">
                      <Truck className="w-3 h-3 text-emerald-600" />
                      Dynamic Rate
                    </span>
                  </div>

                  {/* 3 Metric Cards for Dead Weight, Dimensions, and Chargeable Weight */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-600 font-bold text-xs">
                        <Scale className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Actual Dead Weight</span>
                      </div>
                      <div className="font-mono font-black text-slate-900 text-base">
                        {cartShippingCalculation.totalDeadWeightKg} kg
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {cartShippingCalculation.totalDeadWeightGrams}g across {cartItemCount} item{cartItemCount > 1 ? 's' : ''}
                      </p>
                    </div>

                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-600 font-bold text-xs">
                        <Box className="w-3.5 h-3.5 text-purple-600" />
                        <span>Package Dimensions</span>
                      </div>
                      <div className="font-mono font-black text-slate-900 text-sm">
                        {cartShippingCalculation.packageDimensions.length} × {cartShippingCalculation.packageDimensions.width} × {cartShippingCalculation.packageDimensions.height} cm
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Volumetric: {cartShippingCalculation.volumetricWeightKg} kg
                      </p>
                    </div>

                    <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-2xl space-y-1">
                      <div className="flex items-center gap-1.5 text-rose-800 font-bold text-xs">
                        <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                        <span>Chargeable Weight</span>
                      </div>
                      <div className="font-mono font-black text-rose-900 text-base">
                        {cartShippingCalculation.chargeableWeightKg} kg
                      </div>
                      <p className="text-[10px] text-rose-700 font-medium">
                        {cartShippingCalculation.chargeableWeightKg === cartShippingCalculation.totalDeadWeightKg
                          ? 'Dead weight applied'
                          : 'Volumetric weight applied'}
                      </p>
                    </div>
                  </div>

                  {/* Calculated Shipping Charges Breakdown */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <div>
                        <span className="font-black text-slate-900 text-xs block">
                          Logistics Routing: {cartShippingCalculation.zoneName}
                        </span>
                        <span className="text-[10.5px] text-slate-500">
                          {cartShippingCalculation.zoneDescription}
                        </span>
                      </div>
                      <span className="font-mono text-xs bg-white px-2 py-0.5 rounded border border-slate-200 font-bold text-slate-700">
                        PIN {cleanPincode(shippingAddress.pincode)}
                      </span>
                    </div>

                    <div className="space-y-1 text-slate-600">
                      <div className="flex justify-between">
                        <span>Base Regional Shipping (Up to 500g):</span>
                        <span className="font-mono font-bold">₹{cartShippingCalculation.baseCharge}</span>
                      </div>
                      {cartShippingCalculation.weightCharge > 0 && (
                        <div className="flex justify-between">
                          <span>Incremental Weight ({cartShippingCalculation.chargeableWeightKg - 0.5 > 0 ? (cartShippingCalculation.chargeableWeightKg - 0.5).toFixed(2) : 0} kg extra):</span>
                          <span className="font-mono font-bold">+₹{cartShippingCalculation.weightCharge}</span>
                        </div>
                      )}
                      {cartShippingCalculation.oversizeCharge > 0 && (
                        <div className="flex justify-between text-amber-800">
                          <span>Oversize Dimension Surcharge:</span>
                          <span className="font-mono font-bold">+₹{cartShippingCalculation.oversizeCharge}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-900">Total Calculated Shipping:</span>
                      <div>
                        {cartShippingCalculation.isFreeShipping ? (
                          <div className="text-right">
                            <span className="font-mono font-black text-emerald-700 text-sm">FREE DELIVERY 🎉</span>
                            <span className="text-[10px] text-emerald-600 block">Orders above ₹{cartShippingCalculation.freeShippingThreshold} qualify</span>
                          </div>
                        ) : (
                          <span className="font-mono font-black text-rose-700 text-base">
                            ₹{cartShippingCalculation.totalShippingFee}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      100% Verified Non-Toxic Montessori Packaging with tamper-proof seal and doorstep delivery OTP.
                    </span>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setCheckoutStep(1)}
                      className="px-4 py-2.5 border border-slate-200 rounded-xl text-slate-700 font-bold hover:bg-slate-100 transition cursor-pointer"
                    >
                      Back to Address
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutStep(3)}
                      className="flex-1 py-3 bg-slate-900 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                    >
                      <span>Proceed to Payment</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Payment Method (Direct Google Pay UPI / Online Gateway) */}
              {checkoutStep === 3 && (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-sm text-slate-900 uppercase tracking-wide">
                      {directGpaySession ? 'Verify Direct Google Pay Payment' : 'Select Payment Method'}
                    </h3>
                    <span className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-600" /> Direct UPI Encrypted
                    </span>
                  </div>

                  {/* ACTIVE DIRECT GOOGLE PAY SESSION & POST-TRANSACTION VERIFICATION PANEL */}
                  {directGpaySession ? (
                    <div className="bg-emerald-50/70 border-2 border-emerald-500 rounded-2xl p-4 sm:p-5 space-y-4 animate-fade-in">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-3">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                            Direct Google Pay Checkout (Zero Gateway)
                          </span>
                          <h4 className="text-base font-black text-slate-900">
                            Pay ₹{directGpaySession.amountRupees.toLocaleString('en-IN')} Directly to {directGpaySession.payeeName}
                          </h4>
                          <p className="text-[11px] text-slate-600">
                            GPay Mobile: <strong className="font-mono text-slate-900">{directGpaySession.merchantPhoneDisplay}</strong> · VPA:{' '}
                            <strong className="font-mono text-slate-800">{directGpaySession.payeeVpa}</strong>
                          </p>
                        </div>
                        <span className="bg-emerald-600 text-white font-mono font-black text-base px-3 py-1.5 rounded-xl shadow-xs">
                          ₹{directGpaySession.amountRupees.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {gpayAppOpenedNotice && (
                        <div className="p-2.5 bg-white border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            Google Pay app request triggered! Complete payment in Google Pay, then enter your <strong>12-digit UPI Ref / UTR ID</strong> below to verify &amp; place your order.
                          </span>
                        </div>
                      )}

                      {/* Deep Link Buttons + QR Code for Desktop */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => launchDirectGpayApp(directGpaySession.gpayIntentUrl, directGpaySession.upiIntentUrl)}
                            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                          >
                            <Smartphone className="w-4 h-4" />
                            <span>Open Google Pay App (₹{directGpaySession.amountRupees})</span>
                          </button>
                          <a
                            href={directGpaySession.upiIntentUrl}
                            className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                            <span>Open via Any UPI App</span>
                          </a>
                          <div className="p-2.5 bg-white/90 border border-slate-200 rounded-xl text-[10.5px] text-slate-600 space-y-0.5">
                            <div>
                              <strong>Payable Total:</strong> ₹{directGpaySession.amountRupees.toLocaleString('en-IN')}
                            </div>
                            <div className="font-mono">
                              <strong>Txn Ref:</strong> {directGpaySession.txnRef}
                            </div>
                          </div>
                        </div>

                        {directGpaySession.qrCodeDataUrl && (
                          <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
                            <img
                              src={directGpaySession.qrCodeDataUrl}
                              alt="Scan with Google Pay QR"
                              className="w-36 h-36 object-contain"
                            />
                            <span className="text-[10px] font-bold text-slate-600 mt-1">
                              Scan with Google Pay on Mobile
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Post-Transaction Verification Form */}
                      <div className="bg-white p-4 rounded-xl border border-emerald-300 space-y-3">
                        <div>
                          <span className="text-[10.5px] font-black uppercase tracking-wider text-rose-700 block">
                            Step 2 · Required Payment Verification Before Order Placement
                          </span>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            After Google Pay shows <strong>Payment Successful</strong>, enter the <strong>12-digit UPI Transaction / UTR Number</strong> below to verify payment and place your order.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                              12-Digit UPI Ref / UTR Number *
                            </label>
                            <input
                              type="text"
                              value={directGpayUtrInput}
                              onChange={(e) => {
                                setDirectGpayUtrInput(e.target.value);
                                setDirectGpayVerifyError(null);
                              }}
                              placeholder="e.g. 634918274512"
                              className="w-full bg-slate-50 border border-slate-300 focus:border-emerald-600 rounded-lg px-3 py-2 text-xs font-mono font-bold outline-hidden"
                            />
                          </div>
                          <div>
                            <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                              Your Google Pay UPI ID (Optional)
                            </label>
                            <input
                              type="text"
                              value={directGpayPayerUpiInput}
                              onChange={(e) => setDirectGpayPayerUpiInput(e.target.value)}
                              placeholder="e.g. yourname@okicici"
                              className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-600 rounded-lg px-3 py-2 text-xs font-medium outline-hidden"
                            />
                          </div>
                        </div>

                        {directGpayVerifyError && (
                          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-700 font-bold flex items-start gap-1.5">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>{directGpayVerifyError}</span>
                          </div>
                        )}

                        <div className="flex gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setDirectGpaySession(null);
                              setDirectGpayVerifyError(null);
                            }}
                            className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-700 font-bold text-xs hover:bg-slate-100 transition cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isVerifyingDirectGpay || !directGpayUtrInput.trim()}
                            onClick={handleVerifyDirectGpayAndPlaceOrder}
                            className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            {isVerifyingDirectGpay ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                <span>Verifying Payment...</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Verify GPay Payment &amp; Place Order</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3">
                        {/* Direct Google Pay Option (Zero Gateway — Direct Credit to +918073749074) */}
                        {hasDirectGpayProduct && (
                          <div
                            onClick={() => setPaymentMethod('GooglePayDirect')}
                            className={`p-4 rounded-2xl border transition cursor-pointer space-y-2.5 ${
                              paymentMethod === 'GooglePayDirect'
                                ? 'bg-emerald-50/80 border-emerald-500 ring-1 ring-emerald-500/20 shadow-xs'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-sm shadow-xs shrink-0">
                                  <Smartphone className="w-5 h-5 text-emerald-400" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-slate-900 text-xs block">
                                      Pay Directly via Google Pay (GPay UPI)
                                    </span>
                                    <span className="bg-emerald-600 text-white text-[9.5px] font-black px-1.5 py-0.5 rounded-sm">
                                      No Gateway • Direct Credit
                                    </span>
                                  </div>
                                  <span className="text-[10.5px] text-slate-600">
                                    Opens Google Pay app on your mobile • Direct transfer to {DIRECT_GPAY_PHONE_DISPLAY} &amp; verifies before placing order
                                  </span>
                                </div>
                              </div>
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                                GPay Direct
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Unified White-Labeled Online Payment Gateway (Shown for regular / mixed carts) */}
                        {!onlyDirectGpayProducts && (
                          <div
                            onClick={() => setPaymentMethod('OnlineGateway')}
                            className={`p-4 rounded-2xl border transition cursor-pointer space-y-3 ${
                              paymentMethod !== 'COD' && paymentMethod !== 'GooglePayDirect'
                                ? 'bg-rose-50/70 border-rose-500 ring-1 ring-rose-500/20 shadow-xs'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-700 to-rose-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                                  <CreditCard className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-slate-900 text-xs block">
                                      Pay via Debit / Credit Card, NetBanking, UPI &amp; Wallets
                                    </span>
                                    <span className="bg-emerald-100 text-emerald-800 text-[9.5px] font-bold px-1.5 py-0.2 rounded-sm">
                                      Instant
                                    </span>
                                  </div>
                                  <span className="text-[10.5px] text-slate-500">
                                    Instant UPI (PhonePe, Google Pay, Paytm, BHIM, CRED), All Major Bank Cards &amp; 50+ NetBanking
                                  </span>
                                </div>
                              </div>
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" /> 256-Bit SSL
                              </span>
                            </div>

                            {paymentMethod !== 'COD' && paymentMethod !== 'GooglePayDirect' && (
                              <div className="pt-3 border-t border-rose-100 space-y-2.5 animate-fade-in">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
                                  <div className="p-2 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5 shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                                    <span className="font-bold text-slate-800">UPI (GPay / PhonePe)</span>
                                  </div>
                                  <div className="p-2 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5 shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                    <span className="font-bold text-slate-800">Credit / Debit Cards</span>
                                  </div>
                                  <div className="p-2 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5 shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                                    <span className="font-bold text-slate-800">50+ NetBanking</span>
                                  </div>
                                  <div className="p-2 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5 shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                    <span className="font-bold text-slate-800">CRED &amp; Wallets</span>
                                  </div>
                                </div>
                                <div className="p-2.5 bg-rose-50 border border-rose-200/80 rounded-lg text-[11px] text-rose-950 flex items-start gap-2">
                                  <Sparkles className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                  <span>
                                    Secure encrypted checkout overlay opens upon clicking. Authorize smoothly using any UPI app, bank card, or NetBanking account.
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Cash on Delivery Option - STRICTLY HIDDEN for 50% advance casting bookings & Direct GPay items */}
                        {isCodOffered && !hasCastingBookingInCart && !hasDirectGpayProduct && (
                          <div
                            onClick={() => setPaymentMethod('COD')}
                            className={`p-4 rounded-2xl border transition cursor-pointer space-y-2 animate-fade-in ${
                              paymentMethod === 'COD'
                                ? 'bg-amber-50/80 border-amber-500 ring-1 ring-amber-500/20 shadow-xs'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
                                  <DollarSign className="w-5 h-5" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900 text-xs block">Cash on Delivery (COD)</span>
                                    <span className="bg-amber-100 text-amber-900 text-[9px] font-bold px-1.5 py-0.5 rounded-sm">Fallback Activated</span>
                                  </div>
                                  <span className="text-[10.5px] text-slate-500">Pay cash or scan QR when logistics associate arrives at your doorstep</span>
                                </div>
                              </div>
                              <span className="text-[10px] text-slate-500 font-mono">Doorstep Payment</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Order Summary Recap */}
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                        <div className="flex justify-between text-slate-600">
                          <span>Item Subtotal ({cartItemCount} items):</span>
                          <span className="font-mono font-bold">
                            {cartSubtotal === 0 ? <span className="text-emerald-700">FREE (₹0)</span> : `₹${cartSubtotal.toLocaleString('en-IN')}`}
                          </span>
                        </div>
                        {discountAmount > 0 && (
                          <div className="flex justify-between text-rose-700">
                            <span>Coupon Discount:</span>
                            <span className="font-mono font-bold">-₹{discountAmount}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-600">
                          <span>
                            {hasCastingBookingInCart
                              ? 'Home Visit Service:'
                              : onlyDirectGpayProducts
                                ? 'Shipping & Handling:'
                                : `Calculated Shipping (${cartShippingCalculation.totalDeadWeightKg} kg):`}
                          </span>
                          <span className="font-mono font-bold">
                            {shippingFee === 0 ? (
                              <span className="text-emerald-700">
                                {hasCastingBookingInCart ? 'Included' : 'FREE'}
                              </span>
                            ) : (
                              `₹${shippingFee}`
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>{onlyDirectGpayProducts ? 'GST (0% Printed Book Exempt):' : 'GST Included:'}</span>
                          <span className="font-mono font-bold">₹{gstTaxAmount}</span>
                        </div>
                        <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                          <span className="font-bold text-slate-900 text-sm">
                            {castingAdvancePaymentBreakdown.isAdvanceSplit ? 'Total Order Value:' : 'Grand Total:'}
                          </span>
                          <span className="font-mono text-base font-black text-slate-900">₹{cartGrandTotal.toLocaleString('en-IN')}</span>
                        </div>

                        {castingAdvancePaymentBreakdown.isAdvanceSplit && (
                          <div className="mt-2 pt-2.5 border-t border-teal-200 bg-teal-50/70 -mx-2 px-3 py-2.5 rounded-xl space-y-1.5">
                            <div className="flex justify-between items-baseline">
                              <span className="font-black text-teal-900 text-sm">Payable Now (50% Advance):</span>
                              <span className="font-mono text-lg font-black text-teal-700">
                                ₹{castingAdvancePaymentBreakdown.amountPayableNow.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-700 text-[11px]">
                              <span>Remaining 50% Payable on Delivery (20–25 Days):</span>
                              <span className="font-mono font-bold text-amber-800">
                                ₹{castingAdvancePaymentBreakdown.balanceDueOnDelivery.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-teal-800 pt-0.5">
                              🔒 Vendor contact details will be revealed immediately on screen &amp; sent via Email and SMS once your 50% advance payment succeeds.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setCheckoutStep(2)}
                          className="px-4 py-2.5 border border-slate-200 rounded-xl text-slate-700 font-bold hover:bg-slate-100 transition cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={isProcessingPayment || isCheckingPaymentStock}
                          onClick={handlePlaceOrder}
                          className={`flex-1 py-3 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                            paymentMethod === 'GooglePayDirect'
                              ? 'bg-gradient-to-r from-slate-900 to-emerald-700 hover:from-slate-800 hover:to-emerald-800 text-white'
                              : 'bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-800 hover:to-rose-700 text-white'
                          }`}
                        >
                          {isProcessingPayment || isCheckingPaymentStock ? (
                            <>
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                              <span>
                                {isCheckingPaymentStock
                                  ? 'Checking Stock Availability...'
                                  : paymentMethod === 'GooglePayDirect'
                                    ? 'Preparing Direct Google Pay...'
                                    : 'Opening Secure Payment Gateway...'}
                              </span>
                            </>
                          ) : (
                            <>
                              {paymentMethod === 'GooglePayDirect' ? (
                                <Smartphone className="w-4 h-4 text-emerald-300" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-rose-200" />
                              )}
                              <span>
                                {paymentMethod === 'GooglePayDirect'
                                  ? `Pay ₹${cartGrandTotal.toLocaleString('en-IN')} via Google Pay`
                                  : paymentMethod === 'COD'
                                    ? `Confirm COD Order • ₹${cartGrandTotal.toLocaleString('en-IN')}`
                                    : castingAdvancePaymentBreakdown.isAdvanceSplit
                                      ? `Pay 50% Advance • ₹${castingAdvancePaymentBreakdown.amountPayableNow.toLocaleString('en-IN')}`
                                      : `Pay ₹${cartGrandTotal.toLocaleString('en-IN')} (Cards, UPI, NetBanking)`}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* STEP 4: Success & Invoice Download */}
              {checkoutStep === 4 && completedOrder && (
                <div className="text-center py-6 space-y-4 animate-fade-in">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto text-3xl shadow-sm">
                    ✓
                  </div>
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-700">Payment Successful</span>
                    <h3 className="text-2xl font-black text-slate-900 mt-1">Thank You For Your Order!</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Order ID: <strong className="font-mono text-slate-800">{completedOrder.orderNumber}</strong>
                    </p>
                    <p className="text-[11px] text-emerald-700 font-mono mt-0.5">
                      {completedOrder.paymentMethod === 'GooglePayDirect' ? 'Verified Google Pay UTR:' : 'Transaction Ref:'}{' '}
                      {completedOrder.paymentReferenceId}
                    </p>
                  </div>

                  {/* Unlocked Vendor Contact Card (Revealed ONLY after Payment Succeeds!) */}
                  {completedOrder.revealedVendorContacts && completedOrder.revealedVendorContacts.length > 0 && (
                    <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-4 max-w-md mx-auto text-left space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between gap-2 border-b border-emerald-200 pb-2">
                        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Assigned Studio Contact Unlocked
                        </span>
                        <span className="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                          Sent via Email &amp; SMS
                        </span>
                      </div>
                      {completedOrder.revealedVendorContacts.map((vc, idx) => (
                        <div key={`${vc.productId}-${idx}`} className="space-y-1.5 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-600">Studio Name:</span>
                            <span className="font-black text-slate-900">{vc.vendorName}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-600">Direct Mobile / WhatsApp:</span>
                            <a
                              href={`tel:${vc.vendorPhone.replace(/\s+/g, '')}`}
                              className="font-mono font-black text-teal-800 underline"
                            >
                              {vc.vendorPhone}
                            </a>
                          </div>
                          {vc.vendorEmail && (
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-600">Studio Email:</span>
                              <span className="font-bold text-slate-800">{vc.vendorEmail}</span>
                            </div>
                          )}
                          {vc.appointmentDate && (
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-600">Booked Home Visit:</span>
                              <span className="font-bold text-teal-900">
                                {vc.appointmentDate} ({vc.appointmentTimeSlot})
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-600">Estimated Delivery:</span>
                            <span className="font-bold text-slate-900">{vc.deliveryWindowLabel || '20–25 Days'}</span>
                          </div>
                          {typeof completedOrder.balanceDueOnDelivery === 'number' && completedOrder.balanceDueOnDelivery > 0 && (
                            <div className="flex justify-between gap-2 pt-1 border-t border-emerald-200">
                              <span className="text-slate-600">Remaining 50% on Delivery:</span>
                              <span className="font-mono font-black text-amber-800">
                                ₹{completedOrder.balanceDueOnDelivery.toLocaleString('en-IN')}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                      <p className="text-[10.5px] text-emerald-800 pt-1">
                        Your contact &amp; appointment details have also been emailed and sent via SMS to the studio so they can coordinate your home visit.
                      </p>
                      <p className="text-[10.5px] text-teal-900 bg-white/80 border border-emerald-200 rounded-lg p-2">
                        <strong>Frame Size Note:</strong> {CASTING_FRAME_SIZE_POST_PAYMENT_NOTE}
                      </p>
                    </div>
                  )}

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 max-w-md mx-auto text-left text-xs space-y-2.5">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                      <span className="text-[10px] font-black uppercase text-indigo-700 tracking-wider">
                        ⚡ Verified Shipping Fulfillment
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                        AWB: {completedOrder.shiprocketAwb || completedOrder.trackingNumber}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery To:</span>
                      <span className="font-bold text-slate-800">{completedOrder.shippingAddress.fullName} ({completedOrder.shippingAddress.pincode})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Courier Partner:</span>
                      <span className="font-bold text-indigo-700">{completedOrder.courierPartner || 'Delhivery Surface (via Shipping Network)'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Estimated Delivery:</span>
                      <span className="font-semibold text-emerald-700">
                        {completedOrder.items.some((i) => i.product?.isServiceBookingProduct)
                          ? '20–25 Days after Home Casting Visit'
                          : 'Tomorrow by 2:00 PM'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Payment Status:</span>
                      <span className="font-semibold text-slate-800">
                        {completedOrder.paymentMethod === 'GooglePayDirect'
                          ? `Google Pay Direct (${DIRECT_GPAY_PHONE_DISPLAY})`
                          : completedOrder.paymentMethod}{' '}
                        (
                        {completedOrder.advanceAmountPaid
                          ? `50% ADVANCE PAID: ₹${completedOrder.advanceAmountPaid.toLocaleString('en-IN')}`
                          : completedOrder.paymentStatus.toUpperCase()}
                        )
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-3">
                    <button
                      type="button"
                      onClick={() => setShiprocketTrackingModalOrder(completedOrder)}
                      className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-indigo-200" />
                      <span>Track Shipping</span>
                    </button>
                    <a
                      href={completedOrder.shiprocketLabelUrl || `/api/shiprocket/label/${completedOrder.shiprocketAwb || completedOrder.trackingNumber}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      title="Print Official Courier Shipping Barcode Label"
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-600" />
                      <span>Shipping Label</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setViewInvoiceOrder(completedOrder)}
                      className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-400" />
                      <span>Tax Invoice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCheckoutOpen(false);
                        setActiveView('orders');
                      }}
                      className="px-4 py-2.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                    >
                      My Orders Tab
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ORDER CANCELLATION CONFIRMATION MODAL                                    */}
      {/* ========================================================================= */}
      {orderToCancel && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto text-xl">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="font-black text-slate-900 text-lg">Cancel Order #{orderToCancel.orderNumber}?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to cancel this order? If payment was already completed, a 100% refund will be initiated to your original payment source.
              </p>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Order Value:</span>
                <span className="font-bold text-slate-800">₹{orderToCancel.totalAmount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status:</span>
                <span className="font-bold capitalize text-slate-800">{orderToCancel.paymentStatus}</span>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-100 transition cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={() => handleCancelOrderDirect(orderToCancel.id, 'Cancelled by customer on tracking page')}
                className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs transition cursor-pointer"
              >
                Yes, Cancel Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* GST INVOICE MODAL                                                         */}
      {/* ========================================================================= */}
      {viewInvoiceOrder && (
        <StoreInvoiceModal
          order={viewInvoiceOrder}
          onClose={() => setViewInvoiceOrder(null)}
        />
      )}

      {/* ========================================================================= */}
      {/* ADMIN 45-DAY PRODUCT SEARCH TELEMETRY MODAL                               */}
      {/* ========================================================================= */}
      {showAdminSearchLogsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-black">
                  <Search className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <span>45-Day Product Search Telemetry</span>
                    <span className="bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full uppercase">
                      Admin Access
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    View all products searched by users across the ecosystem with a rolling 45-day retention window
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminSearchLogsModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <AdminProductSearchesDesk
              onOpenProductDetail={(prodId) => {
                const p = products.find(prod => prod.id === prodId);
                if (p) {
                  setShowAdminSearchLogsModal(false);
                  handleOpenProduct(p);
                }
              }}
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SHIPROCKET REAL-TIME TRACKER MODAL                                        */}
      {/* ========================================================================= */}
      {shiprocketTrackingModalOrder && (
        <ShiprocketTrackerModal
          order={shiprocketTrackingModalOrder}
          onClose={() => setShiprocketTrackingModalOrder(null)}
        />
      )}
      {shiprocketTrackingModalAwb && (
        <ShiprocketTrackerModal
          awb={shiprocketTrackingModalAwb}
          onClose={() => setShiprocketTrackingModalAwb(null)}
        />
      )}

      {/* ========================================================================= */}
      {/* GOOGLE MERCHANT CENTER & SEARCH CONSOLE MODAL                             */}
      {/* ========================================================================= */}
      {showLocalMerchantModal && (
        <React.Suspense fallback={null}>
          <GoogleSearchConsoleAndMerchantModal
            isOpen={showLocalMerchantModal}
            onClose={() => setShowLocalMerchantModal(false)}
            onNavigateToTab={onNavigateToTab}
            initialTab="merchant"
          />
        </React.Suspense>
      )}

      {/* Mobile Sticky Floating Basket Bar (Matching Reference Screenshot) */}
      <FloatingBasketBar
        cart={cart}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {/* Admin Showcase & Carousel Manager Modal */}
      <AdminShowcaseManagerModal
        isOpen={showAdminShowcaseModal}
        onClose={() => setShowAdminShowcaseModal(false)}
        products={products}
        categories={categories}
        onToggleFeatured={handleToggleProductFeatured}
        onToggleHighlighted={handleToggleProductHighlighted}
        onBatchUpdate={handleBatchUpdateProducts}
      />

      {/* Admin Dimensional Shipping & PIN Code Rules Modal */}
      <AdminShippingRulesModal
        isOpen={showShippingRulesModal}
        onClose={() => setShowShippingRulesModal(false)}
        initialRules={storeSettings.shippingRules}
        onSaveRules={handleSaveShippingRules}
      />

      {/* Admin Product Weight & Dimensions (L × B × H) Modal */}
      {editingDimensionProduct && (
        <AdminProductDimensionModal
          isOpen={Boolean(editingDimensionProduct)}
          onClose={() => setEditingDimensionProduct(null)}
          product={editingDimensionProduct}
          onSave={handleSaveProductDimensions}
        />
      )}

      {/* Admin Product-to-Vendor Multi-Assignment Modal (Single or Multiple Vendors) */}
      <AdminProductVendorAssignModal
        isOpen={showAdminVendorAssignModal}
        onClose={() => setShowAdminVendorAssignModal(false)}
        products={products}
        initialProductId={vendorAssignProductId}
        onSaved={(prodId, assigned) => {
          showToast(`Assigned ${assigned.length} vendor(s) successfully!`);
          setProducts((prev) =>
            prev.map((p) =>
              p.id === prodId
                ? {
                    ...p,
                    assignedVendorIds: assigned.map((v) => v.vendorId || `phone:${v.phone}`),
                  }
                : p
            )
          );
        }}
      />

      {/* Payment Failure & COD Fallback Offer Modal */}
      {paymentFailureModal?.show && (
        <div className="fixed inset-0 z-[999999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-100 text-center space-y-4 animate-scale-up">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto text-3xl shadow-xs">
              ⚠️
            </div>
            <div>
              <h4 className="font-serif font-black text-lg text-slate-900">Payment Failed or Incomplete</h4>
              <p className="text-xs text-rose-600 font-semibold mt-1">
                {paymentFailureModal.reason || 'Payment could not be confirmed by bank (insufficient balance or technical issue).'}
              </p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Your order amount has not been deducted. Would you like to place this order using <strong>Cash on Delivery (COD)</strong> instead? You can pay cash or scan QR when your package is delivered to your doorstep.
              </p>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setIsCodOffered(true);
                  setPaymentMethod('COD');
                  setPaymentFailureModal(null);
                  completeOrder(
                    'COD',
                    `COD-${Date.now().toString().slice(-6)}`,
                    'pending',
                    'Customer opted into Cash on Delivery following online payment failure.'
                  );
                }}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 text-white rounded-xl text-xs font-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
              >
                <span>📦 Switch to Cash on Delivery (COD) &amp; Place Order</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsCodOffered(true);
                  setPaymentMethod('COD');
                  setPaymentFailureModal(null);
                  showToast('Cash on Delivery unlocked! You can review shipping and confirm order.');
                }}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Select COD &amp; Review Order Details
              </button>

              <button
                type="button"
                onClick={() => setPaymentFailureModal(null)}
                className="w-full py-2 text-slate-400 hover:text-slate-600 text-xs font-medium cursor-pointer"
              >
                Try Online Payment (UPI / Cards) Again
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
