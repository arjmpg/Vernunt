import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Link2 } from 'lucide-react';

export interface SoftSubcategoryItem {
  id: string;
  label: string;
  fullName?: string;
  icon: React.ReactNode;
}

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
  /** Optional secondary tab row directly above the category folder tabs */
  subTabStrip?: React.ReactNode;
  /** Top-level categories rendered as raised folder tabs (Row 1) */
  categories: SoftCategoryItem[];
  /** Currently active category ID */
  selectedId: string;
  /** Called when a user clicks a category tab */
  onSelect: (id: string) => void;
  /** Optional subcategories rendered as the thin-line icon row right beneath the folder tabs (Row 2) */
  subcategories?: SoftSubcategoryItem[];
  /** Currently active subcategory ID inside Row 2 */
  selectedSubcategoryId?: string;
  /** Called when a user clicks a subcategory icon item */
  onSelectSubcategory?: (id: string) => void;
  /** Accessible label for Row 2 */
  subcategoryAriaLabel?: string;
  /** Called when the user clicks the cover image banner or its CTA button */
  onBannerCtaClick?: (item: SoftCategoryItem) => void;
  /** Whether to show the hero cover banner directly beneath the 2-row nav header */
  showBanner?: boolean;
  /** Shows a discreet admin-only button on the cover banner to link/edit a product */
  isAdmin?: boolean;
  /** Called when admin clicks the Link/Edit product button on the cover banner */
  onAdminEditBanner?: (item: SoftCategoryItem) => void;
  /** Optional class name for sticky/static positioning wrapper */
  className?: string;
  /** If true, keeps the header top bar + 2-row category nav sticky while scrolling */
  stickyTop?: boolean;
}

/**
 * Two-row soft-tinted navigation header matching the reference folder-tab + icon-row design:
 *  - Row 1: Horizontally scrollable raised folder tabs for Categories (active tab has rounded top
 *           corners + crisp top/side border merging seamlessly into the pastel wash below).
 *  - Row 2: Horizontally scrollable thin-line icon strip for Subcategories (active item sits inside
 *           a crisp white circular badge with a dark ring border; inactive items have no circle).
 */
