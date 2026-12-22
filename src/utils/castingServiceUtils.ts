import { BANGALORE_LOCALITIES_GPS, getDistanceKm, type LocalityItem } from './geolocation';

export const KIDS_3D_CASTING_PRODUCT_ID = 'prod-kids-3d-casting';

// Vendor coordinates (kept strictly internal for distance & travel-fee calculation; never shown to customers before payment)
export const KIDS_3D_CASTING_VENDOR_COORDS = {
  lat: 13.079981,
  lng: 77.707431,
};

export const KIDS_3D_CASTING_IMAGES = {
  main: '/assets/aistudio/file_0000000031f882088dfb5138af58383d_e1113c90.png',
  gallery: [
    '/assets/aistudio/file_0000000031f882088dfb5138af58383d_e1113c90.png',
    '/assets/aistudio/file_0000000007d48208af8bad7cbd789f44_615a8cef.png',
    '/assets/aistudio/file_0000000030788211bbca4469a381f83f_70b95da3.png',
    '/assets/aistudio/file_000000003614821198d4b4df8c8a1cff_1782d84f.png',
    '/assets/aistudio/file_000000008e948208bbf810789f0540dd_9a57b0d0.png',
    '/assets/aistudio/file_00000000bdfc821186bedb5b4a139052_4912af04.png',
  ],
};

export interface CastingPackageOption {
  id: string;
  variationId: string;
  sku: string;
  name: string;
  shortLabel: string;
  subtitle: string;
  approxFrameSize: string;
  price: number;
  regularPrice: number;
  isPopular?: boolean;
}

export const CASTING_PACKAGES: CastingPackageOption[] = [
  {
    id: 'one-hand-one-leg',
    variationId: 'var-cast-1h1l',
    sku: 'VRN-CAST-1H1L',
    name: 'One Hand + One Leg',
    shortLabel: '1 Hand + 1 Leg',
    subtitle: 'Classic baby keepsake frame with baby details & name included FREE',
    approxFrameSize: 'Approx. 12 × 16 inches',
    price: 5500,
    regularPrice: 6500,
  },
  {
    id: 'two-hands-two-legs',
    variationId: 'var-cast-2h2l',
    sku: 'VRN-CAST-2H2L',
    name: 'Two Hands + Two Legs',
    shortLabel: '2 Hands + 2 Legs',
    subtitle: 'Complete set of both tiny hands & feet with baby details & name FREE',
    approxFrameSize: 'Approx. 16 × 18 inches',
    price: 7200,
    regularPrice: 8400,
    isPopular: true,
  },
  {
    id: 'two-hands-two-legs-pic',
    variationId: 'var-cast-2h2l-pic',
    sku: 'VRN-CAST-2H2LP',
    name: 'Two Hands + Two Legs + Photo',
    shortLabel: '2 Hands + 2 Legs + Pic',
    subtitle: 'Full 3D casting set paired with cherished baby portrait, details & name FREE',
    approxFrameSize: 'Approx. 18 × 20 inches',
    price: 8600,
    regularPrice: 9900,
  },
  {
    id: 'family-casting',
    variationId: 'var-cast-family',
    sku: 'VRN-CAST-FAM',
    name: 'Family Casting (Couple 2 Hands + Baby 2 Hands + 2 Legs)',
    shortLabel: 'Family Casting',
    subtitle: 'Parents’ 2 hands + Baby’s 2 hands & 2 legs heirloom showcase, details & name FREE',
    approxFrameSize: 'Custom Family Frame (Confirmed at Visit)',
    price: 15500,
    regularPrice: 17900,
  },
];

export const CASTING_FRAME_SIZES = [
  { packageLabel: 'One Hand + One Leg', approxSize: '12 × 16 inches', includedNote: 'Included in base price' },
  { packageLabel: 'Two Hands + Two Legs', approxSize: '16 × 18 inches', includedNote: 'Included in base price' },
  { packageLabel: 'With Full Photo (2 Hands + 2 Legs + Pic)', approxSize: '18 × 20 inches', includedNote: 'Included in base price' },
];

