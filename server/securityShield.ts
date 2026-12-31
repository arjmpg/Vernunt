import crypto from 'crypto';
import dns from 'dns';
import net from 'net';
import type { Express, Request, Response, NextFunction } from 'express';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export const AUTHORIZED_ADMIN_EMAILS = [
  'arjunmpgupta@gmail.com',
  'ardha@vernunt.com'
];

export const PUBLIC_PRODUCTION_URL = 'https://app.vernunt.com';

const PUBLIC_ALLOWED_HOSTS = new Set([
  'app.vernunt.com',
  'www.app.vernunt.com',
  'vernunt.com',
  'www.vernunt.com'
]);

const LOCAL_DEV_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]'
]);

export function getRequestHostname(req: Request): string {
  const rawForwarded = req.headers['x-forwarded-host'];
  const rawHost =
    (typeof rawForwarded === 'string' && rawForwarded.split(',')[0]?.trim()) ||
    (Array.isArray(rawForwarded) && rawForwarded[0]?.split(',')[0]?.trim()) ||
    (typeof req.headers.host === 'string' ? req.headers.host.split(',')[0]?.trim() : '') ||
    '';

  if (!rawHost) return '';
  // Strip IPv6 brackets or :port suffix safely
  const lower = rawHost.toLowerCase();
  if (lower.startsWith('[')) {
    const endBracket = lower.indexOf(']');
    return endBracket > 0 ? lower.slice(0, endBracket + 1) : lower;
  }
  return lower.split(':')[0].trim();
}

export function isPublicAllowedHostname(hostname: string): boolean {
  const clean = String(hostname || '').trim().toLowerCase().split(':')[0];
  return PUBLIC_ALLOWED_HOSTS.has(clean);
}

const AI_STUDIO_DEV_HOST_RE = /^ais-dev-[a-z0-9-]+\.[a-z0-9.-]+\.run\.app$/i;

export function isAiStudioDevHostname(hostname: string): boolean {
  const clean = String(hostname || '').trim().toLowerCase().split(':')[0];
  return AI_STUDIO_DEV_HOST_RE.test(clean);
}

/**
 * Returns true for any host that is NOT an explicit public Vernunt domain
 * or local loopback dev host. All such hosts are strictly hidden from search
 * engines, crawlers, and referrers.
 */
export function isRestrictedPrivateHost(req: Request): boolean {
  const hostname = getRequestHostname(req);
  if (!hostname) return false;
  if (PUBLIC_ALLOWED_HOSTS.has(hostname)) return false;
  if (LOCAL_DEV_HOSTS.has(hostname)) return false;
  return true;
}

/**
 * Returns true when the host must be completely hidden from public & search
 * engines and locked behind verified Admin Sign-In (exempts only the owner's
 * live AI Studio dev workspace ais-dev-*.run.app).
 */
export function requiresAdminDomainGate(req: Request): boolean {
  const hostname = getRequestHostname(req);
  if (!isRestrictedPrivateHost(req)) return false;
  if (isAiStudioDevHostname(hostname)) return false;
  return true;
}

const ADMIN_STEALTH_COOKIE_NAME = '__vnt_priv_sess';
const ADMIN_STEALTH_COOKIE_TTL_SEC = 8 * 60 * 60; // 8 hours
const ADMIN_STEALTH_SIGNING_KEY =
  process.env.ADMIN_GATE_SIGNING_KEY || crypto.randomBytes(32).toString('hex');

