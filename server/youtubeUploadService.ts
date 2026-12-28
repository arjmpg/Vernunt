import fs from "fs";

const YOUTUBE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const YOUTUBE_UPLOAD_URL =
  "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const YOUTUBE_VIDEOS_API_URL = "https://www.googleapis.com/youtube/v3/videos";
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_EMBED_URL_RE =
  /^https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})(?:\?[^#\s]*)?$/;

export interface YouTubeListingVideoMeta {
  title?: string;
  description?: string;
  category?: string;
  condition?: string;
  mrp?: number;
  buyPrice?: number;
  rentPrice?: number;
  rentPeriod?: string;
  listingId?: string;
  baseUrl?: string;
}

export interface YouTubeUploadResult {
  videoId: string;
  embedUrl: string;
  watchUrl: string;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function normalizeBaseUrl(raw?: string): string {
  const candidate = (raw || process.env.APP_URL || "").trim();
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // fall through to default
    }
  }
  return "https://vernunt.com";
}

export const DEFAULT_YOUTUBE_CHANNEL_EMAIL = "vernunt@gmail.com";

export function getYouTubeChannelEmail(): string {
  return process.env.YOUTUBE_CHANNEL_EMAIL?.trim() || DEFAULT_YOUTUBE_CHANNEL_EMAIL;
}

export function isYouTubeUploadConfigured(): boolean {
  return Boolean(
    process.env.YOUTUBE_CLIENT_ID?.trim() &&
      process.env.YOUTUBE_CLIENT_SECRET?.trim() &&
      process.env.YOUTUBE_REFRESH_TOKEN?.trim()
  );
}

export function extractYouTubeVideoId(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  const match = YOUTUBE_EMBED_URL_RE.exec(trimmed);
  if (!match) return null;
  return YOUTUBE_VIDEO_ID_RE.test(match[1]) ? match[1] : null;
}

export function isValidYouTubeVideoId(id: unknown): id is string {
  return typeof id === "string" && YOUTUBE_VIDEO_ID_RE.test(id.trim());
}

export function buildYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
}

export function buildYouTubeVideoTitle(meta: YouTubeListingVideoMeta): string {
  const cleanTitle = cleanText(meta.title, 72);
  if (cleanTitle) {
    return `${cleanTitle} | Vernunt Swap & Rent`.slice(0, 100);
  }
  return "Vernunt Kids Product Walkthrough | Swap, Rent & Pre-Owned";
}

export function buildVernuntCheckoutUrl(listingId?: string, baseUrl?: string): string {
  const origin = normalizeBaseUrl(baseUrl);
  const safeId = typeof listingId === "string" ? listingId.trim() : "";
  if (safeId && /^[A-Za-z0-9_-]{3,80}$/.test(safeId)) {
    return `${origin}/?tab=swap_rent&listing=${encodeURIComponent(safeId)}`;
  }
  return `${origin}/?tab=swap_rent`;
}

export function buildYouTubeVideoDescription(meta: YouTubeListingVideoMeta): string {
  const lines: string[] = [];
  const title = cleanText(meta.title, 120);
  const description = cleanText(meta.description, 1500);
  const category = cleanText(meta.category, 60);
  const condition = cleanText(meta.condition, 60);
  const checkoutUrl = buildVernuntCheckoutUrl(meta.listingId, meta.baseUrl);

  lines.push(title ? `${title}` : "Vernunt Swap, Rent & Pre-Owned Listing");
  lines.push("");

  if (description) {
    lines.push(description);
    lines.push("");
  }

  const details: string[] = [];
  if (category) details.push(`Category: ${category}`);
  if (condition) details.push(`Condition: ${condition}`);
  if (typeof meta.mrp === "number" && Number.isFinite(meta.mrp) && meta.mrp > 0) {
    details.push(`MRP: Rs. ${Math.round(meta.mrp).toLocaleString("en-IN")}`);
  }
  if (typeof meta.buyPrice === "number" && Number.isFinite(meta.buyPrice) && meta.buyPrice > 0) {
    details.push(`Buy Pre-Owned: Rs. ${Math.round(meta.buyPrice).toLocaleString("en-IN")}`);
  }
  if (typeof meta.rentPrice === "number" && Number.isFinite(meta.rentPrice) && meta.rentPrice > 0) {
    const period = cleanText(meta.rentPeriod, 20) || "Monthly";
    details.push(`Rent: Rs. ${Math.round(meta.rentPrice).toLocaleString("en-IN")} (${period})`);
  }

  if (details.length > 0) {
    lines.push(...details);
    lines.push("");
  }

  lines.push(`Checkout on Vernunt: ${checkoutUrl}`);
  lines.push("");
  lines.push("Verified neighborhood kids gear, toys, books & essentials — Swap, Rent or Buy on Vernunt.");
  lines.push("#Vernunt #KidsGear #ToySwap #ParentingIndia");

  return lines.join("\n").slice(0, 4800);
}

function buildVideoTags(meta: YouTubeListingVideoMeta): string[] {
  const tags = ["Vernunt", "Swap and Rent", "Kids Products", "Pre-Owned Kids"];
  const cat = cleanText(meta.category, 40);
  if (cat) tags.push(cat);
  return tags.slice(0, 10);
}

function resolvePrivacyStatus(): "public" | "unlisted" | "private" {
  const raw = (process.env.YOUTUBE_PRIVACY_STATUS || "public").trim().toLowerCase();
  if (raw === "unlisted" || raw === "private") return raw;
  return "public";
}

async function getYouTubeAccessToken(): Promise<string> {
  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim() || "";
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN?.trim() || "";

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Video hosting credentials are not configured.");
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const tokenRes = await fetch(YOUTUBE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => "");
    console.error("[YouTubeUpload] OAuth token refresh failed:", tokenRes.status, errText.slice(0, 300));
    throw new Error("Could not authenticate video upload service.");
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error("Video upload service did not return an access token.");
  }
  return tokenJson.access_token;
}

export async function uploadVideoFileToYouTube(params: {
  filePath: string;
  mimeType: string;
  meta: YouTubeListingVideoMeta;
}): Promise<YouTubeUploadResult> {
  const accessToken = await getYouTubeAccessToken();
  const fileBuffer = fs.readFileSync(params.filePath);
  const contentLength = fileBuffer.length;

  const snippet = {
    title: buildYouTubeVideoTitle(params.meta),
    description: buildYouTubeVideoDescription(params.meta),
    tags: buildVideoTags(params.meta),
    categoryId: "22",
  };
  const status = {
    privacyStatus: resolvePrivacyStatus(),
    selfDeclaredMadeForKids: false,
  };

  // Step 1: Start resumable upload session
  const initRes = await fetch(YOUTUBE_UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(contentLength),
      "X-Upload-Content-Type": params.mimeType || "video/mp4",
    },
    body: JSON.stringify({ snippet, status }),
  });

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => "");
    console.error("[YouTubeUpload] Resumable init failed:", initRes.status, errText.slice(0, 400));
    throw new Error("Could not start video upload right now.");
  }

  const uploadLocation = initRes.headers.get("location");
  if (!uploadLocation || !uploadLocation.startsWith("https://")) {
    throw new Error("Video upload session URL was invalid.");
  }

  // Step 2: Upload video bytes directly to YouTube storage
  const putRes = await fetch(uploadLocation, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Length": String(contentLength),
      "Content-Type": params.mimeType || "video/mp4",
    },
    body: fileBuffer,
  });

  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => "");
    console.error("[YouTubeUpload] Video byte upload failed:", putRes.status, errText.slice(0, 400));
    throw new Error("Video upload did not complete. Please try again.");
  }

  const uploaded = (await putRes.json()) as { id?: string };
  const videoId = typeof uploaded.id === "string" ? uploaded.id.trim() : "";
  if (!isValidYouTubeVideoId(videoId)) {
    throw new Error("Video upload returned an invalid video reference.");
  }

  return {
    videoId,
    embedUrl: buildYouTubeEmbedUrl(videoId),
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

export async function updateYouTubeVideoMetadata(params: {
  videoId: string;
  meta: YouTubeListingVideoMeta;
}): Promise<boolean> {
  if (!isYouTubeUploadConfigured() || !isValidYouTubeVideoId(params.videoId)) {
    return false;
  }

  try {
    const accessToken = await getYouTubeAccessToken();
    const updateRes = await fetch(`${YOUTUBE_VIDEOS_API_URL}?part=snippet`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        id: params.videoId,
        snippet: {
          title: buildYouTubeVideoTitle(params.meta),
          description: buildYouTubeVideoDescription(params.meta),
          tags: buildVideoTags(params.meta),
          categoryId: "22",
        },
      }),
    });

    if (!updateRes.ok) {
      const errText = await updateRes.text().catch(() => "");
      console.warn("[YouTubeUpload] Metadata update failed:", updateRes.status, errText.slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[YouTubeUpload] Metadata update error:", err instanceof Error ? err.message : err);
    return false;
  }
}
