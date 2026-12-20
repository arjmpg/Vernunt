import { GoogleGenAI, Type } from "@google/genai";

export type VerificationCategory = "Toys" | "Books" | "Consumables";
export type EcdAgeBracket = "0–12m" | "1–3y" | "3–5y" | "5+y";

export interface Stage1PhotoInput {
  slot: string;
  label: string;
  dataUrl: string;
}

export interface Stage1PreScreenResult {
  verificationId: string;
  screenedAt: string;
  status: "APPROVED" | "NEEDS_MORE_PHOTOS" | "REJECTED";
  approved: boolean;
  detectedCategory: VerificationCategory;
  detectedBrand: string;
  detectedTitle: string;
  ecdAgeBracket: EcdAgeBracket;
  conditionGrade: string;
  fairResaleMrp: number;
  fairBuyPrice: number;
  fairMonthlyRent: number;
  detectedGender: "Unisex" | "Boys" | "Girls";
  suggestedDescription: string;
  photoWarning?: string;
  confidence: number;
  sealStatus: "FACTORY_SEALED" | "OPENED_OR_BROKEN" | "NOT_APPLICABLE";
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
  aiTag: "AI Pre-Screened" | "Action Needed" | "Not Eligible";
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
  hubOrAgent: "Vernunt Trust Hub" | "Doorstep Pickup Agent";
  category: VerificationCategory;
  verifiedGrade: string;
  ecdAgeBracket?: string;
  expiryVerified?: string;
  batchVerified?: string;
  badge: "Vernunt Verified";
}

export interface Stage2AdminOverrideEntry {
  id: string;
  actor: string;
  action: string;
  reason: string;
  timestamp: string;
}

export interface Stage2BuyerResolution {
  choice: "CANCEL_FULL_REFUND" | "ACCEPT_ADJUSTMENT";
  resolvedAt: string;
  adjustedPrice?: number;
  refundAmount?: number;
  note?: string;
}

export interface Stage2PhysicalInspection {
  status: "PENDING" | "IN_PROGRESS" | "PASSED" | "FAILED_DISCREPANCY" | "AUTO_CANCELLED_CONSUMABLE";
  category: VerificationCategory;
  inspectorName?: string;
  hubOrAgent?: "Vernunt Trust Hub" | "Doorstep Pickup Agent";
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

let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey = "";

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "AI Pre-Screening service is not configured (GEMINI_API_KEY missing in Settings > Secrets)."
    );
  }
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAiClient;
}

export function formatStage1AiError(err: unknown): {
  status: number;
  message: string;
  code: string;
} {
  const raw = err instanceof Error ? err.message : String(err || "");
  const numericStatus =
    typeof (err as { status?: unknown })?.status === "number"
      ? ((err as { status: number }).status)
      : 0;
  const lower = raw.toLowerCase();

  if (lower.includes("gemini_api_key")) {
    return {
      status: 503,
      code: "MISSING_API_KEY",
      message:
        "AI photo scan is not configured right now. Please fill in the product details manually below.",
    };
  }

  if (
    numericStatus === 402 ||
    lower.includes('"code":402') ||
    lower.includes("prepayment credits are depleted") ||
    lower.includes("credits are depleted")
  ) {
    return {
      status: 402,
      code: "CREDITS_DEPLETED",
      message:
        "AI photo scan is temporarily paused because the linked Gemini API billing credits are depleted. Add credits or select a billing-enabled key in Settings > Secrets, or fill in the product details manually below.",
    };
  }

  if (
    numericStatus === 429 ||
    lower.includes('"code":429') ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit")
  ) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message:
        "AI photo scan is temporarily rate-limited or out of quota. Please try again shortly, check your Gemini API billing in Settings > Secrets, or fill in the product details manually below.",
    };
  }

  if (
    numericStatus === 403 ||
    lower.includes("permission_denied") ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid")
  ) {
    return {
      status: 503,
      code: "INVALID_API_KEY",
      message:
        "AI photo scan could not authenticate with the linked Gemini API key. Please check your key in Settings > Secrets, or fill in the product details manually below.",
    };
  }

  return {
    status: 422,
    code: "AI_SCAN_FAILED",
    message:
      raw && !raw.trim().startsWith("{")
        ? raw
        : "AI photo scan could not analyze this photo right now. Please retry or fill in the product details manually below.",
  };
}

