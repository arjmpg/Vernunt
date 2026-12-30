import React, { useMemo, useState } from 'react';
import { BellRing, Calendar, CheckCircle2, MapPin, RotateCcw, Share2, ShoppingBag, Sparkles, Trees } from 'lucide-react';
import type { ChildProfile } from '../../types.ts';
import { reportNonBangaloreVisit, type LocalityItem } from '../../utils/geolocation.ts';

const WAITLIST_STORAGE_KEY = 'vernunt_playmates_waitlist_areas';

const EXPANDING_TAGLINES = [
  'Every great neighborhood starts with its first family.',
  'Good things are coming to your street — you are first in line!',
  'Big friendships grow from small beginnings.',
];

function getSavedWaitlistAreas(): string[] {
  try {
    const raw = localStorage.getItem(WAITLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveWaitlistArea(areaKey: string) {
  try {
    const existing = getSavedWaitlistAreas();
    if (!existing.includes(areaKey)) {
      localStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify([...existing, areaKey]));
    }
  } catch {
    // ignore storage quota errors
  }
}

export interface AreaExpandingNoticeProps {
  areaName: string;
  cityName?: string;
  locality?: LocalityItem;
  userProfile?: ChildProfile | null;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onExploreEvents?: () => void;
  onExploreParks?: () => void;
  onExploreShop?: () => void;
  onShowToast?: (msg: string) => void;
  compact?: boolean;
}

export const AreaExpandingNotice: React.FC<AreaExpandingNoticeProps> = ({
  areaName,
  cityName,
  locality,
  userProfile,
  hasActiveFilters = false,
  onResetFilters,
  onExploreEvents,
  onExploreParks,
  onExploreShop,
  onShowToast,
  compact = false,
}) => {
  const cleanArea = (areaName || cityName || 'your area').trim();
  const areaKey = cleanArea.toLowerCase();

  const [notifiedAreas, setNotifiedAreas] = useState<string[]>(() => getSavedWaitlistAreas());
  const [submitting, setSubmitting] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const isNotified = notifiedAreas.includes(areaKey);

  const tagline = useMemo(() => {
    const hash = cleanArea.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return EXPANDING_TAGLINES[hash % EXPANDING_TAGLINES.length];
  }, [cleanArea]);

  const handleNotifyMe = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const resolvedLocality: LocalityItem = locality || {
        name: cleanArea,
        city: cityName || cleanArea,
        state: userProfile?.state || 'Karnataka',
        country: 'India',
        pincode: userProfile?.pincode || '',
        lat: userProfile?.location?.lat ?? 12.9716,
        lng: userProfile?.location?.lng ?? 77.5946,
      };
      await reportNonBangaloreVisit(resolvedLocality, {
        source: 'notify_waitlist',
        userId: userProfile?.id || undefined,
        userName: userProfile?.parentName || undefined,
        userEmail: userProfile?.email || undefined,
        userPhone: userProfile?.phoneNumber || undefined,
        force: true,
      });
    } catch {
      // Keep local confirmation even when offline so parent intent is captured
    } finally {
      saveWaitlistArea(areaKey);
      setNotifiedAreas((prev) => (prev.includes(areaKey) ? prev : [...prev, areaKey]));
      setSubmitting(false);
      onShowToast?.(`You're on the priority list! We'll update you once we start serving ${cleanArea}.`);
    }
  };

  const handleInviteNeighbor = async () => {
    const shareUrl = `${window.location.origin}/?area=${encodeURIComponent(cleanArea)}`;
    const shareText = `Join me on Vernunt to kick off verified kids playdates near ${cleanArea}! ${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Start a Playdate Circle Nearby',
          text: shareText,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setCopiedInvite(true);
      onShowToast?.('Invite link copied — share it with a neighbor parent!');
      setTimeout(() => setCopiedInvite(false), 3000);
    } catch {
      // ignore cancelled share
    }
  };

  return (
    <div
      id="playmates-not-serving-notice"
      className={`w-full rounded-3xl bg-gradient-to-br from-rose-50 via-white to-indigo-50 border border-rose-200/80 ${
        compact ? 'p-6 sm:p-7' : 'p-7 sm:p-10'
      } text-center flex flex-col items-center justify-center space-y-4 shadow-xs`}
    >
      <div className="w-14 h-14 rounded-2xl bg-white border border-rose-200 shadow-2xs flex items-center justify-center text-rose-600">
        <MapPin className="w-6 h-6" />
      </div>

      <div className="space-y-2 max-w-xl">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-100/80 px-3 py-1 rounded-full">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{tagline}</span>
        </p>

        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
          We’re not serving {cleanArea} just yet
        </h3>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          We’re actively growing verified parent circles neighborhood by neighborhood, and we’ll update you as soon as we start serving <span className="font-semibold text-slate-800">{cleanArea}</span>. No missed playdates — you’ll be the very first to know!
        </p>
      </div>

      {isNotified ? (
        <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>You’re on the list! We’ll notify you once we launch near {cleanArea}.</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            id="btn-playmates-notify-area"
            disabled={submitting}
            onClick={handleNotifyMe}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-70 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer active:scale-[0.98]"
          >
            <BellRing className="w-4 h-4" />
            <span>{submitting ? 'Saving your request...' : `Notify Me When We Serve ${cleanArea}`}</span>
          </button>

          <button
            type="button"
            onClick={handleInviteNeighbor}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            {copiedInvite ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4 text-indigo-600" />}
            <span>{copiedInvite ? 'Invite Copied!' : 'Invite a Neighbor'}</span>
          </button>
        </div>
      )}

      <div className="pt-3 border-t border-slate-200/70 w-full max-w-lg space-y-2">
        <p className="text-[11px] font-medium text-slate-500">
          While we come to {cleanArea}, explore what families are loving today:
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
              <span>Expand Search / Reset Filters</span>
            </button>
          )}
          {onExploreEvents && (
            <button
              type="button"
              onClick={onExploreEvents}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200/80 text-xs font-bold text-indigo-700 transition cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Kids Events &amp; Workshops</span>
            </button>
          )}
          {onExploreParks && (
            <button
              type="button"
              onClick={onExploreParks}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200/80 text-xs font-bold text-emerald-700 transition cursor-pointer"
            >
              <Trees className="w-3.5 h-3.5" />
              <span>Explore Nearby Parks</span>
            </button>
          )}
          {onExploreShop && (
            <button
              type="button"
              onClick={onExploreShop}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-50 border border-amber-200/80 text-xs font-bold text-amber-800 transition cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Browse Kids Store</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AreaExpandingNotice;
