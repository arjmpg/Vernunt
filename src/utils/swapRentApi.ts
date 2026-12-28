import { authFetch } from './adminAuthHeaders';
import { auth } from './firebase';
import {
  loadSwapRentListingsFromFirestore,
  mergeSwapRentListingsWithFirestore,
  saveSwapRentListingToFirestore,
} from './firebaseMarketplaceSync';

export type SwapRentCategory = 'Kids Gear' | 'Toys' | 'Books' | 'Consumables';
export type VerificationCategory = 'Toys' | 'Books' | 'Consumables';
export type EcdAgeBracket = '0–12m' | '1–3y' | '3–5y' | '5+y';
export type SwapRentListingMode =
  | 'swap'
  | 'rent'
  | 'buy'
  | 'both'
  | 'swap_buy'
  | 'rent_buy'
  | 'all';
export type SwapRentGender = 'Unisex' | 'Boys' | 'Girls';
export type SwapRentEscrowStatus =
  | 'NOT_APPLICABLE'
  | 'HELD_IN_ESCROW'
  | 'DISCREPANCY_HOLD'
  | 'PARTIAL_ADJUSTMENT_APPROVED'
  | 'RELEASED_TO_SELLER'
  | 'REFUNDED_TO_BUYER';
export type SwapRentCondition =
  | 'Box Piece'
  | 'Likely New'
  | 'Regularly Used'
  | 'Needs Repair'
  | 'Brand New / Factory Sealed'
  | 'Brand New (Boxed)'
  | 'Brand New'
  | 'Like New'
  | 'Gently Used'
  | 'Readable / Gently Used'
  | 'Good';
export type SwapRentListingStatus =
  | 'PENDING_ADMIN_APPROVAL'
  | 'INFO_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'SWAPPED'
  | 'RENTED'
  | 'SOLD';

export type SwapRentRequestType = 'swap' | 'rent' | 'buy';
export type SwapRentRequestStatus =
  | 'PENDING'
  | 'AWAITING_PAYMENT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'PAYMENT_EXPIRED'
  | 'CLOSED_ITEM_TAKEN';
export type SwapRentPaymentStatus =
  | 'NOT_APPLICABLE'
  | 'PENDING'
  | 'PAID'
  | 'EXPIRED'
  | 'CLOSED_OUTBID';
export type VernuntLogisticsStatus =
  | 'NOT_STARTED'
  | 'PICKUP_SCHEDULED'
  | 'PICKED_UP'
  | 'QUALITY_CHECKED'
  | 'SHIPPED_TO_USER'
  | 'DELIVERED';

export interface Stage1PreScreenResult {
  verificationId: string;
  screenedAt: string;
  status: 'APPROVED' | 'NEEDS_MORE_PHOTOS' | 'REJECTED';
  approved: boolean;
  detectedCategory: VerificationCategory;
  detectedBrand: string;
  detectedTitle: string;
  ecdAgeBracket: EcdAgeBracket;
  conditionGrade: string;
  fairResaleMrp: number;
  fairBuyPrice?: number;
  fairMonthlyRent: number;
  detectedGender?: SwapRentGender;
  suggestedDescription?: string;
  photoWarning?: string;
  confidence: number;
  sealStatus: 'FACTORY_SEALED' | 'OPENED_OR_BROKEN' | 'NOT_APPLICABLE';
  sealIntact: boolean;
  expiryDate?: string;
  batchNumber?: string;
  shelfLifeMonthsRemaining?: number;
  chokingHazardFlag: boolean;
  chokingHazardNote?: string;
  defectsDetected: string[];
  missingAngles: string[];
  rejectionReasons: string[];
  summary: string;
  aiTag: 'AI Pre-Screened' | 'Action Needed' | 'Not Eligible';
}

export interface Stage2ChecklistItem {
  id: string;
  label: string;
  description: string;
  passed: boolean | null;
  note?: string;
}

export interface Stage2VerificationCertificate {
  certificateId: string;
  issuedAt: string;
  verifiedBy: string;
  hubOrAgent: 'Vernunt Trust Hub' | 'Doorstep Pickup Agent';
  category: VerificationCategory;
  verifiedGrade: string;
  ecdAgeBracket?: string;
  expiryVerified?: string;
  batchVerified?: string;
  badge: 'Vernunt Verified';
}

