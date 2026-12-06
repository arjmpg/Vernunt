import crypto from 'crypto';
import dns from 'dns';
import net from 'net';
import type { Express, Request, Response, NextFunction } from 'express';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export const AUTHORIZED_ADMIN_EMAILS = [
  'arjunmpgupta@gmail.com',
  'ardha@vernunt.com'
];

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  (firebaseConfig as any)?.projectId ||
  'gen-lang-client-0519197985';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

// Disposable / throwaway email domains commonly abused by spam bots
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'dispostable.com',
  'getnada.com',
  'maildrop.cc',
  'throwawaymail.com',
  'fakeinbox.com',
  'mintemail.com',
  'mohmal.com'
]);

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  isAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  verifiedUser?: VerifiedFirebaseUser;
}

// =========================================================================
// 1. HTML ESCAPING, HEADER SANITIZATION & PROTOTYPE POLLUTION STRIPPING
// =========================================================================

export function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHeaderValue(val: unknown, maxLen = 220): string {
  return String(val ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isDisposableEmail(email: string): boolean {
  const parts = String(email || '').trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  return DISPOSABLE_EMAIL_DOMAINS.has(parts[1]);
}

function stripDangerousKeys(obj: unknown, depth = 0): { hasNullByte: boolean } {
  if (depth > 12 || obj === null || obj === undefined) {
    return { hasNullByte: false };
  }
  if (typeof obj === 'string') {
    return { hasNullByte: obj.includes('\0') };
  }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const res = stripDangerousKeys(item, depth + 1);
      if (res.hasNullByte) return res;
    }
    return { hasNullByte: false };
  }
  if (typeof obj === 'object') {
    const rec = obj as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        delete rec[key];
        continue;
      }
      const res = stripDangerousKeys(rec[key], depth + 1);
      if (res.hasNullByte) return res;
    }
  }
  return { hasNullByte: false };
}

export function containsSuspiciousScriptOrSpam(text: string): string | null {
  if (!text) return null;
  const lowered = text.toLowerCase();
  if (
    /<script[\s>]/i.test(lowered) ||
    /javascript:/i.test(lowered) ||
    /on(error|load|click|mouseover|focus)\s*=/i.test(lowered) ||
    /<iframe[\s>]/i.test(lowered)
  ) {
    return 'Suspicious script or HTML content is not permitted.';
  }
  const urlMatches = text.match(/https?:\/\/[^\s]+/gi) || [];
  if (urlMatches.length >= 6) {
    return 'Excessive links detected in submission.';
  }
  return null;
}

// =========================================================================
// 2. CLIENT IP EXTRACTION & TIERED ANTI-SPAM RATE LIMITER + ABUSER COOLDOWN
// =========================================================================

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  let ip =
    (typeof forwarded === 'string' && forwarded.split(',')[0]?.trim()) ||
    (typeof req.headers['x-real-ip'] === 'string' && req.headers['x-real-ip'].trim()) ||
    req.socket?.remoteAddress ||
    req.ip ||
    '127.0.0.1';

  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

interface RateBucket {
  hits: number[];
  blockedUntil?: number;
}

interface ViolationTracker {
  count: number;
  resetAt: number;
  cooldownUntil?: number;
}

const rateBuckets = new Map<string, RateBucket>();
const ipViolations = new Map<string, ViolationTracker>();

// Periodic cleanup to keep memory bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    const fresh = bucket.hits.filter((t) => now - t < 30 * 60 * 1000);
    if (fresh.length === 0 && (!bucket.blockedUntil || bucket.blockedUntil <= now)) {
      rateBuckets.delete(key);
    } else {
      bucket.hits = fresh;
    }
  }
  for (const [ip, v] of ipViolations.entries()) {
    if (v.resetAt <= now && (!v.cooldownUntil || v.cooldownUntil <= now)) {
      ipViolations.delete(ip);
    }
  }
}, 5 * 60 * 1000).unref();

function recordViolation(ip: string): number {
  const now = Date.now();
  const existing = ipViolations.get(ip);
  if (!existing || existing.resetAt <= now) {
    ipViolations.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return 1;
  }
  existing.count += 1;
  if (existing.count >= 8) {
    existing.cooldownUntil = now + 15 * 60 * 1000;
  }
  return existing.count;
}

export interface RateLimitOptions {
  namespace: string;
  windowMs: number;
  maxRequests: number;
  keyExtractor?: (req: Request) => string | null;
  message?: string;
}

