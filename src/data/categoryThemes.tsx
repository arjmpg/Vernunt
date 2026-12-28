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
  User,
  Gem,
  CircleDot,
  Bath,
  Wind,
  Apple,
  Cookie,
  Brain,
  Wheat,
  Heart,
  HeartPulse,
  Cpu,
  Blocks,
  Calculator,
  Brush,
  Layers,
  Scissors,
  Frame,
  Book,
  Type,
  Moon,
  Globe,
  Lock,
  Watch,
  Compass,
  Tent,
  Trophy,
  FileText,
  Activity,
  CreditCard,
  Headphones,
  ArrowLeftRight,
  CalendarClock,
  ShoppingBag,
  LayoutGrid,
  Calendar,
  Compass,
  Award,
  GraduationCap,
  Music,
  Waves,
  Trophy,
  Tent,
  Calculator,
  Cpu,
  Users,
  Trees,
  Sparkle,
  Drama,
  Footprints,
  Megaphone,
  Brush as BrushIcon,
  Shield,
  Home,
  Coins,
  MapPin,
} from 'lucide-react';
import type { SoftCategoryItem, SoftSubcategoryItem } from '../components/common/SoftCategoryNavHeader.tsx';
import type { StoreCategory } from '../types/store.ts';
import type { SwapRentCategory } from '../utils/swapRentApi.ts';
import type { CategoryCoverConfig } from '../utils/categoryCoverApi.ts';
import type { GatheringSubCategory } from '../utils/gatheringCategories.ts';

// 6 high-resolution studio split banners generated via generate_image (ES-imported so esbuild & Vite bundle cleanly)
import heroAllProducts from '../assets/images/shop_hero_all_products_1798423120120.jpg';
import heroKidsClothing from '../assets/images/shop_hero_kids_clothing_1798423119812.jpg';
import heroKidsJewellery from '../assets/images/shop_hero_kids_jewellery_1798423120075.jpg';
import heroBabyCare from '../assets/images/shop_hero_baby_care_1798423121236.jpg';
import heroKidsFood from '../assets/images/shop_hero_kids_food_1798423124757.jpg';
import heroDigitalKits from '../assets/images/shop_hero_digital_kits_1798423124069.jpg';
// 4 local hero images for the Events tab
import heroEventsAll from '../assets/images/hero_playmates_park_1797941935305.jpg';
import heroEventsShortTerm from '../assets/images/parent_circle_meetup_1797941937185.jpg';
import heroEventsActivities from '../assets/images/hero_outdoor_activities_1797941935710.jpg';
import heroEventsClasses from '../assets/images/hero_creative_playdate_1797941934603.jpg';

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
    return {
      id: cat.id,
      label: cat.name,
      fullName: cat.name,
      description:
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
      bannerPosition: theme.bannerPosition,
      isStudioSplitBanner: theme.isStudioSplitBanner,
      ctaLabel:
        override?.linkedProductId ? 'View product' : theme.ctaLabel || 'Explore now',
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
    return {
      ...cat,
      bannerImage: override?.customBannerImage || cat.bannerImage,
      bannerPosition: cat.bannerPosition,
      isStudioSplitBanner: cat.isStudioSplitBanner,
      ctaLabel: override?.linkedProductId ? 'View product' : cat.ctaLabel,
      linkedProductId: override?.linkedProductId,
      linkedProductName: override?.linkedProductName,
      count: countsByCategory[cat.id] ?? 0,
    };
  });
}

const SUBCAT_ICON_CLASS = 'w-5 h-5 sm:w-[22px] sm:h-[22px]';
const SUBCAT_STROKE = 1.65;