export interface Stage2AdminOverrideEntry {
  id: string;
  actor: string;
  action: string;
  reason: string;
  timestamp: string;
}

export interface Stage2BuyerResolution {
  choice: 'CANCEL_FULL_REFUND' | 'ACCEPT_ADJUSTMENT';
  resolvedAt: string;
  adjustedPrice?: number;
  refundAmount?: number;
  note?: string;
}

export interface Stage2PhysicalInspection {
  status: 'PENDING' | 'IN_PROGRESS' | 'PASSED' | 'FAILED_DISCREPANCY' | 'AUTO_CANCELLED_CONSUMABLE';
  category: VerificationCategory;
  inspectorName?: string;
  hubOrAgent?: 'Vernunt Trust Hub' | 'Doorstep Pickup Agent';
  checklist: Stage2ChecklistItem[];
  physicalExpiryDate?: string;
  physicalBatchNumber?: string;
  discrepancySummary?: string;
  discrepancyPhotos?: string[];
  suggestedPriceAdjustment?: number;
  certificate?: Stage2VerificationCertificate;
  buyerResolution?: Stage2BuyerResolution;
  adminOverrideLog?: Stage2AdminOverrideEntry[];
  startedAt?: string;
  completedAt?: string;
}

export interface SwapRentShippingSettings {
  swapShippingCharge: number;
  rentShippingCharge: number;
  updatedAt: string;
}

export interface PublicSwapRentListing {
  id: string;
  title: string;
  category: SwapRentCategory;
  ageGroup: string;
  gender?: SwapRentGender;
  condition: SwapRentCondition;
  brand: string;
  brandOrAuthor: string;
  description: string;
  imageUrl: string;
  additionalImages?: string[];
  videoUrl?: string;
  videoProvider?: 'youtube' | 'local';
  youtubeVideoId?: string;
  mrp: number;
  listingMode: SwapRentListingMode;
  availableForSwap?: boolean;
  availableForRent?: boolean;
  availableForBuy?: boolean;
  rentPrice: number;
  rentPeriod: 'Weekly' | 'Bi-Weekly' | 'Monthly';
  buyPrice?: number;
  swapPoints?: number;
  swapShippingCharge: number;
  rentShippingCharge: number;
  buyShippingCharge?: number;
  ownerDisplayName: string;
  isMine: boolean;
  status: SwapRentListingStatus;
  adminNote?: string;
  // Stage 1 AI Pre-Screening fields
  aiPreScreened?: boolean;
  aiCategory?: VerificationCategory;
  aiConditionGrade?: string;
  ecdAgeBracket?: EcdAgeBracket;
  aiSuggestedPrice?: number;
  aiSuggestedRentPrice?: number;
  aiConfidence?: number;
  aiFindings?: string[];
  aiChokingHazardFlag?: boolean;
  aiChokingHazardNote?: string;
  expiryDate?: string;
  batchNumber?: string;
  shelfLifeMonthsRemaining?: number;
  sealIntact?: boolean;
  aiScreenedAt?: string;
  aiVerificationId?: string;
  createdAt: string;
  approvedAt?: string;
}

export interface AdminSwapRentListing extends PublicSwapRentListing {
  ownerId: string;
  ownerEmail: string;
  ownerPhone: string;
  updatedAt: string;
}