export const CASTING_FRAME_CUSTOMIZATION_NOTE =
  'All listed package prices include a standard photo frame (approx. 12×16" for 1 Hand + 1 Leg, 16×18" for 2 Hands + 2 Legs, and 18×20" with full photo) without lighting. Larger frame upgrades, alternative frame styles, or lighting incur additional charges. Please note that final frame dimensions may vary slightly depending on mould proportions, and the exact size will be confirmed by Kushi Memories 3D Casting once they visit your location.';

export const CASTING_FRAME_SIZE_POST_PAYMENT_NOTE =
  'Final frame dimensions may vary slightly depending on mould sizes; the exact size will be confirmed by Kushi Memories 3D Casting once they visit your location.';

export interface CastingAddOnOption {
  id: string;
  label: string;
  description: string;
  pricingNote: string;
  extraPrice?: number;
}

export const CASTING_ADDONS: CastingAddOnOption[] = [
  {
    id: 'flower-decor',
    label: 'Flower Decor',
    description: 'Hand-arranged miniature botanical & floral border embellishments',
    pricingNote: '+₹800',
    extraPrice: 800,
  },
  {
    id: 'full-frame-photo-print',
    label: 'Full Frame Photo Print',
    description: 'Edge-to-edge studio-grade HD backdrop photo print inside the frame',
    pricingNote: '+₹1,200',
    extraPrice: 1200,
  },
  {
    id: 'lighting',
    label: 'Lighting',
    description: 'Warm ambient LED frame illumination for glowing nursery display',
    pricingNote: '+₹1,600',
    extraPrice: 1600,
  },
  {
    id: 'custom-designs',
    label: 'Custom Designs',
    description: 'Bespoke theme artwork, deity/flute props, motifs & custom frame finishes',
    pricingNote: 'Cost extra as per design',
  },
];

export function calculateSelectedAddOnsTotal(selectedAddOnLabels: string[]): {
  pricedAddOnsTotal: number;
  hasCustomQuoteAddOn: boolean;
} {
  let pricedAddOnsTotal = 0;
  let hasCustomQuoteAddOn = false;
  for (const label of selectedAddOnLabels || []) {
    const found = CASTING_ADDONS.find((a) => a.label === label || a.id === label);
    if (found) {
      if (typeof found.extraPrice === 'number' && found.extraPrice > 0) {
        pricedAddOnsTotal += found.extraPrice;
      } else {
        hasCustomQuoteAddOn = true;
      }
    }
  }
  return { pricedAddOnsTotal, hasCustomQuoteAddOn };
}

export const CASTING_WEEKEND_TIME_SLOTS = [
  '10:00 AM – 11:30 AM',
  '12:00 PM – 01:30 PM',
  '03:00 PM – 04:30 PM',
  '05:00 PM – 06:30 PM',
];

export interface CastingMaterialRow {
  component: string;
  materialUsed: string;
  purposeAndSafety: string;
}

export const CASTING_MATERIALS_TABLE: CastingMaterialRow[] = [
  {
    component: 'Molding Powder',
    materialUsed: 'Sodium Alginate (seaweed extract) + Calcium Sulfate',
    purposeAndSafety:
      'Forms a soft, rubbery gel when mixed with water. Hypoallergenic, biodegradable, and non-toxic.',
  },
  {
    component: 'Casting Powder',
    materialUsed: 'Alpha-Hemihydrate Gypsum (high-strength dental stone)',
    purposeAndSafety:
      'Creates a hard, dense, chip-resistant 3D statue with a smooth, bright white finish.',
  },
  {
    component: 'Finishing Paint',
    materialUsed: 'Non-toxic Acrylic Metallic Paint (Pearl White, Gold, or Silver)',
    purposeAndSafety:
      'Seals the porous plaster and gives the sculpture a decorative, polished look.',
  },
  {
    component: 'Detailing Tools',
    materialUsed: 'Wooden Bamboo Picks & Fine-Grit Sandpaper',
    purposeAndSafety:
      'Used to gently clean air bubbles, trim rough edges, and smooth out the dried plaster.',
  },
  {
    component: 'Mixing Containers',
    materialUsed: 'Food-Grade Polypropylene (PP) Cups',
    purposeAndSafety:
      "Flexible, BPA-free plastic buckets used for dipping the baby's hand/foot and mixing powders.",
  },
];