/** Maps every Vernunt Shop subcategory to a refined thin-line Lucide icon for Row 2 of SoftCategoryNavHeader. */
export function getSubcategoryIcon(subcategory: string): React.ReactNode {
  const key = subcategory.trim().toLowerCase();
  if (key === 'all') return <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key === 'boy') return <Shirt className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key === 'girl') return <Heart className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('nazariya') || key.includes('bangle')) return <CircleDot className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('payal') || key.includes('anklet')) return <Sparkles className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('earring') || key.includes('stud')) return <Gem className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('pendant') || key.includes('necklace')) return <Crown className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('bracelet') || key.includes('charm')) return <Gift className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('diaper') || key.includes('wipe')) return <Baby className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('lotion') || key.includes('cream')) return <Droplets className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('soap') || key.includes('wash')) return <Bath className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('rash') || key.includes('powder')) return <Wind className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('oil')) return <Droplets className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('porridge') || key.includes('puree')) return <Utensils className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('fruit') || key.includes('berries') || key.includes('melt')) return <Apple className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('biscuit') || key.includes('rusk') || key.includes('cookie')) return <Cookie className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('brain') || key.includes('superfood')) return <Brain className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('millet') || key.includes('puff') || key.includes('crunch')) return <Wheat className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('immune') || key.includes('booster')) return <HeartPulse className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('sensory') && key.includes('puzzle')) return <Puzzle className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('solar') || key.includes('robot')) return <Cpu className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('block') || key.includes('logic')) return <Blocks className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('math') || key.includes('geometry')) return <Calculator className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('paint') && key.includes('finger')) return <Brush className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('clay')) return <Layers className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('origami') || key.includes('paper')) return <Scissors className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('canvas')) return <Frame className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('board book')) return <Book className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('phonics') || key.includes('letter')) return <Type className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('bedtime')) return <Moon className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('bilingual') || key.includes('panchatantra')) return <Globe className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('proof')) return <Lock className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('teething') || key.includes('cutlery')) return <Utensils className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('first aid')) return <HeartPulse className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('smart wear') || key.includes('safety')) return <Watch className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('bike')) return <Bike className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('ball')) return <Compass className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('tent')) return <Tent className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('agility') || key.includes('obstacle')) return <Trophy className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('worksheet') || key.includes('printable')) return <FileText className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('milestone') || key.includes('tracker')) return <Activity className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('flashcard')) return <CreditCard className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('audio')) return <Headphones className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  if (key.includes('boy') || key.includes('girl')) return <User className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
  return <Package className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />;
}

export const SWAP_RENT_MODE_SUBCATEGORIES: Array<{
  id: 'all' | 'swap' | 'rent' | 'buy';
  label: string;
  fullName: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'all',
    label: 'All Modes',
    fullName: 'All Exchange Modes',
    icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
  },
  {
    id: 'swap',
    label: 'Swap',
    fullName: 'Swap Eligible',
    icon: <ArrowLeftRight className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
  },
  {
    id: 'rent',
    label: 'Rent',
    fullName: 'Available to Rent',
    icon: <CalendarClock className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
  },
  {
    id: 'buy',
    label: 'Buy Used',
    fullName: 'Buy Pre-Owned',
    icon: <ShoppingBag className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
  },
];