export function createRateLimiter(opts: RateLimitOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = getClientIp(req);

    // Check if IP is in abusive cooldown
    const violation = ipViolations.get(ip);
    if (violation?.cooldownUntil && violation.cooldownUntil > now) {
      const retryAfterSec = Math.ceil((violation.cooldownUntil - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: 'Too many requests detected from your network. Please wait a few minutes before trying again.',
        retryAfterSeconds: retryAfterSec
      });
    }

    const extraKey = opts.keyExtractor ? opts.keyExtractor(req) : null;
    const keysToCheck = [`${opts.namespace}:ip:${ip}`];
    if (extraKey) {
      keysToCheck.push(`${opts.namespace}:target:${extraKey.toLowerCase()}`);
    }

    for (const bucketKey of keysToCheck) {
      const bucket = rateBuckets.get(bucketKey) || { hits: [] };
      bucket.hits = bucket.hits.filter((ts) => now - ts < opts.windowMs);

      if (bucket.hits.length >= opts.maxRequests) {
        const oldest = bucket.hits[0] || now;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + opts.windowMs - now) / 1000));
        recordViolation(ip);
        res.setHeader('Retry-After', String(retryAfterSec));
        res.setHeader('X-RateLimit-Limit', String(opts.maxRequests));
        res.setHeader('X-RateLimit-Remaining', '0');
        return res.status(429).json({
          success: false,
          error:
            opts.message ||
            'Rate limit exceeded. Please wait a moment before sending another request.',
          retryAfterSeconds: retryAfterSec
        });
      }

      bucket.hits.push(now);
      rateBuckets.set(bucketKey, bucket);
    }

    res.setHeader('X-RateLimit-Limit', String(opts.maxRequests));
    next();
  };
}

// Pre-configured tiered limiters
export const globalApiRateLimiter = createRateLimiter({
  namespace: 'global_api',
  windowMs: 60 * 1000,
  maxRequests: 180,
  message: 'Too many API requests. Please slow down and try again shortly.'
});

export const otpRateLimiter = createRateLimiter({
  namespace: 'otp_dispatch',
  windowMs: 10 * 60 * 1000,
  maxRequests: 5,
  keyExtractor: (req) => {
    const target =
      req.body?.email ||
      req.body?.mobile ||
      req.body?.phone ||
      req.body?.phoneNumber ||
      '';
    const cleaned = String(target).trim().toLowerCase();
    return cleaned.length >= 5 ? cleaned : null;
  },
  message: 'Too many verification code requests. Please wait 10 minutes before requesting another code.'
});

export const authVerifyRateLimiter = createRateLimiter({
  namespace: 'auth_verify',
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many verification attempts. Please wait 15 minutes before trying again.'
});

export const emailDispatchRateLimiter = createRateLimiter({
  namespace: 'email_dispatch',
  windowMs: 10 * 60 * 1000,
  maxRequests: 8,
  keyExtractor: (req) => {
    const target = req.body?.toEmail || req.body?.email || req.body?.booking?.buyerEmail || '';
    const cleaned = String(target).trim().toLowerCase();
    return cleaned.includes('@') ? cleaned : null;
  },
  message: 'Email dispatch limit reached for anti-spam protection. Please try again in a few minutes.'
});

export const formSubmitRateLimiter = createRateLimiter({
  namespace: 'form_submit',
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many form submissions in a short period. Please wait a few minutes and try again.'
});

export const uploadRateLimiter = createRateLimiter({
  namespace: 'doc_upload',
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Upload limit reached. Please wait a few minutes before uploading additional files.'
});

// =========================================================================
// 3. HTTP SECURITY HEADERS & ANTI-SPAM BODY GUARD
// =========================================================================

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  // Never set X-Frame-Options: DENY so AI Studio preview iframe remains functional
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(self), payment=(self)'
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export function payloadSanitizerAndHoneypotMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.body && typeof req.body === 'object') {
    const { hasNullByte } = stripDangerousKeys(req.body);
    if (hasNullByte) {
      return res.status(400).json({
        success: false,
        error: 'Malformed input detected.'
      });
    }

    // Invisible honeypot trap fields — legitimate users never fill these
    const honeypotVal =
      req.body._hp_website ||
      req.body._hp_company ||
      req.body.hp_trap ||
      req.body._website_confirm;
    if (typeof honeypotVal === 'string' && honeypotVal.trim().length > 0) {
      recordViolation(getClientIp(req));
      return res.status(403).json({
        success: false,
        error: 'Automated spam submission blocked.'
      });
    }

    // Bot-speed check if form supplies _formOpenedAt timestamp
    if (req.body._formOpenedAt !== undefined) {
      const openedAt = Number(req.body._formOpenedAt);
      if (Number.isFinite(openedAt) && openedAt > 0) {
        const elapsedMs = Date.now() - openedAt;
        if (elapsedMs >= 0 && elapsedMs < 1500) {
          recordViolation(getClientIp(req));
          return res.status(400).json({
            success: false,
            error: 'Submission was too fast. Please review the form and try again.'
          });
        }
      }
    }
  }
  next();
}

