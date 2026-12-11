import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Lock,
  Download,
  Trash2,
  AlertTriangle,
  Eye,
  EyeOff,
  MapPin,
  Mail,
  Cookie,
  RefreshCw,
  CheckCircle2,
  X,
  FileText,
  UserCheck,
  ShieldAlert,
  Brain,
  Users,
  Scale,
  Globe,
  Edit3,
  Clock,
} from 'lucide-react';
import { ChildProfile, ChildProfileVisibility } from '../types.ts';
import {
  getParentMlState,
  setParentMlOptIn,
  resetParentMlModel,
  getLearnedTopInterests,
  ParentMlModelState,
} from '../utils/parentMlEngine.ts';
import { authFetch } from '../utils/adminAuthHeaders.ts';
import {
  DPDP_CONSENT_PURPOSES,
  DPDP_DATA_PRINCIPAL_DUTIES,
  DPDP_DATA_PROCESSORS,
  DPDP_DPO_CONTACT,
  DPDP_ITEMIZED_DATA_INVENTORY,
  DPDP_NOTICE_TRANSLATIONS,
  DpdpNoticeLanguageCode,
} from '../data/dpdpComplianceData.ts';

export type DpdpModalTab =
  | 'notice_consents'
  | 'privacy_controls'
  | 'data_rights'
  | 'nominee'
  | 'grievance'
  | 'ai_ml_comms';

interface ConsentLedgerItem {
  id: string;
  consentType: string;
  policyVersion: string;
  noticeLanguage?: string;
  timestamp: string;
  status: 'GRANTED' | 'WITHDRAWN' | 'REVOKED' | 'RESTRICTED';
}

interface NomineeState {
  nomineeName: string;
  relationship: string;
  nomineeEmail: string;
  nomineePhone?: string;
  updatedAt?: string;
}

interface GrievanceTicketItem {
  id: string;
  category: string;
  subject: string;
  description: string;
  status: string;
  redressalDeadline: string;
  createdAt: string;
}

interface PrivacyAndDataModalProps {
  isOpen: boolean;
  initialTab?: DpdpModalTab;
  onClose: () => void;
  userProfile: ChildProfile | null;
  onUpdateProfile?: (updated: Partial<ChildProfile>) => void;
  onAccountDeleted?: () => void;
}

const CONSENT_STORAGE_PREFIX = 'vernunt_dpdp_consents_';