export const EVENTS_SOFT_CATEGORIES_META: Array<{
  id: GatheringSubCategory;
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
    id: 'all',
    label: 'All Gatherings',
    fullName: 'Events, Activities & Classes',
    description:
      'Discover weekend family popups, sports camps, friendly competitions, and ongoing kids classes nearby.',
    kicker: 'Public directory · Open to all',
    themeBg: '#CFEBF8',
    themeBorder: 'rgba(27, 58, 75, 0.12)',
    themeAccent: '#1B3A4B',
    ctaBg: '#FCFBF4',
    ctaText: '#1B3A4B',
    bannerImage: heroEventsAll,
    bannerPosition: 'object-[70%_center]',
    icon: <Sparkles className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Browse all',
  },
  {
    id: 'event',
    label: 'Events',
    fullName: 'Events (1–7 Days)',
    description:
      'Short-term family popups, carnivals, puppet shows, storytelling circles, festivals & weekend exhibitions.',
    kicker: 'Short-term · 1–7 Days',
    themeBg: '#FDE7D4',
    themeBorder: 'rgba(110, 52, 16, 0.12)',
    themeAccent: '#6E3410',
    ctaBg: '#6E3410',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsShortTerm,
    bannerPosition: 'object-[70%_center]',
    icon: <Calendar className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Publish Event',
  },
  {
    id: 'activity',
    label: 'Activities',
    fullName: 'Activities (Sports & Camps)',
    description:
      'Swimming, chess tournaments, football agility drills, summer camps & outdoor nature adventures.',
    kicker: 'Sports & Camps',
    themeBg: '#DAF0E0',
    themeBorder: 'rgba(29, 75, 50, 0.12)',
    themeAccent: '#1D4B32',
    ctaBg: '#1D4B32',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsActivities,
    bannerPosition: 'object-[70%_center]',
    icon: <Compass className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Publish Activity',
  },
  {
    id: 'classes',
    label: 'Classes',
    fullName: 'Classes (Permanent & Tuition)',
    description:
      'Ongoing music lessons, academic tuition, robotics academies, pottery studios, dance & martial arts.',
    kicker: 'Permanent & Weekly',
    themeBg: '#E8E3FA',
    themeBorder: 'rgba(55, 43, 107, 0.12)',
    themeAccent: '#372B6B',
    ctaBg: '#372B6B',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsClasses,
    bannerPosition: 'object-[70%_center]',
    icon: <GraduationCap className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Publish Class',
  },
];

export function buildEventSoftCategories(
  counts: Record<GatheringSubCategory, number>,
  coverOverrides: Record<string, CategoryCoverConfig> = {}
): SoftCategoryItem[] {
  return EVENTS_SOFT_CATEGORIES_META.map((cat) => {
    const override = coverOverrides[cat.id];
    return {
      ...cat,
      bannerImage: override?.customBannerImage || cat.bannerImage,
      bannerPosition: cat.bannerPosition,
      isStudioSplitBanner: cat.isStudioSplitBanner,
      count: counts[cat.id] ?? 0,
    };
  });
}

interface EventSubcategoryDef {
  id: string;
  label: string;
  fullName: string;
  icon: React.ReactNode;
  keywords: string[];
  exactCategory?: string;
}

