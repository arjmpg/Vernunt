import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  CheckCircle2,
  Coins,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ScanLine,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  Upload,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  createSwapRentListing,
  runAiPreScreen,
  uploadAndCompressSwapRentVideo,
  type EcdAgeBracket,
  type PublicSwapRentListing,
  type Stage1PreScreenResult,
  type SwapRentCategory,
  type SwapRentCondition,
  type SwapRentGender,
  type VerificationCategory,
} from '../../utils/swapRentApi';
import { CONDITION_OPTIONS } from './SwapRentProductPage';
import { compressImageToDataUrl } from '../../utils/imageOptimizer';
import {
  DEFAULT_SWAP_SHIPPING_INR,
  POINT_VALUE_INR,
  calculateSuggestedSwapPoints,
  clampSwapPoints,
  formatPts,
  formatPtsInrHelper,
} from '../../utils/swapPoints';

interface SellerVerificationWizardProps {
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  ownerPhone?: string;
  isAdmin?: boolean;
  onClose: () => void;
  onCreated: (message: string, listing: PublicSwapRentListing) => void;
}

interface UploadedPhotoItem {
  id: string;
  slot: string;
  label: string;
  dataUrl: string;
}

const POPULAR_BRANDS = [
  'R for Rabbit',
  'Chicco',
  'LuvLap',
  'Graco',
  'Fisher-Price',
  'Shumee',
  'Smartivity',
  'Lego',
  'Mee Mee',
  'Kinderfeets',
  'DK & Usborne',
  'Little Blossom',
  'Sebamed',
  'Pampers',
  'Philips Avent',
];

const ECD_BRACKETS: EcdAgeBracket[] = ['0–12m', '1–3y', '3–5y', '5+y'];
const MAX_TOTAL_PHOTOS = 3; // 1 mandatory main + up to 2 optional extra photos
const ADMIN_SWAP_SCAN_KEY = 'vernunt_admin_photo_scan_swap';

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readFileAsDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a JPG, PNG, or WebP photo.');
  }
  const { dataUrl } = await compressImageToDataUrl(file, {
    maxDimension: 1200,
    maxKB: 220,
    preferWebp: false,
  });
  return dataUrl;
}

function normalizeMrpValue(val: number): number {
  if (!Number.isFinite(val) || val < 50) return 500;
  return Math.max(50, Math.round(val));
}

