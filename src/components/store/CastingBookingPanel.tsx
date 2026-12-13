import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Sparkles,
  MapPin,
  ShieldCheck,
  Truck,
  Info,
  Lock,
} from 'lucide-react';
import {
  CASTING_PACKAGES,
  CASTING_ADDONS,
  CASTING_FRAME_SIZES,
  CASTING_WEEKEND_TIME_SLOTS,
  buildWeekendCalendarMonth,
  calculateCastingDistanceAndTravelFee,
  calculateCastingSplitAmounts,
  calculateSelectedAddOnsTotal,
  formatBookingDateLabel,
  getNextAvailableWeekendIso,
  type CastingPackageOption,
} from '../../utils/castingServiceUtils';
import type { LocalityItem } from '../../utils/geolocation';

export interface CastingBookingSelection {
  packageOption: CastingPackageOption;
  selectedAddOns: string[];
  appointmentDate: string;
  appointmentTimeSlot: string;
  customerPincode: string;
  distanceKm: number;
  travelFee: number;
  travelTierLabel: string;
  serviceable: boolean;
  babyOrFamilyName: string;
  specialNotes: string;
}

interface CastingBookingPanelProps {
  selectedLocality?: LocalityItem | null;
  value: CastingBookingSelection;
  onChange: (next: CastingBookingSelection) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const CastingBookingPanel: React.FC<CastingBookingPanelProps> = ({
  selectedLocality,
  value,
  onChange,
}) => {
  const initialDate = useMemo(() => {
    const iso = value.appointmentDate || getNextAvailableWeekendIso();
    const [y, m] = iso.split('-').map(Number);
    return { year: y || new Date().getFullYear(), month: (m ? m - 1 : new Date().getMonth()) };
  }, [value.appointmentDate]);

  const [calYear, setCalYear] = useState(initialDate.year);
  const [calMonth, setCalMonth] = useState(initialDate.month);

  const calendarCells = useMemo(
    () => buildWeekendCalendarMonth(calYear, calMonth),
    [calYear, calMonth]
  );

  const travelCalc = useMemo(() => {
    const cleanPin = (value.customerPincode || selectedLocality?.pincode || '').replace(/\D/g, '').slice(0, 6);
    return calculateCastingDistanceAndTravelFee({
      pincode: cleanPin,
      localityName: selectedLocality?.name,
      city: selectedLocality?.city,
      lat: !cleanPin || cleanPin === selectedLocality?.pincode ? selectedLocality?.lat : undefined,
      lng: !cleanPin || cleanPin === selectedLocality?.pincode ? selectedLocality?.lng : undefined,
    });
  }, [value.customerPincode, selectedLocality]);

  const addOnSummary = useMemo(
    () => calculateSelectedAddOnsTotal(value.selectedAddOns),
    [value.selectedAddOns]
  );

  const splitBreakdown = useMemo(() => {
    const total =
      value.packageOption.price +
      addOnSummary.pricedAddOnsTotal +
      (travelCalc.serviceable ? travelCalc.travelFee : 0);
    return calculateCastingSplitAmounts(total);
  }, [value.packageOption.price, addOnSummary.pricedAddOnsTotal, travelCalc.serviceable, travelCalc.travelFee]);

  const handleSelectPackage = (pkg: CastingPackageOption) => {
    onChange({
      ...value,
      packageOption: pkg,
      distanceKm: travelCalc.distanceKm,
      travelFee: travelCalc.travelFee,
      travelTierLabel: travelCalc.tierLabel,
      serviceable: travelCalc.serviceable,
    });
  };

  const handleToggleAddOn = (label: string) => {
    const exists = value.selectedAddOns.includes(label);
    const nextAddOns = exists
      ? value.selectedAddOns.filter((item) => item !== label)
      : [...value.selectedAddOns, label];
    onChange({ ...value, selectedAddOns: nextAddOns });
  };

  const handlePincodeChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    const calc = calculateCastingDistanceAndTravelFee({
      pincode: clean,
      localityName: clean.length === 6 ? '' : selectedLocality?.name,
      city: clean.length === 6 ? '' : selectedLocality?.city,
      lat: clean.length === 6 ? undefined : selectedLocality?.lat,
      lng: clean.length === 6 ? undefined : selectedLocality?.lng,
    });
    onChange({
      ...value,
      customerPincode: clean,
      distanceKm: calc.distanceKm,
      travelFee: calc.travelFee,
      travelTierLabel: calc.tierLabel,
      serviceable: calc.serviceable,
    });
  };

