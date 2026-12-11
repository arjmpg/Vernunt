import type { Express, Request, Response } from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { authenticateRequest } from "./securityShield.ts";

export type GoogleWalletPassKind = "event_ticket" | "family_pass";

export interface GoogleWalletPassRecord {
  id: string;
  objectId: string;
  classId: string;
  kind: GoogleWalletPassKind;
  ownerId: string;
  title: string;
  subtitle: string;
  holderName: string;
  ticketNumber: string;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  locality?: string;
  tierName?: string;
  verificationBadge?: string;
  qrValue: string;
  configured: boolean;
  saveUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const PASSES_FILE = path.join(DATA_DIR, "google_wallet_passes.json");

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readPassesStore(): GoogleWalletPassRecord[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(PASSES_FILE)) return [];
    const raw = fs.readFileSync(PASSES_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn("[GoogleWallet] Failed to read pass store:", err);
    return [];
  }
}

function writePassesStore(records: GoogleWalletPassRecord[]): void {
  ensureDataDir();
  fs.writeFileSync(PASSES_FILE, JSON.stringify(records, null, 2), "utf8");
}

function sanitizeText(input: unknown, maxLen = 140): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

function sanitizePassSlug(input: unknown, fallback: string): string {
  const cleaned = String(input || "")
    .replace(/[^A-Za-z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

function base64UrlEncode(input: string | Buffer): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function getGoogleWalletConfig() {
  const issuerId = (process.env.GOOGLE_WALLET_ISSUER_ID || "").trim();
  const serviceAccountEmail = (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || "").trim();
  const rawPrivateKey = (process.env.GOOGLE_WALLET_PRIVATE_KEY || "").trim();
  const privateKey = rawPrivateKey ? rawPrivateKey.replace(/\\n/g, "\n") : "";
  const eventClassSuffix = sanitizePassSlug(
    process.env.GOOGLE_WALLET_EVENT_CLASS_SUFFIX || "vernunt_event_ticket_v1",
    "vernunt_event_ticket_v1"
  );
  const familyClassSuffix = sanitizePassSlug(
    process.env.GOOGLE_WALLET_FAMILY_CLASS_SUFFIX || "vernunt_family_pass_v1",
    "vernunt_family_pass_v1"
  );

  const missing: string[] = [];
  if (!issuerId) missing.push("GOOGLE_WALLET_ISSUER_ID");
  if (!serviceAccountEmail) missing.push("GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL");
  if (!privateKey || !privateKey.includes("PRIVATE KEY")) missing.push("GOOGLE_WALLET_PRIVATE_KEY");

  return {
    issuerId,
    serviceAccountEmail,
    privateKey,
    eventClassSuffix,
    familyClassSuffix,
    configured: missing.length === 0,
    missing,
  };
}

function signGoogleWalletSaveJwt(
  payload: Record<string, unknown>,
  origins: string[]
): { saveUrl: string; signed: true } | { saveUrl: null; signed: false; error: string } {
  const cfg = getGoogleWalletConfig();
  if (!cfg.configured) {
    return {
      saveUrl: null,
      signed: false,
      error: `Missing server environment variables: ${cfg.missing.join(", ")}`,
    };
  }

  try {
    const header = { alg: "RS256", typ: "JWT" };
    const claims = {
      iss: cfg.serviceAccountEmail,
      aud: "google",
      typ: "savetowallet",
      iat: Math.floor(Date.now() / 1000),
      origins: origins.length > 0 ? origins : ["https://app.vernunt.com"],
      payload,
    };

    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedClaims = base64UrlEncode(JSON.stringify(claims));
    const signingInput = `${encodedHeader}.${encodedClaims}`;

    const signer = crypto.createSign("RSA-SHA256");
    signer.update(signingInput);
    signer.end();
    const signature = signer.sign(cfg.privateKey);
    const jwt = `${signingInput}.${base64UrlEncode(signature)}`;

    return {
      saveUrl: `https://pay.google.com/gp/v/save/${jwt}`,
      signed: true,
    };
  } catch (err: any) {
    console.error("[GoogleWallet] RSA-SHA256 JWT signing error:", err?.message || err);
    return {
      saveUrl: null,
      signed: false,
      error: "Could not sign Google Wallet pass JWT. Verify GOOGLE_WALLET_PRIVATE_KEY is a valid PEM RSA private key.",
    };
  }
}

function getAllowedOrigins(req: Request): string[] {
  const origins = new Set<string>(["https://app.vernunt.com"]);
  const appUrl = (process.env.APP_URL || "").trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    origins.add(appUrl.replace(/\/+$/, ""));
  }
  const reqOrigin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (reqOrigin && /^https?:\/\//i.test(reqOrigin)) {
    origins.add(reqOrigin.replace(/\/+$/, ""));
  }
  return Array.from(origins).slice(0, 6);
}

async function resolveOwnerScope(
  req: Request,
  requestedUserId?: string
): Promise<{ ownerId: string; isAdmin: boolean; verified: boolean }> {
  const authUser = await authenticateRequest(req);
  if (authUser) {
    const isAdmin = authUser.role === "admin";
    if (isAdmin && requestedUserId) {
      return { ownerId: sanitizePassSlug(requestedUserId, authUser.uid), isAdmin: true, verified: true };
    }
    return { ownerId: sanitizePassSlug(authUser.uid, "parent"), isAdmin, verified: true };
  }
  const fallback = sanitizePassSlug(requestedUserId || "guest_family", "guest_family");
  return { ownerId: fallback, isAdmin: false, verified: false };
}

export function registerGoogleWalletRoutes(app: Express): void {
  // 1. Live Google Wallet configuration & status check (never exposes private keys)
  app.get("/api/google-wallet/status", (_req: Request, res: Response) => {
    const cfg = getGoogleWalletConfig();
    const passes = readPassesStore();
    return res.json({
      success: true,
      provider: "Google Wallet",
      exclusiveWallet: true,
      configured: cfg.configured,
      issuerIdMasked: cfg.issuerId ? `${cfg.issuerId.slice(0, 4)}••••${cfg.issuerId.slice(-4)}` : null,
      serviceAccountConfigured: Boolean(cfg.serviceAccountEmail),
      privateKeyConfigured: Boolean(cfg.privateKey && cfg.privateKey.includes("PRIVATE KEY")),
      missingEnvVars: cfg.missing,
      totalIssuedPasses: passes.length,
    });
  });

  // 2. List user's Google Wallet passes
  app.get("/api/google-wallet/passes", async (req: Request, res: Response) => {
    try {
      const requestedOwner = typeof req.query.userId === "string" ? req.query.userId : undefined;
      const scope = await resolveOwnerScope(req, requestedOwner);
      const allPasses = readPassesStore();
      const filtered = scope.isAdmin && !requestedOwner
        ? allPasses
        : allPasses.filter((p) => p.ownerId === scope.ownerId);

      return res.json({
        success: true,
        provider: "Google Wallet",
        configured: getGoogleWalletConfig().configured,
        passes: filtered.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        ),
      });
    } catch (err: any) {
      console.error("[GoogleWallet] List passes error:", err);
      return res.status(500).json({ success: false, error: "Could not load Google Wallet passes." });
    }
  });

  // 3. Create / sign a Google Wallet Event Ticket Pass (eventTicketObjects)
  app.post("/api/google-wallet/passes/event-ticket", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const ticketNumber = sanitizeText(body.ticketNumber, 64);
      const eventTitle = sanitizeText(body.eventTitle, 140);
      const attendeeName = sanitizeText(body.attendeeName || body.childName || body.parentName, 100);
      const parentName = sanitizeText(body.parentName || attendeeName, 100);
      const venue = sanitizeText(body.venue || "Vernunt Verified Event Venue", 140);
      const eventDate = sanitizeText(body.eventDate || "Upcoming", 60);
      const eventTime = sanitizeText(body.eventTime || "Scheduled", 60);
      const tierName = sanitizeText(body.tierName || "Standard Admission", 80);
      const qrValue = sanitizeText(body.qrPayload || ticketNumber, 450);

      if (!ticketNumber || !eventTitle) {
        return res.status(400).json({
          success: false,
          error: "ticketNumber and eventTitle are required to generate a Google Wallet event pass.",
        });
      }

      const scope = await resolveOwnerScope(req, typeof body.userId === "string" ? body.userId : undefined);
      const cfg = getGoogleWalletConfig();
      const issuerPrefix = cfg.issuerId || "VERNUNT_ISSUER_PENDING";
      const classId = `${issuerPrefix}.${cfg.eventClassSuffix}`;
      const objectSuffix = sanitizePassSlug(`evt_${ticketNumber}_${scope.ownerId}`, `evt_${Date.now()}`);
      const objectId = `${issuerPrefix}.${objectSuffix}`;

      const eventTicketObject = {
        id: objectId,
        classId,
        state: "ACTIVE",
        ticketHolderName: attendeeName || parentName || "Vernunt Guest",
        ticketNumber,
        seatInfo: {
          seat: { defaultValue: { language: "en-IN", value: tierName } },
          section: { defaultValue: { language: "en-IN", value: "Verified Entry" } },
        },
        barcode: {
          type: "QR_CODE",
          value: qrValue || ticketNumber,
          alternateText: ticketNumber,
        },
        textModulesData: [
          { id: "event_name", header: "EVENT", body: eventTitle },
          { id: "schedule", header: "DATE & TIME", body: `${eventDate} · ${eventTime}` },
          { id: "venue", header: "VENUE", body: venue },
          { id: "guardian", header: "VERIFIED PARENT", body: parentName || "Vernunt Guardian" },
        ],
        hexBackgroundColor: "#0f172a",
      };

      const signResult = signGoogleWalletSaveJwt(
        { eventTicketObjects: [eventTicketObject] },
        getAllowedOrigins(req)
      );

      const now = new Date().toISOString();
      const passes = readPassesStore();
      const existingIdx = passes.findIndex(
        (p) => p.ownerId === scope.ownerId && p.kind === "event_ticket" && p.ticketNumber === ticketNumber
      );

      const record: GoogleWalletPassRecord = {
        id: existingIdx >= 0 ? passes[existingIdx].id : `gw_evt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        objectId,
        classId,
        kind: "event_ticket",
        ownerId: scope.ownerId,
        title: eventTitle,
        subtitle: `${tierName} · ${eventDate}`,
        holderName: attendeeName || parentName || "Vernunt Guest",
        ticketNumber,
        eventDate,
        eventTime,
        venue,
        tierName,
        qrValue: qrValue || ticketNumber,
        configured: signResult.signed,
        saveUrl: signResult.saveUrl,
        createdAt: existingIdx >= 0 ? passes[existingIdx].createdAt : now,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        passes[existingIdx] = record;
      } else {
        passes.unshift(record);
      }
      writePassesStore(passes.slice(0, 500));

      return res.json({
        success: true,
        provider: "Google Wallet",
        configured: signResult.signed,
        saveUrl: signResult.saveUrl,
        missingEnvVars: cfg.missing,
        passObject: eventTicketObject,
        passRecord: record,
      });
    } catch (err: any) {
      console.error("[GoogleWallet] Event ticket pass error:", err);
      return res.status(500).json({ success: false, error: "Could not create Google Wallet event pass." });
    }
  });

  // 4. Create / sign a Google Wallet Verified Family Pass (genericObjects)
  app.post("/api/google-wallet/passes/family-pass", async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const parentName = sanitizeText(body.parentName, 100);
      const locality = sanitizeText(body.locality || "Bengaluru", 100);
      const verificationBadge = sanitizeText(body.verificationBadge || "Verified Parent", 60);
      const memberCode = sanitizeText(
        body.memberCode || `VRN-FAM-${Date.now().toString().slice(-6)}`,
        64
      );

      if (!parentName) {
        return res.status(400).json({
          success: false,
          error: "parentName is required to generate a Vernunt Verified Family Pass.",
        });
      }

      const scope = await resolveOwnerScope(req, typeof body.userId === "string" ? body.userId : undefined);
      const cfg = getGoogleWalletConfig();
      const issuerPrefix = cfg.issuerId || "VERNUNT_ISSUER_PENDING";
      const classId = `${issuerPrefix}.${cfg.familyClassSuffix}`;
      const objectSuffix = sanitizePassSlug(`fam_${scope.ownerId}`, `fam_${Date.now()}`);
      const objectId = `${issuerPrefix}.${objectSuffix}`;

      const qrValue = JSON.stringify({
        type: "VERNUNT_FAMILY_PASS",
        memberCode,
        parentName,
        locality,
        badge: verificationBadge,
      });

      const genericObject = {
        id: objectId,
        classId,
        state: "ACTIVE",
        cardTitle: {
          defaultValue: { language: "en-IN", value: "Vernunt Verified Family" },
        },
        subheader: {
          defaultValue: { language: "en-IN", value: verificationBadge },
        },
        header: {
          defaultValue: { language: "en-IN", value: parentName },
        },
        textModulesData: [
          { id: "member_id", header: "MEMBER PASS ID", body: memberCode },
          { id: "locality", header: "NEIGHBORHOOD", body: locality },
          { id: "privacy", header: "DPDP SHIELD", body: "Child details kept private" },
        ],
        barcode: {
          type: "QR_CODE",
          value: qrValue,
          alternateText: memberCode,
        },
        hexBackgroundColor: "#0f172a",
      };

      const signResult = signGoogleWalletSaveJwt(
        { genericObjects: [genericObject] },
        getAllowedOrigins(req)
      );

      const now = new Date().toISOString();
      const passes = readPassesStore();
      const existingIdx = passes.findIndex(
        (p) => p.ownerId === scope.ownerId && p.kind === "family_pass"
      );

      const record: GoogleWalletPassRecord = {
        id: existingIdx >= 0 ? passes[existingIdx].id : `gw_fam_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        objectId,
        classId,
        kind: "family_pass",
        ownerId: scope.ownerId,
        title: "Vernunt Verified Family Pass",
        subtitle: `${verificationBadge} · ${locality}`,
        holderName: parentName,
        ticketNumber: memberCode,
        locality,
        verificationBadge,
        qrValue,
        configured: signResult.signed,
        saveUrl: signResult.saveUrl,
        createdAt: existingIdx >= 0 ? passes[existingIdx].createdAt : now,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        passes[existingIdx] = record;
      } else {
        passes.unshift(record);
      }
      writePassesStore(passes.slice(0, 500));

      return res.json({
        success: true,
        provider: "Google Wallet",
        configured: signResult.signed,
        saveUrl: signResult.saveUrl,
        missingEnvVars: cfg.missing,
        passObject: genericObject,
        passRecord: record,
      });
    } catch (err: any) {
      console.error("[GoogleWallet] Family pass error:", err);
      return res.status(500).json({ success: false, error: "Could not create Google Wallet family pass." });
    }
  });

  // 5. Remove a saved pass from user's Google Wallet sync list
  app.delete("/api/google-wallet/passes/:passId", async (req: Request, res: Response) => {
    try {
      const passId = sanitizePassSlug(req.params.passId, "");
      if (!passId) {
        return res.status(400).json({ success: false, error: "Invalid passId." });
      }
      const requestedOwner = typeof req.query.userId === "string" ? req.query.userId : undefined;
      const scope = await resolveOwnerScope(req, requestedOwner);
      const passes = readPassesStore();
      const target = passes.find((p) => p.id === passId);

      if (!target) {
        return res.status(404).json({ success: false, error: "Pass not found." });
      }
      if (!scope.isAdmin && target.ownerId !== scope.ownerId) {
        return res.status(403).json({ success: false, error: "Not authorized to remove this pass." });
      }

      const next = passes.filter((p) => p.id !== passId);
      writePassesStore(next);

      return res.json({ success: true, removedId: passId });
    } catch (err: any) {
      console.error("[GoogleWallet] Delete pass error:", err);
      return res.status(500).json({ success: false, error: "Could not remove pass." });
    }
  });
}
