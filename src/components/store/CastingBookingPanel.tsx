import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Info,
  Upload,
  Image as ImageIcon,
  Trash2,
  Check,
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
  uploadedPhotoDataUrl?: string;
  uploadedPhotoName?: string;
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

const FULL_FRAME_PHOTO_ADDON_LABEL = 'Full Frame Photo Print';

function resizePhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Could not read the selected photo.'));
        return;
      }
      if (file.size <= 450 * 1024) {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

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
  const [showFrameDetails, setShowFrameDetails] = useState(false);
  const [showFullCalendar, setShowFullCalendar] = useState(false);
  const [showSafetyDetails, setShowSafetyDetails] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const calendarCells = useMemo(
    () => buildWeekendCalendarMonth(calYear, calMonth),
    [calYear, calMonth]
  );

  // Build quick-select list of the next 4 upcoming available slot dates for effortless 1-tap booking
  const upcomingQuickDates = useMemo(() => {
    const now = new Date();
    const currentMonthCells = buildWeekendCalendarMonth(now.getFullYear(), now.getMonth());
    const nextMonthYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    const nextMonthIdx = now.getMonth() === 11 ? 0 : now.getMonth() + 1;
    const nextMonthCells = buildWeekendCalendarMonth(nextMonthYear, nextMonthIdx);
    const seen = new Set<string>();
    const results: { iso: string; shortDay: string; dayNum: string; monthShort: string }[] = [];

    for (const cell of [...currentMonthCells, ...nextMonthCells]) {
      if (!cell.inCurrentMonth || cell.isDisabled || seen.has(cell.iso)) continue;
      seen.add(cell.iso);
      const [y, m, d] = cell.iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      results.push({
        iso: cell.iso,
        shortDay: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
        dayNum: String(d),
        monthShort: dt.toLocaleDateString('en-IN', { month: 'short' }),
      });
      if (results.length >= 4) break;
    }
    return results;
  }, []);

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

  const autoTravelFee = travelCalc.serviceable ? travelCalc.travelFee : 0;

  const addOnSummary = useMemo(
    () => calculateSelectedAddOnsTotal(value.selectedAddOns),
    [value.selectedAddOns]
  );

  const hasFullFramePhotoSelected = value.selectedAddOns.includes(FULL_FRAME_PHOTO_ADDON_LABEL);

  const splitBreakdown = useMemo(() => {
    const total =
      value.packageOption.price +
      autoTravelFee +
      addOnSummary.pricedAddOnsTotal;
    return calculateCastingSplitAmounts(total);
  }, [value.packageOption.price, autoTravelFee, addOnSummary.pricedAddOnsTotal]);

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
    if (exists && label === FULL_FRAME_PHOTO_ADDON_LABEL) {
      setPhotoUploadError(null);
      onChange({
        ...value,
        selectedAddOns: nextAddOns,
        uploadedPhotoDataUrl: '',
        uploadedPhotoName: '',
      });
      return;
    }
    onChange({ ...value, selectedAddOns: nextAddOns });
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploadError(null);

    if (!file.type.startsWith('image/')) {
      setPhotoUploadError('Please upload a valid image file (JPG, PNG, or WEBP).');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setPhotoUploadError('Image is too large. Please select a photo under 15 MB.');
      e.target.value = '';
      return;
    }

    setIsProcessingPhoto(true);
    try {
      const dataUrl = await resizePhotoToDataUrl(file);
      onChange({
        ...value,
        uploadedPhotoDataUrl: dataUrl,
        uploadedPhotoName: file.name,
      });
    } catch {
      setPhotoUploadError('Could not process this image. Please try another photo.');
    } finally {
      setIsProcessingPhoto(false);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUploadError(null);
    onChange({
      ...value,
      uploadedPhotoDataUrl: '',
      uploadedPhotoName: '',
    });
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
    <div className="space-y-4 my-2">
      {/* STEP 1: CHOOSE PACKAGE */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[11px] font-black flex items-center justify-center shrink-0">
              1
            </span>
            <h4 className="text-sm font-extrabold text-slate-900">Choose Casting Package</h4>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700">
            Name &amp; birth details FREE
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CASTING_PACKAGES.map((pkg) => {
            const isSelected = value.packageOption.id === pkg.id;
            const inclusivePrice = pkg.price + autoTravelFee;
            const inclusiveRegularPrice = pkg.regularPrice + autoTravelFee;
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => handleSelectPackage(pkg)}
                className={`text-left px-3 py-2.5 rounded-xl border-2 transition-all cursor-pointer relative ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50/40 shadow-2xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {pkg.isPopular && (
                  <span className="absolute -top-2 right-2.5 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500 text-white">
                    Popular
                  </span>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 leading-tight">{pkg.shortLabel}</p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5 truncate">{pkg.approxFrameSize}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black font-mono text-teal-800">
                      ₹{inclusivePrice.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] text-slate-400 line-through font-mono">
                      ₹{inclusiveRegularPrice.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Collapsible Frame Size & Freebies Reference (keeps all info without clutter) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowFrameDetails((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between text-left text-[11px] font-bold text-slate-700 hover:bg-slate-100/80 transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              Included Frame Sizes, Free Personalization &amp; Notes
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                showFrameDetails ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showFrameDetails && (
            <div className="px-3 pb-3 pt-1.5 border-t border-slate-200/80 space-y-2.5 text-[11px] text-slate-700 bg-white">
              <p className="text-emerald-800 font-semibold flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Complimentary FREE: Baby Birth Details (DOB, weight, time, blood group charms) &amp; Baby/Family Name engraving.
                </span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {CASTING_FRAME_SIZES.map((fs) => (
                  <div key={fs.packageLabel} className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="block text-[10px] text-slate-500 font-semibold">{fs.packageLabel}</span>
                    <span className="block text-xs font-extrabold text-slate-900 font-mono">{fs.approxSize}</span>
                  </div>
                ))}
              </div>
              <p className="text-slate-600 leading-relaxed">
                <strong>Note:</strong> Package prices include a standard photo frame without lighting (and home visit charges for your Bangalore location). Larger frames or extra customisations cost extra. Final frame sizes may vary slightly depending on mould proportions and will be confirmed by <strong>Kushi Memories 3D Casting</strong> once they visit your location.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* STEP 2: OPTIONAL ADD-ONS */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[11px] font-black flex items-center justify-center shrink-0">
              2
            </span>
            <h4 className="text-sm font-extrabold text-slate-900">Add-Ons <span className="text-xs font-normal text-slate-400">(Optional)</span></h4>
          </div>
          {addOnSummary.pricedAddOnsTotal > 0 && (
            <span className="text-[11px] font-bold text-teal-800 font-mono">
              +₹{addOnSummary.pricedAddOnsTotal.toLocaleString('en-IN')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CASTING_ADDONS.map((addon) => {
            const checked = value.selectedAddOns.includes(addon.label);
            return (
              <button
                key={addon.id}
                type="button"
                onClick={() => handleToggleAddOn(addon.label)}
                className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2 ${
                  checked
                    ? 'border-teal-600 bg-teal-50/50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    checked
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {checked && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 leading-tight">{addon.label}</p>
                  <p className="text-[10.5px] font-bold font-mono text-teal-700 mt-0.5">
                    {addon.pricingNote}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Upload Photo Option when Full Frame Photo Print is selected */}
        {hasFullFramePhotoSelected && (
          <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-teal-950 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-teal-700" />
                Upload Photo for Full Frame Print
              </p>
              <span className="text-[10px] font-semibold text-teal-800">Optional now</span>
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFileChange}
              className="hidden"
            />

            {value.uploadedPhotoDataUrl ? (
              <div className="flex items-center gap-3 bg-white border border-teal-200 rounded-xl p-2">
                <img
                  src={value.uploadedPhotoDataUrl}
                  alt={value.uploadedPhotoName || 'Uploaded full frame photo'}
                  className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {value.uploadedPhotoName || 'Selected Photo'}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="text-[11px] font-bold text-rose-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isProcessingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-teal-400 bg-white hover:bg-teal-50/70 transition flex items-center justify-center gap-2 text-xs font-bold text-teal-900 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-4 h-4 text-teal-700" />
                <span>{isProcessingPhoto ? 'Processing photo...' : 'Upload Portrait Photo (JPG / PNG)'}</span>
              </button>
            )}

            {photoUploadError && (
              <p className="text-[11px] font-semibold text-rose-700">{photoUploadError}</p>
            )}
          </div>
        )}
      </div>

      {/* STEP 3: LOCATION & AVAILABLE HOME VISIT SLOT */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[11px] font-black flex items-center justify-center shrink-0">
              3
            </span>
            <h4 className="text-sm font-extrabold text-slate-900">Home Visit Location &amp; Slot</h4>
          </div>
          <span className="text-[10.5px] font-bold text-slate-500">20–25 Days Delivery</span>
        </div>

        {/* Location Pincode (compact 1-row) */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <MapPin className="w-3.5 h-3.5 text-teal-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              inputMode="numeric"
              value={value.customerPincode}
              onChange={(e) => handlePincodeChange(e.target.value)}
              placeholder="Bangalore Pincode (e.g. 560066)"
              maxLength={6}
              className="w-full pl-8 pr-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-teal-500"
            />
          </div>
          <div
            className={`px-3 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border shrink-0 ${
              travelCalc.serviceable
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {travelCalc.serviceable ? 'Home Visit Included' : 'Outside Bangalore'}
          </div>
        </div>

        {!travelCalc.serviceable && (
          <p className="text-[11px] font-semibold text-rose-700">
            Available only in Bangalore Urban &amp; Bangalore Rural (pincodes 560xxx, 561xxx, 562xxx).
          </p>
        )}

        {/* Quick 1-Tap Available Dates + Expandable Full Calendar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-teal-600" />
              Available Slots for Home Visit
            </span>
            <button
              type="button"
              onClick={() => setShowFullCalendar((prev) => !prev)}
              className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
            >
              {showFullCalendar ? 'Hide Calendar' : 'More Dates ▾'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {upcomingQuickDates.map((d) => {
              const active = value.appointmentDate === d.iso;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => onChange({ ...value, appointmentDate: d.iso })}
                  className={`py-2 px-1 rounded-xl border text-center transition cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
                  }`}
                >
                  <span className={`block text-[9.5px] font-bold uppercase ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                    {d.shortDay}
                  </span>
                  <span className="block text-xs font-black leading-tight mt-0.5">
                    {d.dayNum} {d.monthShort}
                  </span>
                </button>
              );
            })}
          </div>

          {showFullCalendar && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="p-1 rounded-lg hover:bg-white text-slate-700 cursor-pointer"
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
                  className="p-1 rounded-lg hover:bg-white text-slate-700 cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAY_HEADERS.map((day) => (
                  <div key={day} className="text-center text-[10px] font-bold text-slate-400 py-0.5">
                    {day}
                  </div>
                ))}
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
                      title={cell.isDisabled ? 'Slot unavailable' : `Select ${formatBookingDateLabel(cell.iso)}`}
                      className={`h-7 rounded-lg text-xs font-bold flex items-center justify-center transition ${
                        !cell.inCurrentMonth
                          ? 'text-slate-300 bg-transparent cursor-not-allowed'
                          : cell.isDisabled
                          ? 'bg-slate-100/80 text-slate-300 line-through cursor-not-allowed'
                          : isSelected
                          ? 'bg-teal-700 text-white shadow-2xs cursor-pointer'
                          : 'bg-white text-teal-800 border border-teal-200 hover:bg-teal-50 cursor-pointer'
                      }`}
                    >
                      {cell.dayNumber}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Time Slot Selector */}
          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-600" />
              Time Slot{value.appointmentDate ? ` (${formatBookingDateLabel(value.appointmentDate)})` : ''}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {CASTING_WEEKEND_TIME_SLOTS.map((slot) => {
                const active = value.appointmentTimeSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onChange({ ...value, appointmentTimeSlot: slot })}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-teal-300'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Baby / Family Name */}
          <input
            type="text"
            value={value.babyOrFamilyName}
            onChange={(e) => onChange({ ...value, babyOrFamilyName: e.target.value })}
            placeholder="Baby / Family Name for FREE engraving (optional)"
            maxLength={80}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-teal-500 bg-white"
          />
        </div>
      </div>

      {/* COMPACT 10% PAYMENT SPLIT & BABY-SAFE NOTE */}
      <div className="bg-slate-900 text-white rounded-xl p-3 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-lg px-2.5 py-2">
            <p className="text-[9.5px] uppercase tracking-wider text-emerald-200 font-bold">Pay Now (10%)</p>
            <p className="text-sm font-black font-mono text-white">
              ₹{splitBreakdown.advancePayableNow.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-lg px-2.5 py-2">
            <p className="text-[9.5px] uppercase tracking-wider text-slate-300 font-bold">On Home Visit (90%)</p>
            <p className="text-sm font-black font-mono text-amber-300">
              ₹{splitBreakdown.balanceOnDelivery.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
        <p className="text-[10.5px] text-slate-300 leading-snug">
          Includes home visit in {travelCalc.resolvedArea}. Direct contact of <strong className="text-white">Kushi Memories 3D Casting</strong> is shared via Email &amp; SMS right after 10% advance payment.
          {addOnSummary.hasCustomQuoteAddOn && ' Custom design charges are quoted during the home visit.'}
        </p>
      </div>

      {/* Compact 1-Line Safety Pill with Expandable Details */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSafetyDetails((prev) => !prev)}
          className="w-full px-3 py-2 flex items-center justify-between text-left text-[11px] font-bold text-emerald-900 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            100% Baby-Safe Seaweed Molding Gel Guarantee
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-emerald-700 transition-transform ${
              showSafetyDetails ? 'rotate-180' : ''
            }`}
          />
        </button>
        {showSafetyDetails && (
          <p className="px-3 pb-2.5 text-[11px] text-emerald-900/90 leading-relaxed border-t border-emerald-200/70 pt-2">
            Dermatologically tested Sodium Alginate seaweed gel (sets in 60–90 seconds, hypoallergenic &amp; completely gentle on newborn skin) paired with non-toxic dental-grade casting stone.
          </p>
        )}
      </div>
    </div>
  );
};
