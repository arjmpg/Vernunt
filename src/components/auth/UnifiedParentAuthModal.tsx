import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Phone, Mail, Lock, ShieldCheck, KeyRound, ArrowRight,
  Sparkles, CheckCircle2, AlertCircle, RefreshCw, Eye, EyeOff,
  User, Baby, MapPin, Upload, FileText, Check, ShieldAlert, Camera
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { collection, query, where, getDocs, doc, setDoc, limit } from 'firebase/firestore';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, type ConfirmationResult } from 'firebase/auth';
import { db, auth, triggerGoogleSignIn } from '../../utils/firebase.ts';
import { sendFirebaseEmailOtp, verifyFirebaseEmailOtp } from '../../utils/firebaseEmailAuth.ts';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import VernuntLogo from '../VernuntLogo.tsx';
import OtpVerificationFallbackCard from './OtpVerificationFallbackCard.tsx';
import type { ChildProfile } from '../../types.ts';
import { VerificationStatus, LocationSharing } from '../../types.ts';
import {
  createPlayReviewerProfile,
  isPlayReviewerContact,
} from '../../utils/playReviewerAccount.ts';
import {
  createUatParentProfile,
  isUatParentContact,
} from '../../utils/uatParentAccount.ts';
import { captureUserTelemetry } from '../../utils/telemetry.ts';
import { isValidRealEmail } from '../../utils/contactValidation.ts';
import { uploadAndPersistKycDoc } from '../../utils/kycDocStorage.ts';
import SlaComplianceCheckbox from '../legal/SlaComplianceCheckbox.tsx';

interface UnifiedParentAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (profile: ChildProfile) => void;
  initialRole?: string;
}

type AuthMethod = 'phone' | 'email';
type AuthMode = 'otp' | 'password';
type AuthStep = 'credential' | 'parent_child_details' | 'kyc_documents';

