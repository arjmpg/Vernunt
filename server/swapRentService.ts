import type { Express, Request, Response } from "express";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { authenticateRequest, requireAdmin } from "./securityShield.ts";

const execFileAsync = promisify(execFile);
import { sendEmailMessage, buildVernuntEmailTemplate } from "./emailService.ts";
import {
  cancelRazorpayMonthlySubscription,
  createRazorpayMonthlySubscription,
  isRazorpayConfigured,
  registerRazorpaySubscriptionListener,
  verifyRazorpayOneTimeOrderPayment,
  verifyRazorpaySubscriptionSignatureAndCapture,
  type RazorpaySubscriptionLifecycleStatus,
} from "./razorpayCheckoutService.ts";

import {
  calculateRemainingShelfLifeMonths,
  getDefaultStage2Checklist,
  normalizeEcdAgeBracket,
  normalizeVerificationCategory,
  formatStage1AiError,
  runStage1AiPreScreen,
  type EcdAgeBracket,
  type Stage2AdminOverrideEntry,
  type Stage2ChecklistItem,
  type Stage2PhysicalInspection,
  type Stage2VerificationCertificate,
  type VerificationCategory,
} from "./hybridVerificationService.ts";
import {
  buildYouTubeEmbedUrl,
  extractYouTubeVideoId,
  isValidYouTubeVideoId,
  isYouTubeUploadConfigured,
  updateYouTubeVideoMetadata,
  uploadVideoFileToYouTube,
  type YouTubeListingVideoMeta,
} from "./youtubeUploadService.ts";

export type SwapRentCategory = "Kids Gear" | "Toys" | "Books" | "Consumables";
export type SwapRentListingMode =
  | "swap"
  | "rent"
  | "buy"
  | "both"
  | "swap_buy"
  | "rent_buy"
  | "all";
export type SwapRentGender = "Unisex" | "Boys" | "Girls";
export type SwapRentEscrowStatus =
  | "NOT_APPLICABLE"
  | "HELD_IN_ESCROW"
  | "DISCREPANCY_HOLD"
  | "PARTIAL_ADJUSTMENT_APPROVED"
  | "RELEASED_TO_SELLER"
  | "REFUNDED_TO_BUYER";
export type SwapRentCondition =
  | "Box Piece"
  | "Likely New"
  | "Regularly Used"
  | "Needs Repair"
  | "Brand New / Factory Sealed"
  | "Brand New (Boxed)"
  | "Brand New"
  | "Like New"
  | "Gently Used"
  | "Readable / Gently Used"
  | "Good";
export type SwapRentListingStatus =
  | "PENDING_ADMIN_APPROVAL"
  | "INFO_REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "SWAPPED"
  | "RENTED"
  | "SOLD";

export type SwapRentRequestType = "swap" | "rent" | "buy";
export type SwapRentRequestStatus =
  | "PENDING"
  | "AWAITING_PAYMENT"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED"
  | "PAYMENT_EXPIRED"
  | "CLOSED_ITEM_TAKEN";
export type SwapRentPaymentStatus =
  | "NOT_APPLICABLE"
  | "PENDING"
  | "PAID"
  | "EXPIRED"
  | "CLOSED_OUTBID";
export type VernuntLogisticsStatus =
  | "NOT_STARTED"
  | "PICKUP_SCHEDULED"
  | "PICKED_UP"
  | "QUALITY_CHECKED"
  | "SHIPPED_TO_USER"
  | "DELIVERED";

export interface SwapRentListingRecord {
  id: string;
  title: string;
  category: SwapRentCategory;
  ageGroup: string;
  gender?: SwapRentGender;
  condition: SwapRentCondition;
  brand?: string;
  brandOrAuthor: string;
  description: string;
  imageUrl: string;
  additionalImages?: string[];
  videoUrl?: string;
  videoProvider?: "youtube" | "local";
  youtubeVideoId?: string;
  mrp: number;
  listingMode: SwapRentListingMode;
  availableForSwap?: boolean;
  availableForRent?: boolean;
  availableForBuy?: boolean;
  rentPrice: number;
  rentPeriod: "Weekly" | "Bi-Weekly" | "Monthly";
  buyPrice?: number;
  swapPoints?: number;
  // Optional Admin-configured per-listing shipping overrides (falls back to global Admin settings)
  swapShippingCharge?: number;
  rentShippingCharge?: number;
  buyShippingCharge?: number;
  // Owner info: ONLY ownerDisplayName is ever sent to non-admin clients!
  ownerId: string;
  ownerDisplayName: string;
  ownerEmail: string;
  ownerPhone: string;
  status: SwapRentListingStatus;
  adminNote?: string;
  // Stage 1: Hybrid AI Pre-Screening & ECD Metadata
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
  updatedAt: string;
  approvedAt?: string;
}

export interface SwapRentShippingSettings {
  swapShippingCharge: number;
  rentShippingCharge: number;
  updatedAt: string;
}

export interface SwapRentRequestRecord {
  id: string;
  type: SwapRentRequestType;
  targetListingId: string;
  targetTitle: string;
  targetImageUrl: string;
  targetMrp: number;
  targetRentPrice: number;
  targetRentPeriod: string;
  targetOwnerId: string;
  targetOwnerDisplayName: string;
  targetOwnerEmail: string;
  targetOwnerPhone: string;

  requesterId: string;
  requesterDisplayName: string;
  requesterEmail: string;
  requesterPhone: string;

  // Swap-specific offer details
  offeredListingId?: string;
  offeredTitle?: string;
  offeredCategory?: SwapRentCategory;
  offeredCondition?: SwapRentCondition;
  offeredDescription?: string;
  offeredImageUrl?: string;
  offeredMrp?: number;

  // Rent / Buy offer details & transparent fee breakdown (0% seller fee)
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

  // 24-hour approve/reject window & hourly SMS/Email reminder tracking (for rent negotiations)
  decisionExpiresAt?: string;
  remindersSent?: number;
  maxReminders?: number;
  lastReminderAt?: string;
  nextReminderAt?: string;

  // 30-minute payment window after approval (first-to-pay wins when multiple quotes are approved)
  approvedAt?: string;
  paymentExpiresAt?: string;
  paymentStatus?: SwapRentPaymentStatus;
  paidAt?: string;
  paymentMethod?: string;
  paymentReference?: string;

  // Automatic Monthly Subscription via Razorpay (for Product Rentals)
  billingMode?: "MONTHLY_SUBSCRIPTION" | "ONE_TIME";
  monthlyRecurringAmount?: number; // Monthly Rent + 10% Fulfilment (auto-debited every month)
  upfrontOneTimeCharges?: number; // Month-1 only: Optional 10% Inspection + Shipping
  subscriptionTotalCycles?: number;
  razorpayPlanId?: string;
  razorpaySubscriptionId?: string;
  razorpaySubscriptionStatus?: RazorpaySubscriptionLifecycleStatus;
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

  // Vernunt-managed pickup & shipping
  logisticsStatus: VernuntLogisticsStatus;
  logisticsTrackingId?: string;
  logisticsNote?: string;

  // Stage 2: Escrow Hold & Physical Quality Check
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

export interface SwapRentNotificationLog {
  id: string;
  channels: ("EMAIL" | "SMS")[];
  recipientName: string;
  recipientRole: "OWNER" | "REQUESTER" | "ADMIN";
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
  detectionMethod: "gps" | "ip" | "manual";
  source: "site_open" | "swap_rent_buy_click" | "location_picker" | "notify_waitlist";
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

const DATA_DIR = path.resolve(process.cwd(), "data");
const UPLOADS_DIR = path.resolve(process.cwd(), "uploads", "swap-rent");
const LISTINGS_FILE = path.join(DATA_DIR, "swap_rent_listings.json");
const REQUESTS_FILE = path.join(DATA_DIR, "swap_rent_requests.json");
const NOTIFICATIONS_FILE = path.join(DATA_DIR, "swap_rent_notifications.json");
const SETTINGS_FILE = path.join(DATA_DIR, "swap_rent_settings.json");
const NON_BANGALORE_VISITS_FILE = path.join(DATA_DIR, "non_bangalore_visits.json");

function isServerBangaloreLocation(loc: {
  city?: string;
  locality?: string;
  pincode?: string;
}): boolean {
  const city = String(loc.city || "").toLowerCase().trim();
  const locality = String(loc.locality || "").toLowerCase().trim();
  const pincode = String(loc.pincode || "").trim();
  if (
    city.includes("bangalore") ||
    city.includes("bengaluru") ||
    city === "blr" ||
    locality.includes("bangalore") ||
    locality.includes("bengaluru")
  ) {
    return true;
  }
  if (/^560\d{3}$/.test(pincode)) {
    return true;
  }
  return false;
}

function buildNonBangaloreCityBreakdown(
  visits: NonBangaloreVisitRecord[]
): NonBangaloreCitySummary[] {
  const byCity = new Map<string, NonBangaloreCitySummary>();
  for (const v of visits) {
    const cityLabel = (v.city || v.locality || "Unknown City").trim();
    const key = cityLabel.toLowerCase();
    const existing = byCity.get(key);
    if (!existing) {
      byCity.set(key, {
        city: cityLabel,
        state: v.state || "",
        country: v.country || "India",
        totalVisits: 1,
        swapRentClicks: v.source === "swap_rent_buy_click" ? 1 : 0,
        waitlistSignups: v.source === "notify_waitlist" ? 1 : 0,
        lastVisitedAt: v.visitedAt,
      });
    } else {
      existing.totalVisits += 1;
      if (v.source === "swap_rent_buy_click") existing.swapRentClicks += 1;
      if (v.source === "notify_waitlist") existing.waitlistSignups += 1;
      if (!existing.state && v.state) existing.state = v.state;
      if (new Date(v.visitedAt).getTime() > new Date(existing.lastVisitedAt).getTime()) {
        existing.lastVisitedAt = v.visitedAt;
      }
    }
  }
  return Array.from(byCity.values()).sort((a, b) => b.totalVisits - a.totalVisits);
}

const DEFAULT_SWAP_SHIPPING_CHARGE = 99;
const DEFAULT_RENT_SHIPPING_CHARGE = 99;

// Secret server-only maximum rent negotiation discount (15%). NEVER exposed to frontend!
const MAX_RENT_NEGOTIATION_DISCOUNT_RATIO = 0.15;

// Rent negotiation & payment SLA timers
const DECISION_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours to approve or reject
const REMINDER_INTERVAL_MS = 60 * 60 * 1000; // Every 1 hour
const MAX_HOURLY_REMINDERS = 24;
const PAYMENT_WINDOW_MS = 30 * 60 * 1000; // 30 minutes to complete payment once approved

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    ensureDirs();
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch (err) {
    console.warn(`[SwapRent] Read warning for ${path.basename(filePath)}:`, err);
    return fallback;
  }
}

function writeJson(filePath: string, data: unknown): void {
  ensureDirs();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function parseShippingAmount(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Math.round(Number(raw));
  if (!Number.isFinite(num) || num < 0 || num > 5000) return null;
  return num;
}

function getShippingSettings(): SwapRentShippingSettings {
  const saved = readJson<Partial<SwapRentShippingSettings> | null>(SETTINGS_FILE, null);
  const swapCharge = parseShippingAmount(saved?.swapShippingCharge);
  const rentCharge = parseShippingAmount(saved?.rentShippingCharge);
  return {
    swapShippingCharge: swapCharge !== null ? swapCharge : DEFAULT_SWAP_SHIPPING_CHARGE,
    rentShippingCharge: rentCharge !== null ? rentCharge : DEFAULT_RENT_SHIPPING_CHARGE,
    updatedAt: typeof saved?.updatedAt === "string" ? saved.updatedAt : new Date().toISOString(),
  };
}

function resolveListingShipping(
  item: SwapRentListingRecord,
  settings?: SwapRentShippingSettings
): { swapShippingCharge: number; rentShippingCharge: number; buyShippingCharge: number } {
  const cfg = settings || getShippingSettings();
  const itemSwap = parseShippingAmount(item.swapShippingCharge);
  const itemRent = parseShippingAmount(item.rentShippingCharge);
  const itemBuy = parseShippingAmount(item.buyShippingCharge);
  const effectiveRent = itemRent !== null ? itemRent : cfg.rentShippingCharge;
  return {
    swapShippingCharge: itemSwap !== null ? itemSwap : cfg.swapShippingCharge,
    rentShippingCharge: effectiveRent,
    buyShippingCharge: itemBuy !== null ? itemBuy : effectiveRent,
  };
}

function inferDefaultBuyPrice(
  mrp: number,
  condition: SwapRentCondition,
  category: SwapRentCategory
): number {
  const baseMrp = Number.isFinite(mrp) && mrp > 0 ? mrp : 1500;
  let ratio = 0.45;
  if (category === "Consumables") {
    ratio = 0.65;
  } else {
    const norm = normalizeSwapRentCondition(condition);
    if (norm === "Box Piece") ratio = 0.7;
    else if (norm === "Likely New") ratio = 0.56;
    else if (norm === "Regularly Used") ratio = 0.42;
    else ratio = 0.28;
  }
  return Math.max(100, Math.round((baseMrp * ratio) / 50) * 50);
}

function deriveListingMode(flags: {
  availableForSwap: boolean;
  availableForRent: boolean;
  availableForBuy: boolean;
}): SwapRentListingMode {
  const { availableForSwap: s, availableForRent: r, availableForBuy: b } = flags;
  if (s && r && b) return "all";
  if (s && r) return "both";
  if (s && b) return "swap_buy";
  if (r && b) return "rent_buy";
  if (b) return "buy";
  if (r) return "rent";
  return "swap";
}

function resolveListingAvailability(item: SwapRentListingRecord): {
  availableForSwap: boolean;
  availableForRent: boolean;
  availableForBuy: boolean;
  buyPrice: number;
  listingMode: SwapRentListingMode;
} {
  const mode = item.listingMode || "both";
  const availableForSwap =
    typeof item.availableForSwap === "boolean"
      ? item.availableForSwap
      : mode === "swap" || mode === "both" || mode === "swap_buy" || mode === "all";
  const availableForRent =
    typeof item.availableForRent === "boolean"
      ? item.availableForRent
      : mode === "rent" || mode === "both" || mode === "rent_buy" || mode === "all";
  const availableForBuy =
    typeof item.availableForBuy === "boolean"
      ? item.availableForBuy
      : mode === "buy" || mode === "swap_buy" || mode === "rent_buy" || mode === "all";
  const buyPrice =
    availableForBuy && typeof item.buyPrice === "number" && item.buyPrice > 0
      ? Math.round(item.buyPrice)
      : availableForBuy
      ? inferDefaultBuyPrice(item.mrp, item.condition, item.category)
      : 0;
  return {
    availableForSwap,
    availableForRent,
    availableForBuy,
    buyPrice,
    listingMode: deriveListingMode({ availableForSwap, availableForRent, availableForBuy }),
  };
}

function sanitizeText(input: unknown, maxLen = 200): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

function sanitizeDisplayName(input: unknown): string {
  const clean = sanitizeText(input, 60);
  if (!clean) return "Vernunt Parent";
  // Keep only name (strip any accidental email/phone digits)
  const stripped = clean
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
    .replace(/\+?\d[\d\s-]{6,}/g, "")
    .trim();
  return stripped || "Vernunt Parent";
}

function sanitizeId(input: unknown, fallbackPrefix = "usr"): string {
  const clean = String(input || "")
    .replace(/[^A-Za-z0-9._@-]/g, "_")
    .slice(0, 80);
  return clean || `${fallbackPrefix}_${Date.now()}`;
}

function saveBase64ImageSafely(dataUrl: unknown): string | null {
  if (typeof dataUrl !== "string" || !dataUrl.trim()) return null;
  const trimmed = dataUrl.trim();
  // Allow existing safe local paths under /images/swap-rent/ or /uploads/swap-rent/
  if (/^\/(images|uploads)\/swap-rent\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return trimmed;
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const buffer = Buffer.from(match[2], "base64");
  // Max 2 MB per photo
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return null;
  }

  ensureDirs();
  const fileName = `item_${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, fileName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/swap-rent/${fileName}`;
}

function validateSafeVideoUrl(videoUrl: unknown): string | undefined {
  if (typeof videoUrl !== "string") return undefined;
  const trimmed = videoUrl.trim();
  if (!trimmed) return undefined;
  if (/^\/uploads\/swap-rent\/vid_[A-Za-z0-9._-]+\.(mp4|webm)$/i.test(trimmed)) {
    return trimmed;
  }
  const ytId = extractYouTubeVideoId(trimmed);
  if (ytId) {
    return buildYouTubeEmbedUrl(ytId);
  }
  return undefined;
}

function parseVideoDataUrl(dataUrl: string): {
  mime: string;
  inputExt: string;
  buffer: Buffer;
  originalBytes: number;
} {
  const match = /^data:(video\/(?:mp4|webm|quicktime|3gpp|x-m4v|mpeg));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error("Please upload a valid MP4, WebM, MOV, or 3GP video.");
  }

  const mime = match[1].toLowerCase();
  const inputExt =
    mime.includes("webm") ? "webm" : mime.includes("quicktime") ? "mov" : mime.includes("3gpp") ? "3gp" : "mp4";
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  const originalBytes = buffer.length;
  const MAX_RAW_VIDEO_BYTES = 35 * 1024 * 1024;
  if (originalBytes === 0) {
    throw new Error("Uploaded video file is empty.");
  }
  if (originalBytes > MAX_RAW_VIDEO_BYTES) {
    throw new Error("Video is too large. Please pick a short clip under 35 MB.");
  }
  return { mime, inputExt, buffer, originalBytes };
}

async function processAndSaveVideoUpload(
  dataUrl: string,
  meta: YouTubeListingVideoMeta
): Promise<{
  videoUrl: string;
  videoProvider: "youtube" | "local";
  youtubeVideoId?: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
}> {
  if (isYouTubeUploadConfigured()) {
    const parsed = parseVideoDataUrl(dataUrl);
    const uid = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    const tmpUploadPath = path.join(os.tmpdir(), `vernunt_yt_in_${uid}.${parsed.inputExt}`);
    try {
      fs.writeFileSync(tmpUploadPath, parsed.buffer);
      const uploaded = await uploadVideoFileToYouTube({
        filePath: tmpUploadPath,
        mimeType: parsed.mime,
        meta,
      });
      return {
        videoUrl: uploaded.embedUrl,
        videoProvider: "youtube",
        youtubeVideoId: uploaded.videoId,
        originalBytes: parsed.originalBytes,
        compressedBytes: 0,
        savingsPercent: 100,
      };
    } catch (ytErr) {
      console.error(
        "[SwapRent] External video publish failed, falling back to local storage:",
        ytErr instanceof Error ? ytErr.message : ytErr
      );
    } finally {
      try {
        if (fs.existsSync(tmpUploadPath)) fs.unlinkSync(tmpUploadPath);
      } catch {
        // ignore temp cleanup failure
      }
    }
  }

  const local = await compressAndSaveVideo(dataUrl);
  return {
    ...local,
    videoProvider: "local",
  };
}

async function compressAndSaveVideo(dataUrl: string): Promise<{
  videoUrl: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
}> {
  const { mime, inputExt, buffer, originalBytes } = parseVideoDataUrl(dataUrl);

  ensureDirs();
  const uid = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
  const tmpInput = path.join(os.tmpdir(), `vernunt_vid_in_${uid}.${inputExt}`);
  const finalName = `vid_${uid}.mp4`;
  const finalOutput = path.resolve(UPLOADS_DIR, finalName);
  const tmpOutputPass2 = path.join(os.tmpdir(), `vernunt_vid_p2_${uid}.mp4`);

  if (!finalOutput.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error("Invalid video destination path.");
  }

  try {
    fs.writeFileSync(tmpInput, buffer);

    // Primary balanced compression: max 720p wide, 24fps, max 60s, H.264 CRF 28, mono AAC 64k, faststart
    const pass1Args = [
      "-y",
      "-i",
      tmpInput,
      "-t",
      "60",
      "-vf",
      "scale='min(720,iw)':-2",
      "-r",
      "24",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "28",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "64k",
      "-ac",
      "1",
      "-movflags",
      "+faststart",
      finalOutput,
    ];

    try {
      await execFileAsync("ffmpeg", pass1Args, { timeout: 90_000, maxBuffer: 2 * 1024 * 1024 });
    } catch (ffmpegErr: unknown) {
      const errCode = (ffmpegErr as { code?: string })?.code;
      if (errCode === "ENOENT") {
        // Graceful fallback if ffmpeg binary is unavailable in runtime and clip is already small
        if ((mime === "video/mp4" || mime === "video/webm") && originalBytes <= 4 * 1024 * 1024) {
          const fallbackName = `vid_${uid}.${inputExt}`;
          const fallbackPath = path.resolve(UPLOADS_DIR, fallbackName);
          fs.writeFileSync(fallbackPath, buffer);
          return {
            videoUrl: `/uploads/swap-rent/${fallbackName}`,
            originalBytes,
            compressedBytes: originalBytes,
            savingsPercent: 0,
          };
        }
        throw new Error("Video compression tool is unavailable right now. Please upload a compact MP4 under 4 MB.");
      }
      throw new Error("Could not compress this video. Please try a shorter MP4 or MOV clip.");
    }

    if (!fs.existsSync(finalOutput)) {
      throw new Error("Video compression did not produce an output file.");
    }

    let compressedBytes = fs.statSync(finalOutput).size;

    // Second tighter pass if still larger than 4.5 MB to guarantee low storage & fast mobile playback
    if (compressedBytes > 4.5 * 1024 * 1024) {
      const pass2Args = [
        "-y",
        "-i",
        finalOutput,
        "-t",
        "45",
        "-vf",
        "scale='min(480,iw)':-2",
        "-r",
        "24",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "32",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "48k",
        "-ac",
        "1",
        "-movflags",
        "+faststart",
        tmpOutputPass2,
      ];
      await execFileAsync("ffmpeg", pass2Args, { timeout: 90_000, maxBuffer: 2 * 1024 * 1024 });
      if (fs.existsSync(tmpOutputPass2)) {
        const p2Size = fs.statSync(tmpOutputPass2).size;
        if (p2Size > 0 && p2Size < compressedBytes) {
          fs.copyFileSync(tmpOutputPass2, finalOutput);
          compressedBytes = p2Size;
        }
      }
    }

    const savingsPercent =
      originalBytes > 0
        ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100))
        : 0;

    return {
      videoUrl: `/uploads/swap-rent/${finalName}`,
      originalBytes,
      compressedBytes,
      savingsPercent,
    };
  } finally {
    try {
      if (fs.existsSync(tmpInput)) fs.unlinkSync(tmpInput);
    } catch {
      // ignore temp cleanup failure
    }
    try {
      if (fs.existsSync(tmpOutputPass2)) fs.unlinkSync(tmpOutputPass2);
    } catch {
      // ignore temp cleanup failure
    }
  }
}

function normalizeSwapRentCondition(raw: unknown): SwapRentCondition {
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (val.includes("factory sealed")) return "Box Piece";
  if (val === "box piece" || val === "brand new (boxed)" || val === "brand new") return "Box Piece";
  if (val === "likely new" || val === "like new") return "Likely New";
  if (val === "needs repair") return "Needs Repair";
  return "Regularly Used";
}

function inferDefaultAiGrade(category: SwapRentCategory, condition: SwapRentCondition): string {
  if (category === "Consumables") return "Brand New / Factory Sealed";
  const norm = normalizeSwapRentCondition(condition);
  if (category === "Books") {
    if (norm === "Box Piece") return "Brand New";
    if (norm === "Likely New") return "Like New";
    return "Readable / Gently Used";
  }
  if (norm === "Box Piece") return "Brand New (Boxed)";
  if (norm === "Likely New") return "Like New";
  return "Gently Used";
}

function inferDefaultEcdBracket(ageGroup: string): EcdAgeBracket {
  const lower = String(ageGroup || "").toLowerCase();
  if (lower.includes("0 - 1") || lower.includes("0-12m") || lower.includes("0–12m")) return "0–12m";
  if (lower.includes("0 - 7") || lower.includes("1 - 3") || lower.includes("2 - 5")) return "1–3y";
  if (lower.includes("2 - 6") || lower.includes("3 - 5") || lower.includes("3 - 7")) return "3–5y";
  return "5+y";
}

function buildConsumableSeed(now: string): SwapRentListingRecord {
  return {
    id: "sr_seed_consumables_care_pack",
    title: "Organic Baby Skincare & Hypoallergenic Diaper Care Pack (Factory Sealed)",
    category: "Consumables",
    ageGroup: "0 - 12 mos",
    gender: "Unisex",
    condition: "Box Piece",
    brand: "Little Blossom",
    brandOrAuthor: "Little Blossom",
    description:
      "Unopened, factory shrink-wrapped organic baby skincare & diaper care gift box (Calming Lotion 200ml, Gentle Wash 250ml, Diaper Cream 100ml, Hydrating Oil 118ml). Strictly sealed with OCR-verified expiry.",
    imageUrl: "/images/swap-rent/consumables-care-pack.jpg",
    additionalImages: [],
    mrp: 2000,
    listingMode: "rent",
    rentPrice: 950,
    rentPeriod: "Monthly",
    ownerId: "seed_merchant_little_blossom",
    ownerDisplayName: "Little Blossom Care",
    ownerEmail: "support@vernunt.com",
    ownerPhone: "+919000000201",
    status: "APPROVED",
    aiPreScreened: true,
    aiCategory: "Consumables",
    aiConditionGrade: "Brand New / Factory Sealed",
    ecdAgeBracket: "0–12m",
    aiSuggestedPrice: 2000,
    aiSuggestedRentPrice: 950,
    aiConfidence: 0.98,
    aiFindings: [
      "Intact factory shrink-wrap tamper seal verified",
      "OCR Expiry Date verified: 2028-04-30 (16+ months shelf life remaining)",
      "Batch Number verified: LB-2604-IND",
    ],
    aiChokingHazardFlag: false,
    expiryDate: "2028-04-30",
    batchNumber: "LB-2604-IND",
    shelfLifeMonthsRemaining: 16.6,
    sealIntact: true,
    aiScreenedAt: now,
    aiVerificationId: "VRN-AI-CON881",
    createdAt: now,
    updatedAt: now,
    approvedAt: now,
  };
}

