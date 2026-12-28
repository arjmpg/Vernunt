import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Link2 } from 'lucide-react';

export interface SoftCategoryItem {
  id: string;
  label: string;
  /** Exact full name used for accessibility titles and hero banner heading */
  fullName: string;
  description: string;
  kicker?: string;
  count?: number;
  icon: React.ReactNode;
  /** Soft pastel background wash for the unified header + category strip */
  themeBg: string;
  /** Subtle deeper border/divider tint matching themeBg */
  themeBorder: string;
  /** Accessible dark foreground ink & active ring color */
  themeAccent: string;
  /** Soft pill CTA button background inside hero banner */
  ctaBg: string;
  /** Soft pill CTA text color */
  ctaText: string;
  /** Cover banner image URL (local ES-imported or public path) */
  bannerImage: string;
  /** Optional object-position tweak for right-weighted vs full-bleed photos */
  bannerPosition?: string;
  /** True when the generated studio banner already has clean negative space on the left */
  isStudioSplitBanner?: boolean;
  /** Button label inside the hero banner */
  ctaLabel?: string;
  /** Optional linked product ID (clicking cover banner opens this product directly) */
  linkedProductId?: string;
  /** Optional linked product display name */
  linkedProductName?: string;
}

export interface SoftCategoryNavHeaderProps {
  /** Top row slots inside the soft-tinted header (e.g., search input + action buttons) */
  topBar: React.ReactNode;
  /** Optional secondary tab row directly above the category icon strip */
  subTabStrip?: React.ReactNode;
  /** All categories to display in the horizontal scrollable bar */
  categories: SoftCategoryItem[];
  /** Currently active category ID */
  selectedId: string;
  /** Called when a user clicks a category item */
  onSelect: (id: string) => void;
  /** Called when the user clicks the cover image banner or its CTA button */
  onBannerCtaClick?: (item: SoftCategoryItem) => void;
  /** Whether to show the hero cover banner directly beneath the category strip */
  showBanner?: boolean;
  /** Shows a discreet admin-only button on the cover banner to link/edit a product */
  isAdmin?: boolean;
  /** Called when admin clicks the Link/Edit product button on the cover banner */
  onAdminEditBanner?: (item: SoftCategoryItem) => void;
  /** Optional class name for sticky/static positioning wrapper */
  className?: string;
  /** If true, keeps the header top bar + category strip sticky while scrolling */
  stickyTop?: boolean;
}

/**
 * FirstClub-inspired soft-tinted category navigation header with smooth
 * per-category background washes, crisp circular active ring indicator,
 * horizontal scrollable icon strip (~5 visible on mobile), and a clickable
 * editorial hero cover image banner directly beneath.
 */
