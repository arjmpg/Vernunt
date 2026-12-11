/**
 * Real-Time Geolocation, Bangalore Service-Area Verification & Non-Bangalore Visitor Logger
 * Captures user GPS (with IP fallback), detects whether user is in Bangalore/Bengaluru,
 * and logs visits from cities outside Bangalore so Vernunt can plan expansion.
 */

export interface LocalityItem {
  name: string;
  pincode: string;
  city: string;
  state?: string;
  country?: string;
  lat?: number;
  lng?: number;
  isAutoCaptured?: boolean;
  detectionMethod?: 'gps' | 'ip' | 'manual';
}

export const BANGALORE_CENTER = { lat: 12.9716, lng: 77.5946 };

export const BANGALORE_LOCALITIES_GPS: Array<LocalityItem & { lat: number; lng: number }> = [
  { name: 'Indiranagar', pincode: '560038', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9784, lng: 77.6408 },
  { name: 'Koramangala', pincode: '560034', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9352, lng: 77.6245 },
  { name: 'HSR Layout', pincode: '560102', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9121, lng: 77.6446 },
  { name: 'Whitefield', pincode: '560066', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9698, lng: 77.7500 },
  { name: 'Jayanagar', pincode: '560041', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9308, lng: 77.5838 },
  { name: 'Malleshwaram', pincode: '560003', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 13.0031, lng: 77.5643 },
  { name: 'Bellandur', pincode: '560103', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9260, lng: 77.6762 },
  { name: 'Sarjapur Road', pincode: '560035', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9103, lng: 77.6845 },
  { name: 'JP Nagar', pincode: '560078', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9063, lng: 77.5857 },
  { name: 'Electronic City', pincode: '560100', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.8452, lng: 77.6602 },
  { name: 'Marathahalli', pincode: '560037', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9591, lng: 77.6974 },
  { name: 'Hebbal', pincode: '560024', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 13.0358, lng: 77.5970 },
  { name: 'Banashankari', pincode: '560050', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9255, lng: 77.5468 },
  { name: 'BTM Layout', pincode: '560068', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9166, lng: 77.6101 },
  { name: 'Rajajinagar', pincode: '560010', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9982, lng: 77.5530 },
  { name: 'Yelahanka', pincode: '560064', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 13.1007, lng: 77.5963 },
  { name: 'Kalyan Nagar', pincode: '560043', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 13.0280, lng: 77.6394 },
  { name: 'Frazer Town', pincode: '560005', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9968, lng: 77.6133 },
  { name: 'Richmond Town', pincode: '560025', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9634, lng: 77.6047 },
  { name: 'Basavanagudi', pincode: '560004', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9416, lng: 77.5755 }
];

export const OTHER_INDIAN_CITIES: Array<LocalityItem & { lat: number; lng: number }> = [
  { name: 'Mumbai', pincode: '400001', city: 'Mumbai', state: 'Maharashtra', country: 'India', lat: 19.0760, lng: 72.8777 },
  { name: 'Delhi NCR', pincode: '110001', city: 'New Delhi', state: 'Delhi', country: 'India', lat: 28.6139, lng: 77.2090 },
  { name: 'Hyderabad', pincode: '500001', city: 'Hyderabad', state: 'Telangana', country: 'India', lat: 17.3850, lng: 78.4867 },
  { name: 'Chennai', pincode: '600001', city: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 13.0827, lng: 80.2707 },
  { name: 'Pune', pincode: '411001', city: 'Pune', state: 'Maharashtra', country: 'India', lat: 18.5204, lng: 73.8567 },
  { name: 'Kolkata', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'India', lat: 22.5726, lng: 88.3639 },
  { name: 'Mysuru', pincode: '570001', city: 'Mysuru', state: 'Karnataka', country: 'India', lat: 12.2958, lng: 76.6394 },
  { name: 'Kochi', pincode: '682001', city: 'Kochi', state: 'Kerala', country: 'India', lat: 9.9312, lng: 76.2673 },
  { name: 'Ahmedabad', pincode: '380001', city: 'Ahmedabad', state: 'Gujarat', country: 'India', lat: 23.0225, lng: 72.5714 },
  { name: 'Jaipur', pincode: '302001', city: 'Jaipur', state: 'Rajasthan', country: 'India', lat: 26.9124, lng: 75.7873 }
];

