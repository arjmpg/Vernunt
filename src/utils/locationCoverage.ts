import type { StoreProduct } from '../types/store';
import type { VendorProfile } from '../types/vendor';
import {
  BANGALORE_LOCALITIES_GPS,
  OTHER_INDIAN_CITIES,
  getDistanceKm,
  autoDetectUserLocality,
  type LocalityItem,
} from './geolocation';

export type LocationCoverageScope = 'whole_india' | 'radius' | 'regions';

export type LocationRegionType = 'city' | 'village' | 'district' | 'state';

export interface LocationRegionRule {
  type: LocationRegionType;
  name: string;
  state?: string;
}

export interface LocationCoverageRule {
  scope: LocationCoverageScope;
  /** Used when scope === 'radius'. Distance in kilometres (e.g., 3, 5, 10). */
  radiusKm?: number;
  /** Used when scope === 'regions'. Match ANY entry in the list. */
  regions?: LocationRegionRule[];
  /** Hide product from customers outside this coverage area on storefront. */
  restrictVisibility: boolean;
  /** Block orders / shipping for customers outside this coverage area. */
  restrictShipping: boolean;
  /** Optional custom origin coordinates (overrides vendor coordinates for a product). */
  originLat?: number;
  originLng?: number;
  /** Optional human label for origin. */
  originLabel?: string;
}

export interface CustomerLocationContext {
  pincode?: string | null;
  city?: string | null;
  name?: string | null; // Neighborhood / village / locality
  village?: string | null;
  district?: string | null;
  state?: string | null;
  lat?: number;
  lng?: number;
}

export interface LocationEvaluationResult {
  matches: boolean;
  visible: boolean;
  orderable: boolean;
  distanceKm?: number;
  scope: LocationCoverageScope;
  reason?: string;
  badgeText?: string;
  hasOriginCoords: boolean;
  hasCustomerCoords: boolean;
  rule: LocationCoverageRule;
}

export const INDIAN_STATES: string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const DEFAULT_LOCATION_COVERAGE: LocationCoverageRule = {
  scope: 'whole_india',
  radiusKm: 5,
  regions: [],
  restrictVisibility: true,
  restrictShipping: true,
};

const CITY_ALIASES: Record<string, string[]> = {
  bengaluru: ['bangalore', 'bengaluru', 'blr', 'bengaluru urban'],
  bangalore: ['bangalore', 'bengaluru', 'blr', 'bengaluru urban'],
  mumbai: ['mumbai', 'bombay', 'greater mumbai', 'mumbai suburban'],
  delhi: ['delhi', 'new delhi', 'delhi ncr', 'ncr'],
  'new delhi': ['delhi', 'new delhi', 'delhi ncr', 'ncr'],
  kolkata: ['kolkata', 'calcutta'],
  chennai: ['chennai', 'madras'],
  mysuru: ['mysuru', 'mysore'],
  kochi: ['kochi', 'cochin', 'ernakulam'],
  hyderabad: ['hyderabad', 'secunderabad'],
  pune: ['pune', 'poona'],
  gurugram: ['gurugram', 'gurgaon'],
};