  const prevMonth = () => {
    const now = new Date();
    const isCurrentMonth = calYear === now.getFullYear() && calMonth === now.getMonth();
    if (isCurrentMonth) return;
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-5 my-4">
      {/* 1. Casting Package Selector */}
      <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" />
            1. Select Your 3D Casting Package
          </h4>
          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            Baby Details &amp; Name Included FREE
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {CASTING_PACKAGES.map((pkg) => {
            const isSelected = value.packageOption.id === pkg.id;
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => handleSelectPackage(pkg)}
                className={`text-left p-3 rounded-xl border-2 transition-all cursor-pointer relative ${
                  isSelected
                    ? 'border-teal-600 bg-white shadow-sm ring-2 ring-teal-500/20'
                    : 'border-slate-200 bg-white/80 hover:border-amber-300'
                }`}
              >
                {pkg.isPopular && (
                  <span className="absolute -top-2 right-2.5 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500 text-white">
                    Most Popular
                  </span>
                )}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 leading-snug">{pkg.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{pkg.subtitle}</p>
                    <p className="text-[10.5px] font-bold text-teal-800 mt-1">
                      Standard Frame: {pkg.approxFrameSize}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-teal-800">₹{pkg.price.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-slate-400 line-through">₹{pkg.regularPrice.toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-emerald-800 font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Complimentary: Baby Birth Details (DOB, weight, time, blood group charms) &amp; Baby/Family Name included at ₹0.</span>
        </div>

        {/* Standard Photo Frame Sizes (Included in Base Cost) */}
        <div className="bg-white/95 border border-amber-200 rounded-xl p-3 space-y-2 text-[11px] text-slate-700">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-extrabold text-slate-900">
              Included Standard Photo Frame Sizes (Approx.)
            </span>
            <span className="text-[10px] font-bold text-emerald-700">
              Included in Base Package Cost
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {CASTING_FRAME_SIZES.map((fs) => (
              <div key={fs.packageLabel} className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="block text-[10px] text-slate-500 font-semibold">{fs.packageLabel}</span>
                <span className="block text-xs font-extrabold text-slate-900 font-mono">{fs.approxSize}</span>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 pt-1 text-[11px] text-amber-950 leading-snug">
            <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Frame &amp; Customisation Note:</strong> Listed package prices include a <strong>standard photo frame without lighting</strong>. Larger frame sizes, alternative frame styles, or lighting incur extra charges. Final frame dimensions may vary slightly depending on mould proportions, and the exact size will be confirmed by our assigned 3D casting specialist during your home visit.
            </span>
          </div>
        </div>
      </div>

      {/* 2. Optional Add-Ons (Exact Add-On Pricing) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-extrabold text-slate-900">2. Optional Frame Add-Ons</h4>
          <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
            {addOnSummary.pricedAddOnsTotal > 0
              ? `Selected Add-Ons: +₹${addOnSummary.pricedAddOnsTotal.toLocaleString('en-IN')}`
              : 'Transparent Add-On Pricing'}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          Upgrade your standard keepsake frame with floral decor, full-frame HD photo backdrop, ambient LED lighting, or bespoke custom themes.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CASTING_ADDONS.map((addon) => {
            const checked = value.selectedAddOns.includes(addon.label);
            return (
              <label
                key={addon.id}
                className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                  checked
                    ? 'border-teal-500 bg-teal-50/50'
                    : 'border-slate-200 hover:border-slate-300 bg-slate-50/40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleAddOn(addon.label)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-xs font-bold text-slate-900">{addon.label}</p>
                    <span className="text-[11px] font-extrabold font-mono text-teal-700 shrink-0">
                      {addon.pricingNote}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug mt-0.5">{addon.description}</p>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* 3. Weekend-Only Home Visit Booking Calendar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-teal-600" />
            3. Book Home-Visit Slot (Weekends Only)
          </h4>
          <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
            Sat &amp; Sun Available • Weekdays Disabled
          </span>
        </div>

        {/* Calendar Month Header */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 text-slate-700 transition-colors cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-extrabold text-slate-900">
              {MONTH_NAMES[calMonth]} {calYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 text-slate-700 transition-colors cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAY_HEADERS.map((day, idx) => {
              const isWknd = idx === 0 || idx === 6;
              return (
                <div
                  key={day}
                  className={`text-center text-[10px] font-extrabold py-1 ${
                    isWknd ? 'text-teal-700' : 'text-slate-400'
                  }`}
                >
                  {day}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              const isSelected = value.appointmentDate === cell.iso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={cell.isDisabled}
                  onClick={() => onChange({ ...value, appointmentDate: cell.iso })}
                  title={
                    !cell.isWeekend
                      ? 'Weekdays unavailable — visits are on Saturdays & Sundays only'
                      : cell.isDisabled
                      ? 'Past date unavailable'
                      : `Select ${formatBookingDateLabel(cell.iso)}`
                  }
                  className={`h-8 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                    !cell.inCurrentMonth
                      ? 'text-slate-300 bg-transparent cursor-not-allowed'
                      : cell.isDisabled
                      ? 'bg-slate-100/80 text-slate-300 line-through cursor-not-allowed'
                      : isSelected
                      ? 'bg-teal-600 text-white shadow-sm ring-2 ring-teal-500/30 cursor-pointer'
                      : 'bg-white text-teal-800 border border-teal-200 hover:bg-teal-50 hover:border-teal-400 cursor-pointer'
                  }`}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Slot Selector */}
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-teal-600" />
            Select Preferred Visit Time ({value.appointmentDate ? formatBookingDateLabel(value.appointmentDate) : 'Choose a weekend date'})
          </p>
          <div className="grid grid-cols-2 gap-2">
            {CASTING_WEEKEND_TIME_SLOTS.map((slot) => {
              const active = value.appointmentTimeSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onChange({ ...value, appointmentTimeSlot: slot })}
                  className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-teal-300'
                  }`}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Baby / Family Name for complimentary engraving */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Baby / Family Name for FREE Engraving (optional)
          </label>
          <input
            type="text"
            value={value.babyOrFamilyName}
            onChange={(e) => onChange({ ...value, babyOrFamilyName: e.target.value })}
            placeholder="e.g., Aarav Sharma or Happy Family — Sanjeev & Lavanya"
            maxLength={80}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-teal-500 bg-white"
          />
        </div>
      </div>

      {/* 4. Distance-Based Travel Charge Calculator (Bangalore & Bangalore Rural ONLY) */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-teal-600" />
            4. Home-Visit Travel Charge (Bangalore &amp; Bangalore Rural)
          </h4>
          <span className="text-[11px] font-bold text-slate-600">
            Delivery: <strong className="text-slate-900">20–25 Days</strong>
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={value.customerPincode}
            onChange={(e) => handlePincodeChange(e.target.value)}
            placeholder="Enter Bangalore / Bangalore Rural Pincode (e.g. 560066)"
            maxLength={6}
            className="flex-1 px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-teal-500"
          />
          <div
            className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border ${
              travelCalc.serviceable
                ? travelCalc.travelFee === 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            {travelCalc.serviceable
              ? travelCalc.travelFee === 0
                ? `FREE Travel (~${travelCalc.distanceKm} km)`
                : `₹${travelCalc.travelFee} Travel (~${travelCalc.distanceKm} km)`
              : 'Outside Bangalore'}
          </div>
        </div>

        {!travelCalc.serviceable ? (
          <p className="text-[11px] font-semibold text-rose-700">
            This home-visit casting service is available only in Bangalore Urban &amp; Bangalore Rural (pincodes 560xxx, 561xxx, 562xxx).
          </p>
        ) : (
          <div className="grid grid-cols-5 gap-1 text-center text-[10px] pt-1">
            {[
              { label: '0–14 km', fee: 'FREE', active: travelCalc.distanceKm <= 14 },
              { label: '15 km', fee: '₹250', active: travelCalc.distanceKm > 14 && travelCalc.distanceKm <= 15 },
              { label: '20 km', fee: '₹500', active: travelCalc.distanceKm > 15 && travelCalc.distanceKm <= 20 },
              { label: '30 km', fee: '₹750', active: travelCalc.distanceKm > 20 && travelCalc.distanceKm <= 30 },
              { label: '40 km', fee: '₹1,000', active: travelCalc.distanceKm > 30 },
            ].map((slab) => (
              <div
                key={slab.label}
                className={`py-1.5 px-1 rounded-lg border ${
                  slab.active
                    ? 'bg-teal-600 text-white border-teal-600 font-extrabold'
                    : 'bg-white text-slate-600 border-slate-200 font-semibold'
                }`}
              >
                <div>{slab.label}</div>
                <div className="text-[10px]">{slab.fee}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. 50% Advance Payment Summary & Privacy Note */}
      <div className="bg-gradient-to-br from-teal-900 to-slate-900 text-white rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-teal-200">
          <span>Package ({value.packageOption.shortLabel})</span>
          <span className="font-bold text-white font-mono">₹{value.packageOption.price.toLocaleString('en-IN')}</span>
        </div>
        {addOnSummary.pricedAddOnsTotal > 0 && (
          <div className="flex items-center justify-between text-xs text-teal-200">
            <span>Selected Frame Add-Ons</span>
            <span className="font-bold text-white font-mono">+₹{addOnSummary.pricedAddOnsTotal.toLocaleString('en-IN')}</span>
          </div>
        )}
        {addOnSummary.hasCustomQuoteAddOn && (
          <div className="flex items-center justify-between text-[11px] text-amber-200">
            <span>Custom Design Add-On</span>
            <span className="font-semibold">Quoted per design at home visit</span>
          </div>
        )}
        <div className="flex items-center justify-between text-xs text-teal-200">
          <span>Artist Home-Visit Travel ({travelCalc.tierLabel})</span>
          <span className="font-bold text-white font-mono">
            {travelCalc.travelFee === 0 ? 'FREE (₹0)' : `₹${travelCalc.travelFee.toLocaleString('en-IN')}`}
          </span>
        </div>
        <div className="border-t border-white/15 pt-2 flex items-center justify-between text-xs">
          <span className="text-slate-300 font-semibold">Total Order Value</span>
          <span className="font-black text-white">₹{splitBreakdown.totalAmount.toLocaleString('en-IN')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="bg-emerald-500/20 border border-emerald-400/40 rounded-xl p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">Pay Now (50% Advance)</p>
            <p className="text-base font-black text-white">₹{splitBreakdown.advancePayableNow.toLocaleString('en-IN')}</p>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-xl p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Pay On Delivery (50%)</p>
            <p className="text-base font-black text-amber-300">₹{splitBreakdown.balanceOnDelivery.toLocaleString('en-IN')}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 pt-1 text-[11px] text-teal-100/90 leading-snug">
          <Lock className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
          <span>
            For your privacy &amp; booking protection, the assigned casting studio’s direct contact details will be revealed on screen and sent via Email &amp; SMS immediately after your 50% advance payment succeeds. Handcrafted delivery within <strong>20–25 days</strong>.
          </span>
        </div>
      </div>

      {/* Quick safety badge bar */}
      <div className="flex items-center gap-2 text-[11px] text-slate-600 bg-emerald-50/70 border border-emerald-200/70 rounded-xl px-3 py-2">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          <strong>100% Baby-Safe Guarantee:</strong> Dermatologically tested Sodium Alginate seaweed gel (sets in 60–90 sec) &amp; non-toxic dental-grade casting stone.
        </span>
        <Info className="w-3.5 h-3.5 text-emerald-500 shrink-0 hidden sm:block" />
      </div>
    </div>
  );
};
