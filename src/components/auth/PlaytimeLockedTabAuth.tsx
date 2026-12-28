import React, { useEffect, useState } from 'react';
import {
  MapPin,
  Lock,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Mail,
  Smartphone,
  CheckCircle2,
} from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db, triggerGoogleSignIn } from '../../utils/firebase.ts';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import { sendFirebaseEmailOtp, verifyFirebaseEmailOtp } from '../../utils/firebaseEmailAuth.ts';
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

interface PlaytimeLockedTabAuthProps {
  onSuccessLogin: (userProfile: any) => void;
  onStartSignup: (details: {
    phone?: string;
    email?: string;
    phoneVerified?: boolean;
    emailVerified?: boolean;
    password?: string;
  }) => void;
  onGoogleSignIn?: () => void;
}

type AuthMethod = 'phone' | 'email';
type EmailMode = 'otp' | 'password';

export const PlaytimeLockedTabAuth: React.FC<PlaytimeLockedTabAuthProps> = ({
  onSuccessLogin,
}) => {
  const [method, setMethod] = useState<AuthMethod>('phone');
  const [emailMode, setEmailMode] = useState<EmailMode>('otp');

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
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [confirmationResult, setConfirmationResult] = useState<any | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [googleLoading, setGoogleLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [infoMessage, setInfoMessage] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    setDetectingLocation(true);
    detectExpressSignupDefaults({ timeoutMs: 3000 })
      .then((defaults) => {
        if (!cancelled) setLocationDefaults(defaults);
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
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const cleanEmail = email.trim().toLowerCase();

  const checkContactRegistration = async (
    targetMethod: AuthMethod,
    value: string
  ): Promise<{ registered: boolean; profile?: any }> => {
    if (targetMethod === 'phone') {
      const normalized = value.replace(/\D/g, '').slice(-10);
      if (normalized.length !== 10) return { registered: false };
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
        // ignore
      }
      try {
        const q1 = query(
          collection(db, 'users'),
          where('phoneNumber', 'in', [normalized, `+91${normalized}`]),
          limit(1)
        );
        const snap1 = await getDocs(q1);
        if (!snap1.empty) {
          return { registered: true, profile: { id: snap1.docs[0].id, ...snap1.docs[0].data() } };
        }
      } catch (e) {
        console.debug('Firestore phone lookup note:', e);
      }
      if (isUatParentPhone(normalized)) {
        return { registered: true, profile: createUatParentProfile() };
      }
      return { registered: false };
    }

    const normalizedEmail = value.trim().toLowerCase();
    if (!normalizedEmail.includes('@')) return { registered: false };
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
      // ignore
    }
    try {
      const q2 = query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(1));
      const snap2 = await getDocs(q2);
      if (!snap2.empty) {
        return { registered: true, profile: { id: snap2.docs[0].id, ...snap2.docs[0].data() } };
      }
    } catch (e) {
      console.debug('Firestore email lookup note:', e);
    }
    if (isUatParentEmail(normalizedEmail)) {
      return { registered: true, profile: createUatParentProfile() };
    }
    return { registered: false };
  };

  const handleExpressGoogle = async () => {
    setErrorMessage('');
    setInfoMessage('');
    setGoogleLoading(true);
    try {
      const user = await triggerGoogleSignIn();
      if (!user) {
        setErrorMessage('Google sign-in cancelled. You can continue with Phone OTP.');
        return;
      }
      const userEmail = (user.email || '').trim().toLowerCase();
      const { registered, profile } = await checkContactRegistration('email', userEmail);
      if (registered && profile) {
        onSuccessLogin(profile);
        return;
      }

      recordExpressDpdpConsent(userEmail || user.uid);
      const expressProfile = buildExpressParentProfile({
        id: user.uid || `google_${Date.now()}`,
        parentName: user.displayName || '',
        email: userEmail,
        phone: user.phoneNumber || undefined,
        photoUrl: user.photoURL || '',
        emailVerified: true,
        phoneVerified: Boolean(user.phoneNumber),
        authProvider: 'google',
        locationDefaults,
        referralInfo: verifiedReferral,
      });
      const saved = await persistExpressProfile(expressProfile);
      window.dispatchEvent(
        new CustomEvent('vernunt_express_welcome', {
          detail: {
            message: `Welcome, ${saved.parentName.split(' ')[0]}! Area set to ${locationDefaults.localityName}.`,
          },
        })
      );
      onSuccessLogin(saved);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Google sign-in failed. Try Phone OTP instead.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setErrorMessage('');
    setInfoMessage('');
    if (method === 'phone' && cleanPhone.length !== 10) {
      setErrorMessage('Enter a valid 10-digit mobile number.');
      return;
    }
    if (method === 'email' && !cleanEmail.includes('@')) {
      setErrorMessage('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      if (method === 'phone') {
        const result = await sendFirebaseOtp(cleanPhone, 'Parent', 'locked-tab-recaptcha');
        if (result.confirmationResult) setConfirmationResult(result.confirmationResult);
        setOtpSent(true);
        setOtpCode('');
        setCountdown(60);
        setInfoMessage(`6-digit code sent to +91 ${cleanPhone}.`);
      } else {
        const res = await sendFirebaseEmailOtp(cleanEmail, 'Parent', 'Parent');
        if (!res.success) {
          setErrorMessage(res.message || 'Could not send email code. Try Google or Phone OTP.');
          return;
        }
        setOtpSent(true);
        setOtpCode('');
        setCountdown(60);
        setInfoMessage(`6-digit code sent to ${cleanEmail}.`);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not send verification code. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (method === 'email' && emailMode === 'password') {
      if (!cleanEmail.includes('@') || password.length < 4) {
        setErrorMessage('Enter your registered email and password.');
        return;
      }
      setLoading(true);
      try {
        const { registered, profile } = await checkContactRegistration('email', cleanEmail);
        if (!registered || !profile) {
          setErrorMessage('No account found for that email. Use Email OTP or Google to join.');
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
          setErrorMessage(verifyData?.error || 'Incorrect password.');
          return;
        }
        onSuccessLogin(profile);
      } catch {
        setErrorMessage('Could not verify password right now.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!otpSent) {
      await handleSendOtp();
      return;
    }

    if (otpCode.length !== 6) {
      setErrorMessage('Enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const { registered, profile } = await checkContactRegistration(
        method,
        method === 'phone' ? cleanPhone : cleanEmail
      );

      if (method === 'phone') {
        await verifyFirebaseOtp(cleanPhone, otpCode, confirmationResult, 'Parent');
      } else {
        const verifyRes = await verifyFirebaseEmailOtp(cleanEmail, otpCode.trim());
        if (!verifyRes.success && !verifyRes.verified) {
          throw new Error(verifyRes.message || 'Incorrect verification code.');
        }
      }

      if (registered && profile) {
        onSuccessLogin(profile);
        return;
      }

      const identifier = method === 'phone' ? cleanPhone : cleanEmail;
      recordExpressDpdpConsent(identifier);
      const expressProfile = buildExpressParentProfile({
        id:
          method === 'phone'
            ? `phone_${cleanPhone}_${Date.now()}`
            : `email_${cleanEmail.replace(/[^a-z0-9]/g, '_')}_${Date.now()}`,
        phone: method === 'phone' ? cleanPhone : undefined,
        email: method === 'email' ? cleanEmail : undefined,
        phoneVerified: method === 'phone',
        emailVerified: method === 'email',
        authProvider: method === 'phone' ? 'phone_otp' : 'email_otp',
        locationDefaults,
        referralInfo: verifiedReferral,
      });
      const saved = await persistExpressProfile(expressProfile);
      window.dispatchEvent(
        new CustomEvent('vernunt_express_welcome', {
          detail: {
            message: `Welcome, ${saved.parentName.split(' ')[0]}! Area set to ${locationDefaults.localityName}.`,
          },
        })
      );
      onSuccessLogin(saved);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Verification failed. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto my-6 bg-white rounded-3xl border border-slate-200/80 shadow-lg overflow-hidden text-left">
      {/* Calm Header */}
      <div className="px-6 pt-6 pb-4 bg-gradient-to-br from-rose-50 via-amber-50/60 to-white border-b border-slate-100">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 mb-2">
          <ShieldCheck className="w-4 h-4" />
          <span>Verified Neighborhood Families</span>
        </div>
        <h2 className="text-2xl font-black font-serif tracking-tight text-slate-900">
          Join in seconds
        </h2>
        <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
          Sign in with Google or Phone OTP. Complete child profile &amp; KYC right here to unlock Playmates.
        </p>
      </div>

      <div className="p-6 space-y-4">
        {verifiedReferral?.valid && (
          <div className="px-3.5 py-2.5 bg-teal-50/90 border border-teal-200/80 rounded-2xl text-xs text-teal-900 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              Invited by <strong>{verifiedReferral.referrerName}</strong> (verified parent). Preview locked profiles immediately, then verify KYC to connect.
            </span>
          </div>
        )}

        {/* 1-Tap Google */}
        <button
          type="button"
          onClick={handleExpressGoogle}
          disabled={loading || googleLoading}
          className="w-full min-h-[46px] px-4 py-3 bg-white hover:bg-slate-50 border-2 border-slate-200 hover:border-slate-300 text-slate-900 rounded-2xl font-bold text-sm flex items-center justify-center gap-3 transition cursor-pointer disabled:opacity-60"
        >
          {googleLoading ? (
            <RefreshCw className="w-4 h-4 animate-spin text-slate-600" />
          ) : (
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
          )}
          <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
        </button>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400">or</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <form onSubmit={handleVerifyOrSubmit} className="space-y-3">
          {method === 'phone' ? (
            <div className="flex items-center gap-2">
              <div className="px-3 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                +91
              </div>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setOtpSent(false);
                }}
                placeholder="10-digit mobile number"
                className="flex-1 min-w-0 px-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 outline-hidden transition"
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setOtpSent(false);
                  }}
                  placeholder="parent@example.com"
                  className="w-full pl-10 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 outline-hidden transition"
                />
              </div>
              {emailMode === 'password' && (
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full pl-10 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm font-medium text-slate-900 outline-hidden transition"
                  />
                </div>
              )}
            </div>
          )}

          {otpSent && !(method === 'email' && emailMode === 'password') && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] px-0.5">
                <span className="font-semibold text-slate-700">Enter 6-digit OTP</span>
                <button
                  type="button"
                  disabled={countdown > 0 || loading}
                  onClick={handleSendOtp}
                  className="font-bold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {countdown > 0 ? `Resend in ${countdown}s` : 'Resend'}
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                className="w-full px-3 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-center font-mono text-lg tracking-[0.45em] text-slate-900 outline-hidden transition"
              />
            </div>
          )}

          {errorMessage && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
          {infoMessage && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{infoMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="w-full min-h-[46px] py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{otpSent ? 'Verifying...' : 'Sending...'}</span>
              </>
            ) : method === 'email' && emailMode === 'password' ? (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <span>{otpSent ? 'Verify & Continue' : 'Get OTP'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Auto-detected Area Row */}
        <div className="space-y-2 pt-0.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 min-w-0">
              {detectingLocation ? (
                <RefreshCw className="w-3.5 h-3.5 text-teal-600 animate-spin shrink-0" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              )}
              <span className="truncate">
                {detectingLocation ? 'Detecting area...' : formatAreaSummary(locationDefaults)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAreaPicker((v) => !v)}
              className="font-semibold text-teal-700 hover:text-teal-900 underline underline-offset-2 shrink-0 cursor-pointer"
            >
              {showAreaPicker ? 'Done' : 'Change'}
            </button>
          </div>
          {showAreaPicker && (
            <select
              aria-label="Choose neighborhood"
              value={locationDefaults.localityName}
              onChange={(e) => {
                setLocationDefaults(applyManualLocalityOverride(e.target.value));
                setShowAreaPicker(false);
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 cursor-pointer"
            >
              {BANGALORE_LOCALITIES_GPS.map((loc) => (
                <option key={loc.name} value={loc.name}>
                  {loc.name}, {loc.city} ({loc.pincode})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Quiet fallback links */}
        <div className="flex items-center justify-center gap-3 text-xs text-slate-500 pt-1">
          {method === 'phone' ? (
            <button
              type="button"
              onClick={() => {
                setMethod('email');
                setOtpSent(false);
                setErrorMessage('');
              }}
              className="inline-flex items-center gap-1 font-medium hover:text-slate-900 underline underline-offset-2 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Use email instead</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMethod('phone');
                  setEmailMode('otp');
                  setOtpSent(false);
                  setErrorMessage('');
                }}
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
                  setOtpSent(false);
                  setErrorMessage('');
                }}
                className="font-medium hover:text-slate-900 underline underline-offset-2 cursor-pointer"
              >
                {emailMode === 'otp' ? 'Existing password login' : 'Use email code'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlaytimeLockedTabAuth;
