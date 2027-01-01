import React, { useMemo, useState, useEffect } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Unlock,
  Plus,
  CheckCircle2,
  User,
  Phone,
  Trophy,
  Ban,
  Check,
} from 'lucide-react';
import { CommunityEvent } from '../../types.ts';
import { isSportsCourtEvent, getGatheringSubCategory } from '../../utils/gatheringCategories.ts';

export interface CalendarSlotBookingItem {
  id: string;
  bookingRef: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  tierName: string;
  quantity: number;
  totalPaid: number;
  status: 'confirmed' | 'checked_in' | 'pending' | 'completed' | 'cancelled';
  notes?: string;
  childName?: string;
}

interface HostCalendarSlotBoardProps {
  hostTitle: string;
  hostEvents: CommunityEvent[];
  bookings: CalendarSlotBookingItem[];
  initialSelectedEventId?: string | null;
  savingSlots?: boolean;
  onUpdateEventSlots: (
    evt: CommunityEvent,
    updates: {
      recurringSlots: string[];
      blockedSlots: string[];
      blockedDateSlots: Record<string, string[]>;
    },
    feedbackMsg: string
  ) => Promise<void> | void;
  onMarkBookingCheckedIn?: (bookingId: string) => void;
  onOpenCreateCourt: () => void;
  onOpenCreateEvent: () => void;
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDays(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  return toIsoDate(dt);
}

function formatDayMeta(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  const weekday = dt.toLocaleDateString('en-IN', { weekday: 'short' });
  const dayNum = String(dt.getDate()).padStart(2, '0');
  const month = dt.toLocaleDateString('en-IN', { month: 'short' });
  const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;
  return { weekday, dayNum, month, isWeekend };
}

function getSlotsForEvent(evt: CommunityEvent): string[] {
  const raw =
    evt.recurringSlots && evt.recurringSlots.length > 0
      ? evt.recurringSlots
      : evt.courtDetails?.bookingTimeSlots && evt.courtDetails.bookingTimeSlots.length > 0
      ? evt.courtDetails.bookingTimeSlots
      : evt.time
      ? [evt.time]
      : [
          '06:00 AM - 07:00 AM',
          '07:00 AM - 08:00 AM',
          '08:00 AM - 09:00 AM',
          '04:00 PM - 05:00 PM',
          '05:00 PM - 06:00 PM',
          '06:00 PM - 07:00 PM',
          '07:00 PM - 08:00 PM',
          '08:00 PM - 09:00 PM',
        ];
  return Array.from(new Set(raw.map((s) => String(s || '').trim()).filter(Boolean)));
}

function getRecurringBlocked(evt: CommunityEvent): string[] {
  return Array.from(
    new Set(
      [
        ...(Array.isArray(evt.blockedSlots) ? evt.blockedSlots : []),
        ...(Array.isArray(evt.courtDetails?.blockedSlots) ? evt.courtDetails.blockedSlots : []),
      ]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    )
  );
}

function getDateBlockedMap(evt: CommunityEvent): Record<string, string[]> {
  const merged: Record<string, string[]> = {};
  const sources = [evt.blockedDateSlots, evt.courtDetails?.blockedDateSlots];
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const [dateKey, list] of Object.entries(src)) {
      if (!Array.isArray(list)) continue;
      merged[dateKey] = Array.from(
        new Set([...(merged[dateKey] || []), ...list.map((s) => String(s || '').trim()).filter(Boolean)])
      );
    }
  }
  return merged;
}

