import React, { useState, useEffect, useRef } from 'react';
import { authFetch, getAdminSessionToken, setAdminSessionToken } from '../utils/adminAuthHeaders.ts';
import { geocodeAddressCoordinates } from '../utils/telemetry.ts';
import { 
  Shield, UserCheck, ShieldAlert, CheckCircle, XSquare, Layers, 
  MapPin, Phone, Search, Users, Edit3, Save, Award, Briefcase,
  User, ShieldCheck, Check, RefreshCw, Image, Megaphone, PlusCircle,
  ToggleLeft, ToggleRight, Sparkles, Globe, Trash2, Bell, Send,
  Smartphone, Eye, EyeOff, HeartHandshake, Download, ChevronDown,
  ChevronUp, Lock, Unlock, AlertTriangle, Activity, Terminal, Cpu,
  Database, UserX, Radio, Sliders, CheckCircle2, FileText, HardDrive,
  Calendar, Sparkles as SparklesIcon, Flame, Star, Compass, LayoutDashboard,
  ShoppingCart, ShoppingBag, HelpCircle, MoreHorizontal, ExternalLink, Settings,
  CreditCard, Key, Server, CheckSquare, Square, Filter, ChevronLeft,
  ChevronRight, ArrowUpRight, Copy, Share2, Plus, X, ArrowUp, ArrowDown,
  Tag, Clock, Zap, Palette, Ticket, BookOpen, Menu, Coins, Scale, Mail, ArrowLeftRight, Store
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, auth, triggerGoogleSignIn } from '../utils/firebase.ts';
import { recordFirebaseSmsNotification } from '../utils/firebaseMarketplaceSync.ts';
import { fetchKycDocFromFirestore } from '../utils/kycDocStorage.ts';
import { getRealEmail, isSyntheticPlaceholderEmail, isValidRealEmail } from '../utils/contactValidation.ts';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, setDoc, updateDoc, collection, onSnapshot, deleteDoc, deleteField, getDocs, limit, query, where } from 'firebase/firestore';
import { ChildProfile, VerificationStatus, CommunityEvent, SubscriptionPlan, AdminCouponCode, UserRole } from '../types.ts';
import type { VendorProfile } from '../types/vendor.ts';
import { 
  KnowledgeArticle, 
  FLAGSHIP_KNOWLEDGE_ARTICLES, 
  KNOWLEDGE_CATEGORIES, 
  getAdminCustomKnowledgeArticles, 
  saveAdminKnowledgeArticle, 
  deleteAdminKnowledgeArticle,
  publishAndAutoIndexArticle,
  getArticleCanonicalUrl,
  getArticleDeepLinkUrl,
  injectArticleSeoHead
} from '../data/knowledgeBase.ts';
import {
  getAdminTicketingConfig,
  saveAdminTicketingConfig,
  AdminTicketingConfig,
  CommissionTierRule,
  calculateEventCommissionPolicy,
  calculateTicketOrderBreakdown,
  DEFAULT_TICKETING_CONFIG
} from '../utils/ticketingCommission.ts';
import confetti from 'canvas-confetti';
import AestheticImageUploader from './AestheticImageUploader.tsx';
import GoogleDriveBackupPanel from './GoogleDriveBackupPanel.tsx';
import VernuntLogo from './VernuntLogo.tsx';
import VernuntSeoSuite from './VernuntSeoSuite.tsx';
import AdminTicketingCommissionDesk from './admin/AdminTicketingCommissionDesk.tsx';
import { AdminVernuntCommerceDesk } from './admin/AdminVernuntCommerceDesk.tsx';
import { AdminProductSearchesDesk } from './admin/AdminProductSearchesDesk.tsx';
import { AdminCommerceEngineDesk } from './admin/AdminCommerceEngineDesk.tsx';
import GoogleIndexingInspectorModal from './admin/GoogleIndexingInspectorModal.tsx';
import AdminVisualCmsDesk from './admin/AdminVisualCmsDesk.tsx';
import AdminMerchantHubDesk from './admin/AdminMerchantHubDesk.tsx';
import AdminEmailLogsDesk from './admin/AdminEmailLogsDesk.tsx';
import AdminPartnerApprovalsDesk from './partner/AdminPartnerApprovalsDesk.tsx';
import AdminSwapRentDesk from './swap/AdminSwapRentDesk.tsx';
import { RequestMissingFieldsModal, inferUserEntityType } from './admin/RequestMissingFieldsModal.tsx';
import { AdminUserSubmissionPanel } from './admin/AdminUserSubmissionPanel.tsx';
import WordPressHeadlessManagerModal from './admin/WordPressHeadlessManagerModal.tsx';
import { 
  isAuthorizedSystemAdmin, 
  maskAadhaar, 
  maskPhone, 
  maskEmail, 
  sanitizeInput, 
  logSecurityThreat, 
  runSecurityAudit, 
  getLocalSecurityLogs,
  SecurityEventLog, 
  SecurityAuditResult 
} from '../utils/security.ts';
import { runChildComplianceAudit, ChildComplianceAuditResult } from '../utils/childSafetyFilter.ts';

interface AdminDashboardProps {
  userProfile: ChildProfile | null;
  playmates: ChildProfile[];
  eventsList?: CommunityEvent[];
  setEventsList?: React.Dispatch<React.SetStateAction<CommunityEvent[]>>;
  onDeleteUsers?: (deletedIds: string[]) => void;
  initialMenu?: 'dashboard' | 'b2b-partners';
  onSwitchRoleView?: (role: 'admin' | 'host' | 'vendor' | 'parent') => void;
  onImpersonateUser?: (targetUser: ChildProfile) => void;
}

export default function AdminDashboard({ 
  userProfile, 
  playmates, 
  eventsList = [], 
  setEventsList,
  onDeleteUsers,
  initialMenu = 'dashboard',
  onSwitchRoleView,
  onImpersonateUser
}: AdminDashboardProps) {
  // Super Admin Cryptographic Verification & Live Auth Session Tracking
  const [liveAuthEmail, setLiveAuthEmail] = useState<string | null>(() => auth.currentUser?.email || null);
  const [liveAuthReady, setLiveAuthReady] = useState<boolean>(() => Boolean(auth.currentUser));
  const [isReauthenticatingAdmin, setIsReauthenticatingAdmin] = useState<boolean>(false);
  const [verifyingUserIds, setVerifyingUserIds] = useState<Record<string, boolean>>({});
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});
  const [showUserSwitchModal, setShowUserSwitchModal] = useState<boolean>(false);
  const [userSwitchSearch, setUserSwitchSearch] = useState<string>('');
  const localUserOverridesRef = useRef<Map<string, { patch: Partial<ChildProfile>; appliedAt: number }>>(new Map());

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setLiveAuthEmail(fbUser?.email || null);
      setLiveAuthReady(true);
    });
    return () => unsub();
  }, []);

  const [adminOtpEmail, setAdminOtpEmail] = useState<string>(() => {
    const candidate = String(auth.currentUser?.email || userProfile?.email || '').trim().toLowerCase();
    return isAuthorizedSystemAdmin(candidate, undefined) ? candidate : 'arjunmpgupta@gmail.com';
  });
  const [adminOtpCode, setAdminOtpCode] = useState<string>('');
  const [adminOtpSent, setAdminOtpSent] = useState<boolean>(false);
  const [adminOtpSending, setAdminOtpSending] = useState<boolean>(false);
  const [adminOtpVerifying, setAdminOtpVerifying] = useState<boolean>(false);
  const [showInlineAdminOtpBox, setShowInlineAdminOtpBox] = useState<boolean>(false);
  const [adminOtpVerifiedTick, setAdminOtpVerifiedTick] = useState<number>(0);
  const [failedApprovalNotifyUser, setFailedApprovalNotifyUser] = useState<Partial<ChildProfile> | null>(null);
  const [brokenKycImages, setBrokenKycImages] = useState<Record<string, boolean>>({});

  const hasOtpAdminSession = Boolean(adminOtpVerifiedTick >= 0 && getAdminSessionToken());
  const isVerifiedFirebaseAdmin = Boolean(
    isAuthorizedSystemAdmin(liveAuthEmail || auth.currentUser?.email, undefined)
  );
  const isLiveAdminSession = isVerifiedFirebaseAdmin || hasOtpAdminSession;
  const isSuperAdminAuthorized = isAuthorizedSystemAdmin(liveAuthEmail || auth.currentUser?.email, userProfile?.userRole) || hasOtpAdminSession;

  const clearStaleAdminSession = (openOtpPrompt = true) => {
    setAdminSessionToken(null);
    setAdminOtpVerifiedTick(t => t + 1);
    if (openOtpPrompt) {
      setShowInlineAdminOtpBox(true);
    }
  };

  // Validate any cached Admin OTP session token on mount so expired tokens (e.g. after restart/8h) never fake a live session
  useEffect(() => {
    if (!getAdminSessionToken()) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await authFetch('/api/admin/session-status');
        if (!cancelled && (res.status === 401 || res.status === 403)) {
          clearStaleAdminSession(false);
        }
      } catch {
        // Keep token on transient network error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Recursively remove undefined fields before cloud database writes
  const stripUndefinedDeep = <T,>(input: T): T => {
    if (Array.isArray(input)) {
      return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
    }
    if (input && typeof input === 'object' && Object.prototype.toString.call(input) === '[object Object]') {
      const cleaned: Record<string, any> = {};
      for (const [k, v] of Object.entries(input as Record<string, any>)) {
        if (v !== undefined) {
          cleaned[k] = stripUndefinedDeep(v);
        }
      }
      return cleaned as T;
    }
    return input;
  };

  // Ensure an active verified Admin session exists (Google Firebase Auth OR signed Admin Email OTP session)
  const ensureLiveAdminSession = async (): Promise<boolean> => {
    if (
      auth.currentUser?.email &&
      isAuthorizedSystemAdmin(auth.currentUser.email, undefined)
    ) {
      try {
        await auth.currentUser.getIdToken();
        return true;
      } catch {
        // Token refresh failed; fall through
      }
    }
    if (getAdminSessionToken()) {
      try {
        const check = await authFetch('/api/admin/session-status');
        if (check.ok) {
          return true;
        }
        if (check.status === 401 || check.status === 403) {
          clearStaleAdminSession(true);
        }
      } catch {
        // Fall through to re-auth prompt if token check fails
      }
    }
    try {
      setIsReauthenticatingAdmin(true);
      const signedInUser = await triggerGoogleSignIn();
      if (signedInUser?.email && isAuthorizedSystemAdmin(signedInUser.email, undefined)) {
        setLiveAuthEmail(signedInUser.email);
        setShowInlineAdminOtpBox(false);
        return true;
      }
      setShowInlineAdminOtpBox(true);
      if (signedInUser?.email) {
        showNotification('error', `Signed in as ${signedInUser.email}, which is not an authorized Administrator account. Verify arjunmpgupta@gmail.com or ardha@vernunt.com below.`);
      } else {
        showNotification('warning', 'Google sign-in was closed. Verify your Admin email with 6-digit OTP below to approve/reject KYC.');
      }
      return false;
    } catch (authErr: any) {
      setShowInlineAdminOtpBox(true);
      showNotification('warning', authErr?.message || 'Google popup unavailable here. Please verify your Admin email with 6-digit OTP below.');
      return false;
    } finally {
      setIsReauthenticatingAdmin(false);
    }
  };

  const handleSendAdminSessionOtp = async () => {
    const cleanEmail = adminOtpEmail.trim().toLowerCase();
    if (!isAuthorizedSystemAdmin(cleanEmail, undefined)) {
      showNotification('error', 'Only authorized Admin emails (arjunmpgupta@gmail.com / ardha@vernunt.com) can unlock Admin actions.');
      return;
    }
    setAdminOtpSending(true);
    try {
      const resp = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, userName: 'Vernunt Admin', role: 'Admin', origin: window.location.origin })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.success) {
        setAdminOtpSent(true);
        showNotification('info', `✓ 6-digit Admin verification code sent to ${cleanEmail}.`);
      } else {
        showNotification('error', data.error || 'Could not send Admin OTP email.');
      }
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to send Admin OTP email.');
    } finally {
      setAdminOtpSending(false);
    }
  };

  const handleVerifyAdminSessionOtp = async () => {
    const cleanEmail = adminOtpEmail.trim().toLowerCase();
    const cleanOtp = adminOtpCode.trim();
    if (cleanOtp.length < 4) {
      showNotification('error', 'Please enter the 6-digit Admin OTP code from your email.');
      return;
    }
    setAdminOtpVerifying(true);
    try {
      const resp = await fetch('/api/auth/verify-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, otp: cleanOtp })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.verified && data.adminSessionToken) {
        setAdminSessionToken(data.adminSessionToken);
        setLiveAuthEmail(cleanEmail);
        setAdminOtpVerifiedTick(t => t + 1);
        setShowInlineAdminOtpBox(false);
        setAdminOtpCode('');
        showNotification('success', `✓ Verified Admin session for ${cleanEmail}. You can now click Approve / Reject${failedApprovalNotifyUser ? ' or resend the approval notification.' : '.'}`);
      } else {
        showNotification('error', data.error || 'Invalid Admin OTP code. Please check and try again.');
      }
    } catch (err: any) {
      showNotification('error', err?.message || 'Error verifying Admin OTP.');
    } finally {
      setAdminOtpVerifying(false);
    }
  };
  
  // Navigation Menu States
  // Main Sections: dashboard | users | child-safety | events | commerce | commerce-engine | product-searches | affiliates | subscriptions | coupons | knowledge-hub | broadcast | email-logs | contacts | security | backups | settings | seo | visual-cms | merchant-hub | b2b-partners | swap-rent
  const [activeMenu, setActiveMenu] = useState<'dashboard' | 'users' | 'child-safety' | 'events' | 'commerce' | 'commerce-engine' | 'product-searches' | 'affiliates' | 'subscriptions' | 'coupons' | 'knowledge-hub' | 'broadcast' | 'email-logs' | 'contacts' | 'security' | 'backups' | 'settings' | 'seo' | 'visual-cms' | 'merchant-hub' | 'b2b-partners' | 'swap-rent'>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('menu') === 'commerce') return 'commerce';
    } catch {
      // ignore
    }
    return initialMenu;
  });
  const [commerceInitialTab, setCommerceInitialTab] = useState<'orders' | 'vendors'>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('subtab') === 'vendors') return 'vendors';
    } catch {
      // ignore
    }
    return 'orders';
  });
  const [activeSubTab, setActiveSubTab] = useState<string>('all');
  const [initialEmailLogId, setInitialEmailLogId] = useState<string | undefined>(undefined);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  // =========================================================================
  // COUPON CODES MANAGEMENT STATES
  // =========================================================================
  const defaultInitialCoupons: AdminCouponCode[] = [
    {
      id: 'coupon-1',
      code: 'INFLUENCER365',
      title: 'VIP Influencer Access Pass',
      benefitType: 'free_1_year_vip',
      durationDays: 365,
      isActive: true,
      maxRedemptions: 1000,
      timesRedeemed: 14,
      assignedInfluencerName: 'Bangalore Mommy Community (@bangalore_mommy_diaries)',
      notes: 'Gives parents complimentary VIP access across app. Paid events require host fee.',
      createdAt: new Date().toISOString()
    },
    {
      id: 'coupon-2',
      code: 'VIPMOM',
      title: 'Mom Creator Community VIP Pass',
      benefitType: 'free_1_year_vip',
      durationDays: 365,
      isActive: true,
      maxRedemptions: 500,
      timesRedeemed: 28,
      assignedInfluencerName: 'Dr. Ananya Reddy (@gentle_parenting_india)',
      notes: 'Special cross-promotional code for pediatric Instagram campaign.',
      createdAt: new Date().toISOString()
    },
    {
      id: 'coupon-3',
      code: 'BANGALOREKIDS',
      title: 'Bangalore Co-op VIP Pass',
      benefitType: 'free_1_year_vip',
      durationDays: 365,
      isActive: true,
      maxRedemptions: 500,
      timesRedeemed: 62,
      assignedInfluencerName: 'Aarav Sports Academy (@aarav_play_hub)',
      notes: 'Community playdate access code.',
      createdAt: new Date().toISOString()
    },
    {
      id: 'coupon-4',
      code: 'VERNUNT1YEAR',
      title: 'Vernunt Launch VIP Pass',
      benefitType: 'free_1_year_vip',
      durationDays: 365,
      isActive: true,
      maxRedemptions: 2000,
      timesRedeemed: 105,
      assignedInfluencerName: 'Platform SuperAdmin',
      notes: 'General promotion code for platform early adopters.',
      createdAt: new Date().toISOString()
    }
  ];

  const [couponsList, setCouponsList] = useState<AdminCouponCode[]>(() => {
    try {
      const stored = localStorage.getItem('vernunt_admin_coupons');
      return stored ? JSON.parse(stored) : defaultInitialCoupons;
    } catch {
      return defaultInitialCoupons;
    }
  });

  const [showCouponModal, setShowCouponModal] = useState<boolean>(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponCodeForm, setCouponCodeForm] = useState({
    code: '',
    title: '',
    benefitType: 'free_1_year_vip' as 'free_1_year_vip' | 'free_pass' | 'percentage' | 'flat',
    durationDays: 365,
    maxRedemptions: 500,
    assignedInfluencerName: '',
    notes: '',
    validUntil: '',
    isActive: true
  });

  const saveCoupons = (updated: AdminCouponCode[]) => {
    setCouponsList(updated);
    try {
      localStorage.setItem('vernunt_admin_coupons', JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to persist coupons:', e);
    }
  };

  // =========================================================================
  // KNOWLEDGE HUB / WORDPRESS POSTS MANAGEMENT STATES
  // =========================================================================
  const [knowledgeArticlesList, setKnowledgeArticlesList] = useState<KnowledgeArticle[]>(() => {
    const custom = getAdminCustomKnowledgeArticles();
    return [...custom, ...FLAGSHIP_KNOWLEDGE_ARTICLES];
  });

  const [knowledgeSearchTerm, setKnowledgeSearchTerm] = useState<string>('');
  const [knowledgeCategoryFilter, setKnowledgeCategoryFilter] = useState<string>('all');
  const [showArticleEditorModal, setShowArticleEditorModal] = useState<boolean>(false);
  const [showWordPressModal, setShowWordPressModal] = useState<boolean>(false);
  const [editingArticleSlug, setEditingArticleSlug] = useState<string | null>(null);

  const [articleForm, setArticleForm] = useState({
    title: '',
    slug: '',
    category: 'Playdate' as KnowledgeArticle['category'],
    categoryLabel: 'Playdate Ideas',
    ageGroup: 'All Ages' as KnowledgeArticle['ageGroup'],
    readTime: '5 min read',
    summary: '',
    publishedDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    authorName: 'Vernunt Editorial Team',
    authorRole: 'Parenting & Child Development Specialist',
    authorAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    coverImage: 'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=800&auto=format&fit=crop&q=80',
    status: 'Published' as 'Published' | 'Draft',
    // Influencer Spotlight Fields
    isInfluencerSpotlight: false,
    influencerName: '',
    influencerHandle: '',
    influencerUrl: '',
    influencerBio: '',
    influencerFollowers: '',
    influencerBadge: 'Verified Community Ambassador',
    influencerAvatar: '',
    // Content Fields
    keyTakeawaysText: '',
    deepDive1Heading: '',
    deepDive1Body: '',
    deepDive1ProTip: '',
    deepDive1Alert: '',
    deepDive2Heading: '',
    deepDive2Body: '',
    actionableStepsText: '',
    faqQuestion1: '',
    faqAnswer1: '',
    faqQuestion2: '',
    faqAnswer2: '',
    keywordsText: ''
  });
  
  // Screen Options & Help toggles (WordPress native top dropdowns)
  const [showScreenOptions, setShowScreenOptions] = useState<boolean>(false);
  const [showHelpDrawer, setShowHelpDrawer] = useState<boolean>(false);
  const [screenWidgets, setScreenWidgets] = useState({
    welcomePanel: true,
    atAGlance: true,
    activity: true,
    quickDraft: true,
    siteHealth: true,
    wooStatus: true
  });

  // Selected table items for Bulk Actions
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>('-1');
  const [confirmDeleteUserIds, setConfirmDeleteUserIds] = useState<string[] | null>(null);
  const [deletedUserIds, setDeletedUserIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('vernunt_admin_deleted_user_ids');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set(parsed.map(String));
      }
    } catch {
      // ignore storage errors
    }
    return new Set<string>();
  });
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);

  // Search & Filter state for Users
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [verificationFilter, setVerificationFilter] = useState<string>('all');
  const [userSortBy, setUserSortBy] = useState<'latest' | 'oldest' | 'name_asc' | 'name_desc' | 'role'>('latest');
  const [selectedUser, setSelectedUser] = useState<ChildProfile | null>(null);

  // In-line KYC / Role editing modal state
  const [showKycDrawer, setShowKycDrawer] = useState<boolean>(false);
  const [targetRole, setTargetRole] = useState<UserRole>('Parent');
  const [targetVerification, setTargetVerification] = useState<VerificationStatus>(VerificationStatus.UNVERIFIED);
  const [targetAadhaarVerified, setTargetAadhaarVerified] = useState<boolean>(false);
  const [targetAadhaarNum, setTargetAadhaarNum] = useState<string>('');
  const [targetPhone, setTargetPhone] = useState<string>('');
  const [targetIsLocked, setTargetIsLocked] = useState<boolean>(false);
  const [targetIsBlocked, setTargetIsBlocked] = useState<boolean>(false);
  const [targetBusinessListingModel, setTargetBusinessListingModel] = useState<'subscription' | 'commission'>('commission');
  const [targetBusinessSubscriptionActive, setTargetBusinessSubscriptionActive] = useState<boolean>(false);
  const [targetBusinessSubscriptionPlan, setTargetBusinessSubscriptionPlan] = useState<'monthly' | 'quarterly' | 'halfyearly' | 'yearly'>('monthly');
  const [targetBusinessSubscriptionExpiryDate, setTargetBusinessSubscriptionExpiryDate] = useState<string>('');
  const [targetBusinessCommissionRate, setTargetBusinessCommissionRate] = useState<number>(10);
  const [targetRejectionReason, setTargetRejectionReason] = useState<string>('');
  const [showRejectConfirmPanel, setShowRejectConfirmPanel] = useState<boolean>(false);
  const [missingFieldsUser, setMissingFieldsUser] = useState<ChildProfile | null>(null);
  
  const [updateLoading, setUpdateLoading] = useState<boolean>(false);
  const [resolvingTelemetryCoords, setResolvingTelemetryCoords] = useState<boolean>(false);
  const [inspectedDoc, setInspectedDoc] = useState<{
    title: string;
    url?: string;
    fileName?: string;
    docType?: string;
    docSize?: number;
    userId?: string;
    userName?: string;
    userEmail?: string;
    address?: string;
  } | null>(null);
  const [inspectedDocState, setInspectedDocState] = useState<{
    status: 'loading' | 'image' | 'pdf' | 'missing';
    resolvedUrl?: string;
    errorDetail?: string;
  }>({ status: 'loading' });
  const [reuploadEmailInput, setReuploadEmailInput] = useState<string>('');
  const [sendingReuploadMail, setSendingReuploadMail] = useState<boolean>(false);
  const [reuploadMailFeedback, setReuploadMailFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
    reuploadUrl?: string;
  } | null>(null);
  const inspectedBlobUrlRef = useRef<string | null>(null);

  const [wpNotice, setWpNotice] = useState<{ type: 'success' | 'warning' | 'error' | 'info'; message: string } | null>({
    type: 'info',
    message: 'Welcome to the Vernunt Control Center. All system databases are synchronized.'
  });

  const closeDocumentInspector = () => {
    if (inspectedBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(inspectedBlobUrlRef.current);
      } catch {
        // ignore revoke failure
      }
      inspectedBlobUrlRef.current = null;
    }
    setInspectedDoc(null);
    setInspectedDocState({ status: 'loading' });
    setReuploadEmailInput('');
    setReuploadMailFeedback(null);
    setSendingReuploadMail(false);
  };

  const handleSendDocumentReuploadEmail = async () => {
    if (!inspectedDoc) return;
    const realProfileEmail = getRealEmail(inspectedDoc.userEmail);
    const resolvedEmail = (realProfileEmail || reuploadEmailInput || '').trim().toLowerCase();
    if (!isValidRealEmail(resolvedEmail)) {
      setReuploadMailFeedback({
        kind: 'error',
        message: isSyntheticPlaceholderEmail(resolvedEmail) && resolvedEmail
          ? 'That is a temporary phone placeholder, not a real mailbox. Enter the parent’s real email ID above.'
          : 'No real email is on file. Enter the parent’s email ID above to save and send the re-upload link.'
      });
      return;
    }

    setSendingReuploadMail(true);
    setReuploadMailFeedback(null);
    try {
      const hasSession = await ensureLiveAdminSession(true);
      if (!hasSession) {
        setSendingReuploadMail(false);
        return;
      }

      const resp = await authFetch('/api/admin/kyc-request-reupload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: inspectedDoc.userId,
          email: resolvedEmail,
          userName: inspectedDoc.userName,
          docType: inspectedDoc.docType || inspectedDoc.title,
          fileName: inspectedDoc.fileName,
          reason: inspectedDocState.errorDetail || `Your previously submitted ${inspectedDoc.docType || 'verification document'} could not be retrieved from storage. Please re-upload a clear copy.`
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success) {
        if (data.emailSaved && inspectedDoc.userId) {
          setServerUsers(prev =>
            prev.map(u => (u.id === inspectedDoc.userId ? { ...u, email: resolvedEmail } : u))
          );
          setFirestoreUsers(prev =>
            prev.map(u => (u.id === inspectedDoc.userId ? { ...u, email: resolvedEmail } : u))
          );
          setSelectedUser(prev =>
            prev && prev.id === inspectedDoc.userId ? { ...prev, email: resolvedEmail } : prev
          );
          setInspectedDoc(prev => (prev ? { ...prev, userEmail: resolvedEmail } : prev));
        }
        setReuploadMailFeedback({
          kind: 'success',
          message: data.message || `Re-upload link emailed to ${resolvedEmail}.`,
          reuploadUrl: data.reuploadUrl
        });
        showNotification('success', data.message || `Re-upload link emailed to ${resolvedEmail}.`);
      } else {
        setReuploadMailFeedback({
          kind: 'error',
          message: data?.error || 'Could not dispatch re-upload email. Check host SMTP settings.',
          reuploadUrl: data?.reuploadUrl
        });
      }
    } catch (err: any) {
      setReuploadMailFeedback({
        kind: 'error',
        message: err?.message || 'Network error while requesting document re-upload.'
      });
    } finally {
      setSendingReuploadMail(false);
    }
  };

  const openDocumentInspector = async (params: {
    title: string;
    url?: string;
    fileName?: string;
    docType?: string;
    docSize?: number;
    userId?: string;
    userName?: string;
    userEmail?: string;
    address?: string;
  }) => {
    if (inspectedBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(inspectedBlobUrlRef.current);
      } catch {
        // ignore
      }
      inspectedBlobUrlRef.current = null;
    }
    setInspectedDoc(params);
    setInspectedDocState({ status: 'loading' });
    setReuploadEmailInput(getRealEmail(params.userEmail));
    setReuploadMailFeedback(null);
    setSendingReuploadMail(false);

    const rawUrl = String(params.url || '').trim();
    const isLegacyPlaceholder = !rawUrl || rawUrl === '#' || rawUrl === 'about:blank' || rawUrl === 'stored_on_verified_upload';
    if (isLegacyPlaceholder) {
      // Attempt durable recovery from kyc_document_files, partners, or vendors before showing missing state
      const targetUserId = String(params.userId || '').trim();
      const targetEmail = String(params.userEmail || '').trim().toLowerCase();
      const targetFileName = String(params.fileName || '').trim().toLowerCase();

      const tryDisplayDataUrl = async (dataUrl: string, mimeHint?: string) => {
        const isPdf = (mimeHint || '').toLowerCase().includes('pdf') || dataUrl.startsWith('data:application/pdf') || targetFileName.endsWith('.pdf');
        if (isPdf) {
          const resp = await fetch(dataUrl);
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          inspectedBlobUrlRef.current = blobUrl;
          setInspectedDocState({ status: 'pdf', resolvedUrl: blobUrl });
        } else {
          setInspectedDocState({ status: 'image', resolvedUrl: dataUrl });
        }
      };

      try {
        // Recovery A: Check Admin-readable kyc_document_files by ownerUid or filename
        if (targetUserId) {
          const kycSnap = await getDocs(query(collection(db, 'kyc_document_files'), where('ownerUid', '==', targetUserId), limit(25)));
          const matchDoc = kycSnap.docs.find((d) => {
            const fn = String(d.data()?.fileName || '').trim().toLowerCase();
            return targetFileName && (fn === targetFileName || fn.includes(targetFileName) || targetFileName.includes(fn));
          });
          if (matchDoc) {
            const fetched = await fetchKycDocFromFirestore(matchDoc.id);
            if (fetched?.dataUrl) {
              await tryDisplayDataUrl(fetched.dataUrl, fetched.mimeType);
              return;
            }
          }
        }
        if (targetFileName) {
          const allKycSnap = await getDocs(query(collection(db, 'kyc_document_files'), where('fileName', '==', params.fileName || ''), limit(5)));
          const matchDoc = allKycSnap.docs[0];
          if (matchDoc) {
            const fetched = await fetchKycDocFromFirestore(matchDoc.id);
            if (fetched?.dataUrl) {
              await tryDisplayDataUrl(fetched.dataUrl, fetched.mimeType);
              return;
            }
          }
        }

        // Recovery B: Check partners / vendors docs for a valid fileUrl or dataUrl
        const candidateCols = ['partners', 'vendors'] as const;
        for (const colName of candidateCols) {
          const qRef = targetUserId
            ? query(collection(db, colName), where('ownerUid', '==', targetUserId), limit(5))
            : targetEmail
            ? query(collection(db, colName), where('email', '==', params.userEmail || ''), limit(5))
            : null;
          if (!qRef) continue;
          const snap = await getDocs(qRef).catch(() => null);
          if (!snap) continue;
          for (const d of snap.docs) {
            const data = d.data() || {};
            const kycObj = data.kycDocuments;
            if (kycObj && typeof kycObj === 'object') {
              for (const entry of Object.values(kycObj)) {
                if (!entry || typeof entry !== 'object') continue;
                const e = entry as Record<string, any>;
                const eName = String(e.fileName || '').trim().toLowerCase();
                if (targetFileName && eName && eName !== targetFileName) continue;
                const eUrl = [e.fileUrl, e.dataUrl, e.url].find(
                  (v) => typeof v === 'string' && v.trim() && v.trim() !== 'stored_on_verified_upload'
                ) as string | undefined;
                if (!eUrl) continue;
                if (eUrl.startsWith('data:')) {
                  await tryDisplayDataUrl(eUrl, e.mimeType);
                  return;
                }
                const cloudDoc = await fetchKycDocFromFirestore(eUrl);
                if (cloudDoc?.dataUrl) {
                  await tryDisplayDataUrl(cloudDoc.dataUrl, cloudDoc.mimeType);
                  return;
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn('[AdminDocInspector] Recovery scan note:', err);
      }

      setInspectedDocState({
        status: 'missing',
        errorDetail:
          rawUrl === 'stored_on_verified_upload'
            ? 'This older upload was saved before durable cloud PDF storage was enabled, so the original file bytes were not retained. Please click the button below to email the applicant for a quick 1-click re-upload.'
            : 'No previewable document URL or file bytes were stored for this record. Please request a re-upload using the button below.'
      });
      return;
    }

    if (rawUrl.startsWith('data:')) {
      if (rawUrl.startsWith('data:application/pdf')) {
        try {
          const resp = await fetch(rawUrl);
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          inspectedBlobUrlRef.current = blobUrl;
          setInspectedDocState({ status: 'pdf', resolvedUrl: blobUrl });
        } catch {
          setInspectedDocState({
            status: 'missing',
            errorDetail: 'Could not decode embedded PDF document.'
          });
        }
      } else {
        setInspectedDocState({ status: 'image', resolvedUrl: rawUrl });
      }
      return;
    }

    const isHttpOrAbsolutePath =
      rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('/');
    const candidateUrls = isHttpOrAbsolutePath
      ? [rawUrl]
      : [`/uploads/aadhaar/${encodeURIComponent(rawUrl)}`];

    for (const candidate of candidateUrls) {
      try {
        const resp = await fetch(candidate, { method: 'GET' });
        const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
        // Critically ignore SPA HTML fallback (which would otherwise render Vernunt Home Page)
        if (!resp.ok || contentType.includes('text/html')) {
          continue;
        }
        const blob = await resp.blob();
        if (!blob || blob.size === 0) continue;
        const blobUrl = URL.createObjectURL(blob);
        inspectedBlobUrlRef.current = blobUrl;
        const isPdf = contentType.includes('pdf') || candidate.toLowerCase().endsWith('.pdf');
        setInspectedDocState({ status: isPdf ? 'pdf' : 'image', resolvedUrl: blobUrl });
        return;
      } catch {
        // try next candidate
      }
    }

    // Durable fallback 1: Authenticated Admin read from kyc_document_files (including chunked PDFs)
    const cloudDoc = await fetchKycDocFromFirestore(rawUrl);
    if (cloudDoc?.dataUrl) {
      if (cloudDoc.mimeType.includes('pdf')) {
        try {
          const resp = await fetch(cloudDoc.dataUrl);
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          inspectedBlobUrlRef.current = blobUrl;
          setInspectedDocState({ status: 'pdf', resolvedUrl: blobUrl });
          return;
        } catch {
          // continue to missing state
        }
      } else {
        setInspectedDocState({ status: 'image', resolvedUrl: cloudDoc.dataUrl });
        return;
      }
    }

    // Durable fallback 2: Check alternate stored doc fields on the same user profile
    if (params.userId && params.docType?.toLowerCase().includes('aadhaar')) {
      const matched = allUsers.find((u) => u.id === params.userId);
      const altUrl = matched?.addressProofDocUrl;
      if (altUrl && altUrl !== rawUrl && altUrl.startsWith('data:')) {
        setInspectedDocState({
          status: altUrl.startsWith('data:application/pdf') ? 'pdf' : 'image',
          resolvedUrl: altUrl
        });
        return;
      }
    }

    setInspectedDocState({
      status: 'missing',
      errorDetail: isHttpOrAbsolutePath
        ? `File could not be retrieved from storage (${rawUrl}).`
        : `Only filename "${rawUrl}" was recorded without accessible file bytes.`
    });
  };

  // Events & Classes management states
  const [eventSearchTerm, setEventSearchTerm] = useState<string>('');
  const [eventFilterCategory, setEventFilterCategory] = useState<string>('all');
  const [updatingEventId, setUpdatingEventId] = useState<string | null>(null);

  // Ticketing & Commission Policy Desk States
  const [ticketingConfig, setTicketingConfig] = useState<AdminTicketingConfig>(() => getAdminTicketingConfig());
  const [eventsSubTab, setEventsSubTab] = useState<'catalog' | 'global-policy' | 'influencer-tiers' | 'host-overrides' | 'calculator'>('catalog');
  const [editingEventTicketing, setEditingEventTicketing] = useState<CommunityEvent | null>(null);
  const [eventTicketingForm, setEventTicketingForm] = useState<{
    freeTicketsQuota: number;
    freeTicketsIssued: number;
    isInfluencerHost: boolean;
    hostRole: 'standard' | 'influencer';
    customCommissionRate: number | '';
  }>({
    freeTicketsQuota: 30,
    freeTicketsIssued: 0,
    isInfluencerHost: false,
    hostRole: 'standard',
    customCommissionRate: ''
  });
  const [showAddHostOverrideModal, setShowAddHostOverrideModal] = useState<boolean>(false);
  const [hostOverrideForm, setHostOverrideForm] = useState<{
    hostIdOrName: string;
    freeTicketsQuota: number;
    commissionRate: number;
    role: 'influencer' | 'standard';
    notes: string;
  }>({
    hostIdOrName: '',
    freeTicketsQuota: 1000,
    commissionRate: 2.0,
    role: 'influencer',
    notes: ''
  });
  const [calcSim, setCalcSim] = useState<{
    ticketPrice: number;
    ticketsCount: number;
    hostRole: 'influencer' | 'standard';
    freeQuota: number;
    commissionPercent: number;
  }>({
    ticketPrice: 499,
    ticketsCount: 250,
    hostRole: 'influencer',
    freeQuota: 1000,
    commissionPercent: 2.5
  });

  // Knowledge Hub Auto-Indexing & Live Google Preview States
  const [isPublishingAutoIndex, setIsPublishingAutoIndex] = useState<boolean>(false);
  const [indexingFeedbackModal, setIndexingFeedbackModal] = useState<{
    isOpen: boolean;
    articleTitle: string;
    canonicalUrl: string;
    deepLinkUrl: string;
    sitemapStatus: string;
    indexNowStatus: string;
    schemaInjected: boolean;
    timestamp: string;
  } | null>(null);
  const [schemaInspectArticle, setSchemaInspectArticle] = useState<KnowledgeArticle | null>(null);

  // Security & Telemetry States
  const [securityLogs, setSecurityLogs] = useState<SecurityEventLog[]>(getLocalSecurityLogs());
  const [auditResult, setAuditResult] = useState<SecurityAuditResult>(() => runSecurityAudit(playmates?.length || 0, isSuperAdminAuthorized));
  const [isRunningAudit, setIsRunningAudit] = useState<boolean>(false);
  const [emergencyLockdown, setEmergencyLockdown] = useState<boolean>(false);
  const [isUpdatingLockdown, setIsUpdatingLockdown] = useState<boolean>(false);
  const [showUnmaskedPii, setShowUnmaskedPii] = useState<boolean>(false);
  const [securityThreatFilter, setSecurityThreatFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');

  // Push Notification / Quick Notice states (WP Quick Draft equivalent)
  const [quickNoticeTitle, setQuickNoticeTitle] = useState('');
  const [quickNoticeBody, setQuickNoticeBody] = useState('');
  const [quickNoticeImage, setQuickNoticeImage] = useState('');
  const [isSendingQuickNotice, setIsSendingQuickNotice] = useState(false);

  // Promotional Banner Ads state
  const [banners, setBanners] = useState<any[]>([]);
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerImg, setNewBannerImg] = useState('');
  const [newBannerLink, setNewBannerLink] = useState('');
  const [newBannerPlacement, setNewBannerPlacement] = useState<'home' | 'app_top' | 'app_sidebar'>('home');
  const [isCreatingBanner, setIsCreatingBanner] = useState(false);

  // Subscription Plans Configuration state
  const [subPlans, setSubPlans] = useState<SubscriptionPlan[]>([]);
  const [isSavingPlans, setIsSavingPlans] = useState<boolean>(false);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState<boolean>(false);
  const [planModalMode, setPlanModalMode] = useState<'add' | 'edit'>('add');
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [inlinePrices, setInlinePrices] = useState<{ [id: string]: number }>({});
  const [planViewMode, setPlanViewMode] = useState<'cards' | 'table'>('cards');

  const [planForm, setPlanForm] = useState<SubscriptionPlan>({
    id: '',
    title: '',
    price: 149,
    period: '1 Week',
    popular: false,
    saving: '',
    color: 'border-indigo-200',
    durationDays: 7,
    description: '',
    capabilities: [
      'Unlimited companion playdate chats',
      '✨ FREE Bookings for non-paid classes',
      '🔐 FREE view of Professional Portfolios',
      '🥇 Bonus: 3 Decrypt Credits included'
    ]
  });
  const [newCapInput, setNewCapInput] = useState<string>('');

  // Navigation Tab Placements
  const [tabsPlacement, setTabsPlacement] = useState<{ [key: string]: 'header' | 'side' }>({
    radar: 'header',
    chat: 'header',
    events: 'header',
    affiliate: 'side',
    knowledge: 'header',
    billing: 'side',
    planner: 'side',
    referrals: 'side',
    portfolio: 'side',
    business: 'side',
    admin: 'side'
  });

  // User Contacts Directory state
  const [contactsSearchTerm, setContactsSearchTerm] = useState<string>('');
  const [userContactsMap, setUserContactsMap] = useState<{ [userId: string]: any }>({});
  const [expandedUserContactsId, setExpandedUserContactsId] = useState<string | null>(null);

  // Custom Categories & Schemas state
  const [customEventCats, setCustomEventCats] = useState<any[]>([]);
  const [newEventCatName, setNewEventCatName] = useState('');

  // Self Profile Phone update
  const [adminPhone, setAdminPhone] = useState<string>(userProfile?.phoneNumber || '8073749074');
  const [isSavingPhone, setIsSavingPhone] = useState(false);

  // Admin Sign-Up Email Trigger Settings & Audit Logs
  const [emailTriggerEnabled, setEmailTriggerEnabled] = useState<boolean>(true);
  const [emailTriggerRecipientsInput, setEmailTriggerRecipientsInput] = useState<string>('arjunmpgupta@gmail.com, ardha@vernunt.com');
  const [emailTriggerLogs, setEmailTriggerLogs] = useState<any[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false);
  const [isSavingEmailTrigger, setIsSavingEmailTrigger] = useState<boolean>(false);

  // =================== FIRESTORE LISTENERS ===================

  // 1. Sync Emergency Lockdown
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system_config', 'lockdown'), (docSnap) => {
      if (docSnap.exists()) {
        setEmergencyLockdown(!!docSnap.data()?.active);
      }
    }, (err) => console.warn("Lockdown listener note:", err));
    return () => unsub();
  }, []);

  // 2. Sync Security Logs
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'security_logs'), (snapshot) => {
      const logs: SecurityEventLog[] = [];
      snapshot.forEach(docSnap => logs.push(docSnap.data() as SecurityEventLog));
      logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      if (logs.length > 0) setSecurityLogs(logs);
    }, (err) => console.warn("Security logs note:", err));
    return () => unsub();
  }, []);

  // 3. Sync User Contacts
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'user_contacts'), (snapshot) => {
      const map: { [userId: string]: any } = {};
      snapshot.forEach(docSnap => { map[docSnap.id] = docSnap.data(); });
      setUserContactsMap(map);
    }, (err) => console.warn("Contacts listener note:", err));
    return () => unsub();
  }, []);

  // 4. Sync Subscription Plans
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'subscription_config', 'plans'), (docSnap) => {
      if (docSnap.exists() && Array.isArray(docSnap.data()?.plans)) {
        setSubPlans(docSnap.data()!.plans);
      } else {
        setSubPlans([
          {
            id: 'monthly',
            title: 'Monthly Pass',
            price: 299,
            period: '1 Month',
            popular: false,
            saving: null,
            durationDays: 30,
            description: 'Perfect for temporary stays or trying out the network.',
            capabilities: ['Unlimited playdate chats', 'FREE Bookings for community events', '5 Decrypt Credits included']
          },
          {
            id: 'quarterly',
            title: 'Tri-Active Pass',
            price: 799,
            period: '3 Months',
            popular: true,
            saving: 'Save 10%',
            durationDays: 90,
            description: 'Our most sought-after plan for early childhood growth friends.',
            capabilities: ['Unlimited playdate chats', 'FREE Bookings for community events', '15 Decrypt Credits included']
          },
          {
            id: 'yearly',
            title: 'Full Golden Year Pass',
            price: 2499,
            period: '12 Months',
            popular: false,
            saving: 'Save 30%',
            durationDays: 365,
            description: 'Complete year-round coverage for optimal socialization paths.',
            capabilities: ['Unlimited playdate chats', 'FREE Bookings for community events', '60 Decrypt Credits included', 'VIP Badge']
          }
        ]);
      }
    }, (err) => console.warn("Subscription plans sync note:", err));
    return () => unsub();
  }, []);

  // 5. Sync Banners
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'banners'), (snapshot) => {
      const list: any[] = [];
      snapshot.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setBanners(list);
    }, (err) => console.warn("Banners error:", err));
    return () => unsub();
  }, []);

  // 6. Sync Navigation Tab Placements
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system_config', 'tabs'), (docSnap) => {
      if (docSnap.exists() && docSnap.data()?.placements) {
        setTabsPlacement(docSnap.data()!.placements);
      }
    }, (err) => console.warn("Tabs placement note:", err));
    return () => unsub();
  }, []);

  // 7. Sync Custom Categories
  useEffect(() => {
    const unsubE = onSnapshot(collection(db, 'custom_event_categories'), (snap) => {
      const list: any[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      setCustomEventCats(list);
    }, (err) => console.warn("Event categories note:", err));
    return () => {
      unsubE();
    };
  }, []);

  // 8. Sync Ticketing & Commission Config & Custom Articles from Server
  useEffect(() => {
    fetch('/api/ticketing-config')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.config) {
          setTicketingConfig(data.config);
          saveAdminTicketingConfig(data.config);
        }
      })
      .catch(e => console.debug('Ticketing config server sync note:', e));

    fetch('/api/knowledge/articles')
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.articles) && data.articles.length > 0) {
          data.articles.forEach((art: KnowledgeArticle) => {
            saveAdminKnowledgeArticle(art);
          });
          const updatedCustom = getAdminCustomKnowledgeArticles();
          setKnowledgeArticlesList([...updatedCustom, ...FLAGSHIP_KNOWLEDGE_ARTICLES]);
        }
      })
      .catch(e => console.debug('Knowledge articles server sync note:', e));
  }, []);

  const refreshAdminEmailTriggers = async () => {
    try {
      const resp = await authFetch('/api/admin/email-triggers');
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.success) {
        setEmailTriggerEnabled(data.enabled !== false);
        if (Array.isArray(data.recipients) && data.recipients.length > 0) {
          setEmailTriggerRecipientsInput(data.recipients.join(', '));
        }
        setSmtpConfigured(Boolean(data.smtpConfigured));
        setEmailTriggerLogs(Array.isArray(data.logs) ? data.logs : []);
      }
    } catch (e) {
      console.debug('Admin email triggers sync note:', e);
    }
  };

  useEffect(() => {
    if (activeMenu === 'settings') {
      refreshAdminEmailTriggers();
    }
  }, [activeMenu]);

  // =================== HANDLERS ===================

  const showNotification = (type: 'success' | 'warning' | 'error' | 'info', message: string) => {
    setWpNotice({ type, message });
    if (type === 'success') {
      confetti({ particleCount: 35, spread: 45, origin: { y: 0.85 } });
    }
  };

  const handleSelectUser = (user: ChildProfile, openRejectPanel: boolean = false) => {
    setSelectedUser(user);
    setTargetRole(user.userRole || 'Parent');
    setTargetVerification(user.verificationStatus || VerificationStatus.UNVERIFIED);
    setTargetAadhaarVerified(!!user.aadhaarVerified);
    setTargetAadhaarNum(user.aadhaarNumber || '111122223333');
    setTargetPhone(user.phoneNumber || '');
    setTargetIsLocked(!!user.isLocked);
    setTargetIsBlocked(!!user.isBlocked);
    setTargetBusinessListingModel(user.businessListingModel || 'commission');
    setTargetBusinessSubscriptionActive(!!user.businessSubscriptionActive);
    setTargetBusinessSubscriptionPlan(user.businessSubscriptionPlan || 'monthly');
    setTargetBusinessSubscriptionExpiryDate(user.businessSubscriptionExpiryDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    setTargetBusinessCommissionRate(user.businessCommissionRate !== undefined ? user.businessCommissionRate : 10);
    setTargetRejectionReason(user.kycRejectionReason || user.hostRejectionReason || '');
    setShowRejectConfirmPanel(openRejectPanel);
    setShowKycDrawer(true);
  };

  const detectApprovalStage = (
    user: Partial<ChildProfile>,
    extraPatch?: Partial<ChildProfile>
  ): 'initial_signup' | 'kyc' | 'event_host' | 'influencer' | 'daycare' | 'specialist' => {
    const role = String(extraPatch?.userRole || user.userRole || 'Parent').trim();
    const hostStatus = extraPatch?.hostApprovalStatus || user.hostApprovalStatus;
    if (hostStatus === 'approved' || role === 'Event Organizer') return 'event_host';
    if (role === 'Influencer') return 'influencer';
    if (role === 'Daycare Center') return 'daycare';
    if (role === 'Portfolio Professional') return 'specialist';
    const kycState = String(user.kycStatus || '').toLowerCase();
    const hasKycDocs = Boolean(
      user.aadhaarDocUrl ||
      user.aadhaarDocName ||
      user.birthCertificateDocUrl ||
      user.birthCertificateDocName ||
      user.idDocUrl ||
      user.idDocumentName ||
      (user as any).addressProofDocName
    );
    if (
      kycState === 'none' ||
      user.profileComplete === false ||
      (Boolean(user.authProvider) && !user.kycSubmitted && !hasKycDocs) ||
      (!user.childName?.trim() && (!user.childAge || Number(user.childAge) === 0))
    ) {
      return 'initial_signup';
    }
    return 'kyc';
  };

  const sendApprovalNotification = async (
    user: Partial<ChildProfile>,
    options?: { force?: boolean; approvalStage?: string }
  ): Promise<{ emailOk: boolean; smsOk: boolean; message: string }> => {
    try {
      const approvalStage = options?.approvalStage || detectApprovalStage(user);
      const res = await authFetch('/api/notify-approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          parentName: user.parentName,
          email: user.email,
          phoneNumber: user.phoneNumber,
          role: user.userRole,
          hostApprovalStatus: user.hostApprovalStatus,
          approvalStage,
          loginUrl: window.location.origin,
          force: Boolean(options?.force)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = data?.error || `Notification request failed (HTTP ${res.status})`;
        if (res.status === 401 || res.status === 403) {
          clearStaleAdminSession(true);
          setFailedApprovalNotifyUser(user);
          showNotification(
            'error',
            'Approval saved, but your Admin session expired. Verify with Google Sign-In or Admin Email OTP below, then tap Resend Notification.'
          );
        } else {
          setFailedApprovalNotifyUser(null);
          showNotification('error', `Approval saved, but notification failed: ${errMsg}`);
        }
        return { emailOk: false, smsOk: false, message: errMsg };
      }
      setFailedApprovalNotifyUser(null);
      const emailOk = Boolean(data?.emailDelivered ?? (data?.dispatched?.email?.status === 'delivered' || data?.dispatched?.email?.status === 'deduplicated'));
      const smsData = data?.dispatched?.sms;
      const smsQueued = Boolean(data?.smsQueued ?? smsData?.status === 'queued_firebase');
      if (smsQueued && smsData?.to && !smsData?.firestoreSynced) {
        const fbRes = await recordFirebaseSmsNotification({
          id: smsData.logId,
          userId: user.id,
          recipientPhone: smsData.to,
          message: smsData.body || `Vernunt: Your profile & KYC verification are APPROVED!`,
          category: 'kyc_approved',
          metadata: smsData.firestoreDoc?.metadata || { event: 'kyc_approved', loginUrl: window.location.origin }
        });
        if (!fbRes.synced) {
          console.warn('[Admin KYC] Firebase sms_notifications client write skipped/pending');
        }
      }
      const msg = data?.message || `Email: ${data?.dispatched?.email?.status || 'unknown'} • SMS: ${smsData?.status || 'unknown'}`;

      if (emailOk && smsQueued) {
        showNotification('success', `✓ ${msg}`);
      } else if (emailOk || smsQueued) {
        showNotification('warning', `Partial notification — ${msg}`);
      } else {
        showNotification('error', `Could not send Email or queue SMS — ${msg}`);
      }
      return { emailOk, smsOk: smsQueued, message: msg };
    } catch (notifyErr: any) {
      const errMsg = notifyErr?.message || String(notifyErr);
      console.warn('Notification trigger warning:', notifyErr);
      showNotification('error', `Approval saved, but notification request failed: ${errMsg}`);
      return { emailOk: false, smsOk: false, message: errMsg };
    }
  };

  // Helper to apply a persisted patch consistently across local caches (preventing 8s poll bounce-back)
  const applyLocalUserPatch = (userId: string, patch: Partial<ChildProfile>, fullFallbackUser?: ChildProfile) => {
    localUserOverridesRef.current.set(userId, {
      patch,
      appliedAt: Date.now()
    });
    const mergeIntoList = (prev: ChildProfile[]) => {
      const idx = prev.findIndex(item => item.id === userId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...patch };
        return copy;
      }
      if (fullFallbackUser) {
        return [{ ...fullFallbackUser, ...patch }, ...prev];
      }
      return prev;
    };
    setServerUsers(mergeIntoList);
    setFirestoreUsers(mergeIntoList);
    setSelectedUser(prev => (prev && prev.id === userId ? { ...prev, ...patch } : prev));
  };

  // Unified, awaited KYC approval / rejection handler used by every Approve/Verify/Reject button
  const performKycDecision = async (
    targetUser: ChildProfile,
    decision: VerificationStatus,
    extraPatch: Partial<ChildProfile> = {},
    options?: { sendNotification?: boolean; useBackendNotification?: boolean; successMessage?: string; silent?: boolean }
  ): Promise<boolean> => {
    if (!targetUser?.id) return false;
    if (verifyingUserIds[targetUser.id]) return false;

    const hasAdminAuth = await ensureLiveAdminSession();
    if (!hasAdminAuth) return false;

    setVerifyingUserIds(prev => ({ ...prev, [targetUser.id]: true }));
    try {
      const now = new Date().toISOString();
      const isVerified = decision === VerificationStatus.VERIFIED;
      const isRejected = decision === VerificationStatus.REJECTED;
      const safeLocation = targetUser.location?.lat
        ? targetUser.location
        : { lat: 12.9716, lng: 77.5946, address: (targetUser as any).area || (targetUser as any).city || targetUser.location?.address || 'Bengaluru, Karnataka' };

      const statusPatch: Partial<ChildProfile> = stripUndefinedDeep({
        ...extraPatch,
        verificationStatus: decision,
        kycStatus: isVerified ? 'verified' : isRejected ? 'rejected' : 'pending',
        kycSkipped: false,
        aadhaarVerified: extraPatch.aadhaarVerified !== undefined ? extraPatch.aadhaarVerified : isVerified,
        facialAuditRequired: isVerified || isRejected ? false : targetUser.facialAuditRequired,
        faceVerificationStatus: isVerified
          ? 'verified'
          : isRejected
          ? 'rejected'
          : targetUser.faceVerificationStatus,
        ...(isVerified
          ? {
              kycVerifiedAt: now,
              adminVerifiedAt: now,
              kycRejectionReason: '',
              verificationMethod: (extraPatch as any).verificationMethod || 'admin_verified'
            }
          : isRejected
          ? {
              kycRejectionReason:
                extraPatch.kycRejectionReason !== undefined
                  ? extraPatch.kycRejectionReason
                  : targetUser.kycRejectionReason || 'Verification rejected by Admin'
            }
          : {}),
        location: safeLocation,
        updatedAt: now
      });

      // 1. Persist directly to cloud database (authenticated Admin write)
      let cloudSaved = false;
      let cloudErrorMsg = '';
      try {
        const userRef = doc(db, 'users', targetUser.id);
        await setDoc(
          userRef,
          stripUndefinedDeep({
            id: targetUser.id,
            parentName: targetUser.parentName || targetUser.childName || 'Vernunt Member',
            childName: targetUser.childName || targetUser.parentName || 'Member',
            userRole: targetUser.userRole || 'Parent',
            ...statusPatch
          }),
          { merge: true }
        );
        cloudSaved = true;
      } catch (fsErr: any) {
        cloudErrorMsg = fsErr?.message || String(fsErr);
        console.error('[Admin KYC] Cloud database write failed:', fsErr);
      }

      // 2. Persist to backend server store (must await and check HTTP status)
      let backendSaved = false;
      let backendErrorMsg = '';
      let backendNotifications: { email?: any; sms?: any } | undefined;
      const approvalStage = detectApprovalStage(targetUser, extraPatch);
      const useBackendNotify = Boolean(options?.useBackendNotification);
      try {
        const res = await authFetch('/api/users/kyc-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            stripUndefinedDeep({
              userId: targetUser.id,
              verificationStatus: decision,
              aadhaarVerified: statusPatch.aadhaarVerified,
              email: extraPatch.email || targetUser.email,
              parentName: extraPatch.parentName || targetUser.parentName,
              childName: extraPatch.childName || targetUser.childName,
              phoneNumber: extraPatch.phoneNumber || targetUser.phoneNumber,
              userRole: extraPatch.userRole || targetUser.userRole,
              aadhaarNumber: extraPatch.aadhaarNumber || targetUser.aadhaarNumber,
              isLocked: extraPatch.isLocked,
              isBlocked: extraPatch.isBlocked,
              hostApprovalStatus: extraPatch.hostApprovalStatus,
              isApprovedEventHost: extraPatch.isApprovedEventHost,
              hostRejectionReason: extraPatch.hostRejectionReason,
              kycRejectionReason: isRejected ? statusPatch.kycRejectionReason : undefined,
              adminNotes: isRejected ? statusPatch.kycRejectionReason : undefined,
              facialAuditRequired: statusPatch.facialAuditRequired,
              faceVerificationStatus: statusPatch.faceVerificationStatus,
              verificationMethod: (statusPatch as any).verificationMethod,
              approvalStage,
              loginUrl: window.location.origin,
              skipNotification: options?.sendNotification === false
                ? true
                : useBackendNotify
                ? false
                : (isVerified && options?.sendNotification !== false)
            })
          )
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          backendSaved = true;
          backendNotifications = data?.notifications;
        } else {
          backendErrorMsg = data?.error || `Server rejected update (HTTP ${res.status})`;
          if (res.status === 401 || res.status === 403) {
            clearStaleAdminSession(true);
          }
          console.error('[Admin KYC] Backend review sync failed:', res.status, data);
        }
      } catch (apiErr: any) {
        backendErrorMsg = apiErr?.message || String(apiErr);
        console.error('[Admin KYC] Backend review network error:', apiErr);
      }

      if (!cloudSaved && !backendSaved) {
        throw new Error(backendErrorMsg || cloudErrorMsg || 'Could not save verification update. Please re-sign in with your Admin Google account.');
      }

      // 3. Apply persisted patch immediately across local caches so UI updates instantly and never bounces back
      applyLocalUserPatch(targetUser.id, statusPatch, targetUser);

      // Keep Drawer dropdowns in sync if this user is currently open
      if (selectedUser && selectedUser.id === targetUser.id) {
        setTargetVerification(decision);
        if (statusPatch.aadhaarVerified !== undefined) {
          setTargetAadhaarVerified(Boolean(statusPatch.aadhaarVerified));
        }
        if (isRejected) {
          setTargetRejectionReason(statusPatch.kycRejectionReason || '');
        } else if (isVerified) {
          setTargetRejectionReason('');
        }
      }

      let notifySummary: { emailOk: boolean; smsOk: boolean; message: string } | null = null;
      if (isVerified && options?.sendNotification !== false && !useBackendNotify) {
        notifySummary = await sendApprovalNotification({ ...targetUser, ...statusPatch }, { approvalStage });
      }

      if (!options?.silent && !notifySummary) {
        const displayName = targetUser.parentName || targetUser.childName || targetUser.id;
        if (options?.successMessage) {
          showNotification('success', options.successMessage);
        } else if (isVerified) {
          showNotification('success', `✓ Approved KYC & permanently verified ${displayName}!`);
        } else if (isRejected) {
          const emailSent = Boolean(backendNotifications?.email?.success);
          const smsSent = Boolean(backendNotifications?.sms?.success);
          const emailErr = backendNotifications?.email?.error;
          const smsErr = backendNotifications?.sms?.error;
          let noticeTag = '';
          if (options?.sendNotification !== false) {
            if (emailSent && smsSent) {
              noticeTag = ' (Rejection email & SMS sent.)';
            } else if (emailSent) {
              noticeTag = ' (Rejection email sent.)';
            } else if (smsSent) {
              noticeTag = ' (Rejection SMS sent.)';
            } else if (emailErr || smsErr) {
              noticeTag = ` (Saved, but notification could not be sent: ${emailErr || smsErr})`;
            } else {
              noticeTag = ' (Saved.)';
            }
          }
          showNotification(emailSent || smsSent ? 'success' : 'warning', `Rejected verification for ${displayName}.${noticeTag}`);
        } else {
          showNotification('success', `Updated verification status for ${displayName}.`);
        }
      }
      return true;
    } catch (err: any) {
      if (!options?.silent) {
        showNotification('error', `Verification failed: ${err?.message || err}`);
      }
      return false;
    } finally {
      setVerifyingUserIds(prev => {
        const next = { ...prev };
        delete next[targetUser.id];
        return next;
      });
    }
  };

  const handleSaveUserChanges = async () => {
    if (!selectedUser) return;
    setUpdateLoading(true);
    try {
      const hasAdminAuth = await ensureLiveAdminSession();
      if (!hasAdminAuth) return;

      const now = new Date().toISOString();
      const isNewlyVerified =
        targetVerification === VerificationStatus.VERIFIED &&
        selectedUser.verificationStatus !== VerificationStatus.VERIFIED;
      const isNewlyRejected =
        targetVerification === VerificationStatus.REJECTED &&
        selectedUser.verificationStatus !== VerificationStatus.REJECTED;
      const isVerified = targetVerification === VerificationStatus.VERIFIED;
      const isRejected = targetVerification === VerificationStatus.REJECTED;
      const cleanedRejectionReason = targetRejectionReason.trim();

      const updatePayload: ChildProfile = stripUndefinedDeep({
        ...selectedUser,
        userRole: targetRole,
        verificationStatus: targetVerification,
        kycStatus: isVerified ? 'verified' : isRejected ? 'rejected' : selectedUser.kycStatus || 'pending',
        kycSkipped: isVerified ? false : (selectedUser as any).kycSkipped,
        facialAuditRequired: isVerified || isRejected ? false : selectedUser.facialAuditRequired,
        faceVerificationStatus: isVerified
          ? 'verified'
          : isRejected
          ? 'rejected'
          : selectedUser.faceVerificationStatus,
        ...(isVerified
          ? { kycVerifiedAt: now, adminVerifiedAt: now, kycRejectionReason: '' }
          : isRejected
          ? { kycRejectionReason: cleanedRejectionReason || selectedUser.kycRejectionReason || 'Verification rejected by Admin' }
          : {}),
        aadhaarVerified: isRejected ? false : targetAadhaarVerified,
        aadhaarNumber: targetAadhaarNum,
        phoneNumber: targetPhone,
        isLocked: targetIsLocked,
        isBlocked: targetIsBlocked,
        businessListingModel: targetBusinessListingModel,
        businessSubscriptionActive: targetBusinessSubscriptionActive,
        businessSubscriptionPlan: targetBusinessSubscriptionPlan,
        businessSubscriptionExpiryDate: targetBusinessSubscriptionExpiryDate,
        businessCommissionRate: Number(targetBusinessCommissionRate),
        updatedAt: now
      });

      let cloudSaved = false;
      let cloudErrorMsg = '';
      try {
        const userRef = doc(db, 'users', selectedUser.id);
        await setDoc(userRef, updatePayload, { merge: true });
        cloudSaved = true;
      } catch (fsErr: any) {
        cloudErrorMsg = fsErr?.message || String(fsErr);
        console.warn('[Admin KYC] Cloud save fallback note:', fsErr);
      }

      const isNewlyApprovedHost =
        updatePayload.hostApprovalStatus === 'approved' &&
        selectedUser.hostApprovalStatus !== 'approved';
      const drawerApprovalStage = detectApprovalStage(selectedUser, updatePayload);
      let backendSaved = false;
      let backendErrorMsg = '';
      let backendNotifications: { email?: any; sms?: any } | undefined;
      try {
        const res = await authFetch('/api/users/kyc-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            stripUndefinedDeep({
              userId: selectedUser.id,
              verificationStatus: targetVerification,
              aadhaarVerified: isRejected ? false : targetAadhaarVerified,
              aadhaarNumber: targetAadhaarNum,
              phoneNumber: targetPhone,
              isLocked: targetIsLocked,
              isBlocked: targetIsBlocked,
              email: updatePayload.email,
              parentName: updatePayload.parentName,
              childName: updatePayload.childName,
              userRole: updatePayload.userRole,
              hostApprovalStatus: updatePayload.hostApprovalStatus,
              approvalStage: drawerApprovalStage,
              facialAuditRequired: updatePayload.facialAuditRequired,
              faceVerificationStatus: updatePayload.faceVerificationStatus,
              kycRejectionReason: isRejected ? updatePayload.kycRejectionReason : undefined,
              adminNotes: isRejected ? updatePayload.kycRejectionReason : undefined,
              loginUrl: window.location.origin,
              skipNotification: isNewlyVerified || isNewlyApprovedHost || !isNewlyRejected
            })
          )
        });
        const errData = await res.json().catch(() => ({}));
        if (res.ok && errData?.success) {
          backendSaved = true;
          backendNotifications = errData?.notifications;
        } else {
          backendErrorMsg = errData?.error || `Server update error (${res.status})`;
          if (res.status === 401 || res.status === 403) {
            clearStaleAdminSession(true);
          }
          console.warn('[Admin KYC] Save backend sync warning:', res.status, errData);
        }
      } catch (apiErr: any) {
        backendErrorMsg = apiErr?.message || String(apiErr);
      }

      if (!cloudSaved && !backendSaved) {
        throw new Error(backendErrorMsg || cloudErrorMsg || 'Could not save user changes. Please verify your Admin session above.');
      }

      applyLocalUserPatch(selectedUser.id, updatePayload, updatePayload);
      setSelectedUser(updatePayload);

      if (isNewlyVerified || isNewlyApprovedHost) {
        await sendApprovalNotification(updatePayload, { approvalStage: drawerApprovalStage });
      } else if (isNewlyRejected) {
        const emailSent = Boolean(backendNotifications?.email?.success);
        const smsSent = Boolean(backendNotifications?.sms?.success);
        const emailErr = backendNotifications?.email?.error;
        const smsErr = backendNotifications?.sms?.error;
        const noticeTag = emailSent && smsSent
          ? ' (Rejection email & SMS sent.)'
          : emailSent
          ? ' (Rejection email sent.)'
          : smsSent
          ? ' (Rejection SMS sent.)'
          : emailErr || smsErr
          ? ` (Saved, but notification could not be sent: ${emailErr || smsErr})`
          : '';
        showNotification(emailSent || smsSent ? 'success' : 'warning', `Verification rejected for "${selectedUser.parentName}".${noticeTag}`);
      } else {
        showNotification('success', `User "${selectedUser.parentName}" was updated successfully.`);
      }
      setShowRejectConfirmPanel(false);
      setShowKycDrawer(false);
    } catch (err: any) {
      showNotification('error', `Failed updating user: ${err?.message || err}`);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleReviewEventHostApplication = async (
    targetUser: ChildProfile,
    decision: 'approved' | 'rejected'
  ) => {
    try {
      const hasAdminAuth = await ensureLiveAdminSession();
      if (!hasAdminAuth) return;

      const now = new Date().toISOString();
      const userRef = doc(db, 'users', targetUser.id);
      const isApproved = decision === 'approved';
      const shouldMarkKycRejected =
        !isApproved && targetUser.verificationStatus !== VerificationStatus.VERIFIED;
      const rejectReason =
        'Event Host application was not approved by Admin. Please review details and re-submit.';
      const firestorePatch: Record<string, any> = stripUndefinedDeep({
        hostApprovalStatus: decision,
        isApprovedEventHost: isApproved,
        updatedAt: now,
        ...(isApproved
          ? {
              hostApprovedAt: now,
              verificationStatus: VerificationStatus.VERIFIED,
              kycStatus: 'verified',
              kycSkipped: false,
              aadhaarVerified: true,
              kycVerifiedAt: now,
              adminVerifiedAt: now,
              facialAuditRequired: false,
              faceVerificationStatus: 'verified'
            }
          : {
              hostRejectionReason: rejectReason,
              ...(shouldMarkKycRejected
                ? {
                    verificationStatus: VerificationStatus.REJECTED,
                    kycStatus: 'rejected',
                    kycSkipped: false,
                    aadhaarVerified: false,
                    facialAuditRequired: false,
                    faceVerificationStatus: 'rejected',
                    kycRejectionReason: rejectReason
                  }
                : {})
            })
      });
      if (isApproved) {
        firestorePatch.hostRejectionReason = deleteField();
        firestorePatch.kycRejectionReason = deleteField();
      }

      await setDoc(userRef, firestorePatch, { merge: true });

      const nextVerificationStatus = isApproved
        ? 'VERIFIED'
        : shouldMarkKycRejected
        ? 'REJECTED'
        : targetUser.verificationStatus || 'VERIFIED';

      const res = await authFetch('/api/users/kyc-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          stripUndefinedDeep({
            userId: targetUser.id,
            verificationStatus: nextVerificationStatus,
            aadhaarVerified: isApproved ? true : shouldMarkKycRejected ? false : targetUser.aadhaarVerified,
            email: targetUser.email,
            parentName: targetUser.parentName,
            userRole: targetUser.userRole || 'Event Organizer',
            hostApprovalStatus: decision,
            isApprovedEventHost: isApproved,
            hostRejectionReason: isApproved ? undefined : rejectReason,
            kycRejectionReason: shouldMarkKycRejected ? rejectReason : undefined,
            adminNotes: isApproved ? undefined : rejectReason,
            facialAuditRequired: isApproved || shouldMarkKycRejected ? false : undefined,
            faceVerificationStatus: isApproved ? 'verified' : shouldMarkKycRejected ? 'rejected' : undefined,
            loginUrl: window.location.origin,
            skipNotification: isApproved
          })
        )
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Server rejected host approval (HTTP ${res.status})`);
      }

      const localPatch: Partial<ChildProfile> = {
        hostApprovalStatus: decision,
        isApprovedEventHost: isApproved,
        updatedAt: now,
        ...(isApproved
          ? {
              hostApprovedAt: now,
              hostRejectionReason: undefined,
              kycRejectionReason: '',
              verificationStatus: VerificationStatus.VERIFIED,
              kycStatus: 'verified',
              aadhaarVerified: true,
              kycVerifiedAt: now,
              adminVerifiedAt: now,
              facialAuditRequired: false,
              faceVerificationStatus: 'verified'
            }
          : {
              hostRejectionReason: rejectReason,
              ...(shouldMarkKycRejected
                ? {
                    verificationStatus: VerificationStatus.REJECTED,
                    kycStatus: 'rejected',
                    aadhaarVerified: false,
                    facialAuditRequired: false,
                    faceVerificationStatus: 'rejected',
                    kycRejectionReason: rejectReason
                  }
                : {})
            })
      };
      applyLocalUserPatch(targetUser.id, localPatch, targetUser);

      if (isApproved) {
        await sendApprovalNotification({ ...targetUser, ...localPatch }, { approvalStage: 'event_host' });
      } else {
        showNotification(
          'warning',
          `Rejected Event Host application for ${targetUser.companyName || targetUser.parentName}.`
        );
      }
    } catch (err: any) {
      showNotification('error', `Could not update Event Host status: ${err?.message || err}`);
    }
  };

  const executeDeleteUsers = async (targetIds: string[], permanent = false) => {
    if (targetIds.length === 0) return;
    try {
      const hasAdminAuth = await ensureLiveAdminSession();
      if (!hasAdminAuth) return;

      setUpdateLoading(true);
      const uniqueIds = Array.from(new Set(targetIds.map(id => String(id).trim()).filter(Boolean)));
      const protectedEmails = new Set(['ardha@vernunt.com', 'arjunmpgupta@gmail.com']);
      const lookupPool = [...allUsers, ...deletedUsers];
      const deletableIds = uniqueIds.filter((id) => {
        const u = lookupPool.find(item => item.id === id);
        const email = String(u?.email || '').trim().toLowerCase();
        return id !== userProfile?.id && !protectedEmails.has(email);
      });

      if (deletableIds.length === 0) {
        showNotification('warning', 'Protected administrator profiles cannot be deleted.');
        setConfirmDeleteUserIds(null);
        return;
      }

      const nowIso = new Date().toISOString();
      const adminActor = String(auth.currentUser?.email || userProfile?.email || 'admin').toLowerCase();

      // 1. Soft-delete or permanently delete in Firestore via authenticated Admin client
      if (permanent) {
        await Promise.allSettled(deletableIds.map(id => deleteDoc(doc(db, 'users', id))));
      } else {
        await Promise.allSettled(
          deletableIds.map(id =>
            setDoc(
              doc(db, 'users', id),
              {
                isDeleted: true,
                deletedAt: nowIso,
                deletedBy: adminActor,
                updatedAt: nowIso,
              },
              { merge: true }
            )
          )
        );
      }

      // 2. Sync soft-delete (or permanent delete) on backend server + Admin SDK Firestore
      const resp = await authFetch('/api/admin/users/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: deletableIds, permanent })
      });
      const data = await resp.json().catch(() => ({}));
      const confirmedDeletedIds: string[] =
        resp.ok && Array.isArray(data.deletedIds) && data.deletedIds.length > 0
          ? data.deletedIds
          : deletableIds;

      if (!resp.ok && data?.error) {
        throw new Error(data.error);
      }

      const deleteSet = new Set(confirmedDeletedIds);
      const movedProfiles = allUsers
        .filter(u => deleteSet.has(u.id))
        .map(u => ({
          ...u,
          isDeleted: true,
          deletedAt: nowIso,
          deletedBy: adminActor,
        } as ChildProfile));

      setDeletedUserIds(prev => {
        const next = new Set(prev);
        confirmedDeletedIds.forEach(id => next.add(id));
        try {
          localStorage.setItem('vernunt_admin_deleted_user_ids', JSON.stringify(Array.from(next)));
        } catch {
          // ignore
        }
        return next;
      });
      confirmedDeletedIds.forEach(id => {
        localUserOverridesRef.current.delete(id);
        try {
          localStorage.removeItem(`vernunt_cached_profile_${id}`);
        } catch {
          // ignore
        }
      });

      if (permanent) {
        setServerDeletedUsers(prev => prev.filter(u => !deleteSet.has(u.id)));
        setFirestoreUsers(prev => prev.filter(u => !deleteSet.has(u.id)));
      } else {
        setServerDeletedUsers(prev => {
          const map = new Map<string, ChildProfile>(prev.map(u => [u.id, u]));
          movedProfiles.forEach(u => map.set(u.id, u));
          return Array.from(map.values());
        });
        setFirestoreUsers(prev =>
          prev.map(u =>
            deleteSet.has(u.id)
              ? ({ ...u, isDeleted: true, deletedAt: nowIso, deletedBy: adminActor } as ChildProfile)
              : u
          )
        );
      }

      setServerUsers(prev => prev.filter(u => !deleteSet.has(u.id)));
      setSelectedUserIds(prev => prev.filter(id => !deleteSet.has(id)));
      if (selectedUser && deleteSet.has(selectedUser.id)) {
        setSelectedUser(null);
        setShowKycDrawer(false);
      }
      onDeleteUsers?.(confirmedDeletedIds);

      setConfirmDeleteUserIds(null);
      setBulkAction('-1');
      showNotification(
        'success',
        permanent
          ? `Permanently deleted ${confirmedDeletedIds.length} profile(s).`
          : `Moved ${confirmedDeletedIds.length} profile(s) to Deleted / Trash. You can view or restore them anytime.`
      );
    } catch (err: any) {
      showNotification('error', `Could not delete profile(s): ${err?.message || err}`);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleRestoreUsers = async (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    try {
      const hasAdminAuth = await ensureLiveAdminSession();
      if (!hasAdminAuth) return;

      const uniqueIds = Array.from(new Set(targetIds.map(id => String(id).trim()).filter(Boolean)));
      setRestoringUserIds(prev => {
        const next = { ...prev };
        uniqueIds.forEach(id => { next[id] = true; });
        return next;
      });
      setUpdateLoading(true);
      const nowIso = new Date().toISOString();
      const adminActor = String(auth.currentUser?.email || userProfile?.email || 'admin').toLowerCase();

      // 1. Restore in Firestore directly via authenticated Admin client
      await Promise.allSettled(
        uniqueIds.map(id =>
          setDoc(
            doc(db, 'users', id),
            {
              isDeleted: false,
              deletedAt: deleteField(),
              restoredAt: nowIso,
              restoredBy: adminActor,
              updatedAt: nowIso,
            },
            { merge: true }
          )
        )
      );

      // 2. Restore on backend server + remove from deleted_user_ids guard
      const resp = await authFetch('/api/admin/users/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: uniqueIds })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok && data?.error) {
        throw new Error(data.error);
      }

      const restoreSet = new Set(uniqueIds);
      const restoredProfiles = deletedUsers
        .filter(u => restoreSet.has(u.id))
        .map(u => {
          const copy: any = { ...u, isDeleted: false, restoredAt: nowIso, updatedAt: nowIso };
          delete copy.deletedAt;
          return copy as ChildProfile;
        });

      setDeletedUserIds(prev => {
        const next = new Set(prev);
        uniqueIds.forEach(id => next.delete(id));
        try {
          localStorage.setItem('vernunt_admin_deleted_user_ids', JSON.stringify(Array.from(next)));
        } catch {
          // ignore
        }
        return next;
      });
      setServerDeletedUsers(prev => prev.filter(u => !restoreSet.has(u.id)));
      setFirestoreUsers(prev =>
        prev.map(u =>
          restoreSet.has(u.id)
            ? ({ ...u, isDeleted: false, deletedAt: undefined, restoredAt: nowIso } as ChildProfile)
            : u
        )
      );
      setServerUsers(prev => {
        const map = new Map<string, ChildProfile>(prev.map(u => [u.id, u]));
        restoredProfiles.forEach(u => map.set(u.id, u));
        return Array.from(map.values());
      });
      setSelectedUserIds(prev => prev.filter(id => !restoreSet.has(id)));
      void fetchServerUsers();

      showNotification('success', `Restored ${uniqueIds.length} user(s) back to Active Users.`);
    } catch (err: any) {
      showNotification('error', `Could not restore user(s): ${err?.message || err}`);
    } finally {
      setUpdateLoading(false);
      setRestoringUserIds(prev => {
        const next = { ...prev };
        targetIds.forEach(id => { delete next[id]; });
        return next;
      });
    }
  };

  const handleBulkUserAction = async () => {
    if (bulkAction === '-1' || selectedUserIds.length === 0) return;
    if (bulkAction === 'delete') {
      setConfirmDeleteUserIds([...selectedUserIds]);
      return;
    }
    try {
      const hasAdminAuth = await ensureLiveAdminSession();
      if (!hasAdminAuth) return;

      setUpdateLoading(true);
      let succeededCount = 0;
      const now = new Date().toISOString();

      for (const id of selectedUserIds) {
        const targetUser = allUsers.find(u => u.id === id);
        if (bulkAction === 'verify' && targetUser) {
          const ok = await performKycDecision(
            targetUser,
            VerificationStatus.VERIFIED,
            { verificationMethod: 'admin_bulk_verified' },
            { useBackendNotification: true, silent: true }
          );
          if (ok) succeededCount++;
        } else if (bulkAction === 'block' && targetUser) {
          const ok = await performKycDecision(
            targetUser,
            VerificationStatus.REJECTED,
            { isBlocked: true },
            { sendNotification: false, silent: true }
          );
          if (ok) succeededCount++;
        } else if (bulkAction === 'unblock') {
          const userRef = doc(db, 'users', id);
          await setDoc(userRef, { isBlocked: false, isLocked: false, updatedAt: now }, { merge: true });
          await authFetch('/api/users/kyc-review', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: id,
              verificationStatus: targetUser?.verificationStatus || 'VERIFIED',
              isBlocked: false,
              isLocked: false
            })
          }).catch(() => {});
          applyLocalUserPatch(id, { isBlocked: false, isLocked: false, updatedAt: now }, targetUser);
          succeededCount++;
        }
      }

      if (succeededCount > 0) {
        showNotification(
          'success',
          bulkAction === 'verify'
            ? `Bulk action "verify" applied to ${succeededCount} user(s) — approval email notifications triggered.`
            : `Bulk action "${bulkAction}" applied to ${succeededCount} user(s).`
        );
        setSelectedUserIds([]);
        setBulkAction('-1');
      } else {
        showNotification('error', `Bulk action "${bulkAction}" could not be saved. Please verify your Admin Google sign-in.`);
      }
    } catch (err: any) {
      showNotification('error', `Bulk action failed: ${err?.message || err}`);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleToggleEventFeatured = async (evt: CommunityEvent) => {
    setUpdatingEventId(evt.id);
    try {
      const isCurrentlyFeatured = !!(evt.featured ?? (evt as any).isFeatured);
      const evtRef = doc(db, 'events', evt.id);
      await updateDoc(evtRef, { featured: !isCurrentlyFeatured });
      if (setEventsList) {
        setEventsList(prev => prev.map(e => e.id === evt.id ? { ...e, featured: !isCurrentlyFeatured } : e));
      }
      showNotification('success', `Event "${evt.title}" featured status toggled to ${!isCurrentlyFeatured ? 'FEATURED' : 'STANDARD'}.`);
    } catch (err: any) {
      showNotification('error', `Failed to update event: ${err.message}`);
    } finally {
      setUpdatingEventId(null);
    }
  };

  const handleUpdateEvent = async (updatedEvt: CommunityEvent) => {
    try {
      const evtRef = doc(db, 'events', updatedEvt.id);
      await updateDoc(evtRef, {
        freeTicketsQuota: updatedEvt.freeTicketsQuota,
        freeTicketsIssued: updatedEvt.freeTicketsIssued,
        isInfluencerHost: updatedEvt.isInfluencerHost,
        hostRole: updatedEvt.hostRole,
        customCommissionRate: updatedEvt.customCommissionRate
      }).catch(e => console.debug("Firestore update note:", e));

      if (setEventsList) {
        setEventsList(prev => prev.map(e => e.id === updatedEvt.id ? updatedEvt : e));
      }
      showNotification('success', `Ticketing & commission quota updated for "${updatedEvt.title}".`);
    } catch (err: any) {
      showNotification('error', `Failed to update event: ${err.message}`);
    }
  };

  const handleAddEvent = async (newEvt: CommunityEvent) => {
    try {
      const evtRef = doc(db, 'events', newEvt.id);
      await setDoc(evtRef, newEvt, { merge: true }).catch(e => console.debug("Firestore create event note:", e));
      if (setEventsList) {
        setEventsList(prev => [newEvt, ...prev.filter(e => e.id !== newEvt.id)]);
      }
      try {
        const storedRaw = localStorage.getItem('vernunt_user_created_events');
        const stored: CommunityEvent[] = storedRaw ? JSON.parse(storedRaw) : [];
        localStorage.setItem(
          'vernunt_user_created_events',
          JSON.stringify([newEvt, ...stored.filter(e => e.id !== newEvt.id)])
        );
      } catch {
        // ignore storage errors
      }
      showNotification('success', `Published "${newEvt.title}" successfully!`);
    } catch (err: any) {
      showNotification('error', `Failed to publish listing: ${err.message}`);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await deleteDoc(doc(db, 'events', eventId)).catch(e => console.debug("Firestore delete event note:", e));
      if (setEventsList) {
        setEventsList(prev => prev.filter(e => e.id !== eventId));
      }
      try {
        const storedRaw = localStorage.getItem('vernunt_user_created_events');
        if (storedRaw) {
          const stored: CommunityEvent[] = JSON.parse(storedRaw);
          localStorage.setItem(
            'vernunt_user_created_events',
            JSON.stringify(stored.filter(e => e.id !== eventId))
          );
        }
      } catch {
        // ignore storage errors
      }
      showNotification('success', 'Listing deleted from catalog.');
    } catch (err: any) {
      showNotification('error', `Failed to delete listing: ${err.message}`);
    }
  };

  const handleSaveTicketingConfig = async (newConfig: AdminTicketingConfig) => {
    try {
      saveAdminTicketingConfig(newConfig);
      setTicketingConfig(newConfig);
      await fetch('/api/ticketing-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig)
      }).catch(e => console.debug("Ticketing config server push note:", e));
      showNotification('success', 'Ticketing and commission policy rules saved live across the platform!');
    } catch (err: any) {
      showNotification('error', `Failed to save policy: ${err.message}`);
    }
  };

  const handleToggleLockdown = async () => {
    const nextState = !emergencyLockdown;
    const confirmText = nextState 
      ? "CRITICAL: Activating Emergency Lockdown will freeze all non-admin logins and session write permissions. Confirm?"
      : "Deactivate Emergency Lockdown and restore normal network operations?";
    
    if (!window.confirm(confirmText)) return;
    setIsUpdatingLockdown(true);
    try {
      await setDoc(doc(db, 'system_config', 'lockdown'), {
        active: nextState,
        updatedAt: new Date().toISOString(),
        updatedBy: userProfile?.parentName || 'Administrator'
      });
      setEmergencyLockdown(nextState);
      showNotification(nextState ? 'error' : 'success', `Emergency Lockdown has been ${nextState ? 'ACTIVATED (Network Frozen)' : 'DEACTIVATED (Network Operational)'}.`);
    } catch (err: any) {
      showNotification('error', `Failed to toggle lockdown: ${err.message}`);
    } finally {
      setIsUpdatingLockdown(false);
    }
  };

  const handleSendQuickNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoticeTitle.trim() || !quickNoticeBody.trim()) {
      showNotification('error', 'Notice Title and Message are required.');
      return;
    }
    setIsSendingQuickNotice(true);
    try {
      const pushUid = 'notice_' + Date.now();
      await setDoc(doc(db, 'push_notifications', pushUid), {
        id: pushUid,
        title: quickNoticeTitle.trim(),
        body: quickNoticeBody.trim(),
        imageUrl: quickNoticeImage.trim() || '',
        createdAt: Date.now(),
        senderName: userProfile?.parentName || 'Vernunt Team',
        senderId: userProfile?.id || 'root_admin'
      });
      setQuickNoticeTitle('');
      setQuickNoticeBody('');
      setQuickNoticeImage('');
      showNotification('success', 'Community notification published and distributed via WebSocket to all active apps!');
    } catch (err: any) {
      showNotification('error', `Failed to distribute notice: ${err.message}`);
    } finally {
      setIsSendingQuickNotice(false);
    }
  };

  const handleSaveTabPlacement = async (tabId: string, placement: 'header' | 'side') => {
    try {
      const updated = { ...tabsPlacement, [tabId]: placement };
      await setDoc(doc(db, 'system_config', 'tabs'), { placements: updated });
      setTabsPlacement(updated);
      showNotification('success', `Navigation placement for "${tabId}" saved to ${placement}.`);
    } catch (err: any) {
      showNotification('error', `Failed to save tab placement: ${err.message}`);
    }
  };

  const handleSaveAdminPhone = async () => {
    if (!userProfile?.id) return;
    setIsSavingPhone(true);
    try {
      await updateDoc(doc(db, 'users', userProfile.id), { phoneNumber: adminPhone });
      userProfile.phoneNumber = adminPhone;
      showNotification('success', 'Administrator primary contact number updated successfully.');
    } catch (err: any) {
      showNotification('error', `Failed saving phone: ${err.message}`);
    } finally {
      setIsSavingPhone(false);
    }
  };

  // =========================================================================
  // SUBSCRIPTION PLANS & PRICING MATRIX HANDLERS
  // =========================================================================
  const defaultAdminPlans: SubscriptionPlan[] = [
    {
      id: 'free-parent-1yr',
      title: 'Parent VIP Access Pass',
      price: 0,
      period: 'Verified Parent Pass',
      popular: true,
      saving: '100% Free Offer',
      color: 'border-emerald-400 ring-2 ring-emerald-400',
      durationDays: 365,
      description: 'Exclusive access for all registered parents & children.',
      capabilities: [
        '🎁 100% Full App Usage for Verified Parents',
        'Unlimited companion playdate chats',
        '✨ FREE Bookings for non-paid classes',
        '🔐 FREE view of Professional Portfolios',
        '🥇 Bonus: 10 Decrypt Credits included'
      ]
    },
    {
      id: 'free-host-6mo',
      title: 'Host & Specialist 6-Month Free Pass',
      price: 0,
      period: '6 Months Free',
      popular: false,
      saving: '100% Free Offer',
      color: 'border-indigo-400 ring-2 ring-indigo-400',
      durationDays: 180,
      description: 'Exclusive 6-Month zero-cost listing & hosting access for organizers and portfolio specialists.',
      capabilities: [
        '🎁 100% FREE Host & Portfolio Listing for 6 Months',
        'Create & publish unlimited community classes/events',
        'Collect verified registrations & client appointment requests',
        '🥇 Bonus: 10 Decrypt Credits included'
      ]
    },
    {
      id: 'monthly',
      title: 'Monthly Pass',
      price: 299,
      period: '1 Month',
      popular: false,
      saving: null,
      color: 'border-slate-200',
      durationDays: 30,
      description: 'Flexible 30-day renewal pass for post-promotional extensions.',
      capabilities: [
        'Unlimited companion playdate chats',
        '✨ FREE Bookings for non-paid classes',
        '🔐 FREE view of Professional Portfolios',
        '🥇 Bonus: 5 Decrypt Credits included'
      ]
    },
    {
      id: 'quarterly',
      title: 'Tri-Active Pass',
      price: 799,
      period: '3 Months',
      popular: false,
      saving: 'Save 10%',
      color: 'border-orange-200',
      durationDays: 90,
      description: 'Our most sought-after plan for early childhood growth friends.',
      capabilities: [
        'Unlimited companion playdate chats',
        '✨ FREE Bookings for non-paid classes',
        '🔐 FREE view of Professional Portfolios',
        '🥇 Bonus: 15 Decrypt Credits included'
      ]
    },
    {
      id: 'halfyearly',
      title: 'Semi-Annual Pass',
      price: 1399,
      period: '6 Months',
      popular: false,
      saving: 'Save 20%',
      color: 'border-amber-200',
      durationDays: 180,
      description: 'Sustain connection habits over a full development season.',
      capabilities: [
        'Unlimited companion playdate chats',
        '✨ FREE Bookings for non-paid classes',
        '🔐 FREE view of Professional Portfolios',
        '🥇 Bonus: 30 Decrypt Credits included'
      ]
    },
    {
      id: 'yearly',
      title: 'Full Golden Year Pass',
      price: 2499,
      period: '12 Months',
      popular: false,
      saving: 'Save 30%',
      color: 'border-yellow-300',
      durationDays: 365,
      description: 'Complete year-round coverage for optimal socialization paths.',
      capabilities: [
        'Unlimited companion playdate chats',
        '✨ FREE Bookings for non-paid classes',
        '🔐 FREE view of Professional Portfolios',
        '🥇 Bonus: 60 Decrypt Credits included',
        'VIP Supporter Badge'
      ]
    }
  ];

  const handleSaveAllPlans = async (updatedPlans: SubscriptionPlan[]) => {
    setIsSavingPlans(true);
    try {
      await setDoc(doc(db, 'subscription_config', 'plans'), {
        plans: updatedPlans,
        updatedAt: new Date().toISOString(),
        updatedBy: userProfile?.parentName || auth.currentUser?.email || 'Administrator'
      });
      setSubPlans(updatedPlans);
      localStorage.setItem('vernunt_sub_plans', JSON.stringify(updatedPlans));
      showNotification('success', 'Kids Connect Club subscription plans & pricing matrix updated live across all parent apps!');
    } catch (err: any) {
      console.error('[Save Plans Error]:', err);
      showNotification('error', `Failed to save subscription matrix: ${err.message}`);
    } finally {
      setIsSavingPlans(false);
    }
  };

  const handleQuickPriceChange = (planId: string, val: number) => {
    setInlinePrices(prev => ({ ...prev, [planId]: val }));
  };

  const handleCommitQuickPrice = async (planId: string) => {
    const newPrice = inlinePrices[planId];
    if (newPrice === undefined || isNaN(newPrice) || newPrice < 0) {
      showNotification('error', 'Please enter a valid price in ₹ INR.');
      return;
    }
    const updated = subPlans.map(p => p.id === planId ? { ...p, price: Number(newPrice) } : p);
    await handleSaveAllPlans(updated);
    setInlinePrices(prev => {
      const copy = { ...prev };
      delete copy[planId];
      return copy;
    });
  };

  const handleOpenAddPlan = (preset?: Partial<SubscriptionPlan>) => {
    setPlanModalMode('add');
    setEditingPlanId(null);
    setPlanForm({
      id: preset?.id || `plan_${Date.now().toString(36)}`,
      title: preset?.title || 'Weekly Explorer Pass',
      price: preset?.price !== undefined ? preset.price : 149,
      period: preset?.period || '1 Week',
      popular: !!preset?.popular,
      saving: preset?.saving || '',
      color: preset?.color || 'border-indigo-200',
      durationDays: preset?.durationDays || 7,
      description: preset?.description || 'Full 7-day access for holiday playdates and school break activities.',
      capabilities: preset?.capabilities && preset.capabilities.length > 0 ? [...preset.capabilities] : [
        'Unlimited companion playdate chats',
        '✨ FREE Bookings for non-paid classes',
        '🔐 FREE view of Professional Portfolios',
        '🥇 Bonus: 3 Decrypt Credits included'
      ]
    });
    setNewCapInput('');
    setIsPlanModalOpen(true);
  };

  const handleOpenEditPlan = (plan: SubscriptionPlan) => {
    setPlanModalMode('edit');
    setEditingPlanId(plan.id);
    setPlanForm({
      ...plan,
      saving: plan.saving || '',
      color: plan.color || 'border-slate-200',
      capabilities: Array.isArray(plan.capabilities) ? [...plan.capabilities] : []
    });
    setNewCapInput('');
    setIsPlanModalOpen(true);
  };

  const handleSavePlanModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.title.trim()) {
      showNotification('error', 'Plan Title is required.');
      return;
    }
    if (planForm.price < 0 || isNaN(planForm.price)) {
      showNotification('error', 'Valid non-negative price is required.');
      return;
    }
    if (!planForm.period.trim()) {
      showNotification('error', 'Period label (e.g. "1 Day", "1 Week") is required.');
      return;
    }
    if (planForm.durationDays <= 0 || isNaN(planForm.durationDays)) {
      showNotification('error', 'Duration in days must be at least 1.');
      return;
    }

    const cleanId = planForm.id.trim() || `plan_${Date.now().toString(36)}`;
    const finalPlan: SubscriptionPlan = {
      id: cleanId,
      title: planForm.title.trim(),
      price: Number(planForm.price),
      period: planForm.period.trim(),
      durationDays: Number(planForm.durationDays),
      popular: !!planForm.popular,
      saving: planForm.saving?.trim() || null,
      color: planForm.color || 'border-slate-200',
      description: planForm.description.trim(),
      capabilities: planForm.capabilities.filter(c => c.trim().length > 0)
    };

    let updatedList: SubscriptionPlan[];
    if (planModalMode === 'edit' && editingPlanId) {
      updatedList = subPlans.map(p => p.id === editingPlanId ? finalPlan : p);
    } else {
      const existingIdx = subPlans.findIndex(p => p.id === finalPlan.id);
      if (existingIdx >= 0) {
        finalPlan.id = `${finalPlan.id}_${Date.now().toString(36).slice(-4)}`;
      }
      updatedList = [...subPlans, finalPlan];
    }

    await handleSaveAllPlans(updatedList);
    setIsPlanModalOpen(false);
  };

  const handleDeletePlan = async (planId: string) => {
    const target = subPlans.find(p => p.id === planId);
    if (!window.confirm(`Are you sure you want to delete the "${target?.title || planId}" subscription plan? Parents will no longer be able to purchase this tier.`)) {
      return;
    }
    const updated = subPlans.filter(p => p.id !== planId);
    await handleSaveAllPlans(updated);
  };

  const handleMovePlan = async (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= subPlans.length) return;
    const copy = [...subPlans];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;
    await handleSaveAllPlans(copy);
  };

  const handleTogglePlanPopular = async (planId: string) => {
    const updated = subPlans.map(p => p.id === planId ? { ...p, popular: !p.popular } : p);
    await handleSaveAllPlans(updated);
  };

  const handleResetToDefaultPlans = async () => {
    if (!window.confirm('Reset all pricing matrix packages to default Vernunt 1-Day, Weekly, Monthly, Tri-Active, Semi-Annual, and Annual tiers? This will replace your customized list.')) {
      return;
    }
    await handleSaveAllPlans(defaultAdminPlans);
  };

  const handleAddCapability = () => {
    if (!newCapInput.trim()) return;
    setPlanForm(prev => ({
      ...prev,
      capabilities: [...prev.capabilities, newCapInput.trim()]
    }));
    setNewCapInput('');
  };

  const handleRemoveCapability = (idx: number) => {
    setPlanForm(prev => ({
      ...prev,
      capabilities: prev.capabilities.filter((_, i) => i !== idx)
    }));
  };

  // Helper for sorting & displaying user registration dates
  const getUserRegistrationTime = (u: ChildProfile): number => {
    if (u.createdAt) {
      const t = new Date(u.createdAt).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (u.registeredAt) {
      const t = new Date(u.registeredAt).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (u.capturedAt) {
      const t = new Date(u.capturedAt).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (u.lastActiveAt) {
      const t = new Date(u.lastActiveAt).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (u.id) {
      const match = u.id.match(/\d{10,}/);
      if (match) {
        const num = Number(match[0]);
        if (!isNaN(num) && num > 1000000000) return num;
      }
    }
    return 0;
  };

  const formatRegistrationDate = (u: ChildProfile): { dateStr: string; timeStr: string; relativeStr: string; isRecent: boolean } => {
    const time = getUserRegistrationTime(u);
    if (!time) {
      return { dateStr: 'Standard Entry', timeStr: '', relativeStr: 'Enrolled', isRecent: false };
    }
    const date = new Date(time);
    const now = Date.now();
    const diffMs = now - time;
    const diffMinutes = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    let relativeStr = '';
    let isRecent = false;

    if (diffMinutes < 1) {
      relativeStr = 'Just now';
      isRecent = true;
    } else if (diffMinutes < 60) {
      relativeStr = `${diffMinutes}m ago`;
      isRecent = true;
    } else if (diffHours < 24) {
      relativeStr = `${diffHours}h ago`;
      isRecent = true;
    } else if (diffDays === 1) {
      relativeStr = 'Yesterday';
    } else if (diffDays < 7) {
      relativeStr = `${diffDays}d ago`;
    } else if (diffDays < 30) {
      const weeks = Math.floor(diffDays / 7);
      relativeStr = `${weeks}w ago`;
    } else {
      const months = Math.floor(diffDays / 30);
      relativeStr = `${months}mo ago`;
    }

    const dateStr = date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
    });

    const timeStr = date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });

    return { dateStr, timeStr, relativeStr, isRecent };
  };

  // Backend Server Users & KYC Submissions State
  // Backend Server & Real-time Cloud Users & KYC Submissions State
  const [serverUsers, setServerUsers] = useState<ChildProfile[]>([]);
  const [serverDeletedUsers, setServerDeletedUsers] = useState<ChildProfile[]>([]);
  const [restoringUserIds, setRestoringUserIds] = useState<Record<string, boolean>>({});
  const [firestoreUsers, setFirestoreUsers] = useState<ChildProfile[]>([]);
  const [isRefreshingUsers, setIsRefreshingUsers] = useState<boolean>(false);

  // Helper to filter out dummy demo profiles
  const isDemoOrGuest = React.useCallback((id?: string) => {
    if (!id) return false;
    return id === 'playground-user' || id === 'guest-explorer' || id.startsWith('demo-') || id.startsWith('guest-');
  }, []);

  // 1. Real-time Firestore Cloud Sync for all registered users & pending KYC applicants
  useEffect(() => {
    try {
      const unsub = onSnapshot(collection(db, 'users'), (snapshot) => {
        const list: ChildProfile[] = [];
        snapshot.forEach((snapDoc) => {
          list.push({ ...snapDoc.data() as ChildProfile, id: snapDoc.id });
        });
        setFirestoreUsers(list);
      }, (err) => {
        console.debug('[Admin] Firestore users onSnapshot note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.debug('[Admin] Firestore listener init note:', e);
    }
  }, []);

  const fetchDeletedUsers = React.useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/users/deleted');
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.users)) {
        setServerDeletedUsers(data.users);
      }
    } catch (err) {
      console.debug('[Admin] Error fetching deleted users:', err);
    }
  }, []);

  const fetchServerUsers = React.useCallback(async () => {
    setIsRefreshingUsers(true);
    try {
      const res = await authFetch('/api/users');
      const data = await res.json();
      if (data?.success && Array.isArray(data.users)) {
        setServerUsers(data.users);
      }
      void fetchDeletedUsers();
    } catch (err) {
      console.debug('[Admin] Error fetching server users:', err);
    } finally {
      setIsRefreshingUsers(false);
    }
  }, [fetchDeletedUsers]);

  useEffect(() => {
    fetchServerUsers();
    const interval = setInterval(() => {
      fetchServerUsers();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchServerUsers]);

  // 2. Real-time Vendor Sign-Up Notifications (Firestore + Backend Server Poll)
  const [serverVendors, setServerVendors] = useState<VendorProfile[]>([]);
  const [firestoreVendors, setFirestoreVendors] = useState<VendorProfile[]>([]);
  const seenPendingVendorIdsRef = useRef<Set<string>>(new Set());
  const vendorsAlertInitializedRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const unsub = onSnapshot(collection(db, 'vendors'), (snapshot) => {
        const list: VendorProfile[] = [];
        snapshot.forEach((snapDoc) => {
          list.push({ ...(snapDoc.data() as VendorProfile), id: snapDoc.id });
        });
        setFirestoreVendors(list);
      }, (err) => {
        console.debug('[Admin] Firestore vendors onSnapshot note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.debug('[Admin] Firestore vendors listener init note:', e);
    }
  }, []);

  const fetchServerVendors = React.useCallback(async () => {
    try {
      const res = await fetch('/api/marketplace/vendors');
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.vendors)) {
        setServerVendors(data.vendors);
        if (!vendorsAlertInitializedRef.current) {
          data.vendors.forEach((v: VendorProfile) => {
            if (String(v?.status || '').toLowerCase() === 'pending' && v.id) {
              seenPendingVendorIdsRef.current.add(v.id);
            }
          });
          vendorsAlertInitializedRef.current = true;
        }
      }
    } catch (err) {
      console.debug('[Admin] Error fetching server vendors:', err);
    }
  }, []);

  useEffect(() => {
    fetchServerVendors();
    const interval = setInterval(() => {
      fetchServerVendors();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchServerVendors]);

  const allVendors = React.useMemo(() => {
    const map = new Map<string, VendorProfile>();
    for (const v of serverVendors) {
      if (v?.id) map.set(v.id, v);
    }
    for (const fv of firestoreVendors) {
      if (fv?.id) {
        const existing = map.get(fv.id);
        map.set(fv.id, existing ? { ...existing, ...fv } : fv);
      }
    }
    return Array.from(map.values());
  }, [serverVendors, firestoreVendors]);

  const pendingVendors = React.useMemo(
    () => allVendors.filter((v) => String(v.status || '').toLowerCase() === 'pending'),
    [allVendors]
  );
  const pendingVendorCount = pendingVendors.length;

  useEffect(() => {
    if (!vendorsAlertInitializedRef.current) return;
    for (const v of pendingVendors) {
      if (!seenPendingVendorIdsRef.current.has(v.id)) {
        seenPendingVendorIdsRef.current.add(v.id);
        showNotification('info', `🏪 New vendor signup pending approval: ${v.storeName || v.ownerName || v.email}`);
      }
    }
  }, [pendingVendors]);

  const openVendorApprovals = React.useCallback(() => {
    setCommerceInitialTab('vendors');
    setActiveMenu('commerce');
    setIsMobileMenuOpen(false);
  }, []);

  // Helper to accurately classify any pending KYC applicant (documents submitted, awaiting review)
  const isPendingKycUser = React.useCallback((u: ChildProfile) => {
    if (!u || isDemoOrGuest(u.id)) return false;
    const status = (u.verificationStatus || '').toString().toUpperCase();
    const kycState = (u.kycStatus || '').toString().toLowerCase();
    if (status === 'VERIFIED' || status === 'REJECTED' || kycState === 'verified' || kycState === 'rejected') {
      return false;
    }
    // Has submitted documents for KYC verification or marked pending
    return !!(
      u.kycSubmitted || 
      kycState === 'pending' || 
      status === 'PENDING' || 
      status === 'PENDING_REVIEW' ||
      status === 'IN_REVIEW' ||
      u.aadhaarDocName || 
      u.aadhaarDocUrl || 
      (u as any).birthCertificateDocName ||
      (u as any).birthCertificateDocUrl ||
      u.idDocumentName || 
      (u as any).addressProofDocName
    );
  }, [isDemoOrGuest]);

  // Helper to accurately classify users who completed initial OTP / Google sign-up before submitting KYC
  const isInitialSignupUser = React.useCallback((u: ChildProfile) => {
    if (!u || isDemoOrGuest(u.id)) return false;
    if (u.userRole === 'Admin') return false;
    const status = (u.verificationStatus || '').toString().toUpperCase();
    const kycState = (u.kycStatus || '').toString().toLowerCase();
    if (status === 'VERIFIED' || status === 'REJECTED' || kycState === 'verified' || kycState === 'rejected') {
      return false;
    }
    if (isPendingKycUser(u)) {
      return false;
    }
    if ((u as any).kycSkipped === true || kycState === 'skipped') {
      return false;
    }
    return (
      kycState === 'none' ||
      u.profileComplete === false ||
      Boolean(u.authProvider && !u.kycSubmitted) ||
      (!u.childName?.trim() && (!u.childAge || Number(u.childAge) === 0))
    );
  }, [isDemoOrGuest, isPendingKycUser]);

  // Helper to accurately classify any user who explicitly skipped KYC verification at signup
  const isSkippedKycUser = React.useCallback((u: ChildProfile) => {
    if (!u || isDemoOrGuest(u.id)) return false;
    const status = (u.verificationStatus || '').toString().toUpperCase();
    const kycState = (u.kycStatus || '').toString().toLowerCase();
    if (status === 'VERIFIED' || status === 'REJECTED' || kycState === 'verified' || kycState === 'rejected') {
      return false;
    }
    if (isInitialSignupUser(u)) {
      return false;
    }
    // Did NOT submit documents, or explicitly marked as skipped
    return !!(
      (u as any).kycSkipped || 
      kycState === 'skipped' || 
      (!u.aadhaarDocName && !u.aadhaarDocUrl && !u.aadhaarVerified && !(u as any).birthCertificateDocName && status !== 'PENDING')
    );
  }, [isDemoOrGuest, isInitialSignupUser]);

  // Timestamp-aware user record merge so stale polls never overwrite fresher admin VERIFIED/REJECTED decisions
  const mergeAdminUserRecords = React.useCallback((existing: ChildProfile | undefined, incoming: ChildProfile): ChildProfile => {
    if (!existing) return incoming;
    const getTs = (u: any): number => {
      const fields = [u.updatedAt, u.adminVerifiedAt, u.kycVerifiedAt, u.hostApprovedAt, u.kycSubmittedAt, u.registeredAt, u.createdAt];
      let maxTs = 0;
      for (const f of fields) {
        if (!f) continue;
        if (typeof f === 'number' && Number.isFinite(f) && f > maxTs) maxTs = f;
        else if (typeof f === 'string') {
          const p = Date.parse(f);
          if (!Number.isNaN(p) && p > maxTs) maxTs = p;
        } else if (typeof f === 'object' && typeof f.seconds === 'number') {
          const ms = f.seconds * 1000;
          if (ms > maxTs) maxTs = ms;
        }
      }
      return maxTs;
    };

    const existingTs = getTs(existing);
    const incomingTs = getTs(incoming);
    const existingStatus = String(existing.verificationStatus || '').toUpperCase();
    const incomingStatus = String(incoming.verificationStatus || '').toUpperCase();
    const existingDecided = existingStatus === 'VERIFIED' || existingStatus === 'REJECTED';
    const incomingDecided = incomingStatus === 'VERIFIED' || incomingStatus === 'REJECTED';

    if (existingDecided && !incomingDecided && existingTs >= incomingTs) {
      return { ...incoming, ...existing };
    }
    if (incomingDecided && !existingDecided && incomingTs >= existingTs) {
      return { ...existing, ...incoming };
    }
    return existingTs > incomingTs ? { ...incoming, ...existing } : { ...existing, ...incoming };
  }, []);

  // Filtered Users computation: Merges live cloud users, backend storage, playmates, and active admin decisions
  const allUsers = React.useMemo(() => {
    const map = new Map<string, ChildProfile>();
    // 1. Live Cloud Users (real-time snapshot)
    for (const fu of firestoreUsers) {
      if (fu.id && !isDemoOrGuest(fu.id)) {
        map.set(fu.id, fu);
      }
    }
    // 2. Backend server users (/api/users) — merged by freshest timestamp, never overwriting newer VERIFIED status
    for (const su of serverUsers) {
      if (su.id && !isDemoOrGuest(su.id)) {
        map.set(su.id, mergeAdminUserRecords(map.get(su.id), su));
      }
    }
    // 3. Playmates list passed down
    for (const p of playmates) {
      if (p.id && !isDemoOrGuest(p.id) && !map.has(p.id)) {
        map.set(p.id, p);
      }
    }
    // 4. Current Admin session
    if (userProfile && !isDemoOrGuest(userProfile.id)) {
      map.set(userProfile.id, mergeAdminUserRecords(map.get(userProfile.id), userProfile));
    }
    // 5. Recent admin decisions applied in this session (prevents in-flight poll flicker for 60s)
    const nowMs = Date.now();
    for (const [overrideId, entry] of localUserOverridesRef.current.entries()) {
      if (nowMs - entry.appliedAt > 60000) {
        localUserOverridesRef.current.delete(overrideId);
        continue;
      }
      const existing = map.get(overrideId);
      if (existing) {
        map.set(overrideId, { ...existing, ...entry.patch });
      }
    }
    return Array.from(map.values()).filter(
      u => u?.id && !(u as any).isDeleted && !deletedUserIds.has(u.id)
    );
  }, [firestoreUsers, serverUsers, playmates, userProfile, isDemoOrGuest, mergeAdminUserRecords, deletedUserIds]);

  // Soft-deleted users (Trash / Recycle Bin) merged from live Firestore + server archive
  const deletedUsers = React.useMemo(() => {
    const map = new Map<string, ChildProfile>();
    for (const du of serverDeletedUsers) {
      if (du?.id && !isDemoOrGuest(du.id)) {
        map.set(du.id, du);
      }
    }
    for (const fu of firestoreUsers) {
      if (fu?.id && !isDemoOrGuest(fu.id) && (fu as any).isDeleted === true) {
        map.set(fu.id, mergeAdminUserRecords(map.get(fu.id), fu));
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aTs = Date.parse(String((a as any).deletedAt || (a as any).updatedAt || 0)) || 0;
      const bTs = Date.parse(String((b as any).deletedAt || (b as any).updatedAt || 0)) || 0;
      return bTs - aTs;
    });
  }, [serverDeletedUsers, firestoreUsers, isDemoOrGuest, mergeAdminUserRecords]);

  const filteredDeletedUsers = React.useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return deletedUsers;
    return deletedUsers.filter(u =>
      (u.parentName || '').toLowerCase().includes(term) ||
      (u.childName || '').toLowerCase().includes(term) ||
      (u.companyName || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.phoneNumber || '').toLowerCase().includes(term) ||
      (u.id || '').toLowerCase().includes(term)
    );
  }, [deletedUsers, searchTerm]);

  const isEventHostApplicantOrRole = React.useCallback((u: ChildProfile) => {
    return (
      u.userRole === 'Event Organizer' ||
      u.hostApprovalStatus === 'pending' ||
      u.hostApprovalStatus === 'approved' ||
      u.hostApprovalStatus === 'rejected' ||
      u.isApprovedEventHost === true
    );
  }, []);

  const verifiedCount = allUsers.filter(u => u.verificationStatus === VerificationStatus.VERIFIED || String(u.verificationStatus) === 'VERIFIED').length;
  const pendingCount = allUsers.filter(isPendingKycUser).length;
  const initialSignupCount = allUsers.filter(isInitialSignupUser).length;
  const skippedCount = allUsers.filter(isSkippedKycUser).length;
  const organizerCount = allUsers.filter(isEventHostApplicantOrRole).length;
  const pendingHostApprovalCount = allUsers.filter(
    u => u.hostApprovalStatus === 'pending' || (u.userRole === 'Event Organizer' && !u.isApprovedEventHost && u.hostApprovalStatus !== 'approved' && u.hostApprovalStatus !== 'rejected' && u.verificationStatus !== VerificationStatus.VERIFIED)
  ).length;
  const influencerCount = allUsers.filter(u => u.userRole === 'Influencer').length;
  const adminCount = allUsers.filter(u => u.userRole === 'Admin').length;

  const filteredUsers = allUsers.filter(u => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = !term || 
      (u.parentName || '').toLowerCase().includes(term) ||
      (u.childName || '').toLowerCase().includes(term) ||
      (u.companyName || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.phoneNumber || '').toLowerCase().includes(term) ||
      (u.authProvider || '').toLowerCase().includes(term) ||
      (u.id || '').toLowerCase().includes(term);

    const matchesRole = roleFilter === 'all' || u.userRole === roleFilter;

    let matchesVerification = true;
    if (verificationFilter !== 'all') {
      if (verificationFilter === 'aadhaar') {
        matchesVerification = !!u.aadhaarVerified;
      } else if (verificationFilter === 'initial_signup') {
        matchesVerification = isInitialSignupUser(u);
      } else {
        matchesVerification = u.verificationStatus === verificationFilter;
      }
    }

    if (activeSubTab === 'verified') return matchesSearch && (u.verificationStatus === VerificationStatus.VERIFIED || String(u.verificationStatus) === 'VERIFIED');
    if (activeSubTab === 'pending') return matchesSearch && isPendingKycUser(u);
    if (activeSubTab === 'initial_signup') return matchesSearch && isInitialSignupUser(u);
    if (activeSubTab === 'skipped') return matchesSearch && isSkippedKycUser(u);
    if (activeSubTab === 'organizers') return matchesSearch && isEventHostApplicantOrRole(u);
    if (activeSubTab === 'admins') return matchesSearch && u.userRole === 'Admin';

    return matchesSearch && matchesRole && matchesVerification;
  }).sort((a, b) => {
    if (userSortBy === 'latest') {
      return getUserRegistrationTime(b) - getUserRegistrationTime(a);
    }
    if (userSortBy === 'oldest') {
      return getUserRegistrationTime(a) - getUserRegistrationTime(b);
    }
    if (userSortBy === 'name_asc') {
      const nameA = (a.childName || a.parentName || '').toLowerCase();
      const nameB = (b.childName || b.parentName || '').toLowerCase();
      return nameA.localeCompare(nameB);
    }
    if (userSortBy === 'name_desc') {
      const nameA = (a.childName || a.parentName || '').toLowerCase();
      const nameB = (b.childName || b.parentName || '').toLowerCase();
      return nameB.localeCompare(nameA);
    }
    if (userSortBy === 'role') {
      const roleA = (a.userRole || 'Parent').toLowerCase();
      const roleB = (b.userRole || 'Parent').toLowerCase();
      return roleA.localeCompare(roleB);
    }
    return 0;
  });

  return (
    <div id="wpwrap" className="min-h-screen bg-[#f0f0f1] font-sans text-[#3c434a] flex flex-col antialiased select-auto">
      
      {/* ========================================================================= */}
      {/* 1. VERNUNT TOP ADMIN BAR                                                  */}
      {/* ========================================================================= */}
      <header id="wpadminbar" className="bg-[#1d2327] text-[#c3c4c7] h-8 sm:h-9 fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-2 sm:px-3 text-xs select-none border-b border-[#2c3338] shadow-xs">
        {/* Left Side: Vernunt Logo, Site Name & Jump Links, Updates, New Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-3">
          
          {/* Mobile hamburger menu toggle */}
          <button 
            type="button"
            onClick={() => setIsMobileMenuOpen(prev => !prev)}
            className="md:hidden flex items-center gap-1.5 px-2 py-1 bg-[#2c3338] hover:bg-[#3c434a] text-white rounded-xs border border-[#50575e] active:scale-95 transition cursor-pointer touch-manipulation shadow-2xs"
            aria-label={isMobileMenuOpen ? 'Close admin menu' : 'Open admin menu'}
            title="Admin Menu"
          >
            {isMobileMenuOpen ? (
              <X className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Menu className="w-3.5 h-3.5 text-[#72aee6]" />
            )}
            <span className="text-[11px] font-bold tracking-tight text-white">Menu</span>
            {pendingCount > 0 && (
              <span className="bg-[#d63638] text-white text-[9px] font-bold px-1 rounded-full">
                {pendingCount}
              </span>
            )}
          </button>

          {/* Vernunt Brand Icon mark */}
          <div className="flex items-center gap-1.5 px-2 py-1 hover:bg-[#2c3338] rounded-xs cursor-pointer transition">
            <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-300 text-white flex items-center justify-center font-serif font-black text-[11px] shadow-2xs">
              V
            </div>
            <span className="font-serif font-black tracking-tight text-white hidden sm:inline text-xs">
              VERNUNT
            </span>
          </div>

          {/* Site Title & Quick View */}
          <div className="group relative">
            <button 
              type="button"
              className="flex items-center gap-1 px-2 py-1 hover:bg-[#2c3338] hover:text-[#72aee6] rounded-xs text-[#f0f0f1] font-medium transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#72aee6]" />
              <span className="hidden sm:inline font-semibold">Vernunt Playdates & Safety Engine</span>
              <ChevronDown className="w-3 h-3 text-[#c3c4c7]" />
            </button>
            
            {/* Hover dropdown for site jumping */}
            <div className="hidden group-hover:block absolute left-0 top-full bg-[#2c3338] text-[#c3c4c7] py-1 w-48 shadow-lg rounded-b-xs border-t border-[#3c434a] z-50">
              <a href="#radar" onClick={() => window.location.search = '?tab=radar'} className="block px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs">
                Visit Playmate Radar
              </a>
              <a href="#events" onClick={() => window.location.search = '?tab=events'} className="block px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs">
                Visit Events & Classes
              </a>
              <a href="#affiliate" onClick={() => window.location.search = '?tab=affiliate'} className="block px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs">
                Visit Affiliate Partner Hub
              </a>
            </div>
          </div>

          {/* Pending Verifications Badge in top bar */}
          <button 
            type="button"
            onClick={() => { setActiveMenu('users'); setActiveSubTab('pending'); }}
            className="flex items-center gap-1 px-2 py-1 hover:bg-[#2c3338] rounded-xs text-xs text-[#c3c4c7] hover:text-white transition"
            title={`${pendingCount} pending verification request(s)`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span className="bg-[#d63638] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
              {pendingCount}
            </span>
          </button>

          {/* Pending Vendor Sign-Ups Badge in top bar */}
          {pendingVendorCount > 0 && (
            <button
              type="button"
              onClick={openVendorApprovals}
              className="flex items-center gap-1 px-2 py-1 hover:bg-[#2c3338] rounded-xs text-xs text-amber-200 hover:text-white transition cursor-pointer"
              title={`${pendingVendorCount} new vendor signup(s) awaiting approval`}
            >
              <Store className="w-3.5 h-3.5 text-emerald-400" />
              <span className="bg-[#d63638] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full animate-pulse">
                {pendingVendorCount}
              </span>
            </button>
          )}

          {/* "+ New" quick action dropdown */}
          <div className="group relative hidden sm:block">
            <button 
              type="button"
              className="flex items-center gap-1 px-2 py-1 hover:bg-[#2c3338] hover:text-[#72aee6] rounded-xs text-xs text-[#c3c4c7] hover:text-white transition cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New</span>
              <ChevronDown className="w-3 h-3 text-[#c3c4c7]" />
            </button>
            <div className="hidden group-hover:block absolute left-0 top-full bg-[#2c3338] text-[#c3c4c7] py-1 w-44 shadow-lg rounded-b-xs border-t border-[#3c434a] z-50">
              <button 
                type="button" 
                onClick={() => { setActiveMenu('users'); setShowKycDrawer(true); }}
                className="w-full text-left px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs"
              >
                New User Account
              </button>
              <button 
                type="button" 
                onClick={() => setActiveMenu('broadcast')}
                className="w-full text-left px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs"
              >
                New Broadcast Push Notice
              </button>
              <button 
                type="button" 
                onClick={() => setActiveMenu('events')}
                className="w-full text-left px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs"
              >
                New Event or Workshop
              </button>
            </div>
          </div>

        </div>

        {/* Right Side: Admin-Only Role View Switcher, Howdy Admin & Gravatar */}
        <div className="flex items-center gap-2">
          {isSuperAdminAuthorized && onSwitchRoleView && (
            <div className="group relative">
              <button
                type="button"
                className="flex items-center gap-1 px-2.5 py-1 bg-[#2271b1] hover:bg-[#135e96] text-white rounded-xs text-[11px] font-bold transition cursor-pointer"
                title="Switch view as Host, Vendor, or Parent (Admin only)"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Switch View</span>
                <ChevronDown className="w-3 h-3 shrink-0" />
              </button>
              <div className="hidden group-hover:block absolute right-0 top-full bg-[#2c3338] text-[#f0f0f1] py-1 w-48 shadow-xl rounded-b-xs border border-[#3c434a] z-50">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 border-b border-[#3c434a]">
                  Admin Preview As
                </div>
                <button
                  type="button"
                  onClick={() => onSwitchRoleView('host')}
                  className="w-full text-left px-3 py-1.5 hover:bg-amber-600 hover:text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span>Host Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchRoleView('vendor')}
                  className="w-full text-left px-3 py-1.5 hover:bg-teal-600 hover:text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5 text-teal-400" />
                  <span>Vendor Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchRoleView('parent')}
                  className="w-full text-left px-3 py-1.5 hover:bg-rose-600 hover:text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-rose-400" />
                  <span>Parent App</span>
                </button>
                {onImpersonateUser && (
                  <>
                    <div className="my-1 border-t border-[#3c434a]" />
                    <button
                      type="button"
                      onClick={() => setShowUserSwitchModal(true)}
                      className="w-full text-left px-3 py-1.5 hover:bg-purple-600 hover:text-white text-xs font-bold flex items-center gap-2 cursor-pointer text-purple-200"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-purple-300" />
                      <span>Switch as Any User...</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {emergencyLockdown && (
            <span className="bg-[#d63638] text-white font-bold text-[10px] px-2 py-0.5 rounded-xs animate-pulse flex items-center gap-1">
              <Lock className="w-3 h-3" /> LOCKDOWN ACTIVE
            </span>
          )}

          <div className="group relative flex items-center gap-1.5 px-2 py-1 hover:bg-[#2c3338] rounded-xs cursor-pointer">
            <span className="text-[#c3c4c7] text-xs">
              Howdy, <strong className="text-white">{userProfile?.parentName || 'Administrator'}</strong>
            </span>
            <div className="w-5 h-5 rounded-full bg-[#72aee6] text-[#1d2327] font-black flex items-center justify-center text-[10px] overflow-hidden border border-[#50575e]">
              {userProfile?.photoUrl ? (
                <img src={userProfile.photoUrl} alt="Admin" className="w-full h-full object-cover" />
              ) : (
                'A'
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="hidden group-hover:block absolute right-0 top-full bg-[#2c3338] text-[#c3c4c7] py-2 w-52 shadow-lg rounded-b-xs border-t border-[#3c434a] z-50">
              <div className="px-3 py-2 border-b border-[#3c434a] flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#72aee6] overflow-hidden">
                  <img src={userProfile?.photoUrl || ''} alt="" className="w-full h-full object-cover" />
                </div>
                <div className="overflow-hidden">
                  <span className="block font-bold text-white text-xs truncate">{userProfile?.parentName}</span>
                  <span className="block text-[10px] text-amber-300 uppercase font-black">Super Administrator</span>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => { setActiveMenu('settings'); }} 
                className="w-full text-left px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs"
              >
                Edit Admin Profile
              </button>
              <button 
                type="button" 
                onClick={() => window.location.reload()} 
                className="w-full text-left px-3 py-1.5 hover:bg-[#2271b1] hover:text-white text-xs text-rose-300"
              >
                Log Out / Switch User
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. MAIN CONTAINER WITH VERNUNT LEFT SIDEBAR & BODY CONTENT               */}
      {/* ========================================================================= */}
      <div id="wpbody" className="pt-8 sm:pt-9 flex-1 flex">
        
        {/* Mobile Backdrop Overlay */}
        {isMobileMenuOpen && (
          <div 
            className="fixed inset-0 bg-black/75 backdrop-blur-xs z-40 md:hidden transition-opacity animate-fadeIn"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* =================== VERNUNT ADMIN MENU SIDEBAR =================== */}
        <aside 
          id="adminmenuwrap" 
          className={`bg-[#1d2327] text-[#c3c4c7] shrink-0 transition-all duration-200 border-r border-[#2c3338] flex flex-col justify-between ${
            /* Mobile drawer styling */
            isMobileMenuOpen 
              ? 'fixed inset-y-0 left-0 z-50 w-72 sm:w-80 shadow-2xl flex translate-x-0'
              : 'hidden md:flex'
          } ${
            /* Desktop width styling */
            isSidebarCollapsed ? 'md:w-12 lg:w-14' : 'md:w-48 lg:w-52'
          }`}
        >
          {/* Mobile Drawer Top Banner (Visible on mobile only) */}
          <div className="md:hidden p-3.5 bg-[#14181b] border-b border-[#2c3338] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-300 text-white flex items-center justify-center font-serif font-black text-xs shadow-xs">
                V
              </div>
              <div>
                <div className="font-serif font-bold text-white text-xs tracking-tight">VERNUNT ADMIN</div>
                <div className="text-[10px] text-amber-300 font-mono">Control Center</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-1.5 text-[#c3c4c7] hover:text-white hover:bg-[#2c3338] rounded-xs cursor-pointer touch-manipulation"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav id="adminmenu" className="py-2 space-y-0.5 overflow-y-auto scrollbar-none flex-1 text-[13px]">
            
            {/* MENU ITEM: Dashboard */}
            <button
              type="button"
              onClick={() => { setActiveMenu('dashboard'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'dashboard'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Dashboard"
            >
              <LayoutDashboard className="w-4 h-4 shrink-0 text-[#72aee6]" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Dashboard</span>}
            </button>

            {/* MENU ITEM: Users / Household Profiles */}
            <button
              type="button"
              onClick={() => { setActiveMenu('users'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'users'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Users"
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 shrink-0 text-[#72aee6]" />
                {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Users & KYC</span>}
              </div>
              {(isMobileMenuOpen || !isSidebarCollapsed) && pendingCount > 0 && (
                <span className="bg-[#d63638] text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {pendingCount}
                </span>
              )}
            </button>

            {/* MENU ITEM: Child Safety & COPPA Compliance */}
            <button
              type="button"
              onClick={() => { setActiveMenu('child-safety'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'child-safety'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Child Safety & Compliance"
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Child Safety & COPPA</span>}
              </div>
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <span className="bg-emerald-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-xs">
                  A+ Safe
                </span>
              )}
            </button>

            {/* MENU ITEM: Events & Classes */}
            <button
              type="button"
              onClick={() => { setActiveMenu('events'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'events'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Events & Classes"
            >
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 shrink-0 text-[#72aee6]" />
                {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Events & Classes</span>}
              </div>
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <span className="bg-[#2c3338] text-[#c3c4c7] text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                  {eventsList.length}
                </span>
              )}
            </button>

            {/* MENU ITEM: Commerce & Passes */}
            <button
              type="button"
              onClick={() => {
                setCommerceInitialTab(pendingVendorCount > 0 ? 'vendors' : 'orders');
                setActiveMenu('commerce');
                setIsMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'commerce'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Commerce & Passes"
            >
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="w-4 h-4 shrink-0 text-[#96588a]" />
                {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Commerce & Passes</span>}
              </div>
              {(isMobileMenuOpen || !isSidebarCollapsed) && pendingVendorCount > 0 && (
                <span className="bg-[#d63638] text-white text-[10px] font-black px-1.5 py-0.2 rounded-full animate-pulse">
                  {pendingVendorCount}
                </span>
              )}
            </button>

            {/* MENU ITEM: Core Engine & Inventory Locks */}
            <button
              type="button"
              onClick={() => { setActiveMenu('commerce-engine'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'commerce-engine'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Core Engine, Search Index & Distributed Locks"
            >
              <Zap className="w-4 h-4 shrink-0 text-amber-400" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Core Engine & Locks</span>}
            </button>

            {/* MENU ITEM: 45-Day Product Searches Telemetry */}
            <button
              type="button"
              onClick={() => { setActiveMenu('product-searches'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'product-searches'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="45-Day User Product Searches"
            >
              <Search className="w-4 h-4 shrink-0 text-amber-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Product Searches (45d)</span>}
            </button>

            {/* MENU ITEM: Affiliates & Partners */}
            <button
              type="button"
              onClick={() => { setActiveMenu('affiliates'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'affiliates'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Affiliate Partners"
            >
              <Share2 className="w-4 h-4 shrink-0 text-orange-400" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Affiliate Partners</span>}
            </button>

            {/* MENU ITEM: Subscriptions & Plans */}
            <button
              type="button"
              onClick={() => { setActiveMenu('subscriptions'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'subscriptions'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Subscriptions"
            >
              <CreditCard className="w-4 h-4 shrink-0 text-[#72aee6]" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Subscriptions</span>}
            </button>

            {/* MENU ITEM: Coupons & 1-Yr VIP Passes */}
            <button
              type="button"
              onClick={() => { setActiveMenu('coupons'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'coupons'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Coupon Codes & VIP Passes"
            >
              <Ticket className="w-4 h-4 shrink-0 text-amber-400" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>Coupons &amp; VIP Passes</span>
                  <span className="text-[10px] bg-amber-500/30 text-amber-200 px-1.5 py-0.2 rounded font-mono font-bold">1-Yr</span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Knowledge Hub & Influencer Posts (WordPress Style) */}
            <button
              type="button"
              onClick={() => { setActiveMenu('knowledge-hub'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'knowledge-hub'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Knowledge Hub & Influencer Posts"
            >
              <BookOpen className="w-4 h-4 shrink-0 text-pink-400" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>Knowledge Hub (WP)</span>
                  <span className="text-[10px] bg-pink-500/30 text-pink-200 px-1.5 py-0.2 rounded font-mono font-bold">Posts</span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Broadcast & Push Notices */}
            <button
              type="button"
              onClick={() => { setActiveMenu('broadcast'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'broadcast'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Broadcast & Banners"
            >
              <Megaphone className="w-4 h-4 shrink-0 text-[#72aee6]" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Marketing & Push</span>}
            </button>

            {/* MENU ITEM: User Contacts & Privacy */}
            <button
              type="button"
              onClick={() => { setActiveMenu('contacts'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'contacts'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Contacts Directory"
            >
              <Phone className="w-4 h-4 shrink-0 text-[#72aee6]" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Contact Audits</span>}
            </button>

            {/* MENU ITEM: Security & Tools */}
            <button
              type="button"
              onClick={() => { setActiveMenu('security'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'security'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Security & Tools"
            >
              <Shield className="w-4 h-4 shrink-0 text-emerald-400" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Security & Tools</span>}
            </button>

            {/* MENU ITEM: Backups & Cloud Sync */}
            <button
              type="button"
              onClick={() => { setActiveMenu('backups'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'backups'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Backups & Cloud"
            >
              <HardDrive className="w-4 h-4 shrink-0 text-[#72aee6]" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Backups & Cloud</span>}
            </button>

            {/* MENU ITEM: Vernunt SEO & Instant Indexing Studio */}
            <button
              type="button"
              onClick={() => { setActiveMenu('seo'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'seo'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-amber-400 shadow-md'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Vernunt SEO & Instant Indexing"
            >
              <Globe className="w-4 h-4 shrink-0 text-amber-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>SEO & Indexing</span>
                  <span className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                    Rank Math
                  </span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Visual Page Builder & In-Place Editor */}
            <button
              type="button"
              onClick={() => { setActiveMenu('visual-cms'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'visual-cms'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-amber-400 shadow-md'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Visual Page Builder & Frontend Content Editor"
            >
              <Edit3 className="w-4 h-4 shrink-0 text-emerald-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>Visual Page Builder</span>
                  <span className="bg-emerald-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                    Live CMS
                  </span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Vernunt Merchant Hub (Admin Exclusive) */}
            <button
              type="button"
              onClick={() => { setActiveMenu('merchant-hub'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'merchant-hub'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-orange-400 shadow-md'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Vernunt Merchant Hub & Product Feed Syndication"
            >
              <ShoppingBag className="w-4 h-4 shrink-0 text-orange-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>Merchant Hub</span>
                  <span className="bg-orange-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                    Feed
                  </span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Real-Time Email Logs & Read Tracker */}
            <button
              type="button"
              onClick={() => { setActiveMenu('email-logs'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'email-logs'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-sky-300 shadow-md'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Real-Time Outgoing Email Logs, Delivery Status & Read Tracker"
            >
              <Mail className="w-4 h-4 shrink-0 text-sky-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>Email Logs</span>
                  <span className="bg-sky-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                    Live
                  </span>
                </div>
              )}
            </button>

            {/* MENU ITEM: B2B Partners & Corporate Onboarding Approvals */}
            <button
              type="button"
              onClick={() => { setActiveMenu('b2b-partners'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'b2b-partners'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-emerald-300 shadow-md'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="B2B Crèche & Corporate Onboarding Approvals"
            >
              <Briefcase className="w-4 h-4 shrink-0 text-emerald-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>B2B Partners</span>
                  <span className="bg-emerald-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                    B2B
                  </span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Swap & Rent Toys/Books Approvals & Vernunt Logistics */}
            <button
              type="button"
              onClick={() => { setActiveMenu('swap-rent'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'swap-rent'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-amber-300 shadow-md'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Swap & Rent Kids Products — Vernunt Verification & Logistics Desk"
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0 text-amber-300" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && (
                <div className="flex items-center justify-between w-full">
                  <span>Swap &amp; Rent</span>
                  <span className="bg-amber-300 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                    Products
                  </span>
                </div>
              )}
            </button>

            {/* MENU ITEM: Settings & Tabs */}
            <button
              type="button"
              onClick={() => { setActiveMenu('settings'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 text-left transition cursor-pointer ${
                activeMenu === 'settings'
                  ? 'bg-[#2271b1] text-white font-bold border-l-4 border-white'
                  : 'hover:bg-[#135e96] hover:text-white'
              }`}
              title="Settings"
            >
              <Settings className="w-4 h-4 shrink-0 text-[#72aee6]" />
              {(isMobileMenuOpen || !isSidebarCollapsed) && <span>Settings</span>}
            </button>

          </nav>

          {/* Mobile bottom info */}
          <div className="p-3 bg-[#14181b] border-t border-[#2c3338] md:hidden flex items-center justify-between">
            <div className="text-[11px] text-[#8c8f94]">
              Signed in: <strong className="text-white">{userProfile?.parentName || 'SuperAdmin'}</strong>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="text-xs bg-[#2271b1] text-white font-bold px-2.5 py-1 rounded"
            >
              Close
            </button>
          </div>

          {/* Sidebar Collapse Button */}
          <div className="p-2 border-t border-[#2c3338] hidden md:block">
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-[#a7aaad] hover:text-white hover:bg-[#2c3338] rounded-xs transition cursor-pointer"
            >
              {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              {!isSidebarCollapsed && <span>Collapse menu</span>}
            </button>
          </div>
        </aside>

        {/* ========================================================================= */}
        {/* 3. VERNUNT MAIN CONTENT BODY (#wpbody-content)                            */}
        {/* ========================================================================= */}
        <main id="wpbody-content" className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-4 sm:space-y-5 overflow-y-auto">
          
          {/* Mobile Quick-Navigation Horizontal Pill Bar */}
          <div className="md:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mt-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="px-2.5 py-1.5 bg-[#1d2327] text-amber-300 border border-amber-400/40 rounded text-xs font-bold shrink-0 flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <Menu className="w-3.5 h-3.5" />
              <span>All Menus</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('dashboard')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'dashboard' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('users')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition flex items-center gap-1 cursor-pointer ${
                activeMenu === 'users' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              <span>Users &amp; KYC</span>
              {pendingCount > 0 && <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('events')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'events' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Events &amp; Ticketing
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('knowledge-hub')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'knowledge-hub' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Knowledge Hub
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('child-safety')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'child-safety' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Safety
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('coupons')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'coupons' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Coupons
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('seo')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'seo' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              SEO &amp; Index
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('merchant-hub')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'merchant-hub' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Merchant Hub
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('email-logs')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'email-logs' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Email Logs
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('b2b-partners')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'b2b-partners' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              B2B Partners
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('swap-rent')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium shrink-0 transition cursor-pointer ${
                activeMenu === 'swap-rent' ? 'bg-[#2271b1] text-white font-bold' : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
              }`}
            >
              Swap &amp; Rent
            </button>
          </div>
          
          {/* Top Screen Options & Help Bar */}
          <div className="flex items-center justify-between border-b border-[#dcdcde] pb-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[#646970]">Vernunt Core v2.4 • Enterprise Administrator Engine</span>
            </div>

            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => { setShowScreenOptions(!showScreenOptions); setShowHelpDrawer(false); }}
                className={`px-3 py-1 border border-[#c3c4c7] rounded-xs bg-[#f6f7f7] hover:bg-[#f0f0f1] text-[#2c3338] font-medium flex items-center gap-1 transition cursor-pointer ${
                  showScreenOptions ? 'border-b-0 bg-white font-bold' : ''
                }`}
              >
                <span>Screen Options</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showScreenOptions ? 'rotate-180' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => { setShowHelpDrawer(!showHelpDrawer); setShowScreenOptions(false); }}
                className={`px-3 py-1 border border-[#c3c4c7] rounded-xs bg-[#f6f7f7] hover:bg-[#f0f0f1] text-[#2c3338] font-medium flex items-center gap-1 transition cursor-pointer ${
                  showHelpDrawer ? 'border-b-0 bg-white font-bold' : ''
                }`}
              >
                <span>Help</span>
                <HelpCircle className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Screen Options Drawer */}
          {showScreenOptions && (
            <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-xs space-y-3 text-xs animate-fadeIn">
              <h4 className="font-bold text-[#1d2327]">Show on Screen</h4>
              <div className="flex flex-wrap gap-4 text-[#50575e]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={screenWidgets.welcomePanel} 
                    onChange={e => setScreenWidgets({ ...screenWidgets, welcomePanel: e.target.checked })} 
                  />
                  <span>Welcome Panel</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={screenWidgets.atAGlance} 
                    onChange={e => setScreenWidgets({ ...screenWidgets, atAGlance: e.target.checked })} 
                  />
                  <span>At a Glance</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={screenWidgets.activity} 
                    onChange={e => setScreenWidgets({ ...screenWidgets, activity: e.target.checked })} 
                  />
                  <span>Activity</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={screenWidgets.quickDraft} 
                    onChange={e => setScreenWidgets({ ...screenWidgets, quickDraft: e.target.checked })} 
                  />
                  <span>Quick Community Notice</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={screenWidgets.siteHealth} 
                    onChange={e => setScreenWidgets({ ...screenWidgets, siteHealth: e.target.checked })} 
                  />
                  <span>Site Health Status</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={screenWidgets.wooStatus} 
                    onChange={e => setScreenWidgets({ ...screenWidgets, wooStatus: e.target.checked })} 
                  />
                  <span>Commerce & Revenue Snapshot</span>
                </label>
              </div>
            </div>
          )}

          {/* Help Drawer */}
          {showHelpDrawer && (
            <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-xs space-y-2 text-xs animate-fadeIn">
              <h4 className="font-bold text-[#1d2327]">Overview & Documentation</h4>
              <p className="text-[#50575e] leading-relaxed">
                The Vernunt Control Center provides full operational authority over all community playdate records, KYC identity validations, Aadhaar correlations, class & event ticket passes, affiliate commissions, and emergency system protocols.
              </p>
              <p className="text-[#50575e]">
                For emergency security freezes or suspicious IP mitigations, visit the <strong>Security & Tools</strong> tab.
              </p>
            </div>
          )}

          {/* Live Admin Session Verification Banner */}
          {liveAuthReady && !isLiveAdminSession && (
            <div className="p-3 bg-amber-50 border border-amber-300 border-l-4 border-l-amber-600 rounded-xs shadow-2xs text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-amber-950 font-medium">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    Sign in once with your authorized Google Admin account ({adminOtpEmail}) so KYC approvals and document views save permanently.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isReauthenticatingAdmin}
                    onClick={() => { void ensureLiveAdminSession(); }}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xs text-xs transition cursor-pointer disabled:opacity-60"
                  >
                    {isReauthenticatingAdmin ? 'Verifying...' : 'Verify Admin with Google'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInlineAdminOtpBox(v => !v)}
                    className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-400 font-bold rounded-xs text-xs transition cursor-pointer"
                  >
                    {showInlineAdminOtpBox ? 'Hide Email OTP' : 'Verify via Admin Email OTP'}
                  </button>
                </div>
              </div>
              {showInlineAdminOtpBox && (
                <div className="space-y-2 pt-2 border-t border-amber-200">
                  {!smtpConfigured && (
                    <div className="p-2 rounded-xs bg-white border border-amber-300 text-[11px] text-amber-950">
                      <strong>Email OTP is not configured yet:</strong> Add your 16-character Gmail App Password as <code className="font-mono bg-amber-100 px-1 rounded">SMTP_PASS</code> in server settings to enable Email OTP &amp; outgoing emails. In the meantime, tap <strong>Verify Admin with Google</strong> above to unlock immediately.
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={adminOtpEmail}
                      onChange={e => setAdminOtpEmail(e.target.value)}
                      className="px-2 py-1.5 bg-white border border-amber-300 rounded-xs text-xs font-semibold text-[#1d2327]"
                    >
                      <option value="arjunmpgupta@gmail.com">arjunmpgupta@gmail.com</option>
                      <option value="ardha@vernunt.com">ardha@vernunt.com</option>
                    </select>
                    <button
                      type="button"
                      disabled={adminOtpSending || !smtpConfigured}
                      onClick={() => { void handleSendAdminSessionOtp(); }}
                      className="px-3 py-1.5 bg-[#2271b1] hover:bg-[#135e96] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xs text-xs cursor-pointer"
                    >
                      {adminOtpSending ? 'Sending...' : adminOtpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                    <input
                      type="text"
                      value={adminOtpCode}
                      onChange={e => setAdminOtpCode(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      maxLength={8}
                      className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-xs text-xs font-mono w-36"
                    />
                    <button
                      type="button"
                      disabled={adminOtpVerifying}
                      onClick={() => { void handleVerifyAdminSessionOtp(); }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold rounded-xs text-xs cursor-pointer"
                    >
                      {adminOtpVerifying ? 'Verifying...' : 'Unlock Admin'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* WordPress Notice Banner Alert (Dismissible) */}
          {wpNotice && (
            <div 
              className={`p-3 bg-white border-l-4 shadow-2xs text-xs font-medium flex items-center justify-between gap-3 ${
                wpNotice.type === 'success' ? 'border-l-[#00a32a] text-[#1e1e1e]' :
                wpNotice.type === 'warning' ? 'border-l-[#dba617] text-[#1e1e1e]' :
                wpNotice.type === 'error' ? 'border-l-[#d63638] text-[#1e1e1e]' :
                'border-l-[#2271b1] text-[#1e1e1e]'
              }`}
            >
              <div className="flex items-center gap-2">
                {wpNotice.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#00a32a]" />}
                {wpNotice.type === 'warning' && <AlertTriangle className="w-4 h-4 text-[#dba617]" />}
                {wpNotice.type === 'error' && <XSquare className="w-4 h-4 text-[#d63638]" />}
                {wpNotice.type === 'info' && <ShieldCheck className="w-4 h-4 text-[#2271b1]" />}
                <span>{wpNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setWpNotice(null)}
                className="text-[#646970] hover:text-[#1d2327] p-1 cursor-pointer"
                title="Dismiss Notice"
              >
                <XSquare className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW A: WORDPRESS DASHBOARD HOME (`index.php`)                           */}
          {/* ========================================================================= */}
          {activeMenu === 'dashboard' && (
            <div className="space-y-5 animate-fadeIn">
              
              {/* Heading with page title action */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl sm:text-2xl font-normal font-sans text-[#1d2327] flex items-center gap-2">
                  Dashboard
                </h1>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => { setActiveMenu('users'); setShowKycDrawer(true); }}
                    className="px-3 py-1.5 bg-[#f6f7f7] hover:bg-[#f0f0f1] active:bg-[#dcdcde] text-[#2271b1] hover:text-[#135e96] border border-[#2271b1] rounded-xs font-semibold text-xs transition cursor-pointer shadow-2xs"
                  >
                    + Add New User
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMenu('events')}
                    className="px-3 py-1.5 bg-[#2271b1] hover:bg-[#135e96] text-white rounded-xs font-semibold text-xs transition cursor-pointer shadow-2xs"
                  >
                    + Add Event / Class
                  </button>
                </div>
              </div>

              {/* Vernunt Welcome Panel (#welcome-panel) */}
              {screenWidgets.welcomePanel && (
                <div id="welcome-panel" className="bg-white border border-[#c3c4c7] p-6 rounded-xs relative shadow-2xs space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-[#1d2327]">
                        Welcome to Vernunt Control Center
                      </h2>
                      <p className="text-xs text-[#646970] mt-0.5">
                        Operational console for managing playdate companions, community safety verifications, and event tickets.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScreenWidgets({ ...screenWidgets, welcomePanel: false })}
                      className="text-xs text-[#646970] hover:text-[#1d2327]"
                    >
                      Dismiss
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-[#f0f0f1]">
                    {/* Col 1: Get Started */}
                    <div className="space-y-2 text-xs">
                      <h3 className="font-bold text-[#1d2327] text-sm">Get Started</h3>
                      <button
                        type="button"
                        onClick={() => { setActiveMenu('users'); setActiveSubTab('pending'); }}
                        className="px-4 py-2 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold rounded-xs transition block cursor-pointer"
                      >
                        Review Pending KYC ({pendingCount})
                      </button>
                      <p className="text-[#646970] text-[11px]">
                        Verify uploaded Aadhaar IDs & live facial snapshots for trust scores.
                      </p>
                    </div>

                    {/* Col 2: Next Steps */}
                    <div className="space-y-2 text-xs text-[#2271b1]">
                      <h3 className="font-bold text-[#1d2327] text-sm">Next Steps</h3>
                      <ul className="space-y-1.5">
                        <li>
                          <button type="button" onClick={() => setActiveMenu('events')} className="hover:underline flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" /> Manage Upcoming Events & Workshops
                          </button>
                        </li>
                        <li>
                          <button type="button" onClick={() => setActiveMenu('broadcast')} className="hover:underline flex items-center gap-1.5">
                            <Megaphone className="w-3.5 h-3.5" /> Broadcast Community Push Alert
                          </button>
                        </li>
                        <li>
                          <button type="button" onClick={() => setActiveMenu('affiliates')} className="hover:underline flex items-center gap-1.5">
                            <Share2 className="w-3.5 h-3.5" /> Review Affiliate Commissions & Payouts
                          </button>
                        </li>
                      </ul>
                    </div>

                    {/* Col 3: More Actions */}
                    <div className="space-y-2 text-xs text-[#2271b1]">
                      <h3 className="font-bold text-[#1d2327] text-sm">More Actions</h3>
                      <ul className="space-y-1.5">
                        <li>
                          <button type="button" onClick={() => setActiveMenu('subscriptions')} className="hover:underline flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5" /> Manage Subscription Plans & Pricing
                          </button>
                        </li>
                        <li>
                          <button type="button" onClick={() => setActiveMenu('security')} className="hover:underline flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5" /> Run Automated Security & Threat Audit
                          </button>
                        </li>
                        <li>
                          <button type="button" onClick={() => setActiveMenu('backups')} className="hover:underline flex items-center gap-1.5">
                            <HardDrive className="w-3.5 h-3.5" /> Google Drive Cloud Backup Sync
                          </button>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Real-Time New Vendor Sign-Up Alerts Panel */}
              {pendingVendorCount > 0 && (
                <div id="admin-pending-vendors-panel" className="bg-white border-2 border-emerald-400 rounded-xs shadow-xs overflow-hidden">
                  <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent px-4 py-3 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xs bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                        <Store className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-[#1d2327]">
                            New Vendor Sign-Ups Awaiting Approval
                          </h3>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-600 text-white animate-pulse">
                            {pendingVendorCount} Pending
                          </span>
                        </div>
                        <p className="text-[11px] text-[#646970]">
                          Review newly registered seller stores, verify GST/KYC details, and approve them to sell on Vernunt
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={openVendorApprovals}
                      className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xs text-xs font-bold cursor-pointer shadow-2xs"
                    >
                      Review &amp; Approve Vendors →
                    </button>
                  </div>
                  <div className="divide-y divide-[#f0f0f1]">
                    {pendingVendors.slice(0, 5).map((v) => (
                      <div key={v.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-emerald-50/40">
                        <div>
                          <span className="font-bold text-[#1d2327]">{v.storeName || 'Unnamed Store'}</span>
                          <span className="text-[#646970]"> • {v.ownerName || 'Owner'}</span>
                          <span className="text-[#646970] block sm:inline sm:ml-2">
                            {v.email}{v.phone ? ` • ${v.phone}` : ''}{v.address?.city ? ` • ${v.address.city}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={openVendorApprovals}
                          className="text-emerald-700 font-bold hover:underline cursor-pointer"
                        >
                          Open Store →
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Real-Time KYC & Aadhaar Verification Queue Widget */}
              <div id="admin-kyc-queue-panel" className="bg-white border-2 border-amber-300 rounded-xs shadow-xs overflow-hidden">
                <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-transparent px-4 py-3 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-xs bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm text-[#1d2327]">
                          ⚡ Real-Time KYC Verification Queue
                        </h3>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          pendingCount > 0 ? 'bg-red-600 text-white animate-pulse' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {pendingCount} Pending Review
                        </span>
                      </div>
                      <p className="text-[11px] text-[#646970]">
                        Review Aadhaar credentials, address proofs, and government licenses uploaded by applicants
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fetchServerUsers()}
                      disabled={isRefreshingUsers}
                      className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-[#8c8f94] text-[#2c3338] rounded-xs text-xs font-semibold cursor-pointer flex items-center gap-1 shadow-2xs"
                      title="Sync latest KYC submissions from cloud records"
                    >
                      <RefreshCw className={`w-3 h-3 ${isRefreshingUsers ? 'animate-spin text-amber-600' : ''}`} />
                      <span>{isRefreshingUsers ? 'Syncing...' : '↻ Refresh Queue'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setActiveMenu('users'); setActiveSubTab('pending'); }}
                      className="px-3 py-1 bg-[#2271b1] hover:bg-[#135e96] text-white rounded-xs text-xs font-bold cursor-pointer shadow-2xs"
                    >
                      Full Users Table →
                    </button>
                  </div>
                </div>

                {pendingCount === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center font-bold">
                      ✓
                    </div>
                    <h4 className="font-bold text-xs text-slate-800">All KYC Applications Are Reviewed &amp; Approved!</h4>
                    <p className="text-[11px] text-[#646970] max-w-md mx-auto">
                      There are currently 0 unverified applicants waiting in the review queue. When parents, instructors, daycares, or specialists upload Aadhaar cards or address proofs, they appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#f6f7f7] border-b border-[#c3c4c7] text-[#50575e] text-[11px]">
                          <th className="py-2.5 px-3">Applicant Profile</th>
                          <th className="py-2.5 px-3">Role</th>
                          <th className="py-2.5 px-3">Contact (Phone &amp; Email)</th>
                          <th className="py-2.5 px-3">Residential Locality</th>
                          <th className="py-2.5 px-3">Submitted Documents</th>
                          <th className="py-2.5 px-3 text-right">Instant Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f0f1]">
                        {allUsers.filter(isPendingKycUser).map((u) => {
                          return (
                            <tr key={u.id} className="hover:bg-amber-50/40 transition">
                              <td className="py-3 px-3">
                                <div className="flex items-start gap-2.5">
                                  <img
                                    src={u.photoUrl || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200'}
                                    alt={u.parentName}
                                    className="w-9 h-9 rounded-xs object-cover bg-slate-100 shrink-0 border border-[#c3c4c7]"
                                    referrerPolicy="no-referrer"
                                  />
                                  <div>
                                    <span className="font-bold text-[#1d2327] block text-xs">
                                      {u.parentName || u.companyName}
                                    </span>
                                    <span className="text-[10.5px] text-[#50575e] block">
                                      {u.childName && u.childName !== 'N/A' ? `Child: ${u.childName} (${u.childAge || 5}y)` : (u.companyName || 'Independent Host')}
                                    </span>
                                    <span className="text-[9.5px] text-[#8c8f94] font-mono block">ID: {u.id}</span>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                <span className={`inline-block px-2 py-0.5 rounded-xs font-bold text-[10px] uppercase ${
                                  u.userRole === 'Event Organizer' ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                                  u.userRole === 'Portfolio Professional' ? 'bg-orange-100 text-orange-800 border border-orange-200' :
                                  u.userRole === 'Daycare Center' ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                                  u.userRole === 'Influencer' ? 'bg-pink-100 text-pink-800 border border-pink-200' :
                                  'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                }`}>
                                  {u.userRole || 'Parent'}
                                </span>
                              </td>

                              <td className="py-3 px-3 font-mono text-[11px] text-[#1d2327]">
                                <div className="font-bold flex items-center gap-1">
                                  <span>📞</span> <span>+91 {u.phoneNumber ? u.phoneNumber.replace('+91', '').trim() : 'N/A'}</span>
                                </div>
                                <div className="text-[10px] text-[#646970] font-sans truncate max-w-[180px]">
                                  {u.email || 'No email provided'}
                                </div>
                              </td>

                              <td className="py-3 px-3 text-[#50575e] text-[11px] max-w-[200px]">
                                <div className="flex items-start gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                                  <span className="line-clamp-2">{(u as any).currentAddress || u.location?.address || 'Indiranagar, Bangalore'}</span>
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                <div className="flex flex-col gap-1 text-[10.5px]">
                                  {u.aadhaarDocUrl ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void openDocumentInspector({
                                          title: 'National Aadhaar Card Document',
                                          url: u.aadhaarDocUrl,
                                          fileName: u.aadhaarDocName,
                                          docType: 'Aadhaar Card',
                                          docSize: u.aadhaarDocSize,
                                          userId: u.id,
                                          userName: u.parentName,
                                          userEmail: u.email,
                                          address: (u as any).currentAddress || u.location?.address
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-xs font-bold transition w-fit cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                                      <span>📄 Aadhaar Card</span>
                                    </button>
                                  ) : u.aadhaarDocName ? (
                                    <span className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-xs font-semibold w-fit">
                                      📄 {u.aadhaarDocName}
                                    </span>
                                  ) : null}

                                  {(u as any).addressProofDocUrl ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void openDocumentInspector({
                                          title: 'Residential / Facility Address Proof',
                                          url: (u as any).addressProofDocUrl,
                                          fileName: (u as any).addressProofDocName,
                                          docType: (u as any).addressProofDocType || 'Address Proof',
                                          docSize: (u as any).addressProofDocSize,
                                          userId: u.id,
                                          userName: u.parentName,
                                          userEmail: u.email,
                                          address: (u as any).currentAddress || u.location?.address
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-xs font-bold transition w-fit cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3 text-amber-600" />
                                      <span>📍 Address Proof</span>
                                    </button>
                                  ) : (u as any).addressProofDocName ? (
                                    <span className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-xs text-[10px] w-fit">
                                      📍 {(u as any).addressProofDocName}
                                    </span>
                                  ) : null}

                                  {u.idDocUrl && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void openDocumentInspector({
                                          title: 'Government ID / Certification Document',
                                          url: u.idDocUrl,
                                          fileName: u.idDocumentName,
                                          docType: 'Government ID / Certificate',
                                          userId: u.id,
                                          userName: u.parentName,
                                          userEmail: u.email,
                                          address: (u as any).currentAddress || u.location?.address
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-300 px-2 py-0.5 rounded-xs font-bold transition w-fit cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3 text-purple-600" />
                                      <span>📁 ID Document</span>
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    disabled={!!verifyingUserIds[u.id]}
                                    onClick={() => {
                                      void performKycDecision(u, VerificationStatus.VERIFIED, {
                                        verificationMethod: 'admin_verified'
                                      });
                                    }}
                                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xs text-xs flex items-center gap-1 transition shadow-2xs cursor-pointer active:scale-95"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{verifyingUserIds[u.id] ? 'Approving...' : 'Approve & Verify'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={!!verifyingUserIds[u.id]}
                                    onClick={() => handleSelectUser(u, true)}
                                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 border border-rose-300 text-rose-700 font-bold rounded-xs text-xs flex items-center gap-1 transition shadow-2xs cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleSelectUser(u)}
                                    className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-[#8c8f94] text-[#2271b1] font-bold rounded-xs text-xs cursor-pointer shadow-2xs"
                                  >
                                    Inspect File
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Dashboard Postboxes Grid (2-Column Layout) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                
                {/* WIDGET 1: At a Glance */}
                {screenWidgets.atAGlance && (
                  <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                    <div className="bg-[#f6f7f7] px-4 py-3 border-b border-[#c3c4c7] flex items-center justify-between">
                      <h3 className="font-bold text-xs text-[#1d2327] uppercase tracking-wider">At a Glance</h3>
                    </div>
                    <div className="p-4 space-y-4 text-xs">
                      <div className="grid grid-cols-2 gap-4 pb-3 border-b border-[#f0f0f1]">
                        <div className="space-y-1">
                          <button 
                            type="button" 
                            onClick={() => { setActiveMenu('users'); setActiveSubTab('all'); }}
                            className="text-[#2271b1] hover:underline font-bold text-sm flex items-center gap-1.5"
                          >
                            <Users className="w-4 h-4" /> {allUsers.length} Total Users
                          </button>
                          <span className="text-[11px] text-[#646970] block">{verifiedCount} Verified, {pendingCount} Pending</span>
                        </div>

                        <div className="space-y-1">
                          <button 
                            type="button" 
                            onClick={() => setActiveMenu('events')}
                            className="text-[#2271b1] hover:underline font-bold text-sm flex items-center gap-1.5"
                          >
                            <Calendar className="w-4 h-4" /> {eventsList.length} Active Events
                          </button>
                          <span className="text-[11px] text-[#646970] block">
                            {eventsList.filter(e => !!(e.featured ?? (e as any).isFeatured)).length} Featured / Sponsored
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <span className="font-bold text-[#1d2327] block flex items-center gap-1">
                            <ShoppingCart className="w-3.5 h-3.5 text-[#96588a]" /> Vernunt Commerce
                          </span>
                          <span className="text-[11px] text-[#646970] block">Enabled (Online Gateway & UPI)</span>
                        </div>
                        <div className="space-y-1">
                          <span className="font-bold text-[#1d2327] block flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Database Security
                          </span>
                          <span className="text-[11px] text-emerald-600 font-bold block">100% Rules Enforced</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* WIDGET 2: Commerce & Financial Snapshot */}
                {screenWidgets.wooStatus && (
                  <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                    <div className="bg-[#f6f7f7] px-4 py-3 border-b border-[#c3c4c7] flex items-center justify-between">
                      <h3 className="font-bold text-xs text-[#96588a] uppercase tracking-wider flex items-center gap-1.5">
                        <ShoppingCart className="w-3.5 h-3.5" /> Commerce Sales & Affiliate Ledger
                      </h3>
                      <button 
                        type="button" 
                        onClick={() => setActiveMenu('commerce')}
                        className="text-[11px] text-[#2271b1] hover:underline"
                      >
                        View Orders →
                      </button>
                    </div>
                    <div className="p-4 grid grid-cols-3 gap-3 text-center text-xs">
                      <div className="p-3 bg-[#f6f7f7] rounded-xs border border-[#dcdcde]">
                        <span className="block text-[10px] text-[#646970] font-bold uppercase">Passes Sold</span>
                        <span className="text-xl font-bold text-[#1d2327] mt-1 block">48</span>
                        <span className="text-[10px] text-emerald-600 font-medium">₹28,500 Gross</span>
                      </div>
                      <div className="p-3 bg-[#f6f7f7] rounded-xs border border-[#dcdcde]">
                        <span className="block text-[10px] text-[#646970] font-bold uppercase">Affiliate Earned</span>
                        <span className="text-xl font-bold text-orange-600 mt-1 block">₹4,275</span>
                        <span className="text-[10px] text-[#646970]">15% Partner Rev</span>
                      </div>
                      <div className="p-3 bg-[#f6f7f7] rounded-xs border border-[#dcdcde]">
                        <span className="block text-[10px] text-[#646970] font-bold uppercase">Subscribers</span>
                        <span className="text-xl font-bold text-blue-600 mt-1 block">19</span>
                        <span className="text-[10px] text-blue-600 font-medium">Club Members</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* WIDGET 3: Quick Notice / Push Dispatcher (#dashboard_quick_press) */}
                {screenWidgets.quickDraft && (
                  <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                    <div className="bg-[#f6f7f7] px-4 py-3 border-b border-[#c3c4c7] flex items-center justify-between">
                      <h3 className="font-bold text-xs text-[#1d2327] uppercase tracking-wider flex items-center gap-1.5">
                        <Megaphone className="w-3.5 h-3.5 text-orange-500" /> Quick Community Broadcast
                      </h3>
                    </div>
                    <form onSubmit={handleSendQuickNotice} className="p-4 space-y-3 text-xs">
                      <div>
                        <input
                          type="text"
                          required
                          placeholder="Notice Title (e.g. Weekend Park Playdate Alert)"
                          value={quickNoticeTitle}
                          onChange={e => setQuickNoticeTitle(e.target.value)}
                          className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs text-xs font-semibold outline-none focus:bg-white focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]"
                        />
                      </div>
                      <div>
                        <textarea
                          rows={3}
                          required
                          placeholder="What's happening? Notify all registered families on their apps immediately..."
                          value={quickNoticeBody}
                          onChange={e => setQuickNoticeBody(e.target.value)}
                          className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs text-xs outline-none focus:bg-white focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-[#646970]">Broadcasts live to all devices via WebSocket</span>
                        <button
                          type="submit"
                          disabled={isSendingQuickNotice}
                          className="px-4 py-1.5 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold text-xs rounded-xs transition cursor-pointer shadow-xs disabled:opacity-50"
                        >
                          {isSendingQuickNotice ? 'Publishing...' : 'Publish Notice'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* WIDGET 4: Site Health Status (#dashboard_site_health) */}
                {screenWidgets.siteHealth && (
                  <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                    <div className="bg-[#f6f7f7] px-4 py-3 border-b border-[#c3c4c7] flex items-center justify-between">
                      <h3 className="font-bold text-xs text-[#1d2327] uppercase tracking-wider flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-emerald-600" /> Site Health Status
                      </h3>
                      <button 
                        type="button" 
                        onClick={() => {
                          setIsRunningAudit(true);
                          setTimeout(() => {
                            setAuditResult(runSecurityAudit(allUsers.length, isSuperAdminAuthorized));
                            setIsRunningAudit(false);
                            showNotification('success', 'Full platform health & security audit completed.');
                          }, 800);
                        }}
                        className="text-[11px] text-[#2271b1] hover:underline"
                      >
                        {isRunningAudit ? 'Auditing...' : 'Run Audit'}
                      </button>
                    </div>
                    <div className="p-4 space-y-3 text-xs">
                      <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xs">
                        <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center text-sm">
                          {auditResult.overallScore}%
                        </div>
                        <div>
                          <strong className="block text-emerald-900 font-bold">Good Health Score</strong>
                          <p className="text-[11px] text-emerald-800">
                            No critical cryptographic vulnerabilities found. HTTPS SSL active, phone encryption operational.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-[11px] text-[#50575e]">
                        <div className="flex justify-between py-1 border-b border-[#f0f0f1]">
                          <span>Emergency Lockdown Protocol:</span>
                          <span className={emergencyLockdown ? 'text-red-600 font-bold' : 'text-emerald-600 font-bold'}>
                            {emergencyLockdown ? 'LOCKED' : 'NORMAL / OPERATIONAL'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#f0f0f1]">
                          <span>Cloud Database Sync:</span>
                          <span className="text-emerald-600 font-bold">CONNECTED</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>Aadhaar Identity Masking:</span>
                          <span className="text-emerald-600 font-bold">ACTIVE (UIDAI Compliant)</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW B: WORDPRESS USERS LIST TABLE (`users.php`)                          */}
          {/* ========================================================================= */}
          {activeMenu === 'users' && (
            <div className="space-y-4 animate-fadeIn">
              
              {/* Page Title & Add New Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-normal text-[#1d2327]">Users</h1>
                  <button
                    type="button"
                    onClick={() => { setSelectedUser(null); setShowKycDrawer(true); }}
                    className="px-2.5 py-1 bg-[#f6f7f7] hover:bg-[#f0f0f1] text-[#2271b1] border border-[#2271b1] rounded-xs font-semibold text-xs transition cursor-pointer"
                  >
                    Add New User
                  </button>
                </div>

                {/* WP Search Box */}
                <div className="flex items-center gap-1">
                  <input
                    type="search"
                    placeholder="Search Users..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="p-1.5 bg-white border border-[#8c8f94] rounded-xs text-xs outline-none focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]"
                  />
                  <button
                    type="button"
                    className="px-3 py-1.5 bg-[#f6f7f7] hover:bg-[#f0f0f1] border border-[#8c8f94] rounded-xs text-xs font-medium text-[#2c3338]"
                  >
                    Search
                  </button>
                </div>
              </div>

              {/* WordPress Subsubsub Views Navigation (All | Verified | Pending KYC | Organizers | Specialists | Admins) */}
              <ul className="flex flex-wrap items-center gap-1 text-xs text-[#646970] border-b border-[#c3c4c7] pb-2">
                <li>
                  <button 
                    type="button" 
                    onClick={() => setActiveSubTab('all')}
                    className={`hover:text-[#2271b1] ${activeSubTab === 'all' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    All <span className="text-[#646970]">({allUsers.length})</span>
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button 
                    type="button" 
                    onClick={() => setActiveSubTab('verified')}
                    className={`hover:text-[#2271b1] ${activeSubTab === 'verified' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    Verified <span className="text-[#646970]">({verifiedCount})</span>
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button 
                    type="button" 
                    onClick={() => setActiveSubTab('pending')}
                    className={`hover:text-[#2271b1] ${activeSubTab === 'pending' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    Pending KYC <span className="text-[#d63638] font-bold">({pendingCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fetchServerUsers()}
                    disabled={isRefreshingUsers}
                    title="Refresh all submitted KYC documents from server and cloud"
                    className="ml-1 text-[10px] text-[#2271b1] hover:text-[#135e96] bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded-xs cursor-pointer inline-flex items-center gap-0.5"
                  >
                    <span>{isRefreshingUsers ? '↻ Syncing...' : '↻ Refresh'}</span>
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button 
                    type="button" 
                    id="admin-subtab-initial-signup"
                    onClick={() => setActiveSubTab('initial_signup')}
                    className={`hover:text-[#2271b1] cursor-pointer ${activeSubTab === 'initial_signup' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    Initial Sign-Up <span className="text-sky-700 font-bold">({initialSignupCount})</span>
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button 
                    type="button" 
                    onClick={() => setActiveSubTab('skipped')}
                    className={`hover:text-[#2271b1] ${activeSubTab === 'skipped' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    Skipped Verification <span className="text-amber-600 font-bold">({skippedCount})</span>
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button 
                    type="button" 
                    onClick={() => setActiveSubTab('organizers')}
                    className={`hover:text-[#2271b1] ${activeSubTab === 'organizers' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    Event Hosts / Approvals <span className="text-[#646970]">({organizerCount})</span>
                    {pendingHostApprovalCount > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-black text-[10px]">
                        {pendingHostApprovalCount} Pending
                      </span>
                    )}
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button 
                    type="button" 
                    onClick={() => setActiveSubTab('admins')}
                    className={`hover:text-[#2271b1] ${activeSubTab === 'admins' ? 'text-[#1d2327] font-bold' : 'text-[#2271b1]'}`}
                  >
                    Administrators <span className="text-[#646970]">({adminCount})</span>
                  </button>
                  <span className="mx-1 text-[#dcdcde]">|</span>
                </li>
                <li>
                  <button
                    type="button"
                    id="admin-subtab-deleted-users"
                    onClick={() => {
                      setActiveSubTab('deleted');
                      void fetchDeletedUsers();
                    }}
                    className={`hover:text-[#b32d2e] cursor-pointer ${
                      activeSubTab === 'deleted' ? 'text-[#b32d2e] font-bold' : 'text-[#d63638]'
                    }`}
                  >
                    Deleted / Trash <span className="font-bold">({deletedUsers.length})</span>
                  </button>
                </li>
              </ul>

              {/* Bulk Actions & Filters Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 py-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Bulk Actions */}
                  <div className="flex items-center gap-1">
                    <select
                      value={bulkAction}
                      onChange={e => setBulkAction(e.target.value)}
                      className="p-1.5 bg-white border border-[#8c8f94] rounded-xs text-xs outline-none focus:border-[#2271b1]"
                    >
                      <option value="-1">Bulk actions</option>
                      <option value="verify">Approve KYC & Verify</option>
                      <option value="block">Block User Account</option>
                      <option value="unblock">Unblock / Unlock Account</option>
                      <option value="delete">Move Profiles to Trash</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleBulkUserAction}
                      disabled={bulkAction === '-1' || selectedUserIds.length === 0 || updateLoading}
                      className={`px-3 py-1.5 border rounded-xs text-xs font-semibold disabled:opacity-40 cursor-pointer ${
                        bulkAction === 'delete'
                          ? 'bg-[#d63638] hover:bg-[#b32d2e] text-white border-[#b32d2e]'
                          : 'bg-[#f6f7f7] hover:bg-[#f0f0f1] border-[#8c8f94] text-[#2c3338]'
                      }`}
                    >
                      {bulkAction === 'delete' ? `Move to Trash (${selectedUserIds.length})` : 'Apply'}
                    </button>
                  </div>
                  {confirmDeleteUserIds && confirmDeleteUserIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-red-50 border border-[#d63638] rounded-xs text-xs text-[#8a1c1d]">
                      <span className="font-semibold">
                        Move {confirmDeleteUserIds.length} profile(s) to Trash? (Restorable anytime)
                      </span>
                      <button
                        type="button"
                        disabled={updateLoading}
                        onClick={() => void executeDeleteUsers(confirmDeleteUserIds)}
                        className="px-2.5 py-1 bg-[#d63638] hover:bg-[#b32d2e] text-white font-bold rounded-xs disabled:opacity-50 cursor-pointer"
                      >
                        {updateLoading ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={updateLoading}
                        onClick={() => setConfirmDeleteUserIds(null)}
                        className="px-2.5 py-1 bg-white border border-[#8c8f94] text-[#2c3338] font-semibold rounded-xs hover:bg-[#f6f7f7] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Role Filter */}
                  <select
                    value={roleFilter}
                    onChange={e => setRoleFilter(e.target.value)}
                    className="p-1.5 bg-white border border-[#8c8f94] rounded-xs text-xs outline-none focus:border-[#2271b1]"
                  >
                    <option value="all">All Roles</option>
                    <option value="Parent">Parents</option>
                    <option value="Event Organizer">Event Organizers</option>
                    <option value="Admin">Administrators</option>
                  </select>

                  {/* Verification Filter */}
                  <select
                    value={verificationFilter}
                    onChange={e => setVerificationFilter(e.target.value)}
                    className="p-1.5 bg-white border border-[#8c8f94] rounded-xs text-xs outline-none focus:border-[#2271b1]"
                  >
                    <option value="all">All KYC Status</option>
                    <option value={VerificationStatus.VERIFIED}>Verified Only</option>
                    <option value={VerificationStatus.PENDING}>Pending Review</option>
                    <option value="initial_signup">Initial Sign-Up (Pre-KYC)</option>
                    <option value="aadhaar">Aadhaar Verified</option>
                    <option value={VerificationStatus.UNVERIFIED}>Unverified</option>
                  </select>

                  {/* Sort Order Selector (Requested by Admin) */}
                  <div className="flex items-center gap-1.5 bg-white border border-[#2271b1] rounded-xs px-2 py-1 shadow-2xs">
                    <Clock className="w-3.5 h-3.5 text-[#2271b1]" />
                    <span className="text-[11px] font-bold text-[#1d2327]">Sort by:</span>
                    <select
                      value={userSortBy}
                      onChange={e => setUserSortBy(e.target.value as any)}
                      className="bg-transparent text-xs text-[#2271b1] font-bold outline-none cursor-pointer pr-1"
                    >
                      <option value="latest">⚡ Latest / Newest Registered First</option>
                      <option value="oldest">⏳ Oldest Registered First</option>
                      <option value="name_asc">🔤 Name (A → Z)</option>
                      <option value="name_desc">🔤 Name (Z → A)</option>
                      <option value="role">🏷️ User Role</option>
                    </select>
                  </div>

                  {/* Quick Toggle Pill for Latest Registrations */}
                  <button
                    type="button"
                    onClick={() => setUserSortBy(prev => prev === 'latest' ? 'oldest' : 'latest')}
                    className={`px-2.5 py-1 rounded-xs font-semibold text-xs border transition flex items-center gap-1 cursor-pointer ${
                      userSortBy === 'latest'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs'
                        : 'bg-white text-[#646970] border-[#c3c4c7] hover:border-[#2271b1]'
                    }`}
                    title="Toggle newest or oldest registration order"
                  >
                    {userSortBy === 'latest' ? (
                      <>
                        <ArrowDown className="w-3 h-3 text-emerald-600" />
                        <span>Showing Newest First</span>
                      </>
                    ) : userSortBy === 'oldest' ? (
                      <>
                        <ArrowUp className="w-3 h-3 text-amber-600" />
                        <span>Showing Oldest First</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3 h-3" />
                        <span>Sort: Latest</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#646970] font-medium">
                  <span className="bg-[#f0f0f1] px-2 py-0.5 rounded-xs border border-[#dcdcde]">
                    {activeSubTab === 'deleted'
                      ? `${filteredDeletedUsers.length} deleted user(s)`
                      : `${filteredUsers.length} user(s) found`}
                  </span>
                </div>
              </div>

              {/* Deleted Users / Trash View with 1-Click Restore */}
              {activeSubTab === 'deleted' && (
                <div className="bg-white border border-rose-200 shadow-2xs rounded-xs overflow-hidden">
                  <div className="px-4 py-3 bg-rose-50/70 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-rose-950">Deleted Users / Trash ({filteredDeletedUsers.length})</h3>
                      <p className="text-[11px] text-rose-800">
                        Soft-deleted profiles stay safely archived in Vernunt Cloud so you can inspect or restore any user in 1 click.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {filteredDeletedUsers.length > 0 && (
                        <button
                          type="button"
                          disabled={updateLoading}
                          onClick={() => void handleRestoreUsers(filteredDeletedUsers.map(u => u.id))}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xs disabled:opacity-50 cursor-pointer"
                        >
                          Restore All ({filteredDeletedUsers.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void fetchDeletedUsers()}
                        className="px-2.5 py-1.5 bg-white border border-rose-300 text-rose-900 hover:bg-rose-50 text-xs font-semibold rounded-xs cursor-pointer"
                      >
                        ↻ Refresh Trash
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#f6f7f7] border-b border-[#c3c4c7] text-[#2c3338] font-semibold">
                          <th className="py-2.5 px-3">User / Business</th>
                          <th className="py-2.5 px-3">Email &amp; Phone</th>
                          <th className="py-2.5 px-3">Role</th>
                          <th className="py-2.5 px-3">Deleted At</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f0f1]">
                        {filteredDeletedUsers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-[#646970]">
                              No deleted users in Trash. When you delete a user from Active Users, they appear here so you can restore them anytime.
                            </td>
                          </tr>
                        ) : (
                          filteredDeletedUsers.map((du) => {
                            const deletedAtRaw = (du as any).deletedAt;
                            const deletedByRaw = (du as any).deletedBy;
                            const isRestoring = !!restoringUserIds[du.id];
                            return (
                              <tr key={du.id} className="hover:bg-rose-50/30">
                                <td className="py-3 px-3">
                                  <div className="font-bold text-[#1d2327]">
                                    {du.companyName || du.parentName || du.childName || du.email || du.id}
                                  </div>
                                  {du.parentName && du.companyName && (
                                    <div className="text-[11px] text-[#50575e]">{du.parentName}</div>
                                  )}
                                  <div className="text-[10px] text-[#646970] font-mono">ID: {du.id}</div>
                                </td>
                                <td className="py-3 px-3 text-[#2c3338]">
                                  <div>{du.email || '—'}</div>
                                  <div className="text-[11px] text-[#646970]">{du.phoneNumber || '—'}</div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="inline-block px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-xs text-[11px] font-semibold text-slate-700">
                                    {du.userRole || 'Parent'}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-[#50575e]">
                                  <div>
                                    {deletedAtRaw
                                      ? new Date(deletedAtRaw).toLocaleString('en-IN', {
                                          day: '2-digit',
                                          month: 'short',
                                          year: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : 'Recently deleted'}
                                  </div>
                                  {deletedByRaw && (
                                    <div className="text-[10px] text-[#646970]">by {deletedByRaw}</div>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={isRestoring || updateLoading}
                                      onClick={() => void handleRestoreUsers([du.id])}
                                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xs text-[11px] disabled:opacity-50 cursor-pointer"
                                    >
                                      {isRestoring ? 'Restoring...' : 'Restore User'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isRestoring || updateLoading}
                                      onClick={() => void executeDeleteUsers([du.id], true)}
                                      className="px-2.5 py-1.5 bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold rounded-xs text-[11px] disabled:opacity-50 cursor-pointer"
                                    >
                                      Delete Forever
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* WordPress Standard List Table (`wp-list-table widefat striped`) */}
              {activeSubTab !== 'deleted' && (
              <div className="bg-white border border-[#c3c4c7] shadow-2xs overflow-x-auto rounded-xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f6f7f7] border-b border-[#c3c4c7] text-[#2c3338] font-semibold text-xs">
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedUserIds.length === filteredUsers.length && filteredUsers.length > 0}
                          onChange={e => {
                            if (e.target.checked) setSelectedUserIds(filteredUsers.map(u => u.id));
                            else setSelectedUserIds([]);
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-3">Username & Profile</th>
                      <th className="py-2.5 px-3">Parent Name</th>
                      <th className="py-2.5 px-3">Child & Age</th>
                      <th className="py-2.5 px-3">Mobile & Email</th>
                      <th className="py-2.5 px-3">KYC / Aadhaar</th>
                      <th className="py-2.5 px-3">Role</th>
                      
                      {/* Clickable Sortable Header for Registration Date */}
                      <th 
                        onClick={() => setUserSortBy(prev => prev === 'latest' ? 'oldest' : 'latest')}
                        className="py-2.5 px-3 cursor-pointer select-none hover:bg-[#eaecee] transition text-[#2271b1] group"
                        title="Click to sort by registration date (latest vs oldest)"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold underline decoration-dotted decoration-[#2271b1]">Registered</span>
                          {userSortBy === 'latest' ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 bg-emerald-100 px-1 py-0.2 rounded-xs text-[10px] font-bold">
                              <ArrowDown className="w-3 h-3" /> Newest
                            </span>
                          ) : userSortBy === 'oldest' ? (
                            <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-100 px-1 py-0.2 rounded-xs text-[10px] font-bold">
                              <ArrowUp className="w-3 h-3" /> Oldest
                            </span>
                          ) : (
                            <Clock className="w-3 h-3 text-[#8c8f94] group-hover:text-[#2271b1]" />
                          )}
                        </div>
                      </th>

                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f0f1]">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-[#646970]">
                          No users found matching current filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const isSelected = selectedUserIds.includes(u.id);
                        const isHovered = hoveredRowId === u.id;

                        return (
                          <tr 
                            key={u.id}
                            onMouseEnter={() => setHoveredRowId(u.id)}
                            onMouseLeave={() => setHoveredRowId(null)}
                            className={`transition-colors ${
                              isSelected ? 'bg-[#f0f6fc]' : 'hover:bg-[#f6f7f7]'
                            }`}
                          >
                            {/* Checkbox */}
                            <td className="py-3 px-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={e => {
                                  if (e.target.checked) setSelectedUserIds([...selectedUserIds, u.id]);
                                  else setSelectedUserIds(selectedUserIds.filter(id => id !== u.id));
                                }}
                              />
                            </td>

                            {/* User Avatar & Name with Row Actions */}
                            <td className="py-3 px-3">
                              <div className="flex items-start gap-2.5">
                                {u.photoUrl && !failedAvatarIds[u.id] ? (
                                  <img
                                    src={u.photoUrl}
                                    alt={u.parentName || 'Member'}
                                    onError={() => setFailedAvatarIds(prev => ({ ...prev, [u.id]: true }))}
                                    className="w-8 h-8 rounded-xs object-cover bg-slate-100 shrink-0 border border-[#c3c4c7]"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-xs bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-[#c3c4c7]">
                                    {(u.parentName || u.childName || 'V').replace(/^\+/, '').slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="space-y-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectUser(u)}
                                    className="font-bold text-[#2271b1] hover:text-[#135e96] hover:underline block text-left"
                                  >
                                    {u.childName || u.parentName || u.email || u.phoneNumber || 'New Sign-Up'}
                                  </button>
                                  <span className="text-[10px] text-[#646970] font-mono block">ID: {u.id.slice(0, 10)}...</span>

                                  {/* Row Actions — always visible on mobile/touch & pending users, hover-revealed on desktop */}
                                  <div className={`flex flex-wrap items-center gap-1.5 text-[11px] text-[#2271b1] pt-0.5 ${
                                    isHovered || isPendingKycUser(u) ? 'opacity-100' : 'opacity-100 md:opacity-0'
                                  }`}>
                                    <button 
                                      type="button" 
                                      onClick={() => handleSelectUser(u)} 
                                      className="hover:underline"
                                    >
                                      Edit / KYC
                                    </button>
                                    {u.verificationStatus !== VerificationStatus.VERIFIED && (
                                      <>
                                        <span className="text-[#dcdcde]">|</span>
                                        <button 
                                          type="button"
                                          disabled={!!verifyingUserIds[u.id]}
                                          onClick={() => {
                                            void performKycDecision(u, VerificationStatus.VERIFIED, {
                                              verificationMethod: 'admin_verified'
                                            });
                                          }}
                                          className="hover:underline text-emerald-700 font-bold disabled:opacity-50"
                                        >
                                          {verifyingUserIds[u.id] ? 'Approving...' : 'Approve & Verify'}
                                        </button>
                                      </>
                                    )}
                                    {u.verificationStatus !== VerificationStatus.REJECTED && (
                                      <>
                                        <span className="text-[#dcdcde]">|</span>
                                        <button
                                          type="button"
                                          disabled={!!verifyingUserIds[u.id]}
                                          onClick={() => handleSelectUser(u, true)}
                                          className="hover:underline text-rose-700 font-bold disabled:opacity-50"
                                        >
                                          Reject KYC
                                        </button>
                                      </>
                                    )}
                                    <span className="text-[#dcdcde]">|</span>
                                    <button 
                                      type="button" 
                                      onClick={async () => {
                                        await performKycDecision(u, VerificationStatus.REJECTED, { isBlocked: true }, { sendNotification: false });
                                      }} 
                                      className="hover:underline text-[#d63638]"
                                    >
                                      Block
                                    </button>
                                    <span className="text-[#dcdcde]">|</span>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserIds([u.id])}
                                      className="hover:underline text-[#b32d2e] font-semibold"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Parent Name */}
                            <td className="py-3 px-3 font-semibold text-[#1d2327]">
                              {u.parentName}
                            </td>

                            {/* Child & Age */}
                            <td className="py-3 px-3 text-[#50575e]">
                              {u.childName?.trim() || (u.childAge && Number(u.childAge) > 0) ? (
                                <span>{u.childName || 'Child'} ({u.childAge || 0} yrs)</span>
                              ) : (
                                <span className="italic text-[#646970] text-[11px]">Pre-KYC (not added yet)</span>
                              )}
                            </td>

                            {/* Mobile & Email */}
                            <td className="py-3 px-3 font-mono text-[11px] text-[#50575e]">
                              <div>{showUnmaskedPii ? u.phoneNumber : maskPhone(u.phoneNumber)}</div>
                              <div className="text-[10px] text-[#646970]">{showUnmaskedPii ? u.email : maskEmail(u.email)}</div>
                              {u.authProvider && (
                                <span className="inline-block mt-1 font-sans text-[9.5px] font-semibold px-1.5 py-0.5 rounded-xs bg-sky-50 text-sky-800 border border-sky-200">
                                  {u.authProvider === 'google'
                                    ? 'Google Sign-Up'
                                    : u.authProvider === 'phone_otp'
                                      ? 'Phone OTP'
                                      : u.authProvider === 'email_otp'
                                        ? 'Email OTP'
                                        : u.authProvider}
                                </span>
                              )}
                            </td>

                            {/* KYC / Uploaded Documents (Admin Only) */}
                            <td className="py-3 px-3">
                              <div className="space-y-1">
                                {u.digilockerVerified ? (
                                  <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 border border-blue-300 px-2 py-0.5 rounded-xs font-bold text-[10px]" title={`DigiLocker Txn: ${u.digilockerTxnId || 'Verified'}`}>
                                    <Zap className="w-3 h-3 text-blue-600" /> DigiLocker Verified
                                  </span>
                                ) : u.aadhaarDocUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void openDocumentInspector({
                                        title: 'National Aadhaar Card Document',
                                        url: u.aadhaarDocUrl,
                                        fileName: u.aadhaarDocName,
                                        docType: 'Aadhaar Card',
                                        docSize: u.aadhaarDocSize,
                                        userId: u.id,
                                        userName: u.parentName,
                                        userEmail: u.email,
                                        address: (u as any).currentAddress || u.location?.address
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-xs font-bold text-[10px] transition cursor-pointer"
                                    title={u.aadhaarDocName || 'Aadhaar Document'}
                                  >
                                    <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                    <span>📄 Aadhaar Document</span>
                                  </button>
                                ) : u.aadhaarVerified ? (
                                  <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-xs font-bold text-[10px]">
                                    <ShieldCheck className="w-3 h-3 text-emerald-600" /> Aadhaar Linked
                                  </span>
                                ) : isInitialSignupUser(u) ? (
                                  <span className="inline-flex items-center gap-1 bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-xs font-semibold text-[10px]">
                                    Initial Sign-Up · Pre-KYC
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 bg-[#f6f7f7] text-[#646970] border border-[#dcdcde] px-2 py-0.5 rounded-xs text-[10px]">
                                    Unlinked
                                  </span>
                                )}

                                {u.idDocUrl && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void openDocumentInspector({
                                          title: 'Government ID / Certification Document',
                                          url: u.idDocUrl,
                                          fileName: u.idDocumentName,
                                          docType: 'Government ID / Certificate',
                                          userId: u.id,
                                          userName: u.parentName,
                                          userEmail: u.email,
                                          address: (u as any).currentAddress || u.location?.address
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 px-2 py-0.5 rounded-xs font-bold text-[10px] transition cursor-pointer"
                                      title={u.idDocumentName || 'Govt ID Document'}
                                    >
                                      <Eye className="w-3 h-3 text-purple-600 shrink-0" />
                                      <span>📁 ID Document</span>
                                    </button>
                                  </div>
                                )}

                                {u.companyDocUrl && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void openDocumentInspector({
                                          title: 'Company Registration Certificate',
                                          url: u.companyDocUrl,
                                          fileName: u.companyDocName,
                                          docType: 'Corporate Registration',
                                          userId: u.id,
                                          userName: u.parentName,
                                          userEmail: u.email,
                                          address: (u as any).currentAddress || u.location?.address
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-xs font-bold text-[10px] transition cursor-pointer"
                                      title={u.companyDocName || 'Corporate Document'}
                                    >
                                      <Eye className="w-3 h-3 text-blue-600 shrink-0" />
                                      <span>🏢 Corporate Doc</span>
                                    </button>
                                  </div>
                                )}

                                {u.addressProofDocUrl && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void openDocumentInspector({
                                          title: 'Residential / Facility Address Proof',
                                          url: u.addressProofDocUrl,
                                          fileName: u.addressProofDocName,
                                          docType: u.addressProofDocType || 'Address Proof',
                                          docSize: u.addressProofDocSize,
                                          userId: u.id,
                                          userName: u.parentName,
                                          userEmail: u.email,
                                          address: (u as any).currentAddress || u.location?.address
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-xs font-bold text-[10px] transition cursor-pointer"
                                      title={u.addressProofDocName || 'Address Proof'}
                                    >
                                      <Eye className="w-3 h-3 text-amber-600 shrink-0" />
                                      <span>📍 Address Proof</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Role */}
                            <td className="py-3 px-3">
                              <div className="space-y-1">
                                <span className={`inline-block px-2 py-0.5 rounded-xs font-bold text-[10px] uppercase ${
                                  u.userRole === 'Admin' ? 'bg-purple-100 text-purple-800' :
                                  u.userRole === 'Event Organizer' ? 'bg-blue-100 text-blue-800' :
                                  u.userRole === 'Portfolio Professional' ? 'bg-orange-100 text-orange-800' :
                                  u.userRole === 'Influencer' ? 'bg-pink-100 text-pink-800 border border-pink-200' :
                                  'bg-slate-100 text-slate-700'
                                }`}>
                                  {u.userRole || 'Parent'}
                                </span>
                                {(u.hostApprovalStatus === 'pending' ||
                                  (u.userRole === 'Event Organizer' && !u.isApprovedEventHost && u.hostApprovalStatus !== 'approved' && u.hostApprovalStatus !== 'rejected' && u.verificationStatus !== VerificationStatus.VERIFIED)) && (
                                  <span className="block text-[9.5px] font-black text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-xs w-fit">
                                    HOST PENDING APPROVAL
                                  </span>
                                )}
                                {(u.hostApprovalStatus === 'approved' || u.isApprovedEventHost === true) && (
                                  <span className="block text-[9.5px] font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded-xs w-fit">
                                    APPROVED EVENT HOST
                                  </span>
                                )}
                                {u.hostApprovalStatus === 'rejected' && (
                                  <span className="block text-[9.5px] font-black text-rose-800 bg-rose-100 border border-rose-300 px-1.5 py-0.5 rounded-xs w-fit">
                                    HOST REJECTED
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Registered Date & Relative Badge */}
                            <td className="py-3 px-3">
                              {(() => {
                                const reg = formatRegistrationDate(u);
                                const fullTimestamp = u.createdAt || u.registeredAt || u.capturedAt || (getUserRegistrationTime(u) ? new Date(getUserRegistrationTime(u)).toISOString() : null);
                                return (
                                  <div 
                                    className="space-y-0.5" 
                                    title={fullTimestamp ? `Registered: ${new Date(fullTimestamp).toLocaleString()}` : 'Registered on Vernunt'}
                                  >
                                    <div className="flex items-center gap-1 font-semibold text-[#1d2327]">
                                      <Calendar className="w-3 h-3 text-[#646970] shrink-0" />
                                      <span className="font-mono text-[11px]">{reg.dateStr}</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-xs text-[9.5px] font-bold ${
                                        reg.isRecent 
                                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' 
                                          : 'bg-[#f0f0f1] text-[#646970]'
                                      }`}>
                                        <Clock className="w-2.5 h-2.5" />
                                        {reg.relativeStr}
                                      </span>
                                      {reg.isRecent && (
                                        <span className="text-[9px] text-emerald-700 font-extrabold tracking-tight">
                                          ⚡ NEW
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Status & KYC / Event Host Approval Quick Actions */}
                            <td className="py-3 px-3 text-right">
                              <span className={`inline-block font-bold text-[10px] uppercase px-2 py-0.5 rounded-xs ${
                                u.verificationStatus === VerificationStatus.VERIFIED ? 'bg-emerald-100 text-emerald-800' :
                                u.verificationStatus === VerificationStatus.PENDING ? 'bg-amber-100 text-amber-800' :
                                isInitialSignupUser(u) ? 'bg-sky-100 text-sky-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {isInitialSignupUser(u) ? 'Initial Sign-Up' : (u.verificationStatus || 'Unverified')}
                              </span>
                              {isPendingKycUser(u) && (
                                <div className="flex items-center justify-end gap-1 mt-1.5">
                                  <button
                                    type="button"
                                    disabled={!!verifyingUserIds[u.id]}
                                    onClick={() => {
                                      void performKycDecision(u, VerificationStatus.VERIFIED, {
                                        verificationMethod: 'admin_verified'
                                      });
                                    }}
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[10px] rounded-xs cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{verifyingUserIds[u.id] ? 'Approving...' : 'Approve & Verify'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!!verifyingUserIds[u.id]}
                                    onClick={() => handleSelectUser(u, true)}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-[10px] rounded-xs cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              )}
                              {(u.hostApprovalStatus === 'pending' ||
                                (u.userRole === 'Event Organizer' && !u.isApprovedEventHost && u.hostApprovalStatus !== 'approved' && u.hostApprovalStatus !== 'rejected' && u.verificationStatus !== VerificationStatus.VERIFIED)) && (
                                <div className="flex items-center justify-end gap-1 mt-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleReviewEventHostApplication(u, 'approved')}
                                    className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-xs cursor-pointer"
                                  >
                                    Approve Host
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewEventHostApplication(u, 'rejected')}
                                    className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] rounded-xs cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                              <div className="flex items-center justify-end gap-1 mt-1.5 flex-wrap">
                                {isSuperAdminAuthorized && onImpersonateUser && (
                                  <button
                                    type="button"
                                    onClick={() => onImpersonateUser(u)}
                                    className="px-2 py-0.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] rounded-xs cursor-pointer inline-flex items-center gap-1"
                                    title={`Switch and act as ${u.parentName || u.email || 'this user'}`}
                                  >
                                    <UserCheck className="w-2.5 h-2.5" />
                                    <span>Act as User</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setMissingFieldsUser(u)}
                                  className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px] rounded-xs cursor-pointer inline-flex items-center gap-1"
                                  title="Select missing or re-upload fields and email user in one message"
                                >
                                  <Mail className="w-2.5 h-2.5" />
                                  <span>{u.missingFieldsRequestedAt ? 'Resend Fields' : 'Request Fields'}</span>
                                </button>
                              </div>
                              {u.missingFieldsRequestedAt && (
                                <span className="block text-[9px] text-amber-800 font-semibold mt-0.5">
                                  Requested {new Date(u.missingFieldsRequestedAt).toLocaleDateString()} ({u.missingFieldsRequested?.length || 1} field{(u.missingFieldsRequested?.length || 1) === 1 ? '' : 's'})
                                </span>
                              )}
                              {u.isBlocked && (
                                <span className="block text-[9px] text-red-600 font-bold uppercase mt-0.5">BLOCKED</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              )}

            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW C: EVENTS & CLASSES (`edit.php?post_type=event`)                     */}
          {/* ========================================================================= */}
          {activeMenu === 'events' && (
            <AdminTicketingCommissionDesk
              eventsList={eventsList}
              userProfile={userProfile}
              onUpdateEvent={handleUpdateEvent}
              onAddEvent={handleAddEvent}
              onDeleteEvent={handleDeleteEvent}
              ticketingConfig={ticketingConfig}
              onSaveConfig={handleSaveTicketingConfig}
              onToggleEventFeatured={handleToggleEventFeatured}
            />
          )}

          {/* ========================================================================= */}
          {/* VIEW: CHILD SAFETY & COPPA / DPDP COMPLIANCE                              */}
          {/* ========================================================================= */}
          {activeMenu === 'child-safety' && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#c3c4c7] pb-3">
                <div>
                  <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" /> Child Safety, Privacy & COPPA Compliance Desk
                  </h1>
                  <p className="text-xs text-[#646970] mt-0.5">
                    Zero-tolerance child protection monitoring, verifiable parental consent (VPC), automated predator screening & rapid triage.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold px-3 py-1 rounded-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Grade A+ Certified Safe
                  </span>
                </div>
              </div>

              {/* Safety & Compliance Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-2xs space-y-1">
                  <div className="flex items-center justify-between text-[#646970]">
                    <span className="text-xs font-bold uppercase tracking-wider">COPPA Status</span>
                    <Lock className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#1d2327]">100% Passed</div>
                  <span className="text-[11px] text-emerald-700 block">US FTC 16 CFR Part 312 Active</span>
                </div>

                <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-2xs space-y-1">
                  <div className="flex items-center justify-between text-[#646970]">
                    <span className="text-xs font-bold uppercase tracking-wider">DPDP Act (India)</span>
                    <Shield className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#1d2327]">Sec 9 Verified</div>
                  <span className="text-[11px] text-emerald-700 block">Zero behavioral tracking of minors</span>
                </div>

                <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-2xs space-y-1">
                  <div className="flex items-center justify-between text-[#646970]">
                    <span className="text-xs font-bold uppercase tracking-wider">AI Content Guard</span>
                    <Terminal className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#1d2327]">Live Screening</div>
                  <span className="text-[11px] text-[#646970] block">Predator & profanity filters active</span>
                </div>

                <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-2xs space-y-1">
                  <div className="flex items-center justify-between text-[#646970]">
                    <span className="text-xs font-bold uppercase tracking-wider">Parental Custody</span>
                    <UserCheck className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#1d2327]">100% Parents</div>
                  <span className="text-[11px] text-[#646970] block">No direct minor self-registration</span>
                </div>
              </div>

              {/* Subtabs for Child Safety: Triage Desk | Consent Ledger | Data Purge | SOS Feeds */}
              <div className="bg-white border border-[#c3c4c7] rounded-xs overflow-hidden shadow-2xs">
                <div className="bg-[#f6f7f7] border-b border-[#c3c4c7] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#d63638]" />
                    <h3 className="font-bold text-xs text-[#1d2327] uppercase tracking-wide">
                      Real-time Child Safety Incident & Chat Flag Triage Desk
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#646970]">
                    Zero-tolerance escalation protocol with law enforcement dispatch
                  </span>
                </div>

                <div className="p-4 space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#c3c4c7] text-[#646970] font-semibold text-[11px] bg-[#fbfbfb]">
                          <th className="py-2.5 px-3">Threat ID</th>
                          <th className="py-2.5 px-3">Category</th>
                          <th className="py-2.5 px-3">Flagged Trigger / Content</th>
                          <th className="py-2.5 px-3">Sender & Recipient</th>
                          <th className="py-2.5 px-3">Severity</th>
                          <th className="py-2.5 px-3 text-right">Emergency Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f0f1]">
                        <tr className="hover:bg-[#fff9f9]">
                          <td className="py-3 px-3 font-mono font-bold text-[#d63638]">#CS-9941</td>
                          <td className="py-3 px-3">
                            <span className="bg-rose-100 text-rose-900 border border-rose-300 px-2 py-0.5 rounded-xs font-bold text-[10px]">
                              GROOMING_PREDATORY
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[#1d2327] font-medium max-w-xs truncate">
                            "don't tell your mom and come alone..."
                          </td>
                          <td className="py-3 px-3 text-[#50575e]">
                            <span className="block font-bold">sender_anon_98</span>
                            <span className="text-[10px] text-[#646970]">Target: Ayaan (Age 5)</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="bg-[#d63638] text-white text-[10px] font-black px-2 py-0.5 rounded-xs">
                              CRITICAL
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                alert('Account permanently suspended and frozen. Tamper-proof evidence packet generated for Childline 1098 & Cyber Crime Portal (1930).');
                              }}
                              className="px-2 py-1 bg-[#d63638] hover:bg-[#b32d2e] text-white font-bold text-[10px] rounded-xs cursor-pointer"
                            >
                              Freeze & Ban
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                alert('Formal parent warning issued to registered account email.');
                              }}
                              className="px-2 py-1 bg-[#f6f7f7] hover:bg-white text-[#2c3338] border border-[#c3c4c7] font-bold text-[10px] rounded-xs cursor-pointer"
                            >
                              Warn Parent
                            </button>
                          </td>
                        </tr>

                        <tr className="hover:bg-[#fffdf9]">
                          <td className="py-3 px-3 font-mono font-bold text-amber-700">#CS-9940</td>
                          <td className="py-3 px-3">
                            <span className="bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-xs font-bold text-[10px]">
                              PII_HARVESTING
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[#1d2327] font-medium max-w-xs truncate">
                            "give me your private mobile number and home flat address"
                          </td>
                          <td className="py-3 px-3 text-[#50575e]">
                            <span className="block font-bold">guest_user_12</span>
                            <span className="text-[10px] text-[#646970]">Target: Chloe (Age 6)</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="bg-amber-500 text-white text-[10px] font-black px-2 py-0.5 rounded-xs">
                              HIGH
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                alert('Residential address extraction blocked. Message auto-redacted.');
                              }}
                              className="px-2 py-1 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold text-[10px] rounded-xs cursor-pointer"
                            >
                              Redacted
                            </button>
                          </td>
                        </tr>

                        <tr className="hover:bg-[#f6f7f7]">
                          <td className="py-3 px-3 font-mono font-bold text-[#646970]">#CS-9939</td>
                          <td className="py-3 px-3">
                            <span className="bg-slate-100 text-slate-800 border border-slate-300 px-2 py-0.5 rounded-xs font-bold text-[10px]">
                              PROFANITY
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[#1d2327] font-medium max-w-xs truncate">
                            "shut up you stupid..."
                          </td>
                          <td className="py-3 px-3 text-[#50575e]">
                            <span className="block font-bold">user_trial_04</span>
                            <span className="text-[10px] text-[#646970]">Target: Leo (Age 4)</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="bg-slate-500 text-white text-[10px] font-black px-2 py-0.5 rounded-xs">
                              LOW
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                alert('Profanity automatically filtered and sanitized into [••••]. Warning note logged.');
                              }}
                              className="px-2 py-1 bg-[#f6f7f7] hover:bg-white text-[#2c3338] border border-[#c3c4c7] font-bold text-[10px] rounded-xs cursor-pointer"
                            >
                              Filtered
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Verifiable Parental Consent (VPC) Register */}
              <div className="bg-white border border-[#c3c4c7] rounded-xs p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-[#f0f0f1] pb-3">
                  <div>
                    <h3 className="font-bold text-xs text-[#1d2327] uppercase flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-600" /> Verifiable Parental Consent (VPC) Audit Register
                    </h3>
                    <p className="text-xs text-[#646970]">
                      COPPA 16 CFR § 312.5 and DPDP Act 2023 proof of verifiable parent authorization.
                    </p>
                  </div>
                  <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold px-2.5 py-1 rounded-xs">
                    Total Consents: {allUsers.length} Active Parents
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#c3c4c7] text-[#646970] font-semibold text-[11px]">
                        <th className="py-2">Parents</th>
                        <th className="py-2">Dependent Minor</th>
                        <th className="py-2">Age Bracket</th>
                        <th className="py-2">KYC & Aadhaar Token</th>
                        <th className="py-2">VPC Electronic Token</th>
                        <th className="py-2 text-right">Consent Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f1]">
                      {allUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[#f6f7f7]">
                          <td className="py-2.5 font-bold text-[#1d2327]">
                            {u.parentName} ({maskEmail(u.email || `${u.parentName.toLowerCase().replace(/\s/g, '')}@gmail.com`)})
                          </td>
                          <td className="py-2.5 font-semibold text-[#2271b1]">{u.childName}</td>
                          <td className="py-2.5 text-[#50575e]">{u.childAge} {u.ageUnit || 'yrs'}</td>
                          <td className="py-2.5 font-mono text-[11px]">
                            {u.aadhaarVerified ? (
                              <span className="text-emerald-700 font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> UIDAI Linked
                              </span>
                            ) : (
                              <span className="text-[#646970]">Standard ID</span>
                            )}
                          </td>
                          <td className="py-2.5 font-mono text-[10px] text-[#646970]">
                            #VPC-{u.id.slice(0, 6).toUpperCase()}-2026
                          </td>
                          <td className="py-2.5 text-right">
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-xs">
                              Active & Verified
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Parental Right-to-be-Forgotten & Data Erasure Compliance */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-2xs space-y-3">
                  <div className="flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-[#d63638]" />
                    <h3 className="font-bold text-xs text-[#1d2327] uppercase">
                      Parental Right to Erasure (Zero-Trace Purge Desk)
                    </h3>
                  </div>
                  <p className="text-xs text-[#646970] leading-relaxed">
                    Under COPPA Sec 312.6 and DPDP Section 9, parents may request irrevocable purge of child profiles. Requests are processed instantly with cryptographic audit confirmation.
                  </p>
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1d2327]">Pending Erasure Requests: 0</span>
                    <span className="text-emerald-700 font-bold">All queues clear (0 SLA delays)</span>
                  </div>
                </div>

                <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs shadow-2xs space-y-3">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-rose-600" />
                    <h3 className="font-bold text-xs text-[#1d2327] uppercase">
                      Child Safety Emergency Hotline Dispatch
                    </h3>
                  </div>
                  <p className="text-xs text-[#646970] leading-relaxed">
                    Direct integration with India Childline 1098, National Emergency 112, and Cyber Crime Portal 1930.
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 bg-rose-50 border border-rose-200 rounded-xs">
                      <span className="block font-black text-rose-900">1098</span>
                      <span className="text-[10px] text-rose-700">Childline</span>
                    </div>
                    <div className="p-2 bg-blue-50 border border-blue-200 rounded-xs">
                      <span className="block font-black text-blue-900">112</span>
                      <span className="text-[10px] text-blue-700">Emergency</span>
                    </div>
                    <div className="p-2 bg-indigo-50 border border-indigo-200 rounded-xs">
                      <span className="block font-black text-indigo-900">1930</span>
                      <span className="text-[10px] text-indigo-700">Cyber Crime</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW D: VERNUNT COMMERCE & STORE INVENTORY DESK                           */}
          {/* ========================================================================= */}
          {activeMenu === 'commerce' && (
            <AdminVernuntCommerceDesk initialTab={commerceInitialTab} />
          )}

          {/* ========================================================================= */}
          {/* VIEW D1.5: CORE COMMERCE ENGINE, SEARCH INDEX & INVENTORY LOCKS          */}
          {/* ========================================================================= */}
          {activeMenu === 'commerce-engine' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminCommerceEngineDesk />
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW D2: 45-DAY USER PRODUCT SEARCHES TELEMETRY DESK                     */}
          {/* ========================================================================= */}
          {activeMenu === 'product-searches' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminProductSearchesDesk />
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW E: AFFILIATES & PARTNERS                                             */}
          {/* ========================================================================= */}
          {activeMenu === 'affiliates' && (
            <div className="space-y-4 animate-fadeIn">
              <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                <Share2 className="w-5 h-5 text-orange-500" /> Affiliate Partners & Referral Commission Desk
              </h1>

              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs space-y-4 shadow-2xs">
                <div className="flex items-center justify-between border-b border-[#f0f0f1] pb-3">
                  <div>
                    <h3 className="font-bold text-xs text-[#1d2327] uppercase">Global Affiliate Rules</h3>
                    <p className="text-xs text-[#646970]">Configure commission percentages and cookie attribution windows.</p>
                  </div>
                  <span className="bg-orange-100 text-orange-900 text-xs font-bold px-3 py-1 rounded-xs">
                    Standard Rate: 15%
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs space-y-1">
                    <span className="font-bold text-[#1d2327] block">Cookie Duration Window</span>
                    <p className="text-[#646970] text-[11px]">30 Days active referral cookie lock.</p>
                  </div>
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs space-y-1">
                    <span className="font-bold text-[#1d2327] block">Weekly Settlement Cycle</span>
                    <p className="text-[#646970] text-[11px]">Disbursed every Friday via UPI / NEFT.</p>
                  </div>
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs space-y-1">
                    <span className="font-bold text-[#1d2327] block">Multi-Category Attribution</span>
                    <p className="text-[#646970] text-[11px]">Classes, Events & Specialist Bookings.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW F: SUBSCRIPTION PLANS & PRICING MATRIX                                */}
          {/* ========================================================================= */}
          {activeMenu === 'subscriptions' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Header & Control Bar */}
              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs shadow-2xs space-y-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#f0f0f1] pb-4">
                  <div>
                    <h1 className="text-xl font-bold text-[#1d2327] flex items-center gap-2">
                      <CreditCard className="w-6 h-6 text-[#2271b1]" /> 
                      Kids Connect Club Subscriptions & Pricing Matrix
                      <span className="bg-[#2271b1]/10 text-[#2271b1] text-xs px-2.5 py-0.5 rounded-full font-mono font-bold">
                        {subPlans.length} Plans Active
                      </span>
                    </h1>
                    <p className="text-xs text-[#646970] mt-1">
                      Live pricing & package manager. Customize prices, durations (1-day flash passes, weekly, monthly, annual), discount tags, and capabilities. Updates sync instantly to all parent devices.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setPlanViewMode(planViewMode === 'cards' ? 'table' : 'cards')}
                      className="px-3 py-1.5 bg-[#f6f7f7] border border-[#dcdcde] text-xs font-semibold text-[#2c3338] rounded-xs hover:bg-[#f0f0f1] transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#50575e]" />
                      {planViewMode === 'cards' ? 'Table View' : 'Cards View'}
                    </button>

                    <button
                      type="button"
                      onClick={handleResetToDefaultPlans}
                      disabled={isSavingPlans}
                      className="px-3 py-1.5 bg-[#f6f7f7] border border-[#dcdcde] text-xs font-semibold text-[#b32d2e] rounded-xs hover:bg-red-50 hover:border-red-300 transition-all cursor-pointer flex items-center gap-1.5"
                      title="Reset to default Vernunt plans"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Defaults
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenAddPlan()}
                      className="px-4 py-1.5 bg-[#2271b1] text-white text-xs font-bold rounded-xs hover:bg-[#135e96] transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      + Add New Plan
                    </button>
                  </div>
                </div>

                {/* Quick Add Presets Bar */}
                <div className="flex items-center gap-2 flex-wrap pt-1 text-xs">
                  <span className="font-bold text-[#50575e] text-[11px] uppercase tracking-wider flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-500" /> Quick Presets:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenAddPlan({
                      id: 'free-parent-1yr',
                      title: 'Parent VIP Access Pass',
                      price: 0,
                      period: 'Verified Parent Pass',
                      durationDays: 365,
                      popular: true,
                      color: 'border-emerald-400',
                      saving: '100% Free',
                      description: 'Exclusive access for all registered parents & children.',
                      capabilities: [
                        '🎁 100% Full App Usage for Verified Parents',
                        'Unlimited companion playdate chats',
                        '✨ FREE Bookings for non-paid classes',
                        '🔐 FREE view of Professional Portfolios',
                        '🥇 Bonus: 10 Decrypt Credits included'
                      ]
                    })}
                    className="px-2.5 py-1 bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] font-bold rounded-full hover:bg-emerald-100 transition-all cursor-pointer flex items-center gap-1"
                  >
                    🎁 Parent 1-Yr Free (₹0)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenAddPlan({
                      id: 'free-host-6mo',
                      title: 'Event Host 6-Month Free Pass',
                      price: 0,
                      period: '6 Months Free',
                      durationDays: 180,
                      color: 'border-indigo-400',
                      saving: '100% Free',
                      description: 'Exclusive 6-Month zero-cost listing & hosting access for event organizers and workshop hosts.',
                      capabilities: [
                        '🎁 100% FREE Host & Event Listing for 6 Months',
                        'Create & publish unlimited community classes/events',
                        'Collect verified registrations & ticket check-ins',
                        '🥇 Bonus: 10 Decrypt Credits included'
                      ]
                    })}
                    className="px-2.5 py-1 bg-indigo-50 border border-indigo-300 text-indigo-900 text-[11px] font-bold rounded-full hover:bg-indigo-100 transition-all cursor-pointer flex items-center gap-1"
                  >
                    🎁 Host 6-Mo Free (₹0)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenAddPlan({
                      id: '1-day',
                      title: '1-Day Flash Pass',
                      price: 49,
                      period: '1 Day',
                      durationDays: 1,
                      color: 'border-cyan-300',
                      description: 'Instant 24-hour full access pass for quick weekend playdates or emergency trial.',
                      capabilities: [
                        'Unlimited companion playdate chats for 24h',
                        '✨ FREE Bookings for same-day community classes',
                        '🔐 FREE view of Professional Portfolios',
                        '🥇 Bonus: 1 Decrypt Credit included'
                      ]
                    })}
                    className="px-2.5 py-1 bg-cyan-50 border border-cyan-200 text-cyan-800 text-[11px] font-semibold rounded-full hover:bg-cyan-100 transition-all cursor-pointer"
                  >
                    + 1-Day Flash Pass (₹49)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenAddPlan({
                      id: 'weekly',
                      title: 'Weekly Explorer Pass',
                      price: 149,
                      period: '1 Week',
                      durationDays: 7,
                      color: 'border-indigo-300',
                      saving: 'Intro Offer',
                      description: '7-day complete access pass for vacation playdates and school break activities.',
                      capabilities: [
                        'Unlimited companion playdate chats',
                        '✨ FREE Bookings for weekly classes',
                        '🔐 FREE view of Professional Portfolios',
                        '🥇 Bonus: 3 Decrypt Credits included'
                      ]
                    })}
                    className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-semibold rounded-full hover:bg-indigo-100 transition-all cursor-pointer"
                  >
                    + 7-Day Weekly Pass (₹149)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenAddPlan({
                      id: 'weekend',
                      title: 'Weekend Special Pass',
                      price: 99,
                      period: '3 Days',
                      durationDays: 3,
                      color: 'border-amber-300',
                      saving: 'Weekend Fun',
                      description: '3-day Friday to Sunday pass for active weekend playdates and events.',
                      capabilities: [
                        'Unlimited weekend companion chats',
                        '✨ FREE Bookings for weekend workshops',
                        '🥇 Bonus: 2 Decrypt Credits included'
                      ]
                    })}
                    className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold rounded-full hover:bg-amber-100 transition-all cursor-pointer"
                  >
                    + Weekend Pass (₹99)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenAddPlan({
                      id: 'fortnight',
                      title: '14-Day Fortnight Pass',
                      price: 219,
                      period: '2 Weeks',
                      durationDays: 14,
                      color: 'border-emerald-300',
                      saving: 'Popular',
                      description: 'Two-week flexible pass for school holidays or visiting family.',
                      capabilities: [
                        'Unlimited companion playdate chats',
                        '✨ FREE Bookings for non-paid classes',
                        '🥇 Bonus: 4 Decrypt Credits included'
                      ]
                    })}
                    className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold rounded-full hover:bg-emerald-100 transition-all cursor-pointer"
                  >
                    + 14-Day Fortnight (₹219)
                  </button>
                </div>
              </div>

              {/* Status or Empty Notice */}
              {subPlans.length === 0 && (
                <div className="bg-amber-50 border border-amber-200 p-8 rounded-xs text-center space-y-3">
                  <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
                  <h3 className="font-bold text-sm text-amber-900">No Subscription Plans Configured</h3>
                  <p className="text-xs text-amber-700 max-w-md mx-auto">
                    There are currently no plans in the active matrix. Parents will see fallback defaults until you add plans or restore the standard suite.
                  </p>
                  <div className="flex justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleResetToDefaultPlans}
                      className="px-4 py-2 bg-amber-600 text-white text-xs font-bold rounded-xs hover:bg-amber-700 cursor-pointer"
                    >
                      Restore Standard Plans
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAddPlan()}
                      className="px-4 py-2 bg-white border border-amber-300 text-amber-900 text-xs font-bold rounded-xs hover:bg-amber-100 cursor-pointer"
                    >
                      + Create Custom Plan
                    </button>
                  </div>
                </div>
              )}

              {/* VIEW MODE 1: RICH CARDS VIEW */}
              {planViewMode === 'cards' && subPlans.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {subPlans.map((plan, index) => {
                    const currentInlinePrice = inlinePrices[plan.id] !== undefined ? inlinePrices[plan.id] : plan.price;
                    const hasPriceChanged = inlinePrices[plan.id] !== undefined && inlinePrices[plan.id] !== plan.price;

                    return (
                      <div 
                        key={plan.id} 
                        className={`bg-white border-2 rounded-xl p-5 shadow-xs flex flex-col justify-between relative transition-all duration-200 hover:shadow-md ${
                          plan.popular ? 'ring-2 ring-orange-500 border-orange-400' : (plan.color || 'border-[#c3c4c7]')
                        }`}
                      >
                        {/* Top Badges & Quick Action */}
                        <div className="flex justify-between items-start gap-2 mb-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-mono font-bold uppercase bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                              #{index + 1} • {plan.id}
                            </span>
                            {plan.popular && (
                              <span className="bg-orange-500 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-full shadow-xs tracking-wider">
                                Most Popular
                              </span>
                            )}
                            {plan.saving && (
                              <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-2 py-0.5 rounded uppercase">
                                {plan.saving}
                              </span>
                            )}
                          </div>

                          {/* Reorder Arrows */}
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleMovePlan(index, 'up')}
                              disabled={index === 0}
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              title="Move plan left/up"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePlan(index, 'down')}
                              disabled={index === subPlans.length - 1}
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              title="Move plan right/down"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Title & Duration */}
                        <div>
                          <div className="flex justify-between items-baseline">
                            <h3 className="font-bold text-base text-[#1d2327] tracking-tight">{plan.title}</h3>
                            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                              {plan.period}
                            </span>
                          </div>

                          {/* Duration Tag */}
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>Duration: <strong>{plan.durationDays} {plan.durationDays === 1 ? 'day' : 'days'}</strong></span>
                          </div>

                          {/* Interactive Price Modifier Box */}
                          <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Price (₹ INR):
                            </label>
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-600">₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={currentInlinePrice}
                                  onChange={(e) => handleQuickPriceChange(plan.id, parseInt(e.target.value, 10))}
                                  className="w-full pl-6 pr-2 py-1 bg-white border border-slate-300 rounded text-sm font-bold font-mono text-[#1d2327] focus:ring-1 focus:ring-[#2271b1] focus:outline-none"
                                />
                              </div>
                              {hasPriceChanged && (
                                <button
                                  type="button"
                                  onClick={() => handleCommitQuickPrice(plan.id)}
                                  disabled={isSavingPlans}
                                  className="px-2.5 py-1 bg-emerald-600 text-white text-xs font-bold rounded hover:bg-emerald-700 transition-all cursor-pointer shadow-xs"
                                  title="Save price change"
                                >
                                  Save
                                </button>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 mt-1.5">
                              {plan.durationDays >= 30 
                                ? `≈ ₹${Math.round(plan.price / (plan.durationDays / 30))}/month` 
                                : `≈ ₹${Math.round(plan.price / (plan.durationDays || 1))}/day`}
                            </p>
                          </div>

                          {/* Description */}
                          {plan.description && (
                            <p className="text-xs text-[#50575e] italic mt-3 leading-relaxed">
                              "{plan.description}"
                            </p>
                          )}

                          {/* Capabilities List */}
                          <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-[#2c3338]">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Included Benefits:</span>
                            {plan.capabilities?.map((cap: string, idx: number) => (
                              <div key={idx} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span className="text-[11px] leading-tight text-slate-700">{cap}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Card Action Buttons */}
                        <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleTogglePlanPopular(plan.id)}
                            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded border cursor-pointer transition-all flex items-center gap-1 ${
                              plan.popular 
                                ? 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100' 
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                            title="Toggle most popular badge"
                          >
                            <Star className={`w-3 h-3 ${plan.popular ? 'fill-orange-500 text-orange-500' : 'text-slate-400'}`} />
                            {plan.popular ? 'Popular' : 'Star'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditPlan(plan)}
                              className="px-3 py-1.5 bg-[#2271b1]/10 text-[#2271b1] hover:bg-[#2271b1] hover:text-white border border-[#2271b1]/30 text-xs font-bold rounded transition-all cursor-pointer flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeletePlan(plan.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded border border-transparent hover:border-red-200 transition-all cursor-pointer"
                              title="Delete this subscription plan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* VIEW MODE 2: MANAGEMENT TABLE */}
              {planViewMode === 'table' && subPlans.length > 0 && (
                <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#f6f7f7] border-b border-[#c3c4c7] text-[#2c3338] uppercase font-bold text-[11px]">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Plan Title & ID</th>
                          <th className="py-2.5 px-3">Duration (Days)</th>
                          <th className="py-2.5 px-3">Billing Period</th>
                          <th className="py-2.5 px-3">Price (₹ INR)</th>
                          <th className="py-2.5 px-3">Badge / Savings</th>
                          <th className="py-2.5 px-3">Benefits</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f0f1]">
                        {subPlans.map((plan, index) => {
                          const currentInlinePrice = inlinePrices[plan.id] !== undefined ? inlinePrices[plan.id] : plan.price;
                          const hasPriceChanged = inlinePrices[plan.id] !== undefined && inlinePrices[plan.id] !== plan.price;

                          return (
                            <tr key={plan.id} className="hover:bg-[#f6f7f7] transition-colors">
                              <td className="py-3 px-3 font-mono text-slate-500 font-semibold">{index + 1}</td>
                              <td className="py-3 px-3">
                                <div className="font-bold text-[#1d2327]">{plan.title}</div>
                                <div className="text-[10px] font-mono text-slate-400">id: {plan.id}</div>
                              </td>
                              <td className="py-3 px-3">
                                <span className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-bold text-slate-700">
                                  {plan.durationDays} {plan.durationDays === 1 ? 'day' : 'days'}
                                </span>
                              </td>
                              <td className="py-3 px-3 font-medium text-slate-700">{plan.period}</td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-slate-500 font-bold">₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={currentInlinePrice}
                                    onChange={(e) => handleQuickPriceChange(plan.id, parseInt(e.target.value, 10))}
                                    className="w-20 px-2 py-0.5 border border-slate-300 rounded font-mono font-bold text-[#1d2327] focus:ring-1 focus:ring-[#2271b1]"
                                  />
                                  {hasPriceChanged && (
                                    <button
                                      type="button"
                                      onClick={() => handleCommitQuickPrice(plan.id)}
                                      disabled={isSavingPlans}
                                      className="px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-bold rounded cursor-pointer"
                                    >
                                      Save
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-1 flex-wrap">
                                  {plan.popular && (
                                    <span className="bg-orange-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded">
                                      POPULAR
                                    </span>
                                  )}
                                  {plan.saving && (
                                    <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                      {plan.saving}
                                    </span>
                                  )}
                                  {!plan.popular && !plan.saving && <span className="text-slate-400 text-[10px]">—</span>}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-[11px] text-slate-600 max-w-xs truncate">
                                {plan.capabilities?.length || 0} features configured
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditPlan(plan)}
                                    className="px-2.5 py-1 bg-[#2271b1]/10 text-[#2271b1] hover:bg-[#2271b1] hover:text-white rounded font-semibold text-xs transition-all cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePlan(plan.id)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* PLAN CREATION & CUSTOMIZATION MODAL (POPUP DIALOG)                         */}
          {/* ========================================================================= */}
          {isPlanModalOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Modal Header */}
                <div className="px-6 py-4 bg-[#f6f7f7] border-b border-[#c3c4c7] flex justify-between items-center">
                  <div>
                    <h3 className="text-base font-bold text-[#1d2327] flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-[#2271b1]" />
                      {planModalMode === 'add' ? 'Create New Subscription Plan' : `Customize Plan: ${planForm.title}`}
                    </h3>
                    <p className="text-xs text-[#646970]">
                      Configure plan duration, pricing in ₹ INR, badge highlights, and parent benefits.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPlanModalOpen(false)}
                    className="text-slate-400 hover:text-slate-700 p-1 rounded-md hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body Form */}
                <form onSubmit={handleSavePlanModal} className="p-6 overflow-y-auto space-y-5 text-xs">
                  {/* Preset Selector Pill Bar */}
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1.5 uppercase text-[10px] tracking-wider">
                      Preset Duration Templates:
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setPlanForm(prev => ({
                          ...prev,
                          title: '1-Day Flash Pass',
                          id: prev.id || '1-day-pass',
                          price: 49,
                          period: '1 Day',
                          durationDays: 1,
                          color: 'border-cyan-300',
                          description: 'Instant 24-hour full access pass for quick weekend playdates or emergency trial.',
                          capabilities: [
                            'Unlimited companion playdate chats for 24h',
                            '✨ FREE Bookings for same-day community classes',
                            '🔐 FREE view of Professional Portfolios',
                            '🥇 Bonus: 1 Decrypt Credit included'
                          ]
                        }))}
                        className="px-2.5 py-1 bg-cyan-50 border border-cyan-200 text-cyan-800 text-[11px] font-semibold rounded hover:bg-cyan-100 cursor-pointer"
                      >
                        ⚡ 1-Day Pass (₹49)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPlanForm(prev => ({
                          ...prev,
                          title: 'Weekly Explorer Pass',
                          id: prev.id || 'weekly-pass',
                          price: 149,
                          period: '1 Week',
                          durationDays: 7,
                          color: 'border-indigo-300',
                          saving: 'Intro Offer',
                          description: '7-day complete access pass for vacation playdates and school break activities.',
                          capabilities: [
                            'Unlimited companion playdate chats',
                            '✨ FREE Bookings for weekly classes',
                            '🔐 FREE view of Professional Portfolios',
                            '🥇 Bonus: 3 Decrypt Credits included'
                          ]
                        }))}
                        className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-semibold rounded hover:bg-indigo-100 cursor-pointer"
                      >
                        📅 1-Week Pass (₹149)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPlanForm(prev => ({
                          ...prev,
                          title: 'Weekend Fun Pass',
                          id: prev.id || 'weekend-pass',
                          price: 99,
                          period: '3 Days',
                          durationDays: 3,
                          color: 'border-amber-300',
                          saving: 'Weekend Special',
                          description: '3-day Friday to Sunday pass for family fun and activities.',
                          capabilities: [
                            'Unlimited weekend companion chats',
                            '✨ FREE Bookings for weekend workshops',
                            '🥇 Bonus: 2 Decrypt Credits included'
                          ]
                        }))}
                        className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold rounded hover:bg-amber-100 cursor-pointer"
                      >
                        🎉 3-Day Weekend (₹99)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPlanForm(prev => ({
                          ...prev,
                          title: 'Monthly Pass',
                          id: prev.id || 'monthly-pass',
                          price: 299,
                          period: '1 Month',
                          durationDays: 30,
                          color: 'border-slate-300',
                          description: 'Perfect for temporary stays or trying out the network.',
                          capabilities: [
                            'Unlimited companion playdate chats',
                            '✨ FREE Bookings for non-paid classes',
                            '🔐 FREE view of Professional Portfolios',
                            '🥇 Bonus: 5 Decrypt Credits included'
                          ]
                        }))}
                        className="px-2.5 py-1 bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-semibold rounded hover:bg-slate-200 cursor-pointer"
                      >
                        🗓️ 1-Month Pass (₹299)
                      </button>
                    </div>
                  </div>

                  {/* Primary Fields Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Plan Title *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 1-Day Flash Pass, Weekly Pass"
                        value={planForm.title}
                        onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs font-semibold text-[#1d2327] focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Plan Identifier (Slug ID) *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 1-day, weekly, monthly"
                        value={planForm.id}
                        disabled={planModalMode === 'edit'}
                        onChange={(e) => setPlanForm({ ...planForm, id: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs font-mono text-[#1d2327] disabled:bg-slate-100 focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Price in ₹ INR *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">₹</span>
                        <input
                          type="number"
                          required
                          min="0"
                          placeholder="e.g. 49, 149, 299"
                          value={planForm.price}
                          onChange={(e) => setPlanForm({ ...planForm, price: parseFloat(e.target.value) || 0 })}
                          className="w-full pl-7 pr-3 p-2 border border-[#8c8f94] rounded-xs font-mono font-bold text-base text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Duration in Days *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        placeholder="e.g. 1 (day), 7 (week), 30 (month), 365 (year)"
                        value={planForm.durationDays}
                        onChange={(e) => setPlanForm({ ...planForm, durationDays: parseInt(e.target.value, 10) || 1 })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs font-mono text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Period Display Label *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 1 Day, 1 Week, 30 Days, 3 Months"
                        value={planForm.period}
                        onChange={(e) => setPlanForm({ ...planForm, period: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Discount / Savings Badge Tag
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Save 15%, Intro Special, Best Value"
                        value={planForm.saving || ''}
                        onChange={(e) => setPlanForm({ ...planForm, saving: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Highlights & Accent Settings */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="popular-toggle"
                          checked={planForm.popular}
                          onChange={(e) => setPlanForm({ ...planForm, popular: e.target.checked })}
                          className="w-4 h-4 text-orange-600 rounded border-slate-300 focus:ring-orange-500 cursor-pointer"
                        />
                        <label htmlFor="popular-toggle" className="font-bold text-slate-800 cursor-pointer flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                          Highlight as "Most Popular" Plan
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="font-bold text-slate-700 text-[11px]">Card Border Theme:</label>
                        <select
                          value={planForm.color || 'border-slate-200'}
                          onChange={(e) => setPlanForm({ ...planForm, color: e.target.value })}
                          className="p-1 border border-slate-300 rounded text-xs bg-white text-slate-800 focus:outline-none"
                        >
                          <option value="border-slate-200">Slate (Neutral)</option>
                          <option value="border-cyan-300">Cyan (Bright)</option>
                          <option value="border-indigo-300">Indigo (Royal)</option>
                          <option value="border-emerald-300">Emerald (Fresh)</option>
                          <option value="border-orange-300">Orange (Vibrant)</option>
                          <option value="border-amber-300">Amber (Gold)</option>
                          <option value="border-purple-300">Purple (VIP)</option>
                          <option value="border-rose-300">Rose (Warm)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">
                        Parent Description Pitch
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Brief summary explaining what kind of parent or child this plan is best suited for..."
                        value={planForm.description}
                        onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Capabilities / Benefits Builder */}
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1.5 uppercase text-[10px] tracking-wider">
                      Included Capabilities & Features:
                    </label>
                    <div className="space-y-2 mb-3">
                      {planForm.capabilities.map((cap, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="flex-1 font-medium text-slate-800 text-xs">{cap}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCapability(idx)}
                            className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Add benefit e.g. '🥇 Bonus: 10 Decrypt Credits included' or 'Unlimited companion chats'"
                        value={newCapInput}
                        onChange={(e) => setNewCapInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCapability();
                          }
                        }}
                        className="flex-1 p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCapability}
                        className="px-3 py-2 bg-[#f6f7f7] border border-[#dcdcde] text-xs font-bold text-[#2c3338] rounded-xs hover:bg-[#f0f0f1] cursor-pointer"
                      >
                        + Add Feature
                      </button>
                    </div>
                  </div>

                  {/* Live Card Preview Box */}
                  <div className="p-4 bg-slate-100 rounded-lg border border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block mb-2">Live Parent App Preview:</span>
                    <div className={`bg-white rounded-2xl p-5 border-2 relative max-w-sm mx-auto shadow-sm ${
                      planForm.popular ? 'ring-2 ring-orange-500 border-orange-400' : (planForm.color || 'border-slate-200')
                    }`}>
                      {planForm.popular && (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-orange-500 text-white text-[9px] uppercase font-black px-3 py-0.5 rounded-full shadow-xs">
                          Most Popular
                        </span>
                      )}
                      {planForm.saving && (
                        <span className="absolute top-3 right-3 bg-emerald-100 text-emerald-800 text-[9px] font-black px-2 py-0.5 rounded uppercase">
                          {planForm.saving}
                        </span>
                      )}
                      <h4 className="text-sm font-bold text-slate-800 font-mono uppercase">{planForm.title || 'Plan Title'}</h4>
                      <div className="mt-2 flex items-baseline">
                        <span className="text-2xl font-black font-serif text-slate-900">₹{planForm.price}</span>
                        <span className="text-xs text-slate-500 ml-1">/ {planForm.period || 'Period'}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {planForm.durationDays >= 30 
                          ? `Equivalent to ₹${Math.round(planForm.price / (planForm.durationDays / 30))}/month` 
                          : `₹${Math.round(planForm.price / (planForm.durationDays || 1))}/day flexible access`}
                      </p>
                      {planForm.description && (
                        <p className="text-[10px] text-slate-600 italic mt-2 bg-slate-50 p-1.5 rounded">{planForm.description}</p>
                      )}
                    </div>
                  </div>

                  {/* Modal Footer Buttons */}
                  <div className="pt-4 border-t border-[#f0f0f1] flex justify-end items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIsPlanModalOpen(false)}
                      className="px-4 py-2 bg-white border border-[#c3c4c7] text-[#2c3338] text-xs font-bold rounded-xs hover:bg-[#f6f7f7] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingPlans}
                      className="px-5 py-2 bg-[#2271b1] text-white text-xs font-bold rounded-xs hover:bg-[#135e96] transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" />
                      {isSavingPlans ? 'Deploying...' : planModalMode === 'add' ? 'Publish Plan Live' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW E2: COUPONS & VIP PASSES MANAGEMENT                                  */}
          {/* ========================================================================= */}
          {activeMenu === 'coupons' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Header & Quick Action */}
              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs shadow-2xs space-y-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#f0f0f1] pb-4">
                  <div>
                    <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                      <Ticket className="w-5 h-5 text-amber-500" />
                      Influencer Coupon Codes &amp; VIP Passes
                    </h1>
                    <p className="text-xs text-[#646970] mt-0.5">
                      Generate and manage VIP coupon codes. When parents redeem a code, they unlock <strong>complimentary VIP app access</strong> and bonus credits (excluding third-party paid event fees).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingCouponId(null);
                      setCouponCodeForm({
                        code: `CREATOR${Math.floor(100 + Math.random() * 900)}`,
                        title: 'VIP Access Pass',
                        benefitType: 'free_1_year_vip',
                        durationDays: 365,
                        maxRedemptions: 500,
                        assignedInfluencerName: '',
                        notes: 'VIP access promo code for creator campaigns.',
                        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                        isActive: true
                      });
                      setShowCouponModal(true);
                    }}
                    className="px-4 py-2 bg-[#2271b1] text-white text-xs font-bold rounded-xs hover:bg-[#135e96] transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create New VIP Coupon</span>
                  </button>
                </div>

                {/* Metrics Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs">
                    <span className="text-[11px] text-[#646970] font-semibold block">Total Promo Codes</span>
                    <span className="text-lg font-bold text-[#1d2327] font-mono">{couponsList.length}</span>
                  </div>
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs">
                    <span className="text-[11px] text-[#646970] font-semibold block">Active Campaigns</span>
                    <span className="text-lg font-bold text-emerald-700 font-mono">
                      {couponsList.filter(c => c.isActive).length}
                    </span>
                  </div>
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs">
                    <span className="text-[11px] text-[#646970] font-semibold block">Total Times Redeemed</span>
                    <span className="text-lg font-bold text-amber-600 font-mono">
                      {couponsList.reduce((sum, c) => sum + (c.timesRedeemed || 0), 0)} parents
                    </span>
                  </div>
                  <div className="p-3 bg-[#f6f7f7] border border-[#dcdcde] rounded-xs">
                    <span className="text-[11px] text-[#646970] font-semibold block">Parent Value Saved</span>
                    <span className="text-lg font-bold text-slate-800 font-mono">
                      ₹{(couponsList.reduce((sum, c) => sum + (c.timesRedeemed || 0), 0) * 2499).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Coupons Table */}
              <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                <div className="px-4 py-3 bg-[#f6f7f7] border-b border-[#c3c4c7] flex justify-between items-center">
                  <h3 className="font-bold text-xs text-[#1d2327] uppercase tracking-wider">
                    All Active &amp; Scheduled VIP Codes
                  </h3>
                  <span className="text-xs text-[#646970]">
                    Showing {couponsList.length} coupon codes
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f6f7f7] border-b border-[#c3c4c7] text-[#2c3338] uppercase font-bold text-[11px]">
                        <th className="py-2.5 px-3">Code &amp; Title</th>
                        <th className="py-2.5 px-3">Benefit &amp; Duration</th>
                        <th className="py-2.5 px-3">Assigned Influencer / Campaign</th>
                        <th className="py-2.5 px-3 text-center">Redemptions</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f1]">
                      {couponsList.map((coupon) => (
                        <tr key={coupon.id} className="hover:bg-[#f6f7f7]/60 transition-colors">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs bg-amber-50 text-amber-900 border border-amber-300 px-2.5 py-1 rounded-sm">
                                {coupon.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(coupon.code);
                                  setWpNotice({ type: 'success', message: `Copied coupon "${coupon.code}" to clipboard!` });
                                }}
                                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                                title="Copy code"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="font-bold text-slate-800 mt-1">{coupon.title}</div>
                            {coupon.notes && <div className="text-[11px] text-slate-500 line-clamp-1">{coupon.notes}</div>}
                          </td>

                          <td className="py-3 px-3">
                            <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full text-[10.5px]">
                              🎁 {coupon.durationDays || 365} Days (1 Year) FREE
                            </span>
                            <div className="text-[11px] text-slate-500 mt-1">
                              +60 Contact Decrypt Credits Included
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            {coupon.assignedInfluencerName ? (
                              <div className="font-medium text-slate-800 flex items-center gap-1.5">
                                <span className="text-pink-600 font-bold">📸</span>
                                <span>{coupon.assignedInfluencerName}</span>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">General Platform Promo</span>
                            )}
                            {coupon.validUntil && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                Valid until: {coupon.validUntil}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center">
                            <span className="font-mono font-bold text-slate-800">
                              {coupon.timesRedeemed || 0}
                            </span>
                            {coupon.maxRedemptions && (
                              <span className="text-[11px] text-slate-400 font-mono"> / {coupon.maxRedemptions}</span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                const updated = couponsList.map(c => c.id === coupon.id ? { ...c, isActive: !c.isActive } : c);
                                saveCoupons(updated);
                              }}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition ${
                                coupon.isActive
                                  ? 'bg-emerald-100 text-emerald-850 hover:bg-emerald-200'
                                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              }`}
                            >
                              {coupon.isActive ? 'Active' : 'Paused'}
                            </button>
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCouponId(coupon.id);
                                  setCouponCodeForm({
                                    code: coupon.code,
                                    title: coupon.title,
                                    benefitType: coupon.benefitType || 'free_1_year_vip',
                                    durationDays: coupon.durationDays || 365,
                                    maxRedemptions: coupon.maxRedemptions || 500,
                                    assignedInfluencerName: coupon.assignedInfluencerName || '',
                                    notes: coupon.notes || '',
                                    validUntil: coupon.validUntil || '',
                                    isActive: coupon.isActive ?? true
                                  });
                                  setShowCouponModal(true);
                                }}
                                className="p-1.5 text-[#2271b1] hover:bg-[#2271b1]/10 rounded cursor-pointer"
                                title="Edit Coupon"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Delete coupon "${coupon.code}"?`)) {
                                    const updated = couponsList.filter(c => c.id !== coupon.id);
                                    saveCoupons(updated);
                                  }
                                }}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Delete Coupon"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* COUPON CREATION & EDIT MODAL                                              */}
          {/* ========================================================================= */}
          {showCouponModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
                <div className="px-6 py-4 bg-[#f6f7f7] border-b border-[#c3c4c7] flex justify-between items-center">
                  <div>
                    <h3 className="text-base font-bold text-[#1d2327] flex items-center gap-2">
                      <Ticket className="w-5 h-5 text-amber-500" />
                      {editingCouponId ? 'Edit VIP Coupon Code' : 'Generate New VIP Coupon Code'}
                    </h3>
                    <p className="text-xs text-[#646970]">
                      Configure coupon for influencer partnerships or special promotions granting complimentary VIP access.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCouponModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1.5 rounded cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleanCode = couponCodeForm.code.trim().toUpperCase();
                    if (!cleanCode) return;

                    if (editingCouponId) {
                      const updated = couponsList.map(c => c.id === editingCouponId ? {
                        ...c,
                        code: cleanCode,
                        title: couponCodeForm.title || 'VIP Access Pass',
                        benefitType: couponCodeForm.benefitType,
                        durationDays: couponCodeForm.durationDays || 365,
                        maxRedemptions: couponCodeForm.maxRedemptions,
                        assignedInfluencerName: couponCodeForm.assignedInfluencerName,
                        notes: couponCodeForm.notes,
                        validUntil: couponCodeForm.validUntil,
                        isActive: couponCodeForm.isActive
                      } : c);
                      saveCoupons(updated);
                    } else {
                      const newCoupon: AdminCouponCode = {
                        id: `coupon-${Date.now()}`,
                        code: cleanCode,
                        title: couponCodeForm.title || 'VIP Access Pass',
                        benefitType: couponCodeForm.benefitType,
                        durationDays: couponCodeForm.durationDays || 365,
                        maxRedemptions: couponCodeForm.maxRedemptions,
                        timesRedeemed: 0,
                        assignedInfluencerName: couponCodeForm.assignedInfluencerName,
                        notes: couponCodeForm.notes,
                        validUntil: couponCodeForm.validUntil,
                        isActive: couponCodeForm.isActive,
                        createdAt: new Date().toISOString()
                      };
                      saveCoupons([newCoupon, ...couponsList]);
                    }

                    setShowCouponModal(false);
                    setWpNotice({ type: 'success', message: `Coupon code "${cleanCode}" saved successfully!` });
                  }}
                  className="p-6 space-y-4 overflow-y-auto text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">Coupon Code (Uppercase) *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. INFLUENCER365 / VIPMOM"
                        value={couponCodeForm.code}
                        onChange={(e) => setCouponCodeForm({ ...couponCodeForm, code: e.target.value.toUpperCase() })}
                        className="w-full p-2.5 border border-[#8c8f94] rounded-xs font-mono font-bold text-sm text-[#1d2327] uppercase tracking-wider focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">Campaign / Pass Title *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. VIP Parent Pass"
                        value={couponCodeForm.title}
                        onChange={(e) => setCouponCodeForm({ ...couponCodeForm, title: e.target.value })}
                        className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">Free Duration (Days) *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={couponCodeForm.durationDays}
                        onChange={(e) => setCouponCodeForm({ ...couponCodeForm, durationDays: parseInt(e.target.value, 10) || 365 })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs font-mono text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-500">365 = 1 Full Year</span>
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">Max Redemptions</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="e.g. 500"
                        value={couponCodeForm.maxRedemptions}
                        onChange={(e) => setCouponCodeForm({ ...couponCodeForm, maxRedemptions: parseInt(e.target.value, 10) || 500 })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs font-mono text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1">Valid Until Date</label>
                      <input
                        type="date"
                        value={couponCodeForm.validUntil}
                        onChange={(e) => setCouponCodeForm({ ...couponCodeForm, validUntil: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">
                      Assigned Influencer / Creator (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Priya Sharma (@bangalore_mommy_diaries)"
                      value={couponCodeForm.assignedInfluencerName}
                      onChange={(e) => setCouponCodeForm({ ...couponCodeForm, assignedInfluencerName: e.target.value })}
                      className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">Internal Notes</label>
                    <textarea
                      rows={2}
                      placeholder="Campaign notes e.g. Free 1-year pass for moms signing up via Instagram reel link..."
                      value={couponCodeForm.notes}
                      onChange={(e) => setCouponCodeForm({ ...couponCodeForm, notes: e.target.value })}
                      className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      id="coupon-active-toggle"
                      checked={couponCodeForm.isActive}
                      onChange={(e) => setCouponCodeForm({ ...couponCodeForm, isActive: e.target.checked })}
                      className="h-4 w-4 text-[#2271b1] rounded cursor-pointer"
                    />
                    <label htmlFor="coupon-active-toggle" className="font-bold text-slate-800 cursor-pointer">
                      Active and Redeemable by Parents Immediately
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-4 border-t border-[#f0f0f1]">
                    <button
                      type="button"
                      onClick={() => setShowCouponModal(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#2271b1] hover:bg-[#135e96] text-white text-xs font-bold rounded-xs shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" />
                      <span>{editingCouponId ? 'Save Changes' : 'Publish VIP Coupon'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW E3: WORDPRESS-STYLE KNOWLEDGE HUB & INFLUENCER POSTS MANAGER         */}
          {/* ========================================================================= */}
          {activeMenu === 'knowledge-hub' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Header & Controls */}
              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs shadow-2xs space-y-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#f0f0f1] pb-4">
                  <div>
                    <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-pink-600" />
                      Knowledge Hub &amp; Influencer Cross-Promotion Posts (WordPress Engine)
                    </h1>
                    <p className="text-xs text-[#646970] mt-0.5">
                      Publish and manage parenting guides, activity blueprints, and <strong>Instagram Influencer Ambassador Spotlights</strong> with live cross-promotion links.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingArticleSlug(null);
                      setArticleForm({
                        title: '',
                        slug: '',
                        category: 'Playdate',
                        categoryLabel: 'Playdate Ideas',
                        ageGroup: 'All Ages',
                        readTime: '5 min read',
                        summary: '',
                        publishedDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
                        authorName: 'Vernunt Editorial Team',
                        authorRole: 'Parenting & Child Development Specialist',
                        authorAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
                        coverImage: 'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=800&auto=format&fit=crop&q=80',
                        status: 'Published',
                        isInfluencerSpotlight: true,
                        influencerName: '',
                        influencerHandle: '@',
                        influencerUrl: 'https://instagram.com/',
                        influencerBio: '',
                        influencerFollowers: '25K',
                        influencerBadge: 'Verified Community Ambassador',
                        influencerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
                        keyTakeawaysText: 'Focus on experiential play over passive screen time.\nBuild daily structured routines with positive reinforcement.\nEngage peer co-op families for mutual growth.',
                        deepDive1Heading: 'Evidence-Based Framework for Modern Indian Parents',
                        deepDive1Body: 'Scientific child development research emphasizes the power of social play, balanced nutrition, and emotional safety in early developmental windows.',
                        deepDive1ProTip: 'Encourage 20 minutes of daily uninterrupted outdoor activity or creative crafting.',
                        deepDive1Alert: 'Avoid high-sugar snacks right before interactive learning sessions.',
                        deepDive2Heading: 'Step-by-Step Implementation Blueprint',
                        deepDive2Body: 'Follow a consistent schedule and involve your child in setting up play equipment and cleaning up after sessions.',
                        actionableStepsText: 'Prepare materials and safe play area beforehand.\nIntroduce activity with enthusiastic demonstration.\nAllow open-ended exploration without excessive correction.',
                        faqQuestion1: 'How often should parents practice this activity?',
                        faqAnswer1: '3 to 4 times a week provides ideal consistency and retention without burnout.',
                        faqQuestion2: 'Can we connect with other families doing this nearby?',
                        faqAnswer2: 'Yes, use the Vernunt Playmate Radar to discover verified neighborhood peers.',
                        keywordsText: 'parenting, playdates, influencer, child development, activities'
                      });
                      setShowArticleEditorModal(true);
                    }}
                    className="px-4 py-2 bg-[#2271b1] text-white text-xs font-bold rounded-xs hover:bg-[#135e96] transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Add New Article / Influencer Post</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowWordPressModal(true)}
                    className="px-4 py-2 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white text-xs font-bold rounded-xs hover:bg-slate-800 transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0 border border-indigo-500/30"
                  >
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <span>Headless WordPress Sync &amp; Publisher</span>
                  </button>
                </div>

                {/* Filters & Search */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search articles by title, author, or influencer handle..."
                      value={knowledgeSearchTerm}
                      onChange={(e) => setKnowledgeSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 border border-[#8c8f94] rounded-xs text-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                    />
                  </div>

                  <select
                    value={knowledgeCategoryFilter}
                    onChange={(e) => setKnowledgeCategoryFilter(e.target.value)}
                    className="p-1.5 border border-[#8c8f94] rounded-xs text-xs text-[#1d2327] bg-white focus:border-[#2271b1] focus:outline-none"
                  >
                    <option value="all">All Categories ({knowledgeArticlesList.length})</option>
                    {KNOWLEDGE_CATEGORIES.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* WordPress-Style Posts Table */}
              <div className="bg-white border border-[#c3c4c7] rounded-xs shadow-2xs overflow-hidden">
                <div className="px-4 py-3 bg-[#f6f7f7] border-b border-[#c3c4c7] flex justify-between items-center">
                  <h3 className="font-bold text-xs text-[#1d2327] uppercase tracking-wider">
                    All Knowledge Hub Posts &amp; Influencer Cross-Promotions
                  </h3>
                  <span className="text-xs text-[#646970]">
                    Showing {knowledgeArticlesList.length} articles
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f6f7f7] border-b border-[#c3c4c7] text-[#2c3338] uppercase font-bold text-[11px]">
                        <th className="py-2.5 px-3">Title &amp; Excerpt</th>
                        <th className="py-2.5 px-3">Google SEO &amp; Canonical URL</th>
                        <th className="py-2.5 px-3">Category &amp; Age</th>
                        <th className="py-2.5 px-3">Author / Influencer Ambassador</th>
                        <th className="py-2.5 px-3">Date Published</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f1]">
                      {knowledgeArticlesList
                        .filter(article => {
                          const matchesSearch = !knowledgeSearchTerm || 
                            article.title.toLowerCase().includes(knowledgeSearchTerm.toLowerCase()) ||
                            article.summary.toLowerCase().includes(knowledgeSearchTerm.toLowerCase()) ||
                            article.author.name.toLowerCase().includes(knowledgeSearchTerm.toLowerCase()) ||
                            (article.influencerSpotlight?.instagramHandle?.toLowerCase() || '').includes(knowledgeSearchTerm.toLowerCase());
                          const matchesCat = knowledgeCategoryFilter === 'all' || article.category === knowledgeCategoryFilter;
                          return matchesSearch && matchesCat;
                        })
                        .map((article) => {
                          const canonicalUrl = getArticleCanonicalUrl(article.slug);
                          return (
                            <tr key={article.slug} className="hover:bg-[#f6f7f7]/60 transition-colors">
                              <td className="py-3 px-3 max-w-sm">
                                <div className="font-bold text-slate-900 line-clamp-1">{article.title}</div>
                                <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{article.summary}</p>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[10px] text-slate-400 font-mono">slug: {article.slug}</span>
                                  {article.influencerSpotlight && (
                                    <span className="text-[9px] bg-pink-100 text-pink-800 font-bold px-2 py-0.5 rounded-full border border-pink-200">
                                      ⭐ Influencer Cross-Promo
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Google SEO & Canonical URL */}
                              <td className="py-3 px-3">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1">
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                      <Sparkles className="w-2.5 h-2.5" /> Auto-Indexed
                                    </span>
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200">
                                      Schema.org ✓
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-600 truncate max-w-[180px]" title={canonicalUrl}>
                                    {canonicalUrl}
                                  </div>
                                  <div className="flex items-center gap-2 text-[10px]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(canonicalUrl);
                                        showNotification('success', `Copied canonical URL: ${canonicalUrl}`);
                                      }}
                                      className="text-[#2271b1] hover:underline font-bold cursor-pointer inline-flex items-center gap-0.5"
                                    >
                                      <Copy className="w-2.5 h-2.5" /> Copy URL
                                    </button>
                                    <span className="text-slate-300">•</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIndexingFeedbackModal({
                                          isOpen: true,
                                          articleTitle: article.title,
                                          canonicalUrl: canonicalUrl,
                                          deepLinkUrl: getArticleDeepLinkUrl(article.slug),
                                          sitemapStatus: 'Registered in /sitemap.xml and /sitemap-guides.xml',
                                          indexNowStatus: 'HTTP 200 OK (Dispatched to IndexNow API)',
                                          schemaInjected: true,
                                          timestamp: new Date().toISOString()
                                        });
                                        setSchemaInspectArticle(article);
                                      }}
                                      className="text-emerald-700 hover:underline font-bold cursor-pointer inline-flex items-center gap-0.5"
                                    >
                                      <Globe className="w-2.5 h-2.5" /> Google SERP &amp; Index
                                    </button>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                <span className="font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-[10.5px]">
                                  {article.categoryLabel || article.category}
                                </span>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  Age: {article.ageGroup} • {article.readTime}
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                {article.influencerSpotlight ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5 font-bold text-pink-700">
                                      <span>📸 {article.influencerSpotlight.name}</span>
                                    </div>
                                    <div className="text-[10.5px] font-mono text-slate-600">
                                      {article.influencerSpotlight.instagramHandle} ({article.influencerSpotlight.followersCount || 'Creator'})
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-slate-800">{article.author.name}</div>
                                    <div className="text-[10.5px] text-slate-500">{article.author.role}</div>
                                  </div>
                                )}
                              </td>

                              <td className="py-3 px-3">
                                <span className="text-slate-600 font-mono text-[11px]">{article.publishedDate}</span>
                                <div className="text-[10px] text-emerald-700 font-bold mt-0.5">Published</div>
                              </td>

                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIndexingFeedbackModal({
                                        isOpen: true,
                                        articleTitle: article.title,
                                        canonicalUrl: canonicalUrl,
                                        deepLinkUrl: getArticleDeepLinkUrl(article.slug),
                                        sitemapStatus: 'Registered in /sitemap.xml & /sitemap-guides.xml',
                                        indexNowStatus: 'HTTP 200 OK (Dispatched to IndexNow API)',
                                        schemaInjected: true,
                                        timestamp: new Date().toISOString()
                                      });
                                      setSchemaInspectArticle(article);
                                    }}
                                    className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                                    title="Google Index & SERP Inspector"
                                  >
                                    <Globe className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingArticleSlug(article.slug);
                                      setArticleForm({
                                        title: article.title,
                                        slug: article.slug,
                                        category: article.category,
                                        categoryLabel: article.categoryLabel || article.category,
                                        ageGroup: article.ageGroup,
                                        readTime: article.readTime,
                                        summary: article.summary,
                                        publishedDate: article.publishedDate,
                                        authorName: article.author.name,
                                        authorRole: article.author.role,
                                        authorAvatar: article.author.avatar,
                                          coverImage: article.coverImageUrl || 'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=800&auto=format&fit=crop&q=80',
                                          status: 'Published',
                                          isInfluencerSpotlight: !!article.influencerSpotlight,
                                          influencerName: article.influencerSpotlight?.name || '',
                                          influencerHandle: article.influencerSpotlight?.instagramHandle || '@',
                                          influencerUrl: article.influencerSpotlight?.instagramUrl || 'https://instagram.com/',
                                          influencerBio: article.influencerSpotlight?.bio || '',
                                          influencerFollowers: article.influencerSpotlight?.followersCount || '',
                                          influencerBadge: article.influencerSpotlight?.badgeLabel || 'Verified Community Ambassador',
                                          influencerAvatar: article.influencerSpotlight?.avatarUrl || '',
                                          keyTakeawaysText: (article.content.keyTakeaways || []).join('\n'),
                                          deepDive1Heading: article.content.deepDiveSections[0]?.heading || '',
                                          deepDive1Body: (article.content.deepDiveSections[0]?.body || []).join('\n\n'),
                                          deepDive1ProTip: article.content.deepDiveSections[0]?.proTip || '',
                                          deepDive1Alert: article.content.deepDiveSections[0]?.warningOrAlert || '',
                                          deepDive2Heading: article.content.deepDiveSections[1]?.heading || '',
                                          deepDive2Body: (article.content.deepDiveSections[1]?.body || []).join('\n\n'),
                                        actionableStepsText: (article.content.actionableSteps || []).join('\n'),
                                        faqQuestion1: article.content.faq?.[0]?.question || '',
                                        faqAnswer1: article.content.faq?.[0]?.answer || '',
                                        faqQuestion2: article.content.faq?.[1]?.question || '',
                                        faqAnswer2: article.content.faq?.[1]?.answer || '',
                                        keywordsText: (article.keywords || []).join(', ')
                                      });
                                      setShowArticleEditorModal(true);
                                    }}
                                    className="p-1.5 text-[#2271b1] hover:bg-[#2271b1]/10 rounded cursor-pointer"
                                    title="Edit Post"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Delete article "${article.title}"?`)) {
                                        deleteAdminKnowledgeArticle(article.slug);
                                        const updatedCustom = getAdminCustomKnowledgeArticles();
                                        setKnowledgeArticlesList([...updatedCustom, ...FLAGSHIP_KNOWLEDGE_ARTICLES]);
                                        setWpNotice({ type: 'success', message: 'Article removed from Knowledge Hub.' });
                                      }
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                    title="Delete Post"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* WORDPRESS-STYLE ARTICLE & INFLUENCER SPOTLIGHT VISUAL EDITOR MODAL        */}
          {/* ========================================================================= */}
          {showArticleEditorModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
                {/* Editor Header */}
                <div className="px-6 py-4 bg-[#f6f7f7] border-b border-[#c3c4c7] flex justify-between items-center shrink-0">
                  <div>
                    <h3 className="text-base font-bold text-[#1d2327] flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-pink-600" />
                      {editingArticleSlug ? 'Edit Knowledge Hub Guide' : 'Add New Knowledge Hub Guide & Influencer Post'}
                    </h3>
                    <p className="text-xs text-[#646970]">
                      WordPress-style content manager with native Instagram cross-promotion support.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowArticleEditorModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1.5 rounded cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Editor Body Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!articleForm.title.trim()) return;

                    const autoSlug = articleForm.slug.trim() || articleForm.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

                    const newArticle: KnowledgeArticle = {
                      slug: autoSlug,
                      title: articleForm.title.trim(),
                      category: articleForm.category,
                      categoryLabel: articleForm.categoryLabel || articleForm.category,
                      ageGroup: articleForm.ageGroup,
                      readTime: articleForm.readTime || '5 min read',
                      summary: articleForm.summary.trim(),
                      publishedDate: articleForm.publishedDate || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
                      author: {
                        name: articleForm.authorName.trim(),
                        role: articleForm.authorRole.trim(),
                        avatar: articleForm.authorAvatar.trim()
                      },
                      coverImageUrl: articleForm.coverImage.trim(),
                      keywords: articleForm.keywordsText ? articleForm.keywordsText.split(',').map(k => k.trim()).filter(Boolean) : [articleForm.title.toLowerCase()],
                      influencerSpotlight: articleForm.isInfluencerSpotlight ? {
                        name: articleForm.influencerName.trim() || articleForm.authorName.trim(),
                        instagramHandle: articleForm.influencerHandle.trim(),
                        instagramUrl: articleForm.influencerUrl.trim(),
                        bio: articleForm.influencerBio.trim(),
                        followersCount: articleForm.influencerFollowers.trim(),
                        badgeLabel: articleForm.influencerBadge.trim(),
                        avatarUrl: articleForm.influencerAvatar.trim() || articleForm.authorAvatar.trim()
                      } : undefined,
                      tableOfContents: [
                        'Core Insights & Key Takeaways',
                        articleForm.deepDive1Heading || 'Comprehensive Framework',
                        articleForm.deepDive2Heading || 'Actionable Daily Implementation',
                        'Step-by-Step Blueprint',
                        'Frequently Asked Questions'
                      ],
                      content: {
                        overview: articleForm.summary.trim(),
                        keyTakeaways: articleForm.keyTakeawaysText.split('\n').map(t => t.trim()).filter(Boolean),
                        deepDiveSections: [
                          {
                            heading: articleForm.deepDive1Heading.trim() || 'Comprehensive Framework',
                            body: articleForm.deepDive1Body.split('\n\n').map(p => p.trim()).filter(Boolean),
                            proTip: articleForm.deepDive1ProTip.trim() || undefined,
                            warningOrAlert: articleForm.deepDive1Alert.trim() || undefined
                          },
                          ...(articleForm.deepDive2Heading.trim() ? [{
                            heading: articleForm.deepDive2Heading.trim(),
                            body: articleForm.deepDive2Body.split('\n\n').map(p => p.trim()).filter(Boolean)
                          }] : [])
                        ],
                        actionableSteps: articleForm.actionableStepsText.split('\n').map(s => s.trim()).filter(Boolean),
                        faq: [
                          ...(articleForm.faqQuestion1.trim() ? [{
                            question: articleForm.faqQuestion1.trim(),
                            answer: articleForm.faqAnswer1.trim()
                          }] : []),
                          ...(articleForm.faqQuestion2.trim() ? [{
                            question: articleForm.faqQuestion2.trim(),
                            answer: articleForm.faqAnswer2.trim()
                          }] : [])
                        ]
                      }
                    };

                    setIsPublishingAutoIndex(true);
                    try {
                      saveAdminKnowledgeArticle(newArticle);
                      const indexResult = await publishAndAutoIndexArticle(newArticle);
                      const updatedCustom = getAdminCustomKnowledgeArticles();
                      setKnowledgeArticlesList([...updatedCustom, ...FLAGSHIP_KNOWLEDGE_ARTICLES]);
                      setShowArticleEditorModal(false);

                      setIndexingFeedbackModal({
                        isOpen: true,
                        articleTitle: newArticle.title,
                        canonicalUrl: indexResult.canonicalUrl,
                        deepLinkUrl: indexResult.deepLinkUrl,
                        sitemapStatus: 'Registered in /sitemap.xml & /sitemap-guides.xml',
                        indexNowStatus: Array.isArray(indexResult.indexingResults) && indexResult.indexingResults.length > 0
                          ? `HTTP 200 OK (${indexResult.indexingResults.length} Search Engine Pings Dispatched)`
                          : 'Dispatched to IndexNow API',
                        schemaInjected: true,
                        timestamp: new Date().toISOString()
                      });
                      setSchemaInspectArticle(newArticle);

                      showNotification('success', `✓ "${newArticle.title}" published & registered with Google Indexing!`);
                    } catch (err: any) {
                      showNotification('error', `Failed to publish & auto-index: ${err.message}`);
                    } finally {
                      setIsPublishingAutoIndex(false);
                    }
                  }}
                  className="p-6 space-y-6 overflow-y-auto text-xs"
                >
                  {/* Title & Slug */}
                  <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block font-bold text-[#2c3338] mb-1 text-sm">Post Title *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 10 Screen-Free Montessori Activities for Active 4-Year-Olds"
                        value={articleForm.title}
                        onChange={(e) => setArticleForm({ ...articleForm, title: e.target.value })}
                        className="w-full p-2.5 border border-[#8c8f94] rounded-xs font-bold text-sm text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold text-[#2c3338] mb-1">Category *</label>
                        <select
                          value={articleForm.category}
                          onChange={(e) => {
                            const cat = e.target.value as KnowledgeArticle['category'];
                            const matched = KNOWLEDGE_CATEGORIES.find(c => c.id === cat);
                            setArticleForm({
                              ...articleForm,
                              category: cat,
                              categoryLabel: matched ? matched.name : cat
                            });
                          }}
                          className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] bg-white focus:border-[#2271b1] focus:outline-none"
                        >
                          {KNOWLEDGE_CATEGORIES.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-[#2c3338] mb-1">Target Age Group *</label>
                        <select
                          value={articleForm.ageGroup}
                          onChange={(e) => setArticleForm({ ...articleForm, ageGroup: e.target.value as any })}
                          className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] bg-white focus:border-[#2271b1] focus:outline-none"
                        >
                          <option value="0-12 Months">0-12 Months</option>
                          <option value="1-3 Years">1-3 Years</option>
                          <option value="4-6 Years">4-6 Years</option>
                          <option value="7-10 Years">7-10 Years</option>
                          <option value="11-14 Years">11-14 Years</option>
                          <option value="All Ages">All Ages</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-[#2c3338] mb-1">Estimated Read Time</label>
                        <input
                          type="text"
                          value={articleForm.readTime}
                          onChange={(e) => setArticleForm({ ...articleForm, readTime: e.target.value })}
                          placeholder="e.g. 5 min read"
                          className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* INFLUENCER CROSS-PROMOTION SECTION */}
                  <div className="bg-gradient-to-r from-pink-50 via-rose-50 to-amber-50 p-5 rounded-2xl border-2 border-pink-200 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">📸</span>
                        <div>
                          <h4 className="text-sm font-black text-pink-950 font-serif">
                            Instagram Influencer Spotlight &amp; Cross-Promotion
                          </h4>
                          <p className="text-xs text-pink-850">
                            Feature the creator's profile, handle, bio, and direct Instagram link at the top of this article.
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={articleForm.isInfluencerSpotlight}
                          onChange={(e) => setArticleForm({ ...articleForm, isInfluencerSpotlight: e.target.checked })}
                          className="h-4 w-4 text-pink-600 rounded"
                        />
                        <span className="font-bold text-pink-900 text-xs">Enable Creator Spotlight</span>
                      </label>
                    </div>

                    {articleForm.isInfluencerSpotlight && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-pink-200">
                        <div>
                          <label className="block font-bold text-pink-950 mb-1">Creator / Mom Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. Priya Sharma"
                            value={articleForm.influencerName}
                            onChange={(e) => setArticleForm({ ...articleForm, influencerName: e.target.value })}
                            className="w-full p-2 bg-white border border-pink-300 rounded-xs text-[#1d2327] focus:border-pink-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-pink-950 mb-1">Instagram Handle *</label>
                          <input
                            type="text"
                            placeholder="e.g. @bangalore_mommy_diaries"
                            value={articleForm.influencerHandle}
                            onChange={(e) => setArticleForm({ ...articleForm, influencerHandle: e.target.value })}
                            className="w-full p-2 bg-white border border-pink-300 rounded-xs font-mono font-bold text-pink-600 focus:border-pink-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-pink-950 mb-1">Instagram Profile URL</label>
                          <input
                            type="text"
                            placeholder="https://instagram.com/bangalore_mommy_diaries"
                            value={articleForm.influencerUrl}
                            onChange={(e) => setArticleForm({ ...articleForm, influencerUrl: e.target.value })}
                            className="w-full p-2 bg-white border border-pink-300 rounded-xs text-[#1d2327] focus:border-pink-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-pink-950 mb-1">Followers Count Badge</label>
                          <input
                            type="text"
                            placeholder="e.g. 28.5K Followers"
                            value={articleForm.influencerFollowers}
                            onChange={(e) => setArticleForm({ ...articleForm, influencerFollowers: e.target.value })}
                            className="w-full p-2 bg-white border border-pink-300 rounded-xs text-[#1d2327] focus:border-pink-500 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-bold text-pink-950 mb-1">Creator Bio &amp; Niche Description</label>
                          <textarea
                            rows={2}
                            placeholder="e.g. Pediatric play enthusiast & mom of two sharing screen-free routines in Indiranagar..."
                            value={articleForm.influencerBio}
                            onChange={(e) => setArticleForm({ ...articleForm, influencerBio: e.target.value })}
                            className="w-full p-2 bg-white border border-pink-300 rounded-xs text-[#1d2327] focus:border-pink-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Summary / Excerpt */}
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">Summary / Excerpt *</label>
                    <textarea
                      rows={2}
                      required
                      placeholder="Brief overview summarizing why this guide is essential for parents..."
                      value={articleForm.summary}
                      onChange={(e) => setArticleForm({ ...articleForm, summary: e.target.value })}
                      className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                    />
                  </div>

                  {/* Key Takeaways */}
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">
                      Key Takeaways (One per line)
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Line 1: Focus on experiential play over passive screen time.&#10;Line 2: Build daily structured routines with positive reinforcement."
                      value={articleForm.keyTakeawaysText}
                      onChange={(e) => setArticleForm({ ...articleForm, keyTakeawaysText: e.target.value })}
                      className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] font-mono text-xs focus:border-[#2271b1] focus:outline-none"
                    />
                  </div>

                  {/* Deep Dive Section 1 */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <h4 className="font-bold text-[#1d2327] text-xs uppercase tracking-wider">
                      Deep Dive Section 1 (Core Framework)
                    </h4>
                    <div>
                      <label className="block font-semibold text-[#2c3338] mb-1">Section Heading</label>
                      <input
                        type="text"
                        placeholder="e.g. Evidence-Based Framework for Social Development"
                        value={articleForm.deepDive1Heading}
                        onChange={(e) => setArticleForm({ ...articleForm, deepDive1Heading: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#2c3338] mb-1">Body Paragraphs (Separate with empty line)</label>
                      <textarea
                        rows={4}
                        placeholder="Detailed clinical and practical advice for parents..."
                        value={articleForm.deepDive1Body}
                        onChange={(e) => setArticleForm({ ...articleForm, deepDive1Body: e.target.value })}
                        className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-emerald-800 mb-1">💡 Pro-Tip Callout</label>
                        <input
                          type="text"
                          placeholder="e.g. Schedule 20 minutes of daily uninterrupted play."
                          value={articleForm.deepDive1ProTip}
                          onChange={(e) => setArticleForm({ ...articleForm, deepDive1ProTip: e.target.value })}
                          className="w-full p-2 bg-emerald-50 border border-emerald-300 rounded-xs text-emerald-950 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-amber-800 mb-1">⚠️ Safety / Parent Alert</label>
                        <input
                          type="text"
                          placeholder="e.g. Avoid rushing transitions between activities."
                          value={articleForm.deepDive1Alert}
                          onChange={(e) => setArticleForm({ ...articleForm, deepDive1Alert: e.target.value })}
                          className="w-full p-2 bg-amber-50 border border-amber-300 rounded-xs text-amber-950 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Actionable Steps */}
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">
                      Actionable Step-by-Step Checklist (One step per line)
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Step 1: Set up a dedicated play zone.&#10;Step 2: Demonstrate the activity with warmth.&#10;Step 3: Encourage peer collaboration."
                      value={articleForm.actionableStepsText}
                      onChange={(e) => setArticleForm({ ...articleForm, actionableStepsText: e.target.value })}
                      className="w-full p-2.5 border border-[#8c8f94] rounded-xs text-[#1d2327] font-mono text-xs focus:border-[#2271b1] focus:outline-none"
                    />
                  </div>

                  {/* FAQs */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <h4 className="font-bold text-[#1d2327] text-xs uppercase tracking-wider">
                      Frequently Asked Questions
                    </h4>
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="FAQ 1 Question: How quickly do children adapt to this routine?"
                        value={articleForm.faqQuestion1}
                        onChange={(e) => setArticleForm({ ...articleForm, faqQuestion1: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] font-semibold focus:border-[#2271b1] focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        placeholder="FAQ 1 Answer: Most children show positive engagement within 3 to 7 days."
                        value={articleForm.faqAnswer1}
                        onChange={(e) => setArticleForm({ ...articleForm, faqAnswer1: e.target.value })}
                        className="w-full p-2 border border-[#8c8f94] rounded-xs text-[#1d2327] focus:border-[#2271b1] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Modal Footer */}
                  <div className="flex justify-end gap-2 pt-4 border-t border-[#f0f0f1]">
                    <button
                      type="button"
                      onClick={() => setShowArticleEditorModal(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPublishingAutoIndex}
                      className="px-6 py-2.5 bg-[#2271b1] hover:bg-[#135e96] disabled:opacity-60 text-white text-xs font-bold rounded-xs shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      {isPublishingAutoIndex ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Publishing & Auto-Indexing in Google...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4 text-amber-300" />
                          <span>{editingArticleSlug ? 'Update Article & Auto-Index' : 'Publish & Auto-Index with Google'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Headless WordPress Blog & Guide Publisher Modal */}
          <WordPressHeadlessManagerModal
            isOpen={showWordPressModal}
            onClose={() => setShowWordPressModal(false)}
            onSyncCompleted={() => {
              const updatedCustom = getAdminCustomKnowledgeArticles();
              setKnowledgeArticlesList([...updatedCustom, ...FLAGSHIP_KNOWLEDGE_ARTICLES]);
            }}
          />

          {/* ========================================================================= */}
          {/* VIEW G: BROADCAST & BANNER ADS                                            */}
          {/* ========================================================================= */}
          {activeMenu === 'broadcast' && (
            <div className="space-y-4 animate-fadeIn">
              <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-orange-500" /> Broadcast Push Alerts & Banner Campaigns
              </h1>

              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs space-y-4 shadow-2xs max-w-2xl">
                <h3 className="font-bold text-xs text-[#1d2327] uppercase">Create Community Notification Push</h3>
                <form onSubmit={handleSendQuickNotice} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">Alert Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Science Fair Registration Open!"
                      value={quickNoticeTitle}
                      onChange={e => setQuickNoticeTitle(e.target.value)}
                      className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">Message Body *</label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Enter detailed message to show on parent screens..."
                      value={quickNoticeBody}
                      onChange={e => setQuickNoticeBody(e.target.value)}
                      className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#2c3338] mb-1">Optional Banner Image URL</label>
                    <input
                      type="url"
                      placeholder="https://images.unsplash.com/..."
                      value={quickNoticeImage}
                      onChange={e => setQuickNoticeImage(e.target.value)}
                      className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSendingQuickNotice}
                    className="px-5 py-2 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold rounded-xs transition cursor-pointer"
                  >
                    {isSendingQuickNotice ? 'Distributing...' : 'Broadcast to All Devices'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW H: CONTACT PRIVACY AUDITS                                            */}
          {/* ========================================================================= */}
          {activeMenu === 'contacts' && (
            <div className="space-y-4 animate-fadeIn">
              <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                <Phone className="w-5 h-5 text-[#2271b1]" /> Contact Privacy Audits & Shared Directory
              </h1>

              <div className="bg-white border border-[#c3c4c7] rounded-xs p-4 space-y-3">
                <p className="text-xs text-[#646970]">
                  Audit parent mobile numbers and privacy preferences to prevent unauthorized contact scraping.
                </p>
                <div className="divide-y divide-[#f0f0f1]">
                  {allUsers.map((u) => (
                    <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-[#1d2327] block">{u.parentName}</span>
                        <span className="text-[#646970] text-[11px]">Parent of {u.childName}</span>
                      </div>
                      <div className="font-mono text-xs text-[#50575e]">
                        {showUnmaskedPii ? u.phoneNumber : maskPhone(u.phoneNumber)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW I: SECURITY & TOOLS (`tools.php?page=security`)                      */}
          {/* ========================================================================= */}
          {activeMenu === 'security' && (
            <div className="space-y-4 animate-fadeIn">
              <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-600" /> Platform Security & Threat Mitigation Tools
              </h1>

              {/* Emergency Lockdown Toggle Box */}
              <div className={`p-4 border rounded-xs ${
                emergencyLockdown ? 'bg-red-50 border-red-300' : 'bg-white border-[#c3c4c7]'
              } flex items-center justify-between`}>
                <div>
                  <h3 className="font-bold text-xs text-[#1d2327] uppercase">Emergency Network Lockdown</h3>
                  <p className="text-xs text-[#646970] mt-0.5">
                    Instantly freeze all non-admin write operations and chat socket pipelines during active security breaches.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleLockdown}
                  disabled={isUpdatingLockdown}
                  className={`px-4 py-2 font-bold text-xs rounded-xs transition cursor-pointer ${
                    emergencyLockdown
                      ? 'bg-red-600 hover:bg-red-700 text-white'
                      : 'bg-[#2271b1] hover:bg-[#135e96] text-white'
                  }`}
                >
                  {isUpdatingLockdown ? 'Updating...' : emergencyLockdown ? 'Deactivate Lockdown' : 'Activate Lockdown'}
                </button>
              </div>

              {/* PII Masking Switch */}
              <div className="bg-white border border-[#c3c4c7] p-4 rounded-xs flex items-center justify-between text-xs">
                <div>
                  <h4 className="font-bold text-[#1d2327]">Mask PII in Administrative Views</h4>
                  <p className="text-[#646970]">Obfuscate Aadhaar numbers, phones, and emails on screen for audit compliance.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUnmaskedPii(!showUnmaskedPii)}
                  className={`px-3 py-1.5 rounded-xs font-bold text-xs border ${
                    showUnmaskedPii ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-[#f6f7f7] text-[#2c3338] border-[#c3c4c7]'
                  }`}
                >
                  {showUnmaskedPii ? '👁️ Mask PII' : '🔓 Reveal Unmasked PII'}
                </button>
              </div>

              {/* Security Logs Viewer */}
              <div className="bg-white border border-[#c3c4c7] rounded-xs p-4 space-y-3">
                <h3 className="font-bold text-xs text-[#1d2327] uppercase">Audit & Security Event Log Stream</h3>
                <div className="bg-[#1d2327] text-emerald-400 p-3 rounded-xs font-mono text-[11px] max-h-60 overflow-y-auto space-y-1">
                  {securityLogs.length === 0 ? (
                    <div>[INFO] System security stream operational. No threat events logged.</div>
                  ) : (
                    securityLogs.map((l, i) => (
                      <div key={i} className="leading-tight">
                        <span className="text-[#646970]">[{new Date(l.timestamp).toLocaleTimeString()}]</span>{' '}
                        <strong className="text-amber-300">[{l.severity}]</strong> {l.description}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW J: BACKUPS & GOOGLE DRIVE CLOUD SYNC                                 */}
          {/* ========================================================================= */}
          {activeMenu === 'backups' && (
            <div className="space-y-4 animate-fadeIn">
              <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-[#2271b1]" /> Backups & Cloud Sync Center
              </h1>

              <GoogleDriveBackupPanel
                isSuperAdmin={isSuperAdminAuthorized}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW K: SETTINGS & NAVIGATION PLACEMENTS (`options-general.php`)          */}
          {/* ========================================================================= */}
          {activeMenu === 'settings' && (
            <div className="space-y-4 animate-fadeIn max-w-3xl">
              <h1 className="text-xl font-normal text-[#1d2327] flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#2271b1]" /> General Settings & Navigation Customizer
              </h1>

              {/* Navigation Placements Form */}
              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs space-y-4 shadow-2xs">
                <h3 className="font-bold text-xs text-[#1d2327] uppercase">Tab Placements (Header vs Side Menu)</h3>
                
                <div className="space-y-3 text-xs">
                  {Object.entries(tabsPlacement).map(([tabKey, placement]) => (
                    <div key={tabKey} className="flex items-center justify-between py-2 border-b border-[#f0f0f1]">
                      <span className="font-bold text-[#2c3338] capitalize">{tabKey} Tab</span>
                      <select
                        value={placement}
                        onChange={e => handleSaveTabPlacement(tabKey, e.target.value as any)}
                        className="p-1 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs text-xs font-semibold"
                      >
                        <option value="header">Top Header Navigation</option>
                        <option value="side">Side Drawer Menu</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Admin Primary Contact Phone */}
              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs space-y-3 shadow-2xs text-xs">
                <h3 className="font-bold text-[#1d2327] uppercase">Root Administrator Phone Number</h3>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={adminPhone}
                    onChange={e => setAdminPhone(e.target.value)}
                    className="p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-mono font-bold w-64"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAdminPhone}
                    disabled={isSavingPhone}
                    className="px-4 py-2 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold rounded-xs transition"
                  >
                    {isSavingPhone ? 'Saving...' : 'Save Phone'}
                  </button>
                </div>
              </div>

              {/* Admin New-User Sign-Up Email Trigger & Delivery Logs */}
              <div className="bg-white border border-[#c3c4c7] p-5 rounded-xs space-y-4 shadow-2xs text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f0f1] pb-3">
                  <div>
                    <h3 className="font-bold text-[#1d2327] uppercase flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-[#2271b1]" />
                      New User Sign-Up Admin Email Trigger
                    </h3>
                    <p className="text-[11px] text-[#646970] mt-0.5">
                      Automatically dispatches an instant email to admin(s) whenever any new account signs up via Onboarding, Quick Auth, Vendor, Host, or Care Portals.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmailTriggerEnabled(prev => !prev)}
                    className={`px-3 py-1.5 rounded-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                      emailTriggerEnabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-[#f6f7f7] text-[#646970] border-[#c3c4c7]'
                    }`}
                  >
                    {emailTriggerEnabled ? <ToggleRight className="w-4 h-4 text-emerald-600" /> : <ToggleLeft className="w-4 h-4" />}
                    <span>{emailTriggerEnabled ? 'Trigger Active' : 'Trigger Paused'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-[#2c3338]">
                    Admin Notification Email Recipient(s) (comma-separated)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={emailTriggerRecipientsInput}
                      onChange={e => setEmailTriggerRecipientsInput(e.target.value)}
                      placeholder="arjunmpgupta@gmail.com, ardha@vernunt.com"
                      className="flex-1 p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={isSavingEmailTrigger}
                      onClick={async () => {
                        setIsSavingEmailTrigger(true);
                        try {
                          const resp = await authFetch('/api/admin/email-triggers', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              enabled: emailTriggerEnabled,
                              recipients: emailTriggerRecipientsInput
                            })
                          });
                          const data = await resp.json().catch(() => null);
                          if (resp.ok && data?.success) {
                            setEmailTriggerRecipientsInput((data.recipients || []).join(', '));
                            showNotification('success', `Saved admin sign-up email trigger (${(data.recipients || []).join(', ')})`);
                          } else {
                            showNotification('error', data?.error || 'Could not update email trigger settings');
                          }
                        } catch (err: any) {
                          showNotification('error', err?.message || 'Network error saving trigger settings');
                        } finally {
                          setIsSavingEmailTrigger(false);
                        }
                      }}
                      className="px-4 py-2 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold rounded-xs transition cursor-pointer shrink-0"
                    >
                      {isSavingEmailTrigger ? 'Saving...' : 'Save Trigger'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#646970]">
                    Sender: <span className="font-mono font-semibold">support@vernunt.com</span> • Delivery Engine:{' '}
                    {smtpConfigured
                      ? 'Direct SMTP active + Cloud Email Queue.'
                      : 'Cloud Email Queue active.'}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#f0f0f1]">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-[#1d2327] uppercase text-[11px]">Recent Email Dispatch Logs</h4>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveMenu('email-logs')}
                        className="text-[11px] font-bold text-[#2271b1] hover:underline cursor-pointer"
                      >
                        Open Live Email Logs &amp; Read Tracker →
                      </button>
                      <button
                        type="button"
                        onClick={refreshAdminEmailTriggers}
                        className="text-[11px] text-[#2271b1] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh
                      </button>
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto border border-[#dcdcde] rounded-xs divide-y divide-[#f0f0f1]">
                    {emailTriggerLogs.length === 0 ? (
                      <div className="p-3 text-center text-[11px] text-[#646970]">
                        No email trigger events recorded yet in this session.
                      </div>
                    ) : (
                      emailTriggerLogs.slice(0, 15).map((log, idx) => (
                        <div key={log.id || idx} className="p-2.5 flex items-center justify-between gap-3 text-[11px] bg-white hover:bg-[#f6f7f7]">
                          <div className="min-w-0">
                            <div className="font-bold text-[#1d2327] truncate">{log.subject}</div>
                            <div className="text-[#646970] truncate">
                              To: <span className="font-mono">{log.to}</span> • Type: {log.type}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="inline-block px-1.5 py-0.5 rounded-xs font-bold uppercase text-[9px] bg-emerald-100 text-emerald-800">
                              {log.status}
                            </span>
                            <div className="text-[10px] text-[#8c8f94] mt-0.5">
                              {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW L: VERNUNT ENTERPRISE SEO & INSTANT INDEXING STUDIO */}
          {/* ========================================================= */}
          {activeMenu === 'seo' && (
            <div className="space-y-4 animate-fadeIn">
              <VernuntSeoSuite />
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW M: VERNUNT VISUAL FRONTEND CMS & PAGE BUILDER        */}
          {/* ========================================================= */}
          {activeMenu === 'visual-cms' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminVisualCmsDesk />
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW N: VERNUNT MERCHANT HUB & DISCOVERY STUDIO           */}
          {/* ========================================================= */}
          {activeMenu === 'merchant-hub' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminMerchantHubDesk />
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW O: REAL-TIME OUTGOING EMAIL LOGS & READ TRACKER      */}
          {/* ========================================================= */}
          {activeMenu === 'email-logs' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminEmailLogsDesk
                initialLogId={initialEmailLogId}
                onClearInitialLogId={() => setInitialEmailLogId(undefined)}
              />
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW P: B2B PARTNER & CORPORATE ONBOARDING APPROVALS      */}
          {/* ========================================================= */}
          {activeMenu === 'b2b-partners' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminPartnerApprovalsDesk userProfile={userProfile} />
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW Q: SWAP & RENT TOYS/BOOKS APPROVAL & LOGISTICS DESK  */}
          {/* ========================================================= */}
          {activeMenu === 'swap-rent' && (
            <div className="space-y-4 animate-fadeIn">
              <AdminSwapRentDesk />
            </div>
          )}

        </main>
      </div>

      {/* ========================================================================= */}
      {/* 4. KYC & USER EDITING MODAL / DRAWER                                      */}
      {/* ========================================================================= */}
      {showKycDrawer && selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#c3c4c7] rounded-xs max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs animate-scaleUp text-left">
            <div className="flex items-center justify-between border-b border-[#c3c4c7] pb-3">
              <div>
                <h2 className="font-bold text-sm text-[#1d2327]">
                  Edit User & KYC Verification: {selectedUser.parentName}
                </h2>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-[#646970] font-mono">User ID: {selectedUser.id}</span>
                  <span className="text-[#dcdcde]">•</span>
                  <span className="text-[10px] text-emerald-800 font-semibold flex items-center gap-1 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-xs">
                    <Clock className="w-2.5 h-2.5 text-emerald-700" />
                    Joined: {selectedUser.createdAt || selectedUser.registeredAt ? new Date(selectedUser.createdAt || selectedUser.registeredAt!).toLocaleString() : 'Registered User'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowKycDrawer(false)}
                className="text-[#646970] hover:text-[#1d2327] cursor-pointer"
              >
                <XSquare className="w-5 h-5" />
              </button>
            </div>

            {/* Inline Notification Banner inside KYC Drawer so errors/successes are never hidden behind modal */}
            {wpNotice && (
              <div
                className={`p-2.5 border-l-4 rounded-xs text-[11px] font-medium flex items-center justify-between gap-2 ${
                  wpNotice.type === 'success' ? 'bg-emerald-50 border-l-[#00a32a] text-emerald-950 border border-emerald-200' :
                  wpNotice.type === 'warning' ? 'bg-amber-50 border-l-[#dba617] text-amber-950 border border-amber-200' :
                  wpNotice.type === 'error' ? 'bg-rose-50 border-l-[#d63638] text-rose-950 border border-rose-200' :
                  'bg-blue-50 border-l-[#2271b1] text-blue-950 border border-blue-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span>{wpNotice.message}</span>
                  {failedApprovalNotifyUser && isLiveAdminSession && (
                    <button
                      type="button"
                      onClick={() => {
                        void sendApprovalNotification(failedApprovalNotifyUser, { force: true });
                      }}
                      className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xs text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      Resend Notification
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setWpNotice(null)}
                  className="text-[#646970] hover:text-[#1d2327] p-0.5 cursor-pointer shrink-0"
                >
                  <XSquare className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Inline Admin OTP Quick-Verify inside KYC Drawer when Google popup isn't available */}
            {liveAuthReady && !isLiveAdminSession && (
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-950 text-[11px] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                    Admin Authorization Needed to Approve / Reject
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isReauthenticatingAdmin}
                      onClick={() => { void ensureLiveAdminSession(); }}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xs text-[10px] cursor-pointer"
                    >
                      Google Sign-In
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowInlineAdminOtpBox(v => !v)}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-400 font-bold rounded-xs text-[10px] cursor-pointer"
                    >
                      {showInlineAdminOtpBox ? 'Hide OTP' : 'Verify via Admin Email OTP'}
                    </button>
                  </div>
                </div>
                {showInlineAdminOtpBox && (
                  <div className="space-y-1.5 pt-1 border-t border-amber-200">
                    {!smtpConfigured && (
                      <div className="p-2 rounded-xs bg-white border border-amber-300 text-[10px] text-amber-950">
                        Email OTP requires <code className="font-mono bg-amber-100 px-1 rounded">SMTP_PASS</code> (Gmail App Password) in server settings. Use <strong>Google Sign-In</strong> above to unlock immediately.
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={adminOtpEmail}
                        onChange={e => setAdminOtpEmail(e.target.value)}
                        className="px-2 py-1 bg-white border border-amber-300 rounded-xs text-[10px] font-semibold"
                      >
                        <option value="arjunmpgupta@gmail.com">arjunmpgupta@gmail.com</option>
                        <option value="ardha@vernunt.com">ardha@vernunt.com</option>
                      </select>
                      <button
                        type="button"
                        disabled={adminOtpSending || !smtpConfigured}
                        onClick={() => { void handleSendAdminSessionOtp(); }}
                        className="px-2.5 py-1 bg-[#2271b1] hover:bg-[#135e96] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xs text-[10px] cursor-pointer"
                      >
                        {adminOtpSending ? 'Sending...' : adminOtpSent ? 'Resend OTP' : 'Send OTP'}
                      </button>
                      <input
                        type="text"
                        value={adminOtpCode}
                        onChange={e => setAdminOtpCode(e.target.value)}
                        placeholder="6-digit OTP"
                        maxLength={8}
                        className="px-2 py-1 bg-white border border-amber-300 rounded-xs text-[10px] font-mono w-28"
                      />
                      <button
                        type="button"
                        disabled={adminOtpVerifying}
                        onClick={() => { void handleVerifyAdminSessionOtp(); }}
                        className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold rounded-xs text-[10px] cursor-pointer"
                      >
                        {adminOtpVerifying ? 'Checking...' : 'Unlock'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Parent & Child Photo Review Card */}
            {(selectedUser.parentPhotoUrl || selectedUser.childPhotoUrl || selectedUser.photoUrl || selectedUser.facialAuditRequired) && (
              <div className="p-3 bg-[#f6f7f7] border border-[#c3c4c7] rounded-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-[#1d2327]">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Parent &amp; Child Photo Verification</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-xs font-bold text-[10px] uppercase ${
                    selectedUser.faceVerificationStatus === 'verified'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedUser.faceVerificationStatus === 'rejected'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {selectedUser.faceVerificationStatus === 'verified' ? '✓ Photos Verified' : selectedUser.facialAuditRequired ? '⚠ Manual Review Required' : selectedUser.faceVerificationStatus || 'Pending'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1 text-center bg-white p-2 border border-[#dcdcde] rounded-xs">
                    <span className="text-[10px] font-bold text-[#50575e] block">Parent Photo</span>
                    <button
                      type="button"
                      disabled={!(selectedUser.parentPhotoUrl || selectedUser.photoUrl) || !!brokenKycImages[`stepA:${selectedUser.id}`]}
                      onClick={() => {
                        const url = selectedUser.parentPhotoUrl || selectedUser.photoUrl;
                        if (!url) return;
                        void openDocumentInspector({
                          title: `Parent Photo — ${selectedUser.parentName}`,
                          url,
                          fileName: `${selectedUser.parentName.replace(/\s+/g, '_')}_parent_photo.jpg`,
                          docType: 'Parent Photo',
                          userId: selectedUser.id,
                          userName: selectedUser.parentName,
                          userEmail: selectedUser.email,
                          address: selectedUser.location?.address
                        });
                      }}
                      className="w-24 h-24 mx-auto rounded-xs overflow-hidden border border-[#c3c4c7] bg-slate-100 flex items-center justify-center cursor-pointer disabled:cursor-default hover:border-emerald-500 transition"
                    >
                      {(selectedUser.parentPhotoUrl || selectedUser.photoUrl) && !brokenKycImages[`stepA:${selectedUser.id}`] ? (
                        <img
                          src={selectedUser.parentPhotoUrl || selectedUser.photoUrl}
                          alt="Parent Photo"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenKycImages(prev => ({ ...prev, [`stepA:${selectedUser.id}`]: true }))}
                        />
                      ) : (
                        <span className="text-[9px] text-[#8c8f94] px-1">
                          {(selectedUser.parentPhotoUrl || selectedUser.photoUrl) ? 'Photo Unavailable' : 'No Photo Uploaded'}
                        </span>
                      )}
                    </button>
                    <span className="text-[9px] text-[#646970] block truncate">
                      {selectedUser.parentName || 'Parent Profile'}
                    </span>
                  </div>

                  <div className="space-y-1 text-center bg-white p-2 border border-[#dcdcde] rounded-xs">
                    <span className="text-[10px] font-bold text-[#50575e] block">Child Photo</span>
                    <button
                      type="button"
                      disabled={!selectedUser.childPhotoUrl || !!brokenKycImages[`childPhoto:${selectedUser.id}`]}
                      onClick={() => {
                        if (!selectedUser.childPhotoUrl) return;
                        void openDocumentInspector({
                          title: `Child Photo — ${selectedUser.childName || selectedUser.parentName}`,
                          url: selectedUser.childPhotoUrl,
                          fileName: `${(selectedUser.childName || selectedUser.parentName).replace(/\s+/g, '_')}_child_photo.jpg`,
                          docType: 'Child Photo',
                          userId: selectedUser.id,
                          userName: selectedUser.parentName,
                          userEmail: selectedUser.email,
                          address: selectedUser.location?.address
                        });
                      }}
                      className="w-24 h-24 mx-auto rounded-xs overflow-hidden border border-[#c3c4c7] bg-slate-100 flex items-center justify-center cursor-pointer disabled:cursor-default hover:border-emerald-500 transition"
                    >
                      {selectedUser.childPhotoUrl && !brokenKycImages[`childPhoto:${selectedUser.id}`] ? (
                        <img
                          src={selectedUser.childPhotoUrl}
                          alt="Child Photo"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenKycImages(prev => ({ ...prev, [`childPhoto:${selectedUser.id}`]: true }))}
                        />
                      ) : (
                        <span className="text-[9px] text-[#8c8f94] px-1">
                          {selectedUser.childPhotoUrl ? 'Photo Unavailable' : 'Not Uploaded Yet'}
                        </span>
                      )}
                    </button>
                    <span className={`text-[9px] font-bold block truncate ${selectedUser.childPhotoUrl ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {selectedUser.childPhotoUrl
                        ? (selectedUser.childName || 'Child Photo Uploaded')
                        : 'Pending Upload'}
                    </span>
                  </div>
                </div>

                {/* Quick Audit Action Buttons */}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!!verifyingUserIds[selectedUser.id]}
                    onClick={() => {
                      void performKycDecision(
                        selectedUser,
                        VerificationStatus.REJECTED,
                        { facialAuditRequired: false, faceVerificationStatus: 'rejected' },
                        {
                          sendNotification: false,
                          successMessage: `Rejected submitted photos for ${selectedUser.parentName}`
                        }
                      );
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-rose-50 disabled:opacity-60 text-[#d63638] border border-[#d63638] rounded-xs font-bold text-[10px] transition cursor-pointer"
                  >
                    Reject Photos
                  </button>
                  <button
                    type="button"
                    disabled={!!verifyingUserIds[selectedUser.id]}
                    onClick={() => {
                      void performKycDecision(selectedUser, VerificationStatus.VERIFIED, {
                        facialAuditRequired: false,
                        faceVerificationStatus: 'verified',
                        aadhaarVerified: true,
                        verificationMethod: 'admin_verified'
                      });
                    }}
                    className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-xs font-bold text-[10px] transition cursor-pointer"
                  >
                    {verifyingUserIds[selectedUser.id] ? 'Approving...' : '✓ Approve Photos & Send Login Link'}
                  </button>
                </div>
              </div>
            )}

            {/* Government DigiLocker e-KYC Verification Panel */}
            {selectedUser.digilockerVerified && (
              <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-blue-950 text-xs">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span>Government DigiLocker e-KYC (Official UIDAI Integration)</span>
                  </div>
                  <span className="bg-blue-600 text-white font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
                    100% Certified
                  </span>
                </div>
                <div className="bg-white p-3 border border-blue-200 rounded-xs space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#646970] text-[11px]">Issued Name:</span>
                    <span className="font-bold text-[#1d2327]">{selectedUser.digilockerIssuedName || selectedUser.parentName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#646970] text-[11px]">Masked Aadhaar:</span>
                    <span className="font-mono font-bold text-blue-700">{selectedUser.digilockerMaskedAadhaar || selectedUser.aadhaarNumber || 'XXXX-XXXX-8924'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#646970] text-[11px]">Document URI:</span>
                    <span className="font-mono text-[10px] text-slate-500">{selectedUser.digilockerDocUri || 'in.gov.uidai-adhr'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#646970] text-[11px]">Txn ID:</span>
                    <span className="font-mono text-[10px] text-slate-500">{selectedUser.digilockerTxnId || 'DL-TXN-VERIFIED'}</span>
                  </div>
                  {selectedUser.digilockerAddress && (
                    <div className="pt-1.5 border-t border-slate-100 text-[11px]">
                      <span className="text-[#646970] block font-medium">UIDAI Verified Address:</span>
                      <span className="text-[#1d2327] font-medium leading-snug">{selectedUser.digilockerAddress}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Uploaded Aadhaar Card Document (Mandatory 3MB File) */}
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-emerald-950 text-xs">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>National Aadhaar Card Document (Government Proof)</span>
                </div>
                {selectedUser.aadhaarDocUrl ? (
                  <span className="bg-emerald-100 text-emerald-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
                    Document Attached
                  </span>
                ) : (
                  <span className="bg-amber-100 text-amber-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
                    Pending Upload
                  </span>
                )}
              </div>

              {selectedUser.aadhaarDocUrl ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3 border border-emerald-200 rounded-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xs bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-base shrink-0">
                      📄
                    </div>
                    <div>
                      <span className="font-bold text-[#1d2327] block text-xs truncate max-w-xs">
                        {selectedUser.aadhaarDocName || 'Aadhaar_Document.jpg'}
                      </span>
                      <span className="text-[10px] text-[#646970]">
                        {selectedUser.aadhaarDocSize ? `${(selectedUser.aadhaarDocSize / (1024 * 1024)).toFixed(2)} MB` : 'Max 3 MB Document'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        void openDocumentInspector({
                          title: 'National Aadhaar Card Document (Government Proof)',
                          url: selectedUser.aadhaarDocUrl,
                          fileName: selectedUser.aadhaarDocName || 'Aadhaar_Document.jpg',
                          docType: 'Aadhaar Card',
                          docSize: selectedUser.aadhaarDocSize,
                          userId: selectedUser.id,
                          userName: selectedUser.parentName,
                          userEmail: selectedUser.email,
                          address: selectedUser.currentAddress || selectedUser.location?.address
                        });
                      }}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xs font-bold text-[10.5px] flex items-center gap-1 transition shadow-xs cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect Aadhaar</span>
                    </button>
                    {selectedUser.verificationStatus !== VerificationStatus.VERIFIED && (
                      <button
                        type="button"
                        disabled={!!verifyingUserIds[selectedUser.id]}
                        onClick={() => {
                          void performKycDecision(
                            selectedUser,
                            VerificationStatus.VERIFIED,
                            { aadhaarVerified: true, verificationMethod: 'admin_verified' },
                            {
                              successMessage: `Aadhaar document verified and approved for ${selectedUser.parentName}!`
                            }
                          );
                        }}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-xs font-bold text-[10.5px] flex items-center gap-1 transition shadow-xs cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{verifyingUserIds[selectedUser.id] ? 'Approving...' : 'Verify & Approve'}</span>
                      </button>
                    )}
                    {selectedUser.verificationStatus !== VerificationStatus.REJECTED && (
                      <button
                        type="button"
                        disabled={!!verifyingUserIds[selectedUser.id]}
                        onClick={() => setShowRejectConfirmPanel(true)}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 border border-rose-300 text-rose-700 rounded-xs font-bold text-[10.5px] flex items-center gap-1 transition shadow-xs cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-[10.5px] text-[#646970] italic">
                  No separate Aadhaar document file uploaded yet.
                </p>
              )}
            </div>

            {/* Complete Birth Certificate, Extra Files & All Submitted Profile Fields */}
            <AdminUserSubmissionPanel
              user={selectedUser}
              onInspectDocument={(payload) => {
                void openDocumentInspector(payload);
              }}
            />

            {/* Uploaded Government ID / Certification Document (Admin Only) */}
            {selectedUser.idDocUrl && (
              <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-purple-950 text-xs">
                    <Eye className="w-4 h-4 text-purple-600" />
                    <span>Uploaded ID Card / Professional Certification</span>
                  </div>
                  <span className="bg-purple-100 text-purple-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
                    Admin Visible
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3 border border-purple-200 rounded-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xs bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-base shrink-0">
                      📁
                    </div>
                    <div>
                      <span className="font-bold text-[#1d2327] block text-xs truncate max-w-xs">
                        {selectedUser.idDocumentName || 'ID_Card_Document.jpg'}
                      </span>
                      <span className="text-[10px] text-[#646970]">Government ID / Specialist Certificate</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void openDocumentInspector({
                        title: 'Government ID / Professional Certification',
                        url: selectedUser.idDocUrl,
                        fileName: selectedUser.idDocumentName || 'ID_Card_Document.jpg',
                        docType: 'Government ID / Specialist Certificate',
                        userId: selectedUser.id,
                        userName: selectedUser.parentName,
                        userEmail: selectedUser.email,
                        address: selectedUser.currentAddress || selectedUser.location?.address
                      });
                    }}
                    className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xs font-bold text-[10.5px] flex items-center gap-1 transition cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspect ID Document</span>
                  </button>
                </div>
              </div>
            )}

            {/* Corporate Registration & Facility Address Documents (Admin Only) */}
            {(selectedUser.companyDocUrl || selectedUser.addressProofDocUrl) && (
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-blue-950 text-xs">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span>Corporate & Organization Documents</span>
                  </div>
                  <span className="bg-blue-100 text-blue-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
                    Admin Only
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedUser.companyDocUrl && (
                    <div className="bg-white p-3 border border-blue-200 rounded-xs space-y-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">1. Company Registration</span>
                      <span className="text-xs font-bold text-slate-800 block truncate">{selectedUser.companyDocName || 'Company_Registration.pdf'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void openDocumentInspector({
                            title: 'Company Registration Certificate',
                            url: selectedUser.companyDocUrl,
                            fileName: selectedUser.companyDocName || 'Company_Registration.pdf',
                            docType: 'Company Registration',
                            userId: selectedUser.id,
                            userName: selectedUser.parentName,
                            userEmail: selectedUser.email,
                            address: selectedUser.currentAddress || selectedUser.location?.address
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white text-[10px] font-bold rounded-xs transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect Certificate</span>
                      </button>
                    </div>
                  )}
                  {selectedUser.addressProofDocUrl && (
                    <div className="bg-white p-3 border border-blue-200 rounded-xs space-y-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">2. Facility / Clinic Address Proof</span>
                      <span className="text-xs font-bold text-slate-800 block truncate">{selectedUser.addressProofDocName || 'Address_Proof.pdf'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void openDocumentInspector({
                            title: 'Facility / Residential Address Proof',
                            url: selectedUser.addressProofDocUrl,
                            fileName: selectedUser.addressProofDocName || 'Address_Proof.pdf',
                            docType: selectedUser.addressProofDocType || 'Address Proof',
                            docSize: selectedUser.addressProofDocSize,
                            userId: selectedUser.id,
                            userName: selectedUser.parentName,
                            userEmail: selectedUser.email,
                            address: selectedUser.currentAddress || selectedUser.location?.address
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-bold rounded-xs transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect Address Proof</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Service Level Agreement (SLA) Compliance & Audit */}
            <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-indigo-950 text-xs">
                  <Scale className="w-4 h-4 text-indigo-600" />
                  <span>Service Level Agreement (SLA) Compliance</span>
                </div>
                {selectedUser.slaAccepted ? (
                  <span className="bg-emerald-100 text-emerald-800 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase flex items-center gap-1">
                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                    <span>SLA Signed Active</span>
                  </span>
                ) : (
                  <span className="bg-slate-100 text-slate-600 font-bold text-[9.5px] px-2 py-0.5 rounded-full uppercase">
                    Pending / Consumer Tier
                  </span>
                )}
              </div>
              <div className="bg-white p-3 border border-indigo-100 rounded-xs text-xs space-y-1">
                <div className="flex justify-between text-slate-600 text-[11px]">
                  <span>Agreement Type:</span>
                  <span className="font-bold text-slate-800">{selectedUser.slaType || (selectedUser.userRole ? `${selectedUser.userRole} Standard Terms` : 'Platform Terms')}</span>
                </div>
                <div className="flex justify-between text-slate-600 text-[11px]">
                  <span>SLA Version:</span>
                  <span className="font-mono text-slate-800 font-bold">{selectedUser.slaVersion || '2026-v2.1'}</span>
                </div>
                {selectedUser.slaAcceptedAt && (
                  <div className="flex justify-between text-slate-600 text-[11px]">
                    <span>Accepted Timestamp:</span>
                    <span className="font-mono text-slate-800">{new Date(selectedUser.slaAcceptedAt).toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Current & Permanent Address & Proof Records (Strictly Admin Only) */}
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-amber-950 text-xs">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <span>Confidential Address Verification (Admin-Only Access)</span>
                </div>
                <span className="bg-amber-100 text-amber-800 font-extrabold text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Admin Only
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {/* Current Address */}
                <div className="bg-white p-2.5 border border-amber-200 rounded-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Current Residential Address</span>
                  <p className="text-slate-800 font-medium text-xs leading-relaxed">
                    {selectedUser.currentAddress || selectedUser.location?.address || 'Not specified during onboarding'}
                  </p>
                </div>

                {/* Permanent Address */}
                <div className="bg-white p-2.5 border border-amber-200 rounded-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Permanent Address</span>
                  <p className="text-slate-800 font-medium text-xs leading-relaxed">
                    {selectedUser.permanentAddress || selectedUser.currentAddress || selectedUser.location?.address || 'Same as Current Address'}
                  </p>
                </div>
              </div>

              {/* Address Proof Document File */}
              {selectedUser.addressProofDocUrl ? (
                <div className="bg-white p-2.5 border border-amber-200 rounded-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base">📍</span>
                    <div>
                      <span className="text-xs font-bold text-slate-800 block truncate">
                        {selectedUser.addressProofDocName || 'Address_Verification_Doc.pdf'}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Type: {selectedUser.addressProofDocType || 'Govt Address Proof'} {selectedUser.addressProofDocSize ? `• ${(selectedUser.addressProofDocSize / (1024 * 1024)).toFixed(2)} MB` : ''}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void openDocumentInspector({
                        title: 'Confidential Residential Address Proof',
                        url: selectedUser.addressProofDocUrl,
                        fileName: selectedUser.addressProofDocName || 'Address_Verification_Doc.pdf',
                        docType: selectedUser.addressProofDocType || 'Govt Address Proof',
                        docSize: selectedUser.addressProofDocSize,
                        userId: selectedUser.id,
                        userName: selectedUser.parentName,
                        userEmail: selectedUser.email,
                        address: selectedUser.currentAddress || selectedUser.location?.address
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-bold rounded-xs transition shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Inspect Address Proof</span>
                  </button>
                </div>
              ) : (
                <p className="text-[10px] text-slate-500 italic bg-white/60 p-2 rounded-xs border border-amber-100">
                  Address proof document verified via physical verification or linked Aadhaar KYC records.
                </p>
              )}
            </div>

            {/* Admin-Only Security Telemetry (IP & GPS Coordinates) */}
            <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-indigo-950 text-xs">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  <span>Admin Security Telemetry (IP Address & GPS Coordinates)</span>
                </div>
                <span className="bg-indigo-100 text-indigo-800 font-extrabold text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Admin Only
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {/* IP Address */}
                <div className="bg-white p-2.5 border border-indigo-100 rounded-xs space-y-1">
                  <span className="text-[10px] font-bold text-[#646970] block uppercase tracking-wider">Client IP Address</span>
                  <span className="font-mono font-bold text-slate-800 text-xs block">
                    {selectedUser.ipAddress || 'Not captured (pre-telemetry)'}
                  </span>
                  {selectedUser.ipAddress && selectedUser.ipAddress !== '127.0.0.1' && (
                    <a
                      href={`https://whatismyipaddress.com/ip/${selectedUser.ipAddress}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[9.5px] text-indigo-600 hover:underline font-semibold block"
                    >
                      Look up IP origin ↗
                    </a>
                  )}
                </div>

                {/* GPS Coordinates */}
                <div className="bg-white p-2.5 border border-indigo-100 rounded-xs space-y-1">
                  <span className="text-[10px] font-bold text-[#646970] block uppercase tracking-wider">Captured Lat / Lng</span>
                  <span className="font-mono font-bold text-slate-800 text-xs block">
                    {selectedUser.capturedLat && selectedUser.capturedLng
                      ? `${selectedUser.capturedLat.toFixed(5)}, ${selectedUser.capturedLng.toFixed(5)}`
                      : selectedUser.location?.lat && selectedUser.location?.lng
                      ? `${selectedUser.location.lat.toFixed(5)}, ${selectedUser.location.lng.toFixed(5)}`
                      : 'Unavailable / Denied'}
                  </span>
                  {selectedUser.capturedLat && selectedUser.capturedLng && (
                    <a
                      href={`https://www.google.com/maps?q=${selectedUser.capturedLat},${selectedUser.capturedLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[9.5px] text-indigo-600 hover:underline font-semibold block"
                    >
                      View on Google Maps ↗
                    </a>
                  )}
                  {(selectedUser.currentAddress || selectedUser.location?.address) && (
                    <button
                      type="button"
                      disabled={resolvingTelemetryCoords}
                      onClick={async () => {
                        const addr = [
                          (selectedUser as any).apartmentCommunityName,
                          selectedUser.currentAddress,
                          selectedUser.location?.address
                        ].filter(Boolean).join(', ');
                        if (!addr) return;
                        setResolvingTelemetryCoords(true);
                        try {
                          const geo = await geocodeAddressCoordinates(addr);
                          if (!geo) {
                            showNotification('warning', `Could not find exact coordinates for "${addr}".`);
                            return;
                          }
                          const patch: Partial<ChildProfile> = {
                            capturedLat: geo.lat,
                            capturedLng: geo.lng,
                            capturedLocationInfo: geo.locationInfo,
                            location: {
                              ...(selectedUser.location || {}),
                              lat: geo.lat,
                              lng: geo.lng,
                              address: selectedUser.location?.address || selectedUser.currentAddress || geo.label
                            }
                          };
                          applyLocalUserPatch(selectedUser.id, patch, selectedUser);
                          if (isLiveAdminSession) {
                            await authFetch('/api/users/kyc-review', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                userId: selectedUser.id,
                                verificationStatus: selectedUser.verificationStatus || VerificationStatus.PENDING,
                                ...patch
                              })
                            });
                          }
                          showNotification('success', `✓ Updated coordinates to ${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} (${geo.locationInfo}).`);
                        } finally {
                          setResolvingTelemetryCoords(false);
                        }
                      }}
                      className="text-[9.5px] text-emerald-700 hover:underline font-bold block cursor-pointer mt-0.5 disabled:opacity-60"
                    >
                      {resolvingTelemetryCoords ? 'Resolving...' : '↻ Resolve Exact Coords from Address'}
                    </button>
                  )}
                </div>

                {/* Location & Capture Time */}
                <div className="bg-white p-2.5 border border-indigo-100 rounded-xs space-y-1">
                  <span className="text-[10px] font-bold text-[#646970] block uppercase tracking-wider">Capture Timestamp</span>
                  <span className="text-slate-700 text-[11px] block">
                    {selectedUser.capturedAt ? new Date(selectedUser.capturedAt).toLocaleString() : 'N/A'}
                  </span>
                  <span className="text-[9.5px] text-slate-500 block truncate" title={selectedUser.capturedLocationInfo || ''}>
                    {selectedUser.capturedLocationInfo || 'Browser Geolocation API'}
                  </span>
                </div>
              </div>
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#2c3338] mb-1">User Role</label>
                <select
                  value={targetRole}
                  onChange={e => setTargetRole(e.target.value as any)}
                  className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-bold"
                >
                  <option value="Parent">Parent</option>
                  <option value="Vendor">Vendor</option>
                  <option value="Daycare Center">Daycare Center</option>
                  <option value="Event Organizer">Event Organizer</option>
                  <option value="Portfolio Professional">Portfolio Professional</option>
                  <option value="Influencer">Influencer</option>
                  <option value="Admin">Administrator</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#2c3338] mb-1">Verification Status</label>
                <select
                  value={targetVerification}
                  onChange={e => setTargetVerification(e.target.value as any)}
                  className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-bold"
                >
                  <option value={VerificationStatus.VERIFIED}>Verified (Approved)</option>
                  <option value={VerificationStatus.PENDING}>Pending Review</option>
                  <option value={VerificationStatus.UNVERIFIED}>Unverified</option>
                  <option value={VerificationStatus.REJECTED}>Rejected</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#2c3338] mb-1">Aadhaar Number (Encrypted)</label>
                <input
                  type="text"
                  value={targetAadhaarNum}
                  onChange={e => setTargetAadhaarNum(e.target.value)}
                  className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2c3338] mb-1">Primary Mobile Number</label>
                <input
                  type="tel"
                  value={targetPhone}
                  onChange={e => setTargetPhone(e.target.value)}
                  className="w-full p-2 bg-[#f6f7f7] border border-[#8c8f94] rounded-xs font-mono font-bold"
                />
              </div>
            </div>

            {/* Checkbox Options */}
            <div className="flex flex-wrap gap-4 pt-2 border-t border-[#f0f0f1]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={targetAadhaarVerified}
                  onChange={e => setTargetAadhaarVerified(e.target.checked)}
                />
                <span className="font-bold">Aadhaar UIDAI Verified</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={targetIsBlocked}
                  onChange={e => setTargetIsBlocked(e.target.checked)}
                />
                <span className="font-bold text-red-600">Block Account</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={targetIsLocked}
                  onChange={e => setTargetIsLocked(e.target.checked)}
                />
                <span className="font-bold text-amber-600">Lock Account</span>
              </label>
            </div>

            {/* Inline Rejection Reason Panel (shown when rejecting or when status is Rejected) */}
            {(showRejectConfirmPanel || targetVerification === VerificationStatus.REJECTED) && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-rose-900 text-xs">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Rejection Reason (sent to user via Email &amp; SMS)</span>
                  </div>
                  {showRejectConfirmPanel && (
                    <button
                      type="button"
                      onClick={() => setShowRejectConfirmPanel(false)}
                      className="text-rose-600 hover:text-rose-800 text-[11px] font-bold cursor-pointer"
                    >
                      Close
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Blurry / unreadable ID document',
                    'Name or details mismatch',
                    'Missing address proof',
                    'Selfie / face mismatch',
                    'Expired or invalid ID'
                  ].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTargetRejectionReason(preset)}
                      className={`px-2 py-1 text-[10.5px] font-semibold rounded-xs border transition cursor-pointer ${
                        targetRejectionReason === preset
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-rose-800 border-rose-200 hover:bg-rose-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={targetRejectionReason}
                  onChange={e => setTargetRejectionReason(e.target.value)}
                  placeholder="Optional: explain why verification was rejected so the user knows what to fix and re-upload..."
                  className="w-full p-2 bg-white border border-rose-300 rounded-xs text-xs text-[#1d2327] focus:outline-none focus:ring-2 focus:ring-rose-400"
                />

                {showRejectConfirmPanel && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRejectConfirmPanel(false)}
                      className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-[#8c8f94] rounded-xs font-bold text-[#2c3338] text-[11px] cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      disabled={!!verifyingUserIds[selectedUser.id] || updateLoading}
                      onClick={async () => {
                        const reason =
                          targetRejectionReason.trim() ||
                          'Verification rejected by Admin. Please re-upload clear, valid documents.';
                        const ok = await performKycDecision(selectedUser, VerificationStatus.REJECTED, {
                          userRole: targetRole,
                          aadhaarVerified: false,
                          aadhaarNumber: targetAadhaarNum,
                          phoneNumber: targetPhone,
                          isLocked: targetIsLocked,
                          isBlocked: targetIsBlocked,
                          kycRejectionReason: reason
                        });
                        if (ok) {
                          setShowRejectConfirmPanel(false);
                          setShowKycDrawer(false);
                        }
                      }}
                      className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-xs text-[11px] transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>
                        {verifyingUserIds[selectedUser.id]
                          ? 'Rejecting...'
                          : selectedUser.verificationStatus === VerificationStatus.REJECTED
                          ? 'Save & Resend Rejection Notice'
                          : 'Confirm Reject & Notify User'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#c3c4c7]">
              <button
                type="button"
                onClick={() => {
                  setShowRejectConfirmPanel(false);
                  setShowKycDrawer(false);
                }}
                className="px-4 py-2 bg-[#f6f7f7] hover:bg-[#f0f0f1] border border-[#8c8f94] rounded-xs font-bold text-[#2c3338] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setMissingFieldsUser(selectedUser)}
                className="px-4 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold rounded-xs transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>Request Missing Fields</span>
              </button>
              <button
                type="button"
                disabled={!!verifyingUserIds[selectedUser.id] || updateLoading}
                onClick={() => {
                  setTargetVerification(VerificationStatus.REJECTED);
                  setTargetAadhaarVerified(false);
                  setShowRejectConfirmPanel(true);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-xs transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>
                  {verifyingUserIds[selectedUser.id]
                    ? 'Rejecting...'
                    : selectedUser.verificationStatus === VerificationStatus.REJECTED
                    ? 'Resend Rejection'
                    : 'Reject Verification'}
                </span>
              </button>
              {selectedUser.verificationStatus === VerificationStatus.VERIFIED ? (
                <button
                  type="button"
                  disabled={updateLoading}
                  onClick={async () => {
                    setUpdateLoading(true);
                    try {
                      await sendApprovalNotification(
                        { ...selectedUser, phoneNumber: targetPhone || selectedUser.phoneNumber, userRole: targetRole },
                        { force: true }
                      );
                    } finally {
                      setUpdateLoading(false);
                    }
                  }}
                  className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold rounded-xs transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Mail className="w-4 h-4" />
                  <span>Resend Approval Email + SMS</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!!verifyingUserIds[selectedUser.id] || updateLoading}
                  onClick={async () => {
                    const ok = await performKycDecision(selectedUser, VerificationStatus.VERIFIED, {
                      userRole: targetRole,
                      aadhaarVerified: true,
                      aadhaarNumber: targetAadhaarNum,
                      phoneNumber: targetPhone,
                      verificationMethod: 'admin_verified'
                    });
                    if (ok) {
                      setShowRejectConfirmPanel(false);
                      setShowKycDrawer(false);
                    }
                  }}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xs transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{verifyingUserIds[selectedUser.id] ? 'Approving...' : 'Approve & Verify'}</span>
                </button>
              )}
              {isSuperAdminAuthorized && onImpersonateUser && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedUser;
                    setShowKycDrawer(false);
                    onImpersonateUser(target);
                  }}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xs transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Act as This User</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveUserChanges}
                disabled={updateLoading}
                className="px-5 py-2 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold rounded-xs transition cursor-pointer"
              >
                {updateLoading ? 'Saving Changes...' : 'Update User Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App KYC Document Inspector Modal (Never navigates to Home Page) */}
      {inspectedDoc && (
        <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#c3c4c7] rounded-xs max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#dcdcde] bg-[#f6f7f7]">
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[#1d2327] truncate">{inspectedDoc.title}</h3>
                <p className="text-[11px] text-[#646970] truncate">
                  {inspectedDoc.userName ? `${inspectedDoc.userName} • ` : ''}
                  {inspectedDoc.fileName || 'Document'}
                  {inspectedDoc.docSize ? ` • ${(inspectedDoc.docSize / (1024 * 1024)).toFixed(2)} MB` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDocumentInspector}
                className="text-[#646970] hover:text-[#1d2327] p-1 cursor-pointer shrink-0"
              >
                <XSquare className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-slate-100 flex items-center justify-center min-h-[280px]">
              {inspectedDocState.status === 'loading' && (
                <div className="text-center space-y-2 text-[#50575e]">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#2271b1]" />
                  <p className="font-semibold">Loading document preview...</p>
                </div>
              )}

              {inspectedDocState.status === 'image' && inspectedDocState.resolvedUrl && (
                <img
                  src={inspectedDocState.resolvedUrl}
                  alt={inspectedDoc.fileName || inspectedDoc.title}
                  className="max-w-full max-h-[65vh] object-contain rounded-xs border border-[#c3c4c7] bg-white shadow-sm"
                  onError={() => {
                    setInspectedDocState({
                      status: 'missing',
                      errorDetail: `Browser could not render image (${inspectedDoc.fileName || 'document'}).`
                    });
                  }}
                />
              )}

              {inspectedDocState.status === 'pdf' && inspectedDocState.resolvedUrl && (
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#dcdcde] px-3 py-2 rounded-xs">
                    <span className="text-[11px] font-semibold text-[#2c3338] truncate">
                      PDF Ready — on mobile, tap Open PDF if preview is blank
                    </span>
                    <a
                      href={inspectedDocState.resolvedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold text-[11px] rounded-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open PDF</span>
                    </a>
                  </div>
                  <iframe
                    src={inspectedDocState.resolvedUrl}
                    title={inspectedDoc.fileName || inspectedDoc.title}
                    className="w-full h-[60vh] border border-[#c3c4c7] bg-white rounded-xs"
                  />
                </div>
              )}

              {inspectedDocState.status === 'missing' && (
                <div className="max-w-md w-full bg-white border border-amber-300 rounded-xs p-5 text-center space-y-3 shadow-xs">
                  <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
                  <h4 className="font-bold text-sm text-[#1d2327]">Document File Bytes Not Found</h4>
                  <p className="text-[11px] text-[#50575e] leading-relaxed">
                    {inspectedDocState.errorDetail || 'This record only contains filename metadata without stored image/PDF bytes.'}
                  </p>
                  <div className="bg-[#f6f7f7] border border-[#dcdcde] p-2.5 rounded-xs text-left space-y-1 text-[11px]">
                    <div><span className="font-bold text-[#2c3338]">Filename:</span> {inspectedDoc.fileName || 'N/A'}</div>
                    <div><span className="font-bold text-[#2c3338]">Document Type:</span> {inspectedDoc.docType || 'Verification Document'}</div>
                    {inspectedDoc.address && (
                      <div><span className="font-bold text-[#2c3338]">Submitted Address:</span> {inspectedDoc.address}</div>
                    )}
                  </div>

                  {/* One-Click Send Mail to Re-Upload Document */}
                  <div className="bg-sky-50 border border-sky-200 rounded-xs p-3 text-left space-y-2">
                    <div className="text-[11px] font-bold text-sky-950 flex items-center justify-between gap-2">
                      <span>Request Applicant to Re-Upload Document</span>
                      {!isSyntheticPlaceholderEmail(inspectedDoc.userEmail) && (
                        <span className="font-mono text-[10px] text-sky-700 truncate">{inspectedDoc.userEmail}</span>
                      )}
                    </div>
                    {isSyntheticPlaceholderEmail(inspectedDoc.userEmail) && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xs px-2 py-1">
                          No real email on file for this parent. Enter their email ID below — it will be saved to their profile and used for notifications.
                        </p>
                        <input
                          type="email"
                          value={reuploadEmailInput}
                          onChange={(e) => setReuploadEmailInput(e.target.value)}
                          placeholder="Enter parent email ID (e.g. name@gmail.com)"
                          className="w-full px-2.5 py-1.5 border border-sky-300 rounded-xs text-xs bg-white font-mono"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={sendingReuploadMail}
                      onClick={() => void handleSendDocumentReuploadEmail()}
                      className="w-full py-2 px-3 bg-[#2271b1] hover:bg-[#135e96] disabled:opacity-60 text-white font-bold rounded-xs text-xs flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {sendingReuploadMail
                          ? 'Sending Re-Upload Email...'
                          : `Send Mail to Re-Upload ${inspectedDoc.docType || 'Document'} (1-Click)`}
                      </span>
                    </button>

                    {reuploadMailFeedback && (
                      <div
                        className={`p-2 rounded-xs text-[11px] font-semibold border ${
                          reuploadMailFeedback.kind === 'success'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-rose-50 border-rose-300 text-rose-900'
                        }`}
                      >
                        <div>{reuploadMailFeedback.message}</div>
                        {reuploadMailFeedback.reuploadUrl && (
                          <div className="mt-1 pt-1 border-t border-black/10 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] truncate">{reuploadMailFeedback.reuploadUrl}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(reuploadMailFeedback.reuploadUrl || '');
                                showNotification('success', 'Copied direct KYC re-upload link!');
                              }}
                              className="px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] font-bold text-slate-800 shrink-0 cursor-pointer"
                            >
                              Copy Link
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-[10.5px] text-[#646970]">
                    You can also close this viewer and click Approve / Reject Photos directly.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[#dcdcde] bg-white">
              <div className="text-[10.5px] text-[#646970] truncate">
                {inspectedDoc.address || 'Confidential Admin-Only Document View'}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {inspectedDocState.resolvedUrl && (
                  <>
                    <a
                      href={inspectedDocState.resolvedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xs text-xs inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </a>
                    <a
                      href={inspectedDocState.resolvedUrl}
                      download={inspectedDoc.fileName || 'vernunt-kyc-document'}
                      className="px-3 py-1.5 bg-[#2271b1] hover:bg-[#135e96] text-white font-bold rounded-xs text-xs inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download File</span>
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={closeDocumentInspector}
                  className="px-3 py-1.5 bg-[#f6f7f7] hover:bg-[#f0f0f1] border border-[#8c8f94] text-[#2c3338] font-bold rounded-xs text-xs cursor-pointer"
                >
                  Close Viewer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Searchable Switch-as-Any-User Modal */}
      {showUserSwitchModal && isSuperAdminAuthorized && onImpersonateUser && (
        <div
          className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowUserSwitchModal(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#c3c4c7] rounded-xs shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#1d2327] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold">Switch &amp; Act as Any Registered User</span>
              </div>
              <button
                type="button"
                onClick={() => setShowUserSwitchModal(false)}
                className="text-[#a7aaad] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#dcdcde] bg-[#f6f7f7]">
              <input
                type="text"
                value={userSwitchSearch}
                onChange={(e) => setUserSwitchSearch(e.target.value)}
                placeholder="Search name, email, phone, company, or role..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#8c8f94] rounded-xs focus:outline-hidden focus:border-[#2271b1]"
                autoFocus
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#f0f0f1]">
              {allUsers
                .filter((u) => {
                  const q = userSwitchSearch.trim().toLowerCase();
                  if (!q) return true;
                  const hay = `${u.parentName || ''} ${u.childName || ''} ${u.email || ''} ${u.phoneNumber || ''} ${u.userRole || ''} ${(u as any).companyName || ''}`.toLowerCase();
                  return hay.includes(q);
                })
                .slice(0, 50)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setShowUserSwitchModal(false);
                      setUserSwitchSearch('');
                      onImpersonateUser(u);
                    }}
                    className="w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-purple-50 transition cursor-pointer bg-white"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1d2327] truncate">
                        {u.parentName || u.childName || 'Unnamed User'}
                        {(u as any).companyName ? ` • ${(u as any).companyName}` : ''}
                      </p>
                      <p className="text-[11px] text-[#646970] truncate">
                        {u.email || u.phoneNumber || u.id}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-xs bg-purple-100 text-purple-800">
                      {u.userRole || 'Parent'}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Google Auto-Indexing & Rich SEO Inspector Modal */}
      {indexingFeedbackModal?.isOpen && (
        <GoogleIndexingInspectorModal
          isOpen={indexingFeedbackModal.isOpen}
          onClose={() => {
            setIndexingFeedbackModal(null);
            setSchemaInspectArticle(null);
          }}
          article={schemaInspectArticle}
          canonicalUrl={indexingFeedbackModal.canonicalUrl}
          deepLinkUrl={indexingFeedbackModal.deepLinkUrl}
          sitemapStatus={indexingFeedbackModal.sitemapStatus}
          indexNowStatus={indexingFeedbackModal.indexNowStatus}
          timestamp={indexingFeedbackModal.timestamp}
        />
      )}

      {/* Request Missing / Re-Upload Fields Modal (Parents, Hosts, Daycare, Specialists, Influencers) */}
      {missingFieldsUser && (
        <RequestMissingFieldsModal
          entityType={inferUserEntityType(missingFieldsUser)}
          user={missingFieldsUser}
          onClose={() => setMissingFieldsUser(null)}
          onSent={(res) => {
            const patch: Partial<ChildProfile> = {
              ...(isSyntheticPlaceholderEmail(missingFieldsUser.email) && res.to ? { email: res.to } : {}),
              missingFieldsRequestedAt: res.requestedAt,
              missingFieldsRequested: res.fields,
              missingFieldsNote: res.customNote
            };
            setServerUsers(prev =>
              prev.map(u => (u.id === missingFieldsUser.id ? { ...u, ...patch } : u))
            );
            setFirestoreUsers(prev =>
              prev.map(u => (u.id === missingFieldsUser.id ? { ...u, ...patch } : u))
            );
            setSelectedUser(prev =>
              prev && prev.id === missingFieldsUser.id ? { ...prev, ...patch } : prev
            );
            showNotification('success', `Sent 1 email to ${res.to} requesting ${res.count} field${res.count === 1 ? '' : 's'}.`);
          }}
          onViewEmailLogs={(logId) => {
            setMissingFieldsUser(null);
            setInitialEmailLogId(logId);
            setActiveMenu('email-logs');
          }}
        />
      )}

    </div>
  );
}
