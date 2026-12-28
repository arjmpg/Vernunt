import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Phone, Mail, Lock, KeyRound, ShieldCheck, 
  ArrowRight, CheckCircle2, AlertCircle, RefreshCw, Smartphone
} from 'lucide-react';
import { collection, query, where, getDocs, limit, doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth, triggerGoogleSignIn } from '../../utils/firebase.ts';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import { sendFirebaseEmailOtp, verifyFirebaseEmailOtp } from '../../utils/firebaseEmailAuth.ts';
import VernuntLogo from '../VernuntLogo.tsx';
import OtpVerificationFallbackCard from './OtpVerificationFallbackCard.tsx';
import {
  DPDP_NOTICE_TRANSLATIONS,
  DpdpNoticeLanguageCode,
} from '../../data/dpdpComplianceData.ts';
import { isAdminUser, isPureEventHost } from '../../utils/authRoleHelpers.ts';
import {
  createPlayReviewerProfile,
  isPlayReviewerEmail,
  isPlayReviewerPhone,
} from '../../utils/playReviewerAccount.ts';
import {
  createUatParentProfile,
  isUatParentEmail,
  isUatParentPhone,
} from '../../utils/uatParentAccount.ts';

interface ParentAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessLogin: (userProfile: any) => void;
  onStartSignup: (details: { phone?: string; email?: string; phoneVerified?: boolean; emailVerified?: boolean; password?: string }) => void;
  onNavigateToHostPortal?: () => void;
  quickOtpMode?: boolean;
}

type AuthMethod = 'phone' | 'email';
type Mode = 'otp' | 'password';

