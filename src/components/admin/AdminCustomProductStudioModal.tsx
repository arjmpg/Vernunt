import React, { useState, useEffect, useRef } from 'react';
import {
  X, Save, Plus, Trash2, Upload, Image as ImageIcon, Star, Package,
  Layers, Sliders, Truck, Link2, Calendar, Users, Settings, Sparkles,
  Check, Copy, AlertCircle, Globe, Shield, Tag, IndianRupee, Box,
  ChevronRight, RefreshCw, Eye, FileText, MapPin
} from 'lucide-react';
import {
  StoreProduct,
  ProductAttribute,
  ProductVariation,
  StoreCategory,
  StoreAttribute
} from '../../types/store.ts';
import {
  getStoredCategories,
  getStoredAttributes,
  saveStoredAttributes,
  STORE_CATEGORIES
} from '../../data/storeProducts.ts';
import { getStoredVendors } from '../../data/storeVendors.ts';
import { authFetch } from '../../utils/adminAuthHeaders.ts';
import { fetchAiCatalogAssist } from '../../utils/marketplaceAiEngine.ts';
import { uploadAndCompressProductImage } from '../../utils/imageOptimizer.ts';
import { LocationCoverageEditor } from '../common/LocationCoverageEditor.tsx';
import {
  formatLocationCoverageSummary,
  type LocationCoverageRule,
} from '../../utils/locationCoverage.ts';

interface AdminCustomProductStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingProduct?: StoreProduct | null;
  allProducts: StoreProduct[];
  onSaveProduct: (product: StoreProduct) => void;
}

type StudioTabKey =
  | 'general'
  | 'inventory'
  | 'shipping'
  | 'linked'
  | 'attributes'
  | 'variations'
  | 'service_booking'
  | 'vendors'
  | 'advanced';

interface PendingVendorInput {
  vendorName: string;
  mobile: string;
  email: string;
  lat: string;
  lng: string;
  razorpayAccountId: string;
}

const compressImageFile = async (file: File): Promise<{ dataUrl: string; sizeKB: number }> => {
  const result = await uploadAndCompressProductImage(file);
  return { dataUrl: result.url, sizeKB: result.sizeKB };
};

const slugify = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const DEFAULT_TRAVEL_TIERS = [
  { maxKm: 14, fee: 0, label: 'Up to 14 km (Free)' },
  { maxKm: 15, fee: 250, label: '15 km' },
  { maxKm: 20, fee: 500, label: '20 km' },
  { maxKm: 30, fee: 750, label: '30 km' },
  { maxKm: 40, fee: 1000, label: '40 km+' }
];

const DEFAULT_TIME_SLOTS = [
  '10:00 AM – 11:30 AM',
  '11:30 AM – 01:00 PM',
  '02:30 PM – 04:00 PM',
  '04:00 PM – 05:30 PM'
];

const AGE_GROUP_LABELS: Record<StoreProduct['ageGroup'], string> = {
  '0-12m': 'Ages 0 - 12 Months',
  '1-3y': 'Ages 1 - 3 Years',
  '3-6y': 'Ages 3 - 6 Years',
  '6-10y': 'Ages 6 - 10 Years',
  '10-14y': 'Ages 10 - 14 Years',
  'all-ages': 'All Ages'
};