export interface PublicSwapRentRequest {
  id: string;
  type: SwapRentRequestType;
  direction: 'incoming' | 'outgoing';
  canRespond: boolean;
  canPay: boolean;
  isOwner: boolean;
  isRequester: boolean;
  targetListingId: string;
  targetTitle: string;
  targetImageUrl: string;
  targetMrp: number;
  targetRentPrice: number;
  targetRentPeriod: string;
  targetOwnerDisplayName: string;
  requesterDisplayName: string;
  offeredListingId?: string;
  offeredTitle?: string;
  offeredCategory?: SwapRentCategory;
  offeredCondition?: SwapRentCondition;
  offeredDescription?: string;
  offeredImageUrl?: string;
  offeredMrp?: number;
  listedRentPrice?: number;
  proposedRentPrice?: number;
  listedBuyPrice?: number;
  proposedBuyPrice?: number;
  isNegotiated?: boolean;
  rentDurationLabel?: string;
  includeInspection?: boolean;
  inspectionCharge?: number;
  fulfilmentCharge?: number;
  shippingCharge?: number;
  sellerFee?: number;
  sellerPayout?: number;
  totalPayable?: number;
  note?: string;
  status: SwapRentRequestStatus;
  ownerDecisionNote?: string;
  decidedAt?: string;
  decisionExpiresAt?: string;
  remindersSent?: number;
  maxReminders?: number;
  lastReminderAt?: string;
  nextReminderAt?: string;
  approvedAt?: string;
  paymentExpiresAt?: string;
  paymentStatus?: SwapRentPaymentStatus;
  paidAt?: string;
  paymentMethod?: string;
  paymentReference?: string;
  billingMode?: 'MONTHLY_SUBSCRIPTION' | 'ONE_TIME';
  monthlyRecurringAmount?: number;
  upfrontOneTimeCharges?: number;
  subscriptionTotalCycles?: number;
  razorpayPlanId?: string;
  razorpaySubscriptionId?: string;
  razorpaySubscriptionStatus?:
    | 'created'
    | 'authenticated'
    | 'active'
    | 'pending'
    | 'halted'
    | 'cancelled'
    | 'completed'
    | 'expired'
    | 'paused';
  razorpaySubscriptionShortUrl?: string;
  razorpayPaymentId?: string;
  subscriptionPaidCycles?: number;
  subscriptionNextChargeAt?: string;
  subscriptionLastChargedAt?: string;
  subscriptionCancelledAt?: string;
  subscriptionChargeHistory?: Array<{
    paymentId: string;
    amount: number;
    sellerPayout: number;
    chargedAt: string;
    cycleNumber: number;
  }>;
  logisticsStatus: VernuntLogisticsStatus;
  logisticsTrackingId?: string;
  logisticsNote?: string;
  // Stage 2 Escrow & Physical QA
  targetCategory?: SwapRentCategory;
  targetStage1AiGrade?: string;
  targetEcdAgeBracket?: EcdAgeBracket;
  targetStage1ExpiryDate?: string;
  targetStage1BatchNumber?: string;
  escrowStatus?: SwapRentEscrowStatus;
  escrowAmount?: number;
  escrowAdjustedAmount?: number;
  escrowRefundAmount?: number;
  stage2Inspection?: Stage2PhysicalInspection;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSwapRentRequest extends PublicSwapRentRequest {
  targetOwnerId: string;
  targetOwnerEmail: string;
  targetOwnerPhone: string;
  requesterId: string;
  requesterEmail: string;
  requesterPhone: string;
}

export interface SwapRentNotificationLog {
  id: string;
  channels: ('EMAIL' | 'SMS')[];
  recipientName: string;
  recipientRole: 'OWNER' | 'REQUESTER' | 'ADMIN';
  eventType: string;
  subject: string;
  smsPreview: string;
  emailDispatched: boolean;
  smsDispatched: boolean;
  createdAt: string;
}

export interface NonBangaloreVisitRecord {
  id: string;
  city: string;
  locality: string;
  state: string;
  country: string;
  pincode: string;
  lat?: number;
  lng?: number;
  detectionMethod: 'gps' | 'ip' | 'manual';
  source: 'site_open' | 'swap_rent_buy_click' | 'location_picker' | 'notify_waitlist';
  pagePath: string;
  ip: string;
  userAgent: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  visitedAt: string;
}

export interface NonBangaloreCitySummary {
  city: string;
  state: string;
  country: string;
  totalVisits: number;
  swapRentClicks: number;
  waitlistSignups: number;
  lastVisitedAt: string;
}

async function parseJsonSafe<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = (data as { error?: string })?.error || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function runAiPreScreen(payload: {
  selectedCategory?: VerificationCategory;
  photos: Array<{ slot: string; label: string; dataUrl: string }>;
  title?: string;
  brand?: string;
  mrp?: number;
}): Promise<{ result: Stage1PreScreenResult }> {
  const imageOnlyPhotos = (payload.photos || []).filter((p) =>
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(String(p?.dataUrl || '').trim())
  );
  if (imageOnlyPhotos.length === 0) {
    throw new Error('Please upload a clear photo (JPG, PNG, or WebP) to scan.');
  }
  const res = await authFetch('/api/swap-rent/ai-prescreen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      photos: imageOnlyPhotos.slice(0, 4),
    }),
  });
  return parseJsonSafe<{ result: Stage1PreScreenResult }>(res);
}

