import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  Upload,
  MapPin,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Camera,
  FileCheck2,
  Trees,
  CalendarDays,
  ShoppingBag,
  Repeat2,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { ChildProfile, LocationSharing, VerificationStatus } from '../../types.ts';
import { auth, db } from '../../utils/firebase.ts';
import { BANGALORE_LOCALITIES_GPS, saveLocalityPreference } from '../../utils/geolocation.ts';
import {
  ExpressChildProfile,
  inferGradeLevelFromAge,
  isPlaymatesKycPending,
  stripUndefinedDeep,
} from '../../utils/expressSignupHelper.ts';
import { compressKycImageDataUrl, uploadAndPersistKycDoc } from '../../utils/kycDocStorage.ts';
import SlaComplianceCheckbox from '../legal/SlaComplianceCheckbox.tsx';

interface PlaymatesKycGateProps {
  userProfile: ChildProfile;
  onProfileUpdated: (updated: ChildProfile) => void;
  onNavigateToParks: () => void;
  onNavigateTab: (tab: 'events' | 'store' | 'swap_rent' | 'home') => void;
  onBackToPreviews?: () => void;
}

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3MB

async function fileToCompactDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = async () => {
      const result = String(reader.result || '');
      if (!file.type.startsWith('image/')) {
        resolve(result);
        return;
      }
      const compact = await compressKycImageDataUrl(result, file.type || 'image/jpeg', {
        maxSide: 900,
        maxChars: 130_000,
      });
      resolve(compact);
    };
    reader.readAsDataURL(file);
  });
}

