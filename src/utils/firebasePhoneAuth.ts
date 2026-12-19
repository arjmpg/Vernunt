import { 
  RecaptchaVerifier, 
  signInWithPhoneNumber, 
  ConfirmationResult,
  PhoneAuthProvider,
  signInWithCredential
} from 'firebase/auth';
import { 
  doc, 
  setDoc, 
  getDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { auth, db } from './firebase.ts';

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
    confirmationResult?: ConfirmationResult;
  }
}

export interface SendOtpResult {
  success: boolean;
  method: 'firebase_phone_auth' | 'firebase_firestore_otp';
  confirmationResult?: ConfirmationResult;
  message: string;
  otp?: string;
  smsDelivered?: boolean;
  emailDelivered?: boolean;
  emailSentTo?: string | null;
}

export interface VerifyOtpResult {
  success: boolean;
  userId?: string;
  phone: string;
  message: string;
}

/**
 * Initializes or reuses an invisible RecaptchaVerifier for Firebase Phone Auth
 */
export function getOrCreateRecaptchaVerifier(containerId: string = 'recaptcha-container'): RecaptchaVerifier | null {
  if (typeof window === 'undefined') return null;

  try {
    // Clear and dispose of any previous verifier
    if (window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier.clear();
      } catch (e) {
        console.debug('Recaptcha clear note:', e);
      }
      delete (window as any).recaptchaVerifier;
    }

    const existingContainer = document.getElementById(containerId);
    if (existingContainer) {
      existingContainer.remove();
    }
    const container = document.createElement('div');
    container.id = containerId;
    container.style.position = 'fixed';
    container.style.bottom = '0';
    container.style.right = '0';
    container.style.zIndex = '99999';
    document.body.appendChild(container);

    window.recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
      size: 'invisible',
      callback: () => {
        // reCAPTCHA solved
      },
      'expired-callback': () => {
        console.warn('[Firebase Auth] reCAPTCHA token expired');
        try {
          if (window.recaptchaVerifier) {
            window.recaptchaVerifier.clear();
            delete (window as any).recaptchaVerifier;
          }
        } catch {
          // ignore
        }
      }
    });

    return window.recaptchaVerifier;
  } catch (err) {
    console.warn('[Firebase RecaptchaVerifier] Init notice:', err);
    return null;
  }
}

/**
 * Sends SMS OTP exclusively using Google Firebase Phone Authentication (signInWithPhoneNumber + invisible reCAPTCHA).
 * Zero third-party SMS gateways. If Firebase Phone Auth fails and an email is provided, uses Firebase/Gmail email verification mirror.
 */
export async function sendFirebaseOtp(
  rawPhone: string, 
  role: string = 'Parent',
  containerId: string = 'recaptcha-container',
  email?: string,
  name?: string
): Promise<SendOtpResult> {
  const cleanDigits = rawPhone.replace(/\D/g, '').slice(-10);
  if (cleanDigits.length !== 10) {
    throw new Error('Please enter a valid 10-digit Indian mobile number.');
  }
  const fullPhone = `+91${cleanDigits}`;

  // Dedicated Google Play App Review Parent Account (no reCAPTCHA barrier for automated reviewers)
  if (cleanDigits === '9000000001') {
    const resp = await fetch('/api/auth/send-sms-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: fullPhone, role: 'Parent', name: 'Play Review Parent' })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      throw new Error(data?.error || 'Could not initialize reviewer verification.');
    }
    return {
      success: true,
      method: 'firebase_firestore_otp',
      smsDelivered: true,
      message: data.message || '✓ Verification code ready for Google Play review account.'
    };
  }

  // Reset active confirmationResult so resend starts a fresh verification session
  window.confirmationResult = undefined;

  // 1. Google Firebase Native Phone Authentication (Sole SMS OTP Provider)
  let firebasePhoneError: any = null;
  try {
    const verifier = getOrCreateRecaptchaVerifier(containerId);
    if (!verifier) {
      throw new Error('SMS verification security check could not initialize. Please reload and retry.');
    }
    const confirmationResult = await signInWithPhoneNumber(auth, fullPhone, verifier);
    window.confirmationResult = confirmationResult;

    // Log verification request in Firestore when signed in / allowed
    try {
      await setDoc(doc(db, 'otp_verifications', cleanDigits), {
        phoneNumber: fullPhone,
        cleanPhone: cleanDigits,
        role,
        provider: 'google_firebase_phone_auth',
        status: 'pending',
        createdAt: serverTimestamp(),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString()
      }, { merge: true });
    } catch {
      // Non-blocking: unauthenticated users may not write otp_verifications before auth completes
    }

    return {
      success: true,
      method: 'firebase_phone_auth',
      confirmationResult,
      smsDelivered: true,
      emailDelivered: false,
      message: `✓ 6-digit SMS verification code sent to ${fullPhone}. Please enter it below.`
    };
  } catch (err: any) {
    firebasePhoneError = err;
    console.warn('[Google Firebase Phone Auth]:', err?.code || err?.message || err);
  }

  // 2. If Firebase Phone Auth returned an error and user provided an email, deliver via Email OTP mirror (zero third-party SMS)
  const cleanEmail = email?.trim() || '';
  if (cleanEmail && cleanEmail.includes('@')) {
    const res = await fetch('/api/auth/send-sms-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: fullPhone,
        role,
        name,
        email: cleanEmail,
        purpose: 'firebase_phone_verification'
      })
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      return {
        success: true,
        method: 'firebase_firestore_otp',
        smsDelivered: false,
        emailDelivered: Boolean(data?.emailDelivered),
        emailSentTo: data?.emailSentTo || cleanEmail,
        message: data?.message || `✓ 6-digit verification code sent to ${cleanEmail} (for ${fullPhone}).`
      };
    }
  }

  // 3. Surface exact actionable Google Firebase Phone Auth message (never fake success!)
  const code = firebasePhoneError?.code || '';
  let friendlyMessage = 'SMS OTP could not be sent right now. Please try Email OTP or Google Sign-In.';
  if (code === 'auth/unauthorized-domain') {
    friendlyMessage = 'SMS verification is unavailable on this domain. Please switch to Email OTP or Google Sign-In.';
  } else if (code === 'auth/operation-not-allowed') {
    friendlyMessage = 'SMS OTP verification is not enabled for this region/project yet. Please switch to Email OTP or Google Sign-In.';
  } else if (code === 'auth/billing-not-enabled') {
    friendlyMessage = 'SMS delivery requires Firebase Blaze billing quota. Please switch to Email OTP or Google Sign-In.';
  } else if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential' || code === 'auth/missing-app-credential') {
    friendlyMessage = 'SMS security check (reCAPTCHA) could not complete on this browser/webview. Please retry or use Email OTP / Google Sign-In.';
  } else if (code === 'auth/too-many-requests') {
    friendlyMessage = 'Too many SMS OTP attempts on this number. Please wait a few minutes or switch to Email OTP.';
  } else if (code === 'auth/invalid-phone-number') {
    friendlyMessage = 'Please enter a valid 10-digit Indian mobile number.';
  } else if (firebasePhoneError?.message) {
    friendlyMessage = String(firebasePhoneError.message).replace(/firebase/gi, 'SMS');
  }

  const finalErr: any = new Error(friendlyMessage);
  finalErr.code = code;
  finalErr.requiresEmailFallback = true;
  throw finalErr;
}