export function installSecurityShield(app: Express) {
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use('/api', globalApiRateLimiter);
  app.use('/api', payloadSanitizerAndHoneypotMiddleware);

  // Apply strict anti-spam rate limits to high-abuse endpoints
  app.use(
    [
      '/api/auth/send-email-otp',
      '/api/auth/send-sms-otp',
      '/api/partner-onboarding/send-otp',
      '/api/digilocker/send-otp'
    ],
    otpRateLimiter
  );

  app.use(
    [
      '/api/auth/verify-email-otp',
      '/api/auth/verify-sms-otp',
      '/api/partner-onboarding/verify-otp',
      '/api/users/verify-password',
      '/api/users/change-password',
      '/api/digilocker/verify-otp'
    ],
    authVerifyRateLimiter
  );

  app.use(
    [
      '/api/notifications/send-email',
      '/api/send-ticket-email',
      '/api/send-vendor-agreement-email',
      '/api/store/send-order-email',
      '/api/send-specialist-email',
      '/api/send-care-email',
      '/api/send-event-published-email',
      '/api/admin/kyc-submitted-alert'
    ],
    emailDispatchRateLimiter
  );

  app.use(
    ['/api/partner-onboarding/submit', '/api/users/kyc-submit'],
    formSubmitRateLimiter
  );

  app.use(['/api/partner-onboarding/upload-doc'], uploadRateLimiter);
}

// =========================================================================
// 4. CRYPTOGRAPHIC FIREBASE ID TOKEN VERIFICATION (RS256 via Google Public Keys)
// =========================================================================

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedCerts).length > 0 && now < certsExpiresAt) {
    return cachedCerts;
  }

  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google public keys (${resp.status})`);
  }
  const data = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(300, parseInt(maxAgeMatch[1], 10)) : 3600;

  cachedCerts = data;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlDecodeToBuffer(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(base64, 'base64');
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!idToken || typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecodeToBuffer(parts[0]).toString('utf8'));
    const payload = JSON.parse(base64UrlDecodeToBuffer(parts[1]).toString('utf8'));

    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
      return null;
    }

    let certs = await getGoogleSecureTokenCerts();
    let certPem = certs[header.kid];
    if (!certPem) {
      // Force one refresh in case Google rotated keys
      certsExpiresAt = 0;
      certs = await getGoogleSecureTokenCerts();
      certPem = certs[header.kid];
      if (!certPem) return null;
    }

    const signedContent = `${parts[0]}.${parts[1]}`;
    const signature = base64UrlDecodeToBuffer(parts[2]);

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(signedContent);
    verifier.end();

    const isValid = verifier.verify(certPem, signature);
    if (!isValid) return null;

    const email = String(payload.email || '').trim().toLowerCase();
    const emailVerified = Boolean(payload.email_verified);
    const isAdmin = emailVerified && AUTHORIZED_ADMIN_EMAILS.includes(email);

    return {
      uid: payload.sub,
      email,
      emailVerified,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      isAdmin
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request, allowQueryToken = false): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (allowQueryToken && typeof req.query?.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

export async function authenticateRequest(
  req: AuthenticatedRequest,
  allowQueryToken = false
): Promise<VerifiedFirebaseUser | null> {
  if (req.verifiedUser) return req.verifiedUser;
  const token = extractBearerToken(req, allowQueryToken);
  if (!token) return null;
  const user = await verifyFirebaseIdToken(token);
  if (user) {
    req.verifiedUser = user;
  }
  return user;
}

export function requireAuth(options?: { allowQueryToken?: boolean }) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = await authenticateRequest(req, Boolean(options?.allowQueryToken));
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please sign in to continue.'
      });
    }
    next();
  };
}

export function requireAdmin(options?: { allowQueryToken?: boolean }) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = await authenticateRequest(req, Boolean(options?.allowQueryToken));
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Admin sign-in required. Missing or invalid session token.'
      });
    }
    if (!user.isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Verified Administrator account is required.'
      });
    }
    next();
  };
}

// =========================================================================
// 5. SSRF PROTECTION (BLOCK LOOPBACK, PRIVATE NETWORKS & METADATA ENDPOINTS)
// =========================================================================

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.startsWith('::ffff:') ? ip.slice(7) : ip;

  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map((n) => parseInt(n, 10));
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // AWS/GCP/Azure link-local metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    const lower = cleaned.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal' ||
    hostname === 'metadata'
  ) {
    throw new Error('Access to internal or local network hosts is blocked.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Access to private or reserved IP addresses is blocked.');
    }
    return parsed;
  }

  const records = await dns.promises.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Unable to resolve target host.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Target host resolves to a restricted private or internal network address.');
    }
  }
  return parsed;
}

// =========================================================================
// 6. UPLOAD MAGIC-BYTE VERIFICATION (PDF / PNG / JPEG)
// =========================================================================

export function verifyFileMagicBytes(buffer: Buffer, claimedMimeType: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  const mime = claimedMimeType.toLowerCase();

  if (mime === 'application/pdf') {
    // %PDF-
    return (
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    );
  }

  if (mime === 'image/png') {
    // 89 50 4E 47 0D 0A 1A 0A
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    // FF D8 FF
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  return false;
}