// Comprehensive Bangalore Urban & Bangalore Rural pincode -> approximate coordinates lookup
const BANGALORE_PINCODE_COORDS: Record<string, { lat: number; lng: number; area: string }> = {
  // North-East / KR Puram / Hennur / Bagalur / Budigere / Whitefield belt (near vendor 13.079981, 77.707431)
  '560049': { lat: 13.0652, lng: 77.7161, area: 'KR Puram / Bhattarahalli / Budigere Cross' },
  '560036': { lat: 13.0086, lng: 77.6959, area: 'KR Puram / TC Palya' },
  '560077': { lat: 13.0630, lng: 77.6494, area: 'Kothanur / Hennur' },
  '560043': { lat: 13.0280, lng: 77.6394, area: 'Kalyan Nagar / Horamavu' },
  '560016': { lat: 13.0124, lng: 77.6697, area: 'Ramamurthy Nagar / Dooravani Nagar' },
  '560067': { lat: 12.9994, lng: 77.7621, area: 'Kadugodi / Seegehalli' },
  '560066': { lat: 12.9698, lng: 77.7500, area: 'Whitefield' },
  '560048': { lat: 12.9912, lng: 77.7024, area: 'Mahadevapura / Hoodi' },
  '560037': { lat: 12.9591, lng: 77.6974, area: 'Marathahalli' },
  '560093': { lat: 12.9856, lng: 77.6635, area: 'CV Raman Nagar' },
  '560075': { lat: 12.9718, lng: 77.6579, area: 'New Thippasandra' },
  '560038': { lat: 12.9784, lng: 77.6408, area: 'Indiranagar' },
  '560008': { lat: 12.9739, lng: 77.6249, area: 'Ulsoor / Halasuru' },
  '560005': { lat: 12.9968, lng: 77.6133, area: 'Frazer Town' },
  '560084': { lat: 13.0195, lng: 77.6267, area: 'Kammanahalli / Banaswadi' },
  '560045': { lat: 13.0288, lng: 77.6197, area: 'Nagawara / Arabic College' },
  '560064': { lat: 13.1007, lng: 77.5963, area: 'Yelahanka' },
  '560063': { lat: 13.1155, lng: 77.6070, area: 'Yelahanka Air Force / Bagalur Rd' },
  '560092': { lat: 13.0637, lng: 77.5916, area: 'Sahakara Nagar / Kodigehalli' },
  '560024': { lat: 13.0358, lng: 77.5970, area: 'Hebbal' },
  '560032': { lat: 13.0247, lng: 77.5948, area: 'RT Nagar' },
  '560094': { lat: 13.0365, lng: 77.5701, area: 'RMV 2nd Stage / Sanjaynagar' },
  '560097': { lat: 13.0772, lng: 77.5588, area: 'Vidyaranyapura' },
  '560013': { lat: 13.0462, lng: 77.5471, area: 'Jalahalli' },
  '560014': { lat: 13.0628, lng: 77.5305, area: 'Jalahalli West' },
  '560015': { lat: 13.0422, lng: 77.5290, area: 'Jalahalli / Peenya' },
  '560022': { lat: 13.0285, lng: 77.5409, area: 'Yeshwanthpur' },
  '560003': { lat: 13.0031, lng: 77.5643, area: 'Malleshwaram' },
  '560010': { lat: 12.9982, lng: 77.5530, area: 'Rajajinagar' },
  '560001': { lat: 12.9767, lng: 77.5993, area: 'MG Road / Shivajinagar' },
  '560025': { lat: 12.9634, lng: 77.6047, area: 'Richmond Town' },
  '560004': { lat: 12.9416, lng: 77.5755, area: 'Basavanagudi' },
  '560011': { lat: 12.9369, lng: 77.5838, area: 'Jayanagar 3rd Block' },
  '560041': { lat: 12.9308, lng: 77.5838, area: 'Jayanagar 4th Block' },
  '560034': { lat: 12.9352, lng: 77.6245, area: 'Koramangala' },
  '560095': { lat: 12.9345, lng: 77.6192, area: 'Koramangala 6th Block' },
  '560068': { lat: 12.9166, lng: 77.6101, area: 'BTM Layout / Bommanahalli' },
  '560076': { lat: 12.8998, lng: 77.6020, area: 'Bannerghatta Road / Bilekahalli' },
  '560102': { lat: 12.9121, lng: 77.6446, area: 'HSR Layout' },
  '560103': { lat: 12.9260, lng: 77.6762, area: 'Bellandur' },
  '560035': { lat: 12.9103, lng: 77.6845, area: 'Sarjapur Road / Carmelaram' },
  '560087': { lat: 12.9358, lng: 77.7445, area: 'Varthur' },
  '560078': { lat: 12.9063, lng: 77.5857, area: 'JP Nagar' },
  '560062': { lat: 12.8855, lng: 77.5582, area: 'Narayana Nagar / Konanakunte / Kanakapura Rd' },
  '560061': { lat: 12.9052, lng: 77.5484, area: 'Subramanyapura / Uttarahalli' },
  '560050': { lat: 12.9255, lng: 77.5468, area: 'Banashankari' },
  '560070': { lat: 12.9225, lng: 77.5656, area: 'Banashankari 2nd Stage' },
  '560085': { lat: 12.9284, lng: 77.5515, area: 'BSK 3rd Stage / Girinagar' },
  '560098': { lat: 12.9209, lng: 77.5194, area: 'RR Nagar' },
  '560060': { lat: 12.9070, lng: 77.4820, area: 'Kengeri' },
  '560072': { lat: 12.9610, lng: 77.5135, area: 'Nagarabhavi' },
  '560040': { lat: 12.9719, lng: 77.5356, area: 'Vijayanagar' },
  '560100': { lat: 12.8452, lng: 77.6602, area: 'Electronic City' },
  '560099': { lat: 12.8260, lng: 77.6852, area: 'Hebbagodi / Chandapura' },
  '560083': { lat: 12.8152, lng: 77.5844, area: 'Bannerghatta / Gottigere' },
  '560105': { lat: 12.8012, lng: 77.6400, area: 'Jigani' },
  // Bangalore Rural (561xxx, 562xxx)
  '562110': { lat: 13.2473, lng: 77.7139, area: 'Devanahalli (Bangalore Rural)' },
  '562114': { lat: 13.0707, lng: 77.7981, area: 'Hoskote (Bangalore Rural)' },
  '562125': { lat: 12.8632, lng: 77.7867, area: 'Sarjapur (Bangalore Rural)' },
  '562106': { lat: 12.7111, lng: 77.6950, area: 'Anekal (Bangalore Rural)' },
  '562107': { lat: 12.7852, lng: 77.7052, area: 'Attibele (Bangalore Rural)' },
  '562123': { lat: 13.0996, lng: 77.3935, area: 'Nelamangala (Bangalore Rural)' },
  '561203': { lat: 13.2927, lng: 77.5389, area: 'Doddaballapura (Bangalore Rural)' },
  '562129': { lat: 13.1782, lng: 77.7995, area: 'Sulibele / Hoskote (Bangalore Rural)' },
  '562135': { lat: 13.2981, lng: 77.8015, area: 'Vijayapura (Bangalore Rural)' },
  '562157': { lat: 13.1920, lng: 77.6190, area: 'Rajanukunte / Yelahanka Rural' },
  '562149': { lat: 13.1404, lng: 77.6697, area: 'Bagalur (Bangalore Rural)' },
  '562130': { lat: 12.9615, lng: 77.3970, area: 'Tavarekere (Bangalore Rural)' },
  '562109': { lat: 12.7975, lng: 77.3860, area: 'Bidadi' },
};

