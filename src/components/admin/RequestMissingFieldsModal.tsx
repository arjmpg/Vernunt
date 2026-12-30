import React, { useMemo, useState } from 'react';
import {
  X,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Copy,
  Send,
  RefreshCw,
  ClipboardList,
  Trash2
} from 'lucide-react';
import { authFetch } from '../../utils/adminAuthHeaders.ts';
import { getRealEmail, isSyntheticPlaceholderEmail, isValidRealEmail } from '../../utils/contactValidation.ts';
import type { ChildProfile } from '../../types.ts';
import type { VendorProfile } from '../../types/vendor.ts';

export type MissingFieldEntityType =
  | 'parent'
  | 'host'
  | 'vendor'
  | 'daycare'
  | 'specialist'
  | 'influencer';

export interface MissingFieldItem {
  key: string;
  label: string;
  category: string;
  isCurrentlyMissing: boolean;
  status: 'missing' | 'reupload';
  note: string;
  isCustom?: boolean;
}

export interface RequestMissingFieldsResult {
  to: string;
  count: number;
  requestedAt: string;
  fields: Array<{ key: string; label: string; status: 'missing' | 'reupload'; note?: string }>;
  customNote?: string;
  actionUrl?: string;
  logId?: string;
}

interface RequestMissingFieldsModalProps {
  entityType: MissingFieldEntityType;
  user?: ChildProfile | null;
  vendor?: VendorProfile | null;
  onClose: () => void;
  onSent?: (result: RequestMissingFieldsResult) => void;
  onViewEmailLogs?: (logId?: string) => void;
}

const isBlank = (v: unknown): boolean => {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  return false;
};

const isPlaceholderAvatar = (url?: string): boolean => {
  if (!url || !url.trim()) return true;
  return /ui-avatars\.com|placeholder/i.test(url);
};

export function inferUserEntityType(user: ChildProfile): MissingFieldEntityType {
  const role = String(user.userRole || 'Parent').trim();
  if (role === 'Event Organizer' || user.hostApprovalStatus === 'pending') return 'host';
  if (role === 'Daycare Center') return 'daycare';
  if (role === 'Portfolio Professional') return 'specialist';
  if (role === 'Influencer') return 'influencer';
  return 'parent';
}

