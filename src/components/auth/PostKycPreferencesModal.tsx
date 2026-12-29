import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, Lock, Sparkles, Check, RefreshCw, Briefcase, Languages, Users, Wallet } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { ChildProfile } from '../../types.ts';
import { auth, db } from '../../utils/firebase.ts';
import { stripUndefinedDeep } from '../../utils/expressSignupHelper.ts';
import {
  INDIAN_CASTES,
  INDIAN_RELIGIONS,
  PARENTS_INCOME_OPTIONS,
} from '../../data/indianDemographics.ts';

interface PostKycPreferencesModalProps {
  isOpen: boolean;
  userProfile: ChildProfile;
  onClose: () => void;
  onSaved: (updated: ChildProfile, skipped: boolean) => void;
}

const PROFESSION_SUGGESTIONS = [
  'Software / IT',
  'Doctor / Healthcare',
  'Finance / Banking',
  'Founder / Business',
  'Teacher / Educator',
  'Creative / Design',
  'Homemaker',
  'Engineering',
];

const LANGUAGE_OPTIONS = [
  'English',
  'Hindi',
  'Kannada',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Marathi',
  'Bengali',
  'Gujarati',
  'Punjabi',
  'Urdu',
  'Odia',
];

const normalizeOptional = (val?: string) => {
  const trimmed = (val || '').trim();
  if (!trimmed || trimmed === 'Prefer not to say') return '';
  return trimmed;
};