export function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Checks whether a given LocalityItem is inside Bangalore / Bengaluru.
 */
export function isBangaloreLocation(loc?: Partial<LocalityItem> | null): boolean {
  if (!loc) return true; // Default fallback before detection completes
  const city = String(loc.city || '').toLowerCase().trim();
  const name = String(loc.name || '').toLowerCase().trim();
  const pincode = String(loc.pincode || '').trim();

  if (
    city.includes('bangalore') ||
    city.includes('bengaluru') ||
    city === 'blr' ||
    name.includes('bangalore') ||
    name.includes('bengaluru')
  ) {
    return true;
  }

  if (/^560\d{3}$/.test(pincode)) {
    return true;
  }

  // Known Bangalore neighborhood name (only if city wasn't explicitly set to another city)
  if (!city) {
    const matchesKnownNeighborhood = BANGALORE_LOCALITIES_GPS.some(
      (b) => b.name.toLowerCase() === name
    );
    if (matchesKnownNeighborhood) return true;
  }

  // Coordinate check (within 40 km of Bengaluru center) when city isn't explicitly another city
  if (
    typeof loc.lat === 'number' &&
    typeof loc.lng === 'number' &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng)
  ) {
    const dist = getDistanceKm(loc.lat, loc.lng, BANGALORE_CENTER.lat, BANGALORE_CENTER.lng);
    if (dist <= 40) return true;
  }

  return false;
}

async function detectLocationViaIpFallback(): Promise<LocalityItem | null> {
  // 1. Try server-assisted IP / edge header detection first
  try {
    const res = await fetch('/api/location/detect');
    if (res.ok) {
      const data = await res.json();
      if (data?.detected && data?.locality?.city) {
        const loc: LocalityItem = {
          name: data.locality.name || data.locality.city,
          city: data.locality.city,
          state: data.locality.state || '',
          country: data.locality.country || 'India',
          pincode: data.locality.pincode || '',
          lat: data.locality.lat,
          lng: data.locality.lng,
          isAutoCaptured: true,
          detectionMethod: 'ip',
        };
        if (isBangaloreLocation(loc)) {
          loc.city = 'Bengaluru';
          loc.state = 'Karnataka';
          if (!loc.pincode) loc.pincode = '560078';
        }
        saveLocalityPreference(loc);
        return loc;
      }
    }
  } catch {
    // Continue to client IP fallback
  }

  // 2. Fallback to BigDataCloud IP-based client reverse-geocode (no coordinates required)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const response = await fetch(
      'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en',
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (response.ok) {
      const data = await response.json();
      const city = String(data.city || data.principalSubdivision || '').trim();
      const areaName = String(data.locality || city || '').trim();
      if (city || areaName) {
        const loc: LocalityItem = {
          name: areaName || city,
          city: city || areaName,
          state: String(data.principalSubdivision || '').trim(),
          country: String(data.countryName || 'India').trim(),
          pincode: String(data.postcode || '').trim(),
          lat: typeof data.latitude === 'number' ? Number(data.latitude.toFixed(6)) : undefined,
          lng: typeof data.longitude === 'number' ? Number(data.longitude.toFixed(6)) : undefined,
          isAutoCaptured: true,
          detectionMethod: 'ip',
        };
        if (isBangaloreLocation(loc)) {
          loc.city = 'Bengaluru';
          loc.state = 'Karnataka';
        }
        saveLocalityPreference(loc);
        return loc;
      }
    }
  } catch {
    // Silent fallback
  }

  return null;
}

/**
 * Automatically captures GPS coordinates (with IP fallback) and determines the user's real location.
 */
