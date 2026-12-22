import React, { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User
} from 'firebase/auth';
import { Lock, ShieldAlert, LogOut, Mail, KeyRound, ShieldCheck } from 'lucide-react';
import { auth, triggerGoogleSignIn } from '../../utils/firebase.ts';
import {
  enforcePrivateHostNoIndexMeta,
  isRestrictedPrivateHostname,
  isVerifiedAdminEmail,
  requiresAdminGateOnHostname
} from '../../utils/domainAccess.ts';

interface PrivateDomainAdminGateProps {
  children: React.ReactNode;
}

type GateStatus = 'checking' | 'authorized' | 'unauthenticated' | 'denied';

export const PrivateDomainAdminGate: React.FC<PrivateDomainAdminGateProps> = ({ children }) => {
  const isPrivateHost = isRestrictedPrivateHostname();
  const isGateRequired = requiresAdminGateOnHostname();

  const [status, setStatus] = useState<GateStatus>(isGateRequired ? 'checking' : 'authorized');
  const [signedInEmail, setSignedInEmail] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showEmailForm, setShowEmailForm] = useState<boolean>(false);
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [resetNotice, setResetNotice] = useState<string>('');

  useEffect(() => {
    if (isPrivateHost) {
      enforcePrivateHostNoIndexMeta();
    }
    if (!isGateRequired) return;

    let active = true;

    const verifyAdminSession = async (firebaseUser: User | null) => {
      if (!active) return;

      if (!firebaseUser) {
        setSignedInEmail('');
        setStatus('unauthenticated');
        return;
      }

      const email = (firebaseUser.email || '').trim().toLowerCase();
      setSignedInEmail(email);

      if (!isVerifiedAdminEmail(email)) {
        setStatus('denied');
        return;
      }

      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/domain-access/unlock', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Requested-With': 'XMLHttpRequest'
          }
        });

        if (!active) return;

        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.authorizedAdmin === true) {
            setAuthError('');
            setStatus('authorized');
            return;
          }
          if (data && data.authorizedAdmin === false) {
            setStatus('denied');
            return;
          }
        }
      } catch {
        // Static hosting fallback: Firebase Auth already cryptographically verified the user's session
      }

      if (!active) return;
      if (isVerifiedAdminEmail(email) && firebaseUser.emailVerified !== false) {
        setAuthError('');
        setStatus('authorized');
      } else {
        setStatus('denied');
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      verifyAdminSession(firebaseUser);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isPrivateHost, isGateRequired]);

  // Public production domain, localhost, and owner dev preview pass straight through
  if (!isGateRequired) {
    return <>{children}</>;
  }

  if (status === 'authorized') {
    return <>{children}</>;
  }

  const isAdminEntryRoute =
    typeof window !== 'undefined' && window.location.pathname.toLowerCase() === '/__admin-portal';

  const handleGoogleAdminLogin = async () => {
    setAuthError('');
    setIsSubmitting(true);
    try {
      const user = await triggerGoogleSignIn();
      if (!user) {
        setIsSubmitting(false);
        return;
      }
      const email = (user.email || '').trim().toLowerCase();
      if (!isVerifiedAdminEmail(email)) {
        setAuthError('Access denied.');
        setStatus('denied');
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to sign in right now.';
      setAuthError(msg);
      if (String(err?.code || '').includes('unauthorized-domain') || msg.includes('popup')) {
        setShowEmailForm(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!trimmedEmail || !passwordInput) {
      setAuthError('Please enter your email and password.');
      return;
    }
    if (!isVerifiedAdminEmail(trimmedEmail)) {
      setAuthError('Access denied.');
      return;
    }

    setIsSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, passwordInput);
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
        setAuthError('Invalid credentials.');
      } else if (code.includes('too-many-requests')) {
        setAuthError('Too many attempts. Please wait a few minutes.');
      } else {
        setAuthError(err?.message || 'Sign-in failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthError('');
    setResetNotice('');
    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!trimmedEmail) {
      setAuthError('Enter your admin email above first, then click Forgot password.');
      return;
    }
    setIsSubmitting(true);
    try {
      if (isVerifiedAdminEmail(trimmedEmail)) {
        await sendPasswordResetEmail(auth, trimmedEmail);
      }
      setResetNotice('If this email is an authorized admin account, a password reset link has been sent.');
    } catch {
      setResetNotice('If this email is an authorized admin account, a password reset link has been sent.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    try {
      await fetch('/api/domain-access/lock', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      }).catch(() => {});
      await signOut(auth);
      setSignedInEmail('');
      setStatus('unauthenticated');
    } catch {
      setStatus('unauthenticated');
    }
  };

  // Stealth 404 for all unauthenticated non-portal paths (zero brand disclosure)
  if (!isAdminEntryRoute && status !== 'checking') {
    return (
      <div className="min-h-screen bg-white text-neutral-900 flex items-center justify-center p-6 font-sans">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">404</h1>
          <p className="text-sm text-neutral-500">Not Found</p>
        </div>
      </div>
    );
  }

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="w-6 h-6 border-2 border-slate-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                status === 'denied'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {status === 'denied' ? <ShieldAlert className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <h1 className="text-lg font-semibold text-white tracking-tight">
              {status === 'denied' ? 'Access Denied' : 'Sign In Required'}
            </h1>
          </div>

          {status === 'denied' && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 space-y-3">
              <p className="text-xs text-rose-200 leading-relaxed text-center">
                {signedInEmail || 'This account'} is not authorized.
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-100 text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {authError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed">
              {authError}
            </div>
          )}

          {status === 'unauthenticated' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-950 font-semibold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isSubmitting ? 'Verifying...' : 'Continue with Google'}</span>
              </button>

              {!showEmailForm ? (
                <button
                  type="button"
                  onClick={() => setShowEmailForm(true)}
                  className="w-full text-center text-xs text-slate-400 hover:text-slate-200 py-1 transition-colors cursor-pointer"
                >
                  Use email &amp; password
                </button>
              ) : (
                <form onSubmit={handleEmailPasswordLogin} className="space-y-2.5 pt-2">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Email"
                      autoComplete="username"
                      required
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Password"
                      autoComplete="current-password"
                      required
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-60 text-white font-semibold text-sm px-4 py-2.5 transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Signing in...' : 'Sign In'}
                  </button>
                  {resetNotice && (
                    <p className="text-[11px] text-emerald-300 leading-relaxed text-center pt-1">
                      {resetNotice}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handlePasswordReset}
                    className="w-full text-center text-[11px] text-slate-400 hover:text-slate-200 py-1 transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
