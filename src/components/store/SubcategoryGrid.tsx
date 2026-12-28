import React, { useState } from 'react';
import { Package } from 'lucide-react';
import type { StoreProduct } from '../../types/store.ts';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.ts';

interface PastelTileTheme {
  bg: string;
  line: string;
  iconColor: string;
}

const PASTEL_TILE_THEMES: PastelTileTheme[] = [
  { bg: '#FCE2E7', line: 'rgba(255,255,255,0.55)', iconColor: '#9F2F4C' }, // Blush rose
  { bg: '#DDF0FB', line: 'rgba(255,255,255,0.55)', iconColor: '#1E5B85' }, // Sky mist
  { bg: '#FEF1C8', line: 'rgba(255,255,255,0.55)', iconColor: '#8B6214' }, // Butter cream
  { bg: '#FCE6F2', line: 'rgba(255,255,255,0.55)', iconColor: '#9A2E6A' }, // Soft petal
  { bg: '#DEF2DD', line: 'rgba(255,255,255,0.55)', iconColor: '#256037' }, // Mint sage
  { bg: '#ECE4FB', line: 'rgba(255,255,255,0.55)', iconColor: '#56398F' }, // Soft lavender
  { bg: '#FCE7D6', line: 'rgba(255,255,255,0.55)', iconColor: '#8F461E' }, // Warm apricot
  { bg: '#F4E2F5', line: 'rgba(255,255,255,0.55)', iconColor: '#76317C' }, // Orchid mist
  { bg: '#E9EED2', line: 'rgba(255,255,255,0.55)', iconColor: '#4E611E' }, // Soft meadow
];

/** Keyword fallback map so every Vernunt subcategory gets a rich, real matching local product photo */
const SUBCATEGORY_FALLBACK_IMAGES: Record<string, string[]> = {
  boy: ['/assets/products/boys-dino-set.svg', '/assets/products/boys-polo-shorts.svg'],
  girl: ['/assets/products/girls-floral-dress.svg', '/assets/products/girls-peplum-coord.svg'],
  'nazariya & bangles': ['/assets/products/silver-baby-nazariya.svg', '/assets/products/gold-charm-bracelet.jpg'],
  'silver payal & anklets': ['/assets/products/silver-baby-payal.jpg', '/assets/products/silver-baby-nazariya.svg'],
  'baby earrings & studs': ['/assets/products/baby-earrings.jpg'],
  'pendants & necklaces': ['/assets/products/gold-charm-bracelet.jpg', '/assets/products/silver-baby-payal.jpg'],
  'charm bracelets': ['/assets/products/gold-charm-bracelet.jpg', '/assets/products/baby-earrings.jpg'],
  'diapers & wipes': ['/assets/products/bamboo-diaper-pants.jpg', '/assets/products/pure-water-baby-wipes.jpg'],
  'baby lotions & creams': ['/assets/products/coconut-baby-lotion.svg', '/assets/products/oatmeal-bath-bar.jpg'],
  'gentle soaps & washes': ['/assets/products/organic-baby-wash.svg', '/assets/products/oatmeal-bath-bar.jpg'],
  'rash relief & powders': ['/assets/products/diaper-rash-cream.svg', '/assets/products/avocado-baby-wash.svg'],
  'hair oils & massage oils': ['/assets/products/coconut-baby-lotion.svg', '/assets/products/organic-baby-wash.svg'],
  'sprouted porridges & purees': ['/assets/products/ragi-porridge.svg', '/assets/products/cacao-superfood.svg'],
  'freeze-dried fruit melts': ['/assets/products/freeze-dried-berries.jpg', '/assets/products/fruit-jellies.jpg'],
  'teething biscuits & rusks': ['/assets/products/teething-rusks.jpg', '/assets/products/millet-star-puffs.svg'],
  'brain-growth superfoods': ['/assets/products/cacao-superfood.svg', '/assets/products/ragi-porridge.svg'],
  'millet crunchies & puffs': ['/assets/products/millet-star-puffs.svg', '/assets/products/teething-rusks.jpg'],
  'immune booster bites': ['/assets/products/fruit-jellies.jpg', '/assets/products/freeze-dried-berries.jpg'],
  'sensory puzzles': ['/assets/products/wooden-blocks.jpg', '/assets/products/learning-toys.jpg'],
  'solar robotics': ['/assets/products/stem-robot-kit.jpg', '/images/swap-rent/stem-kit.jpg'],
  'logic blocks': ['/images/swap-rent/montessori-blocks.jpg', '/assets/products/wooden-play-set.jpg'],
  'math & geometry': ['/assets/products/wooden-blocks.jpg', '/assets/products/wooden-play-set.jpg'],
  'finger paints': ['/assets/products/activity-crayons.jpg'],
  'organic clay': ['/assets/products/modeling-clay.jpg'],
  'origami & paper craft': ['/assets/products/activity-crayons.jpg', '/assets/products/modeling-clay.jpg'],
  'canvas painting sets': ['/assets/products/activity-crayons.jpg', '/assets/products/modeling-clay.jpg'],
  'board books': ['/images/swap-rent/storybooks.jpg', '/assets/products/story-books.jpg'],
  'phonics & letters': ['/assets/products/story-books.jpg', '/images/swap-rent/storybooks.jpg'],
  'bedtime stories': ['/images/swap-rent/storybooks.jpg'],
  'bilingual panchatantra': ['/assets/products/story-books.jpg', '/images/swap-rent/storybooks.jpg'],
  'baby proofing': ['/assets/products/childproofing-suite.svg'],
  'teething cutlery': ['/assets/products/baby-teething-mitts.jpg', '/assets/products/weaning-suction-bowl.svg'],
  'first aid': ['/assets/products/diaper-rash-cream.svg', '/assets/products/pure-water-baby-wipes.jpg'],
  'safety smart wear': ['/assets/products/baby-teething-mitts.jpg', '/assets/products/wooden-teether.jpg'],
  'balance bikes': ['/images/swap-rent/balance-bike.jpg'],
  'outdoor balls': ['/assets/products/kids-sports-gear.jpg'],
  'play tents': ['/assets/products/kids-sports-gear.jpg', '/images/swap-rent/balance-bike.jpg'],
  'agility obstacles': ['/assets/products/kids-sports-gear.jpg'],
  'printable worksheets': ['/assets/products/story-books.jpg', '/assets/products/activity-crayons.jpg'],
  'sensory milestone trackers': ['/assets/products/wooden-blocks.jpg', '/assets/products/learning-toys.jpg'],
  flashcards: ['/assets/products/story-books.jpg'],
  'audiobook guides': ['/images/swap-rent/storybooks.jpg'],
};