const SAFE_EMBED_URL_RE =
  /^https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})(?:\?[^#\s]*)?$/;

export function extractSafeVideoEmbedUrl(videoUrl?: string | null): string | null {
  if (typeof videoUrl !== 'string') return null;
  const trimmed = videoUrl.trim();
  const match = SAFE_EMBED_URL_RE.exec(trimmed);
  if (!match) return null;
  return `https://www.youtube-nocookie.com/embed/${match[1]}?rel=0&modestbranding=1`;
}

export interface SwapRentVideoUploadMeta {
  title?: string;
  description?: string;
  category?: string;
  condition?: string;
  mrp?: number;
  buyPrice?: number;
  rentPrice?: number;
  rentPeriod?: string;
}

export async function uploadAndCompressSwapRentVideo(
  file: File,
  metadata?: SwapRentVideoUploadMeta
): Promise<{
  videoUrl: string;
  videoProvider?: 'youtube' | 'local';
  youtubeVideoId?: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
}> {
  if (!file.type.startsWith('video/')) {
    throw new Error('Please select a valid video file (MP4, WebM, MOV, or 3GP).');
  }
  const MAX_RAW_BYTES = 35 * 1024 * 1024;
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('Please choose a short video under 35 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read video file.'));
    };
    reader.onerror = () => reject(new Error('Could not read video file.'));
    reader.readAsDataURL(file);
  });

  const res = await authFetch('/api/swap-rent/upload-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataUrl,
      fileName: file.name,
      ...(metadata || {}),
    }),
  });
  return parseJsonSafe<{
    videoUrl: string;
    videoProvider?: 'youtube' | 'local';
    youtubeVideoId?: string;
    originalBytes: number;
    compressedBytes: number;
    savingsPercent: number;
  }>(res);
}

export async function fetchSwapRentCatalog(params: {
  userId?: string;
  category?: 'All' | SwapRentCategory;
  mode?: 'all' | 'swap' | 'rent' | 'buy';
  brand?: string;
  q?: string;
}): Promise<{
  listings: PublicSwapRentListing[];
  myListings: PublicSwapRentListing[];
  availableBrands: string[];
  settings?: SwapRentShippingSettings;
}> {
  const qs = new URLSearchParams();
  if (params.userId) qs.set('userId', params.userId);
  if (params.category && params.category !== 'All') qs.set('category', params.category);
  if (params.mode && params.mode !== 'all') qs.set('mode', params.mode);
  if (params.brand && params.brand !== 'All') qs.set('brand', params.brand);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());

  const [res, fsListings] = await Promise.all([
    authFetch(`/api/swap-rent/listings?${qs.toString()}`).catch(() => null),
    loadSwapRentListingsFromFirestore().catch(() => []),
  ]);
  let data: {
    success?: boolean;
    listings?: PublicSwapRentListing[];
    myListings?: PublicSwapRentListing[];
    availableBrands?: string[];
    settings?: SwapRentShippingSettings;
  } = {};
  if (res) {
    try {
      data = await parseJsonSafe(res);
    } catch {
      data = {};
    }
  }
  const currentUid = auth.currentUser?.uid || params.userId;
  const mergedApproved = mergeSwapRentListingsWithFirestore<PublicSwapRentListing>(
    data.listings || [],
    fsListings,
    { onlyApproved: true, currentUid }
  );
  const mergedAll = mergeSwapRentListingsWithFirestore<PublicSwapRentListing>(
    data.myListings || [],
    fsListings,
    { onlyApproved: false, currentUid }
  );
  const myListings = mergedAll.filter((l) => l.isMine);
  const availableBrands = Array.from(
    new Set([
      ...(data.availableBrands || []),
      ...mergedApproved.map((l) => String(l.brand || l.brandOrAuthor || '').trim()).filter(Boolean),
    ])
  ).sort((a, b) => a.localeCompare(b));

  return {
    listings: mergedApproved,
    myListings,
    availableBrands,
    settings: data.settings,
  };
}