export const PostKycPreferencesModal: React.FC<PostKycPreferencesModalProps> = ({
  isOpen,
  userProfile,
  onClose,
  onSaved,
}) => {
  const [profession, setProfession] = useState<string>('');
  const [motherTongue, setMotherTongue] = useState<string>('');
  const [languagesKnown, setLanguagesKnown] = useState<string[]>([]);
  const [religion, setReligion] = useState<string>('');
  const [caste, setCaste] = useState<string>('');
  const [customCaste, setCustomCaste] = useState<string>('');
  const [parentsIncome, setParentsIncome] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setProfession(normalizeOptional(userProfile.parentProfession));
    setMotherTongue(normalizeOptional(userProfile.motherTongue));
    setLanguagesKnown(
      Array.isArray(userProfile.languagesKnown)
        ? userProfile.languagesKnown.filter(Boolean)
        : []
    );
    setReligion(normalizeOptional(userProfile.religion));
    const existingCaste = normalizeOptional(userProfile.caste);
    if (existingCaste && !(INDIAN_CASTES as readonly string[]).includes(existingCaste)) {
      setCaste('Other / Community Not Listed');
      setCustomCaste(existingCaste);
    } else {
      setCaste(existingCaste);
      setCustomCaste('');
    }
    setParentsIncome(normalizeOptional(userProfile.parentsIncome));
    setErrorMsg('');
  }, [isOpen, userProfile]);

  if (!isOpen) return null;

  const toggleLanguage = (lang: string) => {
    setLanguagesKnown((prev) =>
      prev.includes(lang) ? prev.filter((item) => item !== lang) : [...prev, lang]
    );
  };

  const persistUpdate = async (updatedProfile: ChildProfile) => {
    // 1. Update local directory cache
    try {
      const raw = localStorage.getItem('vernunt_users_directory');
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        const idx = list.findIndex((u: any) => u?.id === updatedProfile.id);
        if (idx >= 0) list[idx] = updatedProfile;
        else list.unshift(updatedProfile);
        localStorage.setItem('vernunt_users_directory', JSON.stringify(list));
      }
    } catch {
      // ignore storage errors
    }

    // 2. Sync to backend register API
    void fetch('/api/users/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedProfile),
    }).catch(() => {});

    // 3. Persist to owner record when authenticated
    if (!auth.currentUser) {
      try {
        await Promise.race([
          signInAnonymously(auth),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
        ]);
      } catch {
        // ignore
      }
    }
    if (auth.currentUser?.uid) {
      try {
        const cleanDoc = stripUndefinedDeep({
          ...updatedProfile,
          id: auth.currentUser.uid,
        });
        await setDoc(doc(db, 'users', auth.currentUser.uid), cleanDoc, { merge: true });
      } catch (err) {
        console.debug('Post-KYC preferences save note:', err);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const resolvedCaste =
        caste === 'Other / Community Not Listed'
          ? customCaste.trim() || undefined
          : caste.trim() || undefined;

      const updated: ChildProfile = {
        ...userProfile,
        parentProfession: profession.trim() || undefined,
        motherTongue: motherTongue.trim() || undefined,
        languagesKnown: languagesKnown.length > 0 ? languagesKnown : undefined,
        religion: religion.trim() || undefined,
        caste: resolvedCaste,
        parentsIncome: parentsIncome.trim() || undefined,
        postKycPreferencesPrompted: true,
        postKycPreferencesSkipped: false,
        postKycPreferencesUpdatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await persistUpdate(updated);
      onSaved(updated, false);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save preferences right now. You can skip and update later.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const updated: ChildProfile = {
        ...userProfile,
        postKycPreferencesPrompted: true,
        postKycPreferencesSkipped: true,
        postKycPreferencesUpdatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await persistUpdate(updated);
      onSaved(updated, true);
      onClose();
    } catch {
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[155] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-kyc-prefs-title"
    >
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 bg-gradient-to-br from-teal-50 via-white to-amber-50/70 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-700 mb-0.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>KYC Verified · Optional Step</span>
              </div>
              <h2
                id="post-kyc-prefs-title"
                className="font-serif text-xl font-black text-slate-900 tracking-tight leading-snug"
              >
                Help us suggest similar families
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Every field below is strictly optional. Share only what you are comfortable with, or skip anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            disabled={saving}
            aria-label="Close optional preferences"
            className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSave} className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
          {/* Privacy Reassurance Banner */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <strong className="text-slate-800">Private matching preferences:</strong> Religion, caste, and household income are never displayed publicly on your card. They are only used privately to suggest similar verified families when you choose to share them.
            </p>
          </div>

          {/* 1. Profession */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                <span>Profession</span>
              </span>
              <span className="text-[10px] font-medium text-slate-400">Optional</span>
            </label>
            <input
              type="text"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              placeholder="e.g. Software Engineer, Doctor, Architect"
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-500 rounded-xl text-sm text-slate-900 outline-none transition"
            />
            <div className="flex flex-wrap gap-1.5">
              {PROFESSION_SUGGESTIONS.map((item) => {
                const active = profession.toLowerCase() === item.toLowerCase();
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setProfession(active ? '' : item)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Languages */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-slate-500" />
                <span>Language &amp; Mother Tongue</span>
              </span>
              <span className="text-[10px] font-medium text-slate-400">Optional</span>
            </label>
            <select
              value={motherTongue}
              onChange={(e) => setMotherTongue(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-500 rounded-xl text-sm text-slate-900 outline-none cursor-pointer"
            >
              <option value="">Prefer not to say</option>
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <div>
              <p className="text-[11px] text-slate-500 mb-1.5">Other languages spoken at home:</p>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGE_OPTIONS.map((lang) => {
                  const active = languagesKnown.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => toggleLanguage(lang)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer inline-flex items-center gap-1 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      <span>{lang}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Religion & 4. Caste / Community */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>Religion</span>
                </span>
                <span className="text-[10px] font-medium text-slate-400">Optional · Private</span>
              </label>
              <select
                value={religion}
                onChange={(e) => setReligion(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-500 rounded-xl text-sm text-slate-900 outline-none cursor-pointer"
              >
                <option value="">Prefer not to say</option>
                {INDIAN_RELIGIONS.filter((r) => r !== 'Other / Prefer not to state').map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                <span>Caste / Community</span>
                <span className="text-[10px] font-medium text-slate-400">Optional · Private</span>
              </label>
              <select
                value={caste}
                onChange={(e) => setCaste(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-500 rounded-xl text-sm text-slate-900 outline-none cursor-pointer"
              >
                <option value="">Prefer not to say</option>
                {INDIAN_CASTES.map((cst) => (
                  <option key={cst} value={cst}>
                    {cst}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {caste === 'Other / Community Not Listed' && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-700">
                Specify community (optional)
              </label>
              <input
                type="text"
                value={customCaste}
                onChange={(e) => setCustomCaste(e.target.value)}
                placeholder="Enter community or sub-community"
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-500 rounded-xl text-sm text-slate-900 outline-none"
              />
            </div>
          )}

          {/* 5. Household Income */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-slate-500" />
                <span>Annual Family Income</span>
              </span>
              <span className="text-[10px] font-medium text-slate-400">Optional · Private</span>
            </label>
            <select
              value={parentsIncome}
              onChange={(e) => setParentsIncome(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-500 rounded-xl text-sm text-slate-900 outline-none cursor-pointer"
            >
              <option value="">Prefer not to say</option>
              {PARENTS_INCOME_OPTIONS.map((inc) => (
                <option key={inc} value={inc}>
                  {inc}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            id="btn-skip-post-kyc-prefs"
            onClick={handleSkip}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition cursor-pointer"
          >
            Skip for now
          </button>
          <button
            type="button"
            id="btn-save-post-kyc-prefs"
            onClick={(e) => void handleSave(e as any)}
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save preferences</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PostKycPreferencesModal;