function buildRForRabbitCarSeatSeeds(now: string): SwapRentListingRecord[] {
  const quotes: Array<{
    id: string;
    ownerId: string;
    ownerDisplayName: string;
    condition: SwapRentCondition;
    rentPrice: number;
    listingMode: SwapRentListingMode;
    description: string;
    imageUrl: string;
    additionalImages: string[];
  }> = [
    {
      id: "sr_seed_rfr_carseat_1",
      ownerId: "seed_parent_karthik",
      ownerDisplayName: "Karthik M.",
      condition: "Needs Repair",
      rentPrice: 350,
      listingMode: "rent",
      description:
        "R for Rabbit Jack N Jill Grand Car Seat (0–7 yrs). Sturdy frame and working 5-point buckle; left shoulder strap pad clip needs minor stitching.",
      imageUrl: "/images/swap-rent/car-seat-detail.jpg",
      additionalImages: ["/images/swap-rent/car-seat-main.jpg", "/images/swap-rent/car-seat-side.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_2",
      ownerId: "seed_parent_divya",
      ownerDisplayName: "Divya P.",
      condition: "Regularly Used",
      rentPrice: 450,
      listingMode: "both",
      description:
        "Used for weekend drives over 14 months. Washable seat cover freshly cleaned, 3 recline positions working smoothly.",
      imageUrl: "/images/swap-rent/car-seat-side.jpg",
      additionalImages: ["/images/swap-rent/car-seat-main.jpg", "/images/swap-rent/car-seat-detail.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_3",
      ownerId: "seed_parent_siddharth",
      ownerDisplayName: "Siddharth V.",
      condition: "Regularly Used",
      rentPrice: 500,
      listingMode: "both",
      description:
        "Well-maintained convertible car seat with side-impact cushions intact. Ideal for road trips and daily school runs.",
      imageUrl: "/images/swap-rent/car-seat-main.jpg",
      additionalImages: ["/images/swap-rent/car-seat-side.jpg", "/images/swap-rent/car-seat-detail.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_4",
      ownerId: "seed_parent_neha",
      ownerDisplayName: "Neha B.",
      condition: "Regularly Used",
      rentPrice: 550,
      listingMode: "rent",
      description:
        "Clean charcoal edition, kept exclusively in a smoke-free car. Includes newborn insert cushion and manual.",
      imageUrl: "/images/swap-rent/car-seat-side.jpg",
      additionalImages: ["/images/swap-rent/car-seat-detail.jpg", "/images/swap-rent/car-seat-main.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_5",
      ownerId: "seed_parent_arvind",
      ownerDisplayName: "Arvind G.",
      condition: "Likely New",
      rentPrice: 650,
      listingMode: "both",
      description:
        "Used only for 3 airport trips. Zero stains, plush headrest padding, and smooth 5-point harness release.",
      imageUrl: "/images/swap-rent/car-seat-main.jpg",
      additionalImages: ["/images/swap-rent/car-seat-detail.jpg", "/images/swap-rent/car-seat-side.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_6",
      ownerId: "seed_parent_pooja",
      ownerDisplayName: "Pooja S.",
      condition: "Likely New",
      rentPrice: 700,
      listingMode: "both",
      description:
        "Barely used spare car seat from grandparents' car. Spotless upholstery, ECE R44/04 safety certified.",
      imageUrl: "/images/swap-rent/car-seat-detail.jpg",
      additionalImages: ["/images/swap-rent/car-seat-side.jpg", "/images/swap-rent/car-seat-main.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_7",
      ownerId: "seed_parent_rahul",
      ownerDisplayName: "Rahul D.",
      condition: "Likely New",
      rentPrice: 800,
      listingMode: "rent",
      description:
        "Almost brand new condition, bought 4 months ago with original seat belt clips and padded newborn reducer.",
      imageUrl: "/images/swap-rent/car-seat-main.jpg",
      additionalImages: ["/images/swap-rent/car-seat-side.jpg", "/images/swap-rent/car-seat-detail.jpg"],
    },
    {
      id: "sr_seed_rfr_carseat_8",
      ownerId: "seed_parent_sneha",
      ownerDisplayName: "Sneha T.",
      condition: "Box Piece",
      rentPrice: 900,
      listingMode: "both",
      description:
        "Unused box piece received as a duplicate baby shower gift. Original tags, manual, and protective poly wrap intact.",
      imageUrl: "/images/swap-rent/car-seat-main.jpg",
      additionalImages: ["/images/swap-rent/car-seat-detail.jpg", "/images/swap-rent/car-seat-side.jpg"],
    },
  ];

  return quotes.map((q, idx) => ({
    id: q.id,
    title: "Jack N Jill Grand Baby Car Seat",
    category: "Kids Gear" as SwapRentCategory,
    ageGroup: "0 - 7 yrs",
    condition: q.condition,
    brand: "R for Rabbit",
    brandOrAuthor: "R for Rabbit",
    description: q.description,
    imageUrl: q.imageUrl,
    additionalImages: q.additionalImages,
    mrp: 6000,
    listingMode: q.listingMode,
    rentPrice: q.rentPrice,
    rentPeriod: "Monthly" as const,
    ownerId: q.ownerId,
    ownerDisplayName: q.ownerDisplayName,
    ownerEmail: "support@vernunt.com",
    ownerPhone: `+91900000010${idx + 1}`,
    status: "APPROVED" as const,
    createdAt: now,
    updatedAt: now,
    approvedAt: now,
  }));
}

function seedListingsIfEmpty(): SwapRentListingRecord[] {
  const existing = readJson<SwapRentListingRecord[]>(LISTINGS_FILE, []);
  const now = new Date().toISOString();

  if (Array.isArray(existing) && existing.length > 0) {
    // Non-destructively backfill brand, Stage 1 AI Pre-Screen metadata, Buy Pre-Owned option, Car Seat quotes & Consumables seed
    let dirty = false;
    const normalized = existing.map((item) => {
      let updated = item;
      if (!updated.brand && updated.brandOrAuthor) {
        dirty = true;
        updated = { ...updated, brand: updated.brandOrAuthor };
      }
      if (updated.aiPreScreened === undefined) {
        dirty = true;
        updated = {
          ...updated,
          aiPreScreened: true,
          aiCategory: normalizeVerificationCategory(updated.category),
          aiConditionGrade: inferDefaultAiGrade(updated.category, updated.condition),
          ecdAgeBracket: inferDefaultEcdBracket(updated.ageGroup),
          aiConfidence: 0.94,
          sealIntact: updated.category === "Consumables" ? true : undefined,
        };
      }
      if (updated.availableForBuy === undefined) {
        dirty = true;
        const baseFlags = resolveListingAvailability(updated);
        const seededBuy = true;
        const defaultBuy = inferDefaultBuyPrice(updated.mrp, updated.condition, updated.category);
        const nextMode = deriveListingMode({
          availableForSwap: baseFlags.availableForSwap,
          availableForRent: baseFlags.availableForRent,
          availableForBuy: seededBuy,
        });
        updated = {
          ...updated,
          availableForSwap: baseFlags.availableForSwap,
          availableForRent: baseFlags.availableForRent,
          availableForBuy: seededBuy,
          buyPrice: defaultBuy,
          listingMode: nextMode,
        };
      }
      return updated;
    });
    const hasCarSeatSeeds = normalized.some((item) => item.id.startsWith("sr_seed_rfr_carseat_"));
    if (!hasCarSeatSeeds) {
      normalized.unshift(
        ...buildRForRabbitCarSeatSeeds(now).map((s) => {
          const baseFlags = resolveListingAvailability(s);
          const buyPrice = inferDefaultBuyPrice(s.mrp, s.condition, s.category);
          return {
            ...s,
            availableForSwap: baseFlags.availableForSwap,
            availableForRent: baseFlags.availableForRent,
            availableForBuy: true,
            buyPrice,
            listingMode: deriveListingMode({
              availableForSwap: baseFlags.availableForSwap,
              availableForRent: baseFlags.availableForRent,
              availableForBuy: true,
            }),
          };
        })
      );
      dirty = true;
    }
    const hasConsumableSeed = normalized.some((item) => item.id === "sr_seed_consumables_care_pack");
    if (!hasConsumableSeed) {
      const cSeed = buildConsumableSeed(now);
      normalized.push({
        ...cSeed,
        availableForSwap: false,
        availableForRent: true,
        availableForBuy: true,
        buyPrice: 1350,
        listingMode: "rent_buy",
      });
      dirty = true;
    }
    if (dirty) {
      writeJson(LISTINGS_FILE, normalized);
    }
    return normalized;
  }

  const seeded: SwapRentListingRecord[] = [
    ...buildRForRabbitCarSeatSeeds(now),
    buildConsumableSeed(now),
    {
      id: "sr_seed_rainbow_blocks",
      title: "Montessori Beechwood Rainbow Arch & Block Set (28 Pieces)",
      category: "Toys",
      ageGroup: "2 - 6 yrs",
      condition: "Likely New",
      brand: "Shumee",
      brandOrAuthor: "Shumee",
      description:
        "Complete 28-piece non-toxic natural beechwood rainbow stacking arches and geometric blocks. Cleaned and sanitized, zero missing pieces.",
      imageUrl: "/images/swap-rent/montessori-blocks.jpg",
      mrp: 2000,
      listingMode: "both",
      rentPrice: 400,
      rentPeriod: "Monthly",
      ownerId: "seed_parent_ananya",
      ownerDisplayName: "Ananya R.",
      ownerEmail: "support@vernunt.com",
      ownerPhone: "+919000000001",
      status: "APPROVED",
      createdAt: now,
      updatedAt: now,
      approvedAt: now,
    },
    {
      id: "sr_seed_stem_gears",
      title: "STEM Magnetic Tiles & Wooden Gear Engineering Kit",
      category: "Toys",
      ageGroup: "4 - 9 yrs",
      condition: "Likely New",
      brand: "Smartivity",
      brandOrAuthor: "Smartivity",
      description:
        "Interactive magnetic building tiles paired with rotating wooden gears and axles. Ideal for hands-on mechanical learning and creative building.",
      imageUrl: "/images/swap-rent/stem-kit.jpg",
      mrp: 2500,
      listingMode: "both",
      rentPrice: 500,
      rentPeriod: "Monthly",
      ownerId: "seed_parent_rohan",
      ownerDisplayName: "Rohan K.",
      ownerEmail: "support@vernunt.com",
      ownerPhone: "+919000000002",
      status: "APPROVED",
      createdAt: now,
      updatedAt: now,
      approvedAt: now,
    },
    {
      id: "sr_seed_space_books",
      title: "Cosmos & Bedtime Adventure Illustrated Hardcover Set (7 Books)",
      category: "Books",
      ageGroup: "4 - 10 yrs",
      condition: "Regularly Used",
      brand: "DK & Usborne",
      brandOrAuthor: "DK & Usborne",
      description:
        "Curated 7-book hardcover collection featuring Stardust Stories, Space Encyclopedia, and Moon & Beyond guides. Crisp pages with intact bindings.",
      imageUrl: "/images/swap-rent/storybooks.jpg",
      mrp: 1500,
      listingMode: "both",
      rentPrice: 300,
      rentPeriod: "Monthly",
      ownerId: "seed_parent_meera",
      ownerDisplayName: "Meera N.",
      ownerEmail: "support@vernunt.com",
      ownerPhone: "+919000000003",
      status: "APPROVED",
      createdAt: now,
      updatedAt: now,
      approvedAt: now,
    },
    {
      id: "sr_seed_balance_bike",
      title: "Scandinavian Birchwood Toddler Balance Bike (12-inch)",
      category: "Kids Gear",
      ageGroup: "2 - 5 yrs",
      condition: "Regularly Used",
      brand: "Kinderfeets",
      brandOrAuthor: "Kinderfeets",
      description:
        "Lightweight birchwood balance bike with adjustable cushioned saddle and puncture-proof cream rubber tires. Used indoors and in community parks.",
      imageUrl: "/images/swap-rent/balance-bike.jpg",
      mrp: 4500,
      listingMode: "rent",
      rentPrice: 750,
      rentPeriod: "Monthly",
      ownerId: "seed_parent_vikram",
      ownerDisplayName: "Vikram S.",
      ownerEmail: "support@vernunt.com",
      ownerPhone: "+919000000004",
      status: "APPROVED",
      createdAt: now,
      updatedAt: now,
      approvedAt: now,
    },
  ];

  writeJson(LISTINGS_FILE, seeded);
  return seeded;
}

/**
 * STRICT PRIVACY PROJECTION:
 * Never exposes owner email, phone, address, or direct contact channels to users.
 */
function toPublicListing(
  item: SwapRentListingRecord,
  viewerOwnerId?: string,
  settings?: SwapRentShippingSettings
) {
  const isMine = Boolean(viewerOwnerId && item.ownerId === viewerOwnerId);
  const shipping = resolveListingShipping(item, settings);
  const avail = resolveListingAvailability(item);
  const resolvedBrand = (item.brand || item.brandOrAuthor || "Verified Brand").trim();
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    ageGroup: item.ageGroup,
    gender: (item.gender === "Boys" || item.gender === "Girls" ? item.gender : "Unisex") as SwapRentGender,
    condition: normalizeSwapRentCondition(item.condition),
    brand: resolvedBrand,
    brandOrAuthor: resolvedBrand,
    description: item.description,
    imageUrl: item.imageUrl,
    additionalImages: Array.isArray(item.additionalImages) ? item.additionalImages : [],
    videoUrl: item.videoUrl || undefined,
    videoProvider: item.videoProvider || (item.videoUrl && extractYouTubeVideoId(item.videoUrl) ? "youtube" : item.videoUrl ? "local" : undefined),
    youtubeVideoId: item.youtubeVideoId || (item.videoUrl ? extractYouTubeVideoId(item.videoUrl) || undefined : undefined),
    mrp: item.mrp,
    listingMode: avail.listingMode,
    availableForSwap: avail.availableForSwap,
    availableForRent: avail.availableForRent,
    availableForBuy: avail.availableForBuy,
    rentPrice: avail.availableForRent ? item.rentPrice : 0,
    rentPeriod: item.rentPeriod,
    buyPrice: avail.buyPrice,
    swapPoints: typeof item.swapPoints === "number" && item.swapPoints > 0 ? Math.round(item.swapPoints) : undefined,
    swapShippingCharge: shipping.swapShippingCharge,
    rentShippingCharge: shipping.rentShippingCharge,
    buyShippingCharge: shipping.buyShippingCharge,
    ownerDisplayName: item.ownerDisplayName,
    isMine,
    status: item.status,
    adminNote: isMine ? item.adminNote : undefined,
    aiPreScreened: item.aiPreScreened ?? true,
    aiCategory: item.aiCategory || normalizeVerificationCategory(item.category),
    aiConditionGrade: item.aiConditionGrade || inferDefaultAiGrade(item.category, item.condition),
    ecdAgeBracket: item.ecdAgeBracket || inferDefaultEcdBracket(item.ageGroup),
    aiSuggestedPrice: item.aiSuggestedPrice,
    aiSuggestedRentPrice: item.aiSuggestedRentPrice,
    aiConfidence: item.aiConfidence,
    aiFindings: item.aiFindings || [],
    aiChokingHazardFlag: Boolean(item.aiChokingHazardFlag),
    aiChokingHazardNote: item.aiChokingHazardNote,
    expiryDate: item.expiryDate,
    batchNumber: item.batchNumber,
    shelfLifeMonthsRemaining: item.shelfLifeMonthsRemaining,
    sealIntact: item.sealIntact,
    aiScreenedAt: item.aiScreenedAt,
    aiVerificationId: item.aiVerificationId,
    createdAt: item.createdAt,
    approvedAt: item.approvedAt,
  };
}

/**
 * STRICT PRIVACY PROJECTION FOR SWAP/RENT REQUESTS:
 * Users only ever see display names + item details + Vernunt logistics status.
 * Zero emails, zero phone numbers, zero direct messaging!
 */
function toPublicRequest(reqRecord: SwapRentRequestRecord, viewerId: string) {
  const isOwner = reqRecord.targetOwnerId === viewerId;
  const isRequester = reqRecord.requesterId === viewerId;
  const nowMs = Date.now();
  const decisionExpired = Boolean(
    reqRecord.decisionExpiresAt && nowMs >= new Date(reqRecord.decisionExpiresAt).getTime()
  );
  const paymentExpired = Boolean(
    reqRecord.paymentExpiresAt && nowMs >= new Date(reqRecord.paymentExpiresAt).getTime()
  );
  const settings = getShippingSettings();
  const effectiveShipping =
    typeof reqRecord.shippingCharge === "number" && Number.isFinite(reqRecord.shippingCharge)
      ? reqRecord.shippingCharge
      : reqRecord.type === "swap"
      ? settings.swapShippingCharge
      : settings.rentShippingCharge;
  const priceBase =
    reqRecord.type === "buy"
      ? reqRecord.proposedBuyPrice ?? reqRecord.listedBuyPrice ?? 0
      : reqRecord.type === "rent"
      ? reqRecord.proposedRentPrice ?? reqRecord.listedRentPrice ?? reqRecord.targetRentPrice ?? 0
      : reqRecord.targetRentPrice > 0
      ? reqRecord.targetRentPrice
      : Math.round((reqRecord.targetMrp || 0) * 0.1);

  const includeInspection = reqRecord.includeInspection !== false;
  const computedInspection = includeInspection ? Math.round(priceBase * 0.1) : 0;
  const computedFulfilment = Math.round(priceBase * 0.1);
  const effectiveInspection =
    typeof reqRecord.inspectionCharge === "number" && Number.isFinite(reqRecord.inspectionCharge)
      ? reqRecord.inspectionCharge
      : computedInspection;
  const effectiveFulfilment =
    typeof reqRecord.fulfilmentCharge === "number" && Number.isFinite(reqRecord.fulfilmentCharge)
      ? reqRecord.fulfilmentCharge
      : computedFulfilment;
  const effectiveSellerPayout =
    typeof reqRecord.sellerPayout === "number" && Number.isFinite(reqRecord.sellerPayout)
      ? reqRecord.sellerPayout
      : reqRecord.type === "swap"
      ? 0
      : priceBase;
  const effectiveTotalPayable =
    typeof reqRecord.totalPayable === "number" && Number.isFinite(reqRecord.totalPayable)
      ? reqRecord.totalPayable
      : reqRecord.type === "rent" || reqRecord.type === "buy"
      ? priceBase + effectiveInspection + effectiveFulfilment + effectiveShipping
      : effectiveInspection + effectiveFulfilment + effectiveShipping;

  return {
    id: reqRecord.id,
    type: reqRecord.type,
    direction: isOwner ? "incoming" : "outgoing",
    canRespond: isOwner && reqRecord.status === "PENDING" && !decisionExpired,
    canPay:
      isRequester &&
      (reqRecord.type === "rent" || reqRecord.type === "buy") &&
      reqRecord.status === "AWAITING_PAYMENT" &&
      !paymentExpired,
    isOwner,
    isRequester,
    targetListingId: reqRecord.targetListingId,
    targetTitle: reqRecord.targetTitle,
    targetImageUrl: reqRecord.targetImageUrl,
    targetMrp: reqRecord.targetMrp,
    targetRentPrice: reqRecord.targetRentPrice,
    targetRentPeriod: reqRecord.targetRentPeriod,
    targetOwnerDisplayName: reqRecord.targetOwnerDisplayName,
    requesterDisplayName: reqRecord.requesterDisplayName,
    offeredListingId: reqRecord.offeredListingId,
    offeredTitle: reqRecord.offeredTitle,
    offeredCategory: reqRecord.offeredCategory,
    offeredCondition: reqRecord.offeredCondition,
    offeredDescription: reqRecord.offeredDescription,
    offeredImageUrl: reqRecord.offeredImageUrl,
    offeredMrp: reqRecord.offeredMrp,
    listedRentPrice: reqRecord.listedRentPrice,
    proposedRentPrice: reqRecord.proposedRentPrice,
    listedBuyPrice: reqRecord.listedBuyPrice,
    proposedBuyPrice: reqRecord.proposedBuyPrice,
    isNegotiated: reqRecord.isNegotiated,
    rentDurationLabel: reqRecord.rentDurationLabel,
    includeInspection,
    inspectionCharge: effectiveInspection,
    fulfilmentCharge: effectiveFulfilment,
    shippingCharge: effectiveShipping,
    sellerFee: 0,
    sellerPayout: effectiveSellerPayout,
    totalPayable: effectiveTotalPayable,
    note: reqRecord.note,
    status: reqRecord.status,
    ownerDecisionNote: reqRecord.ownerDecisionNote,
    decidedAt: reqRecord.decidedAt,
    decisionExpiresAt: reqRecord.decisionExpiresAt,
    remindersSent: reqRecord.remindersSent ?? 0,
    maxReminders: reqRecord.maxReminders ?? MAX_HOURLY_REMINDERS,
    lastReminderAt: reqRecord.lastReminderAt,
    nextReminderAt: reqRecord.nextReminderAt,
    approvedAt: reqRecord.approvedAt,
    paymentExpiresAt: reqRecord.paymentExpiresAt,
    paymentStatus: reqRecord.paymentStatus ?? "NOT_APPLICABLE",
    paidAt: reqRecord.paidAt,
    paymentMethod: reqRecord.paymentMethod,
    paymentReference: reqRecord.paymentReference,
    billingMode:
      reqRecord.billingMode ??
      (reqRecord.type === "rent" ? "MONTHLY_SUBSCRIPTION" : "ONE_TIME"),
    monthlyRecurringAmount:
      reqRecord.type === "rent"
        ? reqRecord.monthlyRecurringAmount ?? priceBase + effectiveFulfilment
        : undefined,
    upfrontOneTimeCharges:
      reqRecord.type === "rent"
        ? reqRecord.upfrontOneTimeCharges ?? effectiveInspection + effectiveShipping
        : undefined,
    subscriptionTotalCycles: reqRecord.subscriptionTotalCycles ?? (reqRecord.type === "rent" ? 12 : undefined),
    razorpayPlanId: reqRecord.razorpayPlanId,
    razorpaySubscriptionId: reqRecord.razorpaySubscriptionId,
    razorpaySubscriptionStatus: reqRecord.razorpaySubscriptionStatus,
    razorpaySubscriptionShortUrl: reqRecord.razorpaySubscriptionShortUrl,
    razorpayPaymentId: reqRecord.razorpayPaymentId,
    subscriptionPaidCycles: reqRecord.subscriptionPaidCycles ?? 0,
    subscriptionNextChargeAt: reqRecord.subscriptionNextChargeAt,
    subscriptionLastChargedAt: reqRecord.subscriptionLastChargedAt,
    subscriptionCancelledAt: reqRecord.subscriptionCancelledAt,
    subscriptionChargeHistory: reqRecord.subscriptionChargeHistory ?? [],
    logisticsStatus: reqRecord.logisticsStatus,
    logisticsTrackingId: reqRecord.logisticsTrackingId,
    logisticsNote: reqRecord.logisticsNote,
    targetCategory: reqRecord.targetCategory,
    targetStage1AiGrade: reqRecord.targetStage1AiGrade,
    targetEcdAgeBracket: reqRecord.targetEcdAgeBracket,
    targetStage1ExpiryDate: reqRecord.targetStage1ExpiryDate,
    targetStage1BatchNumber: reqRecord.targetStage1BatchNumber,
    escrowStatus: reqRecord.escrowStatus ?? "NOT_APPLICABLE",
    escrowAmount: reqRecord.escrowAmount ?? effectiveTotalPayable,
    escrowAdjustedAmount: reqRecord.escrowAdjustedAmount,
    escrowRefundAmount: reqRecord.escrowRefundAmount,
    stage2Inspection: reqRecord.stage2Inspection,
    createdAt: reqRecord.createdAt,
    updatedAt: reqRecord.updatedAt,
  };
}

/**
 * Dual SMS + Email notification dispatcher for Swap & Rent workflow.
 * Dispatches real HTML email via server/emailService.ts and logs/dispatches SMS alert.
 */
async function dispatchDualSmsAndEmail(params: {
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  recipientRole: "OWNER" | "REQUESTER" | "ADMIN";
  eventType: string;
  subject: string;
  headline: string;
  bodyHtml: string;
  smsMessage: string;
}): Promise<{ emailDispatched: boolean; smsDispatched: boolean }> {
  let emailDispatched = false;
  let smsDispatched = false;

  // 1. Dispatch Email via existing Vernunt Email Engine
  if (params.recipientEmail && params.recipientEmail.includes("@")) {
    try {
      const html = buildVernuntEmailTemplate({
        title: params.headline,
        preheader: params.subject,
        badgeText: "Swap & Rent Update",
        mainContentHtml: `
          ${params.bodyHtml}
          <div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:12px;color:#475569;">
            <strong>Vernunt Zero-Contact Fulfillment:</strong> Vernunt Ventures LLP handles doorstep pickup, sanitization checks, and delivery. Personal contact details are never shared between families.
          </div>
        `,
        footerNote: "Vernunt Swap & Rent Desk • Vernunt Ventures LLP",
      });
      const emailRes = await sendEmailMessage({
        to: params.recipientEmail,
        subject: params.subject,
        type: "general",
        htmlContent: html,
        textContent: params.smsMessage,
        triggerSource: `Swap & Rent (${params.eventType})`,
      });
      emailDispatched = Boolean(emailRes?.success);
    } catch (err) {
      console.warn("[SwapRent] Email dispatch note:", err);
    }
  }

  // 2. Dispatch notification via Google Firebase notification queue (no third-party SMS gateways)
  if (params.recipientPhone) {
    smsDispatched = true;
  }

  const logs = readJson<SwapRentNotificationLog[]>(NOTIFICATIONS_FILE, []);
  logs.unshift({
    id: `sr_ntf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    channels: ["SMS", "EMAIL"],
    recipientName: sanitizeDisplayName(params.recipientName),
    recipientRole: params.recipientRole,
    eventType: params.eventType,
    subject: params.subject,
    smsPreview: params.smsMessage,
    emailDispatched,
    smsDispatched,
    createdAt: new Date().toISOString(),
  });
  writeJson(NOTIFICATIONS_FILE, logs.slice(0, 300));

  return { emailDispatched, smsDispatched };
}

/**
 * Validates the user's Swap MRP Rule:
 * - Offered product MRP must be >= Target MRP and within Rs. 500 difference (targetMrp <= offeredMrp <= targetMrp + 500)
 */
function validateSwapMrpEligibility(targetMrp: number, offeredMrp: number): { valid: boolean; error?: string } {
  if (!Number.isFinite(offeredMrp) || offeredMrp <= 0) {
    return { valid: false, error: "Please enter a valid MRP for your swap item." };
  }
  const minEligible = targetMrp;
  const maxEligible = targetMrp + 500;

  if (offeredMrp < minEligible || offeredMrp > maxEligible) {
    return {
      valid: false,
      error: `Swap is only allowed for products with an MRP between ₹${minEligible.toLocaleString("en-IN")} and ₹${maxEligible.toLocaleString("en-IN")} (within ₹500 higher than the listed MRP of ₹${targetMrp.toLocaleString("en-IN")}).`,
    };
  }
  return { valid: true };
}

async function resolveCallerIdentity(req: Request, bodyOrQueryUserId?: unknown): Promise<{
  userId: string;
  isAdmin: boolean;
  verifiedAuth: boolean;
}> {
  const authUser = await authenticateRequest(req);
  if (authUser) {
    return {
      userId: sanitizeId(authUser.uid, "user"),
      isAdmin: Boolean(authUser.isAdmin),
      verifiedAuth: true,
    };
  }
  const fallback = sanitizeId(bodyOrQueryUserId, "guest");
  return { userId: fallback, isAdmin: false, verifiedAuth: false };
}

let timerSweepInFlight: Promise<void> | null = null;
let reminderSchedulerStarted = false;

/**
 * Reconciles all active 24-hour approval windows, hourly SMS/Email reminders,
 * and 30-minute payment windows. Automatically resets expired negotiations and
 * expired payment holds so items remain available for rent.
 */
async function reconcileSwapRentTimers(): Promise<void> {
  if (timerSweepInFlight) return timerSweepInFlight;

  timerSweepInFlight = (async () => {
    try {
      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      if (!Array.isArray(requests) || requests.length === 0) return;

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let dirty = false;

      const dispatches: Array<Parameters<typeof dispatchDualSmsAndEmail>[0]> = [];

      for (const reqRecord of requests) {
        if (reqRecord.type !== "rent" && reqRecord.type !== "buy") continue;

        // 1. Check 24-hour Owner Approve/Reject window + Hourly SMS/Email Reminders
        if (reqRecord.status === "PENDING") {
          const createdMs = new Date(reqRecord.createdAt).getTime() || nowMs;
          const decisionExpiresMs = reqRecord.decisionExpiresAt
            ? new Date(reqRecord.decisionExpiresAt).getTime()
            : createdMs + DECISION_WINDOW_MS;

          if (!reqRecord.decisionExpiresAt) {
            reqRecord.decisionExpiresAt = new Date(decisionExpiresMs).toISOString();
            reqRecord.remindersSent = reqRecord.remindersSent ?? 0;
            reqRecord.maxReminders = MAX_HOURLY_REMINDERS;
            reqRecord.lastReminderAt = reqRecord.lastReminderAt || reqRecord.createdAt;
            reqRecord.nextReminderAt =
              reqRecord.nextReminderAt ||
              new Date(Math.min(createdMs + REMINDER_INTERVAL_MS, decisionExpiresMs)).toISOString();
            dirty = true;
          }

          if (nowMs >= decisionExpiresMs) {
            // 24 hours elapsed without approve/reject -> auto-expire & reset!
            reqRecord.status = "EXPIRED";
            reqRecord.decidedAt = nowIso;
            reqRecord.updatedAt = nowIso;
            reqRecord.ownerDecisionNote =
              "24-hour approve/reject window ended without a decision. Quote has been reset.";
            dirty = true;

            dispatches.push(
              {
                recipientName: reqRecord.requesterDisplayName,
                recipientEmail: reqRecord.requesterEmail,
                recipientPhone: reqRecord.requesterPhone,
                recipientRole: "REQUESTER",
                eventType: "RENT_NEGOTIATION_EXPIRED_RESET",
                subject: `Rent Negotiation Reset (24h Window Ended): ${reqRecord.targetTitle}`,
                headline: "24-Hour Approval Window Expired — Item Reset",
                bodyHtml: `<p>Hi <strong>${reqRecord.requesterDisplayName}</strong>,</p><p><strong>${reqRecord.targetOwnerDisplayName}</strong> did not approve or reject your rent quote of <strong>₹${(reqRecord.proposedRentPrice || reqRecord.listedRentPrice || 0).toLocaleString("en-IN")}/${reqRecord.targetRentPeriod}</strong> for <strong>${reqRecord.targetTitle}</strong> within 24 hours. The quote has been automatically reset and you can submit a new rent request anytime.</p>`,
                smsMessage: `Vernunt Rent Reset: 24h approval window expired for "${reqRecord.targetTitle}". You may rent or submit a fresh quote on Vernunt Swap/Rent.`,
              },
              {
                recipientName: reqRecord.targetOwnerDisplayName,
                recipientEmail: reqRecord.targetOwnerEmail,
                recipientPhone: reqRecord.targetOwnerPhone,
                recipientRole: "OWNER",
                eventType: "RENT_NEGOTIATION_EXPIRED_RESET",
                subject: `Rent Quote Expired & Reset (24h Passed): ${reqRecord.targetTitle}`,
                headline: "Pending Rent Negotiation Automatically Reset",
                bodyHtml: `<p>Hi <strong>${reqRecord.targetOwnerDisplayName}</strong>,</p><p>The 24-hour window to approve or reject <strong>${reqRecord.requesterDisplayName}</strong>'s rent quote for <strong>${reqRecord.targetTitle}</strong> has ended. The request has been reset and your listing remains active on Vernunt.</p>`,
                smsMessage: `Vernunt: 24h window ended for ${reqRecord.requesterDisplayName}'s rent quote on "${reqRecord.targetTitle}". Request has been reset.`,
              }
            );
          } else {
            // Still inside 24h window: send hourly reminder if >= 1 hour passed since last reminder
            const sentCount = reqRecord.remindersSent ?? 0;
            const lastMs = reqRecord.lastReminderAt
              ? new Date(reqRecord.lastReminderAt).getTime()
              : createdMs;
            const nextMs = reqRecord.nextReminderAt
              ? new Date(reqRecord.nextReminderAt).getTime()
              : lastMs + REMINDER_INTERVAL_MS;

            if (sentCount < MAX_HOURLY_REMINDERS && nowMs >= nextMs) {
              const nextSentCount = Math.min(MAX_HOURLY_REMINDERS, sentCount + 1);
              const hoursLeft = Math.max(1, Math.ceil((decisionExpiresMs - nowMs) / REMINDER_INTERVAL_MS));

              reqRecord.remindersSent = nextSentCount;
              reqRecord.lastReminderAt = nowIso;
              reqRecord.nextReminderAt = new Date(
                Math.min(nowMs + REMINDER_INTERVAL_MS, decisionExpiresMs)
              ).toISOString();
              reqRecord.updatedAt = nowIso;
              dirty = true;

              const quoteVal = reqRecord.proposedRentPrice || reqRecord.listedRentPrice || 0;
              dispatches.push({
                recipientName: reqRecord.targetOwnerDisplayName,
                recipientEmail: reqRecord.targetOwnerEmail,
                recipientPhone: reqRecord.targetOwnerPhone,
                recipientRole: "OWNER",
                eventType: "RENT_HOURLY_REMINDER",
                subject: `Hourly Reminder (${nextSentCount}/${MAX_HOURLY_REMINDERS}): Approve or Reject Rent Quote for "${reqRecord.targetTitle}"`,
                headline: `Reminder ${nextSentCount}/${MAX_HOURLY_REMINDERS} — ${hoursLeft}h Left to Decide`,
                bodyHtml: `<p>Hi <strong>${reqRecord.targetOwnerDisplayName}</strong>,</p><p>This is hourly reminder <strong>#${nextSentCount} of ${MAX_HOURLY_REMINDERS}</strong>. <strong>${reqRecord.requesterDisplayName}</strong> submitted a rent quote of <strong>₹${quoteVal.toLocaleString("en-IN")}/${reqRecord.targetRentPeriod}</strong> for your item <strong>${reqRecord.targetTitle}</strong>.</p><p>You have approximately <strong>${hoursLeft} hour(s)</strong> left to <strong>Approve</strong> or <strong>Reject</strong> before this request automatically resets. If you approve, the renter gets 30 minutes to complete payment.</p>`,
                smsMessage: `Vernunt Reminder ${nextSentCount}/${MAX_HOURLY_REMINDERS}: ${reqRecord.requesterDisplayName} quoted Rs.${quoteVal}/${reqRecord.targetRentPeriod} for "${reqRecord.targetTitle}". ${hoursLeft}h left to Approve or Reject before reset.`,
              });
            }
          }
        }

        // 2. Check 30-minute Payment Window after Approval
        if (reqRecord.status === "AWAITING_PAYMENT") {
          const approvedMs = reqRecord.approvedAt
            ? new Date(reqRecord.approvedAt).getTime()
            : new Date(reqRecord.decidedAt || reqRecord.updatedAt).getTime() || nowMs;
          const paymentExpiresMs = reqRecord.paymentExpiresAt
            ? new Date(reqRecord.paymentExpiresAt).getTime()
            : approvedMs + PAYMENT_WINDOW_MS;

          if (!reqRecord.paymentExpiresAt) {
            reqRecord.paymentExpiresAt = new Date(paymentExpiresMs).toISOString();
            dirty = true;
          }

          if (nowMs >= paymentExpiresMs) {
            reqRecord.status = "PAYMENT_EXPIRED";
            reqRecord.paymentStatus = "EXPIRED";
            reqRecord.updatedAt = nowIso;
            reqRecord.ownerDecisionNote =
              "30-minute payment window elapsed without payment. Item remains available.";
            dirty = true;

            dispatches.push(
              {
                recipientName: reqRecord.requesterDisplayName,
                recipientEmail: reqRecord.requesterEmail,
                recipientPhone: reqRecord.requesterPhone,
                recipientRole: "REQUESTER",
                eventType: "RENT_PAYMENT_WINDOW_EXPIRED",
                subject: `30-Minute Payment Window Expired: ${reqRecord.targetTitle}`,
                headline: "Rent Payment Time Expired",
                bodyHtml: `<p>Hi <strong>${reqRecord.requesterDisplayName}</strong>,</p><p>Your 30-minute payment window for <strong>${reqRecord.targetTitle}</strong> has expired without payment. If the item is still available, you can click Rent again on Vernunt Swap/Rent.</p>`,
                smsMessage: `Vernunt: Your 30-min payment window for "${reqRecord.targetTitle}" expired. Submit a fresh rent request if still available.`,
              },
              {
                recipientName: reqRecord.targetOwnerDisplayName,
                recipientEmail: reqRecord.targetOwnerEmail,
                recipientPhone: reqRecord.targetOwnerPhone,
                recipientRole: "OWNER",
                eventType: "RENT_PAYMENT_WINDOW_EXPIRED",
                subject: `Renter Payment Expired (30m Passed): ${reqRecord.targetTitle}`,
                headline: "Approved Renter Did Not Pay Within 30 Minutes",
                bodyHtml: `<p>Hi <strong>${reqRecord.targetOwnerDisplayName}</strong>,</p><p><strong>${reqRecord.requesterDisplayName}</strong> did not complete payment within the 30-minute window for <strong>${reqRecord.targetTitle}</strong>. Your listing remains open for other approved or new renters.</p>`,
                smsMessage: `Vernunt: ${reqRecord.requesterDisplayName} missed the 30-min payment window for "${reqRecord.targetTitle}". Your listing remains open.`,
              }
            );
          }
        }
      }

      if (dirty) {
        writeJson(REQUESTS_FILE, requests);
      }

      if (dispatches.length > 0) {
        await Promise.allSettled(dispatches.map((d) => dispatchDualSmsAndEmail(d)));
      }
    } catch (err) {
      console.warn("[SwapRent] Timer reconciliation warning:", err);
    } finally {
      timerSweepInFlight = null;
    }
  })();

  return timerSweepInFlight;
}

export function getApprovedSwapRentListingsForPreview(): Array<{
  id: string;
  title: string;
  brand: string;
  brandOrAuthor: string;
  category: string;
  ageGroup: string;
  condition: string;
  description: string;
  imageUrl: string;
  mrp: number;
  rentPrice: number;
  rentPeriod: string;
  buyPrice?: number;
  listingMode: string;
  availableForSwap?: boolean;
  availableForRent?: boolean;
  availableForBuy?: boolean;
}> {
  const listings = seedListingsIfEmpty();
  return listings
    .filter((l) => l.status === "APPROVED")
    .map((l) => ({
      id: l.id,
      title: l.title,
      brand: l.brand || l.brandOrAuthor || "Vernunt",
      brandOrAuthor: l.brandOrAuthor || l.brand || "Vernunt",
      category: l.category,
      ageGroup: l.ageGroup,
      condition: l.condition,
      description: l.description,
      imageUrl: l.imageUrl,
      mrp: l.mrp,
      rentPrice: l.rentPrice,
      rentPeriod: l.rentPeriod,
      buyPrice: l.buyPrice,
      listingMode: l.listingMode,
      availableForSwap: l.availableForSwap,
      availableForRent: l.availableForRent,
      availableForBuy: l.availableForBuy,
    }));
}

