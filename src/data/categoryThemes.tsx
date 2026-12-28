import React from 'react';
import {
  Baby,
  Bike,
  BookOpen,
  Crown,
  Gift,
  Palette,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Shirt,
  Sparkles,
  Utensils,
  Zap,
  Package,
  Droplets,
} from 'lucide-react';
import type { SoftCategoryItem } from '../components/common/SoftCategoryNavHeader.tsx';
import type { StoreCategory } from '../types/store.ts';
import type { SwapRentCategory } from '../utils/swapRentApi.ts';
import type { CategoryCoverConfig } from '../utils/categoryCoverApi.ts';

// 6 high-resolution studio split banners generated via generate_image (ES-imported so esbuild & Vite bundle cleanly)
import heroAllProducts from '../assets/images/shop_hero_all_products_1798423120120.jpg';
import heroKidsClothing from '../assets/images/shop_hero_kids_clothing_1798423119812.jpg';
import heroKidsJewellery from '../assets/images/shop_hero_kids_jewellery_1798423120075.jpg';
import heroBabyCare from '../assets/images/shop_hero_baby_care_1798423121236.jpg';
import heroKidsFood from '../assets/images/shop_hero_kids_food_1798423124757.jpg';
import heroDigitalKits from '../assets/images/shop_hero_digital_kits_1798423124069.jpg';

interface CategoryThemeSpec {
  themeBg: string;
  themeBorder: string;
  themeAccent: string;
  ctaBg: string;
  ctaText: string;
  bannerImage: string;
  bannerPosition?: string;
  isStudioSplitBanner?: boolean;
  icon: React.ReactNode;
  ctaLabel?: string;
}

const SHOP_CATEGORY_THEME_MAP: Record<string, CategoryThemeSpec> = {
  all: {
    themeBg: '#CFEBF8',
    themeBorder: 'rgba(27, 58, 75, 0.12)',
    themeAccent: '#1B3A4B',
    ctaBg: '#FCFBF4',
    ctaText: '#1B3A4B',
    bannerImage: heroAllProducts,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <Sparkles className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Shop all',
  },
  'kids-clothing': {
    themeBg: '#F9E0E3',
    themeBorder: 'rgba(92, 42, 53, 0.12)',
    themeAccent: '#5C2A35',
    ctaBg: '#5C2A35',
    ctaText: '#FFFFFF',
    bannerImage: heroKidsClothing,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <Shirt className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Explore outfits',
  },
  'kids-jewellery': {
    themeBg: '#F8EED8',
    themeBorder: 'rgba(92, 67, 28, 0.12)',
    themeAccent: '#5C431C',
    ctaBg: '#5C431C',
    ctaText: '#FFFFFF',
    bannerImage: heroKidsJewellery,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <Crown className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'View keepsakes',
  },
  'baby-care': {
    themeBg: '#DAF0E0',
    themeBorder: 'rgba(29, 75, 50, 0.12)',
    themeAccent: '#1D4B32',
    ctaBg: '#1D4B32',
    ctaText: '#FFFFFF',
    bannerImage: heroBabyCare,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <Baby className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Shop gentle care',
  },
  'kids-food': {
    themeBg: '#FDF0CC',
    themeBorder: 'rgba(91, 68, 20, 0.12)',
    themeAccent: '#5B4414',
    ctaBg: '#5B4414',
    ctaText: '#FFFFFF',
    bannerImage: heroKidsFood,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <Utensils className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Try organic',
  },
  'montessori-stem': {
    themeBg: '#DCEEE8',
    themeBorder: 'rgba(28, 75, 66, 0.12)',
    themeAccent: '#1C4B42',
    ctaBg: '#1C4B42',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/stem-kit.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <Puzzle className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Explore kits',
  },
  'art-craft': {
    themeBg: '#FBE5D8',
    themeBorder: 'rgba(99, 50, 29, 0.12)',
    themeAccent: '#63321D',
    ctaBg: '#63321D',
    ctaText: '#FFFFFF',
    bannerImage: '/assets/products/activity-crayons.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <Palette className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Start creating',
  },
  'kids-books': {
    themeBg: '#E4EAF8',
    themeBorder: 'rgba(35, 51, 90, 0.12)',
    themeAccent: '#23335A',
    ctaBg: '#23335A',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/storybooks.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <BookOpen className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Browse books',
  },
  'safety-health': {
    themeBg: '#D8EEF2',
    themeBorder: 'rgba(26, 69, 78, 0.12)',
    themeAccent: '#1A454E',
    ctaBg: '#1A454E',
    ctaText: '#FFFFFF',
    bannerImage: '/assets/products/baby-teething-mitts.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <ShieldCheck className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Safety picks',
  },
  'playdate-gear': {
    themeBg: '#E5F2D8',
    themeBorder: 'rgba(44, 75, 27, 0.12)',
    themeAccent: '#2C4B1B',
    ctaBg: '#2C4B1B',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/balance-bike.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <Bike className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Outdoor gear',
  },
  'digital-kits': {
    themeBg: '#E4E3FA',
    themeBorder: 'rgba(52, 46, 107, 0.12)',
    themeAccent: '#342E6B',
    ctaBg: '#342E6B',
    ctaText: '#FFFFFF',
    bannerImage: heroDigitalKits,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <Zap className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Get printables',
  },
};