export const SoftCategoryNavHeader: React.FC<SoftCategoryNavHeaderProps> = ({
  topBar,
  subTabStrip,
  categories,
  selectedId,
  onSelect,
  subcategories,
  selectedSubcategoryId,
  onSelectSubcategory,
  subcategoryAriaLabel = 'Subcategory navigation',
  onBannerCtaClick,
  showBanner = true,
  isAdmin = false,
  onAdminEditBanner,
  className = '',
  stickyTop = false,
}) => {
  const catScrollRef = useRef<HTMLDivElement>(null);
  const catItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const subScrollRef = useRef<HTMLDivElement>(null);
  const subItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeIndex = Math.max(
    0,
    categories.findIndex((c) => c.id === selectedId)
  );
  const activeItem = categories[activeIndex] || categories[0];

  // Gently center the active folder tab in Row 1 on horizontal overflow
  useEffect(() => {
    const btn = catItemRefs.current[selectedId];
    const container = catScrollRef.current;
    if (!btn || !container) return;
    if (container.scrollWidth > container.clientWidth) {
      const targetLeft =
        btn.offsetLeft - container.clientWidth / 2 + btn.offsetWidth / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [selectedId]);

  // Gently center the active subcategory icon in Row 2 on horizontal overflow
  useEffect(() => {
    if (!selectedSubcategoryId) return;
    const btn = subItemRefs.current[selectedSubcategoryId];
    const container = subScrollRef.current;
    if (!btn || !container) return;
    if (container.scrollWidth > container.clientWidth) {
      const targetLeft =
        btn.offsetLeft - container.clientWidth / 2 + btn.offsetWidth / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [selectedSubcategoryId, selectedId]);

  if (!activeItem) return null;

  const isImageBroken = Boolean(failedImages[activeItem.bannerImage]);

  const handleImageError = (url: string) => {
    setFailedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  // Hairline stroke derived from active pastel accent so borders blend naturally
  const folderBorderColor = `${activeItem.themeAccent}99`;
  const folderDividerColor = `${activeItem.themeAccent}2E`;

  const row2Items: SoftSubcategoryItem[] =
    subcategories && subcategories.length > 0
      ? subcategories
      : categories.map((cat) => ({
          id: cat.id,
          label: cat.label,
          fullName: cat.fullName,
          icon: cat.icon,
        }));

  const row2SelectedId =
    subcategories && subcategories.length > 0
      ? selectedSubcategoryId || subcategories[0].id
      : activeItem.id;

  const handleRow2Select = (id: string) => {
    if (subcategories && subcategories.length > 0) {
      onSelectSubcategory?.(id);
    } else {
      onSelect(id);
    }
  };

  return (
    <div className={`w-full ${className}`}>
      {/* Soft-Tinted Top Header + Folder-Tab Categories + Circular-Ring Subcategories */}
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

        {/* Optional Sub-tab strip */}
        {subTabStrip && (
          <div className="w-full px-3 sm:px-5 lg:px-6 pb-1.5">
            {subTabStrip}
          </div>
        )}

        {/* ROW 1: Raised Folder-Tab Category Bar */}
        <div className="relative w-full pt-1">
          {/* Continuous horizontal hairline under all inactive tabs */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px]"
            style={{ backgroundColor: folderBorderColor }}
          />

          <nav
            aria-label="Category tabs"
            ref={catScrollRef}
            className="relative w-full overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory px-2 sm:px-5 lg:px-6"
          >
            <div className="flex items-end lg:justify-center w-max min-w-full">
              {categories.map((cat, idx) => {
                const isSelected = cat.id === activeItem.id;
                const prevSelected = idx > 0 && idx - 1 === activeIndex;
                const showLeftDivider = idx > 0 && !isSelected && !prevSelected;

                return (
                  <React.Fragment key={cat.id}>
                    {showLeftDivider && (
                      <span
                        aria-hidden="true"
                        className="w-px h-4 mb-3 shrink-0 rounded-full"
                        style={{ backgroundColor: folderDividerColor }}
                      />
                    )}
                    <button
                      ref={(el) => {
                        catItemRefs.current[cat.id] = el;
                      }}
                      type="button"
                      onClick={() => onSelect(cat.id)}
                      title={cat.fullName}
                      aria-pressed={isSelected}
                      className={`snap-center relative shrink-0 flex items-center justify-center whitespace-nowrap transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                        isSelected
                          ? 'z-10 px-5 sm:px-6 pt-2.5 pb-2.5 rounded-t-[18px] text-[14px] sm:text-[15px] font-extrabold tracking-tight'
                          : 'px-4 sm:px-5 pt-2.5 pb-2.5 text-[13.5px] sm:text-[14px] font-semibold opacity-75 hover:opacity-100'
                      }`}
                      style={
                        isSelected
                          ? {
                              backgroundColor: activeItem.themeBg,
                              color: activeItem.themeAccent,
                              borderTop: `1.5px solid ${folderBorderColor}`,
                              borderLeft: `1.5px solid ${folderBorderColor}`,
                              borderRight: `1.5px solid ${folderBorderColor}`,
                              borderBottom: `1.5px solid ${activeItem.themeBg}`,
                            }
                          : {
                              color: activeItem.themeAccent,
                            }
                      }
                    >
                      {cat.label}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </nav>
        </div>

        {/* ROW 2: Subcategory Icon Strip (Active item in crisp white circular ring, inactive bare outline icons) */}
        {row2Items.length > 0 && (
          <nav
            aria-label={subcategoryAriaLabel}
            ref={subScrollRef}
            className="w-full overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory px-2 sm:px-5 lg:px-6 pt-3 pb-3"
          >
            <div className="flex items-start gap-2 sm:gap-4 md:gap-5 lg:justify-center w-max min-w-full">
              {row2Items.map((sub) => {
                const isSelected = sub.id === row2SelectedId;
                return (
                  <button
                    key={sub.id}
                    ref={(el) => {
                      subItemRefs.current[sub.id] = el;
                    }}
                    type="button"
                    onClick={() => handleRow2Select(sub.id)}
                    title={sub.fullName || sub.label}
                    aria-pressed={isSelected}
                    className="snap-center shrink-0 flex flex-col items-center justify-start gap-1.5 w-[72px] sm:w-[84px] md:w-[92px] py-0.5 transition-transform duration-150 active:scale-95 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded-2xl"
                  >
                    {/* Crisp White Circular Ring ONLY for the active item; bare outline icon for inactive items */}
                    <span
                      className={`relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full transition-all duration-200 ease-out ${
                        isSelected
                          ? 'bg-white shadow-[0_3px_10px_rgba(15,23,42,0.10)]'
                          : 'bg-transparent group-hover:bg-white/35'
                      }`}
                      style={
                        isSelected
                          ? {
                              boxShadow: `0 0 0 2px ${activeItem.themeAccent}, 0 3px 10px rgba(15, 23, 42, 0.10)`,
                              color: activeItem.themeAccent,
                            }
                          : { color: activeItem.themeAccent }
                      }
                    >
                      <span
                        className={`flex items-center justify-center transition-opacity duration-200 ${
                          isSelected
                            ? 'opacity-100'
                            : 'opacity-80 group-hover:opacity-100'
                        }`}
                      >
                        {sub.icon}
                      </span>
                    </span>

                    <span
                      className={`text-[11px] sm:text-[11.5px] leading-[1.2] text-center line-clamp-2 w-full px-0.5 transition-colors duration-200 ${
                        isSelected
                          ? 'font-extrabold'
                          : 'font-medium opacity-80 group-hover:opacity-100'
                      }`}
                      style={{ color: activeItem.themeAccent }}
                    >
                      {sub.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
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