export const SoftCategoryNavHeader: React.FC<SoftCategoryNavHeaderProps> = ({
  topBar,
  subTabStrip,
  categories,
  selectedId,
  onSelect,
  onBannerCtaClick,
  showBanner = true,
  isAdmin = false,
  onAdminEditBanner,
  className = '',
  stickyTop = false,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeItem =
    categories.find((c) => c.id === selectedId) || categories[0];

  // Gently center the selected category in the horizontal bar on mobile
  useEffect(() => {
    const btn = itemRefs.current[selectedId];
    const container = scrollContainerRef.current;
    if (!btn || !container) return;
    const btnLeft = btn.offsetLeft;
    const btnWidth = btn.offsetWidth;
    const containerWidth = container.clientWidth;
    if (container.scrollWidth > containerWidth) {
      const targetLeft = btnLeft - containerWidth / 2 + btnWidth / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [selectedId]);

  if (!activeItem) return null;

  const isImageBroken = Boolean(failedImages[activeItem.bannerImage]);

  const handleImageError = (url: string) => {
    setFailedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  return (
    <div className={`w-full ${className}`}>
      {/* Soft-Tinted Top Header + Category Icon Strip */}
      <div
        className={`w-full transition-colors duration-300 ease-out ${
          stickyTop ? 'sticky top-0 z-30' : ''
        }`}
        style={{
          backgroundColor: activeItem.themeBg,
          borderBottom: `1px solid ${activeItem.themeBorder}`,
        }}
      >
        {/* Top Row (Search / Actions) */}
        <div className="w-full px-3 sm:px-5 lg:px-6 pt-3 pb-2.5">
          {topBar}
        </div>

        {/* Optional Sub-tab strip (e.g. Browse / My Listings / My Requests) */}
        {subTabStrip && (
          <div className="w-full px-3 sm:px-5 lg:px-6">
            {subTabStrip}
          </div>
        )}

        {/* Horizontal Scrollable Category Icon Bar (~5 visible on mobile) */}
        <nav
          aria-label="Category navigation"
          ref={scrollContainerRef}
          className="w-full overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory px-2 sm:px-5 lg:px-6 pt-1.5 pb-3"
        >
          <div className="flex items-start gap-1 sm:gap-2.5 md:gap-3 lg:justify-center w-max min-w-full">
            {categories.map((cat) => {
              const isSelected = cat.id === activeItem.id;
              return (
                <button
                  key={cat.id}
                  ref={(el) => {
                    itemRefs.current[cat.id] = el;
                  }}
                  type="button"
                  onClick={() => onSelect(cat.id)}
                  title={cat.fullName}
                  aria-pressed={isSelected}
                  className="snap-center shrink-0 flex flex-col items-center justify-start gap-1.5 w-[74px] sm:w-[86px] md:w-[96px] py-0.5 rounded-2xl transition-transform duration-150 active:scale-95 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  {/* Circular Icon / Thumbnail Slot */}
                  <span
                    className={`relative flex items-center justify-center w-12 h-12 sm:w-[54px] sm:h-[54px] rounded-full transition-all duration-200 ease-out ${
                      isSelected
                        ? 'bg-white shadow-[0_6px_16px_rgba(15,23,42,0.12)] scale-[1.03]'
                        : 'bg-white/40 group-hover:bg-white/75'
                    }`}
                    style={
                      isSelected
                        ? {
                            boxShadow: `0 0 0 2.5px ${cat.themeAccent}, 0 6px 16px rgba(15, 23, 42, 0.12)`,
                            color: cat.themeAccent,
                          }
                        : { color: cat.themeAccent }
                    }
                  >
                    <span
                      className={`transition-opacity duration-200 flex items-center justify-center ${
                        isSelected ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                      }`}
                    >
                      {cat.icon}
                    </span>
                  </span>

                  {/* Category Name Label (exact Vernunt names, neat 1–2 line balance) */}
                  <span
                    className={`text-[11px] sm:text-[11.5px] leading-[1.2] text-center line-clamp-2 w-full px-0.5 transition-colors duration-200 ${
                      isSelected
                        ? 'font-extrabold'
                        : 'font-semibold opacity-75 group-hover:opacity-100'
                    }`}
                    style={{ color: activeItem.themeAccent }}
                  >
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Category Hero Cover Banner seamlessly blended directly underneath */}
      {showBanner && (
        <div
          className="w-full transition-colors duration-300 ease-out px-3 sm:px-5 lg:px-6 pt-3 pb-4"
          style={{
            background: `linear-gradient(180deg, ${activeItem.themeBg} 0%, ${activeItem.themeBg} 68%, rgba(248,250,252,0) 100%)`,
          }}
        >
          <div
            key={activeItem.id}
            role="button"
            tabIndex={0}
            aria-label={
              activeItem.linkedProductName
                ? `Open linked product ${activeItem.linkedProductName}`
                : activeItem.fullName
            }
            onClick={() => onBannerCtaClick?.(activeItem)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onBannerCtaClick?.(activeItem);
              }
            }}
            className="group relative w-full h-[182px] sm:h-[214px] lg:h-[248px] rounded-[22px] sm:rounded-[26px] overflow-hidden shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            style={{ backgroundColor: activeItem.themeBg }}
          >
            {/* Cover Image */}
            {!isImageBroken ? (
              <img
                src={activeItem.bannerImage}
                alt={activeItem.linkedProductName || activeItem.fullName}
                referrerPolicy="no-referrer"
                onError={() => handleImageError(activeItem.bannerImage)}
                className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02] ${
                  activeItem.bannerPosition || 'object-right sm:object-center'
                }`}
              />
            ) : (
              <div
                className="absolute inset-0 flex items-center justify-end pr-8 sm:pr-16 opacity-25"
                style={{ color: activeItem.themeAccent }}
              >
                <span className="scale-[3.5]">{activeItem.icon}</span>
              </div>
            )}

            {/* Soft theme-matched left-to-right gradient scrim for guaranteed legibility */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: activeItem.isStudioSplitBanner
                  ? `linear-gradient(90deg, ${activeItem.themeBg} 0%, ${activeItem.themeBg}f2 42%, ${activeItem.themeBg}66 64%, transparent 82%)`
                  : `linear-gradient(90deg, ${activeItem.themeBg} 0%, ${activeItem.themeBg}f5 44%, ${activeItem.themeBg}bb 64%, ${activeItem.themeBg}22 86%, transparent 100%)`,
              }}
            />

            {/* Admin-only quick button to link a product to this cover image */}
            {isAdmin && onAdminEditBanner && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdminEditBanner(activeItem);
                }}
                className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 hover:bg-slate-950 text-white text-[11px] font-bold shadow-md backdrop-blur-xs transition cursor-pointer"
                title={
                  activeItem.linkedProductName
                    ? `Linked to ${activeItem.linkedProductName}. Click to change.`
                    : 'Link a product to this cover image'
                }
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>{activeItem.linkedProductId ? 'Edit link' : 'Link product'}</span>
              </button>
            )}

            {/* Banner Copy & Pill Action CTA */}
            <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-6 lg:p-8 max-w-[68%] sm:max-w-[54%] lg:max-w-[46%]">
              <div className="space-y-1 sm:space-y-1.5">
                {(activeItem.linkedProductName ||
                  activeItem.kicker ||
                  typeof activeItem.count === 'number') && (
                  <p
                    className="text-[10.5px] sm:text-xs font-semibold opacity-80 truncate"
                    style={{ color: activeItem.themeAccent }}
                  >
                    {activeItem.linkedProductName
                      ? `Featured · ${activeItem.linkedProductName}`
                      : [
                          activeItem.kicker,
                          typeof activeItem.count === 'number' && activeItem.count > 0
                            ? `${activeItem.count} ${activeItem.count === 1 ? 'item' : 'items'}`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </p>
                )}

                <h2
                  className="text-lg sm:text-2xl lg:text-[28px] font-extrabold tracking-tight leading-[1.12] line-clamp-2"
                  style={{
                    color: activeItem.themeAccent,
                    textWrap: 'balance',
                  }}
                >
                  {activeItem.fullName}
                </h2>

                <p
                  className="text-[11.5px] sm:text-sm leading-snug opacity-85 line-clamp-2"
                  style={{ color: activeItem.themeAccent }}
                >
                  {activeItem.description}
                </p>
              </div>

              <div className="pt-2">
                <span
                  className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-bold shadow-sm transition-transform duration-150 group-hover:scale-[1.03] whitespace-nowrap"
                  style={{
                    backgroundColor: activeItem.ctaBg,
                    color: activeItem.ctaText,
                  }}
                >
                  <span>
                    {activeItem.ctaLabel ||
                      (activeItem.linkedProductId ? 'View product' : 'Explore now')}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
