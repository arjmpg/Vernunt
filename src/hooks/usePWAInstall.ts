import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [hasInstalledRelatedApp, setHasInstalledRelatedApp] = useState(false);
  const [hasInstalledWebApp, setHasInstalledWebApp] = useState(false);
  const [installedAndroidPackage, setInstalledAndroidPackage] = useState<string | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    // Detect standalone mode (already installed as PWA or native app)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      window.navigator.userAgent.includes('VernuntAndroidApp') ||
      window.navigator.userAgent.includes('Vernunt-iOS-App') ||
      document.referrer.startsWith('android-app://');
    setIsInstalled(isStandalone);

    // Detect device operating system
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    const isAndroidDevice = /android/.test(userAgent);

    setIsIOS(isIOSDevice);
    setIsAndroid(isAndroidDevice);

    // Check if a related native or web app is already installed on this device
    let cancelled = false;
    const navWithRelatedApps = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ id?: string; platform?: string; url?: string }>>;
    };
    if (!isStandalone && typeof navWithRelatedApps.getInstalledRelatedApps === 'function') {
      navWithRelatedApps
        .getInstalledRelatedApps()
        .then((apps) => {
          if (cancelled || !Array.isArray(apps) || apps.length === 0) return;

          const playApps = apps.filter(
            (app) => app?.platform === 'play' && typeof app.id === 'string' && app.id.trim().length > 0
          );
          const preferredPlayApp =
            playApps.find((app) => app.id === 'com.vernunt.app') ||
            playApps.find((app) => app.id === 'app.vernunt.com') ||
            playApps[0];
          const webAppInstalled = apps.some((app) => app?.platform === 'webapp');

          setHasInstalledRelatedApp(true);
          setHasInstalledWebApp(webAppInstalled);
          setInstalledAndroidPackage(preferredPlayApp?.id?.trim() || null);
        })
        .catch(() => {
          // Ignore browsers/origins that reject getInstalledRelatedApps
        });
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    hasInstalledRelatedApp,
    hasInstalledWebApp,
    installedAndroidPackage,
    isIOS,
    isAndroid,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
