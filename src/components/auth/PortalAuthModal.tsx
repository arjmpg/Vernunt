import React, { useState, useEffect, useRef } from 'react';
import {
  Phone, Mail, ShieldCheck, ArrowRight, RotateCcw, Check,
  Store, Calendar, Home, Building, User, X,
  Upload, AlertCircle, Landmark, Scale, Percent
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { signInWithPopup, type ConfirmationResult } from 'firebase/auth';
import { ChildProfile } from '../../types.ts';
import { auth, googleProvider } from '../../utils/firebase.ts';
import {
  saveRealPartnerToFirestore,
  saveRealUserProfileToFirestore,
  saveRealVendorToFirestore,
} from '../../utils/firebaseMarketplaceSync.ts';
import { VendorEntityKycSection } from '../vendor/VendorEntityKycSection.tsx';
import {
  validateEntityKycCompletion,
  type UploadedKycDoc,
  type VendorBusinessEntityType,
} from '../../utils/vendorKycRequirements.ts';
import { sendFirebaseOtp, verifyFirebaseOtp } from '../../utils/firebasePhoneAuth.ts';
import { sendFirebaseEmailOtp, verifyFirebaseEmailOtp } from '../../utils/firebaseEmailAuth.ts';
import { MarketplaceApiClient } from '../../services/marketplaceApiClient.ts';
import { LocationCoverageEditor } from '../common/LocationCoverageEditor.tsx';
import {
  DEFAULT_LOCATION_COVERAGE,
  type LocationCoverageRule,
} from '../../utils/locationCoverage.ts';
import SlaComplianceCheckbox from '../legal/SlaComplianceCheckbox.tsx';
import HostEventAgreementModal from '../legal/HostEventAgreementModal.tsx';
import {
  HOST_AGREEMENT_VERSION,
  HOST_PLATFORM_FEE_PERCENT,
  type HostAgreementData
} from '../../data/hostAgreement.ts';
import {
  buildHostAgreementData,
  generateAndEmailHostAgreement
} from '../../utils/hostAgreementPdf.ts';

export type PortalType = 'vendor' | 'host' | 'care';

interface PortalAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  portalType: PortalType;
  onSuccess: (profile: ChildProfile, portal: PortalType) => void;
}