export function normalizeVerificationCategory(raw: unknown): VerificationCategory {
  const lower = String(raw || "").trim().toLowerCase();
  if (lower.includes("book")) return "Books";
  if (
    lower.includes("consumable") ||
    lower.includes("diaper") ||
    lower.includes("skincare") ||
    lower.includes("feeding") ||
    lower.includes("health")
  ) {
    return "Consumables";
  }
  return "Toys";
}

export function normalizeEcdAgeBracket(raw: unknown): EcdAgeBracket {
  const text = String(raw || "").trim().toLowerCase();
  if (text.includes("0–12") || text.includes("0-12") || text.includes("infant") || text.includes("month")) {
    return "0–12m";
  }
  if (text.includes("1–3") || text.includes("1-3") || text.includes("toddler")) {
    return "1–3y";
  }
  if (text.includes("3–5") || text.includes("3-5") || text.includes("preschool")) {
    return "3–5y";
  }
  return "5+y";
}

export function getDefaultStage2Checklist(category: VerificationCategory): Stage2ChecklistItem[] {
  if (category === "Books") {
    return [
      {
        id: "edition_match",
        label: "Exact Edition & Title Match",
        description: "Confirm cover, edition, ISBN, and book count match the seller listing.",
        passed: null,
      },
      {
        id: "spine_binding",
        label: "Intact Spine & Binding",
        description: "Verify spine is unbroken, pages are firmly bound, and no loose sheets exist.",
        passed: null,
      },
      {
        id: "mold_odor",
        label: "Zero Mold, Moisture, or Odor",
        description: "Check pages for damp stains, mildew spots, smoke, or musty odor.",
        passed: null,
      },
      {
        id: "interior_grade_match",
        label: "Interior Wear Matches AI Grade",
        description: "Confirm scribbles, highlights, or creases match the Stage 1 AI condition grade.",
        passed: null,
      },
    ];
  }

  if (category === "Consumables") {
    return [
      {
        id: "factory_seal",
        label: "Unbroken Factory Shrink-Wrap / Tamper Seal",
        description: "Physically verify intact original factory seal with zero signs of opening or tampering.",
        passed: null,
      },
      {
        id: "printed_mrp",
        label: "Printed Retail MRP Verified",
        description: "Confirm printed retail MRP on outer packaging matches the listing.",
        passed: null,
      },
      {
        id: "expiry_ocr_match",
        label: "Physical Expiry & Batch Match Stage 1 OCR",
        description: "Verify printed Expiry Date & Batch Number match Stage 1 OCR and retain ≥ 6 months shelf life.",
        passed: null,
      },
    ];
  }

  // Toys (also covers Kids Gear)
  return [
    {
      id: "pieces_count",
      label: "All Pieces & Accessories Accounted For",
      description: "Count blocks, puzzle pieces, manuals, straps, and accessories against the listing.",
      passed: null,
    },
    {
      id: "electronics_test",
      label: "Battery, Electronic & Sound Module Test",
      description: "Test switches, lights, audio modules, and battery compartments (or mark N/A Pass if non-electronic).",
      passed: null,
    },
    {
      id: "smooth_edges",
      label: "Smooth Edges & Structural Stability",
      description: "Check for sharp splinters, cracks, rust, chipped paint, or loose choking-hazard parts.",
      passed: null,
    },
    {
      id: "hygiene_sanitization",
      label: "Hygiene & Sanitization Readiness",
      description: "Verify surface cleanliness and child-safe UV/steam sanitization readiness before dispatch.",
      passed: null,
    },
  ];
}