export async function autoDetectUserLocality(): Promise<LocalityItem | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  if (!navigator.geolocation) {
    return detectLocationViaIpFallback();
  }

  const gpsResult = await new Promise<LocalityItem | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        // 1. Check if user is in/near Bangalore by finding closest known Bangalore locality
        let closestBangalore = BANGALORE_LOCALITIES_GPS[0];
        let minDistance = Infinity;

        for (const loc of BANGALORE_LOCALITIES_GPS) {
          const dist = getDistanceKm(latitude, longitude, loc.lat, loc.lng);
          if (dist < minDistance) {
            minDistance = dist;
            closestBangalore = loc;
          }
        }

        // If within 35 km of a Bangalore neighborhood, snap cleanly to that Bangalore locality
        if (minDistance <= 35) {
          const result: LocalityItem = {
            name: closestBangalore.name,
            pincode: closestBangalore.pincode,
            city: 'Bengaluru',
            state: 'Karnataka',
            country: 'India',
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
            isAutoCaptured: true,
            detectionMethod: 'gps',
          };
          saveLocalityPreference(result);
          resolve(result);
          return;
        }

        // 2. Outside Bangalore: reverse-geocode actual city & neighborhood
        try {
          const response = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          if (response.ok) {
            const data = await response.json();
            const city = String(data.city || data.principalSubdivision || 'Outside Bengaluru').trim();
            const areaName = String(
              data.locality ||
                data.localityInfo?.administrative?.[3]?.name ||
                data.suburb ||
                city
            ).trim();
            const state = String(data.principalSubdivision || '').trim();
            const country = String(data.countryName || 'India').trim();
            const pincode = String(data.postcode || '').trim();

            const result: LocalityItem = {
              name: areaName || city,
              pincode,
              city,
              state,
              country,
              lat: Number(latitude.toFixed(6)),
              lng: Number(longitude.toFixed(6)),
              isAutoCaptured: true,
              detectionMethod: 'gps',
            };
            saveLocalityPreference(result);
            resolve(result);
            return;
          }
        } catch (e) {
          console.debug('Reverse geocoding note:', e);
        }

        // Outside Bangalore fallback (NEVER falsely mark as Bangalore!)
        const nonBlrFallback: LocalityItem = {
          name: 'Current Location',
          city: 'Outside Bengaluru',
          state: '',
          country: 'India',
          pincode: '',
          lat: Number(latitude.toFixed(6)),
          lng: Number(longitude.toFixed(6)),
          isAutoCaptured: true,
          detectionMethod: 'gps',
        };
        saveLocalityPreference(nonBlrFallback);
        resolve(nonBlrFallback);
      },
      (error) => {
        console.debug('Auto-capture geolocation note:', error.message);
        resolve(null);
      },
      { timeout: 8000, enableHighAccuracy: false, maximumAge: 300000 }
    );
  });

  if (gpsResult) return gpsResult;
  return detectLocationViaIpFallback();
}

export function saveLocalityPreference(loc: LocalityItem) {
  try {
    localStorage.setItem('vernunt_user_locality', JSON.stringify(loc));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vernunt-locality-changed', { detail: loc }));
    }
  } catch (err) {
    console.debug('Locality storage note:', err);
  }
}

/**
 * Logs visits from locations outside Bangalore / Bengaluru to Vernunt backend.
 * Deduplicates per browser session + city + source unless `force: true`.
 */
export async function reportNonBangaloreVisit(
  loc: Partial<LocalityItem> | null | undefined,
  options: {
    source: 'site_open' | 'swap_rent_buy_click' | 'location_picker' | 'notify_waitlist';
    userId?: string;
    userName?: string;
    userEmail?: string;
    userPhone?: string;
    force?: boolean;
  }
): Promise<boolean> {
  if (!loc || isBangaloreLocation(loc)) return false;
  const city = String(loc.city || loc.name || '').trim();
  if (!city) return false;

  const dedupeKey = `vernunt_nbv_${options.source}_${city.toLowerCase()}`;
  if (!options.force && typeof window !== 'undefined') {
    try {
      if (sessionStorage.getItem(dedupeKey)) {
        return false;
      }
      sessionStorage.setItem(dedupeKey, new Date().toISOString());
    } catch {
      // ignore storage errors
    }
  }

  try {
    const res = await fetch('/api/location/non-bangalore-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city,
        locality: loc.name || city,
        state: loc.state || '',
        country: loc.country || 'India',
        pincode: loc.pincode || '',
        lat: loc.lat,
        lng: loc.lng,
        detectionMethod: loc.detectionMethod || (loc.isAutoCaptured ? 'gps' : 'manual'),
        source: options.source,
        pagePath: typeof window !== 'undefined' ? window.location.pathname : '/',
        userId: options.userId,
        userName: options.userName,
        userEmail: options.userEmail,
        userPhone: options.userPhone,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