const BANGALORE_RURAL_KEYWORDS = [
  'bangalore',
  'bengaluru',
  'blr',
  'bangalore rural',
  'bengaluru rural',
  'devanahalli',
  'hoskote',
  'doddaballapur',
  'doddaballapura',
  'nelamangala',
  'anekal',
  'attibele',
  'sarjapur',
  'bagalur',
  'budigere',
  'yelahanka',
  'whitefield',
  'electronic city',
  'kr puram',
  'k r puram',
  'hennur',
  'hebbal',
  'marathahalli',
  'koramangala',
  'indiranagar',
  'jayanagar',
  'jp nagar',
  'hsr layout',
  'bellandur',
  'banashankari',
  'kengeri',
  'rr nagar',
  'varthur',
  'kadugodi',
  'chandapura',
  'jigani',
  'rajanukunte',
  'vijayapura',
  'sulibele',
  'bidadi',
];

const NON_BANGALORE_CITY_KEYWORDS = [
  'mumbai',
  'delhi',
  'new delhi',
  'noida',
  'gurgaon',
  'gurugram',
  'hyderabad',
  'secunderabad',
  'chennai',
  'pune',
  'kolkata',
  'mysuru',
  'mysore',
  'kochi',
  'cochin',
  'ahmedabad',
  'jaipur',
  'chandigarh',
  'lucknow',
  'bhopal',
  'indore',
  'surat',
  'nagpur',
  'patna',
  'mangalore',
  'mangaluru',
  'hubli',
  'hubballi',
  'coimbatore',
  'madurai',
  'visakhapatnam',
  'vijayawada',
  'thiruvananthapuram',
  'goa',
  'guwahati',
];