export function calculateRemainingShelfLifeMonths(expiryIso: string): number | null {
  const cleaned = String(expiryIso || "").trim();
  if (!cleaned) return null;

  // Support YYYY-MM-DD or YYYY-MM
  const match = cleaned.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
  let parsedDate: Date;
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = match[3] ? Number(match[3]) : 28;
    parsedDate = new Date(Date.UTC(year, month - 1, day));
  } else {
    parsedDate = new Date(cleaned);
  }

  if (Number.isNaN(parsedDate.getTime())) return null;
  const diffMs = parsedDate.getTime() - Date.now();
  const months = diffMs / (1000 * 60 * 60 * 24 * 30.4375);
  return Math.round(months * 10) / 10;
}

function parseInlineDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = String(dataUrl || "").match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  const data = match[2];
  // Limit 2 MB decoded bytes per photo
  const approxBytes = Math.floor((data.length * 3) / 4);
  if (approxBytes > 2 * 1024 * 1024 + 8192) return null;
  return { mimeType, data };
}

function normalizeWholeRupeeMrp(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1000;
  return Math.max(50, Math.round(value));
}

const PHOTO_WARNING_PATTERN =
  /\b(please upload|upload (?:a )?clear|clearer photo|re-upload|retake|not an eligible|ineligible|rather than an eligible|appears to show a (?:used )?(?:phone|smartphone|laptop|person|selfie|random)|not a kids|valid marketplace listing|photo is (?:blurry|unclear|dark|too dark))\b/i;

function splitDescriptionAndWarning(rawDesc: string, rawWarning: string): {
  cleanDescription: string;
  photoWarning: string;
} {
  const desc = String(rawDesc || "").trim();
  const warningParts: string[] = [];
  if (rawWarning && String(rawWarning).trim()) {
    warningParts.push(String(rawWarning).trim());
  }

  if (!desc) {
    return {
      cleanDescription: "",
      photoWarning: warningParts.join(" ").trim(),
    };
  }

  // Split into sentences and keep only actual product-description sentences in description.
  const sentences = desc
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const productSentences: string[] = [];
  for (const s of sentences) {
    if (PHOTO_WARNING_PATTERN.test(s)) {
      warningParts.push(s);
    } else {
      productSentences.push(s);
    }
  }

  return {
    cleanDescription: productSentences.join(" ").trim(),
    photoWarning: Array.from(new Set(warningParts)).join(" ").trim(),
  };
}

function normalizeConditionGradeByCategory(
  category: VerificationCategory,
  rawGrade: string,
  sealStatus: "FACTORY_SEALED" | "OPENED_OR_BROKEN" | "NOT_APPLICABLE"
): string {
  const lower = String(rawGrade || "").trim().toLowerCase();
  if (category === "Consumables") {
    return sealStatus === "OPENED_OR_BROKEN"
      ? "Opened / Unsealed (Not Eligible)"
      : "Brand New / Factory Sealed";
  }
  if (category === "Books") {
    if (lower.includes("brand new") || lower.includes("box")) return "Brand New";
    if (lower.includes("like new") || lower.includes("likely new")) return "Like New";
    return "Readable / Gently Used";
  }
  // Toys
  if (lower.includes("brand new") || lower.includes("box")) return "Brand New (Boxed)";
  if (lower.includes("like new") || lower.includes("likely new")) return "Like New";
  return "Gently Used";
}

