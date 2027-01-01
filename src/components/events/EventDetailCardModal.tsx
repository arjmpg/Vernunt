import React, { useEffect, useState, useMemo } from 'react';
import { CommunityEvent, ChildProfile, EventAddOn } from '../../types.ts';
import { 
  X, Calendar, Clock, MapPin, Ticket, Share2, 
  UserCheck, ExternalLink, Sparkles, Navigation, 
  CheckCircle2, ShieldCheck, Tag, Users, ArrowRight,
  Layers, Info, Award, Bus, Compass, Phone, Utensils, CalendarPlus, ChevronDown, Download,
  Play, Image as ImageIcon, Minus, Plus
} from 'lucide-react';
import { getGatheringSubCategory, GATHERING_SUBCATEGORIES, isSportsCourtEvent } from '../../utils/gatheringCategories.ts';
import { generateEventJsonLd } from '../../utils/eventUrls.ts';
import { buildGoogleCalendarUrl, downloadAppleCalendarIcs } from '../../utils/calendarExport.ts';
import AdminEventAddOnsManager from './AdminEventAddOnsManager.tsx';
import {
  getCachedCustomAddOns,
  fetchCustomEventAddOns,
  mergeEventAddOns
} from '../../utils/eventAddOnsStorage.ts';
import { isEventExpired } from '../../utils/eventExpiry.ts';

interface EventDetailCardModalProps {
  event: CommunityEvent | null;
  onClose: () => void;
  onBookEvent: (event: CommunityEvent) => void;
  onShareEvent: (event: CommunityEvent) => void;
  userProfile?: ChildProfile | null;
}