export const AdminCustomProductStudioModal: React.FC<AdminCustomProductStudioModalProps> = ({
  isOpen,
  onClose,
  editingProduct,
  allProducts,
  onSaveProduct
}) => {
  const [activeTab, setActiveTab] = useState<StudioTabKey>('general');
  const [categories] = useState<StoreCategory[]>(() => {
    const stored = getStoredCategories();
    return stored.length > 0 ? stored : STORE_CATEGORIES;
  });
  const [globalAttributes, setGlobalAttributes] = useState<StoreAttribute[]>(() => getStoredAttributes());
  const registeredVendors = getStoredVendors();

  // Core Product Form State
  const [productType, setProductType] = useState<NonNullable<StoreProduct['productType']>>('simple');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState('Vernunt Studio');
  const [category, setCategory] = useState('Art & Creative Craft');
  const [subcategory, setSubcategory] = useState('');
  const [ageGroup, setAgeGroup] = useState<StoreProduct['ageGroup']>('all-ages');
  const [approvalStatus, setApprovalStatus] = useState<NonNullable<StoreProduct['approvalStatus']>>('approved');
  const [catalogVisibility, setCatalogVisibility] = useState<NonNullable<StoreProduct['catalogVisibility']>>('visible');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isHighlighted, setIsHighlighted] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);

  // Tags & Badges
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [badges, setBadges] = useState<string[]>(['Verified Safe']);
  const [badgeInput, setBadgeInput] = useState('');

  // Media Gallery
  const [featuredImage, setFeaturedImage] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // General & Pricing
  const [regularPrice, setRegularPrice] = useState<number>(1999);
  const [salePrice, setSalePrice] = useState<string>('');
  const [saleStartDate, setSaleStartDate] = useState('');
  const [saleEndDate, setSaleEndDate] = useState('');
  const [taxStatus, setTaxStatus] = useState<NonNullable<StoreProduct['taxStatus']>>('taxable');
  const [gstRate, setGstRate] = useState<number>(12);
  const [hsnCode, setHsnCode] = useState('950300');
  const [isDigital, setIsDigital] = useState(false);
  const [digitalDownloadUrl, setDigitalDownloadUrl] = useState('');
  const [digitalFileType, setDigitalFileType] = useState('PDF / ZIP');
  const [downloadLimit, setDownloadLimit] = useState<string>('');
  const [downloadExpiryDays, setDownloadExpiryDays] = useState<string>('');
  const [externalUrl, setExternalUrl] = useState('');
  const [externalButtonText, setExternalButtonText] = useState('Buy Partner Product');

  // Inventory
  const [sku, setSku] = useState('');
  const [gtinBarcode, setGtinBarcode] = useState('');
  const [manageStock, setManageStock] = useState(true);
  const [stockQuantity, setStockQuantity] = useState<number>(50);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(5);
  const [stockStatus, setStockStatus] = useState<StoreProduct['stockStatus']>('instock');
  const [allowBackorders, setAllowBackorders] = useState<NonNullable<StoreProduct['allowBackorders']>>('no');
  const [soldIndividually, setSoldIndividually] = useState(false);

  // Shipping & Geo-fencing
  const [weightGrams, setWeightGrams] = useState<string>('');
  const [dimLength, setDimLength] = useState<string>('');
  const [dimWidth, setDimWidth] = useState<string>('');
  const [dimHeight, setDimHeight] = useState<string>('');
  const [shippingClass, setShippingClass] = useState<NonNullable<StoreProduct['shippingClass']>>('standard');
  const [isFreeShipping, setIsFreeShipping] = useState(false);
  const [shippingFee, setShippingFee] = useState<number>(49);
  const [deliveryDaysEstimate, setDeliveryDaysEstimate] = useState<number>(4);
  const [deliveryWindowLabel, setDeliveryWindowLabel] = useState('');
  const [serviceAreaType, setServiceAreaType] = useState<NonNullable<StoreProduct['serviceAreaType']>>('all_india');
  const [serviceablePincodesText, setServiceablePincodesText] = useState('');
  const [vendorLat, setVendorLat] = useState('13.079981');
  const [vendorLng, setVendorLng] = useState('77.707431');
  const [locationCoverage, setLocationCoverage] = useState<LocationCoverageRule | undefined>(undefined);
  const [distanceTravelTiers, setDistanceTravelTiers] = useState<Array<{ maxKm: number; fee: number; label?: string }>>(DEFAULT_TRAVEL_TIERS);

  // Linked Products
  const [upsellProductIds, setUpsellProductIds] = useState<string[]>([]);
  const [crossSellProductIds, setCrossSellProductIds] = useState<string[]>([]);
  const [groupedProductIds, setGroupedProductIds] = useState<string[]>([]);
  const [linkedSearch, setLinkedSearch] = useState('');

  // Attributes & Variations
  const [productAttributes, setProductAttributes] = useState<Array<ProductAttribute & { visibleOnPage: boolean; usedForVariations: boolean }>>([]);
  const [selectedGlobalAttrId, setSelectedGlobalAttrId] = useState('');
  const [customAttrName, setCustomAttrName] = useState('');
  const [customAttrValues, setCustomAttrValues] = useState('');
  const [saveCustomToGlobal, setSaveCustomToGlobal] = useState(false);
  const [variations, setVariations] = useState<ProductVariation[]>([]);
  const [bulkVarPrice, setBulkVarPrice] = useState('');
  const [bulkVarStock, setBulkVarStock] = useState('');

  // Service Booking, Add-Ons, Split Payment & Spec Table
  const [isServiceBookingProduct, setIsServiceBookingProduct] = useState(false);
  const [bookingAvailability, setBookingAvailability] = useState<NonNullable<StoreProduct['bookingAvailability']>>('weekends_only');
  const [customBookingTimeSlots, setCustomBookingTimeSlots] = useState<string[]>(DEFAULT_TIME_SLOTS);
  const [newTimeSlot, setNewTimeSlot] = useState('');
  const [advancePaymentPercent, setAdvancePaymentPercent] = useState<number>(10);
  const [vendorSplitPercent, setVendorSplitPercent] = useState<number>(0);
  const [platformCommissionPercent, setPlatformCommissionPercent] = useState<number>(10);
  const [hideVendorUntilPaid, setHideVendorUntilPaid] = useState(true);
  const [frameCustomizationNote, setFrameCustomizationNote] = useState('');
  const [includedFreeItems, setIncludedFreeItems] = useState<string[]>([]);
  const [newFreeItem, setNewFreeItem] = useState('');
  const [optionalAddOns, setOptionalAddOns] = useState<Array<{ id: string; label: string; description: string; pricingNote: string; extraPrice?: number }>>([]);
  const [materialsTable, setMaterialsTable] = useState<Array<{ component: string; materialUsed: string; purposeAndSafety: string }>>([]);

  // Vendor Assignment (Single / Multi)
  const [assignedVendorIds, setAssignedVendorIds] = useState<string[]>([]);
  const [pendingVendors, setPendingVendors] = useState<PendingVendorInput[]>([]);
  const [newPendingVendor, setNewPendingVendor] = useState<PendingVendorInput>({
    vendorName: '',
    mobile: '',
    email: '',
    lat: '13.079981',
    lng: '77.707431',
    razorpayAccountId: ''
  });

  // Advanced & SEO
  const [purchaseNote, setPurchaseNote] = useState('');
  const [menuOrder, setMenuOrder] = useState<number>(0);
  const [enableReviews, setEnableReviews] = useState(true);
  const [customFields, setCustomFields] = useState<Array<{ key: string; value: string }>>([]);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  // Status
  const [isAiWriting, setIsAiWriting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Populate state when opening modal
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('general');
    setErrorMsg('');
    setMediaNotice('');

    if (editingProduct) {
      const detectedType: NonNullable<StoreProduct['productType']> =
        editingProduct.productType ||
        (editingProduct.isServiceBookingProduct
          ? 'service_booking'
          : editingProduct.isDigital
            ? 'digital'
            : editingProduct.variations && editingProduct.variations.length > 0
              ? 'variable'
              : 'simple');

      setProductType(detectedType);
      setName(editingProduct.name || '');
      setSlug(editingProduct.slug || slugify(editingProduct.name || ''));
      setShortDescription(editingProduct.shortDescription || '');
      setDescription(editingProduct.description || '');
      setBrand(editingProduct.brand || 'Vernunt Studio');
      setCategory(editingProduct.category || 'Art & Creative Craft');
      setSubcategory(editingProduct.subcategory || '');
      setAgeGroup(editingProduct.ageGroup || 'all-ages');
      setApprovalStatus(editingProduct.approvalStatus || 'approved');
      setCatalogVisibility(editingProduct.catalogVisibility || 'visible');
      setIsFeatured(Boolean(editingProduct.isFeatured));
      setIsHighlighted(Boolean(editingProduct.isHighlighted));
      setIsBestSeller(Boolean(editingProduct.isBestSeller));
      setIsNewArrival(Boolean(editingProduct.isNewArrival));
      setTags(editingProduct.tags || []);
      setBadges(editingProduct.badges || []);
      setFeaturedImage(editingProduct.featuredImage || '');
      setGalleryImages(
        (editingProduct.galleryImages || []).filter((img) => img && img !== editingProduct.featuredImage)
      );

      setRegularPrice(editingProduct.regularPrice || editingProduct.price || 0);
      setSalePrice(
        editingProduct.onSale && editingProduct.price < editingProduct.regularPrice
          ? String(editingProduct.price)
          : editingProduct.salePrice
            ? String(editingProduct.salePrice)
            : ''
      );
      setSaleStartDate(editingProduct.saleStartDate || '');
      setSaleEndDate(editingProduct.saleEndDate || '');
      setTaxStatus(editingProduct.taxStatus || 'taxable');
      setGstRate(editingProduct.gstRate ?? 12);
      setHsnCode(editingProduct.hsnCode || '950300');
      setIsDigital(Boolean(editingProduct.isDigital));
      setDigitalDownloadUrl(editingProduct.digitalDownloadUrl || '');
      setDigitalFileType(editingProduct.digitalFileType || 'PDF / ZIP');
      setDownloadLimit(editingProduct.downloadLimit ? String(editingProduct.downloadLimit) : '');
      setDownloadExpiryDays(editingProduct.downloadExpiryDays ? String(editingProduct.downloadExpiryDays) : '');
      setExternalUrl(editingProduct.externalUrl || '');
      setExternalButtonText(editingProduct.externalButtonText || 'Buy Partner Product');

      setSku(editingProduct.sku || '');
      setGtinBarcode(editingProduct.gtinBarcode || '');
      setManageStock(editingProduct.manageStock ?? true);
      setStockQuantity(editingProduct.stockQuantity ?? 25);
      setLowStockThreshold(editingProduct.lowStockThreshold ?? 5);
      setStockStatus(editingProduct.stockStatus || 'instock');
      setAllowBackorders(editingProduct.allowBackorders || 'no');
      setSoldIndividually(Boolean(editingProduct.soldIndividually));

      setWeightGrams(editingProduct.weightGrams ? String(editingProduct.weightGrams) : '');
      setDimLength(editingProduct.dimensionsCm?.length ? String(editingProduct.dimensionsCm.length) : '');
      setDimWidth(editingProduct.dimensionsCm?.width ? String(editingProduct.dimensionsCm.width) : '');
      setDimHeight(editingProduct.dimensionsCm?.height ? String(editingProduct.dimensionsCm.height) : '');
      setShippingClass(editingProduct.shippingClass || (editingProduct.isFreeShipping ? 'free' : 'standard'));
      setIsFreeShipping(Boolean(editingProduct.isFreeShipping));
      setShippingFee(editingProduct.shippingFee ?? editingProduct.defaultShippingFee ?? 49);
      setDeliveryDaysEstimate(editingProduct.deliveryDaysEstimate ?? 4);
      setDeliveryWindowLabel(editingProduct.deliveryWindowLabel || '');
      setServiceAreaType(editingProduct.serviceAreaType || 'all_india');
      setServiceablePincodesText((editingProduct.serviceablePincodes || []).join(', '));
      setVendorLat(String(editingProduct.originLatitude ?? editingProduct.vendorOriginCoords?.lat ?? ''));
      setVendorLng(String(editingProduct.originLongitude ?? editingProduct.vendorOriginCoords?.lng ?? ''));
      setLocationCoverage(editingProduct.locationCoverage);
      setDistanceTravelTiers(
        editingProduct.distanceTravelTiers && editingProduct.distanceTravelTiers.length > 0
          ? editingProduct.distanceTravelTiers
          : DEFAULT_TRAVEL_TIERS
      );

      setUpsellProductIds(editingProduct.upsellProductIds || []);
      setCrossSellProductIds(editingProduct.crossSellProductIds || []);
      setGroupedProductIds(editingProduct.groupedProductIds || []);

      setProductAttributes(
        (editingProduct.attributes || []).map((a) => ({
          ...a,
          visibleOnPage: true,
          usedForVariations: true
        }))
      );
      setVariations(editingProduct.variations || []);

      setIsServiceBookingProduct(Boolean(editingProduct.isServiceBookingProduct));
      setBookingAvailability(
        editingProduct.bookingAvailability || (editingProduct.weekendOnlyBooking ? 'weekends_only' : 'all_days')
      );
      setCustomBookingTimeSlots(
        editingProduct.customBookingTimeSlots && editingProduct.customBookingTimeSlots.length > 0
          ? editingProduct.customBookingTimeSlots
          : DEFAULT_TIME_SLOTS
      );
      setAdvancePaymentPercent(editingProduct.advancePaymentPercent ?? 10);
      setVendorSplitPercent(editingProduct.vendorSplitPercent ?? 0);
      setPlatformCommissionPercent(editingProduct.platformCommissionPercent ?? 10);
      setHideVendorUntilPaid(editingProduct.hideVendorUntilPaid ?? false);
      setFrameCustomizationNote(editingProduct.frameCustomizationNote || '');
      setIncludedFreeItems(editingProduct.includedFreeItems || []);
      setOptionalAddOns(editingProduct.optionalAddOns || []);
      setMaterialsTable(editingProduct.materialsTable || []);

      setAssignedVendorIds(
        editingProduct.assignedVendorIds || (editingProduct.vendorId ? [editingProduct.vendorId] : [])
      );
      setPendingVendors([]);

      setPurchaseNote(editingProduct.purchaseNote || '');
      setMenuOrder(editingProduct.menuOrder ?? 0);
      setEnableReviews(editingProduct.enableReviews ?? true);
      setCustomFields(editingProduct.customFields || []);
      setSeoTitle(editingProduct.seoTitle || '');
      setSeoDescription(editingProduct.seoDescription || '');

      // Load live server vendor assignments for this product if available
      authFetch('/api/marketplace/product-vendor-assignments')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const assignment = data?.assignments?.[editingProduct.id];
          if (assignment) {
            if (Array.isArray(assignment.vendorIds)) setAssignedVendorIds(assignment.vendorIds);
            if (Array.isArray(assignment.pendingVendors)) {
              setPendingVendors(
                assignment.pendingVendors.map((pv: any) => ({
                  vendorName: pv.vendorName || '',
                  mobile: pv.mobile || '',
                  email: pv.email || '',
                  lat: String(pv.lat ?? '13.079981'),
                  lng: String(pv.lng ?? '77.707431'),
                  razorpayAccountId: pv.razorpayAccountId || ''
                }))
              );
            }
          }
        })
        .catch(() => {});
    } else {
      // Fresh product defaults
      setProductType('simple');
      setName('');
      setSlug('');
      setShortDescription('');
      setDescription('');
      setBrand('Vernunt Studio');
      setCategory(categories[0]?.name || 'Art & Creative Craft');
      setSubcategory('');
      setAgeGroup('all-ages');
      setApprovalStatus('approved');
      setCatalogVisibility('visible');
      setIsFeatured(true);
      setIsHighlighted(false);
      setIsBestSeller(false);
      setIsNewArrival(true);
      setTags([]);
      setBadges(['100% Child Safe']);
      setFeaturedImage('');
      setGalleryImages([]);
      setRegularPrice(1999);
      setSalePrice('');
      setSaleStartDate('');
      setSaleEndDate('');
      setTaxStatus('taxable');
      setGstRate(12);
      setHsnCode('950300');
      setIsDigital(false);
      setDigitalDownloadUrl('');
      setDigitalFileType('PDF / ZIP');
      setDownloadLimit('');
      setDownloadExpiryDays('');
      setExternalUrl('');
      setExternalButtonText('Buy Partner Product');
      setSku(`VRN-${Math.floor(10000 + Math.random() * 89999)}`);
      setGtinBarcode('');
      setManageStock(true);
      setStockQuantity(50);
      setLowStockThreshold(5);
      setStockStatus('instock');
      setAllowBackorders('no');
      setSoldIndividually(false);
      setWeightGrams('');
      setDimLength('');
      setDimWidth('');
      setDimHeight('');
      setShippingClass('standard');
      setIsFreeShipping(false);
      setShippingFee(49);
      setDeliveryDaysEstimate(4);
      setDeliveryWindowLabel('');
      setServiceAreaType('all_india');
      setServiceablePincodesText('');
      setVendorLat('');
      setVendorLng('');
      setLocationCoverage(undefined);
      setDistanceTravelTiers(DEFAULT_TRAVEL_TIERS);
      setUpsellProductIds([]);
      setCrossSellProductIds([]);
      setGroupedProductIds([]);
      setProductAttributes([]);
      setVariations([]);
      setIsServiceBookingProduct(false);
      setBookingAvailability('weekends_only');
      setCustomBookingTimeSlots(DEFAULT_TIME_SLOTS);
      setAdvancePaymentPercent(10);
      setVendorSplitPercent(0);
      setPlatformCommissionPercent(10);
      setHideVendorUntilPaid(true);
      setFrameCustomizationNote('');
      setIncludedFreeItems([]);
      setOptionalAddOns([]);
      setMaterialsTable([]);
      setAssignedVendorIds([]);
      setPendingVendors([]);
      setPurchaseNote('');
      setMenuOrder(0);
      setEnableReviews(true);
      setCustomFields([]);
      setSeoTitle('');
      setSeoDescription('');
    }
  }, [isOpen, editingProduct]);

  if (!isOpen) return null;

  const handleProductTypeChange = (nextType: NonNullable<StoreProduct['productType']>) => {
    setProductType(nextType);
    if (nextType === 'service_booking') {
      setIsServiceBookingProduct(true);
      setShippingClass('distance_visit');
      setDeliveryDaysEstimate(20);
      if (!deliveryWindowLabel) setDeliveryWindowLabel('20–25 Days');
    } else if (nextType === 'digital') {
      setIsDigital(true);
      setIsFreeShipping(true);
      setShippingFee(0);
      setDeliveryDaysEstimate(0);
    } else {
      setIsDigital(false);
    }
  };

  // Image Upload Handler (supports multiple files at once!)
  const handleGalleryFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsCompressing(true);
    setMediaNotice('');
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const { dataUrl } = await compressImageFile(file);
        uploadedUrls.push(dataUrl);
      }
      if (uploadedUrls.length > 0) {
        if (!featuredImage) {
          setFeaturedImage(uploadedUrls[0]);
          if (uploadedUrls.length > 1) {
            setGalleryImages((prev) => [...prev, ...uploadedUrls.slice(1)]);
          }
        } else {
          setGalleryImages((prev) => [...prev, ...uploadedUrls]);
        }
        setMediaNotice(`Added ${uploadedUrls.length} compressed image(s) under 2 MB.`);
      }
    } catch (err: any) {
      setMediaNotice(err?.message || 'Image processing failed.');
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const clean = imageUrlInput.trim();
    if (!clean) return;
    if (!featuredImage) {
      setFeaturedImage(clean);
    } else if (!galleryImages.includes(clean) && clean !== featuredImage) {
      setGalleryImages((prev) => [...prev, clean]);
    }
    setImageUrlInput('');
  };

  const handleMakeMainImage = (imgUrl: string) => {
    if (imgUrl === featuredImage) return;
    const prevMain = featuredImage;
    setFeaturedImage(imgUrl);
    setGalleryImages((prev) => [
      ...(prevMain ? [prevMain] : []),
      ...prev.filter((u) => u !== imgUrl)
    ]);
  };

  const handleRemoveImage = (imgUrl: string) => {
    if (imgUrl === featuredImage) {
      const nextMain = galleryImages[0] || '';
      setFeaturedImage(nextMain);
      setGalleryImages((prev) => prev.slice(1));
    } else {
      setGalleryImages((prev) => prev.filter((u) => u !== imgUrl));
    }
  };

  // Add Global Attribute to Product
  const handleAddGlobalAttribute = () => {
    const found = globalAttributes.find((a) => a.id === selectedGlobalAttrId);
    if (!found) return;
    if (productAttributes.some((a) => a.name.toLowerCase() === found.name.toLowerCase())) {
      return;
    }
    setProductAttributes((prev) => [
      ...prev,
      {
        name: found.name,
        options: found.terms.map((t) => t.name),
        visibleOnPage: true,
        usedForVariations: true
      }
    ]);
    setSelectedGlobalAttrId('');
  };

  // Create Custom Attribute Inline (optionally save globally for reuse!)
  const handleAddCustomAttribute = () => {
    const cleanName = customAttrName.trim();
    const opts = customAttrValues
      .split(/[|,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!cleanName || opts.length === 0) return;

    setProductAttributes((prev) => {
      const existingIdx = prev.findIndex((a) => a.name.toLowerCase() === cleanName.toLowerCase());
      if (existingIdx >= 0) {
        const merged = Array.from(new Set([...prev[existingIdx].options, ...opts]));
        return prev.map((a, idx) => (idx === existingIdx ? { ...a, options: merged } : a));
      }
      return [...prev, { name: cleanName, options: opts, visibleOnPage: true, usedForVariations: true }];
    });

    if (saveCustomToGlobal) {
      const newGlobal: StoreAttribute = {
        id: `attr-${Date.now()}`,
        name: cleanName,
        slug: slugify(cleanName),
        type: 'select',
        description: `Custom attribute created in Product Studio`,
        isGlobal: true,
        visibleOnProductPage: true,
        terms: opts.map((opt, idx) => ({
          id: `term-${Date.now()}-${idx}`,
          name: opt,
          slug: slugify(opt)
        }))
      };
      const nextGlobals = [newGlobal, ...globalAttributes.filter((g) => g.name.toLowerCase() !== cleanName.toLowerCase())];
      setGlobalAttributes(nextGlobals);
      saveStoredAttributes(nextGlobals);
    }

    setCustomAttrName('');
    setCustomAttrValues('');
  };

  // Generate All Variations (Cartesian Product of Variation Attributes)
  const handleGenerateAllVariations = () => {
    const varAttrs = productAttributes.filter((a) => a.usedForVariations && a.options.length > 0);
    if (varAttrs.length === 0) {
      setErrorMsg('Add at least one attribute with "Used for variations" enabled before generating variations.');
      return;
    }
    setErrorMsg('');

    const combinations: Array<Record<string, string>> = varAttrs.reduce<Array<Record<string, string>>>(
      (acc, attr) => {
        const next: Array<Record<string, string>> = [];
        for (const combo of acc) {
          for (const opt of attr.options) {
            if (next.length >= 60) break;
            next.push({ ...combo, [attr.name]: opt });
          }
        }
        return next;
      },
      [{}]
    );

    const basePrice = Number(salePrice) > 0 ? Number(salePrice) : Number(regularPrice) || 999;
    const baseReg = Number(regularPrice) || basePrice;

    const existingMap = new Map<string, ProductVariation>();
    variations.forEach((v) => {
      const sig = JSON.stringify(Object.entries(v.attributes).sort());
      existingMap.set(sig, v);
    });

    const nextVars: ProductVariation[] = combinations.map((attrs, idx) => {
      const sig = JSON.stringify(Object.entries(attrs).sort());
      const prev = existingMap.get(sig);
      if (prev) return prev;
      return {
        id: `var-${Date.now()}-${idx}`,
        sku: `${sku || 'VRN'}-V${idx + 1}`,
        attributes: attrs,
        price: basePrice,
        regularPrice: baseReg,
        stockQuantity: stockQuantity || 20,
        inStock: true
      };
    });

    setVariations(nextVars);
    if (productType === 'simple') setProductType('variable');
    setActiveTab('variations');
  };

  const handleApplyBulkVariationUpdate = () => {
    setVariations((prev) =>
      prev.map((v) => ({
        ...v,
        price: bulkVarPrice ? Number(bulkVarPrice) : v.price,
        regularPrice: bulkVarPrice && Number(bulkVarPrice) > v.regularPrice ? Number(bulkVarPrice) : v.regularPrice,
        stockQuantity: bulkVarStock !== '' ? Number(bulkVarStock) : v.stockQuantity
      }))
    );
  };

  const handleAiAutoFill = async () => {
    if (!name.trim()) {
      setErrorMsg('Enter a product name first so AI Copywriter can generate descriptions and tags.');
      return;
    }
    setIsAiWriting(true);
    setErrorMsg('');
    try {
      const { data } = await fetchAiCatalogAssist({
        targetType: 'product',
        title: name.trim(),
        category,
        notes: shortDescription || description,
        price: Number(salePrice || regularPrice || 0)
      });
      if (data.shortDescription) setShortDescription(data.shortDescription);
      if (data.description) setDescription(data.description);
      if (data.category) setCategory(data.category);
      if (data.hsnCode) setHsnCode(data.hsnCode);
      if (typeof data.gstRate === 'number') setGstRate(data.gstRate);
      if (Array.isArray(data.badges) && data.badges.length > 0) setBadges(data.badges);
      if (Array.isArray(data.tags) && data.tags.length > 0) setTags(data.tags);
    } catch {
      setErrorMsg('AI auto-fill unavailable right now. You can fill fields directly.');
    } finally {
      setIsAiWriting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Product name is required.');
      setActiveTab('general');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');

    try {
      const parsedRegular = Number(regularPrice) || 0;
      const parsedSale = salePrice.trim() !== '' ? Number(salePrice) : 0;
      let effectivePrice = parsedSale > 0 && parsedSale < parsedRegular ? parsedSale : parsedRegular;
      let effectiveReg = parsedRegular;

      if (variations.length > 0 && (productType === 'variable' || productType === 'service_booking')) {
        const varPrices = variations.map((v) => Number(v.price)).filter((p) => p > 0);
        if (varPrices.length > 0) {
          effectivePrice = Math.min(...varPrices);
          const matchingVar = variations.find((v) => v.price === effectivePrice);
          effectiveReg = Math.max(effectivePrice, matchingVar?.regularPrice || effectivePrice);
        }
      }

      const discountPercentage =
        effectiveReg > effectivePrice
          ? Math.round(((effectiveReg - effectivePrice) / effectiveReg) * 100)
          : 0;

      const productId = editingProduct?.id || `prod-${slugify(name)}-${Date.now().toString(36)}`;
      const fullGallery = [featuredImage, ...galleryImages].filter(Boolean);
      const cleanedPincodes = serviceablePincodesText
        .split(/[,\s]+/)
        .map((p) => p.replace(/\D/g, ''))
        .filter((p) => p.length === 6);

      const finalProduct: StoreProduct = {
        id: productId,
        name: name.trim(),
        slug: slug.trim() || slugify(name),
        shortDescription: shortDescription.trim() || `${name.trim()} — curated on Vernunt`,
        description: description.trim() || shortDescription.trim(),
        price: effectivePrice,
        regularPrice: effectiveReg || effectivePrice,
        salePrice: parsedSale > 0 ? parsedSale : undefined,
        onSale: discountPercentage > 0,
        discountPercentage,
        sku: sku.trim() || `VRN-${Date.now().toString().slice(-6)}`,
        gtinBarcode: gtinBarcode.trim() || undefined,
        stockQuantity: manageStock ? Number(stockQuantity) || 0 : 999,
        stockStatus,
        manageStock,
        lowStockThreshold: Number(lowStockThreshold) || 5,
        allowBackorders,
        soldIndividually,
        category,
        subcategory: subcategory.trim() || undefined,
        ageGroup,
        ageLabel: AGE_GROUP_LABELS[ageGroup] || 'All Ages',
        featuredImage: featuredImage || '/assets/aistudio/file_0000000031f882088dfb5138af58383d_e1113c90.png',
        galleryImages: fullGallery.length > 0 ? fullGallery : [featuredImage].filter(Boolean),
        tags,
        badges,
        attributes: productAttributes.length > 0
          ? productAttributes.map(({ name: aName, options }) => ({ name: aName, options }))
          : undefined,
        variations: variations.length > 0 ? variations : undefined,
        rating: editingProduct?.rating ?? 4.9,
        reviewCount: editingProduct?.reviewCount ?? 0,
        reviews: editingProduct?.reviews ?? [],
        qaList: editingProduct?.qaList ?? [],
        isFeatured,
        isHighlighted,
        isBestSeller,
        isNewArrival,
        isDigital: productType === 'digital' || isDigital,
        digitalDownloadUrl: digitalDownloadUrl.trim() || undefined,
        digitalFileType: digitalFileType.trim() || undefined,
        downloadLimit: downloadLimit ? Number(downloadLimit) : undefined,
        downloadExpiryDays: downloadExpiryDays ? Number(downloadExpiryDays) : undefined,
        weightGrams: weightGrams ? Number(weightGrams) : undefined,
        dimensionsCm:
          dimLength || dimWidth || dimHeight
            ? {
                length: Number(dimLength) || 0,
                width: Number(dimWidth) || 0,
                height: Number(dimHeight) || 0
              }
            : undefined,
        shippingClass,
        isFreeShipping,
        shippingFee: isFreeShipping ? 0 : Number(shippingFee) || 0,
        defaultShippingFee: isFreeShipping ? 0 : Number(shippingFee) || 0,
        hsnCode: hsnCode.trim() || '950300',
        gstRate: taxStatus === 'none' ? 0 : Number(gstRate) || 0,
        taxStatus,
        brand: hideVendorUntilPaid && isServiceBookingProduct ? 'Vernunt Verified Partner Studio' : (brand.trim() || 'Vernunt'),
        deliveryDaysEstimate: Number(deliveryDaysEstimate) || 0,
        deliveryWindowLabel: deliveryWindowLabel.trim() || undefined,
        approvalStatus,
        isActive: approvalStatus === 'approved',
        createdAt: editingProduct?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        catalogVisibility,
        productType,
        saleStartDate: saleStartDate || undefined,
        saleEndDate: saleEndDate || undefined,
        isAllIndiaDelivery: locationCoverage?.scope === 'whole_india' ? true : serviceAreaType === 'all_india',
        serviceAreaType,
        serviceablePincodes: cleanedPincodes.length > 0 ? cleanedPincodes : undefined,
        originLatitude: vendorLat.trim() ? Number(vendorLat) : undefined,
        originLongitude: vendorLng.trim() ? Number(vendorLng) : undefined,
        locationCoverage,
        vendorOriginCoords:
          vendorLat && vendorLng ? { lat: Number(vendorLat), lng: Number(vendorLng) } : undefined,
        distanceTravelTiers: shippingClass === 'distance_visit' || isServiceBookingProduct ? distanceTravelTiers : undefined,
        upsellProductIds: upsellProductIds.length > 0 ? upsellProductIds : undefined,
        crossSellProductIds: crossSellProductIds.length > 0 ? crossSellProductIds : undefined,
        groupedProductIds: groupedProductIds.length > 0 ? groupedProductIds : undefined,
        externalUrl: productType === 'external' ? externalUrl.trim() : undefined,
        externalButtonText: productType === 'external' ? externalButtonText.trim() : undefined,
        isServiceBookingProduct: productType === 'service_booking' || isServiceBookingProduct,
        weekendOnlyBooking: bookingAvailability === 'weekends_only',
        bookingAvailability,
        customBookingTimeSlots: customBookingTimeSlots.length > 0 ? customBookingTimeSlots : undefined,
        advancePaymentPercent: isServiceBookingProduct || productType === 'service_booking' ? (Number.isFinite(Number(advancePaymentPercent)) ? Number(advancePaymentPercent) : 10) : undefined,
        vendorSplitPercent: isServiceBookingProduct || productType === 'service_booking' ? (Number.isFinite(Number(vendorSplitPercent)) ? Number(vendorSplitPercent) : 0) : undefined,
        platformCommissionPercent: isServiceBookingProduct || productType === 'service_booking' ? Number(platformCommissionPercent) || 10 : undefined,
        hideVendorUntilPaid,
        frameCustomizationNote: frameCustomizationNote.trim() || undefined,
        includedFreeItems: includedFreeItems.length > 0 ? includedFreeItems : undefined,
        optionalAddOns: optionalAddOns.length > 0 ? optionalAddOns : undefined,
        materialsTable: materialsTable.length > 0 ? materialsTable : undefined,
        assignedVendorIds: assignedVendorIds.length > 0 ? assignedVendorIds : undefined,
        vendorId: assignedVendorIds[0] || editingProduct?.vendorId,
        purchaseNote: purchaseNote.trim() || undefined,
        menuOrder: Number(menuOrder) || 0,
        enableReviews,
        customFields: customFields.filter((f) => f.key.trim() && f.value.trim()),
        seoTitle: seoTitle.trim() || undefined,
        seoDescription: seoDescription.trim() || undefined
      };

      // Sync single/multi vendor assignment + split/privacy settings with server if configured
      if (assignedVendorIds.length > 0 || pendingVendors.length > 0 || finalProduct.isServiceBookingProduct) {
        try {
          await authFetch(`/api/marketplace/product-vendor-assignments/${encodeURIComponent(productId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productName: finalProduct.name,
              vendorIds: assignedVendorIds,
              pendingVendors: pendingVendors.map((pv) => ({
                vendorName: pv.vendorName.trim(),
                mobile: pv.mobile.replace(/\D/g, '').slice(-10),
                email: pv.email.trim(),
                lat: Number(pv.lat) || 13.079981,
                lng: Number(pv.lng) || 77.707431,
                razorpayAccountId: pv.razorpayAccountId.trim() || undefined
              })),
              hideVendorUntilPaid,
              vendorSplitPercent: Number.isFinite(Number(vendorSplitPercent)) ? Number(vendorSplitPercent) : 0,
              commissionPercent: Number.isFinite(Number(platformCommissionPercent)) ? Number(platformCommissionPercent) : 10,
              advancePercent: Number.isFinite(Number(advancePaymentPercent)) ? Number(advancePaymentPercent) : 10
            })
          });
        } catch {
          // Non-blocking if backend auth not active in local preview
        }
      }

      onSaveProduct(finalProduct);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const STUDIO_TABS: Array<{ key: StudioTabKey; label: string; icon: any; count?: number }> = [
    { key: 'general', label: 'General & Pricing', icon: IndianRupee },
    { key: 'inventory', label: 'Inventory', icon: Box },
    { key: 'shipping', label: 'Shipping & Geo-Area', icon: Truck },
    { key: 'linked', label: 'Linked Products', icon: Link2, count: upsellProductIds.length + crossSellProductIds.length + groupedProductIds.length },
    { key: 'attributes', label: 'Attributes', icon: Tag, count: productAttributes.length },
    { key: 'variations', label: 'Variations', icon: Layers, count: variations.length },
    { key: 'service_booking', label: 'Booking, Add-Ons & Split', icon: Calendar },
    { key: 'vendors', label: 'Assign Vendors', icon: Users, count: assignedVendorIds.length + pendingVendors.length },
    { key: 'advanced', label: 'Advanced & SEO', icon: Settings }
  ];

  const allMediaList = [featuredImage, ...galleryImages].filter(Boolean);
  const filteredLinkableProducts = allProducts.filter(
    (p) =>
      p.id !== editingProduct?.id &&
      (!linkedSearch.trim() ||
        p.name.toLowerCase().includes(linkedSearch.toLowerCase()) ||
        p.sku?.toLowerCase().includes(linkedSearch.toLowerCase()))
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <form
        onSubmit={handleSave}
        className="bg-white w-full max-w-6xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
      >
        {/* Top Studio Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <Package className="w-5 h-5 text-teal-400" />
              <h2 className="text-base font-bold tracking-tight">
                {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Vernunt Custom Product Studio'}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Create simple, variable, digital, bundled, or bespoke service-booking products with custom attributes, variations, geo-fencing, and split payouts.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleAiAutoFill}
              disabled={isAiWriting}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isAiWriting ? 'animate-spin' : ''}`} />
              <span>{isAiWriting ? 'Writing...' : 'Auto-Write Copy'}</span>
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Publishing...' : editingProduct ? 'Update Product' : 'Publish Product'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="Close product studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Two-Column Workbench (Main Editor + Right Publishing & Media Sidebar) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* LEFT 8 COLUMNS: Title, Descriptions, Product Type + 9-Tab Data Workbench */}
          <div className="lg:col-span-8 p-5 space-y-5 bg-white">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Title, Slug & Product Type */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!editingProduct) setSlug(slugify(e.target.value));
                    }}
                    placeholder="e.g., Kids 3D Casting, Personalized Wooden Name Puzzle..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 focus:border-teal-600 outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    URL Permalink Slug
                  </label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(slugify(e.target.value))}
                    placeholder="kids-3d-casting"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-700 bg-slate-50 focus:border-teal-600 outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Product Summary (Shown next to product photos &amp; cards)
                </label>
                <textarea
                  rows={2}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Concise 1–2 sentence hook highlighting key value, materials, or turnaround time..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:border-teal-600 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Product Description (Supports bullet points &amp; multi-paragraph formatting)
                </label>
                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detailed product story, key features, safety standards, sizing, or booking instructions..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 leading-relaxed focus:border-teal-600 outline-hidden"
                />
              </div>
            </div>

            {/* Product Data Box (Classic E-Commerce Vertical-Tab Workbench) */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              {/* Product Type Bar */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-slate-800">Product Data</span>
                  <span className="text-slate-300">—</span>
                  <select
                    value={productType}
                    onChange={(e) => handleProductTypeChange(e.target.value as any)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-hidden focus:border-teal-600"
                  >
                    <option value="simple">Simple Product</option>
                    <option value="variable">Variable Product (Attributes &amp; Variations)</option>
                    <option value="service_booking">Customisable Service / Booking Product</option>
                    <option value="grouped">Grouped / Bundle Product</option>
                    <option value="digital">Virtual / Downloadable Digital Product</option>
                    <option value="external">External / Partner Affiliate Product</option>
                  </select>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={isDigital}
                      onChange={(e) => setIsDigital(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    <span>Downloadable</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={isServiceBookingProduct}
                      onChange={(e) => setIsServiceBookingProduct(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    <span>Appointment / Service Booking</span>
                  </label>
                </div>
              </div>

              {/* Left Vertical Tab Nav + Active Tab Form */}
              <div className="grid grid-cols-1 md:grid-cols-12 min-h-[380px]">
                <nav className="md:col-span-3 bg-slate-50/70 border-b md:border-b-0 md:border-r border-slate-200 py-1.5 flex md:flex-col overflow-x-auto">
                  {STUDIO_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-white text-teal-800 border-y md:border-y-0 md:border-r-2 border-teal-600'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{tab.label}</span>
                        </span>
                        {tab.count !== undefined && tab.count > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className="md:col-span-9 p-4 space-y-4 bg-white text-xs">
                  {/* TAB 1: GENERAL & PRICING */}
                  {activeTab === 'general' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Regular Price / MRP (₹) *</label>
                          <input
                            type="number"
                            min={0}
                            value={regularPrice}
                            onChange={(e) => setRegularPrice(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Sale Price (₹) (Optional)</label>
                          <input
                            type="number"
                            min={0}
                            value={salePrice}
                            onChange={(e) => setSalePrice(e.target.value)}
                            placeholder="Leave blank if no discount"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Scheduled Sale Start Date</label>
                          <input
                            type="date"
                            value={saleStartDate}
                            onChange={(e) => setSaleStartDate(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Scheduled Sale End Date</label>
                          <input
                            type="date"
                            value={saleEndDate}
                            onChange={(e) => setSaleEndDate(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Tax Status</label>
                          <select
                            value={taxStatus}
                            onChange={(e) => setTaxStatus(e.target.value as any)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="taxable">Taxable (GST Applied)</option>
                            <option value="shipping">Shipping Only</option>
                            <option value="none">Tax Exempt / None</option>
                          </select>
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">GST Rate (%)</label>
                          <select
                            value={gstRate}
                            onChange={(e) => setGstRate(Number(e.target.value))}
                            disabled={taxStatus === 'none'}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                          >
                            <option value={0}>0% (Books / Exempt)</option>
                            <option value={5}>5% (Essentials / Apparel)</option>
                            <option value={12}>12% (Toys / Crafts)</option>
                            <option value={18}>18% (Services / Electronics)</option>
                            <option value={28}>28% (Luxury)</option>
                          </select>
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">HSN / SAC Code</label>
                          <input
                            type="text"
                            value={hsnCode}
                            onChange={(e) => setHsnCode(e.target.value)}
                            placeholder="950300"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                      </div>

                      {isDigital && (
                        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                          <h4 className="font-bold text-slate-800">Downloadable Digital Asset Settings</h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="font-semibold text-slate-700 block mb-1">File Download URL</label>
                              <input
                                type="url"
                                value={digitalDownloadUrl}
                                onChange={(e) => setDigitalDownloadUrl(e.target.value)}
                                placeholder="https://..."
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-slate-700 block mb-1">File Format</label>
                              <input
                                type="text"
                                value={digitalFileType}
                                onChange={(e) => setDigitalFileType(e.target.value)}
                                placeholder="PDF, MP4, ZIP"
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-slate-700 block mb-1">Download Limit (Blank = Unlimited)</label>
                              <input
                                type="number"
                                min={1}
                                value={downloadLimit}
                                onChange={(e) => setDownloadLimit(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-slate-700 block mb-1">Link Expiry (Days)</label>
                              <input
                                type="number"
                                min={1}
                                value={downloadExpiryDays}
                                onChange={(e) => setDownloadExpiryDays(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {productType === 'external' && (
                        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1">External Product URL</label>
                            <input
                              type="url"
                              value={externalUrl}
                              onChange={(e) => setExternalUrl(e.target.value)}
                              placeholder="https://partner-store.com/product"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1">CTA Button Text</label>
                            <input
                              type="text"
                              value={externalButtonText}
                              onChange={(e) => setExternalButtonText(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: INVENTORY */}
                  {activeTab === 'inventory' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">SKU (Stock Keeping Unit)</label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={sku}
                              onChange={(e) => setSku(e.target.value)}
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setSku(`VRN-${Math.floor(10000 + Math.random() * 89999)}`)}
                              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                            >
                              Auto
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">GTIN / UPC / EAN / Barcode</label>
                          <input
                            type="text"
                            value={gtinBarcode}
                            onChange={(e) => setGtinBarcode(e.target.value)}
                            placeholder="Optional barcode identifier"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-6 py-2 border-y border-slate-100">
                        <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={manageStock}
                            onChange={(e) => setManageStock(e.target.checked)}
                          />
                          <span>Track stock quantity for this product</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={soldIndividually}
                            onChange={(e) => setSoldIndividually(e.target.checked)}
                          />
                          <span>Sold individually (limit 1 per order)</span>
                        </label>
                      </div>

                      {manageStock ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1">Stock Quantity</label>
                            <input
                              type="number"
                              min={0}
                              value={stockQuantity}
                              onChange={(e) => setStockQuantity(Number(e.target.value))}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1">Low Stock Alert At</label>
                            <input
                              type="number"
                              min={0}
                              value={lowStockThreshold}
                              onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1">Allow Backorders?</label>
                            <select
                              value={allowBackorders}
                              onChange={(e) => setAllowBackorders(e.target.value as any)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="no">Do not allow</option>
                              <option value="notify">Allow, notify customer</option>
                              <option value="yes">Allow silently</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Stock Status</label>
                          <select
                            value={stockStatus}
                            onChange={(e) => setStockStatus(e.target.value as any)}
                            className="w-full max-w-xs px-3 py-2 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="instock">In Stock</option>
                            <option value="outofstock">Out of Stock</option>
                            <option value="onbackorder">On Backorder</option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: SHIPPING & GEO-FENCING */}
                  {activeTab === 'shipping' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Weight (grams)</label>
                          <input
                            type="number"
                            min={0}
                            value={weightGrams}
                            onChange={(e) => setWeightGrams(e.target.value)}
                            placeholder="500"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Length (cm)</label>
                          <input
                            type="number"
                            min={0}
                            value={dimLength}
                            onChange={(e) => setDimLength(e.target.value)}
                            placeholder="30"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Width (cm)</label>
                          <input
                            type="number"
                            min={0}
                            value={dimWidth}
                            onChange={(e) => setDimWidth(e.target.value)}
                            placeholder="20"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Height (cm)</label>
                          <input
                            type="number"
                            min={0}
                            value={dimHeight}
                            onChange={(e) => setDimHeight(e.target.value)}
                            placeholder="10"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Shipping Class</label>
                          <select
                            value={shippingClass}
                            onChange={(e) => setShippingClass(e.target.value as any)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="standard">Standard Courier</option>
                            <option value="express">Express Delivery</option>
                            <option value="heavy">Heavy / Bulky Item</option>
                            <option value="free">Free Shipping</option>
                            <option value="distance_visit">Distance-Based Home Visit Travel</option>
                          </select>
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Flat Shipping Fee (₹)</label>
                          <input
                            type="number"
                            min={0}
                            disabled={isFreeShipping}
                            value={isFreeShipping ? 0 : shippingFee}
                            onChange={(e) => setShippingFee(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Delivery Window Label</label>
                          <input
                            type="text"
                            value={deliveryWindowLabel}
                            onChange={(e) => setDeliveryWindowLabel(e.target.value)}
                            placeholder="e.g. 20–25 Days or 2–4 Days"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300"
                          />
                        </div>
                      </div>

                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-teal-600" />
                            <span>Geographic Visibility &amp; Service Area</span>
                          </span>
                          <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                            <input
                              type="checkbox"
                              checked={isFreeShipping}
                              onChange={(e) => setIsFreeShipping(e.target.checked)}
                            />
                            <span>Free Standard Shipping</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1">Where should this product appear?</label>
                            <select
                              value={serviceAreaType}
                              onChange={(e) => setServiceAreaType(e.target.value as any)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="all_india">All India (Visible Everywhere)</option>
                              <option value="bangalore_and_rural">Bangalore &amp; Bangalore Rural Only (Hidden Elsewhere)</option>
                              <option value="specific_pincodes">Specific Pincodes Only</option>
                            </select>
                          </div>
                          {serviceAreaType === 'specific_pincodes' && (
                            <div>
                              <label className="font-semibold text-slate-700 block mb-1">Allowed Pincodes (comma-separated)</label>
                              <input
                                type="text"
                                value={serviceablePincodesText}
                                onChange={(e) => setServiceablePincodesText(e.target.value)}
                                placeholder="560001, 560034, 560102"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                              />
                            </div>
                          )}
                        </div>

                        <div className="pt-2">
                          <LocationCoverageEditor
                            value={locationCoverage}
                            onChange={(rule) => {
                              setLocationCoverage(rule);
                              if (rule?.scope === 'whole_india') setServiceAreaType('all_india');
                            }}
                            latitude={vendorLat.trim() ? Number(vendorLat) : undefined}
                            longitude={vendorLng.trim() ? Number(vendorLng) : undefined}
                            onCoordinatesChange={(coords) => {
                              setVendorLat(coords.latitude !== undefined ? String(coords.latitude) : '');
                              setVendorLng(coords.longitude !== undefined ? String(coords.longitude) : '');
                            }}
                            allowInherit={true}
                            inheritLabel={formatLocationCoverageSummary(
                              vendors.find((v) => v.id === assignedVendorIds[0] || v.storeName === brand)?.locationCoverage
                            )}
                            compact={true}
                            title="Product Visibility & Shipping Location Rule"
                          />
                        </div>

                        {(shippingClass === 'distance_visit' || isServiceBookingProduct) && (
                          <div className="pt-2 border-t border-slate-200 space-y-2.5">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="font-semibold text-slate-700 block mb-1">Origin Latitude (Vendor Base)</label>
                                <input
                                  type="text"
                                  value={vendorLat}
                                  onChange={(e) => setVendorLat(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                                />
                              </div>
                              <div>
                                <label className="font-semibold text-slate-700 block mb-1">Origin Longitude (Vendor Base)</label>
                                <input
                                  type="text"
                                  value={vendorLng}
                                  onChange={(e) => setVendorLng(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-700">Distance Travel Fee Tiers (km → ₹)</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDistanceTravelTiers((prev) => [...prev, { maxKm: 50, fee: 1250, label: '50 km' }])
                                }
                                className="text-teal-700 font-bold hover:underline cursor-pointer"
                              >
                                + Add Tier
                              </button>
                            </div>
                            <div className="space-y-1.5">
                              {distanceTravelTiers.map((tier, idx) => (
                                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                  <input
                                    type="number"
                                    value={tier.maxKm}
                                    onChange={(e) =>
                                      setDistanceTravelTiers((prev) =>
                                        prev.map((t, i) => (i === idx ? { ...t, maxKm: Number(e.target.value) } : t))
                                      )
                                    }
                                    className="col-span-3 px-2 py-1 rounded border border-slate-300 bg-white font-mono"
                                    placeholder="Max km"
                                  />
                                  <input
                                    type="number"
                                    value={tier.fee}
                                    onChange={(e) =>
                                      setDistanceTravelTiers((prev) =>
                                        prev.map((t, i) => (i === idx ? { ...t, fee: Number(e.target.value) } : t))
                                      )
                                    }
                                    className="col-span-3 px-2 py-1 rounded border border-slate-300 bg-white font-mono"
                                    placeholder="Fee ₹"
                                  />
                                  <input
                                    type="text"
                                    value={tier.label || ''}
                                    onChange={(e) =>
                                      setDistanceTravelTiers((prev) =>
                                        prev.map((t, i) => (i === idx ? { ...t, label: e.target.value } : t))
                                      )
                                    }
                                    className="col-span-5 px-2 py-1 rounded border border-slate-300 bg-white"
                                    placeholder="Label"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDistanceTravelTiers((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="col-span-1 text-rose-600 hover:text-rose-800 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 4: LINKED PRODUCTS (UPSELLS, CROSS-SELLS, GROUPED) */}
                  {activeTab === 'linked' && (
                    <div className="space-y-4">
                      <div>
                        <input
                          type="text"
                          value={linkedSearch}
                          onChange={(e) => setLinkedSearch(e.target.value)}
                          placeholder="Filter store products to link as upsells, cross-sells, or bundle items..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                        />
                      </div>

                      <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                        {filteredLinkableProducts.map((p) => {
                          const isUpsell = upsellProductIds.includes(p.id);
                          const isCross = crossSellProductIds.includes(p.id);
                          const isGrouped = groupedProductIds.includes(p.id);
                          return (
                            <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{p.name}</p>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  ₹{p.price.toLocaleString('en-IN')} · {p.category}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUpsellProductIds((prev) =>
                                      prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                                    )
                                  }
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                                    isUpsell ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-300'
                                  }`}
                                >
                                  Upsell
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCrossSellProductIds((prev) =>
                                      prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                                    )
                                  }
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                                    isCross ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
                                  }`}
                                >
                                  Cross-Sell
                                </button>
                                {productType === 'grouped' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setGroupedProductIds((prev) =>
                                        prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                                      )
                                    }
                                    className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                                      isGrouped ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                                    }`}
                                  >
                                    Bundle Child
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* TAB 5: ATTRIBUTES (GLOBAL + CUSTOM INLINE BUILDER) */}
                  {activeTab === 'attributes' && (
                    <div className="space-y-4">
                      {/* Attach Reusable Global Attribute */}
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                        <select
                          value={selectedGlobalAttrId}
                          onChange={(e) => setSelectedGlobalAttrId(e.target.value)}
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="">Select a saved Global Store Attribute...</option>
                          {globalAttributes.map((attr) => (
                            <option key={attr.id} value={attr.id}>
                              {attr.name} ({attr.terms.length} values)
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAddGlobalAttribute}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                          Add Global Attribute
                        </button>
                      </div>

                      {/* Create Custom Attribute Inline */}
                      <div className="p-3.5 rounded-lg border border-slate-200 space-y-2.5">
                        <h4 className="font-bold text-slate-800">Create Custom Product Attribute</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="text"
                            value={customAttrName}
                            onChange={(e) => setCustomAttrName(e.target.value)}
                            placeholder="Attribute Name (e.g. Casting Package, Frame Size, Color)"
                            className="px-3 py-1.5 rounded-lg border border-slate-300"
                          />
                          <input
                            type="text"
                            value={customAttrValues}
                            onChange={(e) => setCustomAttrValues(e.target.value)}
                            placeholder="Values separated by | or comma (e.g. Standard | Deluxe | Family)"
                            className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-300"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 cursor-pointer text-slate-600">
                            <input
                              type="checkbox"
                              checked={saveCustomToGlobal}
                              onChange={(e) => setSaveCustomToGlobal(e.target.checked)}
                            />
                            <span>Also save to Global Store Attributes for future products</span>
                          </label>
                          <button
                            type="button"
                            onClick={handleAddCustomAttribute}
                            className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Attribute</span>
                          </button>
                        </div>
                      </div>

                      {/* Configured Product Attributes */}
                      {productAttributes.length === 0 ? (
                        <p className="text-slate-500 text-center py-6">
                          No attributes added yet. Add attributes like Package, Size, Color, or Material to build configurable variations.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {productAttributes.map((attr, idx) => (
                            <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-900">{attr.name}</span>
                                <div className="flex items-center gap-4">
                                  <label className="flex items-center gap-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={attr.visibleOnPage}
                                      onChange={(e) =>
                                        setProductAttributes((prev) =>
                                          prev.map((a, i) => (i === idx ? { ...a, visibleOnPage: e.target.checked } : a))
                                        )
                                      }
                                    />
                                    <span>Visible on page</span>
                                  </label>
                                  <label className="flex items-center gap-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={attr.usedForVariations}
                                      onChange={(e) =>
                                        setProductAttributes((prev) =>
                                          prev.map((a, i) => (i === idx ? { ...a, usedForVariations: e.target.checked } : a))
                                        )
                                      }
                                    />
                                    <span>Used for variations</span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => setProductAttributes((prev) => prev.filter((_, i) => i !== idx))}
                                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              <input
                                type="text"
                                value={attr.options.join(' | ')}
                                onChange={(e) => {
                                  const nextOpts = e.target.value
                                    .split('|')
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  setProductAttributes((prev) =>
                                    prev.map((a, i) => (i === idx ? { ...a, options: nextOpts } : a))
                                  );
                                }}
                                className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-slate-50 text-slate-800"
                              />
                            </div>
                          ))}
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={handleGenerateAllVariations}
                              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span>Generate All Variations from Attributes</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 6: VARIATIONS MATRIX */}
                  {activeTab === 'variations' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleGenerateAllVariations}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
                          >
                            Auto-Generate Matrix
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setVariations((prev) => [
                                ...prev,
                                {
                                  id: `var-${Date.now()}`,
                                  sku: `${sku || 'VRN'}-V${prev.length + 1}`,
                                  attributes: { Option: `Tier ${prev.length + 1}` },
                                  price: regularPrice || 999,
                                  regularPrice: regularPrice || 999,
                                  stockQuantity: 25,
                                  inStock: true
                                }
                              ])
                            }
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
                          >
                            + Add Row
                          </button>
                        </div>
                        {variations.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={bulkVarPrice}
                              onChange={(e) => setBulkVarPrice(e.target.value)}
                              placeholder="Bulk ₹"
                              className="w-20 px-2 py-1 rounded border border-slate-300 bg-white font-mono"
                            />
                            <input
                              type="number"
                              value={bulkVarStock}
                              onChange={(e) => setBulkVarStock(e.target.value)}
                              placeholder="Bulk Qty"
                              className="w-20 px-2 py-1 rounded border border-slate-300 bg-white font-mono"
                            />
                            <button
                              type="button"
                              onClick={handleApplyBulkVariationUpdate}
                              className="px-2.5 py-1 rounded bg-slate-800 text-white font-semibold cursor-pointer"
                            >
                              Apply All
                            </button>
                          </div>
                        )}
                      </div>

                      {variations.length === 0 ? (
                        <p className="text-slate-500 text-center py-8">
                          No variations configured. Add attributes in the Attributes tab and click "Auto-Generate Matrix", or click "+ Add Row".
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                                <th className="py-2 px-2.5">Variation / Attributes</th>
                                <th className="py-2 px-2">SKU</th>
                                <th className="py-2 px-2">Price (₹)</th>
                                <th className="py-2 px-2">MRP (₹)</th>
                                <th className="py-2 px-2">Stock</th>
                                <th className="py-2 px-2 text-center">Active</th>
                                <th className="py-2 px-2"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {variations.map((v, idx) => (
                                <tr key={v.id}>
                                  <td className="py-2 px-2.5 font-medium text-slate-800">
                                    {Object.entries(v.attributes)
                                      .map(([k, val]) => `${k}: ${val}`)
                                      .join(' / ')}
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="text"
                                      value={v.sku}
                                      onChange={(e) =>
                                        setVariations((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row))
                                        )
                                      }
                                      className="w-24 px-2 py-1 rounded border border-slate-200 font-mono"
                                    />
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="number"
                                      value={v.price}
                                      onChange={(e) =>
                                        setVariations((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, price: Number(e.target.value) } : row))
                                        )
                                      }
                                      className="w-20 px-2 py-1 rounded border border-slate-200 font-mono tabular-nums"
                                    />
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="number"
                                      value={v.regularPrice}
                                      onChange={(e) =>
                                        setVariations((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, regularPrice: Number(e.target.value) } : row))
                                        )
                                      }
                                      className="w-20 px-2 py-1 rounded border border-slate-200 font-mono tabular-nums"
                                    />
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="number"
                                      value={v.stockQuantity}
                                      onChange={(e) =>
                                        setVariations((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, stockQuantity: Number(e.target.value) } : row))
                                        )
                                      }
                                      className="w-16 px-2 py-1 rounded border border-slate-200 font-mono tabular-nums"
                                    />
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <input
                                      type="checkbox"
                                      checked={v.inStock}
                                      onChange={(e) =>
                                        setVariations((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, inStock: e.target.checked } : row))
                                        )
                                      }
                                    />
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => setVariations((prev) => prev.filter((_, i) => i !== idx))}
                                      className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 7: SERVICE BOOKING, SPLIT PAYMENTS, ADD-ONS & MATERIALS TABLE */}
                  {activeTab === 'service_booking' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isServiceBookingProduct}
                            onChange={(e) => setIsServiceBookingProduct(e.target.checked)}
                          />
                          <span>Enable Service Booking Calendar, Advance Split Payment &amp; Add-Ons</span>
                        </label>
                        <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={hideVendorUntilPaid}
                            onChange={(e) => setHideVendorUntilPaid(e.target.checked)}
                          />
                          <span>Hide Vendor Identity Until Payment Succeeds</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Booking Calendar Days</label>
                          <select
                            value={bookingAvailability}
                            onChange={(e) => setBookingAvailability(e.target.value as any)}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="weekends_only">Weekends Only (Sat &amp; Sun)</option>
                            <option value="all_days">All 7 Days</option>
                            <option value="weekdays_only">Weekdays Only (Mon–Fri)</option>
                          </select>
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Advance at Checkout (%)</label>
                          <input
                            type="number"
                            min={10}
                            max={100}
                            value={advancePaymentPercent}
                            onChange={(e) => setAdvancePaymentPercent(Number(e.target.value))}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Vendor Split (% of Total)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={vendorSplitPercent}
                            onChange={(e) => setVendorSplitPercent(Number(e.target.value))}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Vernunt Commission (%)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={platformCommissionPercent}
                            onChange={(e) => setPlatformCommissionPercent(Number(e.target.value))}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                      </div>

                      {/* Frame / Customisation Note */}
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">
                          Standard Inclusion &amp; Customisation Pricing Note
                        </label>
                        <input
                          type="text"
                          value={frameCustomizationNote}
                          onChange={(e) => setFrameCustomizationNote(e.target.value)}
                          placeholder="e.g., Listed prices include a standard frame without lighting; customisations cost extra."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>

                      {/* Included Free Items */}
                      <div className="space-y-2">
                        <label className="font-semibold text-slate-700 block">Included Free Items</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newFreeItem}
                            onChange={(e) => setNewFreeItem(e.target.value)}
                            placeholder="e.g., Baby Birth Details, Custom Name Engraving"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newFreeItem.trim()) return;
                              setIncludedFreeItems((prev) => [...prev, newFreeItem.trim()]);
                              setNewFreeItem('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                        {includedFreeItems.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {includedFreeItems.map((item, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium"
                              >
                                {item}
                                <button
                                  type="button"
                                  onClick={() => setIncludedFreeItems((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Optional Customisation Add-Ons */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <label className="font-semibold text-slate-700">Optional Add-Ons (Customisations)</label>
                          <button
                            type="button"
                            onClick={() =>
                              setOptionalAddOns((prev) => [
                                ...prev,
                                {
                                  id: `addon-${Date.now()}`,
                                  label: '',
                                  description: '',
                                  pricingNote: 'Cost extra as per design'
                                }
                              ])
                            }
                            className="text-teal-700 font-bold hover:underline cursor-pointer"
                          >
                            + Add Option
                          </button>
                        </div>
                        {optionalAddOns.map((addon, idx) => (
                          <div key={addon.id} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={addon.label}
                              onChange={(e) =>
                                setOptionalAddOns((prev) =>
                                  prev.map((a, i) => (i === idx ? { ...a, label: e.target.value } : a))
                                )
                              }
                              placeholder="Add-on title (e.g. LED Lighting)"
                              className="col-span-4 px-2 py-1.5 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={addon.description}
                              onChange={(e) =>
                                setOptionalAddOns((prev) =>
                                  prev.map((a, i) => (i === idx ? { ...a, description: e.target.value } : a))
                                )
                              }
                              placeholder="Short description"
                              className="col-span-4 px-2 py-1.5 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={addon.pricingNote}
                              onChange={(e) =>
                                setOptionalAddOns((prev) =>
                                  prev.map((a, i) => (i === idx ? { ...a, pricingNote: e.target.value } : a))
                                )
                              }
                              placeholder="Pricing note"
                              className="col-span-3 px-2 py-1.5 rounded border border-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() => setOptionalAddOns((prev) => prev.filter((_, i) => i !== idx))}
                              className="col-span-1 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* 3-Column Materials & Components Specification Table */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <label className="font-semibold text-slate-700">Materials &amp; Specifications Table (3 Columns)</label>
                          <button
                            type="button"
                            onClick={() =>
                              setMaterialsTable((prev) => [
                                ...prev,
                                { component: '', materialUsed: '', purposeAndSafety: '' }
                              ])
                            }
                            className="text-teal-700 font-bold hover:underline cursor-pointer"
                          >
                            + Add Table Row
                          </button>
                        </div>
                        {materialsTable.map((row, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={row.component}
                              onChange={(e) =>
                                setMaterialsTable((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, component: e.target.value } : r))
                                )
                              }
                              placeholder="Component"
                              className="col-span-3 px-2 py-1.5 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={row.materialUsed}
                              onChange={(e) =>
                                setMaterialsTable((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, materialUsed: e.target.value } : r))
                                )
                              }
                              placeholder="Material Used"
                              className="col-span-4 px-2 py-1.5 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={row.purposeAndSafety}
                              onChange={(e) =>
                                setMaterialsTable((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, purposeAndSafety: e.target.value } : r))
                                )
                              }
                              placeholder="Purpose & Safety Details"
                              className="col-span-4 px-2 py-1.5 rounded border border-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() => setMaterialsTable((prev) => prev.filter((_, i) => i !== idx))}
                              className="col-span-1 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Custom Time Slots */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <label className="font-semibold text-slate-700 block">Available Booking Time Slots</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newTimeSlot}
                            onChange={(e) => setNewTimeSlot(e.target.value)}
                            placeholder="e.g. 05:30 PM – 07:00 PM"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newTimeSlot.trim()) return;
                              setCustomBookingTimeSlots((prev) => [...prev, newTimeSlot.trim()]);
                              setNewTimeSlot('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                          >
                            Add Slot
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {customBookingTimeSlots.map((slot, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px]"
                            >
                              {slot}
                              <button
                                type="button"
                                onClick={() => setCustomBookingTimeSlots((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 8: SINGLE OR MULTI VENDOR ASSIGNMENT */}
                  {activeTab === 'vendors' && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="font-bold text-slate-800 mb-2">
                          Assign Registered Vendors (Select Single or Multiple)
                        </h4>
                        <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                          {registeredVendors.length === 0 ? (
                            <p className="p-3 text-slate-500">No registered vendors yet. Pre-link a vendor by mobile number below.</p>
                          ) : (
                            registeredVendors.map((v) => {
                              const checked = assignedVendorIds.includes(v.id);
                              return (
                                <label
                                  key={v.id}
                                  className="flex items-center justify-between px-3 py-2 hover:bg-slate-50 cursor-pointer"
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setAssignedVendorIds((prev) =>
                                          prev.includes(v.id) ? prev.filter((id) => id !== v.id) : [...prev, v.id]
                                        )
                                      }
                                    />
                                    <span className="font-semibold text-slate-900">{v.storeName}</span>
                                    <span className="text-slate-500 font-mono">{v.phone}</span>
                                  </span>
                                  <span className="text-slate-500">{v.address?.city || ''}</span>
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                        <h4 className="font-bold text-slate-800">
                          Pre-Link Vendor Who Hasn&apos;t Signed Up Yet (Auto-Links on Signup)
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={newPendingVendor.vendorName}
                            onChange={(e) => setNewPendingVendor((p) => ({ ...p, vendorName: e.target.value }))}
                            placeholder="Vendor / Studio Name"
                            className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                          />
                          <input
                            type="tel"
                            value={newPendingVendor.mobile}
                            onChange={(e) => setNewPendingVendor((p) => ({ ...p, mobile: e.target.value }))}
                            placeholder="10-Digit Mobile (e.g. 9880501600)"
                            className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono"
                          />
                          <input
                            type="email"
                            value={newPendingVendor.email}
                            onChange={(e) => setNewPendingVendor((p) => ({ ...p, email: e.target.value }))}
                            placeholder="Vendor Email (Optional)"
                            className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={newPendingVendor.lat}
                            onChange={(e) => setNewPendingVendor((p) => ({ ...p, lat: e.target.value }))}
                            placeholder="Latitude"
                            className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono"
                          />
                          <input
                            type="text"
                            value={newPendingVendor.lng}
                            onChange={(e) => setNewPendingVendor((p) => ({ ...p, lng: e.target.value }))}
                            placeholder="Longitude"
                            className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newPendingVendor.vendorName.trim() || newPendingVendor.mobile.replace(/\D/g, '').length < 10) return;
                              setPendingVendors((prev) => [...prev, newPendingVendor]);
                              setNewPendingVendor({
                                vendorName: '',
                                mobile: '',
                                email: '',
                                lat: '13.079981',
                                lng: '77.707431',
                                razorpayAccountId: ''
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
                          >
                            + Pre-Link Vendor
                          </button>
                        </div>
                        {pendingVendors.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {pendingVendors.map((pv, idx) => (
                              <div key={idx} className="flex items-center justify-between px-3 py-1.5 rounded bg-white border border-slate-200">
                                <span>
                                  <strong className="text-slate-900">{pv.vendorName}</strong> · <span className="font-mono">{pv.mobile}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPendingVendors((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 9: ADVANCED, CUSTOM FIELDS & SEO */}
                  {activeTab === 'advanced' && (
                    <div className="space-y-4">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">
                          Post-Purchase Note (Shown to buyer on order confirmation &amp; email)
                        </label>
                        <textarea
                          rows={2}
                          value={purchaseNote}
                          onChange={(e) => setPurchaseNote(e.target.value)}
                          placeholder="e.g., Thank you for booking! Our specialist will call 2 hours before arrival."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Catalog Sort Priority (Menu Order)</label>
                          <input
                            type="number"
                            value={menuOrder}
                            onChange={(e) => setMenuOrder(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                          />
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 mt-4">
                          <input
                            type="checkbox"
                            checked={enableReviews}
                            onChange={(e) => setEnableReviews(e.target.checked)}
                          />
                          <span>Enable verified customer ratings &amp; reviews</span>
                        </label>
                      </div>

                      {/* Custom Metadata Fields */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <label className="font-semibold text-slate-700">Custom Key-Value Specifications</label>
                          <button
                            type="button"
                            onClick={() => setCustomFields((prev) => [...prev, { key: '', value: '' }])}
                            className="text-teal-700 font-bold hover:underline cursor-pointer"
                          >
                            + Add Custom Field
                          </button>
                        </div>
                        {customFields.map((cf, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={cf.key}
                              onChange={(e) =>
                                setCustomFields((prev) =>
                                  prev.map((f, i) => (i === idx ? { ...f, key: e.target.value } : f))
                                )
                              }
                              placeholder="Field Name (e.g. Warranty)"
                              className="col-span-5 px-2.5 py-1.5 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={cf.value}
                              onChange={(e) =>
                                setCustomFields((prev) =>
                                  prev.map((f, i) => (i === idx ? { ...f, value: e.target.value } : f))
                                )
                              }
                              placeholder="Value (e.g. Lifetime Keepsake Guarantee)"
                              className="col-span-6 px-2.5 py-1.5 rounded border border-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() => setCustomFields((prev) => prev.filter((_, i) => i !== idx))}
                              className="col-span-1 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* SEO Metadata */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <h4 className="font-bold text-slate-800">Search Engine Optimization (SEO)</h4>
                        <input
                          type="text"
                          value={seoTitle}
                          onChange={(e) => setSeoTitle(e.target.value)}
                          placeholder="Custom SEO Meta Title"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                        />
                        <textarea
                          rows={2}
                          value={seoDescription}
                          onChange={(e) => setSeoDescription(e.target.value)}
                          placeholder="Custom SEO Meta Description (150–160 characters)"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 4 COLUMNS: Publishing Status, Categories, Tags, Badges & Multi-Image Gallery */}
          <div className="lg:col-span-4 p-5 space-y-5 bg-slate-50/70 text-xs">
            {/* Publishing & Visibility */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900">Publishing &amp; Visibility</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Status</label>
                  <select
                    value={approvalStatus}
                    onChange={(e) => setApprovalStatus(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="approved">Published</option>
                    <option value="draft">Draft</option>
                    <option value="pending">Pending Review</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Catalog Visibility</label>
                  <select
                    value={catalogVisibility}
                    onChange={(e) => setCatalogVisibility(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="visible">Shop &amp; Search</option>
                    <option value="catalog">Shop Only</option>
                    <option value="search">Search Only</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                  <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                  <span>Featured Item</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                  <input type="checkbox" checked={isHighlighted} onChange={(e) => setIsHighlighted(e.target.checked)} />
                  <span>Spotlight</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                  <input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} />
                  <span>Best Seller</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                  <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} />
                  <span>New Arrival</span>
                </label>
              </div>
            </div>

            {/* Product Media Gallery */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Product Images &amp; Gallery</h3>
                <span className="text-[11px] text-slate-500">{allMediaList.length} photos</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleGalleryFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isCompressing}
                className="w-full py-2.5 px-3 rounded-lg border border-dashed border-slate-300 bg-white hover:border-teal-500 text-slate-700 font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-teal-600" />
                <span>{isCompressing ? 'Compressing...' : 'Upload Product Photos (Multi-Select)'}</span>
              </button>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Or paste image URL / asset path..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>

              {mediaNotice && <p className="text-[11px] text-teal-700 font-medium">{mediaNotice}</p>}

              {allMediaList.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {allMediaList.map((imgUrl, idx) => {
                    const isMain = imgUrl === featuredImage;
                    return (
                      <div key={idx} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-white aspect-square">
                        <img
                          src={imgUrl}
                          alt={`Product photo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {isMain && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[10px] font-bold">
                            Main
                          </span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 p-1 flex items-center justify-between opacity-0 group-hover:opacity-100 transition">
                          {!isMain ? (
                            <button
                              type="button"
                              onClick={() => handleMakeMainImage(imgUrl)}
                              className="text-[10px] text-teal-300 font-bold hover:underline cursor-pointer"
                            >
                              Set Main
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-300">Primary</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(imgUrl)}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Category, Age Group & Brand */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900">Department &amp; Classification</h3>
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Primary Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Subcategory</label>
                  <input
                    type="text"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    placeholder="e.g. Keepsakes"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Age Group</label>
                  <select
                    value={ageGroup}
                    onChange={(e) => setAgeGroup(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    {Object.entries(AGE_GROUP_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Brand / Studio Display Name</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Masked automatically if privacy shield is on"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>

            {/* Product Tags & Trust Badges */}
            <div className="space-y-3">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Product Search Tags</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (tagInput.trim()) {
                          setTags((prev) => Array.from(new Set([...prev, tagInput.trim()])));
                          setTagInput('');
                        }
                      }
                    }}
                    placeholder="Add tag & press Enter"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!tagInput.trim()) return;
                      setTags((prev) => Array.from(new Set([...prev, tagInput.trim()])));
                      setTagInput('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1 text-[11px] text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                        {t}
                        <button type="button" onClick={() => setTags((prev) => prev.filter((x) => x !== t))} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Trust &amp; Highlight Labels</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={badgeInput}
                    onChange={(e) => setBadgeInput(e.target.value)}
                    placeholder="e.g. 100% Baby-Safe, BIS Certified"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!badgeInput.trim()) return;
                      setBadges((prev) => Array.from(new Set([...prev, badgeInput.trim()])));
                      setBadgeInput('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {badges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {badges.map((b) => (
                      <span key={b} className="inline-flex items-center gap-1 text-[11px] text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                        {b}
                        <button type="button" onClick={() => setBadges((prev) => prev.filter((x) => x !== b))} className="text-teal-500 hover:text-rose-600 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
