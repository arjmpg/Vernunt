import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  Lock,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Mail,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db, triggerGoogleSignIn } from '../../utils/firebase.ts';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import { sendFirebaseEmailOtp, verifyFirebaseEmailOtp } from '../../utils/firebaseEmailAuth.ts';
import VernuntLogo from '../VernuntLogo.tsx';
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
import { BANGALORE_LOCALITIES_GPS } from '../../utils/geolocation.ts';
import {
  ExpressLocationDefaults,
  VerifiedReferralInfo,
  applyManualLocalityOverride,
  buildExpressParentProfile,
  detectExpressSignupDefaults,
  formatAreaSummary,
  getInitialExpressLocationDefaults,
  persistExpressProfile,
  readStoredReferralCode,
  recordExpressDpdpConsent,
  verifyReferrerIsKycVerified,
} from '../../utils/expressSignupHelper.ts';

interface ParentAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessLogin: (userProfile: any) => void;
  onStartSignup: (details: {
    phone?: string;
    email?: string;
    phoneVerified?: boolean;
    emailVerified?: boolean;
    password?: string;
  }) => void;
  onNavigateToHostPortal?: () => void;
  quickOtpMode?: boolean;
}

type AuthMethod = 'phone' | 'email';
type EmailMode = 'otp' | 'password';