/**
 * Checks whether a customer location is inside Bangalore Urban OR Bangalore Rural.
 * Supports pincodes 560xxx (Bangalore Urban), 561xxx & 562xxx (Bangalore Rural),
 * Bangalore/Bengaluru locality names, and coordinates within ~65 km of Bengaluru center.
 */
export function isBangaloreOrRuralLocation(
  loc?: (Partial<LocalityItem> & { label?: string }) | string | null
): boolean {
  if (!loc) return true; // Safe default before detection completes

  const isString = typeof loc === 'string';
  const rawStr = isString ? loc.toLowerCase().trim() : '';
  const city = isString ? rawStr : String(loc.city || '').toLowerCase().trim();
  const name = isString
    ? rawStr
    : String(loc.name || loc.label || '').toLowerCase().trim();
  const pincodeMatch = isString ? rawStr.match(/\b(\d{6})\b/) : null;
  const pincode = isString
    ? (pincodeMatch ? pincodeMatch[1] : '')
    : String(loc.pincode || '').replace(/\D/g, '').trim();
  const combinedText = `${city} ${name} ${rawStr}`.trim();

  // Explicit non-Bangalore city rejection first (unless pincode is explicitly 560/561/562)
  const isBangalorePincode = /^56[012]\d{3}$/.test(pincode);
  if (isBangalorePincode) {
    return true;
  }

  // If a valid 6-digit Indian pincode is supplied and does NOT start with 560/561/562, it is outside Bangalore / Bangalore Rural
  if (/^\d{6}$/.test(pincode) && !isBangalorePincode) {
    return false;
  }

  if (
    city &&
    NON_BANGALORE_CITY_KEYWORDS.some((kw) => city.includes(kw)) &&
    !city.includes('bangalore') &&
    !city.includes('bengaluru')
  ) {
    return false;
  }

  if (BANGALORE_RURAL_KEYWORDS.some((kw) => combinedText.includes(kw))) {
    return true;
  }

  if (BANGALORE_LOCALITIES_GPS.some((b) => b.name.toLowerCase() === name)) {
    return true;
  }

  // Coordinate fallback: within 65 km of Bengaluru center (covers Urban + Rural)
  if (
    !isString &&
    typeof loc.lat === 'number' &&
    typeof loc.lng === 'number' &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng)
  ) {
    const dist = getDistanceKm(loc.lat, loc.lng, 12.9716, 77.5946);
    return dist <= 65;
  }

  return false;
}