export async function createSwapRentListing(payload: {
  title: string;
  category: SwapRentCategory;
  ageGroup: string;
  gender?: SwapRentGender;
  condition: SwapRentCondition;
  brand?: string;
  brandOrAuthor: string;
  description: string;
  imageDataUrl: string;
  additionalImageDataUrls?: string[];
  videoUrl?: string;
  videoProvider?: 'youtube' | 'local';
  youtubeVideoId?: string;
  mrp: number;
  listingMode?: SwapRentListingMode;
  availableForSwap?: boolean;
  availableForRent?: boolean;
  availableForBuy?: boolean;
  rentPrice?: number;
  rentPeriod?: 'Weekly' | 'Bi-Weekly' | 'Monthly';
  buyPrice?: number;
  swapPoints?: number;
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  ownerPhone?: string;
  aiPreScreen?: Stage1PreScreenResult;
  expiryDate?: string;
  batchNumber?: string;
  sealIntact?: boolean;
}): Promise<{ message: string; listing: PublicSwapRentListing }> {
  const res = await authFetch('/api/swap-rent/listings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await parseJsonSafe<{ message: string; listing: PublicSwapRentListing }>(res);
  if (result?.listing?.id) {
    void saveSwapRentListingToFirestore({
      ...result.listing,
      ownerUid: auth.currentUser?.uid || payload.ownerId,
    });
  }
  return result;
}

export async function submitSwapRequest(payload: {
  targetListingId: string;
  requesterId: string;
  requesterName: string;
  requesterEmail?: string;
  requesterPhone?: string;
  offeredListingId?: string;
  offeredTitle?: string;
  offeredCategory?: SwapRentCategory;
  offeredCondition?: SwapRentCondition;
  offeredDescription?: string;
  offeredImageDataUrl?: string;
  offeredMrp?: number;
  includeInspection?: boolean;
  note?: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch('/api/swap-rent/swap-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export async function submitRentRequest(payload: {
  targetListingId: string;
  requesterId: string;
  requesterName: string;
  requesterEmail?: string;
  requesterPhone?: string;
  rentMode: 'listed' | 'negotiate';
  proposedRentPrice: number;
  includeInspection?: boolean;
  note?: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch('/api/swap-rent/rent-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export async function submitBuyRequest(payload: {
  targetListingId: string;
  requesterId: string;
  requesterName: string;
  requesterEmail?: string;
  requesterPhone?: string;
  buyMode: 'listed' | 'negotiate';
  proposedBuyPrice: number;
  includeInspection?: boolean;
  note?: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch('/api/swap-rent/buy-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export async function fetchMySwapRentRequests(userId: string): Promise<PublicSwapRentRequest[]> {
  const qs = new URLSearchParams();
  if (userId) qs.set('userId', userId);
  const res = await authFetch(`/api/swap-rent/my-requests?${qs.toString()}`);
  const data = await parseJsonSafe<{ requests: PublicSwapRentRequest[] }>(res);
  return data.requests || [];
}

export async function respondToSwapRentRequest(params: {
  requestId: string;
  ownerId: string;
  decision: 'ACCEPTED' | 'REJECTED';
  note?: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch(`/api/swap-rent/requests/${encodeURIComponent(params.requestId)}/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ownerId: params.ownerId,
      decision: params.decision,
      note: params.note,
    }),
  });
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export async function completeRentPayment(params: {
  requestId: string;
  requesterId: string;
  paymentMethod?: string;
  includeInspection?: boolean;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch(`/api/swap-rent/requests/${encodeURIComponent(params.requestId)}/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requesterId: params.requesterId,
      paymentMethod: params.paymentMethod || 'UPI / Vernunt Checkout',
      includeInspection: params.includeInspection,
      razorpay_order_id: params.razorpay_order_id,
      razorpay_payment_id: params.razorpay_payment_id,
      razorpay_signature: params.razorpay_signature,
    }),
  });
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export interface CreateRentalSubscriptionResponse {
  key_id: string;
  plan_id: string;
  subscription_id: string;
  monthlyRecurringAmount: number;
  upfrontOneTimeCharges: number;
  firstMonthTotal: number;
  totalCycles: number;
  shortUrl?: string;
  customer?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  request: PublicSwapRentRequest;
}

export async function createRentalRazorpaySubscription(params: {
  requestId: string;
  requesterId: string;
  includeInspection?: boolean;
  totalCycles?: number;
}): Promise<CreateRentalSubscriptionResponse> {
  const res = await authFetch(
    `/api/swap-rent/requests/${encodeURIComponent(params.requestId)}/create-subscription`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requesterId: params.requesterId,
        includeInspection: params.includeInspection,
        totalCycles: params.totalCycles ?? 12,
      }),
    }
  );
  return parseJsonSafe<CreateRentalSubscriptionResponse>(res);
}

export async function verifyRentalRazorpaySubscription(params: {
  requestId: string;
  requesterId: string;
  razorpay_subscription_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch(
    `/api/swap-rent/requests/${encodeURIComponent(params.requestId)}/verify-subscription`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requesterId: params.requesterId,
        razorpay_subscription_id: params.razorpay_subscription_id,
        razorpay_payment_id: params.razorpay_payment_id,
        razorpay_signature: params.razorpay_signature,
      }),
    }
  );
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export async function cancelRentalRazorpaySubscription(params: {
  requestId: string;
  requesterId?: string;
  cancelAtCycleEnd?: boolean;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch(
    `/api/swap-rent/requests/${encodeURIComponent(params.requestId)}/cancel-subscription`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requesterId: params.requesterId,
        cancelAtCycleEnd: Boolean(params.cancelAtCycleEnd),
      }),
    }
  );
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

