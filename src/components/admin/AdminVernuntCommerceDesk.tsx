import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ShoppingCart, Package, Tag, FileText, Plus, Search, Filter,
  CheckCircle2, AlertCircle, Clock, Truck, Download, Eye, Edit, Trash2,
  IndianRupee, Sparkles, Check, X, Printer, ShieldCheck, Box, RefreshCw, BarChart2,
  Store, ToggleLeft, ToggleRight, CreditCard, Send, AlertTriangle, Building,
  ArrowUpRight, Users, ChevronRight, Settings, Sliders, Bell, Layers, Palette,
  Scale, Upload, Image as ImageIcon, Link as LinkIcon, HardDrive, HelpCircle, MapPin, Mail
} from 'lucide-react';
import { StoreOrder, StoreProduct, ProductOrderStatus, StoreSettings, StoreCategory, StoreAttribute, StoreAttributeTerm, DimensionalShippingRules } from '../../types/store.ts';
import { VendorProfile, VendorWithdrawal, VendorAnnouncement } from '../../types/vendor.ts';
import { 
  getStoredProducts, saveStoredProducts, 
  getStoredOrders, saveStoredOrders, 
  getStoredCategories, saveStoredCategories,
  getStoredAttributes, saveStoredAttributes,
  STORE_CATEGORIES 
} from '../../data/storeProducts.ts';
import { 
  getStoredVendors, saveStoredVendors, 
  getStoredWithdrawals, saveStoredWithdrawals, 
  getStoredStoreSettings, saveStoredStoreSettings, 
  INITIAL_ANNOUNCEMENTS 
} from '../../data/storeVendors.ts';
import { StoreInvoiceModal } from '../store/StoreInvoiceModal.tsx';
import { AdminCategoriesDesk } from './AdminCategoriesDesk.tsx';
import { AdminAttributesDesk } from './AdminAttributesDesk.tsx';
import { AdminProductSearchesDesk } from './AdminProductSearchesDesk.tsx';
import { AdminCommerceEngineDesk } from './AdminCommerceEngineDesk.tsx';
import { AdminCouponsGPayHub } from './AdminCouponsGPayHub.tsx';
import { AdminShippingRulesModal } from '../store/AdminShippingRulesModal.tsx';
import { AdminProductVendorAssignModal } from '../store/AdminProductVendorAssignModal.tsx';
import { AdminCustomProductStudioModal } from './AdminCustomProductStudioModal.tsx';
import { KIDS_3D_CASTING_PRODUCT_ID } from '../../utils/castingServiceUtils.ts';
import { saveStoredShippingRules } from '../../utils/pincodeChecker.ts';
import { uploadAndCompressProductImage } from '../../utils/imageOptimizer.ts';
import {
  fetchAiCatalogAssist,
  computeInventoryHealthSummary
} from '../../utils/marketplaceAiEngine.ts';
import { MarketplaceApiClient } from '../../services/marketplaceApiClient.ts';
import { authFetch } from '../../utils/adminAuthHeaders.ts';
import {
  loadRealProductsFromFirestore,
  loadRealVendorsFromFirestore,
  markRealProductDeletedInFirestore,
  mergeProductsWithFirestore,
  saveRealProductToFirestore,
  saveRealVendorToFirestore,
  syncAllProductsToFirestore
} from '../../utils/firebaseMarketplaceSync.ts';
import { LocationCoverageEditor } from '../common/LocationCoverageEditor.tsx';
import {
  DEFAULT_LOCATION_COVERAGE,
  formatLocationCoverageSummary,
  isValidCoordinatePair,
} from '../../utils/locationCoverage.ts';
import { RequestMissingFieldsModal } from './RequestMissingFieldsModal.tsx';

/**
 * Automatic WebP product image compression + server upload utility.
 * Converts uploaded photos into crisp lightweight WebP files (/uploads/products/*.webp)
 * with responsive thumbnail/hero caching and offline canvas fallback.
 */
const compressImageFile = async (file: File): Promise<{ dataUrl: string; sizeKB: number; originalSizeKB: number }> => {
  const result = await uploadAndCompressProductImage(file);
  return { dataUrl: result.url, sizeKB: result.sizeKB, originalSizeKB: result.originalSizeKB };
};

type CommerceDeskTab = 'orders' | 'products' | 'engine_locks' | 'search_analytics' | 'categories' | 'attributes' | 'vendors' | 'withdrawals' | 'moderation' | 'settings' | 'coupons' | 'taxes';

interface AdminVernuntCommerceDeskProps {
  onRefresh?: () => void;
  initialTab?: CommerceDeskTab;
}

