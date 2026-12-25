import React, { useEffect } from 'react';
import { X, ShieldCheck, MapPin, Lock, ArrowRight } from 'lucide-react';
import heroPlaymatesPark from '../../assets/images/hero_playmates_park_1797941935305.jpg';

export interface ParentPlaytimePromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegisterAsParent: () => void;
  onSignIn: () => void;
}

export const ParentPlaytimePromptModal: React.FC<ParentPlaytimePromptModalProps> = ({
  isOpen,
  onClose,
  onRegisterAsParent,
  onSignIn,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      id="parent-playtime-prompt-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="parent-playtime-prompt-title"
      className="fixed inset-0 z-[140] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200/80 animate-pop-in">
        {/* Top Hero Image */}
        <div className="relative h-44 sm:h-48 w-full bg-slate-100 overflow-hidden">
          <img
            src={heroPlaymatesPark}
            alt="Children playing together with parents at a neighborhood park"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-transparent" />
          <button
            type="button"
            id="btn-close-parent-playtime-prompt"
            onClick={onClose}
            aria-label="Close registration prompt"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-800 flex items-center justify-center shadow-md transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <p className="absolute bottom-3 left-5 right-5 text-[11px] font-bold uppercase tracking-wider text-white/95">
            Vernunt Parent Community
          </p>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="space-y-2 text-left">
            <h2
              id="parent-playtime-prompt-title"
              className="text-xl sm:text-[22px] font-extrabold text-slate-900 leading-tight font-serif tracking-tight"
            >
              Find a PlayTime Partner for Your Kid
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Register as a parent to discover verified families nearby, join park meetups, and plan screen-free playdates for your child.
            </p>
          </div>

          <ul className="space-y-2.5 text-xs sm:text-[13px] text-slate-700">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Verified neighborhood parents (Phone &amp; Aadhaar checked)</span>
            </li>
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>Age-matched kids &amp; local park playdate plans near you</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>Private by default — broadcasts &amp; details stay within connected parents</span>
            </li>
          </ul>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              id="btn-parent-playtime-prompt-register"
              onClick={onRegisterAsParent}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition shadow-sm cursor-pointer active:scale-[0.99]"
            >
              <span>Register as a Parent</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between gap-3 pt-1 px-1 text-xs">
              <button
                type="button"
                id="btn-parent-playtime-prompt-signin"
                onClick={onSignIn}
                className="font-semibold text-slate-700 hover:text-rose-700 underline underline-offset-2 transition cursor-pointer"
              >
                Already registered? Sign in
              </button>
              <button
                type="button"
                id="btn-parent-playtime-prompt-dismiss"
                onClick={onClose}
                className="font-medium text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                Maybe later
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ParentPlaytimePromptModal;
