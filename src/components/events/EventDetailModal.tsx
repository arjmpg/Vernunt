import React, { useState } from 'react';
import { CommunityEvent, ChildProfile } from '../../types.ts';
import { 
  X, Calendar, Clock, MapPin, Share2, Ticket, Sparkles, 
  CheckCircle2, ShieldCheck, Users, ExternalLink, QrCode, 
  Copy, Check, ArrowRight, UserCheck, AlertCircle, Info, Heart, Play, Image as ImageIcon
} from 'lucide-react';
import { getGatheringSubCategory, GATHERING_SUBCATEGORIES, isSportsCourtEvent } from '../../utils/gatheringCategories.ts';
import { copyRichLink, getRichMetaForPathOrTab, updatePageMetadata } from '../../utils/richLinkMeta.ts';

interface EventDetailModalProps {
  event: CommunityEvent | null;
  onClose: () => void;
  onBookPass: (event: CommunityEvent) => void;
  onShare: (event: CommunityEvent) => void;
  onOpenQrModal?: (event: CommunityEvent) => void;
  userProfile?: ChildProfile | null;
  isBooked?: boolean;
}

export default function EventDetailModal({
  event,
  onClose,
  onBookPass,
  onShare,
  onOpenQrModal,
  userProfile,
  isBooked = false
}: EventDetailModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [heroMediaMode, setHeroMediaMode] = useState<'photo' | 'video'>('photo');

  React.useEffect(() => {
    setHeroMediaMode('photo');
  }, [event?.id]);

  React.useEffect(() => {
    if (!event) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.vernunt.com';
    updatePageMetadata({
      title: `${event.title} | Vernunt`,
      description: event.description || `${event.date || ''} • ${event.location || 'Bengaluru'}`,
      image: event.photoUrl,
      url: `${origin}/?tab=events&eventId=${event.id}`,
      type: 'website',
    });
    return () => {
      updatePageMetadata(getRichMetaForPathOrTab('/events', 'events'));
    };
  }, [event]);

  if (!event) return null;

  const subCategoryKey = getGatheringSubCategory(event);
  const subCategoryMeta = GATHERING_SUBCATEGORIES[subCategoryKey];
  const isCourt = isSportsCourtEvent(event);
  const isFree = !event.ticketPrice || event.ticketPrice === 0;

  const handleCopyLink = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.vernunt.com';
    const link = `${origin}/?tab=events&eventId=${event.id}`;
    const ok = await copyRichLink(link, event.title);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <div 
      id="modal-event-full-details" 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden my-auto max-h-[92vh] flex flex-col transform transition-all text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Floating Action Bar */}
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto p-2 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition cursor-pointer shadow-md"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => onShare(event)}
              className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 hover:text-orange-600 font-bold text-xs shadow-md backdrop-blur-md transition flex items-center gap-1.5 cursor-pointer"
              title="Share Event on WhatsApp, Facebook, X, etc."
            >
              <Share2 className="w-3.5 h-3.5 text-orange-600" />
              <span>Share</span>
            </button>
            {onOpenQrModal && (
              <button
                type="button"
                onClick={() => onOpenQrModal(event)}
                className="p-2 rounded-full bg-white/90 hover:bg-white text-slate-800 hover:text-orange-600 shadow-md backdrop-blur-md transition cursor-pointer"
                title="View QR Code Flyer"
              >
                <QrCode className="w-4 h-4 text-slate-700" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="overflow-y-auto flex-1">
          {/* Hero Poster / Video Tour Banner */}
          <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
            {event.videoUrl && heroMediaMode === 'video' ? (
              <video
                src={event.videoUrl}
                poster={event.photoUrl}
                controls
                autoPlay
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                <img
                  src={event.photoUrl}
                  alt={event.title}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent pointer-events-none" />
              </>
            )}

            {/* Media Switcher (Photo / Aerial Video Tour) */}
            {event.videoUrl && (
              <div className="absolute top-14 left-4 z-20 inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/15">
                <button
                  type="button"
                  onClick={() => setHeroMediaMode('photo')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    heroMediaMode === 'photo'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHeroMediaMode('video')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    heroMediaMode === 'video'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Video Tour</span>
                </button>
              </div>
            )}

            {/* Bottom Hero Overlay Info (kept minimal when video is playing so controls stay clear) */}
            {heroMediaMode !== 'video' && (
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 flex-wrap z-10">
                <div className="flex items-center gap-2 text-xs text-white/95 font-semibold">
                  <span>
                    {isCourt
                      ? `${event.courtDetails?.sportType || 'Sports Court'} · ${event.courtDetails?.courtsCount || 1} Court${(event.courtDetails?.courtsCount || 1) > 1 ? 's' : ''}`
                      : subCategoryKey === 'classes'
                      ? `${event.classSubCategory || event.category || 'Coaching Class'}`
                      : event.category || 'Event'}
                  </span>
                  {(event.minAge || event.targetAgeRange) && (
                    <>
                      <span aria-hidden="true" className="text-white/50">·</span>
                      <span>Ages {event.minAge ? `${event.minAge}+` : event.targetAgeRange}</span>
                    </>
                  )}
                  {isBooked && (
                    <>
                      <span aria-hidden="true" className="text-white/50">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Booked
                      </span>
                    </>
                  )}
                </div>

                <div className="px-3 py-1 rounded-xl bg-white text-slate-900 font-black text-sm shadow-lg tabular-nums">
                  {isFree ? 'Free' : isCourt ? `₹${event.ticketPrice}/hr` : `From ₹${event.ticketPrice}`}
                </div>
              </div>
            )}
          </div>

          {/* Main Details Body */}
          <div className="p-4 sm:p-6 space-y-5">
            {/* Title & Host row */}
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 font-serif leading-tight">
                {event.title}
              </h2>
              
              <div className="flex items-center justify-between gap-3 mt-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-orange-100 border border-orange-200 text-orange-700 flex items-center justify-center font-bold text-xs shrink-0">
                    {event.hostName ? event.hostName.slice(0, 1).toUpperCase() : 'V'}
                  </div>
                  <div className="text-xs">
                    <span className="text-slate-500">Organized by </span>
                    <span className="font-bold text-slate-800">{event.hostName || 'Vernunt Community Host'}</span>
                  </div>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" /> Verified Host
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>{event.attendeesCount || 0} families attending</span>
                </div>
              </div>
            </div>

            {/* Quick-Scan Pricing & Venue Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl text-xs">
              <div>
                <span className="text-[11px] font-medium text-slate-500 block">Age Group</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {event.minAge ? `${event.minAge}+ Years` : event.targetAgeRange || 'All Ages'}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-slate-500 block">Timing</span>
                <span className="font-bold text-slate-900 mt-0.5 block truncate" title={event.time}>
                  {event.courtDetails?.operatingHours || event.time || '6:00 AM – 9:00 PM'}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-slate-500 block">Solo / Normal</span>
                <span className="font-bold text-emerald-700 mt-0.5 block tabular-nums">
                  {isFree ? 'Free' : `₹${event.ticketPrice}${isCourt ? ' / hr' : ''}`}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-slate-500 block">Accompanying Parent</span>
                <span className="font-bold text-slate-900 mt-0.5 block tabular-nums">
                  {event.accompanyingParentFee ? `+₹${event.accompanyingParentFee} / person` : 'Included'}
                </span>
              </div>
              <div className="col-span-2 sm:col-span-4 pt-2.5 mt-0.5 border-t border-slate-200/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="font-semibold text-slate-800 truncate">{event.venueAddressDetails || event.location}</span>
                </div>
                {event.googleMapsUrl && (
                  <a
                    href={event.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-emerald-700 hover:underline shrink-0 whitespace-nowrap"
                  >
                    Map ↗
                  </a>
                )}
              </div>
            </div>

            {/* Accompanying Parent Fee Clarity Strip */}
            {event.accompanyingParentFee && event.accompanyingParentFee > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-xs">
                <div className="text-slate-800">
                  <span className="font-bold text-slate-900">Simple per-person pricing: </span>
                  Solo booking is charged at the normal rate. Add an accompanying parent or extra person for{' '}
                  <strong className="text-emerald-800 tabular-nums">+₹{event.accompanyingParentFee} per person</strong>.
                </div>
              </div>
            )}

            {/* Kid Safety & First-Aid Checklist */}
            {event.safetyFeatures && event.safetyFeatures.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Kid Safety &amp; Care on Site</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {event.safetyFeatures.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* External Online Class Notice (e.g. Learn Geeta) */}
            {event.externalRegistrationUrl && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100/50 border border-amber-300 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                    ★ 100% Free Online Program ★
                  </span>
                  <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">
                    Live on Zoom
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  This class is hosted online across 18+ daily batches in 13 Indian languages with free audio tracks and certificates.
                </p>
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <a
                    href={event.externalRegistrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center gap-1.5"
                  >
                    <span>Direct Online Form ↗</span>
                  </a>
                  {event.externalPortalUrl && (
                    <a
                      href={event.externalPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-xs transition flex items-center gap-1.5"
                    >
                      <span>Learner Portal ↗</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Sports Court Specifications & Amenities */}
            {isCourt && event.courtDetails && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 via-emerald-50/60 to-cyan-50 border border-teal-200 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-black uppercase tracking-wider text-teal-900 flex items-center gap-1.5">
                    <span>🏟️</span>
                    <span>Court Specifications &amp; Slot Details</span>
                  </h3>
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-teal-600 text-white">
                    {event.courtDetails.environment || 'Outdoor'} • {event.courtDetails.courtsCount || 1} Court{(event.courtDetails.courtsCount || 1) > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="bg-white/90 border border-teal-100 rounded-xl p-2.5">
                    <span className="text-[10px] font-bold uppercase text-teal-700 block">Sport</span>
                    <span className="font-black text-slate-900">{event.courtDetails.sportType}</span>
                    {event.courtDetails.courtSubType && (
                      <span className="text-[10px] text-slate-500 block">{event.courtDetails.courtSubType}</span>
                    )}
                  </div>
                  <div className="bg-white/90 border border-teal-100 rounded-xl p-2.5">
                    <span className="text-[10px] font-bold uppercase text-teal-700 block">Surface</span>
                    <span className="font-black text-slate-900">{event.courtDetails.surfaceType}</span>
                  </div>
                  <div className="bg-white/90 border border-teal-100 rounded-xl p-2.5">
                    <span className="text-[10px] font-bold uppercase text-teal-700 block">Max Players</span>
                    <span className="font-black text-slate-900">{event.courtDetails.maxPlayersPerCourt} players / slot</span>
                  </div>
                  <div className="bg-white/90 border border-teal-100 rounded-xl p-2.5">
                    <span className="text-[10px] font-bold uppercase text-teal-700 block">Slot Duration</span>
                    <span className="font-black text-slate-900">{event.courtDetails.slotDurationMinutes} mins</span>
                  </div>
                  <div className="bg-white/90 border border-teal-100 rounded-xl p-2.5">
                    <span className="text-[10px] font-bold uppercase text-teal-700 block">Standard Rate</span>
                    <span className="font-black text-emerald-700">₹{event.courtDetails.hourlyRate} / slot</span>
                  </div>
                  <div className="bg-white/90 border border-teal-100 rounded-xl p-2.5">
                    <span className="text-[10px] font-bold uppercase text-teal-700 block">Peak Hour Rate</span>
                    <span className="font-black text-amber-700">
                      {event.courtDetails.peakHourlyRate ? `₹${event.courtDetails.peakHourlyRate} / slot` : `₹${event.courtDetails.hourlyRate} (Flat)`}
                    </span>
                    {event.courtDetails.peakHoursLabel && (
                      <span className="text-[10px] text-slate-500 block">{event.courtDetails.peakHoursLabel}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-teal-200 font-semibold text-slate-700">
                    📅 {event.courtDetails.openDays || 'All Days'} • {event.courtDetails.operatingHours || '6:00 AM – 10:00 PM'}
                  </span>
                  {event.courtDetails.lightingAvailable && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold">
                      💡 Floodlights Available
                    </span>
                  )}
                  {event.courtDetails.equipmentRentalAvailable && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 font-bold">
                      🎒 Equipment Rental{event.courtDetails.equipmentRentalNote ? `: ${event.courtDetails.equipmentRentalNote}` : ''}
                    </span>
                  )}
                  {event.courtDetails.allowCoachingAddon && (
                    <span className="px-2.5 py-1 rounded-lg bg-purple-100 text-purple-900 font-bold">
                      🏅 Coaching Add-on{event.courtDetails.coachingAddonPrice ? ` (₹${event.courtDetails.coachingAddonPrice}/hr)` : ''}
                    </span>
                  )}
                  {event.courtDetails.instantConfirmation && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                      ⚡ Instant Slot Confirmation
                    </span>
                  )}
                </div>

                {event.courtDetails.amenities && event.courtDetails.amenities.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase text-teal-800 tracking-wider">Venue Amenities</span>
                    <div className="flex flex-wrap gap-1.5">
                      {event.courtDetails.amenities.map((amenity, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-[11px] font-medium text-teal-900">
                          ✓ {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-white border border-teal-200 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-teal-600 shrink-0" />
                    <div>
                      <span className="text-[10px] font-black uppercase text-teal-800 tracking-wider block">Slot Timing</span>
                      <span className="text-sm font-black text-slate-900 tabular-nums">
                        {event.courtDetails.operatingHours || '6:00 AM – 9:00 PM'}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-teal-800">
                    Hourly slot &amp; players selected at booking
                  </span>
                </div>

                {(event.courtDetails.rulesAndShoePolicy || event.courtDetails.cancellationPolicy) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    {event.courtDetails.rulesAndShoePolicy && (
                      <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200 text-amber-950">
                        <span className="font-black block text-[10px] uppercase text-amber-800 mb-0.5">Rules &amp; Shoe Policy</span>
                        <span>{event.courtDetails.rulesAndShoePolicy}</span>
                      </div>
                    )}
                    {event.courtDetails.cancellationPolicy && (
                      <div className="p-2.5 rounded-xl bg-white/90 border border-slate-200 text-slate-700">
                        <span className="font-black block text-[10px] uppercase text-slate-500 mb-0.5">Cancellation Policy</span>
                        <span>{event.courtDetails.cancellationPolicy}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* About / Description */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                About this {isCourt ? 'Sports Court' : subCategoryKey === 'classes' ? 'Class' : subCategoryKey === 'activity' ? 'Activity' : 'Event'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </div>

            {/* What's Included / Highlights (skip when dedicated safetyFeatures list is shown) */}
            {(!event.safetyFeatures || event.safetyFeatures.length === 0) && (
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Event Features &amp; Verification
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2 text-slate-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Age-Appropriate &amp; Safe</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2 text-slate-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Instant Digital QR Pass</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2 text-slate-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>WhatsApp &amp; SMS Updates</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2 text-slate-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Verified Organizer Gate Desk</span>
                  </div>
                </div>
              </div>
            )}

            {/* Tags row */}
            {event.tags && event.tags.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Tags:</span>
                <div className="flex flex-wrap gap-1.5">
                  {event.tags.map((tag, idx) => (
                    <span key={idx} className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Social Share Callout Box (hidden on focused court/coaching listings to keep view clean) */}
            {!isCourt && !event.videoUrl && (
              <div className="p-3.5 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-100/50 rounded-2xl border border-orange-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-slate-900 block leading-tight">
                      Invite Friends &amp; Family
                    </span>
                    <span className="text-[11px] text-slate-600 block">
                      Share directly on WhatsApp, X, Facebook or copy link
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-slate-900 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onShare(event)}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Action Strip */}
        <div className="p-3.5 sm:p-4 bg-white border-t border-slate-200/80 shadow-lg flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">
              {isFree ? 'Admission' : 'Starting From'}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-lg sm:text-xl font-black text-slate-900">
                {isFree ? 'FREE' : `₹${event.ticketPrice}`}
              </span>
              {!isFree && <span className="text-[10px] text-slate-500 font-medium">{isCourt ? '/ slot' : '/ child'}</span>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onShare(event)}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
              title="Share Event"
            >
              <Share2 className="w-4 h-4 text-orange-600" />
            </button>

            <button
              type="button"
              id="btn-modal-action-book"
              onClick={() => onBookPass(event)}
              className={`px-5 sm:px-7 py-3 rounded-2xl text-white font-black text-xs sm:text-sm shadow-md transition transform hover:scale-102 active:scale-98 flex items-center gap-2 cursor-pointer ${
                isCourt
                  ? 'bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-600 hover:from-teal-700 hover:to-emerald-700 shadow-teal-500/25'
                  : 'bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 hover:from-orange-600 hover:to-amber-600 shadow-orange-500/25'
              }`}
            >
              <Ticket className="w-4 h-4" />
              <span>
                {isBooked
                  ? isCourt
                    ? 'View My Booking'
                    : 'View My Pass'
                  : isFree
                  ? 'Register for Free'
                  : isCourt
                  ? 'Book Court Slot'
                  : subCategoryKey === 'classes'
                  ? 'Book Class / Trial'
                  : 'Book Passes'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
