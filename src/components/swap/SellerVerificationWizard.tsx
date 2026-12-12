import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Camera,
  CheckCircle2,
  PackageCheck,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  XCircle,
  Loader2,
  Blocks,
} from 'lucide-react';
import {
  createSwapRentListing,
  runAiPreScreen,
  type EcdAgeBracket,
  type PublicSwapRentListing,
  type Stage1PreScreenResult,
  type SwapRentCategory,
  type SwapRentCondition,
  type SwapRentGender,
  type VerificationCategory,
} from '../../utils/swapRentApi';
import { CONDITION_OPTIONS } from './SwapRentProductPage';

interface SellerVerificationWizardProps {
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  ownerPhone?: string;
  onClose: () => void;
  onCreated: (message: string, listing: PublicSwapRentListing) => void;
}

interface PhotoSlotConfig {
  slot: string;
  label: string;
  prompt: string;
  required: boolean;
  isExpiryOcrFrame?: boolean;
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

const CATEGORY_PHOTO_PROMPTS: Record<VerificationCategory, PhotoSlotConfig[]> = {
  Toys: [
    {
      slot: 'front',
      label: 'Front Full View',
      prompt: 'Place the toy in bright light showing overall structure',
      required: true,
    },
    {
      slot: 'parts',
      label: 'All Pieces / Parts',
      prompt: 'Lay out all blocks, accessories, or puzzle pieces clearly',
      required: false,
    },
    {
      slot: 'closeup',
      label: 'Edges & Surface Close-Up',
      prompt: 'Close-up of joints, paint, or battery compartment',
      required: false,
    },
    {
      slot: 'label',
      label: 'Brand / Safety Label',
      prompt: 'Brand mark, age warning, or original box if available',
      required: false,
    },
  ],
  Books: [
    {
      slot: 'front_cover',
      label: 'Front Cover',
      prompt: 'Clear straight shot of front cover & title',
      required: true,
    },
    {
      slot: 'back_cover',
      label: 'Back Cover & Spine',
      prompt: 'Show back cover, ISBN/MRP, and spine condition',
      required: true,
    },
    {
      slot: 'interior_pages',
      label: 'Sample Interior Pages',
      prompt: 'Open to a middle spread to verify clean, untorn pages',
      required: true,
    },
    {
      slot: 'extra_spread',
      label: 'Extra Pages / Binding',
      prompt: 'Optional second interior spread or corner close-up',
      required: false,
    },
  ],
  Consumables: [
    {
      slot: 'front_sealed',
      label: 'Sealed Front Pack',
      prompt: 'Full front view of unopened factory packaging',
      required: true,
    },
    {
      slot: 'tamper_seal',
      label: 'Factory Tamper Seal',
      prompt: 'Close-up proving unbroken shrink-wrap or safety seal',
      required: true,
    },
    {
      slot: 'expiry_label',
      label: 'Expiry & Batch OCR Frame',
      prompt: 'Sharp close-up of Mfg Date, Expiry Date & Batch Number',
      required: true,
      isExpiryOcrFrame: true,
    },
    {
      slot: 'mrp_back',
      label: 'Printed MRP Label',
      prompt: 'Back label with printed MRP and ingredients',
      required: false,
    },
  ],
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Please select a JPG, PNG, or WebP photo.'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Each photo must be under 2 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

function roundToNearest500(val: number): number {
  if (!Number.isFinite(val) || val < 500) return 500;
  return Math.max(500, Math.round(val / 500) * 500);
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
  onClose,
  onCreated,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<VerificationCategory>('Toys');
  const [photosBySlot, setPhotosBySlot] = useState<Record<string, string>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Stage 1 AI Pre-Screening State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<Stage1PreScreenResult | null>(null);
  const [aiError, setAiError] = useState('');

  // Listing Details State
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
  const [description, setDescription] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [sealConfirmed, setSealConfirmed] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const slots = CATEGORY_PHOTO_PROMPTS[selectedCategory];

  const availabilityPreviewLabel = useMemo(() => {
    const parts: string[] = [];
    if (availableForSwap && selectedCategory !== 'Consumables') parts.push('Swap');
    if (availableForRent) parts.push('Rent');
    if (availableForBuy) parts.push('Buy');
    if (parts.length === 0) return 'Select at least one option';
    if (parts.length === 3) return 'Available for Swap, Rent & Buy';
    return `Available for ${parts.join(' & ')}`;
  }, [availableForSwap, availableForRent, availableForBuy, selectedCategory]);

  const uploadedPhotoList = useMemo(() => {
    return slots
      .map((cfg) => ({
        slot: cfg.slot,
        label: cfg.label,
        dataUrl: photosBySlot[cfg.slot] || '',
      }))
      .filter((p) => Boolean(p.dataUrl));
  }, [slots, photosBySlot]);

  const missingRequiredSlots = useMemo(() => {
    return slots.filter((cfg) => cfg.required && !photosBySlot[cfg.slot]);
  }, [slots, photosBySlot]);

  const handleCategorySwitch = (nextCat: VerificationCategory) => {
    setSelectedCategory(nextCat);
    setPhotosBySlot({});
    setAiResult(null);
    setAiError('');
    setSubmitError('');
    if (nextCat === 'Consumables') {
      setCondition('Brand New / Factory Sealed');
      setSealConfirmed(true);
      setAvailableForSwap(false);
      setAvailableForRent(false);
      setAvailableForBuy(true);
    } else if (condition === 'Brand New / Factory Sealed') {
      setCondition('Likely New');
      setAvailableForSwap(true);
      setAvailableForRent(true);
      setAvailableForBuy(true);
    }
  };

  const handleSlotFilePick = async (
    slotKey: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setAiError('');
      setSubmitError('');
      const dataUrl = await readFileAsDataUrl(file);
      setPhotosBySlot((prev) => ({ ...prev, [slotKey]: dataUrl }));
      // Reset previous AI result so seller re-runs scan after replacing/adding angles
      setAiResult(null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Invalid photo selected.');
    }
    e.target.value = '';
  };

  const handleRemoveSlotPhoto = (slotKey: string) => {
    setPhotosBySlot((prev) => {
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });
    setAiResult(null);
  };

  const handleRunAiPreScreen = async () => {
    setAiError('');
    setSubmitError('');

    if (uploadedPhotoList.length === 0) {
      setAiError('Upload at least one clear product photo to start Stage 1 AI Pre-Screening.');
      return;
    }

    setAiLoading(true);
    try {
      const res = await runAiPreScreen({
        selectedCategory,
        photos: uploadedPhotoList,
        title: title.trim() || undefined,
        brand: brand.trim() || undefined,
        mrp: Number(mrp) > 0 ? Number(mrp) : undefined,
      });

      const result = res.result;
      setAiResult(result);

      // Auto-populate extracted ECD & catalog metadata
      if (result.detectedBrand && !brand.trim()) setBrand(result.detectedBrand);
      if (result.detectedTitle && !title.trim()) setTitle(result.detectedTitle);
      if (result.ecdAgeBracket) setEcdAgeBracket(result.ecdAgeBracket);
      if (result.fairResaleMrp >= 500) {
        const roundedMrp = roundToNearest500(result.fairResaleMrp);
        setMrp(String(roundedMrp));
        setBuyPrice(String(Math.max(100, Math.round((roundedMrp * 0.55) / 50) * 50)));
      }
      if (result.fairMonthlyRent >= 50) {
        setRentPrice(String(Math.round(result.fairMonthlyRent)));
      }
      if (result.conditionGrade) {
        setCondition(mapAiGradeToCondition(result.conditionGrade, result.detectedCategory));
      }
      if (result.expiryDate) setExpiryDate(result.expiryDate);
      if (result.batchNumber) setBatchNumber(result.batchNumber);
      if (result.detectedCategory === 'Consumables') {
        setSealConfirmed(result.sealIntact);
      }
      if (!description.trim() && result.summary) {
        setDescription(result.summary);
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'AI Pre-Screening could not analyze these photos. Please check your connection and try again.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const isConsumableBlockedByAi =
    selectedCategory === 'Consumables' && aiResult?.status === 'REJECTED';

  const isMissingAnglesBlocked =
    aiResult?.status === 'NEEDS_MORE_PHOTOS' && (aiResult.missingAngles?.length || 0) > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (uploadedPhotoList.length === 0) {
      setSubmitError('Please upload your guided product photos first.');
      return;
    }

    if (missingRequiredSlots.length > 0) {
      setSubmitError(
        `Please upload the required angle(s): ${missingRequiredSlots.map((s) => s.label).join(', ')}.`
      );
      return;
    }

    if (!aiResult) {
      setSubmitError('Run Stage 1 AI Pre-Screening before publishing your listing.');
      return;
    }

    if (aiResult.status === 'REJECTED') {
      setSubmitError(
        aiResult.rejectionReasons[0] ||
          'This item did not pass Vernunt Stage 1 safety pre-screening and cannot be published.'
      );
      return;
    }

    if (aiResult.status === 'NEEDS_MORE_PHOTOS') {
      setSubmitError(
        'Please upload the missing angles requested by AI Pre-Screening and re-run the scan.'
      );
      return;
    }

    const parsedMrp = Math.round(Number(mrp));
    if (!Number.isFinite(parsedMrp) || parsedMrp < 500 || parsedMrp % 500 !== 0) {
      setSubmitError('Please enter MRP in multiples of ₹500 (e.g. ₹500, ₹1000, ₹1500, ₹2000).');
      return;
    }

    const effectiveSwap = selectedCategory === 'Consumables' ? false : availableForSwap;
    if (!effectiveSwap && !availableForRent && !availableForBuy) {
      setSubmitError('Please check at least one option: Swap, Rent, or Sell (Buy Pre-Owned).');
      return;
    }

    const parsedRent = Math.round(Number(rentPrice));
    if (availableForRent && (!Number.isFinite(parsedRent) || parsedRent < 50)) {
      setSubmitError('Please enter a valid Rent amount (minimum ₹50).');
      return;
    }

    const parsedBuy = Math.round(Number(buyPrice));
    if (availableForBuy && (!Number.isFinite(parsedBuy) || parsedBuy < 50)) {
      setSubmitError('Please enter a valid Pre-Owned Selling Price (minimum ₹50).');
      return;
    }

    if (selectedCategory === 'Consumables') {
      if (!sealConfirmed) {
        setSubmitError('Consumables follow a strict Brand New / Factory Sealed only policy.');
        return;
      }
      if (!expiryDate.trim()) {
        setSubmitError('Verified Expiry Date is mandatory for Consumables.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const [mainPhoto, ...restPhotos] = uploadedPhotoList;
      const finalCategory: SwapRentCategory = selectedCategory;
      const cleanBrand = brand.trim() || aiResult.detectedBrand || 'Verified Brand';

      const res = await createSwapRentListing({
        title: title.trim() || aiResult.detectedTitle,
        category: finalCategory,
        ageGroup: ecdAgeBracket,
        gender,
        condition:
          selectedCategory === 'Consumables' ? 'Brand New / Factory Sealed' : condition,
        brand: cleanBrand,
        brandOrAuthor: cleanBrand,
        description: description.trim() || aiResult.summary,
        imageDataUrl: mainPhoto.dataUrl,
        additionalImageDataUrls: restPhotos.map((p) => p.dataUrl),
        mrp: parsedMrp,
        availableForSwap: effectiveSwap,
        availableForRent,
        availableForBuy,
        rentPrice: availableForRent ? parsedRent : 0,
        rentPeriod,
        buyPrice: availableForBuy ? parsedBuy : 0,
        ownerId,
        ownerName,
        ownerEmail,
        ownerPhone,
        aiPreScreen: aiResult,
        expiryDate: selectedCategory === 'Consumables' ? expiryDate.trim() : undefined,
        batchNumber: selectedCategory === 'Consumables' ? batchNumber.trim() : undefined,
        sealIntact: selectedCategory === 'Consumables' ? sealConfirmed : undefined,
      });

      onCreated(res.message, res.listing);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not publish listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 bg-white/95 backdrop-blur-sm px-5 sm:px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-3 z-20">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                List for Free · 0% Seller Fee
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                <Sparkles className="w-3 h-3" />
                Stage 1 · AI Pre-Screening
              </span>
            </div>
            <h2 className="mt-1 text-lg font-extrabold text-stone-900">
              List Kids Product for Free (0% Seller Charges)
            </h2>
            <p className="text-xs text-stone-500">
              List for free and keep 100% of your rent or sale price. Guided camera prompts + automated AI grading before going live.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
            aria-label="Close seller listing wizard"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          {/* STEP 1: CATEGORY SELECTION */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                1. Choose Product Category *
              </label>
              <span className="text-[11px] text-stone-500">
                Tailors camera prompts &amp; safety rules
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'Toys' as VerificationCategory,
                    title: 'Toys',
                    sub: 'Cracks, missing parts & choking scan',
                    icon: Blocks,
                  },
                  {
                    id: 'Books' as VerificationCategory,
                    title: 'Books',
                    sub: 'Cover, spine & interior pages check',
                    icon: BookOpen,
                  },
                  {
                    id: 'Consumables' as VerificationCategory,
                    title: 'Consumables',
                    sub: 'Sealed-only & 6m+ Expiry OCR',
                    icon: PackageCheck,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = selectedCategory === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleCategorySwitch(item.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-stone-900 bg-stone-900 text-white shadow-xs'
                        : 'border-stone-200 bg-white hover:border-stone-400 text-stone-800'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mb-1.5 ${
                        active ? 'text-[#6EE200]' : 'text-indigo-600'
                      }`}
                    />
                    <p className="text-xs font-extrabold">{item.title}</p>
                    <p
                      className={`text-[10px] mt-0.5 leading-snug ${
                        active ? 'text-stone-300' : 'text-stone-500'
                      }`}
                    >
                      {item.sub}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedCategory === 'Consumables' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Strict Sealed-Only &amp; Shelf-Life Policy:</strong>{' '}
                  Only <strong>Brand New / Factory Sealed</strong> diapers, skincare, feeding, or health consumables with at least <strong>6 months remaining shelf life</strong> are permitted. Opened packs or short-expiry labels are automatically rejected.
                </div>
              </div>
            )}
          </div>

          {/* STEP 2: GUIDED CAMERA / PHOTO PROMPTS */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                2. Guided Camera Prompts ({uploadedPhotoList.length}/{slots.length} uploaded)
              </label>
              <span className="text-[11px] text-stone-500">JPG / PNG / WebP · Max 2 MB each</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {slots.map((cfg) => {
                const uploaded = photosBySlot[cfg.slot];
                const isHighlightedOcr = Boolean(cfg.isExpiryOcrFrame);

                return (
                  <div key={`${selectedCategory}-${cfg.slot}`}>
                    <input
                      ref={(el) => {
                        fileInputRefs.current[cfg.slot] = el;
                      }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={(e) => handleSlotFilePick(cfg.slot, e)}
                      className="hidden"
                    />

                    {uploaded ? (
                      <div
                        className={`relative rounded-xl overflow-hidden border-2 aspect-[4/3] bg-stone-100 ${
                          isHighlightedOcr ? 'border-indigo-500' : 'border-emerald-500'
                        }`}
                      >
                        <img
                          src={uploaded}
                          alt={cfg.label}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-stone-950/80 text-white text-[10px] font-bold inline-flex items-center gap-1">
                          {isHighlightedOcr ? (
                            <ScanLine className="w-3 h-3 text-sky-300" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          )}
                          {cfg.label}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlotPhoto(cfg.slot)}
                          className="absolute top-2 right-2 p-1 rounded-full bg-stone-950/80 hover:bg-stone-950 text-white cursor-pointer"
                          aria-label={`Remove ${cfg.label}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRefs.current[cfg.slot]?.click()}
                          className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-white/95 text-[10px] font-bold text-stone-900 shadow-xs cursor-pointer"
                        >
                          Retake
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRefs.current[cfg.slot]?.click()}
                        className={`w-full aspect-[4/3] rounded-xl border-2 border-dashed p-3 flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${
                          isHighlightedOcr
                            ? 'border-indigo-400 bg-indigo-50/70 hover:bg-indigo-50 text-indigo-950'
                            : cfg.required
                            ? 'border-stone-300 bg-stone-50 hover:border-stone-500 text-stone-800'
                            : 'border-stone-200 bg-white hover:border-stone-400 text-stone-600'
                        }`}
                      >
                        {isHighlightedOcr ? (
                          <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center mb-2 shadow-xs">
                            <ScanLine className="w-5 h-5" />
                          </div>
                        ) : (
                          <Camera className="w-5 h-5 text-stone-400 mb-1.5" />
                        )}
                        <span className="text-xs font-extrabold leading-tight">
                          {cfg.label}
                          {cfg.required && <span className="text-rose-600 ml-0.5">*</span>}
                        </span>
                        <span className="text-[10px] text-stone-500 mt-1 leading-snug line-clamp-2">
                          {cfg.prompt}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Run Stage 1 AI Scan CTA */}
            <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200">
              <div className="text-xs text-stone-600">
                <p className="font-bold text-stone-900">
                  Run Automated AI Safety, Grading &amp; OCR Check
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Auto-extracts brand, ECD age bracket, condition grade, fair price{selectedCategory === 'Consumables' ? ', seal status & Expiry OCR' : ''}.
                </p>
              </div>
              <button
                type="button"
                disabled={aiLoading || uploadedPhotoList.length === 0}
                onClick={handleRunAiPreScreen}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Scanning Photos...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {aiResult ? 'Re-Run AI Scan' : 'Run AI Pre-Screening'}
                  </>
                )}
              </button>
            </div>

            {aiError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            {/* AI Pre-Screening Result Card */}
            {aiResult && (
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  aiResult.status === 'APPROVED'
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : aiResult.status === 'NEEDS_MORE_PHOTOS'
                    ? 'bg-amber-50/80 border-amber-200'
                    : 'bg-rose-50/90 border-rose-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {aiResult.status === 'APPROVED' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    ) : aiResult.status === 'NEEDS_MORE_PHOTOS' ? (
                      <Camera className="w-5 h-5 text-amber-700" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-700" />
                    )}
                    <div>
                      <p className="text-xs font-extrabold text-stone-900">
                        {aiResult.status === 'APPROVED'
                          ? 'AI Pre-Screened · Ready to Publish'
                          : aiResult.status === 'NEEDS_MORE_PHOTOS'
                          ? 'Additional Photo Angles Needed'
                          : 'Listing Rejected by Safety Policy'}
                      </p>
                      <p className="text-[11px] text-stone-600">{aiResult.summary}</p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-extrabold ${
                      aiResult.status === 'APPROVED'
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                        : aiResult.status === 'NEEDS_MORE_PHOTOS'
                        ? 'bg-amber-100 border-amber-300 text-amber-900'
                        : 'bg-rose-100 border-rose-300 text-rose-900'
                    }`}
                  >
                    {aiResult.aiTag}
                  </span>
                </div>

                {/* Extracted AI Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-white border border-stone-200/80">
                    <p className="text-[10px] font-bold uppercase text-stone-400">AI Condition Grade</p>
                    <p className="font-extrabold text-stone-900 mt-0.5">{aiResult.conditionGrade}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-stone-200/80">
                    <p className="text-[10px] font-bold uppercase text-stone-400">ECD Age Bracket</p>
                    <p className="font-extrabold text-indigo-700 mt-0.5">{aiResult.ecdAgeBracket}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-stone-200/80">
                    <p className="text-[10px] font-bold uppercase text-stone-400">Suggested MRP</p>
                    <p className="font-extrabold text-stone-900 mt-0.5 tabular-nums">
                      {formatInr(roundToNearest500(aiResult.fairResaleMrp))}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-stone-200/80">
                    <p className="text-[10px] font-bold uppercase text-stone-400">Suggested Rent</p>
                    <p className="font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                      {formatInr(aiResult.fairMonthlyRent)}/mo
                    </p>
                  </div>
                </div>

                {/* Consumables OCR Output */}
                {aiResult.detectedCategory === 'Consumables' && (
                  <div className="p-2.5 rounded-lg bg-white border border-stone-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-stone-800">
                      <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
                      OCR Expiry: {aiResult.expiryDate || 'Not clearly legible'}
                    </span>
                    <span>
                      Batch: <strong className="text-stone-900">{aiResult.batchNumber || '—'}</strong>
                    </span>
                    {typeof aiResult.shelfLifeMonthsRemaining === 'number' && (
                      <span
                        className={`font-bold ${
                          aiResult.shelfLifeMonthsRemaining >= 6
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {aiResult.shelfLifeMonthsRemaining} months left
                      </span>
                    )}
                    <span
                      className={`font-bold ${
                        aiResult.sealIntact ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      Seal: {aiResult.sealIntact ? 'Factory Sealed' : 'Opened / Broken'}
                    </span>
                  </div>
                )}

                {/* Choking Hazard Note for Toys */}
                {aiResult.chokingHazardFlag && (
                  <div className="p-2.5 rounded-lg bg-amber-100/80 border border-amber-300 text-xs text-amber-950 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Choking-Hazard Advisory:</strong>{' '}
                      {aiResult.chokingHazardNote ||
                        'Contains small parts. Recommended with supervision and displayed to buyers.'}
                    </span>
                  </div>
                )}

                {/* Missing Angles Prompts */}
                {aiResult.missingAngles.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                      Please Re-Upload These Missing Shots:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-xs text-amber-950">
                      {aiResult.missingAngles.map((angle, idx) => (
                        <li key={`missing-${idx}`}>{angle}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Rejection Reasons */}
                {aiResult.rejectionReasons.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-900">
                      Policy Rejection Reasons:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-xs text-rose-900 font-medium">
                      {aiResult.rejectionReasons.map((reason, idx) => (
                        <li key={`reject-${idx}`}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Detected Defects */}
                {aiResult.defectsDetected.length > 0 && (
                  <div className="text-[11px] text-stone-700">
                    <strong className="font-bold">AI Observations:</strong>{' '}
                    {aiResult.defectsDetected.join(' · ')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP 3: LISTING DETAILS & PRICING */}
          <div className="space-y-4 pt-2 border-t border-stone-200">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-stone-700">
              3. Confirm Product Details &amp; Fair Pricing
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Brand Name *</label>
                <input
                  type="text"
                  required
                  list="vernunt-wizard-brands"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., Shumee, R for Rabbit, Little Blossom"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                />
                <datalist id="vernunt-wizard-brands">
                  {POPULAR_BRANDS.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  ECD Age Bracket *
                </label>
                <select
                  value={ecdAgeBracket}
                  onChange={(e) => setEcdAgeBracket(e.target.value as EcdAgeBracket)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-900"
                >
                  {ECD_BRACKETS.map((b) => (
                    <option key={b} value={b}>
                      ECD {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Product Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Wooden Rainbow Montessori Stacking Rings"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Condition *</label>
                {selectedCategory === 'Consumables' ? (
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

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Gender *</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as SwapRentGender)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-900"
                >
                  <option value="Unisex">Unisex</option>
                  <option value="Boys">Boys</option>
                  <option value="Girls">Girls</option>
                </select>
              </div>
            </div>

            {/* Consumables OCR Expiry & Batch Confirmation */}
            {selectedCategory === 'Consumables' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200">
                <div>
                  <label className="block text-xs font-bold text-indigo-950 mb-1">
                    OCR Verified Expiry Date * (YYYY-MM-DD)
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-sm font-semibold text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-950 mb-1">
                    OCR Batch Number
                  </label>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="e.g., LB-2604-IND"
                    className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-sm font-semibold text-stone-900"
                  />
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sealConfirmed}
                    onChange={(e) => setSealConfirmed(e.target.checked)}
                    className="rounded border-indigo-300"
                  />
                  I confirm this consumable has an unbroken factory shrink-wrap / tamper-evident seal.
                </label>
              </div>
            )}

            {/* MRP & Listing Mode */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Original Retail MRP (multiples of ₹500) *
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={500}
                    step={500}
                    required
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="w-36 px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-bold text-stone-900 tabular-nums focus:outline-none focus:border-stone-900"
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

              {/* Free Seller Listing Assurance Banner */}
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-950">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    <strong>List for Free · 0% Seller Charges:</strong> Keep <strong>100%</strong> of your listed rent or selling price with zero listing or commission fees.
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-extrabold shrink-0">
                  ₹0 FEE
                </span>
              </div>

              {/* Multi-Select Listing Options: Swap, Rent, and/or Sell (Buy Pre-Owned) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-stone-700">
                    How would you like to list this item? (Check all that apply) *
                  </label>
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold ${
                      availableForSwap || availableForRent || availableForBuy
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {availabilityPreviewLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* Checkbox 1: Swap */}
                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 transition-all ${
                      selectedCategory === 'Consumables'
                        ? 'border-stone-200 bg-stone-100 opacity-55 cursor-not-allowed'
                        : availableForSwap
                        ? 'border-stone-900 bg-stone-900 text-white cursor-pointer'
                        : 'border-stone-200 bg-white text-stone-800 hover:border-stone-400 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={selectedCategory === 'Consumables'}
                      checked={selectedCategory === 'Consumables' ? false : availableForSwap}
                      onChange={(e) => setAvailableForSwap(e.target.checked)}
                      className="mt-0.5 rounded border-stone-300 accent-[#6EE200]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold">Swap</p>
                      <p
                        className={`text-[10px] mt-0.5 leading-snug ${
                          availableForSwap && selectedCategory !== 'Consumables'
                            ? 'text-stone-300'
                            : 'text-stone-500'
                        }`}
                      >
                        Exchange with ₹{Number(mrp) || 0}–₹{(Number(mrp) || 0) + 500} items
                      </p>
                    </div>
                  </label>

                  {/* Checkbox 2: Rent */}
                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                      availableForRent
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-white text-stone-800 hover:border-stone-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={availableForRent}
                      onChange={(e) => setAvailableForRent(e.target.checked)}
                      className="mt-0.5 rounded border-stone-300 accent-[#6EE200]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold">Rent</p>
                      <p
                        className={`text-[10px] mt-0.5 leading-snug ${
                          availableForRent ? 'text-stone-300' : 'text-stone-500'
                        }`}
                      >
                        Earn recurring rental income
                      </p>
                    </div>
                  </label>

                  {/* Checkbox 3: Sell (Buy Pre-Owned) */}
                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                      availableForBuy
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-stone-200 bg-white text-stone-800 hover:border-stone-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={availableForBuy}
                      onChange={(e) => setAvailableForBuy(e.target.checked)}
                      className="mt-0.5 rounded border-stone-300 accent-white"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold">Sell (Buy Pre-Owned)</p>
                      <p
                        className={`text-[10px] mt-0.5 leading-snug ${
                          availableForBuy ? 'text-emerald-100' : 'text-stone-500'
                        }`}
                      >
                        Let parents buy outright
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Rent Pricing Fields (when Rent is checked) */}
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
                      placeholder="e.g., 350"
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm font-bold text-stone-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Rental Period *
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

              {/* Pre-Owned Selling Price Field (when Sell / Buy is checked) */}
              {availableForBuy && (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-emerald-950">
                      Selling Price — Buy Pre-Owned (₹) *
                    </label>
                    {Number(mrp) > 0 && Number(buyPrice) > 0 && Number(buyPrice) < Number(mrp) && (
                      <span className="text-[11px] font-bold text-emerald-800 tabular-nums">
                        Buyer saves {Math.round(((Number(mrp) - Number(buyPrice)) / Number(mrp)) * 100)}% off MRP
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
                      placeholder="e.g., 850"
                      className="w-40 px-3 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-extrabold text-stone-900 tabular-nums focus:outline-none focus:border-emerald-700"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[0.4, 0.55, 0.7].map((pct) => {
                        const suggested = Math.max(100, Math.round(((Number(mrp) || 1500) * pct) / 50) * 50);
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
                  <p className="text-[11px] text-emerald-800">
                    Protected by Vernunt Escrow &amp; Stage 2 Physical QA. Payout unlocks automatically upon delivery.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Item Description &amp; Completeness Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share piece count, edition details, or seal/packaging notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                />
              </div>
            </div>
          </div>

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
              <strong>₹0 Listing Fee · 0% Seller Commission</strong> — you keep 100% of your payout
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
                disabled={
                  submitting ||
                  !aiResult ||
                  isConsumableBlockedByAi ||
                  isMissingAnglesBlocked
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-extrabold disabled:opacity-45 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {submitting ? 'Submitting...' : 'Publish AI Pre-Screened Listing'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SellerVerificationWizard;