export default function UnifiedParentAuthModal({
  isOpen,
  onClose,
  onSuccess
}: UnifiedParentAuthModalProps) {
  const [method, setMethod] = useState<AuthMethod>('phone');
  const [mode, setMode] = useState<AuthMode>('otp');
  const [step, setStep] = useState<AuthStep>('credential');

  // Input states
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP states
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [expectedOtp, setExpectedOtp] = useState('');
  const [otpCountdown, setOtpCountdown] = useState(60);

  // Status & lookup states
  const [isCheckingAccount, setIsCheckingAccount] = useState(false);
  const [accountStatus, setAccountStatus] = useState<'unknown' | 'registered' | 'new'>('unknown');
  const [registeredProfile, setRegisteredProfile] = useState<ChildProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  // Parent & Child Registration Fields
  const [parentName, setParentName] = useState('');
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState<number>(0);
  const [childGender, setChildGender] = useState<'Boy' | 'Girl' | 'Other'>('Boy');
  const [locality, setLocality] = useState('');
  const [parentPhotoUrl, setParentPhotoUrl] = useState('');
  const [isUploadingParentPhoto, setIsUploadingParentPhoto] = useState(false);
  const [childPhotoUrl, setChildPhotoUrl] = useState('');
  const [isUploadingChildPhoto, setIsUploadingChildPhoto] = useState(false);

  // Track which method completed Step 1 so Step 2 collects the missing mandatory contact
  const [authOriginMethod, setAuthOriginMethod] = useState<'phone' | 'email'>('phone');
  const [step2PhoneOtpSent, setStep2PhoneOtpSent] = useState(false);
  const [step2PhoneOtpCode, setStep2PhoneOtpCode] = useState('');
  const [step2PhoneVerified, setStep2PhoneVerified] = useState(false);
  const [step2PhoneConfirmation, setStep2PhoneConfirmation] = useState<ConfirmationResult | null>(null);
  const [step2SendingOtp, setStep2SendingOtp] = useState(false);
  const [step2VerifyingOtp, setStep2VerifyingOtp] = useState(false);
  const [step2OtpMessage, setStep2OtpMessage] = useState('');

  const compressPortraitToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read photo.'));
      reader.onload = () => {
        const result = String(reader.result || '');
        const img = new Image();
        img.onerror = () => resolve(result);
        img.onload = () => {
          const maxDim = 600;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    });

  // KYC Document states
  const [childIdentityDocType, setChildIdentityDocType] = useState<'Child Aadhaar Card' | 'Birth Certificate'>('Birth Certificate');
  const [aadhaarFile, setAadhaarFile] = useState<{ name: string; url: string; size: number } | null>(null);
  const [birthCertFile, setBirthCertFile] = useState<{ name: string; url: string; size: number } | null>(null);
  const [isUploadingAadhaar, setIsUploadingAadhaar] = useState(false);
  const [isUploadingBirthCert, setIsUploadingBirthCert] = useState(false);
  const [slaAccepted, setSlaAccepted] = useState(false);
  const [slaError, setSlaError] = useState('');

  // Countdown timer
  useEffect(() => {
    let timer: any;
    if (otpSent && otpCountdown > 0) {
      timer = setInterval(() => setOtpCountdown(c => c - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [otpSent, otpCountdown]);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setStep('credential');
      setErrorMessage('');
      setInfoMessage('');
      setOtpSent(false);
      setOtpCode('');
      setAccountStatus('unknown');
      setRegisteredProfile(null);
      setParentPhotoUrl('');
      setChildPhotoUrl('');
      setSlaAccepted(false);
      setSlaError('');
    }
  }, [isOpen]);

  // Auto-check registration when phone or email is typed
  useEffect(() => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const cleanEmail = email.trim().toLowerCase();

    if (method === 'phone' && cleanPhone.length === 10) {
      checkContactRegistration(cleanPhone, 'phone');
    } else if (method === 'email' && cleanEmail.includes('@') && cleanEmail.includes('.')) {
      checkContactRegistration(cleanEmail, 'email');
    } else {
      setAccountStatus('unknown');
      setRegisteredProfile(null);
    }
  }, [phone, email, method]);

  const checkContactRegistration = async (contact: string, type: 'phone' | 'email') => {
    setIsCheckingAccount(true);
    setErrorMessage('');
    try {
      // 1. Check known admin, Google Play reviewer & temp UAT Parent accounts
      if (isPlayReviewerContact(contact, type)) {
        setAccountStatus('registered');
        setRegisteredProfile(createPlayReviewerProfile());
        setIsCheckingAccount(false);
        return;
      }
      if (isUatParentContact(contact, type)) {
        setAccountStatus('registered');
        setRegisteredProfile(createUatParentProfile());
        setIsCheckingAccount(false);
        return;
      }
      if (type === 'email' && (contact === 'ardha@vernunt.com' || contact === 'arjunmpgupta@gmail.com')) {
        setAccountStatus('registered');
        setIsCheckingAccount(false);
        return;
      }

      // 2. Check local storage cache
      try {
        const cachedRaw = localStorage.getItem('vernunt_known_profiles');
        if (cachedRaw) {
          const list: ChildProfile[] = JSON.parse(cachedRaw);
          const match = list.find(p => 
            type === 'phone' 
              ? p.phoneNumber?.includes(contact) 
              : p.email?.toLowerCase() === contact.toLowerCase()
          );
          if (match) {
            setAccountStatus('registered');
            setRegisteredProfile(match);
            setIsCheckingAccount(false);
            return;
          }
        }
      } catch (e) {
        console.debug('Cache check note:', e);
      }

      // 3. Check Firestore users collection
      const q = type === 'phone'
        ? query(collection(db, 'users'), where('phoneNumber', 'in', [contact, `+91${contact}`]), limit(1))
        : query(collection(db, 'users'), where('email', '==', contact), limit(1));

      const snap = await getDocs(q);
      if (!snap.empty) {
        const data = snap.docs[0].data() as ChildProfile;
        setAccountStatus('registered');
        setRegisteredProfile(data);
      } else {
        setAccountStatus('new');
        setRegisteredProfile(null);
      }
    } catch (err) {
      console.warn('Account lookup notice:', err);
      // Fallback: check if local session matches
      const activeUserRaw = localStorage.getItem('vernunt_user_profile');
      if (activeUserRaw) {
        try {
          const u: ChildProfile = JSON.parse(activeUserRaw);
          if (type === 'phone' && u.phoneNumber?.includes(contact)) {
            setAccountStatus('registered');
            setRegisteredProfile(u);
            setIsCheckingAccount(false);
            return;
          }
          if (type === 'email' && u.email?.toLowerCase() === contact) {
            setAccountStatus('registered');
            setRegisteredProfile(u);
            setIsCheckingAccount(false);
            return;
          }
        } catch {
          // ignore
        }
      }
      setAccountStatus('new');
    } finally {
      setIsCheckingAccount(false);
    }
  };

  const handleSendOtp = async () => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const cleanEmail = email.trim().toLowerCase();

    if (method === 'phone' && cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (method === 'email' && (!cleanEmail.includes('@') || !cleanEmail.includes('.'))) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setInfoMessage('');

    try {
      if (method === 'phone') {
        const res = await sendFirebaseOtp(
          cleanPhone,
          'Parent',
          'unified-auth-recaptcha',
          cleanEmail && cleanEmail.includes('@') ? cleanEmail : undefined
        );
        if (res.confirmationResult) {
          setConfirmationResult(res.confirmationResult);
        } else {
          setConfirmationResult(null);
        }
        setOtpSent(true);
        setOtpCountdown(60);
        setInfoMessage(res.message || `📲 6-digit OTP sent to +91 ${cleanPhone}. Please enter it below.`);
      } else {
        // Send Email OTP via Firebase & Nodemailer Email Service
        const res = await sendFirebaseEmailOtp(cleanEmail, 'Parent', 'Parent');
        if (res.success) {
          setOtpSent(true);
          setOtpCountdown(60);
          setInfoMessage(res.message || `📧 6-digit verification code sent to ${cleanEmail}. Please check your inbox or spam folder.`);
        } else {
          setOtpSent(false);
          setErrorMessage(res.message || 'Unable to deliver verification code. Please try again.');
        }
      }
    } catch (err: any) {
      setOtpSent(false);
      setErrorMessage(err.message || 'Unable to dispatch verification OTP. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndProceed = async () => {
    const code = otpCode.trim();
    if (!code || code.length !== 6) {
      setErrorMessage('Please enter the 6-digit OTP code.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      if (method === 'email') {
        const verifyRes = await verifyFirebaseEmailOtp(email.trim().toLowerCase(), code);
        if (!verifyRes.success && !verifyRes.verified) {
          setErrorMessage(verifyRes.message || 'Invalid verification code. Please check and re-enter.');
          setLoading(false);
          return;
        }
      } else {
        const cleanPhoneDigits = phone.replace(/\D/g, '').slice(-10);
        await verifyFirebaseOtp(cleanPhoneDigits, code, confirmationResult, 'Parent');
      }

      if (accountStatus === 'registered' && registeredProfile) {
        // Existing registered user -> Complete instant login
        completeLogin(registeredProfile);
      } else {
        // New user with verified phone/email -> advance to profile details
        setAuthOriginMethod(method);
        if (method === 'phone') {
          setStep2PhoneVerified(true);
        } else {
          setStep2PhoneVerified(false);
          setStep2PhoneOtpSent(false);
          setStep2PhoneOtpCode('');
          setStep2OtpMessage('');
        }
        setStep('parent_child_details');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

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
      const userName = user.displayName || 'Parent';

      if (userEmail === 'ardha@vernunt.com' || userEmail === 'arjunmpgupta@gmail.com') {
        const adminProfile: ChildProfile = {
          id: 'admin-' + userEmail.replace(/[^a-zA-Z0-9]/g, '-'),
          parentName: userEmail === 'ardha@vernunt.com' ? 'Ardha Admin' : 'Arjun Gupta (Superuser)',
          childName: 'Ayaan',
          childAge: 6,
          childGender: 'Boy',
          gradeLevel: 'Class 1',
          playStyle: 'Active & Social',
          bio: 'Vernunt System Admin & Safety Coordinator',
          location: { lat: 12.9716, lng: 77.5946, address: 'Central Bangalore, Karnataka' },
          locationSharing: LocationSharing.PRECISE,
          verificationStatus: VerificationStatus.VERIFIED,
          interests: ['Platform Auditing', 'Child Safety'],
          photoUrl: user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200',
          userRole: 'Admin',
          email: userEmail,
          phoneNumber: '9876543210',
          aadhaarVerified: true,
          kycStatus: 'verified'
        };
        completeLogin(adminProfile);
        return;
      }

      // Check Firestore
      let existing: ChildProfile | null = null;
      try {
        const q = query(collection(db, 'users'), where('email', '==', userEmail), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          existing = { ...snap.docs[0].data(), id: snap.docs[0].id } as ChildProfile;
        }
      } catch (e) {
        console.debug('Firestore google check note:', e);
      }

      if (!existing) {
        try {
          const raw = localStorage.getItem('vernunt_known_profiles');
          if (raw) {
            const list = JSON.parse(raw);
            existing = list.find((p: any) => p.email?.toLowerCase() === userEmail);
          }
        } catch (e) {
          console.debug('Known profile check note:', e);
        }
      }

      if (existing) {
        completeLogin(existing);
      } else {
        // Direct to parent details with prefilled Gmail; mobile number + OTP is mandatory in Step 2
        setEmail(userEmail);
        setParentName(userName);
        setAuthOriginMethod('email');
        setStep2PhoneVerified(false);
        setStep2PhoneOtpSent(false);
        setStep2PhoneOtpCode('');
        setStep2OtpMessage('');
        setStep('parent_child_details');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Google sign-in could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAutoFillCode = (code: string) => {
    setOtpCode(code);
    setErrorMessage('');
    setInfoMessage('✓ Verification code entered. Click below to proceed.');
  };


  const handlePasswordAction = async () => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const cleanEmail = email.trim().toLowerCase();

    if (method === 'phone' && cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (method === 'email' && (!cleanEmail.includes('@') || !cleanEmail.includes('.'))) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!password.trim() || password.length < 6) {
      setErrorMessage('Please enter a password with at least 6 characters.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      const emailToUse = method === 'email' ? cleanEmail : `${cleanPhone}@vernunt.app`;

      if (isPlayReviewerContact(method === 'email' ? cleanEmail : cleanPhone, method)) {
        const verifyResp = await fetch('/api/users/verify-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: 'google-play-reviewer',
            email: method === 'email' ? cleanEmail : undefined,
            phoneNumber: method === 'phone' ? cleanPhone : undefined,
            password
          })
        });
        const verifyJson = await verifyResp.json().catch(() => null);
        if (!verifyResp.ok || !verifyJson?.verified) {
          setErrorMessage(verifyJson?.error || 'Incorrect password. Please try again.');
          setLoading(false);
          return;
        }
        completeLogin(createPlayReviewerProfile());
        return;
      }

      if (isUatParentContact(method === 'email' ? cleanEmail : cleanPhone, method)) {
        const verifyResp = await fetch('/api/users/verify-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: 'uat-parent-temp',
            email: method === 'email' ? cleanEmail : undefined,
            phoneNumber: method === 'phone' ? cleanPhone : undefined,
            password
          })
        });
        const verifyJson = await verifyResp.json().catch(() => null);
        if (!verifyResp.ok || !verifyJson?.verified) {
          setErrorMessage(verifyJson?.error || 'Incorrect UAT passcode. Please try again.');
          setLoading(false);
          return;
        }
        completeLogin(createUatParentProfile());
        return;
      }

      if (cleanEmail === 'ardha@vernunt.com' || cleanEmail === 'arjunmpgupta@gmail.com') {
        const verifyResp = await fetch('/api/users/verify-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: registeredProfile?.id,
            email: cleanEmail,
            phoneNumber: cleanPhone || undefined,
            password
          })
        });
        const verifyJson = await verifyResp.json().catch(() => null);
        if (!verifyResp.ok || !verifyJson?.verified) {
          setErrorMessage(
            verifyJson?.error || 'Incorrect password. Please try again or sign in with Google / Email OTP.'
          );
          setLoading(false);
          return;
        }
        const adminProfile: ChildProfile = registeredProfile || {
          id: 'admin-' + cleanEmail.replace(/[^a-zA-Z0-9]/g, '-'),
          parentName: cleanEmail === 'ardha@vernunt.com' ? 'Ardha Admin' : 'Arjun Gupta (Superuser)',
          childName: 'Ayaan',
          childAge: 6,
          childGender: 'Boy',
          gradeLevel: 'Class 1',
          playStyle: 'Active & Social',
          bio: 'Vernunt System Admin & Safety Coordinator',
          location: { lat: 12.9716, lng: 77.5946, address: 'Central Bangalore, Karnataka' },
          locationSharing: LocationSharing.PRECISE,
          verificationStatus: VerificationStatus.VERIFIED,
          interests: ['Platform Auditing', 'Child Safety'],
          photoUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200',
          userRole: 'Admin',
          email: cleanEmail,
          phoneNumber: cleanPhone || '9876543210',
          aadhaarVerified: true,
          kycStatus: 'verified'
        };
        completeLogin(adminProfile);
        return;
      }

      if (accountStatus === 'registered') {
        const verifyResp = await fetch('/api/users/verify-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: registeredProfile?.id,
            email: registeredProfile?.email || (method === 'email' ? cleanEmail : undefined),
            phoneNumber: registeredProfile?.phoneNumber || (method === 'phone' ? cleanPhone : undefined),
            password
          })
        });
        const verifyJson = await verifyResp.json().catch(() => null);
        if (!verifyResp.ok || !verifyJson?.verified) {
          setErrorMessage(
            verifyJson?.error || 'Incorrect password. Please try again or sign in with Google / OTP.'
          );
          setLoading(false);
          return;
        }
        try {
          await signInWithEmailAndPassword(auth, emailToUse, password);
        } catch {
          // Server-side scrypt password check succeeded
        }
        if (registeredProfile) {
          completeLogin(registeredProfile);
        } else {
          const fallbackProfile: ChildProfile = {
            id: 'parent-' + (cleanPhone || cleanEmail.replace(/[^a-zA-Z0-9]/g, '-')),
            parentName: 'Parent',
            childName: 'Kid Explorer',
            childAge: 5,
            childGender: 'Boy',
            gradeLevel: 'Kindergarten',
            playStyle: 'Social & Creative',
            bio: 'Parent in Bangalore',
            location: { lat: 12.9716, lng: 77.5946, address: locality },
            locationSharing: LocationSharing.PRECISE,
            verificationStatus: VerificationStatus.VERIFIED,
            interests: ['Park Play', 'Lego Building'],
            photoUrl: 'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&q=80&w=200',
            userRole: 'Parent',
            email: cleanEmail || undefined,
            phoneNumber: cleanPhone || undefined,
            aadhaarVerified: true,
            kycStatus: 'verified'
          };
          completeLogin(fallbackProfile);
        }
      } else {
        // New user registering with password -> Proceed to parent and child details
        try {
          await createUserWithEmailAndPassword(auth, emailToUse, password);
        } catch {
          // Continue with in-app registration
        }
        setStep('parent_child_details');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication error.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'aadhaar' | 'birth_cert') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('File size must be under 5 MB.');
      return;
    }

    if (type === 'aadhaar') setIsUploadingAadhaar(true);
    if (type === 'birth_cert') setIsUploadingBirthCert(true);

    try {
      const stored = await uploadAndPersistKycDoc(file, {
        docType: type === 'aadhaar' ? 'Aadhaar Card' : 'Birth Certificate',
        ownerUid: auth.currentUser?.uid
      });
      if (type === 'aadhaar') {
        setAadhaarFile({ name: file.name, url: stored.docUrl, size: file.size });
      } else {
        setBirthCertFile({ name: file.name, url: stored.docUrl, size: file.size });
      }
      setErrorMessage('');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not process document. Please try another JPG, PNG, or PDF.');
    } finally {
      if (type === 'aadhaar') setIsUploadingAadhaar(false);
      else setIsUploadingBirthCert(false);
    }
  };

  const handleFinalizeRegistration = async (skipKyc: boolean) => {
    if (!parentName.trim()) {
      setErrorMessage('Please enter Parent name.');
      return;
    }
    if (!childName.trim()) {
      setErrorMessage('Please enter child name.');
      return;
    }
    if (!childAge || childAge < 1 || childAge > 18) {
      setErrorMessage("Please select your child's age to complete signup.");
      return;
    }

    if (!parentPhotoUrl.trim()) {
      setErrorMessage('Parent profile photo upload is mandatory to complete signup.');
      return;
    }
    if (!childPhotoUrl.trim()) {
      setErrorMessage('Child profile photo upload is mandatory to complete signup.');
      return;
    }

    const cleanPhoneForCheck = phone.replace(/\D/g, '').slice(-10);
    const cleanEmailForCheck = email.trim().toLowerCase();
    if (!isValidRealEmail(cleanEmailForCheck)) {
      setErrorMessage('Please enter a valid email address so we can send verification updates.');
      return;
    }
    if (cleanPhoneForCheck.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (authOriginMethod !== 'phone' && !step2PhoneVerified) {
      setErrorMessage('Please verify your mobile number using the OTP before completing signup.');
      return;
    }
    if (!skipKyc && !birthCertFile) {
      setErrorMessage("Please upload either your child's Aadhaar Card or Birth Certificate (any one is mandatory).");
      return;
    }
    if (!slaAccepted) {
      const msg = 'Please tick to accept the Service Level Agreement (SLA) Compliance to complete signup.';
      setSlaError(msg);
      setErrorMessage(msg);
      return;
    }
    setSlaError('');

    setLoading(true);
    setErrorMessage('');

    try {
      const cleanPhone = cleanPhoneForCheck;
      const cleanEmail = cleanEmailForCheck;
      if (!auth.currentUser) {
        try {
          await Promise.race([
            signInAnonymously(auth),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Auth timeout')), 2500))
          ]);
        } catch {
          // Proceed with server-side persistence if anonymous auth is unavailable
        }
      }
      const generatedId = auth.currentUser?.uid || ('parent-' + Date.now());

      let telemetry: Awaited<ReturnType<typeof captureUserTelemetry>> | null = null;
      try {
        telemetry = await Promise.race([
          captureUserTelemetry(locality, { gpsTimeoutMs: 3000 }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3400))
        ]);
      } catch {
        telemetry = null;
      }

      const resolvedLat = typeof telemetry?.capturedLat === 'number' ? telemetry.capturedLat : 12.9716;
      const resolvedLng = typeof telemetry?.capturedLng === 'number' ? telemetry.capturedLng : 77.5946;

      const newProfile: ChildProfile = {
        id: generatedId,
        parentName: parentName.trim(),
        childName: childName.trim(),
        childAge: Number(childAge),
        childGender: childGender,
        gradeLevel: childAge <= 3 ? 'Toddler' : childAge <= 5 ? 'Kindergarten' : 'Primary School',
        playStyle: 'Cooperative & Social',
        bio: `Parent of ${childName.trim()} residing in ${locality}`,
        location: {
          lat: resolvedLat,
          lng: resolvedLng,
          address: locality
        },
        locationSharing: LocationSharing.PRECISE,
        verificationStatus: VerificationStatus.UNVERIFIED,
        interests: ['Outdoor Play', 'Lego Building', 'Drawing & Painting'],
        parentPhotoUrl: parentPhotoUrl.trim(),
        childPhotoUrl: childPhotoUrl.trim(),
        photoUrl: parentPhotoUrl.trim(),
        userRole: 'Parent',
        email: cleanEmail,
        emailVerified: authOriginMethod === 'email',
        phoneNumber: `+91${cleanPhone}`,
        phone: cleanPhone,
        phoneVerified: authOriginMethod === 'phone' || step2PhoneVerified,
        aadhaarVerified: false,
        
        // KYC documents & status
        aadhaarDocUrl: !skipKyc && aadhaarFile ? aadhaarFile.url : undefined,
        aadhaarDocName: !skipKyc && aadhaarFile ? aadhaarFile.name : undefined,
        aadhaarDocSize: !skipKyc && aadhaarFile ? aadhaarFile.size : undefined,
        childIdentityDocType: !skipKyc && birthCertFile ? childIdentityDocType : undefined,
        childBirthCertificateUrl: !skipKyc && birthCertFile ? birthCertFile.url : undefined,
        childBirthCertificateName: !skipKyc && birthCertFile ? birthCertFile.name : undefined,
        childBirthCertificateSize: !skipKyc && birthCertFile ? birthCertFile.size : undefined,
        birthCertificateDocUrl: !skipKyc && birthCertFile ? birthCertFile.url : undefined,
        birthCertificateDocName: !skipKyc && birthCertFile ? birthCertFile.name : undefined,
        birthCertificateDocSize: !skipKyc && birthCertFile ? birthCertFile.size : undefined,
        
        kycSubmitted: !skipKyc && (!!aadhaarFile || !!birthCertFile),
        kycSkipped: skipKyc,
        kycStatus: !skipKyc && (!!aadhaarFile || !!birthCertFile) ? 'pending' : 'skipped',
        ipAddress: telemetry?.ipAddress,
        capturedLat: resolvedLat,
        capturedLng: resolvedLng,
        capturedLocationInfo: telemetry?.capturedLocationInfo,
        capturedAt: telemetry?.capturedAt || new Date().toISOString(),
        createdAt: new Date().toISOString(),
        registeredAt: new Date().toISOString(),
        slaAccepted: true,
        slaAcceptedAt: new Date().toISOString(),
        slaType: 'Parent & Family Community SLA',
        slaVersion: '2026-v2.1'
      };

      // 1. Save to Firestore
      try {
        await setDoc(doc(db, 'users', generatedId), newProfile, { merge: true });
      } catch (fsErr) {
        console.warn('Firestore user save note:', fsErr);
      }

      // 2. Save to backend /api/users/register so Admin Dashboard sees new signups immediately
      try {
        const regResp = await fetch('/api/users/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newProfile)
        });
        if (!regResp.ok) {
          const errData = await regResp.json().catch(() => ({}));
          console.warn('Backend user register rejected:', regResp.status, errData?.error || errData);
        }
      } catch (beErr) {
        console.debug('Backend user register note:', beErr);
      }

      // 3. Save to local storage for instant offline hydration
      try {
        localStorage.setItem('vernunt_user_profile', JSON.stringify(newProfile));
        localStorage.setItem('vernunt_cached_profile_' + generatedId, JSON.stringify(newProfile));
        localStorage.setItem('vernunt_active_user_id', generatedId);
        
        // Update known profiles cache
        const rawKnown = localStorage.getItem('vernunt_known_profiles');
        const known: ChildProfile[] = rawKnown ? JSON.parse(rawKnown) : [];
        known.unshift(newProfile);
        localStorage.setItem('vernunt_known_profiles', JSON.stringify(known.slice(0, 100)));
      } catch (lsErr) {
        console.debug('Local storage write note:', lsErr);
      }

      confetti({ particleCount: 90, spread: 60 });
      onSuccess(newProfile);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const completeLogin = (profile: ChildProfile) => {
    try {
      localStorage.setItem('vernunt_user_profile', JSON.stringify(profile));
      localStorage.setItem('vernunt_cached_profile_' + profile.id, JSON.stringify(profile));
      localStorage.setItem('vernunt_active_user_id', profile.id);
    } catch (e) {
      console.debug('Login cache save note:', e);
    }
    confetti({ particleCount: 80, spread: 55 });
    onSuccess(profile);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-6 text-left animate-slide-up flex flex-col">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-rose-50 via-amber-50/60 to-rose-50 p-5 border-b border-rose-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <VernuntLogo size="sm" showText={false} animated={true} />
            <div>
              <h3 className="font-serif font-black text-slate-900 text-base leading-tight">
                {step === 'credential' 
                  ? (accountStatus === 'registered' ? 'Parent Sign In' : 'Parent Login / Sign Up')
                  : step === 'parent_child_details' 
                    ? 'Parent & Child Details' 
                    : 'Child Safety & KYC Documents'
                }
              </h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                {step === 'credential' 
                  ? 'Access Playdates, Parks & Bangalore Kids Community'
                  : step === 'parent_child_details'
                    ? 'Step 2 of 3: Child profile info'
                    : 'Step 3 of 3: KYC verification (Upload or Skip)'
                }
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/80 hover:bg-white text-slate-500 hover:text-slate-800 flex items-center justify-center transition shadow-2xs cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto no-scrollbar">

          {/* Error & Info Banners */}
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-2 text-red-700 text-xs animate-fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-2 text-emerald-800 text-xs animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{infoMessage}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 1: CREDENTIALS (PHONE / EMAIL + OTP / PASSWORD)                      */}
          {/* ========================================================================= */}
          {step === 'credential' && (
            <div className="space-y-4">
              
              {/* Method Selector: Mobile Number vs Email */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('phone');
                    setOtpSent(false);
                    setErrorMessage('');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    method === 'phone' 
                      ? 'bg-white text-rose-600 shadow-2xs' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Mobile Number</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('email');
                    setOtpSent(false);
                    setErrorMessage('');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    method === 'email' 
                      ? 'bg-white text-rose-600 shadow-2xs' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email ID</span>
                </button>
              </div>

              {/* Mode Toggle: OTP vs Password */}
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Authentication Type
                </span>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('otp');
                      setErrorMessage('');
                    }}
                    className={`px-2.5 py-1 rounded-md transition ${
                      mode === 'otp' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    OTP Code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('password');
                      setErrorMessage('');
                    }}
                    className={`px-2.5 py-1 rounded-md transition ${
                      mode === 'password' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Password
                  </button>
                </div>
              </div>

              {/* Input for Phone or Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>{method === 'phone' ? 'Mobile Phone Number' : 'Email Address'}</span>
                  {isCheckingAccount && (
                    <span className="text-[10px] text-amber-600 font-semibold flex items-center gap-1">
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Checking account...
                    </span>
                  )}
                  {!isCheckingAccount && accountStatus === 'registered' && (
                    <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      ✓ Registered Parent
                    </span>
                  )}
                  {!isCheckingAccount && accountStatus === 'new' && (
                    <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                      ✨ New Registration
                    </span>
                  )}
                </label>

                {method === 'phone' ? (
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-bold text-slate-500 select-none">
                      🇮🇳 +91
                    </span>
                    <input
                      type="tel"
                      maxLength={10}
                      placeholder="Enter 10-digit mobile number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      className="w-full pl-16 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition"
                    />
                  </div>
                ) : (
                  <div className="relative flex items-center">
                    <Mail className="absolute left-3 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      placeholder="e.g. yourname@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition"
                    />
                  </div>
                )}
              </div>

              {/* Password Input (if Password mode) */}
              {mode === 'password' && (
                <div className="space-y-1.5 animate-fade-in">
                  <label className="text-xs font-bold text-slate-700">Password</label>
                  <div className="relative flex items-center">
                    <Lock className="absolute left-3 w-4 h-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter account password (min. 6 characters)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* OTP Input (if OTP mode and OTP has been sent) */}
              {mode === 'otp' && otpSent && (
                <div className="space-y-2 p-3 bg-amber-50/70 border border-amber-200 rounded-2xl animate-fade-in">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-950">Enter 6-Digit Verification Code</span>
                    <span className="font-mono text-amber-700 font-bold">
                      {otpCountdown > 0 ? `${otpCountdown}s` : 'Expired'}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="• • • • • •"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-center tracking-[0.4em] py-2 bg-white border border-amber-300 rounded-xl font-mono text-lg font-bold text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-slate-500">Didn't receive code?</span>
                    <button
                      type="button"
                      disabled={otpCountdown > 0}
                      onClick={handleSendOtp}
                      className="text-[11px] font-bold text-rose-600 hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  </div>

                  {/* 1-Minute SMS Inquiry Prompt & Alternative Verification Options */}
                  <OtpVerificationFallbackCard
                    phone={phone}
                    email={email}
                    otpCountdown={otpCountdown}
                    otpSent={otpSent}
                    onYesReceived={() => {
                      setOtpCountdown(60);
                      setInfoMessage('Great! Please enter the 6-digit code in the field above.');
                    }}
                    onSelectGoogleLogin={handleGoogleSignIn}
                    onSelectEmailOtp={() => {
                      setMethod('email');
                      setOtpSent(false);
                      setOtpCountdown(0);
                      setInfoMessage('Switched to email verification. Enter your email to receive OTP.');
                    }}
                    onSelectWhatsApp={() => {
                      const clean = phone.replace(/\D/g, '').slice(-10);
                      const url = `https://wa.me/91${clean}?text=Hello%20Vernunt,%20please%20send%20my%20verification%20code`;
                      window.open(url, '_blank');
                      setInfoMessage(`WhatsApp verification initiated for +91 ${clean}`);
                    }}
                    context="auth"
                  />
                </div>
              )}

              {/* Inline OTP Sending Loading State */}
              {mode === 'otp' && !otpSent && (loading || isCheckingAccount) && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-start gap-2.5 animate-pulse"
                >
                  <RefreshCw className="w-4 h-4 animate-spin text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      {isCheckingAccount
                        ? 'Checking your account...'
                        : method === 'phone'
                        ? `Sending OTP to +91 ${phone.replace(/\D/g, '').slice(-10)}...`
                        : `Sending OTP to ${email.trim()}...`}
                    </p>
                    <p className="text-[11px] text-rose-700/90">
                      Please wait a few seconds while we verify security and open the OTP field.
                    </p>
                  </div>
                </div>
              )}

              {/* Action Button */}
              {mode === 'otp' && !otpSent && (
                <button
                  type="button"
                  disabled={loading || isCheckingAccount}
                  onClick={handleSendOtp}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs sm:text-sm rounded-2xl transition shadow-md active:scale-95 cursor-pointer disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  {loading || isCheckingAccount ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{isCheckingAccount ? 'Checking account...' : 'Sending OTP...'}</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>Send Verification OTP</span>
                    </>
                  )}
                </button>
              )}

              {mode === 'otp' && otpSent && (
                <button
                  type="button"
                  disabled={loading || otpCode.length !== 6}
                  onClick={handleVerifyOtpAndProceed}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm rounded-2xl transition shadow-md active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {loading 
                      ? 'Verifying...' 
                      : accountStatus === 'registered' 
                        ? 'Verify OTP & Log In' 
                        : 'Verify OTP & Continue'
                    }
                  </span>
                </button>
              )}

              {mode === 'password' && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handlePasswordAction}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs sm:text-sm rounded-2xl transition shadow-md active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>
                    {loading 
                      ? 'Signing In...' 
                      : accountStatus === 'registered' 
                        ? 'Sign In with Password' 
                        : 'Continue Registration'
                    }
                  </span>
                </button>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 2: PARENT & CHILD REQUIRED DETAILS (NEW REGISTRATION)                */}
          {/* ========================================================================= */}
          {step === 'parent_child_details' && (
            <div className="space-y-3.5 animate-fade-in">
              {/* Mandatory Parent Photo Upload */}
              <div className={`p-3.5 rounded-2xl border-2 space-y-2.5 ${parentPhotoUrl ? 'bg-emerald-50/40 border-emerald-200' : 'bg-rose-50/50 border-rose-200'}`}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-rose-600" />
                    <span>Parent Profile Photo *</span>
                  </label>
                  <span className={`text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${parentPhotoUrl ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {parentPhotoUrl ? '✓ Uploaded' : 'Mandatory'}
                  </span>
                </div>
                {parentPhotoUrl ? (
                  <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-emerald-200">
                    <img src={parentPhotoUrl} alt="Parent preview" className="w-14 h-14 rounded-xl object-cover border border-emerald-300 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800">Parent Photo Ready</p>
                      <div className="flex items-center gap-2 mt-1">
                        <label className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer">
                          Change Photo
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file || !file.type.startsWith('image/')) return;
                              setIsUploadingParentPhoto(true);
                              try {
                                const compact = await compressPortraitToDataUrl(file);
                                setParentPhotoUrl(compact);
                                setErrorMessage('');
                              } catch {
                                setErrorMessage('Could not process parent photo. Please try another JPG or PNG.');
                              } finally {
                                setIsUploadingParentPhoto(false);
                              }
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setParentPhotoUrl('')}
                          className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="block border-2 border-dashed border-rose-300 hover:border-rose-500 rounded-xl p-3 text-center bg-white cursor-pointer transition">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (!file.type.startsWith('image/')) {
                          setErrorMessage('Please upload a valid JPG or PNG photo.');
                          return;
                        }
                        setIsUploadingParentPhoto(true);
                        try {
                          const compact = await compressPortraitToDataUrl(file);
                          setParentPhotoUrl(compact);
                          setErrorMessage('');
                        } catch {
                          setErrorMessage('Could not process parent photo. Please try another JPG or PNG.');
                        } finally {
                          setIsUploadingParentPhoto(false);
                        }
                      }}
                    />
                    <Upload className="w-4 h-4 text-rose-500 mx-auto mb-1" />
                    <span className="text-xs font-bold text-slate-800 block">
                      {isUploadingParentPhoto ? 'Processing photo...' : 'Upload Parent Photo (Required)'}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Clear recent portrait • JPG / PNG</span>
                  </label>
                )}
              </div>

              {/* Mandatory Child Photo Upload */}
              <div className={`p-3.5 rounded-2xl border-2 space-y-2.5 ${childPhotoUrl ? 'bg-emerald-50/40 border-emerald-200' : 'bg-amber-50/50 border-amber-200'}`}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Baby className="w-3.5 h-3.5 text-amber-600" />
                    <span>Child Profile Photo *</span>
                  </label>
                  <span className={`text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${childPhotoUrl ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                    {childPhotoUrl ? '✓ Uploaded' : 'Mandatory'}
                  </span>
                </div>
                {childPhotoUrl ? (
                  <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-emerald-200">
                    <img src={childPhotoUrl} alt="Child preview" className="w-14 h-14 rounded-xl object-cover border border-emerald-300 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800">Child Photo Ready</p>
                      <div className="flex items-center gap-2 mt-1">
                        <label className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer">
                          Change Photo
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file || !file.type.startsWith('image/')) return;
                              setIsUploadingChildPhoto(true);
                              try {
                                const compact = await compressPortraitToDataUrl(file);
                                setChildPhotoUrl(compact);
                                setErrorMessage('');
                              } catch {
                                setErrorMessage('Could not process child photo. Please try another JPG or PNG.');
                              } finally {
                                setIsUploadingChildPhoto(false);
                              }
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setChildPhotoUrl('')}
                          className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="block border-2 border-dashed border-amber-300 hover:border-amber-500 rounded-xl p-3 text-center bg-white cursor-pointer transition">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (!file.type.startsWith('image/')) {
                          setErrorMessage('Please upload a valid JPG or PNG photo.');
                          return;
                        }
                        setIsUploadingChildPhoto(true);
                        try {
                          const compact = await compressPortraitToDataUrl(file);
                          setChildPhotoUrl(compact);
                          setErrorMessage('');
                        } catch {
                          setErrorMessage('Could not process child photo. Please try another JPG or PNG.');
                        } finally {
                          setIsUploadingChildPhoto(false);
                        }
                      }}
                    />
                    <Upload className="w-4 h-4 text-amber-600 mx-auto mb-1" />
                    <span className="text-xs font-bold text-slate-800 block">
                      {isUploadingChildPhoto ? 'Processing photo...' : 'Upload Child Photo (Required)'}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Shown only to verified parent accounts • JPG / PNG</span>
                  </label>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-rose-500" />
                  <span>Parent Full Name *</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Priya Sharma"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Baby className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Child Name *</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Aarav"
                    value={childName}
                    onChange={(e) => setChildName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Child Age (Years) *</label>
                  <select
                    required
                    value={childAge || ''}
                    onChange={(e) => {
                      setChildAge(Number(e.target.value) || 0);
                      if (errorMessage) setErrorMessage('');
                    }}
                    className={`w-full px-3 py-2.5 bg-slate-50 border rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 ${
                      !childAge ? 'border-amber-300' : 'border-slate-200'
                    }`}
                  >
                    <option value="">Select age...</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map(a => (
                      <option key={a} value={a}>{a} {a === 1 ? 'Year' : 'Years'} Old</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Child Gender</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Boy', 'Girl', 'Other'] as const).map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setChildGender(g)}
                      className={`py-2 text-xs font-bold rounded-xl border transition ${
                        childGender === g 
                          ? 'bg-rose-50 border-rose-300 text-rose-700' 
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Neighborhood / City</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Indiranagar, Bengaluru"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />
              </div>

              {/* Mandatory Contact Completion (Email for Phone sign-ups, Mobile + OTP for Email/Gmail sign-ups) */}
              {authOriginMethod === 'phone' ? (
                <div className="p-3.5 rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Email Address *</span>
                    </label>
                    <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                      Mandatory
                    </span>
                  </div>
                  <input
                    type="email"
                    placeholder="e.g. parent@gmail.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    className="w-full px-3 py-2.5 bg-white border border-indigo-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                  <p className="text-[10px] text-slate-600">
                    Used for approval alerts, KYC document updates, and booking confirmations.
                  </p>
                </div>
              ) : (
                <div className={`p-3.5 rounded-2xl border-2 space-y-2.5 ${step2PhoneVerified ? 'border-emerald-200 bg-emerald-50/40' : 'border-indigo-200 bg-indigo-50/40'}`}>
                  <div id="unified-step2-recaptcha" className="hidden" />
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Mobile Number Verification *</span>
                    </label>
                    <span className={`text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${step2PhoneVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-800'}`}>
                      {step2PhoneVerified ? '✓ Verified' : 'Mandatory OTP'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="bg-white border border-slate-200 px-2.5 py-2.5 text-xs font-bold text-slate-700 rounded-xl shrink-0">
                      +91
                    </div>
                    <input
                      type="tel"
                      disabled={step2PhoneVerified || step2SendingOtp}
                      placeholder="10-digit mobile number"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                        setStep2PhoneVerified(false);
                        setStep2PhoneOtpSent(false);
                        setStep2PhoneOtpCode('');
                        setStep2OtpMessage('');
                      }}
                      className="flex-1 min-w-0 px-3 py-2.5 bg-white border border-indigo-200 rounded-xl text-xs sm:text-sm font-mono font-semibold text-slate-900 outline-none focus:border-indigo-500"
                    />
                    {!step2PhoneVerified && (
                      <button
                        type="button"
                        disabled={step2SendingOtp || phone.replace(/\D/g, '').slice(-10).length !== 10}
                        onClick={async () => {
                          const cleanDigits = phone.replace(/\D/g, '').slice(-10);
                          if (cleanDigits.length !== 10) {
                            setErrorMessage('Enter a valid 10-digit Indian mobile number.');
                            return;
                          }
                          setStep2SendingOtp(true);
                          setErrorMessage('');
                          setStep2OtpMessage('');
                          try {
                            const res = await sendFirebaseOtp(
                              cleanDigits,
                              'Parent',
                              'unified-step2-recaptcha',
                              isValidRealEmail(email) ? email.trim().toLowerCase() : undefined
                            );
                            setStep2PhoneConfirmation(res.confirmationResult || null);
                            setStep2PhoneOtpSent(true);
                            setStep2OtpMessage(res.message || `6-digit OTP sent to +91 ${cleanDigits}.`);
                          } catch (err: any) {
                            setErrorMessage(err?.message || 'Could not send OTP to this mobile number. Please try again.');
                          } finally {
                            setStep2SendingOtp(false);
                          }
                        }}
                        className="px-3 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        {step2SendingOtp ? 'Sending...' : step2PhoneOtpSent ? 'Resend OTP' : 'Send OTP'}
                      </button>
                    )}
                  </div>
                  {step2OtpMessage && (
                    <p className="text-[10.5px] font-semibold text-emerald-800">{step2OtpMessage}</p>
                  )}
                  {step2PhoneOtpSent && !step2PhoneVerified && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={step2PhoneOtpCode}
                        onChange={(e) => setStep2PhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit OTP"
                        className="flex-1 px-3 py-2 bg-white border border-indigo-300 rounded-xl text-center font-mono text-sm tracking-widest outline-none focus:ring-2 focus:ring-indigo-300"
                      />
                      <button
                        type="button"
                        disabled={step2VerifyingOtp || step2PhoneOtpCode.length !== 6}
                        onClick={async () => {
                          const cleanDigits = phone.replace(/\D/g, '').slice(-10);
                          setStep2VerifyingOtp(true);
                          setErrorMessage('');
                          try {
                            await verifyFirebaseOtp(cleanDigits, step2PhoneOtpCode, step2PhoneConfirmation, 'Parent');
                            setStep2PhoneVerified(true);
                            setStep2OtpMessage(`✓ Mobile number +91 ${cleanDigits} verified.`);
                          } catch (err: any) {
                            setErrorMessage(err?.message || 'Invalid OTP code. Please check and try again.');
                          } finally {
                            setStep2VerifyingOtp(false);
                          }
                        }}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        {step2VerifyingOtp ? 'Verifying...' : 'Verify OTP'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!parentPhotoUrl.trim()) {
                    setErrorMessage('Parent profile photo upload is mandatory. Please upload your photo to continue.');
                    return;
                  }
                  if (!childPhotoUrl.trim()) {
                    setErrorMessage('Child profile photo upload is mandatory. Please upload your child’s photo to continue.');
                    return;
                  }
                  if (!parentName.trim() || !childName.trim()) {
                    setErrorMessage('Please provide both parent and child names.');
                    return;
                  }
                  if (!childAge || childAge < 1 || childAge > 18) {
                    setErrorMessage("Please select your child's age to continue.");
                    return;
                  }
                  if (!isValidRealEmail(email)) {
                    setErrorMessage('A valid email address is mandatory to complete sign-up.');
                    return;
                  }
                  const cleanDigits = phone.replace(/\D/g, '').slice(-10);
                  if (cleanDigits.length !== 10) {
                    setErrorMessage('A valid 10-digit mobile number is mandatory to complete sign-up.');
                    return;
                  }
                  if (authOriginMethod !== 'phone' && !step2PhoneVerified) {
                    setErrorMessage('Please tap Send OTP and verify your mobile number to continue.');
                    return;
                  }
                  setErrorMessage('');
                  setStep('kyc_documents');
                }}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs sm:text-sm rounded-2xl transition shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2 mt-2"
              >
                <span>Proceed to Child Safety &amp; KYC Verification</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 3: KYC DOCUMENTS (AADHAAR / GOVT ID + CHILD BIRTH CERTIFICATE)       */}
          {/* ========================================================================= */}
          {step === 'kyc_documents' && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 p-3 rounded-2xl flex items-start gap-2.5 text-xs text-emerald-950">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold block">100% Child Safety Protocol</span>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    Upload documents now for Admin Verification. If skipped, child profiles remain locked until documents are uploaded and approved.
                  </p>
                </div>
              </div>

              {/* Document 1: Parent Aadhaar / Govt ID */}
              <div className="space-y-1.5 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-rose-600" />
                    <span>1. Parent Aadhaar / Govt ID</span>
                  </label>
                  {aadhaarFile && (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      ✓ Attached
                    </span>
                  )}
                </div>

                <div className="relative border-2 border-dashed border-slate-200 hover:border-rose-400 rounded-xl p-3 text-center transition cursor-pointer bg-white">
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleFileUpload(e, 'aadhaar')}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  {aadhaarFile ? (
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800 px-1">
                      <span className="truncate max-w-[200px]">{aadhaarFile.name}</span>
                      <span className="text-[10px] text-slate-400">{(aadhaarFile.size / 1024).toFixed(0)} KB</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-1 py-1">
                      <Upload className="w-4 h-4 text-slate-400" />
                      <span className="text-xs font-bold text-slate-600">
                        {isUploadingAadhaar ? 'Uploading...' : 'Upload Parent Aadhaar Card (PDF/Image)'}
                      </span>
                      <span className="text-[10px] text-slate-400">Max size: 5 MB</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Document 2: Child Aadhaar Card OR Birth Certificate (Any One Mandatory) */}
              <div className="space-y-2 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Baby className="w-3.5 h-3.5 text-indigo-600" />
                    <span>2. Child Aadhaar Card OR Birth Certificate <span className="text-rose-600">*</span></span>
                  </label>
                  {birthCertFile ? (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      ✓ {childIdentityDocType}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                      Any One Mandatory
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-xl border border-slate-200">
                  {(['Birth Certificate', 'Child Aadhaar Card'] as const).map((docOption) => (
                    <button
                      key={docOption}
                      type="button"
                      onClick={() => setChildIdentityDocType(docOption)}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                        childIdentityDocType === docOption
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {docOption}
                    </button>
                  ))}
                </div>

                <div className="relative border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-xl p-3 text-center transition cursor-pointer bg-white">
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleFileUpload(e, 'birth_cert')}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  {birthCertFile ? (
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800 px-1">
                      <span className="truncate max-w-[200px]">{birthCertFile.name}</span>
                      <span className="text-[10px] text-slate-400">{(birthCertFile.size / 1024).toFixed(0)} KB</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-1 py-1">
                      <Upload className="w-4 h-4 text-slate-400" />
                      <span className="text-xs font-bold text-slate-600">
                        {isUploadingBirthCert ? 'Uploading...' : `Upload ${childIdentityDocType} (PDF/Image)`}
                      </span>
                      <span className="text-[10px] text-slate-400">Max size: 5 MB</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Mandatory Service Level Agreement (SLA) Compliance */}
              <SlaComplianceCheckbox
                id="unified-parent-sla-checkbox"
                roleOrType="parent"
                checked={slaAccepted}
                onChange={(checked) => {
                  setSlaAccepted(checked);
                  if (checked) {
                    setSlaError('');
                    if (errorMessage.includes('Service Level Agreement')) setErrorMessage('');
                  }
                }}
                error={slaError}
                compact
              />

              {/* Dual Action: Submit with Documents VS Skip */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={loading || !birthCertFile}
                  onClick={() => handleFinalizeRegistration(false)}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm rounded-2xl transition shadow-md active:scale-95 cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{loading ? 'Submitting...' : 'Submit Documents for Admin Verification'}</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleFinalizeRegistration(true)}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-2xl transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                  <span>Skip Document Upload for Now (Child Profiles Locked)</span>
                </button>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}

