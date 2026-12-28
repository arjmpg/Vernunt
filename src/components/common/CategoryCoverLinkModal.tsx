import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Image as ImageIcon,
  Link2,
  Loader2,
  RotateCcw,
  Search,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import type { CategoryCoverConfig, CategoryCoverScope } from '../../utils/categoryCoverApi.ts';
import { uploadAndCompressProductImage } from '../../utils/imageOptimizer.ts';

export interface LinkableCoverProduct {
  id: string;
  name: string;
  categoryLabel: string;
  image?: string;
  priceLabel?: string;
  priceValue?: number;
}

interface CategoryCoverLinkModalProps {
  scope: CategoryCoverScope;
  categoryId: string;
  categoryName: string;
  defaultBannerImage: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultCtaLabel: string;
  /** Optional visual tokens so the preview matches the exact live banner */
  themeBg?: string;
  themeAccent?: string;
  ctaBg?: string;
  ctaText?: string;
  bannerPosition?: string;
  isStudioSplitBanner?: boolean;
  currentConfig?: CategoryCoverConfig | null;
  products: LinkableCoverProduct[];
  onSave: (payload: {
    linkedProductId?: string;
    linkedProductName?: string;
    linkedProductImage?: string;
    linkedProductPrice?: number;
    customBannerImage?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onReset: () => Promise<{ success: boolean; error?: string }>;
  onClose: () => void;
}

export const CategoryCoverLinkModal: React.FC<CategoryCoverLinkModalProps> = ({
  scope,
  categoryName,
  defaultBannerImage,
  defaultTitle,
  defaultDescription,
  defaultCtaLabel,
  themeBg = '#f1f5f9',
  themeAccent = '#0f172a',
  ctaBg = '#0f172a',
  ctaText = '#ffffff',
  bannerPosition = 'object-right sm:object-center',
  isStudioSplitBanner = false,
  currentConfig,
  products,
  onSave,
  onReset,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    currentConfig?.linkedProductId || ''
  );
  const [customBannerImage, setCustomBannerImage] = useState<string>(
    currentConfig?.customBannerImage || ''
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products.slice(0, 60);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.categoryLabel.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [products, search]);

  const previewBannerUrl = customBannerImage.trim() || defaultBannerImage;
  const scopeLabel =
    scope === 'home'
      ? 'Home Category Cover'
      : scope === 'shop'
      ? 'Shop Category Cover'
      : scope === 'swap_rent'
      ? 'Swap & Rent Category Cover'
      : 'Events Category Cover';
  const supportsProductLinking = scope === 'shop' || scope === 'swap_rent';

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPG, PNG, or WebP image file.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const { url } = await uploadAndCompressProductImage(file);
      setCustomBannerImage(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload cover image.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await onSave({
        linkedProductId: supportsProductLinking ? selectedProduct?.id || undefined : undefined,
        linkedProductName: supportsProductLinking ? selectedProduct?.name || undefined : undefined,
        linkedProductImage: supportsProductLinking ? selectedProduct?.image || undefined : undefined,
        linkedProductPrice: supportsProductLinking ? selectedProduct?.priceValue : undefined,
        customBannerImage: customBannerImage.trim() || undefined,
      });
      if (!result.success) {
        setError(result.error || 'Could not save cover image.');
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    setSaving(true);
    try {
      const result = await onReset();
      if (!result.success) {
        setError(result.error || 'Could not reset cover image.');
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500">
              {scopeLabel} · Admin Only
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              Change Cover Image — &ldquo;{categoryName}&rdquo;
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="overflow-y-auto flex-1 p-5 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {/* Exact-Match Live Banner Preview (ONLY image changes; layout/colors/text stay identical) */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-600">
              Live Preview (exact same layout, colors &amp; text — only the image changes)
            </p>
            <div
              className="relative w-full h-[156px] sm:h-[176px] rounded-[22px] overflow-hidden shadow-[0_8px_24px_rgba(15,23,42,0.08)] border border-slate-200/70"
              style={{ backgroundColor: themeBg }}
            >
              <img
                src={previewBannerUrl}
                alt={defaultTitle}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full object-cover ${bannerPosition}`}
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: isStudioSplitBanner
                    ? `linear-gradient(90deg, ${themeBg} 0%, ${themeBg}f2 42%, ${themeBg}66 64%, transparent 82%)`
                    : `linear-gradient(90deg, ${themeBg} 0%, ${themeBg}f5 44%, ${themeBg}bb 64%, ${themeBg}22 86%, transparent 100%)`,
                }}
              />
              <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-5 max-w-[66%] sm:max-w-[56%]">
                <div className="space-y-1">
                  <h4
                    className="text-base sm:text-xl font-extrabold tracking-tight leading-tight line-clamp-2"
                    style={{ color: themeAccent }}
                  >
                    {defaultTitle}
                  </h4>
                  <p
                    className="text-[11px] sm:text-xs leading-snug opacity-85 line-clamp-2"
                    style={{ color: themeAccent }}
                  >
                    {defaultDescription}
                  </p>
                </div>
                <div>
                  <span
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold shadow-sm whitespace-nowrap"
                    style={{ backgroundColor: ctaBg, color: ctaText }}
                  >
                    <span>{selectedProduct ? 'View product' : defaultCtaLabel}</span>
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Cover Image Upload & URL Controls */}
          <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-slate-700" />
                Upload New Cover Image
              </label>
              {customBannerImage && (
                <button
                  type="button"
                  onClick={() => setCustomBannerImage('')}
                  className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Revert to default image
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileUpload}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 border-2 border-dashed border-slate-300 hover:border-slate-500 text-xs font-bold text-slate-800 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                  <span>Uploading image...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Choose Photo from Device (JPG, PNG, WebP)</span>
                </>
              )}
            </button>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-slate-600">
                  Or paste image URL
                </label>
                {selectedProduct?.image && supportsProductLinking && (
                  <button
                    type="button"
                    onClick={() => setCustomBannerImage(selectedProduct.image || '')}
                    className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                  >
                    Use linked product photo
                  </button>
                )}
              </div>
              <input
                type="text"
                value={customBannerImage}
                onChange={(e) => setCustomBannerImage(e.target.value)}
                placeholder="https://... or /assets/..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
              />
            </div>
          </div>

          {/* Optional Product Linking (Shop & Swap/Rent only) */}
          {supportsProductLinking && products.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-800">
                  Optional: Link a product to open when users tap this cover
                </label>
                {selectedProduct && (
                  <button
                    type="button"
                    onClick={() => setSelectedProductId('')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700 cursor-pointer"
                  >
                    <Unlink className="w-3 h-3" />
                    Unlink
                  </button>
                )}
              </div>

              {selectedProduct && (
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                  <Link2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-bold text-emerald-950 truncate">
                    Linked: {selectedProduct.name}
                  </span>
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by product name or category..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
                />
              </div>

              <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100 bg-white">
                {filteredProducts.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 text-center">
                    No matching products found.
                  </p>
                ) : (
                  filteredProducts.map((product) => {
                    const active = product.id === selectedProductId;
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => setSelectedProductId(product.id)}
                        className={`w-full flex items-center gap-3 p-2.5 text-left transition cursor-pointer ${
                          active ? 'bg-slate-900/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {product.categoryLabel}
                            {product.priceLabel ? ` · ${product.priceLabel}` : ''}
                          </p>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-300 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            {currentConfig ? (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving || uploading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to default
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Cover Image'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