export async function resolveStage2Discrepancy(params: {
  requestId: string;
  requesterId: string;
  choice: 'CANCEL_FULL_REFUND' | 'ACCEPT_ADJUSTMENT';
  note?: string;
}): Promise<{ message: string; request: PublicSwapRentRequest }> {
  const res = await authFetch(
    `/api/swap-rent/requests/${encodeURIComponent(params.requestId)}/resolve-discrepancy`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requesterId: params.requesterId,
        choice: params.choice,
        note: params.note,
      }),
    }
  );
  return parseJsonSafe<{ message: string; request: PublicSwapRentRequest }>(res);
}

// --- ADMIN / INSPECTOR ONLY ENDPOINTS ---

export async function fetchAdminSwapRentOverview(): Promise<{
  settings: SwapRentShippingSettings;
  listings: AdminSwapRentListing[];
  requests: AdminSwapRentRequest[];
  notifications: SwapRentNotificationLog[];
  nonBangaloreVisits?: NonBangaloreVisitRecord[];
  nonBangaloreCityBreakdown?: NonBangaloreCitySummary[];
}> {
  const [res, fsListings] = await Promise.all([
    authFetch('/api/swap-rent/admin/overview'),
    loadSwapRentListingsFromFirestore().catch(() => []),
  ]);
  const overview = await parseJsonSafe<{
    settings: SwapRentShippingSettings;
    listings: AdminSwapRentListing[];
    requests: AdminSwapRentRequest[];
    notifications: SwapRentNotificationLog[];
    nonBangaloreVisits?: NonBangaloreVisitRecord[];
    nonBangaloreCityBreakdown?: NonBangaloreCitySummary[];
  }>(res);
  const mergedListings = mergeSwapRentListingsWithFirestore<AdminSwapRentListing>(
    overview.listings || [],
    fsListings,
    { onlyApproved: false }
  );
  return {
    ...overview,
    listings: mergedListings,
  };
}