export interface CastingTravelCalculation {
  serviceable: boolean;
  distanceKm: number;
  travelFee: number;
  tierLabel: string;
  resolvedArea: string;
  reason?: string;
}

/**
 * Calculates distance from vendor location (default 13.079981, 77.707431)
 * to customer's Bangalore / Bangalore Rural location and applies exact travel tiers:
 *   0 - 14 km  -> Free (₹0)
 *   14 - 15 km -> ₹250
 *   15 - 20 km -> ₹500
 *   20 - 30 km -> ₹750
 *   > 30 km    -> ₹1,000
 */
export function calculateCastingDistanceAndTravelFee(
  customerLoc?: {
    pincode?: string;
    localityName?: string;
    city?: string;
    lat?: number;
    lng?: number;
  } | null,
  vendorCoords: { lat: number; lng: number } = KIDS_3D_CASTING_VENDOR_COORDS
): CastingTravelCalculation {
  const cleanPin = String(customerLoc?.pincode || '').replace(/\D/g, '').slice(0, 6);
  const localityText = String(customerLoc?.localityName || '').trim();
  const cityText = String(customerLoc?.city || '').trim();

  const isServiceable = isBangaloreOrRuralLocation({
    pincode: cleanPin,
    name: localityText,
    city: cityText,
    lat: customerLoc?.lat,
    lng: customerLoc?.lng,
  });

  if (!isServiceable) {
    return {
      serviceable: false,
      distanceKm: 0,
      travelFee: 0,
      tierLabel: 'Not Serviceable',
      resolvedArea: localityText || cityText || cleanPin || 'Outside Bangalore',
      reason: 'Home casting service is available only in Bangalore & Bangalore Rural.',
    };
  }

  let targetLat: number | undefined;
  let targetLng: number | undefined;
  let resolvedArea = localityText || cityText || (cleanPin ? `Pincode ${cleanPin}` : 'Bengaluru');

  // 1. Exact pincode match
  if (cleanPin && BANGALORE_PINCODE_COORDS[cleanPin]) {
    targetLat = BANGALORE_PINCODE_COORDS[cleanPin].lat;
    targetLng = BANGALORE_PINCODE_COORDS[cleanPin].lng;
    resolvedArea = BANGALORE_PINCODE_COORDS[cleanPin].area;
  }

  // 2. Explicit customer GPS coordinates (if within Bangalore region)
  if (
    targetLat === undefined &&
    typeof customerLoc?.lat === 'number' &&
    typeof customerLoc?.lng === 'number' &&
    Number.isFinite(customerLoc.lat) &&
    Number.isFinite(customerLoc.lng)
  ) {
    targetLat = customerLoc.lat;
    targetLng = customerLoc.lng;
  }

  // 3. Match by known Bangalore locality name
  if (targetLat === undefined && localityText) {
    const q = localityText.toLowerCase();
    const matchedLocality = BANGALORE_LOCALITIES_GPS.find(
      (b) => b.name.toLowerCase().includes(q) || q.includes(b.name.toLowerCase())
    );
    if (matchedLocality) {
      targetLat = matchedLocality.lat;
      targetLng = matchedLocality.lng;
      resolvedArea = matchedLocality.name;
    }
  }

  // 4. Fallback estimate for unlisted 560xxx / 561xxx / 562xxx Bangalore pincodes
  if (targetLat === undefined) {
    if (cleanPin.startsWith('561') || cleanPin.startsWith('562')) {
      // Bangalore Rural average center (Devanahalli / Hoskote / outskirts)
      targetLat = 13.185;
      targetLng = 77.725;
      resolvedArea = `Bangalore Rural (${cleanPin})`;
    } else {
      // Central Bengaluru fallback
      targetLat = 12.9716;
      targetLng = 77.5946;
      resolvedArea = cleanPin ? `Bengaluru (${cleanPin})` : resolvedArea;
    }
  }

  // Straight-line Haversine * 1.22 urban road factor
  const straightKm = getDistanceKm(vendorCoords.lat, vendorCoords.lng, targetLat, targetLng!);
  const roadDistanceKm = Number(Math.max(1, straightKm * 1.22).toFixed(1));

  let travelFee = 0;
  const tierLabel = 'Home Visit Included';

  if (roadDistanceKm <= 14) {
    travelFee = 0;
  } else if (roadDistanceKm <= 15) {
    travelFee = 250;
  } else if (roadDistanceKm <= 20) {
    travelFee = 500;
  } else if (roadDistanceKm <= 30) {
    travelFee = 750;
  } else {
    travelFee = 1000;
  }

  return {
    serviceable: true,
    distanceKm: roadDistanceKm,
    travelFee,
    tierLabel,
    resolvedArea,
  };
}