export default function EventDetailCardModal({
  event,
  onClose,
  onBookEvent,
  onShareEvent,
  userProfile
}: EventDetailCardModalProps) {
  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Inject Schema.org Event JSON-LD structured data for Google Event Rich Results
  useEffect(() => {
    if (!event) return;
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.vernunt.com';
      const jsonLd = generateEventJsonLd(event, origin);
      let scriptTag = document.getElementById('vernunt-event-detail-jsonld') as HTMLScriptElement | null;
      if (!scriptTag) {
        scriptTag = document.createElement('script');
        scriptTag.id = 'vernunt-event-detail-jsonld';
        scriptTag.type = 'application/ld+json';
        document.head.appendChild(scriptTag);
      }
      scriptTag.text = JSON.stringify(jsonLd);
    } catch (err) {
      console.warn('Failed to inject individual Event JSON-LD:', err);
    }
    return () => {
      const el = document.getElementById('vernunt-event-detail-jsonld');
      if (el) el.remove();
    };
  }, [event]);

  const [customAddOns, setCustomAddOns] = useState<EventAddOn[]>(() =>
    event ? getCachedCustomAddOns(event.id) : []
  );
  const [showCalendarOptions, setShowCalendarOptions] = useState(false);
  const [icsDownloaded, setIcsDownloaded] = useState(false);
  const [heroMediaMode, setHeroMediaMode] = useState<'photo' | 'video'>('photo');
  const [selectedPlayers, setSelectedPlayers] = useState<number>(1);

  useEffect(() => {
    setShowCalendarOptions(false);
    setIcsDownloaded(false);
    setHeroMediaMode('photo');
    setSelectedPlayers(1);
  }, [event?.id]);

  useEffect(() => {
    if (!event) return;
    let active = true;
    fetchCustomEventAddOns(event.id).then((list) => {
      if (active) setCustomAddOns(list);
    });
    const handleSync = (e: any) => {
      if (e?.detail?.eventId === event.id && Array.isArray(e.detail.addons)) {
        setCustomAddOns(e.detail.addons);
      }
    };
    window.addEventListener('vernunt_event_addons_updated', handleSync);
    return () => {
      active = false;
      window.removeEventListener('vernunt_event_addons_updated', handleSync);
    };
  }, [event]);

  const allAddOns = useMemo(
    () => mergeEventAddOns(event?.eventAddOns, customAddOns),
    [event?.eventAddOns, customAddOns]
  );

  if (!event) return null;

  const subCategoryKey = getGatheringSubCategory(event);
  const subCategoryMeta = GATHERING_SUBCATEGORIES[subCategoryKey];
  const isCourt = isSportsCourtEvent(event) || !!event.courtDetails?.operatingHours;
  const maxPlayers = Math.max(1, event.courtDetails?.maxPlayersPerCourt || 4);
  const slotHoursLabel = event.courtDetails?.operatingHours || event.time || '6:00 AM – 9:00 PM';

  const ticketPriceValue = event.ticketPrice ?? 0;
  const isFree = ticketPriceValue === 0;
  const priceDisplay = isFree
    ? 'FREE Entry'
    : event.minBatchSize
    ? `Starts ₹${ticketPriceValue.toLocaleString('en-IN')}`
    : `₹${ticketPriceValue.toLocaleString('en-IN')}`;
  const isFull = (event as any).status === 'Full';
  const isPast = isEventExpired(event);

  const defaultTiers = event.ticketTiers && event.ticketTiers.length > 0 
    ? event.ticketTiers 
    : [
        {
          id: 'tier-general',
          name: 'General Admission Pass',
          price: event.ticketPrice || 0,
          capacity: 50,
          remainingStock: 24,
          description: 'Standard event access with entrance to all gathering sessions.',
          maxPerOrder: 5
        }
      ];

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location + ', Bangalore')}`;

  return (
    <div 
      id="modal-event-detail-card"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-3xl my-auto bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden text-left flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Visual Poster & Header Hero */}
        <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full bg-slate-900 overflow-hidden shrink-0">
          {event.videoUrl && heroMediaMode === 'video' ? (
            <video
              src={event.videoUrl}
              poster={event.photoUrl}
              controls
              autoPlay
              muted
              playsInline
              loop
              className="w-full h-full object-cover bg-black"
            />
          ) : (
            <img 
              src={event.photoUrl || '/bhagavad-geeta-class.svg'} 
              alt={event.title}
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/bhagavad-geeta-class.svg';
              }}
            />
          )}
          <div className={`absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent ${heroMediaMode === 'video' ? 'pointer-events-none opacity-65' : ''}`} />

          {event.videoUrl && (
            <div className="absolute bottom-3 right-4 z-20 flex items-center gap-1 bg-slate-950/80 backdrop-blur-md p-1 rounded-xl border border-white/20">
              <button
                type="button"
                onClick={() => setHeroMediaMode('photo')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  heroMediaMode === 'photo'
                    ? 'bg-white text-slate-950'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                <span>Photo</span>
              </button>
              <button
                type="button"
                onClick={() => setHeroMediaMode('video')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  heroMediaMode === 'video'
                    ? 'bg-emerald-500 text-white'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Video Tour</span>
              </button>
            </div>
          )}

          {/* Floating Top Controls */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
            {/* Category / Subcategory Badge */}
            <span className={`px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider backdrop-blur-md border shadow-md flex items-center gap-1.5 ${
              subCategoryKey === 'classes'
                ? 'bg-purple-900/90 text-purple-200 border-purple-400/40'
                : subCategoryKey === 'activity'
                ? 'bg-emerald-900/90 text-emerald-200 border-emerald-400/40'
                : 'bg-orange-900/90 text-orange-200 border-orange-400/40'
            }`}>
              <span>{subCategoryMeta.emoji}</span>
              <span>{subCategoryMeta.label}</span>
            </span>

            {/* Top Right Action Pills */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                id="btn-detail-share-event-top"
                onClick={() => onShareEvent(event)}
                className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 hover:text-orange-600 font-extrabold text-xs shadow-md backdrop-blur-md transition flex items-center gap-1.5 cursor-pointer"
                title="Share this event on social media or WhatsApp"
              >
                <Share2 className="w-3.5 h-3.5 text-orange-600" />
                <span>Share</span>
              </button>

              <button
                type="button"
                id="btn-close-event-detail"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center transition shadow-md cursor-pointer border border-white/20"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bottom Overlay Title & Host Info */}
          <div className="absolute bottom-3 left-4 right-4 text-white z-10">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-orange-500/90 text-white font-black text-[10px] uppercase tracking-wider shadow-xs">
                {event.category || 'Event'}
              </span>
              {isPast ? (
                <span className="px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-200 font-black text-[10px] uppercase tracking-wider border border-white/20">
                  Past Event
                </span>
              ) : isFull ? (
                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-black text-[10px] uppercase tracking-wider">
                  Housefull
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Bookings Open
                </span>
              )}
              {event.distance !== undefined && (
                <span className="px-2 py-0.5 rounded-md bg-black/60 text-emerald-300 font-bold text-[10px] border border-white/20 flex items-center gap-1">
                  <Navigation className="w-2.5 h-2.5" />
                  {event.distance < 1 ? '< 1 km away' : `${event.distance.toFixed(1)} km away`}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-2xl font-black text-white leading-tight drop-shadow-md">
              {event.title}
            </h2>

            <div className="flex items-center gap-2 mt-1 text-xs text-slate-200">
              <UserCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Organized by <strong className="text-white font-bold">{event.hostName || 'Community Host'}</strong></span>
              <span className="text-slate-400">•</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300 text-[11px] font-semibold">Verified Vernunt Host</span>
            </div>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          
          {/* Quick Key Highlights Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {/* Date Box */}
            <div className="col-span-2 sm:col-span-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Date</span>
                <span className="text-xs font-black text-slate-800 block leading-snug break-words">{event.date}</span>
              </div>
            </div>

            {/* Time Box */}
            <div className="col-span-2 sm:col-span-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Timing</span>
                <span className="text-xs font-black text-slate-800 block leading-snug break-words">
                  {isCourt ? slotHoursLabel : (event.time || 'Schedule in info')}
                </span>
              </div>
            </div>

            {/* Price Box */}
            <div className="col-span-1 sm:col-span-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <Ticket className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Entry Fee</span>
                <span className="text-xs font-black text-emerald-700 block leading-snug break-words">{priceDisplay}</span>
              </div>
            </div>

            {/* RSVP Box */}
            <div className="col-span-1 sm:col-span-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Attending</span>
                <span className="text-xs font-black text-purple-700 block leading-snug break-words">
                  {event.attendeesCount || 0} {event.attendeesUnitLabel || 'Families'}
                </span>
              </div>
            </div>
          </div>

          {/* Sync to Google / Apple Calendar Control */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <CalendarPlus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-extrabold text-slate-900 block">
                    Save to Your Personal Calendar
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Add date, timing, venue &amp; 1-hour reminder automatically
                  </span>
                </div>
              </div>

              <button
                type="button"
                id="btn-sync-google-apple-calendar"
                onClick={() => setShowCalendarOptions((prev) => !prev)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-orange-400" />
                <span>Sync to Google/Apple Calendar</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showCalendarOptions ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {showCalendarOptions && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200/80">
                <a
                  id="btn-add-google-calendar"
                  href={buildGoogleCalendarUrl(event)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-slate-900 border border-slate-200 hover:border-blue-300 font-bold text-xs transition flex items-center justify-center gap-2 shadow-2xs"
                >
                  <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Add to Google Calendar</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>

                <button
                  type="button"
                  id="btn-add-apple-calendar"
                  onClick={() => {
                    downloadAppleCalendarIcs(event);
                    setIcsDownloaded(true);
                    setTimeout(() => setIcsDownloaded(false), 3500);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-900 border border-slate-200 hover:border-emerald-300 font-bold text-xs transition flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
                >
                  {icsDownloaded ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700">Apple Calendar (.ics) Saved!</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-slate-700 shrink-0" />
                      <span>Apple Calendar / Outlook (.ics)</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Student Grade / Eligibility Requirement Banner */}
          {event.prerequisites && (
            <div className="p-3.5 rounded-2xl bg-purple-50/80 border border-purple-200 flex items-start gap-2.5 text-xs">
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-800 block">
                  Student Eligibility Requirement
                </span>
                <p className="font-bold text-slate-900 mt-0.5">
                  {event.prerequisites}
                </p>
              </div>
            </div>
          )}

          {/* Venue & Location Strip */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
                  Venue & Location
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                  {event.location}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Family-friendly venue with accessible parking and kid amenities.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {event.externalPortalUrl && (
                <a
                  href={event.externalPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-extrabold text-xs transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                  <span>Website ↗</span>
                </a>
              )}
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 font-extrabold text-xs transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-amber-600" />
                <span>Get Directions ↗</span>
              </a>
            </div>
          </div>

          {/* External Official Checkout / Registration Banner */}
          {event.externalRegistrationUrl && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50 to-emerald-50 border-2 border-amber-300 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2.5 py-1 rounded-full shadow-2xs">
                  {isFree && event.deliveryMode === 'virtual'
                    ? '★ 100% Free Online Program ★'
                    : isFree
                    ? '★ Free Entry • Official Registration ★'
                    : 'Official Partner Checkout'}
                </span>
                <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                  {event.deliveryMode === 'virtual' ? 'Live on Zoom' : priceDisplay}
                </span>
              </div>
              <h4 className="text-sm font-black text-slate-900">
                {isFree && event.deliveryMode === 'virtual'
                  ? `Official Free Online Program by ${event.hostName || 'Community Host'}`
                  : `Book / Register Directly via ${event.hostName || 'Official Partner'}`}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isFree && event.deliveryMode === 'virtual'
                  ? event.description
                  : 'Tickets, live slot timings, and checkout for this event are handled directly on the organizer’s official booking link below.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <a
                  href={event.externalRegistrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <Ticket className="w-4 h-4" />
                  <span>
                    {isFree
                      ? 'Register on Official Site (New Tab) ↗'
                      : `Book Tickets (${priceDisplay}) — Official Site ↗`}
                  </span>
                </a>
                {event.externalPortalUrl && (
                  <a
                    href={event.externalPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer text-center"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                    <span>Official Site ↗</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Full Description & Program Overview */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-orange-500" />
              <span>Full Event Details &amp; Overview</span>
            </h3>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs sm:text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {event.description}
            </div>
          </div>

          {/* Tour Campus Highlights / 10 Divisions */}
          {event.tourHighlights && event.tourHighlights.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-emerald-600" />
                <span>Campus Divisions &amp; Key Stops Included</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {event.tourHighlights.map((stop, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80 text-xs text-slate-800 font-medium leading-snug flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{stop}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Learning Outcomes */}
          {event.learningOutcomes && event.learningOutcomes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span>Student Learning Outcomes</span>
              </h3>
              <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-1.5">
                {event.learningOutcomes.map((item, idx) => (
                  <div key={idx} className="text-xs text-slate-700 flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Slot Timing & Number of Players */}
          {isCourt ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                      Slot Timing
                    </span>
                    <span className="text-sm sm:text-base font-black text-slate-900 tabular-nums block">
                      {slotHoursLabel}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-emerald-800 bg-white border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                  Pick exact hour at booking
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Number of Players
                    </span>
                  </div>
                  <span className="text-xs font-black text-emerald-700 tabular-nums">
                    {selectedPlayers} {selectedPlayers === 1 ? 'Player' : 'Players'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {Array.from({ length: maxPlayers }, (_, idx) => idx + 1).map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setSelectedPlayers(num)}
                        className={`min-w-[44px] h-9 px-3 rounded-xl text-xs font-black border transition cursor-pointer tabular-nums ${
                          selectedPlayers === num
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedPlayers((p) => Math.max(1, p - 1))}
                      disabled={selectedPlayers <= 1}
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                      aria-label="Decrease players"
                    >
                      <Minus className="w-3.5 h-3.5 text-slate-700" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPlayers((p) => Math.min(maxPlayers, p + 1))}
                      disabled={selectedPlayers >= maxPlayers}
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                      aria-label="Increase players"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-700" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            event.recurringSlots && event.recurringSlots.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-500" />
                  <span>Available Batches &amp; Time Slots</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {event.recurringSlots.map((slot, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-blue-50/50 border border-blue-200 text-xs font-semibold text-blue-950 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>{slot}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          {/* Accompanying Parent Pricing Note */}
          {event.accompanyingParentFee && event.accompanyingParentFee > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-start gap-2.5 text-xs">
              <Users className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-extrabold text-amber-950 block">
                  Solo Player: Normal Rate · +{`₹${event.accompanyingParentFee}`}/person for {event.accompanyingParentLabel || 'Accompanying Parent'}
                </span>
                <p className="text-[11px] text-amber-900/80">
                  {event.minAge ? `Ages ${event.minAge}+ yrs. ` : ''}Normal charges apply if attending alone; add accompanying parents during booking.
                </p>
              </div>
            </div>
          )}

          {/* Kid Safety & First-Aid Checklist */}
          {event.safetyFeatures && event.safetyFeatures.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <h3 className="text-xs font-black uppercase tracking-wider text-emerald-900">
                  Kid Safety &amp; Care on Site
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {event.safetyFeatures.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-emerald-950">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-snug">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Booking Help Support Strip */}
          {event.bookingHelpPhone && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-blue-50/80 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-800 block">
                    Help in Booking
                  </span>
                  <p className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                    Contact {event.bookingHelpPhone}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Call or WhatsApp for single student or school group booking assistance.
                  </p>
                </div>
              </div>
              <a
                href={`tel:${event.bookingHelpPhone.replace(/[^+\d]/g, '')}`}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1.5 shrink-0"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call {event.bookingHelpPhone}</span>
              </a>
            </div>
          )}

          {/* Available Ticket Tiers Preview */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-emerald-500" />
              <span>Available Ticket Options &amp; Passes</span>
            </h3>
            <div className="space-y-2">
              {defaultTiers.map((tier) => (
                <div 
                  key={tier.id}
                  className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900">{tier.name}</span>
                      {(tier as any).minPerOrder === 1 && (
                        <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                          Single Booking (1+)
                        </span>
                      )}
                      {(tier as any).minPerOrder > 1 && (
                        <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                          Min. {(tier as any).minPerOrder} Students
                        </span>
                      )}
                      {tier.includesKit && (
                        <span className="text-[10px] font-black bg-purple-100 text-purple-700 px-2 py-0.5 rounded-md">
                          Includes Kit 🎨
                        </span>
                      )}
                    </div>
                    {tier.description && (
                      <p className="text-[11px] text-slate-500">{tier.description}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-black text-slate-900 block">
                      {tier.price === 0 ? 'FREE' : `₹${tier.price}`}
                    </span>
                    <span className="text-[10px] text-emerald-600 font-bold block">
                      {tier.remainingStock > 0 ? `${tier.remainingStock} spots left` : 'Available'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Pricing Rules, Transport Opt-Out & Available Add-Ons Breakdown */}
            {(event.minBatchSize || event.transportOptOutDiscount || event.includedGuideRatio || allAddOns.length > 0) && (
              <div className="p-4 rounded-2xl bg-orange-50/60 border border-orange-200/80 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-extrabold text-orange-950 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                    <span>Group Pricing, Transport Option &amp; Add-Ons</span>
                  </span>
                  {event.minBatchSize && (
                    <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-md">
                      Min. Batch Size: {event.minBatchSize} Students
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 text-xs">
                  {event.refreshmentsIncluded && (
                    <div className="flex items-center gap-2 text-amber-950 bg-white/90 px-3 py-2 rounded-xl border border-amber-200">
                      <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="font-bold">{event.refreshmentsIncluded}</span>
                    </div>
                  )}

                  {event.includedGuideRatio && (
                    <div className="flex items-center gap-2 text-emerald-900 bg-white/80 px-3 py-2 rounded-xl border border-emerald-200">
                      <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="font-semibold">{event.includedGuideRatio}</span>
                    </div>
                  )}

                  {event.transportOptOutDiscount && event.transportOptOutDiscount > 0 && (
                    <div className="flex items-center justify-between gap-2 text-emerald-900 bg-white/80 px-3 py-2 rounded-xl border border-emerald-200">
                      <span className="flex items-center gap-2 font-semibold">
                        <Bus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Own Transport Opt-Out Option (If Bangalore transport not required)</span>
                      </span>
                      <span className="font-black text-emerald-700 shrink-0">
                        -₹{event.transportOptOutDiscount}/student
                      </span>
                    </div>
                  )}

                  {allAddOns.map((addon) => (
                    <div
                      key={addon.id}
                      className="flex items-start justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-orange-100"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{addon.name}</span>
                          {addon.badge && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                              {addon.badge}
                            </span>
                          )}
                          {addon.isAdminCustom && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                              Admin Custom
                            </span>
                          )}
                        </div>
                        {addon.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{addon.description}</p>
                        )}
                      </div>
                      <span className={`font-black shrink-0 whitespace-nowrap ${addon.price < 0 ? 'text-emerald-700' : 'text-orange-700'}`}>
                        {addon.price >= 0 ? `+₹${addon.price}` : `-₹${Math.abs(addon.price)}`}
                        <span className="text-[10px] font-semibold text-slate-500 block text-right">
                          {addon.chargeType === 'per_student'
                            ? 'per student'
                            : addon.chargeType === 'flat'
                            ? 'flat'
                            : `per ${addon.unitLabel || 'unit'}`}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Admin-Only Custom Add-Ons Creator & Manager */}
            <AdminEventAddOnsManager
              eventId={event.id}
              eventTitle={event.title}
              userProfile={userProfile}
              customAddOns={customAddOns}
              onAddOnsUpdated={(updated) => setCustomAddOns(updated)}
            />
          </div>

          {/* Tags & Sub-categories */}
          {event.tags && event.tags.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                <span>Categories &amp; Tags</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {event.tags.map((tag, i) => (
                  <span 
                    key={i} 
                    className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Trust & Safety Assurance */}
          {!(event.safetyFeatures && event.safetyFeatures.length > 0) && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-xs text-slate-600">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <p className="text-[11px] leading-relaxed">
                <strong>Vernunt Community Protection:</strong> All listed organizers undergo identity validation and safety audits. Digital tickets with dynamic QR security are delivered instantly to your account.
              </p>
            </div>
          )}
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="btn-card-footer-share"
              onClick={() => onShareEvent(event)}
              className="px-3.5 py-2.5 rounded-2xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 font-extrabold text-xs transition flex items-center gap-1.5 cursor-pointer"
              title="Share event on WhatsApp, Telegram, X, Facebook, etc."
            >
              <Share2 className="w-4 h-4 text-orange-600" />
              <span className="hidden sm:inline">Share Event</span>
              <span className="sm:hidden">Share</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="btn-close-detail-modal-footer"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              Close
            </button>

            {isPast ? (
              <span className="px-5 py-2.5 rounded-2xl bg-slate-100 text-slate-500 border border-slate-200 font-extrabold text-xs sm:text-sm flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-400" />
                <span>Past Event • Bookings Closed</span>
              </span>
            ) : event.externalRegistrationUrl ? (
              <a
                href={event.externalRegistrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs sm:text-sm shadow-md transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>
                  {isFree
                    ? event.deliveryMode === 'virtual'
                      ? 'Register for Free Class ↗'
                      : 'Register on Official Site ↗'
                    : `Book on Official Site (${priceDisplay}) ↗`}
                </span>
              </a>
            ) : (
              <button
                type="button"
                id="btn-detail-proceed-booking"
                onClick={() => {
                  try {
                    if (isCourt) {
                      sessionStorage.setItem(`vernunt_prefill_players_${event.id}`, String(selectedPlayers));
                    }
                  } catch {
                    // ignore storage errors
                  }
                  onClose();
                  onBookEvent(event);
                }}
                className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-black text-xs sm:text-sm shadow-md shadow-orange-500/25 transition flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <Ticket className="w-4 h-4" />
                <span>
                  {isFree
                    ? 'Book Free Pass'
                    : isCourt
                    ? `Book Court Slot (${priceDisplay})`
                    : subCategoryKey === 'classes'
                    ? `Book Class (${priceDisplay})`
                    : `Book Pass (${priceDisplay})`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
