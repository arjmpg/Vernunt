import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

const TRUSTED_APP_HOSTS = new Set([
  'app.vernunt.com',
  'www.app.vernunt.com',
  'vernunt.com',
  'www.vernunt.com',
]);

const DISMISS_KEY = 'vernunt_open_in_app_dismissed';
const FALLBACK_PARAM = 'open_app_fallback';

function buildAndroidIntentUrl(targetPackage: string): string | null {
  if (typeof window === 'undefined') return null;

  const { hostname, pathname, search, hash } = window.location;
  const normalizedHost = hostname.toLowerCase();
  if (!TRUSTED_APP_HOSTS.has(normalizedHost)) {
    return null;
  }

  const cleanParams = new URLSearchParams(search || '');
  cleanParams.delete(FALLBACK_PARAM);
  const cleanSearch = cleanParams.toString();
  const pathAndQuery = `${pathname || '/'}${cleanSearch ? `?${cleanSearch}` : ''}${hash || ''}`;

  const fallbackParams = new URLSearchParams(cleanParams);
  fallbackParams.set(FALLBACK_PARAM, '1');
  const fallbackUrl = `https://${normalizedHost}${pathname || '/'}?${fallbackParams.toString()}${hash || ''}`;
  const fallback = encodeURIComponent(fallbackUrl);

  return `intent://${normalizedHost}${pathAndQuery}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${targetPackage};S.browser_fallback_url=${fallback};end`;
}

export const OpenInAppBanner: React.FC = () => {
  const {
    isAndroid,
    isInstalled,
    hasInstalledWebApp,
    installedAndroidPackage,
  } = usePWAInstall();

  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return sessionStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [fallbackTriggered, setFallbackTriggered] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).get(FALLBACK_PARAM) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!fallbackTriggered || typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has(FALLBACK_PARAM)) {
        url.searchParams.delete(FALLBACK_PARAM);
        const nextQuery = url.searchParams.toString();
        window.history.replaceState({}, '', `${url.pathname}${nextQuery ? `?${nextQuery}` : ''}${url.hash}`);
      }
    } catch {
      // ignore URL cleanup errors
    }
  }, [fallbackTriggered]);

  const isTrustedHost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return TRUSTED_APP_HOSTS.has(window.location.hostname.toLowerCase());
  }, []);

  const isWebAppOnlyInstalled = Boolean(hasInstalledWebApp && !installedAndroidPackage);

  const intentUrl = useMemo(() => {
    if (!isAndroid || isInstalled || isDismissed || !isTrustedHost || isWebAppOnlyInstalled) {
      return null;
    }
    const targetPackage = installedAndroidPackage || 'com.vernunt.app';
    return buildAndroidIntentUrl(targetPackage);
  }, [isAndroid, isInstalled, isDismissed, isTrustedHost, isWebAppOnlyInstalled, installedAndroidPackage]);

  if (!isAndroid || isInstalled || isDismissed || !isTrustedHost) {
    return null;
  }

  const handleDismiss = () => {
    setIsDismissed(true);
    setFallbackTriggered(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore storage errors in restricted browsing modes
    }
  };

  let title = 'Have the Vernunt App?';
  let subtitle = 'Open this page directly in the app';

  if (fallbackTriggered) {
    title = 'Open Vernunt from Home Screen';
    subtitle = 'Or tap ⋮ → Open in Vernunt / enable App Links in App Info';
  } else if (isWebAppOnlyInstalled) {
    title = 'Vernunt Web App Installed';
    subtitle = 'Tap Chrome ⋮ → Open in Vernunt, or launch from Home Screen';
  } else if (installedAndroidPackage) {
    title = 'Vernunt App Installed';
    subtitle = 'Open this page directly in the app';
  }

  const showOpenButton = !fallbackTriggered && !isWebAppOnlyInstalled && Boolean(intentUrl);

  return (
    <aside
      aria-label="Open in Vernunt App"
      className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-40 flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2.5 text-slate-900 shadow-lg backdrop-blur-md"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-sm font-black text-white shadow-xs">
          V
        </div>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-xs font-extrabold text-slate-900">
            {title}
          </p>
          <p className="text-[11px] leading-snug text-slate-600">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {showOpenButton && intentUrl ? (
          <a
            href={intentUrl}
            id="btn-open-in-vernunt-app"
            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-rose-700 active:scale-95"
          >
            <span>Open</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex items-center rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
          >
            Got it
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss open in app prompt"
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
};