function buildFieldCatalog(
  entityType: MissingFieldEntityType,
  user?: ChildProfile | null,
  vendor?: VendorProfile | null
): MissingFieldItem[] {
  if (entityType === 'vendor' && vendor) {
    const hasBank = !isBlank(vendor.bankDetails?.accountNumber) && !isBlank(vendor.bankDetails?.ifsc);
    const hasAddress = !isBlank(vendor.address?.street) && !isBlank(vendor.address?.pincode);
    const hasGstDoc = !isBlank(vendor.verificationDocuments?.gstDoc) || !isBlank(vendor.kycDocuments?.gst?.fileName);
    const hasPanDoc = !isBlank(vendor.verificationDocuments?.panDoc) || !isBlank(vendor.kycDocuments?.pan?.fileName);
    const hasCheque = !isBlank(vendor.verificationDocuments?.cancelledCheque) || !isBlank(vendor.kycDocuments?.cancelledCheque?.fileName);
    const hasFssaiOrBis = !isBlank(vendor.verificationDocuments?.fssaiDoc) || !isBlank(vendor.verificationDocuments?.bisDoc);
    const list: Array<Omit<MissingFieldItem, 'status' | 'note'>> = [
      { key: 'store_logo', label: 'Store Logo / Banner Photo', category: 'Profile', isCurrentlyMissing: isPlaceholderAvatar(vendor.logo) },
      { key: 'owner_name', label: 'Owner / Authorized Person Name', category: 'Profile', isCurrentlyMissing: isBlank(vendor.ownerName) },
      { key: 'vendor_phone', label: 'Business Phone Number', category: 'Contact', isCurrentlyMissing: isBlank(vendor.phone) },
      { key: 'vendor_email', label: 'Business Email Address', category: 'Contact', isCurrentlyMissing: isBlank(vendor.email) || !vendor.email.includes('@') },
      { key: 'gst_number', label: 'GST Number', category: 'Compliance', isCurrentlyMissing: isBlank(vendor.gstNumber) },
      { key: 'gst_doc', label: 'GST Certificate Upload', category: 'Documents', isCurrentlyMissing: !hasGstDoc },
      { key: 'pan_number', label: 'PAN Number', category: 'Compliance', isCurrentlyMissing: isBlank(vendor.panNumber) },
      { key: 'pan_doc', label: 'PAN Card Upload', category: 'Documents', isCurrentlyMissing: !hasPanDoc },
      { key: 'bank_details', label: 'Bank Account Number & IFSC', category: 'Payout', isCurrentlyMissing: !hasBank },
      { key: 'cancelled_cheque', label: 'Cancelled Cheque / Passbook', category: 'Documents', isCurrentlyMissing: !hasCheque },
      { key: 'pickup_address', label: 'Store / Pickup Address & Pincode', category: 'Location', isCurrentlyMissing: !hasAddress },
      { key: 'fssai_bis', label: 'FSSAI / BIS Certificate (if applicable)', category: 'Documents', isCurrentlyMissing: !hasFssaiOrBis },
      { key: 'store_bio', label: 'Store Description / Bio', category: 'Profile', isCurrentlyMissing: isBlank(vendor.bio) },
      { key: 'return_policy', label: 'Return & Refund Policy', category: 'Store Policies', isCurrentlyMissing: isBlank(vendor.returnPolicy) },
      { key: 'sla_accepted', label: 'Marketplace Seller SLA Acceptance', category: 'Compliance', isCurrentlyMissing: !vendor.slaAccepted }
    ];
    return list.map(item => ({
      ...item,
      status: item.isCurrentlyMissing ? 'missing' : 'reupload',
      note: ''
    }));
  }

  if (!user) return [];

  if (entityType === 'parent') {
    const list: Array<Omit<MissingFieldItem, 'status' | 'note'>> = [
      { key: 'parent_photo', label: 'Parent Profile Photo', category: 'Photos', isCurrentlyMissing: isPlaceholderAvatar(user.parentPhotoUrl || user.photoUrl) },
      { key: 'child_photo', label: 'Child Profile Photo', category: 'Photos', isCurrentlyMissing: isPlaceholderAvatar(user.childPhotoUrl) },
      { key: 'aadhaar_doc', label: 'Aadhaar Card Document Upload', category: 'KYC', isCurrentlyMissing: isBlank(user.aadhaarDocUrl) && isBlank(user.aadhaarDocName) },
      { key: 'aadhaar_number', label: 'Aadhaar Number (12 digits)', category: 'KYC', isCurrentlyMissing: isBlank(user.aadhaarNumber) },
      { key: 'address_proof', label: 'Address Proof Document', category: 'KYC', isCurrentlyMissing: isBlank(user.addressProofDocUrl) && isBlank(user.addressProofDocName) },
      { key: 'current_address', label: 'Current Residential Address', category: 'Location', isCurrentlyMissing: isBlank(user.currentAddress) && isBlank(user.location?.address) },
      { key: 'permanent_address', label: 'Permanent Address', category: 'Location', isCurrentlyMissing: isBlank(user.permanentAddress) },
      { key: 'birth_certificate', label: "Child's Birth Certificate", category: 'KYC', isCurrentlyMissing: isBlank(user.birthCertificateDocUrl) && isBlank(user.birthCertificateDocName) && isBlank(user.childBirthCertificateUrl) && isBlank(user.childBirthCertificateName) },
      { key: 'parent_name', label: 'Parent Full Name', category: 'Profile', isCurrentlyMissing: isBlank(user.parentName) },
      { key: 'phone_number', label: 'Mobile Phone Number', category: 'Contact', isCurrentlyMissing: isBlank(user.phoneNumber) },
      { key: 'email', label: 'Email Address', category: 'Contact', isCurrentlyMissing: isSyntheticPlaceholderEmail(user.email) },
      { key: 'child_details', label: "Child's Name & Age", category: 'Profile', isCurrentlyMissing: isBlank(user.childName) || !user.childAge },
      { key: 'sla_accepted', label: 'Safety & Community SLA Acceptance', category: 'Compliance', isCurrentlyMissing: !user.slaAccepted }
    ];
    return list.map(item => ({
      ...item,
      status: item.isCurrentlyMissing ? 'missing' : 'reupload',
      note: ''
    }));
  }

  // Host / Daycare / Specialist / Influencer
  const anyUser = user as ChildProfile & Record<string, any>;
  const list: Array<Omit<MissingFieldItem, 'status' | 'note'>> = [
    { key: 'profile_photo', label: entityType === 'daycare' ? 'Center / Director Photo' : 'Profile / Organizer Photo', category: 'Photos', isCurrentlyMissing: isPlaceholderAvatar(user.parentPhotoUrl || user.photoUrl) },
    { key: 'govt_id', label: 'Government ID / Aadhaar Card Upload', category: 'KYC', isCurrentlyMissing: isBlank(user.aadhaarDocUrl) && isBlank(user.aadhaarDocName) && isBlank(anyUser.idDocumentUrl) },
    { key: 'org_name', label: entityType === 'daycare' ? 'Daycare / Center Name' : 'Organization / Brand / Host Name', category: 'Profile', isCurrentlyMissing: isBlank(anyUser.businessName) && isBlank(anyUser.organizationName) && isBlank(user.parentName) },
    { key: 'phone_number', label: 'Contact Phone Number', category: 'Contact', isCurrentlyMissing: isBlank(user.phoneNumber) },
    { key: 'email', label: 'Email Address', category: 'Contact', isCurrentlyMissing: isBlank(user.email) || !user.email?.includes('@') },
    { key: 'venue_address', label: 'Venue / Operating Address', category: 'Location', isCurrentlyMissing: isBlank(user.currentAddress) && isBlank(user.location?.address) },
    { key: 'address_proof', label: 'Address / Venue Proof Document', category: 'KYC', isCurrentlyMissing: isBlank(user.addressProofDocUrl) && isBlank(user.addressProofDocName) },
    { key: 'license_doc', label: entityType === 'daycare' ? 'Center License / Registration Certificate' : entityType === 'specialist' ? 'Medical / Qualification Certificate' : 'Business Registration / Company Proof', category: 'Documents', isCurrentlyMissing: isBlank(anyUser.licenseDocUrl) && isBlank(anyUser.companyDocUrl) && isBlank(anyUser.registrationDocUrl) },
    { key: 'bio_details', label: 'Bio / Credentials / Service Description', category: 'Profile', isCurrentlyMissing: isBlank(user.bio) },
    { key: 'payout_details', label: 'Bank / Payout Account Details', category: 'Payout', isCurrentlyMissing: isBlank(anyUser.bankAccountNumber) && isBlank(anyUser.upiId) },
    { key: 'sla_accepted', label: 'Partner Terms / SLA Acceptance', category: 'Compliance', isCurrentlyMissing: !user.slaAccepted }
  ];
  return list.map(item => ({
    ...item,
    status: item.isCurrentlyMissing ? 'missing' : 'reupload',
    note: ''
  }));
}