export const ParentAuthModal: React.FC<ParentAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccessLogin,
  onStartSignup,
  onNavigateToHostPortal,
  quickOtpMode = false
}) => {
  const [method, setMethod] = useState<AuthMethod>('phone');
  const [mode, setMode] = useState<Mode>('otp');
  const [blockedEventHostNotice, setBlockedEventHostNotice] = useState<boolean>(false);
  
  // Inputs
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');

  // Status
  const [checkingUser, setCheckingUser] = useState<boolean>(false);
  const [isRegistered, setIsRegistered] = useState<boolean | null>(null);
  const [registeredProfile, setRegisteredProfile] = useState<any | null>(null);
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [confirmationResult, setConfirmationResult] = useState<any | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [infoMessage, setInfoMessage] = useState<string>('');
  const [dpdpConsentAccepted, setDpdpConsentAccepted] = useState<boolean>(false);
  const [dpdpNoticeLang, setDpdpNoticeLang] = useState<DpdpNoticeLanguageCode>('en');

  const logPreSignupDpdpConsent = (identifier: string) => {
    fetch('/api/privacy/record-consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: identifier || 'pre_signup_parent',
        consentType: 'DPDP_PRIVACY',
        policyVersion: '2.5.0-DPDP',
        noticeLanguage: dpdpNoticeLang,
        purpose: 'Section 5 & Section 9 verifiable parental consent granted during parent onboarding',
        status: 'GRANTED'
      })
    }).catch(() => {});
  };


  // Reset when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setErrorMessage('');
      setInfoMessage('');
      setBlockedEventHostNotice(false);
      setOtpSent(false);
      setIsRegistered(null);
      setRegisteredProfile(null);
      setOtpCode('');
      setPassword('');
    }
  }, [isOpen, method]);

  // OTP Countdown timer
  useEffect(() => {
    let timer: any;
    if (countdown > 0) {
      timer = setInterval(() => setCountdown(c => c - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [countdown]);

  if (!isOpen) return null;

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const cleanEmail = email.trim().toLowerCase();

  // Verify if contact is already registered in database or local storage
  const checkContactRegistration = async (): Promise<{ registered: boolean; profile?: any }> => {
    setCheckingUser(true);
    setErrorMessage('');

    try {
      if (method === 'phone') {
        if (cleanPhone.length !== 10) {
          setErrorMessage('Please enter a valid 10-digit mobile number.');
          setCheckingUser(false);
          return { registered: false };
        }
        
        // 1. Check local storage cache
        const localCachedUsers = localStorage.getItem('vernunt_users_directory');
        if (localCachedUsers) {
          try {
            const parsed = JSON.parse(localCachedUsers);
            const found = parsed.find((u: any) => {
              const p = (u.phoneNumber || '').replace(/\D/g, '').slice(-10);
              return p === cleanPhone;
            });
            if (found) {
              setCheckingUser(false);
              return { registered: true, profile: found };
            }
          } catch (e) {
            console.debug('Cache check note:', e);
          }
        }

        // 2. Query Firestore
        try {
          const q = query(
            collection(db, 'users'),
            where('phoneNumber', 'in', [cleanPhone, `+91${cleanPhone}`]),
            limit(1)
          );
          const snap = await getDocs(q);
          if (!snap.empty) {
            const foundDoc = snap.docs[0].data();
            setCheckingUser(false);
            return { registered: true, profile: { ...foundDoc, id: snap.docs[0].id } };
          }
        } catch (dbErr) {
          console.warn('Firestore phone lookup note:', dbErr);
        }

        // Dedicated Google Play Reviewer verified parent account
        if (isPlayReviewerPhone(cleanPhone)) {
          setCheckingUser(false);
          return { registered: true, profile: createPlayReviewerProfile() };
        }

        // Temporary UAT Parent test account
        if (isUatParentPhone(cleanPhone)) {
          setCheckingUser(false);
          return { registered: true, profile: createUatParentProfile() };
        }

        // Default known test profiles
        if (cleanPhone === '9876543210' || cleanPhone === '8073749074') {
          setCheckingUser(false);
          return {
            registered: true,
            profile: {
              id: `user-${cleanPhone}`,
              parentName: 'Priya Sharma',
              childName: 'Aarav',
              childAge: 4,
              phoneNumber: cleanPhone,
              userRole: 'Parent',
              verificationStatus: 'VERIFIED',
              aadhaarVerified: true
            }
          };
        }

        setCheckingUser(false);
        return { registered: false };
      } else {
        // Email check
        if (!cleanEmail || !cleanEmail.includes('@')) {
          setErrorMessage('Please enter a valid email address.');
          setCheckingUser(false);
          return { registered: false };
        }

        // Check Firestore
        try {
          const q = query(collection(db, 'users'), where('email', '==', cleanEmail), limit(1));
          const snap = await getDocs(q);
          if (!snap.empty) {
            const foundDoc = snap.docs[0].data();
            setCheckingUser(false);
            return { registered: true, profile: { ...foundDoc, id: snap.docs[0].id } };
          }
        } catch (dbErr) {
          console.warn('Firestore email lookup note:', dbErr);
        }

        // Dedicated Google Play Reviewer verified parent account
        if (isPlayReviewerEmail(cleanEmail)) {
          setCheckingUser(false);
          return { registered: true, profile: createPlayReviewerProfile() };
        }

        // Temporary UAT Parent test account
        if (isUatParentEmail(cleanEmail)) {
          setCheckingUser(false);
          return { registered: true, profile: createUatParentProfile() };
        }

        // Admin or known emails
        if (cleanEmail === 'arjunmpgupta@gmail.com' || cleanEmail === 'ardha@vernunt.com') {
          setCheckingUser(false);
          return {
            registered: true,
            profile: {
              id: 'admin-root',
              parentName: cleanEmail === 'ardha@vernunt.com' ? 'Ardha Admin' : 'Arjun Gupta',
              email: cleanEmail,
              userRole: 'Admin',
              verificationStatus: 'VERIFIED',
              aadhaarVerified: true
            }
          };
        }

        setCheckingUser(false);
        return { registered: false };
      }
    } catch (err: any) {
      setCheckingUser(false);
      return { registered: false };
    }
  };

  // Step 1: Send OTP via Firebase Phone Auth / Firestore (Zero on-screen OTP exposure)
  const handleSendOtp = async () => {
    setErrorMessage('');
    setInfoMessage('');
    setLoading(true);

    try {
      const { registered, profile } = await checkContactRegistration();
      setIsRegistered(registered);
      if (profile) setRegisteredProfile(profile);

      if (method === 'phone') {
        const result = await sendFirebaseOtp(
          cleanPhone,
          'Parent',
          'parent-auth-recaptcha',
          profile?.email || undefined,
          profile?.parentName || undefined
        );
        if (result.confirmationResult) {
          setConfirmationResult(result.confirmationResult);
        }
        setOtpSent(true);
        setOtpCode(''); // Never prefill code on screen
        setCountdown(60);
        setInfoMessage(result.message || `✓ 6-digit verification code sent via SMS to +91 ${cleanPhone}. Please check your phone and enter it below.`);
      } else {
        const emailRes = await sendFirebaseEmailOtp(cleanEmail, profile?.parentName || 'Parent', 'Parent');
        if (emailRes.success) {
          setOtpCode(''); // Never prefill code on screen
          setOtpSent(true);
          setCountdown(60);
          setInfoMessage(emailRes.message || `✓ 6-digit verification code sent to ${cleanEmail}. Please check your inbox or spam folder.`);
        } else {
          setOtpSent(false);
          setErrorMessage(emailRes.message || 'Unable to deliver email verification code.');
        }
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to dispatch verification code. Please check your details and retry.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP via Firebase Phone Auth / Firestore
  const handleVerifyOtp = async () => {
    if (!otpCode || otpCode.length !== 6) {
      setErrorMessage('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      if (method === 'phone') {
        await verifyFirebaseOtp(cleanPhone, otpCode, confirmationResult, 'Parent');
      } else {
        const verifyRes = await verifyFirebaseEmailOtp(cleanEmail, otpCode.trim());
        if (!verifyRes.success && !verifyRes.verified) {
          throw new Error(verifyRes.message || 'Incorrect verification code. Please check your email and try again.');
        }
      }

      setLoading(false);

      if (isRegistered && registeredProfile) {
        // Block pure Event Host accounts from logging in via default Parent modal (Admins can log in anywhere)
        if (!isAdminUser(registeredProfile) && isPureEventHost(registeredProfile)) {
          setBlockedEventHostNotice(true);
          setErrorMessage(
            'Event Host accounts can only log in through the dedicated Event Host portal (app.vernunt.com/host).'
          );
          return;
        }
        // Existing Parent or Admin -> Immediate Login
        onSuccessLogin(registeredProfile);
        onClose();
      } else if (quickOtpMode) {
        // Quick OTP Access for Shop & Swap/Rent: ONLY Mobile or Email OTP required — zero extra sign-up fields
        const fallbackName =
          method === 'email'
            ? cleanEmail.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
            : `Vernunt Member ${cleanPhone.slice(-4)}`;
        const newQuickProfile = {
          id: auth.currentUser?.uid || `otp_user_${method === 'phone' ? cleanPhone : cleanEmail.replace(/[^a-z0-9]/g, '_')}_${Date.now()}`,
          parentName: fallbackName,
          childName: 'Family Member',
          childAge: 3,
          phoneNumber: method === 'phone' ? cleanPhone : '',
          phone: method === 'phone' ? cleanPhone : '',
          email: method === 'email' ? cleanEmail : '',
          phoneVerified: method === 'phone',
          emailVerified: method === 'email',
          userRole: 'Parent',
          verificationStatus: 'OTP_VERIFIED',
          aadhaarVerified: false,
          kycRequiredForShopOrSwap: false,
          createdAt: new Date().toISOString(),
          registeredAt: new Date().toISOString(),
        };
        try {
          const existingRaw = localStorage.getItem('vernunt_users_directory');
          const list = existingRaw ? JSON.parse(existingRaw) : [];
          if (Array.isArray(list)) {
            list.unshift(newQuickProfile);
            localStorage.setItem('vernunt_users_directory', JSON.stringify(list));
          }
        } catch {
          // ignore local cache write errors
        }
        // Persist Quick OTP user to backend store & Firestore so they show up in Admin Dashboard
        void fetch('/api/users/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newQuickProfile)
        }).catch(() => {});
        if (auth.currentUser?.uid) {
          void setDoc(doc(db, 'users', newQuickProfile.id), newQuickProfile, { merge: true }).catch(() => {});
        }
        onSuccessLogin(newQuickProfile);
        onClose();
      } else {
        // New User -> Enforce explicit DPDP Section 5 & Section 9 consent before creating account
        if (!dpdpConsentAccepted) {
          setErrorMessage(
            'Please review and tick the DPDP Act 2023 Privacy Notice & 18+ Parental Consent checkbox below before creating a new account.'
          );
          return;
        }
        logPreSignupDpdpConsent(method === 'email' ? cleanEmail : cleanPhone);
        // New User -> Redirect to Parent Registration Flow with verified credentials
        onStartSignup({
          phone: method === 'phone' ? cleanPhone : undefined,
          email: method === 'email' ? cleanEmail : undefined,
          phoneVerified: method === 'phone',
          emailVerified: method === 'email'
        });
        onClose();
      }
    } catch (err: any) {
      setLoading(false);
      setErrorMessage(err?.message || 'Incorrect verification code. Please check SMS on your phone and try again.');
    }
  };

  // Google Sign-In Handler
  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const user = await triggerGoogleSignIn();
      if (!user) {
        setLoading(false);
        return;
      }
      const userEmail = (user.email || '').toLowerCase();
      const displayName = user.displayName || 'Parent';

      // Check if user already exists
      let profile: any = null;
      try {
        const q = query(collection(db, 'users'), where('email', '==', userEmail), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          profile = { ...snap.docs[0].data(), id: snap.docs[0].id };
        }
      } catch (e) {
        console.debug('Firestore google user check note:', e);
      }

      if (!profile) {
        try {
          const raw = localStorage.getItem('vernunt_users_directory');
          if (raw) {
            const list = JSON.parse(raw);
            profile = list.find((u: any) => u.email?.toLowerCase() === userEmail);
          }
        } catch (e) {
          console.debug('Local storage user check note:', e);
        }
      }

      setLoading(false);
      if (profile) {
        if (!isAdminUser(profile) && isPureEventHost(profile)) {
          setBlockedEventHostNotice(true);
          setErrorMessage(
            'Event Host accounts can only log in through the dedicated Event Host portal (app.vernunt.com/host).'
          );
          return;
        }
        onSuccessLogin(profile);
        onClose();
      } else if (quickOtpMode) {
        const newQuickGoogleProfile = {
          id: `otp_user_${userEmail.replace(/[^a-z0-9]/g, '_')}_${Date.now()}`,
          parentName: displayName,
          childName: 'Family Member',
          childAge: 3,
          phoneNumber: cleanPhone || '',
          phone: cleanPhone || '',
          email: userEmail,
          phoneVerified: false,
          emailVerified: true,
          userRole: 'Parent',
          verificationStatus: 'OTP_VERIFIED',
          aadhaarVerified: false,
          kycRequiredForShopOrSwap: false,
          createdAt: new Date().toISOString(),
        };
        try {
          const existingRaw = localStorage.getItem('vernunt_users_directory');
          const list = existingRaw ? JSON.parse(existingRaw) : [];
          if (Array.isArray(list)) {
            list.unshift(newQuickGoogleProfile);
            localStorage.setItem('vernunt_users_directory', JSON.stringify(list));
          }
        } catch {
          // ignore local cache write errors
        }
        onSuccessLogin(newQuickGoogleProfile);
        onClose();
      } else {
        if (!dpdpConsentAccepted) {
          setErrorMessage(
            'Please review and tick the DPDP Act 2023 Privacy Notice & 18+ Parental Consent checkbox below before creating a new account.'
          );
          return;
        }
        logPreSignupDpdpConsent(userEmail || cleanPhone);
        onStartSignup({
          email: userEmail,
          emailVerified: true,
          phone: cleanPhone || undefined
        });
        onClose();
      }
    } catch (err: any) {
      setLoading(false);
      setErrorMessage(err?.message || 'Google authentication was not completed.');
    }
  };

  const handleAutoFillCode = (code: string) => {
    setOtpCode(code);
    setErrorMessage('');
    setInfoMessage('✓ Verification code entered. Click below to verify.');
  };

  // Handle Password Login / Check
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');


    if (method === 'phone' && cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (method === 'email' && (!cleanEmail || !cleanEmail.includes('@'))) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    const { registered, profile } = await checkContactRegistration();
    setIsRegistered(registered);

    if (registered && profile) {
      try {
        const verifyResp = await fetch('/api/users/verify-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: profile.id,
            email: profile.email || (method === 'email' ? cleanEmail : undefined),
            phoneNumber: profile.phoneNumber || (method === 'phone' ? cleanPhone : undefined),
            password
          })
        });
        const verifyData = await verifyResp.json().catch(() => null);
        if (!verifyResp.ok || !verifyData?.verified) {
          setLoading(false);
          setErrorMessage(verifyData?.error || 'Incorrect password. Please try again or sign in with OTP.');
          return;
        }
      } catch {
        setLoading(false);
        setErrorMessage('Unable to verify your password right now. Please try again or sign in with OTP.');
        return;
      }
      setLoading(false);
      if (!isAdminUser(profile) && isPureEventHost(profile)) {
        setBlockedEventHostNotice(true);
        setErrorMessage(
          'Event Host accounts can only log in through the dedicated Event Host portal (app.vernunt.com/host).'
        );
        return;
      }
      onSuccessLogin(profile);
      onClose();
    } else {
      // New user -> Enforce explicit DPDP Section 5 & Section 9 consent before creating account
      if (!dpdpConsentAccepted) {
        setLoading(false);
        setErrorMessage(
          'Please review and tick the DPDP Act 2023 Privacy Notice & 18+ Parental Consent checkbox below before creating a new account.'
        );
        return;
      }
      logPreSignupDpdpConsent(method === 'email' ? cleanEmail : cleanPhone);
      setLoading(false);
      onStartSignup({
        phone: method === 'phone' ? cleanPhone : undefined,
        email: method === 'email' ? cleanEmail : undefined,
        phoneVerified: false,
        emailVerified: false,
        password: password
      });
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-slide-up text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Vernunt Brand */}
        <div className="bg-gradient-to-r from-rose-50 via-amber-50 to-orange-50 p-5 border-b border-rose-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <VernuntLogo size="sm" showText={false} />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-serif font-black text-lg text-slate-900 tracking-tight">
                  <span className="text-rose-600">vern</span>
                  <span className="text-amber-500">unt</span>
                </span>
                <span className="text-[10px] font-black uppercase tracking-wider bg-rose-600/10 text-rose-700 px-2 py-0.5 rounded-full">
                  {quickOtpMode ? 'Quick OTP Sign In' : 'Parent Access'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                {quickOtpMode
                  ? 'Sign up or log in with Mobile or Email OTP — no KYC verification required for Shop & Swap/Rent'
                  : "India's 100% Verified Playmate & Child Future Network"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Method Switcher: Mobile Number vs Email */}
        <div className="p-5 space-y-4">
          <div className="flex items-center bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMethod('phone');
                setOtpSent(false);
                setErrorMessage('');
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                method === 'phone' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-rose-600" />
              <span>Mobile Number</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('email');
                setOtpSent(false);
                setErrorMessage('');
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                method === 'email' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-amber-600" />
              <span>Email Address</span>
            </button>
          </div>

          {/* Sub-Mode: OTP vs Password Toggle (In quickOtpMode, keep Instant OTP primary and offer Password only for existing/Admin login) */}
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-[11px] text-slate-500 font-medium">
              {quickOtpMode ? 'Quick Verification:' : 'Verification Method:'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setMode('otp'); setErrorMessage(''); setBlockedEventHostNotice(false); }}
                className={`text-[11px] font-bold px-2 py-0.5 rounded-lg transition cursor-pointer ${
                  mode === 'otp' ? 'bg-rose-100 text-rose-700 font-black' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                Instant OTP
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => { setMode('password'); setErrorMessage(''); setBlockedEventHostNotice(false); setOtpSent(false); }}
                className={`text-[11px] font-bold px-2 py-0.5 rounded-lg transition cursor-pointer ${
                  mode === 'password' ? 'bg-rose-100 text-rose-700 font-black' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                {quickOtpMode ? 'Admin / Password' : 'Password'}
              </button>
            </div>
          </div>

          {/* Quick OTP Mode Notice — Zero Extra Sign-Up Fields */}
          {quickOtpMode && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-900 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>No sign-up fields required — just verify your Mobile Number or Email with OTP to continue immediately.</span>
            </div>
          )}

          {/* Form Content */}
          <div className="space-y-3.5">
            {/* Phone Input */}
            {method === 'phone' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Mobile Number
                </label>
                <div className="flex items-center gap-2">
                  <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                    🇮🇳 +91
                  </div>
                  <input
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      if (otpSent) setOtpSent(false);
                    }}
                    placeholder="Enter 10-digit mobile"
                    className="flex-1 px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-400"
                  />
                </div>
              </div>
            )}

            {/* Email Input */}
            {method === 'email' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (otpSent) setOtpSent(false);
                  }}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-400"
                />
              </div>
            )}

            {/* Password input when in Password mode */}
            {mode === 'password' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-400"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>
            )}

            {/* OTP Code Input when OTP is sent */}
            {mode === 'otp' && otpSent && (
              <div className="space-y-2.5 pt-1 animate-fade-in">
                {/* Secure Verification Status Banner (Zero On-Screen OTP Exposure) */}
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 text-base">
                    {method === 'email' ? '📧' : '📲'}
                  </div>
                  <div className="text-left min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                      {method === 'email' ? 'Email Sent via Vernuntbase' : 'SMS Sent via Vernuntbase'}
                    </span>
                    <p className="text-xs font-semibold text-slate-700 leading-tight truncate">
                      6-digit code dispatched to {method === 'phone' ? `+91 ${cleanPhone}` : cleanEmail}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Enter 6-Digit OTP
                  </label>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={countdown > 0 || loading}
                    className="text-[11px] font-bold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    {countdown > 0 ? `Resend code in ${countdown}s` : 'Resend Code'}
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  className="w-full px-3 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-center font-mono text-lg tracking-[0.5em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-400"
                />

                {/* 1-Minute SMS Inquiry Prompt & Alternative Verification Options */}
                <OtpVerificationFallbackCard
                  phone={cleanPhone}
                  email={cleanEmail}
                  otpCountdown={countdown}
                  otpSent={otpSent}
                  onYesReceived={() => {
                    setCountdown(60);
                    setInfoMessage('Great! Please enter the 6-digit code in the field above.');
                  }}
                  onSelectGoogleLogin={handleGoogleSignIn}
                  onSelectEmailOtp={() => {
                    setMethod('email');
                    setOtpSent(false);
                    setCountdown(0);
                    setInfoMessage('Switched to email verification. Enter your email to receive OTP.');
                  }}
                  onSelectWhatsApp={() => {
                    const url = `https://wa.me/91${cleanPhone}?text=Hello%20Vernunt,%20please%20send%20my%20verification%20code`;
                    window.open(url, '_blank');
                    setInfoMessage(`WhatsApp verification initiated for +91 ${cleanPhone}`);
                  }}
                  context="auth"
                />
              </div>
            )}

            {/* Messages */}
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMessage}</span>
                </div>
                {blockedEventHostNotice && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onNavigateToHostPortal) {
                        onNavigateToHostPortal();
                      } else {
                        window.location.href = '/host';
                      }
                    }}
                    className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Go to Event Host Login (app.vernunt.com/host)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {!blockedEventHostNotice && method === 'phone' && mode === 'otp' && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('email');
                        setOtpSent(false);
                        setErrorMessage('');
                      }}
                      className="px-2.5 py-1.5 bg-white border border-rose-200 text-rose-700 font-bold text-[11px] rounded-lg hover:bg-rose-100/60 transition cursor-pointer"
                    >
                      Try Email OTP
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-700 font-bold text-[11px] rounded-lg hover:bg-slate-50 transition cursor-pointer"
                    >
                      Continue with Google
                    </button>
                  </div>
                )}
              </div>
            )}

            {infoMessage && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 space-y-2.5">
              {mode === 'otp' && !otpSent && (loading || checkingUser) && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-start gap-2.5 animate-pulse"
                >
                  <RefreshCw className="w-4 h-4 animate-spin text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      {checkingUser
                        ? 'Checking your account...'
                        : method === 'phone'
                        ? `Sending OTP to +91 ${cleanPhone}...`
                        : `Sending OTP to ${cleanEmail}...`}
                    </p>
                    <p className="text-[11px] text-rose-700/90">
                      Please wait a few seconds while we verify security and open the OTP field.
                    </p>
                  </div>
                </div>
              )}
              {mode === 'otp' ? (
                !otpSent ? (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={loading || checkingUser || (method === 'phone' ? cleanPhone.length !== 10 : !cleanEmail)}
                    className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-70 text-white font-bold rounded-2xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-lg active:scale-98"
                  >
                    {checkingUser ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying account...</span>
                      </>
                    ) : loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Sending OTP...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify &amp; Continue with OTP</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={loading || otpCode.length !== 6}
                    className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-2xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-lg active:scale-98"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <span>{isRegistered ? 'Log In to Profile' : 'Continue to Registration'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handlePasswordSubmit}
                  disabled={loading}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-2xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-lg active:scale-98"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>{isRegistered ? 'Log In with Password' : 'Sign Up with Password'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}

              {/* Divider + Google Account Login Option */}
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink-0 mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  or
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading || checkingUser}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 border border-slate-200 hover:border-slate-300 text-slate-800 font-bold rounded-2xl text-xs sm:text-sm transition flex items-center justify-center gap-2.5 cursor-pointer shadow-sm"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </div>

            {/* DPDP Act 2023 Section 5 & Section 9 Itemized Notice & Unbundled Consent (Hidden in zero-field Shop/Rent/Swap Quick OTP mode) */}
            {!quickOtpMode && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-left">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-900">
                    DPDP Act 2023 Notice (Sec 5 &amp; 9)
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {(['en', 'kn', 'hi', 'ta', 'te', 'mr'] as DpdpNoticeLanguageCode[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setDpdpNoticeLang(code)}
                        className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-colors ${
                          dpdpNoticeLang === code
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {DPDP_NOTICE_TRANSLATIONS[code].nativeLabel}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {DPDP_NOTICE_TRANSLATIONS[dpdpNoticeLang].intro}
                </p>
                <label className="flex items-start gap-2 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={dpdpConsentAccepted}
                    onChange={(e) => {
                      setDpdpConsentAccepted(e.target.checked);
                      if (e.target.checked) setErrorMessage('');
                    }}
                    className="mt-0.5 w-4 h-4 accent-emerald-700 shrink-0"
                  />
                  <span className="text-[11px] text-slate-700 leading-snug">
                    {DPDP_NOTICE_TRANSLATIONS[dpdpNoticeLang].signupCheckboxLabel}{' '}
                    <strong>{DPDP_NOTICE_TRANSLATIONS[dpdpNoticeLang].parentalAttestationLabel}</strong>
                  </span>
                </label>
                <div className="flex items-center justify-between text-[10.5px] pt-0.5">
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('vernunt_open_privacy_center'))}
                    className="text-emerald-700 hover:text-emerald-900 font-semibold underline"
                  >
                    Open DPDP Privacy &amp; Data Rights Center
                  </button>
                  <span className="text-slate-500">Zero ads on minors</span>
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="pt-1 text-center space-y-1">
              <p className="text-[10px] text-slate-500">
                Protected under India DPDP Act, 2023 · Withdraw consent or erase data anytime.
              </p>
              <p className="text-[10px] text-slate-500">
                Event, Activity or Class Host?{' '}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onNavigateToHostPortal) {
                      onNavigateToHostPortal();
                    } else {
                      window.location.href = '/host';
                    }
                  }}
                  className="font-bold text-amber-800 hover:underline cursor-pointer"
                >
                  Login / Sign Up at app.vernunt.com/host
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