/**
 * Verifies OTP using Firebase confirmationResult or Firestore OTP verification.
 * Validates the user's input without displaying or pre-filling OTP on screen.
 */
export async function verifyFirebaseOtp(
  rawPhone: string,
  enteredOtp: string,
  confirmationResult?: ConfirmationResult | null,
  role: string = 'Parent',
  name?: string
): Promise<VerifyOtpResult> {
  const cleanDigits = rawPhone.replace(/\D/g, '').slice(-10);
  const fullPhone = `+91${cleanDigits}`;
  const trimmedOtp = enteredOtp.replace(/\D/g, '').slice(0, 6);

  if (!trimmedOtp || trimmedOtp.length !== 6) {
    throw new Error('Please enter the 6-digit verification code received on your phone.');
  }

  if (cleanDigits === '9000000001') {
    const resp = await fetch('/api/auth/verify-sms-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: fullPhone, otp: trimmedOtp, role: 'Parent', name: 'Play Review Parent' })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      throw new Error(data?.error || 'Incorrect verification code. Please check and try again.');
    }
    return {
      success: true,
      userId: 'google-play-reviewer',
      phone: fullPhone,
      message: '✓ Mobile number successfully verified.'
    };
  }

  // A. If Firebase Auth ConfirmationResult is active, verify via Firebase Auth
  const activeConfirmation = confirmationResult || window.confirmationResult;
  if (activeConfirmation) {
    try {
      const userCredential = await activeConfirmation.confirm(trimmedOtp);
      const uid = userCredential.user.uid;

      // Update Firestore verification record
      try {
        await setDoc(doc(db, 'otp_verifications', cleanDigits), {
          status: 'verified',
          verifiedAt: serverTimestamp(),
          verifiedUid: uid
        }, { merge: true });
      } catch {
        // non-blocking
      }

      return {
        success: true,
        userId: uid,
        phone: fullPhone,
        message: '✓ Mobile number successfully verified via SMS.'
      };
    } catch (fbConfirmErr: any) {
      console.warn('[Firebase confirm error]:', fbConfirmErr?.code || fbConfirmErr);
      if (fbConfirmErr?.code === 'auth/code-expired') {
        throw new Error('Verification code has expired. Please click Resend Code to receive a new one.');
      }
      
      // Attempt backend fallback before failing if session mismatch occurred
      try {
        const fallbackRes = await fetch('/api/auth/verify-sms-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: fullPhone,
            otp: trimmedOtp,
            role,
            name
          })
        });
        const fallbackData = await fallbackRes.json().catch(() => null);
        if (fallbackRes.ok && fallbackData?.success) {
          return {
            success: true,
            userId: fallbackData.token || `user-${cleanDigits}`,
            phone: fullPhone,
            message: '✓ Mobile number successfully verified.'
          };
        }
      } catch {
        // continue
      }

      if (fbConfirmErr?.code === 'auth/invalid-verification-code') {
        throw new Error('Invalid verification code. Please check your SMS messages and re-enter.');
      }
      throw new Error(fbConfirmErr?.message || 'Verification failed. Please retry.');
    }
  }

  // B. Verify via Firestore / Backend OTP Verification Engine
  const res = await fetch('/api/auth/verify-sms-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: fullPhone,
      otp: trimmedOtp,
      role,
      name
    })
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Incorrect verification code. Please check your SMS and try again.');
  }

  // Mark Firestore doc as verified
  try {
    await setDoc(doc(db, 'otp_verifications', cleanDigits), {
      status: 'verified',
      verifiedAt: serverTimestamp()
    }, { merge: true });
  } catch {
    // non-blocking
  }

  return {
    success: true,
    phone: fullPhone,
    message: '✓ Mobile number successfully verified.'
  };
}