const EVENT_SUBCATEGORIES_BY_TAB: Record<GatheringSubCategory, EventSubcategoryDef[]> = {
  all: [
    { id: 'All', label: 'All', fullName: 'All Subcategories', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: [] },
    { id: 'sub-carnivals', label: 'Carnivals', fullName: 'Carnivals & Family Fairs', icon: <Sparkles className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['carnival', 'fair', 'popup', 'pop-up', 'festival', 'mela', 'flea', 'bazaar', 'family day', 'exhibition'] },
    { id: 'sub-storytelling', label: 'Storytelling', fullName: 'Storytelling & Puppet Shows', icon: <BookOpen className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['story', 'storytelling', 'puppet', 'theatre', 'theater', 'drama', 'read', 'book', 'mythology', 'geeta'] },
    { id: 'sub-sports', label: 'Sports', fullName: 'Sports, Swimming & Agility', icon: <Trophy className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['sport', 'football', 'soccer', 'cricket', 'badminton', 'tennis', 'skating', 'agility', 'relay', 'athletic', 'swim'] },
    { id: 'sub-camps', label: 'Camps', fullName: 'Summer & Weekend Camps', icon: <Tent className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['camp', 'summer camp', 'winter camp', 'day camp', 'adventure', 'trek', 'nature', 'outdoor', 'scout'] },
    { id: 'sub-chess', label: 'Chess', fullName: 'Chess & Brain Games', icon: <Brain className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['chess', 'puzzle', 'quiz', 'brain', 'rubik', 'board game', 'olympiad', 'logic'] },
    { id: 'sub-music', label: 'Music & Dance', fullName: 'Music, Vocal & Dance', icon: <Music className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['music', 'vocal', 'sing', 'dance', 'guitar', 'piano', 'violin', 'flute', 'carnatic', 'ballet', 'classical', 'rhythm'] },
    { id: 'sub-art', label: 'Art & Craft', fullName: 'Art, Pottery & Craft', icon: <Palette className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['art', 'craft', 'paint', 'draw', 'pottery', 'clay', 'origami', 'sketch', 'sculpture', 'diy', 'creative'] },
    { id: 'sub-stem', label: 'Robotics', fullName: 'Robotics, Coding & STEM', icon: <Cpu className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['robot', 'coding', 'code', 'stem', 'science', 'tech', 'lego', 'scratch', 'lab', 'experiment', 'astronomy', 'space'] },
    { id: 'Competition', label: 'Competitions', fullName: 'Competitions & Tournaments', icon: <Award className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['competition', 'tournament', 'championship', 'contest', 'challenge', 'cup', 'match'], exactCategory: 'Competition' },
    { id: 'sub-tuition', label: 'Tuition', fullName: 'Tuition & Academics', icon: <Calculator className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['tuition', 'math', 'maths', 'english', 'phonics', 'academic', 'coaching', 'abacus', 'vedic', 'language', 'sanskrit', 'hindi', 'kannada'] },
  ],
  event: [
    { id: 'All', label: 'All Events', fullName: 'All Short-Term Events', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: [] },
    { id: 'sub-ev-carnival', label: 'Carnivals', fullName: 'Weekend Carnivals & Fairs', icon: <Sparkles className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['carnival', 'fair', 'mela', 'funfair', 'bouncy', 'magic'] },
    { id: 'sub-ev-puppet', label: 'Puppet Shows', fullName: 'Puppet & Theatre Shows', icon: <Drama className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['puppet', 'theatre', 'theater', 'drama', 'play', 'show', 'magic show'] },
    { id: 'sub-ev-story', label: 'Storytelling', fullName: 'Storytelling Circles', icon: <BookOpen className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['story', 'storytelling', 'book', 'author', 'reading', 'mythology', 'geeta'] },
    { id: 'sub-ev-exhibition', label: 'Exhibitions', fullName: 'Exhibitions & Expos', icon: <Megaphone className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['exhibition', 'expo', 'showcase', 'science fair', 'museum', 'gallery'] },
    { id: 'sub-ev-festival', label: 'Festivals', fullName: 'Seasonal & Folk Festivals', icon: <Sparkle className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['festival', 'fest', 'diwali', 'christmas', 'holi', 'ugadi', 'sankranti', 'pongal', 'halloween', 'celebration', 'folk'] },
    { id: 'sub-ev-popup', label: 'Family Popups', fullName: 'Family Popups & Meetups', icon: <Users className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['popup', 'pop-up', 'meetup', 'meet', 'parent', 'community', 'playdate', 'picnic', 'weekend', 'market', 'flea'] },
    { id: 'sub-ev-workshop', label: 'Workshops', fullName: '1-Day Creative Workshops', icon: <Palette className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['workshop', 'session', 'craft', 'paint', 'pottery', 'baking', 'stem', 'robot'] },
  ],
  activity: [
    { id: 'All', label: 'All Activities', fullName: 'All Sports & Camps', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: [] },
    { id: 'sub-act-swim', label: 'Swimming', fullName: 'Swimming & Aqua Drills', icon: <Waves className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['swim', 'swimming', 'pool', 'aqua', 'water'] },
    { id: 'sub-act-chess', label: 'Chess', fullName: 'Chess & Board Tournaments', icon: <Brain className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['chess', 'board game', 'rubik', 'puzzle', 'quiz'] },
    { id: 'sub-act-football', label: 'Football', fullName: 'Football, Cricket & Ball Sports', icon: <Trophy className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['football', 'soccer', 'cricket', 'basketball', 'badminton', 'tennis', 'sport', 'agility', 'relay'] },
    { id: 'sub-act-camps', label: 'Summer Camps', fullName: 'Summer & Holiday Camps', icon: <Tent className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['camp', 'summer camp', 'winter camp', 'holiday camp', 'day camp', 'bootcamp'] },
    { id: 'sub-act-skating', label: 'Skating', fullName: 'Skating, Cycling & Fitness', icon: <Bike className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['skating', 'skate', 'cycle', 'cycling', 'bike', 'run', 'sprint', 'athletic', 'obstacle', 'gymnastic', 'yoga'] },
    { id: 'sub-act-nature', label: 'Nature & Treks', fullName: 'Nature Walks & Eco Trails', icon: <Trees className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['nature', 'trek', 'trail', 'farm', 'garden', 'bird', 'eco', 'outdoor', 'park', 'walk'] },
    { id: 'Competition', label: 'Competitions', fullName: 'Competitions & Tournaments', icon: <Award className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['competition', 'tournament', 'championship', 'contest', 'cup', 'match'], exactCategory: 'Competition' },
  ],
  classes: [
    { id: 'All', label: 'All Classes', fullName: 'All Permanent Classes', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: [] },
    { id: 'sub-cls-music', label: 'Music & Vocal', fullName: 'Music, Instruments & Vocal', icon: <Music className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['music', 'vocal', 'sing', 'carnatic', 'hindustani', 'guitar', 'piano', 'keyboard', 'violin', 'flute', 'drum', 'ukulele'] },
    { id: 'sub-cls-dance', label: 'Dance', fullName: 'Classical & Modern Dance', icon: <Footprints className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['dance', 'bharatanatyam', 'kathak', 'hip hop', 'ballet', 'zumba', 'contemporary', 'bollywood'] },
    { id: 'sub-cls-robotics', label: 'Robotics', fullName: 'Robotics, Coding & STEM', icon: <Cpu className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['robot', 'coding', 'code', 'python', 'scratch', 'stem', 'lego', 'arduino', 'ai', 'science'] },
    { id: 'sub-cls-pottery', label: 'Pottery & Art', fullName: 'Pottery, Drawing & Fine Art', icon: <BrushIcon className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['pottery', 'clay', 'art', 'draw', 'drawing', 'paint', 'painting', 'sketch', 'calligraphy', 'craft'] },
    { id: 'sub-cls-tuition', label: 'Math & Tuition', fullName: 'Math, Science & School Tuition', icon: <Calculator className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['tuition', 'math', 'maths', 'science', 'english', 'phonics', 'abacus', 'vedic', 'academic', 'homework', 'coaching', 'geeta', 'sanskrit', 'language'] },
    { id: 'sub-cls-martial', label: 'Martial Arts', fullName: 'Karate, Taekwondo & Martial Arts', icon: <Shield className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['karate', 'taekwondo', 'martial', 'kung fu', 'judo', 'self defense', 'self-defense', 'kickbox'] },
    { id: 'sub-cls-chess', label: 'Chess Coaching', fullName: 'Weekly Chess Academy', icon: <Brain className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />, keywords: ['chess', 'rubik', 'brain', 'memory'] },
  ],
};

