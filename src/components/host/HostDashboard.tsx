import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar, Users, QrCode, Plus, IndianRupee, CheckCircle2,
  Clock, MapPin, Search, TrendingUp, LogOut, ExternalLink,
  FileText, FileSpreadsheet, Download, History, BarChart3,
  ClipboardList, X, Eye, Trophy, Layers, AlertCircle, Ban,
  Filter, Mail, Phone, RefreshCw
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { collection, getDocs, limit, query, doc, setDoc, updateDoc } from 'firebase/firestore';
import { CommunityEvent, ChildProfile, EventTicketPurchase } from '../../types.ts';
import CreateEventWizardModal from '../events/CreateEventWizardModal.tsx';
import EventOrganizerCheckInStation from '../events/EventOrganizerCheckInStation.tsx';
import EventHostQrShareModal from '../events/EventHostQrShareModal.tsx';
import { HostAuthGate } from './HostAuthGate.tsx';
import { isApprovedEventHost } from '../../utils/authRoleHelpers.ts';
import { downloadHostFieldsExcel } from '../../utils/hostFieldsExcel.ts';
import {
  getGatheringSubCategory,
  isSportsCourtEvent
} from '../../utils/gatheringCategories.ts';
import { getStoredEventPurchases } from '../../data/eventPurchases.ts';
import {
  HOST_AGREEMENT_VERSION,
  HOST_PLATFORM_FEE_GST_PERCENT,
  HOST_PLATFORM_FEE_PERCENT
} from '../../data/hostAgreement.ts';
import { HostEventAgreementModal } from '../legal/HostEventAgreementModal.tsx';
import { buildHostAgreementData, downloadHostAgreementPdf } from '../../utils/hostAgreementPdf.ts';
import { auth, db } from '../../utils/firebase.ts';
import { HostCalendarSlotBoard } from './HostCalendarSlotBoard.tsx';

interface HostDashboardProps {
  currentUserProfile: ChildProfile | null;
  events: CommunityEvent[];
  onAddEvent: (event: CommunityEvent) => void;
  onUpdateEvent?: (event: CommunityEvent) => void;
  onHostAuthenticated?: (profile: ChildProfile) => void;
  onProfileUpdated?: (profile: ChildProfile) => void;
  onSignOut?: () => void;
  onNavigateHome?: () => void;
  onOpenHelpSop?: () => void;
  adminPreviewMode?: boolean;
}

type HostTab = 'overview' | 'calendar' | 'listings' | 'bookings' | 'history' | 'reports' | 'checkin' | 'payouts';
type ListingTypeFilter = 'all' | 'sports_court' | 'activity' | 'classes' | 'event';
type BookingStatusValue = 'confirmed' | 'checked_in' | 'pending' | 'completed' | 'cancelled';

interface HostBookingRecord {
  id: string;
  source: 'firestore' | 'local';
  bookingRef: string;
  eventId: string;
  eventTitle: string;
  listingType: 'sports_court' | 'activity' | 'classes' | 'event';
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  tierName: string;
  quantity: number;
  unitPrice: number;
  totalPaid: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  childName?: string;
  organizerName?: string;
  purchasedAt: string;
  status: BookingStatusValue;
  notes?: string;
  qrPassCode?: string;
  paymentId?: string;
}

const HOST_BOOKING_OVERRIDES_KEY = 'vernunt_host_booking_status_overrides_v1';
const PLATFORM_FEE_PCT = HOST_PLATFORM_FEE_PERCENT; // 10%
const GST_ON_FEE_PCT = HOST_PLATFORM_FEE_GST_PERCENT; // 18%
const EFFECTIVE_FEE_PCT = PLATFORM_FEE_PCT * (1 + GST_ON_FEE_PCT / 100); // 11.8%
const TCS_ESTIMATE_PCT = 0.5;
const TDS_ESTIMATE_PCT = 0.1;