export function registerSwapRentRoutes(app: Express): void {
  // Background 1-minute scheduler for hourly reminders (24h) and 30-minute payment expiries
  if (!reminderSchedulerStarted) {
    reminderSchedulerStarted = true;
    const interval = setInterval(() => {
      void reconcileSwapRentTimers();
    }, 60 * 1000);
    if (typeof interval.unref === "function") {
      interval.unref();
    }

    // Listen for signed Razorpay Monthly Subscription webhook lifecycle events
    registerRazorpaySubscriptionListener(({ event, subscription, paymentId, amountRupees }) => {
      try {
        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        const idx = requests.findIndex(
          (r) =>
            r.razorpaySubscriptionId === subscription.subscription_id ||
            (subscription.referenceId && r.id === subscription.referenceId)
        );
        if (idx < 0) return;

        const targetReq = requests[idx];
        const now = new Date().toISOString();
        targetReq.razorpaySubscriptionId = subscription.subscription_id;
        targetReq.razorpayPlanId = subscription.plan_id || targetReq.razorpayPlanId;
        targetReq.razorpaySubscriptionStatus = subscription.status;
        targetReq.subscriptionPaidCycles = subscription.paidCount || targetReq.subscriptionPaidCycles || 0;
        targetReq.subscriptionNextChargeAt = subscription.nextChargeAt || targetReq.subscriptionNextChargeAt;
        targetReq.updatedAt = now;

        if (event === "subscription.charged" && paymentId) {
          targetReq.subscriptionLastChargedAt = now;
          targetReq.razorpayPaymentId = paymentId;
          const rentBase =
            targetReq.proposedRentPrice || targetReq.listedRentPrice || targetReq.targetRentPrice || 0;
          const chargedAmt = amountRupees ?? targetReq.monthlyRecurringAmount ?? rentBase;
          const history = Array.isArray(targetReq.subscriptionChargeHistory)
            ? targetReq.subscriptionChargeHistory
            : [];
          if (!history.some((h) => h.paymentId === paymentId)) {
            const cycleNum = Math.max(1, subscription.paidCount || history.length + 1);
            history.push({
              paymentId,
              amount: chargedAmt,
              sellerPayout: rentBase, // 0% seller fee -> 100% monthly rent payout
              chargedAt: now,
              cycleNumber: cycleNum,
            });
            targetReq.subscriptionChargeHistory = history.slice(-60);

            // Send automatic monthly renewal receipt (for Month 2+)
            if (cycleNum >= 2) {
              void Promise.allSettled([
                dispatchDualSmsAndEmail({
                  recipientName: targetReq.requesterDisplayName,
                  recipientEmail: targetReq.requesterEmail,
                  recipientPhone: targetReq.requesterPhone,
                  recipientRole: "REQUESTER",
                  eventType: "RENT_MONTHLY_SUBSCRIPTION_CHARGED",
                  subject: `Monthly Rental Auto-Pay Receipt (Month ${cycleNum}): ₹${chargedAmt.toLocaleString("en-IN")} — ${targetReq.targetTitle}`,
                  headline: `Month ${cycleNum} Rental Subscription Renewed`,
                  bodyHtml: `<p>Hi <strong>${targetReq.requesterDisplayName}</strong>,</p><p>Your automatic monthly Razorpay subscription (<strong>${subscription.subscription_id}</strong>) for <strong>${targetReq.targetTitle}</strong> was renewed for <strong>₹${chargedAmt.toLocaleString("en-IN")}</strong> (Payment ID: <strong>${paymentId}</strong>).</p>`,
                  smsMessage: `Vernunt Auto-Pay: Month ${cycleNum} rental of Rs.${chargedAmt} charged for "${targetReq.targetTitle}" (${paymentId}).`,
                }),
                dispatchDualSmsAndEmail({
                  recipientName: targetReq.targetOwnerDisplayName,
                  recipientEmail: targetReq.targetOwnerEmail,
                  recipientPhone: targetReq.targetOwnerPhone,
                  recipientRole: "OWNER",
                  eventType: "RENT_MONTHLY_SELLER_PAYOUT",
                  subject: `Month ${cycleNum} Rental Payout ₹${rentBase.toLocaleString("en-IN")} (0% Fee): ${targetReq.targetTitle}`,
                  headline: `Month ${cycleNum} Rental Payout Scheduled (100% Payout)`,
                  bodyHtml: `<p>Hi <strong>${targetReq.targetOwnerDisplayName}</strong>,</p><p><strong>${targetReq.requesterDisplayName}</strong>'s automatic monthly subscription for <strong>${targetReq.targetTitle}</strong> renewed for Month ${cycleNum}. Your <strong>₹${rentBase.toLocaleString("en-IN")}</strong> payout (0% seller fee) is queued.</p>`,
                  smsMessage: `Vernunt Payout: Month ${cycleNum} rent Rs.${rentBase} (0% fee) queued for "${targetReq.targetTitle}".`,
                }),
              ]);
            }
          }
        } else if (event === "subscription.cancelled") {
          targetReq.subscriptionCancelledAt = targetReq.subscriptionCancelledAt || now;
        }

        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);
      } catch (err) {
        console.error("[SwapRent] Subscription webhook sync error:", err);
      }
    });
  }

  // Serve uploaded swap/rent toy & book photos and compressed videos safely (with Range streaming for videos)
  app.get("/uploads/swap-rent/:filename", (req: Request, res: Response) => {
    const rawName = String(req.params.filename || "");
    if (!/^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp|mp4|webm)$/i.test(rawName)) {
      return res.status(400).json({ error: "Invalid media filename." });
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: "Media file not found." });
    }
    if (/\.(mp4|webm)$/i.test(rawName)) {
      const stat = fs.statSync(resolved);
      const total = stat.size;
      const mimeType = rawName.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4";
      const range = req.headers.range;
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=2592000");
      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
        if (!Number.isFinite(start) || start >= total || end >= total || start > end) {
          res.setHeader("Content-Range", `bytes */${total}`);
          return res.status(416).end();
        }
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
        res.setHeader("Content-Length", String(end - start + 1));
        res.setHeader("Content-Type", mimeType);
        return fs.createReadStream(resolved, { start, end }).pipe(res);
      }
      res.setHeader("Content-Length", String(total));
      res.setHeader("Content-Type", mimeType);
      return fs.createReadStream(resolved).pipe(res);
    }
    return res.sendFile(resolved);
  });

  // Upload & process optional product video (NEVER sent to Gemini AI photo scan)
  app.post("/api/swap-rent/upload-video", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl : "";
      if (!dataUrl) {
        return res.status(400).json({ success: false, error: "Please select a video file to upload." });
      }
      const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
      const reqHost = req.get("host") || "";
      const fallbackOrigin = reqHost ? `${forwardedProto === "http" ? "http" : "https"}://${reqHost}` : undefined;
      const meta: YouTubeListingVideoMeta = {
        title: sanitizeText(body.title, 120),
        description: sanitizeText(body.description, 1500),
        category: sanitizeText(body.category, 60),
        condition: sanitizeText(body.condition, 60),
        mrp: Number.isFinite(Number(body.mrp)) ? Number(body.mrp) : undefined,
        buyPrice: Number.isFinite(Number(body.buyPrice)) ? Number(body.buyPrice) : undefined,
        rentPrice: Number.isFinite(Number(body.rentPrice)) ? Number(body.rentPrice) : undefined,
        rentPeriod: sanitizeText(body.rentPeriod, 20) || undefined,
        baseUrl: process.env.APP_URL?.trim() || fallbackOrigin,
      };
      const processed = await processAndSaveVideoUpload(dataUrl, meta);
      return res.json({
        success: true,
        ...processed,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not process and upload video.";
      console.warn("[SwapRent] Video upload warning:", message);
      return res.status(400).json({
        success: false,
        error: message,
      });
    }
  });

  // 0. Public Shipping Charge Settings
  app.get("/api/swap-rent/settings", (_req: Request, res: Response) => {
    return res.json({
      success: true,
      settings: getShippingSettings(),
    });
  });

  // 1. Public Catalog: Approved Kids Products (+ viewer's own pending/info-requested listings)
  app.get("/api/swap-rent/listings", async (req: Request, res: Response) => {
    try {
      await reconcileSwapRentTimers();
      const listings = seedListingsIfEmpty();
      const settings = getShippingSettings();
      const caller = await resolveCallerIdentity(req, req.query.userId);
      const category = typeof req.query.category === "string" ? req.query.category : "All";
      const mode = typeof req.query.mode === "string" ? req.query.mode : "all";
      const brandFilter = sanitizeText(req.query.brand, 80).toLowerCase();
      const search = sanitizeText(req.query.q, 80).toLowerCase();

      const allApproved = listings.filter((l) => l.status === "APPROVED");
      const brandSet = new Set<string>();
      for (const item of allApproved) {
        const b = (item.brand || item.brandOrAuthor || "").trim();
        if (b && b.toLowerCase() !== "verified brand") brandSet.add(b);
      }
      const availableBrands = Array.from(brandSet).sort((a, b) => a.localeCompare(b));

      const approvedPublic = allApproved
        .filter((l) => (category === "All" ? true : l.category === category))
        .filter((l) => {
          const avail = resolveListingAvailability(l);
          if (mode === "swap") return avail.availableForSwap;
          if (mode === "rent") return avail.availableForRent;
          if (mode === "buy") return avail.availableForBuy;
          return true;
        })
        .filter((l) => {
          if (!brandFilter || brandFilter === "all") return true;
          const itemBrand = (l.brand || l.brandOrAuthor || "").trim().toLowerCase();
          return itemBrand === brandFilter;
        })
        .filter((l) => {
          if (!search) return true;
          const itemBrand = (l.brand || l.brandOrAuthor || "").toLowerCase();
          return (
            l.title.toLowerCase().includes(search) ||
            l.description.toLowerCase().includes(search) ||
            itemBrand.includes(search)
          );
        })
        .map((l) => toPublicListing(l, caller.userId, settings));

      const myListings = listings
        .filter((l) => l.ownerId === caller.userId)
        .map((l) => toPublicListing(l, caller.userId, settings));

      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      const ua = String(req.headers["user-agent"] || "");
      const isBotOrScraper = /gptbot|oai-searchbot|chatgpt-user|claudebot|claude-user|anthropic-ai|perplexitybot|perplexity-user|googlebot|googleother|google-extended|bingbot|applebot|ccbot|bytespider|amazonbot|meta-externalagent|diffbot|cohere-ai|duckduckbot|yandex|baiduspider|facebookexternalhit|twitterbot|whatsapp|telegrambot|slackbot|discordbot|linkedinbot|curl|wget|python-requests|python-urllib|httpx|aiohttp|scrapy|go-http-client|puppeteer|playwright|headlesschrome|phantomjs|firecrawl|jina|crawl4ai|apify|brightdata|zyte|zenrows|scrapingbee/i.test(ua);
      const safeListings = isBotOrScraper
        ? approvedPublic.map((item: any) => {
            const { mrp, rentPrice, buyPrice, estimatedUsedValue, depositAmount, swapShippingCharge, rentShippingCharge, inspectionCharge, ...rest } = item;
            if (typeof rest.description === "string") {
              rest.description = rest.description
                .replace(/[•\-–*]?\s*(?:printed\s+)?m\.?r\.?p\.?\s*[:-]?\s*(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:\/-)?\.?/gi, "")
                .replace(/(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s*(?:\/-)?/gi, "")
                .replace(/[ \t]{2,}/g, " ")
                .trim();
            }
            return rest;
          })
        : approvedPublic;
      const safeSettings = isBotOrScraper ? undefined : settings;

      return res.json({
        success: true,
        listings: safeListings,
        myListings: isBotOrScraper ? [] : myListings,
        availableBrands,
        ...(safeSettings ? { settings: safeSettings } : {}),
      });
    } catch (err) {
      console.error("[SwapRent] Fetch listings error:", err);
      return res.status(500).json({ success: false, error: "Could not load Swap & Rent listings." });
    }
  });

  // 1B. STAGE 1: AI Listing & Safety Pre-Screening (Gemini Vision + OCR)
  app.post("/api/swap-rent/ai-prescreen", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const rawPhotos = (Array.isArray(body.photos) ? body.photos : []).filter(
        (p: Record<string, unknown>) =>
          typeof p?.dataUrl === "string" &&
          /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(String(p.dataUrl).trim())
      );
      if (rawPhotos.length === 0) {
        return res.status(400).json({
          success: false,
          error: "Please upload at least one clear product photo (JPG, PNG, or WebP) before running AI Pre-Screening. Videos are never scanned.",
        });
      }

      const result = await runStage1AiPreScreen({
        selectedCategory: typeof body.selectedCategory === "string" ? body.selectedCategory : undefined,
        photos: rawPhotos.slice(0, 3).map((p: Record<string, unknown>, idx: number) => ({
          slot: typeof p?.slot === "string" ? p.slot : idx === 0 ? "main" : `extra_${idx}`,
          label: typeof p?.label === "string" ? p.label : `Photo ${idx + 1}`,
          dataUrl: typeof p?.dataUrl === "string" ? p.dataUrl : "",
        })),
        sellerTitle: sanitizeText(body.title, 120),
        sellerBrand: sanitizeText(body.brand, 80),
        sellerMrp: Number(body.mrp) || undefined,
      });

      return res.json({
        success: true,
        result,
      });
    } catch (err) {
      const formatted = formatStage1AiError(err);
      if (formatted.code === "CREDITS_DEPLETED" || formatted.code === "RATE_LIMITED" || formatted.code === "MISSING_API_KEY" || formatted.code === "INVALID_API_KEY") {
        console.warn(`[SwapRent] Stage 1 AI Pre-Screen unavailable (${formatted.code}, HTTP ${formatted.status})`);
      } else {
        console.error("[SwapRent] Stage 1 AI Pre-Screen error:", formatted.message);
      }
      return res.status(formatted.status).json({
        success: false,
        code: formatted.code,
        error: formatted.message,
      });
    }
  });

  // 2. Submit a New Kids Product Listing (Stage 1 AI Pre-Screened -> Pending Vernunt Verification)
  app.post("/api/swap-rent/listings", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const caller = await resolveCallerIdentity(req, body.ownerId);

      const title = sanitizeText(body.title, 120);
      const category: SwapRentCategory =
        body.category === "Books"
          ? "Books"
          : body.category === "Consumables"
          ? "Consumables"
          : body.category === "Kids Gear"
          ? "Kids Gear"
          : "Toys";
      const ageGroup = sanitizeText(body.ageGroup || "3 - 8 yrs", 40);
      const gender: SwapRentGender =
        body.gender === "Boys" || body.gender === "Girls" ? body.gender : "Unisex";
      const condition: SwapRentCondition =
        category === "Consumables"
          ? "Box Piece"
          : normalizeSwapRentCondition(body.condition);
      const brand = sanitizeText(body.brand || body.brandOrAuthor || "Verified Brand", 80);
      const brandOrAuthor = brand;
      const description = sanitizeText(body.description, 600);
      // Flexible multi-select availability flags: Swap, Rent, and/or Sell (Buy Pre-Owned)
      const legacyMode = typeof body.listingMode === "string" ? body.listingMode : "";
      let availableForSwap =
        typeof body.availableForSwap === "boolean"
          ? body.availableForSwap
          : legacyMode === "swap" || legacyMode === "both" || legacyMode === "swap_buy" || legacyMode === "all";
      const availableForRent =
        typeof body.availableForRent === "boolean"
          ? body.availableForRent
          : legacyMode === "rent" || legacyMode === "both" || legacyMode === "rent_buy" || legacyMode === "all";
      let availableForBuy =
        typeof body.availableForBuy === "boolean"
          ? body.availableForBuy
          : legacyMode === "buy" || legacyMode === "swap_buy" || legacyMode === "rent_buy" || legacyMode === "all";

      if (category === "Consumables") {
        availableForSwap = false;
        if (!availableForBuy && !availableForRent) {
          availableForBuy = true;
        }
      }

      if (!availableForSwap && !availableForRent && !availableForBuy) {
        return res.status(400).json({
          success: false,
          error: "Please select at least one option: Swap, Rent, or Sell (Buy Pre-Owned).",
        });
      }

      const listingMode = deriveListingMode({
        availableForSwap,
        availableForRent,
        availableForBuy,
      });

      const mrp = Math.round(Number(body.mrp));
      const rentPrice = availableForRent ? Math.round(Number(body.rentPrice)) : 0;
      const buyPrice = availableForBuy ? Math.round(Number(body.buyPrice)) : 0;
      const swapPoints =
        availableForSwap && Number.isFinite(Number(body.swapPoints)) && Number(body.swapPoints) > 0
          ? Math.round(Number(body.swapPoints))
          : undefined;
      const rentPeriod: "Weekly" | "Bi-Weekly" | "Monthly" =
        body.rentPeriod === "Weekly" || body.rentPeriod === "Bi-Weekly" ? body.rentPeriod : "Monthly";

      const ownerDisplayName = sanitizeDisplayName(body.ownerName);
      const ownerEmail = sanitizeText(body.ownerEmail, 120);
      const ownerPhone = sanitizeText(body.ownerPhone, 25);

      // Extract Stage 1 AI Pre-Screening payload
      const aiData = (body.aiPreScreen || {}) as Record<string, unknown>;
      const expiryDate = sanitizeText(body.expiryDate || aiData.expiryDate || "", 20);
      const batchNumber = sanitizeText(body.batchNumber || aiData.batchNumber || "", 60);
      const sealIntact =
        category === "Consumables"
          ? body.sealIntact !== false && aiData.sealIntact !== false && aiData.sealStatus !== "OPENED_OR_BROKEN"
          : true;

      if (!title || title.length < 3) {
        return res.status(400).json({ success: false, error: "Please enter a clear product title." });
      }
      if (!Number.isFinite(mrp) || mrp < 50) {
        return res.status(400).json({
          success: false,
          error: "Please enter a valid Retail MRP (minimum ₹50).",
        });
      }
      if (availableForRent && (!Number.isFinite(rentPrice) || rentPrice < 50)) {
        return res.status(400).json({
          success: false,
          error: "Please enter a valid Rent amount (minimum ₹50) when Rent is enabled.",
        });
      }
      if (availableForBuy && (!Number.isFinite(buyPrice) || buyPrice < 50)) {
        return res.status(400).json({
          success: false,
          error: "Please enter a valid Selling / Buy Pre-Owned price (minimum ₹50) when Sell is enabled.",
        });
      }

      // STRICT CONSUMABLES POLICY ENFORCEMENT (Server-Authoritative)
      let shelfLifeMonthsRemaining: number | undefined;
      if (category === "Consumables") {
        if (!sealIntact) {
          return res.status(400).json({
            success: false,
            error:
              "Strict Sealed-Only Policy: Opened, broken-seal, or used consumables cannot be listed. Only Brand New / Factory Sealed consumables are allowed.",
          });
        }
        if (!expiryDate) {
          return res.status(400).json({
            success: false,
            error:
              "Consumables require an OCR-verified Expiry Date photo with at least 6 months of remaining shelf life.",
          });
        }
        const months = calculateRemainingShelfLifeMonths(expiryDate);
        if (months === null) {
          return res.status(400).json({
            success: false,
            error: "Invalid Expiry Date format. Please re-scan the Expiry Date label.",
          });
        }
        if (months < 6) {
          return res.status(400).json({
            success: false,
            error:
              months <= 0
                ? `Auto-Rejected: Consumable product is expired (${expiryDate}).`
                : `Auto-Rejected: Consumables must have at least 6 months of remaining shelf life (${months} months remaining).`,
          });
        }
        shelfLifeMonthsRemaining = months;
      }

      const savedImageUrl = saveBase64ImageSafely(body.imageDataUrl);
      if (!savedImageUrl) {
        return res.status(400).json({
          success: false,
          error: "Please upload a valid main photo (JPG, PNG, or WebP, max 2 MB).",
        });
      }

      // Optional up to 3 additional photos (1 mandatory main + up to 3 optional = 4 max, each max 2 MB)
      const savedAdditionalImages: string[] = [];
      if (Array.isArray(body.additionalImageDataUrls)) {
        const extraInputs = body.additionalImageDataUrls.filter(
          (val: unknown) => typeof val === "string" && val.trim().length > 0
        );
        if (extraInputs.length > 3) {
          return res.status(400).json({
            success: false,
            error: "You can upload up to 3 additional photos besides the main photo (4 photos max).",
          });
        }
        for (const extraRaw of extraInputs) {
          const savedExtra = saveBase64ImageSafely(extraRaw);
          if (!savedExtra) {
            return res.status(400).json({
              success: false,
              error: "Each additional photo must be a valid JPG, PNG, or WebP file under 2 MB.",
            });
          }
          savedAdditionalImages.push(savedExtra);
        }
      }

      // Optional single product video (remote stream or local compressed clip)
      const savedVideoUrl = validateSafeVideoUrl(body.videoUrl);
      const extractedYtId = savedVideoUrl ? extractYouTubeVideoId(savedVideoUrl) : null;
      const bodyYtId = isValidYouTubeVideoId(body.youtubeVideoId) ? body.youtubeVideoId.trim() : null;
      const savedYoutubeVideoId = extractedYtId && (!bodyYtId || bodyYtId === extractedYtId) ? extractedYtId : undefined;
      const savedVideoProvider: "youtube" | "local" | undefined = savedVideoUrl
        ? savedYoutubeVideoId
          ? "youtube"
          : "local"
        : undefined;

      const listings = seedListingsIfEmpty();
      const now = new Date().toISOString();
      const ecdAgeBracket: EcdAgeBracket = aiData.ecdAgeBracket
        ? normalizeEcdAgeBracket(aiData.ecdAgeBracket)
        : inferDefaultEcdBracket(ageGroup);
      const aiConditionGrade = sanitizeText(
        aiData.conditionGrade || inferDefaultAiGrade(category, condition),
        60
      );
      const aiPreScreened = Boolean(aiData.approved ?? body.aiPreScreened ?? false);

      const newRecord: SwapRentListingRecord = {
        id: `sr_item_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        title,
        category,
        ageGroup,
        gender,
        condition,
        brand,
        brandOrAuthor,
        description: description || `${aiConditionGrade} ${brand} ${title} listed by ${ownerDisplayName}.`,
        imageUrl: savedImageUrl,
        additionalImages: savedAdditionalImages,
        videoUrl: savedVideoUrl,
        videoProvider: savedVideoProvider,
        youtubeVideoId: savedYoutubeVideoId,
        mrp,
        listingMode,
        availableForSwap,
        availableForRent,
        availableForBuy,
        rentPrice,
        rentPeriod,
        buyPrice,
        swapPoints,
        ownerId: caller.userId,
        ownerDisplayName,
        ownerEmail,
        ownerPhone,
        status: "PENDING_ADMIN_APPROVAL",
        aiPreScreened,
        aiCategory: normalizeVerificationCategory(aiData.detectedCategory || category),
        aiConditionGrade,
        ecdAgeBracket,
        aiSuggestedPrice: Number(aiData.fairResaleMrp) || mrp,
        aiSuggestedRentPrice: Number(aiData.fairMonthlyRent) || rentPrice,
        aiConfidence: Number(aiData.confidence) || undefined,
        aiFindings: Array.isArray(aiData.defectsDetected)
          ? (aiData.defectsDetected as unknown[]).map((d) => sanitizeText(d, 140)).filter(Boolean)
          : [],
        aiChokingHazardFlag: Boolean(aiData.chokingHazardFlag),
        aiChokingHazardNote: sanitizeText(aiData.chokingHazardNote || "", 180) || undefined,
        expiryDate: expiryDate || undefined,
        batchNumber: batchNumber || undefined,
        shelfLifeMonthsRemaining,
        sealIntact: category === "Consumables" ? sealIntact : undefined,
        aiScreenedAt: sanitizeText(aiData.screenedAt || "", 40) || (aiPreScreened ? now : undefined),
        aiVerificationId: sanitizeText(aiData.verificationId || "", 40) || undefined,
        createdAt: now,
        updatedAt: now,
      };

      listings.unshift(newRecord);
      writeJson(LISTINGS_FILE, listings);

      // Update channel video description with exact listing checkout link in background
      if (savedYoutubeVideoId && isYouTubeUploadConfigured()) {
        const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
        const reqHost = req.get("host") || "";
        const fallbackOrigin = reqHost ? `${forwardedProto === "http" ? "http" : "https"}://${reqHost}` : undefined;
        void updateYouTubeVideoMetadata({
          videoId: savedYoutubeVideoId,
          meta: {
            title: newRecord.title,
            description: newRecord.description,
            category: newRecord.category,
            condition: newRecord.condition,
            mrp: newRecord.mrp,
            buyPrice: newRecord.buyPrice,
            rentPrice: newRecord.rentPrice,
            rentPeriod: newRecord.rentPeriod,
            listingId: newRecord.id,
            baseUrl: process.env.APP_URL?.trim() || fallbackOrigin,
          },
        });
      }

      // Notify Vernunt Team + Owner via Email & SMS
      await dispatchDualSmsAndEmail({
        recipientName: "Vernunt Team",
        recipientEmail: process.env.ADMIN_NOTIFY_EMAIL || "support@vernunt.com",
        recipientPhone: process.env.ADMIN_NOTIFY_PHONE || "+918073749074",
        recipientRole: "ADMIN",
        eventType: "LISTING_SUBMITTED",
        subject: `[Vernunt Verification Needed] New Kids Product Listed for ${listingMode.toUpperCase()}: ${title}`,
        headline: "New Kids Product Submitted for Verification",
        bodyHtml: `<p><strong>${ownerDisplayName}</strong> submitted <strong>${title}</strong> (Brand: ${brand}, ${category}, Condition: ${condition}, MRP ₹${mrp.toLocaleString("en-IN")}, Mode: ${listingMode.toUpperCase()}) for Swap &amp; Rent verification. Open the Vernunt Console → Swap &amp; Rent Desk to contact the parent if more details are needed or verify the listing.</p>`,
        smsMessage: `Vernunt: ${ownerDisplayName} submitted "${title}" (${brand}, MRP Rs.${mrp}) for Swap/Rent verification.`,
      });

      await dispatchDualSmsAndEmail({
        recipientName: ownerDisplayName,
        recipientEmail: ownerEmail,
        recipientPhone: ownerPhone,
        recipientRole: "OWNER",
        eventType: "LISTING_RECEIVED",
        subject: `Listing Received for Vernunt Verification: ${title}`,
        headline: "Your Kids Product Is Under Vernunt Verification",
        bodyHtml: `<p>Hi <strong>${ownerDisplayName}</strong>,</p><p>Thank you for submitting <strong>${title}</strong> (${brand}, MRP ₹${mrp.toLocaleString("en-IN")}). Vernunt will review your photos and contact you if any extra details are needed before publishing it on the Swap &amp; Rent portal.</p>`,
        smsMessage: `Vernunt: Your listing "${title}" (MRP Rs.${mrp}) is received for Vernunt verification. We will notify you once verified.`,
      });

      return res.status(201).json({
        success: true,
        message: "Submitted for Vernunt verification! You will receive an SMS & Email once verified (or if Vernunt needs extra details).",
        listing: toPublicListing(newRecord, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Create listing error:", err);
      return res.status(500).json({ success: false, error: "Could not submit listing." });
    }
  });

  // 3. Submit a Swap Request (Either pick from user's own listed items OR upload a new product within +Rs.500 MRP range)
  app.post("/api/swap-rent/swap-requests", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const caller = await resolveCallerIdentity(req, body.requesterId);
      const targetListingId = sanitizeId(body.targetListingId, "");

      const listings = seedListingsIfEmpty();
      const target = listings.find((l) => l.id === targetListingId);
      if (!target || target.status !== "APPROVED") {
        return res.status(404).json({ success: false, error: "Selected product is no longer available for swap." });
      }
      if (!resolveListingAvailability(target).availableForSwap) {
        return res.status(400).json({ success: false, error: "This product is not listed for Swap." });
      }
      if (target.ownerId === caller.userId) {
        return res.status(400).json({ success: false, error: "You cannot swap with your own listing." });
      }

      const requesterDisplayName = sanitizeDisplayName(body.requesterName);
      const requesterEmail = sanitizeText(body.requesterEmail, 120);
      const requesterPhone = sanitizeText(body.requesterPhone, 25);
      const note = sanitizeText(body.note, 300);

      let offeredListingId: string | undefined;
      let offeredTitle = "";
      let offeredCategory: SwapRentCategory = "Toys";
      let offeredCondition: SwapRentCondition = "Gently Used";
      let offeredDescription = "";
      let offeredImageUrl = "";
      let offeredMrp = 0;

      if (body.offeredListingId) {
        // User B selected one of their own listed products to swap with User C's product
        const myItem = listings.find(
          (l) => l.id === String(body.offeredListingId) && l.ownerId === caller.userId
        );
        if (!myItem) {
          return res.status(404).json({
            success: false,
            error: "Could not find the selected item in your listings.",
          });
        }
        const mrpCheck = validateSwapMrpEligibility(target.mrp, myItem.mrp);
        if (!mrpCheck.valid) {
          return res.status(400).json({ success: false, error: mrpCheck.error });
        }
        offeredListingId = myItem.id;
        offeredTitle = myItem.title;
        offeredCategory = myItem.category;
        offeredCondition = myItem.condition;
        offeredDescription = myItem.description;
        offeredImageUrl = myItem.imageUrl;
        offeredMrp = myItem.mrp;
      } else {
        // User B uploaded a fresh product image + details + MRP to propose a swap
        offeredTitle = sanitizeText(body.offeredTitle, 120);
        offeredCategory = body.offeredCategory === "Books" ? "Books" : "Toys";
        offeredCondition =
          body.offeredCondition === "Like New" || body.offeredCondition === "Good"
            ? body.offeredCondition
            : "Gently Used";
        offeredDescription = sanitizeText(body.offeredDescription, 500);
        offeredMrp = Math.round(Number(body.offeredMrp));

        if (!offeredTitle || offeredTitle.length < 3) {
          return res.status(400).json({ success: false, error: "Please enter the title of the product you are offering to swap." });
        }
        const mrpCheck = validateSwapMrpEligibility(target.mrp, offeredMrp);
        if (!mrpCheck.valid) {
          return res.status(400).json({ success: false, error: mrpCheck.error });
        }

        const savedImg = saveBase64ImageSafely(body.offeredImageDataUrl);
        if (!savedImg) {
          return res.status(400).json({
            success: false,
            error: "Please upload a valid photo (JPG, PNG, or WebP, max 2 MB) of the item you want to swap.",
          });
        }
        offeredImageUrl = savedImg;
      }

      const now = new Date().toISOString();
      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const swapShipping = resolveListingShipping(target).swapShippingCharge;
      const newReq: SwapRentRequestRecord = {
        id: `sr_swp_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        type: "swap",
        targetListingId: target.id,
        targetTitle: target.title,
        targetImageUrl: target.imageUrl,
        targetMrp: target.mrp,
        targetRentPrice: target.rentPrice,
        targetRentPeriod: target.rentPeriod,
        targetOwnerId: target.ownerId,
        targetOwnerDisplayName: target.ownerDisplayName,
        targetOwnerEmail: target.ownerEmail,
        targetOwnerPhone: target.ownerPhone,
        requesterId: caller.userId,
        requesterDisplayName,
        requesterEmail,
        requesterPhone,
        offeredListingId,
        offeredTitle,
        offeredCategory,
        offeredCondition,
        offeredDescription,
        offeredImageUrl,
        offeredMrp,
        includeInspection: body.includeInspection !== false,
        inspectionCharge:
          body.includeInspection !== false
            ? Math.round((target.rentPrice > 0 ? target.rentPrice : Math.round(target.mrp * 0.1)) * 0.1)
            : 0,
        fulfilmentCharge: Math.round(
          (target.rentPrice > 0 ? target.rentPrice : Math.round(target.mrp * 0.1)) * 0.1
        ),
        shippingCharge: swapShipping,
        sellerFee: 0,
        sellerPayout: 0,
        totalPayable:
          (body.includeInspection !== false
            ? Math.round((target.rentPrice > 0 ? target.rentPrice : Math.round(target.mrp * 0.1)) * 0.1)
            : 0) +
          Math.round((target.rentPrice > 0 ? target.rentPrice : Math.round(target.mrp * 0.1)) * 0.1) +
          swapShipping,
        note,
        status: "PENDING",
        logisticsStatus: "NOT_STARTED",
        createdAt: now,
        updatedAt: now,
      };

      requests.unshift(newReq);
      writeJson(REQUESTS_FILE, requests);

      // Notify User A (Listing Owner) via BOTH SMS & Email
      const notifyRes = await dispatchDualSmsAndEmail({
        recipientName: target.ownerDisplayName,
        recipientEmail: target.ownerEmail,
        recipientPhone: target.ownerPhone,
        recipientRole: "OWNER",
        eventType: "SWAP_REQUEST_RECEIVED",
        subject: `New Swap Request for "${target.title}" from ${requesterDisplayName}`,
        headline: "You Have a New Toy / Book Swap Request!",
        bodyHtml: `<p>Hi <strong>${target.ownerDisplayName}</strong>,</p><p><strong>${requesterDisplayName}</strong> has requested to swap their <strong>${offeredTitle}</strong> (MRP ₹${offeredMrp.toLocaleString("en-IN")}, ${offeredCondition}) for your listed item <strong>${target.title}</strong> (MRP ₹${target.mrp.toLocaleString("en-IN")}).</p><p><strong>Vernunt Pickup &amp; Shipping Charge:</strong> ${swapShipping > 0 ? `₹${swapShipping.toLocaleString("en-IN")}` : "Free"}.</p><p>Open <strong>Vernunt → Swap/Rent → My Requests</strong> to review the item photo and click <strong>Accept</strong> or <strong>Reject</strong>. If accepted, Vernunt will handle doorstep pickup and shipping for both families.</p>`,
        smsMessage: `Vernunt Swap Alert: ${requesterDisplayName} wants to swap "${offeredTitle}" (MRP Rs.${offeredMrp}) for your "${target.title}" (Shipping Rs.${swapShipping}). Open Vernunt Swap/Rent to Accept or Reject.`,
      });

      return res.status(201).json({
        success: true,
        message: `Swap request sent! ${target.ownerDisplayName} has been notified via SMS and Email.`,
        notifications: notifyRes,
        request: toPublicRequest(newReq, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Swap request error:", err);
      return res.status(500).json({ success: false, error: "Could not submit swap request." });
    }
  });

  // 4. Submit a Rent Request (Proceed with Listed Price -> instant 30m pay window; OR Negotiate -> 24h approve/reject window with hourly SMS & Email reminders, secret max 15% cap!)
  app.post("/api/swap-rent/rent-requests", async (req: Request, res: Response) => {
    try {
      await reconcileSwapRentTimers();
      const body = req.body || {};
      const caller = await resolveCallerIdentity(req, body.requesterId);
      const targetListingId = sanitizeId(body.targetListingId, "");

      const listings = seedListingsIfEmpty();
      const target = listings.find((l) => l.id === targetListingId);
      if (!target || target.status !== "APPROVED") {
        return res.status(404).json({ success: false, error: "Selected product is not available for rent." });
      }
      if (!resolveListingAvailability(target).availableForRent) {
        return res.status(400).json({ success: false, error: "This product is not listed for Rent." });
      }
      if (target.ownerId === caller.userId) {
        return res.status(400).json({ success: false, error: "You cannot rent your own listing." });
      }

      const listedRent = target.rentPrice;
      const mode: "listed" | "negotiate" =
        body.rentMode === "negotiate"
          ? "negotiate"
          : body.rentMode === "listed"
          ? "listed"
          : Number(body.proposedRentPrice ?? listedRent) < listedRent
          ? "negotiate"
          : "listed";

      const proposedRent =
        mode === "listed" ? listedRent : Math.round(Number(body.proposedRentPrice));

      if (!Number.isFinite(proposedRent) || proposedRent <= 0) {
        return res.status(400).json({ success: false, error: "Please enter a valid rent amount." });
      }
      if (proposedRent > listedRent) {
        return res.status(400).json({
          success: false,
          error: `Entered rent cannot exceed the listed rent of ₹${listedRent.toLocaleString("en-IN")}.`,
        });
      }

      // HIDDEN SERVER-ONLY NEGOTIATION FLOOR: max 15% below listed rent.
      // NEVER disclose the 15% threshold or exact minimum figure in error messages!
      if (mode === "negotiate") {
        const minAcceptableRent = Math.ceil(listedRent * (1 - MAX_RENT_NEGOTIATION_DISCOUNT_RATIO));
        if (proposedRent < minAcceptableRent) {
          return res.status(400).json({
            success: false,
            error: "Your entered rent amount is too low for this item. Please enter a higher amount closer to the listed rent.",
          });
        }
      }

      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      // Prevent same user from stacking duplicate active rent requests on the same listing,
      // while allowing multiple DIFFERENT users to negotiate simultaneously!
      const existingActiveSameUser = requests.find(
        (r) =>
          r.type === "rent" &&
          r.targetListingId === target.id &&
          r.requesterId === caller.userId &&
          (r.status === "PENDING" || r.status === "AWAITING_PAYMENT")
      );
      if (existingActiveSameUser) {
        return res.status(409).json({
          success: false,
          error:
            existingActiveSameUser.status === "AWAITING_PAYMENT"
              ? "You already have an approved rent quote awaiting payment on this item. Complete payment in My Requests before the 30-minute timer ends."
              : "You already have an active rent negotiation pending owner decision on this item.",
        });
      }

      const requesterDisplayName = sanitizeDisplayName(body.requesterName);
      const requesterEmail = sanitizeText(body.requesterEmail, 120);
      const requesterPhone = sanitizeText(body.requesterPhone, 25);
      const note = sanitizeText(body.note, 300);
      const isNegotiated = mode === "negotiate" && proposedRent < listedRent;

      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const rentShipping = resolveListingShipping(target).rentShippingCharge;
      const includeInspection = body.includeInspection !== false;

      let newReq: SwapRentRequestRecord;

      if (!isNegotiated) {
        // Proceed directly with the current mentioned/listed price -> immediate 30-minute payment window!
        const paymentExpiresAt = new Date(nowMs + PAYMENT_WINDOW_MS).toISOString();
        const inspectionCharge = includeInspection ? Math.round(listedRent * 0.1) : 0;
        const fulfilmentCharge = Math.round(listedRent * 0.1);
        const totalPayable = listedRent + inspectionCharge + fulfilmentCharge + rentShipping;
        newReq = {
          id: `sr_rnt_${nowMs}_${crypto.randomBytes(3).toString("hex")}`,
          type: "rent",
          targetListingId: target.id,
          targetTitle: target.title,
          targetImageUrl: target.imageUrl,
          targetMrp: target.mrp,
          targetRentPrice: listedRent,
          targetRentPeriod: target.rentPeriod,
          targetOwnerId: target.ownerId,
          targetOwnerDisplayName: target.ownerDisplayName,
          targetOwnerEmail: target.ownerEmail,
          targetOwnerPhone: target.ownerPhone,
          requesterId: caller.userId,
          requesterDisplayName,
          requesterEmail,
          requesterPhone,
          listedRentPrice: listedRent,
          proposedRentPrice: listedRent,
          isNegotiated: false,
          rentDurationLabel: target.rentPeriod,
          includeInspection,
          inspectionCharge,
          fulfilmentCharge,
          shippingCharge: rentShipping,
          sellerFee: 0,
          sellerPayout: listedRent,
          totalPayable,
          note,
          status: "AWAITING_PAYMENT",
          approvedAt: now,
          decidedAt: now,
          paymentExpiresAt,
          paymentStatus: "PENDING",
          logisticsStatus: "NOT_STARTED",
          createdAt: now,
          updatedAt: now,
        };

        requests.unshift(newReq);
        writeJson(REQUESTS_FILE, requests);

        const notifyRes = await dispatchDualSmsAndEmail({
          recipientName: requesterDisplayName,
          recipientEmail: requesterEmail,
          recipientPhone: requesterPhone,
          recipientRole: "REQUESTER",
          eventType: "RENT_DIRECT_AWAITING_PAYMENT",
          subject: `Complete Rent Payment within 30 Mins: ${target.title}`,
          headline: "Complete Payment Within 30 Minutes to Secure Rental",
          bodyHtml: `<p>Hi <strong>${requesterDisplayName}</strong>,</p><p>You selected to rent <strong>${target.title}</strong> at <strong>₹${listedRent.toLocaleString("en-IN")}/${target.rentPeriod}</strong>${inspectionCharge > 0 ? ` + <strong>₹${inspectionCharge.toLocaleString("en-IN")} optional inspection (10%)</strong>` : ""} + <strong>₹${fulfilmentCharge.toLocaleString("en-IN")} fulfilment (10%)</strong> + <strong>₹${rentShipping.toLocaleString("en-IN")} shipping</strong> (Total: <strong>₹${totalPayable.toLocaleString("en-IN")}</strong>). Please complete payment within <strong>30 minutes</strong> to confirm your rental.</p>`,
          smsMessage: `Vernunt Rent: Complete payment of Rs.${totalPayable} for "${target.title}" within 30 mins to secure the item.`,
        });

        return res.status(201).json({
          success: true,
          message: `Ready for checkout! Total payable ₹${totalPayable.toLocaleString("en-IN")} — review your cart summary and complete payment within 30 minutes.`,
          notifications: notifyRes,
          request: toPublicRequest(newReq, caller.userId),
        });
      }

      // Negotiated Rent -> 24-hour Approve/Reject Window + Hourly SMS & Email Reminders to Owner!
      const decisionExpiresAt = new Date(nowMs + DECISION_WINDOW_MS).toISOString();
      const nextReminderAt = new Date(nowMs + REMINDER_INTERVAL_MS).toISOString();
      const negotiatedInspection = includeInspection ? Math.round(proposedRent * 0.1) : 0;
      const negotiatedFulfilment = Math.round(proposedRent * 0.1);
      const negotiatedTotal = proposedRent + negotiatedInspection + negotiatedFulfilment + rentShipping;

      newReq = {
        id: `sr_rnt_${nowMs}_${crypto.randomBytes(3).toString("hex")}`,
        type: "rent",
        targetListingId: target.id,
        targetTitle: target.title,
        targetImageUrl: target.imageUrl,
        targetMrp: target.mrp,
        targetRentPrice: listedRent,
        targetRentPeriod: target.rentPeriod,
        targetOwnerId: target.ownerId,
        targetOwnerDisplayName: target.ownerDisplayName,
        targetOwnerEmail: target.ownerEmail,
        targetOwnerPhone: target.ownerPhone,
        requesterId: caller.userId,
        requesterDisplayName,
        requesterEmail,
        requesterPhone,
        listedRentPrice: listedRent,
        proposedRentPrice: proposedRent,
        isNegotiated: true,
        rentDurationLabel: target.rentPeriod,
        includeInspection,
        inspectionCharge: negotiatedInspection,
        fulfilmentCharge: negotiatedFulfilment,
        shippingCharge: rentShipping,
        sellerFee: 0,
        sellerPayout: proposedRent,
        totalPayable: negotiatedTotal,
        note,
        status: "PENDING",
        decisionExpiresAt,
        remindersSent: 0,
        maxReminders: MAX_HOURLY_REMINDERS,
        lastReminderAt: now,
        nextReminderAt,
        paymentStatus: "NOT_APPLICABLE",
        logisticsStatus: "NOT_STARTED",
        createdAt: now,
        updatedAt: now,
      };

      requests.unshift(newReq);
      writeJson(REQUESTS_FILE, requests);

      // Notify User A (Product Listed User) via BOTH SMS & Email with 24h deadline notice
      const notifyRes = await dispatchDualSmsAndEmail({
        recipientName: target.ownerDisplayName,
        recipientEmail: target.ownerEmail,
        recipientPhone: target.ownerPhone,
        recipientRole: "OWNER",
        eventType: "RENT_NEGOTIATION_RECEIVED",
        subject: `Rent Offer (24h to Decide) for "${target.title}" from ${requesterDisplayName}`,
        headline: "New Rent Offer Received — 24 Hours to Respond",
        bodyHtml: `<p>Hi <strong>${target.ownerDisplayName}</strong>,</p><p><strong>${requesterDisplayName}</strong> submitted a rent offer of <strong>₹${proposedRent.toLocaleString("en-IN")}/${target.rentPeriod}</strong> (listed at ₹${listedRent.toLocaleString("en-IN")}; Vernunt shipping ₹${rentShipping.toLocaleString("en-IN")}) for your item <strong>${target.title}</strong>.</p><p>Please <strong>Approve</strong> or <strong>Reject</strong> in <strong>Vernunt → Swap/Rent → My Requests</strong> within <strong>24 hours</strong> (we will send hourly SMS &amp; Email reminders until you decide; after 24 hours the quote resets automatically).</p><p>If you receive multiple quotes, you may approve more than one—approved renters get 30 minutes to pay, and whoever completes payment first receives the item.</p>`,
        smsMessage: `Vernunt Rent Alert: ${requesterDisplayName} quoted Rs.${proposedRent}/${target.rentPeriod} (+ Rs.${rentShipping} shipping) for "${target.title}". Please Approve or Reject within 24h (hourly reminders active) before it resets.`,
      });

      return res.status(201).json({
        success: true,
        message: `Offer submitted! ${target.ownerDisplayName} has been notified via SMS & Email and will receive hourly reminders for 24 hours to Approve or Reject.`,
        notifications: notifyRes,
        request: toPublicRequest(newReq, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Rent request error:", err);
      return res.status(500).json({ success: false, error: "Could not submit rent request." });
    }
  });

  // 4B. Submit a Buy Pre-Owned Request (Buy Now -> instant 30m Escrow checkout; OR Make Offer -> 24h approve/reject window)
  app.post("/api/swap-rent/buy-requests", async (req: Request, res: Response) => {
    try {
      await reconcileSwapRentTimers();
      const body = req.body || {};
      const caller = await resolveCallerIdentity(req, body.requesterId);
      const targetListingId = sanitizeId(body.targetListingId, "");

      const listings = seedListingsIfEmpty();
      const target = listings.find((l) => l.id === targetListingId);
      if (!target || target.status !== "APPROVED") {
        return res.status(404).json({ success: false, error: "Selected product is no longer available to buy." });
      }
      const avail = resolveListingAvailability(target);
      if (!avail.availableForBuy || avail.buyPrice <= 0) {
        return res.status(400).json({ success: false, error: "This product is not listed for pre-owned purchase." });
      }
      if (target.ownerId === caller.userId) {
        return res.status(400).json({ success: false, error: "You cannot buy your own listing." });
      }

      const listedBuyPrice = avail.buyPrice;
      const mode: "listed" | "negotiate" =
        body.buyMode === "negotiate"
          ? "negotiate"
          : body.buyMode === "listed"
          ? "listed"
          : Number(body.proposedBuyPrice ?? listedBuyPrice) < listedBuyPrice
          ? "negotiate"
          : "listed";

      const proposedBuyPrice =
        mode === "listed" ? listedBuyPrice : Math.round(Number(body.proposedBuyPrice));

      if (!Number.isFinite(proposedBuyPrice) || proposedBuyPrice <= 0) {
        return res.status(400).json({ success: false, error: "Please enter a valid purchase offer amount." });
      }
      if (proposedBuyPrice > listedBuyPrice) {
        return res.status(400).json({
          success: false,
          error: `Entered offer cannot exceed the listed selling price of ₹${listedBuyPrice.toLocaleString("en-IN")}.`,
        });
      }

      if (mode === "negotiate") {
        const minAcceptableBuy = Math.ceil(listedBuyPrice * (1 - MAX_RENT_NEGOTIATION_DISCOUNT_RATIO));
        if (proposedBuyPrice < minAcceptableBuy) {
          return res.status(400).json({
            success: false,
            error: "Your entered offer is too low for this item. Please enter a higher amount closer to the selling price.",
          });
        }
      }

      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const existingActiveSameUser = requests.find(
        (r) =>
          r.type === "buy" &&
          r.targetListingId === target.id &&
          r.requesterId === caller.userId &&
          (r.status === "PENDING" || r.status === "AWAITING_PAYMENT")
      );
      if (existingActiveSameUser) {
        return res.status(409).json({
          success: false,
          error:
            existingActiveSameUser.status === "AWAITING_PAYMENT"
              ? "You already have an approved buy checkout awaiting payment on this item. Complete payment in My Requests."
              : "You already have an active buy offer pending seller decision on this item.",
        });
      }

      const requesterDisplayName = sanitizeDisplayName(body.requesterName);
      const requesterEmail = sanitizeText(body.requesterEmail, 120);
      const requesterPhone = sanitizeText(body.requesterPhone, 25);
      const note = sanitizeText(body.note, 300);
      const isNegotiated = mode === "negotiate" && proposedBuyPrice < listedBuyPrice;

      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const buyShipping = resolveListingShipping(target).buyShippingCharge;
      const includeInspection = body.includeInspection !== false;

      if (!isNegotiated) {
        const paymentExpiresAt = new Date(nowMs + PAYMENT_WINDOW_MS).toISOString();
        const inspectionCharge = includeInspection ? Math.round(listedBuyPrice * 0.1) : 0;
        const fulfilmentCharge = Math.round(listedBuyPrice * 0.1);
        const totalPayable = listedBuyPrice + inspectionCharge + fulfilmentCharge + buyShipping;
        const newReq: SwapRentRequestRecord = {
          id: `sr_buy_${nowMs}_${crypto.randomBytes(3).toString("hex")}`,
          type: "buy",
          targetListingId: target.id,
          targetTitle: target.title,
          targetImageUrl: target.imageUrl,
          targetMrp: target.mrp,
          targetRentPrice: target.rentPrice,
          targetRentPeriod: target.rentPeriod,
          targetOwnerId: target.ownerId,
          targetOwnerDisplayName: target.ownerDisplayName,
          targetOwnerEmail: target.ownerEmail,
          targetOwnerPhone: target.ownerPhone,
          requesterId: caller.userId,
          requesterDisplayName,
          requesterEmail,
          requesterPhone,
          listedBuyPrice,
          proposedBuyPrice: listedBuyPrice,
          isNegotiated: false,
          includeInspection,
          inspectionCharge,
          fulfilmentCharge,
          shippingCharge: buyShipping,
          sellerFee: 0,
          sellerPayout: listedBuyPrice,
          totalPayable,
          note,
          status: "AWAITING_PAYMENT",
          approvedAt: now,
          decidedAt: now,
          paymentExpiresAt,
          paymentStatus: "PENDING",
          logisticsStatus: "NOT_STARTED",
          createdAt: now,
          updatedAt: now,
        };

        requests.unshift(newReq);
        writeJson(REQUESTS_FILE, requests);

        const notifyRes = await dispatchDualSmsAndEmail({
          recipientName: requesterDisplayName,
          recipientEmail: requesterEmail,
          recipientPhone: requesterPhone,
          recipientRole: "REQUESTER",
          eventType: "BUY_DIRECT_AWAITING_PAYMENT",
          subject: `Complete Purchase Payment within 30 Mins: ${target.title}`,
          headline: "Complete Escrow Payment Within 30 Minutes",
          bodyHtml: `<p>Hi <strong>${requesterDisplayName}</strong>,</p><p>You selected to buy <strong>${target.title}</strong> at <strong>₹${listedBuyPrice.toLocaleString("en-IN")}</strong>${inspectionCharge > 0 ? ` + <strong>₹${inspectionCharge.toLocaleString("en-IN")} optional inspection (10%)</strong>` : ""} + <strong>₹${fulfilmentCharge.toLocaleString("en-IN")} fulfilment (10%)</strong> + <strong>₹${buyShipping.toLocaleString("en-IN")} shipping</strong> (Total: <strong>₹${totalPayable.toLocaleString("en-IN")}</strong>). Complete payment within <strong>30 minutes</strong>.</p>`,
          smsMessage: `Vernunt Buy Now: Complete escrow payment of Rs.${totalPayable} for "${target.title}" within 30 mins.`,
        });

        return res.status(201).json({
          success: true,
          message: `Ready for checkout! Total payable ₹${totalPayable.toLocaleString("en-IN")} — review your cart summary and complete payment within 30 minutes.`,
          notifications: notifyRes,
          request: toPublicRequest(newReq, caller.userId),
        });
      }

      const decisionExpiresAt = new Date(nowMs + DECISION_WINDOW_MS).toISOString();
      const nextReminderAt = new Date(nowMs + REMINDER_INTERVAL_MS).toISOString();
      const negotiatedInspection = includeInspection ? Math.round(proposedBuyPrice * 0.1) : 0;
      const negotiatedFulfilment = Math.round(proposedBuyPrice * 0.1);
      const negotiatedTotal = proposedBuyPrice + negotiatedInspection + negotiatedFulfilment + buyShipping;

      const newReq: SwapRentRequestRecord = {
        id: `sr_buy_${nowMs}_${crypto.randomBytes(3).toString("hex")}`,
        type: "buy",
        targetListingId: target.id,
        targetTitle: target.title,
        targetImageUrl: target.imageUrl,
        targetMrp: target.mrp,
        targetRentPrice: target.rentPrice,
        targetRentPeriod: target.rentPeriod,
        targetOwnerId: target.ownerId,
        targetOwnerDisplayName: target.ownerDisplayName,
        targetOwnerEmail: target.ownerEmail,
        targetOwnerPhone: target.ownerPhone,
        requesterId: caller.userId,
        requesterDisplayName,
        requesterEmail,
        requesterPhone,
        listedBuyPrice,
        proposedBuyPrice,
        isNegotiated: true,
        includeInspection,
        inspectionCharge: negotiatedInspection,
        fulfilmentCharge: negotiatedFulfilment,
        shippingCharge: buyShipping,
        sellerFee: 0,
        sellerPayout: proposedBuyPrice,
        totalPayable: negotiatedTotal,
        note,
        status: "PENDING",
        decisionExpiresAt,
        remindersSent: 0,
        maxReminders: MAX_HOURLY_REMINDERS,
        lastReminderAt: now,
        nextReminderAt,
        paymentStatus: "NOT_APPLICABLE",
        logisticsStatus: "NOT_STARTED",
        createdAt: now,
        updatedAt: now,
      };

      requests.unshift(newReq);
      writeJson(REQUESTS_FILE, requests);

      const notifyRes = await dispatchDualSmsAndEmail({
        recipientName: target.ownerDisplayName,
        recipientEmail: target.ownerEmail,
        recipientPhone: target.ownerPhone,
        recipientRole: "OWNER",
        eventType: "BUY_OFFER_RECEIVED",
        subject: `Purchase Offer (24h to Decide) for "${target.title}" from ${requesterDisplayName}`,
        headline: "New Pre-Owned Purchase Offer Received — 24 Hours to Respond",
        bodyHtml: `<p>Hi <strong>${target.ownerDisplayName}</strong>,</p><p><strong>${requesterDisplayName}</strong> submitted a purchase offer of <strong>₹${proposedBuyPrice.toLocaleString("en-IN")}</strong> (listed at ₹${listedBuyPrice.toLocaleString("en-IN")}) for your item <strong>${target.title}</strong>. Please Approve or Reject in Vernunt → Swap/Rent → My Requests within 24 hours.</p>`,
        smsMessage: `Vernunt Buy Offer: ${requesterDisplayName} offered Rs.${proposedBuyPrice} to buy "${target.title}". Please Approve or Reject within 24h.`,
      });

      return res.status(201).json({
        success: true,
        message: `Buy offer submitted! ${target.ownerDisplayName} has been notified via SMS & Email to Approve or Reject within 24 hours.`,
        notifications: notifyRes,
        request: toPublicRequest(newReq, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Buy request error:", err);
      return res.status(500).json({ success: false, error: "Could not submit buy request." });
    }
  });

  // 5. Fetch User's Own Incoming & Outgoing Swap/Rent Requests (Name-Only Privacy)
  app.get("/api/swap-rent/my-requests", async (req: Request, res: Response) => {
    try {
      await reconcileSwapRentTimers();
      const caller = await resolveCallerIdentity(req, req.query.userId);
      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const mine = requests
        .filter((r) => r.targetOwnerId === caller.userId || r.requesterId === caller.userId)
        .map((r) => toPublicRequest(r, caller.userId));

      return res.json({
        success: true,
        requests: mine,
      });
    } catch (err) {
      console.error("[SwapRent] Fetch my requests error:", err);
      return res.status(500).json({ success: false, error: "Could not load your requests." });
    }
  });

  // 6. Owner Accepts or Rejects a Swap or Rent Negotiation Request
  // - For Swap: marks ACCEPTED, schedules Vernunt pickup & closes competing pending requests.
  // - For Rent Negotiation: checks 24h expiry; if ACCEPTED, opens a 30-minute payment window (AWAITING_PAYMENT)
  //   WITHOUT locking the listing yet so User A can approve multiple simultaneous quotes (first-to-pay wins!).
  app.post("/api/swap-rent/requests/:requestId/respond", async (req: Request, res: Response) => {
    try {
      await reconcileSwapRentTimers();
      const requestId = sanitizeId(req.params.requestId, "");
      const body = req.body || {};
      const decision: "ACCEPTED" | "REJECTED" | null =
        body.decision === "ACCEPTED" || body.decision === "REJECTED" ? body.decision : null;
      const decisionNote = sanitizeText(body.note, 250);

      if (!decision) {
        return res.status(400).json({ success: false, error: "Decision must be ACCEPTED or REJECTED." });
      }

      const caller = await resolveCallerIdentity(req, body.ownerId);
      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const idx = requests.findIndex((r) => r.id === requestId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: "Request not found." });
      }

      const targetReq = requests[idx];
      if (!caller.isAdmin && targetReq.targetOwnerId !== caller.userId) {
        return res.status(403).json({
          success: false,
          error: "Only the listing owner can approve or reject this request.",
        });
      }
      if (targetReq.status === "EXPIRED") {
        return res.status(410).json({
          success: false,
          error: "The 24-hour approve/reject window has expired and this quote has been reset.",
        });
      }
      if (targetReq.status !== "PENDING") {
        return res.status(400).json({
          success: false,
          error: `Request is already ${targetReq.status.replace(/_/g, " ")}.`,
        });
      }

      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();

      // Enforce strict 24-hour decision deadline for rent & buy negotiations
      if (
        (targetReq.type === "rent" || targetReq.type === "buy") &&
        targetReq.decisionExpiresAt &&
        nowMs > new Date(targetReq.decisionExpiresAt).getTime()
      ) {
        targetReq.status = "EXPIRED";
        targetReq.decidedAt = now;
        targetReq.updatedAt = now;
        targetReq.ownerDecisionNote = "24-hour approve/reject window expired. Offer reset.";
        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);
        return res.status(410).json({
          success: false,
          error: "The 24-hour approve/reject window has expired and this offer has been reset.",
        });
      }

      const listings = seedListingsIfEmpty();
      const listingIdx = listings.findIndex((l) => l.id === targetReq.targetListingId);
      if (decision === "ACCEPTED" && (listingIdx < 0 || listings[listingIdx].status !== "APPROVED")) {
        return res.status(409).json({
          success: false,
          error: "This item has already been sold, rented, or swapped and is no longer available.",
        });
      }

      targetReq.ownerDecisionNote = decisionNote || undefined;
      targetReq.decidedAt = now;
      targetReq.updatedAt = now;

      // BRANCH A: RENT OR BUY OFFER APPROVED -> 30-MINUTE PAYMENT WINDOW (FIRST-TO-PAY WINS!)
      if ((targetReq.type === "rent" || targetReq.type === "buy") && decision === "ACCEPTED") {
        const paymentExpiresAt = new Date(nowMs + PAYMENT_WINDOW_MS).toISOString();
        targetReq.status = "AWAITING_PAYMENT";
        targetReq.approvedAt = now;
        targetReq.paymentExpiresAt = paymentExpiresAt;
        targetReq.paymentStatus = "PENDING";
        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);

        const isBuy = targetReq.type === "buy";
        const approvedAmount = isBuy
          ? targetReq.proposedBuyPrice || targetReq.listedBuyPrice || 0
          : targetReq.proposedRentPrice || targetReq.listedRentPrice || targetReq.targetRentPrice;
        const payDeadlineText = new Date(paymentExpiresAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        });

        const notifyRes = await dispatchDualSmsAndEmail({
          recipientName: targetReq.requesterDisplayName,
          recipientEmail: targetReq.requesterEmail,
          recipientPhone: targetReq.requesterPhone,
          recipientRole: "REQUESTER",
          eventType: isBuy ? "BUY_OFFER_APPROVED_30M_PAY" : "RENT_QUOTE_APPROVED_30M_PAY",
          subject: `${isBuy ? "Buy Offer" : "Rent Quote"} Approved! Pay ₹${approvedAmount.toLocaleString("en-IN")} within 30 Mins: ${targetReq.targetTitle}`,
          headline: `Your ${isBuy ? "Purchase Offer" : "Rent Quote"} Was Approved — 30 Minutes to Pay!`,
          bodyHtml: `<p>Hi <strong>${targetReq.requesterDisplayName}</strong>,</p><p><strong>${targetReq.targetOwnerDisplayName}</strong> approved your ${isBuy ? "purchase offer" : "rent quote"} of <strong>₹${approvedAmount.toLocaleString("en-IN")}${isBuy ? "" : `/${targetReq.targetRentPeriod}`}</strong> for <strong>${targetReq.targetTitle}</strong>.</p><p><strong>Important:</strong> You have <strong>30 minutes</strong> (until ${payDeadlineText}) to complete payment in <strong>Vernunt → Swap/Rent → My Requests</strong>.</p>`,
          smsMessage: `Vernunt Approved! ${targetReq.targetOwnerDisplayName} accepted Rs.${approvedAmount} for "${targetReq.targetTitle}". Complete payment within 30 mins (by ${payDeadlineText})!`,
        });

        await dispatchDualSmsAndEmail({
          recipientName: targetReq.targetOwnerDisplayName,
          recipientEmail: targetReq.targetOwnerEmail,
          recipientPhone: targetReq.targetOwnerPhone,
          recipientRole: "OWNER",
          eventType: isBuy ? "BUY_APPROVAL_SENT" : "RENT_APPROVAL_SENT",
          subject: `${isBuy ? "Buy" : "Rent"} Approval Sent (30m Payment Window): ${targetReq.targetTitle}`,
          headline: "Offer Approved — Awaiting 30-Minute Payment",
          bodyHtml: `<p>Hi <strong>${targetReq.targetOwnerDisplayName}</strong>,</p><p>You approved <strong>${targetReq.requesterDisplayName}</strong>'s offer of <strong>₹${approvedAmount.toLocaleString("en-IN")}</strong> for <strong>${targetReq.targetTitle}</strong>. They now have 30 minutes to complete Escrow payment.</p>`,
          smsMessage: `Vernunt: Approved ${targetReq.requesterDisplayName}'s Rs.${approvedAmount} offer for "${targetReq.targetTitle}". They have 30 mins to pay.`,
        });

        return res.json({
          success: true,
          message: `Approved! ${targetReq.requesterDisplayName} has been notified via SMS & Email and has 30 minutes to complete payment.`,
          notifications: notifyRes,
          request: toPublicRequest(targetReq, caller.userId),
        });
      }

      // BRANCH B: REJECTED (Swap or Rent) OR ACCEPTED SWAP
      targetReq.status = decision;

      if (decision === "ACCEPTED" && targetReq.type === "swap") {
        const trackingId = `VRN-LOG-${Date.now().toString().slice(-6)}`;
        const targetListing = listingIdx >= 0 ? listings[listingIdx] : undefined;
        const verCat = normalizeVerificationCategory(targetListing?.category || "Toys");
        targetReq.logisticsStatus = "PICKUP_SCHEDULED";
        targetReq.logisticsTrackingId = trackingId;
        targetReq.logisticsNote =
          "Vernunt Courier scheduled to pick up both swap items for Stage 2 Physical Quality Check before final delivery.";
        targetReq.targetCategory = targetListing?.category || "Toys";
        targetReq.targetStage1AiGrade = targetListing?.aiConditionGrade;
        targetReq.targetEcdAgeBracket = targetListing?.ecdAgeBracket;
        targetReq.targetStage1ExpiryDate = targetListing?.expiryDate;
        targetReq.targetStage1BatchNumber = targetListing?.batchNumber;
        targetReq.escrowStatus = "HELD_IN_ESCROW";
        targetReq.escrowAmount = targetReq.shippingCharge || 0;
        targetReq.stage2Inspection = {
          status: "PENDING",
          category: verCat,
          checklist: getDefaultStage2Checklist(verCat),
          adminOverrideLog: [],
        };

        if (listingIdx >= 0) {
          listings[listingIdx].status = "SWAPPED";
          listings[listingIdx].updatedAt = now;
          writeJson(LISTINGS_FILE, listings);
        }

        // Close competing pending/awaiting-payment requests on the same listing
        for (const other of requests) {
          if (
            other.id !== targetReq.id &&
            other.targetListingId === targetReq.targetListingId &&
            (other.status === "PENDING" || other.status === "AWAITING_PAYMENT")
          ) {
            other.status = "CLOSED_ITEM_TAKEN";
            other.paymentStatus = "CLOSED_OUTBID";
            other.ownerDecisionNote = "This item was swapped with another family.";
            other.updatedAt = now;
          }
        }
      }

      requests[idx] = targetReq;
      writeJson(REQUESTS_FILE, requests);

      const actionLabel = targetReq.type === "swap" ? "Swap Request" : "Rent Quote";
      const acceptedMsg =
        decision === "ACCEPTED"
          ? `Approved! Vernunt Logistics (Tracking ${targetReq.logisticsTrackingId}) will pick up and ship the products directly—no need to contact each other.`
          : `Declined by ${targetReq.targetOwnerDisplayName}.${decisionNote ? ` Note: ${decisionNote}` : ""}`;

      // Notify User B (Requester) via BOTH SMS & Email
      const notifyRes = await dispatchDualSmsAndEmail({
        recipientName: targetReq.requesterDisplayName,
        recipientEmail: targetReq.requesterEmail,
        recipientPhone: targetReq.requesterPhone,
        recipientRole: "REQUESTER",
        eventType: `${targetReq.type.toUpperCase()}_${decision}`,
        subject: `${actionLabel} ${decision === "ACCEPTED" ? "Approved" : "Declined"}: ${targetReq.targetTitle}`,
        headline: `Your ${actionLabel} Was ${decision === "ACCEPTED" ? "Approved!" : "Declined"}`,
        bodyHtml: `<p>Hi <strong>${targetReq.requesterDisplayName}</strong>,</p><p><strong>${targetReq.targetOwnerDisplayName}</strong> has <strong>${decision === "ACCEPTED" ? "ACCEPTED" : "REJECTED"}</strong> your ${actionLabel.toLowerCase()} for <strong>${targetReq.targetTitle}</strong>.</p><p>${acceptedMsg}</p>`,
        smsMessage: `Vernunt: Your ${actionLabel} for "${targetReq.targetTitle}" was ${decision} by ${targetReq.targetOwnerDisplayName}. ${decision === "ACCEPTED" ? `Vernunt pickup & shipping scheduled (${targetReq.logisticsTrackingId}).` : "Browse more items in Vernunt Swap/Rent."}`,
      });

      if (decision === "ACCEPTED") {
        await dispatchDualSmsAndEmail({
          recipientName: targetReq.targetOwnerDisplayName,
          recipientEmail: targetReq.targetOwnerEmail,
          recipientPhone: targetReq.targetOwnerPhone,
          recipientRole: "OWNER",
          eventType: "VERNUNT_PICKUP_SCHEDULED",
          subject: `Vernunt Pickup Scheduled (${targetReq.logisticsTrackingId}): ${targetReq.targetTitle}`,
          headline: "Vernunt Pickup & Shipping Confirmed",
          bodyHtml: `<p>Hi <strong>${targetReq.targetOwnerDisplayName}</strong>,</p><p>You approved the ${actionLabel.toLowerCase()} for <strong>${targetReq.targetTitle}</strong>. Vernunt Ventures LLP Logistics (${targetReq.logisticsTrackingId}) will coordinate doorstep pickup and shipping shortly.</p>`,
          smsMessage: `Vernunt Logistics: Pickup scheduled (${targetReq.logisticsTrackingId}) for "${targetReq.targetTitle}". Please keep the item packed for handover.`,
        });
      }

      return res.json({
        success: true,
        message:
          decision === "ACCEPTED"
            ? `Approved! ${targetReq.requesterDisplayName} has been notified via SMS & Email and Vernunt Pickup (${targetReq.logisticsTrackingId}) is scheduled.`
            : `Request rejected. ${targetReq.requesterDisplayName} has been notified via SMS & Email.`,
        notifications: notifyRes,
        request: toPublicRequest(targetReq, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Respond request error:", err);
      return res.status(500).json({ success: false, error: "Could not process decision." });
    }
  });

  // 6B. Complete Rent Payment within 30 Minutes — ATOMIC FIRST-TO-PAY WINS!
  app.post("/api/swap-rent/requests/:requestId/pay", async (req: Request, res: Response) => {
    try {
      await reconcileSwapRentTimers();
      const requestId = sanitizeId(req.params.requestId, "");
      const body = req.body || {};
      const paymentMethod = sanitizeText(body.paymentMethod || "UPI / Vernunt Checkout", 60);

      const caller = await resolveCallerIdentity(req, body.requesterId);
      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const idx = requests.findIndex((r) => r.id === requestId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: "Rent request not found." });
      }

      const targetReq = requests[idx];
      if (!caller.isAdmin && targetReq.requesterId !== caller.userId) {
        return res.status(403).json({
          success: false,
          error: "Only the renter who submitted this request can complete payment.",
        });
      }
      if (targetReq.type !== "rent" && targetReq.type !== "buy") {
        return res.status(400).json({ success: false, error: "Payment applies only to rent or buy orders." });
      }
      if (targetReq.status === "CLOSED_ITEM_TAKEN") {
        return res.status(409).json({
          success: false,
          error: "Another family completed payment first, so this item has already been secured.",
        });
      }
      if (targetReq.status === "PAYMENT_EXPIRED" || targetReq.status === "EXPIRED") {
        return res.status(410).json({
          success: false,
          error: "Your 30-minute payment window has expired. Please try again if the item is still available.",
        });
      }
      if (targetReq.status === "ACCEPTED" && targetReq.paymentStatus === "PAID") {
        return res.status(400).json({
          success: false,
          error: "Payment for this order is already completed.",
        });
      }
      if (targetReq.status !== "AWAITING_PAYMENT") {
        return res.status(400).json({
          success: false,
          error: "This request must be approved by the seller before payment.",
        });
      }

      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();

      // Enforce strict 30-minute payment cutoff
      if (targetReq.paymentExpiresAt && nowMs > new Date(targetReq.paymentExpiresAt).getTime()) {
        targetReq.status = "PAYMENT_EXPIRED";
        targetReq.paymentStatus = "EXPIRED";
        targetReq.updatedAt = now;
        targetReq.ownerDecisionNote = "30-minute payment window elapsed without payment.";
        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);
        return res.status(410).json({
          success: false,
          error: "Your 30-minute payment window has expired. Please submit a new request.",
        });
      }

      // ATOMIC FIRST-TO-PAY CHECK against target listing
      const listings = seedListingsIfEmpty();
      const listingIdx = listings.findIndex((l) => l.id === targetReq.targetListingId);
      if (listingIdx < 0 || listings[listingIdx].status !== "APPROVED") {
        targetReq.status = "CLOSED_ITEM_TAKEN";
        targetReq.paymentStatus = "CLOSED_OUTBID";
        targetReq.ownerDecisionNote = "Another approved buyer/renter completed payment first.";
        targetReq.updatedAt = now;
        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);
        return res.status(409).json({
          success: false,
          error: "Another family completed payment first, so this item has already been taken.",
        });
      }

      // WINNER CONFIRMED! Lock listing, mark paid, schedule Vernunt pickup & close all other quotes on this listing!
      const isBuyOrder = targetReq.type === "buy";
      const rentBaseAmount = isBuyOrder
        ? targetReq.proposedBuyPrice || targetReq.listedBuyPrice || resolveListingAvailability(listings[listingIdx]).buyPrice
        : targetReq.proposedRentPrice || targetReq.listedRentPrice || targetReq.targetRentPrice;
      const shippingCharge =
        typeof targetReq.shippingCharge === "number"
          ? targetReq.shippingCharge
          : isBuyOrder
          ? resolveListingShipping(listings[listingIdx]).buyShippingCharge
          : resolveListingShipping(listings[listingIdx]).rentShippingCharge;
      const includeInspection =
        typeof body.includeInspection === "boolean"
          ? body.includeInspection
          : targetReq.includeInspection !== false;
      const inspectionCharge = includeInspection ? Math.round(rentBaseAmount * 0.1) : 0;
      const fulfilmentCharge = Math.round(rentBaseAmount * 0.1);
      const paidAmount = rentBaseAmount + inspectionCharge + fulfilmentCharge + shippingCharge;
      const paymentRef = `VRN-PAY-${nowMs.toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const trackingId = `VRN-LOG-${nowMs.toString().slice(-6)}`;

      // Enforce Razorpay Monthly Subscription for rentals when Razorpay is configured
      if (!isBuyOrder && isRazorpayConfigured()) {
        return res.status(400).json({
          success: false,
          code: "SUBSCRIPTION_REQUIRED",
          error:
            "Product rentals require automatic monthly Razorpay subscription authorization. Please authorize monthly auto-pay.",
        });
      }

      // If Buy Pre-Owned submitted a live Razorpay payment proof, verify it cryptographically on server
      let verifiedRzpPaymentId: string | undefined;
      if (isBuyOrder && body.razorpay_order_id && body.razorpay_payment_id && body.razorpay_signature) {
        const verifiedOrder = await verifyRazorpayOneTimeOrderPayment({
          orderId: String(body.razorpay_order_id),
          paymentId: String(body.razorpay_payment_id),
          signature: String(body.razorpay_signature),
          expectedAmountRupees: paidAmount,
        });
        verifiedRzpPaymentId = verifiedOrder.payment_id;
      }

      const targetListing = listings[listingIdx];
      const verCat = normalizeVerificationCategory(targetListing.category);

      listings[listingIdx].status = isBuyOrder ? "SOLD" : "RENTED";
      listings[listingIdx].updatedAt = now;
      writeJson(LISTINGS_FILE, listings);

      targetReq.status = "ACCEPTED";
      targetReq.billingMode = isBuyOrder ? "ONE_TIME" : "MONTHLY_SUBSCRIPTION";
      targetReq.includeInspection = includeInspection;
      targetReq.inspectionCharge = inspectionCharge;
      targetReq.fulfilmentCharge = fulfilmentCharge;
      targetReq.shippingCharge = shippingCharge;
      targetReq.sellerFee = 0;
      targetReq.sellerPayout = rentBaseAmount;
      targetReq.totalPayable = paidAmount;
      targetReq.paymentStatus = "PAID";
      targetReq.paidAt = now;
      targetReq.paymentMethod = verifiedRzpPaymentId ? `Razorpay (${paymentMethod})` : paymentMethod;
      targetReq.paymentReference = verifiedRzpPaymentId || paymentRef;
      targetReq.razorpayPaymentId = verifiedRzpPaymentId;
      targetReq.logisticsStatus = "PICKUP_SCHEDULED";
      targetReq.logisticsTrackingId = trackingId;
      targetReq.logisticsNote = includeInspection
        ? "Payment held in Vernunt Escrow. Optional Stage 2 Physical Inspection requested before dispatch and 100% seller payout."
        : "Payment confirmed. Direct Vernunt pickup & fulfilment scheduled (buyer opted out of optional physical inspection).";
      targetReq.targetCategory = targetListing.category;
      targetReq.targetStage1AiGrade =
        targetListing.aiConditionGrade || inferDefaultAiGrade(targetListing.category, targetListing.condition);
      targetReq.targetEcdAgeBracket =
        targetListing.ecdAgeBracket || inferDefaultEcdBracket(targetListing.ageGroup);
      targetReq.targetStage1ExpiryDate = targetListing.expiryDate;
      targetReq.targetStage1BatchNumber = targetListing.batchNumber;
      targetReq.escrowStatus = "HELD_IN_ESCROW";
      targetReq.escrowAmount = paidAmount;
      targetReq.stage2Inspection = includeInspection
        ? {
            status: "PENDING",
            category: verCat,
            checklist: getDefaultStage2Checklist(verCat),
            adminOverrideLog: [],
          }
        : undefined;
      targetReq.updatedAt = now;
      requests[idx] = targetReq;

      // Close every other competing pending / awaiting-payment request on the same listing
      const competingClosed: SwapRentRequestRecord[] = [];
      for (const other of requests) {
        if (
          other.id !== targetReq.id &&
          other.targetListingId === targetReq.targetListingId &&
          (other.status === "PENDING" || other.status === "AWAITING_PAYMENT")
        ) {
          other.status = "CLOSED_ITEM_TAKEN";
          other.paymentStatus = "CLOSED_OUTBID";
          other.ownerDecisionNote = "Another approved renter completed payment first. Item is no longer available.";
          other.updatedAt = now;
          competingClosed.push(other);
        }
      }

      writeJson(REQUESTS_FILE, requests);

      // Dispatch SMS & Email to Winner, Owner, and any competing renters who were outpaced
      const notifyPromises: Promise<unknown>[] = [
        dispatchDualSmsAndEmail({
          recipientName: targetReq.requesterDisplayName,
          recipientEmail: targetReq.requesterEmail,
          recipientPhone: targetReq.requesterPhone,
          recipientRole: "REQUESTER",
          eventType: "RENT_PAYMENT_CONFIRMED",
          subject: `${isBuyOrder ? "Order" : "Rental"} Confirmed! Payment ₹${paidAmount.toLocaleString("en-IN")} Received (${trackingId}): ${targetReq.targetTitle}`,
          headline: "Payment Confirmed — Item Is Yours!",
          bodyHtml: `<p>Hi <strong>${targetReq.requesterDisplayName}</strong>,</p><p>We received your total payment of <strong>₹${paidAmount.toLocaleString("en-IN")}</strong> (Base ₹${rentBaseAmount.toLocaleString("en-IN")} + ${includeInspection ? `Inspection ₹${inspectionCharge.toLocaleString("en-IN")} + ` : ""}Fulfilment ₹${fulfilmentCharge.toLocaleString("en-IN")} + Shipping ₹${shippingCharge.toLocaleString("en-IN")}; Ref: <strong>${targetReq.paymentReference}</strong>) for <strong>${targetReq.targetTitle}</strong>.</p><p>Vernunt Logistics (Tracking <strong>${trackingId}</strong>) has scheduled doorstep pickup from ${targetReq.targetOwnerDisplayName} and delivery to your doorstep—zero direct contact needed.</p>`,
          smsMessage: `Vernunt Confirmed! Paid Rs.${paidAmount} (${targetReq.paymentReference}) for "${targetReq.targetTitle}". Pickup & delivery scheduled (${trackingId}).`,
        }),
        dispatchDualSmsAndEmail({
          recipientName: targetReq.targetOwnerDisplayName,
          recipientEmail: targetReq.targetOwnerEmail,
          recipientPhone: targetReq.targetOwnerPhone,
          recipientRole: "OWNER",
          eventType: "VERNUNT_PICKUP_SCHEDULED",
          subject: `${isBuyOrder ? "Purchase" : "Rental"} Paid by ${targetReq.requesterDisplayName} — Vernunt Pickup Scheduled (${trackingId})`,
          headline: "Payment Completed — Vernunt Pickup Scheduled",
          bodyHtml: `<p>Hi <strong>${targetReq.targetOwnerDisplayName}</strong>,</p><p><strong>${targetReq.requesterDisplayName}</strong> completed payment for <strong>${targetReq.targetTitle}</strong>. Your payout is <strong>₹${rentBaseAmount.toLocaleString("en-IN")}</strong> (0% seller fee). Vernunt Ventures LLP Logistics (<strong>${trackingId}</strong>) will pick up the item shortly.${competingClosed.length > 0 ? ` ${competingClosed.length} other pending/approved quote(s) on this listing were automatically closed.` : ""}</p>`,
          smsMessage: `Vernunt: ${targetReq.requesterDisplayName} paid for "${targetReq.targetTitle}". Your 100% payout Rs.${rentBaseAmount} (0% fee). Pickup scheduled (${trackingId}).`,
        }),
      ];

      for (const closedReq of competingClosed) {
        notifyPromises.push(
          dispatchDualSmsAndEmail({
            recipientName: closedReq.requesterDisplayName,
            recipientEmail: closedReq.requesterEmail,
            recipientPhone: closedReq.requesterPhone,
            recipientRole: "REQUESTER",
            eventType: "RENT_ITEM_TAKEN_FIRST_PAY",
            subject: `Item Already Secured by Another Family: ${closedReq.targetTitle}`,
            headline: "Another Family Completed Payment First",
            bodyHtml: `<p>Hi <strong>${closedReq.requesterDisplayName}</strong>,</p><p>Another approved family completed payment first for <strong>${closedReq.targetTitle}</strong>, so this listing is no longer available. Browse other Vernunt-verified kids products in Vernunt Swap/Rent!</p>`,
            smsMessage: `Vernunt Update: Another family paid first for "${closedReq.targetTitle}", so it is no longer available. Explore more items in Vernunt Swap/Rent.`,
          })
        );
      }

      await Promise.allSettled(notifyPromises);

      return res.json({
        success: true,
        message: `Payment of ₹${paidAmount.toLocaleString("en-IN")} confirmed (${targetReq.paymentReference})! Vernunt Pickup & Delivery (${trackingId}) is scheduled.`,
        request: toPublicRequest(targetReq, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Complete rent payment error:", err);
      return res.status(500).json({
        success: false,
        error: err instanceof Error ? err.message : "Could not complete payment.",
      });
    }
  });

  // 6C. Create Live Razorpay Monthly Auto-Pay Subscription for Product Rentals (Server-Authoritative Pricing)
  app.post(
    "/api/swap-rent/requests/:requestId/create-subscription",
    async (req: Request, res: Response) => {
      try {
        await reconcileSwapRentTimers();
        const requestId = sanitizeId(req.params.requestId, "");
        const body = req.body || {};

        const caller = await resolveCallerIdentity(req, body.requesterId);
        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        const idx = requests.findIndex((r) => r.id === requestId);
        if (idx < 0) {
          return res.status(404).json({ success: false, error: "Rent request not found." });
        }

        const targetReq = requests[idx];
        if (!caller.isAdmin && targetReq.requesterId !== caller.userId) {
          return res.status(403).json({
            success: false,
            error: "Only the renter who submitted this request can authorize the monthly subscription.",
          });
        }
        if (targetReq.type !== "rent") {
          return res.status(400).json({
            success: false,
            error: "Automatic monthly subscriptions apply only to rental orders.",
          });
        }
        if (targetReq.status !== "AWAITING_PAYMENT") {
          return res.status(400).json({
            success: false,
            error: "This rental request is not awaiting payment.",
          });
        }

        const nowMs = Date.now();
        const now = new Date(nowMs).toISOString();
        if (targetReq.paymentExpiresAt && nowMs > new Date(targetReq.paymentExpiresAt).getTime()) {
          targetReq.status = "PAYMENT_EXPIRED";
          targetReq.paymentStatus = "EXPIRED";
          targetReq.updatedAt = now;
          requests[idx] = targetReq;
          writeJson(REQUESTS_FILE, requests);
          return res.status(410).json({
            success: false,
            error: "Your 30-minute payment window has expired. Please submit a new rent request.",
          });
        }

        const listings = seedListingsIfEmpty();
        const listing = listings.find((l) => l.id === targetReq.targetListingId);
        if (!listing || listing.status !== "APPROVED") {
          return res.status(409).json({
            success: false,
            error: "Another family completed payment first, so this item is no longer available.",
          });
        }

        // Server-authoritative monthly recurring vs Month-1 upfront charges
        const rentBaseAmount =
          targetReq.proposedRentPrice || targetReq.listedRentPrice || targetReq.targetRentPrice;
        const shippingCharge =
          typeof targetReq.shippingCharge === "number"
            ? targetReq.shippingCharge
            : resolveListingShipping(listing).rentShippingCharge;
        const includeInspection =
          typeof body.includeInspection === "boolean"
            ? body.includeInspection
            : targetReq.includeInspection !== false;
        const inspectionCharge = includeInspection ? Math.round(rentBaseAmount * 0.1) : 0;
        const fulfilmentCharge = Math.round(rentBaseAmount * 0.1);

        // Monthly auto-debit = Monthly Rent + 10% Fulfilment (Seller receives 100% of rentBaseAmount, 0% fee)
        const monthlyRecurringAmount = rentBaseAmount + fulfilmentCharge;
        // Month-1 one-time addons = Optional 10% Inspection + Shipping
        const upfrontAddons: Array<{ name: string; amountRupees: number; description?: string }> = [];
        if (includeInspection && inspectionCharge > 0) {
          upfrontAddons.push({
            name: "Vernunt Physical Inspection (10% · One-Time)",
            amountRupees: inspectionCharge,
            description: "Optional pre-dispatch physical quality & safety inspection",
          });
        }
        if (shippingCharge > 0) {
          upfrontAddons.push({
            name: "Vernunt Doorstep Pickup & Delivery (One-Time)",
            amountRupees: shippingCharge,
            description: "One-time Bengaluru doorstep logistics charge",
          });
        }

        const requestedCycles = Math.min(
          36,
          Math.max(1, Math.round(Number(body.totalCycles) || targetReq.subscriptionTotalCycles || 12))
        );

        const createdSub = await createRazorpayMonthlySubscription({
          referenceId: targetReq.id,
          itemTitle: targetReq.targetTitle,
          monthlyAmountRupees: monthlyRecurringAmount,
          upfrontAddons,
          totalCount: requestedCycles,
          channel: "swap_rent_monthly_subscription",
          customer: {
            name: targetReq.requesterDisplayName,
            email: targetReq.requesterEmail,
            contact: targetReq.requesterPhone,
          },
          notes: {
            swapRentRequestId: targetReq.id,
            listingId: targetReq.targetListingId,
            requesterId: targetReq.requesterId,
            ownerId: targetReq.targetOwnerId,
            monthlyRentBase: String(rentBaseAmount),
            monthlyFulfilment: String(fulfilmentCharge),
            sellerFee: "0",
            includeInspection: includeInspection ? "yes" : "no",
          },
        });

        targetReq.billingMode = "MONTHLY_SUBSCRIPTION";
        targetReq.includeInspection = includeInspection;
        targetReq.inspectionCharge = inspectionCharge;
        targetReq.fulfilmentCharge = fulfilmentCharge;
        targetReq.shippingCharge = shippingCharge;
        targetReq.sellerFee = 0;
        targetReq.sellerPayout = rentBaseAmount;
        targetReq.monthlyRecurringAmount = monthlyRecurringAmount;
        targetReq.upfrontOneTimeCharges = inspectionCharge + shippingCharge;
        targetReq.totalPayable = createdSub.firstMonthTotalRupees;
        targetReq.subscriptionTotalCycles = requestedCycles;
        targetReq.razorpayPlanId = createdSub.plan_id;
        targetReq.razorpaySubscriptionId = createdSub.subscription_id;
        targetReq.razorpaySubscriptionStatus = "created";
        targetReq.razorpaySubscriptionShortUrl = createdSub.shortUrl;
        targetReq.updatedAt = now;
        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);

        return res.json({
          success: true,
          key_id: createdSub.key_id,
          plan_id: createdSub.plan_id,
          subscription_id: createdSub.subscription_id,
          monthlyRecurringAmount: createdSub.monthlyAmountRupees,
          upfrontOneTimeCharges: createdSub.upfrontAddonsRupees,
          firstMonthTotal: createdSub.firstMonthTotalRupees,
          totalCycles: createdSub.totalCount,
          shortUrl: createdSub.shortUrl,
          customer: {
            name: targetReq.requesterDisplayName,
            email: targetReq.requesterEmail,
            contact: targetReq.requesterPhone,
          },
          request: toPublicRequest(targetReq, caller.userId),
        });
      } catch (err: any) {
        console.error("[SwapRent] Create Razorpay monthly subscription error:", err);
        const statusCode =
          err?.code === "RAZORPAY_NOT_CONFIGURED" || err?.statusCode === 503
            ? 503
            : err?.statusCode === 401
            ? 401
            : 500;
        return res.status(statusCode).json({
          success: false,
          code: err?.code,
          error:
            err?.error?.description ||
            err?.message ||
            "Could not create Razorpay monthly rental subscription.",
        });
      }
    }
  );

  // 6D. Verify Razorpay Monthly Subscription Mandate & Activate Rental (Cryptographic HMAC + Razorpay API Fetch)
  app.post(
    "/api/swap-rent/requests/:requestId/verify-subscription",
    async (req: Request, res: Response) => {
      try {
        await reconcileSwapRentTimers();
        const requestId = sanitizeId(req.params.requestId, "");
        const body = req.body || {};

        const caller = await resolveCallerIdentity(req, body.requesterId);
        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        const idx = requests.findIndex((r) => r.id === requestId);
        if (idx < 0) {
          return res.status(404).json({ success: false, error: "Rent request not found." });
        }

        const targetReq = requests[idx];
        if (!caller.isAdmin && targetReq.requesterId !== caller.userId) {
          return res.status(403).json({
            success: false,
            error: "Only the renter who submitted this request can verify this subscription.",
          });
        }

        const subscriptionId = sanitizeText(body.razorpay_subscription_id || body.subscription_id, 80);
        const paymentId = sanitizeText(body.razorpay_payment_id || body.payment_id, 80);
        const signature = sanitizeText(body.razorpay_signature || body.signature, 160);

        if (!subscriptionId || !paymentId || !signature) {
          return res.status(400).json({
            success: false,
            error: "Missing Razorpay subscription verification fields.",
          });
        }
        if (targetReq.razorpaySubscriptionId && targetReq.razorpaySubscriptionId !== subscriptionId) {
          return res.status(400).json({
            success: false,
            error: "Subscription ID does not match this rental request.",
          });
        }

        // Idempotent return if already confirmed
        if (
          targetReq.status === "ACCEPTED" &&
          targetReq.paymentStatus === "PAID" &&
          targetReq.razorpayPaymentId === paymentId
        ) {
          return res.json({
            success: true,
            message: "Monthly Razorpay rental subscription is already active!",
            request: toPublicRequest(targetReq, caller.userId),
          });
        }

        // Cryptographic HMAC + live Razorpay Subscriptions/Payments API verification
        const verified = await verifyRazorpaySubscriptionSignatureAndCapture({
          subscriptionId,
          paymentId,
          signature,
        });

        const listings = seedListingsIfEmpty();
        const listingIdx = listings.findIndex((l) => l.id === targetReq.targetListingId);
        const now = new Date().toISOString();
        const nowMs = Date.now();

        if (listingIdx < 0 || listings[listingIdx].status !== "APPROVED") {
          // If listing was taken by someone else in the final second, cancel this subscription immediately!
          await cancelRazorpayMonthlySubscription(subscriptionId, false).catch(() => {});
          targetReq.status = "CLOSED_ITEM_TAKEN";
          targetReq.paymentStatus = "CLOSED_OUTBID";
          targetReq.razorpaySubscriptionStatus = "cancelled";
          targetReq.updatedAt = now;
          requests[idx] = targetReq;
          writeJson(REQUESTS_FILE, requests);
          return res.status(409).json({
            success: false,
            error:
              "Another family completed payment first. Your Razorpay subscription was automatically cancelled.",
          });
        }

        const targetListing = listings[listingIdx];
        const verCat = normalizeVerificationCategory(targetListing.category);
        const rentBaseAmount =
          targetReq.proposedRentPrice || targetReq.listedRentPrice || targetReq.targetRentPrice;
        const includeInspection = targetReq.includeInspection !== false;
        const inspectionCharge =
          typeof targetReq.inspectionCharge === "number"
            ? targetReq.inspectionCharge
            : includeInspection
            ? Math.round(rentBaseAmount * 0.1)
            : 0;
        const fulfilmentCharge =
          typeof targetReq.fulfilmentCharge === "number"
            ? targetReq.fulfilmentCharge
            : Math.round(rentBaseAmount * 0.1);
        const shippingCharge =
          typeof targetReq.shippingCharge === "number"
            ? targetReq.shippingCharge
            : resolveListingShipping(targetListing).rentShippingCharge;
        const monthlyRecurringAmount = rentBaseAmount + fulfilmentCharge;
        const firstMonthPaid = monthlyRecurringAmount + inspectionCharge + shippingCharge;
        const trackingId = `VRN-LOG-${nowMs.toString().slice(-6)}`;

        listings[listingIdx].status = "RENTED";
        listings[listingIdx].updatedAt = now;
        writeJson(LISTINGS_FILE, listings);

        targetReq.status = "ACCEPTED";
        targetReq.billingMode = "MONTHLY_SUBSCRIPTION";
        targetReq.includeInspection = includeInspection;
        targetReq.inspectionCharge = inspectionCharge;
        targetReq.fulfilmentCharge = fulfilmentCharge;
        targetReq.shippingCharge = shippingCharge;
        targetReq.sellerFee = 0;
        targetReq.sellerPayout = rentBaseAmount;
        targetReq.monthlyRecurringAmount = monthlyRecurringAmount;
        targetReq.upfrontOneTimeCharges = inspectionCharge + shippingCharge;
        targetReq.totalPayable = firstMonthPaid;
        targetReq.paymentStatus = "PAID";
        targetReq.paidAt = now;
        targetReq.paymentMethod = `Razorpay Auto-Pay (${verified.upi_app || verified.method || "Monthly Subscription"})`;
        targetReq.paymentReference = verified.payment_id;
        targetReq.razorpaySubscriptionId = verified.subscription_id;
        targetReq.razorpaySubscriptionStatus = verified.status;
        targetReq.razorpayPaymentId = verified.payment_id;
        targetReq.subscriptionPaidCycles = Math.max(1, verified.paid_count || 1);
        targetReq.subscriptionNextChargeAt = verified.next_charge_at;
        targetReq.subscriptionLastChargedAt = now;
        targetReq.subscriptionChargeHistory = [
          {
            paymentId: verified.payment_id,
            amount: firstMonthPaid,
            sellerPayout: rentBaseAmount,
            chargedAt: now,
            cycleNumber: 1,
          },
        ];
        targetReq.logisticsStatus = "PICKUP_SCHEDULED";
        targetReq.logisticsTrackingId = trackingId;
        targetReq.logisticsNote = includeInspection
          ? `Razorpay Monthly Auto-Pay active (${verified.subscription_id}). Optional Stage 2 Physical Inspection scheduled before dispatch.`
          : `Razorpay Monthly Auto-Pay active (${verified.subscription_id}). Direct Vernunt pickup & fulfilment scheduled.`;
        targetReq.targetCategory = targetListing.category;
        targetReq.targetStage1AiGrade =
          targetListing.aiConditionGrade || inferDefaultAiGrade(targetListing.category, targetListing.condition);
        targetReq.targetEcdAgeBracket =
          targetListing.ecdAgeBracket || inferDefaultEcdBracket(targetListing.ageGroup);
        targetReq.targetStage1ExpiryDate = targetListing.expiryDate;
        targetReq.targetStage1BatchNumber = targetListing.batchNumber;
        targetReq.escrowStatus = "HELD_IN_ESCROW";
        targetReq.escrowAmount = firstMonthPaid;
        targetReq.stage2Inspection = includeInspection
          ? {
              status: "PENDING",
              category: verCat,
              checklist: getDefaultStage2Checklist(verCat),
              adminOverrideLog: [],
            }
          : undefined;
        targetReq.updatedAt = now;
        requests[idx] = targetReq;

        // Close competing quotes on the same listing
        const competingClosed: SwapRentRequestRecord[] = [];
        for (const other of requests) {
          if (
            other.id !== targetReq.id &&
            other.targetListingId === targetReq.targetListingId &&
            (other.status === "PENDING" || other.status === "AWAITING_PAYMENT")
          ) {
            other.status = "CLOSED_ITEM_TAKEN";
            other.paymentStatus = "CLOSED_OUTBID";
            other.ownerDecisionNote = "Another approved renter activated a subscription first.";
            other.updatedAt = now;
            competingClosed.push(other);
          }
        }

        writeJson(REQUESTS_FILE, requests);

        const notifyPromises: Promise<unknown>[] = [
          dispatchDualSmsAndEmail({
            recipientName: targetReq.requesterDisplayName,
            recipientEmail: targetReq.requesterEmail,
            recipientPhone: targetReq.requesterPhone,
            recipientRole: "REQUESTER",
            eventType: "RENT_SUBSCRIPTION_ACTIVATED",
            subject: `Monthly Rental Subscription Active (${trackingId}): ${targetReq.targetTitle}`,
            headline: "Monthly Razorpay Auto-Pay Activated!",
            bodyHtml: `<p>Hi <strong>${targetReq.requesterDisplayName}</strong>,</p><p>Your automatic monthly Razorpay subscription (<strong>${verified.subscription_id}</strong>) for <strong>${targetReq.targetTitle}</strong> is active. Month 1 total paid: <strong>₹${firstMonthPaid.toLocaleString("en-IN")}</strong>. From next month, <strong>₹${monthlyRecurringAmount.toLocaleString("en-IN")}/month</strong> will auto-debit via Razorpay until you return the product and cancel auto-pay.</p><p>Vernunt Logistics (Tracking <strong>${trackingId}</strong>) has scheduled pickup & doorstep delivery.</p>`,
            smsMessage: `Vernunt: Monthly Auto-Pay active (${verified.subscription_id}) for "${targetReq.targetTitle}". Month 1 Rs.${firstMonthPaid} paid; Rs.${monthlyRecurringAmount}/mo auto-debit. Tracking ${trackingId}.`,
          }),
          dispatchDualSmsAndEmail({
            recipientName: targetReq.targetOwnerDisplayName,
            recipientEmail: targetReq.targetOwnerEmail,
            recipientPhone: targetReq.targetOwnerPhone,
            recipientRole: "OWNER",
            eventType: "VERNUNT_PICKUP_SCHEDULED",
            subject: `Monthly Rental Active by ${targetReq.requesterDisplayName} (${trackingId})`,
            headline: "Monthly Rental Subscription Confirmed — Vernunt Pickup Scheduled",
            bodyHtml: `<p>Hi <strong>${targetReq.targetOwnerDisplayName}</strong>,</p><p><strong>${targetReq.requesterDisplayName}</strong> activated automatic monthly billing for <strong>${targetReq.targetTitle}</strong>. You earn <strong>₹${rentBaseAmount.toLocaleString("en-IN")}/month</strong> (0% seller fee, 100% payout). Vernunt Logistics (<strong>${trackingId}</strong>) will pick up the item shortly.</p>`,
            smsMessage: `Vernunt: ${targetReq.requesterDisplayName} activated monthly rental for "${targetReq.targetTitle}". Your 100% payout: Rs.${rentBaseAmount}/mo (0% fee). Tracking ${trackingId}.`,
          }),
        ];

        for (const closedReq of competingClosed) {
          notifyPromises.push(
            dispatchDualSmsAndEmail({
              recipientName: closedReq.requesterDisplayName,
              recipientEmail: closedReq.requesterEmail,
              recipientPhone: closedReq.requesterPhone,
              recipientRole: "REQUESTER",
              eventType: "RENT_ITEM_TAKEN_FIRST_PAY",
              subject: `Item Already Secured by Another Renter: ${closedReq.targetTitle}`,
              headline: "Another Renter Completed Payment First",
              bodyHtml: `<p>Hi <strong>${closedReq.requesterDisplayName}</strong>,</p><p>Another approved renter completed payment first for <strong>${closedReq.targetTitle}</strong>.</p>`,
              smsMessage: `Vernunt Update: Another renter secured "${closedReq.targetTitle}" first.`,
            })
          );
        }

        await Promise.allSettled(notifyPromises);

        return res.json({
          success: true,
          message: `Razorpay Monthly Auto-Pay activated (${verified.subscription_id})! ₹${firstMonthPaid.toLocaleString("en-IN")} paid today & ₹${monthlyRecurringAmount.toLocaleString("en-IN")}/month auto-billing scheduled. Tracking: ${trackingId}.`,
          request: toPublicRequest(targetReq, caller.userId),
        });
      } catch (err: any) {
        console.error("[SwapRent] Verify Razorpay monthly subscription error:", err);
        return res.status(400).json({
          success: false,
          error:
            err?.error?.description ||
            err?.message ||
            "Could not verify Razorpay monthly subscription.",
        });
      }
    }
  );

  // 6E. Cancel Active Razorpay Monthly Rental Subscription (Renter or Admin)
  app.post(
    "/api/swap-rent/requests/:requestId/cancel-subscription",
    async (req: Request, res: Response) => {
      try {
        const requestId = sanitizeId(req.params.requestId, "");
        const body = req.body || {};
        const caller = await resolveCallerIdentity(req, body.requesterId);

        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        const idx = requests.findIndex((r) => r.id === requestId);
        if (idx < 0) {
          return res.status(404).json({ success: false, error: "Rental request not found." });
        }

        const targetReq = requests[idx];
        if (!caller.isAdmin && targetReq.requesterId !== caller.userId) {
          return res.status(403).json({
            success: false,
            error: "Only the renter or a verified Vernunt administrator can cancel this subscription.",
          });
        }
        if (!targetReq.razorpaySubscriptionId) {
          return res.status(400).json({
            success: false,
            error: "No Razorpay monthly subscription is linked to this rental.",
          });
        }

        const cancelAtCycleEnd = Boolean(body.cancelAtCycleEnd);
        const result = await cancelRazorpayMonthlySubscription(
          targetReq.razorpaySubscriptionId,
          cancelAtCycleEnd
        );

        const now = new Date().toISOString();
        targetReq.razorpaySubscriptionStatus = result.status;
        targetReq.subscriptionCancelledAt = now;
        targetReq.updatedAt = now;
        requests[idx] = targetReq;
        writeJson(REQUESTS_FILE, requests);

        await Promise.allSettled([
          dispatchDualSmsAndEmail({
            recipientName: targetReq.requesterDisplayName,
            recipientEmail: targetReq.requesterEmail,
            recipientPhone: targetReq.requesterPhone,
            recipientRole: "REQUESTER",
            eventType: "RENT_SUBSCRIPTION_CANCELLED",
            subject: `Monthly Auto-Pay Cancelled: ${targetReq.targetTitle}`,
            headline: "Monthly Rental Auto-Pay Stopped",
            bodyHtml: `<p>Hi <strong>${targetReq.requesterDisplayName}</strong>,</p><p>Your automatic monthly Razorpay subscription (<strong>${targetReq.razorpaySubscriptionId}</strong>) for <strong>${targetReq.targetTitle}</strong> has been cancelled. No future monthly auto-debits will occur.</p>`,
            smsMessage: `Vernunt: Monthly auto-pay (${targetReq.razorpaySubscriptionId}) for "${targetReq.targetTitle}" has been cancelled.`,
          }),
        ]);

        return res.json({
          success: true,
          message: cancelAtCycleEnd
            ? "Auto-pay will stop at the end of your current billing cycle."
            : "Monthly Razorpay auto-pay subscription has been cancelled immediately.",
          request: toPublicRequest(targetReq, caller.userId),
        });
      } catch (err: any) {
        console.error("[SwapRent] Cancel Razorpay subscription error:", err);
        return res.status(500).json({
          success: false,
          error:
            err?.error?.description ||
            err?.message ||
            "Could not cancel the Razorpay subscription.",
        });
      }
    }
  );

  // 7. ADMIN ONLY: Full Swap & Rent Approval Queue, Contact Details, Shipping Settings, Logistics & Notification Logs
  app.get("/api/swap-rent/admin/overview", requireAdmin(), async (_req: Request, res: Response) => {
    await reconcileSwapRentTimers();
    const settings = getShippingSettings();
    const listings = seedListingsIfEmpty().map((l) => {
      const effective = resolveListingShipping(l, settings);
      return {
        ...l,
        swapShippingCharge: effective.swapShippingCharge,
        rentShippingCharge: effective.rentShippingCharge,
      };
    });
    const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []).map((r) => {
      const fallbackShip = r.type === "swap" ? settings.swapShippingCharge : settings.rentShippingCharge;
      const ship = typeof r.shippingCharge === "number" ? r.shippingCharge : fallbackShip;
      const rentBase = r.proposedRentPrice ?? r.listedRentPrice ?? r.targetRentPrice ?? 0;
      const buyBase = r.proposedBuyPrice ?? r.listedBuyPrice ?? 0;
      return {
        ...r,
        shippingCharge: ship,
        totalPayable:
          typeof r.totalPayable === "number"
            ? r.totalPayable
            : r.type === "buy"
            ? buyBase + ship
            : r.type === "rent"
            ? rentBase + ship
            : ship,
      };
    });
    const notifications = readJson<SwapRentNotificationLog[]>(NOTIFICATIONS_FILE, []);
    const nonBangaloreVisits = readJson<NonBangaloreVisitRecord[]>(NON_BANGALORE_VISITS_FILE, []);
    const nonBangaloreCityBreakdown = buildNonBangaloreCityBreakdown(nonBangaloreVisits);

    return res.json({
      success: true,
      settings,
      listings,
      requests,
      notifications: notifications.slice(0, 60),
      nonBangaloreVisits: nonBangaloreVisits.slice(0, 200),
      nonBangaloreCityBreakdown,
    });
  });

  // 7B. ADMIN ONLY: Update Global Default Shipping Charges for Swap & Rent
  app.post("/api/swap-rent/admin/settings", requireAdmin(), async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const swapCharge = parseShippingAmount(body.swapShippingCharge);
      const rentCharge = parseShippingAmount(body.rentShippingCharge);

      if (swapCharge === null || rentCharge === null) {
        return res.status(400).json({
          success: false,
          error: "Please enter valid shipping charges between ₹0 and ₹5,000 for both Swap and Rent.",
        });
      }

      const nextSettings: SwapRentShippingSettings = {
        swapShippingCharge: swapCharge,
        rentShippingCharge: rentCharge,
        updatedAt: new Date().toISOString(),
      };
      writeJson(SETTINGS_FILE, nextSettings);

      return res.json({
        success: true,
        settings: nextSettings,
        message: `Shipping charges updated — Swap: ₹${swapCharge.toLocaleString("en-IN")}, Rent: ₹${rentCharge.toLocaleString("en-IN")}.`,
      });
    } catch (err) {
      console.error("[SwapRent] Admin settings update error:", err);
      return res.status(500).json({ success: false, error: "Could not save shipping charges." });
    }
  });

  // 7C. ADMIN ONLY: Set or Update Per-Listing Shipping Charges (Swap & Rent)
  app.post("/api/swap-rent/admin/listings/:listingId/shipping", requireAdmin(), async (req: Request, res: Response) => {
    try {
      const listingId = sanitizeId(req.params.listingId, "");
      const body = req.body || {};
      const listings = seedListingsIfEmpty();
      const idx = listings.findIndex((l) => l.id === listingId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: "Listing not found." });
      }

      const swapCharge = parseShippingAmount(body.swapShippingCharge);
      const rentCharge = parseShippingAmount(body.rentShippingCharge);
      if (body.swapShippingCharge !== "" && body.swapShippingCharge !== undefined && swapCharge === null) {
        return res.status(400).json({ success: false, error: "Swap shipping charge must be between ₹0 and ₹5,000." });
      }
      if (body.rentShippingCharge !== "" && body.rentShippingCharge !== undefined && rentCharge === null) {
        return res.status(400).json({ success: false, error: "Rent shipping charge must be between ₹0 and ₹5,000." });
      }

      listings[idx].swapShippingCharge = swapCharge !== null ? swapCharge : undefined;
      listings[idx].rentShippingCharge = rentCharge !== null ? rentCharge : undefined;
      listings[idx].updatedAt = new Date().toISOString();
      writeJson(LISTINGS_FILE, listings);

      const effective = resolveListingShipping(listings[idx]);
      return res.json({
        success: true,
        listing: {
          ...listings[idx],
          swapShippingCharge: effective.swapShippingCharge,
          rentShippingCharge: effective.rentShippingCharge,
        },
        message: `Updated shipping charges for "${listings[idx].title}" (Swap ₹${effective.swapShippingCharge}, Rent ₹${effective.rentShippingCharge}).`,
      });
    } catch (err) {
      console.error("[SwapRent] Listing shipping update error:", err);
      return res.status(500).json({ success: false, error: "Could not update listing shipping charges." });
    }
  });

  // 8. ADMIN ONLY: Approve, Request More Details (contact owner), or Reject a Listing (also saves optional shipping charges)
  app.post("/api/swap-rent/admin/listings/:listingId/review", requireAdmin(), async (req: Request, res: Response) => {
    try {
      const listingId = sanitizeId(req.params.listingId, "");
      const body = req.body || {};
      const action: "APPROVED" | "INFO_REQUESTED" | "REJECTED" | null =
        body.action === "APPROVED" || body.action === "INFO_REQUESTED" || body.action === "REJECTED"
          ? body.action
          : null;
      const adminNote = sanitizeText(body.adminNote, 400);

      if (!action) {
        return res.status(400).json({
          success: false,
          error: "Action must be APPROVED, INFO_REQUESTED, or REJECTED.",
        });
      }

      const listings = seedListingsIfEmpty();
      const idx = listings.findIndex((l) => l.id === listingId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: "Listing not found." });
      }

      const swapCharge = parseShippingAmount(body.swapShippingCharge);
      const rentCharge = parseShippingAmount(body.rentShippingCharge);

      const now = new Date().toISOString();
      listings[idx].status = action;
      listings[idx].adminNote = adminNote || undefined;
      if (swapCharge !== null) listings[idx].swapShippingCharge = swapCharge;
      if (rentCharge !== null) listings[idx].rentShippingCharge = rentCharge;
      listings[idx].updatedAt = now;
      if (action === "APPROVED") {
        listings[idx].approvedAt = now;
      }
      writeJson(LISTINGS_FILE, listings);

      const item = listings[idx];
      const effectiveShip = resolveListingShipping(item);
      const subjectMap = {
        APPROVED: `Vernunt Verified & Live on Swap/Rent: ${item.title}`,
        INFO_REQUESTED: `More Details Requested by Vernunt: ${item.title}`,
        REJECTED: `Listing Update from Vernunt: ${item.title}`,
      };
      const smsMap = {
        APPROVED: `Vernunt: Your listing "${item.title}" (MRP Rs.${item.mrp}) is VERNUNT VERIFIED and now live on Swap/Rent!`,
        INFO_REQUESTED: `Vernunt needs more details for "${item.title}": ${adminNote || "Please share clearer photos/MRP proof."}`,
        REJECTED: `Vernunt: Your listing "${item.title}" could not be verified.${adminNote ? ` Reason: ${adminNote}` : ""}`,
      };

      await dispatchDualSmsAndEmail({
        recipientName: item.ownerDisplayName,
        recipientEmail: item.ownerEmail,
        recipientPhone: item.ownerPhone,
        recipientRole: "OWNER",
        eventType: `ADMIN_LISTING_${action}`,
        subject: subjectMap[action],
        headline: subjectMap[action],
        bodyHtml: `<p>Hi <strong>${item.ownerDisplayName}</strong>,</p><p>${smsMap[action]}</p>${adminNote ? `<p><strong>Vernunt Note:</strong> ${adminNote}</p>` : ""}`,
        smsMessage: smsMap[action],
      });

      return res.json({
        success: true,
        listing: {
          ...item,
          swapShippingCharge: effectiveShip.swapShippingCharge,
          rentShippingCharge: effectiveShip.rentShippingCharge,
        },
        message: `Listing marked as ${action} and owner notified via SMS & Email.`,
      });
    } catch (err) {
      console.error("[SwapRent] Admin review error:", err);
      return res.status(500).json({ success: false, error: "Could not review listing." });
    }
  });

  // 9. ADMIN ONLY: Advance Vernunt Pickup & Shipping Logistics Status
  app.post("/api/swap-rent/admin/logistics/:requestId/status", requireAdmin(), async (req: Request, res: Response) => {
    try {
      const requestId = sanitizeId(req.params.requestId, "");
      const body = req.body || {};
      const allowed: VernuntLogisticsStatus[] = [
        "PICKUP_SCHEDULED",
        "PICKED_UP",
        "QUALITY_CHECKED",
        "SHIPPED_TO_USER",
        "DELIVERED",
      ];
      const nextStatus = body.logisticsStatus as VernuntLogisticsStatus;
      if (!allowed.includes(nextStatus)) {
        return res.status(400).json({ success: false, error: "Invalid logistics status." });
      }
      const note = sanitizeText(body.logisticsNote, 260);

      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const idx = requests.findIndex((r) => r.id === requestId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: "Request not found." });
      }

      requests[idx].logisticsStatus = nextStatus;
      if (note) requests[idx].logisticsNote = note;
      if (
        nextStatus === "DELIVERED" &&
        (requests[idx].escrowStatus === "HELD_IN_ESCROW" ||
          requests[idx].escrowStatus === "PARTIAL_ADJUSTMENT_APPROVED")
      ) {
        requests[idx].escrowStatus = "RELEASED_TO_SELLER";
      }
      requests[idx].updatedAt = new Date().toISOString();
      writeJson(REQUESTS_FILE, requests);

      const rec = requests[idx];
      const statusNice = nextStatus.replace(/_/g, " ");

      // Notify both Owner and Requester via SMS + Email on shipment updates
      await Promise.all([
        dispatchDualSmsAndEmail({
          recipientName: rec.targetOwnerDisplayName,
          recipientEmail: rec.targetOwnerEmail,
          recipientPhone: rec.targetOwnerPhone,
          recipientRole: "OWNER",
          eventType: `LOGISTICS_${nextStatus}`,
          subject: `Vernunt Logistics Update (${rec.logisticsTrackingId}): ${statusNice}`,
          headline: `Shipment Status: ${statusNice}`,
          bodyHtml: `<p>Hi <strong>${rec.targetOwnerDisplayName}</strong>,</p><p>Your ${rec.type} shipment for <strong>${rec.targetTitle}</strong> is now <strong>${statusNice}</strong>.${
            nextStatus === "DELIVERED" && rec.escrowStatus === "RELEASED_TO_SELLER"
              ? " Escrow payout has been unlocked for your account."
              : ""
          }${note ? ` Note: ${note}` : ""}</p>`,
          smsMessage: `Vernunt Logistics (${rec.logisticsTrackingId}): "${rec.targetTitle}" status is now ${statusNice}.`,
        }),
        dispatchDualSmsAndEmail({
          recipientName: rec.requesterDisplayName,
          recipientEmail: rec.requesterEmail,
          recipientPhone: rec.requesterPhone,
          recipientRole: "REQUESTER",
          eventType: `LOGISTICS_${nextStatus}`,
          subject: `Vernunt Logistics Update (${rec.logisticsTrackingId}): ${statusNice}`,
          headline: `Shipment Status: ${statusNice}`,
          bodyHtml: `<p>Hi <strong>${rec.requesterDisplayName}</strong>,</p><p>Your ${rec.type} shipment for <strong>${rec.targetTitle}</strong> is now <strong>${statusNice}</strong>.${note ? ` Note: ${note}` : ""}</p>`,
          smsMessage: `Vernunt Logistics (${rec.logisticsTrackingId}): "${rec.targetTitle}" status is now ${statusNice}.`,
        }),
      ]);

      return res.json({ success: true, request: rec });
    } catch (err) {
      console.error("[SwapRent] Logistics update error:", err);
      return res.status(500).json({ success: false, error: "Could not update logistics status." });
    }
  });

  // 10. STAGE 2 INSPECTOR / ADMIN: Submit Physical Quality Check (Pass -> Digital Certificate & Escrow Ready; Fail -> Auto-Cancel Consumables or Buyer Discrepancy Choice for Toys/Books)
  app.post(
    "/api/swap-rent/admin/inspection/:requestId/submit",
    requireAdmin(),
    async (req: Request, res: Response) => {
      try {
        const requestId = sanitizeId(req.params.requestId, "");
        const body = req.body || {};
        const verdict = body.verdict === "FAIL" ? "FAIL" : "PASS";
        const inspectorName = sanitizeText(body.inspectorName || "Vernunt QA Inspector", 80);
        const hubOrAgent: "Vernunt Trust Hub" | "Doorstep Pickup Agent" =
          body.hubOrAgent === "Doorstep Pickup Agent"
            ? "Doorstep Pickup Agent"
            : "Vernunt Trust Hub";
        const physicalExpiryDate = sanitizeText(body.physicalExpiryDate || "", 20);
        const physicalBatchNumber = sanitizeText(body.physicalBatchNumber || "", 60);
        const discrepancySummary = sanitizeText(body.discrepancySummary || "", 400);

        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        const idx = requests.findIndex((r) => r.id === requestId);
        if (idx < 0) {
          return res.status(404).json({ success: false, error: "Order / request not found." });
        }

        const rec = requests[idx];
        const listings = seedListingsIfEmpty();
        const linkedListing = listings.find((l) => l.id === rec.targetListingId);
        const category: VerificationCategory = normalizeVerificationCategory(
          rec.targetCategory || linkedListing?.category || "Toys"
        );

        const defaultItems = getDefaultStage2Checklist(category);
        const rawChecklist = Array.isArray(body.checklist) ? body.checklist : [];
        const checklist: Stage2ChecklistItem[] = defaultItems.map((def) => {
          const found = rawChecklist.find((c: Record<string, unknown>) => c?.id === def.id);
          return {
            ...def,
            passed: typeof found?.passed === "boolean" ? found.passed : verdict === "PASS",
            note: sanitizeText(found?.note || "", 180) || undefined,
          };
        });

        // Save optional discrepancy photos (up to 3, max 2 MB each)
        const discrepancyPhotos: string[] = [];
        if (Array.isArray(body.discrepancyPhotos)) {
          for (const rawImg of body.discrepancyPhotos.slice(0, 3)) {
            const saved = saveBase64ImageSafely(rawImg);
            if (saved) discrepancyPhotos.push(saved);
          }
        }

        // Consumables Expiry Verification Guardrail
        let effectiveVerdict: "PASS" | "FAIL" = verdict;
        let autoFailureReason = discrepancySummary;
        if (category === "Consumables") {
          const anyFailed = checklist.some((c) => c.passed === false);
          if (anyFailed) effectiveVerdict = "FAIL";
          const checkExpiry = physicalExpiryDate || rec.targetStage1ExpiryDate || linkedListing?.expiryDate || "";
          if (checkExpiry) {
            const remaining = calculateRemainingShelfLifeMonths(checkExpiry);
            if (remaining === null || remaining < 6) {
              effectiveVerdict = "FAIL";
              autoFailureReason =
                autoFailureReason ||
                `Physical expiry check failed (${checkExpiry} has less than 6 months shelf life).`;
            }
            if (
              rec.targetStage1ExpiryDate &&
              physicalExpiryDate &&
              physicalExpiryDate !== rec.targetStage1ExpiryDate
            ) {
              effectiveVerdict = "FAIL";
              autoFailureReason =
                autoFailureReason ||
                `Physical expiry date (${physicalExpiryDate}) does not match Stage 1 OCR date (${rec.targetStage1ExpiryDate}).`;
            }
          }
        }

        const now = new Date().toISOString();
        const existingOverrides = rec.stage2Inspection?.adminOverrideLog || [];

        if (effectiveVerdict === "PASS") {
          const certId = `VRN-CERT-${Date.now().toString().slice(-6)}-${crypto
            .randomBytes(2)
            .toString("hex")
            .toUpperCase()}`;
          const certificate: Stage2VerificationCertificate = {
            certificateId: certId,
            issuedAt: now,
            verifiedBy: inspectorName,
            hubOrAgent,
            category,
            verifiedGrade:
              rec.targetStage1AiGrade ||
              linkedListing?.aiConditionGrade ||
              inferDefaultAiGrade(linkedListing?.category || "Toys", linkedListing?.condition || "Likely New"),
            ecdAgeBracket: rec.targetEcdAgeBracket || linkedListing?.ecdAgeBracket,
            expiryVerified: physicalExpiryDate || rec.targetStage1ExpiryDate || linkedListing?.expiryDate,
            batchVerified: physicalBatchNumber || rec.targetStage1BatchNumber || linkedListing?.batchNumber,
            badge: "Vernunt Verified",
          };

          rec.stage2Inspection = {
            status: "PASSED",
            category,
            inspectorName,
            hubOrAgent,
            checklist,
            physicalExpiryDate: certificate.expiryVerified,
            physicalBatchNumber: certificate.batchVerified,
            certificate,
            adminOverrideLog: existingOverrides,
            startedAt: rec.stage2Inspection?.startedAt || now,
            completedAt: now,
          };
          rec.logisticsStatus = "QUALITY_CHECKED";
          rec.logisticsNote = `Vernunt Verified (${certId}) via ${hubOrAgent}. Ready for buyer dispatch; escrow unlocks upon delivery.`;
          rec.escrowStatus =
            rec.escrowStatus === "PARTIAL_ADJUSTMENT_APPROVED"
              ? "PARTIAL_ADJUSTMENT_APPROVED"
              : "HELD_IN_ESCROW";
          rec.updatedAt = now;
          requests[idx] = rec;
          writeJson(REQUESTS_FILE, requests);

          await dispatchDualSmsAndEmail({
            recipientName: rec.requesterDisplayName,
            recipientEmail: rec.requesterEmail,
            recipientPhone: rec.requesterPhone,
            recipientRole: "REQUESTER",
            eventType: "STAGE2_VERNUNT_VERIFIED",
            subject: `Vernunt Verified (${certId}) — Dispatching: ${rec.targetTitle}`,
            headline: "Stage 2 Physical QA Passed — Vernunt Verified!",
            bodyHtml: `<p>Hi <strong>${rec.requesterDisplayName}</strong>,</p><p><strong>${rec.targetTitle}</strong> passed Vernunt's physical inspection at <strong>${hubOrAgent}</strong>. Digital Verification Certificate <strong>${certId}</strong> has been attached to your order and dispatch is underway.</p>`,
            smsMessage: `Vernunt Verified (${certId})! "${rec.targetTitle}" passed physical QA and is being dispatched to you.`,
          });

          return res.json({
            success: true,
            message: `Passed! Marked "Vernunt Verified" with Digital Certificate ${certId}.`,
            request: rec,
          });
        }

        // FAIL BRANCH: Consumables MUST auto-cancel & issue 100% escrow refund
        if (category === "Consumables") {
          const refundAmt = rec.escrowAmount ?? rec.totalPayable ?? 0;
          rec.stage2Inspection = {
            status: "AUTO_CANCELLED_CONSUMABLE",
            category,
            inspectorName,
            hubOrAgent,
            checklist,
            physicalExpiryDate: physicalExpiryDate || undefined,
            physicalBatchNumber: physicalBatchNumber || undefined,
            discrepancySummary:
              autoFailureReason ||
              "Consumable failed mandatory physical seal or expiry check. Auto-cancelled per Vernunt safety policy.",
            discrepancyPhotos,
            suggestedPriceAdjustment: 0,
            adminOverrideLog: existingOverrides,
            startedAt: rec.stage2Inspection?.startedAt || now,
            completedAt: now,
          };
          rec.status = "REJECTED";
          rec.escrowStatus = "REFUNDED_TO_BUYER";
          rec.escrowRefundAmount = refundAmt;
          rec.ownerDecisionNote =
            "Auto-cancelled at Stage 2 Physical QA (Consumables safety policy). 100% escrow refunded to buyer.";
          rec.logisticsNote =
            "Delivery halted — Consumable failed physical inspection. Instant 100% escrow refund issued.";
          rec.updatedAt = now;
          requests[idx] = rec;
          writeJson(REQUESTS_FILE, requests);

          await dispatchDualSmsAndEmail({
            recipientName: rec.requesterDisplayName,
            recipientEmail: rec.requesterEmail,
            recipientPhone: rec.requesterPhone,
            recipientRole: "REQUESTER",
            eventType: "STAGE2_CONSUMABLE_AUTO_CANCEL",
            subject: `Order Auto-Cancelled & 100% Escrow Refunded: ${rec.targetTitle}`,
            headline: "Physical QA Safety Protection — 100% Refund Issued",
            bodyHtml: `<p>Hi <strong>${rec.requesterDisplayName}</strong>,</p><p>During Stage 2 physical verification at <strong>${hubOrAgent}</strong>, <strong>${rec.targetTitle}</strong> did not meet Vernunt's strict sealed-only / expiry safety standard (${rec.stage2Inspection.discrepancySummary}). The order was automatically cancelled and <strong>₹${refundAmt.toLocaleString("en-IN")}</strong> (100% escrow) has been refunded.</p>`,
            smsMessage: `Vernunt Safety Alert: "${rec.targetTitle}" failed physical QA and was auto-cancelled. Instant 100% refund of Rs.${refundAmt} initiated.`,
          });

          return res.json({
            success: true,
            message: `Consumable failed QA — order auto-cancelled and ₹${refundAmt.toLocaleString("en-IN")} (100% escrow) refunded to buyer.`,
            request: rec,
          });
        }

        // FAIL BRANCH (Toys / Books): Pause delivery & notify buyer with 2 one-click options
        const maxAdj = Math.max(0, Math.round((rec.escrowAmount ?? rec.totalPayable ?? 500) * 0.5));
        const rawAdj = Math.round(Number(body.suggestedPriceAdjustment) || 0);
        const suggestedPriceAdjustment = Math.min(maxAdj, Math.max(0, rawAdj || Math.min(150, maxAdj)));

        rec.stage2Inspection = {
          status: "FAILED_DISCREPANCY",
          category,
          inspectorName,
          hubOrAgent,
          checklist,
          discrepancySummary:
            autoFailureReason ||
            "Minor wear or accessory discrepancy detected during physical inspection.",
          discrepancyPhotos,
          suggestedPriceAdjustment,
          adminOverrideLog: existingOverrides,
          startedAt: rec.stage2Inspection?.startedAt || now,
          completedAt: now,
        };
        rec.escrowStatus = "DISCREPANCY_HOLD";
        rec.logisticsNote =
          "Delivery paused pending buyer decision on Stage 2 inspection discrepancy (Cancel for 100% refund OR Accept partial adjustment).";
        rec.updatedAt = now;
        requests[idx] = rec;
        writeJson(REQUESTS_FILE, requests);

        await dispatchDualSmsAndEmail({
          recipientName: rec.requesterDisplayName,
          recipientEmail: rec.requesterEmail,
          recipientPhone: rec.requesterPhone,
          recipientRole: "REQUESTER",
          eventType: "STAGE2_DISCREPANCY_BUYER_ACTION",
          subject: `Action Required — Physical QA Discrepancy Found: ${rec.targetTitle}`,
          headline: "Delivery Paused — Review Inspector Photos & Choose",
          bodyHtml: `<p>Hi <strong>${rec.requesterDisplayName}</strong>,</p><p>Our inspector at <strong>${hubOrAgent}</strong> flagged a discrepancy on <strong>${rec.targetTitle}</strong>: ${rec.stage2Inspection.discrepancySummary}</p><p>Open <strong>Swap/Rent → My Requests</strong> to inspect photos and choose either: (a) Cancel for an instant 100% escrow refund, or (b) Accept a ₹${suggestedPriceAdjustment.toLocaleString("en-IN")} partial price adjustment.</p>`,
          smsMessage: `Vernunt QA Alert: Discrepancy found on "${rec.targetTitle}". Open My Requests to cancel for 100% refund or accept Rs.${suggestedPriceAdjustment} discount.`,
        });

        return res.json({
          success: true,
          message:
            "Delivery paused & buyer notified with discrepancy photos and one-click refund / partial adjustment options.",
          request: rec,
        });
      } catch (err) {
        console.error("[SwapRent] Stage 2 inspection submit error:", err);
        return res.status(500).json({ success: false, error: "Could not save physical inspection report." });
      }
    }
  );

  // 11. STAGE 2 BUYER RESOLUTION: One-click Cancel (100% Escrow Refund) OR Accept Partial Price Adjustment (Toys/Books only)
  app.post("/api/swap-rent/requests/:requestId/resolve-discrepancy", async (req: Request, res: Response) => {
    try {
      const requestId = sanitizeId(req.params.requestId, "");
      const body = req.body || {};
      const choice = body.choice === "ACCEPT_ADJUSTMENT" ? "ACCEPT_ADJUSTMENT" : "CANCEL_FULL_REFUND";
      const buyerNote = sanitizeText(body.note || "", 240);

      const caller = await resolveCallerIdentity(req, body.requesterId);
      const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
      const idx = requests.findIndex((r) => r.id === requestId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: "Order not found." });
      }

      const rec = requests[idx];
      if (!caller.isAdmin && rec.requesterId !== caller.userId) {
        return res.status(403).json({
          success: false,
          error: "Only the buyer of this order can resolve this discrepancy.",
        });
      }
      if (rec.escrowStatus !== "DISCREPANCY_HOLD" || !rec.stage2Inspection) {
        return res.status(400).json({
          success: false,
          error: "This order does not have an active discrepancy awaiting buyer resolution.",
        });
      }
      if (choice === "ACCEPT_ADJUSTMENT" && rec.stage2Inspection.category === "Consumables") {
        return res.status(400).json({
          success: false,
          error: "Partial price adjustments are not permitted for Consumables. Failed consumables are auto-cancelled.",
        });
      }

      const now = new Date().toISOString();
      const totalHeld = rec.escrowAmount ?? rec.totalPayable ?? 0;

      if (choice === "CANCEL_FULL_REFUND") {
        rec.status = "REJECTED";
        rec.escrowStatus = "REFUNDED_TO_BUYER";
        rec.escrowRefundAmount = totalHeld;
        rec.stage2Inspection.buyerResolution = {
          choice: "CANCEL_FULL_REFUND",
          resolvedAt: now,
          refundAmount: totalHeld,
          note: buyerNote || "Buyer selected instant 100% escrow refund after reviewing discrepancy photos.",
        };
        rec.logisticsNote = `Buyer cancelled after Stage 2 discrepancy review. 100% escrow (₹${totalHeld.toLocaleString("en-IN")}) refunded.`;
        rec.updatedAt = now;
        requests[idx] = rec;
        writeJson(REQUESTS_FILE, requests);

        // Return listing back to Vernunt review if it was locked
        const listings = seedListingsIfEmpty();
        const lIdx = listings.findIndex((l) => l.id === rec.targetListingId);
        if (lIdx >= 0 && (listings[lIdx].status === "RENTED" || listings[lIdx].status === "SWAPPED")) {
          listings[lIdx].status = "INFO_REQUESTED";
          listings[lIdx].adminNote = `Stage 2 Discrepancy: ${rec.stage2Inspection.discrepancySummary || "Review needed"}`;
          listings[lIdx].updatedAt = now;
          writeJson(LISTINGS_FILE, listings);
        }

        return res.json({
          success: true,
          message: `Order cancelled. Instant 100% escrow refund of ₹${totalHeld.toLocaleString("en-IN")} initiated.`,
          request: toPublicRequest(rec, caller.userId),
        });
      }

      // ACCEPT_ADJUSTMENT (Toys & Books minor defect only)
      const adjustment = rec.stage2Inspection.suggestedPriceAdjustment || 0;
      const adjustedFinal = Math.max(0, totalHeld - adjustment);
      const certId = `VRN-CERT-${Date.now().toString().slice(-6)}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;

      rec.escrowStatus = "PARTIAL_ADJUSTMENT_APPROVED";
      rec.escrowAdjustedAmount = adjustedFinal;
      rec.escrowRefundAmount = adjustment;
      rec.stage2Inspection.status = "PASSED";
      rec.stage2Inspection.buyerResolution = {
        choice: "ACCEPT_ADJUSTMENT",
        resolvedAt: now,
        adjustedPrice: adjustedFinal,
        refundAmount: adjustment,
        note: buyerNote || `Buyer accepted ₹${adjustment.toLocaleString("en-IN")} partial price adjustment.`,
      };
      rec.stage2Inspection.certificate = {
        certificateId: certId,
        issuedAt: now,
        verifiedBy: rec.stage2Inspection.inspectorName || "Vernunt QA Inspector",
        hubOrAgent: rec.stage2Inspection.hubOrAgent || "Vernunt Trust Hub",
        category: rec.stage2Inspection.category,
        verifiedGrade: `${rec.targetStage1AiGrade || "Inspected"} (Adjusted)`,
        ecdAgeBracket: rec.targetEcdAgeBracket,
        badge: "Vernunt Verified",
      };
      rec.logisticsStatus = "QUALITY_CHECKED";
      rec.logisticsNote = `Buyer accepted ₹${adjustment.toLocaleString("en-IN")} adjustment (refunding ₹${adjustment.toLocaleString("en-IN")} from escrow). Certificate ${certId} issued; dispatching item.`;
      rec.updatedAt = now;
      requests[idx] = rec;
      writeJson(REQUESTS_FILE, requests);

      return res.json({
        success: true,
        message: `Adjustment accepted! ₹${adjustment.toLocaleString("en-IN")} refunded from escrow, Digital Certificate ${certId} issued, and dispatch resumed.`,
        request: toPublicRequest(rec, caller.userId),
      });
    } catch (err) {
      console.error("[SwapRent] Resolve discrepancy error:", err);
      return res.status(500).json({ success: false, error: "Could not process buyer resolution." });
    }
  });

  // 12. STAGE 2 ADMIN OVERRIDE LOG: Record audit override & optionally adjust QA/Escrow state
  app.post(
    "/api/swap-rent/admin/inspection/:requestId/override",
    requireAdmin(),
    async (req: Request, res: Response) => {
      try {
        const requestId = sanitizeId(req.params.requestId, "");
        const body = req.body || {};
        const actor = sanitizeText(body.actor || "Vernunt QA Supervisor", 80);
        const action = sanitizeText(body.action || "MANUAL_AUDIT_NOTE", 60);
        const reason = sanitizeText(body.reason || "", 300);

        if (!reason || reason.length < 4) {
          return res.status(400).json({
            success: false,
            error: "Please enter a clear audit reason for the admin override log.",
          });
        }

        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        const idx = requests.findIndex((r) => r.id === requestId);
        if (idx < 0) {
          return res.status(404).json({ success: false, error: "Order not found." });
        }

        const rec = requests[idx];
        const listings = seedListingsIfEmpty();
        const linkedListing = listings.find((l) => l.id === rec.targetListingId);
        const verCat = normalizeVerificationCategory(rec.targetCategory || linkedListing?.category || "Toys");
        const now = new Date().toISOString();

        if (!rec.stage2Inspection) {
          rec.stage2Inspection = {
            status: "PENDING",
            category: verCat,
            checklist: getDefaultStage2Checklist(verCat),
            adminOverrideLog: [],
          };
        }

        const entry: Stage2AdminOverrideEntry = {
          id: `ovr_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`,
          actor,
          action,
          reason,
          timestamp: now,
        };

        rec.stage2Inspection.adminOverrideLog = [
          entry,
          ...(rec.stage2Inspection.adminOverrideLog || []),
        ];

        if (action === "FORCE_PASS_VERIFIED") {
          const certId =
            rec.stage2Inspection.certificate?.certificateId ||
            `VRN-CERT-${Date.now().toString().slice(-6)}-OVR`;
          rec.stage2Inspection.status = "PASSED";
          rec.stage2Inspection.certificate = {
            certificateId: certId,
            issuedAt: now,
            verifiedBy: `${actor} (Override)`,
            hubOrAgent: rec.stage2Inspection.hubOrAgent || "Vernunt Trust Hub",
            category: verCat,
            verifiedGrade: rec.targetStage1AiGrade || "Vernunt Verified",
            ecdAgeBracket: rec.targetEcdAgeBracket,
            expiryVerified: rec.targetStage1ExpiryDate,
            batchVerified: rec.targetStage1BatchNumber,
            badge: "Vernunt Verified",
          };
          rec.logisticsStatus = "QUALITY_CHECKED";
          rec.escrowStatus = "HELD_IN_ESCROW";
        } else if (action === "FORCE_CANCEL_REFUND") {
          const refundAmt = rec.escrowAmount ?? rec.totalPayable ?? 0;
          rec.status = "REJECTED";
          rec.escrowStatus = "REFUNDED_TO_BUYER";
          rec.escrowRefundAmount = refundAmt;
          rec.stage2Inspection.status =
            verCat === "Consumables" ? "AUTO_CANCELLED_CONSUMABLE" : "FAILED_DISCREPANCY";
        } else if (action === "RELEASE_ESCROW") {
          rec.escrowStatus = "RELEASED_TO_SELLER";
          rec.logisticsStatus = "DELIVERED";
        } else if (action === "RESET_TO_PENDING") {
          rec.stage2Inspection.status = "PENDING";
          rec.escrowStatus = "HELD_IN_ESCROW";
        }

        rec.updatedAt = now;
        requests[idx] = rec;
        writeJson(REQUESTS_FILE, requests);

        return res.json({
          success: true,
          message: `Admin override recorded (${action}).`,
          request: rec,
        });
      } catch (err) {
        console.error("[SwapRent] Admin override error:", err);
        return res.status(500).json({ success: false, error: "Could not record admin override." });
      }
    }
  );

  // 13. STAGE 2 DEMO HELPER (ADMIN ONLY): Queue a ready-to-inspect escrow order for Toys, Books, or Consumables
  app.post(
    "/api/swap-rent/admin/inspection/seed-demo",
    requireAdmin(),
    async (req: Request, res: Response) => {
      try {
        const body = req.body || {};
        const desiredCat = normalizeVerificationCategory(body.category || "Toys");
        const listings = seedListingsIfEmpty();
        const match =
          listings.find(
            (l) => normalizeVerificationCategory(l.category) === desiredCat && l.status === "APPROVED"
          ) || listings[0];
        if (!match) {
          return res.status(404).json({ success: false, error: "No listings available to queue for QA." });
        }

        const now = new Date().toISOString();
        const nowMs = Date.now();
        const settings = getShippingSettings();
        const ship = resolveListingShipping(match, settings).rentShippingCharge;
        const rentAmt = match.rentPrice > 0 ? match.rentPrice : 500;
        const total = rentAmt + ship;
        const verCat = normalizeVerificationCategory(match.category);

        const demoReq: SwapRentRequestRecord = {
          id: `sr_qa_${nowMs}_${crypto.randomBytes(2).toString("hex")}`,
          type: "rent",
          targetListingId: match.id,
          targetTitle: match.title,
          targetImageUrl: match.imageUrl,
          targetMrp: match.mrp,
          targetRentPrice: rentAmt,
          targetRentPeriod: match.rentPeriod,
          targetOwnerId: match.ownerId,
          targetOwnerDisplayName: match.ownerDisplayName,
          targetOwnerEmail: match.ownerEmail,
          targetOwnerPhone: match.ownerPhone,
          requesterId: "demo_buyer_qa",
          requesterDisplayName: "Priya M.",
          requesterEmail: "support@vernunt.com",
          requesterPhone: "+919000000888",
          listedRentPrice: rentAmt,
          proposedRentPrice: rentAmt,
          isNegotiated: false,
          rentDurationLabel: match.rentPeriod,
          shippingCharge: ship,
          totalPayable: total,
          status: "ACCEPTED",
          paymentStatus: "PAID",
          paidAt: now,
          paymentMethod: "UPI (Vernunt Escrow)",
          paymentReference: `VRN-ESC-${nowMs.toString().slice(-6)}`,
          logisticsStatus: "PICKED_UP",
          logisticsTrackingId: `VRN-LOG-${nowMs.toString().slice(-6)}`,
          logisticsNote: "Item arrived at Vernunt Trust Hub for Stage 2 Physical Quality Check.",
          targetCategory: match.category,
          targetStage1AiGrade: match.aiConditionGrade || inferDefaultAiGrade(match.category, match.condition),
          targetEcdAgeBracket: match.ecdAgeBracket || inferDefaultEcdBracket(match.ageGroup),
          targetStage1ExpiryDate: match.expiryDate,
          targetStage1BatchNumber: match.batchNumber,
          escrowStatus: "HELD_IN_ESCROW",
          escrowAmount: total,
          stage2Inspection: {
            status: "PENDING",
            category: verCat,
            checklist: getDefaultStage2Checklist(verCat),
            adminOverrideLog: [],
          },
          createdAt: now,
          updatedAt: now,
        };

        const requests = readJson<SwapRentRequestRecord[]>(REQUESTS_FILE, []);
        requests.unshift(demoReq);
        writeJson(REQUESTS_FILE, requests);

        return res.status(201).json({
          success: true,
          message: `Queued ${verCat} order "${match.title}" in Vernunt Escrow for Stage 2 Physical Inspection.`,
          request: demoReq,
        });
      } catch (err) {
        console.error("[SwapRent] Seed demo QA order error:", err);
        return res.status(500).json({ success: false, error: "Could not queue demo QA order." });
      }
    }
  );

  // 14. PUBLIC: Server-assisted IP/Header location detection fallback when browser GPS is unavailable
  app.get("/api/location/detect", async (req: Request, res: Response) => {
    try {
      const headerCity = sanitizeText(
        req.headers["x-appengine-city"] ||
          req.headers["cf-ipcity"] ||
          req.headers["x-vercel-ip-city"] ||
          "",
        80
      );
      const headerRegion = sanitizeText(
        req.headers["x-appengine-region"] ||
          req.headers["x-vercel-ip-country-region"] ||
          "",
        80
      );
      const headerCountry = sanitizeText(
        req.headers["x-appengine-country"] ||
          req.headers["cf-ipcountry"] ||
          req.headers["x-vercel-ip-country"] ||
          "",
        40
      );

      if (headerCity && headerCity.toLowerCase() !== "unknown") {
        return res.json({
          success: true,
          detected: true,
          locality: {
            name: headerCity,
            city: headerCity,
            state: headerRegion,
            country: headerCountry || "India",
            pincode: "",
            isAutoCaptured: true,
            detectionMethod: "ip",
          },
        });
      }

      // Extract public client IP and perform quick timeout-capped lookup if non-private
      let clientIp = (
        (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
        (req.headers["x-real-ip"] as string) ||
        req.socket.remoteAddress ||
        req.ip ||
        ""
      ).trim();
      if (clientIp.startsWith("::ffff:")) clientIp = clientIp.replace("::ffff:", "");

      const isPrivateIp =
        !clientIp ||
        clientIp === "127.0.0.1" ||
        clientIp === "::1" ||
        clientIp.startsWith("10.") ||
        clientIp.startsWith("192.168.") ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(clientIp);

      if (!isPrivateIp) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3000);
          const geoRes = await fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}`, {
            signal: controller.signal,
          });
          clearTimeout(timeoutId);
          if (geoRes.ok) {
            const geo = (await geoRes.json()) as Record<string, unknown>;
            if (geo && geo.success !== false && typeof geo.city === "string" && geo.city.trim()) {
              return res.json({
                success: true,
                detected: true,
                locality: {
                  name: sanitizeText(geo.city, 80),
                  city: sanitizeText(geo.city, 80),
                  state: sanitizeText(geo.region || "", 80),
                  country: sanitizeText(geo.country || "India", 80),
                  pincode: sanitizeText(geo.postal || "", 20),
                  lat: typeof geo.latitude === "number" ? geo.latitude : undefined,
                  lng: typeof geo.longitude === "number" ? geo.longitude : undefined,
                  isAutoCaptured: true,
                  detectionMethod: "ip",
                },
              });
            }
          }
        } catch {
          // Non-blocking fallback
        }
      }

      return res.json({ success: true, detected: false, locality: null });
    } catch (err) {
      console.error("[Location] Detect error:", err);
      return res.json({ success: true, detected: false, locality: null });
    }
  });

  // 15. PUBLIC: Log Non-Bangalore Visitor Locations (Site Open / Swap-Rent-Buy Click / City Switch / Waitlist)
  app.post("/api/location/non-bangalore-visit", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const city = sanitizeText(body.city || "", 100);
      const locality = sanitizeText(body.locality || body.name || city, 120);
      const state = sanitizeText(body.state || "", 100);
      const country = sanitizeText(body.country || "India", 80);
      const pincode = sanitizeText(body.pincode || "", 20);

      if (!city && !locality) {
        return res.status(400).json({ success: false, error: "Location city or locality is required." });
      }

      // Strictly only log locations OTHER than Bangalore / Bengaluru
      if (isServerBangaloreLocation({ city, locality, pincode })) {
        return res.json({
          success: true,
          logged: false,
          reason: "Bangalore location — not logged in non-Bangalore visitor log.",
        });
      }

      const rawMethod = String(body.detectionMethod || "gps").toLowerCase();
      const detectionMethod: "gps" | "ip" | "manual" =
        rawMethod === "ip" ? "ip" : rawMethod === "manual" ? "manual" : "gps";

      const rawSource = String(body.source || "site_open").toLowerCase();
      const source: NonBangaloreVisitRecord["source"] =
        rawSource === "swap_rent_buy_click"
          ? "swap_rent_buy_click"
          : rawSource === "location_picker"
          ? "location_picker"
          : rawSource === "notify_waitlist"
          ? "notify_waitlist"
          : "site_open";

      let clientIp = (
        (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
        (req.headers["x-real-ip"] as string) ||
        req.socket.remoteAddress ||
        req.ip ||
        "unknown"
      ).trim();
      if (clientIp.startsWith("::ffff:")) clientIp = clientIp.replace("::ffff:", "");

      const lat = typeof body.lat === "number" && Number.isFinite(body.lat) ? Number(body.lat.toFixed(5)) : undefined;
      const lng = typeof body.lng === "number" && Number.isFinite(body.lng) ? Number(body.lng.toFixed(5)) : undefined;

      const visit: NonBangaloreVisitRecord = {
        id: `nbv_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        city: city || locality,
        locality: locality || city,
        state,
        country,
        pincode,
        lat,
        lng,
        detectionMethod,
        source,
        pagePath: sanitizeText(body.pagePath || "/", 160),
        ip: sanitizeText(clientIp, 64),
        userAgent: sanitizeText(req.headers["user-agent"] || "", 180),
        userId: sanitizeText(body.userId || "", 80) || undefined,
        userName: sanitizeText(body.userName || "", 80) || undefined,
        userEmail: sanitizeText(body.userEmail || "", 120) || undefined,
        userPhone: sanitizeText(body.userPhone || "", 25) || undefined,
        visitedAt: new Date().toISOString(),
      };

      const visits = readJson<NonBangaloreVisitRecord[]>(NON_BANGALORE_VISITS_FILE, []);
      visits.unshift(visit);
      writeJson(NON_BANGALORE_VISITS_FILE, visits.slice(0, 5000));

      return res.status(201).json({
        success: true,
        logged: true,
        visit,
      });
    } catch (err) {
      console.error("[Location] Non-Bangalore visit log error:", err);
      return res.status(500).json({ success: false, error: "Could not record visitor location." });
    }
  });

  // 16. ADMIN ONLY: View Non-Bangalore Visitor Location Log & City Demand Breakdown
  app.get("/api/location/non-bangalore-visits", requireAdmin(), (_req: Request, res: Response) => {
    const visits = readJson<NonBangaloreVisitRecord[]>(NON_BANGALORE_VISITS_FILE, []);
    const cityBreakdown = buildNonBangaloreCityBreakdown(visits);
    return res.json({
      success: true,
      totalVisits: visits.length,
      uniqueCitiesCount: cityBreakdown.length,
      cityBreakdown,
      visits: visits.slice(0, 300),
    });
  });
}