const ALL_EVENT_SUBCATEGORY_DEFS: EventSubcategoryDef[] = Object.values(EVENT_SUBCATEGORIES_BY_TAB).flat();

export function buildEventSubcategoryItems(
  activeTab: GatheringSubCategory = 'all',
  customCats: Array<{ value: string; name: string }> = []
): SoftSubcategoryItem[] {
  const list = EVENT_SUBCATEGORIES_BY_TAB[activeTab] || EVENT_SUBCATEGORIES_BY_TAB.all;
  const items: SoftSubcategoryItem[] = list.map((s) => ({
    id: s.id,
    label: s.label,
    fullName: s.fullName,
    icon: s.icon,
  }));

  const customItems: SoftSubcategoryItem[] = customCats.map((cc) => ({
    id: cc.value,
    label: cc.name,
    fullName: cc.name,
    icon: <Sparkles className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
  }));

  return [...items, ...customItems];
}

export function doesEventMatchSubcategory(
  evt: {
    category?: string;
    title?: string;
    description?: string;
    tags?: string[];
  },
  selectedSubId: string
): boolean {
  if (!selectedSubId || selectedSubId === 'All') return true;
  if (evt.category === selectedSubId) return true;

  const def = ALL_EVENT_SUBCATEGORY_DEFS.find((d) => d.id === selectedSubId);
  if (!def) {
    return evt.category === selectedSubId;
  }
  if (def.exactCategory && evt.category === def.exactCategory) return true;
  if (def.keywords.length === 0) return true;

  const haystack = `${evt.title || ''} ${evt.description || ''} ${(evt.tags || []).join(' ')} ${evt.category || ''}`.toLowerCase();
  return def.keywords.some((kw) => haystack.includes(kw.toLowerCase()));
}

