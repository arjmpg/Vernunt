import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Camera,
  CheckCircle2,
  Coins,
  Lightbulb,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ScanLine,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Truck,
  Upload,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  createSwapRentListing,
  extractSafeVideoEmbedUrl,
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
const MAX_TOTAL_PHOTOS = 4; // 1 mandatory main + up to 3 directional extra photos
const PHOTO_SLOTS = [
  {
    slot: 'main',
    label: 'Main (Front)',
    shortLabel: 'Main · Front',
    tip: 'Stand directly in front and fit the entire product clearly inside the frame.',
  },
  {
    slot: 'back',
    label: 'Back View',
    shortLabel: 'Back View',
    tip: 'Flip the item around so buyers can inspect the back panel, straps, or screws.',
  },
  {
    slot: 'side',
    label: 'Side View',
    shortLabel: 'Side View',
    tip: 'Capture the side profile to show depth, wheels, edges, or thickness.',
  },
  {
    slot: 'closeup',
    label: 'Close-Up',
    shortLabel: 'Close-Up',
    tip: 'Zoom in on brand logo, controls, fabric texture, or any minor wear marks.',
  },
] as const;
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
  // Photos (1 mandatory main + up to 3 directional extra photos) + 1 optional short video (never scanned)
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const [photoGuideOpen, setPhotoGuideOpen] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const extraInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSlotRef = useRef<{ slot: string; label: string } | null>(null);
  const expiryInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoProvider, setVideoProvider] = useState<'youtube' | 'local' | undefined>(undefined);
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | undefined>(undefined);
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
          label: 'Main (Front)',
          dataUrl,
        };
        const others = photos.filter((p) => p.slot !== 'main');
        updated = [mainItem, ...others].slice(0, MAX_TOTAL_PHOTOS);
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
        const requestedSlot = options.slot || pendingSlotRef.current?.slot || '';
        const requestedLabel = options.label || pendingSlotRef.current?.label || '';
        pendingSlotRef.current = null;
        if (requestedSlot) {
          const nextItem: UploadedPhotoItem = {
            id: `${requestedSlot}-${Date.now()}`,
            slot: requestedSlot,
            label: requestedLabel || requestedSlot,
            dataUrl,
          };
          const existingIdx = photos.findIndex((p) => p.slot === requestedSlot);
          if (existingIdx >= 0) {
            updated = [...photos];
            updated[existingIdx] = nextItem;
          } else {
            updated = [...photos, nextItem].slice(0, MAX_TOTAL_PHOTOS);
          }
        } else {
          if (photos.length >= MAX_TOTAL_PHOTOS) return;
          const nextOpen =
            PHOTO_SLOTS.slice(1).find((s) => !photos.some((p) => p.slot === s.slot)) ||
            PHOTO_SLOTS[Math.min(photos.length, PHOTO_SLOTS.length - 1)];
          updated = [
            ...photos,
            {
              id: `${nextOpen.slot}-${Date.now()}`,
              slot: nextOpen.slot,
              label: nextOpen.label,
              dataUrl,
            },
          ];
        }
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

  const handleOpenSlotPicker = (slot: string, label: string) => {
    pendingSlotRef.current = { slot, label };
    extraInputRef.current?.click();
  };

  const handlePickVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVideoError('');
    setVideoUploading(true);
    try {
      const res = await uploadAndCompressSwapRentVideo(file, {
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        category,
        condition,
        mrp: Number(mrp) || undefined,
        buyPrice: availableForBuy ? Number(buyPrice) || undefined : undefined,
        rentPrice: availableForRent ? Number(rentPrice) || undefined : undefined,
        rentPeriod: availableForRent ? rentPeriod : undefined,
      });
      setVideoUrl(res.videoUrl);
      setVideoProvider(res.videoProvider);
      setYoutubeVideoId(res.youtubeVideoId);
      setVideoMeta({
        originalBytes: res.originalBytes,
        compressedBytes: res.compressedBytes,
        savingsPercent: res.savingsPercent,
      });
    } catch (err) {
      setVideoError(
        err instanceof Error ? err.message : 'Could not upload this video. Please try another clip.'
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
        videoProvider: videoUrl ? videoProvider : undefined,
        youtubeVideoId: videoUrl ? youtubeVideoId : undefined,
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                1. Product Photos (Main + 3 Angles) *
              </span>
              <div className="flex items-center gap-2">
                <button
                  id="btn-swap-photo-guide"
                  type="button"
                  onClick={() => setPhotoGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-bold text-indigo-800 cursor-pointer transition"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Photo Guide
                </button>
                {hasPhoto && photoScanActive && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void runAutoDetect(photos)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                    {aiLoading ? 'Detecting...' : 'Re-detect'}
                  </button>
                )}
              </div>
            </div>

            {!mainPhoto ? (
              <div className="rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 p-6 sm:p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-sm">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm sm:text-base font-extrabold text-stone-900">
                    Start with a clear front photo of your product
                  </p>
                  <p className="text-xs text-stone-600 max-w-md mx-auto">
                    Add a main front photo plus 3 more angles (back, side &amp; close-up) so parents can check every side clearly before swapping, renting, or buying.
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
                  JPG, PNG or WebP · Main photo + 3 angle photos · Plus a short video recommended
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PHOTO_SLOTS.map((slotDef, idx) => {
                    const photoForSlot =
                      idx === 0
                        ? photos[0]
                        : photos.find((p) => p.slot === slotDef.slot) ||
                          (idx === 3 ? photos.find((p) => p.slot === 'expiry_label') : undefined);

                    if (photoForSlot) {
                      return (
                        <div
                          key={photoForSlot.id}
                          className={`relative rounded-xl overflow-hidden border-2 aspect-[4/3] bg-stone-100 ${
                            idx === 0 ? 'border-emerald-500' : 'border-stone-200'
                          }`}
                        >
                          <img
                            src={photoForSlot.dataUrl}
                            alt={photoForSlot.label}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-stone-950/75 text-white text-[10px] font-bold">
                            {photoForSlot.slot === 'expiry_label' ? 'Expiry OCR' : slotDef.shortLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(photoForSlot.id)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-stone-950/75 hover:bg-stone-950 text-white cursor-pointer"
                            aria-label={`Remove ${photoForSlot.label}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              idx === 0
                                ? galleryInputRef.current?.click()
                                : handleOpenSlotPicker(slotDef.slot, slotDef.label)
                            }
                            className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-white/95 text-[10px] font-bold text-stone-900 shadow-2xs cursor-pointer"
                          >
                            Replace
                          </button>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={slotDef.slot}
                        type="button"
                        onClick={() => handleOpenSlotPicker(slotDef.slot, slotDef.label)}
                        className="rounded-xl border-2 border-dashed border-stone-300 hover:border-indigo-400 bg-stone-50 hover:bg-indigo-50/40 aspect-[4/3] flex flex-col items-center justify-center gap-1 px-2 text-center text-stone-600 hover:text-indigo-700 transition cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span className="text-[11px] font-bold leading-tight">{slotDef.shortLabel}</span>
                        <span className="text-[9.5px] text-stone-400">Add angle</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-stone-500">
                  {photos.length < MAX_TOTAL_PHOTOS
                    ? `${photos.length} of 4 photos added — adding all 4 directions helps parents trust and choose your item faster.`
                    : 'All 4 photo angles added! Parents can inspect every side clearly.'}
                </p>
              </div>
            )}

            {/* Short Product Video Slot (Encouraged — NEVER mention external video hosting in UI) */}
            <div className="p-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/35 space-y-2.5">
              <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                    <Video className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-stone-900">
                      Add a Short Product Video (Recommended)
                    </p>
                    <p className="text-[11px] text-stone-600">
                      Record a quick 15–30 second walk-around showing all sides and working parts. Listings with videos get faster responses.
                    </p>
                  </div>
                </div>
                {!videoUrl && !videoUploading && (
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[11px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Add Video
                  </button>
                )}
              </div>

              {videoUploading && (
                <div className="flex items-center gap-2 text-xs text-indigo-800 bg-white border border-indigo-200 rounded-lg px-3 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
                  <span>Uploading and preparing your product video for smooth playback...</span>
                </div>
              )}

              {videoError && !videoUploading && (
                <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{videoError}</span>
                </div>
              )}

              {videoUrl && !videoUploading && (() => {
                const embedPreviewUrl = extractSafeVideoEmbedUrl(videoUrl);
                return (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white border border-stone-200 rounded-xl p-2.5">
                    {embedPreviewUrl ? (
                      <iframe
                        src={embedPreviewUrl}
                        title="Product video preview"
                        className="w-full sm:w-48 aspect-video rounded-lg bg-stone-950 shrink-0 border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    ) : (
                      <video
                        src={videoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full sm:w-48 aspect-video rounded-lg bg-stone-950 object-contain shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1 text-xs">
                      <p className="font-bold text-stone-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        Product Video Ready
                      </p>
                      {videoMeta && videoMeta.compressedBytes > 0 && (
                        <p className="text-[11px] text-emerald-700 font-semibold">
                          {formatFileSize(videoMeta.originalBytes)} → {formatFileSize(videoMeta.compressedBytes)}
                          {videoMeta.savingsPercent > 0 ? ` (saved ${videoMeta.savingsPercent}%)` : ''}
                        </p>
                      )}
                      <p className="text-[10.5px] text-stone-500">
                        Your video will stream right inside your product listing page for interested parents.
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
                            setVideoProvider(undefined);
                            setYoutubeVideoId(undefined);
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
                );
              })()}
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

      {/* Photo & Video Capture Guide Modal */}
      {photoGuideOpen && (
        <div
          className="fixed inset-0 z-[120] bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-photo-guide-title"
          onClick={() => setPhotoGuideOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                  <Camera className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 id="swap-photo-guide-title" className="text-sm font-extrabold text-stone-900">
                    How to Click Great Product Photos
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Clear photos from all 4 sides help your item swap, rent, or sell faster
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhotoGuideOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="Close photo guide"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs text-stone-700">
              {/* 4 Required/Recommended Directional Angles */}
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                  4 Angles to Capture
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PHOTO_SLOTS.map((slotDef, index) => (
                    <div
                      key={slotDef.slot}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-1"
                    >
                      <p className="font-extrabold text-stone-900 flex items-center gap-1.5">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-stone-900 text-white text-[10px] font-bold">
                          {index + 1}
                        </span>
                        {slotDef.label}
                        {index === 0 && (
                          <span className="ml-auto text-[10px] font-bold text-emerald-700">Required</span>
                        )}
                      </p>
                      <p className="text-[11px] text-stone-600 leading-relaxed">{slotDef.tip}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lighting & Framing Tips */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" />
                  Quick Photo Tips
                </p>
                <ul className="space-y-1.5 text-[11px] text-amber-950/90">
                  <li className="flex items-start gap-2">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                    <span>Shoot near a window in bright daylight and avoid strong flash glare.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-700" />
                    <span>Use a clean floor, table, or plain wall so the item stands out clearly.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-700" />
                    <span>Keep the full product inside the frame — wipe your camera lens first.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-700" />
                    <span>Show any scratches, missing pieces, or expiry labels honestly to avoid disputes.</span>
                  </li>
                </ul>
              </div>

              {/* Short Video Tip */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Video className="w-3.5 h-3.5" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-extrabold text-indigo-950">
                    Bonus: Add a 15–30 Second Video
                  </p>
                  <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                    Slowly walk around the product, turn on lights/sounds or fold/unfold parts so parents can see its real working condition right on the listing page.
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-stone-100 bg-stone-50 flex justify-end">
              <button
                type="button"
                onClick={() => setPhotoGuideOpen(false)}
                className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Got it, start adding photos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SellerVerificationWizard;
