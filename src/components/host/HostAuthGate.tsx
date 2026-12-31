import React, { useState, useEffect } from 'react';
import {
  Calendar,
  ShieldCheck,
  Smartphone,
  Mail,
  Lock,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Building,
  User,
  Upload,
  Clock,
  ExternalLink,
  LogOut,
  FileCheck,
  Sparkles,
  Award,
  Scale,
  Percent,
  Download
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db, triggerGoogleSignIn } from '../../utils/firebase.ts';
import { ChildProfile, VerificationStatus } from '../../types.ts';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import { sendFirebaseEmailOtp, verifyFirebaseEmailOtp } from '../../utils/firebaseEmailAuth.ts';
import {
  saveRealPartnerToFirestore,
  saveRealUserProfileToFirestore
} from '../../utils/firebaseMarketplaceSync.ts';
import {
  isAdminUser,
  isApprovedEventHost,
  isPendingEventHost,
  isRejectedEventHost
} from '../../utils/authRoleHelpers.ts';
import HostEventAgreementModal from '../legal/HostEventAgreementModal.tsx';
import {
  HOST_AGREEMENT_VERSION,
  HOST_PLATFORM_FEE_PERCENT,
  type HostAgreementData
} from '../../data/hostAgreement.ts';
import {
  buildHostAgreementData,
  downloadHostAgreementPdf,
  generateAndEmailHostAgreement
} from '../../utils/hostAgreementPdf.ts';
import { VendorEntityKycSection } from '../vendor/VendorEntityKycSection.tsx';
import {
  validateEntityKycCompletion,
  type UploadedKycDoc,
  type VendorBusinessEntityType
} from '../../utils/vendorKycRequirements.ts';

interface HostAuthGateProps {
  currentUserProfile: ChildProfile | null;
  onAuthenticated: (profile: ChildProfile) => void;
  onProfileUpdated?: (profile: ChildProfile) => void;
  onNavigateHome?: () => void;
  onSignOut?: () => void;
}

const HOST_CATEGORIES = [
  'Kids Workshops & Art / Craft',
  'Sports, Football & Swimming Coaching',
  'Music, Dance & Performing Arts Classes',
  'STEM, Coding & Robotics Academy',
  'Weekend Kids Events & Summer Camps',
  'Chess, Skating & Martial Arts',
  'Storytelling, Drama & Book Clubs',
  'Parent-Child Meetups & Play Events'
];