export async function adminUpdateSwapRentShippingSettings(params: {
  swapShippingCharge: number;
  rentShippingCharge: number;
}): Promise<{ message: string; settings: SwapRentShippingSettings }> {
  const res = await authFetch('/api/swap-rent/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ message: string; settings: SwapRentShippingSettings }>(res);
}

export async function adminUpdateListingShipping(params: {
  listingId: string;
  swapShippingCharge: number | '';
  rentShippingCharge: number | '';
}): Promise<{ message: string; listing: AdminSwapRentListing }> {
  const res = await authFetch(
    `/api/swap-rent/admin/listings/${encodeURIComponent(params.listingId)}/shipping`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        swapShippingCharge: params.swapShippingCharge,
        rentShippingCharge: params.rentShippingCharge,
      }),
    }
  );
  const result = await parseJsonSafe<{ message: string; listing: AdminSwapRentListing }>(res);
  if (result?.listing?.id) {
    void saveSwapRentListingToFirestore(result.listing);
  }
  return result;
}

export async function adminReviewSwapRentListing(params: {
  listingId: string;
  action: 'APPROVED' | 'INFO_REQUESTED' | 'REJECTED';
  adminNote?: string;
  swapShippingCharge?: number;
  rentShippingCharge?: number;
}): Promise<{ message: string; listing: AdminSwapRentListing }> {
  const res = await authFetch(
    `/api/swap-rent/admin/listings/${encodeURIComponent(params.listingId)}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: params.action,
        adminNote: params.adminNote,
        swapShippingCharge: params.swapShippingCharge,
        rentShippingCharge: params.rentShippingCharge,
      }),
    }
  );
  const result = await parseJsonSafe<{ message: string; listing: AdminSwapRentListing }>(res);
  if (result?.listing?.id) {
    void saveSwapRentListingToFirestore(result.listing);
  }
  return result;
}

export async function adminUpdateSwapRentLogistics(params: {
  requestId: string;
  logisticsStatus: VernuntLogisticsStatus;
  logisticsNote?: string;
}): Promise<{ request: AdminSwapRentRequest }> {
  const res = await authFetch(
    `/api/swap-rent/admin/logistics/${encodeURIComponent(params.requestId)}/status`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        logisticsStatus: params.logisticsStatus,
        logisticsNote: params.logisticsNote,
      }),
    }
  );
  return parseJsonSafe<{ request: AdminSwapRentRequest }>(res);
}

export async function adminSubmitStage2Inspection(params: {
  requestId: string;
  verdict: 'PASS' | 'FAIL';
  inspectorName: string;
  hubOrAgent: 'Vernunt Trust Hub' | 'Doorstep Pickup Agent';
  checklist: Array<{ id: string; passed: boolean; note?: string }>;
  physicalExpiryDate?: string;
  physicalBatchNumber?: string;
  discrepancySummary?: string;
  discrepancyPhotos?: string[];
  suggestedPriceAdjustment?: number;
}): Promise<{ message: string; request: AdminSwapRentRequest }> {
  const res = await authFetch(
    `/api/swap-rent/admin/inspection/${encodeURIComponent(params.requestId)}/submit`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }
  );
  return parseJsonSafe<{ message: string; request: AdminSwapRentRequest }>(res);
}

export async function adminRecordInspectionOverride(params: {
  requestId: string;
  actor: string;
  action: 'FORCE_PASS_VERIFIED' | 'FORCE_CANCEL_REFUND' | 'RELEASE_ESCROW' | 'RESET_TO_PENDING' | 'MANUAL_AUDIT_NOTE';
  reason: string;
}): Promise<{ message: string; request: AdminSwapRentRequest }> {
  const res = await authFetch(
    `/api/swap-rent/admin/inspection/${encodeURIComponent(params.requestId)}/override`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }
  );
  return parseJsonSafe<{ message: string; request: AdminSwapRentRequest }>(res);
}

export async function adminSeedDemoInspectionOrder(params: {
  category: VerificationCategory;
}): Promise<{ message: string; request: AdminSwapRentRequest }> {
  const res = await authFetch('/api/swap-rent/admin/inspection/seed-demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ message: string; request: AdminSwapRentRequest }>(res);
}