function resolveSubcategoryImages(
  subcategory: string,
  categoryProducts: StoreProduct[]
): string[] {
  const needle = subcategory.trim().toLowerCase();
  const words = needle
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !['and', 'for', 'set', 'sets'].includes(w));

  const seen = new Set<string>();
  const picked: string[] = [];

  const pushUnique = (rawUrl?: string) => {
    if (!rawUrl || picked.length >= 2) return;
    const url = rawUrl.trim();
    if (!url || seen.has(url)) return;
    seen.add(url);
    picked.push(url);
  };

  // 1. Exact subcategory match on products
  for (const p of categoryProducts) {
    if (p.subcategory?.toLowerCase() === needle) {
      pushUnique(p.featuredImage || p.galleryImages?.[0]);
    }
  }

  // 2. Tag / partial match on products
  if (picked.length < 2) {
    for (const p of categoryProducts) {
      const hay = `${p.subcategory || ''} ${p.name} ${(p.tags || []).join(' ')}`.toLowerCase();
      if (words.some((w) => hay.includes(w))) {
        pushUnique(p.featuredImage || p.galleryImages?.[0]);
      }
    }
  }

  // 3. Verified local product fallback map for crisp consistency
  if (picked.length < 2) {
    const fallbacks = SUBCATEGORY_FALLBACK_IMAGES[needle] || [];
    for (const fb of fallbacks) {
      pushUnique(fb);
    }
  }

  // 4. Category product image fallback
  if (picked.length === 0) {
    for (const p of categoryProducts) {
      pushUnique(p.featuredImage || p.galleryImages?.[0]);
      if (picked.length >= 1) break;
    }
  }

  return picked;
}

interface SubcategoryGridProps {
  subcategories: string[];
  selectedSubcategory: string;
  categoryProducts: StoreProduct[];
  onSelectSubcategory: (sub: string) => void;
  title?: string;
}

