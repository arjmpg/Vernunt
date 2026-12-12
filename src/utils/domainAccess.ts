import { AUTHORIZED_ROOT_ADMIN_EMAILS } from './security.ts';

export const PUBLIC_PRODUCTION_URL = 'https://app.vernunt.com';

const PUBLIC_ALLOWED_HOSTNAMES = new Set([
  'app.vernunt.com',
  'www.app.vernunt.com',
  'vernunt.com',
  'www.vernunt.com'
]);

const LOCAL_DEV_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]'
]);

export function getCurrentHostname(hostnameOverride?: string): string {
  const raw =
    hostnameOverride !== undefined
      ? hostnameOverride
      : typeof window !== 'undefined'
      ? window.location.hostname
      : '';
  return String(raw || '').trim().toLowerCase().split(':')[0];
}

export function isPublicProductionHostname(hostnameOverride?: string): boolean {
  const host = getCurrentHostname(hostnameOverride);
  return PUBLIC_ALLOWED_HOSTNAMES.has(host);
}

export function isLocalDevHostname(hostnameOverride?: string): boolean {
  const host = getCurrentHostname(hostnameOverride);
  return LOCAL_DEV_HOSTNAMES.has(host);
}

const AI_STUDIO_DEV_HOST_RE = /^ais-dev-[a-z0-9-]+\.[a-z0-9.-]+\.run\.app$/i;

export function isAiStudioDevHostname(hostnameOverride?: string): boolean {
  const host = getCurrentHostname(hostnameOverride);
  return AI_STUDIO_DEV_HOST_RE.test(host);
}

/**
 * Returns true on any non-public / preview hostname that is NOT an approved
 * public Vernunt domain or local loopback dev server.
 * All such hosts are strictly hidden from search engines and referrers.
 */
export function isRestrictedPrivateHostname(hostnameOverride?: string): boolean {
  const host = getCurrentHostname(hostnameOverride);
  if (!host) return false;
  if (PUBLIC_ALLOWED_HOSTNAMES.has(host)) return false;
  if (LOCAL_DEV_HOSTNAMES.has(host)) return false;
  return true;
}

/**
 * Returns true when the interactive Admin Sign-In Gate must lock the UI
 * (exempts the owner's own AI Studio dev preview workspace).
 */
export function requiresAdminGateOnHostname(hostnameOverride?: string): boolean {
  const host = getCurrentHostname(hostnameOverride);
  if (!isRestrictedPrivateHostname(host)) return false;
  if (isAiStudioDevHostname(host)) return false;
  return true;
}

export function isVerifiedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return AUTHORIZED_ROOT_ADMIN_EMAILS.includes(normalized);
}

/**
 * Ensures search engines never index private/preview hosts and no Referer leaks out.
 */
export function enforcePrivateHostNoIndexMeta(): void {
  if (typeof document === 'undefined' || !isRestrictedPrivateHostname()) return;

  const upsertMeta = (name: string, content: string) => {
    let tag = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
    if (!tag) {
      tag = document.createElement('meta');
      tag.name = name;
      document.head.appendChild(tag);
    }
    tag.content = content;
  };

  upsertMeta('robots', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
  upsertMeta('googlebot', 'noindex, nofollow, noarchive, nosnippet, noimageindex');
  upsertMeta('referrer', 'no-referrer');

  const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (canonical) {
    canonical.href = PUBLIC_PRODUCTION_URL;
  }
}