export const AdminVernuntCommerceDesk: React.FC<AdminVernuntCommerceDeskProps> = ({ initialTab }) => {
  // Active Sub-Tab
  const [activeTab, setActiveTab] = useState<CommerceDeskTab>(initialTab || 'orders');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Master State
  const [orders, setOrders] = useState<StoreOrder[]>(getStoredOrders);
  const [products, setProducts] = useState<StoreProduct[]>(getStoredProducts);
  const [categories, setCategories] = useState<StoreCategory[]>(getStoredCategories);
  const [attributes, setAttributes] = useState<StoreAttribute[]>(getStoredAttributes);
  const [couponCampaignCount, setCouponCampaignCount] = useState<number>(7);
  const [vendors, setVendors] = useState<VendorProfile[]>(getStoredVendors);
  const [withdrawals, setWithdrawals] = useState<VendorWithdrawal[]>(getStoredWithdrawals);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(getStoredStoreSettings);
  const [announcements, setAnnouncements] = useState<VendorAnnouncement[]>(INITIAL_ANNOUNCEMENTS);
  const [missingFieldsVendor, setMissingFieldsVendor] = useState<VendorProfile | null>(null);

  // Filters
  const [orderSearch, setOrderSearch] = useState<string>('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [productSearch, setProductSearch] = useState<string>('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [productShowcaseFilter, setProductShowcaseFilter] = useState<'all' | 'featured' | 'highlighted' | 'deals'>('all');
  const [vendorSearch, setVendorSearch] = useState<string>('');
  const [categorySearch, setCategorySearch] = useState<string>('');
  const [attributeSearch, setAttributeSearch] = useState<string>('');

  // Modals
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<StoreOrder | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState<boolean>(false);
  const [isCustomStudioOpen, setIsCustomStudioOpen] = useState<boolean>(false);
  const [studioEditingProduct, setStudioEditingProduct] = useState<StoreProduct | null>(null);
  const [isVendorAssignOpen, setIsVendorAssignOpen] = useState<boolean>(false);
  const [vendorAssignTargetId, setVendorAssignTargetId] = useState<string>(KIDS_3D_CASTING_PRODUCT_ID);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [selectedWithdrawalForAction, setSelectedWithdrawalForAction] = useState<VendorWithdrawal | null>(null);
  const [payoutTxRef, setPayoutTxRef] = useState<string>('');
  const [isAiAssistingCatalog, setIsAiAssistingCatalog] = useState<boolean>(false);
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState<boolean>(false);
  const [broadcastTitle, setBroadcastTitle] = useState<string>('');
  const [broadcastContent, setBroadcastContent] = useState<string>('');
  const [isSyncingLive, setIsSyncingLive] = useState<boolean>(false);
  const [editingLocationVendor, setEditingLocationVendor] = useState<VendorProfile | null>(null);

  const syncLiveCommerceData = useCallback(async () => {
    setIsSyncingLive(true);
    try {
      const [ordersRes, productsRes, apiVendors, fsVendors, fsProducts] = await Promise.all([
        fetch('/api/marketplace/orders').then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/api/marketplace/products').then(r => r.ok ? r.json() : null).catch(() => null),
        MarketplaceApiClient.getVendors().catch(() => []),
        loadRealVendorsFromFirestore().catch(() => []),
        loadRealProductsFromFirestore().catch(() => [])
      ]);

      const apiOrders: StoreOrder[] = Array.isArray(ordersRes?.orders) ? ordersRes.orders : [];
      if (apiOrders.length > 0) {
        setOrders(prev => {
          const map = new Map<string, StoreOrder>();
          [...prev, ...apiOrders].forEach(o => { if (o?.id) map.set(o.id, o); });
          const merged = Array.from(map.values());
          saveStoredOrders(merged);
          return merged;
        });
      }

      const apiProducts: StoreProduct[] = Array.isArray(productsRes?.products) ? productsRes.products : [];
      if (apiProducts.length > 0 || fsProducts.length > 0) {
        setProducts(prev => {
          const merged = mergeProductsWithFirestore(prev, apiProducts, fsProducts, { includeDrafts: true });
          saveStoredProducts(merged);
          return merged;
        });
      }

      if (apiVendors.length > 0 || fsVendors.length > 0) {
        setVendors(prev => {
          const map = new Map<string, VendorProfile>();
          [...prev, ...apiVendors, ...fsVendors].forEach(v => { if (v?.id) map.set(v.id, v); });
          const merged = Array.from(map.values());
          saveStoredVendors(merged);
          return merged;
        });
      }
    } catch (err) {
      console.warn('[AdminVernuntCommerceDesk] Live sync warning:', err);
    } finally {
      setIsSyncingLive(false);
    }
  }, []);

  useEffect(() => {
    void syncLiveCommerceData();
  }, [syncLiveCommerceData]);

  const adminInventorySummary = useMemo(
    () => computeInventoryHealthSummary(products, orders),
    [products, orders]
  );

  // Category Modal
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState<boolean>(false);
  const [editingCategory, setEditingCategory] = useState<StoreCategory | null>(null);
  const [categoryFormData, setCategoryFormData] = useState<Partial<StoreCategory>>({
    name: '',
    slug: '',
    icon: '📦',
    description: '',
    ageTag: 'All Ages',
    bannerImage: '',
    thumbnailImage: '',
    displayOrder: 1,
    isFeatured: true,
    subcategories: []
  });
  const [subcategoryInput, setSubcategoryInput] = useState<string>('');

  // Attribute Modal
  const [isAttributeModalOpen, setIsAttributeModalOpen] = useState<boolean>(false);
  const [editingAttribute, setEditingAttribute] = useState<StoreAttribute | null>(null);
  const [attributeFormData, setAttributeFormData] = useState<Partial<StoreAttribute>>({
    name: '',
    slug: '',
    type: 'select',
    description: '',
    isGlobal: true,
    visibleOnProductPage: true,
    terms: []
  });

  // Attribute Terms Manager Modal
  const [selectedAttributeForTerms, setSelectedAttributeForTerms] = useState<StoreAttribute | null>(null);
  const [newTermName, setNewTermName] = useState<string>('');
  const [newTermSlug, setNewTermSlug] = useState<string>('');
  const [newTermColor, setNewTermColor] = useState<string>('#3B82F6');

  // Shipping Rules Modal State
  const [showAdminShippingRulesModal, setShowAdminShippingRulesModal] = useState<boolean>(false);

  // Online Payment Gateway Status
  const [gatewayConfigStatus] = useState<string>('Active (256-Bit SSL)');

  // Image upload & compression states (< 2 MB)
  const [imageInputMode, setImageInputMode] = useState<'upload' | 'url'>('upload');
  const [isCompressingImage, setIsCompressingImage] = useState<boolean>(false);
  const [imageCompressionMsg, setImageCompressionMsg] = useState<string>('');
  const [imageCompressionError, setImageCompressionError] = useState<string>('');
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  // Image file handler with auto-compression below 2MB
  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageCompressionError('');
    setImageCompressionMsg('');
    setIsCompressingImage(true);

    try {
      if (!file.type.startsWith('image/')) {
        throw new Error('Please select an image file (JPEG, PNG, WEBP).');
      }

      const { dataUrl, sizeKB, originalSizeKB } = await compressImageFile(file);
      setProductFormData(prev => ({ ...prev, featuredImage: dataUrl }));
      setImageCompressionMsg(
        originalSizeKB > 2000
          ? `✓ Compressed from ${(originalSizeKB / 1024).toFixed(1)} MB to ${sizeKB} KB (Strictly below 2 MB limit)`
          : `✓ Ready: ${sizeKB} KB (Under 2 MB limit)`
      );
    } catch (err: any) {
      setImageCompressionError(err?.message || 'Failed to process image');
    } finally {
      setIsCompressingImage(false);
      if (imageFileInputRef.current) {
        imageFileInputRef.current.value = '';
      }
    }
  };

  // Forms
  const [productFormData, setProductFormData] = useState<Partial<StoreProduct>>({
    name: '',
    brand: 'Vernunt Playgear',
    category: 'Montessori & STEM',
    price: 999,
    regularPrice: 1299,
    ageGroup: '3-6y',
    ageLabel: 'Ages 3 - 6 Yrs',
    featuredImage: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80',
    shortDescription: 'Certified non-toxic child developmental kit',
    description: '100% child-safe, BIS compliant, therapist-approved play equipment.',
    stockQuantity: 25,
    stockStatus: 'instock',
    manageStock: true,
    sku: 'VRN-NEW-' + Math.floor(100 + Math.random() * 900),
    hsnCode: '950300',
    gstRate: 12,
    weightGrams: undefined,
    dimensionsCm: undefined,
    isFreeShipping: false,
    shippingFee: 49,
    badges: ['100% Safe', 'BIS Certified'],
    isFeatured: true,
    isBestSeller: false,
    onSale: true,
    discountPercentage: 23,
    deliveryDaysEstimate: 2
  });

  // Save Settings Helper
  const handleToggleSetting = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) => {
    const updated = {
      ...storeSettings,
      [key]: value
    };
    setStoreSettings(updated);
    saveStoredStoreSettings(updated);
  };

  // Status Change handler
  const handleUpdateOrderStatus = (orderId: string, newStatus: ProductOrderStatus) => {
    void MarketplaceApiClient.updateOrderStatus({ orderId, status: newStatus });
    const updated = orders.map(ord => {
      if (ord.id === orderId) {
        return {
          ...ord,
          orderStatus: newStatus,
          paymentStatus: (newStatus === 'delivered' ? 'paid' : ord.paymentStatus) as any,
          statusHistory: [
            ...ord.statusHistory,
            {
              status: newStatus,
              timestamp: new Date().toLocaleString(),
              note: `Status updated to ${newStatus.replace('_', ' ')} by Admin Operations.`
            }
          ]
        };
      }
      return ord;
    });
    setOrders(updated);
    saveStoredOrders(updated);
  };

  // Tracking AWB update
  const handleUpdateTracking = (orderId: string, trackingNumber: string, courier: string) => {
    const existing = orders.find(o => o.id === orderId);
    void MarketplaceApiClient.updateOrderStatus({
      orderId,
      status: existing?.orderStatus || 'shipped',
      courierPartner: courier,
      trackingNumber
    });
    const updated = orders.map(ord => {
      if (ord.id === orderId) {
        return {
          ...ord,
          trackingNumber,
          courierPartner: courier
        };
      }
      return ord;
    });
    setOrders(updated);
    saveStoredOrders(updated);
  };

  // Stock update
  const handleUpdateProductStock = (productId: string, delta: number) => {
    let updatedProd: StoreProduct | undefined;
    const updated = products.map(p => {
      if (p.id === productId) {
        const newStock = Math.max(0, p.stockQuantity + delta);
        updatedProd = {
          ...p,
          stockQuantity: newStock,
          stockStatus: (newStock === 0 ? 'outofstock' : newStock < 5 ? 'lowstock' : 'instock') as any
        };
        return updatedProd;
      }
      return p;
    });
    setProducts(updated);
    saveStoredProducts(updated);
    if (updatedProd) {
      authFetch(`/api/marketplace/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stockQuantity: updatedProd.stockQuantity,
          stockStatus: updatedProd.stockStatus,
          updatedAt: new Date().toISOString()
        })
      }).catch(() => {});
      void saveRealProductToFirestore(updatedProd);
    }
  };

  // Vendor Status Toggles (Approve / Suspend / Activate)
  const handleUpdateVendorStatus = async (vendorId: string, status: 'active' | 'pending' | 'suspended') => {
    let previousStatus: string | undefined;
    let updatedVendor: VendorProfile | undefined;
    const updated = vendors.map(v => {
      if (v.id === vendorId) {
        previousStatus = v.status;
        updatedVendor = {
          ...v,
          status,
          isVerified: status === 'active'
        };
        return updatedVendor;
      }
      return v;
    });
    setVendors(updated);
    saveStoredVendors(updated);
    let emailFeedback = '';
    if (updatedVendor) {
      const [apiRes] = await Promise.all([
        MarketplaceApiClient.updateVendor(vendorId, { status, isVerified: status === 'active' }),
        saveRealVendorToFirestore(updatedVendor)
      ]);
      if (status === 'active' && previousStatus !== 'active') {
        const emailRes = apiRes?.notifications?.email;
        if (emailRes?.success) {
          emailFeedback = emailRes.deduplicated
            ? ' Approval email was already sent recently.'
            : ' Approval email sent to vendor.';
        } else if (emailRes?.error) {
          emailFeedback = ` Approval email could not be sent: ${emailRes.error}`;
        }
      }
    }
    alert(`Vendor status updated to "${status.toUpperCase()}".${emailFeedback}`);
  };

  // Override Vendor Commission Rate
  const handleUpdateVendorCommission = (vendorId: string, newRate: number) => {
    let updatedVendor: VendorProfile | undefined;
    const updated = vendors.map(v => {
      if (v.id === vendorId) {
        updatedVendor = {
          ...v,
          commissionRate: newRate
        };
        return updatedVendor;
      }
      return v;
    });
    setVendors(updated);
    saveStoredVendors(updated);
    if (updatedVendor) {
      void MarketplaceApiClient.updateVendor(vendorId, { commissionRate: newRate });
      void saveRealVendorToFirestore(updatedVendor);
    }
    alert(`Custom commission rate of ${newRate}% applied.`);
  };

  // Approve / Process Vendor Withdrawal
  const handleSettleWithdrawal = (withdrawalId: string, txRef: string) => {
    if (!txRef.trim()) {
      alert('Please enter a Bank / UPI Transaction Reference Number as proof.');
      return;
    }

    const updated = withdrawals.map(w => {
      if (w.id === withdrawalId) {
        return {
          ...w,
          status: 'processed' as const,
          transactionRef: txRef,
          processedAt: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
        };
      }
      return w;
    });
    setWithdrawals(updated);
    saveStoredWithdrawals(updated);

    setSelectedWithdrawalForAction(null);
    setPayoutTxRef('');
    alert(`Withdrawal marked as Processed & Settled! Proof ref: ${txRef}`);
  };

  // Moderate Vendor Product
  const handleModerateProduct = (productId: string, status: 'approved' | 'rejected') => {
    let updatedProd: StoreProduct | undefined;
    const updated = products.map(p => {
      if (p.id === productId) {
        updatedProd = {
          ...p,
          approvalStatus: status
        };
        return updatedProd;
      }
      return p;
    });
    setProducts(updated);
    saveStoredProducts(updated);
    if (updatedProd) {
      authFetch(`/api/marketplace/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalStatus: status, updatedAt: new Date().toISOString() })
      }).catch(() => {});
      void saveRealProductToFirestore(updatedProd).then((res) => {
        if (!res.synced) {
          alert(`Warning: Product status changed locally, but cloud sync failed (${res.error || 'sign in as Admin'}).`);
        }
      });
    }
    alert(`Product ${status === 'approved' ? 'Approved and is now live on marketplace!' : 'Rejected.'}`);
  };

  // Publish Broadcast to all Vendors
  const handlePublishBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle || !broadcastContent) return;

    const newAnn: VendorAnnouncement = {
      id: 'ann-' + Date.now(),
      title: broadcastTitle,
      content: broadcastContent,
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      priority: 'high',
      authorName: 'Vernunt Marketplace Admin'
    };

    setAnnouncements([newAnn, ...announcements]);
    setIsBroadcastModalOpen(false);
    setBroadcastTitle('');
    setBroadcastContent('');
    alert('Broadcast published to all seller dashboard portals!');
  };

  // Save Product
  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productFormData.name?.trim()) return;

    const isFree = Boolean(productFormData.isFreeShipping);
    const weightVal = productFormData.weightGrams ? Number(productFormData.weightGrams) : undefined;
    const hasDimensions = Boolean(
      (productFormData.dimensionsCm?.length && Number(productFormData.dimensionsCm.length) > 0) ||
      (productFormData.dimensionsCm?.width && Number(productFormData.dimensionsCm.width) > 0) ||
      (productFormData.dimensionsCm?.height && Number(productFormData.dimensionsCm.height) > 0)
    );
    const dims = hasDimensions ? {
      length: Number(productFormData.dimensionsCm?.length || 0),
      width: Number(productFormData.dimensionsCm?.width || 0),
      height: Number(productFormData.dimensionsCm?.height || 0),
    } : undefined;

    const baseBadges = (productFormData.badges || ['100% Safe', 'BIS Certified']).filter(
      b => !b.toLowerCase().includes('free shipping')
    );
    const finalBadges = isFree ? [...baseBadges, 'Free Shipping'] : baseBadges;
    const fee = isFree ? 0 : Number(productFormData.shippingFee ?? 49);

    if (editingProduct) {
      const savedEdited: StoreProduct = {
        ...editingProduct,
        ...productFormData,
        weightGrams: weightVal,
        dimensionsCm: dims,
        isFreeShipping: isFree,
        shippingFee: fee,
        defaultShippingFee: fee,
        badges: finalBadges
      } as StoreProduct;
      const updated = products.map(p => p.id === editingProduct.id ? savedEdited : p);
      setProducts(updated);
      saveStoredProducts(updated);
      authFetch(`/api/marketplace/products/${encodeURIComponent(savedEdited.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savedEdited)
      }).catch(() => {});
      void saveRealProductToFirestore(savedEdited).then((res) => {
        if (!res.synced) {
          alert(`Warning: Product edit saved locally, but cloud sync failed (${res.error || 'sign in as Admin'}).`);
        }
      });
    } else {
      const newProd: StoreProduct = {
        id: 'prod-' + Date.now(),
        name: productFormData.name!,
        slug: productFormData.slug || productFormData.name!.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
        brand: productFormData.brand || 'Vernunt Playgear',
        category: productFormData.category || 'Montessori & STEM',
        price: Number(productFormData.price || 999),
        regularPrice: Number(productFormData.regularPrice || 1299),
        ageGroup: (productFormData.ageGroup as any) || '3-6y',
        ageLabel: productFormData.ageLabel || 'Ages 3 - 6 Yrs',
        featuredImage: productFormData.featuredImage || 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80',
        galleryImages: [productFormData.featuredImage || 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=800&auto=format&fit=crop&q=80'],
        shortDescription: productFormData.shortDescription || 'Child safety certified developmental toy.',
        description: productFormData.description || 'Child safety certified developmental toy.',
        stockQuantity: Number(productFormData.stockQuantity || 25),
        stockStatus: 'instock',
        manageStock: true,
        sku: productFormData.sku || 'VRN-SKU-' + Date.now().toString().slice(-4),
        hsnCode: productFormData.hsnCode || '950300',
        gstRate: Number(productFormData.gstRate || 12),
        weightGrams: weightVal,
        dimensionsCm: dims,
        isFreeShipping: isFree,
        shippingFee: fee,
        defaultShippingFee: fee,
        rating: 5.0,
        reviewCount: 1,
        badges: finalBadges,
        isFeatured: productFormData.isFeatured ?? true,
        isHighlighted: Boolean(productFormData.isHighlighted),
        isBestSeller: Boolean(productFormData.isBestSeller),
        onSale: Boolean(productFormData.onSale),
        discountPercentage: productFormData.regularPrice && productFormData.price ? Math.round(((productFormData.regularPrice - productFormData.price) / productFormData.regularPrice) * 100) : 15,
        deliveryDaysEstimate: 2,
        tags: ['vernunt', 'playgear', 'safe-toys'],
        reviews: [],
        qaList: [],
        approvalStatus: 'approved'
      };
      const updated = [newProd, ...products];
      setProducts(updated);
      saveStoredProducts(updated);
      authFetch('/api/marketplace/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newProd, autoApprove: true })
      }).catch(() => {});
      void saveRealProductToFirestore(newProd).then((res) => {
        if (!res.synced) {
          alert(`Warning: New product saved locally, but cloud sync failed (${res.error || 'sign in as Admin'}).`);
        }
      });
    }

    setIsProductModalOpen(false);
    setEditingProduct(null);
  };

  // Category Handlers
  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryFormData.name?.trim()) return;

    const slug = categoryFormData.slug?.trim() || categoryFormData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    if (editingCategory) {
      const updated = categories.map(c => c.id === editingCategory.id ? ({
        ...c,
        ...categoryFormData,
        slug
      } as StoreCategory) : c);
      setCategories(updated);
      saveStoredCategories(updated);
    } else {
      const newCat: StoreCategory = {
        id: slug || 'cat-' + Date.now(),
        name: categoryFormData.name!,
        slug,
        icon: categoryFormData.icon || '📦',
        description: categoryFormData.description || 'Vernunt premium category department',
        ageTag: categoryFormData.ageTag || 'All Ages',
        bannerImage: categoryFormData.bannerImage || 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=1200&auto=format&fit=crop&q=80',
        thumbnailImage: categoryFormData.thumbnailImage || categoryFormData.bannerImage || 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=400&auto=format&fit=crop&q=80',
        displayOrder: Number(categoryFormData.displayOrder || categories.length + 1),
        isFeatured: Boolean(categoryFormData.isFeatured),
        subcategories: categoryFormData.subcategories && categoryFormData.subcategories.length > 0 ? categoryFormData.subcategories : ['General', 'Trending Essentials']
      };
      const updated = [...categories, newCat];
      setCategories(updated);
      saveStoredCategories(updated);
    }

    setIsCategoryModalOpen(false);
    setEditingCategory(null);
  };

  const handleDeleteCategory = (catId: string) => {
    if (confirm('Are you sure you want to delete this category? Products in this category will remain in the catalog.')) {
      const updated = categories.filter(c => c.id !== catId);
      setCategories(updated);
      saveStoredCategories(updated);
    }
  };

  // Attribute Handlers
  const handleSaveAttribute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attributeFormData.name?.trim()) return;

    const slug = attributeFormData.slug?.trim() || 'pa_' + attributeFormData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (editingAttribute) {
      const updated = attributes.map(a => a.id === editingAttribute.id ? ({
        ...a,
        ...attributeFormData,
        slug
      } as StoreAttribute) : a);
      setAttributes(updated);
      saveStoredAttributes(updated);
    } else {
      const newAttr: StoreAttribute = {
        id: 'attr-' + Date.now(),
        name: attributeFormData.name!,
        slug,
        type: attributeFormData.type || 'select',
        description: attributeFormData.description || '',
        isGlobal: attributeFormData.isGlobal !== false,
        visibleOnProductPage: attributeFormData.visibleOnProductPage !== false,
        terms: attributeFormData.terms || []
      };
      const updated = [...attributes, newAttr];
      setAttributes(updated);
      saveStoredAttributes(updated);
    }

    setIsAttributeModalOpen(false);
    setEditingAttribute(null);
  };

  const handleDeleteAttribute = (attrId: string) => {
    if (confirm('Are you sure you want to delete this product attribute?')) {
      const updated = attributes.filter(a => a.id !== attrId);
      setAttributes(updated);
      saveStoredAttributes(updated);
    }
  };

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAttributeForTerms || !newTermName.trim()) return;

    const termSlug = newTermSlug.trim() || newTermName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const newTerm: StoreAttributeTerm = {
      id: 'term-' + Date.now(),
      name: newTermName.trim(),
      slug: termSlug,
      colorHex: selectedAttributeForTerms.type === 'color' ? newTermColor : undefined
    };

    const updatedAttrList = attributes.map(a => {
      if (a.id === selectedAttributeForTerms.id) {
        const terms = [...(a.terms || []), newTerm];
        const updated = { ...a, terms };
        setSelectedAttributeForTerms(updated);
        return updated;
      }
      return a;
    });

    setAttributes(updatedAttrList);
    saveStoredAttributes(updatedAttrList);
    setNewTermName('');
    setNewTermSlug('');
  };

  const handleDeleteTerm = (termId: string) => {
    if (!selectedAttributeForTerms) return;
    const updatedAttrList = attributes.map(a => {
      if (a.id === selectedAttributeForTerms.id) {
        const terms = (a.terms || []).filter(t => t.id !== termId);
        const updated = { ...a, terms };
        setSelectedAttributeForTerms(updated);
        return updated;
      }
      return a;
    });

    setAttributes(updatedAttrList);
    saveStoredAttributes(updatedAttrList);
  };

  // Filtered Lists
  const filteredOrders = useMemo(() => {
    return orders.filter(ord => {
      if (orderStatusFilter !== 'all' && ord.orderStatus !== orderStatusFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        const matchNum = ord.orderNumber.toLowerCase().includes(q);
        const matchName = ord.customerName.toLowerCase().includes(q);
        const matchPhone = ord.customerPhone.toLowerCase().includes(q);
        const matchEmail = ord.customerEmail.toLowerCase().includes(q);
        if (!matchNum && !matchName && !matchPhone && !matchEmail) return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      if (productCategoryFilter !== 'all' && !p.category.toLowerCase().includes(productCategoryFilter.toLowerCase())) return false;
      if (productShowcaseFilter === 'featured' && !p.isFeatured) return false;
      if (productShowcaseFilter === 'highlighted' && !p.isHighlighted) return false;
      if (productShowcaseFilter === 'deals' && (!p.discountPercentage || p.discountPercentage < 20)) return false;
      if (productSearch.trim()) {
        const q = productSearch.toLowerCase();
        const matchTitle = p.name.toLowerCase().includes(q);
        const matchSku = p.sku.toLowerCase().includes(q);
        const matchBrand = (p.brand || '').toLowerCase().includes(q);
        if (!matchTitle && !matchSku && !matchBrand) return false;
      }
      return true;
    });
  }, [products, productSearch, productCategoryFilter, productShowcaseFilter]);

  const handleToggleProductFeatured = (productId: string) => {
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
      authFetch(`/api/marketplace/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFeatured: updatedProd.isFeatured, updatedAt: (updatedProd as any).updatedAt })
      }).catch(() => {});
      void saveRealProductToFirestore(updatedProd);
    }
  };

  const handleToggleProductHighlighted = (productId: string) => {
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
      authFetch(`/api/marketplace/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHighlighted: updatedProd.isHighlighted, updatedAt: (updatedProd as any).updatedAt })
      }).catch(() => {});
      void saveRealProductToFirestore(updatedProd);
    }
  };

  const filteredCategories = useMemo(() => {
    return categories.filter(c => {
      if (categorySearch.trim()) {
        const q = categorySearch.toLowerCase();
        return c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [categories, categorySearch]);

  const filteredAttributes = useMemo(() => {
    return attributes.filter(a => {
      if (attributeSearch.trim()) {
        const q = attributeSearch.toLowerCase();
        return a.name.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q) || (a.description || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [attributes, attributeSearch]);

  const pendingModerationProducts = useMemo(() => {
    return products.filter(p => p.approvalStatus === 'pending');
  }, [products]);

  const pendingWithdrawals = useMemo(() => {
    return withdrawals.filter(w => w.status === 'pending');
  }, [withdrawals]);

  const pendingVendorsCount = useMemo(() => {
    return vendors.filter(v => v.status === 'pending').length;
  }, [vendors]);

  // High level financial metrics
  const totalGrossRevenue = useMemo(() => orders.reduce((acc, o) => acc + o.totalAmount, 0), [orders]);
  const totalTaxGst = useMemo(() => orders.reduce((acc, o) => acc + (o.taxAmountGst || 0), 0), [orders]);
  const totalVendorBalances = useMemo(() => vendors.reduce((acc, v) => acc + v.balance, 0), [vendors]);
  const avgOrderValue = useMemo(() => orders.length ? Math.round(totalGrossRevenue / orders.length) : 0, [orders, totalGrossRevenue]);

  return (
    <div className="space-y-6 animate-fadeIn font-sans" id="admin-vernunt-commerce-desk">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-gradient-to-tr from-slate-900 to-[#1d2327] text-amber-400 font-bold shadow-xs">
            <Store className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Vernunt Commerce &amp; Marketplace Suite
              <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-300">
                Admin Master Control
              </span>
            </h1>
            <p className="text-xs text-slate-500">
              Full control over Store Switches (COD, UPI), Multi-Vendor Vernunt Sellers, Payout Settlements &amp; GST Invoices
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void syncLiveCommerceData()}
            disabled={isSyncingLive}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer border border-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${isSyncingLive ? 'animate-spin' : ''}`} />
            <span>{isSyncingLive ? 'Syncing...' : 'Sync Live Data'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setVendorAssignTargetId(KIDS_3D_CASTING_PRODUCT_ID);
              setIsVendorAssignOpen(true);
            }}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-teal-400" />
            <span>Assign Vendors (Single / Multi)</span>
          </button>
          <button
            type="button"
            onClick={() => setIsBroadcastModalOpen(true)}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer border border-slate-200"
          >
            <Bell className="w-3.5 h-3.5 text-amber-600" />
            <span>Broadcast to Vendors</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioEditingProduct(null);
              setIsCustomStudioOpen(true);
            }}
            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Customisable Product</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">Gross Sales Revenue</span>
          <span className="text-2xl font-black font-mono text-slate-900 block mt-1">₹{totalGrossRevenue.toLocaleString('en-IN')}</span>
          <span className="text-[10.5px] text-emerald-600 font-bold flex items-center gap-1 mt-0.5">
            <Sparkles className="w-3 h-3" /> Live in-app orders &amp; UPI
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">Vernunt Marketplace Vendors</span>
          <span className="text-2xl font-black font-mono text-teal-700 block mt-1">{vendors.length} Stores</span>
          <span className="text-[10.5px] text-slate-500 font-medium">
            {vendors.filter(v => v.status === 'active').length} Active • {vendors.filter(v => v.status === 'pending').length} Pending
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">Pending Payouts to Release</span>
          <span className="text-2xl font-black font-mono text-amber-600 block mt-1">
            {pendingWithdrawals.length} Requests
          </span>
          <span className="text-[10.5px] text-amber-700 font-medium">
            ₹{pendingWithdrawals.reduce((a, b) => a + b.amount, 0).toLocaleString('en-IN')} awaiting transfer
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">GST Taxes Collected</span>
          <span className="text-2xl font-black font-mono text-blue-700 block mt-1">₹{totalTaxGst.toLocaleString('en-IN')}</span>
          <span className="text-[10.5px] text-blue-600 font-medium">100% Tax Invoice Ready</span>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex border-b border-slate-200 gap-1.5 overflow-x-auto no-scrollbar bg-slate-100/70 p-1 rounded-xl">
        {[
          { id: 'orders', label: `📦 Orders (${orders.length})` },
          { id: 'products', label: `🧸 Products (${products.length})` },
          { id: 'engine_locks', label: '⚡ Engine & Inventory Locks' },
          { id: 'search_analytics', label: '🔍 Product Searches (45 Days)' },
          { id: 'categories', label: `📁 Categories & Kids Food (${categories.length})` },
          { id: 'attributes', label: `🏷️ Attributes & Terms (${attributes.length})` },
          { id: 'vendors', label: `🏪 Vernunt Vendors (${vendors.length})`, badge: pendingVendorsCount },
          { id: 'withdrawals', label: `💳 Seller Payouts (${pendingWithdrawals.length})` },
          { id: 'moderation', label: `🛡️ Moderation (${pendingModerationProducts.length})` },
          { id: 'settings', label: `⚙️ Store Switches & COD` },
          { id: 'coupons', label: `🎟️ Coupons & GPay (${couponCampaignCount})` },
          { id: 'taxes', label: '📊 GST Reports' }
        ].map((tab: { id: string; label: string; badge?: number }) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <span>{tab.label}</span>
            {Boolean(tab.badge && tab.badge > 0) && (
              <span className="bg-red-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full leading-none">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ========================================================================= */}
      {/* SUBTAB 1: ORDERS & DELIVERIES                                             */}
      {/* ========================================================================= */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by Order ID, Buyer Name, Phone or Email..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-hidden focus:border-teal-500 font-medium"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-semibold">Status:</span>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-hidden font-medium"
              >
                <option value="all">All Orders ({orders.length})</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="packed">Packed</option>
                <option value="shipped">Shipped</option>
                <option value="out_for_delivery">Out for Delivery</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10.5px]">
                    <th className="py-3 px-4">Order / Invoice</th>
                    <th className="py-3 px-4">Customer &amp; Contact</th>
                    <th className="py-3 px-4">Items / SKU</th>
                    <th className="py-3 px-4">Total Amount</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Fulfillment Status</th>
                    <th className="py-3 px-4">Courier / AWB</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No orders matching the search filter.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map(order => (
                      <tr key={order.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 font-mono block">#{order.orderNumber}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{order.invoiceNumber}</span>
                          <span className="text-[10px] text-slate-500 block">{order.placedAt}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-800 block">{order.customerName}</span>
                          <span className="text-[10.5px] text-slate-500">{order.customerPhone}</span>
                          <span className="text-[10px] text-slate-400 block">{order.customerEmail}</span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            {order.items.map(item => (
                              <div key={item.id} className="text-[11px] text-slate-700 flex items-center gap-1.5">
                                <span className="font-bold text-teal-700 bg-teal-50 px-1 py-0.2 rounded-xs">
                                  {item.quantity}x
                                </span>
                                <span className="truncate max-w-[160px]" title={item.product.name}>
                                  {item.product.name}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold font-mono text-slate-900 text-sm">₹{order.totalAmount.toLocaleString('en-IN')}</span>
                          {order.discountAmount > 0 && (
                            <span className="text-[10px] text-emerald-600 block">(-₹{order.discountAmount} promo)</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase block text-center max-w-[90px] ${
                            order.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {order.paymentStatus}
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium block mt-0.5 text-center">
                            {order.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={order.orderStatus}
                            onChange={(e) => handleUpdateOrderStatus(order.id, e.target.value as ProductOrderStatus)}
                            className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 outline-hidden cursor-pointer"
                          >
                            <option value="pending">Pending</option>
                            <option value="processing">Processing</option>
                            <option value="packed">Packed</option>
                            <option value="shipped">Shipped</option>
                            <option value="out_for_delivery">Out for Delivery</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          {order.trackingNumber ? (
                            <div className="font-mono text-[10.5px]">
                              <span className="text-slate-900 font-bold block">{order.courierPartner}</span>
                              <span className="text-slate-500">{order.trackingNumber}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const courier = prompt('Enter Courier Partner (e.g. Delhivery, BlueDart, XpressBees):', 'Delhivery Express');
                                if (!courier) return;
                                const awb = prompt('Enter Tracking AWB Number:', 'AWB-' + Math.floor(10000000 + Math.random() * 90000000));
                                if (!awb) return;
                                handleUpdateTracking(order.id, awb, courier);
                              }}
                              className="text-[10.5px] font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 px-2 py-1 rounded-md transition"
                            >
                              + Assign AWB
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceOrder(order)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                            title="Generate Official GST Invoice PDF"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 2: PRODUCTS & STOCK                                                */}
      {/* ========================================================================= */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search products by title, SKU, brand..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-hidden focus:border-teal-500 font-medium"
              />
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-semibold">Department:</span>
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-hidden font-medium"
                >
                  <option value="all">All Departments ({products.length})</option>
                  {STORE_CATEGORIES.map(c => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-semibold">Carousel View:</span>
                <select
                  value={productShowcaseFilter}
                  onChange={(e) => setProductShowcaseFilter(e.target.value as any)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-hidden font-bold text-slate-800"
                >
                  <option value="all">All Items</option>
                  <option value="featured">✨ Featured Products</option>
                  <option value="highlighted">⭐ Highlighted Products</option>
                  <option value="deals">🔥 Top Deals (≥20% OFF)</option>
                </select>
              </div>
              <button
                type="button"
                disabled={isSyncingLive}
                onClick={async () => {
                  setIsSyncingLive(true);
                  try {
                    const res = await syncAllProductsToFirestore(products);
                    alert(
                      res.failed === 0
                        ? `Synced all ${res.synced} products permanently to the cloud!`
                        : `Synced ${res.synced}/${res.total} products (${res.failed} failed: ${res.error || 'check Admin login'}).`
                    );
                  } finally {
                    setIsSyncingLive(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                title="Persist all current catalog products to the cloud so they never disappear after republish or GitHub push"
              >
                {isSyncingLive ? 'Syncing Cloud...' : 'Sync All to Cloud'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">30-Day Predicted Store Demand</span>
              <span className="text-lg font-black font-mono text-slate-900">{adminInventorySummary.totalPredicted30dUnits} units</span>
            </div>
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/70">
              <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">Stockout Risk SKUs</span>
              <span className="text-lg font-black font-mono text-rose-900">{adminInventorySummary.stockoutRiskCount} SKUs</span>
            </div>
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
              <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">Slow-Moving / Overstock Risk</span>
              <span className="text-lg font-black font-mono text-amber-950">{adminInventorySummary.overstockRiskCount} SKUs</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10.5px]">
                    <th className="py-3 px-4">Product Item</th>
                    <th className="py-3 px-4">Seller / Brand</th>
                    <th className="py-3 px-4">Category &amp; Age</th>
                    <th className="py-3 px-4">Price / MRP</th>
                    <th className="py-3 px-4">Stock &amp; 30d Forecast</th>
                    <th className="py-3 px-4">GST Rate</th>
                    <th className="py-3 px-4">Showcase Badges</th>
                    <th className="py-3 px-4 text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map(prod => {
                    const fc = adminInventorySummary.forecastsById[prod.id];
                    return (
                    <tr key={prod.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={prod.featuredImage}
                            alt={prod.name}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block">{prod.name}</span>
                            <span className="text-[10px] text-slate-400 font-mono">SKU: {prod.sku} • HSN: {prod.hsnCode}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800">{prod.vendorName || prod.brand || 'Vernunt Store'}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-700 block">{prod.category}</span>
                        <span className="text-[10.5px] text-teal-700 font-semibold">{prod.ageLabel}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold font-mono text-slate-900 text-sm">₹{prod.price.toLocaleString('en-IN')}</span>
                        {prod.regularPrice > prod.price && (
                          <span className="text-[10.5px] text-slate-400 line-through block">₹{prod.regularPrice.toLocaleString('en-IN')}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateProductStock(prod.id, -1)}
                            className="w-5 h-5 rounded-xs bg-slate-200 hover:bg-slate-300 font-bold flex items-center justify-center text-xs text-slate-700"
                          >
                            -
                          </button>
                          <span className="font-mono font-bold text-slate-900 min-w-[28px] text-center">
                            {prod.stockQuantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateProductStock(prod.id, 5)}
                            className="w-5 h-5 rounded-xs bg-slate-200 hover:bg-slate-300 font-bold flex items-center justify-center text-xs text-slate-700"
                          >
                            +
                          </button>
                        </div>
                        {fc && (
                          <span className={`text-[10px] font-bold block mt-1 ${
                            fc.riskStatus === 'STOCKOUT_RISK' ? 'text-rose-700' :
                            fc.riskStatus === 'OVERSTOCK_RISK' ? 'text-indigo-700' : 'text-slate-500'
                          }`} title={fc.insight}>
                            Est. {fc.predicted30DayDemand}/mo · {fc.daysUntilStockout < 365 ? `${fc.daysUntilStockout}d left` : '365d+'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                        {prod.gstRate || 12}% GST
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <button
                            type="button"
                            onClick={() => handleToggleProductFeatured(prod.id)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase transition cursor-pointer flex items-center gap-1 ${
                              prod.isFeatured
                                ? 'bg-purple-100 text-purple-800 border border-purple-300 shadow-2xs hover:bg-purple-200'
                                : 'bg-slate-100 text-slate-400 border border-slate-200 hover:text-slate-700'
                            }`}
                            title="Click to toggle Featured status on store carousel"
                          >
                            <span>✨</span>
                            <span>{prod.isFeatured ? 'Featured' : 'Not Featured'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleProductHighlighted(prod.id)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase transition cursor-pointer flex items-center gap-1 ${
                              prod.isHighlighted
                                ? 'bg-indigo-100 text-indigo-800 border border-indigo-300 shadow-2xs hover:bg-indigo-200'
                                : 'bg-slate-100 text-slate-400 border border-slate-200 hover:text-slate-700'
                            }`}
                            title="Click to toggle Highlighted / Spotlight status on store carousel"
                          >
                            <span>⭐</span>
                            <span>{prod.isHighlighted ? 'Highlighted' : 'Not Highlighted'}</span>
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setVendorAssignTargetId(prod.id);
                            setIsVendorAssignOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 transition cursor-pointer"
                          title="Assign Single or Multiple Vendors"
                        >
                          <Users className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStudioEditingProduct(prod);
                            setIsCustomStudioOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                          title="Edit in Custom Product Studio"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Are you sure you want to delete ${prod.name}?`)) {
                              const updated = products.filter(p => p.id !== prod.id);
                              setProducts(updated);
                              saveStoredProducts(updated);
                              authFetch(`/api/marketplace/products/${encodeURIComponent(prod.id)}`, {
                                method: 'DELETE'
                              }).catch(() => {});
                              void markRealProductDeletedInFirestore(prod.id, prod).then((res) => {
                                if (!res.synced) {
                                  alert(`Warning: Deleted locally, but cloud delete failed (${res.error || 'sign in as Admin'}).`);
                                }
                              });
                            }
                          }}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition cursor-pointer"
                          title="Delete Product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB: CATEGORIES MANAGER                                                */}
      {/* ========================================================================= */}
      {activeTab === 'categories' && (
        <AdminCategoriesDesk />
      )}

      {/* ========================================================================= */}
      {/* SUBTAB: ATTRIBUTES & TERMS                                                */}
      {/* ========================================================================= */}
      {activeTab === 'attributes' && (
        <AdminAttributesDesk />
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 3: VERNUNT MARKETPLACE VENDORS                                     */}
      {/* ========================================================================= */}
      {activeTab === 'vendors' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div>
              <h3 className="font-bold text-base text-slate-900">Vernunt Multi-Vendor Stores &amp; Sellers</h3>
              <p className="text-xs text-slate-500">Approve new sellers, configure commission splits, and manage store statuses.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Global Default Commission:</span>
              <span className="px-2.5 py-1 bg-amber-100 text-amber-900 text-xs font-extrabold rounded-lg">
                {storeSettings.globalCommissionRate}%
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10.5px]">
                    <th className="py-3 px-4">Store Profile</th>
                    <th className="py-3 px-4">Owner &amp; Location</th>
                    <th className="py-3 px-4">Lifetime Sales</th>
                    <th className="py-3 px-4">Net Balance</th>
                    <th className="py-3 px-4">Commission</th>
                    <th className="py-3 px-4">Status &amp; Verification</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vendors.map(v => (
                    <tr key={v.id} className={`transition ${v.status === 'pending' ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-slate-50/70'}`}>
                      <td className="py-3.5 px-4 flex items-center gap-3">
                        <img
                          src={v.logo}
                          alt={v.storeName}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <strong className="text-slate-900 block font-bold">{v.storeName}</strong>
                            {v.status === 'pending' && (
                              <span className="bg-red-600 text-white text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full">
                                New
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">GST: {v.gstNumber || 'Not provided'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-800 block">{v.ownerName}</span>
                        <span className="text-[11px] text-slate-500">{v.address.city}, {v.address.state}</span>
                        <span className="text-[10px] text-slate-400 block">{v.email}</span>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <MapPin className="w-2.5 h-2.5" />
                            {formatLocationCoverageSummary(v.locationCoverage)}
                          </span>
                          {isValidCoordinatePair(v.latitude, v.longitude) && (
                            <span className="text-[9px] font-mono text-slate-400">
                              {v.latitude?.toFixed(4)}, {v.longitude?.toFixed(4)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        ₹{v.totalSales.toLocaleString('en-IN')}
                        <span className="text-[10px] text-slate-400 font-normal block">{v.totalOrders} orders</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-extrabold text-emerald-600">
                        ₹{v.balance.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                          {v.commissionRate}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={v.status}
                          onChange={(e) => handleUpdateVendorStatus(v.id, e.target.value as any)}
                          className={`text-xs font-bold rounded-lg px-2 py-1 border outline-hidden ${
                            v.status === 'active' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                            v.status === 'pending' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                            'bg-rose-50 text-rose-800 border-rose-300'
                          }`}
                        >
                          <option value="active">Active &amp; Approved</option>
                          <option value="pending">Pending Moderation</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => setEditingLocationVendor({
                            ...v,
                            locationCoverage: v.locationCoverage || { ...DEFAULT_LOCATION_COVERAGE },
                          })}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MapPin className="w-3 h-3" /> Location &amp; Zone
                        </button>
                        <button
                          onClick={() => setMissingFieldsVendor(v)}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="Select missing or re-upload vendor fields and email in one message"
                        >
                          <Mail className="w-3 h-3" /> {v.missingFieldsRequestedAt ? 'Resend Fields' : 'Request Fields'}
                        </button>
                        <button
                          onClick={() => {
                            const newRate = prompt(`Update platform commission rate (%) for ${v.storeName}:`, String(v.commissionRate));
                            if (newRate !== null && !isNaN(Number(newRate))) {
                              handleUpdateVendorCommission(v.id, Number(newRate));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3" /> Commission
                        </button>
                        {v.missingFieldsRequestedAt && (
                          <div className="text-[9.5px] text-amber-800 font-semibold mt-1">
                            Requested {new Date(v.missingFieldsRequestedAt).toLocaleDateString()} ({v.missingFieldsRequested?.length || 1} field{(v.missingFieldsRequested?.length || 1) === 1 ? '' : 's'})
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 4: WITHDRAWALS & PAYOUTS                                           */}
      {/* ========================================================================= */}
      {activeTab === 'withdrawals' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div>
              <h3 className="font-bold text-base text-slate-900">Seller Payout &amp; Withdrawal Approval Desk</h3>
              <p className="text-xs text-slate-500">Release earnings to sellers via UPI or Bank IMPS/NEFT transfer with audit records.</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 font-semibold block">Total Withdrawable in System:</span>
              <strong className="text-base font-extrabold text-emerald-600 font-mono">₹{totalVendorBalances.toLocaleString('en-IN')}</strong>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10.5px]">
                    <th className="py-3 px-4">Request #</th>
                    <th className="py-3 px-4">Seller Store</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Method &amp; Account Details</th>
                    <th className="py-3 px-4">Requested On</th>
                    <th className="py-3 px-4">Status &amp; Proof</th>
                    <th className="py-3 px-4 text-right">Settlement Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {withdrawals.map(wdr => (
                    <tr key={wdr.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 font-mono font-bold text-teal-700">#{wdr.withdrawalNumber}</td>
                      <td className="py-3.5 px-4">
                        <strong className="text-slate-900 block font-bold">{wdr.vendorName}</strong>
                      </td>
                      <td className="py-3.5 px-4 font-extrabold font-mono text-slate-900 text-sm">
                        ₹{wdr.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-800">{wdr.payoutMethod}</span>
                        <span className="text-[11px] text-slate-500 block font-mono">{wdr.payoutDetails}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{wdr.requestedAt}</td>
                      <td className="py-3.5 px-4">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                          wdr.status === 'processed'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}>
                          {wdr.status}
                        </span>
                        {wdr.transactionRef && (
                          <span className="text-[10px] text-slate-500 block font-mono mt-0.5">
                            Ref: {wdr.transactionRef}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {wdr.status === 'pending' ? (
                          <button
                            onClick={() => {
                              setSelectedWithdrawalForAction(wdr);
                              setPayoutTxRef('UPI-TXN-' + Math.floor(10000000 + Math.random() * 90000000));
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center gap-1 inline-flex"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve &amp; Settle
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-700 font-bold flex items-center gap-1 justify-end">
                            <CheckCircle2 className="w-4 h-4" /> Settled
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 5: PRODUCT MODERATION                                              */}
      {/* ========================================================================= */}
      {activeTab === 'moderation' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div>
              <h3 className="font-bold text-base text-slate-900">Vendor Product Moderation &amp; Safety Review</h3>
              <p className="text-xs text-slate-500">Ensure all marketplace items comply with BIS child safety and non-toxic regulations before going live.</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            {pendingModerationProducts.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                All vendor catalog submissions have been reviewed and approved.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10.5px]">
                      <th className="py-3 px-4">Submitted Product</th>
                      <th className="py-3 px-4">Seller Store</th>
                      <th className="py-3 px-4">Price</th>
                      <th className="py-3 px-4">Safety &amp; Compliance</th>
                      <th className="py-3 px-4 text-right">Moderation Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingModerationProducts.map(prod => (
                      <tr key={prod.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-4 flex items-center gap-3">
                          <img
                            src={prod.featuredImage}
                            alt={prod.name}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                          />
                          <div>
                            <strong className="text-slate-900 block font-bold">{prod.name}</strong>
                            <span className="text-xs text-slate-500">{prod.shortDescription}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">
                          {prod.vendorName || prod.brand}
                        </td>
                        <td className="py-3.5 px-4 font-extrabold font-mono text-slate-900">
                          ₹{prod.price}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="bg-emerald-50 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                            BIS Certified • Non-Toxic
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-2">
                          <button
                            onClick={() => handleModerateProduct(prod.id, 'approved')}
                            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-xs"
                          >
                            Approve to Marketplace
                          </button>
                          <button
                            onClick={() => handleModerateProduct(prod.id, 'rejected')}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold transition"
                          >
                            Reject
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 6: STORE SWITCHES & FEATURE TOGGLES                                */}
      {/* ========================================================================= */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          {/* Main Switches Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-teal-600" />
                Store Payment Methods &amp; Checkout Switchboard
              </h3>
              <p className="text-xs text-slate-500">Enable or disable specific payment gateways in real-time across customer checkout.</p>
            </div>

            {/* Payment Method Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Online Payment Gateway (White-labeled) */}
              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-rose-600" />
                    <strong className="text-xs text-slate-900 font-bold">Online Payment Gateway (Debit/Credit Cards, NetBanking, UPI &amp; Wallets)</strong>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">Encrypted 256-bit checkout for all major cards, instant UPI apps, NetBanking and digital wallets</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleSetting('enableOnlineGateway', !storeSettings.enableOnlineGateway)}
                  className={`p-1 rounded-full transition cursor-pointer ${
                    storeSettings.enableOnlineGateway !== false ? 'text-teal-600' : 'text-slate-400'
                  }`}
                >
                  {storeSettings.enableOnlineGateway !== false ? (
                    <ToggleRight className="w-8 h-8 fill-teal-600" />
                  ) : (
                    <ToggleLeft className="w-8 h-8" />
                  )}
                </button>
              </div>

              {/* Cash on Delivery */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <IndianRupee className="w-4 h-4 text-emerald-600" />
                    <strong className="text-xs text-slate-900 font-bold">Cash on Delivery (COD)</strong>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">Allow parents to pay cash on doorstep delivery</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !storeSettings.enableCashOnDelivery;
                    handleToggleSetting('enableCashOnDelivery', nextVal);
                    handleToggleSetting('enableCOD', nextVal);
                  }}
                  className={`p-1 rounded-full transition cursor-pointer ${
                    storeSettings.enableCashOnDelivery ? 'text-teal-600' : 'text-slate-400'
                  }`}
                >
                  {storeSettings.enableCashOnDelivery ? (
                    <ToggleRight className="w-8 h-8 fill-teal-600" />
                  ) : (
                    <ToggleLeft className="w-8 h-8" />
                  )}
                </button>
              </div>
            </div>

            {/* Online Payment Gateway Status */}
            <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <strong className="text-xs text-slate-900 font-bold">Online Payment Gateway Integration</strong>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Secure 256-bit encrypted payments for Cards, UPI (GPay, PhonePe, Paytm), NetBanking &amp; Vernunt Wallet.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                {gatewayConfigStatus}
              </span>
            </div>

            {/* Dimensional Shipping & PIN Code Rules Matrix Configuration */}
            <div className="border-t border-slate-200 pt-6">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-emerald-800/40 shadow-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      <Scale className="w-4 h-4" />
                    </span>
                    <h4 className="font-black text-sm text-white">Dynamic Weight, Dimensions &amp; PIN Code Logistics Matrix</h4>
                  </div>
                  <p className="text-xs text-slate-300 max-w-xl">
                    Configure base regional shipping rates by destination PIN code (Local Bengaluru 560xxx, South India, Metros, National, Special/Remote zones), incremental weight slabs, oversize surcharges, and custom PIN code rate overrides.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminShippingRulesModal(true)}
                  className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Configure Rate Matrix</span>
                </button>
              </div>
            </div>

            {/* Vernunt Marketplace Configuration */}
            <div className="border-t border-slate-200 pt-6">
              <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider mb-3">Vernunt Multi-Vendor Marketplace Rules</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Global Marketplace Commission (%)</label>
                  <input
                    type="number"
                    value={storeSettings.globalCommissionRate}
                    onChange={(e) => handleToggleSetting('globalCommissionRate', Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Platform retention from seller sales</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Min Payout Threshold (₹)</label>
                  <input
                    type="number"
                    value={storeSettings.minWithdrawalAmount}
                    onChange={(e) => handleToggleSetting('minWithdrawalAmount', Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Minimum balance required to withdraw</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">COD Handling Fee (₹)</label>
                  <input
                    type="number"
                    value={storeSettings.codExtraFee}
                    onChange={(e) => handleToggleSetting('codExtraFee', Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Convenience surcharge for cash orders</span>
                </div>
              </div>
            </div>

            {/* Shipping & Delivery Configuration */}
            <div className="border-t border-slate-200 pt-6">
              <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider mb-3">Shipping &amp; Logistics Thresholds</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Standard Delivery Fee (₹)</label>
                  <input
                    type="number"
                    value={storeSettings.standardShippingFee}
                    onChange={(e) => handleToggleSetting('standardShippingFee', Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Free Delivery Min Threshold (₹)</label>
                  <input
                    type="number"
                    value={storeSettings.freeShippingThreshold}
                    onChange={(e) => handleToggleSetting('freeShippingThreshold', Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Express 24-Hour Delivery Fee (₹)</label>
                  <input
                    type="number"
                    value={storeSettings.expressShippingFee}
                    onChange={(e) => handleToggleSetting('expressShippingFee', Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-bold"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 7: COUPONS & GOOGLE PAY REWARDS HUB                                */}
      {/* ========================================================================= */}
      {activeTab === 'coupons' && (
        <AdminCouponsGPayHub onCountChange={setCouponCampaignCount} />
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 8: GST TAX REPORT                                                  */}
      {/* ========================================================================= */}
      {activeTab === 'taxes' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <h3 className="font-bold text-base text-slate-900">GST Monthly Filing Report &amp; Audit</h3>
            <p className="text-xs text-slate-600">
              Tax summary prepared for GSTR-1, GSTR-3B filings under Indian Goods &amp; Services Tax compliance.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Taxable Value</span>
                <span className="text-lg font-bold font-mono text-slate-900">₹{(totalGrossRevenue - totalTaxGst).toLocaleString('en-IN')}</span>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Integrated / Central GST</span>
                <span className="text-lg font-bold font-mono text-blue-700">₹{totalTaxGst.toLocaleString('en-IN')}</span>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Vernunt Registered GSTIN</span>
                <span className="text-xs font-bold font-mono text-slate-900">29AAACV2026R1ZM</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB: COMMERCE ENGINE & DISTRIBUTED INVENTORY LOCKS                     */}
      {/* ========================================================================= */}
      {activeTab === 'engine_locks' && (
        <AdminCommerceEngineDesk />
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 9: 45-DAY PRODUCT SEARCH TELEMETRY DESK                           */}
      {/* ========================================================================= */}
      {activeTab === 'search_analytics' && (
        <AdminProductSearchesDesk />
      )}

      {/* ========================================================================= */}
      {/* MODAL: SETTLE WITHDRAWAL PAYOUT                                           */}
      {/* ========================================================================= */}
      {selectedWithdrawalForAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Approve &amp; Settle Seller Payout</h3>
              <button onClick={() => setSelectedWithdrawalForAction(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-700 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span>Vendor Store:</span>
                <strong className="text-slate-900">{selectedWithdrawalForAction.vendorName}</strong>
              </div>
              <div className="flex justify-between">
                <span>Payout Amount:</span>
                <strong className="text-emerald-700 text-sm font-mono font-bold">₹{selectedWithdrawalForAction.amount.toLocaleString('en-IN')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Destination:</span>
                <strong className="text-slate-900">{selectedWithdrawalForAction.payoutDetails}</strong>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bank / UPI Transaction Reference Number *</label>
              <input
                type="text"
                required
                value={payoutTxRef}
                onChange={e => setPayoutTxRef(e.target.value)}
                placeholder="e.g. UPI-TXN-293849102938"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedWithdrawalForAction(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSettleWithdrawal(selectedWithdrawalForAction.id, payoutTxRef)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition"
              >
                Confirm Settlement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: BROADCAST TO VENDORS                                               */}
      {/* ========================================================================= */}
      {isBroadcastModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-amber-500" /> Broadcast to All Sellers
              </h3>
              <button onClick={() => setIsBroadcastModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePublishBroadcast} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Announcement Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Festive Play Week Guidelines & Fast Payouts"
                  value={broadcastTitle}
                  onChange={e => setBroadcastTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Broadcast Content *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Enter details for all seller portal dashboards..."
                  value={broadcastContent}
                  onChange={e => setBroadcastContent(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBroadcastModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm transition"
                >
                  Publish Broadcast
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PRODUCT MODAL                                                             */}
      {/* ========================================================================= */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-900">
                {editingProduct ? 'Edit Catalog Product' : 'Add New Child Play Product'}
              </h3>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="font-bold text-slate-700">Product Title *</label>
                  <button
                    type="button"
                    disabled={isAiAssistingCatalog}
                    onClick={async () => {
                      const title = (productFormData.name || '').trim();
                      if (!title) return;
                      setIsAiAssistingCatalog(true);
                      try {
                        const { data } = await fetchAiCatalogAssist({
                          targetType: 'product',
                          title,
                          category: productFormData.category,
                          notes: productFormData.shortDescription || productFormData.description,
                          price: Number(productFormData.price || 0)
                        });
                        setProductFormData(prev => ({
                          ...prev,
                          shortDescription: data.shortDescription || prev.shortDescription,
                          description: data.description || prev.description,
                          category: data.category || prev.category,
                          ageGroup: (data.ageGroup as any) || prev.ageGroup,
                          ageLabel: data.ageLabel || prev.ageLabel,
                          hsnCode: data.hsnCode || prev.hsnCode,
                          gstRate: typeof data.gstRate === 'number' ? data.gstRate : prev.gstRate,
                          badges: Array.isArray(data.badges) && data.badges.length > 0 ? data.badges : prev.badges,
                          tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags : prev.tags
                        }));
                      } finally {
                        setIsAiAssistingCatalog(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className={`w-3 h-3 text-indigo-600 ${isAiAssistingCatalog ? 'animate-spin' : ''}`} />
                    <span>{isAiAssistingCatalog ? 'Optimizing...' : 'AI Auto-Write & Classify'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={productFormData.name || ''}
                  onChange={(e) => setProductFormData({ ...productFormData, name: e.target.value })}
                  placeholder="e.g. Montessori Sensory Balance Stepping Stones"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    required
                    value={productFormData.price || ''}
                    onChange={(e) => setProductFormData({ ...productFormData, price: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">MRP / Regular Price (₹)</label>
                  <input
                    type="number"
                    value={productFormData.regularPrice || ''}
                    onChange={(e) => setProductFormData({ ...productFormData, regularPrice: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Category Department</label>
                  <select
                    value={productFormData.category || 'Montessori & STEM'}
                    onChange={(e) => setProductFormData({ ...productFormData, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                  >
                    {STORE_CATEGORIES.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Age Suitability</label>
                  <select
                    value={productFormData.ageGroup || '3-6y'}
                    onChange={(e) => {
                      const val = e.target.value;
                      const labelMap: Record<string, string> = {
                        '0-12m': 'Ages 0 - 12 Mos',
                        '1-3y': 'Ages 1 - 3 Yrs',
                        '3-6y': 'Ages 3 - 6 Yrs',
                        '6-10y': 'Ages 6 - 10 Yrs',
                        'all-ages': 'All Ages'
                      };
                      setProductFormData({
                        ...productFormData,
                        ageGroup: val as any,
                        ageLabel: labelMap[val] || 'All Ages'
                      });
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                  >
                    <option value="0-12m">0 - 12 Months</option>
                    <option value="1-3y">1 - 3 Years</option>
                    <option value="3-6y">3 - 6 Years</option>
                    <option value="6-10y">6 - 10 Years</option>
                    <option value="all-ages">All Ages</option>
                  </select>
                </div>
              </div>

              {/* Featured Image with URL or Device/Mobile/GDrive Upload (< 2MB) */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                    <span>Product Image Artwork</span>
                  </label>
                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setImageInputMode('upload')}
                      className={`px-2 py-0.5 rounded-md font-bold transition flex items-center gap-1 ${
                        imageInputMode === 'upload'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload (Device/GDrive)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageInputMode('url')}
                      className={`px-2 py-0.5 rounded-md font-bold transition flex items-center gap-1 ${
                        imageInputMode === 'url'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LinkIcon className="w-3 h-3" />
                      <span>Web URL</span>
                    </button>
                  </div>
                </div>

                {imageInputMode === 'upload' ? (
                  <div className="space-y-2">
                    <input
                      ref={imageFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileSelect}
                      className="hidden"
                      id="catalog-product-file-input"
                    />

                    <div
                      onClick={() => imageFileInputRef.current?.click()}
                      className="border-2 border-dashed border-teal-300 hover:border-teal-500 bg-teal-50/40 hover:bg-teal-50/70 rounded-xl p-3.5 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-1"
                    >
                      <div className="w-9 h-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center mb-0.5">
                        <Upload className="w-4 h-4" />
                      </div>
                      <p className="font-bold text-xs text-slate-800">
                        Click to upload from Device, Mobile or Google Drive
                      </p>
                      <p className="text-[10px] text-slate-500 font-medium">
                        Supports JPEG, PNG, WEBP • Automatically compressed below 2 MB
                      </p>
                    </div>

                    {isCompressingImage && (
                      <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-xs text-amber-800 font-medium animate-pulse">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                        <span>Compressing image below 2 MB...</span>
                      </div>
                    )}

                    {imageCompressionMsg && (
                      <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800 font-medium">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{imageCompressionMsg}</span>
                      </div>
                    )}

                    {imageCompressionError && (
                      <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-xs text-rose-800 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                        <span>{imageCompressionError}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <input
                      type="text"
                      value={productFormData.featuredImage || ''}
                      onChange={(e) => setProductFormData({ ...productFormData, featuredImage: e.target.value })}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs outline-hidden font-mono"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Paste a direct HTTPS image URL, or switch to Upload tab to choose a local or Google Drive file.
                    </p>
                  </div>
                )}

                {/* Preview if image is present */}
                {productFormData.featuredImage && (
                  <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-slate-200">
                    <img
                      src={productFormData.featuredImage}
                      alt="Product preview"
                      className="w-14 h-14 rounded-lg object-cover border border-slate-200 shadow-2xs"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-[11px] text-slate-800 block truncate">
                        Active Image Artwork
                      </span>
                      <span className="text-[9.5px] text-slate-400 block truncate">
                        {productFormData.featuredImage.startsWith('data:')
                          ? `Local File (${Math.round((productFormData.featuredImage.length * 3) / 4 / 1024)} KB - Under 2 MB)`
                          : productFormData.featuredImage}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProductFormData({ ...productFormData, featuredImage: '' });
                        setImageCompressionMsg('');
                      }}
                      className="px-2 py-1 text-[10.5px] text-rose-600 hover:bg-rose-50 rounded-md font-bold transition"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={productFormData.shortDescription || ''}
                  onChange={(e) => setProductFormData({ ...productFormData, shortDescription: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Initial Stock Count</label>
                  <input
                    type="number"
                    value={productFormData.stockQuantity || 20}
                    onChange={(e) => setProductFormData({ ...productFormData, stockQuantity: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">GST Tax Rate (%)</label>
                  <input
                    type="number"
                    value={productFormData.gstRate || 12}
                    onChange={(e) => setProductFormData({ ...productFormData, gstRate: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden font-mono"
                  />
                </div>
              </div>

              {/* Product Weight & Dimensions (Optional Logistics Engine) */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-indigo-600" />
                    Package Weight &amp; Dimensions (Optional)
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    Used for PIN code dynamic rates
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-600 text-[10.5px] block mb-1">
                      Dead Weight (g) <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={productFormData.weightGrams ?? ''}
                      onChange={(e) => setProductFormData({
                        ...productFormData,
                        weightGrams: e.target.value === '' ? undefined : Number(e.target.value)
                      })}
                      placeholder="e.g. 450"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold"
                    />
                    <span className="text-[9.5px] text-slate-400 block mt-0.5">
                      {productFormData.weightGrams ? `${(productFormData.weightGrams / 1000).toFixed(2)} kg` : 'None (Optional)'}
                    </span>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 text-[10.5px] block mb-1">
                      Length (cm) <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={productFormData.dimensionsCm?.length ?? ''}
                      onChange={(e) => setProductFormData({
                        ...productFormData,
                        dimensionsCm: {
                          length: e.target.value === '' ? 0 : Number(e.target.value),
                          width: productFormData.dimensionsCm?.width ?? 0,
                          height: productFormData.dimensionsCm?.height ?? 0
                        }
                      })}
                      placeholder="e.g. 22"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 text-[10.5px] block mb-1">
                      Breadth (cm) <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={productFormData.dimensionsCm?.width ?? ''}
                      onChange={(e) => setProductFormData({
                        ...productFormData,
                        dimensionsCm: {
                          length: productFormData.dimensionsCm?.length ?? 0,
                          width: e.target.value === '' ? 0 : Number(e.target.value),
                          height: productFormData.dimensionsCm?.height ?? 0
                        }
                      })}
                      placeholder="e.g. 16"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 text-[10.5px] block mb-1">
                      Height (cm) <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={productFormData.dimensionsCm?.height ?? ''}
                      onChange={(e) => setProductFormData({
                        ...productFormData,
                        dimensionsCm: {
                          length: productFormData.dimensionsCm?.length ?? 0,
                          width: productFormData.dimensionsCm?.width ?? 0,
                          height: e.target.value === '' ? 0 : Number(e.target.value)
                        }
                      })}
                      placeholder="e.g. 8"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                {(() => {
                  const hasWeight = typeof productFormData.weightGrams === 'number' && productFormData.weightGrams > 0;
                  const l = productFormData.dimensionsCm?.length || 0;
                  const w = productFormData.dimensionsCm?.width || 0;
                  const h = productFormData.dimensionsCm?.height || 0;
                  const hasDimensions = l > 0 && w > 0 && h > 0;

                  if (!hasWeight && !hasDimensions) {
                    return (
                      <div className="pt-2 border-t border-slate-200 text-[10.5px] text-slate-500 flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Weight &amp; dimensions are optional. When omitted, the shipping fee configured below will be applied.</span>
                      </div>
                    );
                  }

                  const volKg = Number(((l * w * h) / 5000).toFixed(2));
                  const deadKg = Number(((productFormData.weightGrams || 0) / 1000).toFixed(2));
                  const chargeableKg = Math.max(deadKg, volKg);

                  return (
                    <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[10.5px] text-slate-600">
                      <span>
                        Volumetric Wt: <strong className="font-mono text-slate-800">{volKg} kg</strong> (Divisor 5000)
                      </span>
                      <span>
                        Chargeable Shipping Wt: <strong className="font-mono text-rose-700 font-black">{chargeableKg} kg</strong>
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Shipping Charges Configuration & Free Shipping Option */}
              <div className="p-3 bg-gradient-to-r from-teal-50/70 to-emerald-50/70 border border-teal-200/80 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-teal-950 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-teal-700" />
                    <span>Shipping Charges &amp; Free Shipping for this Product</span>
                  </span>
                  {productFormData.isFreeShipping && (
                    <span className="bg-emerald-600 text-white font-extrabold text-[9.5px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Free Shipping Active
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 text-xs font-bold text-teal-950 bg-white p-2.5 rounded-lg border border-teal-200 cursor-pointer shadow-2xs hover:bg-teal-50/30 transition">
                    <input
                      type="checkbox"
                      checked={productFormData.isFreeShipping || false}
                      onChange={(e) => setProductFormData({
                        ...productFormData,
                        isFreeShipping: e.target.checked,
                        shippingFee: e.target.checked ? 0 : (productFormData.shippingFee ?? 49)
                      })}
                      className="rounded text-teal-600 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <span className="block font-black text-teal-900">🌟 Offer Free Shipping for this particular product</span>
                      <span className="block text-[10px] text-teal-700 font-normal">
                        Customer pays ₹0 delivery charges at checkout for this item regardless of weight.
                      </span>
                    </div>
                  </label>

                  {!productFormData.isFreeShipping && (
                    <div className="bg-white p-2.5 rounded-lg border border-teal-200 space-y-1">
                      <label className="font-bold text-slate-700 text-[11px] block">
                        Shipping Charges for this product (₹)
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-500 font-mono">₹</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={productFormData.shippingFee ?? 49}
                          onChange={(e) => setProductFormData({
                            ...productFormData,
                            shippingFee: Number(e.target.value)
                          })}
                          placeholder="e.g. 49"
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold outline-hidden focus:border-teal-500"
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Charged when package weight and dimensions are omitted (or as a fallback flat rate).
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 text-xs font-bold text-purple-900 bg-purple-50 p-2.5 rounded-lg border border-purple-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productFormData.isFeatured || false}
                    onChange={(e) => setProductFormData({ ...productFormData, isFeatured: e.target.checked })}
                    className="rounded text-purple-600 w-4 h-4 cursor-pointer"
                  />
                  <span>✨ Featured (Showcase Carousel)</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-indigo-900 bg-indigo-50 p-2.5 rounded-lg border border-indigo-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productFormData.isHighlighted || false}
                    onChange={(e) => setProductFormData({ ...productFormData, isHighlighted: e.target.checked })}
                    className="rounded text-indigo-600 w-4 h-4 cursor-pointer"
                  />
                  <span>⭐ Highlighted / Spotlight Product</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-bold hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg transition"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CATEGORY MODAL                                                            */}
      {/* ========================================================================= */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-teal-600" />
                {editingCategory ? 'Edit Product Category' : 'Create New Product Category'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Category Title *</label>
                  <input
                    type="text"
                    required
                    value={categoryFormData.name || ''}
                    onChange={(e) => {
                      const name = e.target.value;
                      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                      setCategoryFormData({ ...categoryFormData, name, slug: categoryFormData.slug ? categoryFormData.slug : slug });
                    }}
                    placeholder="e.g. Kids Food & Organic Nutrition"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-teal-500 font-medium"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Emoji Icon</label>
                  <input
                    type="text"
                    value={categoryFormData.icon || '🥑'}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, icon: e.target.value })}
                    placeholder="🥑, 🧩, 🎨"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs text-center text-lg outline-hidden focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Slug (URL Permastring)</label>
                  <input
                    type="text"
                    value={categoryFormData.slug || ''}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                    placeholder="e.g. kids-food"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Age Suitability Tag</label>
                  <input
                    type="text"
                    value={categoryFormData.ageTag || ''}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, ageTag: e.target.value })}
                    placeholder="e.g. 0 - 10 Years, 6m - 3y"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Category Description</label>
                <textarea
                  rows={2}
                  value={categoryFormData.description || ''}
                  onChange={(e) => setCategoryFormData({ ...categoryFormData, description: e.target.value })}
                  placeholder="Describe this category for parents and buyers..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Banner Image URL</label>
                  <input
                    type="url"
                    value={categoryFormData.bannerImage || ''}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, bannerImage: e.target.value })}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Thumbnail Square Image URL</label>
                  <input
                    type="url"
                    value={categoryFormData.thumbnailImage || ''}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, thumbnailImage: e.target.value })}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
              </div>

              {/* Subcategories Chip Builder */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Subcategory Filters</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(categoryFormData.subcategories || []).map((sub, sidx) => (
                    <span
                      key={sidx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-800 text-xs font-semibold rounded-lg border border-teal-200"
                    >
                      {sub}
                      <button
                        type="button"
                        onClick={() => {
                          const updated = (categoryFormData.subcategories || []).filter((_, i) => i !== sidx);
                          setCategoryFormData({ ...categoryFormData, subcategories: updated });
                        }}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add subcategory (e.g. Sprouted Porridges, Melts, Biscuits)..."
                    value={subcategoryInput}
                    onChange={(e) => setSubcategoryInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (subcategoryInput.trim()) {
                          const current = categoryFormData.subcategories || [];
                          if (!current.includes(subcategoryInput.trim())) {
                            setCategoryFormData({ ...categoryFormData, subcategories: [...current, subcategoryInput.trim()] });
                          }
                          setSubcategoryInput('');
                        }
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (subcategoryInput.trim()) {
                        const current = categoryFormData.subcategories || [];
                        if (!current.includes(subcategoryInput.trim())) {
                          setCategoryFormData({ ...categoryFormData, subcategories: [...current, subcategoryInput.trim()] });
                        }
                        setSubcategoryInput('');
                      }
                    }}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-4 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={categoryFormData.isFeatured || false}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, isFeatured: e.target.checked })}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  Feature prominently on Store Categories Hub
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg transition cursor-pointer"
                >
                  {editingCategory ? 'Update Category' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ATTRIBUTE MODAL                                                           */}
      {/* ========================================================================= */}
      {isAttributeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Palette className="w-5 h-5 text-indigo-600" />
                {editingAttribute ? 'Edit Product Attribute' : 'Create Global Product Attribute'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAttributeModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAttribute} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Attribute Name *</label>
                <input
                  type="text"
                  required
                  value={attributeFormData.name || ''}
                  onChange={(e) => {
                    const name = e.target.value;
                    const slug = 'pa_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                    setAttributeFormData({ ...attributeFormData, name, slug: attributeFormData.slug ? attributeFormData.slug : slug });
                  }}
                  placeholder="e.g. Flavor, Pack Size, Age Stage, Material"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-indigo-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Slug (Taxonomy identifier)</label>
                  <input
                    type="text"
                    value={attributeFormData.slug || ''}
                    onChange={(e) => setAttributeFormData({ ...attributeFormData, slug: e.target.value.toLowerCase() })}
                    placeholder="pa_flavor"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Display Control Type</label>
                  <select
                    value={attributeFormData.type || 'select'}
                    onChange={(e) => setAttributeFormData({ ...attributeFormData, type: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden font-medium"
                  >
                    <option value="select">Dropdown Select Menu</option>
                    <option value="button">Button / Pill Chips</option>
                    <option value="color">Color Swatch Palette</option>
                    <option value="text">Plain Text</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  value={attributeFormData.description || ''}
                  onChange={(e) => setAttributeFormData({ ...attributeFormData, description: e.target.value })}
                  placeholder="Attribute usage notes (e.g. Available flavor options for kid porridges and purees)..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs outline-hidden"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={attributeFormData.isGlobal !== false}
                    onChange={(e) => setAttributeFormData({ ...attributeFormData, isGlobal: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Enable as Global Attribute (available across all product categories)
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={attributeFormData.visibleOnProductPage !== false}
                    onChange={(e) => setAttributeFormData({ ...attributeFormData, visibleOnProductPage: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  Visible on Product Detail Page &amp; Cart Variation Selectors
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAttributeModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-lg transition cursor-pointer"
                >
                  {editingAttribute ? 'Update Attribute' : 'Save Attribute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ATTRIBUTE TERMS MANAGER MODAL                                             */}
      {/* ========================================================================= */}
      {selectedAttributeForTerms && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Configure Terms: <span className="text-indigo-700">{selectedAttributeForTerms.name}</span>
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">{selectedAttributeForTerms.slug} • Type: {selectedAttributeForTerms.type}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAttributeForTerms(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Add Term Form */}
            <form onSubmit={handleAddTerm} className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2 text-xs">
              <span className="font-bold text-slate-800 block text-xs">Add New Term / Option</span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input
                    type="text"
                    required
                    placeholder="Term Name (e.g. Banana & Almond)"
                    value={newTermName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewTermName(val);
                      if (!newTermSlug) setNewTermSlug(val.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
                    }}
                    className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs outline-hidden focus:border-indigo-500 font-medium"
                  />
                </div>
                <div>
                  <input
                    type="text"
                    placeholder="Slug (e.g. banana-almond)"
                    value={newTermSlug}
                    onChange={(e) => setNewTermSlug(e.target.value.toLowerCase())}
                    className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-mono outline-hidden"
                  />
                </div>
              </div>

              {selectedAttributeForTerms.type === 'color' && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 font-semibold">Swatch Color:</span>
                  <input
                    type="color"
                    value={newTermColor}
                    onChange={(e) => setNewTermColor(e.target.value)}
                    className="w-8 h-8 rounded border border-slate-200 cursor-pointer"
                  />
                  <span className="font-mono text-slate-700">{newTermColor}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-xs transition cursor-pointer"
              >
                + Add Term to {selectedAttributeForTerms.name}
              </button>
            </form>

            {/* Terms List */}
            <div className="space-y-2">
              <span className="font-bold text-slate-800 text-xs block">
                Existing Configured Terms ({selectedAttributeForTerms.terms?.length || 0})
              </span>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                {selectedAttributeForTerms.terms && selectedAttributeForTerms.terms.length > 0 ? (
                  selectedAttributeForTerms.terms.map(term => (
                    <div key={term.id} className="p-2.5 flex items-center justify-between hover:bg-slate-50 text-xs">
                      <div className="flex items-center gap-2">
                        {term.colorHex && (
                          <span className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-2xs" style={{ backgroundColor: term.colorHex }} />
                        )}
                        <span className="font-bold text-slate-800">{term.name}</span>
                        <span className="text-[10.5px] font-mono text-slate-400">({term.slug})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteTerm(term.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                        title="Delete Term"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-slate-400 text-xs italic">
                    No terms added yet. Add terms above to make them selectable on products.
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedAttributeForTerms(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* GST INVOICE MODAL                                                         */}
      {/* ========================================================================= */}
      {selectedInvoiceOrder && (
        <StoreInvoiceModal
          order={selectedInvoiceOrder}
          onClose={() => setSelectedInvoiceOrder(null)}
        />
      )}

      {/* Admin Dimensional Shipping & PIN Code Rules Matrix Modal */}
      <AdminShippingRulesModal
        isOpen={showAdminShippingRulesModal}
        onClose={() => setShowAdminShippingRulesModal(false)}
        initialRules={storeSettings.shippingRules}
        onSaveRules={(rules: DimensionalShippingRules) => {
          const updatedSettings = {
            ...storeSettings,
            shippingRules: rules
          };
          setStoreSettings(updatedSettings);
          saveStoredStoreSettings(updatedSettings);
          saveStoredShippingRules(rules);
          alert('Logistics dimensional shipping and PIN code rates updated successfully!');
        }}
      />
      {/* Full Customisable Product Studio Modal */}
      <AdminCustomProductStudioModal
        isOpen={isCustomStudioOpen}
        onClose={() => {
          setIsCustomStudioOpen(false);
          setStudioEditingProduct(null);
        }}
        editingProduct={studioEditingProduct}
        allProducts={products}
        onSaveProduct={(savedProduct: StoreProduct) => {
          setProducts((prev) => {
            const exists = prev.some((p) => p.id === savedProduct.id);
            const nextList = exists
              ? prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
              : [savedProduct, ...prev];
            saveStoredProducts(nextList);
            return nextList;
          });
          authFetch('/api/marketplace/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...savedProduct, autoApprove: true })
          }).catch(() => {});
          void saveRealProductToFirestore(savedProduct);
        }}
      />

      {/* Single / Multi Vendor Product Assignment Modal */}
      <AdminProductVendorAssignModal
        isOpen={isVendorAssignOpen}
        onClose={() => setIsVendorAssignOpen(false)}
        products={products}
        initialProductId={vendorAssignTargetId}
      />

      {/* Admin Vendor Location & Visibility/Shipping Coverage Modal */}
      {editingLocationVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  Location &amp; Visibility Zone — {editingLocationVendor.storeName}
                </h3>
                <p className="text-[11px] text-slate-300">
                  Update store coordinates (lat/lng) and default product visibility / shipping area.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLocationVendor(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <LocationCoverageEditor
                value={editingLocationVendor.locationCoverage || DEFAULT_LOCATION_COVERAGE}
                onChange={(rule) => setEditingLocationVendor({
                  ...editingLocationVendor,
                  locationCoverage: rule || DEFAULT_LOCATION_COVERAGE,
                })}
                latitude={editingLocationVendor.latitude}
                longitude={editingLocationVendor.longitude}
                onCoordinatesChange={(coords) => setEditingLocationVendor({
                  ...editingLocationVendor,
                  latitude: coords.latitude,
                  longitude: coords.longitude,
                  locationSource: coords.source,
                  locationCapturedAt: coords.capturedAt,
                })}
                title="Vendor Coordinates & Default Visibility / Shipping Zone"
              />
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingLocationVendor(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const updated = vendors.map((v) =>
                      v.id === editingLocationVendor.id ? editingLocationVendor : v
                    );
                    setVendors(updated);
                    saveStoredVendors(updated);
                    void MarketplaceApiClient.updateVendor(editingLocationVendor.id, {
                      latitude: editingLocationVendor.latitude,
                      longitude: editingLocationVendor.longitude,
                      locationSource: editingLocationVendor.locationSource,
                      locationCapturedAt: editingLocationVendor.locationCapturedAt,
                      locationCoverage: editingLocationVendor.locationCoverage,
                    });
                    void saveRealVendorToFirestore(editingLocationVendor);
                    setEditingLocationVendor(null);
                  }}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Save Vendor Location &amp; Zone
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request Missing / Re-Upload Fields Modal for Vendors */}
      {missingFieldsVendor && (
        <RequestMissingFieldsModal
          entityType="vendor"
          vendor={missingFieldsVendor}
          onClose={() => setMissingFieldsVendor(null)}
          onSent={(res) => {
            const updatedVendor: VendorProfile = {
              ...missingFieldsVendor,
              missingFieldsRequestedAt: res.requestedAt,
              missingFieldsRequested: res.fields,
              missingFieldsNote: res.customNote
            };
            const updatedList = vendors.map(v =>
              v.id === missingFieldsVendor.id ? updatedVendor : v
            );
            setVendors(updatedList);
            saveStoredVendors(updatedList);
            void saveRealVendorToFirestore(updatedVendor);
          }}
        />
      )}
    </div>
  );
};
