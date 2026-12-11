import React, { useState, useEffect } from 'react';
import { Cookie, Shield, X, Settings2, ExternalLink } from 'lucide-react';
import { CookiePreferences } from '../types.ts';
import {
  DPDP_NOTICE_TRANSLATIONS,
  DpdpNoticeLanguageCode,
} from '../data/dpdpComplianceData.ts';

interface CookieConsentBannerProps {
  onOpenCookiePolicy?: () => void;
  onOpenPrivacyCenter?: () => void;
}

const STORAGE_KEY = 'vernunt_cookie_consent';

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onOpenCookiePolicy,
  onOpenPrivacyCenter,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const [lang, setLang] = useState<DpdpNoticeLanguageCode>('en');
  const [preferences, setPreferences] = useState<CookiePreferences>({
    essential: true,
    functional: false,
    analytics: false,
    marketing: false,
    updatedAt: new Date().toISOString(),
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setPreferences(JSON.parse(saved));
      } else {
        timer = setTimeout(() => setIsOpen(true), 1200);
      }
    } catch {
      setIsOpen(true);
    }

    const handleReopen = () => {
      setIsOpen(true);
      setShowManageModal(true);
    };
    window.addEventListener('vernunt_open_cookie_preferences', handleReopen);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('vernunt_open_cookie_preferences', handleReopen);
    };
  }, []);

  const saveConsent = (updated: CookiePreferences) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setPreferences(updated);
      setIsOpen(false);
      setShowManageModal(false);

      fetch('/api/privacy/cookie-preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      }).catch(() => {});

      window.dispatchEvent(
        new CustomEvent('vernunt_cookie_consent_updated', { detail: updated })
      );
    } catch (e) {
      console.error(e);
    }
  };

  const handleAcceptAll = () => {
    saveConsent({
      essential: true,
      functional: true,
      analytics: true,
      marketing: true,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRejectNonEssential = () => {
    saveConsent({
      essential: true,
      functional: false,
      analytics: false,
      marketing: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveCustomPreferences = () => {
    saveConsent({
      ...preferences,
      essential: true,
      updatedAt: new Date().toISOString(),
    });
  };

  if (!isOpen) return null;

  const activeNotice = DPDP_NOTICE_TRANSLATIONS[lang];

  return (
    <>
      {/* DPDP Act 2023 Equal-Choice Consent Bar (Zero Dark Patterns · Optional OFF by default) */}
      {!showManageModal && (
        <div
          id="vernunt-cookie-banner"
          role="region"
          aria-label="DPDP Act 2023 Privacy and Cookie Consent"
          className="fixed bottom-3 sm:bottom-5 left-3 sm:left-6 right-3 sm:right-24 md:max-w-3xl z-[55] bg-white text-slate-900 border border-slate-200 rounded-2xl shadow-xl p-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Cookie className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center flex-wrap gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Privacy &amp; Cookie Consent
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium">DPDP Act 2023 (Sec 5 &amp; 6)</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Essential cookies keep parent accounts and child profiles secure. Optional
                  cookies are OFF by default, and we never track or serve targeted ads to minors.
                </p>
                <div className="flex items-center flex-wrap gap-3 pt-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenPrivacyCenter) onOpenPrivacyCenter();
                      else window.dispatchEvent(new CustomEvent('vernunt_open_privacy_center'));
                    }}
                    className="text-emerald-700 hover:text-emerald-900 font-semibold underline inline-flex items-center gap-1"
                  >
                    <span>DPDP Data Rights &amp; Notice</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenCookiePolicy) onOpenCookiePolicy();
                      else
                        window.dispatchEvent(
                          new CustomEvent('vernunt_open_legal_policy', {
                            detail: { tab: 'cookie' },
                          })
                        );
                    }}
                    className="text-slate-600 hover:text-slate-900 underline"
                  >
                    Cookie Policy
                  </button>
                </div>
              </div>
            </div>

            {/* Equal-weight Reject & Accept controls (no dark patterns) */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap justify-end">
              <button
                type="button"
                onClick={() => setShowManageModal(true)}
                className="px-3 py-2 min-h-[40px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Customize</span>
              </button>
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className="px-3.5 py-2 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Reject Optional
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="px-3.5 py-2 min-h-[40px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Granular Manage Preferences Modal with Multilingual DPDP Notice */}
      {showManageModal && (
        <div
          className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[9995] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => setShowManageModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manage DPDP Cookie Preferences"
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-slate-900 w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] my-auto"
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold text-sm sm:text-base">
                    DPDP Cookie &amp; Consent Preferences
                  </h3>
                  <p className="text-xs text-slate-300">
                    Optional categories remain OFF unless you explicitly opt in
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                aria-label="Close cookie preferences"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
              {/* Language Switcher for DPDP Section 5 Summary */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-slate-900">{activeNotice.heading}</span>
                  <div className="flex flex-wrap gap-1">
                    {Object.values(DPDP_NOTICE_TRANSLATIONS).map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setLang(item.code)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                          lang === item.code
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.nativeLabel}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-slate-600 leading-relaxed">{activeNotice.intro}</p>
                <p className="text-slate-600 leading-relaxed">{activeNotice.withdrawalNote}</p>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3.5 bg-slate-50/70 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      1. Strictly Necessary &amp; Security Cookies · Required
                    </span>
                    <input
                      type="checkbox"
                      checked
                      disabled
                      aria-label="Strictly necessary cookies always active"
                      className="w-4 h-4 accent-emerald-700"
                    />
                  </div>
                  <p className="text-slate-600">
                    Authentication session, CSRF defense, and child privacy safeguards.
                  </p>
                </div>

                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                  <div className="space-y-1">
                    <span className="font-semibold text-slate-900 block">
                      2. Functional &amp; Locality Preferences
                    </span>
                    <span className="text-slate-600 block">
                      Remembers your neighborhood filter, preferred language, and cart state.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.functional}
                    onChange={(e) =>
                      setPreferences({ ...preferences, functional: e.target.checked })
                    }
                    className="w-4 h-4 mt-0.5 accent-emerald-700"
                  />
                </label>

                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                  <div className="space-y-1">
                    <span className="font-semibold text-slate-900 block">
                      3. Privacy-Preserving Diagnostics
                    </span>
                    <span className="text-slate-600 block">
                      Aggregated page-speed telemetry stripped of IP addresses and child identifiers.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.analytics}
                    onChange={(e) =>
                      setPreferences({ ...preferences, analytics: e.target.checked })
                    }
                    className="w-4 h-4 mt-0.5 accent-emerald-700"
                  />
                </label>

                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                  <div className="space-y-1">
                    <span className="font-semibold text-slate-900 block">
                      4. Local Events &amp; Store Announcements
                    </span>
                    <span className="text-slate-600 block">
                      Optional adult announcements for workshops and family offers. Never targets minors.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.marketing}
                    onChange={(e) =>
                      setPreferences({ ...preferences, marketing: e.target.checked })
                    }
                    className="w-4 h-4 mt-0.5 accent-emerald-700"
                  />
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className="px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Reject Optional
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveCustomPreferences}
                  className="px-4 py-2 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  Save Choices
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="px-4 py-2 min-h-[40px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CookieConsentBanner;