const PIN_PREFIX_TO_LOCATION: Array<{
  prefix: string;
  city: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
}> = [
  { prefix: '560', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { prefix: '562', city: 'Bengaluru Rural', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.1986, lng: 77.7066 },
  { prefix: '570', city: 'Mysuru', district: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394 },
  { prefix: '575', city: 'Mangaluru', district: 'Dakshina Kannada', state: 'Karnataka', lat: 12.9141, lng: 74.856 },
  { prefix: '580', city: 'Hubballi', district: 'Dharwad', state: 'Karnataka', lat: 15.3647, lng: 75.124 },
  { prefix: '400', city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { prefix: '411', city: 'Pune', district: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { prefix: '110', city: 'New Delhi', district: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { prefix: '122', city: 'Gurugram', district: 'Gurugram', state: 'Haryana', lat: 28.4595, lng: 77.0266 },
  { prefix: '201', city: 'Noida', district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.391 },
  { prefix: '500', city: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { prefix: '600', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { prefix: '641', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  { prefix: '682', city: 'Kochi', district: 'Ernakulam', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  { prefix: '695', city: 'Thiruvananthapuram', district: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lng: 76.9366 },
  { prefix: '700', city: 'Kolkata', district: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { prefix: '380', city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { prefix: '395', city: 'Surat', district: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },
  { prefix: '302', city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { prefix: '226', city: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  { prefix: '160', city: 'Chandigarh', district: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  { prefix: '462', city: 'Bhopal', district: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  { prefix: '452', city: 'Indore', district: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  { prefix: '751', city: 'Bhubaneswar', district: 'Khordha', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  { prefix: '800', city: 'Patna', district: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
  { prefix: '781', city: 'Guwahati', district: 'Kamrup Metropolitan', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  { prefix: '403', city: 'Panaji', district: 'North Goa', state: 'Goa', lat: 15.4909, lng: 73.8278 },
];

const PIN_FIRST_DIGIT_STATE: Record<string, string[]> = {
  '1': ['Delhi', 'Haryana', 'Punjab', 'Himachal Pradesh', 'Jammu and Kashmir', 'Ladakh', 'Chandigarh'],
  '2': ['Uttar Pradesh', 'Uttarakhand'],
  '3': ['Rajasthan', 'Gujarat', 'Dadra and Nagar Haveli and Daman and Diu'],
  '4': ['Maharashtra', 'Goa', 'Madhya Pradesh', 'Chhattisgarh'],
  '5': ['Andhra Pradesh', 'Telangana', 'Karnataka'],
  '6': ['Tamil Nadu', 'Kerala', 'Puducherry', 'Lakshadweep'],
  '7': ['West Bengal', 'Odisha', 'Assam', 'Sikkim', 'Arunachal Pradesh', 'Nagaland', 'Manipur', 'Mizoram', 'Tripura', 'Meghalaya', 'Andaman and Nicobar Islands'],
  '8': ['Bihar', 'Jharkhand'],
};

export function isValidCoordinatePair(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function parseCoordinateInput(raw: string, kind: 'lat' | 'lng'): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return undefined;
  if (kind === 'lat' && (num < -90 || num > 90)) return undefined;
  if (kind === 'lng' && (num < -180 || num > 180)) return undefined;
  return Number(num.toFixed(6));
}

function normalizeText(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function expandCityAliases(value: string): string[] {
  const norm = normalizeText(value);
  if (!norm) return [];
  const list = CITY_ALIASES[norm] ? [...CITY_ALIASES[norm]] : [norm];
  if (!list.includes(norm)) list.push(norm);
  return list;
}

/**
 * Enrich a customer location object using known PIN codes and city catalogs.
 */
export function enrichCustomerLocation(
  raw?: CustomerLocationContext | null
): CustomerLocationContext & { inferredStates?: string[] } {
  if (!raw) return {};
  const result: CustomerLocationContext & { inferredStates?: string[] } = { ...raw };
  const cleanPin = String(raw.pincode || '').replace(/\D/g, '').slice(0, 6);
  if (cleanPin) result.pincode = cleanPin;

  // 1. Exact Bangalore neighborhood match
  const knownBlr = BANGALORE_LOCALITIES_GPS.find(
    (b) =>
      (cleanPin && b.pincode === cleanPin) ||
      (raw.name && normalizeText(b.name) === normalizeText(raw.name))
  );
  if (knownBlr) {
    if (!result.city) result.city = knownBlr.city;
    if (!result.district) result.district = 'Bengaluru Urban';
    if (!result.state) result.state = knownBlr.state;
    if (!isValidCoordinatePair(result.lat, result.lng)) {
      result.lat = knownBlr.lat;
      result.lng = knownBlr.lng;
    }
  }

  // 2. Known other Indian city match
  if (!isValidCoordinatePair(result.lat, result.lng) || !result.state) {
    const knownCity = OTHER_INDIAN_CITIES.find(
      (c) =>
        (cleanPin && c.pincode.slice(0, 3) === cleanPin.slice(0, 3)) ||
        (raw.city && normalizeText(c.city) === normalizeText(raw.city)) ||
        (raw.name && normalizeText(c.name) === normalizeText(raw.name))
    );
    if (knownCity) {
      if (!result.city) result.city = knownCity.city;
      if (!result.state) result.state = knownCity.state;
      if (!isValidCoordinatePair(result.lat, result.lng)) {
        result.lat = knownCity.lat;
        result.lng = knownCity.lng;
      }
    }
  }

  // 3. Prefix lookup from 6-digit PIN
  if (cleanPin.length >= 3) {
    const prefix = cleanPin.slice(0, 3);
    const match = PIN_PREFIX_TO_LOCATION.find((p) => p.prefix === prefix);
    if (match) {
      if (!result.city) result.city = match.city;
      if (!result.district) result.district = match.district;
      if (!result.state) result.state = match.state;
      if (!isValidCoordinatePair(result.lat, result.lng)) {
        result.lat = match.lat;
        result.lng = match.lng;
      }
    } else if (!result.state) {
      const states = PIN_FIRST_DIGIT_STATE[cleanPin[0]];
      if (states) result.inferredStates = states;
    }
  }

  // 4. Infer Bengaluru Urban district when city is Bengaluru/Bangalore
  if (!result.district && result.city) {
    const normCity = normalizeText(result.city);
    if (normCity.includes('bengaluru') || normCity.includes('bangalore')) {
      result.district = 'Bengaluru Urban';
      if (!result.state) result.state = 'Karnataka';
    }
  }

  return result;
}

/**
 * Resolves the effective LocationCoverageRule for a product, falling back to vendor default, then whole India.
 */
export function resolveEffectiveLocationRule(
  product?: Partial<StoreProduct> | null,
  vendor?: Partial<VendorProfile> | null
): LocationCoverageRule {
  if (product?.locationCoverage) {
    return {
      ...DEFAULT_LOCATION_COVERAGE,
      ...product.locationCoverage,
      restrictVisibility: product.locationCoverage.restrictVisibility !== false,
      restrictShipping: product.locationCoverage.restrictShipping !== false,
    };
  }
  if (vendor?.locationCoverage) {
    return {
      ...DEFAULT_LOCATION_COVERAGE,
      ...vendor.locationCoverage,
      restrictVisibility: vendor.locationCoverage.restrictVisibility !== false,
      restrictShipping: vendor.locationCoverage.restrictShipping !== false,
    };
  }
  return { ...DEFAULT_LOCATION_COVERAGE };
}

/**
 * Resolves the effective origin latitude/longitude for distance-based radius checks.
 */
export function resolveOriginCoordinates(
  product?: Partial<StoreProduct> | null,
  vendor?: Partial<VendorProfile> | null
): { lat: number; lng: number } | null {
  const candidates: Array<{ lat?: number; lng?: number }> = [
    { lat: product?.originLatitude, lng: product?.originLongitude },
    { lat: product?.locationCoverage?.originLat, lng: product?.locationCoverage?.originLng },
    { lat: product?.vendorOriginCoords?.lat, lng: product?.vendorOriginCoords?.lng },
    { lat: vendor?.latitude, lng: vendor?.longitude },
    { lat: vendor?.locationCoverage?.originLat, lng: vendor?.locationCoverage?.originLng },
  ];

  for (const c of candidates) {
    if (isValidCoordinatePair(c.lat, c.lng)) {
      return { lat: c.lat!, lng: c.lng! };
    }
  }

  // Soft fallback to vendor pickup/store pincode centroid if vendor has a known pincode
  const vendorPin = String(vendor?.pickupAddress?.pincode || vendor?.address?.pincode || '').replace(/\D/g, '');
  if (vendorPin.length >= 3) {
    const knownBlr = BANGALORE_LOCALITIES_GPS.find((b) => b.pincode === vendorPin);
    if (knownBlr) return { lat: knownBlr.lat, lng: knownBlr.lng };
    const pref = PIN_PREFIX_TO_LOCATION.find((p) => p.prefix === vendorPin.slice(0, 3));
    if (pref) return { lat: pref.lat, lng: pref.lng };
  }

  return null;
}

export function formatLocationCoverageSummary(
  rule?: LocationCoverageRule | null
): string {
  if (!rule || rule.scope === 'whole_india') {
    return 'Whole India';
  }
  if (rule.scope === 'radius') {
    const km = rule.radiusKm && rule.radiusKm > 0 ? rule.radiusKm : 5;
    return `Within ${km} km`;
  }
  if (rule.scope === 'regions') {
    const regions = rule.regions || [];
    if (regions.length === 0) return 'Selected Areas (none set)';
    if (regions.length === 1) {
      return `${regions[0].name} (${capitalizeType(regions[0].type)})`;
    }
    return `${regions[0].name} +${regions.length - 1} more`;
  }
  return 'Whole India';
}

export function formatRegionsList(regions?: LocationRegionRule[]): string {
  if (!regions || regions.length === 0) return 'selected areas';
  return regions.map((r) => `${r.name} (${capitalizeType(r.type)})`).join(', ');
}

function capitalizeType(type: LocationRegionType): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function regionMatchesCustomer(
  entry: LocationRegionRule,
  customer: CustomerLocationContext & { inferredStates?: string[] }
): boolean {
  const target = normalizeText(entry.name);
  if (!target) return false;

  const custCity = normalizeText(customer.city);
  const custName = normalizeText(customer.name);
  const custVillage = normalizeText(customer.village);
  const custDistrict = normalizeText(customer.district);
  const custState = normalizeText(customer.state);

  if (entry.type === 'state') {
    if (custState && (custState === target || custState.includes(target) || target.includes(custState))) {
      return true;
    }
    if (customer.inferredStates?.some((s) => normalizeText(s) === target)) {
      return true;
    }
    return false;
  }

  if (entry.type === 'district') {
    if (custDistrict && (custDistrict === target || custDistrict.includes(target) || target.includes(custDistrict))) {
      return true;
    }
    const aliases = expandCityAliases(entry.name);
    return aliases.some(
      (a) =>
        (custDistrict && custDistrict.includes(a)) ||
        (custCity && (custCity === a || custCity.includes(a)))
    );
  }

  if (entry.type === 'city') {
    const aliases = expandCityAliases(entry.name);
    return aliases.some(
      (a) =>
        (custCity && (custCity === a || custCity.includes(a) || a.includes(custCity))) ||
        (custName && (custName === a || custName.includes(a)))
    );
  }

  if (entry.type === 'village') {
    return Boolean(
      (custVillage && (custVillage === target || custVillage.includes(target) || target.includes(custVillage))) ||
      (custName && (custName === target || custName.includes(target) || target.includes(custName))) ||
      (custCity && (custCity === target || custCity.includes(target)))
    );
  }

  return false;
}

/**
 * Evaluates whether a product is visible and/or orderable for a customer location.
 */
export function evaluateLocationCoverage(
  product: Partial<StoreProduct> | null | undefined,
  vendor: Partial<VendorProfile> | null | undefined,
  rawCustomerLocation?: CustomerLocationContext | null
): LocationEvaluationResult {
  const rule = resolveEffectiveLocationRule(product, vendor);
  const badgeText = formatLocationCoverageSummary(rule);

  if (rule.scope === 'whole_india') {
    return {
      matches: true,
      visible: true,
      orderable: true,
      scope: 'whole_india',
      badgeText: 'Whole India',
      hasOriginCoords: Boolean(resolveOriginCoordinates(product, vendor)),
      hasCustomerCoords: isValidCoordinatePair(rawCustomerLocation?.lat, rawCustomerLocation?.lng),
      rule,
    };
  }

  const customer = enrichCustomerLocation(rawCustomerLocation);
  const origin = resolveOriginCoordinates(product, vendor);
  const hasOriginCoords = Boolean(origin);
  const hasCustomerCoords = isValidCoordinatePair(customer.lat, customer.lng);

  let matches = true;
  let distanceKm: number | undefined;
  let reason: string | undefined;

  if (rule.scope === 'radius') {
    const maxKm = Number(rule.radiusKm || 0);
    if (maxKm > 0) {
      if (!hasOriginCoords) {
        // Vendor hasn't set coordinates yet — don't falsely hide, but keep note
        matches = true;
        reason = `Vendor has not configured store coordinates yet (${maxKm} km zone pending).`;
      } else if (!hasCustomerCoords) {
        // Customer hasn't shared location/PIN yet
        matches = false;
        reason = `Available only within ${maxKm} km of the seller. Set your delivery location or PIN code to check availability.`;
      } else {
        const dist = getDistanceKm(origin!.lat, origin!.lng, customer.lat!, customer.lng!);
        distanceKm = Number(dist.toFixed(1));
        matches = dist <= maxKm;
        if (!matches) {
          reason = `Available only within ${maxKm} km of ${product?.vendorName || vendor?.storeName || 'the seller'} (you are ~${distanceKm} km away).`;
        }
      }
    }
  } else if (rule.scope === 'regions') {
    const regions = rule.regions || [];
    if (regions.length === 0) {
      matches = true;
    } else {
      const hasAnyCustomerInfo = Boolean(
        customer.city || customer.name || customer.village || customer.district || customer.state || customer.pincode
      );
      if (!hasAnyCustomerInfo) {
        matches = false;
        reason = `Available only in ${formatRegionsList(regions)}. Set your delivery location to check availability.`;
      } else {
        matches = regions.some((entry) => regionMatchesCustomer(entry, customer));
        if (!matches) {
          reason = `Available & shippable only in ${formatRegionsList(regions)}.`;
        }
      }
    }
  }

  return {
    matches,
    visible: rule.restrictVisibility ? matches : true,
    orderable: rule.restrictShipping ? matches : true,
    distanceKm,
    scope: rule.scope,
    reason,
    badgeText,
    hasOriginCoords,
    hasCustomerCoords,
    rule,
  };
}

/**
 * Captures current coordinates (GPS first, then IP fallback) for vendor registration / settings.
 */
export async function detectVendorCoordinates(): Promise<{
  lat: number;
  lng: number;
  source: 'gps' | 'ip';
  city?: string;
  state?: string;
  pincode?: string;
  areaName?: string;
} | null> {
  if (typeof window === 'undefined') return null;

  if (navigator.geolocation) {
    const gpsCoords = await new Promise<{
      lat: number;
      lng: number;
      source: 'gps';
      city?: string;
      state?: string;
      pincode?: string;
      areaName?: string;
    } | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = Number(position.coords.latitude.toFixed(6));
          const lng = Number(position.coords.longitude.toFixed(6));
          try {
            const resp = await fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
            );
            if (resp.ok) {
              const data = await resp.json();
              resolve({
                lat,
                lng,
                source: 'gps',
                city: String(data.city || data.locality || '').trim() || undefined,
                state: String(data.principalSubdivision || '').trim() || undefined,
                pincode: String(data.postcode || '').trim() || undefined,
                areaName: String(data.locality || '').trim() || undefined,
              });
              return;
            }
          } catch {
            // reverse geocode optional
          }
          resolve({ lat, lng, source: 'gps' });
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
      );
    });

    if (gpsCoords) return gpsCoords;
  }

  // Fallback to existing locality auto-detection (IP-based)
  const fallback: LocalityItem | null = await autoDetectUserLocality();
  if (fallback && isValidCoordinatePair(fallback.lat, fallback.lng)) {
    return {
      lat: fallback.lat!,
      lng: fallback.lng!,
      source: fallback.detectionMethod === 'gps' ? 'gps' : 'ip',
      city: fallback.city || undefined,
      state: fallback.state || undefined,
      pincode: fallback.pincode || undefined,
      areaName: fallback.name || undefined,
    };
  }

  return null;
}