export const HostCalendarSlotBoard: React.FC<HostCalendarSlotBoardProps> = ({
  hostTitle,
  hostEvents,
  bookings,
  initialSelectedEventId,
  savingSlots = false,
  onUpdateEventSlots,
  onMarkBookingCheckedIn,
  onOpenCreateCourt,
  onOpenCreateEvent,
}) => {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [stripStartDate, setStripStartDate] = useState<string>(todayIso);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialSelectedEventId || hostEvents[0]?.id || ''
  );
  const [blockScope, setBlockScope] = useState<'date' | 'recurring'>('date');
  const [selectedMobileCourt, setSelectedMobileCourt] = useState<number>(1);
  const [newSlotInput, setNewSlotInput] = useState<string>('');
  const [inspectedBooking, setInspectedBooking] = useState<CalendarSlotBookingItem | null>(null);

  useEffect(() => {
    if (initialSelectedEventId && hostEvents.some((e) => e.id === initialSelectedEventId)) {
      setSelectedEventId(initialSelectedEventId);
    } else if (hostEvents.length > 0 && !hostEvents.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(hostEvents[0].id);
    } else if (hostEvents.length === 0) {
      setSelectedEventId('');
    }
  }, [initialSelectedEventId, hostEvents, selectedEventId]);

  const activeEvent = useMemo(
    () => hostEvents.find((e) => e.id === selectedEventId) || hostEvents[0] || null,
    [hostEvents, selectedEventId]
  );

  const visibleDays = useMemo(
    () => Array.from({ length: 14 }, (_, idx) => addDays(stripStartDate, idx)),
    [stripStartDate]
  );

  const slots = useMemo(() => (activeEvent ? getSlotsForEvent(activeEvent) : []), [activeEvent]);
  const recurringBlocked = useMemo(
    () => (activeEvent ? getRecurringBlocked(activeEvent) : []),
    [activeEvent]
  );
  const dateBlockedMap = useMemo(
    () => (activeEvent ? getDateBlockedMap(activeEvent) : {}),
    [activeEvent]
  );

  const isCourt = activeEvent ? isSportsCourtEvent(activeEvent) : false;
  const courtsCount = Math.max(1, Math.min(12, activeEvent?.courtDetails?.courtsCount || 1));
  const courtColumns = useMemo(
    () =>
      isCourt
        ? Array.from({ length: courtsCount }, (_, i) => ({
            index: i + 1,
            label: `Court ${i + 1}`,
          }))
        : [{ index: 1, label: getGatheringSubCategory(activeEvent!) === 'classes' ? 'Class Batch' : 'Session' }],
    [isCourt, courtsCount, activeEvent]
  );

  const eventBookings = useMemo(() => {
    if (!activeEvent) return [];
    return bookings.filter((b) => b.eventId === activeEvent.id && b.status !== 'cancelled');
  }, [bookings, activeEvent]);

  const selectedDateBookings = useMemo(() => {
    return eventBookings.filter(
      (b) => !b.eventDate || b.eventDate === selectedDate || b.eventDate.includes(selectedDate)
    );
  }, [eventBookings, selectedDate]);

  useEffect(() => {
    if (selectedMobileCourt > courtsCount) {
      setSelectedMobileCourt(1);
    }
  }, [courtsCount, selectedMobileCourt]);

  // Match bookings for a given date + slot + court column
  const findCellBooking = (dateIso: string, slotLabel: string, courtIndex: number): CalendarSlotBookingItem | undefined => {
    const slotNorm = slotLabel.toLowerCase().trim();
    const courtToken = `court ${courtIndex}`;
    return eventBookings.find((b) => {
      const dateMatch = !b.eventDate || b.eventDate.includes(dateIso) || b.eventDate === dateIso;
      if (!dateMatch) return false;
      const timeNorm = (b.eventTime || '').toLowerCase();
      const timeMatch = timeNorm.includes(slotNorm) || slotNorm.includes(timeNorm);
      if (!timeMatch) return false;
      if (!isCourt || courtsCount === 1) return true;
      const hasCourtMarker = /court\s+\d+/i.test(timeNorm) || /court\s+\d+/i.test(b.tierName || '');
      if (hasCourtMarker) {
        return timeNorm.includes(courtToken) || (b.tierName || '').toLowerCase().includes(courtToken);
      }
      return courtIndex === 1;
    });
  };

  const isCellBlocked = (dateIso: string, slotLabel: string, courtIndex: number): { blocked: boolean; recurring: boolean } => {
    const courtKey = `${courtIndex}::${slotLabel}`;
    if (recurringBlocked.includes(slotLabel) || recurringBlocked.includes(courtKey)) {
      return { blocked: true, recurring: true };
    }
    const dayList = dateBlockedMap[dateIso] || [];
    if (dayList.includes(slotLabel) || dayList.includes(courtKey)) {
      return { blocked: true, recurring: false };
    }
    return { blocked: false, recurring: false };
  };

  const summary = useMemo(() => {
    let available = 0;
    let blocked = 0;
    let booked = 0;
    for (const slot of slots) {
      for (const col of courtColumns) {
        if (findCellBooking(selectedDate, slot, col.index)) {
          booked += 1;
        } else if (isCellBlocked(selectedDate, slot, col.index).blocked) {
          blocked += 1;
        } else {
          available += 1;
        }
      }
    }
    return { available, blocked, booked, total: slots.length * courtColumns.length };
  }, [slots, courtColumns, selectedDate, recurringBlocked, dateBlockedMap, eventBookings]);

  const handleToggleCell = async (slotLabel: string, courtIndex: number) => {
    if (!activeEvent || savingSlots) return;
    const courtKey = isCourt && courtsCount > 1 ? `${courtIndex}::${slotLabel}` : slotLabel;
    const nextRecurring = new Set(recurringBlocked);
    const nextDateMap: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(dateBlockedMap)) {
      nextDateMap[k] = [...v];
    }

    const cellState = isCellBlocked(selectedDate, slotLabel, courtIndex);

    if (blockScope === 'recurring') {
      if (cellState.recurring) {
        nextRecurring.delete(slotLabel);
        nextRecurring.delete(courtKey);
        await onUpdateEventSlots(
          activeEvent,
          { recurringSlots: slots, blockedSlots: Array.from(nextRecurring), blockedDateSlots: nextDateMap },
          `Opened ${isCourt && courtsCount > 1 ? `Court ${courtIndex} · ` : ''}${slotLabel} across all dates.`
        );
      } else {
        nextRecurring.add(courtKey);
        await onUpdateEventSlots(
          activeEvent,
          { recurringSlots: slots, blockedSlots: Array.from(nextRecurring), blockedDateSlots: nextDateMap },
          `Blocked ${isCourt && courtsCount > 1 ? `Court ${courtIndex} · ` : ''}${slotLabel} on all dates.`
        );
      }
      return;
    }

    // Per-date block / unblock
    const daySet = new Set(nextDateMap[selectedDate] || []);
    if (cellState.blocked) {
      // Unblock from both date-level and recurring if it was blocked at recurring level
      daySet.delete(slotLabel);
      daySet.delete(courtKey);
      nextRecurring.delete(slotLabel);
      nextRecurring.delete(courtKey);
      if (daySet.size === 0) delete nextDateMap[selectedDate];
      else nextDateMap[selectedDate] = Array.from(daySet);
      await onUpdateEventSlots(
        activeEvent,
        { recurringSlots: slots, blockedSlots: Array.from(nextRecurring), blockedDateSlots: nextDateMap },
        `Made ${isCourt && courtsCount > 1 ? `Court ${courtIndex} · ` : ''}${slotLabel} available on ${selectedDate}.`
      );
    } else {
      daySet.add(courtKey);
      nextDateMap[selectedDate] = Array.from(daySet);
      await onUpdateEventSlots(
        activeEvent,
        { recurringSlots: slots, blockedSlots: Array.from(nextRecurring), blockedDateSlots: nextDateMap },
        `Blocked ${isCourt && courtsCount > 1 ? `Court ${courtIndex} · ` : ''}${slotLabel} for ${selectedDate}.`
      );
    }
  };

  const handleFullDayAction = async (blockFullDay: boolean) => {
    if (!activeEvent || savingSlots) return;
    const nextDateMap: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(dateBlockedMap)) {
      nextDateMap[k] = [...v];
    }
    const nextRecurring = blockFullDay ? [...recurringBlocked] : [];

    if (blockFullDay) {
      const keysToBlock: string[] = [];
      for (const slot of slots) {
        if (isCourt && courtsCount > 1) {
          for (const col of courtColumns) {
            keysToBlock.push(`${col.index}::${slot}`);
          }
        } else {
          keysToBlock.push(slot);
        }
      }
      nextDateMap[selectedDate] = Array.from(new Set(keysToBlock));
      await onUpdateEventSlots(
        activeEvent,
        { recurringSlots: slots, blockedSlots: nextRecurring, blockedDateSlots: nextDateMap },
        `Blocked all slots on ${selectedDate} for ${activeEvent.title}.`
      );
    } else {
      delete nextDateMap[selectedDate];
      await onUpdateEventSlots(
        activeEvent,
        { recurringSlots: slots, blockedSlots: nextRecurring, blockedDateSlots: nextDateMap },
        `Opened all slots on ${selectedDate} for ${activeEvent.title}.`
      );
    }
  };

  const handleToggleEntireRow = async (slotLabel: string, shouldClose: boolean) => {
    if (!activeEvent || savingSlots) return;
    const nextRecurring = new Set(recurringBlocked);
    const nextDateMap: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(dateBlockedMap)) {
      nextDateMap[k] = [...v];
    }

    const keysForRow =
      isCourt && courtsCount > 1
        ? courtColumns.map((col) => `${col.index}::${slotLabel}`)
        : [slotLabel];

    if (blockScope === 'recurring') {
      if (shouldClose) {
        keysForRow.forEach((k) => nextRecurring.add(k));
      } else {
        nextRecurring.delete(slotLabel);
        keysForRow.forEach((k) => nextRecurring.delete(k));
      }
    } else {
      const daySet = new Set(nextDateMap[selectedDate] || []);
      if (shouldClose) {
        keysForRow.forEach((k) => daySet.add(k));
      } else {
        daySet.delete(slotLabel);
        keysForRow.forEach((k) => daySet.delete(k));
        nextRecurring.delete(slotLabel);
        keysForRow.forEach((k) => nextRecurring.delete(k));
      }
      if (daySet.size === 0) delete nextDateMap[selectedDate];
      else nextDateMap[selectedDate] = Array.from(daySet);
    }

    await onUpdateEventSlots(
      activeEvent,
      { recurringSlots: slots, blockedSlots: Array.from(nextRecurring), blockedDateSlots: nextDateMap },
      `${shouldClose ? 'Closed' : 'Opened'} ${slotLabel} across all courts${blockScope === 'recurring' ? ' (all dates)' : ` on ${selectedDate}`}.`
    );
  };

  const handleAddSlot = async () => {
    if (!activeEvent || savingSlots) return;
    const trimmed = newSlotInput.trim();
    if (!trimmed) return;
    if (slots.includes(trimmed)) {
      setNewSlotInput('');
      return;
    }
    const nextSlots = [...slots, trimmed];
    setNewSlotInput('');
    await onUpdateEventSlots(
      activeEvent,
      { recurringSlots: nextSlots, blockedSlots: recurringBlocked, blockedDateSlots: dateBlockedMap },
      `Added time slot "${trimmed}" to ${activeEvent.title}.`
    );
  };

  // Empty state for newly signed-up hosts with zero listings
  if (hostEvents.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
          <Calendar className="w-6 h-6" />
        </div>
        <div className="max-w-md mx-auto space-y-1.5">
          <h3 className="text-base font-bold text-slate-900">
            {hostTitle} Calendar &amp; Slot Board
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            You have no courts, classes, or activities listed yet. Add your first sports court or class to manage Playo-style daily slot availability, block maintenance hours, and track player bookings here.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenCreateCourt}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>List Sports Court</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreateEvent}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>List Class or Event</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Top Venue & Listing Bar (Playo Partner Style) */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Manage Bookings &amp; Slots</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Tap any slot switch to open or close availability instantly. Booked slots appear in blue with player details.
            </p>
          </div>

          {/* Listing Switcher (Host's own listings only) */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select listing to manage calendar"
              value={activeEvent?.id || ''}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                setInspectedBooking(null);
              }}
              className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none min-w-[220px]"
            >
              {hostEvents.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {isSportsCourtEvent(evt)
                    ? `${evt.courtDetails?.sportType || 'Court'} — ${evt.title}`
                    : evt.title}
                  {evt.approvalStatus === 'pending' ? ' (Pending Approval)' : ''}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Jump to date"
              value={selectedDate}
              onChange={(e) => {
                if (!e.target.value) return;
                setSelectedDate(e.target.value);
                setStripStartDate(e.target.value);
              }}
              className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Selected Venue Summary Strip (Clean Unboxed Metadata) */}
        {activeEvent && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">{activeEvent.title}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isCourt
                  ? `${activeEvent.courtDetails?.sportType || 'Sports'} · ${courtsCount} Court${courtsCount > 1 ? 's' : ''} · ${activeEvent.courtDetails?.surfaceType || 'Standard'}`
                  : activeEvent.category || 'Listing'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {activeEvent.ticketPrice ? `₹${activeEvent.ticketPrice}${isCourt ? '/hr' : ''}` : 'FREE'}
              </span>
              {activeEvent.approvalStatus === 'pending' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700">Pending Admin Approval</span>
                </>
              )}
              {activeEvent.approvalStatus === 'rejected' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-rose-700">Needs Revision (Rejected)</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 sm:gap-4 text-xs tabular-nums">
              <span className="text-emerald-700 font-bold">
                {summary.available} Open
              </span>
              <span className="text-indigo-700 font-bold">
                {summary.booked} Booked
              </span>
              <span className="text-rose-700 font-bold">
                {summary.blocked} Closed
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Playo-Style 14-Day Horizontal Date Strip */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-white space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStripStartDate(addDays(stripStartDate, -7))}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="Previous 7 days"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStripStartDate(todayIso);
                setSelectedDate(todayIso);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setStripStartDate(addDays(stripStartDate, 7))}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="Next 7 days"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Scope Mode & Quick Full-Day Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setBlockScope('date')}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap ${
                  blockScope === 'date' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Selected Date Only
              </button>
              <button
                type="button"
                onClick={() => setBlockScope('recurring')}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap ${
                  blockScope === 'recurring' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Dates (Recurring)
              </button>
            </div>

            <button
              type="button"
              disabled={savingSlots}
              onClick={() => handleFullDayAction(false)}
              className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Unlock className="w-3 h-3" />
              <span>Open All Day</span>
            </button>
            <button
              type="button"
              disabled={savingSlots}
              onClick={() => handleFullDayAction(true)}
              className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Ban className="w-3 h-3" />
              <span>Close All Day</span>
            </button>
          </div>
        </div>

        {/* Date Cards Strip */}
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5 overflow-x-auto pb-0.5">
          {visibleDays.map((iso) => {
            const meta = formatDayMeta(iso);
            const isSelected = iso === selectedDate;
            const isToday = iso === todayIso;
            const dayBlockedCount = (dateBlockedMap[iso] || []).length;
            const dayBookingsCount = eventBookings.filter(
              (b) => b.eventDate && (b.eventDate === iso || b.eventDate.includes(iso))
            ).length;

            return (
              <button
                key={iso}
                type="button"
                onClick={() => {
                  setSelectedDate(iso);
                  setInspectedBooking(null);
                }}
                className={`px-1.5 py-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center justify-center min-w-[54px] ${
                  isSelected
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : meta.isWeekend
                    ? 'bg-slate-50 border-slate-200 text-slate-800 hover:border-emerald-400'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
                }`}
              >
                <span className={`text-[10px] font-semibold ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                  {isToday ? 'Today' : meta.weekday}
                </span>
                <span className="text-sm font-bold tabular-nums leading-tight mt-0.5">{meta.dayNum}</span>
                <span className={`text-[10px] ${isSelected ? 'text-emerald-100' : 'text-slate-400'}`}>
                  {meta.month}
                </span>
                {(dayBookingsCount > 0 || dayBlockedCount > 0) && (
                  <span
                    className={`text-[9px] font-semibold mt-1 tabular-nums ${
                      isSelected ? 'text-white' : dayBookingsCount > 0 ? 'text-indigo-700' : 'text-rose-600'
                    }`}
                  >
                    {dayBookingsCount > 0 ? `${dayBookingsCount} bk` : `${dayBlockedCount} blk`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* MOBILE-FIRST ONE-TAP OPEN / CLOSE LIST */}
      <div className="md:hidden p-4 space-y-3 bg-white">
        {isCourt && courtsCount > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {courtColumns.map((col) => (
              <button
                key={col.index}
                type="button"
                onClick={() => setSelectedMobileCourt(col.index)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedMobileCourt === col.index
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {col.label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2">
          {slots.map((slot) => {
            const courtIdx = isCourt && courtsCount > 1 ? selectedMobileCourt : 1;
            const booking = findCellBooking(selectedDate, slot, courtIdx);
            const blockInfo = isCellBlocked(selectedDate, slot, courtIdx);

            if (booking) {
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setInspectedBooking(booking)}
                  className="w-full p-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/90 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 tabular-nums">{slot}</div>
                    <div className="text-xs font-bold text-indigo-900 truncate mt-0.5">
                      {booking.buyerName} · ₹{booking.totalPaid.toLocaleString('en-IN')}
                    </div>
                    {booking.notes && (
                      <div className="text-[11px] text-indigo-700 truncate">{booking.notes}</div>
                    )}
                  </div>
                  <span className="px-2.5 py-1.5 rounded-xl bg-indigo-600 text-white text-[11px] font-bold shrink-0">
                    {booking.status === 'checked_in' ? 'Checked In' : 'Booked'}
                  </span>
                </button>
              );
            }

            const isOpen = !blockInfo.blocked;
            return (
              <div
                key={slot}
                className={`w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
                  isOpen
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-rose-200 bg-rose-50/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 tabular-nums flex items-center gap-1.5">
                    <Clock className={`w-3.5 h-3.5 shrink-0 ${isOpen ? 'text-emerald-600' : 'text-rose-500'}`} />
                    <span>{slot}</span>
                  </div>
                  <span className={`text-[11px] font-semibold mt-0.5 block ${isOpen ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {isOpen
                      ? 'Open for online booking'
                      : blockInfo.recurring
                      ? 'Closed (All Dates)'
                      : 'Closed for this date'}
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isOpen}
                  disabled={savingSlots}
                  onClick={() => handleToggleCell(slot, courtIdx)}
                  className={`relative inline-flex h-9 w-[86px] items-center rounded-full px-1 transition cursor-pointer shrink-0 disabled:opacity-50 ${
                    isOpen ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full bg-white shadow-sm transition-transform flex items-center justify-center ${
                      isOpen ? 'translate-x-[50px]' : 'translate-x-0'
                    }`}
                  >
                    {isOpen ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-rose-700" />
                    )}
                  </span>
                  <span
                    className={`absolute text-[10px] font-black text-white uppercase ${
                      isOpen ? 'left-2.5' : 'right-2.5'
                    }`}
                  >
                    {isOpen ? 'Open' : 'Off'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* DESKTOP COURT × TIME SLOT MATRIX */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-2.5 px-4 text-left font-semibold w-52 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                Time Slot ({selectedDate})
              </th>
              {courtColumns.map((col) => (
                <th key={col.index} className="py-2.5 px-3 text-left font-semibold min-w-[160px]">
                  {col.label}
                </th>
              ))}
              {isCourt && courtsCount > 1 && (
                <th className="py-2.5 px-3 text-center font-semibold min-w-[120px] border-l border-slate-200">
                  All Courts
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {slots.map((slot) => {
              const allRowBlocked = courtColumns.every(
                (col) => isCellBlocked(selectedDate, slot, col.index).blocked
              );
              return (
                <tr key={slot} className="hover:bg-slate-50/50">
                  <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap sticky left-0 bg-white z-10 border-r border-slate-200">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{slot}</span>
                    </div>
                  </td>
                  {courtColumns.map((col) => {
                    const booking = findCellBooking(selectedDate, slot, col.index);
                    const blockInfo = isCellBlocked(selectedDate, slot, col.index);

                    if (booking) {
                      return (
                        <td key={col.index} className="p-2">
                          <button
                            type="button"
                            onClick={() => setInspectedBooking(booking)}
                            className={`w-full text-left px-3 py-2 rounded-lg border transition cursor-pointer ${
                              inspectedBooking?.id === booking.id
                                ? 'bg-indigo-600 text-white border-indigo-700'
                                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border-indigo-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold text-[11px]">
                              <span className="truncate">{booking.buyerName}</span>
                              <span className="font-mono tabular-nums shrink-0">
                                ₹{booking.totalPaid.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div
                              className={`text-[10px] truncate mt-0.5 ${
                                inspectedBooking?.id === booking.id ? 'text-indigo-100' : 'text-indigo-700'
                              }`}
                            >
                              {booking.status === 'checked_in' ? 'Checked In' : 'Booked'} · {booking.bookingRef}
                            </div>
                          </button>
                        </td>
                      );
                    }

                    if (blockInfo.blocked) {
                      return (
                        <td key={col.index} className="p-2">
                          <button
                            type="button"
                            disabled={savingSlots}
                            onClick={() => handleToggleCell(slot, col.index)}
                            className="w-full px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 transition flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
                            title="Click to open this slot"
                          >
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>{blockInfo.recurring ? 'Closed (All)' : 'Closed'}</span>
                            </span>
                            <span className="text-[10px] font-bold underline">Open</span>
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td key={col.index} className="p-2">
                        <button
                          type="button"
                          disabled={savingSlots}
                          onClick={() => handleToggleCell(slot, col.index)}
                          className="w-full px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 transition flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
                          title="Click to close this slot"
                        >
                          <span className="inline-flex items-center gap-1.5 font-bold">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Open</span>
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700">Close</span>
                        </button>
                      </td>
                    );
                  })}
                  {isCourt && courtsCount > 1 && (
                    <td className="p-2 text-center border-l border-slate-100">
                      <button
                        type="button"
                        disabled={savingSlots}
                        onClick={() => handleToggleEntireRow(slot, !allRowBlocked)}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                          allRowBlocked
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'
                        }`}
                      >
                        {allRowBlocked ? 'Open All' : 'Close All'}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Inspected Booking Inline Detail Drawer */}
      {inspectedBooking && (
        <div className="p-4 border-t border-indigo-200 bg-indigo-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-bold text-indigo-950 flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-indigo-600" />
              <span>{inspectedBooking.buyerName}</span>
              <span className="font-mono text-[11px] text-indigo-700">({inspectedBooking.bookingRef})</span>
            </div>
            <div className="text-indigo-800 flex flex-wrap items-center gap-2">
              {inspectedBooking.buyerPhone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {inspectedBooking.buyerPhone}
                </span>
              )}
              <span>·</span>
              <span>{inspectedBooking.eventTime}</span>
              <span>·</span>
              <span className="font-mono font-bold">₹{inspectedBooking.totalPaid.toLocaleString('en-IN')}</span>
              <span>·</span>
              <span className="capitalize font-semibold">{inspectedBooking.status.replace('_', ' ')}</span>
            </div>
            {inspectedBooking.notes && (
              <div className="text-[11px] font-semibold text-indigo-900">
                {inspectedBooking.notes}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onMarkBookingCheckedIn && inspectedBooking.status !== 'checked_in' && (
              <button
                type="button"
                onClick={() => {
                  onMarkBookingCheckedIn(inspectedBooking.id);
                  setInspectedBooking({ ...inspectedBooking, status: 'checked_in' });
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Checked In</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setInspectedBooking(null)}
              className="px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-800 font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Bookings for Selected Date (Instant Manage View) */}
      <div className="p-4 border-t border-slate-200 bg-white space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
            Bookings on {selectedDate} ({selectedDateBookings.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            {selectedDate === todayIso ? 'Today' : formatDayMeta(selectedDate).weekday}
          </span>
        </div>

        {selectedDateBookings.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No bookings for this date yet. Open slots above are ready for parents &amp; players to book.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {selectedDateBookings.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-slate-900 truncate">{b.buyerName}</div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {b.eventTime || 'Standard Slot'} · ₹{b.totalPaid.toLocaleString('en-IN')}
                  </div>
                  {b.notes && (
                    <div className="text-[11px] font-semibold text-emerald-700 truncate">{b.notes}</div>
                  )}
                </div>
                {onMarkBookingCheckedIn && b.status !== 'checked_in' ? (
                  <button
                    type="button"
                    onClick={() => onMarkBookingCheckedIn(b.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Check In
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold shrink-0">
                    {b.status === 'checked_in' ? 'Checked In' : 'Booked'}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer: Add Custom Time Slot */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
          <input
            type="text"
            value={newSlotInput}
            onChange={(e) => setNewSlotInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddSlot();
              }
            }}
            placeholder="Add custom slot (e.g. 05:00 AM - 06:00 AM)"
            className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={savingSlots || !newSlotInput.trim()}
            onClick={handleAddSlot}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Slot</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Changes sync instantly to the parent booking calendar.
        </p>
      </div>
    </div>
  );
};

export default HostCalendarSlotBoard;
