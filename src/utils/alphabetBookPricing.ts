export const FREE_ENGLISH_ALPHABET_BOOK_ID = 'prod-book-english-alphabet-free';

export const ALPHABET_BOOK_MRP = 125;
export const ALPHABET_BOOK_BANGALORE_PRICE = 0;
export const ALPHABET_BOOK_BANGALORE_SHIPPING = 65;
export const ALPHABET_BOOK_OTHER_PRICE = 100;
export const ALPHABET_BOOK_OTHER_SHIPPING = 50;

export const DIRECT_GPAY_PHONE_DISPLAY = '+91 8073749074';
export const DIRECT_GPAY_DEFAULT_VPA = '8073749074@upi';

export interface LocationContextLike {
  pincode?: string | null;
  city?: string | null;
  name?: string | null;
  state?: string | null;
  lat?: number;
  lng?: number;
}

export interface AlphabetBookLocationPricing {
  isBangalore: boolean;
  mrp: number;
  unitPrice: number;
  shippingFee: number;
  totalPayableSingleUnit: number;
  discountPercentage: number;
  priceLabel: string;
  locationLabel: string;
  badgeText: string;
  shippingLabel: string;
}

const BANGALORE_NEIGHBORHOOD_NAMES = new Set([
  'indiranagar',
  'koramangala',
  'hsr layout',
  'whitefield',
  'jayanagar',
  'malleshwaram',
  'bellandur',
  'sarjapur road',
  'jp nagar',
  'electronic city',
  'marathahalli',
  'hebbal',
  'banashankari',
  'btm layout',
  'rajajinagar',
  'yelahanka',
  'kalyan nagar',
  'frazer town',
  'richmond town',
  'basavanagudi',
]);

/**
 * Strict Bangalore vs Outside-Bangalore check for product pricing & delivery charges:
 * - If a 6-digit Indian PIN code is present, 560xxx = Bangalore; all other 6-digit PIN codes = Outside Bangalore.
 * - Otherwise checks city / locality name for Bangalore / Bengaluru / BLR or known Bengaluru neighborhoods.
 */
export function isBangaloreDeliveryLocation(loc?: LocationContextLike | null): boolean {
  if (!loc) return true;
  const cleanPin = String(loc.pincode || '').replace(/\D/g, '').slice(0, 6);
  const city = String(loc.city || '').toLowerCase().trim();
  const name = String(loc.name || '').toLowerCase().trim();

  if (cleanPin.length === 6) {
    return /^560\d{3}$/.test(cleanPin);
  }

  if (city) {
    if (city.includes('bangalore') || city.includes('bengaluru') || city === 'blr') {
      return true;
    }
    return false;
  }

  if (name) {
    if (
      name.includes('bangalore') ||
      name.includes('bengaluru') ||
      name === 'blr' ||
      BANGALORE_NEIGHBORHOOD_NAMES.has(name)
    ) {
      return true;
    }
    return false;
  }

  if (
    typeof loc.lat === 'number' &&
    typeof loc.lng === 'number' &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng)
  ) {
    // Approx 35 km around Bengaluru center (12.9716, 77.5946)
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(loc.lat - 12.9716);
    const dLon = toRad(loc.lng - 77.5946);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(12.9716)) * Math.cos(toRad(loc.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return distKm <= 35;
  }

  return true;
}

export function getAlphabetBookLocationPricing(
  loc?: LocationContextLike | null
): AlphabetBookLocationPricing {
  const isBangalore = isBangaloreDeliveryLocation(loc);

  if (isBangalore) {
    return {
      isBangalore: true,
      mrp: ALPHABET_BOOK_MRP,
      unitPrice: ALPHABET_BOOK_BANGALORE_PRICE,
      shippingFee: ALPHABET_BOOK_BANGALORE_SHIPPING,
      totalPayableSingleUnit: ALPHABET_BOOK_BANGALORE_PRICE + ALPHABET_BOOK_BANGALORE_SHIPPING,
      discountPercentage: 100,
      priceLabel: 'FREE',
      locationLabel: 'Bangalore Location',
      badgeText: 'FREE IN BLR • 100% OFF',
      shippingLabel: `Shipping ₹${ALPHABET_BOOK_BANGALORE_SHIPPING}/- (Bangalore)`,
    };
  }

  return {
    isBangalore: false,
    mrp: ALPHABET_BOOK_MRP,
    unitPrice: ALPHABET_BOOK_OTHER_PRICE,
    shippingFee: ALPHABET_BOOK_OTHER_SHIPPING,
    totalPayableSingleUnit: ALPHABET_BOOK_OTHER_PRICE + ALPHABET_BOOK_OTHER_SHIPPING,
    discountPercentage: 20,
    priceLabel: `₹${ALPHABET_BOOK_OTHER_PRICE}`,
    locationLabel: 'Other Locations (Outside Bangalore)',
    badgeText: '₹100 SALE • 20% OFF',
    shippingLabel: `Delivery ₹${ALPHABET_BOOK_OTHER_SHIPPING}/- (Pan-India)`,
  };
}