export const HostAuthGate: React.FC<HostAuthGateProps> = ({
  currentUserProfile,
  onAuthenticated,
  onProfileUpdated,
  onNavigateHome,
  onSignOut
}) => {
  const isLoggedInParentUpgrading =
    !!currentUserProfile &&
    !isAdminUser(currentUserProfile) &&
    !isApprovedEventHost(currentUserProfile) &&
    !isPendingEventHost(currentUserProfile);

  const isPending = isPendingEventHost(currentUserProfile);
  const isRejected = isRejectedEventHost(currentUserProfile);

  const [authTab, setAuthTab] = useState<'login' | 'signup'>(
    isLoggedInParentUpgrading || isRejected ? 'signup' : 'login'
  );
  const [loginMethod, setLoginMethod] = useState<'phone' | 'email'>('phone');
  const [loginMode, setLoginMode] = useState<'otp' | 'password'>('otp');
  const [signupOtpChannel, setSignupOtpChannel] = useState<'sms' | 'email'>('sms');

  // Login fields
  const [phone, setPhone] = useState(
    (currentUserProfile?.phoneNumber || currentUserProfile?.phone || '').replace(/\D/g, '').slice(-10)
  );
  const [email, setEmail] = useState(currentUserProfile?.email || '');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [activeOtpChannel, setActiveOtpChannel] = useState<'sms' | 'email'>('sms');
  const [confirmationResult, setConfirmationResult] = useState<any>(null);
  const [countdown, setCountdown] = useState(0);

  // Host Sign-Up / Upgrade Application fields
  const [representativeName, setRepresentativeName] = useState(currentUserProfile?.parentName || '');
  const [organizationName, setOrganizationName] = useState(currentUserProfile?.companyName || '');
  const [hostingEntityType, setHostingEntityType] = useState<'Individual' | 'Company'>(
    currentUserProfile?.hostingEntityType === 'Company' ? 'Company' : 'Individual'
  );
  const [hostBusinessType, setHostBusinessType] = useState<VendorBusinessEntityType>(
    ((currentUserProfile as any)?.businessType as VendorBusinessEntityType) ||
      (currentUserProfile?.hostingEntityType === 'Company' ? 'Private Limited' : 'Individual')
  );
  const [hostStatutoryDetails, setHostStatutoryDetails] = useState<Record<string, string>>(
    ((currentUserProfile as any)?.entityRegistrationDetails as Record<string, string>) || {}
  );
  const [hostKycDocs, setHostKycDocs] = useState<Record<string, UploadedKycDoc>>(
    ((currentUserProfile as any)?.kycDocuments as Record<string, UploadedKycDoc>) || {}
  );
  const [hostCategory, setHostCategory] = useState(
    currentUserProfile?.hostCategory || currentUserProfile?.interests?.[0] || ''
  );
  const [streetAddress, setStreetAddress] = useState(currentUserProfile?.location?.address || '');
  const [city, setCity] = useState((currentUserProfile?.location as any)?.city || 'Bengaluru');
  const [stateName, setStateName] = useState((currentUserProfile?.location as any)?.state || 'Karnataka');
  const [pincode, setPincode] = useState((currentUserProfile?.location as any)?.pincode || '');
  const [experienceYears, setExperienceYears] = useState(
    currentUserProfile?.experienceYears ? String(currentUserProfile.experienceYears) : ''
  );
  const [hostBio, setHostBio] = useState(currentUserProfile?.bio || '');
  const [regOrTaxId, setRegOrTaxId] = useState(currentUserProfile?.companyRegNumber || '');
  const [idDocName, setIdDocName] = useState(currentUserProfile?.idDocumentName || '');
  const [idDocUrl, setIdDocUrl] = useState(currentUserProfile?.idDocUrl || '');
  const [slaAccepted, setSlaAccepted] = useState(false);
  const [showHostAgreementModal, setShowHostAgreementModal] = useState(false);
  const [acceptedHostAgreement, setAcceptedHostAgreement] = useState<HostAgreementData | null>(null);
  const [agreementEmailStatus, setAgreementEmailStatus] = useState<string | null>(null);

  // UI state
  const [loading, setLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [showReapplyForm, setShowReapplyForm] = useState(false);

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const cleanEmail = email.trim().toLowerCase();

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const lookupExistingUser = async (opts: {
    phoneDigits?: string;
    emailAddr?: string;
    userId?: string;
  }): Promise<ChildProfile | null> => {
    const targetPhone = (opts.phoneDigits || '').replace(/\D/g, '').slice(-10);
    const targetEmail = (opts.emailAddr || '').trim().toLowerCase();
    let found: any = null;

    // 1. Direct Firestore lookup by ID, Email, or Phone
    try {
      if (opts.userId) {
        const snap = await getDoc(doc(db, 'users', opts.userId));
        if (snap.exists()) {
          found = { ...snap.data(), id: snap.id };
        }
      }
      if (!found && targetEmail) {
        const q = query(collection(db, 'users'), where('email', '==', targetEmail), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          found = { ...snap.docs[0].data(), id: snap.docs[0].id };
        }
      }
      if (!found && targetPhone.length === 10) {
        for (const candidate of [targetPhone, `+91${targetPhone}`]) {
          const q = query(collection(db, 'users'), where('phoneNumber', '==', candidate), limit(1));
          const snap = await getDocs(q);
          if (!snap.empty) {
            found = { ...snap.docs[0].data(), id: snap.docs[0].id };
            break;
          }
        }
      }
    } catch (err) {
      console.debug('[HostAuthGate] Firestore lookup note:', err);
    }

    // 2. Backend host-status lookup (ensures admin approval synced via server is always authoritative)
    try {
      const qs = new URLSearchParams();
      if (found?.id || opts.userId) qs.set('id', found?.id || opts.userId || '');
      if (targetEmail) qs.set('email', targetEmail);
      if (targetPhone.length === 10) qs.set('phone', targetPhone);
      if (qs.toString()) {
        const resp = await fetch(`/api/host/status?${qs.toString()}`);
        if (resp.ok) {
          const data = await resp.json();
          if (data?.found && data?.profile) {
            found = found ? { ...found, ...data.profile } : data.profile;
          }
        }
      }
    } catch (err) {
      console.debug('[HostAuthGate] Host status API lookup note:', err);
    }

    // 3. Fallback local directory cache
    if (!found) {
      try {
        const raw = localStorage.getItem('vernunt_users_directory');
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            found = list.find((u: any) => {
              if (targetEmail && (u.email || '').toLowerCase() === targetEmail) return true;
              if (targetPhone.length === 10) {
                const p = (u.phoneNumber || u.phone || '').replace(/\D/g, '').slice(-10);
                if (p === targetPhone) return true;
              }
              return false;
            });
          }
        }
      } catch {
        // ignore localStorage read errors
      }
    }

    return found as ChildProfile | null;
  };

  const handleRefreshApprovalStatus = async () => {
    if (!currentUserProfile) return;
    setCheckingStatus(true);
    setErrorMessage('');
    setInfoMessage('');
    try {
      const latest = await lookupExistingUser({
        userId: currentUserProfile.id,
        emailAddr: currentUserProfile.email,
        phoneDigits: currentUserProfile.phoneNumber || currentUserProfile.phone
      });
      if (latest) {
        const merged = { ...currentUserProfile, ...latest };
        if (isApprovedEventHost(merged)) {
          confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
          onAuthenticated(merged);
        } else {
          onProfileUpdated?.(merged);
          setInfoMessage(
            isRejectedEventHost(merged)
              ? 'Your application status was updated by Admin. Please review the notes below.'
              : 'Your Event Host application is still under Admin review. We will notify you once approved.'
          );
        }
      } else {
        setInfoMessage('Still pending Admin review. Please check back shortly.');
      }
    } catch {
      setErrorMessage('Could not refresh approval status right now. Please try again.');
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setErrorMessage('Document must be under 3 MB (PDF, JPG, or PNG).');
      return;
    }
    setIdDocName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setIdDocUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Validate Host Sign-Up fields before sending OTP or submitting Parent upgrade
  const validateHostApplicationFields = (requireContact: boolean): string | null => {
    if (!representativeName.trim()) return 'Please enter the Representative / Host full name.';
    if (!organizationName.trim()) return 'Please enter your Studio, Academy, or Event Host name.';
    if (!hostCategory) return 'Please select your primary Events / Activities / Classes category.';
    if (!streetAddress.trim() || !city.trim() || !stateName.trim()) {
      return 'Please enter your operating venue address, city, and state.';
    }
    if (pincode.replace(/\D/g, '').length !== 6) {
      return 'Please enter a valid 6-digit PIN code.';
    }
    if (!hostBio.trim() || hostBio.trim().length < 15) {
      return 'Please describe your kids events, classes, or activities (at least 15 characters).';
    }
    const entityKycCheck = validateEntityKycCompletion(
      hostBusinessType,
      hostStatutoryDetails,
      hostKycDocs
    );
    if (!entityKycCheck.valid) {
      const issues: string[] = [];
      if (entityKycCheck.missingFields.length > 0) {
        issues.push(`Complete required ${hostBusinessType} fields: ${entityKycCheck.missingFields.join(', ')}`);
      }
      if (entityKycCheck.missingDocuments.length > 0) {
        issues.push(`Upload mandatory ${hostBusinessType} documents: ${entityKycCheck.missingDocuments.join(', ')}`);
      }
      return issues.join(' • ');
    }
    if (requireContact) {
      if (signupOtpChannel === 'sms' && cleanPhone.length !== 10) {
        return 'Please enter a valid 10-digit mobile number for OTP verification.';
      }
      if (signupOtpChannel === 'email' && (!cleanEmail || !cleanEmail.includes('@'))) {
        return 'Please enter a valid email address for OTP verification.';
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return 'Please provide an email address so Vernunt Admin can notify you upon approval.';
      }
    }
    if (!slaAccepted) {
      return `Please view and accept the Events, Activities & Classes Host Master Agreement (including the flat ${HOST_PLATFORM_FEE_PERCENT}% + applicable taxes fee) to continue.`;
    }
    return null;
  };

  // Persist pending Event Host application (for both new Event Host Sign-Up and existing Parent Upgrade)
  const submitPendingHostApplication = async (opts: {
    existingParentProfile?: ChildProfile | null;
    verifiedPhone?: boolean;
    verifiedEmail?: boolean;
  }) => {
    const now = new Date().toISOString();
    const firebaseUid = auth.currentUser?.uid;
    const base = opts.existingParentProfile || null;
    const realId =
      base?.id ||
      firebaseUid ||
      `usr_host_${cleanPhone || cleanEmail.replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;

    const fullPhone = cleanPhone.length === 10 ? `+91${cleanPhone}` : base?.phoneNumber || '';
    const resolvedEmail = cleanEmail || base?.email || '';
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    const fullAddress = [streetAddress.trim(), city.trim(), stateName.trim(), cleanPin]
      .filter(Boolean)
      .join(', ');

    // Preserve 'Parent' userRole if an existing Parent is upgrading (Admin approves hostApprovalStatus)
    // For brand-new signups on /host, userRole is 'Event Organizer' with hostApprovalStatus: 'pending'
    const preservedRole = base?.userRole === 'Parent' ? 'Parent' : 'Event Organizer';

    const derivedRegOrTax =
      hostStatutoryDetails.gstin ||
      hostStatutoryDetails.cin ||
      hostStatutoryDetails.llpin ||
      hostStatutoryDetails.businessRegNumber ||
      hostStatutoryDetails.individualPan ||
      hostStatutoryDetails.proprietorPan ||
      hostStatutoryDetails.firmPan ||
      hostStatutoryDetails.llpPan ||
      hostStatutoryDetails.companyPan ||
      regOrTaxId.trim() ||
      undefined;
    const firstUploadedDoc = Object.values(hostKycDocs).find((d) => Boolean(d?.fileName));
    const effectiveHostingEntityType: 'Individual' | 'Company' =
      hostBusinessType === 'Individual' ? 'Individual' : 'Company';

    const signedAgreement =
      acceptedHostAgreement && acceptedHostAgreement.email === resolvedEmail.toLowerCase()
        ? acceptedHostAgreement
        : buildHostAgreementData({
            hostName: representativeName.trim(),
            organizationName: organizationName.trim(),
            entityType: hostBusinessType,
            category: hostCategory,
            email: resolvedEmail,
            phone: fullPhone,
            address: fullAddress,
            taxOrRegNumber: derivedRegOrTax,
            acceptedAt: now,
          });
    setAcceptedHostAgreement(signedAgreement);

    const hostApplicationProfile: ChildProfile = {
      ...(base || ({} as any)),
      id: realId,
      parentName: representativeName.trim(),
      childName: base?.childName || organizationName.trim(),
      childAge: base?.childAge ?? 0,
      childGender: base?.childGender || 'Other',
      gradeLevel: base?.gradeLevel || 'All Ages',
      playStyle: base?.playStyle || hostCategory,
      bio: hostBio.trim(),
      interests: Array.from(new Set([...(base?.interests || []), hostCategory])),
      photoUrl: base?.photoUrl || '',
      userRole: preservedRole as any,
      phoneNumber: fullPhone || undefined,
      phone: fullPhone || undefined,
      phoneVerified: opts.verifiedPhone ?? base?.phoneVerified ?? false,
      email: resolvedEmail || undefined,
      location: {
        lat: base?.location?.lat || 12.9716,
        lng: base?.location?.lng || 77.5946,
        address: fullAddress,
        city: city.trim(),
        state: stateName.trim(),
        pincode: cleanPin
      } as any,
      locationSharing: base?.locationSharing || ('PRECISE' as any),
      verificationStatus:
        base?.verificationStatus === VerificationStatus.VERIFIED
          ? VerificationStatus.VERIFIED
          : VerificationStatus.PENDING,
      kycStatus: base?.kycStatus === 'verified' ? 'verified' : 'pending',
      kycSubmitted: true,
      kycSubmittedAt: base?.kycSubmittedAt || now,
      companyName: organizationName.trim(),
      companyRegNumber: derivedRegOrTax,
      hostingEntityType: effectiveHostingEntityType,
      businessType: hostBusinessType,
      entityRegistrationDetails: hostStatutoryDetails,
      kycDocuments: hostKycDocs,
      hostCategory,
      hostingSpecialties: [hostCategory],
      experienceYears: experienceYears ? Number(experienceYears) : undefined,
      idDocumentName: idDocName || firstUploadedDoc?.fileName || base?.idDocumentName || undefined,
      idDocUrl: idDocUrl || firstUploadedDoc?.fileUrl || firstUploadedDoc?.dataUrl || base?.idDocUrl || undefined,
      // Strict Admin Approval required before hosting privileges activate
      hostApprovalStatus: 'pending',
      isApprovedEventHost: false,
      hostApplicationSubmittedAt: now,
      hostRejectionReason: undefined,
      // Executed Events, Activities & Classes Host Master Agreement metadata
      slaAccepted: true,
      slaAcceptedAt: signedAgreement.acceptedAt,
      slaType: 'Events, Activities & Classes Host Master Agreement',
      slaVersion: HOST_AGREEMENT_VERSION,
      hostAgreementAccepted: true,
      hostAgreementId: signedAgreement.agreementId,
      hostAgreementHash: signedAgreement.acceptanceHash,
      hostAgreementAcceptedAt: signedAgreement.acceptedAt,
      hostAgreementVersion: HOST_AGREEMENT_VERSION,
      hostFeePercent: HOST_PLATFORM_FEE_PERCENT,
      createdAt: base?.createdAt || now
    } as ChildProfile;

    // 1. Save to Firestore users/{id}
    await saveRealUserProfileToFirestore(realId, hostApplicationProfile).catch((err) => {
      console.warn('[HostAuthGate] Firestore user profile sync note:', err);
    });

    // 2. Save partner application record in Firestore partners/{id}
    await saveRealPartnerToFirestore({
      id: `partner_host_${realId}`,
      ownerUid: firebaseUid || realId,
      portalType: 'host',
      role: 'Event Organizer',
      representativeName: representativeName.trim(),
      organizationName: organizationName.trim(),
      businessType: hostBusinessType,
      hostingEntityType: effectiveHostingEntityType,
      entityRegistrationDetails: hostStatutoryDetails,
      kycDocuments: hostKycDocs,
      category: hostCategory,
      email: resolvedEmail,
      phone: fullPhone,
      address: {
        street: streetAddress.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: cleanPin,
        country: 'India'
      },
      taxOrRegNumber: derivedRegOrTax,
      idDocumentName: idDocName || firstUploadedDoc?.fileName || undefined,
      idDocUrl: idDocUrl || firstUploadedDoc?.fileUrl || firstUploadedDoc?.dataUrl || undefined,
      slaAccepted: true,
      slaAcceptedAt: signedAgreement.acceptedAt,
      slaType: 'Events, Activities & Classes Host Master Agreement',
      slaVersion: HOST_AGREEMENT_VERSION,
      status: 'pending'
    }).catch((err) => {
      console.warn('[HostAuthGate] Firestore partner sync note:', err);
    });

    // 3. Persist to backend server & trigger Admin review alert
    try {
      await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hostApplicationProfile)
      });
    } catch {
      // non-blocking
    }

    try {
      await fetch('/api/admin/kyc-submitted-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: {
            ...hostApplicationProfile,
            userRole: 'Event Organizer',
            parentName: `${representativeName.trim()} (${organizationName.trim()} — Event Host Application)`
          }
        })
      });
    } catch {
      // non-blocking
    }

    // 4. Generate and email PDF copy of the signed Host Master Agreement to Host's sign-up email
    if (resolvedEmail && resolvedEmail.includes('@')) {
      setAgreementEmailStatus(`Emailing signed Host Agreement PDF to ${resolvedEmail}...`);
      generateAndEmailHostAgreement(signedAgreement)
        .then((res) => {
          if (res.success) {
            setAgreementEmailStatus(`Signed agreement PDF copy emailed to ${resolvedEmail}.`);
          } else {
            setAgreementEmailStatus(`Application saved. Download your PDF copy below (${res.error || 'email delivery delayed'}).`);
          }
        })
        .catch(() => {
          setAgreementEmailStatus('Application saved. You can download your signed agreement PDF below.');
        });
    }

    // 5. Cache locally
    try {
      localStorage.setItem('vernunt_auth_host_session', JSON.stringify(hostApplicationProfile));
      localStorage.setItem('vernunt_cached_profile_' + hostApplicationProfile.id, JSON.stringify(hostApplicationProfile));
    } catch {
      // ignore storage errors
    }

    setShowReapplyForm(false);
    setInfoMessage('Your Event Host application has been submitted for Admin approval.');
    onProfileUpdated?.(hostApplicationProfile);
  };

  // Send OTP for Login OR Host Sign-Up
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setInfoMessage('');

    const isSignup = authTab === 'signup';
    if (isSignup) {
      const validationErr = validateHostApplicationFields(true);
      if (validationErr) {
        setErrorMessage(validationErr);
        return;
      }
    } else {
      if (loginMethod === 'phone' && cleanPhone.length !== 10) {
        setErrorMessage('Please enter a valid 10-digit mobile number.');
        return;
      }
      if (loginMethod === 'email' && (!cleanEmail || !cleanEmail.includes('@'))) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }
    }

    setLoading(true);
    try {
      const channel: 'sms' | 'email' = isSignup
        ? signupOtpChannel
        : loginMethod === 'email'
        ? 'email'
        : 'sms';

      if (channel === 'email') {
        const res = await sendFirebaseEmailOtp(
          cleanEmail,
          representativeName.trim() || organizationName.trim() || 'Event Host',
          'Event Organizer'
        );
        if (!res.success) {
          throw new Error(res.message || 'Unable to send verification code to your email.');
        }
        setConfirmationResult(null);
        setActiveOtpChannel('email');
        setOtpCode('');
        setOtpSent(true);
        setCountdown(60);
        setInfoMessage(`6-digit verification code sent to ${cleanEmail}.`);
      } else {
        const smsRes = await sendFirebaseOtp(
          cleanPhone,
          'Event Organizer',
          'host-auth-recaptcha-container',
          cleanEmail || undefined,
          representativeName.trim() || organizationName.trim() || 'Event Host'
        );
        setConfirmationResult(smsRes.confirmationResult || null);
        setActiveOtpChannel('sms');
        setOtpCode('');
        setOtpSent(true);
        setCountdown(60);
        setInfoMessage(smsRes.message || `6-digit OTP sent to +91 ${cleanPhone}.`);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to send OTP right now. You may also try Email OTP.');
    } finally {
      setLoading(false);
    }
  };

  // Verify OTP for Login OR Host Sign-Up
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    if (otpCode.trim().length !== 6) {
      setErrorMessage('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      if (activeOtpChannel === 'email') {
        const verifyRes = await verifyFirebaseEmailOtp(cleanEmail, otpCode.trim());
        if (!verifyRes.success && !verifyRes.verified) {
          throw new Error(verifyRes.message || 'Incorrect verification code. Please check your email.');
        }
      } else {
        await verifyFirebaseOtp(
          cleanPhone,
          otpCode.trim(),
          confirmationResult,
          'Event Organizer',
          representativeName.trim() || organizationName.trim() || 'Event Host'
        );
      }

      const existing = await lookupExistingUser({
        phoneDigits: cleanPhone,
        emailAddr: cleanEmail,
        userId: auth.currentUser?.uid
      });

      if (authTab === 'signup') {
        // If Admin already signed up, let them straight into dashboard
        if (existing && isAdminUser(existing)) {
          onAuthenticated(existing);
          return;
        }
        await submitPendingHostApplication({
          existingParentProfile: existing,
          verifiedPhone: activeOtpChannel === 'sms',
          verifiedEmail: activeOtpChannel === 'email'
        });
        setOtpSent(false);
        return;
      }

      // Login mode:
      if (!existing) {
        setOtpSent(false);
        setAuthTab('signup');
        setErrorMessage(
          'No Event Host account found for this contact. Complete the Event Host Sign-Up form below (Admin approval required).'
        );
        return;
      }

      if (isApprovedEventHost(existing)) {
        confetti({ particleCount: 65, spread: 70, origin: { y: 0.6 } });
        onAuthenticated(existing);
        return;
      }

      // Existing Parent or Pending/Rejected Host logging into /host
      setOtpSent(false);
      onProfileUpdated?.(existing);
      if (isPendingEventHost(existing)) {
        setInfoMessage('Your Event Host application is currently awaiting Admin approval.');
      } else if (isRejectedEventHost(existing)) {
        setErrorMessage(
          existing.hostRejectionReason || 'Your previous Event Host application needs updates before approval.'
        );
      } else {
        setAuthTab('signup');
        setRepresentativeName(existing.parentName || '');
        setEmail(existing.email || cleanEmail);
        setPhone((existing.phoneNumber || existing.phone || cleanPhone).replace(/\D/g, '').slice(-10));
        setInfoMessage(
          'Parent account recognized. Submit your Event Host application below — Admin approval is required before hosting events.'
        );
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'OTP verification failed. Please double-check the 6-digit code.');
    } finally {
      setLoading(false);
    }
  };

  // Password Login (supports Approved Event Hosts & Admins from anywhere)
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    if (loginMethod === 'phone' && cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (loginMethod === 'email' && (!cleanEmail || !cleanEmail.includes('@'))) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage('Please enter your password (at least 6 characters).');
      return;
    }

    setLoading(true);
    try {
      const existing = await lookupExistingUser({
        phoneDigits: loginMethod === 'phone' ? cleanPhone : undefined,
        emailAddr: loginMethod === 'email' ? cleanEmail : undefined
      });

      if (!existing) {
        setErrorMessage('Account not found. Please register using the Event Host Sign-Up tab.');
        return;
      }

      const verifyResp = await fetch('/api/users/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: existing.id,
          email: existing.email || (loginMethod === 'email' ? cleanEmail : undefined),
          phoneNumber: existing.phoneNumber || (loginMethod === 'phone' ? cleanPhone : undefined),
          password
        })
      });
      const verifyData = await verifyResp.json().catch(() => null);
      if (!verifyResp.ok || !verifyData?.verified) {
        setErrorMessage(verifyData?.error || 'Incorrect password. Please try again or use Instant OTP.');
        return;
      }

      if (isApprovedEventHost(existing)) {
        onAuthenticated(existing);
      } else {
        onProfileUpdated?.(existing);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to log in with password right now.');
    } finally {
      setLoading(false);
    }
  };

  // Google Sign-In on /host (supports Admin login from anywhere + Approved Event Hosts + Parent upgrade)
  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const user = await triggerGoogleSignIn();
      if (!user) return;
      const gEmail = (user.email || '').trim().toLowerCase();

      const existing = await lookupExistingUser({
        emailAddr: gEmail,
        userId: user.uid
      });

      if (existing && isApprovedEventHost(existing)) {
        onAuthenticated(existing);
        return;
      }

      // Admin Google account even if not yet cached in users directory
      if (isAdminUser({ email: gEmail })) {
        const adminProfile: ChildProfile = existing || ({
          id: user.uid,
          parentName: user.displayName || 'Vernunt Admin',
          childName: 'Admin',
          childAge: 0,
          childGender: 'Other',
          gradeLevel: 'Admin',
          playStyle: 'Admin',
          bio: 'Vernunt Administrator',
          location: { lat: 12.9716, lng: 77.5946, address: 'Bengaluru, Karnataka' },
          locationSharing: 'HIDDEN' as any,
          verificationStatus: VerificationStatus.VERIFIED,
          interests: [],
          photoUrl: user.photoURL || '',
          email: gEmail,
          userRole: 'Admin',
          hostApprovalStatus: 'approved',
          isApprovedEventHost: true
        } as ChildProfile);
        onAuthenticated(adminProfile);
        return;
      }

      if (existing) {
        onProfileUpdated?.(existing);
        if (!isPendingEventHost(existing)) {
          setAuthTab('signup');
          setRepresentativeName(existing.parentName || user.displayName || '');
          setEmail(existing.email || gEmail);
          setInfoMessage(
            'Signed in with your Parent account. Complete the Event Host application below — Admin approval is required.'
          );
        }
      } else {
        setAuthTab('signup');
        setRepresentativeName(user.displayName || '');
        setEmail(gEmail);
        setSignupOtpChannel('email');
        setInfoMessage('No Event Host account found for this Google email. Complete the Host Sign-Up below.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Google Sign-In was not completed.');
    } finally {
      setLoading(false);
    }
  };

  // Direct Parent -> Event Host Application submission (already signed in as Parent)
  const handleParentUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const validationErr = validateHostApplicationFields(false);
    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }
    setLoading(true);
    try {
      await submitPendingHostApplication({
        existingParentProfile: currentUserProfile,
        verifiedPhone: currentUserProfile?.phoneVerified,
        verifiedEmail: Boolean(currentUserProfile?.email)
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to submit your Event Host application right now.');
    } finally {
      setLoading(false);
    }
  };

  // VIEW A: Pending Admin Approval Screen
  if (currentUserProfile && isPending) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
        <div className="w-full max-w-xl bg-white rounded-3xl border border-amber-200 shadow-xl overflow-hidden">
          <div className="bg-gradient-to-br from-amber-950 via-slate-900 to-orange-950 text-white p-6 sm:p-8">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                app.vernunt.com/host
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-500 text-slate-950">
                Pending Admin Approval
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
              <Clock className="w-6 h-6 text-amber-400 shrink-0" />
              <span>Event Host Application Under Review</span>
            </h1>
            <p className="text-xs sm:text-sm text-amber-100/80 mt-2 leading-relaxed">
              Thank you, {currentUserProfile.parentName}. Every Event, Activity, and Class Host on Vernunt is verified by our Admin team to protect families and children before publishing opens.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-600">Organization / Studio</span>
                <span className="font-black text-slate-900">
                  {currentUserProfile.companyName || organizationName || 'Submitted'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-600">Category</span>
                <span className="font-bold text-slate-900">
                  {currentUserProfile.hostCategory || currentUserProfile.interests?.[0] || 'Events & Activities'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-600">Account Type</span>
                <span className="font-bold text-slate-900">
                  {currentUserProfile.userRole === 'Parent'
                    ? 'Parent upgrading to Event Host'
                    : 'Dedicated Event Host'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-600">Approval Status</span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-200/80 text-amber-950 font-black text-[10px] uppercase">
                  <Clock className="w-3 h-3" /> Awaiting Admin Approval
                </span>
              </div>
            </div>

            {agreementEmailStatus && (
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900 font-semibold flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>{agreementEmailStatus}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const agr =
                      acceptedHostAgreement ||
                      buildHostAgreementData({
                        hostName: currentUserProfile.parentName || 'Host Signatory',
                        organizationName: currentUserProfile.companyName || organizationName || 'Event Host',
                        entityType: (currentUserProfile as any).businessType || hostBusinessType || currentUserProfile.hostingEntityType || hostingEntityType,
                        category: currentUserProfile.hostCategory || hostCategory,
                        email: currentUserProfile.email || cleanEmail || '',
                        phone: currentUserProfile.phoneNumber || '',
                        address: currentUserProfile.location?.address || '',
                        taxOrRegNumber: currentUserProfile.companyRegNumber || '',
                        acceptedAt: (currentUserProfile as any).hostAgreementAcceptedAt || currentUserProfile.hostApplicationSubmittedAt,
                        agreementId: (currentUserProfile as any).hostAgreementId,
                        acceptanceHash: (currentUserProfile as any).hostAgreementHash,
                      });
                    downloadHostAgreementPdf(agr);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-indigo-300 text-indigo-800 rounded-lg text-[11px] font-bold hover:bg-indigo-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF Copy</span>
                </button>
              </div>
            )}
            {infoMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleRefreshApprovalStatus}
                disabled={checkingStatus}
                className="flex-1 py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                <span>{checkingStatus ? 'Checking Status...' : 'Check Admin Approval Status'}</span>
              </button>
              {onNavigateHome && (
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Back to Parent App</span>
                </button>
              )}
            </div>

            {onSignOut && (
              <div className="pt-2 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-xs font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out / Switch Host Account</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // VIEW B: Rejected Application Banner (with Re-apply button)
  if (currentUserProfile && isRejected && !showReapplyForm) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
        <div className="w-full max-w-xl bg-white rounded-3xl border border-rose-200 shadow-xl overflow-hidden">
          <div className="bg-gradient-to-br from-rose-950 via-slate-900 to-slate-950 text-white p-6 sm:p-8">
            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30">
              app.vernunt.com/host
            </span>
            <h1 className="text-2xl font-black tracking-tight mt-3">
              Event Host Application Needs Updates
            </h1>
            <p className="text-xs sm:text-sm text-rose-100/80 mt-2">
              {currentUserProfile.hostRejectionReason ||
                'Our Admin team could not approve your previous Event Host submission. Please update your details and re-submit.'}
            </p>
          </div>
          <div className="p-6 sm:p-8 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => {
                setShowReapplyForm(true);
                setAuthTab('signup');
              }}
              className="flex-1 py-3 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl transition cursor-pointer"
            >
              Update &amp; Re-submit Application
            </button>
            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Return to Parent App
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // VIEW C: Dedicated Event Host Login & Sign-Up Portal (or Parent -> Event Host Application)
  return (
    <div className="min-h-screen bg-slate-50 py-8 sm:py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Top Portal Identity Header */}
        <div className="bg-gradient-to-br from-amber-950 via-slate-900 to-orange-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-amber-900/40 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500 text-slate-950">
                Events • Activities • Classes Host Portal
              </span>
              <span className="text-[11px] font-mono text-amber-200/90">
                app.vernunt.com/host
              </span>
            </div>
            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="text-xs font-bold text-amber-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Parent App</span>
              </button>
            )}
          </div>

          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Calendar className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                {isLoggedInParentUpgrading
                  ? 'Apply to Become an Event Host'
                  : 'Vernunt Event, Activity & Class Host Access'}
              </h1>
              <p className="text-xs sm:text-sm text-amber-100/80 mt-1 leading-relaxed">
                {isLoggedInParentUpgrading
                  ? `Signed in as ${currentUserProfile?.parentName} (Parent). Parents can host kids events, classes, or activities only after Vernunt Admin approval.`
                  : 'Dedicated login and sign-up for verified Event Organizers, Sports Coaches, Activity Studios & Class Academies. Hosts log in here to enter their Host Dashboard directly.'}
              </p>
            </div>
          </div>
        </div>

        {/* Main Auth Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5">
          {/* Mode Switcher (Hidden when an existing Parent is directly filling the Host upgrade form) */}
          {!isLoggedInParentUpgrading && !otpSent && (
            <div className="flex p-1 bg-slate-100 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setErrorMessage('');
                  setInfoMessage('');
                }}
                className={`flex-1 py-2.5 text-xs sm:text-sm font-black rounded-xl transition cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Event Host Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setErrorMessage('');
                  setInfoMessage('');
                }}
                className={`flex-1 py-2.5 text-xs sm:text-sm font-black rounded-xl transition cursor-pointer ${
                  authTab === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Event / Class Host Sign-Up
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 font-semibold flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{infoMessage}</span>
            </div>
          )}

          {/* OTP Verification Step */}
          {otpSent ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 font-medium">
                Enter the 6-digit verification code sent to{' '}
                <strong>{activeOtpChannel === 'email' ? cleanEmail : `+91 ${cleanPhone}`}</strong>.
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-700">
                    6-Digit OTP Code
                  </label>
                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={() => handleSendOtp()}
                    className="text-xs font-bold text-amber-700 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {countdown > 0 ? `Resend in ${countdown}s` : 'Resend OTP'}
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  className="w-full py-3.5 px-4 bg-slate-50 border border-slate-300 rounded-2xl text-center font-mono text-xl tracking-[0.5em] text-slate-900 focus:outline-none focus:border-amber-600"
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                  }}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="flex-1 py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-50 text-white font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {authTab === 'signup'
                          ? 'Verify & Submit for Admin Approval'
                          : 'Verify & Enter Host Dashboard'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : authTab === 'login' && !isLoggedInParentUpgrading ? (
            /* HOST LOGIN FORM */
            <div className="space-y-4">
              {/* Contact Channel Switcher */}
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('phone');
                    setErrorMessage('');
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    loginMethod === 'phone' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 text-amber-600" />
                  <span>Mobile Number</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('email');
                    setErrorMessage('');
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    loginMethod === 'email' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5 text-amber-600" />
                  <span>Email Address</span>
                </button>
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-slate-500 font-medium">Sign-In Method:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('otp');
                      setErrorMessage('');
                    }}
                    className={`font-bold px-2 py-0.5 rounded-lg cursor-pointer ${
                      loginMode === 'otp' ? 'bg-amber-100 text-amber-900' : 'text-slate-400'
                    }`}
                  >
                    Instant OTP
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('password');
                      setErrorMessage('');
                    }}
                    className={`font-bold px-2 py-0.5 rounded-lg cursor-pointer ${
                      loginMode === 'password' ? 'bg-amber-100 text-amber-900' : 'text-slate-400'
                    }`}
                  >
                    Password
                  </button>
                </div>
              </div>

              <form
                onSubmit={loginMode === 'otp' ? handleSendOtp : handlePasswordLogin}
                className="space-y-3.5"
              >
                {loginMethod === 'phone' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Registered Host Mobile Number
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                        +91
                      </span>
                      <input
                        type="tel"
                        maxLength={10}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit mobile number"
                        className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-amber-600"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Registered Host / Admin Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="host@academy.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-amber-600"
                    />
                  </div>
                )}

                {loginMode === 'password' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                    <div className="relative">
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-amber-600"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
                    </div>
                  </div>
                )}

                {loading && loginMode === 'otp' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5 animate-pulse"
                  >
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">Sending Host Login OTP...</p>
                      <p className="text-[11px] text-amber-800/90">
                        Please wait a few seconds while we verify security and open the OTP field.
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-70 text-white font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{loginMode === 'otp' ? 'Sending OTP...' : 'Please wait...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{loginMode === 'otp' ? 'Send Host Login OTP' : 'Log In to Host Dashboard'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-[11px]">
                  <span className="bg-white px-3 text-slate-400 font-semibold">or continue with</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Sign In with Google (Event Host / Admin)</span>
              </button>

              <p className="text-[11px] text-slate-500 text-center pt-1">
                Event Hosts log in exclusively at <span className="font-mono font-bold">app.vernunt.com/host</span> and are redirected straight to their Host Dashboard.
              </p>
            </div>
          ) : (
            /* HOST SIGN-UP / PARENT-TO-HOST UPGRADE APPLICATION FORM */
            <form
              onSubmit={isLoggedInParentUpgrading ? handleParentUpgradeSubmit : handleSendOtp}
              className="space-y-4"
            >
              <div className="p-3.5 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs text-amber-950 flex items-start gap-2.5">
                <Award className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  {isLoggedInParentUpgrading
                    ? 'Parents can host events, classes, or activities only after Admin approval. Submit your studio or activity details below.'
                    : 'Dedicated sign-up for Kids Events, Activities & Classes Hosts. All new Host accounts require Vernunt Admin approval before publishing live.'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Host / Representative Name <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={representativeName}
                      onChange={(e) => setRepresentativeName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Academy / Studio / Event Brand <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="e.g., Little Makers Art Studio"
                      className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Primary Event / Activity Category <span className="text-rose-600">*</span>
                  </label>
                  <select
                    required
                    value={hostCategory}
                    onChange={(e) => setHostCategory(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                  >
                    <option value="">Select Category</option>
                    {HOST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Entity Type Selector (Individual, Sole Proprietorship, Partnership, LLP, Pvt Ltd, Public Ltd) & Dynamic Required KYC Documents */}
              <div className="pt-2 border-t border-slate-100">
                <VendorEntityKycSection
                  businessType={hostBusinessType}
                  onBusinessTypeChange={(nextType) => {
                    setHostBusinessType(nextType);
                    setHostingEntityType(nextType === 'Individual' ? 'Individual' : 'Company');
                    setErrorMessage('');
                  }}
                  showEntitySelector={true}
                  statutoryValues={hostStatutoryDetails}
                  onStatutoryChange={(nextVals) => {
                    setHostStatutoryDetails(nextVals);
                    setErrorMessage('');
                  }}
                  uploadedDocs={hostKycDocs}
                  onUploadedDocsChange={(nextDocs) => {
                    setHostKycDocs(nextDocs);
                    setErrorMessage('');
                  }}
                  showStatutoryFields={true}
                  showDocuments={true}
                />
              </div>

              {/* Venue / Operating Address */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                  Venue / Operating Location
                </span>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Street / Locality / Studio Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="Building, Road, Locality"
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      City <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      State <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      PIN Code <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="560001"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold focus:bg-white focus:border-amber-600 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Years of Experience (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    placeholder="e.g., 4"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Registration / GST / Udyam ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={regOrTaxId}
                    onChange={(e) => setRegOrTaxId(e.target.value)}
                    placeholder="Optional for individual hosts"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  About Your Events, Classes or Activities <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={hostBio}
                  onChange={(e) => setHostBio(e.target.value)}
                  placeholder="Describe the age groups you host, class/event formats, and child safety measures..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none resize-none"
                />
              </div>

              {/* Optional Additional Certificate Upload */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Additional Academy / Coaching Certificate (Optional, max 3 MB)
                </label>
                <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-xl cursor-pointer text-xs text-slate-600">
                  <span className="flex items-center gap-2 truncate">
                    {idDocName ? (
                      <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{idDocName || 'Upload PDF, JPG, or PNG'}</span>
                  </span>
                  <span className="text-[11px] font-bold text-amber-700 shrink-0">Choose File</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Contact & OTP Verification Channel (Only for non-logged-in new Host Sign-Up) */}
              {!isLoggedInParentUpgrading && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Contact &amp; OTP Verification
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSignupOtpChannel('sms')}
                        className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer ${
                          signupOtpChannel === 'sms' ? 'bg-amber-100 text-amber-900' : 'text-slate-500'
                        }`}
                      >
                        Mobile OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => setSignupOtpChannel('email')}
                        className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer ${
                          signupOtpChannel === 'email' ? 'bg-amber-100 text-amber-900' : 'text-slate-500'
                        }`}
                      >
                        Email OTP
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mobile Number {signupOtpChannel === 'sms' && <span className="text-rose-600">*</span>}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600">
                          +91
                        </span>
                        <input
                          type="tel"
                          maxLength={10}
                          required={signupOtpChannel === 'sms'}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="10-digit mobile"
                          className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:border-amber-600 outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Business / Host Email <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="events@yourstudio.com"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:border-amber-600 outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-2.5">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2 text-[11px] text-amber-950">
                    <Percent className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="leading-snug">
                      <strong>Flat {HOST_PLATFORM_FEE_PERCENT}% + 18% GST (11.8% effective)</strong> for events/activities/courts • <strong>10% on 1st Month&apos;s Fees + 18% GST</strong> for coaching classes. Plus TCS 0.5% / TDS 0.1% where applicable (<strong>5% penalty if no PAN</strong>). Revisable anytime via <strong>Email or SMS</strong> notice. Signed PDF copy is emailed to your sign-up email.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHostAgreementModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-xl text-[11px] font-extrabold cursor-pointer shrink-0 shadow-2xs"
                  >
                    <Scale className="w-3.5 h-3.5 text-amber-600" />
                    <span>View Full Agreement (18 Articles)</span>
                  </button>
                </div>

                <label className="flex items-start gap-2.5 pt-2 border-t border-amber-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slaAccepted}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setSlaAccepted(next);
                      if (!next) setAcceptedHostAgreement(null);
                    }}
                    className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-800 leading-snug">
                    I have viewed and accept the{' '}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        setShowHostAgreementModal(true);
                      }}
                      className="text-amber-800 font-black underline hover:text-amber-950 cursor-pointer"
                    >
                      Events, Activities &amp; Classes Host Master Agreement
                    </button>{' '}
                    (covering all applicable Indian Acts, flat {HOST_PLATFORM_FEE_PERCENT}% + taxes fee, 10% on first month&apos;s fees for coaching classes, revisable anytime via Email/SMS notice, TCS/TDS &amp; 5% no-PAN penalty, and Child Safety Guidelines), and agree to receive a signed PDF copy at my email ID. <span className="text-rose-600 font-bold">*</span>
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-50 text-white font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {isLoggedInParentUpgrading
                        ? 'Submit Event Host Application for Admin Approval'
                        : `Verify ${signupOtpChannel === 'email' ? 'Email' : 'Mobile'} OTP & Register as Host`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {isLoggedInParentUpgrading && onSignOut && (
                <div className="pt-2 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="text-xs font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out and log in with a different Host account</span>
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Invisible reCAPTCHA container for Firebase Phone Auth (kept in layout tree so reCAPTCHA initializes reliably) */}
      <div id="host-auth-recaptcha-container" className="fixed bottom-0 left-0 w-px h-px overflow-hidden pointer-events-none opacity-0" aria-hidden="true" />

      <HostEventAgreementModal
        isOpen={showHostAgreementModal}
        onClose={() => setShowHostAgreementModal(false)}
        isAccepted={slaAccepted}
        hostName={representativeName || currentUserProfile?.parentName || 'Host Signatory'}
        organizationName={organizationName || representativeName || 'Event Host'}
        entityType={hostBusinessType || hostingEntityType}
        category={hostCategory || 'Events, Activities & Classes'}
        email={cleanEmail || currentUserProfile?.email || ''}
        phone={cleanPhone ? `+91${cleanPhone}` : currentUserProfile?.phoneNumber || ''}
        address={[streetAddress, city, stateName, pincode].filter(Boolean).join(', ')}
        taxOrRegNumber={regOrTaxId}
        onAccept={(signed) => {
          setAcceptedHostAgreement(signed);
          setSlaAccepted(true);
          setErrorMessage('');
        }}
      />
    </div>
  );
};
