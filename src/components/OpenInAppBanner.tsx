import React, { useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

const TRUSTED_APP_HOSTS = new Set([
  'app.vernunt.com',
  'www.app.vernunt.com',
  'vernunt.com',
  'www.vernunt.com',
]);

const DISMISS_KEY = 'vernunt_open_in_app_dismissed';

function buildAndroidIntentUrl(): string | null {
  if (typeof window === 'undefined') return null;

  const { hostname, pathname, search, hash } = window.location;
  const normalizedHost = hostname.toLowerCase();
  if (!TRUSTED_APP_HOSTS.has(normalizedHost)) {
    return null;
  }

  const pathAndQuery = `${pathname || '/'}${search || ''}${hash || ''}`;
  const safeHttpsUrl = `https://${normalizedHost}${pathAndQuery}`;
  const fallback = encodeURIComponent(safeHttpsUrl);

  return `intent://${normalizedHost}${pathAndQuery}#Intent;scheme=https;package=com.vernunt.app;S.browser_fallback_url=${fallback};end`;
}

export const OpenInAppBanner: React.FC = () => {
  const { isAndroid, isInstalled, hasInstalledRelatedApp } = usePWAInstall();
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return sessionStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const intentUrl = useMemo(() => {
    if (!isAndroid || isInstalled || isDismissed) return null;
    return buildAndroidIntentUrl();
  }, [isAndroid, isInstalled, isDismissed]);

  if (!intentUrl) {
    return null;
  }

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore storage errors in restricted browsing modes
    }
  };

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
            {hasInstalledRelatedApp ? 'Vernunt App Installed' : 'Have the Vernunt App?'}
          </p>
          <p className="truncate text-[11px] text-slate-600">
            Open this page directly in the app
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <a
          href={intentUrl}
          id="btn-open-in-vernunt-app"
          className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-rose-700 active:scale-95"
        >
          <span>Open</span>
          <ExternalLink className="h-3 w-3" />
        </a>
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