export interface CastingSplitBreakdown {
  totalAmount: number;
  advancePayableNow: number; // 10% of total (online advance)
  balanceOnDelivery: number; // 90% of total (payable on home visit)
  vendorSplitSettlement: number; // 0% of total online (vendor collects 90% on home visit)
  vernuntCommission: number; // 10% of total (retained by Vernunt from online advance)
}

/**
 * Computes 10% advance checkout amount + 90% balance payable on home visit.
 * The 10% online advance covers Vernunt's 10% platform commission; the vendor collects 90% directly on home visit.
 */
export function calculateCastingSplitAmounts(totalAmountRupees: number): CastingSplitBreakdown {
  const safeTotal = Math.max(0, Math.round(totalAmountRupees));
  const advancePayableNow = Math.round(safeTotal * 0.1);
  const balanceOnDelivery = Math.max(0, safeTotal - advancePayableNow);
  const vendorSplitSettlement = 0;
  const vernuntCommission = advancePayableNow;

  return {
    totalAmount: safeTotal,
    advancePayableNow,
    balanceOnDelivery,
    vendorSplitSettlement,
    vernuntCommission,
  };
}

/**
 * Weekend-only booking calendar utilities (Sat = 6, Sun = 0; Mon-Fri strictly disabled).
 */
export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isWeekendIsoDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  return day === 0 || day === 6; // Sunday or Saturday only
}

export function isPastIsoDate(isoDate: string): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  return dt.getTime() < today.getTime();
}

export function getNextAvailableWeekendIso(): string {
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  // Start from tomorrow so artists have at least 24h notice
  cursor.setDate(cursor.getDate() + 1);
  for (let i = 0; i < 14; i++) {
    const day = cursor.getDay();
    if (day === 0 || day === 6) {
      return toIsoDateString(cursor);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return toIsoDateString(cursor);
}

export function formatBookingDateLabel(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export interface CalendarDayCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isWeekend: boolean;
  isDisabled: boolean;
  isToday: boolean;
}

export function buildWeekendCalendarMonth(year: number, monthIndex: number): CalendarDayCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = firstDay.getDay(); // 0 = Sun ... 6 = Sat
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = toIsoDateString(today);

  // Require at least tomorrow for home visit booking
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const cells: CalendarDayCell[] = [];

  // Leading blank/previous-month cells
  const prevMonthDays = new Date(year, monthIndex, 0).getDate();
  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(year, monthIndex - 1, prevMonthDays - i);
    const iso = toIsoDateString(d);
    cells.push({
      iso,
      dayNumber: d.getDate(),
      inCurrentMonth: false,
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
      isDisabled: true,
      isToday: iso === todayIso,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day);
    d.setHours(0, 0, 0, 0);
    const iso = toIsoDateString(d);
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const isDisabled = !isWeekend || d.getTime() < tomorrow.getTime();
    cells.push({
      iso,
      dayNumber: day,
      inCurrentMonth: true,
      isWeekend,
      isDisabled,
      isToday: iso === todayIso,
    });
  }

  // Trailing cells to fill complete weeks
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let i = 1; i <= needed; i++) {
      const d = new Date(year, monthIndex + 1, i);
      const iso = toIsoDateString(d);
      cells.push({
        iso,
        dayNumber: i,
        inCurrentMonth: false,
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        isDisabled: true,
        isToday: iso === todayIso,
      });
    }
  }

  return cells;
}