function mapAiGradeToCondition(grade: string, category: VerificationCategory): SwapRentCondition {
  const lower = grade.toLowerCase();
  if (category === 'Consumables' || lower.includes('factory sealed')) {
    return 'Brand New / Factory Sealed';
  }
  if (lower.includes('boxed') || lower === 'brand new') return 'Box Piece';
  if (lower.includes('like new') || lower.includes('likely new')) return 'Likely New';
  return 'Regularly Used';
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const SellerVerificationWizard: React.FC<SellerVerificationWizardProps> = ({
  ownerId,
  ownerName,
  ownerEmail,
  ownerPhone,
  isAdmin = false,
  onClose,
  onCreated,
}) => {
  // Photos (1 mandatory main + up to 2 optional extra photos) + 1 optional compressed video (never scanned)
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const extraInputRef = useRef<HTMLInputElement | null>(null);
  const expiryInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoMeta, setVideoMeta] = useState<{
    originalBytes: number;
    compressedBytes: number;
    savingsPercent: number;
  } | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoError, setVideoError] = useState('');

  // Admin-only AI Photo Scan Toggle (regular sellers always keep Photo Auto-Fill enabled)
  const [adminScanEnabled, setAdminScanEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(ADMIN_SWAP_SCAN_KEY);
      if (saved === 'false') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const photoScanActive = isAdmin ? adminScanEnabled : true;

  const handleToggleAdminScan = () => {
    setAdminScanEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ADMIN_SWAP_SCAN_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      if (!next) {
        setAiError('');
      }
      return next;
    });
  };

  // Auto-Detection AI state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<Stage1PreScreenResult | null>(null);
  const [aiError, setAiError] = useState('');

  // Editable Auto-Filled Listing Details
  const [category, setCategory] = useState<VerificationCategory>('Toys');
  const [brand, setBrand] = useState('');
  const [title, setTitle] = useState('');
  const [ecdAgeBracket, setEcdAgeBracket] = useState<EcdAgeBracket>('1–3y');
  const [gender, setGender] = useState<SwapRentGender>('Unisex');
  const [condition, setCondition] = useState<SwapRentCondition>('Likely New');
  const [mrp, setMrp] = useState('1500');
  const [availableForSwap, setAvailableForSwap] = useState(true);
  const [availableForRent, setAvailableForRent] = useState(true);
  const [availableForBuy, setAvailableForBuy] = useState(true);
  const [rentPrice, setRentPrice] = useState('350');
  const [rentPeriod, setRentPeriod] = useState<'Weekly' | 'Bi-Weekly' | 'Monthly'>('Monthly');
  const [buyPrice, setBuyPrice] = useState('850');
  const [swapPointsOffsetPct, setSwapPointsOffsetPct] = useState(0); // Locked strictly between -10% and +10%
  const [description, setDescription] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [sealConfirmed, setSealConfirmed] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const swapCalc = useMemo(
    () =>
      calculateSuggestedSwapPoints({
        mrp: Number(mrp) || 0,
        condition: category === 'Consumables' ? 'Brand New / Factory Sealed' : condition,
        category,
        title,
        description,
      }),
    [mrp, condition, category, title, description]
  );

  const selectedSwapPoints = useMemo(() => {
    const raw = Math.round(swapCalc.suggestedPoints * (1 + swapPointsOffsetPct / 100));
    return clampSwapPoints(raw, swapCalc);
  }, [swapCalc, swapPointsOffsetPct]);

  const mainPhoto = photos[0] || null;
  const hasPhoto = Boolean(mainPhoto);

  const availabilityPreviewLabel = useMemo(() => {
    const parts: string[] = [];
    if (availableForSwap && category !== 'Consumables') parts.push('Swap');
    if (availableForRent) parts.push('Rent');
    if (availableForBuy) parts.push('Buy');
    if (parts.length === 0) return 'Select at least one option';
    if (parts.length === 3) return 'Swap, Rent & Buy';
    return parts.join(' & ');
  }, [availableForSwap, availableForRent, availableForBuy, category]);

  const applyAiSuggestions = (result: Stage1PreScreenResult) => {
    const detectedCat = result.detectedCategory || 'Toys';
    setCategory(detectedCat);

    if (result.detectedBrand) setBrand(result.detectedBrand);
    if (result.detectedTitle) setTitle(result.detectedTitle);
    if (result.detectedGender) setGender(result.detectedGender);
    if (result.ecdAgeBracket) setEcdAgeBracket(result.ecdAgeBracket);

    const normalizedMrp =
      result.fairResaleMrp >= 50 ? normalizeMrpValue(result.fairResaleMrp) : 1500;
    setMrp(String(normalizedMrp));

    if (result.fairBuyPrice && result.fairBuyPrice >= 50) {
      setBuyPrice(String(Math.round(result.fairBuyPrice / 50) * 50));
    } else {
      const ratio = detectedCat === 'Consumables' ? 0.8 : 0.55;
      setBuyPrice(String(Math.max(100, Math.round((normalizedMrp * ratio) / 50) * 50)));
    }

    if (result.fairMonthlyRent >= 50) {
      setRentPrice(String(Math.round(result.fairMonthlyRent / 50) * 50));
    }

    if (result.conditionGrade) {
      setCondition(mapAiGradeToCondition(result.conditionGrade, detectedCat));
    }

    const draftedDescription = (result.suggestedDescription || '').trim();
    setDescription(draftedDescription);

    if (detectedCat === 'Consumables') {
      setSealConfirmed(result.sealIntact);
      setAvailableForSwap(false);
      if (result.expiryDate) setExpiryDate(result.expiryDate);
      if (result.batchNumber) setBatchNumber(result.batchNumber);
    }
  };

  const runAutoDetect = async (
    nextPhotos: UploadedPhotoItem[],
    categoryHint?: VerificationCategory
  ) => {
    if (nextPhotos.length === 0) return;
    setAiError('');
    setSubmitError('');
    setAiLoading(true);
    try {
      const res = await runAiPreScreen({
        selectedCategory: categoryHint,
        photos: nextPhotos.map((p) => ({
          slot: p.slot,
          label: p.label,
          dataUrl: p.dataUrl,
        })),
      });
      setAiResult(res.result);
      applyAiSuggestions(res.result);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Could not auto-detect details from this photo right now. You can retry or fill the details manually below.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handlePickPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>,
    options: { replaceMain?: boolean; slot?: string; label?: string } = {}
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setAiError('');
      setSubmitError('');
      const dataUrl = await readFileAsDataUrl(file);
      let updated: UploadedPhotoItem[] = [];

      if (options.replaceMain || photos.length === 0) {
        const mainItem: UploadedPhotoItem = {
          id: `main-${Date.now()}`,
          slot: 'main',
          label: 'Main Product Photo',
          dataUrl,
        };
        updated = photos.length === 0 ? [mainItem] : [mainItem, ...photos.slice(1)];
      } else if (options.slot === 'expiry_label') {
        const withoutOldExpiry = photos.filter((p) => p.slot !== 'expiry_label');
        const nextItem: UploadedPhotoItem = {
          id: `expiry-${Date.now()}`,
          slot: 'expiry_label',
          label: 'Expiry & Batch Label',
          dataUrl,
        };
        updated = [...withoutOldExpiry, nextItem].slice(0, MAX_TOTAL_PHOTOS);
      } else {
        if (photos.length >= MAX_TOTAL_PHOTOS) return;
        const idx = photos.length;
        updated = [
          ...photos,
          {
            id: `extra-${Date.now()}-${idx}`,
            slot: options.slot || `extra_${idx}`,
            label: options.label || `Extra Angle ${idx}`,
            dataUrl,
          },
        ];
      }

      setPhotos(updated);
      // Only scan photos (never videos), and respect Admin-only Photo Scan toggle
      if (photoScanActive && (options.replaceMain || photos.length === 0 || options.slot === 'expiry_label')) {
        void runAutoDetect(updated, options.slot === 'expiry_label' ? 'Consumables' : undefined);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Invalid photo selected.');
    }
  };

  const handlePickVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVideoError('');
    setVideoUploading(true);
    try {
      const res = await uploadAndCompressSwapRentVideo(file);
      setVideoUrl(res.videoUrl);
      setVideoMeta({
        originalBytes: res.originalBytes,
        compressedBytes: res.compressedBytes,
        savingsPercent: res.savingsPercent,
      });
    } catch (err) {
      setVideoError(
        err instanceof Error ? err.message : 'Could not compress or upload this video. Please try another clip.'
      );
    } finally {
      setVideoUploading(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 0) {
        setAiResult(null);
        setAiError('');
      }
      return next;
    });
  };

  const handleCategoryChange = (nextCat: VerificationCategory) => {
    setCategory(nextCat);
    setSubmitError('');
    if (nextCat === 'Consumables') {
      setCondition('Brand New / Factory Sealed');
      setSealConfirmed(true);
      setAvailableForSwap(false);
      if (!availableForBuy && !availableForRent) setAvailableForBuy(true);
    } else if (condition === 'Brand New / Factory Sealed') {
      setCondition('Likely New');
      setAvailableForSwap(true);
    }
  };

  const isConsumableRejected =
    category === 'Consumables' && aiResult?.status === 'REJECTED';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!mainPhoto) {
      setSubmitError('Please take or upload a product photo first.');
      return;
    }

    if (isConsumableRejected) {
      setSubmitError(
        aiResult?.rejectionReasons[0] ||
          'This consumable did not pass Vernunt safety checks and cannot be listed.'
      );
      return;
    }

    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      setSubmitError('Please enter a product title (at least 3 characters).');
      return;
    }

    const parsedMrp = Math.round(Number(mrp));
    if (!Number.isFinite(parsedMrp) || parsedMrp < 50) {
      setSubmitError('Please enter a valid Retail MRP (minimum ₹50).');
      return;
    }

    const effectiveSwap = category === 'Consumables' ? false : availableForSwap;
    if (!effectiveSwap && !availableForRent && !availableForBuy) {
      setSubmitError('Please select at least one option: Swap, Rent, or Sell.');
      return;
    }

    const parsedRent = Math.round(Number(rentPrice));
    if (availableForRent && (!Number.isFinite(parsedRent) || parsedRent < 50)) {
      setSubmitError('Please enter a valid Rent price (minimum ₹50).');
      return;
    }

    const parsedBuy = Math.round(Number(buyPrice));
    if (availableForBuy && (!Number.isFinite(parsedBuy) || parsedBuy < 50)) {
      setSubmitError('Please enter a valid Pre-Owned Selling price (minimum ₹50).');
      return;
    }

    if (category === 'Consumables') {
      if (!sealConfirmed) {
        setSubmitError('Consumables must be Brand New / Factory Sealed only.');
        return;
      }
      if (!expiryDate.trim()) {
        setSubmitError(
          'Please upload an Expiry Date close-up photo or enter the printed Expiry Date for Consumables.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const restPhotos = photos.slice(1);
      const finalCategory: SwapRentCategory = category;
      const cleanBrand = brand.trim() || aiResult?.detectedBrand || 'Verified Brand';

      const res = await createSwapRentListing({
        title: cleanTitle,
        category: finalCategory,
        ageGroup: ecdAgeBracket,
        gender,
        condition: category === 'Consumables' ? 'Brand New / Factory Sealed' : condition,
        brand: cleanBrand,
        brandOrAuthor: cleanBrand,
        description:
          description.trim() ||
          aiResult?.suggestedDescription?.trim() ||
          `${cleanBrand} ${cleanTitle} (${condition}).`,
        imageDataUrl: mainPhoto.dataUrl,
        additionalImageDataUrls: restPhotos.map((p) => p.dataUrl),
        videoUrl: videoUrl || undefined,
        mrp: parsedMrp,
        availableForSwap: effectiveSwap,
        availableForRent,
        availableForBuy,
        rentPrice: availableForRent ? parsedRent : 0,
        rentPeriod,
        buyPrice: availableForBuy ? parsedBuy : 0,
        swapPoints: effectiveSwap ? selectedSwapPoints : undefined,
        ownerId,
        ownerName,
        ownerEmail,
        ownerPhone,
        aiPreScreen: aiResult || undefined,
        expiryDate: category === 'Consumables' ? expiryDate.trim() : undefined,
        batchNumber: category === 'Consumables' ? batchNumber.trim() : undefined,
        sealIntact: category === 'Consumables' ? sealConfirmed : undefined,
      });

      onCreated(
        res.message || 'Product sent for Admin approval! We will notify you once it is live.',
        res.listing
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not send listing for approval.');
    } finally {
      setSubmitting(false);
    }
  };

  const estimatedMrpVal = normalizeMrpValue(Number(mrp) || aiResult?.fairResaleMrp || 1500);
  const estimatedBuyVal =
    Number(buyPrice) || aiResult?.fairBuyPrice || Math.round((estimatedMrpVal * 0.55) / 50) * 50;
  const estimatedRentVal =
    Number(rentPrice) || aiResult?.fairMonthlyRent || Math.round((estimatedMrpVal * 0.18) / 50) * 50;

  return (
    <div className="fixed inset-0 z-[80] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 bg-white/95 backdrop-blur-sm px-5 sm:px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-3 z-20">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                Free · 0% Seller Fee
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                <Sparkles className="w-3 h-3" />
                Photo Auto-Fill
              </span>
            </div>
            <h2 className="mt-1 text-lg font-extrabold text-stone-900">
              List Pre-Owned, Swap or Rent
            </h2>
            <p className="text-xs text-stone-500">
              1. Click or upload a photo · 2. Review auto-filled details &amp; used price · 3. Send for approval
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
            aria-label="Close listing form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden File Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={(e) => void handlePickPhoto(e, { replaceMain: true })}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handlePickPhoto(e, { replaceMain: true })}
          className="hidden"
        />
        <input
          ref={extraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handlePickPhoto(e)}
          className="hidden"
        />
        <input
          ref={expiryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) =>
            void handlePickPhoto(e, { slot: 'expiry_label', label: 'Expiry & Batch Label' })
          }
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/3gpp,video/x-m4v"
          onChange={(e) => void handlePickVideo(e)}
          className="hidden"
        />

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {/* ADMIN-ONLY: AI PHOTO SCAN TOGGLE */}
          {isAdmin && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-stone-900 text-white">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  Admin Only · AI Photo Scan
                </p>
                <p className="text-[11px] text-stone-300">
                  {adminScanEnabled
                    ? 'ON — Photos will auto-fill details using Gemini AI'
                    : 'OFF — Skip AI scan and enter product details manually'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={adminScanEnabled}
                onClick={handleToggleAdminScan}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                  adminScanEnabled ? 'bg-emerald-500' : 'bg-stone-600'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    adminScanEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          {/* STEP 1: PHOTO-FIRST CAPTURE / UPLOAD */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                1. Product Photos (1 Mandatory, up to 2 Optional) *
              </span>
              {hasPhoto && photoScanActive && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void runAutoDetect(photos)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                  {aiLoading ? 'Detecting...' : 'Re-detect from photo'}
                </button>
              )}
            </div>

            {!mainPhoto ? (
              <div className="rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 p-6 sm:p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-sm">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm sm:text-base font-extrabold text-stone-900">
                    Start with a photo of your product
                  </p>
                  <p className="text-xs text-stone-600 max-w-md mx-auto">
                    We will automatically detect the product, category, brand, age group, condition, write the description, and estimate a fair used price.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-[#6EE200]" />
                    Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-900 text-xs sm:text-sm font-bold shadow-2xs cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-indigo-600" />
                    Upload Photo
                  </button>
                </div>
                <p className="text-[11px] text-stone-500">
                  JPG, PNG or WebP · 1 mandatory photo + up to 2 optional photos + 1 optional video
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {photos.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`relative rounded-xl overflow-hidden border-2 aspect-[4/3] bg-stone-100 ${
                      idx === 0 ? 'border-emerald-500' : 'border-stone-200'
                    }`}
                  >
                    <img
                      src={item.dataUrl}
                      alt={item.label}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-stone-950/75 text-white text-[10px] font-bold">
                      {idx === 0 ? 'Main Photo' : item.slot === 'expiry_label' ? 'Expiry OCR' : `Photo ${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(item.id)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-stone-950/75 hover:bg-stone-950 text-white cursor-pointer"
                      aria-label={`Remove ${item.label}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                    {idx === 0 && (
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-white/95 text-[10px] font-bold text-stone-900 shadow-2xs cursor-pointer"
                      >
                        Replace
                      </button>
                    )}
                  </div>
                ))}

                {photos.length < MAX_TOTAL_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => extraInputRef.current?.click()}
                    className="rounded-xl border-2 border-dashed border-stone-300 hover:border-indigo-400 bg-stone-50 hover:bg-indigo-50/40 aspect-[4/3] flex flex-col items-center justify-center gap-1 text-stone-600 hover:text-indigo-700 transition cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[11px] font-bold">Add Photo</span>
                    <span className="text-[10px] text-stone-400">
                      Optional ({MAX_TOTAL_PHOTOS - photos.length} left)
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Optional 1 Product Video Slot (Auto-compressed, NEVER sent to AI photo scan) */}
            <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/80 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-xs font-bold text-stone-800">
                    Optional Product Video (max 1)
                  </span>
                  <span className="text-[10px] font-medium text-stone-500">
                    · Auto-compressed · Not scanned by AI
                  </span>
                </div>
                {!videoUrl && !videoUploading && (
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-[11px] font-bold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-indigo-600" />
                    Upload Video
                  </button>
                )}
              </div>

              {videoUploading && (
                <div className="flex items-center gap-2 text-xs text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
                  <span>Compressing video to low size &amp; good quality...</span>
                </div>
              )}

              {videoError && !videoUploading && (
                <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{videoError}</span>
                </div>
              )}

              {videoUrl && !videoUploading && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white border border-stone-200 rounded-xl p-2.5">
                  <video
                    src={videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full sm:w-44 aspect-video rounded-lg bg-stone-950 object-contain shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1 text-xs">
                    <p className="font-bold text-stone-900">Compressed Video Ready</p>
                    {videoMeta && (
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        {formatFileSize(videoMeta.originalBytes)} → {formatFileSize(videoMeta.compressedBytes)}
                        {videoMeta.savingsPercent > 0 ? ` (saved ${videoMeta.savingsPercent}%)` : ''}
                      </p>
                    )}
                    <p className="text-[10px] text-stone-500">
                      Only photos are scanned by AI. This video will play on your listing page.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[11px] font-bold text-stone-800 cursor-pointer"
                      >
                        Replace Video
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoUrl('');
                          setVideoMeta(null);
                          setVideoError('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700 cursor-pointer"
                      >
                        Remove Video
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Auto-Detect Progress Banner */}
            {aiLoading && (
              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center gap-3 text-xs text-indigo-950">
                <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                <div>
                  <p className="font-extrabold">Auto-detecting product &amp; estimating used price...</p>
                  <p className="text-[11px] text-indigo-700">
                    Filling category, title, brand, age group, condition &amp; description automatically.
                  </p>
                </div>
              </div>
            )}

            {/* Honest AI Error Banner (still lets user edit & submit manually) */}
            {aiError && !aiLoading && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
                {hasPhoto && (
                  <button
                    type="button"
                    onClick={() => void runAutoDetect(photos)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer"
                  >
                    Retry Auto-Detect
                  </button>
                )}
              </div>
            )}

            {/* AI Auto-Fill Result Summary */}
            {aiResult && !aiLoading && (
              <div
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  aiResult.status === 'REJECTED'
                    ? 'bg-rose-50 border-rose-300'
                    : aiResult.status === 'NEEDS_MORE_PHOTOS'
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-emerald-50/70 border-emerald-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {aiResult.status === 'REJECTED' ? (
                      <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                    ) : aiResult.status === 'NEEDS_MORE_PHOTOS' ? (
                      <ScanLine className="w-4 h-4 text-amber-700 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    )}
                    <p className="text-xs font-extrabold text-stone-900">
                      {aiResult.status === 'REJECTED'
                        ? 'Safety Policy Issue Detected'
                        : aiResult.status === 'NEEDS_MORE_PHOTOS'
                        ? 'Please Add Expiry Label Photo for Consumable'
                        : 'Details & Used Price Auto-Filled — Review & Edit Below'}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-stone-200 text-[10px] font-extrabold text-stone-700">
                    {Math.round((aiResult.confidence || 0.9) * 100)}% Match
                  </span>
                </div>

                {aiResult.rejectionReasons.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-rose-900 font-medium">
                    {aiResult.rejectionReasons.map((reason, idx) => (
                      <li key={`rej-${idx}`}>{reason}</li>
                    ))}
                  </ul>
                )}

                {aiResult.photoWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Photo Notice:</strong> {aiResult.photoWarning}
                    </span>
                  </div>
                )}

                {aiResult.chokingHazardFlag && (
                  <div className="p-2 rounded-lg bg-amber-100/80 border border-amber-300 text-[11px] text-amber-950 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Safety Advisory:</strong>{' '}
                      {aiResult.chokingHazardNote || 'Contains small parts; supervision advised.'}
                    </span>
                  </div>
                )}

                {category === 'Consumables' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-white border border-stone-200 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-stone-800">
                      <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
                      Expiry OCR: {aiResult.expiryDate || 'Not scanned yet'}
                    </span>
                    <button
                      type="button"
                      onClick={() => expiryInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Scan Expiry Label
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP 2: REVIEW & EDIT AUTO-FILLED DETAILS (visible once a photo is chosen) */}
          {hasPhoto && (
            <div className="space-y-4 pt-4 border-t border-stone-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                  2. Review &amp; Edit Details
                </span>
                <span className="text-[11px] text-stone-500">
                  Every field is editable before sending for approval
                </span>
              </div>

              {/* Estimated Valuation Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-stone-50 border border-stone-200">
                <div>
                  <p className="text-[10px] font-bold uppercase text-stone-500">Est. Retail MRP</p>
                  <p className="text-sm font-extrabold text-stone-900 tabular-nums mt-0.5">
                    {formatInr(estimatedMrpVal)}
                  </p>
                </div>
                <div className="border-x border-stone-200 px-2.5">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Est. Used Price</p>
                  <p className="text-sm font-extrabold text-emerald-800 tabular-nums mt-0.5">
                    {formatInr(estimatedBuyVal)}
                  </p>
                </div>
                <div className="pl-1">
                  <p className="text-[10px] font-bold uppercase text-indigo-700">Est. Rent / Mo</p>
                  <p className="text-sm font-extrabold text-indigo-800 tabular-nums mt-0.5">
                    {formatInr(estimatedRentVal)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Wooden Rainbow Stacking Rings"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-medium text-stone-900 focus:outline-none focus:border-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as VerificationCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-900"
                  >
                    <option value="Toys">Toys &amp; Kids Gear</option>
                    <option value="Books">Books</option>
                    <option value="Consumables">Consumables (Sealed Only)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Brand *</label>
                  <input
                    type="text"
                    required
                    list="vernunt-wizard-brands"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g., Shumee, Fisher-Price, Lego"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                  />
                  <datalist id="vernunt-wizard-brands">
                    {POPULAR_BRANDS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Condition *</label>
                  {category === 'Consumables' ? (
                    <div className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      Brand New / Factory Sealed
                    </div>
                  ) : (
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as SwapRentCondition)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-900"
                    >
                      {CONDITION_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Age *</label>
                    <select
                      value={ecdAgeBracket}
                      onChange={(e) => setEcdAgeBracket(e.target.value as EcdAgeBracket)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-900"
                    >
                      {ECD_BRACKETS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Gender</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as SwapRentGender)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-900"
                    >
                      <option value="Unisex">Unisex</option>
                      <option value="Boys">Boys</option>
                      <option value="Girls">Girls</option>
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Product Description (auto-filled — edit if needed)
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short description, pieces included, condition notes..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                  />
                </div>
              </div>

              {/* Consumables-only safety fields */}
              {category === 'Consumables' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-amber-50/80 border border-amber-200">
                  <div className="sm:col-span-2 flex items-start gap-2 text-xs text-amber-950">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Sealed-Only Policy:</strong> Consumables must be factory sealed with at least <strong>6 months</strong> remaining shelf life.
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-800 mb-1">
                      Expiry Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-800 mb-1">
                      Batch Number
                    </label>
                    <input
                      type="text"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      placeholder="e.g., LB-2604-IND"
                      className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm text-stone-900"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sealConfirmed}
                      onChange={(e) => setSealConfirmed(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    I confirm this consumable is unopened with an unbroken factory seal.
                  </label>
                </div>
              )}

              {/* Retail MRP */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Original Retail MRP (₹) *
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={50}
                    step={1}
                    required
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="w-32 px-3 py-2 rounded-xl border border-stone-200 text-sm font-bold text-stone-900 tabular-nums focus:outline-none focus:border-stone-900"
                  />
                  {[500, 1000, 1500, 2000, 3000].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setMrp(String(v))}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                        Number(mrp) === v
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      ₹{v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Listing Mode Toggles */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-700">List For (choose any) *</span>
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    {availabilityPreviewLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label
                    className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-extrabold transition ${
                      category === 'Consumables'
                        ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
                        : availableForSwap
                        ? 'border-stone-900 bg-stone-900 text-white cursor-pointer'
                        : 'border-stone-200 bg-white text-stone-800 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={category === 'Consumables'}
                      checked={category === 'Consumables' ? false : availableForSwap}
                      onChange={(e) => setAvailableForSwap(e.target.checked)}
                      className="rounded accent-[#6EE200]"
                    />
                    Swap
                  </label>

                  <label
                    className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-extrabold transition cursor-pointer ${
                      availableForRent
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-white text-stone-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={availableForRent}
                      onChange={(e) => setAvailableForRent(e.target.checked)}
                      className="rounded accent-[#6EE200]"
                    />
                    Rent
                  </label>

                  <label
                    className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-extrabold transition cursor-pointer ${
                      availableForBuy
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-stone-200 bg-white text-stone-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={availableForBuy}
                      onChange={(e) => setAvailableForBuy(e.target.checked)}
                      className="rounded accent-white"
                    />
                    Sell Used
                  </label>
                </div>
              </div>

              {/* Swap Points Valuation Card (Auto-Calculated + Locked ±10% Slider) */}
              {availableForSwap && category !== 'Consumables' && (
                <div className="p-4 rounded-2xl bg-[#FFFBF2] border border-amber-200/90 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                        <Coins className="w-4 h-4 text-amber-600" />
                        <span>Swap Value in Points</span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[10px] font-bold text-amber-900 border border-amber-200">
                          1 pt = ₹{POINT_VALUE_INR}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900/80 mt-0.5">
                        Auto-calculated from MRP × Condition ({Math.round(swapCalc.conditionPct * 100)}%) × Demand ({swapCalc.demandMultiplier}×) ÷ ₹10
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500 text-white text-sm font-extrabold tabular-nums shadow-xs">
                        <Coins className="w-3.5 h-3.5" />
                        <span>{formatPts(selectedSwapPoints)}</span>
                      </div>
                      <p className="text-[11px] font-semibold text-stone-600 mt-0.5 tabular-nums">
                        {formatPtsInrHelper(selectedSwapPoints)}
                      </p>
                    </div>
                  </div>

                  {/* Locked ±10% Range Slider */}
                  <div className="bg-white rounded-xl border border-amber-200/80 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 text-stone-700">
                        <Lock className="w-3 h-3 text-teal-700" />
                        Locked ±10% Adjustment Range
                      </span>
                      <span className="text-teal-800 tabular-nums">
                        Suggested: {formatPts(swapCalc.suggestedPoints)}
                        {swapPointsOffsetPct !== 0 && (
                          <span className="ml-1 text-amber-700">
                            ({swapPointsOffsetPct > 0 ? '+' : ''}{swapPointsOffsetPct}%)
                          </span>
                        )}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Adjust Swap Points within plus or minus 10 percent of suggested points"
                      min={-10}
                      max={10}
                      step={1}
                      value={swapPointsOffsetPct}
                      onChange={(e) => setSwapPointsOffsetPct(Number(e.target.value))}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-[10px] font-bold text-stone-500 tabular-nums">
                      <span>Min: {formatPts(swapCalc.minPoints)} (-10%)</span>
                      <span>Mid: {formatPts(swapCalc.suggestedPoints)}</span>
                      <span>Max: {formatPts(swapCalc.maxPoints)} (+10%)</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700 font-semibold">
                      {swapCalc.demandLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 font-extrabold tabular-nums">
                      <Truck className="w-3.5 h-3.5 text-teal-700" />
                      <span>No-Contact Shipping: ₹{DEFAULT_SWAP_SHIPPING_INR} (₹ only)</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Editable Pre-Owned Sell Price */}
              {availableForBuy && (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-emerald-950">
                      Your Used Selling Price (₹) *
                    </label>
                    {Number(mrp) > 0 && Number(buyPrice) > 0 && Number(buyPrice) < Number(mrp) && (
                      <span className="text-[11px] font-bold text-emerald-800 tabular-nums">
                        {Math.round(((Number(mrp) - Number(buyPrice)) / Number(mrp)) * 100)}% off MRP
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={50}
                      required={availableForBuy}
                      value={buyPrice}
                      onChange={(e) => setBuyPrice(e.target.value)}
                      className="w-32 px-3 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-extrabold text-stone-900 tabular-nums focus:outline-none focus:border-emerald-700"
                    />
                    {[0.4, 0.55, 0.7].map((pct) => {
                      const suggested = Math.max(
                        100,
                        Math.round(((Number(mrp) || 1500) * pct) / 50) * 50
                      );
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setBuyPrice(String(suggested))}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 hover:border-emerald-500 text-[11px] font-bold text-emerald-900 tabular-nums cursor-pointer"
                        >
                          ₹{suggested} ({Math.round(pct * 100)}%)
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Editable Rent Price */}
              {availableForRent && (
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Rent Price (₹) *
                    </label>
                    <input
                      type="number"
                      min={50}
                      required={availableForRent}
                      value={rentPrice}
                      onChange={(e) => setRentPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm font-bold text-stone-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Billing Period
                    </label>
                    <select
                      value={rentPeriod}
                      onChange={(e) =>
                        setRentPeriod(e.target.value as 'Weekly' | 'Bi-Weekly' | 'Monthly')
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm text-stone-900"
                    >
                      <option value="Weekly">Weekly</option>
                      <option value="Bi-Weekly">Bi-Weekly</option>
                      <option value="Monthly">Monthly</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Footer Submit Controls */}
          <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-stone-600 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <strong>₹0 Fee · 0% Commission</strong> · Keep 100% of your payout
            </span>
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !hasPhoto || aiLoading || isConsumableRejected}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-extrabold disabled:opacity-45 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    Send Product for Approval
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SellerVerificationWizard;
