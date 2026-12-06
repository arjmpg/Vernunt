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
 * Drop-in wrapper around native `fetch` that attaches `Authorization: Bearer <Firebase ID Token>`
 * on same-origin `/api/*` requests whenever a user is signed into Firebase Auth.
 * Safe in environments where `window.fetch` is a read-only getter.
 */
export async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.href
        : input.url;

    const isSameOriginApi =
      rawUrl.startsWith('/api/') ||
      (typeof window !== 'undefined' && rawUrl.startsWith(window.location.origin + '/api/'));

    if (isSameOriginApi && auth.currentUser) {
      const headers = new Headers(
        init?.headers || (input instanceof Request ? input.headers : undefined)
      );
      if (!headers.has('Authorization')) {
        const token = await auth.currentUser.getIdToken().catch(() => null);
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
      }
      return fetch(input, { ...init, headers });
    }
  } catch {
    // Fall back safely to native fetch
  }
  return fetch(input, init);
}

/**
 * Safely attempts to wrap `window.fetch` only if the property is configurable/writable.
 * Never throws in runtimes where `window.fetch` is a getter-only property; callers on
 * protected endpoints also use `authFetch` directly.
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
      try {
        const rawUrl =
          typeof input === 'string'
            ? input
            : input instanceof URL
            ? input.href
            : input.url;

        const isSameOriginApi =
          rawUrl.startsWith('/api/') ||
          rawUrl.startsWith(window.location.origin + '/api/');

        if (isSameOriginApi && auth.currentUser) {
          const headers = new Headers(
            init?.headers || (input instanceof Request ? input.headers : undefined)
          );
          if (!headers.has('Authorization')) {
            const token = await auth.currentUser.getIdToken().catch(() => null);
            if (token) {
              headers.set('Authorization', `Bearer ${token}`);
            }
          }
          return originalFetch(input, { ...init, headers });
        }
      } catch {
        // Fall back safely to native fetch
      }
      return originalFetch(input, init);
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