export type HomeSoftCategoryId = 'all' | 'playtime' | 'events' | 'shop' | 'swap_rent';

export const HOME_SOFT_CATEGORIES_META: Array<{
  id: HomeSoftCategoryId;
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
  isStudioSplitBanner?: boolean;
  icon: React.ReactNode;
  ctaLabel: string;
}> = [
  {
    id: 'all',
    label: 'For You',
    fullName: 'Find Trusted Play Partners Nearby',
    description:
      'Match with verified neighborhood families, discover local parks, book kids events, shop essentials & swap toys.',
    kicker: 'Play Time Connect · Bengaluru',
    themeBg: '#CFEBF8',
    themeBorder: 'rgba(27, 58, 75, 0.12)',
    themeAccent: '#1B3A4B',
    ctaBg: '#FCFBF4',
    ctaText: '#1B3A4B',
    bannerImage: heroEventsAll,
    bannerPosition: 'object-[70%_center]',
    icon: <Home className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Find Playmates',
  },
  {
    id: 'playtime',
    label: 'Playtime',
    fullName: 'Find Playmates & Parks',
    description:
      'Find nearby kids to play with, pick a local park, or plan a simple playdate together.',
    kicker: 'Playmates · Parks · Plans',
    themeBg: '#DAF0E0',
    themeBorder: 'rgba(29, 75, 50, 0.12)',
    themeAccent: '#1D4B32',
    ctaBg: '#1D4B32',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsActivities,
    bannerPosition: 'object-[70%_center]',
    icon: <Users className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Explore Playmates',
  },
  {
    id: 'events',
    label: 'Events',
    fullName: 'Events, Activities & Classes',
    description:
      'Weekend family popups, carnivals, sports camps, friendly competitions, and ongoing kids classes in Bengaluru.',
    kicker: 'Public directory · Open to all',
    themeBg: '#FDE7D4',
    themeBorder: 'rgba(110, 52, 16, 0.12)',
    themeAccent: '#6E3410',
    ctaBg: '#6E3410',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsShortTerm,
    bannerPosition: 'object-[70%_center]',
    icon: <Calendar className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Browse Events',
  },
  {
    id: 'shop',
    label: 'Shop',
    fullName: 'Curated Kids Essentials',
    description:
      'Non-toxic toys, organic cotton clothing, gentle baby care, healthy kids food & digital activity kits.',
    kicker: 'Verified Vernunt Store',
    themeBg: '#F9E0E3',
    themeBorder: 'rgba(92, 42, 53, 0.12)',
    themeAccent: '#5C2A35',
    ctaBg: '#5C2A35',
    ctaText: '#FFFFFF',
    bannerImage: heroAllProducts,
    bannerPosition: 'object-right sm:object-center',
    isStudioSplitBanner: true,
    icon: <ShoppingBag className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Open Shop',
  },
  {
    id: 'swap_rent',
    label: 'Swap/Rent',
    fullName: 'Swap, Rent or Buy Pre-Owned',
    description:
      'Trade using Swap Points (1 pt = ₹10), rent monthly, or buy verified pre-owned items with 0% seller fee.',
    kicker: 'Bengaluru Circular Exchange',
    themeBg: '#E8E3FA',
    themeBorder: 'rgba(55, 43, 107, 0.12)',
    themeAccent: '#372B6B',
    ctaBg: '#372B6B',
    ctaText: '#FFFFFF',
    bannerImage: '/images/swap-rent/balance-bike.jpg',
    bannerPosition: 'object-[70%_center]',
    icon: <ArrowLeftRight className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Explore Swap',
  },
];

