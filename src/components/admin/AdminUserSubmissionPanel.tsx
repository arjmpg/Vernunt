import React, { useMemo } from 'react';
import {
  Eye,
  FileText,
  User,
  Baby,
  Users,
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  Image as ImageIcon,
  Clock
} from 'lucide-react';
import type { ChildProfile } from '../../types.ts';
import { isSyntheticPlaceholderEmail } from '../../utils/contactValidation.ts';

interface InspectDocPayload {
  title: string;
  url?: string;
  fileName?: string;
  docType?: string;
  docSize?: number;
  userId?: string;
  userName?: string;
  userEmail?: string;
  address?: string;
}

interface AdminUserSubmissionPanelProps {
  user: ChildProfile;
  onInspectDocument: (payload: InspectDocPayload) => void;
}

interface DiscoveredFile {
  id: string;
  label: string;
  fileName: string;
  url?: string;
  docType: string;
  docSize?: number;
  accent: 'teal' | 'blue' | 'purple' | 'amber' | 'rose' | 'slate';
}

const ACCENT_STYLES: Record<DiscoveredFile['accent'], { bg: string; border: string; badge: string; btn: string }> = {
  teal: {
    bg: 'bg-teal-50/70',
    border: 'border-teal-200',
    badge: 'bg-teal-100 text-teal-800',
    btn: 'bg-teal-700 hover:bg-teal-800'
  },
  blue: {
    bg: 'bg-blue-50/70',
    border: 'border-blue-200',
    badge: 'bg-blue-100 text-blue-800',
    btn: 'bg-blue-700 hover:bg-blue-800'
  },
  purple: {
    bg: 'bg-purple-50/70',
    border: 'border-purple-200',
    badge: 'bg-purple-100 text-purple-800',
    btn: 'bg-purple-700 hover:bg-purple-800'
  },
  amber: {
    bg: 'bg-amber-50/70',
    border: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-800',
    btn: 'bg-amber-700 hover:bg-amber-800'
  },
  rose: {
    bg: 'bg-rose-50/70',
    border: 'border-rose-200',
    badge: 'bg-rose-100 text-rose-800',
    btn: 'bg-rose-700 hover:bg-rose-800'
  },
  slate: {
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    badge: 'bg-slate-200 text-slate-700',
    btn: 'bg-slate-700 hover:bg-slate-800'
  }
};

const humanizeKey = (key: string): string =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\burl\b|\bdoc\b/gi, (m) => (m.toLowerCase() === 'url' ? '' : 'Document'))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());

const isRenderableFileUrl = (v: unknown): v is string => {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  return s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/uploads/') || s.startsWith('data:');
};

const isImageUrl = (url?: string, fileName?: string): boolean => {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  if (url.startsWith('data:application/pdf')) return false;
  const probe = `${url} ${fileName || ''}`.toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|avif)(\?|$|\s)/.test(probe);
};

const formatValue = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) {
    const primitives = v.filter(x => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean');
    return primitives.map(String).filter(Boolean).join(', ');
  }
  return '';
};