export const PrivacyAndDataModal: React.FC<PrivacyAndDataModalProps> = ({
  isOpen,
  initialTab = 'notice_consents',
  onClose,
  userProfile,
  onUpdateProfile,
  onAccountDeleted,
}) => {
  const [activeTab, setActiveTab] = useState<DpdpModalTab>(initialTab);
  const [noticeLang, setNoticeLang] = useState<DpdpNoticeLanguageCode>('en');
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Granular Consent toggles (DPDP Sec 6 — default OFF for all optional purposes)
  const [consentMap, setConsentMap] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    DPDP_CONSENT_PURPOSES.forEach((p) => {
      defaults[p.consentType] = p.defaultGranted;
    });
    return defaults;
  });
  const [consentLedger, setConsentLedger] = useState<ConsentLedgerItem[]>([]);
  const [loadingConsents, setLoadingConsents] = useState(false);

  // Child Privacy & Visibility (DPDP Sec 9)
  const [visibility, setVisibility] = useState<ChildProfileVisibility>(
    userProfile?.profileVisibility || 'PRIVATE'
  );
  const [locationSharing, setLocationSharing] = useState<string>(
    userProfile?.locationSharing || 'APPROXIMATE'
  );
  const [neighbourhood, setNeighbourhood] = useState<string>(
    userProfile?.neighbourhood || 'Bengaluru'
  );

  // Data Rights (DPDP Sec 11 & 12)
  const [isDownloading, setIsDownloading] = useState(false);
  const [showChildDeleteConfirm, setShowChildDeleteConfirm] = useState(false);
  const [isDeletingChild, setIsDeletingChild] = useState(false);
  const [isSubmittingErasure, setIsSubmittingErasure] = useState(false);
  const [erasureRefId, setErasureRefId] = useState<string | null>(null);
  const [showAccountDeleteConfirm, setShowAccountDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  // Section 12 Data Correction Form
  const [corrParentName, setCorrParentName] = useState(userProfile?.parentName || '');
  const [corrChildName, setCorrChildName] = useState(userProfile?.childName || '');
  const [corrNeighbourhood, setCorrNeighbourhood] = useState(userProfile?.neighbourhood || '');
  const [isSavingCorrection, setIsSavingCorrection] = useState(false);

  // Section 14 Nominee
  const [nominee, setNominee] = useState<NomineeState>({
    nomineeName: '',
    relationship: '',
    nomineeEmail: '',
    nomineePhone: '',
  });
  const [savedNominee, setSavedNominee] = useState<NomineeState | null>(null);
  const [savingNominee, setSavingNominee] = useState(false);

  // Section 13 Grievance Redressal
  const [grievanceCategory, setGrievanceCategory] = useState<string>('CONSENT_ISSUE');
  const [grievanceSubject, setGrievanceSubject] = useState('');
  const [grievanceDescription, setGrievanceDescription] = useState('');
  const [grievanceEmail, setGrievanceEmail] = useState(userProfile?.email || '');
  const [submittingGrievance, setSubmittingGrievance] = useState(false);
  const [grievanceTickets, setGrievanceTickets] = useState<GrievanceTicketItem[]>([]);

  // Adult-only ML & Comms (strict opt-in by default)
  const [mlState, setMlState] = useState<ParentMlModelState>(() =>
    getParentMlState(userProfile?.id)
  );
  const [marketingEmails, setMarketingEmails] = useState(false);
  const [eventAlerts, setEventAlerts] = useState(false);
  const [productUpdates, setProductUpdates] = useState(false);

  const effectiveUserId = userProfile?.id || 'guest_session';
  const effectiveUserEmail = userProfile?.email || '';

  const showNotice = useCallback((tone: 'success' | 'error', text: string) => {
    setStatusBanner({ tone, text });
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusBanner(null);
    setVisibility(userProfile?.profileVisibility || 'PRIVATE');
    setLocationSharing(userProfile?.locationSharing || 'APPROXIMATE');
    setNeighbourhood(userProfile?.neighbourhood || 'Bengaluru');
    setCorrParentName(userProfile?.parentName || '');
    setCorrChildName(userProfile?.childName || '');
    setCorrNeighbourhood(userProfile?.neighbourhood || '');
    setGrievanceEmail(userProfile?.email || '');
    setMlState(getParentMlState(userProfile?.id));

    // Hydrate saved local consent toggles
    try {
      const stored = localStorage.getItem(CONSENT_STORAGE_PREFIX + effectiveUserId);
      if (stored) {
        const parsed = JSON.parse(stored);
        setConsentMap((prev) => ({ ...prev, ...parsed, DPDP_PRIVACY: true }));
      }
    } catch {
      // Ignore storage read error
    }

    // Fetch live server consent ledger, Section 14 nominee, Section 13 grievances, and email prefs
    setLoadingConsents(true);
    authFetch(`/api/privacy/consents?userId=${encodeURIComponent(effectiveUserId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.consents)) {
          setConsentLedger(data.consents);
          // Reconstruct latest status per consentType
          const latest: Record<string, boolean> = {};
          for (let i = data.consents.length - 1; i >= 0; i--) {
            const item = data.consents[i];
            latest[item.consentType] = item.status === 'GRANTED';
          }
          setConsentMap((prev) => ({ ...prev, ...latest, DPDP_PRIVACY: true }));
        }
      })
      .catch(() => {})
      .finally(() => setLoadingConsents(false));

    authFetch(`/api/privacy/nominee?userId=${encodeURIComponent(effectiveUserId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && data.nominee) {
          setSavedNominee(data.nominee);
          setNominee({
            nomineeName: data.nominee.nomineeName || '',
            relationship: data.nominee.relationship || '',
            nomineeEmail: data.nominee.nomineeEmail || '',
            nomineePhone: data.nominee.nomineePhone || '',
            updatedAt: data.nominee.updatedAt,
          });
        } else {
          setSavedNominee(null);
        }
      })
      .catch(() => {});

    if (effectiveUserId || effectiveUserEmail) {
      const q = new URLSearchParams();
      if (effectiveUserId) q.set('userId', effectiveUserId);
      if (effectiveUserEmail) q.set('userEmail', effectiveUserEmail);
      authFetch(`/api/privacy/grievances?${q.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.success && Array.isArray(data.tickets)) {
            setGrievanceTickets(data.tickets);
          }
        })
        .catch(() => {});
    }

    if (effectiveUserEmail) {
      authFetch(`/api/email/preferences?email=${encodeURIComponent(effectiveUserEmail)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.success && data.preferences) {
            setMarketingEmails(Boolean(data.preferences.marketingEmails));
            setEventAlerts(Boolean(data.preferences.eventAlerts));
            setProductUpdates(Boolean(data.preferences.productUpdates));
          }
        })
        .catch(() => {});
    }
  }, [isOpen, userProfile, effectiveUserId, effectiveUserEmail]);

  if (!isOpen) return null;

  const activeNotice = DPDP_NOTICE_TRANSLATIONS[noticeLang];

  // Toggle individual consent with instant Section 6(4) Withdrawal / Grant persistence
  const handleToggleConsent = async (consentType: string, nextGranted: boolean) => {
    if (consentType === 'DPDP_PRIVACY') return; // Essential cannot be disabled without deleting account

    const updated = { ...consentMap, [consentType]: nextGranted };
    setConsentMap(updated);
    try {
      localStorage.setItem(CONSENT_STORAGE_PREFIX + effectiveUserId, JSON.stringify(updated));
    } catch {
      // Ignore storage error
    }

    // Sync side-effects for specific controls
    if (consentType === 'PLAYMATE_DISCOVERY' && onUpdateProfile) {
      const nextVis: ChildProfileVisibility = nextGranted ? 'PUBLIC' : 'PRIVATE';
      setVisibility(nextVis);
      onUpdateProfile({ profileVisibility: nextVis });
    }
    if (consentType === 'PARENT_ML_MATCHING') {
      const mlUpdated = await setParentMlOptIn(effectiveUserId, nextGranted);
      setMlState(mlUpdated);
    }

    try {
      const endpoint = nextGranted ? '/api/privacy/record-consent' : '/api/privacy/withdraw-consent';
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          childProfileId: userProfile?.id,
          consentType,
          policyVersion: '2.5.0-DPDP',
          noticeLanguage: noticeLang,
          status: nextGranted ? 'GRANTED' : 'WITHDRAWN',
        }),
      });
      const data = await res.json();
      if (data?.success && data.consent) {
        setConsentLedger((prev) => [data.consent, ...prev]);
        showNotice(
          'success',
          nextGranted
            ? `Consent recorded for ${consentType}.`
            : `Consent withdrawn immediately for ${consentType} (DPDP Sec 6(4)).`
        );
      }
    } catch {
      showNotice('error', 'Could not sync consent update to server. Saved locally.');
    }
  };

  // Withdraw ALL optional consents in 1 click (DPDP Sec 6(4) equal ease)
  const handleWithdrawAllOptional = async () => {
    const optionalTypes = DPDP_CONSENT_PURPOSES.filter((p) => !p.required).map(
      (p) => p.consentType
    );
    const nextMap: Record<string, boolean> = { DPDP_PRIVACY: true };
    optionalTypes.forEach((t) => {
      nextMap[t] = false;
    });
    setConsentMap(nextMap);
    setVisibility('PRIVATE');
    setMarketingEmails(false);
    setEventAlerts(false);
    setProductUpdates(false);

    try {
      localStorage.setItem(CONSENT_STORAGE_PREFIX + effectiveUserId, JSON.stringify(nextMap));
      localStorage.setItem(
        'vernunt_cookie_consent',
        JSON.stringify({
          essential: true,
          functional: false,
          analytics: false,
          marketing: false,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // ignore
    }

    if (onUpdateProfile) {
      onUpdateProfile({ profileVisibility: 'PRIVATE', locationSharing: 'HIDDEN' });
    }
    const mlUpdated = await setParentMlOptIn(effectiveUserId, false);
    setMlState(mlUpdated);

    try {
      await authFetch('/api/privacy/withdraw-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          consentType: 'ALL_OPTIONAL_PURPOSES',
          policyVersion: '2.5.0-DPDP',
          noticeLanguage: noticeLang,
        }),
      });
      showNotice(
        'success',
        'All optional consents withdrawn under DPDP Act 2023 Section 6(4). Child profile set to PRIVATE.'
      );
    } catch {
      showNotice('success', 'All optional consents withdrawn locally.');
    }
  };

  // Save Child Privacy & Location (Sec 9)
  const handleSavePrivacySettings = async () => {
    if (onUpdateProfile) {
      onUpdateProfile({
        profileVisibility: visibility,
        locationSharing: locationSharing as any,
        neighbourhood,
      });
    }
    try {
      const res = await authFetch('/api/privacy/record-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          childProfileId: userProfile?.id,
          consentType: 'VERIFIABLE_PARENTAL_CONSENT',
          policyVersion: '2.5.0-DPDP',
          noticeLanguage: noticeLang,
          status: visibility === 'PRIVATE' ? 'RESTRICTED' : 'GRANTED',
        }),
      });
      const data = await res.json();
      if (data?.consent) {
        setConsentLedger((prev) => [data.consent, ...prev]);
      }
      showNotice('success', 'Child visibility and location obfuscation settings saved.');
    } catch {
      showNotice('success', 'Child visibility settings saved on this device.');
    }
  };

  // DPDP Sec 11 & 12: Download Personal Data Archive
  const handleDownloadMyData = async () => {
    setIsDownloading(true);
    try {
      const res = await authFetch('/api/privacy/download-my-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: effectiveUserEmail || 'guest@vernunt.com',
          userProfile,
        }),
      });
      if (!res.ok) throw new Error('Export request failed');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vernunt-dpdp-data-export-${effectiveUserId}-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showNotice('success', 'Your DPDP Section 11/12 personal data archive has been downloaded.');
    } catch (e: any) {
      showNotice('error', `Could not generate data export: ${e.message || 'Unknown error'}`);
    } finally {
      setIsDownloading(false);
    }
  };

  // DPDP Sec 12(1): Apply Personal Data Correction
  const handleSubmitDataCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCorrection(true);
    try {
      const res = await authFetch('/api/privacy/correct-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: effectiveUserEmail,
          updates: {
            parentName: corrParentName,
            childName: corrChildName,
            neighbourhood: corrNeighbourhood,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not update personal data');
      }
      if (onUpdateProfile && data.appliedPatch) {
        onUpdateProfile(data.appliedPatch);
      }
      showNotice(
        'success',
        `Personal data updated under DPDP Section 12 (Ref: ${data.request?.id || 'saved'}).`
      );
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to apply data correction.');
    } finally {
      setIsSavingCorrection(false);
    }
  };

  // DPDP Sec 9 & 12: Delete Child Profile Only
  const handleConfirmDeleteChild = async () => {
    setIsDeletingChild(true);
    try {
      const res = await authFetch('/api/privacy/delete-child', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: effectiveUserEmail,
          childId: userProfile?.id,
          childName: userProfile?.childName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Child erasure failed');
      setShowChildDeleteConfirm(false);
      if (onUpdateProfile) {
        onUpdateProfile({
          childName: '',
          childAge: 0,
          interests: [],
          profileVisibility: 'PRIVATE',
          locationSharing: 'HIDDEN',
        });
      }
      showNotice('success', data.message);
    } catch (err: any) {
      showNotice('error', err.message || 'Could not erase child profile.');
    } finally {
      setIsDeletingChild(false);
    }
  };

  // DPDP Sec 12: Formal Erasure Notice
  const handleRequestDataDeletion = async () => {
    setIsSubmittingErasure(true);
    try {
      const res = await authFetch('/api/privacy/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: effectiveUserEmail || 'parent@vernunt.com',
          requestType: 'ACCOUNT_DELETION',
          notes: 'Formal erasure notice submitted under Section 12 of the DPDP Act, 2023.',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Submission failed');
      setErasureRefId(data.request.id);
      showNotice('success', `Formal DPDP erasure notice logged (Ref: ${data.request.id}).`);
    } catch (err: any) {
      showNotice('error', err.message || 'Error submitting formal erasure notice.');
    } finally {
      setIsSubmittingErasure(false);
    }
  };

  // DPDP Sec 12(3): Permanent Cascade Account Erasure
  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'ERASE') {
      showNotice('error', 'Please type ERASE to confirm permanent deletion.');
      return;
    }
    setIsDeletingAccount(true);
    try {
      const res = await authFetch('/api/privacy/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: effectiveUserEmail,
          reason: 'Self-serve DPDP Section 12 permanent account erasure',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Account erasure failed');
      try {
        localStorage.removeItem(CONSENT_STORAGE_PREFIX + effectiveUserId);
      } catch {
        // ignore
      }
      showNotice('success', data.message);
      setShowAccountDeleteConfirm(false);
      setDeleteConfirmText('');
      if (onAccountDeleted) {
        onAccountDeleted();
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Could not complete account erasure.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // DPDP Sec 14: Save / Remove Nominee
  const handleSaveNominee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNominee(true);
    try {
      const res = await authFetch('/api/privacy/nominee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: effectiveUserEmail,
          ...nominee,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save nominee');
      setSavedNominee(data.nominee);
      showNotice('success', 'Section 14 DPDP Nominee saved successfully.');
    } catch (err: any) {
      showNotice('error', err.message || 'Could not save nominee.');
    } finally {
      setSavingNominee(false);
    }
  };

  const handleRemoveNominee = async () => {
    setSavingNominee(true);
    try {
      const res = await authFetch(
        `/api/privacy/nominee?userId=${encodeURIComponent(effectiveUserId)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to remove nominee');
      setSavedNominee(null);
      setNominee({ nomineeName: '', relationship: '', nomineeEmail: '', nomineePhone: '' });
      showNotice('success', 'Section 14 DPDP Nominee removed.');
    } catch (err: any) {
      showNotice('error', err.message || 'Could not remove nominee.');
    } finally {
      setSavingNominee(false);
    }
  };

  // DPDP Sec 13: Submit Grievance Ticket
  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingGrievance(true);
    try {
      const res = await authFetch('/api/privacy/grievance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveUserId,
          userEmail: grievanceEmail || effectiveUserEmail,
          category: grievanceCategory,
          subject: grievanceSubject,
          description: grievanceDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to submit grievance');
      setGrievanceTickets((prev) => [data.ticket, ...prev]);
      setGrievanceSubject('');
      setGrievanceDescription('');
      showNotice('success', data.message);
    } catch (err: any) {
      showNotice('error', err.message || 'Could not register grievance.');
    } finally {
      setSubmittingGrievance(false);
    }
  };

  // Save Email Preferences
  const handleSaveEmailPreferences = async () => {
    try {
      const res = await authFetch('/api/email/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: effectiveUserEmail || 'parent@vernunt.com',
          marketingEmails,
          eventAlerts,
          productUpdates,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      showNotice('success', 'Email communication preferences updated.');
    } catch {
      showNotice('error', 'Could not update email preferences right now.');
    }
  };

  const tabs: Array<{ id: DpdpModalTab; label: string; icon: React.ReactNode }> = [
    { id: 'notice_consents', label: 'Notice & Consents', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'privacy_controls', label: 'Child Data (Sec 9)', icon: <Lock className="w-4 h-4 shrink-0" /> },
    { id: 'data_rights', label: 'Access & Erasure', icon: <Download className="w-4 h-4 shrink-0" /> },
    { id: 'nominee', label: 'Nominee (Sec 14)', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'grievance', label: 'Grievance (Sec 13)', icon: <Scale className="w-4 h-4 shrink-0" /> },
    { id: 'ai_ml_comms', label: 'ML & Comms', icon: <Brain className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[9990] flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="DPDP Act 2023 Privacy and Data Rights Center"
        onClick={(e) => e.stopPropagation()}
        className="bg-white text-slate-900 w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] my-auto"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span>Digital Personal Data Protection Act, 2023 (India)</span>
              <span aria-hidden="true">·</span>
              <span>Sections 5–15</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2 mt-0.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Privacy &amp; Data Rights Center</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy and Data Rights Center"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center border-b border-slate-200 bg-slate-50 px-3 sm:px-5 pt-2 gap-1 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[42px] border-b-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-t-lg ${
                  active
                    ? 'border-emerald-700 text-slate-900 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Global inline status feedback (replaces window.alert) */}
        {statusBanner && (
          <div
            role="status"
            className={`px-5 py-2.5 text-xs font-medium flex items-center justify-between gap-3 border-b shrink-0 ${
              statusBanner.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <span className="flex items-center gap-2">
              {statusBanner.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
              )}
              <span>{statusBanner.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss status message"
              className="p-1 rounded hover:bg-black/5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-700">
          {/* =============================================================== */}
          {/* TAB 1: SECTION 5 MULTILINGUAL NOTICE & SECTION 6 CONSENT MANAGER */}
          {/* =============================================================== */}
          {activeTab === 'notice_consents' && (
            <div className="space-y-6">
              {/* Language Switcher (DPDP Sec 5(3): English + Eighth Schedule Indian languages) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{activeNotice.heading}</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Read your DPDP statutory notice in English or Indian languages (Section 5(3)).
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {Object.values(DPDP_NOTICE_TRANSLATIONS).map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setNoticeLang(lang.code)}
                      className={`px-2.5 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        noticeLang === lang.code
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {lang.nativeLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Translated Statutory Notice Summary */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs leading-relaxed">
                <p className="text-slate-800">{activeNotice.intro}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <p className="font-semibold text-slate-900 mb-1">
                      {activeNotice.dataCollectedTitle}
                    </p>
                    <p className="text-slate-600">{activeNotice.dataCollectedSummary}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 mb-1">
                      {activeNotice.childSafetyTitle}
                    </p>
                    <p className="text-slate-600">{activeNotice.childSafetySummary}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 space-y-1 text-slate-600">
                  <p>
                    <strong className="text-slate-900">{activeNotice.rightsTitle}: </strong>
                    {activeNotice.rightsSummary}
                  </p>
                  <p>{activeNotice.withdrawalNote}</p>
                  <p>{activeNotice.grievanceNote}</p>
                </div>
              </div>

              {/* Granular Consent Controls (Section 6) */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      Granular Consent Manager (Section 6)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Every optional purpose is OFF by default. Withdraw consent with one click.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleWithdrawAllOptional}
                    className="px-3.5 py-2 min-h-[38px] text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Withdraw All Optional Consents
                  </button>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                  {DPDP_CONSENT_PURPOSES.map((item) => {
                    const granted = Boolean(consentMap[item.consentType]);
                    return (
                      <div
                        key={item.consentType}
                        className="p-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-slate-900">{item.title}</span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-500">{item.sectionRef}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                        {item.required ? (
                          <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                            Required
                          </span>
                        ) : (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={granted}
                            onClick={() => handleToggleConsent(item.consentType, !granted)}
                            className={`px-3.5 py-1.5 min-h-[36px] min-w-[96px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                              granted
                                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {granted ? 'Granted · Withdraw' : 'Withdrawn · Grant'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Itemized Data Inventory & Retention Table (Sec 5 & Sec 8(7)) */}
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  Itemized Personal Data &amp; Retention Schedule (Section 5 &amp; Section 8(7))
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                      <tr>
                        <th className="p-3 font-semibold">Category</th>
                        <th className="p-3 font-semibold">Personal Data</th>
                        <th className="p-3 font-semibold">Specific Purpose</th>
                        <th className="p-3 font-semibold">Retention &amp; Auto-Purge</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {DPDP_ITEMIZED_DATA_INVENTORY.map((row) => (
                        <tr key={row.category}>
                          <td className="p-3 font-semibold text-slate-900 align-top whitespace-nowrap">
                            {row.category}
                          </td>
                          <td className="p-3 text-slate-600 align-top">{row.fields}</td>
                          <td className="p-3 text-slate-600 align-top">{row.purpose}</td>
                          <td className="p-3 text-slate-600 align-top">{row.retention}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Verifiable Consent Audit Trail */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Verifiable Consent Audit Log
                  </h4>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {loadingConsents ? 'Loading...' : `${consentLedger.length} events recorded`}
                  </span>
                </div>
                {consentLedger.length === 0 ? (
                  <p className="text-xs text-slate-500 p-3.5 border border-slate-200 rounded-xl bg-slate-50">
                    No consent events recorded yet for this account. Toggling any permission above
                    creates a timestamped, verifiable DPDP consent record.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {consentLedger.slice(0, 15).map((item) => (
                      <div
                        key={item.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900">{item.consentType}</span>
                          <span className="text-slate-400 mx-1.5" aria-hidden="true">·</span>
                          <span className="text-slate-500">v{item.policyVersion}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span
                            className={`font-semibold ${
                              item.status === 'GRANTED' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {item.status}
                          </span>
                          <span className="text-slate-400">
                            {new Date(item.timestamp).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: SECTION 9 CHILD DATA & VERIFIABLE PARENTAL CONSENT        */}
          {/* =============================================================== */}
          {activeTab === 'privacy_controls' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <ShieldAlert className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>DPDP Act 2023 Section 9 — Children’s Data Safeguards (Under 18)</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Child profiles default to <strong>PRIVATE</strong>. Vernunt strictly prohibits
                  tracking, behavioral monitoring, and targeted advertising directed at children
                  (Section 9(3)). Only verified adult parents may manage a dependent child profile.
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-slate-700">
                  <span>
                    Guardian Verification:{' '}
                    <strong>
                      {userProfile?.aadhaarVerified || userProfile?.verificationStatus === 'VERIFIED'
                        ? 'Verified Adult Parent'
                        : 'Pending Aadhaar / OTP Verification'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Targeted Ads on Minors: <strong>Permanently Disabled</strong>
                  </span>
                </div>
              </div>

              {/* Profile Visibility Options */}
              <div className="space-y-2.5">
                <label className="text-sm font-semibold text-slate-900 block">
                  Child Profile Discoverability
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        value: 'PRIVATE' as ChildProfileVisibility,
                        title: 'Private (Default)',
                        desc: 'Hidden from radar and other parents. Recommended safest setting.',
                        icon: <EyeOff className="w-4 h-4 text-slate-700" />,
                      },
                      {
                        value: 'CONNECTIONS' as ChildProfileVisibility,
                        title: 'Approved Connections',
                        desc: 'Visible only to verified parents whose playdate request you accepted.',
                        icon: <UserCheck className="w-4 h-4 text-slate-700" />,
                      },
                      {
                        value: 'PUBLIC' as ChildProfileVisibility,
                        title: 'Neighborhood Radar',
                        desc: 'Approximate locality (~1.5 km jittered) visible to verified families.',
                        icon: <Eye className="w-4 h-4 text-slate-700" />,
                      },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`p-3.5 rounded-xl border cursor-pointer flex flex-col gap-2 transition-colors ${
                        visibility === opt.value
                          ? 'border-emerald-700 bg-emerald-50/40'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                          {opt.icon}
                          <span>{opt.title}</span>
                        </span>
                        <input
                          type="radio"
                          name="dpdp_visibility"
                          checked={visibility === opt.value}
                          onChange={() => setVisibility(opt.value)}
                          className="accent-emerald-700"
                        />
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{opt.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              {/* Location Obfuscation */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <MapPin className="w-4 h-4 text-emerald-700" />
                  <span>Location Minimization &amp; Anti-Doxing</span>
                </div>
                <p className="text-xs text-slate-600">
                  Vernunt never broadcasts exact home GPS coordinates. Public discovery coordinates
                  are mathematically jittered within 1.5–2 km.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Approximate Locality Label
                    </label>
                    <input
                      type="text"
                      value={neighbourhood}
                      onChange={(e) => setNeighbourhood(e.target.value)}
                      placeholder="e.g. Indiranagar, Bengaluru"
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Location Precision
                    </label>
                    <select
                      value={locationSharing}
                      onChange={(e) => setLocationSharing(e.target.value)}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white focus:outline-none focus:border-slate-900"
                    >
                      <option value="APPROXIMATE">Approximate Radius (~1.5–2 km)</option>
                      <option value="HIDDEN">Hidden (Do not show on radar)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSavePrivacySettings}
                  className="px-5 py-2.5 min-h-[42px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  Save Child Privacy Preferences
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: SECTIONS 11 & 12 — ACCESS, PROCESSORS, CORRECTION, ERASURE */}
          {/* =============================================================== */}
          {activeTab === 'data_rights' && (
            <div className="space-y-6">
              {/* Section 11(1)(b): Third-Party Data Processors Disclosure */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Data Processors &amp; Shared Entities (DPDP Section 11(1)(b))
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DPDP_DATA_PROCESSORS.map((proc) => (
                    <div
                      key={proc.name}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1 text-xs"
                    >
                      <p className="font-semibold text-slate-900">{proc.name}</p>
                      <p className="text-slate-500">{proc.role}</p>
                      <p className="text-slate-600 pt-1">
                        <strong className="text-slate-800">Data:</strong> {proc.dataShared}
                      </p>
                      <p className="text-slate-600">
                        <strong className="text-slate-800">Safeguard:</strong> {proc.safeguard}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 11: Download Data Archive */}
              <div className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Download className="w-4 h-4 text-emerald-700" />
                    <span>Download Personal Data Summary (Section 11)</span>
                  </h4>
                  <p className="text-xs text-slate-600">
                    Export a JSON archive of your account details, child profile, consent ledger,
                    Section 14 nominee, grievances, and processor list.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadMyData}
                  disabled={isDownloading}
                  className="px-4 py-2.5 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isDownloading ? 'animate-spin' : ''}`} />
                  <span>{isDownloading ? 'Generating...' : 'Export JSON Archive'}</span>
                </button>
              </div>

              {/* Section 12(1): Inline Personal Data Correction */}
              <form
                onSubmit={handleSubmitDataCorrection}
                className="p-4 rounded-xl border border-slate-200 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Edit3 className="w-4 h-4 text-emerald-700" />
                  <span>Correct or Update Personal Data (Section 12(1))</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Parent Name
                    </label>
                    <input
                      type="text"
                      value={corrParentName}
                      onChange={(e) => setCorrParentName(e.target.value)}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Child First Name / Nickname
                    </label>
                    <input
                      type="text"
                      value={corrChildName}
                      onChange={(e) => setCorrChildName(e.target.value)}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Approximate Locality
                    </label>
                    <input
                      type="text"
                      value={corrNeighbourhood}
                      onChange={(e) => setCorrNeighbourhood(e.target.value)}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingCorrection}
                    className="px-4 py-2 min-h-[38px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {isSavingCorrection ? 'Updating...' : 'Apply Data Correction'}
                  </button>
                </div>
              </form>

              {/* Delete Child Profile Only (Inline Confirmation) */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Trash2 className="w-4 h-4 text-amber-700" />
                      <span>Erase Dependent Child Profile Only (Section 9 &amp; 12)</span>
                    </h4>
                    <p className="text-xs text-slate-600">
                      Permanently erases child details, play interests, and radar visibility while
                      keeping your adult parent account active.
                    </p>
                  </div>
                  {!showChildDeleteConfirm && (
                    <button
                      type="button"
                      onClick={() => setShowChildDeleteConfirm(true)}
                      className="px-4 py-2 min-h-[40px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Erase Child Profile
                    </button>
                  )}
                </div>
                {showChildDeleteConfirm && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs font-medium text-amber-950">
                      Confirm permanent erasure of{' '}
                      <strong>{userProfile?.childName || 'dependent child'}</strong> records?
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleConfirmDeleteChild}
                        disabled={isDeletingChild}
                        className="px-3.5 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                      >
                        {isDeletingChild ? 'Erasing...' : 'Confirm Erase'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowChildDeleteConfirm(false)}
                        className="px-3.5 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Formal Statutory Erasure Notice */}
              <div className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Log Formal Statutory Erasure Notice (Backup Audit)
                  </h4>
                  <p className="text-xs text-slate-600">
                    Notifies our Data Protection Officer ({DPDP_DPO_CONTACT.email}) to audit
                    downstream backups and auxiliary logs.
                    {erasureRefId && (
                      <span className="block text-emerald-700 font-semibold mt-1">
                        Logged · Reference ID: {erasureRefId}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRequestDataDeletion}
                  disabled={isSubmittingErasure}
                  className="px-4 py-2 min-h-[40px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {isSubmittingErasure ? 'Submitting...' : 'Submit Erasure Notice'}
                </button>
              </div>

              {/* Danger Zone: Real Permanent Account Erasure */}
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                  <h4 className="text-sm font-semibold text-rose-950">
                    Permanent Account &amp; Data Erasure (DPDP Section 12(3))
                  </h4>
                </div>
                <p className="text-xs text-rose-900 leading-relaxed">
                  Immediately erases your registered profile, child details, uploaded verification
                  documents, credentials, preferences, nominee, and active consents from Vernunt
                  servers (excluding tax invoices legally required under Indian GST law).
                </p>

                {showAccountDeleteConfirm ? (
                  <div className="p-3.5 bg-white rounded-lg border border-rose-300 space-y-3">
                    <label className="text-xs font-semibold text-rose-950 block">
                      Type <code className="font-mono px-1 py-0.5 bg-rose-100 rounded">ERASE</code>{' '}
                      to permanently delete your account:
                    </label>
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="Type ERASE"
                      className="w-full sm:w-56 h-10 px-3 border border-rose-300 rounded-lg text-xs font-mono focus:outline-none focus:border-rose-700"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmDeleteAccount}
                        disabled={isDeletingAccount || deleteConfirmText.trim().toUpperCase() !== 'ERASE'}
                        className="px-4 py-2 min-h-[38px] bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold disabled:opacity-40"
                      >
                        {isDeletingAccount ? 'Erasing Data...' : 'Permanently Erase Account'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountDeleteConfirm(false);
                          setDeleteConfirmText('');
                        }}
                        className="px-4 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAccountDeleteConfirm(true)}
                    className="px-4 py-2.5 min-h-[40px] bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold"
                  >
                    Erase My Account Permanently
                  </button>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: SECTION 14 — RIGHT TO NOMINATE                            */}
          {/* =============================================================== */}
          {activeTab === 'nominee' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <h3 className="text-sm font-semibold text-slate-900">
                  Right to Nominate (DPDP Act, 2023 — Section 14)
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  Under Section 14 of the DPDP Act, 2023, you have the right to nominate another
                  individual (such as a spouse, co-parent, or trusted family member) who may
                  exercise your rights of data access, correction, erasure, and grievance redressal
                  in the event of your death or incapacity.
                </p>
              </div>

              {savedNominee && (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-emerald-950">
                      Active Nominee: {savedNominee.nomineeName} ({savedNominee.relationship})
                    </p>
                    <p className="text-emerald-900">
                      {savedNominee.nomineeEmail}
                      {savedNominee.nomineePhone ? ` · ${savedNominee.nomineePhone}` : ''}
                    </p>
                    {savedNominee.updatedAt && (
                      <p className="text-emerald-800 tabular-nums">
                        Updated {new Date(savedNominee.updatedAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveNominee}
                    disabled={savingNominee}
                    className="px-3.5 py-2 min-h-[38px] bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Remove Nominee
                  </button>
                </div>
              )}

              <form onSubmit={handleSaveNominee} className="p-4 rounded-xl border border-slate-200 space-y-4">
                <h4 className="text-sm font-semibold text-slate-900">
                  {savedNominee ? 'Update Nominee Details' : 'Register a Section 14 Nominee'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Nominee Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={nominee.nomineeName}
                      onChange={(e) => setNominee({ ...nominee, nomineeName: e.target.value })}
                      placeholder="Full legal name"
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Relationship *
                    </label>
                    <select
                      required
                      value={nominee.relationship}
                      onChange={(e) => setNominee({ ...nominee, relationship: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    >
                      <option value="">Select relationship</option>
                      <option value="Spouse / Co-Parent">Spouse / Co-Parent</option>
                      <option value="Parent / Grandparent">Parent / Grandparent</option>
                      <option value="Sibling">Sibling</option>
                      <option value="Legal Guardian">Legal Guardian</option>
                      <option value="Trusted Family Representative">Trusted Family Representative</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Nominee Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={nominee.nomineeEmail}
                      onChange={(e) => setNominee({ ...nominee, nomineeEmail: e.target.value })}
                      placeholder="nominee@example.com"
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Nominee Mobile (Optional)
                    </label>
                    <input
                      type="tel"
                      value={nominee.nomineePhone || ''}
                      onChange={(e) => setNominee({ ...nominee, nomineePhone: e.target.value })}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingNominee}
                    className="px-5 py-2.5 min-h-[40px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    {savingNominee ? 'Saving...' : 'Save Section 14 Nominee'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5: SECTION 13 GRIEVANCE REDRESSAL & SECTION 15 DUTIES        */}
          {/* =============================================================== */}
          {activeTab === 'grievance' && (
            <div className="space-y-5">
              {/* Officer Contact Details */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <h3 className="text-sm font-semibold text-slate-900">
                  {DPDP_DPO_CONTACT.designation}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                  <p>
                    <strong>Organization:</strong> {DPDP_DPO_CONTACT.organization}
                  </p>
                  <p>
                    <strong>Email:</strong>{' '}
                    <a
                      href={`mailto:${DPDP_DPO_CONTACT.email}`}
                      className="text-emerald-700 font-semibold underline"
                    >
                      {DPDP_DPO_CONTACT.email}
                    </a>
                  </p>
                  <p>
                    <strong>Address:</strong> {DPDP_DPO_CONTACT.address}
                  </p>
                  <p>
                    <strong>Statutory SLA:</strong> Ack {DPDP_DPO_CONTACT.acknowledgmentSla} ·
                    Resolution {DPDP_DPO_CONTACT.redressalSla}
                  </p>
                </div>
                <p className="text-slate-600 pt-2 border-t border-slate-200">
                  {DPDP_DPO_CONTACT.dpbiNote}
                </p>
              </div>

              {/* File Grievance Form */}
              <form
                onSubmit={handleSubmitGrievance}
                className="p-4 rounded-xl border border-slate-200 space-y-3"
              >
                <h4 className="text-sm font-semibold text-slate-900">
                  File a DPDP Data Protection Grievance (Section 13)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Category
                    </label>
                    <select
                      value={grievanceCategory}
                      onChange={(e) => setGrievanceCategory(e.target.value)}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    >
                      <option value="CONSENT_ISSUE">Consent / Withdrawal Issue</option>
                      <option value="DATA_CORRECTION">Data Correction / Accuracy</option>
                      <option value="ERASURE_DELAY">Erasure / Deletion Delay</option>
                      <option value="CHILD_SAFETY">Child Data Protection (Sec 9)</option>
                      <option value="BREACH_CONCERN">Data Breach / Security Concern</option>
                      <option value="OTHER">Other DPDP Compliance Matter</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Your Email for Statutory Response *
                    </label>
                    <input
                      type="email"
                      required
                      value={grievanceEmail}
                      onChange={(e) => setGrievanceEmail(e.target.value)}
                      placeholder="parent@example.com"
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Subject *</label>
                  <input
                    type="text"
                    required
                    value={grievanceSubject}
                    onChange={(e) => setGrievanceSubject(e.target.value)}
                    placeholder="Brief summary of your privacy grievance"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">
                    Details *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={grievanceDescription}
                    onChange={(e) => setGrievanceDescription(e.target.value)}
                    placeholder="Describe the data protection concern and requested resolution..."
                    className="w-full p-3 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingGrievance}
                    className="px-5 py-2.5 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    {submittingGrievance ? 'Submitting...' : 'Submit Grievance Ticket'}
                  </button>
                </div>
              </form>

              {/* Submitted Grievance Tickets */}
              {grievanceTickets.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900">Your Grievance Tickets</h4>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {grievanceTickets.map((t) => (
                      <div key={t.id} className="p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{t.subject}</span>
                          <span className="font-mono text-emerald-700 font-semibold">{t.status}</span>
                        </div>
                        <p className="text-slate-600">{t.description}</p>
                        <div className="flex flex-wrap items-center gap-3 text-slate-500 tabular-nums pt-1">
                          <span>Ref: {t.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Due by {new Date(t.redressalDeadline).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 15 Duties of Data Principal */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                <h4 className="font-semibold text-slate-900">
                  Duties of Data Principal (DPDP Act, 2023 — Section 15)
                </h4>
                <ul className="list-disc list-inside space-y-1 text-slate-600">
                  {DPDP_DATA_PRINCIPAL_DUTIES.map((duty, i) => (
                    <li key={i}>{duty}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 6: ADULT-ONLY ML & EMAIL/COOKIE PREFERENCES                  */}
          {/* =============================================================== */}
          {activeTab === 'ai_ml_comms' && (
            <div className="space-y-5">
              {/* Adult-Only Adaptive ML */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Adult-Only Match Ranking ({mlState.mlPersonalizationOptIn ? 'Opted In' : 'OFF by Default'})
                    </h4>
                    <p className="text-xs text-slate-600">
                      Runs strictly on adult parent filter choices — never profiles, monitors, or
                      serves targeted ads to minors under 18 (DPDP Section 9(3)).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await setParentMlOptIn(
                        effectiveUserId,
                        !mlState.mlPersonalizationOptIn
                      );
                      setMlState(updated);
                      showNotice(
                        'success',
                        updated.mlPersonalizationOptIn
                          ? 'Adult-only match ranking enabled.'
                          : 'Adult-only match ranking paused.'
                      );
                    }}
                    className={`px-4 py-2 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                      mlState.mlPersonalizationOptIn
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {mlState.mlPersonalizationOptIn ? 'Enabled · Turn OFF' : 'Paused · Enable'}
                  </button>
                </div>

                {getLearnedTopInterests(mlState, 4).length > 0 && (
                  <p className="text-xs text-slate-500">
                    Learned adult tags:{' '}
                    {getLearnedTopInterests(mlState, 4)
                      .map((t) => t.tag)
                      .join(' · ')}
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 tabular-nums">
                    Training updates: {mlState.trainingSamples}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const fresh = await resetParentMlModel(effectiveUserId);
                      setMlState(fresh);
                      showNotice('success', 'Adult preference weights permanently erased.');
                    }}
                    className="text-xs font-semibold text-rose-700 hover:underline"
                  >
                    Erase Learned Weights
                  </button>
                </div>
              </div>

              {/* Email Preferences (strict opt-in) */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Mail className="w-4 h-4 text-emerald-700" />
                    <span>Optional Email Communications (Strict Opt-In)</span>
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Essential security OTPs, KYC updates, and paid order/ticket receipts remain active.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Local Kids Workshops &amp; Events
                      </span>
                      <span className="text-xs text-slate-500">
                        Weekend activity alerts near your locality
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={eventAlerts}
                      onChange={(e) => setEventAlerts(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                  </label>
                  <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Parenting Guides &amp; Feature Updates
                      </span>
                      <span className="text-xs text-slate-500">
                        Periodic child development guides
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={productUpdates}
                      onChange={(e) => setProductUpdates(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                  </label>
                  <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Vernunt Store Promotions
                      </span>
                      <span className="text-xs text-slate-500">
                        Offers on non-toxic toys and organic baby essentials
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={marketingEmails}
                      onChange={(e) => setMarketingEmails(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(new CustomEvent('vernunt_open_cookie_preferences'))
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700"
                  >
                    <Cookie className="w-3.5 h-3.5" />
                    <span>Manage Cookie Preferences</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEmailPreferences}
                    className="px-4 py-2 min-h-[38px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold"
                  >
                    Save Email Preferences
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-600 shrink-0">
          <span>
            DPO / Grievance Officer:{' '}
            <strong className="text-slate-900">{DPDP_DPO_CONTACT.email}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[38px] bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrivacyAndDataModal;