export async function runStage1AiPreScreen(params: {
  selectedCategory?: string;
  photos: Stage1PhotoInput[];
  sellerTitle?: string;
  sellerBrand?: string;
  sellerMrp?: number;
}): Promise<Stage1PreScreenResult> {
  const photos = Array.isArray(params.photos) ? params.photos : [];
  if (photos.length === 0) {
    throw new Error("Please upload at least one clear product photo to run AI Pre-Screening.");
  }

  const parsedParts: Array<{ slot: string; label: string; mimeType: string; data: string }> = [];
  for (const photo of photos) {
    const parsed = parseInlineDataUrl(photo.dataUrl);
    if (!parsed) {
      throw new Error(
        `Photo "${photo.label || photo.slot}" must be a valid JPG, PNG, or WebP image under 2 MB.`
      );
    }
    parsedParts.push({
      slot: photo.slot || "main",
      label: photo.label || "Product Photo",
      mimeType: parsed.mimeType,
      data: parsed.data,
    });
  }

  const ai = getGeminiClient();
  const todayIso = new Date().toISOString().slice(0, 10);
  const categoryHint = params.selectedCategory
    ? normalizeVerificationCategory(params.selectedCategory)
    : undefined;

  const slotSummary = parsedParts.map((p, i) => `Image ${i + 1}: [${p.slot}] ${p.label}`).join("\n");

  const systemInstruction = `You are Vernunt's Hybrid Product Verification & Smart Listing Assistant AI for a kids marketplace (Toys, Books, and Consumables).
Today's date is ${todayIso}.
Inspect all uploaded product photographs carefully, auto-detect the product completely, estimate fair Indian market pricing, and return strict JSON following the schema.

Category Rules:
1. Category, ECD Metadata & Auto-Fill Details:
   - Classify into exactly one of: "Toys", "Books", or "Consumables". (Classify kids gear like strollers, car seats, scooters, walkers under "Toys".)
   - Identify brand, concise parent-friendly product title, gender ("Unisex", "Boys", or "Girls"), and Early Childhood Development (ECD) age bracket: "0–12m", "1–3y", "3–5y", or "5+y".
   - Write suggestedDescription strictly as a 2-3 sentence marketplace listing description ONLY about the actual product itself (what it is, visible condition, age suitability, key features parents look for). NEVER put photo-quality feedback, "please upload clear photos", upload instructions, eligibility warnings, or error/policy notices in suggestedDescription. If the photo is unclear, blurry, or does not show an eligible kids product, leave suggestedDescription as an empty string "" (or describe only the visible item factually without instructions) and put the warning/instruction in photoWarning instead.
   - Use photoWarning for any warning/notice about blurry/unclear photos, missing angles, or non-kids/ineligible items (otherwise leave photoWarning as "").
   - Estimate a fair original retail MRP (in INR, realistic whole-rupee price — do NOT force multiples of 500), a realistic used/pre-owned selling price fairBuyPrice (in INR, multiple of 50, typically 40%–70% of MRP based on visible condition & category; for Brand New/Factory Sealed ~75%–85%), and a fair monthly rental price fairMonthlyRent (in INR, multiple of 50, typically 15%–25% of MRP).

2. Toys Checks:
   - Scan for cracks, chipped paint, rust, missing parts, and small-part choking hazards.
   - Assign conditionGrade: "Brand New (Boxed)", "Like New", or "Gently Used".
   - Treat extra angles as optional helpful tips in missingAngles only if genuinely unclear.

3. Books Checks:
   - Inspect covers, spine, and visible pages for tears, heavy scribbles, water damage, or loose bindings.
   - Assign conditionGrade: "Brand New", "Like New", or "Readable / Gently Used".
   - Mention optional extra angles (like interior pages) only as helpful tips.

4. Consumables Checks (Diapers, Skincare, Feeding, Health):
   - STRICT SEALED-ONLY POLICY: Look closely for factory shrink-wrap or tamper-evident seals. Set sealStatus to "OPENED_OR_BROKEN" if the box/bottle is opened, unsealed, partially used, or seal is torn. Set "FACTORY_SEALED" only if factory sealed.
   - OCR EXPIRY & BATCH: Read the manufacturing/expiry label closely. Extract ocrExpiryDate in YYYY-MM-DD format (if only MM/YYYY is printed, use the last day of that month, e.g., 2027-08-31). Extract ocrBatchNumber as printed.
   - If no clear expiry/batch label photo is visible or readable, leave ocrExpiryDate empty and add "Clear close-up photo of the Expiry Date & Batch Number label" to missingAngles.
   - Condition grade must be "Brand New / Factory Sealed" if sealed, or "Opened / Unsealed (Not Eligible)" if opened.`;

  const userPromptText = `Analyze these ${parsedParts.length} product photo(s) to auto-detect the product, draft full listing details, and estimate fair used pricing in INR.
Seller selected category hint: ${categoryHint || "Auto-detect"}
Seller provided brand hint: ${params.sellerBrand || "Not provided"}
Seller provided title hint: ${params.sellerTitle || "Not provided"}
Seller provided MRP hint: ${params.sellerMrp ? `₹${params.sellerMrp}` : "Not provided"}
Uploaded image slots:
${slotSummary}`;

  const contentParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  for (const part of parsedParts) {
    contentParts.push({ text: `Slot [${part.slot}] — ${part.label}:` });
    contentParts.push({
      inlineData: {
        mimeType: part.mimeType,
        data: part.data,
      },
    });
  }
  contentParts.push({ text: userPromptText });

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: { parts: contentParts },
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedCategory: {
            type: Type.STRING,
            description: 'Must be "Toys", "Books", or "Consumables".',
          },
          detectedBrand: { type: Type.STRING },
          detectedTitle: { type: Type.STRING },
          detectedGender: {
            type: Type.STRING,
            description: 'Must be "Unisex", "Boys", or "Girls".',
          },
          ecdAgeBracket: {
            type: Type.STRING,
            description: 'Must be "0–12m", "1–3y", "3–5y", or "5+y".',
          },
          conditionGrade: { type: Type.STRING },
          fairResaleMrp: { type: Type.INTEGER },
          fairBuyPrice: {
            type: Type.INTEGER,
            description: "Estimated fair used/pre-owned selling price in INR (multiple of 50).",
          },
          fairMonthlyRent: { type: Type.INTEGER },
          confidence: { type: Type.NUMBER },
          sealStatus: {
            type: Type.STRING,
            description: '"FACTORY_SEALED", "OPENED_OR_BROKEN", or "NOT_APPLICABLE".',
          },
          ocrExpiryDate: {
            type: Type.STRING,
            description: "ISO YYYY-MM-DD extracted from packaging label, or empty string if not visible.",
          },
          ocrBatchNumber: {
            type: Type.STRING,
            description: "Batch/Lot code extracted from packaging label, or empty string.",
          },
          chokingHazardFlag: { type: Type.BOOLEAN },
          chokingHazardNote: { type: Type.STRING },
          defectsDetected: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          missingAngles: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestedDescription: {
            type: Type.STRING,
            description:
              "Strict 2-3 sentence product description ONLY about the item itself. Never include warnings, eligibility notices, or requests to upload clearer photos. Leave empty if no eligible product can be described.",
          },
          photoWarning: {
            type: Type.STRING,
            description:
              "Separate warning/instruction for blurry photos, unclear items, or ineligible non-kids products (e.g., 'Please upload clear photos of a kids toy, book, or sealed consumable.'). Empty string when photo is valid.",
          },
          summary: { type: Type.STRING },
        },
        required: [
          "detectedCategory",
          "detectedBrand",
          "detectedTitle",
          "detectedGender",
          "ecdAgeBracket",
          "conditionGrade",
          "fairResaleMrp",
          "fairBuyPrice",
          "fairMonthlyRent",
          "sealStatus",
          "chokingHazardFlag",
          "defectsDetected",
          "missingAngles",
          "suggestedDescription",
          "photoWarning",
          "summary",
        ],
      },
    },
  });

  const rawText = (response.text || "").trim();
  if (!rawText) {
    throw new Error("AI Pre-Screening returned an empty response. Please try again.");
  }

  let aiJson: Record<string, unknown>;
  try {
    aiJson = JSON.parse(rawText);
  } catch {
    throw new Error("AI Pre-Screening returned malformed output. Please retry with clearer photos.");
  }

  const detectedCategory = normalizeVerificationCategory(
    aiJson.detectedCategory || categoryHint || "Toys"
  );
  const effectiveCategory = categoryHint === "Consumables" ? "Consumables" : detectedCategory;
  const ecdAgeBracket = normalizeEcdAgeBracket(aiJson.ecdAgeBracket);

  const rawSeal = String(aiJson.sealStatus || "").toUpperCase();
  const sealStatus: "FACTORY_SEALED" | "OPENED_OR_BROKEN" | "NOT_APPLICABLE" =
    effectiveCategory === "Consumables"
      ? rawSeal === "OPENED_OR_BROKEN"
        ? "OPENED_OR_BROKEN"
        : "FACTORY_SEALED"
      : rawSeal === "FACTORY_SEALED" || rawSeal === "OPENED_OR_BROKEN"
      ? rawSeal
      : "NOT_APPLICABLE";

  const conditionGrade = normalizeConditionGradeByCategory(
    effectiveCategory,
    String(aiJson.conditionGrade || ""),
    sealStatus
  );

  const defectsDetected = Array.isArray(aiJson.defectsDetected)
    ? aiJson.defectsDetected.map((d) => String(d).trim()).filter(Boolean)
    : [];
  const missingAnglesSet = new Set<string>(
    Array.isArray(aiJson.missingAngles)
      ? aiJson.missingAngles.map((m) => String(m).trim()).filter(Boolean)
      : []
  );

  const uploadedSlots = new Set(parsedParts.map((p) => p.slot.toLowerCase()));
  const rejectionReasons: string[] = [];

  // Deterministic angle & policy guardrails
  let expiryDate = String(aiJson.ocrExpiryDate || "").trim();
  const batchNumber = String(aiJson.ocrBatchNumber || "").trim();
  let shelfLifeMonthsRemaining: number | undefined;

  if (effectiveCategory === "Consumables") {
    if (sealStatus === "OPENED_OR_BROKEN") {
      rejectionReasons.push(
        "Strict Sealed-Only Policy: Opened boxes, broken tamper-evident seals, or used consumables are not permitted. Only Brand New / Factory Sealed consumables can be listed."
      );
    }

    if (!uploadedSlots.has("expiry_label") && !expiryDate) {
      missingAnglesSet.add("Mandatory close-up photo of the Manufacturing / Expiry Date & Batch Number label");
    }

    if (expiryDate) {
      const remaining = calculateRemainingShelfLifeMonths(expiryDate);
      if (remaining === null) {
        expiryDate = "";
        missingAnglesSet.add("Clearer close-up of the Expiry Date label (OCR could not read the date clearly)");
      } else {
        shelfLifeMonthsRemaining = remaining;
        if (remaining <= 0) {
          rejectionReasons.push(
            `Auto-Rejected: Product is expired (OCR Expiry Date: ${expiryDate}).`
          );
        } else if (remaining < 6) {
          rejectionReasons.push(
            `Auto-Rejected: Consumables require at least 6 months of remaining shelf life (OCR Expiry Date: ${expiryDate}, ~${remaining} months remaining).`
          );
        }
      }
    } else if (uploadedSlots.has("expiry_label") && rejectionReasons.length === 0) {
      missingAnglesSet.add(
        "Re-upload a sharper, well-lit close-up of the Expiry Date & Batch Number label so OCR can verify ≥ 6 months shelf life"
      );
    }
  }

  const missingAngles = Array.from(missingAnglesSet);
  const fairResaleMrp = normalizeWholeRupeeMrp(
    Number(aiJson.fairResaleMrp) || Number(params.sellerMrp) || 1500
  );
  const gradeLower = conditionGrade.toLowerCase();
  const defaultBuyRatio =
    effectiveCategory === "Consumables"
      ? 0.8
      : gradeLower.includes("brand new") || gradeLower.includes("box")
      ? 0.7
      : gradeLower.includes("like new")
      ? 0.55
      : 0.4;
  const rawBuyPrice = Number(aiJson.fairBuyPrice);
  const fairBuyPrice =
    Number.isFinite(rawBuyPrice) && rawBuyPrice >= 50
      ? Math.max(50, Math.round(rawBuyPrice / 50) * 50)
      : Math.max(100, Math.round((fairResaleMrp * defaultBuyRatio) / 50) * 50);

  const rawRent = Number(aiJson.fairMonthlyRent);
  const fairMonthlyRent =
    Number.isFinite(rawRent) && rawRent >= 50
      ? Math.round(rawRent / 50) * 50
      : Math.max(150, Math.round((fairResaleMrp * 0.18) / 50) * 50);

  const rawGender = String(aiJson.detectedGender || "").trim().toLowerCase();
  const detectedGender: "Unisex" | "Boys" | "Girls" =
    rawGender === "boys" || rawGender === "boy"
      ? "Boys"
      : rawGender === "girls" || rawGender === "girl"
      ? "Girls"
      : "Unisex";

  let status: "APPROVED" | "NEEDS_MORE_PHOTOS" | "REJECTED" = "APPROVED";
  if (rejectionReasons.length > 0) {
    status = "REJECTED";
  } else if (effectiveCategory === "Consumables" && missingAngles.length > 0) {
    // Only consumables strictly block submission for missing expiry/batch label photos.
    // Single clear photo is accepted for Toys/Books/Kids Gear (admin reviews before publishing).
    status = "NEEDS_MORE_PHOTOS";
  }

  const confidenceRaw = Number(aiJson.confidence);
  const confidence =
    Number.isFinite(confidenceRaw) && confidenceRaw > 0
      ? Math.min(0.99, confidenceRaw > 1 ? confidenceRaw / 100 : confidenceRaw)
      : 0.92;

  const detectedBrand = String(aiJson.detectedBrand || params.sellerBrand || "Verified Brand").trim();
  const detectedTitle = String(aiJson.detectedTitle || params.sellerTitle || "Kids Product").trim();
  const summaryText =
    String(aiJson.summary || "").trim() ||
    `AI detected ${detectedBrand} ${detectedTitle} (${effectiveCategory}, ${conditionGrade}) suitable for ${ecdAgeBracket}.`;
  const { cleanDescription: suggestedDescription, photoWarning } = splitDescriptionAndWarning(
    String(aiJson.suggestedDescription || ""),
    String(aiJson.photoWarning || "")
  );

  return {
    verificationId: `VRN-AI-${Date.now().toString().slice(-6)}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`,
    screenedAt: new Date().toISOString(),
    status,
    approved: status === "APPROVED",
    detectedCategory: effectiveCategory,
    detectedBrand,
    detectedTitle,
    detectedGender,
    ecdAgeBracket,
    conditionGrade,
    fairResaleMrp,
    fairBuyPrice,
    fairMonthlyRent,
    suggestedDescription,
    photoWarning: photoWarning || undefined,
    confidence,
    sealStatus,
    sealIntact: sealStatus !== "OPENED_OR_BROKEN",
    expiryDate: expiryDate || undefined,
    batchNumber: batchNumber || undefined,
    shelfLifeMonthsRemaining,
    chokingHazardFlag: Boolean(aiJson.chokingHazardFlag),
    chokingHazardNote: String(aiJson.chokingHazardNote || "").trim() || undefined,
    defectsDetected,
    missingAngles,
    rejectionReasons,
    summary: summaryText,
    aiTag:
      status === "APPROVED"
        ? "AI Pre-Screened"
        : status === "NEEDS_MORE_PHOTOS"
        ? "Action Needed"
        : "Not Eligible",
  };
}