const DEFAULT_SHOP_THEME: CategoryThemeSpec = {
  themeBg: '#E6EFF5',
  themeBorder: 'rgba(30, 58, 76, 0.12)',
  themeAccent: '#1E3A4C',
  ctaBg: '#1E3A4C',
  ctaText: '#FFFFFF',
  bannerImage: heroAllProducts,
  bannerPosition: 'object-right sm:object-center',
  isStudioSplitBanner: true,
  icon: <Gift className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
  ctaLabel: 'Explore now',
};

export function buildShopSoftCategories(
  categories: StoreCategory[],
  getCount: (cat: StoreCategory) => number,
  coverOverrides: Record<string, CategoryCoverConfig> = {}
): SoftCategoryItem[] {
  return categories.map((cat) => {
    const theme = SHOP_CATEGORY_THEME_MAP[cat.id] || DEFAULT_SHOP_THEME;
    const override = coverOverrides[cat.id];
    const hasCustomImage = Boolean(override?.customBannerImage);
    return {
      id: cat.id,
      label: cat.name,
      fullName: override?.customTitle || cat.name,
      description:
        override?.customDescription ||
        cat.description ||
        'Curated, child-safe essentials verified for Vernunt families.',
      kicker: cat.ageRange || cat.ageTag || 'All Ages',
      count: getCount(cat),
      icon: theme.icon,
      themeBg: theme.themeBg,
      themeBorder: theme.themeBorder,
      themeAccent: theme.themeAccent,
      ctaBg: theme.ctaBg,
      ctaText: theme.ctaText,
      bannerImage: override?.customBannerImage || theme.bannerImage,
      bannerPosition: hasCustomImage ? 'object-center' : theme.bannerPosition,
      isStudioSplitBanner: hasCustomImage ? false : theme.isStudioSplitBanner,
      ctaLabel:
        override?.customCtaLabel ||
        (override?.linkedProductId ? 'View product' : theme.ctaLabel || 'Explore now'),
      linkedProductId: override?.linkedProductId,
      linkedProductName: override?.linkedProductName,
    };
  });
}

export function getShopCategoryTheme(categoryId: string): {
  themeBg: string;
  themeBorder: string;
  themeAccent: string;
} {
  const theme = SHOP_CATEGORY_THEME_MAP[categoryId] || DEFAULT_SHOP_THEME;
  return {
    themeBg: theme.themeBg,
    themeBorder: theme.themeBorder,
    themeAccent: theme.themeAccent,
  };
}