const STANDARD_KEYS = new Set([
  'id', 'parentName', 'childName', 'childAge', 'ageUnit', 'childGender', 'gradeLevel',
  'playStyle', 'bio', 'interests', 'preferredActivities', 'generalAvailability',
  'childPrivacySetting', 'email', 'emailVerified', 'phoneNumber', 'phone', 'phoneVerified',
  'userRole', 'parentGender', 'parentProfession', 'motherTongue', 'languagesKnown',
  'religion', 'caste', 'parentsIncome', 'apartmentCommunityName',
  'currentAddress', 'permanentAddress', 'isSameAddress', 'location', 'locationSharing',
  'verificationStatus', 'aadhaarNumber', 'aadhaarVerified', 'aadhaarDocUrl', 'aadhaarDocName', 'aadhaarDocSize',
  'childBirthCertificateUrl', 'childBirthCertificateName', 'childBirthCertificateSize',
  'birthCertificateDocUrl', 'birthCertificateDocName', 'birthCertificateDocSize', 'childIdentityDocType',
  'addressProofDocUrl', 'addressProofDocName', 'addressProofDocType', 'addressProofDocSize',
  'idDocUrl', 'idDocumentName', 'companyDocUrl', 'companyDocName',
  'businessType', 'hostingEntityType', 'entityRegistrationDetails', 'kycDocuments',
  'companyName', 'companyRegNumber', 'companyWebsite', 'repDesignation', 'hostCategory', 'hostingSpecialties',
  'licenseDocUrl', 'licenseDocName', 'policeDocUrl', 'policeDocName',
  'parentPhotoUrl', 'childPhotoUrl', 'photoUrl', 'selfiePhotoUrl',
  'babysittingPhotos', 'daycareFacilityPhotos', 'facilityPhotos',
  'ipAddress', 'capturedLat', 'capturedLng', 'capturedLocationInfo', 'capturedAt',
  'createdAt', 'registeredAt', 'updatedAt', 'slaAccepted', 'slaAcceptedAt', 'slaType', 'slaVersion',
  'kycSubmitted', 'kycSubmittedAt', 'kycSkipped', 'kycStatus', 'kycVerifiedAt', 'kycRejectionReason',
  'kycReuploadRequestedAt', 'kycReuploadDocType', 'kycReuploadReason',
  'missingFieldsRequestedAt', 'missingFieldsRequested', 'missingFieldsNote',
  'facialAuditRequired', 'faceVerificationStatus', 'faceVerificationScore', 'faceVerificationTimestamp',
  'stepAPhotoSource', 'digilockerVerified', 'digilockerIssuedName', 'digilockerMaskedAadhaar',
  'digilockerDocUri', 'digilockerTxnId', 'digilockerAddress', 'verificationMethod',
  'isBlocked', 'isLocked', 'hostApprovalStatus', 'isApprovedEventHost', 'hostRejectionReason',
  'businessListingModel', 'businessSubscriptionActive', 'businessSubscriptionPlan',
  'businessSubscriptionExpiryDate', 'businessCommissionRate',
  'instagramUrl', 'youtubeUrl', 'websiteUrl', 'linkedinUrl',
  'fcmToken', 'pushToken', 'passwordHash', 'salt', 'otp', 'otpHash'
]);