export const SubcategoryGrid: React.FC<SubcategoryGridProps> = ({
  subcategories,
  selectedSubcategory,
  categoryProducts,
  onSelectSubcategory,
  title = 'Shop By Category',
}) => {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  if (!subcategories || subcategories.length === 0) return null;

  const markFailed = (url: string) => {
    setFailedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  return (
    <section
      aria-label="Subcategories"
      className="w-full bg-[#FAF8F2] px-3 sm:px-5 lg:px-6 pt-5 pb-6 border-b border-black/[0.05]"
    >
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h3 className="text-[17px] sm:text-lg font-extrabold tracking-tight text-slate-900">
          {title}
        </h3>
        {selectedSubcategory !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectSubcategory('all')}
            className="text-xs font-bold text-slate-700 hover:text-slate-950 underline underline-offset-2 cursor-pointer whitespace-nowrap"
          >
            Show all
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 sm:gap-x-4 gap-y-5 sm:gap-y-6">
        {subcategories.map((sub, idx) => {
          const theme = PASTEL_TILE_THEMES[idx % PASTEL_TILE_THEMES.length];
          const isSelected = selectedSubcategory.toLowerCase() === sub.toLowerCase();
          const rawImages = resolveSubcategoryImages(sub, categoryProducts);
          const validImages = rawImages.filter((u) => !failedUrls[u]);

          return (
            <button
              key={sub}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectSubcategory(isSelected ? 'all' : sub)}
              className="group flex flex-col items-center gap-2 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded-[24px]"
            >
              {/* Soft Pastel Graph-Paper Square Tile */}
              <div
                className={`relative w-full aspect-square rounded-[22px] sm:rounded-[26px] overflow-hidden transition-all duration-200 ${
                  isSelected
                    ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-[#FAF8F2] shadow-md scale-[1.02]'
                    : 'group-hover:scale-[1.02] shadow-[0_2px_10px_rgba(15,23,42,0.04)]'
                }`}
                style={{
                  backgroundColor: theme.bg,
                  backgroundImage: `linear-gradient(to right, ${theme.line} 1px, transparent 1px), linear-gradient(to bottom, ${theme.line} 1px, transparent 1px)`,
                  backgroundSize: '18px 18px',
                }}
              >
                {validImages.length >= 2 ? (
                  <>
                    {/* Back / Top-Right White-Halo Cutout */}
                    <div className="absolute top-[10%] right-[8%] w-[56%] h-[56%] rounded-2xl border-[3px] border-white bg-white shadow-[0_6px_14px_rgba(15,23,42,0.12)] overflow-hidden transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      <img
                        src={getOptimizedImageUrl(validImages[1], 280, 80)}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => markFailed(validImages[1])}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {/* Front / Bottom-Left White-Halo Cutout */}
                    <div className="absolute bottom-[9%] left-[8%] w-[62%] h-[62%] rounded-2xl border-[3.5px] border-white bg-white shadow-[0_10px_20px_rgba(15,23,42,0.16)] overflow-hidden transition-transform duration-300 group-hover:-translate-x-0.5 group-hover:translate-y-0.5">
                      <img
                        src={getOptimizedImageUrl(validImages[0], 320, 82)}
                        alt={sub}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => markFailed(validImages[0])}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </>
                ) : validImages.length === 1 ? (
                  <div className="w-full h-full flex items-center justify-center p-3 sm:p-3.5">
                    <div className="w-[82%] h-[82%] rounded-2xl border-[3.5px] border-white bg-white shadow-[0_10px_20px_rgba(15,23,42,0.15)] overflow-hidden transition-transform duration-300 group-hover:scale-[1.03]">
                      <img
                        src={getOptimizedImageUrl(validImages[0], 360, 82)}
                        alt={sub}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => markFailed(validImages[0])}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span
                      className="w-12 h-12 rounded-2xl bg-white/90 shadow-xs flex items-center justify-center"
                      style={{ color: theme.iconColor }}
                    >
                      <Package className="w-6 h-6" strokeWidth={1.75} />
                    </span>
                  </div>
                )}
              </div>

              {/* Clean Centered Subcategory Label */}
              <span
                className={`text-[12px] sm:text-[13px] leading-[1.25] line-clamp-2 px-0.5 transition-colors ${
                  isSelected
                    ? 'font-extrabold text-slate-950'
                    : 'font-medium text-slate-800 group-hover:text-slate-950'
                }`}
              >
                {sub}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
