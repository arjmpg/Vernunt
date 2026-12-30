import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bike,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Filter,
  Heart,
  Lock,
  MapPin,
  Palette,
  Puzzle,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trees,
  Users,
} from 'lucide-react';
import type { BangalorePark, ChildProfile, CommunityEvent } from '../../types.ts';
import type { StoreProduct } from '../../types/store.ts';
import type { GroupedSwapRentProduct } from '../swap/SwapRentProductPage.tsx';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.ts';
import { BANGALORE_PARKS } from '../../data/bangaloreParks.ts';
import type { LocalityItem } from '../../utils/geolocation.ts';
import { AreaExpandingNotice } from '../playmates/AreaExpandingNotice.tsx';

import heroPlaymatesParkImg from '../../assets/images/hero_playmates_park_1797941935305.jpg';
import heroOutdoorActivitiesImg from '../../assets/images/hero_outdoor_activities_1797941935710.jpg';
import heroCreativePlaydateImg from '../../assets/images/hero_creative_playdate_1797941934603.jpg';
import parkPlaygroundFeatureImg from '../../assets/images/park_playground_feature_1797941935075.jpg';
import parentCircleMeetupImg from '../../assets/images/parent_circle_meetup_1797941937185.jpg';

export const PLAYTIME_HERO_IMAGES = {
  playmatesPark: heroPlaymatesParkImg,
  outdoorActivities: heroOutdoorActivitiesImg,
  creativePlaydate: heroCreativePlaydateImg,
  parkPlayground: parkPlaygroundFeatureImg,
  parentCircle: parentCircleMeetupImg,
};

export interface PlaytimeGroupItem {
  id: string;
  title: string;
  ageSuitability: string;
  neighborhood: string;
  suggestedSchedule: string;
  confirmedCount: number;
  activityType: 'Park Play' | 'Sensory Circle' | 'Music & Rhymes' | 'Lego Builders';
  organizer: string;
}

export interface PlaytimeStoryItem {
  id: string;
  focus: string;
  childAge: string;
  title: string;
  quote: string;
  parents: string;
  outcome: string;
}

const PLAY_ACTIVITIES = [
  {
    id: 'act-park',
    title: 'Park & Playground Play',
    ageRange: '1–8 yrs',
    description: 'Swings, slides, sandpits, and evening lawn play with nearby kids.',
    image: parkPlaygroundFeatureImg,
    target: 'parks' as const,
    icon: Trees,
  },
  {
    id: 'act-cycling',
    title: 'Cycling & Scooters',
    ageRange: '3–10 yrs',
    description: 'Safe morning rides on shaded park loops and gated pathways.',
    image: heroOutdoorActivitiesImg,
    target: 'playmates' as const,
    icon: Bike,
  },
  {
    id: 'act-creative',
    title: 'Art, Craft & Clay',
    ageRange: '2–8 yrs',
    description: 'Screen-free drawing mats, origami, and messy sensory mornings.',
    image: heroCreativePlaydateImg,
    target: 'playmates' as const,
    icon: Palette,
  },
  {
    id: 'act-games',
    title: 'Blocks, Lego & Board Games',
    ageRange: '3–9 yrs',
    description: 'Small home or clubhouse circles that build sharing and focus.',
    image: heroPlaymatesParkImg,
    target: 'playmates' as const,
    icon: Puzzle,
  },
  {
    id: 'act-stories',
    title: 'Storytime & Parent Circles',
    ageRange: '0–6 yrs',
    description: 'Sunday blanket picnics with picture books and songs for toddlers.',
    image: parentCircleMeetupImg,
    target: 'groups' as const,
    icon: BookOpen,
  },
];

const PARENT_STORIES: PlaytimeStoryItem[] = [
  {
    id: 'story-kabir',
    focus: 'Social Skills & Sharing',
    childAge: '5 yrs',
    title: 'From Shy Hesitation to Sharing Wooden Trains',
    quote:
      'Kabir was very shy around unfamiliar kids and held onto his toys tightly. After two weekend playdates at Wipro Park arranged on Vernunt, he offered his train track to another boy saying, “We can connect our bridges!” Watching him make friends comfortably without tears meant the world to us.',
    parents: 'Pooja & Ashwin · Koramangala',
    outcome: 'Natural sharing & confidence',
  },
  {
    id: 'story-ananya',
    focus: 'Empathy & Kindness',
    childAge: '4 yrs',
    title: 'Noticing Big Feelings and Comforting a Friend',
    quote:
      'Ananya had difficulty understanding when peers felt sad. During an afternoon sensory play session with neighborhood toddlers, a little friend dropped her chalk. Ananya gently patted her arm and asked, “Are you okay? We can draw together.” Real playtime taught her kindness far better than any screen.',
    parents: 'Radhika & Aditya · HSR Layout',
    outcome: 'Gentle empathy in action',
  },
  {
    id: 'story-reyansh',
    focus: 'Turn-Taking & Listening',
    childAge: '6 yrs',
    title: 'Waiting Patiently and Cheering for Teammates',
    quote:
      'Reyansh used to interrupt constantly or get frustrated if he wasn’t first in line. Joining neighborhood board games and obstacle tag circles helped him learn patient turn-taking. He now listens carefully to rules and claps happily when others take their turn.',
    parents: 'Meera & Vikram · Indiranagar',
    outcome: 'Patience & team focus',
  },
  {
    id: 'story-rhea',
    focus: 'Calm Transitions',
    childAge: '3 yrs',
    title: 'Calm Breaths Replaced Playground Meltdowns',
    quote:
      'Leaving the park used to trigger 15-minute meltdowns for our toddler Rhea. During a local parents meetup, she saw an older buddy take deep belly breaths to wind down. Now she holds our hands and takes three slow breaths together instead of crying.',
    parents: 'Sneha & Rohan · Whitefield',
    outcome: 'Self-soothing & calm play',
  },
];

function computeDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function scrollCarousel(ref: React.RefObject<HTMLDivElement | null>, offset: number) {
  ref.current?.scrollBy({ left: offset, behavior: 'smooth' });
}

interface CarouselArrowsProps {
  onPrev: () => void;
  onNext: () => void;
  labelPrefix: string;
}

const CarouselArrows: React.FC<CarouselArrowsProps> = ({ onPrev, onNext, labelPrefix }) => (
  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
    <button
      type="button"
      onClick={onPrev}
      aria-label={`Scroll ${labelPrefix} left`}
      className="w-9 h-9 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 flex items-center justify-center transition cursor-pointer"
    >
      <ChevronLeft className="w-4 h-4" />
    </button>
    <button
      type="button"
      onClick={onNext}
      aria-label={`Scroll ${labelPrefix} right`}
      className="w-9 h-9 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 flex items-center justify-center transition cursor-pointer"
    >
      <ChevronRight className="w-4 h-4" />
    </button>
  </div>
);

export interface PlaytimeHomeSectionsProps {
  userProfile: ChildProfile | null;
  isVerifiedUser: boolean;
  selectedLocality: LocalityItem;
  nearestPlaymates: ChildProfile[];
  playtimeGroups: PlaytimeGroupItem[];
  events: CommunityEvent[];
  topSellingProducts: StoreProduct[];
  newProductsList: StoreProduct[];
  discountedProducts: StoreProduct[];
  groupedSwapRentProducts: GroupedSwapRentProduct[];
  isLoadingSwapRent: boolean;
  wishlist: string[];
  onToggleWishlist: (productId: string, e: React.MouseEvent) => void;
  onAddToCart: (product: StoreProduct, e: React.MouseEvent) => void;
  onOpenPlaymates?: (playmateId?: string) => void;
  onSelectPlaymate?: (playmate: ChildProfile) => void;
  onOpenParks?: () => void;
  onOpenGroups?: () => void;
  onOpenCommunity?: () => void;
  onOpenEvents?: (eventIdOrCategory?: string) => void;
  onOpenStore?: (categoryOrProductId?: string) => void;
  onOpenSwapRent?: (productGroupKey?: string) => void;
  onOpenAuthModal?: () => void;
  onStartSignUp: (
    role: 'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Influencer' | 'Vendor'
  ) => void;
  onShowToast: (msg: string) => void;
  hideQuickActions?: boolean;
}

type AgeFilterId = 'all' | '0-3' | '3-5' | '5-8' | '8+';
type BeyondTabId = 'events' | 'store' | 'swap' | 'deals';

