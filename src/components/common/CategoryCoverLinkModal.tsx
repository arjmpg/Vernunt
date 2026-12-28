import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  RotateCcw,
  Search,
  Unlink,
  X,
} from 'lucide-react';
import type { CategoryCoverConfig, CategoryCoverScope } from '../../utils/categoryCoverApi.ts';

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
  currentConfig?: CategoryCoverConfig | null;
  products: LinkableCoverProduct[];
  onSave: (payload: {
    linkedProductId?: string;
    linkedProductName?: string;
    linkedProductImage?: string;
    linkedProductPrice?: number;
    customBannerImage?: string;
    customTitle?: string;
    customDescription?: string;
    customCtaLabel?: string;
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
  const [customTitle, setCustomTitle] = useState<string>(
    currentConfig?.customTitle || ''
  );
  const [customDescription, setCustomDescription] = useState<string>(
    currentConfig?.customDescription || ''
  );
  const [customCtaLabel, setCustomCtaLabel] = useState<string>(
    currentConfig?.customCtaLabel || ''
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const previewBannerUrl =
    customBannerImage.trim() || selectedProduct?.image || defaultBannerImage;
  const previewTitle = customTitle.trim() || defaultTitle;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await onSave({
        linkedProductId: selectedProduct?.id || undefined,
        linkedProductName: selectedProduct?.name || undefined,
        linkedProductImage: selectedProduct?.image || undefined,
        linkedProductPrice: selectedProduct?.priceValue,
        customBannerImage: customBannerImage.trim() || undefined,
        customTitle: customTitle.trim() || undefined,
        customDescription: customDescription.trim() || undefined,
        customCtaLabel: customCtaLabel.trim() || undefined,
      });
      if (!result.success) {
        setError(result.error || 'Could not save link.');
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
        setError(result.error || 'Could not reset cover.');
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
              {scope === 'shop' ? 'Shop Category Cover' : 'Swap & Rent Category Cover'} · Admin
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              Link Product to &ldquo;{categoryName}&rdquo;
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

          {/* Live Preview */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 relative h-32 bg-slate-100">
            <img
              src={previewBannerUrl}
              alt={previewTitle}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-900/70 via-slate-900/35 to-transparent p-4 flex flex-col justify-between">
              <span className="text-[10.5px] font-semibold text-white/90 flex items-center gap-1.5">
                {selectedProduct ? (
                  <>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    Opens: {selectedProduct.name}
                  </>
                ) : (
                  'No product linked yet (banner scrolls to category items)'
                )}
              </span>
              <div>
                <p className="text-white font-extrabold text-base leading-tight line-clamp-1">
                  {previewTitle}
                </p>
                <p className="text-white/85 text-xs line-clamp-1 mt-0.5">
                  {customDescription.trim() || defaultDescription}
                </p>
              </div>
            </div>
          </div>

          {/* Currently Linked Indicator */}
          {selectedProduct && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div className="flex items-center gap-3 min-w-0">
                {selectedProduct.image ? (
                  <img
                    src={selectedProduct.image}
                    alt={selectedProduct.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover border border-emerald-200 shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-white border border-emerald-200 flex items-center justify-center shrink-0">
                    <Link2 className="w-4 h-4 text-emerald-700" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold text-emerald-700">Linked Product</p>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {selectedProduct.name}
                  </p>
                  {selectedProduct.priceLabel && (
                    <p className="text-[11px] font-semibold text-slate-600">
                      {selectedProduct.priceLabel}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProductId('')}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-xs font-bold text-slate-700 hover:text-rose-700 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                Unlink
              </button>
            </div>
          )}

          {/* Product Picker */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-800">
              Select a product to open when users click the cover image
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name or category..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
              />
            </div>

            <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100 bg-white">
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
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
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
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Optional Cover Image & Text Overrides */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700">
                  Custom cover image URL (optional)
                </label>
                {selectedProduct?.image && (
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
                placeholder="https://... or /assets/products/..."
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Banner heading (optional)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={defaultTitle}
                maxLength={100}
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Button label (optional)
              </label>
              <input
                type="text"
                value={customCtaLabel}
                onChange={(e) => setCustomCtaLabel(e.target.value)}
                placeholder={selectedProduct ? 'View product' : defaultCtaLabel}
                maxLength={40}
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Banner subtitle (optional)
              </label>
              <input
                type="text"
                value={customDescription}
                onChange={(e) => setCustomDescription(e.target.value)}
                placeholder={defaultDescription}
                maxLength={220}
                className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-900 rounded-xl outline-hidden"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            {currentConfig ? (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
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
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Cover Link'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