export const SWAP_RENT_SOFT_CATEGORIES_META: Array<{
  id: 'All' | SwapRentCategory;
  label: string;
  fullName: string;
  description: string;
  kicker: string;
  themeBg: string;
  themeBorder: string;
  themeAccent: string;
  ctaBg: string;
  ctaText: string;
  bannerImage: string;
  bannerPosition?: string;
  icon: React.ReactNode;
  ctaLabel: string;
}> = [
  {
    id: 'All',
    label: 'All',
    fullName: 'Swap, Rent or Buy',
    description:
      'Verified pre-owned kids gear, toys, books & sealed essentials in Bengaluru with 0% seller fee.',
    kicker: 'Bengaluru Circular Exchange',
    themeBg: '#D8EEF3',
    themeBorder: 'rgba(24, 66, 77, 0.12)',
    themeAccent: '#18424D',
    ctaBg: '#18424D',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/balance-bike.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <RefreshCw className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Browse catalog',
  },
  {
    id: 'Kids Gear',
    label: 'Kids Gear',
    fullName: 'Kids Gear',
    description:
      'Car seats, strollers, high chairs & balance bikes available to rent monthly, swap, or buy pre-owned.',
    kicker: 'Inspected & sanitized',
    themeBg: '#F6E4D8',
    themeBorder: 'rgba(90, 52, 33, 0.12)',
    themeAccent: '#5A3421',
    ctaBg: '#5A3421',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/car-seat-main.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <Package className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'View gear',
  },
  {
    id: 'Toys',
    label: 'Toys',
    fullName: 'Toys',
    description:
      'Montessori blocks, STEM robotics & wooden play sets ready to rotate as your child grows.',
    kicker: 'Play & pass on',
    themeBg: '#E1F0DF',
    themeBorder: 'rgba(31, 74, 43, 0.12)',
    themeAccent: '#1F4A2B',
    ctaBg: '#1F4A2B',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/montessori-blocks.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <Puzzle className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Explore toys',
  },
  {
    id: 'Books',
    label: 'Books',
    fullName: 'Books',
    description:
      'Illustrated storybooks, early readers & picture collections shared across Vernunt parent circles.',
    kicker: 'Read & exchange',
    themeBg: '#E6E6F8',
    themeBorder: 'rgba(47, 45, 97, 0.12)',
    themeAccent: '#2F2D61',
    ctaBg: '#2F2D61',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/storybooks.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <BookOpen className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'Browse books',
  },
  {
    id: 'Consumables',
    label: 'Consumables',
    fullName: 'Consumables',
    description:
      'Unopened, factory-sealed diapers, wipes & baby care packs with verified expiry dates.',
    kicker: 'Factory sealed only',
    themeBg: '#DDF1EE',
    themeBorder: 'rgba(26, 76, 71, 0.12)',
    themeAccent: '#1A4C47',
    ctaBg: '#1A4C47',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/consumables-care-pack.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <Droplets className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={1.75} />,
    ctaLabel: 'View care packs',
  },
];

export function buildSwapRentSoftCategories(
  countsByCategory: Record<string, number>,
  coverOverrides: Record<string, CategoryCoverConfig> = {}
): SoftCategoryItem[] {
  return SWAP_RENT_SOFT_CATEGORIES_META.map((cat) => {
    const override = coverOverrides[cat.id];
    const hasCustomImage = Boolean(override?.customBannerImage);
    return {
      ...cat,
      fullName: override?.customTitle || cat.fullName,
      description: override?.customDescription || cat.description,
      bannerImage: override?.customBannerImage || cat.bannerImage,
      bannerPosition: hasCustomImage ? 'object-center' : cat.bannerPosition,
      ctaLabel:
        override?.customCtaLabel ||
        (override?.linkedProductId ? 'View product' : cat.ctaLabel),
      linkedProductId: override?.linkedProductId,
      linkedProductName: override?.linkedProductName,
      count: countsByCategory[cat.id] ?? 0,
    };
  });
}
