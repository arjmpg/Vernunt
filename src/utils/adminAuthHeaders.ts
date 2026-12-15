import { auth } from './firebase.ts';

let fetchInterceptorInstalled = false;

/**
 * Returns a fresh Firebase ID token for the currently signed-in user (if any).
 */
export async function getFirebaseBearerToken(): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Builds headers with Authorization: Bearer <Firebase ID Token> for protected API routes.
 */
export async function getAuthenticatedHeaders(
  extraHeaders: Record<string, string> = {}
): Promise<Record<string, string>> {
  const token = await getFirebaseBearerToken();
  if (!token) return { ...extraHeaders };
  return {
    ...extraHeaders,
    Authorization: `Bearer ${token}`
  };
}

/**
 * Ensures any non-localhost absolute HTTP URL is upgraded to HTTPS before leaving the client,
 * guaranteeing all user data and credentials travel strictly over encrypted TLS.
 */
function upgradeToHttpsIfNeeded(input: RequestInfo | URL): RequestInfo | URL {
  try {
    if (typeof input === 'string' && input.toLowerCase().startsWith('http://')) {
      const parsed = new URL(input);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') {
        parsed.protocol = 'https:';
        return parsed.toString();
      }
    } else if (input instanceof URL && input.protocol === 'http:') {
      const host = input.hostname.toLowerCase();
      if (host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') {
        const secureUrl = new URL(input.href);
        secureUrl.protocol = 'https:';
        return secureUrl;
      }
    }
  } catch {
    // Keep original input if URL parsing fails (e.g. relative paths)
  }
  return input;
}

/**
 * Drop-in wrapper around native `fetch` that enforces HTTPS on external requests and attaches
 * `Authorization: Bearer <Firebase ID Token>` on same-origin `/api/*` requests whenever signed in.
 * Safe in environments where `window.fetch` is a read-only getter.
 */
export async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const secureInput = upgradeToHttpsIfNeeded(input);
  try {
    const rawUrl =
      typeof secureInput === 'string'
        ? secureInput
        : secureInput instanceof URL
        ? secureInput.href
        : secureInput.url;

    const isSameOriginApi =
      rawUrl.startsWith('/api/') ||
      (typeof window !== 'undefined' && rawUrl.startsWith(window.location.origin + '/api/'));

    if (isSameOriginApi && auth.currentUser) {
      const headers = new Headers(
        init?.headers || (secureInput instanceof Request ? secureInput.headers : undefined)
      );
      if (!headers.has('Authorization')) {
        const token = await auth.currentUser.getIdToken().catch(() => null);
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
      }
      return fetch(secureInput, { ...init, headers });
    }
  } catch {
    // Fall back safely to native fetch
  }
  return fetch(secureInput, init);
}

/**
 * Safely attempts to wrap `window.fetch` only if the property is configurable/writable.
 * Upgrades any non-local HTTP URL to HTTPS and attaches auth tokens on same-origin `/api/*` calls.
 */
export function installAuthenticatedApiInterceptor(): void {
  if (typeof window === 'undefined' || fetchInterceptorInstalled) return;
  fetchInterceptorInstalled = true;

  try {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'fetch');
    // Skip patching when `fetch` is defined as a getter-only or non-configurable property
    if (descriptor && (!descriptor.configurable || (descriptor.get && !descriptor.set))) {
      return;
    }

    const originalFetch = window.fetch.bind(window);
    const wrappedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const secureInput = upgradeToHttpsIfNeeded(input);
      try {
        const rawUrl =
          typeof secureInput === 'string'
            ? secureInput
            : secureInput instanceof URL
            ? secureInput.href
            : secureInput.url;

        const isSameOriginApi =
          rawUrl.startsWith('/api/') ||
          rawUrl.startsWith(window.location.origin + '/api/');

        if (isSameOriginApi && auth.currentUser) {
          const headers = new Headers(
            init?.headers || (secureInput instanceof Request ? secureInput.headers : undefined)
          );
          if (!headers.has('Authorization')) {
            const token = await auth.currentUser.getIdToken().catch(() => null);
            if (token) {
              headers.set('Authorization', `Bearer ${token}`);
            }
          }
          return originalFetch(secureInput, { ...init, headers });
        }
      } catch {
        // Fall back safely to native fetch
      }
      return originalFetch(secureInput, init);
    };

    Object.defineProperty(window, 'fetch', {
      configurable: true,
      writable: true,
      value: wrappedFetch
    });
  } catch {
    // Non-fatal: protected callers use authFetch directly
  }
}

/**
 * Authenticated file download helper for protected Admin archive/backup endpoints.
 */
export async function downloadProtectedFile(apiPath: string, fallbackFilename: string): Promise<void> {
  const headers = await getAuthenticatedHeaders();
  const res = await fetch(apiPath, { headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Download failed (${res.status}). Admin sign-in required.`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
}
