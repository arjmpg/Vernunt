/**
 * Client Telemetry & Geolocation Capture Service
 * Captures user IP address and precise GPS / Address Geocode / IP Latitude & Longitude for admin audit & security oversight.
 * Visible ONLY to Administrators.
 */

export interface CapturedTelemetry {
  ipAddress: string;
  capturedLat?: number;
  capturedLng?: number;
  capturedLocationInfo?: string;
  capturedAt: string;
}

const DEFAULT_BANGALORE_LAT = 12.9716;
const DEFAULT_BANGALORE_LNG = 77.5946;

function isDefaultHubCoordinate(lat?: number, lng?: number): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }
  return Math.abs(lat - DEFAULT_BANGALORE_LAT) < 0.0008 && Math.abs(lng - DEFAULT_BANGALORE_LNG) < 0.0008;
}

// Short-lived cache ONLY for verified high-precision GPS captures (2 min)
let cachedGpsTelemetry: { data: CapturedTelemetry; capturedAtMs: number } | null = null;

export async function geocodeAddressCoordinates(address: string): Promise<{
  lat: number;
  lng: number;
  label: string;
  locationInfo: string;
} | null> {
  const clean = String(address || '').trim();
  if (clean.length < 3) return null;
  try {
    const res = await fetch(`/api/location/geocode?q=${encodeURIComponent(clean)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500)
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && typeof data.lat === 'number' && typeof data.lng === 'number') {
        return {
          lat: data.lat,
          lng: data.lng,
          label: data.label || clean,
          locationInfo: data.locationInfo || `Address Geocode (${data.label || clean})`
        };
      }
    }
  } catch {
    // non-blocking
  }
  return null;
}

function readStoredGpsLocality(): { lat: number; lng: number; label: string } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem('vernunt_selected_locality');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.detectionMethod === 'gps' &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng) &&
      !isDefaultHubCoordinate(parsed.lat, parsed.lng)
    ) {
      return {
        lat: Number(parsed.lat.toFixed(6)),
        lng: Number(parsed.lng.toFixed(6)),
        label: parsed.name || parsed.city || 'Device GPS'
      };
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

export async function captureUserTelemetry(
  addressHint?: string,
  options?: { forceRefresh?: boolean; gpsTimeoutMs?: number }
): Promise<CapturedTelemetry> {
  const cleanAddressHint = String(addressHint || '').trim();
  const forceRefresh = Boolean(options?.forceRefresh);
  const gpsTimeoutMs = Math.max(1500, Math.min(8000, options?.gpsTimeoutMs ?? 4500));

  if (
    !forceRefresh &&
    cachedGpsTelemetry &&
    Date.now() - cachedGpsTelemetry.capturedAtMs < 2 * 60 * 1000
  ) {
    return cachedGpsTelemetry.data;
  }

  let ipAddress = '127.0.0.1';
  let ipLat: number | undefined;
  let ipLng: number | undefined;
  let ipLocationInfo = '';
  let addressLat: number | undefined;
  let addressLng: number | undefined;
  let addressLocationInfo = '';

  // Run Server Telemetry + IP Geolocation + Optional Address Geocode + Live Browser GPS in parallel
  const serverTelemetryPromise = (async () => {
    try {
      const url = cleanAddressHint
        ? `/api/client-telemetry?address=${encodeURIComponent(cleanAddressHint)}`
        : '/api/client-telemetry';
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ip) ipAddress = data.ip;
        if (typeof data.lat === 'number' && Number.isFinite(data.lat) && !isDefaultHubCoordinate(data.lat, data.lng)) {
          ipLat = data.lat;
        }
        if (typeof data.lng === 'number' && Number.isFinite(data.lng) && !isDefaultHubCoordinate(data.lat, data.lng)) {
          ipLng = data.lng;
        }
        if (data.locationInfo) ipLocationInfo = data.locationInfo;
        if (typeof data.addressLat === 'number' && Number.isFinite(data.addressLat)) {
          addressLat = data.addressLat;
        }
        if (typeof data.addressLng === 'number' && Number.isFinite(data.addressLng)) {
          addressLng = data.addressLng;
        }
        if (data.addressLocationInfo) {
          addressLocationInfo = data.addressLocationInfo;
        }
      }
    } catch {
      try {
        const ipRes = await fetch('https://api64.ipify.org?format=json', { signal: AbortSignal.timeout(2500) });
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          if (ipData.ip) ipAddress = ipData.ip;
        }
      } catch {
        // ignore
      }
    }
  })();

  const gpsPromise = (async () => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) return null;
    try {
      const gpsPos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: gpsTimeoutMs,
          maximumAge: 60000
        });
      });
      if (gpsPos && gpsPos.coords && Number.isFinite(gpsPos.coords.latitude) && Number.isFinite(gpsPos.coords.longitude)) {
        return {
          lat: Number(gpsPos.coords.latitude.toFixed(6)),
          lng: Number(gpsPos.coords.longitude.toFixed(6)),
          accuracy: Math.round(gpsPos.coords.accuracy || 15)
        };
      }
    } catch {
      // User denied or device GPS unavailable; fall back to stored GPS / address / IP
    }
    return null;
  })();

  const [, liveGps] = await Promise.all([serverTelemetryPromise, gpsPromise]);

  let capturedLat: number | undefined;
  let capturedLng: number | undefined;
  let capturedLocationInfo = '';

  if (liveGps && !isDefaultHubCoordinate(liveGps.lat, liveGps.lng)) {
    capturedLat = liveGps.lat;
    capturedLng = liveGps.lng;
    capturedLocationInfo = `GPS (Accuracy ±${liveGps.accuracy}m)`;
  } else {
    const storedGps = readStoredGpsLocality();
    if (storedGps) {
      capturedLat = storedGps.lat;
      capturedLng = storedGps.lng;
      capturedLocationInfo = `GPS (${storedGps.label})`;
    } else if (addressLat !== undefined && addressLng !== undefined) {
      capturedLat = addressLat;
      capturedLng = addressLng;
      capturedLocationInfo = addressLocationInfo || `Address Geocode (${cleanAddressHint})`;
    } else if (cleanAddressHint) {
      const extraGeo = await geocodeAddressCoordinates(cleanAddressHint);
      if (extraGeo) {
        capturedLat = extraGeo.lat;
        capturedLng = extraGeo.lng;
        capturedLocationInfo = extraGeo.locationInfo;
      }
    }
  }

  if (capturedLat === undefined || capturedLng === undefined) {
    if (ipLat !== undefined && ipLng !== undefined) {
      capturedLat = ipLat;
      capturedLng = ipLng;
      capturedLocationInfo = ipLocationInfo || 'IP Geolocation';
    } else {
      capturedLat = DEFAULT_BANGALORE_LAT;
      capturedLng = DEFAULT_BANGALORE_LNG;
      capturedLocationInfo = ipLocationInfo || 'IP Network Estimate (Bangalore)';
    }
  }

  const result: CapturedTelemetry = {
    ipAddress: ipAddress.replace(/^::ffff:/, ''),
    capturedLat,
    capturedLng,
    capturedLocationInfo,
    capturedAt: new Date().toISOString()
  };

  if (capturedLocationInfo.startsWith('GPS (')) {
    cachedGpsTelemetry = { data: result, capturedAtMs: Date.now() };
  }

  return result;
}