export const AdminUserSubmissionPanel: React.FC<AdminUserSubmissionPanelProps> = ({
  user,
  onInspectDocument
}) => {
  const anyUser = user as ChildProfile & Record<string, any>;

  const birthCertUrl = user.childBirthCertificateUrl || user.birthCertificateDocUrl || anyUser.birthCertUrl || '';
  const birthCertName = user.childBirthCertificateName || user.birthCertificateDocName || anyUser.birthCertName || '';
  const birthCertSize = user.childBirthCertificateSize || user.birthCertificateDocSize || undefined;
  const childDocTypeLabel =
    user.childIdentityDocType === 'Child Aadhaar Card' ? 'Child Aadhaar Card' : 'Birth Certificate';

  const isHostOrVendor =
    user.userRole === 'Event Organizer' ||
    user.userRole === 'Vendor' ||
    Boolean(anyUser.businessType) ||
    Boolean(anyUser.hostingEntityType) ||
    Boolean(anyUser.entityRegistrationDetails) ||
    Boolean(anyUser.kycDocuments);

  const entityTypeDisplay = String(anyUser.businessType || anyUser.hostingEntityType || '').trim();
  const entityStatutoryEntries = useMemo(() => {
    const raw = anyUser.entityRegistrationDetails;
    if (!raw || typeof raw !== 'object') return [] as Array<{ key: string; label: string; value: string }>;
    return Object.entries(raw)
      .map(([k, v]) => ({ key: k, label: humanizeKey(k), value: formatValue(v) }))
      .filter((e) => Boolean(e.value));
  }, [anyUser]);

  const entityKycDocEntries = useMemo(() => {
    const raw = anyUser.kycDocuments;
    if (!raw || typeof raw !== 'object') return [] as Array<{ id: string; label: string; fileName: string; fileSizeKB?: number; dataUrl?: string; docId?: string; uploadedAt?: string; isPlaceholder?: boolean }>;
    return Object.entries(raw)
      .filter(([, docVal]) => docVal && typeof docVal === 'object' && (docVal as any).fileName)
      .map(([docId, docVal]) => {
        const d = docVal as any;
        const rawCandidates = [d.fileUrl, d.dataUrl, d.url];
        const validUrl = rawCandidates.find(
          (v) => typeof v === 'string' && v.trim() && v.trim() !== 'stored_on_verified_upload'
        ) as string | undefined;
        const wasTruncated =
          !validUrl &&
          rawCandidates.some((v) => typeof v === 'string' && v.trim() === 'stored_on_verified_upload');
        return {
          id: docId,
          label: humanizeKey(d.label || docId),
          fileName: String(d.fileName || docId),
          fileSizeKB: typeof d.fileSizeKB === 'number' ? d.fileSizeKB : undefined,
          dataUrl: validUrl ? validUrl.trim() : undefined,
          docId: typeof d.docId === 'string' ? d.docId : (typeof d.documentId === 'string' ? d.documentId : undefined),
          uploadedAt: typeof d.uploadedAt === 'string' ? d.uploadedAt : undefined,
          isPlaceholder: wasTruncated,
        };
      });
  }, [anyUser]);

  const extraDocs = useMemo<DiscoveredFile[]>(() => {
    const docs: DiscoveredFile[] = [];

    if (anyUser.licenseDocUrl || anyUser.licenseDocName) {
      docs.push({
        id: 'license',
        label: 'License / Facility Registration Certificate',
        fileName: anyUser.licenseDocName || 'License_Document',
        url: anyUser.licenseDocUrl,
        docType: 'License Certificate',
        accent: 'blue'
      });
    }

    if (anyUser.policeDocUrl || anyUser.policeDocName) {
      docs.push({
        id: 'police',
        label: 'Police Verification Certificate',
        fileName: anyUser.policeDocName || 'Police_Verification_Cert',
        url: anyUser.policeDocUrl,
        docType: 'Police Verification Certificate',
        accent: 'rose'
      });
    }

    // Collect photo arrays (babysitting, facility, daycare, portfolio)
    const photoArrayKeys = ['babysittingPhotos', 'daycareFacilityPhotos', 'facilityPhotos', 'portfolioImages', 'venuePhotos'];
    photoArrayKeys.forEach((arrKey) => {
      const arr = anyUser[arrKey];
      if (Array.isArray(arr)) {
        arr.forEach((url, idx) => {
          if (isRenderableFileUrl(url)) {
            docs.push({
              id: `${arrKey}_${idx}`,
              label: `${humanizeKey(arrKey)} #${idx + 1}`,
              fileName: `${arrKey}_${idx + 1}.jpg`,
              url,
              docType: humanizeKey(arrKey),
              accent: 'purple'
            });
          }
        });
      }
    });

    // Auto-discover any other uploaded file / doc URL not already handled
    Object.entries(anyUser).forEach(([key, val]) => {
      if (STANDARD_KEYS.has(key)) return;
      if (photoArrayKeys.includes(key)) return;
      if (/(doc|url|file|cert|license|proof|photo|image)/i.test(key) && isRenderableFileUrl(val)) {
        docs.push({
          id: `auto_${key}`,
          label: humanizeKey(key),
          fileName: anyUser[key.replace(/Url$/i, 'Name')] || humanizeKey(key),
          url: val,
          docType: humanizeKey(key),
          accent: 'slate'
        });
      }
    });

    return docs;
  }, [anyUser]);

  const extraUpdatedFields = useMemo(() => {
    const entries: Array<{ key: string; label: string; value: string }> = [];
    Object.entries(anyUser).forEach(([key, val]) => {
      if (STANDARD_KEYS.has(key)) return;
      if (/(doc|url|file|cert|license|proof|photo|image|token|hash|secret|password|otp)/i.test(key)) return;
      const formatted = formatValue(val);
      if (!formatted || formatted.length > 300) return;
      if (formatted.startsWith('data:')) return;
      entries.push({ key, label: humanizeKey(key), value: formatted });
    });
    return entries;
  }, [anyUser]);

  const realEmail = !isSyntheticPlaceholderEmail(user.email);

  const renderFieldCell = (label: string, value: string, options?: { warning?: string; badge?: string }) => (
    <div key={label} className="bg-white border border-slate-200 rounded-xs p-2 space-y-0.5 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[9.5px] font-bold text-[#646970] uppercase tracking-wider truncate">{label}</span>
        {options?.badge && (
          <span className="text-[8.5px] font-black uppercase px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 shrink-0">
            {options.badge}
          </span>
        )}
      </div>
      {value ? (
        <span className="text-[11px] font-semibold text-[#1d2327] block break-words leading-snug">
          {value}
        </span>
      ) : (
        <span className="text-[10.5px] italic text-slate-400 block">Not provided</span>
      )}
      {options?.warning && (
        <span className="text-[9.5px] font-bold text-amber-800 block">{options.warning}</span>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Child Identity Proof: Child Aadhaar Card OR Birth Certificate */}
      <div className="p-3.5 bg-teal-50/80 border border-teal-200 rounded-xs space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 font-bold text-teal-950 text-xs">
            <FileText className="w-4 h-4 text-teal-700" />
            <span>Child&apos;s Identity Proof ({childDocTypeLabel})</span>
          </div>
          {birthCertUrl || birthCertName ? (
            <span className="bg-teal-100 text-teal-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
              Uploaded • {childDocTypeLabel}
            </span>
          ) : (
            <span className="bg-amber-100 text-amber-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
              Not Uploaded (Aadhaar or Birth Cert)
            </span>
          )}
        </div>

        {birthCertUrl || birthCertName ? (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3 border border-teal-200 rounded-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {isImageUrl(birthCertUrl, birthCertName) ? (
                <img
                  src={birthCertUrl}
                  alt={`${childDocTypeLabel} preview`}
                  className="w-12 h-12 rounded-xs object-cover border border-teal-300 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-12 h-12 rounded-xs bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <span className="font-bold text-[#1d2327] block text-xs truncate max-w-[240px]">
                  {birthCertName || childDocTypeLabel}
                </span>
                <span className="text-[10px] text-[#646970] block">
                  {birthCertSize ? `${Math.max(1, Math.round(birthCertSize / 1024))} KB • ${childDocTypeLabel}` : childDocTypeLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onInspectDocument({
                  title: `Child's ${childDocTypeLabel}`,
                  url: birthCertUrl || undefined,
                  fileName: birthCertName || childDocTypeLabel,
                  docType: childDocTypeLabel,
                  docSize: birthCertSize,
                  userId: user.id,
                  userName: user.parentName,
                  userEmail: user.email,
                  address: user.currentAddress || user.location?.address
                });
              }}
              className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xs font-bold text-[10.5px] flex items-center gap-1 transition cursor-pointer shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View {childDocTypeLabel}</span>
            </button>
          </div>
        ) : (
          <p className="text-[10.5px] text-[#646970] italic">
            No Child Aadhaar Card or Birth Certificate uploaded yet.
          </p>
        )}
      </div>

      {/* Host / Vendor Entity Type, Statutory Registration Numbers & ALL Uploaded Entity KYC Documents */}
      {isHostOrVendor && (
        <div className="p-3.5 bg-amber-50/75 border border-amber-300 rounded-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 font-bold text-amber-950 text-xs">
              <Briefcase className="w-4 h-4 text-amber-700" />
              <span>Entity Type &amp; Submitted Host / Partner KYC Documents</span>
            </div>
            <span className="bg-amber-200 text-amber-950 font-black text-[9.5px] px-2 py-0.5 rounded-full uppercase">
              {entityTypeDisplay || 'Not Specified'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {renderFieldCell('Entity Type / Legal Constitution', entityTypeDisplay)}
            {renderFieldCell('Organization / Studio Name', formatValue(anyUser.companyName))}
            {renderFieldCell('Category / Specialties', formatValue(anyUser.hostCategory || anyUser.hostingSpecialties))}
            {renderFieldCell('Primary Reg / GST / PAN', formatValue(anyUser.companyRegNumber))}
            {renderFieldCell('Website', formatValue(anyUser.companyWebsite))}
            {renderFieldCell('Representative Designation', formatValue(anyUser.repDesignation))}
            {entityStatutoryEntries.map((entry) => renderFieldCell(entry.label, entry.value))}
          </div>

          {entityKycDocEntries.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {entityKycDocEntries.map((doc) => {
                const isImg = isImageUrl(doc.dataUrl, doc.fileName);
                return (
                  <div key={doc.id} className="bg-white border border-amber-200 rounded-xs p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isImg && doc.dataUrl ? (
                        <img
                          src={doc.dataUrl}
                          alt={doc.label}
                          className="w-10 h-10 rounded-xs object-cover border border-amber-300 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xs bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="text-[10.5px] font-bold text-[#1d2327] block truncate">{doc.label}</span>
                        <span className="text-[9.5px] text-[#646970] block truncate">
                          {doc.fileName}{doc.fileSizeKB ? ` (${doc.fileSizeKB} KB)` : ''}
                        </span>
                        {doc.dataUrl ? (
                          <span className="text-[9px] font-bold text-emerald-700 block">
                            ✓ Cloud Document Available
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold text-amber-700 block">
                            {doc.isPlaceholder ? '⚠ Legacy upload — click View to request re-upload' : '⚠ Checking cloud backup...'}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onInspectDocument({
                          title: `${entityTypeDisplay || 'Host'} — ${doc.label}`,
                          url: doc.dataUrl,
                          fileName: doc.fileName,
                          docType: doc.label,
                          docSize: doc.fileSizeKB ? doc.fileSizeKB * 1024 : undefined,
                          userId: user.id,
                          userName: user.parentName,
                          userEmail: user.email,
                          address: user.currentAddress || user.location?.address
                        })
                      }
                      className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-xs font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[10.5px] italic text-amber-900/80">
              No structured entity KYC files attached yet (check Additional Uploaded Files or Aadhaar/ID sections below).
            </p>
          )}
        </div>
      )}

      {/* Any Other Uploaded Documents / Facility Photos / Auto-discovered Files */}
      {extraDocs.length > 0 && (
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-[#1d2327] text-xs">
              <ImageIcon className="w-4 h-4 text-slate-600" />
              <span>Additional Uploaded Files &amp; Photos ({extraDocs.length})</span>
            </div>
            <span className="bg-slate-200 text-slate-700 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
              All Visible
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {extraDocs.map((doc) => {
              const s = ACCENT_STYLES[doc.accent];
              const isImg = isImageUrl(doc.url, doc.fileName);
              return (
                <div key={doc.id} className={`${s.bg} border ${s.border} rounded-xs p-2.5 flex items-center justify-between gap-2`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {isImg && doc.url ? (
                      <img
                        src={doc.url}
                        alt={doc.label}
                        className="w-10 h-10 rounded-xs object-cover border border-slate-300 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className={`w-10 h-10 rounded-xs ${s.badge} flex items-center justify-center shrink-0`}>
                        <FileText className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="text-[10.5px] font-bold text-[#1d2327] block truncate">{doc.label}</span>
                      <span className="text-[9.5px] text-[#646970] block truncate">{doc.fileName}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onInspectDocument({
                        title: doc.label,
                        url: doc.url,
                        fileName: doc.fileName,
                        docType: doc.docType,
                        docSize: doc.docSize,
                        userId: user.id,
                        userName: user.parentName,
                        userEmail: user.email,
                        address: user.currentAddress || user.location?.address
                      });
                    }}
                    className={`px-2.5 py-1 ${s.btn} text-white rounded-xs font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer shrink-0`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>View</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Complete Submitted Profile Fields Snapshot */}
      <div className="p-3.5 bg-[#f6f7f7] border border-[#c3c4c7] rounded-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-[#1d2327] text-xs">
            <User className="w-4 h-4 text-slate-700" />
            <span>All Submitted Profile Details &amp; Updated Fields</span>
          </div>
          {user.updatedAt && (
            <span className="text-[9.5px] text-[#646970] inline-flex items-center gap-1 font-mono">
              <Clock className="w-3 h-3" />
              Updated: {new Date(user.updatedAt).toLocaleString()}
            </span>
          )}
        </div>

        {/* Contact & Account */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Parent &amp; Contact Information
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {renderFieldCell('Parent Full Name', formatValue(user.parentName))}
            {renderFieldCell(
              'Email Address',
              realEmail ? formatValue(user.email) : '',
              {
                badge: realEmail && user.emailVerified ? 'Verified' : undefined,
                warning: !realEmail ? (user.email ? 'Placeholder only — ask for real email' : undefined) : undefined
              }
            )}
            {renderFieldCell(
              'Mobile Number',
              formatValue(user.phoneNumber || anyUser.phone),
              { badge: user.phoneVerified ? 'OTP Verified' : undefined }
            )}
            {renderFieldCell('Account Role', formatValue(user.userRole || 'Parent'))}
            {renderFieldCell('Parent Gender / Role', formatValue(user.parentGender))}
            {renderFieldCell('Apartment / Community', formatValue(user.apartmentCommunityName))}
          </div>
        </div>

        {/* Child Information */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Baby className="w-3 h-3 text-amber-600" />
            Child Profile Details
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {renderFieldCell('Child Name', formatValue(user.childName))}
            {renderFieldCell(
              'Child Age',
              user.childAge && user.childAge > 0 ? `${user.childAge} ${user.ageUnit || 'years'}` : ''
            )}
            {renderFieldCell('Child Gender', formatValue(user.childGender))}
            {renderFieldCell('Grade / Class', formatValue(user.gradeLevel))}
            {renderFieldCell('Play Style', formatValue(user.playStyle))}
            {renderFieldCell('Child Privacy Setting', formatValue(user.childPrivacySetting))}
            {renderFieldCell('Interests', formatValue(user.interests))}
            {renderFieldCell('Preferred Activities', formatValue(user.preferredActivities))}
            {renderFieldCell('Availability', formatValue(user.generalAvailability))}
          </div>
          {user.bio && (
            <div className="bg-white border border-slate-200 rounded-xs p-2">
              <span className="text-[9.5px] font-bold text-[#646970] uppercase tracking-wider block">Bio / About</span>
              <p className="text-[11px] text-[#1d2327] leading-snug mt-0.5 whitespace-pre-wrap">{user.bio}</p>
            </div>
          )}
        </div>

        {/* Optional Family Matching Preferences */}
        {(user.parentProfession || user.motherTongue || (user.languagesKnown && user.languagesKnown.length > 0) || user.religion || user.caste || user.parentsIncome) && (
          <div className="space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Users className="w-3 h-3 text-indigo-600" />
              Family Matching Preferences (Optional)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {renderFieldCell('Profession', formatValue(user.parentProfession))}
              {renderFieldCell('Mother Tongue', formatValue(user.motherTongue))}
              {renderFieldCell('Languages Known', formatValue(user.languagesKnown))}
              {renderFieldCell('Religion', formatValue(user.religion))}
              {renderFieldCell('Caste / Community', formatValue(user.caste))}
              {renderFieldCell('Household Income', formatValue(user.parentsIncome))}
            </div>
          </div>
        )}

        {/* Extra Role-Specific / Recently Updated Fields */}
        {extraUpdatedFields.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Briefcase className="w-3 h-3 text-slate-600" />
              Additional Role &amp; Updated Fields ({extraUpdatedFields.length})
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {extraUpdatedFields.map((entry) => renderFieldCell(entry.label, entry.value))}
            </div>
          </div>
        )}

        {!realEmail && (
          <div className="p-2 bg-amber-50 border border-amber-300 rounded-xs flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-900">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>No real email address is stored on this profile yet. Click &quot;Request Missing Fields&quot; to add their real email and notify them.</span>
          </div>
        )}
      </div>
    </div>
  );
};