function loadStatusOverrides(): Record<string, BookingStatusValue> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(HOST_BOOKING_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStatusOverrides(map: Record<string, BookingStatusValue>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HOST_BOOKING_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function classifyListingType(
  eventType?: string,
  matchedEvent?: CommunityEvent
): 'sports_court' | 'activity' | 'classes' | 'event' {
  if (matchedEvent) {
    if (isSportsCourtEvent(matchedEvent)) return 'sports_court';
    const sub = getGatheringSubCategory(matchedEvent);
    if (sub === 'classes') return 'classes';
    if (sub === 'activity') return 'activity';
    return 'event';
  }
  const lower = (eventType || '').toLowerCase();
  if (lower.includes('court') || lower.includes('turf') || lower.includes('tennis') || lower.includes('badminton')) {
    return 'sports_court';
  }
  if (lower.includes('class') || lower.includes('academy') || lower.includes('music') || lower.includes('dance')) {
    return 'classes';
  }
  if (lower.includes('activity') || lower.includes('walk') || lower.includes('sport') || lower.includes('camp')) {
    return 'activity';
  }
  return 'event';
}

function normalizeStatus(raw?: string, checkIn?: string, isPast?: boolean): BookingStatusValue {
  const s = `${raw || ''} ${checkIn || ''}`.toLowerCase();
  if (s.includes('cancel') || s.includes('refund')) return 'cancelled';
  if (s.includes('checked') || s.includes('checking in')) return 'checked_in';
  if (s.includes('attend') || s.includes('complet') || isPast) return 'completed';
  if (s.includes('pend')) return 'pending';
  return 'confirmed';
}

function calculatePayoutBreakdown(gross: number) {
  const platformFee = Math.round(gross * (PLATFORM_FEE_PCT / 100) * 100) / 100;
  const gstOnFee = Math.round(platformFee * (GST_ON_FEE_PCT / 100) * 100) / 100;
  const totalFeeDeduction = Math.round((platformFee + gstOnFee) * 100) / 100;
  const estTcs = Math.round(gross * (TCS_ESTIMATE_PCT / 100) * 100) / 100;
  const estTds = Math.round(gross * (TDS_ESTIMATE_PCT / 100) * 100) / 100;
  const netBeforeStatutory = Math.max(0, Math.round((gross - totalFeeDeduction) * 100) / 100);
  const netAfterStatutory = Math.max(0, Math.round((gross - totalFeeDeduction - estTcs - estTds) * 100) / 100);
  return {
    gross,
    platformFee,
    gstOnFee,
    totalFeeDeduction,
    estTcs,
    estTds,
    netBeforeStatutory,
    netAfterStatutory
  };
}

function listingTypeLabel(t: 'sports_court' | 'activity' | 'classes' | 'event'): string {
  if (t === 'sports_court') return 'Sports Court';
  if (t === 'activity') return 'Activity';
  if (t === 'classes') return 'Class';
  return 'Event';
}

function statusBadgeClasses(status: BookingStatusValue): string {
  switch (status) {
    case 'checked_in':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'cancelled':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'pending':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    default:
      return 'bg-blue-100 text-blue-800 border-blue-200';
  }
}

function statusLabel(status: BookingStatusValue): string {
  switch (status) {
    case 'checked_in':
      return 'Checked In';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'pending':
      return 'Pending';
    default:
      return 'Confirmed';
  }
}

function formatDateDisplay(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const HostDashboard: React.FC<HostDashboardProps> = ({
  currentUserProfile,
  events,
  onAddEvent,
  onUpdateEvent,
  onHostAuthenticated,
  onProfileUpdated,
  onSignOut,
  onNavigateHome,
  onOpenHelpSop,
  adminPreviewMode = false
}) => {
  const [localHostProfile, setLocalHostProfile] = useState<ChildProfile | null>(() => {
    try {
      const saved = localStorage.getItem('vernunt_auth_host_session');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage read errors
    }
    return null;
  });

  const effectiveHostProfile = currentUserProfile || localHostProfile;
  const isSpecificHostUser = Boolean(effectiveHostProfile && effectiveHostProfile.userRole !== 'Admin');
  const isAdmin = Boolean(effectiveHostProfile?.userRole === 'Admin' && !isSpecificHostUser);
  const canAccessHostDashboard = Boolean(adminPreviewMode || isApprovedEventHost(effectiveHostProfile));

  const hostTitle =
    effectiveHostProfile?.companyName?.trim() ||
    (effectiveHostProfile as any)?.organizationName?.trim() ||
    (effectiveHostProfile as any)?.hostOrganizationName?.trim() ||
    effectiveHostProfile?.parentName?.trim() ||
    'Host Partner Dashboard';

  const [activeTab, setActiveTab] = useState<HostTab>('calendar');
  const [calendarFocusEventId, setCalendarFocusEventId] = useState<string | null>(null);
  const [wizardState, setWizardState] = useState<{
    open: boolean;
    subCategory: 'event' | 'classes' | 'activity';
    activitySubType?: 'sports_court' | 'general';
  }>({ open: false, subCategory: 'event', activitySubType: 'general' });

  const [showCheckInStation, setShowCheckInStation] = useState<boolean>(false);
  const [checkInStationEvent, setCheckInStationEvent] = useState<CommunityEvent | null>(null);
  const [slotManagerEvent, setSlotManagerEvent] = useState<CommunityEvent | null>(null);
  const [newCustomSlotInput, setNewCustomSlotInput] = useState<string>('');
  const [savingSlots, setSavingSlots] = useState<boolean>(false);

  const getEventSlotsList = (evt: CommunityEvent): string[] => {
    const raw =
      evt.recurringSlots && evt.recurringSlots.length > 0
        ? evt.recurringSlots
        : evt.courtDetails?.bookingTimeSlots && evt.courtDetails.bookingTimeSlots.length > 0
        ? evt.courtDetails.bookingTimeSlots
        : evt.time
        ? [evt.time]
        : ['09:00 AM - 10:00 AM', '10:00 AM - 11:00 AM', '04:00 PM - 05:00 PM', '05:00 PM - 06:00 PM'];
    return Array.from(new Set(raw.map((s) => String(s || '').trim()).filter(Boolean)));
  };

  const getEventBlockedSlots = (evt: CommunityEvent): string[] => {
    const combined = [
      ...(Array.isArray(evt.blockedSlots) ? evt.blockedSlots : []),
      ...(Array.isArray(evt.courtDetails?.blockedSlots) ? evt.courtDetails.blockedSlots : []),
    ];
    return Array.from(new Set(combined.map((s) => String(s || '').trim()).filter(Boolean)));
  };

  const persistEventSlotChanges = async (
    evt: CommunityEvent,
    nextSlots: string[],
    nextBlocked: string[],
    feedbackMsg: string,
    nextBlockedDateSlots?: Record<string, string[]>
  ) => {
    setSavingSlots(true);
    try {
      const resolvedDateSlots =
        nextBlockedDateSlots !== undefined
          ? nextBlockedDateSlots
          : evt.blockedDateSlots || evt.courtDetails?.blockedDateSlots || {};
      const updatedEvent: CommunityEvent = {
        ...evt,
        recurringSlots: nextSlots,
        blockedSlots: nextBlocked,
        blockedDateSlots: resolvedDateSlots,
        ...(evt.courtDetails
          ? {
              courtDetails: {
                ...evt.courtDetails,
                bookingTimeSlots: nextSlots,
                blockedSlots: nextBlocked,
                blockedDateSlots: resolvedDateSlots,
              },
            }
          : {}),
      };
      if (slotManagerEvent?.id === evt.id) {
        setSlotManagerEvent(updatedEvent);
      }
      onUpdateEvent?.(updatedEvent);
      if (evt.id) {
        await setDoc(doc(db, 'events', evt.id), updatedEvent, { merge: true }).catch((err) => {
          console.debug('[HostDashboard] Slot update Firestore note:', err);
        });
      }
      showToast(feedbackMsg);
    } finally {
      setSavingSlots(false);
    }
  };

  const handleToggleSlotBlocked = async (evt: CommunityEvent, slotLabel: string) => {
    const currentSlots = getEventSlotsList(evt);
    const currentBlocked = new Set(getEventBlockedSlots(evt));
    const willBlock = !currentBlocked.has(slotLabel);
    if (willBlock) currentBlocked.add(slotLabel);
    else currentBlocked.delete(slotLabel);
    await persistEventSlotChanges(
      evt,
      currentSlots,
      Array.from(currentBlocked),
      willBlock
        ? `Blocked slot "${slotLabel}" — hidden from new bookings.`
        : `Made slot "${slotLabel}" available for booking.`
    );
  };

  const handleBulkSetAllSlots = async (evt: CommunityEvent, blockAll: boolean) => {
    const currentSlots = getEventSlotsList(evt);
    const nextBlocked = blockAll ? [...currentSlots] : [];
    await persistEventSlotChanges(
      evt,
      currentSlots,
      nextBlocked,
      blockAll
        ? `Blocked all ${currentSlots.length} slot(s) for "${evt.title}".`
        : `Made all ${currentSlots.length} slot(s) available for "${evt.title}".`
    );
  };

  const handleAddCustomSlot = async (evt: CommunityEvent) => {
    const trimmed = newCustomSlotInput.trim();
    if (!trimmed) return;
    const currentSlots = getEventSlotsList(evt);
    if (currentSlots.includes(trimmed)) {
      showToast(`Slot "${trimmed}" already exists.`);
      return;
    }
    const nextSlots = [...currentSlots, trimmed];
    const currentBlocked = getEventBlockedSlots(evt).filter((s) => s !== trimmed);
    setNewCustomSlotInput('');
    await persistEventSlotChanges(evt, nextSlots, currentBlocked, `Added available slot "${trimmed}".`);
  };
  const [selectedShareQrEvent, setSelectedShareQrEvent] = useState<CommunityEvent | null>(null);
  const [showHostAgreementModal, setShowHostAgreementModal] = useState<boolean>(false);

  // Filters
  const [listingSearch, setListingSearch] = useState<string>('');
  const [listingTypeFilter, setListingTypeFilter] = useState<ListingTypeFilter>('all');
  const [bookingSearch, setBookingSearch] = useState<string>('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'all' | BookingStatusValue>('all');
  const [bookingTypeFilter, setBookingTypeFilter] = useState<ListingTypeFilter>('all');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyFromDate, setHistoryFromDate] = useState<string>('');
  const [historyToDate, setHistoryToDate] = useState<string>('');
  const [selectedBooking, setSelectedBooking] = useState<HostBookingRecord | null>(null);

  // Data state
  const [firestoreBookings, setFirestoreBookings] = useState<HostBookingRecord[]>([]);
  const [localPurchases, setLocalPurchases] = useState<EventTicketPurchase[]>(() => getStoredEventPurchases());
  const [statusOverrides, setStatusOverrides] = useState<Record<string, BookingStatusValue>>(() => loadStatusOverrides());
  const [isRefreshingBookings, setIsRefreshingBookings] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Strictly scoped Host listings — ZERO data on fresh signup; never falls back to other hosts' listings
  const hostEvents = useMemo(() => {
    const hostName = effectiveHostProfile?.parentName?.toLowerCase().trim() || '';
    const companyName = (
      effectiveHostProfile?.companyName ||
      (effectiveHostProfile as any)?.organizationName ||
      (effectiveHostProfile as any)?.hostOrganizationName ||
      ''
    )
      .toLowerCase()
      .trim();
    const hostEmail = effectiveHostProfile?.email?.toLowerCase().trim() || '';
    const hostId = effectiveHostProfile?.id || '';
    const hostPhone10 = (effectiveHostProfile?.phoneNumber || effectiveHostProfile?.phone || '')
      .replace(/[^\d]/g, '')
      .slice(-10);

    if (!hostName && !companyName && !hostEmail && !hostId) return [];

    return events.filter((e) => {
      if (hostId && e.hostId && e.hostId === hostId) return true;
      const evtEmail = (e.organizerEmail || e.organizerContact?.email || '').toLowerCase().trim();
      if (hostEmail && evtEmail && evtEmail === hostEmail) return true;
      const evtPhone10 = (e.organizerPhone || e.organizerContact?.phone || '').replace(/[^\d]/g, '').slice(-10);
      if (hostPhone10.length === 10 && evtPhone10 === hostPhone10) return true;
      const evtHostName = (e.hostName || '').toLowerCase().trim();
      if (evtHostName && companyName && (evtHostName === companyName || evtHostName.includes(companyName) || companyName.includes(evtHostName))) return true;
      if (evtHostName && hostName && (evtHostName === hostName || (hostName.length >= 6 && evtHostName.includes(hostName)))) return true;
      // Match Topspin Tennis Narayana Nagar account regardless of minor naming variations (e.g. "Topspin Academy" vs "Topspin Tennis Academy - Narayana Nagar")
      if (
        evtHostName.includes('topspin') &&
        (companyName.includes('topspin') || hostName.includes('topspin'))
      ) {
        return true;
      }
      return false;
    });
  }, [events, effectiveHostProfile]);

  const eventById = useMemo(() => {
    const map = new Map<string, CommunityEvent>();
    events.forEach((evt) => map.set(evt.id, evt));
    return map;
  }, [events]);

  const loadBookings = async () => {
    setIsRefreshingBookings(true);
    try {
      setLocalPurchases(getStoredEventPurchases());
      if ((isAdmin || adminPreviewMode || auth.currentUser) && auth.currentUser) {
        const snap = await getDocs(query(collection(db, 'bookings'), limit(150)));
        const list: HostBookingRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data.type && data.type !== 'EventTicket' && !data.eventVenue && !data.ticketNumber) return;
          const matchedEvt = eventById.get(String(data.itemId || ''));
          list.push({
            id: docSnap.id,
            source: 'firestore',
            bookingRef: data.ticketNumber || docSnap.id.slice(0, 12).toUpperCase(),
            eventId: String(data.itemId || ''),
            eventTitle: data.itemTitle || matchedEvt?.title || 'Event / Court Booking',
            listingType: classifyListingType(data.itemTitle || matchedEvt?.category, matchedEvt),
            eventDate: data.dateStr || matchedEvt?.date || '',
            eventTime: data.timeSelected || matchedEvt?.time || '',
            eventLocation: data.eventVenue || matchedEvt?.location || 'Bengaluru',
            tierName: data.ticketTierName || 'Standard Pass / Slot',
            quantity: Number(data.quantity) || 1,
            unitPrice:
              Number(data.quantity) > 0
                ? Math.round((Number(data.amountPaid) || 0) / Number(data.quantity))
                : Number(data.amountPaid) || 0,
            totalPaid: Number(data.amountPaid) || 0,
            buyerName: data.buyerName || 'Customer',
            buyerEmail: data.buyerEmail || '',
            buyerPhone: data.buyerPhone || '',
            childName: data.childName,
            organizerName: matchedEvt?.hostName,
            purchasedAt: data.createdAt || new Date().toISOString(),
            status: normalizeStatus(data.status, data.checkedIn ? 'checked_in' : undefined, false),
            notes: data.specialRequirements,
            qrPassCode: data.ticketNumber,
            paymentId: data.paymentId
          });
        });
        setFirestoreBookings(list);
      }
    } catch (err) {
      console.warn('Bookings refresh note:', err);
    } finally {
      setIsRefreshingBookings(false);
    }
  };

  useEffect(() => {
    if (canAccessHostDashboard) {
      loadBookings();
    }
  }, [canAccessHostDashboard, isAdmin, adminPreviewMode]);

  // Merged & de-duplicated bookings strictly scoped to THIS host's own listings
  const allBookings = useMemo<HostBookingRecord[]>(() => {
    if (hostEvents.length === 0) return [];
    const merged = new Map<string, HostBookingRecord>();
    const hostEventIds = new Set(hostEvents.map((e) => e.id));

    const applyRecord = (rec: HostBookingRecord) => {
      if (!hostEventIds.has(rec.eventId)) {
        return;
      }
      const dedupeKey = (rec.bookingRef || rec.id).toLowerCase();
      const override = statusOverrides[rec.id];
      merged.set(dedupeKey, override ? { ...rec, status: override } : rec);
    };

    firestoreBookings.forEach(applyRecord);
    localPurchases.forEach((p) => {
      const matchedEvt = eventById.get(p.eventId);
      applyRecord({
        id: p.id,
        source: 'local',
        bookingRef: p.bookingReference || p.qrPassCode || p.id,
        eventId: p.eventId,
        eventTitle: p.eventTitle,
        listingType: classifyListingType(p.eventType, matchedEvt),
        eventDate: p.eventDate,
        eventTime: p.eventTime,
        eventLocation: p.eventLocation,
        tierName: p.ticketTierName || 'General Pass',
        quantity: p.ticketQuantity || 1,
        unitPrice: p.ticketPrice || 0,
        totalPaid: p.totalPaid || 0,
        buyerName: p.buyerName || 'Customer',
        buyerEmail: p.buyerEmail || '',
        buyerPhone: p.buyerPhone || '',
        childName: p.childName,
        organizerName: p.organizerName || matchedEvt?.hostName,
        purchasedAt: p.purchasedAt || p.eventDate || new Date().toISOString(),
        status: normalizeStatus(p.status, p.checkInStatus || p.registrationStatus, p.isPastEvent),
        notes: p.notes,
        qrPassCode: p.qrPassCode
      });
    });

    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.purchasedAt || b.eventDate).getTime() - new Date(a.purchasedAt || a.eventDate).getTime()
    );
  }, [firestoreBookings, localPurchases, statusOverrides, eventById, hostEvents]);

  const handleUpdateBookingStatus = async (booking: HostBookingRecord, newStatus: BookingStatusValue) => {
    const nextOverrides = { ...statusOverrides, [booking.id]: newStatus };
    setStatusOverrides(nextOverrides);
    saveStatusOverrides(nextOverrides);

    if (booking.source === 'firestore' && isAdmin) {
      try {
        await updateDoc(doc(db, 'bookings', booking.id), {
          checkedIn: newStatus === 'checked_in' || newStatus === 'completed',
          status:
            newStatus === 'cancelled'
              ? 'Cancelled'
              : newStatus === 'completed'
              ? 'Completed'
              : newStatus === 'checked_in'
              ? 'Checked In'
              : 'Confirmed'
        });
      } catch (err) {
        console.warn('Firestore booking status update note:', err);
      }
    }
    if (selectedBooking?.id === booking.id) {
      setSelectedBooking({ ...booking, status: newStatus });
    }
    showToast(`Booking ${booking.bookingRef} marked as ${statusLabel(newStatus)}.`);
  };

  // Filtered listings
  const courtListingsCount = useMemo(() => hostEvents.filter((e) => isSportsCourtEvent(e)).length, [hostEvents]);
  const classListingsCount = useMemo(
    () => hostEvents.filter((e) => getGatheringSubCategory(e) === 'classes').length,
    [hostEvents]
  );
  const activityListingsCount = useMemo(
    () => hostEvents.filter((e) => getGatheringSubCategory(e) === 'activity' && !isSportsCourtEvent(e)).length,
    [hostEvents]
  );
  const eventListingsCount = useMemo(
    () => hostEvents.filter((e) => getGatheringSubCategory(e) === 'event').length,
    [hostEvents]
  );

  const filteredListings = useMemo(() => {
    const q = listingSearch.toLowerCase().trim();
    return hostEvents.filter((evt) => {
      const isCourt = isSportsCourtEvent(evt);
      const subCat = getGatheringSubCategory(evt);
      const matchesType =
        listingTypeFilter === 'all' ||
        (listingTypeFilter === 'sports_court' && isCourt) ||
        (listingTypeFilter === 'activity' && subCat === 'activity' && !isCourt) ||
        (listingTypeFilter === 'classes' && subCat === 'classes') ||
        (listingTypeFilter === 'event' && subCat === 'event');
      const matchesQuery =
        !q ||
        evt.title.toLowerCase().includes(q) ||
        evt.location.toLowerCase().includes(q) ||
        (evt.courtDetails?.sportType || '').toLowerCase().includes(q) ||
        (evt.classCategory || '').toLowerCase().includes(q) ||
        (evt.classSubCategory || '').toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [hostEvents, listingSearch, listingTypeFilter]);

  // Filtered bookings
  const filteredBookings = useMemo(() => {
    const q = bookingSearch.toLowerCase().trim();
    return allBookings.filter((b) => {
      const matchesStatus = bookingStatusFilter === 'all' || b.status === bookingStatusFilter;
      const matchesType = bookingTypeFilter === 'all' || b.listingType === bookingTypeFilter;
      const matchesQuery =
        !q ||
        b.bookingRef.toLowerCase().includes(q) ||
        b.eventTitle.toLowerCase().includes(q) ||
        b.buyerName.toLowerCase().includes(q) ||
        b.buyerPhone.toLowerCase().includes(q) ||
        b.buyerEmail.toLowerCase().includes(q) ||
        (b.childName || '').toLowerCase().includes(q);
      return matchesStatus && matchesType && matchesQuery;
    });
  }, [allBookings, bookingSearch, bookingStatusFilter, bookingTypeFilter]);

  // History bookings (completed, cancelled, or past event date)
  const historyBookings = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const q = historySearch.toLowerCase().trim();
    return allBookings.filter((b) => {
      const isHistorical =
        b.status === 'completed' ||
        b.status === 'cancelled' ||
        (b.eventDate && b.eventDate < todayIso);
      if (!isHistorical) return false;
      if (historyFromDate && b.eventDate && b.eventDate < historyFromDate) return false;
      if (historyToDate && b.eventDate && b.eventDate > historyToDate) return false;
      if (!q) return true;
      return (
        b.bookingRef.toLowerCase().includes(q) ||
        b.eventTitle.toLowerCase().includes(q) ||
        b.buyerName.toLowerCase().includes(q) ||
        b.buyerPhone.toLowerCase().includes(q)
      );
    });
  }, [allBookings, historySearch, historyFromDate, historyToDate]);

  // Aggregate financial & operational metrics
  const analytics = useMemo(() => {
    const activeBookings = allBookings.filter((b) => b.status !== 'cancelled');
    const bookingGross = activeBookings.reduce((sum, b) => sum + b.totalPaid, 0);
    const catalogEstimateGross = hostEvents.reduce(
      (sum, evt) => sum + (evt.ticketPrice || 0) * (evt.attendeesCount || 0),
      0
    );
    const grossRevenue = bookingGross > 0 ? bookingGross : catalogEstimateGross;
    const totalSeatsBooked = activeBookings.reduce((sum, b) => sum + b.quantity, 0);
    const totalAttendees = totalSeatsBooked > 0 ? totalSeatsBooked : hostEvents.reduce((s, e) => s + (e.attendeesCount || 0), 0);
    const checkedInOrCompleted = activeBookings.filter(
      (b) => b.status === 'checked_in' || b.status === 'completed'
    ).length;
    const checkInRate =
      activeBookings.length > 0 ? Math.round((checkedInOrCompleted / activeBookings.length) * 1000) / 10 : 0;

    const categoryStats: Record<'sports_court' | 'activity' | 'classes' | 'event', { count: number; gross: number; seats: number }> = {
      sports_court: { count: 0, gross: 0, seats: 0 },
      activity: { count: 0, gross: 0, seats: 0 },
      classes: { count: 0, gross: 0, seats: 0 },
      event: { count: 0, gross: 0, seats: 0 }
    };
    activeBookings.forEach((b) => {
      categoryStats[b.listingType].count += 1;
      categoryStats[b.listingType].gross += b.totalPaid;
      categoryStats[b.listingType].seats += b.quantity;
    });

    const listingMap = new Map<string, { title: string; type: 'sports_court' | 'activity' | 'classes' | 'event'; bookings: number; seats: number; gross: number }>();
    activeBookings.forEach((b) => {
      const existing = listingMap.get(b.eventId) || {
        title: b.eventTitle,
        type: b.listingType,
        bookings: 0,
        seats: 0,
        gross: 0
      };
      existing.bookings += 1;
      existing.seats += b.quantity;
      existing.gross += b.totalPaid;
      listingMap.set(b.eventId, existing);
    });
    const topListings = Array.from(listingMap.values()).sort((a, b) => b.gross - a.gross || b.bookings - a.bookings);

    const payout = calculatePayoutBreakdown(grossRevenue);
    const bookingSourceLabel = bookingGross > 0 ? 'Live Bookings Ledger' : 'Catalog Estimate';

    return {
      activeCount: activeBookings.length,
      cancelledCount: allBookings.length - activeBookings.length,
      grossRevenue,
      totalAttendees,
      checkedInOrCompleted,
      checkInRate,
      categoryStats,
      topListings,
      payout,
      bookingSourceLabel
    };
  }, [allBookings, hostEvents]);

  // Export helpers
  const exportBookingsExcel = (rows: HostBookingRecord[] = allBookings, suffix = 'All') => {
    const data = rows.map((b) => {
      const fee = calculatePayoutBreakdown(b.status === 'cancelled' ? 0 : b.totalPaid);
      return {
        'Booking Ref': b.bookingRef,
        'QR Code': b.qrPassCode || '',
        'Listing Type': listingTypeLabel(b.listingType),
        'Listing Title': b.eventTitle,
        'Tier / Slot Type': b.tierName,
        'Event / Slot Date': b.eventDate,
        'Time Slot': b.eventTime,
        'Location': b.eventLocation,
        'Buyer Name': b.buyerName,
        'Child / Player Name': b.childName || '',
        'Phone': b.buyerPhone,
        'Email': b.buyerEmail,
        'Qty / Slots': b.quantity,
        'Unit Price (INR)': b.unitPrice,
        'Gross Paid (INR)': b.totalPaid,
        'Platform Fee 10% (INR)': fee.platformFee,
        'GST on Fee 18% (INR)': fee.gstOnFee,
        'Est. TCS 0.5% (INR)': fee.estTcs,
        'Est. TDS 0.1% (INR)': fee.estTds,
        'Est. Net Host Payout (INR)': fee.netAfterStatutory,
        'Status': statusLabel(b.status),
        'Booked At': formatDateDisplay(b.purchasedAt),
        'Notes': b.notes || ''
      };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data.length > 0 ? data : [{ Info: 'No bookings found for the selected filter.' }]);
    XLSX.utils.book_append_sheet(wb, ws, 'Bookings');
    XLSX.writeFile(wb, `Vernunt_Host_Bookings_${suffix}_${new Date().toISOString().split('T')[0]}.xlsx`);
    showToast(`Exported ${rows.length} booking row(s) to Excel.`);
  };

  const exportBookingsCsv = (rows: HostBookingRecord[] = allBookings) => {
    const data = rows.map((b) => ({
      BookingRef: b.bookingRef,
      Type: listingTypeLabel(b.listingType),
      Title: b.eventTitle,
      Date: b.eventDate,
      TimeSlot: b.eventTime,
      Buyer: b.buyerName,
      Phone: b.buyerPhone,
      Email: b.buyerEmail,
      Quantity: b.quantity,
      AmountINR: b.totalPaid,
      Status: statusLabel(b.status),
      BookedAt: b.purchasedAt
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Vernunt_Host_Bookings_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} booking row(s) to CSV.`);
  };

  const exportListingsExcel = () => {
    const data = hostEvents.map((e) => {
      const isCourt = isSportsCourtEvent(e);
      const subCat = getGatheringSubCategory(e);
      return {
        ID: e.id,
        Title: e.title,
        ListingType: isCourt ? 'Sports Court' : subCat === 'classes' ? 'Class' : subCat === 'activity' ? 'Activity' : 'Event',
        Category: isCourt ? (e.courtDetails?.sportType || e.category) : (e.classCategory || e.category),
        SubCategory: isCourt ? (e.courtDetails?.courtSubType || '') : (e.classSubCategory || ''),
        Surface: e.courtDetails?.surfaceType || '',
        CourtsCount: e.courtDetails?.courtsCount || '',
        Date: e.date,
        TimeOrHours: e.courtDetails?.operatingHours || e.time,
        Location: e.location,
        PriceINR: e.ticketPrice || 0,
        PeakRateINR: e.courtDetails?.peakHourlyRate || '',
        SlotMinutes: e.courtDetails?.slotDurationMinutes || '',
        AttendeesOrBookings: e.attendeesCount || 0,
        MaxCapacity: e.maxCapacity || '',
        HostName: e.hostName
      };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data.length > 0 ? data : [{ Info: 'No listings found.' }]);
    XLSX.utils.book_append_sheet(wb, ws, 'Listings');
    XLSX.writeFile(wb, `Vernunt_Host_Listings_And_Courts_${new Date().toISOString().split('T')[0]}.xlsx`);
    showToast(`Exported ${hostEvents.length} listing(s) to Excel.`);
  };

  const exportSettlementExcel = () => {
    const p = analytics.payout;
    const summaryRows = [
      { Metric: 'Agreement Version', Value: HOST_AGREEMENT_VERSION },
      { Metric: 'Report Date', Value: new Date().toLocaleDateString('en-IN') },
      { Metric: 'Host / Organization', Value: effectiveHostProfile?.companyName || effectiveHostProfile?.parentName || 'Approved Host' },
      { Metric: 'Total Active Bookings', Value: analytics.activeCount },
      { Metric: 'Total Cancelled Bookings', Value: analytics.cancelledCount },
      { Metric: 'Total Seats / Slots Booked', Value: analytics.totalAttendees },
      { Metric: 'Gross Revenue (INR)', Value: p.gross },
      { Metric: `Platform Fee (${PLATFORM_FEE_PCT}%) (INR)`, Value: p.platformFee },
      { Metric: `GST on Platform Fee (${GST_ON_FEE_PCT}%) (INR)`, Value: p.gstOnFee },
      { Metric: `Total Platform Deduction (${EFFECTIVE_FEE_PCT.toFixed(1)}%) (INR)`, Value: p.totalFeeDeduction },
      { Metric: 'Net Before Statutory TCS/TDS (INR)', Value: p.netBeforeStatutory },
      { Metric: `Estimated TCS (${TCS_ESTIMATE_PCT}% u/s 52 CGST) (INR)`, Value: p.estTcs },
      { Metric: `Estimated TDS (${TDS_ESTIMATE_PCT}% u/s 194-O) (INR)`, Value: p.estTds },
      { Metric: 'Estimated Final Bank Payout (INR)', Value: p.netAfterStatutory }
    ];
    const catRows = (['sports_court', 'activity', 'classes', 'event'] as const).map((key) => {
      const st = analytics.categoryStats[key];
      const fee = calculatePayoutBreakdown(st.gross);
      return {
        Category: listingTypeLabel(key),
        Bookings: st.count,
        SeatsOrSlots: st.seats,
        GrossINR: st.gross,
        PlatformFeePlusGstINR: fee.totalFeeDeduction,
        EstNetPayoutINR: fee.netAfterStatutory
      };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Settlement_Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(catRows), 'Category_Breakdown');
    XLSX.writeFile(wb, `Vernunt_Host_Settlement_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
    showToast('Settlement & Tax report exported to Excel.');
  };

  if (!canAccessHostDashboard) {
    return (
      <HostAuthGate
        currentUserProfile={effectiveHostProfile}
        onAuthenticated={(profile) => {
          setLocalHostProfile(profile);
          try {
            localStorage.setItem('vernunt_auth_host_session', JSON.stringify(profile));
          } catch {
            // ignore
          }
          onHostAuthenticated?.(profile);
        }}
        onProfileUpdated={(profile) => {
          setLocalHostProfile(profile);
          try {
            localStorage.setItem('vernunt_auth_host_session', JSON.stringify(profile));
          } catch {
            // ignore
          }
          onProfileUpdated?.(profile);
        }}
        onNavigateHome={onNavigateHome}
        onSignOut={() => {
          setLocalHostProfile(null);
          try {
            localStorage.removeItem('vernunt_auth_host_session');
          } catch {
            // ignore
          }
          onSignOut?.();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2 border border-slate-700 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Host / Academy Brand Header (Playo Sports Partner Style) */}
      <header className="bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 text-white sticky top-0 z-30 shadow-md border-b border-emerald-900/40">
        <div className="w-full px-3 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-black text-base shrink-0">
              {hostTitle.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-black tracking-tight truncate">
                {hostTitle}
              </h1>
              <p className="text-xs text-emerald-100/80 truncate">
                Partner Dashboard · {effectiveHostProfile?.parentName || 'Verified Host'} · Platform Fee {PLATFORM_FEE_PCT}% + {GST_ON_FEE_PCT}% GST
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWizardState({ open: true, subCategory: 'activity', activitySubType: 'sports_court' })}
              className="px-3 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>List Sports Court</span>
            </button>

            <button
              type="button"
              onClick={() => setWizardState({ open: true, subCategory: 'event', activitySubType: 'general' })}
              className="px-3 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Event / Class</span>
            </button>

            {onOpenHelpSop && (
              <button
                type="button"
                onClick={onOpenHelpSop}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer border border-white/20"
                title="View Host SOP"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Host SOP</span>
              </button>
            )}

            <button
              type="button"
              onClick={downloadHostFieldsExcel}
              className="px-3 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer border border-emerald-400/30"
              title="Download Host Fields Excel Template"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Host Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHostAgreementModal(true)}
              className="px-3 py-2 bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer border border-amber-300/30"
              title="View or Download Your Lifetime Host Master Agreement PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Agreement &amp; PDF</span>
            </button>

            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Parent App</span>
              </button>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={() => {
                  setLocalHostProfile(null);
                  try {
                    localStorage.removeItem('vernunt_auth_host_session');
                  } catch {
                    // ignore
                  }
                  onSignOut();
                }}
                className="px-3 py-2 bg-white/10 hover:bg-rose-500/30 text-white font-bold text-xs rounded-xl transition flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="w-full px-3 sm:px-6 py-4 space-y-4">
        {/* Navigation Tabs — Manage Bookings & Slots FIRST */}
        <div className="flex items-center gap-1 p-1 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-x-auto">
          {([
            { id: 'calendar', label: 'Manage Bookings & Slots', icon: Calendar },
            { id: 'bookings', label: `All Bookings (${allBookings.length})`, icon: ClipboardList },
            { id: 'listings', label: `My Listings (${hostEvents.length})`, icon: Layers },
            { id: 'checkin', label: 'QR Check-In', icon: QrCode },
            { id: 'overview', label: 'Overview', icon: TrendingUp },
            { id: 'history', label: `History (${historyBookings.length})`, icon: History },
            { id: 'reports', label: 'Reports & Exports', icon: BarChart3 },
            { id: 'payouts', label: 'Payouts & Tax', icon: IndianRupee }
          ] as Array<{ id: HostTab; label: string; icon: React.ComponentType<{ className?: string }> }>).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  activeTab === tab.id
                    ? tab.id === 'calendar'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* PLAYO-STYLE CALENDAR & SLOT MANAGEMENT TAB */}
        {activeTab === 'calendar' && (
          <HostCalendarSlotBoard
            hostTitle={hostTitle}
            hostEvents={hostEvents}
            bookings={allBookings}
            initialSelectedEventId={calendarFocusEventId}
            savingSlots={savingSlots}
            onUpdateEventSlots={async (evt, updates, feedbackMsg) => {
              await persistEventSlotChanges(
                evt,
                updates.recurringSlots,
                updates.blockedSlots,
                feedbackMsg,
                updates.blockedDateSlots
              );
            }}
            onMarkBookingCheckedIn={(bookingId) => {
              const target = allBookings.find((b) => b.id === bookingId);
              if (target) {
                void handleUpdateBookingStatus(target, 'checked_in');
              }
            }}
            onOpenCreateCourt={() =>
              setWizardState({ open: true, subCategory: 'activity', activitySubType: 'sports_court' })
            }
            onOpenCreateEvent={() =>
              setWizardState({ open: true, subCategory: 'classes', activitySubType: 'general' })
            }
          />
        )}

        {/* OVERVIEW TAB (with KPI summary cards) */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Listings &amp; Courts</span>
                  <Layers className="w-4 h-4 text-teal-600" />
                </div>
                <div className="text-2xl font-black text-slate-900 font-mono">{hostEvents.length}</div>
                <span className="text-[10px] text-teal-700 font-bold block">
                  {courtListingsCount} Courts • {classListingsCount} Classes
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Total Bookings</span>
                  <ClipboardList className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-2xl font-black text-slate-900 font-mono">{analytics.activeCount}</div>
                <span className="text-[10px] text-slate-500 font-medium block">
                  {analytics.totalAttendees} seats/slots • {analytics.cancelledCount} cancelled
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Gross Revenue</span>
                  <IndianRupee className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-black text-slate-900 font-mono">
                  ₹{analytics.grossRevenue.toLocaleString('en-IN')}
                </div>
                <span className="text-[10px] text-emerald-700 font-bold block">{analytics.bookingSourceLabel}</span>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Est. Net Payout</span>
                  <TrendingUp className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-black text-emerald-700 font-mono">
                  ₹{analytics.payout.netBeforeStatutory.toLocaleString('en-IN')}
                </div>
                <span className="text-[10px] text-slate-500 font-medium block">
                  After {EFFECTIVE_FEE_PCT.toFixed(1)}% (10% + GST)
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1 col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Check-In Rate</span>
                  <QrCode className="w-4 h-4 text-purple-600" />
                </div>
                <div className="text-2xl font-black text-slate-900 font-mono">{analytics.checkInRate}%</div>
                <span className="text-[10px] text-purple-700 font-bold block">
                  {analytics.checkedInOrCompleted} of {analytics.activeCount} checked in/done
                </span>
              </div>
            </div>

            {/* Dual Launch Banner */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-gradient-to-r from-teal-700 via-emerald-700 to-cyan-700 text-white rounded-2xl p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                    Under Activities
                  </span>
                  <h3 className="font-black text-lg mt-1.5">List a Sports Court or Turf</h3>
                  <p className="text-xs text-teal-100 mt-0.5">
                    Tennis, Football Turf, Badminton, Box Cricket, Basketball, Pickleball &amp; more with hourly slots.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWizardState({ open: true, subCategory: 'activity', activitySubType: 'sports_court' })}
                  className="px-4 py-2.5 bg-white hover:bg-teal-50 text-teal-950 font-black text-xs rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>List Court</span>
                </button>
              </div>

              <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-slate-950 rounded-2xl p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider bg-black/10 px-2 py-0.5 rounded-full">
                    Events • Classes • Activities
                  </span>
                  <h3 className="font-black text-lg mt-1.5">Launch Your Next Class or Event</h3>
                  <p className="text-xs font-medium text-slate-900/80 mt-0.5">
                    Publish workshops, camps, or recurring classes with full category &amp; sub-category discovery.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWizardState({ open: true, subCategory: 'classes', activitySubType: 'general' })}
                  className="px-4 py-2.5 bg-slate-950 hover:bg-slate-800 text-white font-black text-xs rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>Create Class</span>
                </button>
              </div>
            </div>

            {/* Category Snapshot */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(['sports_court', 'activity', 'classes', 'event'] as const).map((catKey) => {
                const st = analytics.categoryStats[catKey];
                return (
                  <div key={catKey} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      {listingTypeLabel(catKey)}s
                    </span>
                    <div className="text-lg font-black text-slate-900 font-mono">
                      ₹{st.gross.toLocaleString('en-IN')}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {st.count} bookings • {st.seats} slots/seats
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Recent Bookings Preview */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Recent Bookings &amp; Court Reservations</h3>
                  <p className="text-xs text-slate-500">Quick access to check-in or view full booking details</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="text-xs font-bold text-teal-700 hover:underline cursor-pointer"
                >
                  Manage All Bookings →
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {allBookings.slice(0, 5).map((b) => (
                  <div key={b.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 truncate">{b.eventTitle}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClasses(b.status)}`}>
                          {statusLabel(b.status)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {b.bookingRef} • {b.buyerName} • {b.eventDate} {b.eventTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-black text-slate-900">
                        {b.totalPaid === 0 ? 'FREE' : `₹${b.totalPaid.toLocaleString('en-IN')}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-bold text-[11px] cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                ))}
                {allBookings.length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No bookings recorded yet. Share your court or class listing QR to start receiving bookings.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MY LISTINGS & COURTS */}
        {activeTab === 'listings' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">My Listings, Classes &amp; Sports Courts</h3>
                <p className="text-xs text-slate-500">
                  Manage your published events, recurring classes, activities, and bookable courts
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={exportListingsExcel}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Listings Excel</span>
                </button>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search listings or sports..."
                    value={listingSearch}
                    onChange={(e) => setListingSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden font-medium"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { key: 'all', label: `All (${hostEvents.length})` },
                { key: 'sports_court', label: `Sports Courts (${courtListingsCount})` },
                { key: 'activity', label: `Activities (${activityListingsCount})` },
                { key: 'classes', label: `Classes (${classListingsCount})` },
                { key: 'event', label: `Events 1–7d (${eventListingsCount})` }
              ] as Array<{ key: ListingTypeFilter; label: string }>).map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setListingTypeFilter(pill.key)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                    listingTypeFilter === pill.key
                      ? pill.key === 'sports_court'
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredListings.map((event) => {
                const isCourt = isSportsCourtEvent(event);
                const subCat = getGatheringSubCategory(event);
                return (
                  <div
                    key={event.id}
                    className={`rounded-2xl border p-4 flex flex-col justify-between space-y-3 hover:shadow-md transition ${
                      isCourt ? 'bg-teal-50/40 border-teal-200' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md ${
                            isCourt
                              ? 'bg-teal-600 text-white'
                              : subCat === 'classes'
                              ? 'bg-purple-100 text-purple-900'
                              : subCat === 'activity'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {isCourt
                            ? `Court • ${event.courtDetails?.sportType || 'Sports'}`
                            : event.classSubCategory
                            ? `${event.classCategory || 'Class'} • ${event.classSubCategory}`
                            : event.category || 'Event'}
                        </span>
                        <span className="font-mono text-emerald-700 text-xs">
                          {!event.ticketPrice ? 'FREE' : isCourt ? `₹${event.ticketPrice}/hr` : `₹${event.ticketPrice}`}
                        </span>
                      </div>

                      <h4 className="font-bold text-sm text-slate-900 line-clamp-2">{event.title}</h4>

                      {/* Mandatory Admin Approval Status Notice */}
                      <div className="text-[11px] font-semibold">
                        {event.approvalStatus === 'pending' ? (
                          <span className="text-amber-700">
                            Pending Admin Approval — hidden from public until approved (Email + SMS sent on approval)
                          </span>
                        ) : event.approvalStatus === 'rejected' ? (
                          <span className="text-rose-700">
                            Rejected by Admin{event.rejectionReason ? `: ${event.rejectionReason}` : ''}
                          </span>
                        ) : (
                          <span className="text-emerald-700">
                            Approved &amp; Live
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 text-xs text-slate-600">
                        {isCourt && event.courtDetails && (
                          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold text-teal-900">
                            <span className="bg-white border border-teal-200 rounded px-1.5 py-0.5">
                              {event.courtDetails.surfaceType}
                            </span>
                            <span className="bg-white border border-teal-200 rounded px-1.5 py-0.5">
                              {event.courtDetails.courtsCount} court(s)
                            </span>
                            <span className="bg-white border border-teal-200 rounded px-1.5 py-0.5">
                              {event.courtDetails.slotDurationMinutes}m slots
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{event.courtDetails?.operatingHours || `${event.date} • ${event.time}`}</span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{event.location}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {event.attendeesCount || 0}
                            {event.maxCapacity ? ` / ${event.maxCapacity}` : ''} Registered
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                      {(() => {
                        const slots = getEventSlotsList(event);
                        const blocked = getEventBlockedSlots(event).filter((s) => slots.includes(s));
                        const openCount = Math.max(0, slots.length - blocked.length);
                        return (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCalendarFocusEventId(event.id);
                                setActiveTab('calendar');
                              }}
                              className="py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Calendar View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSlotManagerEvent(event)}
                              className="py-1.5 px-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-xs rounded-lg transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Clock className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Slots ({openCount}/{slots.length})</span>
                            </button>
                          </div>
                        );
                      })()}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCheckInStationEvent(event);
                            setShowCheckInStation(true);
                          }}
                          className="flex-1 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Check-In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedShareQrEvent(event)}
                          className="py-1.5 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs rounded-lg transition cursor-pointer"
                        >
                          Share QR
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredListings.length === 0 && (
                <div className="col-span-full py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-2xl">
                  No listings match the selected filter.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: BOOKINGS MANAGEMENT */}
        {activeTab === 'bookings' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Bookings Management</h3>
                <p className="text-xs text-slate-500">
                  Track confirmed bookings, check in guests or players, update status, and export records
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadBookings}
                  disabled={isRefreshingBookings}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingBookings ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportBookingsCsv(filteredBookings)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportBookingsExcel(filteredBookings, 'Filtered')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel (.xlsx)</span>
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
              <div className="relative md:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search booking ref, buyer, child, phone, email, or listing..."
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-teal-500 outline-none"
                />
              </div>
              <select
                value={bookingStatusFilter}
                onChange={(e) => setBookingStatusFilter(e.target.value as 'all' | BookingStatusValue)}
                className="p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="checked_in">Checked In</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={bookingTypeFilter}
                onChange={(e) => setBookingTypeFilter(e.target.value as ListingTypeFilter)}
                className="p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="all">All Listing Types</option>
                <option value="sports_court">Sports Courts</option>
                <option value="activity">Activities</option>
                <option value="classes">Classes</option>
                <option value="event">Events (1–7d)</option>
              </select>
            </div>

            {/* Bookings Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                    <th className="py-2.5 px-3">Ref / Booked</th>
                    <th className="py-2.5 px-3">Listing &amp; Slot</th>
                    <th className="py-2.5 px-3">Customer / Player</th>
                    <th className="py-2.5 px-3">Qty &amp; Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 block">{b.bookingRef}</span>
                        <span className="text-[10px] text-slate-500">{formatDateDisplay(b.purchasedAt)}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-900 block line-clamp-1">{b.eventTitle}</span>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                            {listingTypeLabel(b.listingType)}
                          </span>
                          <span className="text-slate-500">{b.eventDate} • {b.eventTime}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-900 block">{b.buyerName}</span>
                        <span className="text-[10px] text-slate-500 block">
                          {b.childName ? `Player/Child: ${b.childName} • ` : ''}
                          {b.buyerPhone}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-black text-slate-900 block">
                          {b.totalPaid === 0 ? 'FREE' : `₹${b.totalPaid.toLocaleString('en-IN')}`}
                        </span>
                        <span className="text-[10px] text-slate-500">{b.quantity} slot(s)/pass(es)</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClasses(b.status)}`}>
                          {statusLabel(b.status)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {b.status !== 'checked_in' && b.status !== 'completed' && b.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateBookingStatus(b, 'checked_in')}
                              className="px-2 py-1 rounded bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] cursor-pointer"
                            >
                              Check In
                            </button>
                          )}
                          {b.status !== 'completed' && b.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateBookingStatus(b, 'completed')}
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer"
                            >
                              Complete
                            </button>
                          )}
                          {b.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateBookingStatus(b, 'cancelled')}
                              className="px-1.5 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[10px] cursor-pointer"
                              title="Cancel Booking"
                            >
                              <Ban className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(b)}
                            className="px-1.5 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredBookings.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No bookings match your current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: BOOKING HISTORY */}
        {activeTab === 'history' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Booking &amp; Session History</h3>
                <p className="text-xs text-slate-500">
                  Chronological log of completed events, classes, past court slots, and cancellations
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportBookingsExcel(historyBookings, 'History')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export History (.xlsx)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="relative sm:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search past bookings..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={historyFromDate}
                  onChange={(e) => setHistoryFromDate(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  title="From Date"
                />
              </div>
              <input
                type="date"
                value={historyToDate}
                onChange={(e) => setHistoryToDate(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                title="To Date"
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-6 text-xs">
              <span>
                Records: <strong>{historyBookings.length}</strong>
              </span>
              <span>
                Total Paid (excl. cancelled):{' '}
                <strong className="font-mono text-emerald-700">
                  ₹{historyBookings.filter((b) => b.status !== 'cancelled').reduce((s, b) => s + b.totalPaid, 0).toLocaleString('en-IN')}
                </strong>
              </span>
              <span>
                Completed: <strong>{historyBookings.filter((b) => b.status === 'completed').length}</strong>
              </span>
              <span>
                Cancelled: <strong className="text-rose-700">{historyBookings.filter((b) => b.status === 'cancelled').length}</strong>
              </span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {historyBookings.map((b) => (
                <div key={b.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-slate-700">{b.bookingRef}</span>
                      <span className="font-bold text-slate-900">{b.eventTitle}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClasses(b.status)}`}>
                        {statusLabel(b.status)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {b.eventDate} • {b.eventTime} • {b.buyerName} ({b.quantity}x {b.tierName})
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-black text-slate-900">
                      {b.totalPaid === 0 ? 'FREE' : `₹${b.totalPaid.toLocaleString('en-IN')}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className="px-2.5 py-1 rounded border border-slate-200 text-[11px] font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Receipt
                    </button>
                  </div>
                </div>
              ))}
              {historyBookings.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No past or completed bookings found in this date range.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: REPORTS & EXPORTS */}
        {activeTab === 'reports' && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div>
                <h3 className="text-base font-black text-slate-900">Downloadable Reports &amp; Exports</h3>
                <p className="text-xs text-slate-500">
                  Generate ready-to-share Excel (.xlsx) and CSV reports for accounting, GST filing, and operations
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => exportBookingsExcel(allBookings, 'Full')}
                  className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-left space-y-1 transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                  <span className="block font-black text-xs text-emerald-950">Bookings Report (.xlsx)</span>
                  <span className="block text-[11px] text-emerald-800">All bookings with fee, GST &amp; net payout columns</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportBookingsCsv(allBookings)}
                  className="p-4 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-left space-y-1 transition cursor-pointer"
                >
                  <Download className="w-5 h-5 text-blue-700" />
                  <span className="block font-black text-xs text-blue-950">Bookings Export (.csv)</span>
                  <span className="block text-[11px] text-blue-800">Lightweight CSV for spreadsheets &amp; CRM tools</span>
                </button>
                <button
                  type="button"
                  onClick={exportListingsExcel}
                  className="p-4 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-left space-y-1 transition cursor-pointer"
                >
                  <Layers className="w-5 h-5 text-teal-700" />
                  <span className="block font-black text-xs text-teal-950">Listings &amp; Courts (.xlsx)</span>
                  <span className="block text-[11px] text-teal-800">Complete catalog of courts, classes &amp; events</span>
                </button>
                <button
                  type="button"
                  onClick={exportSettlementExcel}
                  className="p-4 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-left space-y-1 transition cursor-pointer"
                >
                  <BarChart3 className="w-5 h-5 text-amber-700" />
                  <span className="block font-black text-xs text-amber-950">Settlement &amp; Tax (.xlsx)</span>
                  <span className="block text-[11px] text-amber-800">10% + 18% GST, TCS/TDS &amp; category revenue sheet</span>
                </button>
              </div>
            </div>

            {/* Revenue by Category */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
                <h4 className="text-sm font-black text-slate-900">Revenue by Category</h4>
                <div className="space-y-3">
                  {(['sports_court', 'activity', 'classes', 'event'] as const).map((catKey) => {
                    const st = analytics.categoryStats[catKey];
                    const total = analytics.grossRevenue || 1;
                    const pct = Math.min(100, Math.round((st.gross / total) * 100));
                    return (
                      <div key={catKey} className="space-y-1 text-xs">
                        <div className="flex justify-between font-bold">
                          <span className="text-slate-800">{listingTypeLabel(catKey)}s ({st.count} bookings)</span>
                          <span className="font-mono text-slate-900">₹{st.gross.toLocaleString('en-IN')} ({pct}%)</span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              catKey === 'sports_court'
                                ? 'bg-teal-600'
                                : catKey === 'classes'
                                ? 'bg-purple-600'
                                : catKey === 'activity'
                                ? 'bg-emerald-600'
                                : 'bg-orange-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
                <h4 className="text-sm font-black text-slate-900">Top Performing Listings</h4>
                {analytics.topListings.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">Booking performance will appear here once orders arrive.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {analytics.topListings.slice(0, 6).map((item, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 truncate block">{item.title}</span>
                          <span className="text-[10px] text-slate-500">
                            {listingTypeLabel(item.type)} • {item.bookings} booking(s) • {item.seats} seat(s)/slot(s)
                          </span>
                        </div>
                        <span className="font-mono font-black text-emerald-700 shrink-0">
                          ₹{item.gross.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: QR CHECK-IN */}
        {activeTab === 'checkin' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div className="max-w-xl space-y-2">
              <h3 className="text-base font-black text-slate-900">Official Dynamic QR Pass Gate Station</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Scan attendee 10-second rotating QR passes or verify by booking reference to prevent duplicate entry for events, classes, activities, and sports court slots.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {hostEvents.slice(0, 9).map((evt) => (
                <div key={evt.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-xs text-slate-900 block truncate">{evt.title}</span>
                    <span className="text-[10px] text-slate-500 block truncate">
                      {isSportsCourtEvent(evt) ? 'Sports Court' : getGatheringSubCategory(evt)} • {evt.date}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckInStationEvent(evt);
                      setShowCheckInStation(true);
                    }}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Scan
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: PAYOUTS & TAX */}
        {activeTab === 'payouts' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Direct Host Settlements &amp; Fee Breakdown ({HOST_AGREEMENT_VERSION})
                  </h3>
                  <p className="text-xs text-slate-600">
                    Payouts are disbursed directly to your verified bank account after the platform fee and applicable taxes.
                  </p>
                </div>
                <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full">
                  ✓ Agreement {HOST_AGREEMENT_VERSION} Active
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-slate-500 font-bold block">Gross Revenue</span>
                  <span className="text-xl font-black font-mono text-slate-900">
                    ₹{analytics.payout.gross.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <span className="text-amber-800 font-bold block">
                    Platform Fee ({PLATFORM_FEE_PCT}%) + GST ({GST_ON_FEE_PCT}%)
                  </span>
                  <span className="text-xl font-black font-mono text-amber-900">
                    -₹{analytics.payout.totalFeeDeduction.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-amber-800 block mt-0.5">
                    ₹{analytics.payout.platformFee} fee + ₹{analytics.payout.gstOnFee} GST ({EFFECTIVE_FEE_PCT.toFixed(1)}%)
                  </span>
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                  <span className="text-blue-800 font-bold block">Est. Statutory TCS / TDS</span>
                  <span className="text-xl font-black font-mono text-blue-900">
                    -₹{(analytics.payout.estTcs + analytics.payout.estTds).toFixed(2)}
                  </span>
                  <span className="text-[10px] text-blue-800 block mt-0.5">
                    TCS 0.5% (₹{analytics.payout.estTcs}) • TDS 0.1% (₹{analytics.payout.estTds})
                  </span>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <span className="text-emerald-800 font-bold block">Est. Net Bank Settlement</span>
                  <span className="text-xl font-black font-mono text-emerald-700">
                    ₹{analytics.payout.netAfterStatutory.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-emerald-800 block mt-0.5">
                    Before any applicable GST on ticket supply
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900">Platform Fee &amp; Tax Note (Flat 10% + Taxes • Coaching: 10% on 1st Month Fees)</p>
                  <p>
                    Per Host Master Agreement <strong>{HOST_AGREEMENT_VERSION}</strong>, Vernunt charges a flat{' '}
                    <strong>{PLATFORM_FEE_PCT}% platform fee + {GST_ON_FEE_PCT}% GST ({EFFECTIVE_FEE_PCT.toFixed(1)}% total)</strong> on events, workshops, activities &amp; sports courts.
                    For <strong>coaching classes &amp; recurring academies</strong>, Vernunt charges <strong>10% on the first month&apos;s fees + {GST_ON_FEE_PCT}% GST</strong> (0% from Month 2 onwards unless notified via Email/SMS).
                    TCS (Sec 52 CGST Act) and TDS (Sec 194-O / Sec 393(1)) apply strictly where statutory thresholds are met.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-indigo-600" />
                    <span>Executed Host Master Agreement (Lifetime Copy)</span>
                  </p>
                  <p className="text-[11px] text-indigo-800">
                    Version {HOST_AGREEMENT_VERSION} • Always available to view and download anytime, forever.
                    {(effectiveHostProfile as any)?.hostAgreementId ? ` Ref: ${(effectiveHostProfile as any).hostAgreementId}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowHostAgreementModal(true)}
                    className="px-3 py-2 bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pAny = effectiveHostProfile as any;
                      const data = buildHostAgreementData({
                        hostName: effectiveHostProfile?.parentName || effectiveHostProfile?.childName || 'Host Signatory',
                        organizationName: pAny?.organizationName || pAny?.hostOrganizationName || effectiveHostProfile?.parentName || '',
                        entityType: pAny?.businessType || effectiveHostProfile?.hostingEntityType || 'Individual',
                        category: pAny?.hostCategory || 'Events, Activities, Sports Courts & Coaching Classes',
                        email: effectiveHostProfile?.email || '',
                        phone: effectiveHostProfile?.phone || '',
                        address: [effectiveHostProfile?.area, effectiveHostProfile?.city, effectiveHostProfile?.state, effectiveHostProfile?.pincode].filter(Boolean).join(', '),
                        taxOrRegNumber: pAny?.gstNumber || pAny?.panNumber || '',
                        acceptedAt: pAny?.hostAgreementAcceptedAt || effectiveHostProfile?.slaAcceptedAt,
                        agreementId: pAny?.hostAgreementId,
                        acceptanceHash: pAny?.hostAgreementHash,
                      });
                      downloadHostAgreementPdf(data);
                    }}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={exportSettlementExcel}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Settlement &amp; Tax Sheet (.xlsx)</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Booking Details Modal */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-amber-300 block">Booking Receipt &amp; Actions</span>
                <h3 className="font-black text-sm font-mono">{selectedBooking.bookingRef}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Listing</span>
                <span className="font-bold text-sm text-slate-900 block">{selectedBooking.eventTitle}</span>
                <span className="text-slate-500">
                  {listingTypeLabel(selectedBooking.listingType)} • {selectedBooking.eventDate} • {selectedBooking.eventTime}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer</span>
                  <span className="font-bold text-slate-900 block">{selectedBooking.buyerName}</span>
                  {selectedBooking.childName && (
                    <span className="text-[11px] text-slate-600 block">Child/Player: {selectedBooking.childName}</span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Status</span>
                  <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClasses(selectedBooking.status)}`}>
                    {statusLabel(selectedBooking.status)}
                  </span>
                </div>
                <div className="col-span-2 flex flex-wrap gap-3 pt-1.5 border-t border-slate-200 text-[11px] text-slate-600">
                  {selectedBooking.buyerPhone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {selectedBooking.buyerPhone}
                    </span>
                  )}
                  {selectedBooking.buyerEmail && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3 h-3" /> {selectedBooking.buyerEmail}
                    </span>
                  )}
                </div>
              </div>
              {(() => {
                const fee = calculatePayoutBreakdown(selectedBooking.status === 'cancelled' ? 0 : selectedBooking.totalPaid);
                return (
                  <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span>Amount Paid ({selectedBooking.quantity}x {selectedBooking.tierName})</span>
                      <strong className="font-mono">₹{selectedBooking.totalPaid.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Platform Fee (10% + 18% GST)</span>
                      <span className="font-mono">-₹{fee.totalFeeDeduction.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-800 border-t border-emerald-200 pt-1">
                      <span>Est. Net to Host (before TCS/TDS)</span>
                      <span className="font-mono">₹{fee.netBeforeStatutory.toFixed(2)}</span>
                    </div>
                  </div>
                );
              })()}
              {selectedBooking.notes && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                  <strong>Note:</strong> {selectedBooking.notes}
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-2">
                {selectedBooking.status !== 'checked_in' && selectedBooking.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateBookingStatus(selectedBooking, 'checked_in')}
                    className="flex-1 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Mark Checked In
                  </button>
                )}
                {selectedBooking.status !== 'completed' && selectedBooking.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateBookingStatus(selectedBooking, 'completed')}
                    className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Mark Completed
                  </button>
                )}
                {selectedBooking.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateBookingStatus(selectedBooking, 'cancelled')}
                    className="py-2 px-3 border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Event / Class / Sports Court Wizard */}
      {wizardState.open && (
        <CreateEventWizardModal
          onClose={() => setWizardState((prev) => ({ ...prev, open: false }))}
          initialSubCategory={wizardState.subCategory}
          initialActivitySubType={wizardState.activitySubType}
          onAddEvent={(newEvent) => {
            onAddEvent(newEvent);
            setWizardState((prev) => ({ ...prev, open: false }));
            if (newEvent.approvalStatus === 'pending') {
              showToast(`Submitted "${newEvent.title}" for Admin approval. Email & SMS will be sent once approved.`);
            } else {
              showToast(`Published "${newEvent.title}" successfully!`);
            }
          }}
          userProfile={effectiveHostProfile}
        />
      )}

      {showCheckInStation && checkInStationEvent && (
        <EventOrganizerCheckInStation
          event={checkInStationEvent}
          onClose={() => {
            setShowCheckInStation(false);
            setCheckInStationEvent(null);
          }}
        />
      )}

      {selectedShareQrEvent && (
        <EventHostQrShareModal
          event={selectedShareQrEvent}
          onClose={() => setSelectedShareQrEvent(null)}
        />
      )}

      {/* Host Slot Availability Manager Modal (Block / Make Available) */}
      {slotManagerEvent && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSlotManagerEvent(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black">Manage Slot Availability</h3>
                <p className="text-xs text-slate-300 line-clamp-1">{slotManagerEvent.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSlotManagerEvent(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Close slot manager"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const slots = getEventSlotsList(slotManagerEvent);
              const blockedSet = new Set(getEventBlockedSlots(slotManagerEvent));
              const availableCount = slots.filter((s) => !blockedSet.has(s)).length;
              const blockedCount = slots.length - availableCount;
              return (
                <div className="p-5 overflow-y-auto space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                    <div className="flex items-center gap-3 font-bold">
                      <span className="text-emerald-700">Available: {availableCount}</span>
                      <span className="text-rose-700">Blocked: {blockedCount}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingSlots || blockedCount === 0}
                        onClick={() => void handleBulkSetAllSlots(slotManagerEvent, false)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Make All Available
                      </button>
                      <button
                        type="button"
                        disabled={savingSlots || availableCount === 0}
                        onClick={() => void handleBulkSetAllSlots(slotManagerEvent, true)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Block All Slots
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Click any slot to block or open for parents
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {slots.map((slot) => {
                        const isBlocked = blockedSet.has(slot);
                        return (
                          <div
                            key={slot}
                            className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs transition ${
                              isBlocked
                                ? 'bg-rose-50/70 border-rose-200'
                                : 'bg-emerald-50/60 border-emerald-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className={`font-bold truncate ${isBlocked ? 'text-rose-900 line-through' : 'text-slate-900'}`}>
                                {slot}
                              </div>
                              <div className={`text-[10px] font-bold uppercase ${isBlocked ? 'text-rose-600' : 'text-emerald-700'}`}>
                                {isBlocked ? 'Blocked by Host' : 'Available to Book'}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={savingSlots}
                              onClick={() => void handleToggleSlotBlocked(slotManagerEvent, slot)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50 ${
                                isBlocked
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-rose-600 hover:bg-rose-700 text-white'
                              }`}
                            >
                              {isBlocked ? 'Make Available' : 'Block Slot'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Add a New Time Slot
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCustomSlotInput}
                        onChange={(e) => setNewCustomSlotInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddCustomSlot(slotManagerEvent);
                          }
                        }}
                        placeholder="e.g. 06:00 PM - 07:00 PM"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        disabled={savingSlots || !newCustomSlotInput.trim()}
                        onClick={() => void handleAddCustomSlot(slotManagerEvent)}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Add Slot
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {showHostAgreementModal && (
        <HostEventAgreementModal
          isOpen={showHostAgreementModal}
          onClose={() => setShowHostAgreementModal(false)}
          isAccepted={Boolean((effectiveHostProfile as any)?.hostAgreementAccepted || (effectiveHostProfile as any)?.hostAgreementId || effectiveHostProfile?.slaAccepted)}
          hostName={effectiveHostProfile?.parentName || effectiveHostProfile?.childName || 'Host Signatory'}
          organizationName={(effectiveHostProfile as any)?.organizationName || (effectiveHostProfile as any)?.hostOrganizationName || effectiveHostProfile?.parentName || ''}
          entityType={(effectiveHostProfile as any)?.businessType || effectiveHostProfile?.hostingEntityType || 'Individual'}
          category={(effectiveHostProfile as any)?.hostCategory || 'Events, Activities, Sports Courts & Coaching Classes'}
          email={effectiveHostProfile?.email || ''}
          phone={effectiveHostProfile?.phone || ''}
          address={[effectiveHostProfile?.area, effectiveHostProfile?.city, effectiveHostProfile?.state, effectiveHostProfile?.pincode].filter(Boolean).join(', ')}
          taxOrRegNumber={(effectiveHostProfile as any)?.gstNumber || (effectiveHostProfile as any)?.panNumber || ''}
          acceptedAt={(effectiveHostProfile as any)?.hostAgreementAcceptedAt || effectiveHostProfile?.slaAcceptedAt}
          agreementId={(effectiveHostProfile as any)?.hostAgreementId}
          acceptanceHash={(effectiveHostProfile as any)?.hostAgreementHash}
        />
      )}
    </div>
  );
};