export const PortalAuthModal: React.FC<PortalAuthModalProps> = ({
  isOpen,
  onClose,
  portalType,
  onSuccess
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [otpChannel, setOtpChannel] = useState<'sms' | 'email'>('sms');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [emailAddress, setEmailAddress] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [businessName, setBusinessName] = useState<string>('');
  const [category, setCategory] = useState<string>('');

  // Real Operating Address Fields (zero hardcoded defaults)
  const [streetAddress, setStreetAddress] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [stateName, setStateName] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');

  // Real Vendor Bank / Settlement Details
  const [bankAccountHolder, setBankAccountHolder] = useState<string>('');
  const [bankName, setBankName] = useState<string>('');
  const [bankAccountNumber, setBankAccountNumber] = useState<string>('');
  const [bankIfscCode, setBankIfscCode] = useState<string>('');
  const [bankUpiId, setBankUpiId] = useState<string>('');

  const [taxId, setTaxId] = useState<string>('');
  const [businessDocName, setBusinessDocName] = useState<string>('');
  const [businessDocUrl, setBusinessDocUrl] = useState<string>('');
  const [idDocName, setIdDocName] = useState<string>('');
  const [idDocUrl, setIdDocUrl] = useState<string>('');
  const [vendorBusinessType, setVendorBusinessType] = useState<VendorBusinessEntityType>('Sole Proprietorship');
  const [vendorStatutoryDetails, setVendorStatutoryDetails] = useState<Record<string, string>>({});
  const [vendorKycDocs, setVendorKycDocs] = useState<Record<string, UploadedKycDoc>>({});
  const [vendorLatitude, setVendorLatitude] = useState<number | undefined>(undefined);
  const [vendorLongitude, setVendorLongitude] = useState<number | undefined>(undefined);
  const [vendorLocationSource, setVendorLocationSource] = useState<'gps' | 'ip' | 'manual' | undefined>(undefined);
  const [vendorLocationCapturedAt, setVendorLocationCapturedAt] = useState<string | undefined>(undefined);
  const [vendorLocationCoverage, setVendorLocationCoverage] = useState<LocationCoverageRule>(DEFAULT_LOCATION_COVERAGE);

  const [otpStep, setOtpStep] = useState<boolean>(false);
  const [otpValue, setOtpValue] = useState<string>('');
  const [otpStatusMessage, setOtpStatusMessage] = useState<string>('');
  const [activeOtpChannel, setActiveOtpChannel] = useState<'sms' | 'email'>('sms');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(60);
  const [slaAccepted, setSlaAccepted] = useState<boolean>(false);
  const [slaError, setSlaError] = useState<string>('');
  const [showHostAgreementModal, setShowHostAgreementModal] = useState<boolean>(false);
  const [acceptedHostAgreement, setAcceptedHostAgreement] = useState<HostAgreementData | null>(null);

  const businessDocRef = useRef<HTMLInputElement>(null);
  const idDocRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let timer: any;
    if (otpStep && countdown > 0) {
      timer = setInterval(() => setCountdown(c => c - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [otpStep, countdown]);

  if (!isOpen) return null;

  const portalConfig = {
    vendor: {
      title: 'Vernunt Seller & Product Vendor Hub',
      subtitle: 'Sell kids products, keepsake services, organic baby foods & essentials',
      domainUrl: 'app.vernunt.com/vendor',
      badge: 'Vendor Registration & Station',
      icon: Store,
      color: 'rose',
      bgGradient: 'from-rose-950 via-slate-900 to-slate-950',
      accentBg: 'bg-rose-700 hover:bg-rose-800',
      role: 'Vendor',
      categories: [
        'Keepsakes & 3D Casting Services',
        'Montessori & Wooden Toys',
        'Children Books & Comics',
        'Organic Baby Food & Nutrition',
        'Kids Apparel & Shoes',
        'Creative Arts & Stationery',
        'Baby Gear & Furniture'
      ]
    },
    host: {
      title: 'Vernunt Event, Class & Activity Host Station',
      subtitle: 'Host workshops, sports camps, weekend meets & toddler classes',
      domainUrl: 'app.vernunt.com/host',
      badge: 'Host Registration & Station',
      icon: Calendar,
      color: 'amber',
      bgGradient: 'from-amber-950 via-slate-900 to-slate-950',
      accentBg: 'bg-amber-600 hover:bg-amber-700',
      role: 'Event Organizer',
      categories: [
        'Sports & Fitness Academy',
        'STEM, Robotics & Coding',
        'Art, Crafts & Pottery',
        'Music & Dance Classes',
        'Drama & Performing Arts',
        'Nature Trails & Science Camps'
      ]
    },
    care: {
      title: 'Vernunt Daycare & Babysitter Partner Network',
      subtitle: 'Offer trusted neighborhood babysitting, playhome care & after-school safety',
      domainUrl: 'app.vernunt.com/care',
      badge: 'Care Provider Portal',
      icon: Home,
      color: 'emerald',
      bgGradient: 'from-emerald-950 via-slate-900 to-slate-950',
      accentBg: 'bg-emerald-700 hover:bg-emerald-800',
      role: 'Daycare Center',
      categories: [
        'Montessori Creche & Daycare',
        'After-School Activity Center',
        'Verified In-Home Babysitter',
        'Toddler Playhome'
      ]
    }
  }[portalType];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'business' | 'id') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('File size must be under 5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      if (type === 'business') {
        setBusinessDocName(file.name);
        setBusinessDocUrl(res);
      } else {
        setIdDocName(file.name);
        setIdDocUrl(res);
      }
    };
    reader.readAsDataURL(file);
  };

  const dispatchPortalOtp = async (preferredChannel: 'sms' | 'email') => {
    setErrorMessage('');
    setOtpStatusMessage('');

    const cleanPhone = phoneNumber.replace(/[^\d]/g, '').slice(-10);
    const cleanEmail = emailAddress.trim().toLowerCase();
    const cleanPin = pincode.replace(/[^\d]/g, '').slice(0, 6);

    if (preferredChannel === 'sms' && cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (preferredChannel === 'email' && (!cleanEmail || !cleanEmail.includes('@'))) {
      setErrorMessage('Please enter a valid business email address to receive your OTP.');
      return;
    }

    if (authMode === 'signup') {
      if (!fullName.trim()) {
        setErrorMessage('Please enter your full representative name.');
        return;
      }
      if (!businessName.trim()) {
        setErrorMessage(`Please enter your ${portalType === 'vendor' ? 'Store / Brand' : 'Studio / Activity'} name.`);
        return;
      }
      if (!category.trim()) {
        setErrorMessage('Please select your primary category.');
        return;
      }
      if (!streetAddress.trim() || !city.trim() || !stateName.trim() || cleanPin.length !== 6) {
        setErrorMessage('Please enter your complete real operating address (street, city, state, and 6-digit PIN code).');
        return;
      }
      if (cleanPhone.length !== 10) {
        setErrorMessage('Please enter a valid 10-digit Indian mobile number.');
        return;
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setErrorMessage('Please enter a valid business email address for account notifications.');
        return;
      }
      if (portalType === 'vendor' || portalType === 'host') {
        const kycCheck = validateEntityKycCompletion(vendorBusinessType, vendorStatutoryDetails, vendorKycDocs);
        if (!kycCheck.valid) {
          const issues: string[] = [];
          if (kycCheck.missingFields.length > 0) {
            issues.push(`Complete required fields: ${kycCheck.missingFields.join(', ')}`);
          }
          if (kycCheck.missingDocuments.length > 0) {
            issues.push(`Upload mandatory KYC documents: ${kycCheck.missingDocuments.join(', ')}`);
          }
          setErrorMessage(issues.join(' • '));
          return;
        }
        if (
          portalType === 'vendor' &&
          (!bankAccountHolder.trim() || !bankName.trim() || !bankAccountNumber.trim() || !bankIfscCode.trim())
        ) {
          setErrorMessage('Please enter your real bank settlement details (Account Holder, Bank Name, Account Number, and IFSC Code).');
          return;
        }
      }
      if (!slaAccepted) {
        const msg =
          portalType === 'host'
            ? `Please view and accept the Events, Activities & Classes Host Master Agreement (including the flat ${HOST_PLATFORM_FEE_PERCENT}% + applicable taxes fee) before completing registration.`
            : 'Please tick to accept the Service Level Agreement (SLA) Compliance before completing registration.';
        setSlaError(msg);
        setErrorMessage(msg);
        return;
      }
      setSlaError('');
    }

    setIsSending(true);
    try {
      if (preferredChannel === 'email') {
        const emailRes = await sendFirebaseEmailOtp(
          cleanEmail,
          fullName.trim() || businessName.trim() || portalConfig.role,
          portalConfig.role
        );
        if (!emailRes.success) {
          throw new Error(emailRes.message || 'Failed to send Email OTP. Please verify your email address.');
        }
        setConfirmationResult(null);
        setActiveOtpChannel('email');
        setOtpStatusMessage(
          emailRes.message || `✓ 6-digit verification code sent to ${cleanEmail}. Check your Inbox or Spam folder.`
        );
        setOtpValue('');
        setOtpStep(true);
        setCountdown(60);
        return;
      }

      // Google Firebase Native Phone Authentication ONLY (zero third-party SMS gateways)
      try {
        const smsRes = await sendFirebaseOtp(
          cleanPhone,
          portalConfig.role,
          'portal-auth-recaptcha-container',
          cleanEmail || undefined,
          fullName.trim() || businessName.trim() || portalConfig.role
        );
        setConfirmationResult(smsRes.confirmationResult || null);
        setActiveOtpChannel('sms');
        setOtpStatusMessage(smsRes.message);
        setOtpValue('');
        setOtpStep(true);
        setCountdown(60);
      } catch (smsErr: any) {
        if (cleanEmail && cleanEmail.includes('@')) {
          const emailRes = await sendFirebaseEmailOtp(
            cleanEmail,
            fullName.trim() || businessName.trim() || portalConfig.role,
            portalConfig.role
          );
          if (emailRes.success) {
            setConfirmationResult(null);
            setActiveOtpChannel('email');
            setOtpStatusMessage(
              `✓ SMS verification is temporarily unavailable — verification code sent to ${cleanEmail}.`
            );
            setOtpValue('');
            setOtpStep(true);
            setCountdown(60);
            return;
          }
        }
        if (smsErr?.requiresEmailFallback) {
          setOtpChannel('email');
        }
        throw smsErr;
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to send SMS OTP right now. You may also verify via Business Email OTP.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchPortalOtp(otpChannel);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const entered = otpValue.trim();
    if (entered.length < 6) {
      setErrorMessage('Please enter the full 6-digit verification code.');
      return;
    }

    setIsVerifying(true);
    try {
      const cleanPhone = phoneNumber.replace(/[^\d]/g, '').slice(-10);
      const fullPhone = cleanPhone.length === 10 ? `+91${cleanPhone}` : '';
      const cleanEmail = emailAddress.trim().toLowerCase();
      const cleanPin = pincode.replace(/[^\d]/g, '').slice(0, 6);

      if (activeOtpChannel === 'email') {
        const verifyEmailRes = await verifyFirebaseEmailOtp(cleanEmail, entered);
        if (!verifyEmailRes.success && !verifyEmailRes.verified) {
          throw new Error(verifyEmailRes.message || 'Incorrect verification code. Please check your email and try again.');
        }
      } else {
        await verifyFirebaseOtp(
          cleanPhone,
          entered,
          confirmationResult,
          portalConfig.role,
          fullName.trim() || businessName.trim() || portalConfig.role
        );
      }

      confetti({ particleCount: 75, spread: 80, origin: { y: 0.6 } });

      // Prefer genuine Firebase Auth UID when authenticated through Firebase Phone Auth
      const firebaseUid = auth.currentUser?.uid;
      const realUserId =
        firebaseUid ||
        `usr_${portalType}_${cleanPhone || Date.now().toString()}`;

      // If signing in as an existing Vendor, hydrate their genuine saved vendor record
      let matchedExistingVendor: any = null;
      if (portalType === 'vendor' && authMode === 'login') {
        const existingVendors = await MarketplaceApiClient.getVendors();
        matchedExistingVendor = existingVendors.find(
          (v) =>
            (cleanPhone && v.phone && v.phone.replace(/[^\d]/g, '').slice(-10) === cleanPhone) ||
            (cleanEmail && v.email && v.email.toLowerCase().trim() === cleanEmail)
        );
      }

      const resolvedBusinessName =
        businessName.trim() || matchedExistingVendor?.storeName || '';
      const resolvedOwnerName =
        fullName.trim() || matchedExistingVendor?.ownerName || '';
      const resolvedEmail =
        cleanEmail || matchedExistingVendor?.email || '';
      const resolvedPhone =
        fullPhone || matchedExistingVendor?.phone || '';
      const resolvedFullAddress =
        [streetAddress.trim(), city.trim(), stateName.trim(), cleanPin]
          .filter(Boolean)
          .join(', ') ||
        (matchedExistingVendor?.address
          ? [
              matchedExistingVendor.address.street,
              matchedExistingVendor.address.city,
              matchedExistingVendor.address.state,
              matchedExistingVendor.address.pincode,
            ]
              .filter(Boolean)
              .join(', ')
          : '');

      let registeredVendorId = matchedExistingVendor?.id;

      // Register real Vendor in Backend + Firebase Firestore (zero demo data)
      if (portalType === 'vendor' && authMode === 'signup') {
        const derivedGst =
          vendorStatutoryDetails.gstin ||
          vendorStatutoryDetails.businessRegNumber ||
          '';
        const derivedPan =
          vendorStatutoryDetails.individualPan ||
          vendorStatutoryDetails.proprietorPan ||
          vendorStatutoryDetails.firmPan ||
          vendorStatutoryDetails.llpPan ||
          vendorStatutoryDetails.companyPan ||
          '';

        const regResult = await MarketplaceApiClient.registerVendor({
          storeName: resolvedBusinessName,
          ownerName: resolvedOwnerName,
          contactPerson: resolvedOwnerName,
          email: resolvedEmail,
          phone: resolvedPhone,
          businessType: vendorBusinessType,
          gstNumber: derivedGst,
          panNumber: derivedPan,
          entityRegistrationDetails: vendorStatutoryDetails,
          kycDocuments: vendorKycDocs,
          address: {
            street: streetAddress.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: cleanPin,
            country: 'India',
          },
          pickupAddress: {
            street: streetAddress.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: cleanPin,
            country: 'India',
          },
          bankDetails: {
            accountHolder: bankAccountHolder.trim(),
            bankName: bankName.trim(),
            accountNumber: bankAccountNumber.trim(),
            ifscCode: bankIfscCode.trim().toUpperCase(),
            upiId: bankUpiId.trim(),
          },
          primaryServiceablePincodes: cleanPin ? [cleanPin] : [],
          serviceablePincodes: cleanPin ? [cleanPin] : [],
          latitude: vendorLatitude,
          longitude: vendorLongitude,
          locationSource: vendorLocationSource,
          locationCapturedAt: vendorLocationCapturedAt,
          locationCoverage: vendorLocationCoverage,
          slaAccepted: Boolean(slaAccepted),
          slaAcceptedAt: slaAccepted ? new Date().toISOString() : undefined,
          slaType: portalType === 'vendor' ? 'Marketplace Seller SLA' : portalType === 'host' ? 'Event Organizer SLA' : 'Caregiver & Sitter SLA',
          slaVersion: slaAccepted ? '2026-v2.1' : undefined,
        });

        if (regResult.success && regResult.vendor) {
          registeredVendorId = regResult.vendor.id;
          await saveRealVendorToFirestore({
            ...regResult.vendor,
            ...(firebaseUid ? { ownerUid: firebaseUid } : {}),
          } as any);
        }
      }

      const sessionUser: ChildProfile = {
        id: realUserId,
        ...(registeredVendorId ? { vendorId: registeredVendorId } : {}),
        childName: resolvedBusinessName || resolvedOwnerName || resolvedPhone || resolvedEmail,
        childAge: 0,
        parentName: resolvedOwnerName || resolvedBusinessName || resolvedPhone || resolvedEmail,
        gender: 'Other',
        interests: category ? [category] : [],
        userRole: (
          portalType === 'vendor'
            ? 'Vendor'
            : portalType === 'host'
            ? 'Event Organizer'
            : 'Daycare Center'
        ) as any,
        phoneNumber: resolvedPhone || undefined,
        phoneVerified: activeOtpChannel === 'sms',
        email: resolvedEmail || undefined,
        emailVerified: activeOtpChannel === 'email',
        verificationStatus: 'PENDING' as any,
        aadhaarVerified: false,
        isVerified: activeOtpChannel === 'sms' || activeOtpChannel === 'email',
        location: {
          lat: 0,
          lng: 0,
          address: resolvedFullAddress,
          city: city.trim() || matchedExistingVendor?.address?.city || '',
          state: stateName.trim() || matchedExistingVendor?.address?.state || '',
          pincode: cleanPin || matchedExistingVendor?.address?.pincode || '',
        } as any,
        locationSharing: 'PRECISE' as any,
        companyName: resolvedBusinessName || undefined,
        companyRegNumber:
          (portalType === 'vendor' || portalType === 'host'
            ? vendorStatutoryDetails.gstin ||
              vendorStatutoryDetails.cin ||
              vendorStatutoryDetails.llpin ||
              vendorStatutoryDetails.businessRegNumber ||
              vendorStatutoryDetails.pan ||
              taxId.trim()
            : taxId.trim()) || undefined,
        companyDocName:
          businessDocName ||
          (portalType === 'vendor' || portalType === 'host'
            ? Object.values(vendorKycDocs)[0]?.fileName
            : undefined) ||
          undefined,
        companyDocUrl:
          businessDocUrl ||
          (portalType === 'vendor' || portalType === 'host'
            ? Object.values(vendorKycDocs)[0]?.dataUrl
            : undefined) ||
          undefined,
        idDocumentName: idDocName || undefined,
        idDocUrl: idDocUrl || undefined,
        ...(portalType === 'vendor' || portalType === 'host'
          ? {
              businessType: vendorBusinessType,
              ...(portalType === 'host'
                ? {
                    hostingEntityType: vendorBusinessType === 'Individual' ? 'Individual' : 'Company',
                  }
                : {}),
              entityRegistrationDetails: vendorStatutoryDetails,
              kycDocuments: vendorKycDocs,
            }
          : {}),
        ...(portalType === 'vendor'
          ? {
              bankDetails: {
                accountHolder: bankAccountHolder.trim() || matchedExistingVendor?.bankDetails?.accountHolder || '',
                bankName: bankName.trim() || matchedExistingVendor?.bankDetails?.bankName || '',
                accountNumber: bankAccountNumber.trim() || matchedExistingVendor?.bankDetails?.accountNumber || '',
                ifscCode: bankIfscCode.trim().toUpperCase() || matchedExistingVendor?.bankDetails?.ifscCode || '',
                upiId: bankUpiId.trim() || matchedExistingVendor?.bankDetails?.upiId || '',
              },
            }
          : {}),
        slaAccepted: authMode === 'signup' ? Boolean(slaAccepted) : matchedExistingVendor?.slaAccepted,
        slaAcceptedAt: authMode === 'signup' && slaAccepted ? new Date().toISOString() : matchedExistingVendor?.slaAcceptedAt,
        slaType: portalType === 'vendor' ? 'Marketplace Seller SLA' : portalType === 'host' ? 'Event Organizer SLA' : 'Caregiver & Sitter SLA',
        slaVersion: authMode === 'signup' && slaAccepted ? '2026-v2.1' : undefined,
        createdAt: new Date().toISOString()
      } as any;

      const derivedHostRegNumber =
        vendorStatutoryDetails.gstin ||
        vendorStatutoryDetails.cin ||
        vendorStatutoryDetails.llpin ||
        vendorStatutoryDetails.businessRegNumber ||
        vendorStatutoryDetails.pan ||
        taxId.trim() ||
        undefined;

      const hostAgreementRecord: HostAgreementData | null =
        portalType === 'host' && authMode === 'signup'
          ? acceptedHostAgreement && acceptedHostAgreement.email === resolvedEmail.toLowerCase()
            ? acceptedHostAgreement
            : buildHostAgreementData({
                hostName: resolvedOwnerName || 'Host Signatory',
                organizationName: resolvedBusinessName || resolvedOwnerName || 'Event Host',
                entityType: vendorBusinessType,
                category: category || 'Events, Activities & Classes',
                email: resolvedEmail,
                phone: resolvedPhone,
                address: resolvedFullAddress,
                taxOrRegNumber: derivedHostRegNumber,
                acceptedAt: new Date().toISOString(),
              })
          : null;

      if (hostAgreementRecord) {
        (sessionUser as any).slaType = 'Events, Activities & Classes Host Master Agreement';
        (sessionUser as any).slaVersion = HOST_AGREEMENT_VERSION;
        (sessionUser as any).hostAgreementAccepted = true;
        (sessionUser as any).hostAgreementId = hostAgreementRecord.agreementId;
        (sessionUser as any).hostAgreementHash = hostAgreementRecord.acceptanceHash;
        (sessionUser as any).hostAgreementAcceptedAt = hostAgreementRecord.acceptedAt;
        (sessionUser as any).hostAgreementVersion = HOST_AGREEMENT_VERSION;
        (sessionUser as any).hostFeePercent = HOST_PLATFORM_FEE_PERCENT;
      }

      // Sync real user & partner profile directly into Firebase Firestore
      await saveRealUserProfileToFirestore(realUserId, sessionUser);

      if (portalType !== 'vendor' && authMode === 'signup') {
        const firstHostDoc = Object.values(vendorKycDocs)[0];
        await saveRealPartnerToFirestore({
          id: `partner_${portalType}_${realUserId}`,
          ownerUid: firebaseUid || realUserId,
          portalType,
          role: portalConfig.role,
          representativeName: resolvedOwnerName,
          organizationName: resolvedBusinessName,
          category,
          email: resolvedEmail,
          phone: resolvedPhone,
          address: {
            street: streetAddress.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: cleanPin,
            country: 'India',
          },
          taxOrRegNumber: portalType === 'host' ? derivedHostRegNumber || '' : taxId.trim(),
          companyDocName:
            businessDocName || (portalType === 'host' ? firstHostDoc?.fileName : undefined) || undefined,
          companyDocUrl:
            businessDocUrl || (portalType === 'host' ? firstHostDoc?.dataUrl : undefined) || undefined,
          idDocumentName: idDocName || undefined,
          idDocUrl: idDocUrl || undefined,
          ...(portalType === 'host'
            ? {
                businessType: vendorBusinessType,
                hostingEntityType: vendorBusinessType === 'Individual' ? 'Individual' : 'Company',
                entityRegistrationDetails: vendorStatutoryDetails,
                kycDocuments: vendorKycDocs,
              }
            : {}),
          slaAccepted: Boolean(slaAccepted),
          slaAcceptedAt: hostAgreementRecord?.acceptedAt || (slaAccepted ? new Date().toISOString() : undefined),
          slaType: portalType === 'host' ? 'Events, Activities & Classes Host Master Agreement' : 'Caregiver & Sitter SLA',
          slaVersion: portalType === 'host' ? HOST_AGREEMENT_VERSION : (slaAccepted ? '2026-v2.1' : undefined),
          status: 'active',
        });
      }

      if (hostAgreementRecord && resolvedEmail && resolvedEmail.includes('@')) {
        generateAndEmailHostAgreement(hostAgreementRecord).catch((err) => {
          console.warn('[PortalAuthModal] Host agreement PDF email warning:', err);
        });
      }

      // Persist authenticated real partner session
      try {
        localStorage.setItem(`vernunt_auth_${portalType}_session`, JSON.stringify(sessionUser));
        localStorage.setItem('vernunt_active_partner_portal', portalType);
        localStorage.setItem('vernunt_cached_profile_' + sessionUser.id, JSON.stringify(sessionUser));
        await fetch('/api/users/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionUser)
        }).catch(() => {});
      } catch {
        // Non-blocking
      }

      onSuccess(sessionUser, portalType);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Verification failed. Please check the 6-digit code and retry.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleGooglePartnerSignIn = async () => {
    setErrorMessage('');
    setIsGoogleSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      const gEmail = (fbUser.email || '').trim().toLowerCase();
      if (!gEmail) {
        throw new Error('Could not read your Google email address. Please try again.');
      }

      let matchedExistingVendor: any = null;
      if (portalType === 'vendor') {
        const existingVendors = await MarketplaceApiClient.getVendors();
        matchedExistingVendor = existingVendors.find(
          (v) => v.email && v.email.toLowerCase().trim() === gEmail
        );
      }

      const resolvedBusinessName = matchedExistingVendor?.storeName || '';
      const resolvedOwnerName =
        fbUser.displayName || matchedExistingVendor?.ownerName || gEmail.split('@')[0];
      const resolvedPhone = matchedExistingVendor?.phone || fbUser.phoneNumber || '';
      const resolvedFullAddress = matchedExistingVendor?.address
        ? [
            matchedExistingVendor.address.street,
            matchedExistingVendor.address.city,
            matchedExistingVendor.address.state,
            matchedExistingVendor.address.pincode,
          ]
            .filter(Boolean)
            .join(', ')
        : '';

      const sessionUser: ChildProfile = {
        id: fbUser.uid,
        ...(matchedExistingVendor?.id ? { vendorId: matchedExistingVendor.id } : {}),
        childName: resolvedBusinessName || resolvedOwnerName || gEmail,
        childAge: 0,
        parentName: resolvedOwnerName,
        gender: 'Other',
        interests: [],
        userRole: (
          portalType === 'vendor'
            ? 'Vendor'
            : portalType === 'host'
            ? 'Event Organizer'
            : 'Daycare Center'
        ) as any,
        phoneNumber: resolvedPhone || undefined,
        phoneVerified: Boolean(fbUser.phoneNumber),
        email: gEmail,
        emailVerified: true,
        verificationStatus: 'PENDING' as any,
        aadhaarVerified: false,
        isVerified: true,
        location: {
          lat: 0,
          lng: 0,
          address: resolvedFullAddress,
          city: matchedExistingVendor?.address?.city || '',
          state: matchedExistingVendor?.address?.state || '',
          pincode: matchedExistingVendor?.address?.pincode || '',
        } as any,
        locationSharing: 'PRECISE' as any,
        companyName: resolvedBusinessName || undefined,
        ...(portalType === 'vendor' && matchedExistingVendor?.bankDetails
          ? { bankDetails: matchedExistingVendor.bankDetails }
          : {}),
        createdAt: new Date().toISOString(),
      } as any;

      await saveRealUserProfileToFirestore(fbUser.uid, sessionUser);
      try {
        localStorage.setItem(`vernunt_auth_${portalType}_session`, JSON.stringify(sessionUser));
        localStorage.setItem('vernunt_active_partner_portal', portalType);
        localStorage.setItem('vernunt_cached_profile_' + sessionUser.id, JSON.stringify(sessionUser));
        await fetch('/api/users/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionUser),
        }).catch(() => {});
      } catch {
        // Non-blocking
      }

      onSuccess(sessionUser, portalType);
      onClose();
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') return;
      setErrorMessage(err?.message || 'Google Sign-In failed. Please try again.');
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const IconComponent = portalConfig.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Top Portal Identity Banner */}
        <div className={`p-6 bg-gradient-to-br ${portalConfig.bgGradient} text-white relative shrink-0`}>
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-wrap items-center gap-2 mb-2 pr-10">
            <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-white/20 tracking-wider">
              {portalConfig.badge}
            </span>
            <span className="text-[10px] text-slate-300 font-mono truncate">
              {portalConfig.domainUrl}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <IconComponent className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight leading-snug">
                {portalConfig.title}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                {portalConfig.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Auth Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Tab Selector: Login vs Sign Up */}
          {!otpStep && (
            <div className="flex p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setErrorMessage(''); }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In With Mobile
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('signup'); setErrorMessage(''); }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                  authMode === 'signup' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register Partner Account
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {!otpStep ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              {authMode === 'signup' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Representative Full Name <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {portalType === 'vendor' ? 'Legal Brand / Store Name' : 'Studio / Activity / Center Name'} <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Primary Category */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Primary Category <span className="text-rose-600">*</span>
                    </label>
                    <select
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
                    >
                      <option value="">Select Category</option>
                      {portalConfig.categories.map((cat, idx) => (
                        <option key={idx} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  {/* Real Operating Address */}
                  <div className="space-y-2.5 pt-1 border-t border-slate-100">
                    <span className="text-[11px] font-black uppercase text-slate-600 block">
                      Operating Address
                    </span>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Street / Locality / Building <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={streetAddress}
                        onChange={(e) => setStreetAddress(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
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
                          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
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
                          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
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
                          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold outline-none focus:border-rose-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Vendor & Host Entity Constitution + KYC + Vendor Bank Details */}
                  {portalType === 'vendor' || portalType === 'host' ? (
                    <div className="space-y-4 pt-2 border-t border-slate-100">
                      <VendorEntityKycSection
                        businessType={vendorBusinessType}
                        onBusinessTypeChange={(nextType) => {
                          setVendorBusinessType(nextType);
                          setErrorMessage('');
                        }}
                        showEntitySelector={true}
                        statutoryValues={vendorStatutoryDetails}
                        onStatutoryChange={(nextVals) => {
                          setVendorStatutoryDetails(nextVals);
                          setErrorMessage('');
                        }}
                        uploadedDocs={vendorKycDocs}
                        onUploadedDocsChange={(nextDocs) => {
                          setVendorKycDocs(nextDocs);
                          setErrorMessage('');
                        }}
                        showStatutoryFields={true}
                        showDocuments={true}
                      />

                      {portalType === 'vendor' && (
                        <>
                          <LocationCoverageEditor
                            value={vendorLocationCoverage}
                            onChange={(rule) => setVendorLocationCoverage(rule || DEFAULT_LOCATION_COVERAGE)}
                            latitude={vendorLatitude}
                            longitude={vendorLongitude}
                            onCoordinatesChange={(coords) => {
                              setVendorLatitude(coords.latitude);
                              setVendorLongitude(coords.longitude);
                              setVendorLocationSource(coords.source);
                              setVendorLocationCapturedAt(coords.capturedAt);
                              if (coords.detectedCity && !city.trim()) setCity(coords.detectedCity);
                              if (coords.detectedState && !stateName.trim()) setStateName(coords.detectedState);
                              if (coords.detectedPincode && !pincode.trim()) {
                                setPincode(coords.detectedPincode.replace(/\D/g, '').slice(0, 6));
                              }
                            }}
                            autoCaptureOnMount={true}
                            compact={true}
                            title="Store Location & Product Visibility Zone"
                          />

                          {/* Real Bank Settlement Details */}
                          <div className="pt-3 border-t border-slate-100 space-y-2.5">
                            <span className="text-[11px] font-black uppercase text-slate-700 flex items-center gap-1.5">
                              <Landmark className="w-3.5 h-3.5 text-rose-600" />
                              <span>Bank Settlement Account Details</span>
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  Account Holder Name <span className="text-rose-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={bankAccountHolder}
                                  onChange={(e) => setBankAccountHolder(e.target.value)}
                                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  Bank Name <span className="text-rose-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={bankName}
                                  onChange={(e) => setBankName(e.target.value)}
                                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  Bank Account Number <span className="text-rose-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={bankAccountNumber}
                                  onChange={(e) => setBankAccountNumber(e.target.value.replace(/\s/g, ''))}
                                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold outline-none focus:border-rose-600 focus:bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  IFSC Code <span className="text-rose-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  maxLength={11}
                                  value={bankIfscCode}
                                  onChange={(e) => setBankIfscCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono uppercase font-bold outline-none focus:border-rose-600 focus:bg-white"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                UPI ID (Optional)
                              </label>
                              <input
                                type="text"
                                value={bankUpiId}
                                onChange={(e) => setBankUpiId(e.target.value.trim())}
                                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none focus:border-rose-600 focus:bg-white"
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Registration / PAN / GST Number (Optional)
                        </label>
                        <input
                          type="text"
                          value={taxId}
                          onChange={(e) => setTaxId(e.target.value.toUpperCase())}
                          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white font-mono uppercase"
                        />
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <span className="text-[11px] font-black uppercase text-slate-600 block">
                          Verification Documents
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                            <span className="text-[11px] font-bold text-slate-700 block truncate">
                              Registration Certificate
                            </span>
                            <input
                              ref={businessDocRef}
                              type="file"
                              accept="image/*,.pdf"
                              className="hidden"
                              onChange={(e) => handleFileUpload(e, 'business')}
                            />
                            {businessDocName ? (
                              <div className="flex items-center justify-between text-[11px] text-emerald-700 font-bold bg-white p-1.5 rounded-lg border border-emerald-200">
                                <span className="truncate">{businessDocName}</span>
                                <button
                                  type="button"
                                  onClick={() => { setBusinessDocName(''); setBusinessDocUrl(''); }}
                                  className="text-rose-600 ml-1 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => businessDocRef.current?.click()}
                                className="w-full py-1.5 px-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Upload className="w-3 h-3" />
                                <span>Upload Document</span>
                              </button>
                            )}
                          </div>

                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                            <span className="text-[11px] font-bold text-slate-700 block truncate">
                              Authorized Signatory ID
                            </span>
                            <input
                              ref={idDocRef}
                              type="file"
                              accept="image/*,.pdf"
                              className="hidden"
                              onChange={(e) => handleFileUpload(e, 'id')}
                            />
                            {idDocName ? (
                              <div className="flex items-center justify-between text-[11px] text-emerald-700 font-bold bg-white p-1.5 rounded-lg border border-emerald-200">
                                <span className="truncate">{idDocName}</span>
                                <button
                                  type="button"
                                  onClick={() => { setIdDocName(''); setIdDocUrl(''); }}
                                  className="text-rose-600 ml-1 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => idDocRef.current?.click()}
                                className="w-full py-1.5 px-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Upload className="w-3 h-3" />
                                <span>Upload Govt ID</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Verification Channel Selector (Google Firebase SMS OTP or Business Email OTP) */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">Receive Verification OTP Via</span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => { setOtpChannel('sms'); setErrorMessage(''); }}
                      className={`px-2.5 py-1 rounded-md transition flex items-center gap-1 cursor-pointer ${
                        otpChannel === 'sms' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Phone className="w-3 h-3" /> SMS
                    </button>
                    <button
                      type="button"
                      onClick={() => { setOtpChannel('email'); setErrorMessage(''); }}
                      className={`px-2.5 py-1 rounded-md transition flex items-center gap-1 cursor-pointer ${
                        otpChannel === 'email' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Mail className="w-3 h-3" /> Business Email
                    </button>
                  </div>
                </div>

                {(authMode === 'signup' || otpChannel === 'sms') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Phone Number <span className="text-rose-600">*</span>
                    </label>
                    <div className="flex items-center">
                      <span className="px-3 py-2.5 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-xs font-bold text-slate-600 font-mono">
                        🇮🇳 +91
                      </span>
                      <input
                        type="tel"
                        required={authMode === 'signup' || otpChannel === 'sms'}
                        maxLength={10}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        className="flex-1 px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-r-xl font-mono font-bold outline-none focus:border-rose-600 focus:bg-white"
                      />
                    </div>
                  </div>
                )}

                {(authMode === 'signup' || otpChannel === 'email') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Business Email Address <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required={authMode === 'signup' || otpChannel === 'email'}
                        value={emailAddress}
                        onChange={(e) => setEmailAddress(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none focus:border-rose-600 focus:bg-white"
                      />
                    </div>
                    <p className="text-[10.5px] text-slate-400 mt-1">
                      {otpChannel === 'email'
                        ? 'A 6-digit verification code will be sent to your business email.'
                        : 'A 6-digit verification code will be sent via SMS to your mobile number.'}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 space-y-2.5">
                {isSending && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 flex items-start gap-2.5 animate-pulse"
                  >
                    <span className="w-4 h-4 border-2 border-slate-700 border-t-transparent rounded-full animate-spin shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">
                        {otpChannel === 'email'
                          ? `Sending Email OTP to ${emailAddress.trim()}...`
                          : `Sending SMS OTP to +91 ${phoneNumber.replace(/\D/g, '').slice(-10)}...`}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Please wait a few seconds while we verify security and open the OTP field.
                      </p>
                    </div>
                  </div>
                )}
                {authMode === 'signup' && portalType === 'host' ? (
                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-start gap-1.5 text-[11px] text-amber-950">
                        <Percent className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">
                          <strong>Flat {HOST_PLATFORM_FEE_PERCENT}% + Taxes (18% GST)</strong> — plus TCS 0.5% / TDS 0.1% where applicable (5% if no PAN); revisable anytime via Email/SMS notice. PDF copy emailed on sign-up.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowHostAgreementModal(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[10.5px] font-extrabold cursor-pointer shrink-0"
                      >
                        <Scale className="w-3 h-3 text-amber-600" />
                        <span>View Full Agreement</span>
                      </button>
                    </div>
                    <label className="flex items-start gap-2 pt-1.5 border-t border-amber-200/80 cursor-pointer">
                      <input
                        type="checkbox"
                        id="portal-sla-checkbox-host"
                        checked={slaAccepted}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSlaAccepted(checked);
                          if (!checked) setAcceptedHostAgreement(null);
                          if (checked) {
                            setSlaError('');
                            if (errorMessage.includes('Agreement')) setErrorMessage('');
                          }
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
                          className="text-amber-800 font-black underline cursor-pointer"
                        >
                          Events, Activities &amp; Classes Host Master Agreement
                        </button>{' '}
                        (all applicable Acts, flat {HOST_PLATFORM_FEE_PERCENT}% + applicable taxes fee changeable via Email/SMS notice, TCS/TDS &amp; 5% no-PAN penalty, and PDF copy emailed to me). <span className="text-rose-600 font-bold">*</span>
                      </span>
                    </label>
                    {slaError && (
                      <p className="text-[11px] font-bold text-rose-600">{slaError}</p>
                    )}
                  </div>
                ) : authMode === 'signup' ? (
                  <SlaComplianceCheckbox
                    id={`portal-sla-checkbox-${portalType}`}
                    roleOrType={portalType === 'care' ? 'caregiver' : portalType}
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
                ) : null}
                <button
                  type="submit"
                  disabled={
                    isSending ||
                    (authMode === 'signup' && !slaAccepted) ||
                    (otpChannel === 'sms' && phoneNumber.replace(/\D/g, '').length < 10) ||
                    (otpChannel === 'email' && !emailAddress.includes('@'))
                  }
                  className={`w-full py-3 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed ${portalConfig.accentBg}`}
                >
                  {isSending ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                      <span>
                        {otpChannel === 'email' ? 'Sending Email OTP...' : 'Sending SMS OTP...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {authMode === 'signup'
                          ? otpChannel === 'email'
                            ? 'Complete Registration with Email OTP'
                            : 'Complete Registration with SMS OTP'
                          : otpChannel === 'email'
                          ? 'Send Email OTP Verification Code'
                          : 'Send SMS OTP Code'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {authMode === 'login' && (
                  <div className="pt-1 space-y-2.5">
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span className="h-px flex-1 bg-slate-200" />
                      <span>or</span>
                      <span className="h-px flex-1 bg-slate-200" />
                    </div>
                    <button
                      type="button"
                      onClick={handleGooglePartnerSignIn}
                      disabled={isGoogleSigningIn || isSending}
                      className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs rounded-xl shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {isGoogleSigningIn ? (
                        <>
                          <span className="w-4 h-4 border-2 border-slate-600 border-t-transparent rounded-full animate-spin shrink-0" />
                          <span>Signing in with Google...</span>
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                          </svg>
                          <span>Continue with Google</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4 animate-fade-in">
              <div className="text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto text-lg">
                  {activeOtpChannel === 'email' ? '✉️' : '📲'}
                </div>
                <h4 className="text-sm font-black text-slate-900">
                  Enter 6-Digit {activeOtpChannel === 'email' ? 'Email' : 'SMS'} Code
                </h4>
                <p className="text-xs text-slate-500">
                  Sent to{' '}
                  <strong className="font-mono text-slate-800">
                    {activeOtpChannel === 'email'
                      ? emailAddress.trim()
                      : `+91 ${phoneNumber.slice(-10)}`}
                  </strong>
                </p>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-left">
                  <span className="text-xs font-semibold text-emerald-950 block">
                    {otpStatusMessage || '6-digit verification code dispatched. Enter it below.'}
                  </span>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  maxLength={6}
                  autoFocus
                  value={otpValue}
                  onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ''))}
                  className="w-full text-center tracking-[0.75em] text-xl font-mono font-black py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-rose-600 focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={isVerifying || otpValue.length < 6}
                className={`w-full py-3 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${portalConfig.accentBg}`}
              >
                <span>{isVerifying ? 'Verifying...' : 'Verify OTP & Enter Partner Dashboard'}</span>
                <Check className="w-4 h-4 stroke-[3]" />
              </button>

              {activeOtpChannel === 'sms' && emailAddress.includes('@') && (
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => dispatchPortalOtp('email')}
                  className="w-full py-2 text-xs font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  Didn&apos;t get SMS? Send OTP to {emailAddress.trim()} instead
                </button>
              )}

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => { setOtpStep(false); setOtpValue(''); setErrorMessage(''); }}
                  className="text-slate-500 hover:text-slate-800 font-bold transition cursor-pointer"
                >
                  ← Change Contact / Edit Details
                </button>

                {countdown > 0 ? (
                  <span className="text-slate-400 font-mono">
                    Resend in {countdown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatchPortalOtp(activeOtpChannel)}
                    className="text-rose-700 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Resend {activeOtpChannel === 'email' ? 'Email' : 'SMS'} OTP
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-2 text-[10.5px] text-slate-500 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Verified SMS &amp; Email Identity • DPDP Act 2023 Compliant</span>
          </div>
        </div>
      </div>

      {portalType === 'host' && (
        <HostEventAgreementModal
          isOpen={showHostAgreementModal}
          onClose={() => setShowHostAgreementModal(false)}
          isAccepted={slaAccepted}
          hostName={fullName.trim() || 'Host Signatory'}
          organizationName={businessName.trim() || fullName.trim() || 'Event Host'}
          entityType={vendorBusinessType}
          category={category || 'Events, Activities & Classes'}
          email={emailAddress.trim().toLowerCase()}
          phone={phoneNumber.replace(/\D/g, '').length === 10 ? `+91${phoneNumber.replace(/\D/g, '').slice(-10)}` : ''}
          address={[streetAddress, city, stateName, pincode].filter(Boolean).join(', ')}
          taxOrRegNumber={
            vendorStatutoryDetails.gstin ||
            vendorStatutoryDetails.cin ||
            vendorStatutoryDetails.llpin ||
            vendorStatutoryDetails.businessRegNumber ||
            vendorStatutoryDetails.pan ||
            taxId.trim()
          }
          onAccept={(signed) => {
            setAcceptedHostAgreement(signed);
            setSlaAccepted(true);
            setSlaError('');
            if (errorMessage.includes('Agreement')) setErrorMessage('');
          }}
        />
      )}
    </div>
  );
};
export default PortalAuthModal;