export const PlaymatesKycGate: React.FC<PlaymatesKycGateProps> = ({
  userProfile,
  onProfileUpdated,
  onNavigateToParks,
  onNavigateTab,
  onBackToPreviews,
}) => {
  const isPending = isPlaymatesKycPending(userProfile);
  const isRejected =
    String(userProfile.verificationStatus || '').toUpperCase() === VerificationStatus.REJECTED ||
    String(userProfile.kycStatus || '').toLowerCase() === 'rejected';

  const [editingDocs, setEditingDocs] = useState<boolean>(!isPending);

  const initialArea = useMemo(() => {
    const current = String(userProfile.neighbourhood || '').trim();
    const matched = BANGALORE_LOCALITIES_GPS.find(
      (b) => b.name.toLowerCase() === current.toLowerCase()
    );
    return matched ? matched.name : BANGALORE_LOCALITIES_GPS[0].name;
  }, [userProfile.neighbourhood]);

  const initialParentName =
    userProfile.parentName && !userProfile.parentName.startsWith('Vernunt Parent')
      ? userProfile.parentName
      : '';

  const [parentName, setParentName] = useState<string>(initialParentName);
  const [childName, setChildName] = useState<string>(userProfile.childName || '');
  const [childAge, setChildAge] = useState<string>(
    userProfile.childAge && userProfile.childAge > 0 ? String(userProfile.childAge) : ''
  );
  const [childGender, setChildGender] = useState<'Boy' | 'Girl' | 'Other'>(
    userProfile.childGender || 'Other'
  );
  const [neighbourhood, setNeighbourhood] = useState<string>(initialArea);

  const [parentPhotoUrl, setParentPhotoUrl] = useState<string>(
    userProfile.parentPhotoUrl || userProfile.photoUrl || ''
  );
  const [childPhotoUrl, setChildPhotoUrl] = useState<string>(
    userProfile.childPhotoUrl || ''
  );
  const [aadhaarDocUrl, setAadhaarDocUrl] = useState<string>(userProfile.aadhaarDocUrl || '');
  const [aadhaarDocName, setAadhaarDocName] = useState<string>(userProfile.aadhaarDocName || '');
  const [slaAccepted, setSlaAccepted] = useState<boolean>(Boolean(userProfile.slaAccepted));
  const [slaError, setSlaError] = useState<string>('');
  const [aadhaarDocSize, setAadhaarDocSize] = useState<number>(userProfile.aadhaarDocSize || 0);
  const [aadhaarLast4, setAadhaarLast4] = useState<string>(
    (userProfile.aadhaarNumber || '').replace(/\D/g, '').slice(-4)
  );
  const [childIdentityDocType, setChildIdentityDocType] = useState<'Child Aadhaar Card' | 'Birth Certificate'>(
    userProfile.childIdentityDocType || 'Birth Certificate'
  );
  const [birthCertUrl, setBirthCertUrl] = useState<string>(
    userProfile.childBirthCertificateUrl || ''
  );
  const [birthCertName, setBirthCertName] = useState<string>(
    userProfile.childBirthCertificateName || ''
  );
  const [birthCertSize, setBirthCertSize] = useState<number>(
    userProfile.childBirthCertificateSize || 0
  );

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successNote, setSuccessNote] = useState<string>('');

  const handleFileUpload = async (
    file: File | null,
    target: 'photo' | 'child_photo' | 'aadhaar' | 'birth_cert'
  ) => {
    if (!file) return;
    setErrorMessage('');
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMessage('File is larger than 3 MB. Please upload a smaller image or PDF.');
      return;
    }
    try {
      if (target === 'photo' || target === 'child_photo') {
        const dataUrl = await fileToCompactDataUrl(file);
        if (target === 'photo') setParentPhotoUrl(dataUrl);
        else setChildPhotoUrl(dataUrl);
      } else {
        const rawDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Could not read selected file.'));
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        const stored = await uploadAndPersistKycDoc({
          rawDataUrl,
          fileName: file.name,
          mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
          docPrefix: target === 'aadhaar' ? 'aadhaar' : 'birthcert',
        });
        if (target === 'aadhaar') {
          setAadhaarDocUrl(stored.docUrl);
          setAadhaarDocName(file.name);
          setAadhaarDocSize(file.size);
        } else {
          setBirthCertUrl(stored.docUrl);
          setBirthCertName(file.name);
          setBirthCertSize(file.size);
        }
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not process the selected file.');
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessNote('');

    const trimmedParent = parentName.trim() || userProfile.parentName || 'Vernunt Parent';
    const trimmedChild = childName.trim();
    const numericAge = Number(childAge);

    if (!parentPhotoUrl.trim()) {
      setErrorMessage('Please upload a clear parent photo to continue.');
      return;
    }
    if (!childPhotoUrl.trim()) {
      setErrorMessage("Please upload a clear child photo to continue.");
      return;
    }
    if (!trimmedChild) {
      setErrorMessage("Please enter your child's name or nickname.");
      return;
    }
    if (!Number.isFinite(numericAge) || numericAge < 0 || numericAge > 18 || childAge.trim() === '') {
      setErrorMessage("Please enter your child's age between 0 and 18.");
      return;
    }
    if (!aadhaarDocUrl && !aadhaarDocName) {
      setErrorMessage('Please upload your Aadhaar or government ID to submit for review.');
      return;
    }
    if (!birthCertUrl && !birthCertName) {
      setErrorMessage("Please upload either your child's Aadhaar Card or Birth Certificate.");
      return;
    }
    if (!slaAccepted) {
      const msg = 'Please tick to accept the Service Level Agreement (SLA) Compliance before submitting.';
      setSlaError(msg);
      setErrorMessage(msg);
      return;
    }
    setSlaError('');

    setSubmitting(true);
    try {
      const locItem =
        BANGALORE_LOCALITIES_GPS.find((b) => b.name === neighbourhood) ||
        BANGALORE_LOCALITIES_GPS[0];

      saveLocalityPreference({
        name: locItem.name,
        pincode: locItem.pincode,
        city: locItem.city,
        state: locItem.state || 'Karnataka',
        country: locItem.country || 'India',
        lat: locItem.lat,
        lng: locItem.lng,
        isAutoCaptured: false,
        detectionMethod: 'manual',
      });

      const nowIso = new Date().toISOString();
      const maskedAadhaar =
        aadhaarLast4.replace(/\D/g, '').length === 4
          ? `XXXX-XXXX-${aadhaarLast4.replace(/\D/g, '')}`
          : userProfile.aadhaarNumber || undefined;

      // IMPORTANT: Never self-set VERIFIED or aadhaarVerified=true on client.
      const updatedProfile: ExpressChildProfile = {
        ...userProfile,
        parentName: trimmedParent,
        childName: trimmedChild,
        childAge: numericAge,
        childGender,
        gradeLevel: inferGradeLevelFromAge(numericAge),
        neighbourhood: locItem.name,
        city: locItem.city,
        state: locItem.state || 'Karnataka',
        pincode: locItem.pincode,
        location: {
          lat: userProfile.location?.lat || locItem.lat,
          lng: userProfile.location?.lng || locItem.lng,
          address: `${locItem.name}, ${locItem.city}, ${locItem.pincode}`,
        },
        locationSharing: userProfile.locationSharing || LocationSharing.APPROXIMATE,
        photoUrl: parentPhotoUrl || userProfile.photoUrl || '',
        parentPhotoUrl: parentPhotoUrl || userProfile.parentPhotoUrl || '',
        childPhotoUrl: childPhotoUrl || userProfile.childPhotoUrl || '',
        aadhaarDocUrl: aadhaarDocUrl || userProfile.aadhaarDocUrl,
        aadhaarDocName: aadhaarDocName || userProfile.aadhaarDocName,
        aadhaarDocSize: aadhaarDocSize || userProfile.aadhaarDocSize,
        aadhaarNumber: maskedAadhaar,
        childIdentityDocType,
        childBirthCertificateUrl: birthCertUrl || userProfile.childBirthCertificateUrl || userProfile.birthCertificateDocUrl,
        childBirthCertificateName: birthCertName || userProfile.childBirthCertificateName || userProfile.birthCertificateDocName,
        childBirthCertificateSize: birthCertSize || userProfile.childBirthCertificateSize || userProfile.birthCertificateDocSize,
        birthCertificateDocUrl: birthCertUrl || userProfile.childBirthCertificateUrl || userProfile.birthCertificateDocUrl,
        birthCertificateDocName: birthCertName || userProfile.childBirthCertificateName || userProfile.birthCertificateDocName,
        birthCertificateDocSize: birthCertSize || userProfile.childBirthCertificateSize || userProfile.birthCertificateDocSize,
        verificationStatus: VerificationStatus.PENDING,
        aadhaarVerified: false,
        kycSubmitted: true,
        kycSubmittedAt: nowIso,
        kycStatus: 'pending',
        kycSkipped: false,
        profileComplete: true,
        slaAccepted: true,
        slaAcceptedAt: userProfile.slaAcceptedAt || nowIso,
        slaType: userProfile.slaType || 'Parent & Family Community SLA',
        slaVersion: '2026-v2.1',
        updatedAt: nowIso,
      };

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
        // ignore
      }

      // 2. Sync to backend register API
      void fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedProfile),
      }).catch(() => {});

      // 3. Persist to Firestore under owner UID respecting security rules
      if (!auth.currentUser) {
        try {
          await Promise.race([
            signInAnonymously(auth),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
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
        } catch (fsErr) {
          console.debug('Playmates KYC Firestore write note:', fsErr);
        }
      }

      setSuccessNote('Submitted! Our safety team will review and unlock Playmates shortly.');
      setEditingDocs(false);
      onProfileUpdated(updatedProfile);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not submit verification. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const openExploreButtons = (
    <div className="pt-3 border-t border-slate-100 space-y-2.5">
      <p className="text-[11px] font-medium text-slate-500 text-center">
        While Playmates is locked, these sections are open right now:
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={onNavigateToParks}
          className="px-3 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100/80 text-teal-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Trees className="w-3.5 h-3.5" />
          <span>Parks</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('events')}
          className="px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 text-amber-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Events</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('store')}
          className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100/80 text-rose-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Shop</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('swap_rent')}
          className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Repeat2 className="w-3.5 h-3.5" />
          <span>Swap/Rent</span>
        </button>
      </div>
    </div>
  );

  // 3-step horizontal progress indicator
  const stepTwoDone = isPending && !editingDocs;
  const stepper = (
    <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-100">
      <div className="grid grid-cols-3 gap-2 relative">
        <div className="absolute top-3.5 left-[17%] right-[17%] h-0.5 bg-slate-200">
          <div
            className="h-full bg-teal-600 transition-all duration-300"
            style={{ width: stepTwoDone ? '50%' : '15%' }}
          />
        </div>

        <div className="flex flex-col items-center text-center relative z-10">
          <div className="w-7 h-7 rounded-full bg-teal-600 text-white flex items-center justify-center text-xs font-bold">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-semibold text-slate-900 mt-1.5">Signed in</span>
        </div>

        <div className="flex flex-col items-center text-center relative z-10">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
              stepTwoDone
                ? 'bg-amber-500 text-white'
                : 'bg-rose-600 text-white ring-4 ring-rose-100'
            }`}
          >
            {stepTwoDone ? <Clock className="w-3.5 h-3.5" /> : '2'}
          </div>
          <span className="text-[11px] font-semibold text-slate-900 mt-1.5">
            {stepTwoDone ? 'Under review' : 'Child & KYC'}
          </span>
        </div>

        <div className="flex flex-col items-center text-center relative z-10">
          <div className="w-7 h-7 rounded-full bg-white border-2 border-slate-200 text-slate-400 flex items-center justify-center text-xs font-bold">
            3
          </div>
          <span className="text-[11px] font-medium text-slate-500 mt-1.5">Approved</span>
        </div>
      </div>
    </div>
  );

  return (
    <div
      id="playmates-kyc-gate"
      className="w-full max-w-2xl mx-auto my-4 sm:my-6 bg-white rounded-3xl border border-slate-200/80 shadow-md overflow-hidden text-left"
    >
      {onBackToPreviews && (
        <div className="px-6 py-2.5 bg-amber-50/80 border-b border-amber-200/70 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-700">Previewing via verified parent invite</span>
          <button
            type="button"
            onClick={onBackToPreviews}
            className="font-semibold text-rose-700 hover:text-rose-800 underline underline-offset-2 cursor-pointer"
          >
            Back to locked previews
          </button>
        </div>
      )}
      {stepper}

      {isPending && !editingDocs ? (
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6 text-amber-600" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Verification Under Review
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Thanks for keeping Vernunt safe for kids. Our team is checking your child profile and ID document. Playmates will unlock automatically as soon as your profile is approved.
              </p>
            </div>
          </div>

          {successNote && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successNote}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-100 text-xs">
            <div>
              <span className="text-slate-400 block mb-0.5">Child</span>
              <span className="font-semibold text-slate-900">
                {userProfile.childName || 'Added'}
                {userProfile.childAge > 0 ? ` · ${userProfile.childAge} yrs` : ''}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Area</span>
              <span className="font-semibold text-slate-900">
                {userProfile.neighbourhood || initialArea}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Document</span>
              <span className="font-semibold text-slate-900 truncate block">
                {userProfile.aadhaarDocName || 'ID submitted'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <span>Status: Pending admin approval</span>
            </span>
            <button
              type="button"
              onClick={() => setEditingDocs(true)}
              className="font-semibold text-slate-700 hover:text-rose-700 underline underline-offset-2 cursor-pointer"
            >
              Update details or document
            </button>
          </div>

          {openExploreButtons}
        </div>
      ) : (
        <form onSubmit={handleSubmitKyc} className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                Quick check to unlock Playmates
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                For child safety, only verified parents can browse and message in Playmates. Your area is already filled in.
              </p>
            </div>
          </div>

          {isRejected && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <span className="font-bold block">Verification needs an update</span>
                <span>
                  {userProfile.kycRejectionReason ||
                    'Please upload a clearer photo of your government ID and resubmit.'}
                </span>
              </div>
            </div>
          )}

          {/* Mandatory Parent & Child Photos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                parentPhotoUrl
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-rose-50/40 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {parentPhotoUrl ? (
                  <img
                    src={parentPhotoUrl}
                    alt="Parent profile"
                    className="w-11 h-11 rounded-full object-cover border border-white shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-700 font-bold text-sm flex items-center justify-center shrink-0">
                    {(parentName || userProfile.parentName || 'P').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    Parent photo <span className="text-rose-500">*</span>
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {parentPhotoUrl ? 'Photo added' : 'Required to continue'}
                  </p>
                </div>
              </div>
              <label className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shrink-0 transition">
                <Camera className="w-3.5 h-3.5" />
                <span>{parentPhotoUrl ? 'Change' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0] || null, 'photo')}
                />
              </label>
            </div>

            <div
              className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                childPhotoUrl
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-rose-50/40 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {childPhotoUrl ? (
                  <img
                    src={childPhotoUrl}
                    alt="Child profile"
                    className="w-11 h-11 rounded-full object-cover border border-white shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 font-bold text-sm flex items-center justify-center shrink-0">
                    {(childName || userProfile.childName || 'C').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    Child photo <span className="text-rose-500">*</span>
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {childPhotoUrl ? 'Photo added' : 'Required to continue'}
                  </p>
                </div>
              </div>
              <label className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shrink-0 transition">
                <Camera className="w-3.5 h-3.5" />
                <span>{childPhotoUrl ? 'Change' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0] || null, 'child_photo')}
                />
              </label>
            </div>
          </div>

          {/* Parent Name & Area */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Your name
              </label>
              <input
                type="text"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="Parent full name"
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm text-slate-900 outline-hidden transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-600" />
                  <span>Area (auto-filled)</span>
                </span>
              </label>
              <select
                value={neighbourhood}
                onChange={(e) => setNeighbourhood(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-400 rounded-xl text-sm text-slate-900 outline-hidden cursor-pointer"
              >
                {BANGALORE_LOCALITIES_GPS.map((loc) => (
                  <option key={loc.name} value={loc.name}>
                    {loc.name} ({loc.pincode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Child Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Child name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder="e.g. Aarav"
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm text-slate-900 outline-hidden transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Child age (yrs) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                max={18}
                step={1}
                value={childAge}
                onChange={(e) => setChildAge(e.target.value)}
                placeholder="e.g. 5"
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm text-slate-900 outline-hidden transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gender (optional)
              </label>
              <select
                value={childGender}
                onChange={(e) => setChildGender(e.target.value as 'Boy' | 'Girl' | 'Other')}
                className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-sm text-slate-900 outline-hidden cursor-pointer"
              >
                <option value="Other">Prefer not to say</option>
                <option value="Boy">Boy</option>
                <option value="Girl">Girl</option>
              </select>
            </div>
          </div>

          {/* KYC Uploads */}
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="p-3.5 rounded-2xl border-2 border-dashed border-slate-200 hover:border-rose-300 bg-slate-50/70 hover:bg-rose-50/30 transition cursor-pointer flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Parent Aadhaar / ID <span className="text-rose-500">*</span>
                  </span>
                  {aadhaarDocName ? (
                    <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </div>
                <span className="text-[11px] text-slate-500 truncate">
                  {aadhaarDocName || 'Image or PDF (max 3 MB)'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0] || null, 'aadhaar')}
                />
              </label>

              <div className="p-3.5 rounded-2xl border-2 border-dashed border-slate-200 hover:border-teal-300 bg-slate-50/70 transition flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Child Aadhaar OR Birth Certificate <span className="text-rose-600">*</span>
                  </span>
                  {birthCertName ? (
                    <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-white rounded-lg border border-slate-200">
                  {(['Birth Certificate', 'Child Aadhaar Card'] as const).map((docOption) => (
                    <button
                      key={docOption}
                      type="button"
                      onClick={() => setChildIdentityDocType(docOption)}
                      className={`py-1 px-2 text-[10px] font-bold rounded-md transition cursor-pointer ${
                        childIdentityDocType === docOption
                          ? 'bg-teal-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {docOption}
                    </button>
                  ))}
                </div>
                <label className="cursor-pointer flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-teal-400 transition">
                  <span className="text-[11px] text-slate-600 truncate">
                    {birthCertName || `Upload ${childIdentityDocType} (max 3 MB)`}
                  </span>
                  <span className="text-[10px] font-bold text-teal-700 shrink-0">
                    {birthCertName ? 'Replace' : 'Browse'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0] || null, 'birth_cert')}
                  />
                </label>
              </div>
            </div>

            <div className="max-w-[220px]">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Last 4 digits of Aadhaar (optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={aadhaarLast4}
                onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g. 4821"
                className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 focus:border-rose-400 rounded-xl text-xs font-mono text-slate-900 outline-hidden"
              />
            </div>
          </div>

          <SlaComplianceCheckbox
            id="playmates-kyc-sla-checkbox"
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

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="submit"
              id="btn-submit-playmates-kyc"
              disabled={submitting}
              className="flex-1 min-h-[46px] px-5 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Submitting for review...</span>
                </>
              ) : (
                <>
                  <span>Submit for Playmates Review</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            {isPending && (
              <button
                type="button"
                onClick={() => setEditingDocs(false)}
                className="px-4 py-3 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          {openExploreButtons}
        </form>
      )}
    </div>
  );
};

export default PlaymatesKycGate;
