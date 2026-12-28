import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface FooterCarouselTab {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface FooterNavCarouselProps {
  tabs: FooterCarouselTab[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  /** When set (e.g. on Home), hides the footer bar while the referenced top-nav element is visible on screen */
  hideWhenElementVisibleId?: string;
}

export const FooterNavCarousel: React.FC<FooterNavCarouselProps> = ({
  tabs,
  activeTab,
  onSelectTab,
  hideWhenElementVisibleId,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isHiddenByTopNav, setIsHiddenByTopNav] = useState<boolean>(
    Boolean(hideWhenElementVisibleId)
  );

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    if (!hideWhenElementVisibleId) {
      setIsHiddenByTopNav(false);
      return;
    }

    const evaluateVisibility = () => {
      const target = document.getElementById(hideWhenElementVisibleId);
      if (target) {
        // Prefer the top nav bar (search + Row 1 + Row 2 tabs) if present so footer slides in right as the top nav leaves view
        const topNavInner =
          (target.firstElementChild?.firstElementChild as HTMLElement | null) || target;
        const rect = topNavInner.getBoundingClientRect();
        setIsHiddenByTopNav(rect.bottom > 16);
      } else {
        setIsHiddenByTopNav(window.scrollY < 200);
      }
    };

    evaluateVisibility();
    const rafId = window.requestAnimationFrame(evaluateVisibility);
    const timeoutId = window.setTimeout(evaluateVisibility, 120);
    window.addEventListener('scroll', evaluateVisibility, { passive: true, capture: true });
    window.addEventListener('resize', evaluateVisibility);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      window.removeEventListener('scroll', evaluateVisibility, true);
      window.removeEventListener('resize', evaluateVisibility);
    };
  }, [hideWhenElementVisibleId, activeTab]);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [updateScrollButtons, tabs.length]);

  useEffect(() => {
    const activeEl = document.getElementById(`bottom-nav-${activeTab}`);
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    const timer = window.setTimeout(updateScrollButtons, 260);
    return () => window.clearTimeout(timer);
  }, [activeTab, updateScrollButtons]);

  const scrollTrack = (direction: 'left' | 'right') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.6, 180);
    el.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  };

  const hasOverflowTabs = tabs.length > 5;

  return (
    <nav
      id="bottom-navigation-bar"
      aria-label="Bottom Navigation Carousel"
      aria-hidden={isHiddenByTopNav}
      className={`fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_24px_rgba(0,0,0,0.08)] py-1.5 transition-all duration-300 ease-out ${
        isHiddenByTopNav
          ? 'translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100 pointer-events-auto'
      }`}
    >
      <div className="max-w-3xl lg:max-w-full mx-auto relative flex items-center px-1 sm:px-3 lg:px-6">
        {/* Left Carousel Arrow (mobile/tablet only when scrollable) */}
        {hasOverflowTabs && (
          <button
            type="button"
            onClick={() => scrollTrack('left')}
            disabled={!canScrollLeft}
            aria-label="Scroll navigation left"
            className={`lg:hidden shrink-0 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center border transition-all mr-0.5 sm:mr-1 ${
              canScrollLeft
                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950 shadow-2xs cursor-pointer'
                : 'bg-slate-50 border-slate-100 text-slate-300 cursor-default'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Horizontal Snap-Scroll Carousel on mobile (5 visible), full bar of all icons on laptop/desktop */}
        <div
          ref={trackRef}
          onScroll={updateScrollButtons}
          className="flex-1 flex items-center overflow-x-auto lg:overflow-visible lg:justify-center lg:gap-2 no-scrollbar snap-x snap-mandatory lg:snap-none scroll-smooth py-0.5"
        >
          {tabs.map((item) => {
            const IconComponent = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                id={`bottom-nav-${item.id}`}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`snap-start w-1/5 min-w-[20%] lg:w-auto lg:min-w-0 lg:flex-1 lg:max-w-[140px] shrink-0 flex flex-col items-center justify-center py-1 px-0.5 sm:px-2 lg:px-3 rounded-xl cursor-pointer select-none transition-all duration-150 group active:scale-95 ${
                  isActive ? 'text-rose-600' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <div
                  className={`relative flex items-center justify-center p-1.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-rose-50 text-rose-600 shadow-2xs ring-1 ring-rose-200 scale-105'
                      : 'text-slate-600 group-hover:text-slate-950 group-hover:bg-slate-50'
                  }`}
                >
                  <IconComponent
                    className={`w-5 h-5 transition-transform duration-200 ${
                      isActive
                        ? 'text-rose-600 stroke-[2.6]'
                        : 'text-slate-600 group-hover:text-slate-950 stroke-[2.1]'
                    }`}
                  />
                  {isActive && (
                    <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-rose-600" />
                  )}
                </div>
                <span
                  className={`text-[10px] sm:text-[11px] leading-tight mt-1 text-center whitespace-nowrap truncate max-w-full px-0.5 tracking-tight ${
                    isActive
                      ? 'font-bold text-rose-600'
                      : 'font-medium text-slate-600 group-hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Carousel Arrow (mobile/tablet only when scrollable) */}
        {hasOverflowTabs && (
          <button
            type="button"
            onClick={() => scrollTrack('right')}
            disabled={!canScrollRight}
            aria-label="Scroll navigation right"
            className={`lg:hidden shrink-0 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center border transition-all ml-0.5 sm:ml-1 ${
              canScrollRight
                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950 shadow-2xs cursor-pointer'
                : 'bg-slate-50 border-slate-100 text-slate-300 cursor-default'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </nav>
  );
};

export default FooterNavCarousel;
