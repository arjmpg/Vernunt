import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Navigation,
  Globe,
  Radar,
  Building2,
  Plus,
  X,
  Loader2,
  Eye,
  Truck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  DEFAULT_LOCATION_COVERAGE,
  INDIAN_STATES,
  detectVendorCoordinates,
  isValidCoordinatePair,
  parseCoordinateInput,
  formatLocationCoverageSummary,
  type LocationCoverageRule,
  type LocationCoverageScope,
  type LocationRegionRule,
  type LocationRegionType,
} from '../../utils/locationCoverage';

export interface LocationCoverageEditorProps {
  /** Current rule (undefined means inheriting vendor default when allowInherit is true). */
  value?: LocationCoverageRule;
  onChange: (rule: LocationCoverageRule | undefined) => void;
  /** Vendor or product origin coordinates. */
  latitude?: number;
  longitude?: number;
  onCoordinatesChange?: (coords: {
    latitude?: number;
    longitude?: number;
    source?: 'gps' | 'ip' | 'manual';
    capturedAt?: string;
    detectedCity?: string;
    detectedState?: string;
    detectedPincode?: string;
  }) => void;
  /** Show the latitude / longitude section. */
  showCoordinates?: boolean;
  /** For per-product editors: allow inheriting the vendor's default rule. */
  allowInherit?: boolean;
  /** Optional summary text describing the vendor default rule being inherited. */
  inheritLabel?: string;
  /** Automatically attempt GPS/IP coordinate capture on mount if no coordinates exist yet. */
  autoCaptureOnMount?: boolean;
  /** Compact visual mode for modals/forms. */
  compact?: boolean;
  /** Heading label. */
  title?: string;
}

const RADIUS_PRESETS = [2, 3, 5, 10, 15, 25, 50];