export const ParentAuthModal: React.FC<ParentAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccessLogin,
  onNavigateToHostPortal,
}) => {
  const [method, setMethod] = useState<AuthMethod>('phone');
  const [emailMode, setEmailMode] = useState<EmailMode>('otp');
  const [blockedEventHostNotice, setBlockedEventHostNotice] = useState<boolean>(false);

  // Inputs
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');

  // Auto-captured location defaults
  const [locationDefaults, setLocationDefaults] = useState<ExpressLocationDefaults>(() =>
    getInitialExpressLocationDefaults()
  );
  const [detectingLocation, setDetectingLocation] = useState<boolean>(false);
  const [showAreaPicker, setShowAreaPicker] = useState<boolean>(false);
  const [verifiedReferral, setVerifiedReferral] = useState<VerifiedReferralInfo | null>(null);

  // Status
  const [checkingUser, setCheckingUser] = useState<boolean>(false);
  const [isRegistered, setIsRegistered] = useState<boolean | null>(null);
  const [registeredProfile, setRegisteredProfile] = useState<any | null>(null);
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [confirmationResult, setConfirmationResult] = useState<any | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [googleLoading, setGoogleLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [infoMessage, setInfoMessage] = useState<string>('');

  // Compact expandable DPDP notice (kept quiet so sign-up stays 1-screen & fast)
  const [showDpdpDetails, setShowDpdpDetails] = useState<boolean>(false);
  const [dpdpNoticeLang, setDpdpNoticeLang] = useState<DpdpNoticeLanguageCode>('en');

  // Reset state and trigger silent background GPS/IP area capture + referral check on open
  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage('');
    setInfoMessage('');
    setBlockedEventHostNotice(false);
    setOtpSent(false);
    setIsRegistered(null);
    setRegisteredProfile(null);
    setOtpCode('');
    setPassword('');
    setShowAreaPicker(false);

    let cancelled = false;
    setDetectingLocation(true);
    detectExpressSignupDefaults({ timeoutMs: 3000 })
      .then((defaults) => {
        if (!cancelled) {
          setLocationDefaults(defaults);
        }
      })
      .finally(() => {
        if (!cancelled) setDetectingLocation(false);
      });

    const refCode = readStoredReferralCode();
    if (refCode) {
      verifyReferrerIsKycVerified(refCode)
        .then((info) => {
          if (!cancelled) setVerifiedReferral(info.valid ? info : null);
        })
        .catch(() => {
          if (!cancelled) setVerifiedReferral(null);
        });
    } else {
      setVerifiedReferral(null);
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Reset OTP state when switching between Phone and Email fallback
  useEffect(() => {
    setErrorMessage('');
    setInfoMessage('');
    setOtpSent(false);
    setOtpCode('');
    setIsRegistered(null);
    setRegisteredProfile(null);
    setBlockedEventHostNotice(false);
    if (method === 'phone') {
      setEmailMode('otp');
    }
  }, [method]);

  // OTP countdown timer
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  if (!isOpen) return null;

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const cleanEmail = email.trim().toLowerCase();

  const emitWelcomeToast = (name: string, area: string, isNew: boolean) => {
    if (typeof window === 'undefined') return;
    const firstName = (name || 'there').trim().split(' ')[0];
    window.dispatchEvent(
      new CustomEvent('vernunt_express_welcome', {
        detail: {
          name: firstName,
          area,
          isNew,
          message: isNew
            ? `Welcome, ${firstName}! Area set to ${area}.`
            : `Welcome back, ${firstName}!`,
        },
      })
    );
  };

  const lookupExistingUser = async (
    targetMethod: AuthMethod,
    value: string
  ): Promise<{ registered: boolean; profile?: any }> => {
    if (targetMethod === 'phone') {
      const normalized = value.replace(/\D/g, '').slice(-10);
      if (normalized.length !== 10) {
        return { registered: false };
      }

      // 1. Local cache check
      try {
        const raw = localStorage.getItem('vernunt_users_directory');
        if (raw) {
          const parsed = JSON.parse(raw);
          const found = Array.isArray(parsed)
            ? parsed.find(
                (u: any) => String(u?.phoneNumber || u?.phone || '').replace(/\D/g, '').slice(-10) === normalized
              )
            : null;
          if (found) return { registered: true, profile: found };
        }
      } catch {
        // ignore cache error
      }

      // 2. Firestore check
      try {
        const q = query(
          collection(db, 'users'),
          where('phoneNumber', 'in', [normalized, `+91${normalized}`]),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          return { registered: true, profile: { ...snap.docs[0].data(), id: snap.docs[0].id } };
        }
      } catch (err) {
        console.debug('Firestore phone lookup note:', err);
      }

      if (isPlayReviewerPhone(normalized)) {
        return { registered: true, profile: createPlayReviewerProfile() };
      }
      if (isUatParentPhone(normalized)) {
        return { registered: true, profile: createUatParentProfile() };
      }
      if (normalized === '9876543210' || normalized === '8073749074') {
        return {
          registered: true,
          profile: {
            id: `user-${normalized}`,
            parentName: 'Priya Sharma',
            childName: 'Aarav',
            childAge: 4,
            phoneNumber: normalized,
            userRole: 'Parent',
            verificationStatus: 'VERIFIED',
            aadhaarVerified: true,
          },
        };
      }
      return { registered: false };
    }

    // Email lookup
    const normalizedEmail = value.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return { registered: false };
    }

    try {
      const q = query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(1));
      const snap = await getDocs(q);
      if (!snap.empty) {
        return { registered: true, profile: { ...snap.docs[0].data(), id: snap.docs[0].id } };
      }
    } catch (err) {
      console.debug('Firestore email lookup note:', err);
    }

    try {
      const raw = localStorage.getItem('vernunt_users_directory');
      if (raw) {
        const parsed = JSON.parse(raw);
        const found = Array.isArray(parsed)
          ? parsed.find((u: any) => String(u?.email || '').trim().toLowerCase() === normalizedEmail)
          : null;
        if (found) return { registered: true, profile: found };
      }
    } catch {
      // ignore cache error
    }

    if (isPlayReviewerEmail(normalizedEmail)) {
      return { registered: true, profile: createPlayReviewerProfile() };
    }
    if (isUatParentEmail(normalizedEmail)) {
      return { registered: true, profile: createUatParentProfile() };
    }
    if (normalizedEmail === 'arjunmpgupta@gmail.com' || normalizedEmail === 'ardha@vernunt.com') {
      return {
        registered: true,
        profile: {
          id: 'admin-root',
          parentName: normalizedEmail === 'ardha@vernunt.com' ? 'Ardha Admin' : 'Arjun Gupta',
          email: normalizedEmail,
          userRole: 'Admin',
          verificationStatus: 'VERIFIED',
          aadhaarVerified: true,
        },
      };
    }

    return { registered: false };
  };

  const handleLoginExistingOrBlockHost = (profile: any) => {
    if (!isAdminUser(profile) && isPureEventHost(profile)) {
      setBlockedEventHostNotice(true);
      setErrorMessage(
        'Event Host accounts must sign in through the Event Host portal (app.vernunt.com/host).'
      );
      return false;
    }
    emitWelcomeToast(profile.parentName || 'Parent', locationDefaults.localityName, false);
    onSuccessLogin(profile);
    onClose();
    return true;
  };

  // 1-Tap Google Sign-In / Express Sign-Up
  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setInfoMessage('');
    setBlockedEventHostNotice(false);
    setGoogleLoading(true);
    try {
      const user = await triggerGoogleSignIn();
      if (!user) {
        setErrorMessage('Google sign-in was cancelled. You can also continue with Phone OTP below.');
        return;
      }

      const userEmail = (user.email || '').trim().toLowerCase();
      const displayName = user.displayName || '';
      const photoUrl = user.photoURL || '';

      const { registered, profile } = await lookupExistingUser('email', userEmail);
      if (registered && profile) {
        handleLoginExistingOrBlockHost(profile);
        return;
      }

      // Express new parent account: zero extra form fields!
      recordExpressDpdpConsent(userEmail || user.uid, dpdpNoticeLang);
      const expressProfile = buildExpressParentProfile({
        id: user.uid || `google_${Date.now()}`,
        parentName: displayName,
        email: userEmail,
        phone: user.phoneNumber || cleanPhone || undefined,
        photoUrl,
        emailVerified: true,
        phoneVerified: Boolean(user.phoneNumber),
        authProvider: 'google',
        locationDefaults,
        dpdpNoticeLang,
        referralInfo: verifiedReferral,
      });

      const saved = await persistExpressProfile(expressProfile);
      emitWelcomeToast(saved.parentName, locationDefaults.localityName, true);
      onSuccessLogin(saved);
      onClose();
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Could not complete Google sign-in. Try Phone OTP instead.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  // Send Phone or Email OTP
  const handleSendOtp = async () => {
    setErrorMessage('');
    setInfoMessage('');
    setBlockedEventHostNotice(false);

    if (method === 'phone' && cleanPhone.length !== 10) {
      setErrorMessage('Enter a valid 10-digit mobile number.');
      return;
    }
    if (method === 'email' && (!cleanEmail || !cleanEmail.includes('@'))) {
      setErrorMessage('Enter a valid email address.');
      return;
    }

    setLoading(true);
    setCheckingUser(true);

    try {
      const { registered, profile } = await lookupExistingUser(
        method,
        method === 'phone' ? cleanPhone : cleanEmail
      );
      setIsRegistered(registered);
      setRegisteredProfile(profile || null);
      setCheckingUser(false);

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
        setOtpCode('');
        setCountdown(60);
        setInfoMessage(`6-digit code sent to +91 ${cleanPhone}.`);
      } else {
        const emailRes = await sendFirebaseEmailOtp(
          cleanEmail,
          profile?.parentName || 'Parent',
          'Parent'
        );
        if (emailRes.success) {
          setOtpSent(true);
          setOtpCode('');
          setCountdown(60);
          setInfoMessage(`6-digit code sent to ${cleanEmail}. Check inbox or spam.`);
        } else {
          setOtpSent(false);
          setErrorMessage(emailRes.message || 'Could not send email code right now.');
        }
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not send verification code. Please retry.');
    } finally {
      setCheckingUser(false);
      setLoading(false);
    }
  };

  // Verify OTP and enter app immediately (existing OR new express account)
  const handleVerifyOtp = async () => {
    if (otpCode.length !== 6) {
      setErrorMessage('Enter the 6-digit verification code.');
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
          throw new Error(verifyRes.message || 'Incorrect verification code. Please try again.');
        }
      }

      if (isRegistered && registeredProfile) {
        handleLoginExistingOrBlockHost(registeredProfile);
        return;
      }

      // Create lightweight express parent account instantly
      const identifier = method === 'phone' ? cleanPhone : cleanEmail;
      recordExpressDpdpConsent(identifier, dpdpNoticeLang);

      const newId =
        method === 'phone'
          ? `phone_${cleanPhone}_${Date.now()}`
          : `email_${cleanEmail.replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;

      const expressProfile = buildExpressParentProfile({
        id: newId,
        email: method === 'email' ? cleanEmail : undefined,
        phone: method === 'phone' ? cleanPhone : undefined,
        emailVerified: method === 'email',
        phoneVerified: method === 'phone',
        authProvider: method === 'phone' ? 'phone_otp' : 'email_otp',
        locationDefaults,
        dpdpNoticeLang,
        referralInfo: verifiedReferral,
      });

      const saved = await persistExpressProfile(expressProfile);
      emitWelcomeToast(saved.parentName, locationDefaults.localityName, true);
      onSuccessLogin(saved);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Incorrect code. Please check and try again.');
    } finally {
      setLoading(false);
    }
  };

  // Returning-user Email + Password fallback (NO password creation for new accounts)
  const handleReturningPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Enter your registered email address.');
      return;
    }
    if (!password || password.length < 4) {
      setErrorMessage('Enter your account password.');
      return;
    }

    setLoading(true);
    try {
      const { registered, profile } = await lookupExistingUser('email', cleanEmail);
      if (!registered || !profile) {
        setErrorMessage('No existing account found for that email. Use Email OTP or Google to join instantly.');
        return;
      }

      const verifyResp = await fetch('/api/users/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          email: profile.email || cleanEmail,
          phoneNumber: profile.phoneNumber,
          password,
        }),
      });
      const verifyData = await verifyResp.json().catch(() => null);
      if (!verifyResp.ok || !verifyData?.verified) {
        setErrorMessage(verifyData?.error || 'Incorrect password. Try Email OTP instead.');
        return;
      }

      handleLoginExistingOrBlockHost(profile);
    } catch {
      setErrorMessage('Could not verify password right now. Try Email OTP instead.');
    } finally {
      setLoading(false);
    }
  };

  const handleAreaChange = (newAreaName: string) => {
    const updated = applyManualLocalityOverride(newAreaName);
    setLocationDefaults(updated);
    setShowAreaPicker(false);
  };

  const areaLabel = formatAreaSummary(locationDefaults);
  const methodTag =
    locationDefaults.detectionMethod === 'gps'
      ? 'Auto-detected'
      : locationDefaults.detectionMethod === 'ip'
      ? 'Detected near you'
      : locationDefaults.detectionMethod === 'manual'
      ? 'Selected'
      : 'Default area';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white w-full max-w-[420px] rounded-3xl border border-slate-200/80 shadow-2xl overflow-hidden my-auto text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Soft Warm Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <VernuntLogo size="sm" showText={false} />
              <span className="font-serif font-black text-lg tracking-tight text-slate-900">
                <span className="text-rose-600">vern</span>
                <span className="text-amber-500">unt</span>
              </span>
            </div>
            <div>
              <h2 className="font-serif text-2xl font-black text-slate-900 tracking-tight leading-tight">
                Join in seconds
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-snug">
                Parks, events, shop &amp; swap are ready right away.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="p-2 -mr-1 -mt-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-6 space-y-4">
          {verifiedReferral?.valid && (
            <div className="px-3.5 py-2.5 bg-teal-50/90 border border-teal-200/80 rounded-2xl text-xs text-teal-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span>
                Invited by <strong>{verifiedReferral.referrerName}</strong> (verified parent). You can preview locked Playmates profiles right away, then verify KYC to connect.
              </span>
            </div>
          )}

          {/* Primary 1-Tap Google Sign-In */}
          <button
            type="button"
            id="btn-express-google-signin"
            onClick={handleGoogleSignIn}
            disabled={loading || googleLoading || checkingUser}
            className="w-full min-h-[48px] px-4 py-3 bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 border-2 border-slate-200 hover:border-slate-300 text-slate-900 font-bold rounded-2xl text-sm transition flex items-center justify-center gap-3 cursor-pointer shadow-xs"
          >
            {googleLoading ? (
              <RefreshCw className="w-4 h-4 animate-spin text-slate-600" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            )}
            <span>{googleLoading ? 'Connecting Google...' : 'Continue with Google'}</span>
          </button>

          {/* Subtle Divider */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400">or</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {/* Secondary: Phone OTP Express Entry (or Quiet Email Fallback) */}
          {method === 'phone' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="px-3 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shrink-0">
                  +91
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                    if (otpSent) setOtpSent(false);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="10-digit mobile number"
                  className="flex-1 min-w-0 px-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-100 transition"
                />
              </div>

              {otpSent && (
                <div className="space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between text-[11px] px-0.5">
                    <span className="font-semibold text-slate-700">Enter 6-digit OTP</span>
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={countdown > 0 || loading}
                      className="font-bold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      {countdown > 0 ? `Resend in ${countdown}s` : 'Resend OTP'}
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="• • • • • •"
                    className="w-full px-3 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-center font-mono text-lg tracking-[0.45em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-100 transition"
                  />
                </div>
              )}

              <button
                type="button"
                id="btn-express-phone-otp"
                onClick={otpSent ? handleVerifyOtp : handleSendOtp}
                disabled={
                  loading ||
                  googleLoading ||
                  checkingUser ||
                  (otpSent ? otpCode.length !== 6 : cleanPhone.length !== 10)
                }
                className="w-full min-h-[46px] py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-55 text-white font-bold rounded-2xl text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.99]"
              >
                {loading || checkingUser ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{checkingUser ? 'Checking...' : otpSent ? 'Verifying...' : 'Sending OTP...'}</span>
                  </>
                ) : (
                  <>
                    <span>{otpSent ? 'Verify & Enter Vernunt' : 'Get OTP'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          ) : emailMode === 'otp' ? (
            <div className="space-y-3">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (otpSent) setOtpSent(false);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="parent@example.com"
                  className="w-full pl-10 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-100 transition"
                />
              </div>

              {otpSent && (
                <div className="space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between text-[11px] px-0.5">
                    <span className="font-semibold text-slate-700">Enter 6-digit email code</span>
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={countdown > 0 || loading}
                      className="font-bold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      {countdown > 0 ? `Resend in ${countdown}s` : 'Resend code'}
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="• • • • • •"
                    className="w-full px-3 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-center font-mono text-lg tracking-[0.45em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-100 transition"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={otpSent ? handleVerifyOtp : handleSendOtp}
                disabled={
                  loading ||
                  googleLoading ||
                  checkingUser ||
                  (otpSent ? otpCode.length !== 6 : !cleanEmail.includes('@'))
                }
                className="w-full min-h-[46px] py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-55 text-white font-bold rounded-2xl text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.99]"
              >
                {loading || checkingUser ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{otpSent ? 'Verifying...' : 'Sending code...'}</span>
                  </>
                ) : (
                  <>
                    <span>{otpSent ? 'Verify & Enter Vernunt' : 'Send Email Code'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          ) : (
            <form onSubmit={handleReturningPasswordLogin} className="space-y-3">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Registered email"
                  className="w-full pl-10 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-100 transition"
                />
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Password"
                  className="w-full pl-10 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-100 transition"
                />
              </div>
              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full min-h-[46px] py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-55 text-white font-bold rounded-2xl text-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Inline Error / Info Messages */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 space-y-2">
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
                  className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Go to Event Host Login</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {infoMessage && (
            <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{infoMessage}</span>
            </div>
          )}

          {/* Auto-Captured Area Line (Quiet, Unboxed Inline Control) */}
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 px-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                {detectingLocation ? (
                  <RefreshCw className="w-3.5 h-3.5 text-teal-600 animate-spin shrink-0" />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                )}
                <span className="truncate">
                  {detectingLocation ? 'Detecting area...' : areaLabel}
                  {!detectingLocation && (
                    <span className="text-slate-400"> · {methodTag}</span>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAreaPicker((v) => !v)}
                className="text-teal-700 hover:text-teal-900 font-semibold shrink-0 cursor-pointer underline underline-offset-2"
              >
                {showAreaPicker ? 'Done' : 'Change'}
              </button>
            </div>

            {showAreaPicker && (
              <select
                aria-label="Choose neighborhood"
                value={locationDefaults.localityName}
                onChange={(e) => handleAreaChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-100 focus:border-teal-400 cursor-pointer"
              >
                {BANGALORE_LOCALITIES_GPS.map((loc) => (
                  <option key={loc.name} value={loc.name}>
                    {loc.name}, {loc.city} ({loc.pincode})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Quiet Fallback Links */}
          <div className="flex items-center justify-center gap-3 text-xs text-slate-500 pt-1">
            {method === 'phone' ? (
              <button
                type="button"
                onClick={() => setMethod('email')}
                className="inline-flex items-center gap-1 font-medium hover:text-slate-900 underline underline-offset-2 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Use email instead</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMethod('phone')}
                  className="inline-flex items-center gap-1 font-medium hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Use phone OTP</span>
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode((m) => (m === 'otp' ? 'password' : 'otp'));
                    setErrorMessage('');
                    setOtpSent(false);
                  }}
                  className="font-medium hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                >
                  {emailMode === 'otp' ? 'Existing password login' : 'Use email code'}
                </button>
              </>
            )}
          </div>

          {/* Compact DPDP Notice & Host Link */}
          <div className="pt-2 border-t border-slate-100 space-y-2 text-center">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 inline -mt-0.5 mr-1" />
              By continuing, you confirm you are 18+ and accept our{' '}
              <button
                type="button"
                onClick={() => setShowDpdpDetails((v) => !v)}
                className="text-slate-700 font-semibold underline underline-offset-2 hover:text-slate-900 cursor-pointer"
              >
                DPDP privacy notice
              </button>
              . Child details &amp; KYC are only needed for Playmates.
            </p>

            {showDpdpDetails && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2">
                <div className="flex flex-wrap gap-1">
                  {(['en', 'kn', 'hi', 'ta', 'te', 'mr'] as DpdpNoticeLanguageCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setDpdpNoticeLang(code)}
                      className={`px-1.5 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
                        dpdpNoticeLang === code
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {DPDP_NOTICE_TRANSLATIONS[code].nativeLabel}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {DPDP_NOTICE_TRANSLATIONS[dpdpNoticeLang].intro}
                </p>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('vernunt_open_privacy_center'))}
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                >
                  Open Privacy &amp; Data Rights Center
                </button>
              </div>
            )}

            <p className="text-[11px] text-slate-400">
              Event or Activity Host?{' '}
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
                className="font-semibold text-amber-800 hover:underline cursor-pointer"
              >
                Host portal
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