function parseCookieHeader(headerVal: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headerVal) return out;
  for (const part of headerVal.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function createSignedAdminStealthToken(email: string, uid: string): string {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_STEALTH_COOKIE_TTL_SEC;
  const payloadB64 = Buffer.from(JSON.stringify({ email, uid, exp }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_STEALTH_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifyAdminStealthCookie(req: Request): { email: string; uid: string } | null {
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const raw = cookies[ADMIN_STEALTH_COOKIE_NAME];
    if (!raw || !raw.includes('.')) return null;
    const [payloadB64, sig] = raw.split('.');
    if (!payloadB64 || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', ADMIN_STEALTH_SIGNING_KEY)
      .update(payloadB64)
      .digest('base64url');

    if (expectedSig.length !== sig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(sig))) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) return null;
    const email = String(payload?.email || '').trim().toLowerCase();
    if (!AUTHORIZED_ADMIN_EMAILS.includes(email)) return null;
    return { email, uid: String(payload?.uid || '') };
  } catch {
    return null;
  }
}

const ADMIN_API_TOKEN_PREFIX = 'vnt_adm_';

export function createSignedAdminApiToken(email: string, uid: string): string {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!AUTHORIZED_ADMIN_EMAILS.includes(cleanEmail)) {
    throw new Error('Unauthorized admin email for token issuance.');
  }
  return `${ADMIN_API_TOKEN_PREFIX}${createSignedAdminStealthToken(cleanEmail, uid)}`;
}

export function verifySignedAdminApiToken(token: string): VerifiedFirebaseUser | null {
  try {
    if (!token || !token.startsWith(ADMIN_API_TOKEN_PREFIX)) return null;
    const raw = token.slice(ADMIN_API_TOKEN_PREFIX.length);
    if (!raw.includes('.')) return null;
    const [payloadB64, sig] = raw.split('.');
    if (!payloadB64 || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', ADMIN_STEALTH_SIGNING_KEY)
      .update(payloadB64)
      .digest('base64url');

    if (expectedSig.length !== sig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(sig))) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) return null;
    const email = String(payload?.email || '').trim().toLowerCase();
    if (!AUTHORIZED_ADMIN_EMAILS.includes(email)) return null;

    return {
      uid: String(payload?.uid || 'admin-otp-session'),
      email,
      emailVerified: true,
      isAdmin: true
    };
  } catch {
    return null;
  }
}

const STEALTH_NOT_FOUND_HTML =
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex"><meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet, noimageindex"><meta name="referrer" content="no-referrer"><title>404 Not Found</title></head><body><h1>404 Not Found</h1></body></html>';

const STEALTH_ADMIN_ENTRY_PATH = '/__admin-portal';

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

const SENSITIVE_NO_STORE_API_RE =
  /^\/api\/(users|auth|partner-onboarding|digilocker|payments|razorpay|backup|domain-access|notify-approval|admin|wallet|google-sync|privacy)/i;

/**
 * Strictly enforces TLS/HTTPS encryption for all user data in transit on non-local hosts.
 * - Redirects cleartext HTTP GET/HEAD page requests to HTTPS (301).
 * - Rejects cleartext HTTP API requests (POST/PUT/PATCH/DELETE/GET /api/*) with 426 Upgrade Required
 *   so credentials, tokens, or personal data are never accepted over unencrypted HTTP.
 */
export function enforceHttpsInTransitMiddleware(req: Request, res: Response, next: NextFunction) {
  const reqPath = (req.path || '').toLowerCase();
  if (reqPath === '/healthz' || reqPath === '/api/health') {
    return next();
  }

  const hostname = getRequestHostname(req);
  if (!hostname || LOCAL_DEV_HOSTS.has(hostname)) {
    return next();
  }

  const rawProto = req.headers['x-forwarded-proto'];
  const forwardedProto = Array.isArray(rawProto)
    ? String(rawProto[0] || '').split(',')[0].trim().toLowerCase()
    : String(rawProto || '').split(',')[0].trim().toLowerCase();

  // Only enforce when behind a proxy that explicitly indicates cleartext HTTP
  if (forwardedProto === 'http' && !req.secure) {
    if (reqPath.startsWith('/api/') || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.setHeader('Upgrade', 'TLS/1.2, HTTP/1.1');
      res.setHeader('Connection', 'Upgrade');
      return res.status(426).json({
        success: false,
        error: 'Encrypted HTTPS connection is required for all API requests.'
      });
    }
    const safeHost = sanitizeHeaderValue(req.headers['x-forwarded-host'] || req.headers.host || hostname, 160);
    return res.redirect(301, `https://${safeHost}${req.originalUrl || '/'}`);
  }

  return next();
}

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

  const rawProto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    (typeof rawProto === 'string' && rawProto.split(',')[0].trim().toLowerCase() === 'https') ||
    (Array.isArray(rawProto) && String(rawProto[0] || '').split(',')[0].trim().toLowerCase() === 'https');

  if (isHttps) {
    // 2-year HSTS with preload & automatic browser upgrade of any subresource to HTTPS
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    res.setHeader('Content-Security-Policy', 'upgrade-insecure-requests');
  }

  // Prevent intermediate network proxies from caching sensitive user PII or auth payloads in transit
  if (SENSITIVE_NO_STORE_API_RE.test(req.path || '')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
  }

  // Strictly hide all non-public hosts from search engines, caches, and external referrers
  if (isRestrictedPrivateHost(req)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex, nocache');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Vary', 'Host, X-Forwarded-Host');
  }
  next();
}