const ROLE_TITLES: Record<MissingFieldEntityType, string> = {
  parent: 'Parent Sign-Up',
  host: 'Event Host Sign-Up',
  vendor: 'Vendor Store Sign-Up',
  daycare: 'Daycare Sign-Up',
  specialist: 'Specialist Sign-Up',
  influencer: 'Creator Sign-Up'
};

export const RequestMissingFieldsModal: React.FC<RequestMissingFieldsModalProps> = ({
  entityType,
  user,
  vendor,
  onClose,
  onSent,
  onViewEmailLogs
}) => {
  const initialCatalog = useMemo(
    () => buildFieldCatalog(entityType, user, vendor),
    [entityType, user, vendor]
  );

  const [fields, setFields] = useState<MissingFieldItem[]>(initialCatalog);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const f of initialCatalog) {
      if (f.isCurrentlyMissing) map[f.key] = true;
    }
    return map;
  });
  const hadSyntheticEmail = useMemo(
    () => !vendor && !!user && isSyntheticPlaceholderEmail(user.email),
    [user, vendor]
  );
  const [recipientEmail, setRecipientEmail] = useState<string>(
    vendor ? (vendor.email || '').trim() : getRealEmail(user?.email)
  );
  const [customNote, setCustomNote] = useState<string>('');
  const [customFieldLabel, setCustomFieldLabel] = useState<string>('');
  const [customFieldStatus, setCustomFieldStatus] = useState<'missing' | 'reupload'>('missing');
  const [sending, setSending] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
    actionUrl?: string;
    logId?: string;
  } | null>(null);

  const applicantName = vendor
    ? `${vendor.ownerName}${vendor.storeName ? ` (${vendor.storeName})` : ''}`
    : (user?.parentName || 'Applicant');

  const selectedItems = useMemo(
    () => fields.filter(f => !!selectedKeys[f.key]),
    [fields, selectedKeys]
  );

  const missingCount = useMemo(
    () => fields.filter(f => f.isCurrentlyMissing).length,
    [fields]
  );

  const toggleKey = (key: string) => {
    setSelectedKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const selectAllMissing = () => {
    const next: Record<string, boolean> = {};
    fields.forEach(f => {
      if (f.isCurrentlyMissing || f.isCustom) next[f.key] = true;
    });
    setSelectedKeys(next);
  };

  const selectAll = () => {
    const next: Record<string, boolean> = {};
    fields.forEach(f => {
      next[f.key] = true;
    });
    setSelectedKeys(next);
  };

  const clearAll = () => {
    setSelectedKeys({});
  };

  const updateFieldStatus = (key: string, status: 'missing' | 'reupload') => {
    setFields(prev => prev.map(f => (f.key === key ? { ...f, status } : f)));
  };

  const updateFieldNote = (key: string, note: string) => {
    setFields(prev => prev.map(f => (f.key === key ? { ...f, note } : f)));
  };

  const handleAddCustomField = () => {
    const label = customFieldLabel.trim();
    if (!label) return;
    const key = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newItem: MissingFieldItem = {
      key,
      label,
      category: 'Custom',
      isCurrentlyMissing: customFieldStatus === 'missing',
      status: customFieldStatus,
      note: '',
      isCustom: true
    };
    setFields(prev => [...prev, newItem]);
    setSelectedKeys(prev => ({ ...prev, [key]: true }));
    setCustomFieldLabel('');
  };

  const handleRemoveCustomField = (key: string) => {
    setFields(prev => prev.filter(f => f.key !== key));
    setSelectedKeys(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSend = async () => {
    setFeedback(null);
    const emailClean = recipientEmail.trim().toLowerCase();
    if (!isValidRealEmail(emailClean)) {
      setFeedback({
        kind: 'error',
        message: isSyntheticPlaceholderEmail(emailClean) && emailClean
          ? 'That is a temporary placeholder address, not a real mailbox. Enter the parent’s real email ID.'
          : 'Enter a valid applicant email address before sending.'
      });
      return;
    }
    if (selectedItems.length === 0) {
      setFeedback({ kind: 'error', message: 'Select at least one missing or re-upload field to include in the email.' });
      return;
    }

    setSending(true);
    try {
      const payload = {
        entityType,
        entityId: vendor?.id || user?.id,
        email: emailClean,
        name: vendor?.ownerName || user?.parentName,
        storeName: vendor?.storeName,
        fields: selectedItems.map(item => ({
          key: item.key,
          label: item.label,
          status: item.status,
          note: item.note.trim() || undefined
        })),
        customNote: customNote.trim() || undefined
      };

      const resp = await authFetch('/api/admin/request-missing-fields', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await resp.json().catch(() => ({}));

      if (resp.ok && data?.success) {
        setFeedback({
          kind: 'success',
          message: data.message || `Sent 1 email to ${emailClean} with ${selectedItems.length} field(s).`,
          actionUrl: data.actionUrl,
          logId: data.logId
        });
        onSent?.({
          to: emailClean,
          count: selectedItems.length,
          requestedAt: data.requestedAt || new Date().toISOString(),
          fields: payload.fields,
          customNote: payload.customNote,
          actionUrl: data.actionUrl,
          logId: data.logId
        });
      } else {
        setFeedback({
          kind: 'error',
          message: data?.error || 'Could not send email notification. Check SMTP settings and try again.',
          actionUrl: data?.actionUrl
        });
      }
    } catch (err: any) {
      setFeedback({
        kind: 'error',
        message: err?.message || 'Network error while sending missing-fields notification.'
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl max-h-[90vh] rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Request Missing / Re-Upload Fields
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {ROLE_TITLES[entityType]} • {applicantName} • Sends 1 combined email
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Recipient Email */}
          <div className="space-y-1">
            <label className="font-bold text-slate-700 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-500" />
              <span>Recipient Email Address</span>
            </label>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="parent@gmail.com"
              className={`w-full px-3 py-2 border rounded-lg bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-amber-400 ${
                hadSyntheticEmail && !recipientEmail.trim() ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
              }`}
            />
            {hadSyntheticEmail && (
              <p className="text-[10.5px] font-semibold text-amber-800">
                No real email is on file for this profile (only a temporary phone placeholder was stored). Enter the parent&apos;s real email ID — it will be saved when you send.
              </p>
            )}
          </div>

          {/* Selection Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] font-semibold text-slate-600">
              <span className="text-slate-900 font-bold">{selectedItems.length}</span> selected
              {missingCount > 0 && (
                <span className="ml-1.5 text-rose-700">
                  ({missingCount} auto-detected missing)
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={selectAllMissing}
                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-md text-[10.5px] font-bold cursor-pointer"
              >
                Select Missing ({missingCount})
              </button>
              <button
                type="button"
                onClick={selectAll}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[10.5px] font-bold cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-md text-[10.5px] font-bold cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Checklist */}
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
            {fields.map((item) => {
              const checked = !!selectedKeys[item.key];
              return (
                <div
                  key={item.key}
                  className={`p-2.5 transition ${
                    checked ? 'bg-amber-50/70' : 'bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleKey(item.key)}
                        className="w-4 h-4 accent-amber-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`font-semibold ${checked ? 'text-slate-900' : 'text-slate-700'}`}>
                            {item.label}
                          </span>
                          {item.isCurrentlyMissing && (
                            <span className="px-1.5 py-0.5 text-[9px] font-black uppercase rounded bg-rose-100 text-rose-800 border border-rose-200">
                              Missing
                            </span>
                          )}
                          <span className="text-[9.5px] text-slate-400 font-medium">
                            {item.category}
                          </span>
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => updateFieldStatus(item.key, 'missing')}
                          className={`px-2 py-0.5 cursor-pointer ${
                            item.status === 'missing'
                              ? 'bg-rose-600 text-white'
                              : 'bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Missing
                        </button>
                        <button
                          type="button"
                          onClick={() => updateFieldStatus(item.key, 'reupload')}
                          className={`px-2 py-0.5 cursor-pointer ${
                            item.status === 'reupload'
                              ? 'bg-amber-600 text-white'
                              : 'bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Re-upload
                        </button>
                      </div>
                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomField(item.key)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove custom field"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {checked && (
                    <div className="mt-2 pl-6">
                      <input
                        type="text"
                        value={item.note}
                        onChange={(e) => updateFieldNote(item.key, e.target.value)}
                        placeholder={`Optional note for ${item.label} (e.g. blurry scan, upload front & back)...`}
                        className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-md text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Custom Field */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <span className="text-[11px] font-bold text-slate-700 block">
              Add Another Custom Field / Document
            </span>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customFieldLabel}
                onChange={(e) => setCustomFieldLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomField();
                  }
                }}
                placeholder="e.g. Society NOC, Trade License, Clear front-side ID..."
                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <select
                value={customFieldStatus}
                onChange={(e) => setCustomFieldStatus(e.target.value as 'missing' | 'reupload')}
                className="px-2 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-semibold"
              >
                <option value="missing">Missing</option>
                <option value="reupload">Re-upload</option>
              </select>
              <button
                type="button"
                onClick={handleAddCustomField}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Optional Overall Message */}
          <div className="space-y-1">
            <label className="font-bold text-slate-700 block">
              Overall Message to Applicant (Optional)
            </label>
            <textarea
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Any additional guidance to include in the email (e.g. timeline, formatting tips)..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          {/* Feedback */}
          {feedback && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-2 ${
                feedback.kind === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedback.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span className="font-semibold">{feedback.message}</span>
              </div>
              {feedback.actionUrl && (
                <div className="flex items-center gap-2 pl-6">
                  <span className="font-mono text-[10px] truncate flex-1 bg-white px-2 py-1 rounded border border-slate-200">
                    {feedback.actionUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(feedback.actionUrl || '');
                    }}
                    className="px-2 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded text-[10.5px] font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                    Copy Link
                  </button>
                </div>
              )}
              {feedback.kind === 'success' && onViewEmailLogs && (
                <div className="pl-6">
                  <button
                    type="button"
                    onClick={() => onViewEmailLogs(feedback.logId)}
                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3 h-3" />
                    View Sent Email Body &amp; Log
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={sending || selectedItems.length === 0}
            onClick={() => void handleSend()}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            {sending ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Sending Email...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>
                  Send 1 Email ({selectedItems.length} Field{selectedItems.length === 1 ? '' : 's'})
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