export const LocationCoverageEditor: React.FC<LocationCoverageEditorProps> = ({
  value,
  onChange,
  latitude,
  longitude,
  onCoordinatesChange,
  showCoordinates = true,
  allowInherit = false,
  inheritLabel,
  autoCaptureOnMount = false,
  compact = false,
  title = 'Location Visibility & Shipping Zone',
}) => {
  const [isInheriting, setIsInheriting] = useState<boolean>(allowInherit && !value);
  const [latInput, setLatInput] = useState<string>(latitude !== undefined ? String(latitude) : '');
  const [lngInput, setLngInput] = useState<string>(longitude !== undefined ? String(longitude) : '');
  const [detecting, setDetecting] = useState(false);
  const [detectMessage, setDetectMessage] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [coordError, setCoordError] = useState<string | null>(null);

  const [newRegionType, setNewRegionType] = useState<LocationRegionType>('city');
  const [newRegionName, setNewRegionName] = useState('');
  const [newRegionState, setNewRegionState] = useState('Karnataka');

  const activeRule: LocationCoverageRule = value
    ? {
        ...DEFAULT_LOCATION_COVERAGE,
        ...value,
        regions: value.regions || [],
      }
    : { ...DEFAULT_LOCATION_COVERAGE, regions: [] };

  useEffect(() => {
    setIsInheriting(allowInherit && !value);
  }, [allowInherit, value]);

  useEffect(() => {
    if (latitude !== undefined && Number.isFinite(latitude)) {
      setLatInput(String(latitude));
    } else if (latitude === undefined) {
      setLatInput('');
    }
  }, [latitude]);

  useEffect(() => {
    if (longitude !== undefined && Number.isFinite(longitude)) {
      setLngInput(String(longitude));
    } else if (longitude === undefined) {
      setLngInput('');
    }
  }, [longitude]);

  const handleAutoDetect = async (silent = false) => {
    if (!onCoordinatesChange) return;
    setDetecting(true);
    setCoordError(null);
    if (!silent) setDetectMessage(null);
    try {
      const detected = await detectVendorCoordinates();
      if (detected) {
        setLatInput(String(detected.lat));
        setLngInput(String(detected.lng));
        onCoordinatesChange({
          latitude: detected.lat,
          longitude: detected.lng,
          source: detected.source,
          capturedAt: new Date().toISOString(),
          detectedCity: detected.city,
          detectedState: detected.state,
          detectedPincode: detected.pincode,
        });
        const label = [detected.areaName, detected.city].filter(Boolean).join(', ');
        setDetectMessage({
          type: 'ok',
          text: `Captured via ${detected.source.toUpperCase()}${label ? ` (${label})` : ''}: ${detected.lat}, ${detected.lng}`,
        });
      } else if (!silent) {
        setDetectMessage({
          type: 'warn',
          text: 'Could not auto-detect location. Please enter Latitude and Longitude manually.',
        });
      }
    } catch {
      if (!silent) {
        setDetectMessage({
          type: 'warn',
          text: 'Location permission denied. Enter Latitude and Longitude manually.',
        });
      }
    } finally {
      setDetecting(false);
    }
  };

  useEffect(() => {
    if (autoCaptureOnMount && showCoordinates && onCoordinatesChange && !isValidCoordinatePair(latitude, longitude)) {
      void handleAutoDetect(true);
    }
  }, [autoCaptureOnMount]);

  const commitManualCoords = (nextLatRaw: string, nextLngRaw: string) => {
    setLatInput(nextLatRaw);
    setLngInput(nextLngRaw);
    if (!onCoordinatesChange) return;

    const trimmedLat = nextLatRaw.trim();
    const trimmedLng = nextLngRaw.trim();

    if (!trimmedLat && !trimmedLng) {
      setCoordError(null);
      onCoordinatesChange({
        latitude: undefined,
        longitude: undefined,
        source: 'manual',
      });
      return;
    }

    const parsedLat = parseCoordinateInput(trimmedLat, 'lat');
    const parsedLng = parseCoordinateInput(trimmedLng, 'lng');

    if (trimmedLat && parsedLat === undefined) {
      setCoordError('Latitude must be between -90 and 90.');
      return;
    }
    if (trimmedLng && parsedLng === undefined) {
      setCoordError('Longitude must be between -180 and 180.');
      return;
    }
    setCoordError(null);
    onCoordinatesChange({
      latitude: parsedLat,
      longitude: parsedLng,
      source: 'manual',
      capturedAt: new Date().toISOString(),
    });
  };

  const updateRule = (patch: Partial<LocationCoverageRule>) => {
    setIsInheriting(false);
    onChange({
      ...activeRule,
      ...patch,
    });
  };

  const handleScopeSelect = (scope: LocationCoverageScope) => {
    updateRule({
      scope,
      radiusKm: scope === 'radius' ? (activeRule.radiusKm && activeRule.radiusKm > 0 ? activeRule.radiusKm : 5) : activeRule.radiusKm,
    });
  };

  const handleAddRegion = () => {
    const cleanName = (newRegionType === 'state' ? newRegionState : newRegionName).trim();
    if (!cleanName) return;

    const existing = activeRule.regions || [];
    const duplicate = existing.some(
      (r) => r.type === newRegionType && r.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setNewRegionName('');
      return;
    }

    const entry: LocationRegionRule = {
      type: newRegionType,
      name: cleanName,
      state: newRegionType === 'state' ? cleanName : undefined,
    };

    updateRule({
      scope: 'regions',
      regions: [...existing, entry],
    });
    setNewRegionName('');
  };

  const handleRemoveRegion = (idx: number) => {
    const next = (activeRule.regions || []).filter((_, i) => i !== idx);
    updateRule({ regions: next });
  };

  const hasValidCoords = isValidCoordinatePair(latitude, longitude);

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50/70 ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">{title}</h4>
            <p className="text-[11px] text-slate-500">
              Control who can see &amp; order based on GPS radius or city, village, district, state or whole India.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white border border-slate-200 text-slate-700">
          {isInheriting
            ? `Vendor Default${inheritLabel ? ` (${inheritLabel})` : ''}`
            : formatLocationCoverageSummary(activeRule)}
        </span>
      </div>

      {/* Coordinates section */}
      {showCoordinates && onCoordinatesChange && (
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-emerald-600" />
              Store / Origin Coordinates (Latitude &amp; Longitude)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleAutoDetect(false)}
                disabled={detecting}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                {detecting ? 'Detecting...' : 'Auto-Capture GPS'}
              </button>
              {hasValidCoords && (
                <button
                  type="button"
                  onClick={() => commitManualCoords('', '')}
                  className="px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Latitude (-90 to 90)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={latInput}
                onChange={(e) => commitManualCoords(e.target.value, lngInput)}
                placeholder="e.g. 12.971599"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Longitude (-180 to 180)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={lngInput}
                onChange={(e) => commitManualCoords(latInput, e.target.value)}
                placeholder="e.g. 77.594566"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {coordError && (
            <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {coordError}
            </p>
          )}
          {detectMessage && !coordError && (
            <p
              className={`text-[11px] font-medium flex items-center gap-1 ${
                detectMessage.type === 'ok' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {detectMessage.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              {detectMessage.text}
            </p>
          )}
        </div>
      )}

      {/* Inherit vendor default toggle for products */}
      {allowInherit && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsInheriting(true);
              onChange(undefined);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isInheriting
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Use Vendor Default{inheritLabel ? `: ${inheritLabel}` : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsInheriting(false);
              if (!value) onChange({ ...DEFAULT_LOCATION_COVERAGE });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              !isInheriting
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Custom Rule for This Product
          </button>
        </div>
      )}

      {/* Coverage scope picker */}
      {!isInheriting && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                id: 'whole_india' as LocationCoverageScope,
                label: 'Whole India',
                desc: 'Visible & orderable pan-India',
                icon: Globe,
              },
              {
                id: 'radius' as LocationCoverageScope,
                label: 'Radius (km)',
                desc: 'Within X km of coordinates',
                icon: Radar,
              },
              {
                id: 'regions' as LocationCoverageScope,
                label: 'City / Area / State',
                desc: 'Pick village, city, district or state',
                icon: Building2,
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const selected = activeRule.scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleScopeSelect(opt.id)}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      selected ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div
                      className={`text-xs font-bold ${
                        selected ? 'text-emerald-900' : 'text-slate-800'
                      }`}
                    >
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Radius configuration */}
          {activeRule.scope === 'radius' && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  Service &amp; Visibility Radius (in km)
                </label>
                {!hasValidCoords && (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                    Set Latitude &amp; Longitude above for exact radius matching
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0.5}
                    max={2500}
                    step={0.5}
                    value={activeRule.radiusKm ?? 5}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateRule({
                        scope: 'radius',
                        radiusKm: Number.isFinite(val) && val > 0 ? val : 1,
                      });
                    }}
                    className="w-24 px-3 py-2 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-bold text-slate-600">km</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RADIUS_PRESETS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => updateRule({ scope: 'radius', radiusKm: km })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        activeRule.radiusKm === km
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Region configuration */}
          {activeRule.scope === 'regions' && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5">
              <div className="text-xs font-bold text-slate-700">
                Add Allowed Cities, Villages, Districts or States
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={newRegionType}
                  onChange={(e) => setNewRegionType(e.target.value as LocationRegionType)}
                  className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:w-32"
                >
                  <option value="city">City</option>
                  <option value="village">Village</option>
                  <option value="district">District</option>
                  <option value="state">State</option>
                </select>
                {newRegionType === 'state' ? (
                  <select
                    value={newRegionState}
                    onChange={(e) => setNewRegionState(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={newRegionName}
                    onChange={(e) => setNewRegionName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRegion();
                      }
                    }}
                    placeholder={
                      newRegionType === 'city'
                        ? 'e.g. Bengaluru, Mysuru, Mumbai'
                        : newRegionType === 'village'
                          ? 'e.g. Sarjapur, Devanahalli'
                          : 'e.g. Bengaluru Urban, Hassan'
                    }
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                )}
                <button
                  type="button"
                  onClick={handleAddRegion}
                  className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              {(activeRule.regions || []).length === 0 ? (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  Add at least one city, village, district, or state to restrict availability.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {(activeRule.regions || []).map((region, idx) => (
                    <span
                      key={`${region.type}-${region.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-900"
                    >
                      <span className="uppercase text-[9px] tracking-wide text-emerald-600">
                        {region.type}
                      </span>
                      <span>{region.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRegion(idx)}
                        className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                        aria-label={`Remove ${region.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Visibility & Shipping toggles when restricted */}
          {activeRule.scope !== 'whole_india' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-emerald-300">
                <input
                  type="checkbox"
                  checked={activeRule.restrictVisibility}
                  onChange={(e) => updateRule({ restrictVisibility: e.target.checked })}
                  className="mt-0.5 accent-emerald-600"
                />
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    Visible only in this zone
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Hide product from buyers outside the selected radius / area.
                  </div>
                </div>
              </label>
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-emerald-300">
                <input
                  type="checkbox"
                  checked={activeRule.restrictShipping}
                  onChange={(e) => updateRule({ restrictShipping: e.target.checked })}
                  className="mt-0.5 accent-emerald-600"
                />
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-emerald-600" />
                    Orders &amp; shipping only here
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Block checkout for addresses outside this radius / area.
                  </div>
                </div>
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default LocationCoverageEditor;