const RESTRICTED_PUBLIC_DISCOVERY_PATH_RE =
  /^\/(sitemap(?:-[a-z0-9-]+)?\.xml|google-merchant-feed\.(?:xml|json)|google-events-feed\.json|rss\.xml|atom\.xml|llms\.txt|search-index\.json|.*\.md|manifest\.json|sw\.js|vernunt-indexnow-key\.txt|\.well-known\/.*)$/i;

const SEARCH_AND_PREVIEW_BOT_UA_RE =
  /(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|applebot|facebookexternalhit|facebot|twitterbot|linkedinbot|whatsapp|telegrambot|slackbot|discordbot|pinterest|ahrefsbot|semrushbot|mj12bot|dotbot|gptbot|chatgpt-user|claudebot|anthropic-ai|perplexitybot|ccbot|bytespider|petalbot|curl|wget|python-requests|scrapy|headlesschrome)/i;

const STATIC_PORTAL_ASSET_RE =
  /^\/(assets\/|images\/|uploads\/|src\/|@vite\/|@react-refresh|@fs\/|@id\/|node_modules\/|favicon\.(?:ico|png)|icon(?:-maskable)?\.svg|logo\.png|vernunt-logo\.png|apple-touch-icon\.png|pwa-[^/]+\.png)/i;

/**
 * Enforces total stealth on restricted private hosts (all non-app.vernunt.com hosts):
 * 1. Serves Disallow: / on /robots.txt
 * 2. Returns plain 404 Not Found (zero brand disclosure) to search/social bots and public discovery feeds
 * 3. On locked private hosts (all non-public hosts except owner's ais-dev preview), returns plain
 *    404 Not Found to every unauthenticated browser/API request so no one can tell the site exists;
 *    verified administrators can sign in via /__admin-portal which sets a signed HttpOnly cookie.
 */