export function buildHomeSoftCategories(
  coverOverrides: Record<string, CategoryCoverConfig> = {},
  counts?: Partial<Record<HomeSoftCategoryId, number>>
): SoftCategoryItem[] {
  return HOME_SOFT_CATEGORIES_META.map((cat) => {
    const override = coverOverrides[cat.id];
    return {
      ...cat,
      bannerImage: override?.customBannerImage || cat.bannerImage,
      bannerPosition: cat.bannerPosition,
      isStudioSplitBanner: cat.isStudioSplitBanner,
      count: counts?.[cat.id],
    };
  });
}

export const HOME_SUBCATEGORIES_BY_TAB: Record<HomeSoftCategoryId, SoftSubcategoryItem[]> = {
  all: [
    { id: 'home-overview', label: 'All', fullName: 'Home Overview', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-playmates', label: 'Playmates', fullName: 'Nearby Verified Playmates', icon: <Users className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-parks', label: 'Parks', fullName: 'Verified Play Parks', icon: <Trees className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-circles', label: 'Circles', fullName: 'Parent Play Circles', icon: <Compass className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-events', label: 'Events', fullName: 'Events & Classes', icon: <Calendar className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-shop', label: 'Shop', fullName: 'Kids Shop', icon: <ShoppingBag className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-swap', label: 'Swap/Rent', fullName: 'Swap Points & Rentals', icon: <ArrowLeftRight className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-stories', label: 'Stories', fullName: 'Parent Growth Stories', icon: <Heart className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  ],
  playtime: [
    { id: 'home-playmates', label: 'Playmates', fullName: 'Find Kids Nearby', icon: <Users className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-parks', label: 'Parks', fullName: 'Find a Local Park', icon: <Trees className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-planner', label: 'Plan Date', fullName: 'Pick a Day & Place', icon: <CalendarClock className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'home-circles', label: 'Groups', fullName: 'Weekend Parent Groups', icon: <Compass className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  ],
  events: [
    { id: 'nav-events-all', label: 'All Events', fullName: 'All Gatherings', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-events-popup', label: 'Popups', fullName: 'Short-Term Events', icon: <Sparkles className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-events-sports', label: 'Sports', fullName: 'Activities & Sports Camps', icon: <Trophy className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-events-classes', label: 'Classes', fullName: 'Permanent Kids Classes', icon: <GraduationCap className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-events-comps', label: 'Competitions', fullName: 'Kids Competitions', icon: <Award className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  ],
  shop: [
    { id: 'nav-shop-all', label: 'All Shop', fullName: 'All Store Products', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-shop-clothing', label: 'Clothing', fullName: 'Kids Clothing', icon: <Shirt className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-shop-baby', label: 'Baby Care', fullName: 'Gentle Baby Care', icon: <Baby className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-shop-food', label: 'Kids Food', fullName: 'Organic Kids Food', icon: <Utensils className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-shop-stem', label: 'STEM Toys', fullName: 'Montessori & STEM', icon: <Puzzle className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-shop-books', label: 'Books', fullName: 'Storybooks & Reading', icon: <BookOpen className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-shop-digital', label: 'Digital Kits', fullName: 'Printable Activity Kits', icon: <Zap className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  ],
  swap_rent: [
    { id: 'nav-swap-all', label: 'All Items', fullName: 'All Swap & Rent Listings', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-swap-points', label: 'Swap Points', fullName: 'Swap Using Points', icon: <Coins className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-swap-rent', label: 'Rent', fullName: 'Monthly Rentals', icon: <CalendarClock className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
    { id: 'nav-swap-buy', label: 'Buy Used', fullName: 'Buy Pre-Owned', icon: <ShoppingBag className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  ],
};

export function buildHomeSubcategoryItems(
  activeTab: HomeSoftCategoryId = 'all'
): SoftSubcategoryItem[] {
  return HOME_SUBCATEGORIES_BY_TAB[activeTab] || HOME_SUBCATEGORIES_BY_TAB.all;
}

export type PlaytimeSoftTabId = 'playmates' | 'parks' | 'planner';

export const PLAYTIME_SOFT_CATEGORIES_META: Array<Omit<SoftCategoryItem, 'count'>> = [
  {
    id: 'playmates',
    label: 'Playmates',
    fullName: 'Find Playmates Nearby',
    description:
      'Pick an age group below to see verified families close to you, then say hi to arrange a safe playdate.',
    kicker: 'Verified parents nearby',
    themeBg: '#DAF0E0',
    themeBorder: 'rgba(29, 75, 50, 0.12)',
    themeAccent: '#1D4B32',
    ctaBg: '#1D4B32',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsAll,
    bannerPosition: 'object-[70%_center]',
    icon: <Users className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Browse kids',
  },
  {
    id: 'parks',
    label: 'Parks',
    fullName: 'Find a Park to Meet',
    description:
      'Browse family-friendly parks close to you, check who is visiting, and pick a safe spot to meet.',
    kicker: '140+ Bengaluru parks',
    themeBg: '#D8F0EA',
    themeBorder: 'rgba(23, 75, 66, 0.12)',
    themeAccent: '#174B42',
    ctaBg: '#174B42',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsActivities,
    bannerPosition: 'object-[70%_center]',
    icon: <Trees className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'See parks',
  },
  {
    id: 'planner',
    label: 'Plan Playdate',
    fullName: 'Plan a Playdate Together',
    description:
      'Choose a day, time, and spot to invite friends. You can also split paid venue costs if you like.',
    kicker: 'Simple group plans',
    themeBg: '#FCEFD8',
    themeBorder: 'rgba(94, 58, 18, 0.12)',
    themeAccent: '#5E3A12',
    ctaBg: '#5E3A12',
    ctaText: '#FFFFFF',
    bannerImage: heroEventsShortTerm,
    bannerPosition: 'object-[70%_center]',
    icon: <CalendarClock className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} />,
    ctaLabel: 'Start a plan',
  },
];

export function buildPlaytimeSoftCategories(
  counts?: Partial<Record<PlaytimeSoftTabId, number>>
): SoftCategoryItem[] {
  return PLAYTIME_SOFT_CATEGORIES_META.map((cat) => ({
    ...cat,
    count: counts?.[cat.id as PlaytimeSoftTabId],
  }));
}

export const PLAYTIME_QUICK_FILTER_SUBCATEGORIES: SoftSubcategoryItem[] = [
  { id: 'all', label: 'Everyone', fullName: 'Show all nearby kids', icon: <LayoutGrid className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  { id: 'closest', label: 'Closest', fullName: 'Within 1 km of you', icon: <MapPin className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  { id: 'Toddler', label: '0–2 yrs', fullName: 'Babies & toddlers', icon: <Baby className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  { id: 'Preschool', label: '3–4 yrs', fullName: 'Preschool kids', icon: <Puzzle className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  { id: 'Kindergarten', label: '5–6 yrs', fullName: 'Kindergarten kids', icon: <Palette className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
  { id: 'SchoolAge', label: '7+ yrs', fullName: 'School-age kids', icon: <Trophy className={SUBCAT_ICON_CLASS} strokeWidth={SUBCAT_STROKE} /> },
];