export const PlaytimeHomeSections: React.FC<PlaytimeHomeSectionsProps> = ({
  userProfile,
  isVerifiedUser,
  selectedLocality,
  nearestPlaymates,
  playtimeGroups,
  events,
  topSellingProducts,
  newProductsList,
  discountedProducts,
  groupedSwapRentProducts,
  isLoadingSwapRent,
  wishlist,
  onToggleWishlist,
  onAddToCart,
  onOpenPlaymates,
  onSelectPlaymate,
  onOpenParks,
  onOpenGroups,
  onOpenCommunity,
  onOpenEvents,
  onOpenStore,
  onOpenSwapRent,
  onOpenAuthModal,
  onStartSignUp,
  onShowToast,
  hideQuickActions = false,
}) => {
  const [ageFilter, setAgeFilter] = useState<AgeFilterId>('all');
  const [showAgeFilter, setShowAgeFilter] = useState<boolean>(false);
  const [beyondTab, setBeyondTab] = useState<BeyondTabId>('events');

  const playmatesRef = useRef<HTMLDivElement>(null);
  const activitiesRef = useRef<HTMLDivElement>(null);
  const parksRef = useRef<HTMLDivElement>(null);
  const circlesRef = useRef<HTMLDivElement>(null);
  const storiesRef = useRef<HTMLDivElement>(null);
  const beyondRef = useRef<HTMLDivElement>(null);

  const userLat = selectedLocality?.lat ?? 12.9716;
  const userLng = selectedLocality?.lng ?? 77.5946;

  const { filteredPlaymates, hasNearbyFamilies } = useMemo(() => {
    const base = nearestPlaymates.map((mate, idx) => {
      const lat = mate.location?.lat ?? (mate as { lat?: number }).lat ?? 12.9716;
      const lng = mate.location?.lng ?? (mate as { lng?: number }).lng ?? 77.5946;
      const fallbackAges = [5, 7, 4, 6, 8, 3, 5, 6, 4, 7];
      const age =
        typeof mate.childAge === 'number' && !Number.isNaN(mate.childAge) && mate.childAge > 0
          ? mate.childAge
          : fallbackAges[idx % fallbackAges.length];
      const distanceKm = computeDistanceKm(userLat, userLng, lat, lng);
      return { mate, age, distanceKm };
    });

    const nearbyPool = base.filter(({ distanceKm }) => distanceKm <= 25);
    const hasNearby = nearbyPool.length > 0;

    const matched = nearbyPool.filter(({ age }) => {
      if (ageFilter === '0-3') return age <= 3;
      if (ageFilter === '3-5') return age >= 3 && age <= 5;
      if (ageFilter === '5-8') return age >= 5 && age <= 8;
      if (ageFilter === '8+') return age >= 8;
      return true;
    });

    return {
      filteredPlaymates: (matched.length > 0 ? matched : nearbyPool).slice(0, 12),
      hasNearbyFamilies: hasNearby,
    };
  }, [nearestPlaymates, ageFilter, userLat, userLng]);

  const nearestParks = useMemo<Array<{ park: BangalorePark; distanceKm: number }>>(() => {
    return [...(BANGALORE_PARKS || [])]
      .map((park) => ({
        park,
        distanceKm: computeDistanceKm(userLat, userLng, park.lat, park.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 8);
  }, [userLat, userLng]);

  const storeCarouselItems = useMemo(() => {
    const seen = new Set<string>();
    const combined: StoreProduct[] = [];
    for (const item of [...topSellingProducts, ...newProductsList]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
      if (combined.length >= 8) break;
    }
    return combined;
  }, [topSellingProducts, newProductsList]);

  const parkPreviewImages = [
    parkPlaygroundFeatureImg,
    heroPlaymatesParkImg,
    heroOutdoorActivitiesImg,
    parentCircleMeetupImg,
  ];

  const handleConnectClick = (mate: ChildProfile) => {
    if (isVerifiedUser) {
      if (onSelectPlaymate) onSelectPlaymate(mate);
      else onOpenPlaymates?.(mate.id);
      return;
    }
    if (!userProfile) {
      if (onOpenAuthModal) onOpenAuthModal();
      else onStartSignUp('Parent');
      return;
    }
    onShowToast(
      userProfile.kycStatus === 'pending' || userProfile.aadhaarDocName
        ? 'Your parent verification is under review. Playmate connect unlocks once approved.'
        : 'Complete parent verification to message and schedule safe playdates.'
    );
  };

  return (
    <div className="space-y-10 sm:space-y-14">
      {/* ================================================================= */}
      {/* PLAYTIME-FIRST QUICK NAVIGATION STRIP                              */}
      {/* ================================================================= */}
      {!hideQuickActions && (
      <section id="section-hero-categories" aria-label="Quick Playtime Actions" className="pt-1">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => onOpenPlaymates?.()}
            className="group flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-indigo-300 p-3.5 sm:px-4 sm:py-3.5 text-left transition cursor-pointer min-h-[84px] sm:min-h-[68px]"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] sm:text-sm font-bold text-slate-900 leading-snug group-hover:text-indigo-700 transition">
                Find Playmates
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-snug mt-0.5 tabular-nums">
                {nearestPlaymates.length} families near {selectedLocality.name}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenParks?.()}
            className="group flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-emerald-300 p-3.5 sm:px-4 sm:py-3.5 text-left transition cursor-pointer min-h-[84px] sm:min-h-[68px]"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Trees className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] sm:text-sm font-bold text-slate-900 leading-snug group-hover:text-emerald-700 transition">
                Nearby Parks
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-snug mt-0.5 tabular-nums">
                {BANGALORE_PARKS.length}+ verified play spaces
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenGroups?.()}
            className="group flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-rose-300 p-3.5 sm:px-4 sm:py-3.5 text-left transition cursor-pointer min-h-[84px] sm:min-h-[68px]"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] sm:text-sm font-bold text-slate-900 leading-snug group-hover:text-rose-600 transition">
                Play Circles
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-snug mt-0.5">
                Weekend parent meetups
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('section-beyond-playtime');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
              else onOpenStore?.();
            }}
            className="group flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-amber-300 p-3.5 sm:px-4 sm:py-3.5 text-left transition cursor-pointer min-h-[84px] sm:min-h-[68px]"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] sm:text-sm font-bold text-slate-900 leading-snug group-hover:text-amber-700 transition">
                Events &amp; Essentials
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-snug mt-0.5">
                Workshops, shop &amp; swap
              </p>
            </div>
          </button>
        </div>
      </section>
      )}

      {/* ================================================================= */}
      {/* 1. CORE PLAYTIME SECTION — NEARBY VERIFIED PLAYMATES CAROUSEL     */}
      {/* ================================================================= */}
      <section id="section-playmates" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
              Kids Playtime Partners Near {selectedLocality.name}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Verified neighborhood families matched by age, interests, and nearby parks
            </p>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3">
            <button
              type="button"
              onClick={() => onOpenPlaymates?.()}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-indigo-700 hover:text-indigo-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View all ({nearestPlaymates.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <CarouselArrows
              labelPrefix="playmates"
              onPrev={() => scrollCarousel(playmatesRef, -340)}
              onNext={() => scrollCarousel(playmatesRef, 340)}
            />
          </div>
        </div>

        {/* Collapsible Age Filter Controls (hidden by default; expands on demand) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setShowAgeFilter((prev) => !prev)}
              aria-expanded={showAgeFilter}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-extrabold text-slate-800 transition cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5 text-slate-600" />
              <span>Filter by Age</span>
              {ageFilter !== 'all' && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                  {ageFilter}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                  showAgeFilter ? 'rotate-180' : ''
                }`}
              />
            </button>

            <span className="text-xs text-slate-500">
              Parent-verified network · Approximate distance shown for safety
            </span>
          </div>

          {showAgeFilter && (
            <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl overflow-x-auto no-scrollbar w-fit max-w-full">
              {(
                [
                  { id: 'all', label: 'All Ages' },
                  { id: '0-3', label: '0–3 yrs' },
                  { id: '3-5', label: '3–5 yrs' },
                  { id: '5-8', label: '5–8 yrs' },
                  { id: '8+', label: '8+ yrs' },
                ] as Array<{ id: AgeFilterId; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAgeFilter(opt.id)}
                  className={`px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                    ageFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Privacy / KYC Gate Banner */}
        {!userProfile ? (
          <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
              <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                Sign in to unlock full neighborhood profiles and message verified parents directly.
              </span>
            </div>
            <button
              type="button"
              onClick={() => (onOpenAuthModal ? onOpenAuthModal() : onStartSignUp('Parent'))}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              Sign in to Connect
            </button>
          </div>
        ) : !isVerifiedUser ? (
          <div className="bg-white border border-rose-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-800">
              <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {userProfile.aadhaarDocName || userProfile.kycStatus === 'pending'
                  ? 'Parent verification is under review. Profiles unlock as soon as approved.'
                  : 'Complete parent verification to unlock child names, photos, and playdate chat.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => (onOpenAuthModal ? onOpenAuthModal() : onStartSignUp('Parent'))}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              {userProfile.aadhaarDocName || userProfile.kycStatus === 'pending'
                ? 'View Status'
                : 'Verify Profile'}
            </button>
          </div>
        ) : null}

        {/* Smooth Horizontal Playmates Carousel or Warm Unserved-Area Notice */}
        {!hasNearbyFamilies ? (
          <AreaExpandingNotice
            areaName={selectedLocality.name}
            cityName={selectedLocality.city}
            locality={selectedLocality}
            userProfile={userProfile}
            onExploreEvents={() => onOpenEvents?.()}
            onExploreShop={() => onOpenStore?.()}
            onShowToast={onShowToast}
            compact
          />
        ) : (
        <div
          ref={playmatesRef}
          className="flex items-stretch gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2"
        >
          {filteredPlaymates.map(({ mate, age, distanceKm }, idx) => {
            const avatarTints = [
              'bg-indigo-100 text-indigo-800',
              'bg-rose-100 text-rose-800',
              'bg-emerald-100 text-emerald-800',
              'bg-amber-100 text-amber-800',
            ];
            const avatarTint = avatarTints[idx % avatarTints.length];
            const rawArea =
              mate.neighbourhood || mate.area || mate.location?.address || selectedLocality.name;
            const shortArea = String(rawArea).split(',')[0].trim() || selectedLocality.name;
            const displayName =
              isVerifiedUser || userProfile
                ? `${mate.childName || `Playmate ${idx + 1}`}`
                : 'Verified Playmate';
            const interestsText =
              mate.interests && mate.interests.length > 0
                ? mate.interests.slice(0, 3).join(' · ')
                : 'Park Play · Blocks · Drawing';
            const distLabel =
              distanceKm < 0.8 ? 'Within 1 km' : `${Math.min(distanceKm, 25).toFixed(1)} km away`;

            return (
              <article
                key={mate.id}
                onClick={() => handleConnectClick(mate)}
                className="w-[240px] sm:w-[270px] shrink-0 snap-start bg-white rounded-2xl border border-slate-200/90 hover:border-indigo-300 p-4 flex flex-col justify-between gap-4 transition cursor-pointer group"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-14 h-14 rounded-2xl overflow-hidden flex items-center justify-center font-extrabold text-lg shrink-0 ${avatarTint}`}
                    >
                      {isVerifiedUser && mate.photoUrl ? (
                        <img
                          src={mate.photoUrl}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{displayName.charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 leading-snug group-hover:text-indigo-700 transition">
                        {displayName}, <span className="tabular-nums">{age}</span>
                      </h3>
                      <p className="text-xs text-slate-500 leading-snug mt-0.5 tabular-nums">
                        {shortArea} · {distLabel}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <p className="text-xs text-slate-700 font-medium line-clamp-1">
                      {interestsText}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {mate.playStyle || 'Outdoor & creative play'} · Verified parent
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleConnectClick(mate);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 min-h-[42px] cursor-pointer active:scale-[0.98]"
                >
                  {!isVerifiedUser && <Lock className="w-3.5 h-3.5 text-white/85" />}
                  <span>{isVerifiedUser ? 'Connect for Playdate' : 'Unlock & Connect'}</span>
                </button>
              </article>
            );
          })}

          {/* End card to open full Playtime Radar */}
          <button
            type="button"
            onClick={() => onOpenPlaymates?.()}
            className="w-[200px] sm:w-[220px] shrink-0 snap-start rounded-2xl bg-indigo-50/70 hover:bg-indigo-50 border border-indigo-200/80 p-5 flex flex-col items-center justify-center text-center gap-3 transition cursor-pointer group"
          >
            <div className="w-12 h-12 rounded-2xl bg-white text-indigo-700 flex items-center justify-center border border-indigo-100 group-hover:scale-105 transition">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">See All Playmates</p>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                Browse {nearestPlaymates.length} families on the radar
              </p>
            </div>
          </button>
        </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* 2. PLAY BY INTEREST & ACTIVITY CAROUSEL                           */}
      {/* ================================================================= */}
      <section id="section-play-activities" className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Match by How Your Child Loves to Play
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Pick a favorite activity to find families and spaces that fit
            </p>
          </div>
          <CarouselArrows
            labelPrefix="play activities"
            onPrev={() => scrollCarousel(activitiesRef, -320)}
            onNext={() => scrollCarousel(activitiesRef, 320)}
          />
        </div>

        <div
          ref={activitiesRef}
          className="flex items-stretch gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2"
        >
          {PLAY_ACTIVITIES.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  if (act.target === 'parks') onOpenParks?.();
                  else if (act.target === 'groups') onOpenGroups?.();
                  else onOpenPlaymates?.();
                }}
                className="w-[245px] sm:w-[275px] shrink-0 snap-start bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 overflow-hidden text-left flex flex-col justify-between transition group cursor-pointer"
              >
                <div className="relative h-36 w-full bg-slate-100 overflow-hidden">
                  <img
                    src={act.image}
                    alt={act.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <span className="absolute bottom-2.5 left-3 text-xs font-bold text-white">
                    Ages {act.ageRange}
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="text-sm font-bold text-slate-900 leading-snug group-hover:text-rose-600 transition">
                        {act.title}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {act.description}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1 group-hover:text-rose-600 transition">
                    Find buddies <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. HOW SAFE PLAYDATES WORK + NEAREST PARKS CAROUSEL               */}
      {/* ================================================================= */}
      <section id="section-play-parks" className="space-y-6">
        {/* Clean 3-Step Trust Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 py-5 px-5 sm:px-7 rounded-2xl bg-white border border-slate-200/90">
          <div className="space-y-1">
            <p className="text-xs font-bold text-indigo-700 tabular-nums">01. Parent Verification</p>
            <h3 className="text-sm font-bold text-slate-900">Real neighborhood families</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every parent verifies identity before unlocking child names, photos, or direct chat.
            </p>
          </div>
          <div className="space-y-1 md:border-l md:border-slate-100 md:pl-6">
            <p className="text-xs font-bold text-emerald-700 tabular-nums">02. Match by Age &amp; Park</p>
            <h3 className="text-sm font-bold text-slate-900">Short, easy meetups nearby</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Filter by age group and shared hobbies, then pick a shaded public park close to home.
            </p>
          </div>
          <div className="space-y-1 md:border-l md:border-slate-100 md:pl-6">
            <p className="text-xs font-bold text-rose-600 tabular-nums">03. Supervised Playdates</p>
            <h3 className="text-sm font-bold text-slate-900">Less screen time, real friends</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Parents stay together, coordinate timing in chat, and build lasting local friendships.
            </p>
          </div>
        </div>

        {/* Nearest Family Parks Carousel */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                Best Parks for Playdates Near You
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
                Sorted closest to {selectedLocality.name} · {BANGALORE_PARKS.length}+ verified parks across Bengaluru
              </p>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-3">
              <button
                type="button"
                onClick={() => onOpenParks?.()}
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-emerald-700 hover:text-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explore all parks</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <CarouselArrows
                labelPrefix="parks"
                onPrev={() => scrollCarousel(parksRef, -320)}
                onNext={() => scrollCarousel(parksRef, 320)}
              />
            </div>
          </div>

          <div
            ref={parksRef}
            className="flex items-stretch gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2"
          >
            {nearestParks.map(({ park, distanceKm }, idx) => (
              <article
                key={park.id}
                onClick={() => onOpenParks?.()}
                className="w-[260px] sm:w-[290px] shrink-0 snap-start bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 overflow-hidden flex flex-col justify-between transition cursor-pointer group"
              >
                <div className="relative h-36 w-full overflow-hidden bg-emerald-50">
                  <img
                    src={parkPreviewImages[idx % parkPreviewImages.length]}
                    alt={park.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                  <p className="absolute bottom-2.5 left-3 right-3 text-xs font-semibold text-white truncate tabular-nums">
                    {park.locality} · {distanceKm.toFixed(1)} km away
                  </p>
                </div>

                <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-500 truncate">
                      {park.zone} Bengaluru · {park.entryFee?.split('(')[0].trim() || 'Free entry'}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug group-hover:text-emerald-700 transition line-clamp-2">
                      {park.name}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {(park.facilities || []).slice(0, 4).join(' · ')}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700">
                    <span>Plan park meetup</span>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition" />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. PLAYTIME CIRCLES & COMMUNITY MEETUPS CAROUSEL                  */}
      {/* ================================================================= */}
      <section id="section-community" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Neighborhood Playtime Circles
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Join recurring weekend park clubs, sensory groups, and parent meetups near you
            </p>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <button
              type="button"
              onClick={() => (onOpenGroups ? onOpenGroups() : onOpenCommunity?.())}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-rose-600 hover:text-rose-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Explore all circles</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <CarouselArrows
              labelPrefix="playtime circles"
              onPrev={() => scrollCarousel(circlesRef, -320)}
              onNext={() => scrollCarousel(circlesRef, 320)}
            />
          </div>
        </div>

        <div
          ref={circlesRef}
          className="flex items-stretch gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2"
        >
          {/* Editorial Lead Card with Real Community Photo */}
          <article
            onClick={() => (onOpenGroups ? onOpenGroups() : onOpenCommunity?.())}
            className="w-[290px] sm:w-[330px] shrink-0 snap-start rounded-2xl overflow-hidden relative min-h-[230px] flex flex-col justify-end p-5 text-white cursor-pointer group"
          >
            <img
              src={parentCircleMeetupImg}
              alt="Neighborhood parents reading and playing with toddlers in a sunny park"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
            <div className="relative z-10 space-y-2">
              <p className="text-xs font-semibold text-white/90">Weekend Community</p>
              <h3 className="text-lg font-bold leading-snug">
                Start or join a Sunday morning play circle in your layout
              </h3>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 pt-1">
                Browse circles <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </article>

          {playtimeGroups.map((grp) => (
            <article
              key={grp.id}
              onClick={() => onOpenGroups?.()}
              className="w-[270px] sm:w-[300px] shrink-0 snap-start bg-white rounded-2xl border border-slate-200/90 hover:border-rose-300 p-5 flex flex-col justify-between gap-4 transition cursor-pointer group"
            >
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500">
                  {grp.activityType} · {grp.ageSuitability}
                </p>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-rose-600 transition leading-snug">
                  {grp.title}
                </h3>
                <div className="space-y-1.5 text-xs text-slate-600 pt-1">
                  <div className="flex items-center gap-2 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{grp.neighborhood}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{grp.suggestedSchedule}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate tabular-nums">
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{grp.confirmedCount} families joined</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 truncate">{grp.organizer}</span>
                <span className="px-3.5 py-2 rounded-xl bg-rose-600 group-hover:bg-rose-700 text-white text-xs font-bold shrink-0 transition">
                  Join
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 5. REAL PARENT STORIES CAROUSEL                                   */}
      {/* ================================================================= */}
      <section id="section-parent-growth-stories" className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Real Stories from Playdate Families
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              How regular local playtime builds empathy, sharing, and calmer evenings
            </p>
          </div>
          <CarouselArrows
            labelPrefix="parent stories"
            onPrev={() => scrollCarousel(storiesRef, -340)}
            onNext={() => scrollCarousel(storiesRef, 340)}
          />
        </div>

        <div
          ref={storiesRef}
          className="flex items-stretch gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2"
        >
          {PARENT_STORIES.map((story) => (
            <article
              key={story.id}
              className="w-[84vw] max-w-[340px] sm:w-[340px] shrink-0 snap-start bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <p className="text-xs text-slate-500">
                  {story.focus} · {story.childAge}
                </p>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                  {story.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  &ldquo;{story.quote}&rdquo;
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 truncate">{story.parents}</span>
                <span className="text-emerald-700 font-medium shrink-0">{story.outcome}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 6. BEYOND PLAYTIME (~25%): EVENTS, SHOP, SWAP/RENT & DEALS        */}
      {/* Compact single tabbed carousel so playtime stays the hero         */}
      {/* ================================================================= */}
      <section
        id="section-beyond-playtime"
        className="rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-7 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500">
              More on Vernunt · Optional extras for families
            </p>
            <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Events, Kids Store &amp; Swap / Rent
            </h2>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-3 flex-wrap">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'events', label: 'Events & Classes' },
                  { id: 'store', label: 'Kids Store' },
                  { id: 'swap', label: 'Swap & Rent' },
                  { id: 'deals', label: 'Deals' },
                ] as Array<{ id: BeyondTabId; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setBeyondTab(tab.id);
                    beyondRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                  className={`px-3 py-2 text-xs font-bold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                    beyondTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <CarouselArrows
              labelPrefix="more highlights"
              onPrev={() => scrollCarousel(beyondRef, -300)}
              onNext={() => scrollCarousel(beyondRef, 300)}
            />
          </div>
        </div>

        {/* Active Tab Carousel */}
        <div
          ref={beyondRef}
          className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-1"
        >
          {beyondTab === 'events' &&
            events.slice(0, 8).map((evt) => {
              const isFree = evt.ticketPrice === 0;
              return (
                <article
                  key={evt.id}
                  onClick={() => onOpenEvents?.(evt.id)}
                  className="w-[235px] sm:w-[260px] shrink-0 snap-start rounded-2xl border border-slate-200/80 hover:border-slate-300 p-3 flex flex-col justify-between gap-3 transition cursor-pointer group"
                >
                  <div className="space-y-2">
                    <div className="relative h-28 w-full rounded-xl bg-slate-100 overflow-hidden">
                      {evt.photoUrl ? (
                        <img
                          src={evt.photoUrl}
                          alt={evt.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Calendar className="w-7 h-7" />
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate tabular-nums">
                      {evt.category} · {isFree ? 'Free' : `₹${evt.ticketPrice}`}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-indigo-700 transition">
                      {evt.title}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">
                      {evt.date} · {evt.location}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-indigo-700 inline-flex items-center gap-1 pt-2 border-t border-slate-100">
                    {isFree ? 'Join free' : 'View details'} <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </article>
              );
            })}

          {beyondTab === 'store' &&
            storeCarouselItems.map((product) => {
              const isWish = wishlist.includes(product.id);
              return (
                <article
                  key={product.id}
                  onClick={() => onOpenStore?.(product.id)}
                  className="w-[185px] sm:w-[220px] shrink-0 snap-start rounded-2xl border border-slate-200/80 hover:border-slate-300 p-3 flex flex-col justify-between gap-2.5 transition cursor-pointer group"
                >
                  <div className="space-y-2">
                    <div className="relative aspect-square rounded-xl bg-slate-50 overflow-hidden">
                      {product.featuredImage ? (
                        <img
                          src={getOptimizedImageUrl(product.featuredImage, 360, 80)}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          onError={(e) => {
                            const imgEl = e.currentTarget;
                            if (
                              imgEl.dataset.fallbackApplied !== '1' &&
                              product.featuredImage &&
                              imgEl.src !== product.featuredImage
                            ) {
                              imgEl.dataset.fallbackApplied = '1';
                              imgEl.src = product.featuredImage;
                            } else {
                              imgEl.style.display = 'none';
                            }
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <ShoppingBag className="w-7 h-7" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={(e) => onToggleWishlist(product.id, e)}
                        aria-label="Save to wishlist"
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-500 hover:text-rose-500 flex items-center justify-center transition cursor-pointer"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isWish ? 'fill-rose-500 text-rose-500' : ''}`} />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{product.brand || 'Vernunt'}</p>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                      {product.name}
                    </h3>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-extrabold text-slate-900 tabular-nums">
                        ₹{product.price.toLocaleString('en-IN')}
                      </span>
                      {product.regularPrice > product.price && (
                        <span className="text-slate-400 line-through tabular-nums">
                          ₹{product.regularPrice.toLocaleString('en-IN')}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-0.5 text-slate-500 ml-auto tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {product.rating || 4.8}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      if (product.isServiceBookingProduct) {
                        e.stopPropagation();
                        onOpenStore?.(product.id);
                        return;
                      }
                      onAddToCart(product, e);
                    }}
                    className="w-full py-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-800 text-xs font-bold transition cursor-pointer"
                  >
                    {product.isServiceBookingProduct ? 'Book Now' : 'Add to Cart'}
                  </button>
                </article>
              );
            })}

          {beyondTab === 'swap' && (
            <>
              {isLoadingSwapRent ? (
                [1, 2, 3].map((n) => (
                  <div
                    key={`sr-sk-${n}`}
                    className="w-[190px] sm:w-[220px] shrink-0 snap-start rounded-2xl border border-slate-200/80 p-3 space-y-2.5 animate-pulse"
                  >
                    <div className="aspect-square rounded-xl bg-slate-100" />
                    <div className="h-3 w-20 bg-slate-100 rounded" />
                    <div className="h-4 w-3/4 bg-slate-100 rounded" />
                  </div>
                ))
              ) : groupedSwapRentProducts.length > 0 ? (
                groupedSwapRentProducts.map((group) => {
                  const modeLabel =
                    group.hasSwap && group.hasRent
                      ? 'Swap · Rent'
                      : group.hasSwap
                      ? 'Swap'
                      : group.hasRent
                      ? 'Rent'
                      : 'Pre-Loved';
                  return (
                    <article
                      key={group.groupKey}
                      onClick={() => onOpenSwapRent?.(group.groupKey)}
                      className="w-[185px] sm:w-[220px] shrink-0 snap-start rounded-2xl border border-slate-200/80 hover:border-emerald-300 p-3 flex flex-col justify-between gap-2.5 transition cursor-pointer group"
                    >
                      <div className="space-y-2">
                        <div className="aspect-square rounded-xl bg-slate-50 overflow-hidden">
                          {group.leadQuote.imageUrl ? (
                            <img
                              src={group.leadQuote.imageUrl}
                              alt={group.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                              <ArrowLeftRight className="w-7 h-7" />
                            </div>
                          )}
                        </div>
                        <p className="text-[11px] text-emerald-700 font-medium truncate">
                          {modeLabel} · {group.ageGroup}
                        </p>
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {group.title}
                        </h3>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {group.hasRent && group.lowestRentPrice !== null
                            ? `Rent from ₹${group.lowestRentPrice.toLocaleString('en-IN')}`
                            : group.hasBuy && group.lowestBuyPrice !== null
                            ? `Buy from ₹${group.lowestBuyPrice.toLocaleString('en-IN')}`
                            : 'Zero seller fee'}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-emerald-700 pt-2 border-t border-slate-100 inline-flex items-center gap-1">
                        Explore <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </article>
                  );
                })
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenSwapRent?.()}
                  className="w-full rounded-2xl border border-slate-200 p-5 flex items-center justify-between gap-4 text-left hover:border-emerald-300 transition cursor-pointer"
                >
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Swap, rent, or list outgrown kids gear for free
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      0% listing charges for families across Bengaluru
                    </p>
                  </div>
                  <span className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold shrink-0">
                    Open Portal
                  </span>
                </button>
              )}
            </>
          )}

          {beyondTab === 'deals' &&
            discountedProducts.map((p) => {
              const pct =
                p.discountPercentage ||
                Math.round(((p.regularPrice - p.price) / p.regularPrice) * 100);
              return (
                <article
                  key={`deal-${p.id}`}
                  onClick={() => onOpenStore?.(p.id)}
                  className="w-[185px] sm:w-[220px] shrink-0 snap-start rounded-2xl border border-slate-200/80 hover:border-amber-300 p-3 flex flex-col justify-between gap-2.5 transition cursor-pointer group"
                >
                  <div className="space-y-2">
                    <div className="aspect-square rounded-xl bg-slate-50 overflow-hidden">
                      <img
                        src={p.featuredImage}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    </div>
                    <p className="text-[11px] text-amber-700 font-semibold tabular-nums">
                      Save {pct}% · {p.brand || 'Vernunt'}
                    </p>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                      {p.name}
                    </h3>
                    <div className="flex items-baseline gap-2 text-xs tabular-nums">
                      <span className="font-extrabold text-slate-900">
                        ₹{p.price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-slate-400 line-through">
                        ₹{p.regularPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => onAddToCart(p, e)}
                    className="w-full py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition cursor-pointer"
                  >
                    Grab Deal
                  </button>
                </article>
              );
            })}
        </div>

        {/* Quiet 3-column jump row for secondary areas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onOpenEvents?.()}
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-left transition cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">Weekend Events &amp; Classes</p>
              <p className="text-[11px] text-slate-500 truncate tabular-nums">
                {events.length} upcoming workshops
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onOpenStore?.()}
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-left transition cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">Vernunt Kids Store</p>
              <p className="text-[11px] text-slate-500 truncate">
                Montessori toys &amp; daily essentials
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onOpenSwapRent?.()}
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-left transition cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">Swap &amp; Rent Toys</p>
              <p className="text-[11px] text-slate-500 truncate">
                Zero seller fee in Bengaluru
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      </section>
    </div>
  );
};

export default PlaytimeHomeSections;