export async function privateHostAdminGateMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!isRestrictedPrivateHost(req)) {
    return next();
  }

  const reqPath = (req.path || '').toLowerCase();

  if (reqPath === '/robots.txt') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
    return res.status(200).send('User-agent: *\nDisallow: /\n');
  }

  const userAgent = String(req.headers['user-agent'] || '');
  if (SEARCH_AND_PREVIEW_BOT_UA_RE.test(userAgent)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
    return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
  }

  if (RESTRICTED_PUBLIC_DISCOVERY_PATH_RE.test(reqPath)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
    return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
  }

  // Allow health probe & domain-access unlock/status endpoints
  if (
    reqPath === '/api/health' ||
    reqPath === '/api/domain-access/status' ||
    reqPath === '/api/domain-access/unlock' ||
    reqPath === '/api/domain-access/lock'
  ) {
    return next();
  }

  if (!requiresAdminDomainGate(req)) {
    return next();
  }

  // Check signed HttpOnly admin cookie OR verified Firebase Admin Bearer token
  const stealthCookieAdmin = verifyAdminStealthCookie(req);

  if (reqPath.startsWith('/api/')) {
    const user = await authenticateRequest(req, true);
    if (user?.isAdmin) {
      return next();
    }
    if (stealthCookieAdmin) {
      return next();
    }
    return res.status(404).json({
      success: false,
      error: 'Not found'
    });
  }

  // Non-API requests on locked private host:
  if (stealthCookieAdmin) {
    return next();
  }

  // Allow the secret admin sign-in entry path and its Vite/bundle assets only
  if (reqPath === STEALTH_ADMIN_ENTRY_PATH || STATIC_PORTAL_ASSET_RE.test(reqPath)) {
    return next();
  }

  // Every other path returns plain neutral 404 Not Found — zero Vernunt trace
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noimageindex, nocache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(404).send(STEALTH_NOT_FOUND_HTML);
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
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(enforceHttpsInTransitMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(privateHostAdminGateMiddleware);

  // Domain & Admin Access Status probe (neutral response on restricted hosts)
  app.get('/api/domain-access/status', async (req: AuthenticatedRequest, res: Response) => {
    const hostname = getRequestHostname(req);
    const restricted = isRestrictedPrivateHost(req);
    const gateRequired = requiresAdminDomainGate(req);
    const aiStudioDev = isAiStudioDevHostname(hostname);
    const user = await authenticateRequest(req, false);
    const cookieAdmin = verifyAdminStealthCookie(req);
    const authorizedAdmin = Boolean(user?.isAdmin) || Boolean(cookieAdmin) || aiStudioDev;
    return res.json({
      success: true,
      isRestrictedHost: restricted,
      requiresAdminGate: gateRequired,
      isAiStudioDevHost: aiStudioDev,
      isPublicHost: isPublicAllowedHostname(hostname),
      authorizedAdmin
    });
  });

  // Admin Stealth Unlock: verifies RS256 Firebase Admin ID token & issues HttpOnly signed session cookie
  app.post('/api/domain-access/unlock', async (req: AuthenticatedRequest, res: Response) => {
    const user = await authenticateRequest(req, false);
    if (!user || !user.isAdmin) {
      return res.status(403).json({
        success: false,
        authorizedAdmin: false
      });
    }
    const token = createSignedAdminStealthToken(user.email, user.uid);
    res.setHeader(
      'Set-Cookie',
      `${ADMIN_STEALTH_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${ADMIN_STEALTH_COOKIE_TTL_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
    return res.json({
      success: true,
      authorizedAdmin: true
    });
  });

  // Clear admin stealth unlock cookie on sign-out
  app.post('/api/domain-access/lock', (req: Request, res: Response) => {
    const hasCustomHeader = Boolean(req.headers['x-requested-with']);
    if (!hasCustomHeader) {
      return res.status(403).json({ success: false });
    }
    res.setHeader(
      'Set-Cookie',
      `${ADMIN_STEALTH_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
    return res.json({ success: true });
  });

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
      '/api/send-host-agreement-email',
      '/api/store/send-order-email',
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
  if (token) {
    if (token.startsWith(ADMIN_API_TOKEN_PREFIX)) {
      const adminTokenUser = verifySignedAdminApiToken(token);
      if (adminTokenUser) {
        req.verifiedUser = adminTokenUser;
        return adminTokenUser;
      }
    }
    const user = await verifyFirebaseIdToken(token);
    if (user) {
      req.verifiedUser = user;
      return user;
    }
  }
  const stealthCookieAdmin = verifyAdminStealthCookie(req);
  if (stealthCookieAdmin) {
    const cookieUser: VerifiedFirebaseUser = {
      uid: stealthCookieAdmin.uid || 'admin-stealth-cookie',
      email: stealthCookieAdmin.email,
      emailVerified: true,
      isAdmin: true
    };
    req.verifiedUser = cookieUser;
    return cookieUser;
  }
  return null;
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

  if (parsed.protocol !== 'https:') {
    throw new Error('Only encrypted HTTPS URLs are permitted.');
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
