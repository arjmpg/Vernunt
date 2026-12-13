import React, { useState } from 'react';
import { Share2, Copy, Check, MessageCircle, Send, X } from 'lucide-react';

export interface ProductShareControlProps {
  title: string;
  priceLabel: string;
  vendorOrBrand?: string;
  shareUrl: string;
  onFeedback?: (message: string) => void;
  className?: string;
}

export const ProductShareControl: React.FC<ProductShareControlProps> = ({
  title,
  priceLabel,
  vendorOrBrand,
  shareUrl,
  onFeedback,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const summaryText = [
    title,
    vendorOrBrand ? `By ${vendorOrBrand}` : '',
    priceLabel ? `Price: ${priceLabel}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${summaryText}\n${shareUrl}`)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(summaryText)}&url=${encodeURIComponent(shareUrl)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(summaryText)}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        onFeedback?.('Product link copied!');
        window.setTimeout(() => setCopied(false), 2500);
        return;
      }
    } catch {
      // fallback below
    }
    onFeedback?.(`Share link: ${shareUrl}`);
  };

  const handleNativeShare = async () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title,
          text: summaryText,
          url: shareUrl,
        });
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
    await handleCopyLink();
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className={`space-y-2 ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full py-2 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-slate-700 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
      >
        <Share2 className="w-3.5 h-3.5 text-slate-600" />
        <span>Share Product</span>
      </button>

      {isOpen && (
        <div className="p-3 rounded-xl border border-slate-200 bg-white shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Share Link
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Close share options"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full bg-transparent text-[11px] text-slate-700 font-medium outline-none truncate"
              aria-label="Product share link"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer transition"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <span>Facebook</span>
            </a>

            <a
              href={xHref}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <span>X</span>
            </a>

            {canNativeShare ? (
              <button
                type="button"
                onClick={handleNativeShare}
                className="py-1.5 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>More</span>
              </button>
            ) : (
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-1.5 px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Send className="w-3 h-3" />
                <span>Telegram</span>
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
