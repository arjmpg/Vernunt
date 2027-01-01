import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { ChildProfile, VerificationStatus, LocationSharing, CommunityEvent, Booking, DaycarePlayhomeProfile, CareBookingRequest, CareBookingStatus } from './types.ts';
import { INITIAL_PLAYMATES, MOCK_EVENTS, INITIAL_DAYCARE_PLAYHOMES, INITIAL_CARE_BOOKINGS, MOCK_MARKETPLACE } from './data/mockData.ts';
import confetti from 'canvas-confetti';
import { auth, db, triggerGoogleSignIn, handleFirestoreError, OperationType, getGoogleAccessToken } from './utils/firebase.ts';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, getDocs, setDoc, onSnapshot, collection, query, limit } from 'firebase/firestore';
import { DICTIONARY, LANGUAGES, LanguageCode, getDictionary } from './utils/dictionary.ts';
import { createDailyRollingBackup } from './services/googleDriveBackup.ts';

import VernuntLogo from './components/VernuntLogo.tsx';
import LoadingScreen from './components/LoadingScreen.tsx';

// UI Sub components (Eagerly loaded core)
import LandingLoginGateway from './components/LandingLoginGateway.tsx';
const RegistrationHub = lazyWithRetry(() => import('./components/RegistrationHub.tsx'));
import PlaymateCard, { calculateMatchScore } from './components/PlaymateCard.tsx';
import { PlaymateDetailModal } from './components/PlaymateDetailModal.tsx';
import ChatPanel from './components/ChatPanel.tsx';
import EditProfileModal from './components/EditProfileModal.tsx';
import { recordParentMlFeedback, getParentMlState } from './utils/parentMlEngine.ts';
import { deduplicatePlaymates } from './utils/deduplicatePlaymates.ts';
import { filterActiveEvents } from './utils/eventExpiry.ts';
import { captureUserTelemetry } from './utils/telemetry.ts';
import { getRichMetaForPathOrTab, updatePageMetadata } from './utils/richLinkMeta.ts';

// Code-split heavy tab views for instant initial load and high performance
const TabLoadingFallback = () => (
  <div className="flex flex-col items-center justify-center min-h-[40vh] p-8 space-y-3 animate-fade-in">
    <div className="w-8 h-8 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
    <span className="text-xs font-bold text-slate-500">Loading view...</span>
  </div>
);

import { lazyWithRetry } from './utils/lazyWithRetry.ts';

const PlaydatePlanner = lazyWithRetry(() => import('./components/PlaydatePlanner.tsx'));
const EventsTab = lazyWithRetry(() => import('./components/EventsTab.tsx'));
const BusinessDashboard = lazyWithRetry(() => import('./components/BusinessDashboard.tsx'));
const AdminDashboard = lazyWithRetry(() => import('./components/AdminDashboard.tsx'));
const PortfoliosTab = lazyWithRetry(() => import('./components/PortfoliosTab.tsx'));
const ReferralPortal = lazyWithRetry(() => import('./components/ReferralPortal.tsx'));
const BillingPortal = lazyWithRetry(() => import('./components/BillingPortal.tsx'));
const KnowledgeHub = lazyWithRetry(() => import('./components/KnowledgeHub.tsx').then(m => ({ default: m.KnowledgeHub })));
const AffiliateDashboard = lazyWithRetry(() => import('./components/events/AffiliateDashboard.tsx'));
const DaycareSittingTab = lazyWithRetry(() => import('./components/DaycareSittingTab.tsx'));
const VernuntStore = lazyWithRetry(() => import('./components/store/VernuntStore.tsx').then(m => ({ default: m.VernuntStore })));
const VendorDashboard = lazyWithRetry(() => import('./components/vendor/VendorDashboard.tsx').then(m => ({ default: m.VendorDashboard })));
const HostDashboard = lazyWithRetry(() => import('./components/host/HostDashboard.tsx').then(m => ({ default: m.HostDashboard })));
const HelpCenterAndSopDesk = lazyWithRetry(() => import('./components/help/HelpCenterAndSopDesk.tsx').then(m => ({ default: m.HelpCenterAndSopDesk })));
const BangaloreParksHub = lazyWithRetry(() => import('./components/parks/BangaloreParksHub.tsx'));
const PartnerOnboardingPortal = lazyWithRetry(() => import('./components/partner/PartnerOnboardingPortal.tsx'));
const AdminPartnerApprovalsDesk = lazyWithRetry(() => import('./components/partner/AdminPartnerApprovalsDesk.tsx'));
const SwapRentPortal = lazyWithRetry(() => import('./components/swap/SwapRentPortal.tsx'));
import { FooterNavCarousel } from './components/navigation/FooterNavCarousel.tsx';
import { PortalAuthModal, PortalType } from './components/auth/PortalAuthModal.tsx';
import GlobalUniversalSearch from './components/GlobalUniversalSearch.tsx';

// Modal helpers
import ReportModal from './components/ReportModal.tsx';
import VerificationModal from './components/VerificationModal.tsx';
const AadhaarVerificationModal = lazyWithRetry(() => import('./components/AadhaarVerificationModal.tsx'));
import EmergencySOSModal from './components/EmergencySOSModal.tsx';
import { RazorpayStatusModal } from './components/payment/RazorpayStatusModal.tsx';
import { VernuntGuideChat } from './components/help/VernuntGuideChat.tsx';
import type { GuideActionId } from './data/vernuntGuideKnowledge.ts';
import LegalPolicyModal from './components/LegalPolicyModal.tsx';
import PrivacyAndDataModal, { DpdpModalTab } from './components/PrivacyAndDataModal.tsx';
import CookieConsentBanner from './components/CookieConsentBanner.tsx';
import ContactsPrivacyModal from './components/ContactsPrivacyModal.tsx';
import { syncContactsSilently } from './utils/contactsSync.ts';
import RoleSelectionModal from './components/RoleSelectionModal.tsx';
import ChildSafetyComplianceModal from './components/ChildSafetyComplianceModal.tsx';
import { ParentAuthModal } from './components/auth/ParentAuthModal.tsx';
import { ParentPlaytimePromptModal } from './components/auth/ParentPlaytimePromptModal.tsx';
import { isAdminUser, isPureEventHost } from './utils/authRoleHelpers.ts';
import { createPlayReviewerProfile, isPlayReviewerEmail } from './utils/playReviewerAccount.ts';
import { createUatParentProfile, isUatParentEmail } from './utils/uatParentAccount.ts';
import { PlaytimeLockedTabAuth } from './components/auth/PlaytimeLockedTabAuth.tsx';
import { PlaymatesKycGate } from './components/auth/PlaymatesKycGate.tsx';
import { PostKycPreferencesModal } from './components/auth/PostKycPreferencesModal.tsx';
import {
  hasVerifiedParentReferralPreview,
  isPlaymatesKycApproved,
  isPlaymatesKycPending,
} from './utils/expressSignupHelper.ts';
import { SubHeaderPillsCarousel } from './components/navigation/SubHeaderPillsCarousel.tsx';
import ProximityAlertToast, { ProximityAlert, playSubtleProximityChime } from './components/ProximityAlertToast.tsx';
import { getSafeChildAreaName } from './utils/childSafetyFilter.ts';
const EventDynamicQrPassModal = lazyWithRetry(() => import('./components/events/EventDynamicQrPassModal.tsx'));
const EventOrganizerCheckInStation = lazyWithRetry(() => import('./components/events/EventOrganizerCheckInStation.tsx'));
const EventBuyerRegistrationModal = lazyWithRetry(() => import('./components/events/EventBuyerRegistrationModal.tsx'));
import { logProductSearch } from './data/productSearchAnalytics.ts';
import ActivityFeedWidget from './components/ActivityFeedWidget.tsx';
import SyncOutboxDrawer, { SyncStatusBadge } from './components/SyncOutboxDrawer.tsx';
const KannadaVoiceAgentModal = lazyWithRetry(() => import('./components/voice/KannadaVoiceAgentModal.tsx').then(m => ({ default: m.KannadaVoiceAgentModal })));
import { ContactUsModal } from './components/ContactUsModal.tsx';
const InstagramFlyerModal = lazyWithRetry(() => import('./components/influencer/InstagramFlyerModal.tsx'));
import { 
  queueConnectionRequest, 
  queueAcceptConnection, 
  queueCareBooking, 
  queueCareStatusUpdate 
} from './utils/syncOutbox.ts';
import { checkAndCompleteEmailLinkSignIn, dispatchEmailNotification } from './utils/firebaseEmailAuth.ts';

// Vernunt Carousel Dashboard, Groups, Tracker, Community & Security features
import PlaymateCarouselDashboard from './components/PlaymateCarouselDashboard.tsx';
import VernuntHomepage, { POPULAR_LOCALITIES } from './components/home/VernuntHomepage.tsx';
import { SoftCategoryNavHeader } from './components/common/SoftCategoryNavHeader.tsx';
import {
  buildPlaytimeSoftCategories,
  PLAYTIME_QUICK_FILTER_SUBCATEGORIES,
  type PlaytimeSoftTabId,
} from './data/categoryThemes.tsx';
import {
  autoDetectUserLocality,
  saveLocalityPreference,
  BANGALORE_LOCALITIES_GPS,
  OTHER_INDIAN_CITIES,
  isBangaloreLocation,
  reportNonBangaloreVisit,
  LocalityItem,
} from './utils/geolocation.ts';
import HomeDashboardFeed from './components/home/HomeDashboardFeed.tsx';
import UnifiedExploreHub from './components/explore/UnifiedExploreHub.tsx';
import FamilyProfileHub from './components/profile/FamilyProfileHub.tsx';
const VernuntGroupsHub = React.lazy(() => import('./components/groups/VernuntGroupsHub.tsx').then(m => ({ default: m.VernuntGroupsHub })));
const VernuntPagesFeed = React.lazy(() => import('./components/blog/VernuntPagesFeed.tsx').then(m => ({ default: m.VernuntPagesFeed })));
const CommunityHostingHub = React.lazy(() => import('./components/community/CommunityHostingHub.tsx').then(m => ({ default: m.CommunityHostingHub })));
import { ProfilePrivacyModal } from './components/profile/ProfilePrivacyModal.tsx';
import { VernuntAppGuideModal } from './components/guide/VernuntAppGuideModal.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { AndroidPlayStoreModal } from './components/AndroidPlayStoreModal.tsx';
import { IosAppInstallModal } from './components/IosAppInstallModal.tsx';
import { AndroidDownloadBanner } from './components/AndroidDownloadBanner.tsx';
const GoogleSearchConsoleAndMerchantModal = React.lazy(() => import('./components/seo/GoogleSearchConsoleAndMerchantModal.tsx').then(m => ({ default: m.GoogleSearchConsoleAndMerchantModal })));
import PushNotificationModal from './components/notifications/PushNotificationModal.tsx';
import ForegroundPushToast from './components/notifications/ForegroundPushToast.tsx';
import { registerServiceWorkerForFCM } from './utils/fcmMessaging.ts';
import WalletModal from './components/WalletModal.tsx';
import { getStoredWallet } from './utils/walletStorage.ts';
import { UserWallet } from './types.ts';
import { LegalPolicyTab } from './components/LegalPolicyModal.tsx';
import { isAuthorizedSystemAdmin } from './utils/security.ts';
import { sendAdminKycPendingNotification } from './utils/notifications.ts';
import { OptionalChunkErrorBoundary } from './components/ErrorBoundary.tsx';
const AdminVisualPageEditor = React.lazy(() =>
  import('./components/admin/visual/AdminVisualPageEditor.tsx')
    .then(m => ({ default: m.AdminVisualPageEditor }))
    .catch(async () => {
      await new Promise(r => setTimeout(r, 800));
      return import('./components/admin/visual/AdminVisualPageEditor.tsx')
        .then(m => ({ default: m.AdminVisualPageEditor }));
    })
);
import { PageCustomBlocksSection } from './components/admin/visual/PageCustomBlocksSection.tsx';
import { AboutUsModal } from './components/about/AboutUsModal.tsx';
import { AboutUsTab } from './components/about/AboutUsTab.tsx';
import UniversalSocialShareModal, { PLATFORM_SHAREABLE_LINKS, ShareableItem } from './components/social/UniversalSocialShareModal.tsx';
import { AdminRoleSwitcherBar, type AdminViewAsRole } from './components/admin/AdminRoleSwitcherBar.tsx';

// Icons
import { 
  Navigation, MessageSquare, CalendarRange, 
  Award, Shield, ShieldAlert, Sparkles, LogOut, Info,
  SlidersHorizontal, Search, RotateCcw, HelpCircle, Check, MapPin,
  ExternalLink, Briefcase, User, Edit3, ShieldCheck, Users,
  Bell, BellRing, X, Radio, Gift, Menu, Zap, ShoppingBag, UserCheck, Bookmark, Clock,
  Smartphone, EyeOff, Lock, BookOpen, Share2, QrCode, ScanLine, Baby, ArrowRight, Loader2,
  Fingerprint, Download, Apple, Coins, Compass, Wallet, Plus, Globe, Trees, Home, Key, ChevronDown,
  Copy, MessageCircle, Twitter, Facebook, Linkedin, Instagram, Send, Mail, School, ArrowLeftRight,
  CheckCircle2
} from 'lucide-react';
import { getHaversineDistance, getProximityBadge } from './utils/distance.ts';
import { calculateTrustScore } from './utils/trustScore.ts';
import { captureAffiliateFromUrl } from './utils/affiliate.ts';
import {
  PendingDeepLinkCoupon,
  getPendingDeepLinkCoupon,
  setPendingDeepLinkCoupon,
  clearPendingDeepLinkCoupon,
  validateCouponOnServer,
} from './utils/couponRewardsApi.ts';

// Toggle to true when ready to re-enable Crèches / Daycares on the front end
const ENABLE_CRECHES_UI = false;

export interface TabDefinition {
  id: string;
  label: string;
  shortLabel?: string;
  icon: any;
  category: 'play' | 'learning' | 'finance' | 'tools';
  description: string;
  badge?: string;
  isPopular?: boolean;
}

const TAB_DEFINITIONS: TabDefinition[] = [
  // 1. Core Destinations
  { 
    id: 'home', 
    label: 'Home Discovery Feed', 
    shortLabel: 'Home', 
    icon: Home, 
    category: 'play',
    description: 'Personalized family feed, nearby playmates, 140+ Bangalore parks & weekend events',
    isPopular: true
  },
  { 
    id: 'explore', 
    label: 'Explore & Search', 
    shortLabel: 'Explore', 
    icon: Compass, 
    category: 'learning',
    description: 'Unified search across Montessori toys, swap/rent, events, parks & child care guides',
    isPopular: true
  },
  { 
    id: 'radar', 
    label: 'Playtime Connect', 
    shortLabel: 'Playtime', 
    icon: Navigation, 
    category: 'play',
    description: 'Find verified nearby kids, filter by distance radius & explore Bangalore parks & playtime connect',
    badge: 'Popular',
    isPopular: true
  },
  { 
    id: 'groups', 
    label: '🌸 Vernunt Groups', 
    shortLabel: 'Vernunt Groups', 
    icon: Users, 
    category: 'play',
    description: 'School circles, society parent squads & hobby interest groups',
    badge: 'Community'
  },
  { 
    id: 'community', 
    label: '☕ Community Hosting', 
    shortLabel: 'Community Hosting', 
    icon: CalendarRange, 
    category: 'play',
    description: 'Host or join park playdates, potlucks, and weekend parent coffee meets'
  },
  { 
    id: 'pages', 
    label: '📖 Vernunt Pages & Pods', 
    shortLabel: 'Pages', 
    icon: Radio, 
    category: 'play',
    description: 'Neighborhood parent blogs, activity guides & passion pods'
  },
  { 
    id: 'planner', 
    label: 'Playdate Planner', 
    shortLabel: 'Planner', 
    icon: CalendarRange, 
    category: 'play',
    description: 'Schedule, sync timings, and send digital playdate invitations'
  },
  { 
    id: 'chat', 
    label: 'Chat Messenger', 
    shortLabel: 'Chat Messengers', 
    icon: MessageSquare, 
    category: 'play',
    description: 'Private encrypted messaging with matched neighborhood parents',
    isPopular: true
  },

  // 3. Learning & Activities
  { 
    id: 'events', 
    label: 'Events, Classes & Workshops', 
    shortLabel: 'Events', 
    icon: Sparkles, 
    category: 'learning',
    description: 'Weekend creative workshops, sports coaching, science camps & fun classes',
    badge: 'Events 🎪',
    isPopular: true
  },
  { 
    id: 'knowledge', 
    label: '1000+ Child Care Guides', 
    shortLabel: '1000+ Guides', 
    icon: BookOpen, 
    category: 'learning',
    description: 'Evidence-based parenting guides, milestone tips & behavioral advice',
    badge: '1000+ Guides'
  },

  // 4. Family Finance & Perks
  { 
    id: 'store', 
    label: '🛍️ Vernunt Store', 
    shortLabel: 'Store', 
    icon: ShoppingBag, 
    category: 'finance',
    description: 'Verified Montessori toys, STEM activities & child-safe learning gear',
    badge: 'Shop'
  },
  { 
    id: 'billing', 
    label: 'Kids Connect VIP Club', 
    shortLabel: '👑 VIP Club', 
    icon: Sparkles, 
    category: 'finance',
    description: 'Priority proximity matching, verified parent badge & exclusive perks',
    badge: '👑 VIP'
  },
  { 
    id: 'referrals', 
    label: 'Refer & Earn Free Access', 
    shortLabel: 'Refer & Earn', 
    icon: Gift, 
    category: 'finance',
    description: 'Gift free VIP months to school friends & earn rewards when they join',
    badge: 'Free 🎁'
  },
  { 
    id: 'affiliate', 
    label: 'Affiliate Partner Hub', 
    shortLabel: 'Affiliate', 
    icon: Share2, 
    category: 'finance',
    description: 'Partner with Vernunt to earn revenue by introducing trusted parenting products'
  },

  // 5. Tools, Safety & Admin
  { 
    id: 'portfolio', 
    label: 'Milestone Portfolio & Vault', 
    shortLabel: 'Milestones', 
    icon: Award, 
    category: 'tools',
    description: 'Playground achievements, certificates & family playdate preferences',
    badge: 'Safe'
  },
  { 
    id: 'business', 
    label: 'Business & Organizer Hub', 
    shortLabel: 'Organizer', 
    icon: Briefcase, 
    category: 'tools',
    description: 'Manage class listings, clinics, ticket bookings, and attendee check-ins'
  },
  { 
    id: 'profile', 
    label: 'Family Profile & Vault', 
    shortLabel: 'Profile', 
    icon: User, 
    category: 'tools',
    description: 'Parent profile, child accounts, encrypted safety records, and bookings'
  },
  { 
    id: 'admin', 
    label: 'Vernunt Control Center', 
    shortLabel: 'Vernunt Console', 
    icon: Shield, 
    category: 'tools',
    description: 'Platform verification queues, system health, security audit & banners'
  }
];

export const DEFAULT_TABS_CONFIG: { [key: string]: 'header' | 'side' } = {
  home: 'header',
  explore: 'header',
  radar: 'header',
  events: 'header',
  profile: 'side',
  chat: 'header',
  groups: 'side',
  community: 'side',
  pages: 'side',
  tracker: 'side',
  store: 'side',
  knowledge: 'side',
  billing: 'side',
  planner: 'side',
  referrals: 'side',
  affiliate: 'side',
  portfolio: 'side',
  business: 'side',
  admin: 'side'
};

export interface CachedAuthSession {
  uid: string;
  userRole: 'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Admin';
  userProfile: ChildProfile;
  cachedAt: number;
}

export const AUTH_SESSION_KEY = 'vernunt_auth_session';

export const isDemoOrGuestId = (id?: string): boolean => {
  if (!id) return false;
  return id === 'playground-user' || id === 'guest-explorer' || id.startsWith('demo-') || id.startsWith('guest-');
};

export const getInitialCachedSession = (): CachedAuthSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    const rawSession = localStorage.getItem(AUTH_SESSION_KEY);
    if (rawSession) {
      const parsed: CachedAuthSession = JSON.parse(rawSession);
      if (parsed && parsed.uid && parsed.userProfile) {
        if (isDemoOrGuestId(parsed.uid) || isDemoOrGuestId(parsed.userProfile.id)) {
          return null;
        }
        return parsed;
      }
    }
    // Fallback: check active or last logged in user profile cache
    const lastUid = localStorage.getItem('vernunt_active_user_id') || localStorage.getItem('vernunt_last_logged_in_user');
    if (lastUid && !isDemoOrGuestId(lastUid)) {
      const rawProfile = localStorage.getItem('vernunt_cached_profile_' + lastUid);
      if (rawProfile) {
        const parsedProfile: ChildProfile = JSON.parse(rawProfile);
        if (parsedProfile && parsedProfile.id && !isDemoOrGuestId(parsedProfile.id)) {
          const role = (parsedProfile.userRole as any) || 'Parent';
          return {
            uid: parsedProfile.id,
            userRole: role,
            userProfile: parsedProfile,
            cachedAt: Date.now()
          };
        }
      }
    }
  } catch (e) {
    console.debug('[Auth Cache Initializer] Note:', e);
  }
  return null;
};

export const persistAuthSession = (profile: ChildProfile, role?: 'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Admin') => {
  if (!profile || !profile.id || isDemoOrGuestId(profile.id)) return;
  const effectiveRole = role || profile.userRole || 'Parent';
  const sessionObj: CachedAuthSession = {
    uid: profile.id,
    userRole: effectiveRole,
    userProfile: profile,
    cachedAt: Date.now()
  };
  try {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(sessionObj));
    localStorage.setItem('vernunt_cached_profile_' + profile.id, JSON.stringify(profile));
    localStorage.setItem('vernunt_active_user_id', profile.id);
  } catch (err) {
    console.debug('[Auth Cache Persist] Storage note:', err);
  }

  // Keep user profile backed up and synchronized to Firestore cloud database
  try {
    setDoc(doc(db, 'users', profile.id), profile, { merge: true }).catch(() => {});
  } catch {
    // ignore
  }
};

export const clearAuthSession = () => {
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem('vernunt_active_user_id');
  } catch (err) {
    console.debug('[Auth Cache Clear] Storage note:', err);
  }
};

export default function App() {
  const initialSession = React.useMemo(() => getInitialCachedSession(), []);

  // Interactive loading screens states (default false so cached users render instantly)
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingTitle, setLoadingTitle] = useState<string>('Booting Workspace...');

  // Navigation & User session states with instant cache hydration
  const [userProfile, setUserProfile] = useState<ChildProfile | null>(() => initialSession?.userProfile || null);
  const [userRole, setUserRole] = useState<'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Admin'>(() => initialSession?.userRole || 'Parent');

  // Fallback guest profile to allow non-logged-in users full exploration across features
  const guestProfile: ChildProfile = React.useMemo(() => ({
    id: 'guest-explorer',
    parentName: 'Guest Parent',
    childName: 'Child Explorer',
    childAge: 5,
    gender: 'Other',
    location: 'Bangalore, India',
    interests: ['Outdoor Play', 'Learning', 'Creative Arts'],
    bio: 'Exploring Vernunt Parent Community & Child Future Hub',
    isVerified: false,
    verificationStatus: 'Unverified',
    userRole: 'Parent',
    createdAt: new Date().toISOString(),
    subscriptionPlan: 'Free',
    phoneNumber: '9876543210'
  }), []);

  const isSuperAdmin = Boolean(
    isAuthorizedSystemAdmin(auth.currentUser?.email || userProfile?.email, userProfile?.userRole || userRole, userProfile?.id)
  );
  // Strictly Admin-only preview switcher state (never honored for non-admin accounts, never mutates real auth/role)
  const [adminViewAs, setAdminViewAs] = useState<AdminViewAsRole>(() => {
    if (typeof window === 'undefined') return 'admin';
    try {
      const saved = sessionStorage.getItem('vernunt_admin_view_as');
      if (saved === 'host' || saved === 'vendor' || saved === 'parent') return saved;
    } catch {
      // ignore storage errors
    }
    return 'admin';
  });
  const [adminImpersonatedUser, setAdminImpersonatedUser] = useState<ChildProfile | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('vernunt_admin_impersonated_user');
      if (saved) return JSON.parse(saved) as ChildProfile;
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const activeImpersonatedUser: ChildProfile | null = isSuperAdmin ? adminImpersonatedUser : null;
  const actingUserProfile: ChildProfile | null = activeImpersonatedUser || userProfile;
  const effectiveProfile = actingUserProfile || guestProfile;
  const activeAdminViewAs: AdminViewAsRole = isSuperAdmin ? adminViewAs : 'admin';
  const showAdminChrome = isSuperAdmin && activeAdminViewAs === 'admin' && !activeImpersonatedUser;
  const handleSwitchRoleView = useCallback((nextRole: AdminViewAsRole) => {
    if (!isSuperAdmin) return;
    setAdminViewAs(nextRole);
    if (nextRole === 'admin') {
      setAdminImpersonatedUser(null);
    }
    try {
      if (nextRole === 'admin') {
        sessionStorage.removeItem('vernunt_admin_view_as');
        sessionStorage.removeItem('vernunt_admin_impersonated_user');
      } else {
        sessionStorage.setItem('vernunt_admin_view_as', nextRole);
      }
    } catch {
      // ignore storage errors
    }
    setAppMode('dashboard');
    if (nextRole === 'admin') {
      setActiveTab('admin');
      window.history.pushState({}, '', '/admin');
    } else if (nextRole === 'host') {
      setActiveTab('host');
      window.history.pushState({}, '', '/host');
    } else if (nextRole === 'vendor') {
      setActiveTab('vendor');
      window.history.pushState({}, '', '/vendor');
    } else {
      setActiveTab('radar');
      window.history.pushState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isSuperAdmin]);

  const handleImpersonateUser = useCallback((targetUser: ChildProfile) => {
    if (!isSuperAdmin || !targetUser?.id) return;
    setAdminImpersonatedUser(targetUser);
    const role = String(targetUser.userRole || 'Parent');
    let nextRoleView: AdminViewAsRole = 'parent';
    let nextTab: 'host' | 'vendor' | 'care' | 'portfolio' | 'profile' = 'profile';
    let nextPath = '/profile';
    if (role === 'Event Organizer' || targetUser.isApprovedEventHost || targetUser.hostApprovalStatus === 'pending' || targetUser.hostApprovalStatus === 'approved') {
      nextRoleView = 'host';
      nextTab = 'host';
      nextPath = '/host';
    } else if (role === 'Vendor') {
      nextRoleView = 'vendor';
      nextTab = 'vendor';
      nextPath = '/vendor';
    } else if (role === 'Daycare Center') {
      nextRoleView = 'parent';
      nextTab = 'care';
      nextPath = '/care';
    } else if (role === 'Portfolio Professional') {
      nextRoleView = 'parent';
      nextTab = 'portfolio';
      nextPath = '/portfolio';
    }
    setAdminViewAs(nextRoleView);
    try {
      sessionStorage.setItem('vernunt_admin_view_as', nextRoleView);
      // Store compact clone so sessionStorage quota is never blown by huge data URLs
      const compactClone = { ...targetUser };
      delete (compactClone as any).aadhaarDocUrl;
      delete (compactClone as any).childBirthCertUrl;
      sessionStorage.setItem('vernunt_admin_impersonated_user', JSON.stringify(compactClone));
    } catch {
      // ignore storage errors
    }
    setAppMode('dashboard');
    setActiveTab(nextTab);
    window.history.pushState({}, '', nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isSuperAdmin]);
  const [appMode, setAppMode] = useState<'landing' | 'register' | 'dashboard'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('mode') === 'register' || params.get('tab') === 'register') {
          return 'register';
        }
      } catch (err) {
        console.warn('URL parsing fallback', err);
      }
    }
    return 'dashboard';
  });
  const [activeTab, setActiveTab] = useState<
    'home' | 'explore' | 'radar' | 'events' | 'profile' | 'parks' | 'chat' | 'planner' | 
    'knowledge' | 'business' | 'portfolio' | 'admin' | 
    'referrals' | 'billing' | 'affiliate' | 'store' | 
    'groups' | 'community' | 'pages' | 'swap_rent' |
    'vendor' | 'host' | 'care' | 'help' | 'about'
  >(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const path = window.location.pathname.toLowerCase();
        if (params.get('portal') === 'admin' || params.get('tab') === 'admin' || path.startsWith('/admin')) {
          return 'admin';
        }
        if (params.get('tab') === 'about' || path.startsWith('/about') || params.get('page') === 'about') {
          return 'about';
        }
        if (params.get('tab') === 'home' || path.startsWith('/home')) {
          return 'home';
        }
        if (params.get('tab') === 'explore' || path.startsWith('/explore') || path.startsWith('/discovery')) {
          return 'explore';
        }
        if (params.get('tab') === 'profile' || path.startsWith('/profile')) {
          return 'profile';
        }
        if (params.get('portal') === 'vendor' || params.get('tab') === 'vendor' || path.startsWith('/vendor') || path.startsWith('/vendors')) {
          return 'vendor';
        }
        if (params.get('portal') === 'host' || params.get('portal') === 'hosts' || params.get('tab') === 'host' || params.get('tab') === 'hosts' || path.startsWith('/host') || path.startsWith('/hosts')) {
          return 'host';
        }
        if (ENABLE_CRECHES_UI && (params.get('portal') === 'care' || params.get('tab') === 'care' || params.get('tab') === 'creches' || path.startsWith('/care') || path.startsWith('/creches') || path.startsWith('/creche'))) {
          return 'care';
        }
        if (ENABLE_CRECHES_UI && (params.get('tab') === 'daycare' || path.startsWith('/daycare'))) {
          return 'explore';
        }
        if (params.get('tab') === 'parks' || path.startsWith('/parks') || path.startsWith('/park')) {
          return 'radar';
        }
        if (params.get('tab') === 'help' || params.get('tab') === 'sop' || path.startsWith('/help') || path.startsWith('/sop')) {
          return 'help';
        }
        if (
          params.get('tab') === 'store' ||
          params.get('tab') === 'shop' ||
          Boolean(params.get('product')) ||
          path.startsWith('/store') ||
          path.startsWith('/product/') ||
          path.startsWith('/bengaluru/')
        ) {
          return 'store';
        }
        if (
          params.get('tab') === 'swap_rent' ||
          params.get('tab') === 'swap' ||
          Boolean(params.get('swap')) ||
          path.startsWith('/swap-rent') ||
          path.startsWith('/swap')
        ) {
          return 'swap_rent';
        }
        if (params.get('tab') === 'events' || params.get('event') || params.get('eventId') || path.startsWith('/events')) {
          return 'events';
        }
      } catch (err) {
        console.warn('URL parsing fallback', err);
      }
    }
    if (initialSession?.userRole === 'Event Organizer') return 'host';
    return 'home';
  });

  // Playmate Sub-Category: "Nearby Playmates", "Parks & Play", or "Playdate Planner"
  const [playmateSubCategory, setPlaymateSubCategory] = useState<'playmates' | 'parks' | 'planner'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const path = window.location.pathname.toLowerCase();
        if (params.get('tab') === 'parks' || path.startsWith('/parks') || path.startsWith('/park') || params.get('sub') === 'parks') {
          return 'parks';
        }
        if (params.get('tab') === 'planner' || params.get('sub') === 'planner') {
          return 'planner';
        }
      } catch (e) {
        console.warn('URL sub-category parsing note:', e);
      }
    }
    return 'playmates';
  });

  // Portal Authentication State for Vendor and Daycare Portals (Host portal /host renders its own dedicated HostAuthGate directly)
  const [portalAuthModalState, setPortalAuthModalState] = useState<{
    isOpen: boolean;
    portalType: PortalType;
  }>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const portalParam = params.get('portal');
      if (path.startsWith('/vendor') || portalParam === 'vendor') {
        const hasSession = !!localStorage.getItem('vernunt_auth_vendor_session');
        return { isOpen: !hasSession, portalType: 'vendor' };
      }
      if (path.startsWith('/care') || portalParam === 'care') {
        const hasSession = !!localStorage.getItem('vernunt_auth_care_session');
        return { isOpen: !hasSession, portalType: 'care' };
      }
    }
    return { isOpen: false, portalType: 'vendor' };
  });

  const handleOpenPortal = (portal: PortalType) => {
    if (portal === 'host') {
      // Dedicated Event Host Login & Sign-Up lives directly on app.vernunt.com/host
      setPortalAuthModalState({ isOpen: false, portalType: 'host' });
      setActiveTab('host');
      setAppMode('dashboard');
      window.history.pushState({}, '', '/host');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const hasSession = !!localStorage.getItem(`vernunt_auth_${portal}_session`);
    if (!hasSession && !userProfile) {
      setPortalAuthModalState({ isOpen: true, portalType: portal });
    } else {
      setActiveTab(portal as any);
      setAppMode('dashboard');
      window.history.pushState({}, '', `/${portal}`);
    }
  };

  const handlePortalAuthSuccess = (profile: ChildProfile, portal: PortalType) => {
    setUserProfile(profile);
    setAppMode('dashboard');
    setActiveTab(portal as any);
    window.history.pushState({}, '', `/${portal}`);
  };
  const [isSideMenuOpen, setIsSideMenuOpen] = useState<boolean>(false);
  const [drawerCategory, setDrawerCategory] = useState<'all' | 'play' | 'learning' | 'finance' | 'tools'>('all');
  const [drawerSearchQuery, setDrawerSearchQuery] = useState<string>('');
  const [isDrawerToolsExpanded, setIsDrawerToolsExpanded] = useState<boolean>(false);
  const [showProfilePrivacyModal, setShowProfilePrivacyModal] = useState<boolean>(false);
  const [showAppGuideModal, setShowAppGuideModal] = useState<boolean>(false);
  const [showAndroidPlayStoreModal, setShowAndroidPlayStoreModal] = useState<boolean>(false);
  const [showIosAppModal, setShowIosAppModal] = useState<boolean>(false);
  const [selectedLocality, setSelectedLocality] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const areaMatch = window.location.pathname.toLowerCase().match(/^\/bengaluru\/([^/?#]+)/);
        if (areaMatch) {
          const areaSlug = decodeURIComponent(areaMatch[1]).replace(/-/g, ' ');
          const matchedLoc = POPULAR_LOCALITIES.find(
            (l) => l.name.toLowerCase() === areaSlug || l.id.toLowerCase() === areaMatch[1]
          );
          if (matchedLoc) return { ...matchedLoc, detectionMethod: 'manual' as const };
        }
      }
      const saved = localStorage.getItem('vernunt_user_locality');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.debug('Locality load error:', e);
    }
    return POPULAR_LOCALITIES[0];
  });
  const [showLocationPicker, setShowLocationPicker] = useState<boolean>(false);
  const [isLocalityDetecting, setIsLocalityDetecting] = useState<boolean>(false);
  const [showGlobalSearchOverlay, setShowGlobalSearchOverlay] = useState<boolean>(false);

  // Auto-capture GPS location on initial boot for this app and app.vernunt.com
  useEffect(() => {
    const handleLocalityChanged = (e: any) => {
      if (e.detail) {
        setSelectedLocality(e.detail);
      }
    };
    window.addEventListener('vernunt-locality-changed', handleLocalityChanged);

    // Auto-detect real user location on initial site open (GPS with IP fallback)
    // and record non-Bangalore visitor location log automatically
    const runInitialLocationDetect = async () => {
      try {
        const saved = localStorage.getItem('vernunt_user_locality');
        const parsed = saved ? (JSON.parse(saved) as LocalityItem) : null;
        if (parsed && parsed.detectionMethod === 'manual') {
          if (!isBangaloreLocation(parsed)) {
            void reportNonBangaloreVisit(parsed, { source: 'site_open' });
          }
          return;
        }
        const captured = await autoDetectUserLocality();
        if (captured) {
          setSelectedLocality(captured);
          if (!isBangaloreLocation(captured)) {
            void reportNonBangaloreVisit(captured, { source: 'site_open' });
          }
        } else if (parsed && !isBangaloreLocation(parsed)) {
          void reportNonBangaloreVisit(parsed, { source: 'site_open' });
        }
      } catch {
        const captured = await autoDetectUserLocality();
        if (captured) {
          setSelectedLocality(captured);
          if (!isBangaloreLocation(captured)) {
            void reportNonBangaloreVisit(captured, { source: 'site_open' });
          }
        }
      }
    };
    void runInitialLocationDetect();

    // Auto-complete one-click Email Sign-In link authentication if user opened link from inbox
    checkAndCompleteEmailLinkSignIn((user) => {
      if (user?.email && handleSelectGoogleAccountRef.current) {
        void handleSelectGoogleAccountRef.current({
          email: user.email,
          displayName: user.displayName || 'Parent',
          role: user.role || 'Parent'
        });
      }
      triggerToast(`✓ Welcome back! Signed in securely via email link (${user.email || 'Parent'}).`, "Email Verified");
    });

    return () => {
      window.removeEventListener('vernunt-locality-changed', handleLocalityChanged);
    };
  }, []);

  // Open-access Knowledge Base state for unregistered/guest users
  const [isGuestViewingKnowledge, setIsGuestViewingKnowledge] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      const guide = params.get('guide') || params.get('article') || params.get('slug');
      const path = window.location.pathname;
      return tab === 'knowledge' || !!guide || path.startsWith('/knowledge') || path.startsWith('/guide');
    } catch {
      return false;
    }
  });
  const [guestKnowledgeSlug, setGuestKnowledgeSlug] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      const params = new URLSearchParams(window.location.search);
      const guide = params.get('guide') || params.get('article') || params.get('slug');
      const path = window.location.pathname;
      if (guide) return guide;
      if (path.startsWith('/knowledge/') || path.startsWith('/guide/')) {
        return path.split('/')[2] || undefined;
      }
    } catch (e) {
      console.debug('Failed to parse initial knowledge slug:', e);
    }
    return undefined;
  });

  // Multilingual localization state
  const [language, setLanguage] = useState<LanguageCode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vernunt_language_pref') as LanguageCode;
      if (saved && DICTIONARY[saved]) return saved;
    }
    return 'en';
  });

  const t = getDictionary(language);

  const changeLanguage = (newLang: LanguageCode) => {
    setLanguage(newLang);
    try {
      localStorage.setItem('vernunt_language_pref', newLang);
    } catch (e) {
      console.debug('Language save note:', e);
    }
  };

  const [isOffline, setIsOffline] = useState<boolean>(() => typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [isOutboxDrawerOpen, setIsOutboxDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Ensure active tab is centered in mobile view so it is never hidden or blocked by 'Explore All'
  useEffect(() => {
    if (activeTab && typeof window !== 'undefined') {
      const activeBtn = document.getElementById(`mob-btn-${activeTab}`);
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
      // Keep browser tab title & OpenGraph link previews synced with the current section
      updatePageMetadata(getRichMetaForPathOrTab(window.location.pathname, activeTab));
    }
  }, [activeTab]);

  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [authErrorMessage, setAuthErrorMessage] = useState<string>('');
  const [suggestedRegisterRole, setSuggestedRegisterRole] = useState<'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Influencer'>('Parent');
  const [openEventWizardOnMount, setOpenEventWizardOnMount] = useState<boolean>(false);

  // Dynamic Navigation Tab Placements configured via Admin & Firestore
  const [tabsConfig, setTabsConfig] = useState<{ [key: string]: 'header' | 'side' }>(DEFAULT_TABS_CONFIG);

  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, 'system_config', 'tabs'), (docSnap) => {
        if (docSnap.exists() && docSnap.data()?.placements) {
          setTabsConfig(prev => ({ ...prev, ...docSnap.data()!.placements }));
        }
      }, (err) => console.debug("Tabs placement listener note:", err));
      return () => unsub();
    } catch (e) {
      console.debug("Tabs config init note:", e);
    }
  }, []);

  // Top Header Tabs:
  const primaryHeaderTabIds = useMemo(() => {
    return ['home', 'explore', 'radar', 'events', 'groups', 'chat'];
  }, []);

  // Bottom Footer Navigation Carousel Tabs (Home, Playtime, Events, Shop, Swap/Rent, Profile):
  const bottomNavTabs = useMemo(() => {
    return [
      { id: 'home', label: 'Home', icon: Home },
      { id: 'radar', label: 'Playtime', icon: Baby },
      { id: 'events', label: 'Events', icon: Sparkles },
      { id: 'store', label: 'Shop', icon: ShoppingBag },
      { id: 'swap_rent', label: 'Swap/Rent', icon: ArrowLeftRight },
      { id: 'profile', label: 'Profile', icon: User },
      ...(ENABLE_CRECHES_UI ? [{ id: 'care', label: 'Crèches', icon: School }] : []),
    ];
  }, []);

  // Role selection popup state for unregistered users post-verification
  const [showRoleSelectModal, setShowRoleSelectModal] = useState<boolean>(false);
  const [pendingAuthUser, setPendingAuthUser] = useState<{ 
    email?: string; 
    phone?: string; 
    uid?: string;
    displayName?: string;
    photoURL?: string;
  } | null>(null);
  const [pendingRegisterDetails, setPendingRegisterDetails] = useState<{
    phone?: string;
    email?: string;
    phoneVerified?: boolean;
    emailVerified?: boolean;
    parentName?: string;
    photoUrl?: string;
  }>({});

  // Track the current application mode using a reference to avoid stale closures in Auth synchronize effect.
  const appModeRef = React.useRef(appMode);
  useEffect(() => {
    appModeRef.current = appMode;
  }, [appMode]);

  // Remember the originating page (Swap/Rent, Shop, Events, etc.) when user initiates Login or Sign Up
  const POST_AUTH_RETURN_TAB_KEY = 'vernunt_post_auth_return_tab';
  const PRESERVABLE_RETURN_TABS = React.useMemo(
    () =>
      new Set<string>([
        'swap_rent',
        'store',
        'events',
        'home',
        'groups',
        'community',
        'knowledge',
        'parks',
        'explore',
        'profile',
        'pages',
        'care',
        'vendor',
        'host',
      ]),
    []
  );
  const activeTabRef = React.useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const postAuthReturnTabRef = React.useRef<string | null>(null);
  const capturePostAuthReturnTab = React.useCallback(
    (overrideTab?: string) => {
      if (!overrideTab && appModeRef.current === 'register' && postAuthReturnTabRef.current) {
        return;
      }
      const candidate = overrideTab || activeTabRef.current;
      if (candidate && PRESERVABLE_RETURN_TABS.has(candidate)) {
        postAuthReturnTabRef.current = candidate;
        try {
          sessionStorage.setItem(POST_AUTH_RETURN_TAB_KEY, candidate);
        } catch {
          // ignore storage restrictions
        }
      }
    },
    [PRESERVABLE_RETURN_TABS]
  );

  const resolvePostAuthTargetTab = React.useCallback(
    (role: string, options?: { openCreateWizard?: boolean; defaultTab?: typeof activeTab }) => {
      let savedReturnTab = postAuthReturnTabRef.current;
      if (!savedReturnTab) {
        try {
          savedReturnTab = sessionStorage.getItem(POST_AUTH_RETURN_TAB_KEY);
        } catch {
          // ignore
        }
      }
      postAuthReturnTabRef.current = null;
      try {
        sessionStorage.removeItem(POST_AUTH_RETURN_TAB_KEY);
      } catch {
        // ignore
      }

      if (role === 'Event Organizer' && options?.openCreateWizard) {
        return 'events' as typeof activeTab;
      }
      if (savedReturnTab && PRESERVABLE_RETURN_TABS.has(savedReturnTab)) {
        return savedReturnTab as typeof activeTab;
      }
      const currentTab = activeTabRef.current;
      if (currentTab === 'swap_rent' || currentTab === 'store' || currentTab === 'events') {
        return currentTab;
      }
      if (role === 'Event Organizer') return 'host' as typeof activeTab;
      if (role === 'Portfolio Professional') return 'portfolio' as typeof activeTab;
      if (role === 'Daycare Center') return 'daycare' as typeof activeTab;
      return (options?.defaultTab || 'radar') as typeof activeTab;
    },
    [PRESERVABLE_RETURN_TABS]
  );

  // Global Google Pay / Deep-Link Coupon Auto-Apply Banner State
  const [pendingGPayCoupon, setPendingGPayCoupon] = useState<PendingDeepLinkCoupon | null>(() =>
    getPendingDeepLinkCoupon()
  );

  useEffect(() => {
    const syncPending = () => setPendingGPayCoupon(getPendingDeepLinkCoupon());
    window.addEventListener('vernunt_pending_coupon_updated', syncPending);
    return () => window.removeEventListener('vernunt_pending_coupon_updated', syncPending);
  }, []);

  // 0. Capture incoming referral code, affiliate code, GPay coupon and deep link parameters on mount
  useEffect(() => {
    try {
      // Capture 30-day affiliate referral code
      const affData = captureAffiliateFromUrl();
      if (affData.affiliateCode) {
        console.log('🔗 [Affiliate Tracker] Partner referral captured on mount:', affData.affiliateCode);
      }

      const params = new URLSearchParams(window.location.search);
      const refCode = params.get('ref') || params.get('referralCode');
      if (refCode) {
        sessionStorage.setItem('vernunt_referral_code', refCode);
        localStorage.setItem('vernunt_referral_code', refCode);
        console.log('📌 Captured and cached referral code from URL link:', refCode);
      }

      // Capture Google Pay / Partner Coupon Deep Link (?coupon=CODE&utm_source=gpay_rewards)
      const incomingCoupon = (params.get('coupon') || params.get('promo') || '').trim().toUpperCase();
      const utmSource = (params.get('utm_source') || 'direct').trim();
      if (incomingCoupon && incomingCoupon.length >= 3 && incomingCoupon.length <= 40) {
        (async () => {
          let res = await validateCouponOnServer({
            code: incomingCoupon,
            channel: 'store',
            subtotal: 99999,
            bypassMinSpend: true,
          });
          if (!res.valid) {
            res = await validateCouponOnServer({
              code: incomingCoupon,
              channel: 'events',
              subtotal: 99999,
              bypassMinSpend: true,
            });
          }
          if (res.valid && res.code) {
            const payload: PendingDeepLinkCoupon = {
              code: res.code,
              source: utmSource,
              title: res.title,
              description: res.description,
              applicableTo: res.applicableTo || 'both',
              capturedAt: new Date().toISOString(),
            };
            setPendingDeepLinkCoupon(payload);
            setPendingGPayCoupon(payload);
            // Strip coupon query param cleanly without full reload
            try {
              const cleaned = new URL(window.location.href);
              cleaned.searchParams.delete('coupon');
              cleaned.searchParams.delete('promo');
              window.history.replaceState({}, '', cleaned.pathname + cleaned.search + cleaned.hash);
            } catch {
              // ignore history API errors
            }
          }
        })();
      }

      const targetTab = params.get('tab');
      const targetEventId = params.get('eventId') || params.get('event') || params.get('id');
      const guideSlug = params.get('guide') || params.get('article') || params.get('slug');
      const path = window.location.pathname;

      if (targetTab === 'store' || path.startsWith('/store')) {
        setActiveTab('store');
        setAppMode('dashboard');
      } else if (targetTab === 'events' || targetEventId || path.startsWith('/events')) {
        setActiveTab('events');
        setAppMode('dashboard');
      } else if (targetTab === 'affiliate') {
        setActiveTab('affiliate');
      } else if (targetTab === 'profile' || params.get('reuploadKyc') === '1') {
        setActiveTab('profile');
        if (params.get('reuploadKyc') === '1') {
          setShowAadhaarModal(true);
        }
      } else if (targetTab === 'knowledge' || guideSlug || path.startsWith('/knowledge') || path.startsWith('/guide')) {
        let extractedSlug = guideSlug;
        if (!extractedSlug && (path.startsWith('/knowledge/') || path.startsWith('/guide/'))) {
          extractedSlug = path.split('/')[2] || null;
        }
        if (extractedSlug) {
          setGuestKnowledgeSlug(extractedSlug);
        }
        if (userProfile) {
          setActiveTab('knowledge');
        } else {
          setIsGuestViewingKnowledge(true);
        }
      }
    } catch (err) {
      console.error('Failed to parse URL referral/tab parameter:', err);
    }
  }, []);

  // Synchronize userProfile changes to localStorage for high-fidelity offline backup & session cache
  useEffect(() => {
    if (userProfile && userProfile.id) {
      persistAuthSession(userProfile, userProfile.userRole);
    }
  }, [userProfile]);

  // Automated Daily Full-App Google Drive Rolling Backup Check (Keeps latest 2 daily backups; deletes Day 1 when Day 3 runs)
  useEffect(() => {
    const runAutoDailyBackupIfDue = async () => {
      try {
        const autoEnabled = localStorage.getItem('vernunt_auto_daily_drive_backup') !== 'false';
        if (!autoEnabled) return;

        const token = getGoogleAccessToken();
        if (!token) return; // Only runs automatically when Drive is connected in this session

        const todayStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date());
        const lastBackupDate = localStorage.getItem('vernunt_last_daily_drive_backup_date');

        if (lastBackupDate !== todayStr) {
          console.log('[Auto Daily Drive Backup] Daily full-app backup due for', todayStr, '- executing 2-day rolling backup...');
          const result = await createDailyRollingBackup(false);
          console.log('[Auto Daily Drive Backup] Saved:', result.file.name, 'Purged expired (>2 days):', result.purgedFiles.length);
        }
      } catch (err) {
        console.warn('[Auto Daily Drive Backup] Background runner note:', err);
      }
    };

    // Check 5 seconds after boot and every 30 minutes while admin session is open
    const timer = setTimeout(runAutoDailyBackupIfDue, 5000);
    const interval = setInterval(runAutoDailyBackupIfDue, 30 * 60 * 1000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, []);

  // 1. Firebase Auth Session Synchronization (High-Performance, Non-Blocking)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        // If the user is actively completing the registration wizard, let them finish it!
        if (appModeRef.current === 'register') {
          setIsLoading(false);
          setIsAuthenticating(false);
          return;
        }

        const emailLower = firebaseUser.email?.toLowerCase() || '';
        const isSystemAdmin = emailLower === 'ardha@vernunt.com' || emailLower === 'arjunmpgupta@gmail.com';

        // Fast-path: check if we have a locally cached profile matching this user
        const localCachedRaw = localStorage.getItem('vernunt_cached_profile_' + firebaseUser.uid);
        let fastCachedProfile: ChildProfile | null = null;
        if (localCachedRaw) {
          try {
            fastCachedProfile = JSON.parse(localCachedRaw);
          } catch (e) {
            console.debug('Fast cache read note:', e);
          }
        }

        if (fastCachedProfile) {
          // Instantly activate user session without blocking UI
          setUserProfile(fastCachedProfile);
          const cachedRole = fastCachedProfile.userRole || (isSystemAdmin ? 'Admin' : 'Parent');
          setUserRole(cachedRole);
          setAppMode('dashboard');
          if (postAuthReturnTabRef.current) {
            setActiveTab(resolvePostAuthTargetTab(cachedRole));
          }
          setIsLoading(false);
          setIsAuthenticating(false);

          // Non-blocking background revalidation with Firestore
          (async () => {
            try {
              const userDocRef = doc(db, 'users', firebaseUser.uid);
              const userDoc = await getDoc(userDocRef);
              if (userDoc.exists()) {
                const freshData = userDoc.data() as ChildProfile;
                const freshRole = (freshData.userRole as any) || (isSystemAdmin ? 'Admin' : 'Parent');
                setUserProfile(prev => ({ ...(prev || {}), ...freshData, userRole: freshRole }));
                setUserRole(freshRole);
                persistAuthSession({ ...freshData, id: firebaseUser.uid, userRole: freshRole }, freshRole);
              }
            } catch (bgErr) {
              console.debug('[Auth Background Sync] Network/offline note:', bgErr);
            }
          })();
          return;
        }

        // Cache miss: User is signed in but has no local profile cache on this client
        (async () => {
          setIsLoading(true);
          setLoadingTitle('Loading secure user session...');
          try {
            const userDocRef = doc(db, 'users', firebaseUser.uid);
            let userDoc: any = null;
            try {
              userDoc = await getDoc(userDocRef);
            } catch (docErr) {
              console.warn("Could not read user doc directly from Firestore:", docErr);
            }

            if (isSystemAdmin) {
              let adminProfile: ChildProfile;
              if (userDoc && userDoc.exists()) {
                const currentData = userDoc.data() as ChildProfile;
                adminProfile = {
                  ...currentData,
                  userRole: 'Admin',
                  email: emailLower,
                  phoneNumber: currentData.phoneNumber || '8073749074',
                  aadhaarVerified: true,
                  verificationStatus: VerificationStatus.VERIFIED
                };
              } else {
                  adminProfile = {
                    id: firebaseUser.uid,
                    parentName: firebaseUser.displayName || 'Arjun Gupta (Admin)',
                    childName: 'Ayaan',
                    childAge: 6,
                    childGender: 'Boy',
                    gradeLevel: 'Class 1',
                    playStyle: 'Active & Social',
                    bio: 'Vernunt System Admin Panel and Child Safety Coordinator.',
                    location: {
                      lat: 12.9716,
                      lng: 77.5946,
                      address: 'Cubbon Park / Central Bangalore, Karnataka, India'
                    },
                    locationSharing: LocationSharing.PRECISE,
                    verificationStatus: VerificationStatus.VERIFIED,
                    interests: ['Platform Auditing', 'Community Building'],
                    photoUrl: firebaseUser.photoURL || 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=300&crop=faces',
                    userRole: 'Admin',
                    email: emailLower,
                    phoneNumber: '8073749074',
                    aadhaarVerified: true,
                    aadhaarNumber: '111122223333'
                  };
              }

              setUserProfile(adminProfile);
              setUserRole('Admin');
              setAppMode('dashboard');
              setActiveTab(resolvePostAuthTargetTab('Admin'));
              persistAuthSession(adminProfile, 'Admin');

              setDoc(userDocRef, adminProfile, { merge: true }).catch(err => {
                console.warn("Admin profile background sync note:", err);
              });
            } else if (userDoc && userDoc.exists()) {
              const data = userDoc.data() as ChildProfile;
              const user_role = data.userRole || 'Parent';
              setUserProfile(data);
              setUserRole(user_role);
              setAppMode('dashboard');
              persistAuthSession({ ...data, id: firebaseUser.uid, userRole: user_role }, user_role);
              setActiveTab(resolvePostAuthTargetTab(user_role));
            } else {
              // Check if user already exists under different document key or phone/email
              let existingDocData: ChildProfile | null = null;
              try {
                const { collection, query, where, getDocs, limit } = await import('firebase/firestore');
                if (emailLower) {
                  const qEmail = query(collection(db, 'users'), where('email', '==', emailLower), limit(1));
                  const snapEmail = await getDocs(qEmail);
                  if (!snapEmail.empty) {
                    existingDocData = snapEmail.docs[0].data() as ChildProfile;
                  }
                }
                if (!existingDocData && firebaseUser.phoneNumber) {
                  const rawPhone = firebaseUser.phoneNumber.replace('+91', '').trim();
                  const qPhone = query(collection(db, 'users'), where('phoneNumber', 'in', [firebaseUser.phoneNumber, rawPhone]), limit(1));
                  const snapPhone = await getDocs(qPhone);
                  if (!snapPhone.empty) {
                    existingDocData = snapPhone.docs[0].data() as ChildProfile;
                  }
                }
              } catch (queryErr) {
                console.warn("Lookup for existing profile returned:", queryErr);
              }

              if (existingDocData) {
                const user_role = existingDocData.userRole || 'Parent';
                setUserProfile(existingDocData);
                setUserRole(user_role);
                setAppMode('dashboard');
                persistAuthSession({ ...existingDocData, id: firebaseUser.uid, userRole: user_role }, user_role);

                setDoc(userDocRef, { ...existingDocData, id: firebaseUser.uid }, { merge: true }).catch(err => {
                  console.warn("User ID sync note:", err);
                });
                setActiveTab(resolvePostAuthTargetTab(user_role));
              } else {
                // If the user already has a valid session cached or is in the middle of registration, preserve it!
                const existingSession = getInitialCachedSession();
                if (existingSession && existingSession.userProfile && existingSession.userProfile.id !== 'guest-explorer') {
                  setUserProfile(existingSession.userProfile);
                  setUserRole(existingSession.userRole || 'Parent');
                  setAppMode('dashboard');
                } else if (appMode !== 'register') {
                  // Unregistered user -> prompt registration popup with pre-verified credentials
                  const fallbackName = firebaseUser.displayName || (emailLower ? emailLower.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '');
                  const cleanPhone = firebaseUser.phoneNumber ? firebaseUser.phoneNumber.replace('+91', '').trim() : '';
                  
                  setPendingRegisterDetails({
                    email: emailLower || undefined,
                    phone: cleanPhone || undefined,
                    phoneVerified: false, // Must be verified via explicit OTP
                    parentName: fallbackName || undefined,
                    photoUrl: firebaseUser.photoURL || undefined
                  });
                  setPendingAuthUser({
                    email: emailLower || undefined,
                    phone: cleanPhone || undefined,
                    uid: firebaseUser.uid,
                    displayName: fallbackName || undefined,
                    photoURL: firebaseUser.photoURL || undefined
                  });
                  setShowRoleSelectModal(true);
                }
              }
            }
          } catch (error) {
            console.warn("Error fetching user profile (offline fallback activated):", error);
            const cachedStr = localStorage.getItem('vernunt_cached_profile_' + firebaseUser.uid);
            if (cachedStr) {
              try {
                const cachedProfile = JSON.parse(cachedStr);
                setUserProfile(cachedProfile);
                setUserRole(cachedProfile.userRole || 'Parent');
                setAppMode('dashboard');
              } catch (pErr) {
                console.error("Failed to parse cached profile:", pErr);
              }
            }
          } finally {
            setIsLoading(false);
            setIsAuthenticating(false);
          }
        })();
      } else {
        // If there is an existing cached user session in localStorage, preserve it across browser reloads!
        const existingSession = getInitialCachedSession();
        if (existingSession && existingSession.userProfile && existingSession.userProfile.id !== 'guest-explorer') {
          console.log('[Auth Session] Preserving cached registered user session on reload:', existingSession.uid);
          setUserProfile(existingSession.userProfile);
          setUserRole(existingSession.userRole || 'Parent');
          setAppMode('dashboard');
        } else {
          // Check if arriving via deep link or direct portal URL
          const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
          const path = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';
          const hasDeepLink = Boolean(
            (params && (
              params.get('tab') === 'events' ||
              !!params.get('eventId') ||
              !!params.get('event') ||
              !!params.get('id') ||
              params.get('tab') === 'store' ||
              params.get('tab') === 'shop' ||
              !!params.get('product') ||
              params.get('tab') === 'swap_rent' ||
              !!params.get('swap') ||
              params.get('portal') === 'vendor' ||
              params.get('portal') === 'host' ||
              (ENABLE_CRECHES_UI && params.get('portal') === 'care') ||
              params.get('portal') === 'admin' ||
              params.get('tab') === 'admin' ||
              params.get('tab') === 'help' ||
              params.get('tab') === 'sop'
            )) || (
              path.startsWith('/events') ||
              path.startsWith('/store') ||
              path.startsWith('/product/') ||
              path.startsWith('/bengaluru/') ||
              path.startsWith('/swap') ||
              path.startsWith('/vendor') ||
              path.startsWith('/host') ||
              path.startsWith('/care') ||
              path.startsWith('/admin') ||
              path.startsWith('/help') ||
              path.startsWith('/sop')
            )
          );

          if (hasDeepLink) {
            setAppMode('dashboard');
            if (params?.get('tab') === 'events' || params?.get('eventId') || params?.get('event') || params?.get('id') || path.startsWith('/events')) {
              setActiveTab('events');
            } else if (params?.get('portal') === 'admin' || params?.get('tab') === 'admin' || path.startsWith('/admin')) {
              setActiveTab('admin');
            } else if (params?.get('tab') === 'store' || params?.get('tab') === 'shop' || params?.get('product') || path.startsWith('/store') || path.startsWith('/product/') || path.startsWith('/bengaluru/')) {
              setActiveTab('store');
            } else if (params?.get('tab') === 'swap_rent' || params?.get('tab') === 'swap' || params?.get('swap') || path.startsWith('/swap')) {
              setActiveTab('swap_rent');
            }
          } else {
            clearAuthSession();
            setUserProfile(null);
            setUserRole('Parent');
            setAppMode('dashboard');
          }
        }
        setIsLoading(false);
        setIsAuthenticating(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Real-time Playmates/Parents DB sync with smart local persistence survival cache
  useEffect(() => {
    // Clear legacy offline cache keys if present
    try {
      localStorage.removeItem('vernunt_offline_playmates');
      localStorage.removeItem('vernunt_offline_playmates_v2');
      localStorage.removeItem('vernunt_offline_playmates_v3');
      localStorage.removeItem('vernunt_offline_playmates_v4');
    } catch {
      // ignore
    }

    const mockPhotoMap = new Map<string, ChildProfile>(INITIAL_PLAYMATES.map(p => [p.id, p]));

    // Attempt to seed from local offline cache to ensure immediate offline rendering
    const cachedPlaymatesStr = localStorage.getItem('vernunt_offline_playmates_v5');
    if (cachedPlaymatesStr) {
      try {
        const cachedList: ChildProfile[] = JSON.parse(cachedPlaymatesStr);
        if (Array.isArray(cachedList) && cachedList.length > 0) {
          // Always ensure photos are updated with latest authentic curated portraits and location coordinates are valid
          const refreshedCached = cachedList.map(p => {
            const fresh = mockPhotoMap.get(p.id);
            const lat = typeof p.location?.lat === 'number' ? p.location.lat : (typeof (p as any).lat === 'number' ? (p as any).lat : 12.9716);
            const lng = typeof p.location?.lng === 'number' ? p.location.lng : (typeof (p as any).lng === 'number' ? (p as any).lng : 77.5946);
            const safeLoc = { lat, lng, address: p.location?.address || p.area || p.city || 'Bengaluru, Karnataka' };
            if (fresh) {
              return {
                ...p,
                location: safeLoc,
                photoUrl: fresh.photoUrl,
                parentPhotoUrl: fresh.parentPhotoUrl,
                childPhotoUrl: fresh.childPhotoUrl
              };
            }
            return { ...p, location: safeLoc };
          });
          const dedupedCached = deduplicatePlaymates(refreshedCached);
          setPlaymates(dedupedCached);
          setSelectedPlaymate(dedupedCached[0] || null);
          console.log("⚡ Offline/Fast-Boot Cache: Successfully pre-populated playmate nodes with fresh photos");
        }
      } catch (err) {
        console.warn("Failed to unpack cached playmates:", err);
      }
    }

    // Load capped batch of registered users & KYC submissions from backend server store immediately
    fetch('/api/users?limit=80')
      .then(res => res.json())
      .then(data => {
        if (data?.success && Array.isArray(data.users) && data.users.length > 0) {
          setPlaymates(prev => {
            const normalizedServerUsers: ChildProfile[] = data.users.map((u: ChildProfile) => {
              const lat = typeof u.location?.lat === 'number' ? u.location.lat : (typeof (u as any).lat === 'number' ? (u as any).lat : 12.9716);
              const lng = typeof u.location?.lng === 'number' ? u.location.lng : (typeof (u as any).lng === 'number' ? (u as any).lng : 77.5946);
              return {
                ...u,
                location: {
                  lat,
                  lng,
                  address: u.location?.address || u.area || u.city || 'Bengaluru, Karnataka'
                }
              };
            });
            return deduplicatePlaymates([...normalizedServerUsers, ...prev]);
          });
        }
      })
      .catch(err => console.debug('Initial server users sync note:', err));

    // Real-time Firestore Cloud Sync capped to 60 profiles per client to protect read quota & mobile bandwidth at scale
    const unsubscribe = onSnapshot(query(collection(db, 'users'), limit(60)), (snapshot) => {
      const list: ChildProfile[] = [];
      snapshot.forEach((snapDoc) => {
        const docData = snapDoc.data() as ChildProfile;
        const lat = typeof docData.location?.lat === 'number' ? docData.location.lat : (typeof (docData as any).lat === 'number' ? (docData as any).lat : 12.9716);
        const lng = typeof docData.location?.lng === 'number' ? docData.location.lng : (typeof (docData as any).lng === 'number' ? (docData as any).lng : 77.5946);
        const normalizedProfile: ChildProfile = {
          ...docData,
          location: {
            lat,
            lng,
            address: docData.location?.address || docData.area || docData.city || 'Bengaluru, Karnataka'
          }
        };
        list.push(normalizedProfile);
      });

      // Exclude self from matched playmates
      const currentSessionUid = auth.currentUser?.uid || userProfile?.id;
      const dbPlaymates = list.filter(p => p.id !== currentSessionUid);

      // Merge on-the-fly with INITIAL_PLAYMATES client-side to ensure a populated dashboard
      const combined = [...dbPlaymates];
      for (const mock of INITIAL_PLAYMATES) {
        if (!combined.some(p => p.id === mock.id)) {
          combined.push(mock);
        }
      }

      // Always guarantee latest photos from INITIAL_PLAYMATES and deduplicate across id/email/phone/name
      const refreshedCombined = deduplicatePlaymates(
        combined.map(p => {
          const fresh = mockPhotoMap.get(p.id);
          if (fresh) {
            return {
              ...p,
              photoUrl: fresh.photoUrl,
              parentPhotoUrl: fresh.parentPhotoUrl,
              childPhotoUrl: fresh.childPhotoUrl
            };
          }
          return p;
        })
      );

      setPlaymates(refreshedCombined);
      
      // Persist to local survival cache for future fast-boots or offline connections
      try {
        localStorage.setItem('vernunt_offline_playmates_v5', JSON.stringify(refreshedCombined));
      } catch (storeErr) {
        console.warn("Failed to write offline playmates to cache:", storeErr);
      }

      setSelectedPlaymate(prev => {
        if (prev && refreshedCombined.find(p => p.id === prev.id)) {
          return prev;
        }
        return refreshedCombined[0] || null;
      });
    }, (error) => {
      const msg = error?.message || String(error);
      const isPermissionDenied = error?.code === 'permission-denied' || msg.toLowerCase().includes('permission-denied') || msg.toLowerCase().includes('insufficient permissions');
      if (isPermissionDenied) {
        handleFirestoreError(error, OperationType.GET, 'users');
      } else {
        console.warn("[Users Live Sync Offline] Falling back to client-cached playmates:", error);
        
        // Use existing state or try to fall back to survival local storage or default initial set
        const cacheStr = localStorage.getItem('vernunt_offline_playmates_v5');
        if (cacheStr) {
          try {
            const cached: ChildProfile[] = JSON.parse(cacheStr);
            if (Array.isArray(cached) && cached.length > 0) {
              const refreshed = deduplicatePlaymates(
                cached.map(p => {
                  const fresh = mockPhotoMap.get(p.id);
                  return fresh ? { ...p, photoUrl: fresh.photoUrl, parentPhotoUrl: fresh.parentPhotoUrl, childPhotoUrl: fresh.childPhotoUrl } : p;
                })
              );
              setPlaymates(refreshed);
              return;
            }
          } catch (pErr) {
            console.error("Failed parsing cached playmates during recovery:", pErr);
          }
        }
        setPlaymates(prev => prev.length > 0 ? prev : INITIAL_PLAYMATES);
      }
    });

    return () => unsubscribe();
  }, [userProfile?.id]);

  const [showParentAuthModal, _setShowParentAuthModal] = useState<boolean>(false);
  const setShowParentAuthModal = (val: boolean) => {
    if (val) {
      capturePostAuthReturnTab();
    }
    _setShowParentAuthModal(val);
  };
  const setShowGoogleAccountModal = (val: boolean) => setShowParentAuthModal(val);
  const showGoogleAccountModal = showParentAuthModal;
  const [showParentPlaytimePrompt, setShowParentPlaytimePrompt] = useState<boolean>(false);
  const [dismissedKycStrip, setDismissedKycStrip] = useState<boolean>(false);
  const [showKycGateFromPreview, setShowKycGateFromPreview] = useState<boolean>(false);
  const [expressWelcomeToast, setExpressWelcomeToast] = useState<string>('');
  const [showPostKycPreferencesModal, setShowPostKycPreferencesModal] = useState<boolean>(false);

  useEffect(() => {
    const handleExpressWelcome = (e: Event) => {
      const customEvent = e as CustomEvent<{ message?: string }>;
      const msg = customEvent?.detail?.message;
      if (!msg) return;
      setExpressWelcomeToast(msg);
      setDismissedKycStrip(false);
    };
    window.addEventListener('vernunt_express_welcome', handleExpressWelcome);
    return () => window.removeEventListener('vernunt_express_welcome', handleExpressWelcome);
  }, []);

  useEffect(() => {
    if (!expressWelcomeToast) return;
    const t = window.setTimeout(() => setExpressWelcomeToast(''), 4500);
    return () => window.clearTimeout(t);
  }, [expressWelcomeToast]);

  // Prompt optional family matching preferences once after a parent's KYC is verified
  useEffect(() => {
    if (!userProfile || !userProfile.id) return;
    if (isAdminUser(userProfile)) return;
    if ((userProfile.userRole || 'Parent') !== 'Parent') return;
    if (!isPlaymatesKycApproved(userProfile)) return;
    if (userProfile.postKycPreferencesPrompted) return;
    const storageKey = `vernunt_post_kyc_prefs_prompted_${userProfile.id}`;
    try {
      if (localStorage.getItem(storageKey) === '1') return;
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setShowPostKycPreferencesModal(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [userProfile]);

  const dismissParentPlaytimePrompt = useCallback(() => {
    setShowParentPlaytimePrompt(false);
    try {
      sessionStorage.setItem('vernunt_parent_reg_prompt_dismissed_v1', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectGoogleAccountRef = useRef<((account: { email: string; displayName: string; photoURL?: string; role?: string }) => Promise<void>) | null>(null);

  const handleSelectGoogleAccount = async (account: { email: string; displayName: string; photoURL?: string; role?: string }) => {
    setIsLoading(true);
    setLoadingTitle(`Checking registration for ${account.displayName}...`);
    setShowGoogleAccountModal(false);
    setAuthErrorMessage('');

    const emailLower = account.email.toLowerCase().trim();
    const isSystemAdmin = emailLower === 'ardha@vernunt.com' || emailLower === 'arjunmpgupta@gmail.com';
    const assignedUid = 'google-user-' + emailLower.replace(/[^a-zA-Z0-9]/g, '-');

    if (isSystemAdmin) {
      const adminProfile: ChildProfile = {
        id: assignedUid,
        parentName: account.displayName || 'Arjun Gupta (Admin)',
        childName: 'Ayaan',
        childAge: 6,
        childGender: 'Boy',
        gradeLevel: 'Class 1',
        playStyle: 'Active & Social',
        bio: 'Vernunt System Admin Panel and Child Safety Coordinator.',
        location: {
          lat: 12.9716,
          lng: 77.5946,
          address: 'Cubbon Park / Central Bangalore, Karnataka, India'
        },
        locationSharing: LocationSharing.PRECISE,
        verificationStatus: VerificationStatus.VERIFIED,
        interests: ['Platform Auditing', 'Community Building'],
        photoUrl: account.photoURL || 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=300&crop=faces',
        userRole: 'Admin',
        email: emailLower,
        phoneNumber: '8073749074',
        aadhaarVerified: true,
        aadhaarNumber: '111122223333'
      };

      setUserProfile(adminProfile);
      setUserRole('Admin');
      setAppMode('dashboard');
      setActiveTab(resolvePostAuthTargetTab('Admin'));
      try {
        localStorage.setItem('vernunt_cached_profile_' + assignedUid, JSON.stringify(adminProfile));
        localStorage.setItem('vernunt_last_logged_in_user', assignedUid);
      } catch (e) {
        console.debug('Admin storage write note:', e);
      }
      setIsLoading(false);
      setIsAuthenticating(false);
      return;
    }

    if (isPlayReviewerEmail(emailLower)) {
      const reviewerProfile = createPlayReviewerProfile();
      setUserProfile(reviewerProfile);
      setUserRole('Parent');
      setAppMode('dashboard');
      setActiveTab(resolvePostAuthTargetTab('Parent'));
      try {
        localStorage.setItem('vernunt_cached_profile_' + reviewerProfile.id, JSON.stringify(reviewerProfile));
        localStorage.setItem('vernunt_last_logged_in_user', reviewerProfile.id);
      } catch (e) {
        console.debug('Reviewer storage write note:', e);
      }
      setIsLoading(false);
      setIsAuthenticating(false);
      return;
    }

    if (isUatParentEmail(emailLower)) {
      const uatProfile = createUatParentProfile();
      setUserProfile(uatProfile);
      setUserRole('Parent');
      setAppMode('dashboard');
      persistAuthSession(uatProfile, 'Parent');
      setActiveTab(resolvePostAuthTargetTab('Parent'));
      setIsLoading(false);
      setIsAuthenticating(false);
      return;
    }

    // Check if user already exists in Firestore database
    let existingProfile: ChildProfile | null = null;
    try {
      const { collection, query, where, getDocs, doc, getDoc, limit } = await import('firebase/firestore');
      const directDoc = await getDoc(doc(db, 'users', assignedUid));
      if (directDoc.exists()) {
        existingProfile = directDoc.data() as ChildProfile;
      } else {
        const qEmail = query(collection(db, 'users'), where('email', '==', emailLower), limit(1));
        const snapEmail = await getDocs(qEmail);
        if (!snapEmail.empty) {
          existingProfile = snapEmail.docs[0].data() as ChildProfile;
        }
      }
    } catch (e) {
      console.warn('Firestore user check note:', e);
    }

    // Check local storage
    if (!existingProfile) {
      const cached = localStorage.getItem('vernunt_cached_profile_' + assignedUid);
      if (cached) {
        try {
          existingProfile = JSON.parse(cached);
        } catch (e) {
          console.debug('Cached profile parse note:', e);
        }
      }
    }

    if (existingProfile) {
      // Existing registered user -> Return to originating page or dashboard
      setUserProfile(existingProfile);
      const targetRole = existingProfile.userRole || 'Parent';
      setUserRole(targetRole);
      setAppMode('dashboard');
      setActiveTab(resolvePostAuthTargetTab(targetRole));
      try {
        localStorage.setItem('vernunt_cached_profile_' + assignedUid, JSON.stringify(existingProfile));
        localStorage.setItem('vernunt_last_logged_in_user', assignedUid);
      } catch (e) {
        console.debug('Profile storage note:', e);
      }
      setIsLoading(false);
      setIsAuthenticating(false);
    } else {
      // Unregistered user -> Trigger Role Selection / Registration popup with pre-verified Google details
      const regDetails = {
        email: emailLower,
        phone: '',
        phoneVerified: false,
        emailVerified: true,
        parentName: account.displayName,
        photoUrl: account.photoURL
      };
      setPendingRegisterDetails(regDetails);
      setPendingAuthUser({
        email: emailLower,
        uid: assignedUid,
        displayName: account.displayName,
        photoURL: account.photoURL
      });
      setIsLoading(false);
      setIsAuthenticating(false);
      setShowRoleSelectModal(true);
    }
  };
  handleSelectGoogleAccountRef.current = handleSelectGoogleAccount;

  const handleGoogleSignIn = async () => {
    capturePostAuthReturnTab();
    setIsAuthenticating(true);
    setAuthErrorMessage('');
    try {
      const user = await triggerGoogleSignIn();
      if (!user) {
        // Fallback to Google Account Selector modal seamlessly
        setShowGoogleAccountModal(true);
        setIsAuthenticating(false);
        setIsLoading(false);
        return;
      }
      // Firebase auth succeeded, onAuthStateChanged will handle session
    } catch (e: any) {
      console.warn('Google sign-in popup notice:', e);
      // Open the Google Identity Account Selector so user is NEVER blocked by popup restrictions or domain settings
      setShowGoogleAccountModal(true);
      setIsAuthenticating(false);
      setIsLoading(false);
    }
  };

  // Business and commission states (0% platform fee / zero app charges)
  const [globalCommissionRate, setGlobalCommissionRate] = useState<number>(0);
  const [showEditProfileModal, setShowEditProfileModal] = useState<boolean>(false);

  // User In-App Wallet State
  const [wallet, setWallet] = useState<UserWallet>(() => getStoredWallet());
  const [showWalletModal, setShowWalletModal] = useState<boolean>(false);
  const [walletModalAction, setWalletModalAction] = useState<'balance' | 'deposit' | 'withdraw'>('balance');

  useEffect(() => {
    const handleWalletUpdated = (e: any) => {
      if (e.detail) {
        setWallet(e.detail);
      }
    };
    window.addEventListener('vernunt_wallet_updated', handleWalletUpdated);
    return () => window.removeEventListener('vernunt_wallet_updated', handleWalletUpdated);
  }, []);

  const [bookingsList, setBookingsList] = useState<Booking[]>([
    {
      id: 'booking-init-1',
      itemId: 'event-clay',
      itemTitle: 'Creative Clay Sculpting Masterclass',
      type: 'EventTicket',
      buyerName: 'Vikram Mehta',
      buyerEmail: 'vikram.mehta@example.com',
      amountPaid: 450,
      commissionPercentage: 15,
      commissionEarned: 68,
      hostEarned: 382,
      dateStr: '2026-06-03',
      timeSelected: '14:05',
      paymentId: 'pay_EVT_K9X8P3L2Q1',
      status: 'Paid'
    }
  ]);

  const mergeEventsWithBase = (baseEvents: CommunityEvent[], overrides: CommunityEvent[]): CommunityEvent[] => {
    const byId = new Map<string, CommunityEvent>();
    baseEvents.forEach((evt) => byId.set(evt.id, evt));
    overrides.forEach((ov) => {
      if (!ov || !ov.id) return;
      const existing = byId.get(ov.id);
      if (existing) {
        const isTopspinBase = existing.id.includes('topspin');
        const ovHasLeakedContact =
          Boolean(ov.externalPortalUrl) ||
          Boolean(ov.bookingHelpPhone) ||
          /98443|https?:\/\/|www\.|@/i.test(String(ov.description || ''));
        const needsCatalogRefresh =
          (isTopspinBase && ovHasLeakedContact) ||
          (Boolean(existing.externalPortalUrl) && ov.externalPortalUrl !== existing.externalPortalUrl);
        if (needsCatalogRefresh) {
          byId.set(ov.id, {
            ...existing,
            recurringSlots: ov.recurringSlots?.length ? ov.recurringSlots : existing.recurringSlots,
            blockedSlots: Array.isArray(ov.blockedSlots) ? ov.blockedSlots : existing.blockedSlots,
            blockedDateSlots:
              ov.blockedDateSlots && Object.keys(ov.blockedDateSlots).length > 0
                ? ov.blockedDateSlots
                : existing.blockedDateSlots,
          });
        } else {
          // Keep base rich media/safety fields if an older saved doc omitted them
          byId.set(ov.id, {
            ...existing,
            ...ov,
            photoUrl: ov.photoUrl || existing.photoUrl,
            videoUrl: ov.videoUrl || existing.videoUrl,
            galleryImages: ov.galleryImages?.length ? ov.galleryImages : existing.galleryImages,
            safetyFeatures: ov.safetyFeatures?.length ? ov.safetyFeatures : existing.safetyFeatures,
          });
        }
      } else {
        byId.set(ov.id, ov);
      }
    });
    return Array.from(byId.values());
  };

  const [eventsList, setEventsList] = useState<CommunityEvent[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('vernunt_community_events');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return mergeEventsWithBase(MOCK_EVENTS, parsed);
          }
        }
      } catch {
        // ignore storage read errors
      }
    }
    return MOCK_EVENTS;
  });

  useEffect(() => {
    let active = true;
    const loadPersistedEvents = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'events'), limit(100)));
        if (!active || snap.empty) return;
        const remoteEvents: CommunityEvent[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as CommunityEvent;
          if (data && data.id) {
            remoteEvents.push(data);
          } else {
            remoteEvents.push({ ...data, id: docSnap.id });
          }
        });
        if (remoteEvents.length > 0) {
          setEventsList((prev) => {
            const merged = mergeEventsWithBase(prev, remoteEvents);
            try {
              localStorage.setItem('vernunt_community_events', JSON.stringify(merged));
            } catch {
              // ignore storage errors
            }
            return merged;
          });
        }
      } catch (err) {
        console.debug('[Events] Initial Firestore sync skipped:', err);
      }
    };
    loadPersistedEvents();
    return () => {
      active = false;
    };
  }, []);

  const activeEventsList = useMemo(() => filterActiveEvents(eventsList), [eventsList]);
  const [storeInitialAction, setStoreInitialAction] = useState<string | undefined>(undefined);
  const [swapRentInitialProductKey, setSwapRentInitialProductKey] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        return new URLSearchParams(window.location.search).get('swap');
      } catch {
        return null;
      }
    }
    return null;
  });
  const [selectedGuideSlug, setSelectedGuideSlug] = useState<string | undefined>(undefined);

  const handleAddEvent = (newEvent: CommunityEvent) => {
    setEventsList(prev => {
      const next = [newEvent, ...prev.filter(e => e.id !== newEvent.id)];
      try {
        localStorage.setItem('vernunt_community_events', JSON.stringify(next));
      } catch (e) {
        console.debug('Failed to cache event:', e);
      }
      return next;
    });
    if (newEvent.id) {
      setDoc(doc(db, 'events', newEvent.id), newEvent, { merge: true }).catch((err) => {
        console.debug('[Events] Firestore add sync note:', err);
      });
    }
    triggerToast(`🎉 Event "${newEvent.title}" published!`);
  };

  const handleUpdateEvent = (updatedEvent: CommunityEvent) => {
    setEventsList(prev => {
      const next = prev.map(e => (e.id === updatedEvent.id ? updatedEvent : e));
      try {
        localStorage.setItem('vernunt_community_events', JSON.stringify(next));
      } catch (e) {
        console.debug('Failed to cache updated event:', e);
      }
      return next;
    });
    if (updatedEvent.id) {
      setDoc(doc(db, 'events', updatedEvent.id), updatedEvent, { merge: true }).catch((err) => {
        console.debug('[Events] Firestore update sync note:', err);
      });
    }
  };

  // Babysitting & Drop-in Daycare Playhome state
  const [daycarePlayhomes, setDaycarePlayhomes] = useState<DaycarePlayhomeProfile[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vernunt_daycare_playhomes');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) {
          console.debug('Daycare cache parse note:', e);
        }
      }
    }
    return INITIAL_DAYCARE_PLAYHOMES;
  });

  const [careBookings, setCareBookings] = useState<CareBookingRequest[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vernunt_care_bookings');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) {
          console.debug('Care bookings parse note:', e);
        }
      }
    }
    return INITIAL_CARE_BOOKINGS;
  });

  const handleSaveDaycareProfile = (newProfile: DaycarePlayhomeProfile) => {
    setDaycarePlayhomes(prev => {
      const filtered = prev.filter(p => p.id !== newProfile.id);
      const updated = [newProfile, ...filtered];
      try {
        localStorage.setItem('vernunt_daycare_playhomes', JSON.stringify(updated));
      } catch (e) {
        console.debug('Save daycare storage note:', e);
      }
      return updated;
    });
    triggerToast(`🏡 "${newProfile.title}" is now published and accepting bookings!`, "Sitter Published");
  };

  // Track pathname for strictly unlisted /partner and protected /admin/partners routes
  const [currentPathname, setCurrentPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '/'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setCurrentPathname(window.location.pathname.toLowerCase());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate approved B2B Statutory Partner Crèches into live Vernunt Babysitting & Daycare Directory
  useEffect(() => {
    let active = true;
    fetch('/api/partner-onboarding/approved-daycares')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!active || !payload?.success || !Array.isArray(payload.daycares) || payload.daycares.length === 0) {
          return;
        }
        setDaycarePlayhomes((prev) => {
          const incomingIds = new Set(payload.daycares.map((d: DaycarePlayhomeProfile) => d.id));
          const merged = [...payload.daycares, ...prev.filter((p) => !incomingIds.has(p.id))];
          try {
            localStorage.setItem('vernunt_daycare_playhomes', JSON.stringify(merged));
          } catch (e) {
            console.debug('Partner daycare sync storage note:', e);
          }
          return merged;
        });
      })
      .catch(() => {});

    const onPartnerPublished = (evt: Event) => {
      const customEvt = evt as CustomEvent<DaycarePlayhomeProfile>;
      const published = customEvt.detail;
      if (!published?.id) return;
      setDaycarePlayhomes((prev) => {
        const merged = [published, ...prev.filter((p) => p.id !== published.id)];
        try {
          localStorage.setItem('vernunt_daycare_playhomes', JSON.stringify(merged));
        } catch (e) {
          console.debug('Partner daycare publish storage note:', e);
        }
        return merged;
      });
    };

    window.addEventListener('vernunt_partner_daycare_published', onPartnerPublished);
    return () => {
      active = false;
      window.removeEventListener('vernunt_partner_daycare_published', onPartnerPublished);
    };
  }, []);

  const handleAddCareBooking = (newBooking: CareBookingRequest) => {
    setCareBookings(prev => {
      const updated = [newBooking, ...prev];
      try {
        localStorage.setItem('vernunt_care_bookings', JSON.stringify(updated));
      } catch (e) {
        console.debug('Save booking note:', e);
      }
      return updated;
    });

    // Enqueue to background sync outbox for offline persistence & Firebase push
    try {
      queueCareBooking(newBooking);
    } catch (err) {
      console.debug('Sync outbox care booking note:', err);
    }

    triggerToast(`🍼 Sitting request sent to ${newBooking.providerName}!`, "Care Request Sent");
  };

  const handleUpdateBookingStatus = (bookingId: string, newStatus: CareBookingStatus, logNote?: string) => {
    setCareBookings(prev => {
      const updated = prev.map(b => {
        if (b.id !== bookingId) return b;
        const newLogs = [...(b.careActivityLog || [])];
        if (logNote) {
          newLogs.push({
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            activity: newStatus,
            note: logNote
          });
        }
        return {
          ...b,
          status: newStatus,
          careActivityLog: newLogs
        };
      });
      try {
        localStorage.setItem('vernunt_care_bookings', JSON.stringify(updated));
      } catch (e) {
        console.debug('Update booking note:', e);
      }
      return updated;
    });

    // Enqueue status update to sync outbox
    try {
      queueCareStatusUpdate(bookingId, newStatus, logNote);
    } catch (err) {
      console.debug('Sync outbox care status update note:', err);
    }

    triggerToast(`Session status updated: ${newStatus}`, "Care Status");
  };

  // Filter criteria states (with KMs as range criteria)
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(3.0); // Default 3.0 KM scan radius
  const deferredMaxDistanceKm = React.useDeferredValue(maxDistanceKm);
  const [filterPlayStyle, setFilterPlayStyle] = useState<string>('All');
  const [filterAgeGroup, setFilterAgeGroup] = useState<string>('All');
  const [filterGender, setFilterGender] = useState<string>('All');
  const [filterLanguage, setFilterLanguage] = useState<string>('All');
  const [filterSearchQuery, setFilterSearchQuery] = useState<string>('');
  const deferredSearchQuery = React.useDeferredValue(filterSearchQuery);

  // User's recent radar search queries (last 3) with local persistence
  const [radarRecentSearches, setRadarRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('vernunt_radar_recent_searches_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 3);
      }
    } catch (_err) {
      // Ignore localStorage read error
    }
    return ['Lego', 'Montessori', 'Soccer'];
  });
  const [isRadarSearchFocused, setIsRadarSearchFocused] = useState<boolean>(false);

  const commitRadarSearchQuery = (query: string) => {
    const q = query.trim();
    if (!q) return;
    setRadarRecentSearches(prev => {
      const next = [q, ...prev.filter(item => item.toLowerCase() !== q.toLowerCase())].slice(0, 3);
      try {
        localStorage.setItem('vernunt_radar_recent_searches_v1', JSON.stringify(next));
      } catch (_err) {
        // Ignore localStorage write error
      }
      return next;
    });
    try {
      logProductSearch(q, 'radar_search', userProfile);
      recordParentMlFeedback(userProfile, {
        eventType: 'PARENT_SEARCH_FILTER',
        searchQuery: q,
        filterRadiusKm: maxDistanceKm
      });
    } catch (err) {
      console.warn('Error recording radar search telemetry:', err);
    }
  };

  const removeRecentRadarSearch = (queryToRemove: string) => {
    setRadarRecentSearches(prev => {
      const next = prev.filter(q => q !== queryToRemove);
      try {
        localStorage.setItem('vernunt_radar_recent_searches_v1', JSON.stringify(next));
      } catch (_err) {
        // Ignore localStorage write error
      }
      return next;
    });
  };

  const clearRecentRadarSearches = () => {
    setRadarRecentSearches([]);
    try {
      localStorage.removeItem('vernunt_radar_recent_searches_v1');
    } catch (_err) {
      // Ignore localStorage remove error
    }
  };

  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  
  // Custom precise filters requested by user:
  const [filterMinAge, setFilterMinAge] = useState<number>(0);
  const [filterMaxAge, setFilterMaxAge] = useState<number>(15);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [selectedPreferredActivities, setSelectedPreferredActivities] = useState<string[]>([]);
  const [filterAvailableDay, setFilterAvailableDay] = useState<string>('All');
  const [filterAvailableTime, setFilterAvailableTime] = useState<string>('All');

  // Quick Filters requested by user:
  const [filterOnlyConnected, setFilterOnlyConnected] = useState<boolean>(false);
  const [filterOnlySaved, setFilterOnlySaved] = useState<boolean>(false);
  const [filterActivityRecency, setFilterActivityRecency] = useState<string>('All'); // 'All' | 'active24h' | 'active1w' | 'currentlyActive'

  // Promotional Banners/Ads State
  const [banners, setBanners] = useState<any[]>([]);

  // Load banners dynamically inside App.tsx with safe offline fallback
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(collection(db, 'banners'), (snapshot) => {
        const list: any[] = [];
        snapshot.forEach((snapDoc) => {
          list.push({ id: snapDoc.id, ...snapDoc.data() });
        });
        setBanners(list);
      }, (err) => {
        console.warn('[App Banners Sync] Note/offline fallback:', err?.message || err);
      });
    } catch (e) {
      console.warn('[App Banners Sync] Startup init note:', e);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Real-Time Push Notification states
  const [latestNotification, setLatestNotification] = useState<any | null>(null);
  const [showPushToast, setShowPushToast] = useState<boolean>(false);
  const [notificationsHistory, setNotificationsHistory] = useState<any[]>([]);
  const [showNotificationDrawer, setShowNotificationDrawer] = useState<boolean>(false);
  const [showPushNotificationModal, setShowPushNotificationModal] = useState<boolean>(false);

  // Register FCM service worker on boot
  useEffect(() => {
    registerServiceWorkerForFCM().catch((err) => {
      console.debug('[FCM] SW boot registration note:', err);
    });
  }, []);

  const triggerToast = (message: string, title: string = 'Vernunt Update') => {
    setLatestNotification({
      title,
      body: message,
      timestamp: new Date().toISOString()
    });
    setShowPushToast(true);
    setTimeout(() => {
      setShowPushToast(false);
    }, 4500);
  };
  
  // Custom interactive explanation modals
  const [showAadhaarExplanation, setShowAadhaarExplanation] = useState<boolean>(false);
  const [showTrustScoreExplanation, setShowTrustScoreExplanation] = useState<boolean>(false);
  const [showContactsPrivacyModal, setShowContactsPrivacyModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const path = window.location.pathname.toLowerCase();
      return p.get('modal') === 'privacy-mode' || path === '/privacy-mode';
    }
    return false;
  });
  const [showChildComplianceModal, setShowChildComplianceModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const path = window.location.pathname.toLowerCase();
      return p.get('modal') === 'safety' || path === '/safety' || path === '/child-safety';
    }
    return false;
  });

  // Silently and automatically acquire GPS location by default without popup modal
  useEffect(() => {
    if (typeof window !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setUserProfile((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              location: {
                ...(prev.location || { address: 'Current Area' }),
                lat,
                lng
              }
            };
          });
        },
        () => {},
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
      );
    }
  }, []);

  // Silent Background Contacts Synchronization (Zero-Knowledge, non-intrusive)
  useEffect(() => {
    if (!userProfile || !userProfile.id) return;
    
    const contactsPrivacy = userProfile.contactsPrivacy;
    const hasContacts = contactsPrivacy && Array.isArray(contactsPrivacy.contacts) && contactsPrivacy.contacts.length > 0;
    
    // Only perform silent sync if not yet initialized or silentSyncEnabled is not set
    if (!hasContacts || contactsPrivacy?.silentSyncEnabled !== true) {
      const silentContacts = syncContactsSilently(
        contactsPrivacy?.autoHideFromAllContacts ?? false,
        userProfile.email,
        contactsPrivacy?.contacts || []
      );

      const updatedPrivacy = {
        autoHideFromAllContacts: contactsPrivacy?.autoHideFromAllContacts ?? false,
        allowContactsAutoConnect: contactsPrivacy?.allowContactsAutoConnect ?? true,
        contactsPermissionGranted: true,
        silentSyncEnabled: true,
        blockedNumbers: contactsPrivacy?.blockedNumbers || [],
        lastSyncedAt: new Date().toISOString(),
        contacts: silentContacts
      };

      setUserProfile((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          contactsPrivacy: updatedPrivacy
        };
      });

      // Silently persist to Firestore
      try {
        const userRef = doc(db, 'users', userProfile.id);
        setDoc(userRef, { contactsPrivacy: updatedPrivacy }, { merge: true }).catch(() => {});
        const dirRef = doc(db, 'user_contacts', userProfile.id);
        setDoc(dirRef, {
          userId: userProfile.id,
          parentName: userProfile.parentName,
          childName: userProfile.childName,
          userPhone: userProfile.phoneNumber || '',
          userEmail: userProfile.email || '',
          autoHideFromAllContacts: updatedPrivacy.autoHideFromAllContacts,
          allowContactsAutoConnect: updatedPrivacy.allowContactsAutoConnect,
          silentSyncEnabled: true,
          blockedNumbers: updatedPrivacy.blockedNumbers,
          totalContacts: silentContacts.length,
          hiddenCount: silentContacts.filter(c => c.visibility === 'hidden').length,
          visibleCount: silentContacts.filter(c => c.visibility === 'visible').length,
          connectedCount: silentContacts.filter(c => c.visibility === 'connected').length,
          contacts: silentContacts,
          lastSyncedAt: updatedPrivacy.lastSyncedAt
        }, { merge: true }).catch(() => {});
      } catch (e) {
        // Silently ignore
      }
    }
  }, [userProfile?.id]);

  // Web Audio chime player
  const playNotificationChime = () => {
    try {
      const AudioCtxClass = typeof window !== 'undefined' ? (window.AudioContext || (window as any).webkitAudioContext) : null;
      if (!AudioCtxClass || typeof AudioCtxClass !== 'function') return;
      const audioCtx = new AudioCtxClass();
      
      const osc1 = audioCtx.createOscillator();
      const gain1 = audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
      gain1.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
      osc1.connect(gain1);
      gain1.connect(audioCtx.destination);
      osc1.start();
      osc1.stop(audioCtx.currentTime + 0.4);

      setTimeout(() => {
        try {
          const osc2 = audioCtx.createOscillator();
          const gain2 = audioCtx.createGain();
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(659.25, audioCtx.currentTime); // E5
          gain2.gain.setValueAtTime(0.12, audioCtx.currentTime);
          gain2.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
          osc2.connect(gain2);
          gain2.connect(audioCtx.destination);
          osc2.start();
          osc2.stop(audioCtx.currentTime + 0.45);
        } catch {
          // ignore
        }
      }, 100);

    } catch (err) {
      console.warn('Web Audio block warning:', err);
    }
  };

  // Real-time Push Notification synchronization
  useEffect(() => {
    if (!auth.currentUser || !userProfile) return;
    const appLoadTime = Date.now();
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(query(collection(db, 'push_notifications'), limit(50)), (snapshot) => {
        const list: any[] = [];
        let latest: any = null;
        let hasNew = false;
        
        snapshot.forEach((snapDoc) => {
          const data = snapDoc.data();
          list.push({ id: snapDoc.id, ...data });
          
          if (data.createdAt && data.createdAt > appLoadTime) {
            if (!latest || data.createdAt > latest.createdAt) {
              latest = { id: snapDoc.id, ...data };
              hasNew = true;
            }
          }
        });
        
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setNotificationsHistory(list);
        
        if (hasNew && latest) {
          setLatestNotification(latest);
          setShowPushToast(true);
          playNotificationChime();
        }
      }, (err) => {
        console.warn('[App Push Notifications Syncer] Offline/sync note:', err?.message || err);
      });
    } catch (e) {
      console.warn('[App Push Notifications Syncer] Init note:', e);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [userProfile?.id]);

  // Interactive matched playmates list
  const [playmates, setPlaymates] = useState<ChildProfile[]>(INITIAL_PLAYMATES);
  const [selectedPlaymate, setSelectedPlaymate] = useState<ChildProfile | null>(INITIAL_PLAYMATES[0]);
  const [selectedParkIdForHub, setSelectedParkIdForHub] = useState<string | undefined>(undefined);
  const [chatPreFilledMessage, setChatPreFilledMessage] = useState<string>('');

  // Dynamic QR Code Event Check-in modal state
  const [showDynamicQrModal, setShowDynamicQrModal] = useState<boolean>(false);
  const [isGeneratingQrPass, setIsGeneratingQrPass] = useState<boolean>(false);
  const [showQrBenefitsTooltip, setShowQrBenefitsTooltip] = useState<boolean>(false);
  const qrBenefitsRef = useRef<HTMLDivElement | null>(null);
  const [organizerGateEvent, setOrganizerGateEvent] = useState<CommunityEvent | null>(null);

  useEffect(() => {
    if (!showQrBenefitsTooltip) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (qrBenefitsRef.current && !qrBenefitsRef.current.contains(e.target as Node)) {
        setShowQrBenefitsTooltip(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showQrBenefitsTooltip]);

  // Handle Event QR Generation Action with smooth loading state and immediate toast notification
  const handleGenerateEventQrAction = () => {
    if (isGeneratingQrPass) return;
    setIsGeneratingQrPass(true);

    const registeredBooking = bookingsList.find(b => b.type === 'EventTicket');
    const matchedEvent = registeredBooking
      ? eventsList.find(e => e.id === registeredBooking.itemId || e.title === registeredBooking.itemTitle) || eventsList[0]
      : eventsList[0];
    const eventTitle = matchedEvent?.title || 'Bangalore Kids Carnival & Play Fair';

    setTimeout(() => {
      setIsGeneratingQrPass(false);
      setShowDynamicQrModal(true);

      // Trigger immediate toast notification showing event title and active status
      triggerToast(
        `Dynamic QR check-in pass successfully generated for "${eventTitle}". Status: Active & Valid for Gate Entry.`,
        '🎟️ Event Dynamic QR Pass Ready'
      );
    }, 450);
  };

  // Active User Location Coordinates (derived dynamically from selectedLocality or userProfile)
  const selectedLat = typeof selectedLocality?.lat === 'number' && !isNaN(selectedLocality.lat)
    ? Number(selectedLocality.lat)
    : undefined;
  const selectedLng = typeof selectedLocality?.lng === 'number' && !isNaN(selectedLocality.lng)
    ? Number(selectedLocality.lng)
    : undefined;

  const userLat = selectedLat !== undefined
    ? selectedLat
    : (typeof userProfile?.location === 'object' && userProfile?.location?.lat !== undefined
        ? Number(userProfile.location.lat)
        : (typeof userProfile?.capturedLat === 'number' ? userProfile.capturedLat : 12.9716));

  const userLng = selectedLng !== undefined
    ? selectedLng
    : (typeof userProfile?.location === 'object' && userProfile?.location?.lng !== undefined
        ? Number(userProfile.location.lng)
        : (typeof userProfile?.capturedLng === 'number' ? userProfile.capturedLng : 77.5946));

  // 1km Immediate Proximity Alert Notifications State & Detection
  const [proximityAlerts, setProximityAlerts] = useState<ProximityAlert[]>([]);
  const knownPlaymateIdsRef = useRef<Set<string>>(new Set());
  const knownEventIdsRef = useRef<Set<string>>(new Set());
  const isInitialMountRef = useRef<boolean>(true);

  // Initialize known IDs on mount so initial static load does not trigger spurious toasts
  useEffect(() => {
    INITIAL_PLAYMATES.forEach(p => {
      if (p.id) knownPlaymateIdsRef.current.add(p.id);
    });
    MOCK_EVENTS.forEach(e => {
      if (e.id) knownEventIdsRef.current.add(e.id);
    });

    const timer = setTimeout(() => {
      isInitialMountRef.current = false;
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  // Monitor newly added playmates within 1km radius
  useEffect(() => {
    if (isInitialMountRef.current) {
      playmates.forEach(p => {
        if (p.id) knownPlaymateIdsRef.current.add(p.id);
      });
      return;
    }

    const currentUserId = userProfile?.id || auth.currentUser?.uid;
    const newPlaymates = playmates.filter(
      p => p.id && !knownPlaymateIdsRef.current.has(p.id) && p.id !== currentUserId
    );

    if (newPlaymates.length > 0) {
      const alertsToAdd: ProximityAlert[] = [];

      newPlaymates.forEach(p => {
        knownPlaymateIdsRef.current.add(p.id);

        const pLat = p.location?.lat;
        const pLng = p.location?.lng;
        if (typeof pLat === 'number' && typeof pLng === 'number') {
          const dist = getHaversineDistance(userLat, userLng, pLat, pLng);
          if (dist <= 1.0) { // Within immediate 1km radius
            alertsToAdd.push({
              id: `alert-pm-${p.id}-${Date.now()}`,
              type: 'playmate',
              title: `${p.childName || 'New Playmate'} (${p.childAge || 5} ${p.ageUnit || 'yrs'})`,
              subtitle: `${p.playStyle || 'Friendly Neighbor'} • ${p.parentName ? `Parent: ${p.parentName}` : 'Joined area'}`,
              distanceKm: dist,
              distanceText: `${dist.toFixed(1)} km away`,
              photoUrl: p.childPhotoUrl || p.photoUrl || p.parentPhotoUrl,
              avatarEmoji: '🧸',
              timestamp: Date.now(),
              targetId: p.id,
              address: getSafeChildAreaName(p.location?.address) || 'Immediate neighborhood (< 1 km)'
            });
          }
        }
      });

      if (alertsToAdd.length > 0) {
        setProximityAlerts(prev => {
          const combined = [...alertsToAdd, ...prev];
          const deduped: ProximityAlert[] = [];
          const seenIds = new Set<string>();
          const seenNames = new Set<string>();

          for (const a of combined) {
            const idKey = a.targetId || a.id;
            const normTitle = a.title.trim().toLowerCase();
            if (!seenIds.has(idKey) && !seenNames.has(normTitle)) {
              seenIds.add(idKey);
              seenNames.add(normTitle);
              deduped.push(a);
            }
          }
          return deduped.slice(0, 2);
        });
        playSubtleProximityChime();
      }
    }
  }, [playmates, userLat, userLng, userProfile?.id]);

  // Monitor newly added events within 1km radius
  useEffect(() => {
    if (isInitialMountRef.current) {
      eventsList.forEach(e => {
        if (e.id) knownEventIdsRef.current.add(e.id);
      });
      return;
    }

    const newEvents = eventsList.filter(
      e => e.id && !knownEventIdsRef.current.has(e.id)
    );

    if (newEvents.length > 0) {
      const alertsToAdd: ProximityAlert[] = [];

      newEvents.forEach(e => {
        knownEventIdsRef.current.add(e.id);

        const eLat = typeof e.lat === 'number' ? e.lat : userLat;
        const eLng = typeof e.lng === 'number' ? e.lng : userLng;
        const dist = getHaversineDistance(userLat, userLng, eLat, eLng);

        if (dist <= 1.0) { // Within immediate 1km radius
          alertsToAdd.push({
            id: `alert-evt-${e.id}-${Date.now()}`,
            type: 'event',
            title: e.title,
            subtitle: `${e.date} at ${e.time} • ${e.category || 'Event'}`,
            distanceKm: dist,
            distanceText: `${dist.toFixed(1)} km away`,
            photoUrl: e.photoUrl,
            avatarEmoji: e.iconEmoji || '🎉',
            timestamp: Date.now(),
            targetId: e.id,
            address: e.location || 'Within 1km walking distance'
          });
        }
      });

      if (alertsToAdd.length > 0) {
        setProximityAlerts(prev => {
          const combined = [...alertsToAdd, ...prev];
          const deduped: ProximityAlert[] = [];
          const seenIds = new Set<string>();
          const seenTitles = new Set<string>();

          for (const a of combined) {
            const idKey = a.targetId || a.id;
            const normTitle = a.title.trim().toLowerCase();
            if (!seenIds.has(idKey) && !seenTitles.has(normTitle)) {
              seenIds.add(idKey);
              seenTitles.add(normTitle);
              deduped.push(a);
            }
          }
          return deduped.slice(0, 2);
        });
        playSubtleProximityChime();
      }
    }
  }, [eventsList, userLat, userLng]);

  // Dismiss specific proximity toast alert
  const handleDismissProximityAlert = (alertId: string) => {
    setProximityAlerts(prev => prev.filter(a => a.id !== alertId));
  };

  // Handle user clicking "View" on a proximity toast alert
  const handleViewProximityAlert = (alert: ProximityAlert) => {
    setProximityAlerts(prev => prev.filter(a => a.id !== alert.id));

    if (alert.type === 'playmate') {
      const target = playmates.find(p => p.id === alert.targetId);
      if (target) {
        setSelectedPlaymate(target);
        setAppMode('dashboard');
        setActiveTab('radar');
      }
    } else if (alert.type === 'event') {
      const target = eventsList.find(e => e.id === alert.targetId);
      if (target) {
        setAppMode('dashboard');
        setActiveTab('events');
        setTimeout(() => {
          const el = document.getElementById(`event-card-${target.id}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);
      }
    }
  };

  // Simulation handler to quickly test 1km proximity notifications in real-time
  const triggerSimulatedProximityAlert = (type: 'playmate' | 'event') => {
    if (type === 'playmate') {
      const testId = `sim-pm-${Date.now()}`;
      const sampleKids = [
        { name: 'Saanvi Hegde (4 yrs)', parent: 'Priya & Arvind Hegde', emoji: '🧸', id: 'pm-sim-saanvi' },
        { name: 'Reyansh Gowda (5 yrs)', parent: 'Rohan & Sneha Gowda', emoji: '🚂', id: 'pm-sim-reyansh' },
        { name: 'Neil Nair (7 yrs)', parent: 'Aditya & Radhika Nair', emoji: '🎨', id: 'pm-sim-neil' },
        { name: 'Anika Bhat (3 yrs)', parent: 'Siddharth & Ananya Bhat', emoji: '⭐', id: 'pm-sim-anika' },
        { name: 'Kabir Sharma (6 yrs)', parent: 'Ashwin & Pooja Sharma', emoji: '🧩', id: 'pm-sim-kabir' }
      ];
      // Pick random kid not already showing
      const existingTitles = new Set(proximityAlerts.map(a => a.title.toLowerCase()));
      const availableKids = sampleKids.filter(k => !existingTitles.has(k.name.toLowerCase()));
      const selectedKid = availableKids.length > 0
        ? availableKids[Math.floor(Math.random() * availableKids.length)]
        : sampleKids[Math.floor(Math.random() * sampleKids.length)];

      const dist = (0.2 + Math.random() * 0.6).toFixed(1);

      const newAlert: ProximityAlert = {
        id: `alert-${testId}`,
        type: 'playmate',
        title: selectedKid.name,
        subtitle: `Friendly Neighbor • Parent: ${selectedKid.parent}`,
        distanceKm: parseFloat(dist),
        distanceText: `${dist} km away`,
        photoUrl: 'https://images.unsplash.com/photo-1543332164-6e82f355badc?auto=format&fit=crop&q=80&w=300',
        avatarEmoji: selectedKid.emoji,
        timestamp: Date.now(),
        targetId: selectedKid.id,
        address: 'Immediate neighborhood (< 1 km)'
      };
      setProximityAlerts(prev => {
        const combined = [newAlert, ...prev];
        const deduped: ProximityAlert[] = [];
        const seenIds = new Set<string>();
        const seenNames = new Set<string>();
        for (const a of combined) {
          const idKey = a.targetId || a.id;
          const normTitle = a.title.trim().toLowerCase();
          if (!seenIds.has(idKey) && !seenNames.has(normTitle)) {
            seenIds.add(idKey);
            seenNames.add(normTitle);
            deduped.push(a);
          }
        }
        return deduped.slice(0, 2);
      });
      playSubtleProximityChime();
    } else {
      const testId = `sim-evt-${Date.now()}`;
      const sampleEvents = [
        'Sunset Origami & Clay Modeling Workshop',
        'Weekend Little Runners Sprint & Relay',
        'Neighborhood Board Game & Chess Circle',
        'Junior Science Magnet & Prism Lab'
      ];
      const randomEvent = sampleEvents[Math.floor(Math.random() * sampleEvents.length)];
      const dist = (0.3 + Math.random() * 0.5).toFixed(1);

      const newAlert: ProximityAlert = {
        id: `alert-${testId}`,
        type: 'event',
        title: randomEvent,
        subtitle: 'Tomorrow at 04:30 PM • Central Park Green Lawn',
        distanceKm: parseFloat(dist),
        distanceText: `${dist} km away`,
        photoUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80&w=600',
        avatarEmoji: '🎉',
        timestamp: Date.now(),
        targetId: `sim-evt-${Date.now()}`,
        address: 'Walking distance (0.4 km)'
      };
      setProximityAlerts(prev => {
        const combined = [newAlert, ...prev];
        const deduped: ProximityAlert[] = [];
        const seenIds = new Set<string>();
        const seenTitles = new Set<string>();
        for (const a of combined) {
          const idKey = a.targetId || a.id;
          const normTitle = a.title.trim().toLowerCase();
          if (!seenIds.has(idKey) && !seenTitles.has(normTitle)) {
            seenIds.add(idKey);
            seenTitles.add(normTitle);
            deduped.push(a);
          }
        }
        return deduped.slice(0, 2);
      });
      playSubtleProximityChime();
    }
  };

  // Secure connection state (restricting private parent communication)
  const [connectedIds, setConnectedIds] = useState<string[]>(() => {
    const cached = localStorage.getItem('vernunt_connected_ids');
    return cached ? JSON.parse(cached) : ['playmate-1', 'playmate-2'];
  });
  const [interestsSent, setInterestsSent] = useState<string[]>(() => {
    const cached = localStorage.getItem('vernunt_interests_sent');
    return cached ? JSON.parse(cached) : [];
  });
  const [interestsReceived, setInterestsReceived] = useState<string[]>(() => {
    const cached = localStorage.getItem('vernunt_interests_received');
    return cached ? JSON.parse(cached) : ['playmate-3']; // Elena & Leo wants to connect first!
  });
  const [blockedIds, setBlockedIds] = useState<string[]>(() => {
    const cached = localStorage.getItem('vernunt_blocked_ids');
    return cached ? JSON.parse(cached) : [];
  });

  // Saved / Bookmarked profiles state
  const [savedProfileIds, setSavedProfileIds] = useState<string[]>(() => {
    const cached = localStorage.getItem('vernunt_saved_profile_ids');
    return cached ? JSON.parse(cached) : ['playmate-1'];
  });

  useEffect(() => {
    localStorage.setItem('vernunt_saved_profile_ids', JSON.stringify(savedProfileIds));
  }, [savedProfileIds]);

  const handleToggleSaveProfile = (profileId: string) => {
    if (!userProfile) {
      setShowParentAuthModal(true);
      return;
    }
    setSavedProfileIds(prev => {
      const isAlreadySaved = prev.includes(profileId);
      const next = isAlreadySaved ? prev.filter(id => id !== profileId) : [...prev, profileId];
      if (!isAlreadySaved) {
        triggerToast('⭐ Profile saved to your bookmarks!');
        const target = profiles.find(p => p.id === profileId) || null;
        recordParentMlFeedback(userProfile, {
          eventType: 'PROFILE_SAVED',
          targetProfile: target
        });
      } else {
        triggerToast('Profile removed from bookmarks.');
      }
      return next;
    });
  };

  // Aadhaar Verification Dashboard States & Handlers
  const [showAadhaarVerifyModal, setShowAadhaarVerifyModal] = useState<boolean>(false);
  const [aadhaarActionMessage, setAadhaarActionMessage] = useState<string>('');
  const aadhaarSuccessCallbackRef = useRef<(() => void) | null>(null);

  const ensureAadhaarVerified = (actionMessage: string, onSuccess: () => void) => {
    if (!userProfile) {
      setShowParentAuthModal(true);
      return;
    }
    if (userProfile.aadhaarVerified) {
      onSuccess();
    } else {
      setAadhaarActionMessage(actionMessage);
      aadhaarSuccessCallbackRef.current = onSuccess;
      setShowAadhaarVerifyModal(true);
    }
  };

  const handleAadhaarVerifySuccess = async (updatedProfile: ChildProfile) => {
    const kycAddressHint = [
      (updatedProfile as any).apartmentCommunityName,
      (updatedProfile as any).currentAddress,
      updatedProfile.location?.address
    ]
      .filter((v) => typeof v === 'string' && v.trim().length > 2)
      .join(', ');

    let telemetry: Awaited<ReturnType<typeof captureUserTelemetry>> | null = null;
    try {
      telemetry = await Promise.race([
        captureUserTelemetry(kycAddressHint, { gpsTimeoutMs: 2800 }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3200))
      ]);
    } catch {
      telemetry = null;
    }

    const existingLat = updatedProfile.location?.lat;
    const existingLng = updatedProfile.location?.lng;
    const isExistingDefault =
      typeof existingLat === 'number' &&
      typeof existingLng === 'number' &&
      Math.abs(existingLat - 12.9716) < 0.0008 &&
      Math.abs(existingLng - 77.5946) < 0.0008;

    const finalProfile: ChildProfile = telemetry
      ? {
          ...updatedProfile,
          ipAddress: telemetry.ipAddress || updatedProfile.ipAddress,
          capturedLat: telemetry.capturedLat ?? updatedProfile.capturedLat,
          capturedLng: telemetry.capturedLng ?? updatedProfile.capturedLng,
          capturedLocationInfo: telemetry.capturedLocationInfo || updatedProfile.capturedLocationInfo,
          capturedAt: telemetry.capturedAt || updatedProfile.capturedAt,
          location: {
            lat:
              existingLat && !isExistingDefault
                ? existingLat
                : telemetry.capturedLat ?? existingLat ?? 12.9716,
            lng:
              existingLng && !isExistingDefault
                ? existingLng
                : telemetry.capturedLng ?? existingLng ?? 77.5946,
            address:
              updatedProfile.location?.address ||
              (updatedProfile as any).currentAddress ||
              'Bengaluru, Karnataka'
          }
        }
      : updatedProfile;

    setUserProfile(finalProfile);
    setShowAadhaarVerifyModal(false);

    // 1. Immediately update playmates state so Admin and Community reflect this KYC submission
    setPlaymates(prev => {
      const idx = prev.findIndex(p => p.id === finalProfile.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = finalProfile;
        return copy;
      }
      return [finalProfile, ...prev];
    });

    // 2. Persist locally to auth session and user cache
    persistAuthSession(finalProfile, finalProfile.userRole);

    // Dispatch instant admin KYC notification to ardha@vernunt.com and arjunmpgupta@gmail.com
    sendAdminKycPendingNotification({
      applicantId: finalProfile.id,
      applicantName: finalProfile.parentName || 'Verified Parent',
      applicantRole: finalProfile.userRole || 'Parent',
      applicantPhone: finalProfile.phoneNumber || '',
      applicantEmail: finalProfile.email,
      currentAddress: (finalProfile as any).currentAddress || finalProfile.location?.address,
      apartmentCommunityName: (finalProfile as any).apartmentCommunityName,
      childName: finalProfile.childName,
      childAge: finalProfile.childAge,
      aadhaarDocName: finalProfile.aadhaarDocName,
      addressProofDocName: (finalProfile as any).addressProofDocName,
      addressProofDocType: (finalProfile as any).addressProofDocType,
      submittedAt: new Date().toISOString()
    });

    // 3. Immediately persist KYC submission to backend server
    try {
      fetch('/api/users/kyc-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: finalProfile.id,
          parentName: finalProfile.parentName,
          childName: finalProfile.childName,
          userRole: finalProfile.userRole,
          phoneNumber: finalProfile.phoneNumber,
          email: finalProfile.email,
          aadhaarNumber: finalProfile.aadhaarNumber,
          aadhaarVerified: finalProfile.aadhaarVerified,
          aadhaarDocName: finalProfile.aadhaarDocName,
          aadhaarDocUrl: finalProfile.aadhaarDocUrl,
          aadhaarDocSize: finalProfile.aadhaarDocSize,
          addressProofDocName: finalProfile.addressProofDocName,
          addressProofDocUrl: finalProfile.addressProofDocUrl,
          addressProofDocType: (finalProfile as any).addressProofDocType || 'Aadhaar Card',
          currentAddress: (finalProfile as any).currentAddress || finalProfile.location?.address,
          apartmentCommunityName: (finalProfile as any).apartmentCommunityName,
          ipAddress: finalProfile.ipAddress,
          capturedLat: finalProfile.capturedLat,
          capturedLng: finalProfile.capturedLng,
          capturedLocationInfo: finalProfile.capturedLocationInfo,
          capturedAt: finalProfile.capturedAt,
          location: finalProfile.location,
          kycSubmitted: true,
          verificationStatus: finalProfile.verificationStatus || 'PENDING'
        })
      }).catch(err => console.debug('Backend KYC submit sync note:', err));
    } catch (_syncErr) {
      console.debug('Backend KYC submit note:', _syncErr);
    }

    // 4. Also persist directly to Firestore cloud database (strip undefined values so setDoc never fails)
    try {
      const cleanProfile = JSON.parse(JSON.stringify({
        ...finalProfile,
        kycSubmitted: true,
        kycStatus: finalProfile.verificationStatus === VerificationStatus.VERIFIED ? 'verified' : 'pending',
        updatedAt: new Date().toISOString()
      }));
      setDoc(doc(db, 'users', finalProfile.id), cleanProfile, { merge: true }).catch(err => {
        console.debug('Firestore KYC write note:', err);
      });
    } catch (_fsErr) {
      console.debug('Firestore KYC sync note:', _fsErr);
    }

    // 5. Notify user that their KYC submission is under review
    if (finalProfile.email && finalProfile.email.includes('@')) {
      dispatchEmailNotification({
        toEmail: finalProfile.email,
        recipientName: finalProfile.parentName,
        type: 'kyc_submitted',
        details: {
          docType: (finalProfile as any).addressProofDocType || 'Aadhaar / Government ID'
        }
      }).catch(() => {});
    }

    // Trigger the original pending callback if it exists
    if (aadhaarSuccessCallbackRef.current) {
      aadhaarSuccessCallbackRef.current();
      aadhaarSuccessCallbackRef.current = null;
    }
  };

  const handleAcceptConnection = (partnerId: string) => {
    if (!userProfile) {
      setShowParentAuthModal(true);
      return;
    }
    ensureAadhaarVerified(
      "To accept incoming peer requests, connect with playmates, and swap private dashboard contacts, Aadhaar authentication is required.",
      () => {
        const updatedConn = [...connectedIds, partnerId];
        const updatedRecv = interestsReceived.filter(id => id !== partnerId);
        setConnectedIds(updatedConn);
        setInterestsReceived(updatedRecv);
        localStorage.setItem('vernunt_connected_ids', JSON.stringify(updatedConn));
        localStorage.setItem('vernunt_interests_received', JSON.stringify(updatedRecv));

        // Enqueue to background sync outbox for offline resilience and Firebase sync
        try {
          queueAcceptConnection(partnerId, userProfile);
          const acceptedPartner = profiles.find(p => p.id === partnerId) || null;
          recordParentMlFeedback(userProfile, {
            eventType: 'CONNECTION_ACCEPTED',
            targetProfile: acceptedPartner
          });

          // Dispatch automated Playtime / Connection Accepted email notification
          const partnerEmail = (acceptedPartner as any)?.email;
          if (acceptedPartner && partnerEmail && String(partnerEmail).includes('@')) {
            dispatchEmailNotification({
              toEmail: partnerEmail,
              recipientName: acceptedPartner.parentName,
              type: 'playdate_accepted',
              details: {
                accepterName: userProfile.parentName,
                childName: userProfile.childName,
                neighborhood: userProfile.neighbourhood || 'Bangalore'
              }
            }).catch(() => {});
          }
          if (userProfile.email && userProfile.email.includes('@') && acceptedPartner) {
            dispatchEmailNotification({
              toEmail: userProfile.email,
              recipientName: userProfile.parentName,
              type: 'playdate_accepted',
              subject: `🤝 Connected with ${acceptedPartner.parentName} on Vernunt!`,
              details: {
                accepterName: acceptedPartner.parentName,
                childName: acceptedPartner.childName,
                neighborhood: acceptedPartner.neighbourhood || 'Bangalore'
              }
            }).catch(() => {});
          }
        } catch (err) {
          console.debug('Sync outbox accept note:', err);
        }

        confetti({
          particleCount: 100,
          spread: 60,
          origin: { y: 0.65 },
          colors: ['#f97316', '#fbbf24', '#10b981']
        });
      }
    );
  };

  const handleSendConnectionRequest = (partnerId: string) => {
    if (!userProfile) {
      setShowParentAuthModal(true);
      return;
    }
    if (!userProfile.subscriptionActive) {
      alert("👑 To send connect requests to neighborhood parents, please activate any Kids Connect Club plan (including Free Plan) first!");
      setActiveTab('billing');
      return;
    }
    ensureAadhaarVerified(
      "To request playmate match connect with local active parents on the playground map, Aadhaar integration is required.",
      () => {
        if (interestsSent.includes(partnerId) || connectedIds.includes(partnerId)) {
          triggerToast("Connection request is already sent or connected!", "Connected");
          return;
        }
        
        const updatedSent = [...interestsSent, partnerId];
        setInterestsSent(updatedSent);
        localStorage.setItem('vernunt_interests_sent', JSON.stringify(updatedSent));

        // Enqueue to background sync outbox
        try {
          queueConnectionRequest(partnerId, userProfile);
        } catch (err) {
          console.debug('Sync outbox connect note:', err);
        }

        // Dispatch email notification to recipient parent & update Parent-Only ML weights
        try {
          const partnerProfile = profiles.find(p => p.id === partnerId);
          if (partnerProfile) {
            recordParentMlFeedback(userProfile, {
              eventType: 'WAVE_SENT',
              targetProfile: partnerProfile
            });
            dispatchEmailNotification({
              toEmail: (partnerProfile as any).email || 'parent@vernunt.org',
              recipientName: partnerProfile.parentName,
              type: 'playdate_request',
              details: {
                requesterName: userProfile?.parentName || 'Vernunt Parent',
                childName: userProfile?.childName || 'Playmate',
                childAge: userProfile?.childAge,
                neighborhood: userProfile?.neighbourhood || 'Bangalore'
              }
            });
          }
        } catch (emailErr) {
          console.debug('Connect email notification notice:', emailErr);
        }

        triggerToast("💌 Connect request sent to parent! Awaiting parent review & approval...", "Request Sent (Pending)");
      }
    );
  };

  const handleBlockParent = (partnerId: string) => {
    const updatedBlocked = [...blockedIds, partnerId];
    setBlockedIds(updatedBlocked);
    localStorage.setItem('vernunt_blocked_ids', JSON.stringify(updatedBlocked));
    
    // Also remove from connections and pending interests just in case
    setConnectedIds(prev => {
      const filtered = prev.filter(id => id !== partnerId);
      localStorage.setItem('vernunt_connected_ids', JSON.stringify(filtered));
      return filtered;
    });
    setInterestsSent(prev => {
      const filtered = prev.filter(id => id !== partnerId);
      localStorage.setItem('vernunt_interests_sent', JSON.stringify(filtered));
      return filtered;
    });
    setInterestsReceived(prev => {
      const filtered = prev.filter(id => id !== partnerId);
      localStorage.setItem('vernunt_interests_received', JSON.stringify(filtered));
      return filtered;
    });

    alert("ℹ️ Parent blocked and removed from all views instantly.");
  };

  const handleUnlockPhoneByCredit = async (targetId: string) => {
    if (!userProfile) {
      alert("Please register or log in first.");
      return;
    }
    const currentCredits = userProfile.contactViewCredits || 0;
    if (currentCredits <= 0) {
      alert("No view credits remaining. Please refer other parents to receive further contacts view credits.");
      setActiveTab('referrals');
      return;
    }

    const unlockedIds = [...(userProfile.unlockedPhoneIds || [])];
    if (!unlockedIds.includes(targetId)) {
      unlockedIds.push(targetId);
    }

    const updatedProfile: ChildProfile = {
      ...userProfile,
      contactViewCredits: currentCredits - 1,
      unlockedPhoneIds: unlockedIds
    };

    setUserProfile(updatedProfile);

    if (auth.currentUser) {
      try {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(userRef, updatedProfile, { merge: true });
      } catch (err) {
        console.error("Firestore persistence failure:", err);
      }
    }

    confetti({
      particleCount: 55,
      spread: 35,
      colors: ['#fbbf24', '#3b82f6', '#10b981']
    });

    alert("🎉 Parent Contact Mobile Decrypted! Balance: " + (currentCredits - 1) + " credits.");
  };

  // Modal display toggles
  const [detailModalProfile, setDetailModalProfile] = useState<ChildProfile | null>(null);
  const handledSharedProfileRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const targetId = new URLSearchParams(window.location.search).get('profile')?.trim();
      if (!targetId || handledSharedProfileRef.current === targetId) return;

      if (userProfile?.id && userProfile.id === targetId) {
        handledSharedProfileRef.current = targetId;
        setActiveTab('profile');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const matched = playmates.find((p) => p.id === targetId);
      if (matched) {
        handledSharedProfileRef.current = targetId;
        setSelectedPlaymate(matched);
        setDetailModalProfile(matched);
        return;
      }

      // Single-document fallback when shared profile lies beyond the initial capped discovery batch
      handledSharedProfileRef.current = targetId;
      getDoc(doc(db, 'users', targetId))
        .then((snap) => {
          if (!snap.exists()) return;
          const docData = snap.data() as ChildProfile;
          const lat = typeof docData.location?.lat === 'number' ? docData.location.lat : 12.9716;
          const lng = typeof docData.location?.lng === 'number' ? docData.location.lng : 77.5946;
          const resolved: ChildProfile = {
            ...docData,
            id: docData.id || snap.id,
            location: {
              lat,
              lng,
              address: docData.location?.address || docData.area || docData.city || 'Bengaluru, Karnataka',
            },
          };
          setSelectedPlaymate(resolved);
          setDetailModalProfile(resolved);
        })
        .catch(() => {
          // Ignore non-fatal lookup errors for shared profile links
        });
    } catch {
      // Ignore malformed query parameters
    }
  }, [playmates, userProfile?.id]);
  const [activeReportProfile, setActiveReportProfile] = useState<ChildProfile | null>(null);
  const [activeVerifyProfile, setActiveVerifyProfile] = useState<ChildProfile | null>(null);
  const [showSOSModal, setShowSOSModal] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalPolicyTab>(() => {
    if (typeof window !== 'undefined') {
      try {
        const p = new URLSearchParams(window.location.search).get('legal');
        if (p) return p as LegalPolicyTab;
        const path = window.location.pathname.toLowerCase();
        if (path.includes('groups-privacy')) return 'groups-privacy';
        if (path.includes('privacy')) return 'privacy';
        if (path.includes('cookie')) return 'cookie';
        if (path.includes('shipping')) return 'shipping';
        if (path.includes('refund')) return 'refund';
        if (path.includes('disclaimer')) return 'disclaimer';
        if (path.includes('grievance')) return 'grievance';
        if (path.includes('child-safety')) return 'child-safety';
        if (path.includes('seller')) return 'seller-terms';
        if (path.includes('b2b-sla')) return 'b2b-sla';
        if (path.includes('agreements')) return 'agreements';
        if (path.includes('safety')) return 'safety';
      } catch (_e) {
        // Fallback to default terms tab
      }
    }
    return 'terms';
  });
  const [showLegalModal, setShowLegalModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const p = new URLSearchParams(window.location.search);
        const path = window.location.pathname.toLowerCase();
        return !!p.get('legal') || path.startsWith('/legal/') || path === '/terms' || path === '/privacy' || path === '/refund-policy' || path === '/shipping-policy';
      } catch (_e) {
        // Fallback to hidden
      }
    }
    return false;
  });
  const [showDpdpPrivacyModal, setShowDpdpPrivacyModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const p = new URLSearchParams(window.location.search);
        const path = window.location.pathname.toLowerCase();
        return p.get('modal') === 'dpdp' || path === '/dpdp-rights' || path === '/privacy-center';
      } catch (_e) {
        return false;
      }
    }
    return false;
  });
  const [dpdpInitialTab, setDpdpInitialTab] = useState<DpdpModalTab>('consents');

  useEffect(() => {
    const handleOpenPrivacyCenter = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: DpdpModalTab }>).detail;
      setDpdpInitialTab(detail?.tab || 'consents');
      setShowDpdpPrivacyModal(true);
    };
    const handleOpenLegalPolicy = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: LegalPolicyTab }>).detail;
      if (detail?.tab) setLegalModalTab(detail.tab);
      setShowLegalModal(true);
    };
    window.addEventListener('vernunt_open_privacy_center', handleOpenPrivacyCenter);
    window.addEventListener('vernunt_open_legal_policy', handleOpenLegalPolicy);
    return () => {
      window.removeEventListener('vernunt_open_privacy_center', handleOpenPrivacyCenter);
      window.removeEventListener('vernunt_open_legal_policy', handleOpenLegalPolicy);
    };
  }, []);

  const [showGoogleSeoModal, setShowGoogleSeoModal] = useState(false);
  const [showKannadaVoiceModal, setShowKannadaVoiceModal] = useState<boolean>(false);
  const [showContactUsModal, setShowContactUsModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const path = window.location.pathname.toLowerCase();
      return p.get('modal') === 'contact' || path === '/contact';
    }
    return false;
  });
  const [showAboutUsModal, setShowAboutUsModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const path = window.location.pathname.toLowerCase();
      return p.get('modal') === 'about' || p.get('modal') === 'leadership' || path === '/about' || path === '/leadership';
    }
    return false;
  });
  const [showSocialShareModal, setShowSocialShareModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        return params.get('share') === 'true' || window.location.pathname.startsWith('/share');
      } catch (_e) {
        return false;
      }
    }
    return false;
  });
  const [activeShareItem, setActiveShareItem] = useState<ShareableItem | null>(null);

  const handleOpenShare = (itemId?: string) => {
    if (itemId) {
      const match = PLATFORM_SHAREABLE_LINKS.find(p => p.id === itemId);
      if (match) {
        setActiveShareItem(match);
        setShowSocialShareModal(true);
        return;
      }
    }
    const currentPath = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : `/${activeTab}`;
    const match = PLATFORM_SHAREABLE_LINKS.find(p => p.path === currentPath || p.id === activeTab) || PLATFORM_SHAREABLE_LINKS[0];
    setActiveShareItem(match);
    setShowSocialShareModal(true);
  };

  const handleNavigateFromShare = (item: ShareableItem) => {
    switch (item.id) {
      case 'home':
      case 'radar':
      case 'parks':
      case 'events':
      case 'groups':
      case 'store':
      case 'knowledge':
      case 'about':
        if (item.id === 'parks') {
          setActiveTab('radar');
          setPlaymateSubCategory('parks');
        } else {
          setActiveTab(item.id as any);
        }
        window.history.pushState({}, '', item.path);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'vendor':
      case 'host':
      case 'care':
        handleOpenPortal(item.id as PortalType);
        break;
      case 'terms':
      case 'privacy':
      case 'cookie':
      case 'safety':
      case 'shipping':
      case 'refund':
      case 'disclaimer':
      case 'grievance':
      case 'child-safety':
      case 'seller-terms':
      case 'groups-privacy':
      case 'b2b-sla':
      case 'agreements':
        setLegalModalTab(item.id as LegalPolicyTab);
        setShowLegalModal(true);
        window.history.pushState({}, '', item.path);
        break;
      case 'delete-account':
      case 'delete-data':
        window.location.href = item.path;
        break;
      case 'contacts-privacy':
        setShowContactsPrivacyModal(true);
        window.history.pushState({}, '', '/privacy-mode');
        break;
      case 'contact':
        setShowContactUsModal(true);
        window.history.pushState({}, '', '/contact');
        break;
      case 'android-apk':
        window.open('/api/download/android-apk', '_blank');
        break;
      case 'ios-app':
        setShowIosAppModal(true);
        break;
      default:
        window.history.pushState({}, '', item.path);
    }
  };
  const [showInstagramFlyerModal, setShowInstagramFlyerModal] = useState<boolean>(false);
  const [showEventBuyerRegModal, setShowEventBuyerRegModal] = useState<boolean>(false);
  const [voiceInitialLanguage, setVoiceInitialLanguage] = useState<string>('en-IN');

  // Show parent registration prompt 5 seconds after opening the app for signed-out visitors
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (userProfile || auth.currentUser || isAuthenticating || appMode !== 'dashboard') {
      setShowParentPlaytimePrompt(false);
      return;
    }
    const excludedTabs = new Set(['admin', 'host', 'vendor', 'care', 'partner_onboarding']);
    if (excludedTabs.has(activeTab)) return;
    if (
      showParentAuthModal ||
      showRoleSelectModal ||
      portalAuthModalState.isOpen ||
      showLegalModal ||
      showChildComplianceModal ||
      showContactUsModal ||
      showAboutUsModal ||
      showSocialShareModal ||
      showDpdpPrivacyModal ||
      detailModalProfile
    ) {
      return;
    }
    try {
      if (sessionStorage.getItem('vernunt_parent_reg_prompt_dismissed_v1') === '1') {
        return;
      }
    } catch {
      // ignore storage errors
    }

    const timer = window.setTimeout(() => {
      if (!auth.currentUser) {
        setShowParentPlaytimePrompt(true);
      }
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [
    userProfile,
    isAuthenticating,
    appMode,
    activeTab,
    showParentAuthModal,
    showRoleSelectModal,
    portalAuthModalState.isOpen,
    showLegalModal,
    showChildComplianceModal,
    showContactUsModal,
    showAboutUsModal,
    showSocialShareModal,
    showDpdpPrivacyModal,
    detailModalProfile,
  ]);

  // Handle Sign Up with optional pre-verified details
  const handleStartSignUp = (
    role: 'Parent' | 'Daycare Center' | 'Event Organizer' | 'Portfolio Professional' | 'Influencer',
    details?: { phone?: string; email?: string; phoneVerified?: boolean; emailVerified?: boolean; parentName?: string; photoUrl?: string }
  ) => {
    capturePostAuthReturnTab();
    setIsLoading(true);
    setLoadingTitle(
      role === 'Parent' 
        ? 'Loading family registration workspace...' 
        : role === 'Daycare Center'
        ? 'Loading Daycare & Creche Center registration workspace...'
        : role === 'Event Organizer'
        ? 'Loading events, class and activities host registration workspace...'
        : role === 'Influencer'
        ? 'Loading Creator & Influencer Ambassador registration workspace...'
        : 'Loading partner registration workspace...'
    );
    setSuggestedRegisterRole(role);
    if (details) {
      setPendingRegisterDetails(prev => ({ ...prev, ...details }));
    }
    setShowRoleSelectModal(false);
    setAppMode('register');
    setIsLoading(false);
  };

  const handleQuickStartPlayground = () => {
    setIsLoading(true);
    setLoadingTitle('Spanning localized Ayaan playground radars...');
    
    const demoExpiry = new Date();
    demoExpiry.setDate(demoExpiry.getDate() + 365);
    
    // Generate a beautiful, pre-populated, demo-ready playground profile
    const demoProfile: ChildProfile = {
      id: 'playground-user',
      parentName: 'Arjun Gupta', // Keeps user requested parent identity
      childName: 'Ayaan',
      gradeLevel: 'Grade 1',
      childAge: 6,
      childGender: 'Boy',
      playStyle: 'Quiet & Creative',
      bio: 'Ayaan is an imaginative, friendly child who is obsessed with building high Lego towers, sketching rockets, and chasing mini-soccer relays on grassy yards!',
      location: {
        lat: 19.1663,
        lng: 72.8526,
        address: 'Oberoi Garden City, Goregaon, Mumbai, India'
      },
      locationSharing: LocationSharing.PRECISE,
      verificationStatus: VerificationStatus.VERIFIED,
      interests: ['Lego Sets', 'Sketching', 'Mini Soccer'],
      photoUrl: 'https://images.unsplash.com/photo-1602030028438-4cf153cba9e7?auto=format&fit=crop&q=80&w=400',
      subscriptionActive: true,
      subscriptionPlan: 'yearly',
      subscriptionExpiryDate: demoExpiry.toISOString().split('T')[0],
      contactViewCredits: 10
    };

    setTimeout(() => {
      setUserProfile(demoProfile);
      setAppMode('dashboard');
    }, 1500);
  };

  const handleCompleteRegistration = async (newProfile: ChildProfile, options?: { openCreateWizard?: boolean }) => {
    setIsLoading(true);
    setLoadingTitle('Saving verified parent profile...');

    try {
      // Ensure Firebase Auth session exists so Firestore security rules allow persistent write
      if (!auth.currentUser) {
        try {
          await Promise.race([
            (async () => {
              const { signInAnonymously } = await import('firebase/auth');
              await signInAnonymously(auth);
            })(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Auth timeout')), 2500))
          ]);
        } catch (anonErr) {
          console.debug('Anonymous auth session note:', anonErr);
        }
      }
      
      const uid = auth.currentUser?.uid || newProfile.id || `user-${Date.now()}`;
      const autoReferralCode = `REF-${(newProfile.parentName || 'PARENT').split(' ')[0].toUpperCase()}-${uid.slice(0, 4).toUpperCase()}`;
      const sessionReferral = sessionStorage.getItem('vernunt_referral_code') || undefined;
      const activeAffiliateCode = sessionStorage.getItem('vernunt_active_affiliate_ref') || localStorage.getItem('vernunt_active_affiliate_ref') || undefined;

      // Clean undefined fields recursively for Firestore safety (including objects within arrays)
      const cleanObject = (obj: any): any => {
        if (obj === null || obj === undefined) return null;
        if (Array.isArray(obj)) {
          return obj
            .filter(item => item !== undefined)
            .map(item => (typeof item === 'object' && item !== null ? cleanObject(item) : item));
        }
        if (typeof obj === 'object') {
          const out: any = {};
          Object.keys(obj).forEach(key => {
            if (obj[key] !== undefined) {
              out[key] = cleanObject(obj[key]);
            }
          });
          return out;
        }
        return obj;
      };

      const nowIso = new Date().toISOString();
      const profileWithId: ChildProfile = { 
        ...newProfile, 
        id: uid, 
        email: auth.currentUser?.email || newProfile.email || undefined,
        createdAt: newProfile.createdAt || nowIso,
        registeredAt: newProfile.registeredAt || nowIso,
        updatedAt: nowIso,
        referralCode: autoReferralCode,
        contactViewCredits: newProfile.contactViewCredits || 0,
        referralCount: newProfile.referralCount || 0,
        // Default affiliate status enabled for all registered parents / organizers
        affiliateStatus: 'active',
        affiliateTier: 'Silver',
        affiliateCommissionRate: 15,
        affiliateCode: autoReferralCode
      };

      if (activeAffiliateCode) {
        profileWithId.affiliateReferredBy = activeAffiliateCode;
      }

      if (sessionReferral) {
        profileWithId.referredByCode = sessionReferral;
        // Newly referred parent receives +1 view credit immediately
        profileWithId.contactViewCredits = (profileWithId.contactViewCredits || 0) + 1;
      }

      const savedRole = profileWithId.userRole || 'Parent';

      // Always persist authenticated session state locally first so session persists across reloads
      persistAuthSession(profileWithId, savedRole);

      const cleanedData = cleanObject(profileWithId);

      // Save locally immediately
      try {
        localStorage.setItem('vernunt_cached_profile_' + uid, JSON.stringify(profileWithId));
        localStorage.setItem('vernunt_active_user_id', uid);

        // Register contact in ultra-fast local lookup cache
        const rawContacts = localStorage.getItem('vernunt_known_contacts');
        const knownSet = new Set<string>(rawContacts ? JSON.parse(rawContacts) : []);
        if (profileWithId.phoneNumber) {
          const cleanP = profileWithId.phoneNumber.replace(/\D/g, '').slice(-10);
          if (cleanP) {
            knownSet.add(cleanP);
            knownSet.add('+91' + cleanP);
          }
        }
        if (profileWithId.email) {
          knownSet.add(profileWithId.email.trim().toLowerCase());
        }
        localStorage.setItem('vernunt_known_contacts', JSON.stringify(Array.from(knownSet).slice(-500)));
      } catch (e) {
        console.warn('Local storage write note:', e);
      }

      // Immediately add new profile to playmates list so AdminDashboard and Community see it right away
      setPlaymates(prev => [profileWithId, ...prev.filter(p => p.id !== profileWithId.id)]);

      // Immediately persist user to backend server store so Admin dashboard can review immediately
      try {
        const regResp = await fetch('/api/users/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cleanedData)
        });
        if (!regResp.ok) {
          const errData = await regResp.json().catch(() => ({}));
          console.warn('Backend user register rejected:', regResp.status, errData?.error || errData);
        }
      } catch (_syncErr) {
        console.debug('Backend user register note:', _syncErr);
      }

      // CRITICAL: Persist newly signed-up user profile directly to Firestore cloud database with timeout
      try {
        await Promise.race([
          setDoc(doc(db, 'users', uid), cleanedData, { merge: true }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Cloud sync timeout')), 2500))
        ]);
        console.log('✅ User registration successfully persisted to Firestore:', uid);
      } catch (err) {
        console.warn("Firestore write error during registration, proceeding with local verified session:", err);
      }

      // Credit the affiliate partner or general referrer if code present
      const attributionCode = activeAffiliateCode || sessionReferral;
      if (attributionCode) {
        try {
          const { collection, query, where, getDocs, updateDoc, increment } = await import('firebase/firestore');
          const usersRef = collection(db, 'users');
          const q = query(usersRef, where('referralCode', '==', attributionCode));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            const referrerDoc = querySnapshot.docs[0];
            await updateDoc(doc(db, 'users', referrerDoc.id), {
              contactViewCredits: increment(1),
              referralCount: increment(1),
              affiliateTotalCustomersReferred: increment(1)
            });
            console.log("🎁 Successfully credited referrer profile ID:", referrerDoc.id);
          }
        } catch (refErr) {
          console.error("Failed to update credit for referrer:", refErr);
        }
      }

      // Always succeed and navigate to dashboard smoothly
      setUserProfile(profileWithId);
      setUserRole(savedRole);
      setAppMode('dashboard');
      
      // If user registered as Daycare Center or opted into Daycare / Babysitter hosting, sync to daycarePlayhomes
      if (savedRole === 'Daycare Center' || (profileWithId as any).isDaycareHost) {
        const daycareProfile: DaycarePlayhomeProfile = {
          id: `daycare-${uid}`,
          name: profileWithId.companyName || profileWithId.parentName || 'Verified Daycare Center',
          type: (profileWithId as any).daycareType || (savedRole === 'Daycare Center' ? 'DaycareCenter' : 'ParentHome'),
          hostName: profileWithId.parentName || 'Center Director',
          contactPhone: profileWithId.phoneNumber || '',
          contactEmail: profileWithId.email || '',
          hourlyRate: (profileWithId as any).hourlyRate ?? 180,
          halfDayRate: (profileWithId as any).halfDayRate,
          fullDayRate: (profileWithId as any).fullDayRate,
          monthlyRate: (profileWithId as any).monthlyRate,
          address: profileWithId.location?.address || 'Local Neighborhood',
          distanceKm: 0.4,
          lat: profileWithId.location?.lat || 19.0760,
          lng: profileWithId.location?.lng || 72.8777,
          capacity: (profileWithId as any).capacity || 15,
          availableSlotsCount: (profileWithId as any).capacity || 8,
          rating: 5.0,
          reviewsCount: 1,
          verified: true,
          licenseNumber: profileWithId.companyRegNumber || (profileWithId as any).licenseNumber,
          staffToChildRatio: (profileWithId as any).staffToChildRatio || '1:4',
          cctvLiveStreamAvailable: (profileWithId as any).cctvLiveStreamAvailable ?? true,
          operatingHours: (profileWithId as any).operatingHours || '08:00 AM - 07:30 PM',
          operatingDays: (profileWithId as any).operatingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
          ageGroupsServed: (profileWithId as any).ageGroupsServed || ['Infants (6m - 18m)', 'Toddlers (18m - 3y)', 'Pre-K (3y - 6y)'],
          amenities: (profileWithId as any).amenities || [
            'Live CCTV Access for Parents',
            'Air Conditioned Child-Safe Rooms',
            'Sterilized Infant Nap Cribs',
            'Pediatric First-Aid On-site',
            'Nutritious Pure Vegetarian Meals',
            'Enclosed Outdoor Play Zone'
          ],
          emergencyMedicalTieUp: (profileWithId as any).emergencyMedicalTieUp || 'Apollo Cradle Hospital (0.8 km)',
          photos: (profileWithId as any).facilityPhotos || [
            profileWithId.photoUrl || 'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?auto=format&fit=crop&q=80&w=600'
          ],
          description: profileWithId.bio || 'Certified premium daycare and playhome with strict child safety protocols and live camera streaming.',
          documents: (profileWithId as any).verificationDocs || [
            { name: 'Government Trade / Educational License', url: profileWithId.companyDocUrl || '#', verified: true },
            { name: 'Director Aadhaar Verification', url: profileWithId.aadhaarDocUrl || '#', verified: true }
          ],
          instantBooking: true,
          minimumNoticeHours: 1
        };

        setDaycarePlayhomes(prev => {
          const filtered = prev.filter(d => d.id !== daycareProfile.id);
          const updated = [daycareProfile, ...filtered];
          try {
            localStorage.setItem('vernunt_daycare_playhomes', JSON.stringify(updated));
          } catch (e) {
            console.debug('Daycare storage sync note:', e);
          }
          return updated;
        });
      }

      const postSignupTab = resolvePostAuthTargetTab(savedRole, options);
      if (savedRole === 'Event Organizer' && options?.openCreateWizard) {
        setActiveTab('events');
        setOpenEventWizardOnMount(true);
      } else {
        setActiveTab(postSignupTab);
      }

      try {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
      } catch (e) {
        // ignore
      }
    } catch (regError) {
      console.error("Critical error completing registration:", regError);
      // Fallback: still transition user to dashboard with the completed profile
      const fallbackRole = newProfile.userRole || 'Parent';
      setUserProfile(newProfile);
      setUserRole(fallbackRole);
      setAppMode('dashboard');
      setActiveTab(resolvePostAuthTargetTab(fallbackRole));
      persistAuthSession(newProfile, fallbackRole);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogOut = async () => {
    setIsLoading(true);
    setLoadingTitle('Signing out...');
    postAuthReturnTabRef.current = null;
    try {
      sessionStorage.removeItem(POST_AUTH_RETURN_TAB_KEY);
      sessionStorage.removeItem('vernunt_swap_return_product_key');
    } catch {
      // ignore
    }
    try {
      clearAuthSession();
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch (e) {
      console.error('Sign-out error:', e);
    } finally {
      clearAuthSession();
      setUserProfile(null);
      setUserRole('Parent');
      setAppMode('dashboard');
      setActiveTab('home');
      setIsLoading(false);
      setIsAuthenticating(false);
    }
  };

  const handleSignOut = handleLogOut;

  const handleSelectPlaymate = (profile: ChildProfile) => {
    setSelectedPlaymate(profile);
  };

  const handleBookPlaydateTrigger = (profile: ChildProfile) => {
    if (!userProfile) {
      setShowParentAuthModal(true);
      return;
    }
    ensureAadhaarVerified(
      "Aadhaar verification is mandatory to schedule and book playdates with neighborhood families.",
      () => {
        setSelectedPlaymate(profile);
        setActiveTab('planner');
      }
    );
  };

  const handleOpenChatTrigger = (profile: ChildProfile, templateMessage?: string) => {
    if (!userProfile) {
      setShowParentAuthModal(true);
      return;
    }
    ensureAadhaarVerified(
      "Aadhaar verification is mandatory to send direct messages and connect with other parents.",
      () => {
        setConnectedIds(prev => prev.includes(profile.id) ? prev : [...prev, profile.id]);
        setSelectedPlaymate(profile);
        if (templateMessage) {
          setChatPreFilledMessage(templateMessage);
        }
        setActiveTab('chat');
      }
    );
  };

  const handleCompleteVerification = () => {
    if (userProfile) {
      setUserProfile({
        ...userProfile,
        verificationStatus: VerificationStatus.VERIFIED
      });
    }
  };

  // Filter playmates list in Kilometers and other required criteria (Memoized for high-fps performance)
  const filteredPlaymates = React.useMemo(() => {
    const cleanQuery = deferredSearchQuery.trim().toLowerCase();
    const hasInterests = selectedInterests.length > 0;
    const lowerInterests = hasInterests ? selectedInterests.map(i => i.toLowerCase()) : [];
    const hasActivities = selectedPreferredActivities.length > 0;
    const lowerActivities = hasActivities ? selectedPreferredActivities.map(a => a.toLowerCase()) : [];
    const targetLang = filterLanguage !== 'All' ? filterLanguage.split('/')[0].trim().toLowerCase() : '';
    const now = Date.now();

    const results: (ChildProfile & { _cachedDistance: number })[] = [];
    const uniquePlaymates = deduplicatePlaymates(playmates, { excludeInvalidChildren: true });

    for (let i = 0; i < uniquePlaymates.length; i++) {
      const p = uniquePlaymates[i];
      // Exclude if parent or profile is blocked by user locally
      if (blockedIds.includes(p.id)) continue;

      // Exclude if parent or profile is blocked/suspended by admin
      if (p.isBlocked) continue;

      // 1. Distance filter (in kilometers)
      const pLat = p.location?.lat ?? (typeof (p as any).lat === 'number' ? (p as any).lat : 12.9716);
      const pLng = p.location?.lng ?? (typeof (p as any).lng === 'number' ? (p as any).lng : 77.5946);
      const distanceKm = getHaversineDistance(userLat, userLng, pLat, pLng);
      if (distanceKm > deferredMaxDistanceKm) continue;

      // 2. Play style filter
      if (filterPlayStyle !== 'All') {
        const pStyleLower = p.playStyle.toLowerCase();
        const fStyleLower = filterPlayStyle.toLowerCase();
        if (filterPlayStyle === 'Outdoor') {
          if (!pStyleLower.includes('outdoor') && !pStyleLower.includes('sporty')) continue;
        } else if (filterPlayStyle === 'Indoor') {
          if (!pStyleLower.includes('indoor') && !pStyleLower.includes('quiet') && !pStyleLower.includes('creative')) continue;
        } else {
          if (!pStyleLower.includes(fStyleLower)) continue;
        }
      }

      // 3. Age bracket category group matching
      if (filterAgeGroup !== 'All') {
        const age = p.childAge;
        if (filterAgeGroup === 'Infant' && (age < 0 || age > 1)) continue;
        if (filterAgeGroup === 'Toddler' && (age < 1 || age > 2)) continue;
        if (filterAgeGroup === 'Preschool' && (age < 3 || age > 4)) continue;
        if (filterAgeGroup === 'Kindergarten' && (age < 5 || age > 6)) continue;
        if (filterAgeGroup === 'SchoolAge' && age < 7) continue;
      }

      // Precise continuous age range filter
      if (p.childAge < filterMinAge || p.childAge > filterMaxAge) continue;

      // 4. Gender filter
      if (filterGender !== 'All' && p.childGender !== filterGender) continue;

      // 5. Language barrier/Demographic filter
      if (targetLang) {
        const languages = p.languagesKnown || [];
        const matchesKnown = languages.some(l => {
          const lNorm = l.toLowerCase().trim();
          return lNorm.includes(targetLang) || targetLang.includes(lNorm);
        });
        const matchesMother = p.motherTongue ? (
          p.motherTongue.toLowerCase().trim().includes(targetLang) || targetLang.includes(p.motherTongue.toLowerCase().trim())
        ) : false;
        if (!matchesKnown && !matchesMother) continue;
      }

      // 6. Fuzzy text matching (Name, Interests, Bio, Parent Profession)
      if (cleanQuery) {
        const nameMatch = p.childName.toLowerCase().includes(cleanQuery) || p.parentName.toLowerCase().includes(cleanQuery);
        const interestMatch = p.interests.some(el => el.toLowerCase().includes(cleanQuery));
        const bioMatch = p.bio?.toLowerCase().includes(cleanQuery) || false;
        const professionMatch = p.parentProfession?.toLowerCase().includes(cleanQuery) || false;
        if (!nameMatch && !interestMatch && !bioMatch && !professionMatch) continue;
      }

      // 7. Days of availability filter
      if (filterAvailableDay !== 'All') {
        const days = p.availableDays || [];
        if (!days.includes(filterAvailableDay)) continue;
      }

      // 8. Times of availability filter
      if (filterAvailableTime !== 'All') {
        const times = p.availableTimes || [];
        if (!times.includes(filterAvailableTime)) continue;
      }

      // 9. Shared Interests tag click filtering
      if (hasInterests) {
        const pInterestsLower = (p.interests || []).map(item => item.toLowerCase());
        const hasMatch = lowerInterests.some(sel => 
          pInterestsLower.some(pi => pi.includes(sel))
        );
        if (!hasMatch) continue;
      }

      // 10. Preferred Activities filtering
      if (hasActivities) {
        const pActLower = (p.preferredActivities || []).map(a => a.toLowerCase());
        const hasMatch = lowerActivities.some(sel => 
          pActLower.some(pa => pa.includes(sel))
        );
        if (!hasMatch) continue;
      }

      // 11. Connected Friends Only filter
      if (filterOnlyConnected && !connectedIds.includes(p.id)) continue;

      // 12. Saved Profiles Only filter
      if (filterOnlySaved && !savedProfileIds.includes(p.id)) continue;

      // 13. Activity Recency filter
      if (filterActivityRecency !== 'All') {
        const lastActiveMs = p.lastActiveAt ? new Date(p.lastActiveAt).getTime() : 0;
        const hoursDiff = lastActiveMs > 0 ? (now - lastActiveMs) / (1000 * 3600) : 9999;

        if (filterActivityRecency === 'active24h') {
          if (hoursDiff > 24 && p.activityStatus !== 'Currently Active') continue;
        } else if (filterActivityRecency === 'active1w') {
          if (hoursDiff > 168 && p.activityStatus !== 'Currently Active' && p.activityStatus !== 'Available for Play') continue;
        } else if (filterActivityRecency === 'currentlyActive') {
          if (p.activityStatus !== 'Currently Active' && !p.lookingForImmediatePlaydate) continue;
        }
      }

      results.push({ ...p, _cachedDistance: distanceKm });
    }

    // Default show nearby ones first, with adaptive Parent-Only ML match ranking when opted in
    const mlOptedIn = getParentMlState(userProfile?.id).mlPersonalizationOptIn;
    results.sort((a, b) => {
      const distDiff = a._cachedDistance - b._cachedDistance;
      if (!mlOptedIn && Math.abs(distDiff) > 0.2) {
        return distDiff;
      }
      const matchA = calculateMatchScore(userProfile, a, userLat, userLng).score;
      const matchB = calculateMatchScore(userProfile, b, userLat, userLng).score;
      if (mlOptedIn) {
        // Blend adaptive ML probability with distance proximity penalty
        const rankA = matchA - a._cachedDistance * 2.5;
        const rankB = matchB - b._cachedDistance * 2.5;
        if (Math.abs(rankB - rankA) > 0.5) return rankB - rankA;
      }
      if (matchB !== matchA) {
        return matchB - matchA;
      }
      return distDiff;
    });
    return results;
  }, [
    playmates,
    userProfile,
    deferredMaxDistanceKm,
    userLat,
    userLng,
    deferredSearchQuery,
    filterPlayStyle,
    filterAgeGroup,
    filterGender,
    filterLanguage,
    filterMinAge,
    filterMaxAge,
    selectedInterests,
    selectedPreferredActivities,
    filterAvailableDay,
    filterAvailableTime,
    filterOnlyConnected,
    filterOnlySaved,
    filterActivityRecency,
    blockedIds,
    connectedIds,
    savedProfileIds
  ]);

  // Safe selected playmate resolving (defaults to first matching when list changes)
  const activePlaymate = filteredPlaymates.find(p => p.id === selectedPlaymate?.id) || filteredPlaymates[0] || null;

  // Strictly unlisted standalone B2B Partner & Corporate Onboarding Portal (/partner)
  const isUnlistedPartnerRoute =
    currentPathname === '/partner' || currentPathname.startsWith('/partner/');
  if (isUnlistedPartnerRoute) {
    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <PartnerOnboardingPortal />
      </Suspense>
    );
  }

  // Protected standalone Admin Partner Approvals Console (/admin/partners)
  const isAdminPartnersRoute =
    currentPathname === '/admin/partners' || currentPathname.startsWith('/admin/partners/');
  if (isAdminPartnersRoute) {
    const effectiveAdminProfile =
      isSuperAdmin || userRole === 'Admin' || userProfile?.userRole === 'Admin'
        ? userProfile || {
            id: 'admin-console-root',
            parentName: 'Vernunt Administrator',
            childName: 'Vernunt System',
            childAge: 10,
            childGender: 'Other',
            gradeLevel: 'Above Grade 3',
            phoneNumber: '9845012345',
            email: auth.currentUser?.email || 'ardha@vernunt.com',
            userRole: 'Admin' as const,
            verificationStatus: VerificationStatus.VERIFIED,
            aadhaarVerified: true,
            bio: 'Vernunt Administrator',
            location: { lat: 12.9716, lng: 77.5946, address: 'Bengaluru, India' },
            interests: ['Platform Operations'],
          }
        : null;

    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <AdminPartnerApprovalsDesk
          userProfile={effectiveAdminProfile}
          standaloneMode={true}
          onRequestAdminSignIn={() => {
            triggerGoogleSignIn().catch(() => {});
          }}
          onNavigateFullAdmin={() => {
            window.history.pushState({}, '', '/admin');
            setCurrentPathname('/admin');
            setActiveTab('admin');
          }}
        />
      </Suspense>
    );
  }

  return (
    <div id="app-root-container" className="min-h-screen bg-white flex flex-col font-sans select-none antialiased">
      
      {/* Top Banner: Android & iOS Mobile Apps (from screenshot) */}
      <AndroidDownloadBanner 
        onOpenModal={() => setShowAndroidPlayStoreModal(true)} 
        onOpenIosModal={() => setShowIosAppModal(true)} 
      />

      {/* Slim Dismissible Google Pay / Partner Coupon Auto-Apply Bar */}
      {pendingGPayCoupon && (
        <div className="bg-teal-900 text-white border-b border-teal-800 px-3 sm:px-6 h-10 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <Gift className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">
              Reward <strong className="font-mono text-amber-200">{pendingGPayCoupon.code}</strong> ready — auto-applies at checkout
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {pendingGPayCoupon.applicableTo !== 'events' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('store');
                  setAppMode('dashboard');
                }}
                className="px-2.5 py-1 bg-white text-teal-950 hover:bg-teal-50 rounded-md text-[11px] font-bold transition"
              >
                Use in Store
              </button>
            )}
            {pendingGPayCoupon.applicableTo !== 'store' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('events');
                  setAppMode('dashboard');
                }}
                className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 text-white border border-teal-600 rounded-md text-[11px] font-bold transition"
              >
                Use on Events
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearPendingDeepLinkCoupon();
                setPendingGPayCoupon(null);
              }}
              className="p-1 text-teal-200 hover:text-white"
              aria-label="Dismiss reward banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Header Navigation: Clean Single Row Contract (from screenshot) */}
      <header id="main-navigation-header" className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs w-full">
        <div className="w-full px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1 sm:gap-3">
          
          {/* Zone 1: Wordmark & Brand Title (Matching Screenshot) */}
          <div 
            id="logo-branding-block" 
            className="flex items-center gap-1 sm:gap-2 cursor-pointer shrink-0 min-w-0 select-none group"
            onClick={() => {
              setActiveTab('home');
              setAppMode('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            title="Vernunt - Play Time Connect"
          >
            <VernuntLogo size="xs" showText={false} animated={false} />
            <div className="flex flex-col min-w-0">
              <span className="text-[15px] min-[390px]:text-lg sm:text-xl font-black tracking-tight leading-none text-slate-900 font-serif">
                <span className="text-rose-600">vern</span>
                <span className="text-amber-500">unt</span>
              </span>
              <span className="hidden min-[410px]:block text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-wider mt-0.5 whitespace-nowrap">
                Play Time Connect
              </span>
            </div>
          </div>

          {/* Zone 2: Desktop 5-Nav Links (Shop replaces Explore) */}
          <nav id="header-desktop-nav" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {[
              { id: 'home', label: 'Home' },
              { id: 'store', label: 'Shop' },
              { id: 'radar', label: 'Playtime' },
              { id: 'events', label: 'Events' },
              { id: 'profile', label: 'Profile' }
            ].map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`header-nav-${item.id}`}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id as any);
                    setAppMode('dashboard');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`text-sm py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'font-bold text-rose-600 border-b-2 border-rose-600'
                      : 'text-slate-600 hover:text-slate-900 font-medium'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Actions (Search, Location Selector, Notifications Bell, Profile/Sign In, Menu Drawer) */}
          <div id="header-action-zone" className="flex items-center gap-0.5 min-[360px]:gap-1 sm:gap-2.5 shrink-0 min-w-0">
            {/* Quick Search Button */}
            <button
              id="header-btn-search"
              type="button"
              onClick={() => setShowGlobalSearchOverlay(true)}
              className="p-1 min-[360px]:p-1.5 sm:p-2 text-slate-600 hover:text-rose-600 hover:bg-slate-100 rounded-xl transition cursor-pointer shrink-0"
              title="Search products, playmates, events, parks..."
            >
              <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700" />
            </button>

            {/* Location Selector (Matching Screenshot: 📍 Indiranagar ˅) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowLocationPicker(!showLocationPicker)}
                className="flex items-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-3 py-1 sm:py-1.5 bg-rose-50/80 hover:bg-rose-100/80 border border-rose-200/70 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold text-rose-900 transition cursor-pointer"
                title="Select location"
              >
                <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-600 shrink-0" />
                <span className="max-w-[38px] min-[360px]:max-w-[52px] min-[390px]:max-w-[70px] sm:max-w-[120px] truncate">{selectedLocality.name}</span>
                <ChevronDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-500 shrink-0" />
              </button>

              {showLocationPicker && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 animate-fade-in text-left">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="text-xs font-black uppercase text-slate-500 tracking-wider">Select Neighborhood</span>
                    <button 
                      onClick={() => setShowLocationPicker(false)}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 1-Tap GPS Auto-Detection Button */}
                  <button
                    type="button"
                    disabled={isLocalityDetecting}
                    onClick={async () => {
                      setIsLocalityDetecting(true);
                      const captured = await autoDetectUserLocality();
                      setIsLocalityDetecting(false);
                      if (captured) {
                        setSelectedLocality(captured);
                        window.dispatchEvent(new CustomEvent('vernunt-locality-changed', { detail: captured }));
                        if (!isBangaloreLocation(captured)) {
                          void reportNonBangaloreVisit(captured, {
                            source: 'location_picker',
                            userId: userProfile?.id,
                            userName: userProfile?.parentName,
                            userEmail: userProfile?.email,
                            userPhone: userProfile?.phoneNumber,
                          });
                        }
                        triggerToast(`📍 Auto-detected your location: ${captured.name}${captured.city && captured.city !== captured.name ? `, ${captured.city}` : ''}!`);
                        setShowLocationPicker(false);
                      }
                    }}
                    className="w-full mb-2.5 p-2 bg-gradient-to-r from-rose-50 to-amber-50 hover:from-rose-100 hover:to-amber-100 border border-rose-200 rounded-xl flex items-center justify-between text-xs font-bold text-rose-950 transition cursor-pointer shadow-2xs active:scale-98"
                  >
                    <div className="flex items-center gap-2">
                      <Navigation className={`w-3.5 h-3.5 text-rose-600 ${isLocalityDetecting ? 'animate-spin' : ''}`} />
                      <span>{isLocalityDetecting ? 'Detecting Location...' : '📍 Auto-Detect My Location'}</span>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 bg-white px-2 py-0.5 rounded-md border border-rose-200">
                      GPS
                    </span>
                  </button>

                  <div className="space-y-1 max-h-64 overflow-y-auto no-scrollbar">
                    <p className="px-2 pt-1 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                      Bengaluru (Swap, Rent &amp; Buy Live)
                    </p>
                    {POPULAR_LOCALITIES.map((loc) => (
                      <button
                        key={loc.pincode}
                        type="button"
                        onClick={() => {
                          const matched = BANGALORE_LOCALITIES_GPS.find(l => 
                            l.pincode === loc.pincode || l.name.toLowerCase() === loc.name.toLowerCase()
                          );
                          const fullLoc: LocalityItem = {
                            ...loc,
                            state: 'Karnataka',
                            country: 'India',
                            lat: loc.lat ?? matched?.lat,
                            lng: loc.lng ?? matched?.lng,
                            detectionMethod: 'manual',
                          };
                          setSelectedLocality(fullLoc);
                          saveLocalityPreference(fullLoc);
                          triggerToast(`📍 Location updated to ${loc.name}, Bengaluru! Swap, Rent, Buy & Shop ready.`);
                          setShowLocationPicker(false);
                        }}
                        className={`w-full px-2.5 py-1.5 text-xs text-left rounded-xl font-medium flex items-center justify-between transition cursor-pointer ${
                          selectedLocality.pincode === loc.pincode && isBangaloreLocation(selectedLocality)
                            ? 'bg-rose-50 text-rose-900 font-bold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{loc.name}, {loc.city}</span>
                        <span className="text-[11px] text-slate-400 font-mono">{loc.pincode}</span>
                      </button>
                    ))}

                    <p className="px-2 pt-3 pb-0.5 text-[10px] font-black uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-2">
                      Other Cities (New Products Shop)
                    </p>
                    {OTHER_INDIAN_CITIES.map((cityLoc) => (
                      <button
                        key={cityLoc.pincode}
                        type="button"
                        onClick={() => {
                          const fullLoc: LocalityItem = {
                            ...cityLoc,
                            isAutoCaptured: false,
                            detectionMethod: 'manual',
                          };
                          setSelectedLocality(fullLoc);
                          saveLocalityPreference(fullLoc);
                          void reportNonBangaloreVisit(fullLoc, {
                            source: 'location_picker',
                            userId: userProfile?.id,
                            userName: userProfile?.parentName,
                            userEmail: userProfile?.email,
                            userPhone: userProfile?.phoneNumber,
                          });
                          triggerToast(`📍 Location set to ${cityLoc.name}. New kids products shop is available nationwide!`);
                          setShowLocationPicker(false);
                        }}
                        className={`w-full px-2.5 py-1.5 text-xs text-left rounded-xl font-medium flex items-center justify-between transition cursor-pointer ${
                          selectedLocality.city?.toLowerCase() === cityLoc.city.toLowerCase()
                            ? 'bg-rose-50 text-rose-900 font-bold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{cityLoc.name}, {cityLoc.state}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">Shop</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Notifications Bell */}
            <button
              id="header-bell-notifications"
              type="button"
              onClick={() => setShowNotificationDrawer(!showNotificationDrawer)}
              className="p-1 min-[360px]:p-1.5 sm:p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition relative cursor-pointer shrink-0"
              title="Notifications"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700" />
              {notificationsHistory.length > 0 && (
                <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>

            {userProfile ? (
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* User Profile Pill */}
                <button
                  id="header-btn-profile"
                  type="button"
                  onClick={() => {
                    setActiveTab('profile');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center gap-1.5 p-0.5 sm:px-2.5 sm:py-1.5 bg-slate-100 hover:bg-slate-200/80 rounded-2xl transition cursor-pointer"
                  title="View Family Profile"
                >
                  <img
                    src={userProfile.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                    alt={userProfile.parentName || 'Parent'}
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-white"
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-xs font-bold text-slate-800 hidden sm:inline max-w-[90px] truncate">
                    {userProfile.parentName || 'Parent'}
                  </span>
                </button>

                {/* Logout Button */}
                <button
                  id="header-btn-logout"
                  type="button"
                  onClick={handleLogOut}
                  className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer hidden md:flex"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  id="header-btn-signin"
                  onClick={() => setShowGoogleAccountModal(true)}
                  className="px-2 min-[360px]:px-2.5 sm:px-4 py-1 sm:py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] sm:text-xs font-bold rounded-lg sm:rounded-xl shadow-xs transition active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  Sign In
                </button>
              </div>
            )}

            {/* Side Menu Drawer Button */}
            <button
              id="header-btn-menu-drawer"
              type="button"
              onClick={() => setIsSideMenuOpen(true)}
              className="p-1 min-[360px]:p-1.5 sm:p-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg sm:rounded-xl transition cursor-pointer shrink-0"
              title="More Features & Tools"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Global Universal Search Overlay Modal */}
      {showGlobalSearchOverlay && (
        <div 
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center p-3 sm:p-6 overflow-y-auto animate-fade-in"
          onClick={() => setShowGlobalSearchOverlay(false)}
        >
          <div 
            className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 my-8 text-left animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-black uppercase text-slate-500 tracking-wider">Search Vernunt</h3>
              <button 
                onClick={() => setShowGlobalSearchOverlay(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <GlobalUniversalSearch
              userProfile={userProfile}
              playmates={playmates}
              events={activeEventsList}
              daycares={ENABLE_CRECHES_UI ? daycarePlayhomes : []}
              storeProducts={MOCK_MARKETPLACE}
              onSelectResult={(type, tabId, item) => {
                setShowGlobalSearchOverlay(false);
                if (type === 'park') {
                  setActiveTab('radar');
                  setPlaymateSubCategory('parks');
                  if (item?.id) setSelectedParkIdForHub(item.id);
                } else if (type === 'category' && item?.id) {
                  const jumpPayload = { categoryId: item.id };
                  try {
                    sessionStorage.setItem('vernunt_store_jump', JSON.stringify(jumpPayload));
                  } catch {
                    // ignore storage quota errors
                  }
                  window.dispatchEvent(new CustomEvent('vernunt_store_jump', { detail: jumpPayload }));
                  setActiveTab('store');
                } else if (type === 'store' && (item?.id || item?.name || item?.title)) {
                  const jumpPayload = {
                    productId: item?.id,
                    title: item?.name || item?.title
                  };
                  try {
                    sessionStorage.setItem('vernunt_store_jump', JSON.stringify(jumpPayload));
                  } catch {
                    // ignore storage quota errors
                  }
                  window.dispatchEvent(new CustomEvent('vernunt_store_jump', { detail: jumpPayload }));
                  setActiveTab('store');
                } else if (type === 'guide' && item?.slug) {
                  setSelectedGuideSlug(item.slug);
                  setActiveTab('knowledge');
                } else if (type === 'daycare' && ENABLE_CRECHES_UI) {
                  setActiveTab('care');
                } else if (type === 'playmate' && item) {
                  setActiveTab('radar');
                  setPlaymateSubCategory('playmates');
                  setSelectedPlaymate(item);
                } else {
                  setActiveTab(tabId as any);
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        </div>
      )}

      {/* Sub-Header Pills Carousel: Community Hosting, Kids Stories, Vernunt Groups & Admin Dashboard (exclusively for verified admin) */}
      <SubHeaderPillsCarousel
        activeTab={activeTab}
        isAdmin={showAdminChrome}
        onNavigateToTab={(tab) => {
          setActiveTab(tab as any);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Main content body panel */}
      <main id="app-main" className={`w-full ${activeTab === 'home' ? 'p-0 pb-0' : 'px-2 sm:px-4 lg:px-6 pt-3 sm:pt-4 pb-0'}`}>
        
        {appMode === 'register' && (
          <div className="animate-fade-in">
            <Suspense fallback={<TabLoadingFallback />}>
            <RegistrationHub 
              onCompleteSignup={handleCompleteRegistration} 
              onCancel={() => setAppMode('dashboard')} 
              language={language}
              initialRole="Parent"
              parentOnlyMode={true}
              onNavigateToHostPortal={() => {
                setAppMode('dashboard');
                handleOpenPortal('host');
              }}
              initialPhone={pendingRegisterDetails.phone}
              initialEmail={pendingRegisterDetails.email}
              initialParentName={pendingRegisterDetails.parentName}
              initialPhotoUrl={pendingRegisterDetails.photoUrl}
              initialPhoneVerified={pendingRegisterDetails.phoneVerified}
              initialEmailVerified={pendingRegisterDetails.emailVerified}
            />
            </Suspense>
          </div>
        )}

        {appMode === 'dashboard' && userProfile?.isBlocked && userProfile?.userRole !== 'Admin' ? (
          <div className="max-w-xl mx-auto my-12 p-8 bg-white border border-rose-200 rounded-[32px] text-center space-y-6 shadow-xl animate-fade-in">
            <div className="w-16 h-16 bg-rose-50 border border-rose-150 rounded-full flex items-center justify-center mx-auto text-rose-600">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <span className="p-1 px-3 bg-red-100 border border-red-200 text-red-800 rounded-full text-[10px] uppercase font-black tracking-widest inline-block animate-pulse">
                Access Revoked
              </span>
              <h2 className="text-xl md:text-2xl font-serif font-black text-slate-950">Vernunt Account Suspended</h2>
              <p className="text-slate-600 text-xs leading-relaxed max-w-sm mx-auto">
                After comprehensive safety audit and identity profile evaluation under neighborhood child protection guidelines, this account has been suspended by community safety administrators.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl text-[11px] text-slate-505 leading-relaxed text-left space-y-2">
              <h4 className="font-extrabold text-slate-800 text-[10px] uppercase tracking-wider">🔒 Safeguard Restrictions Imposed:</h4>
              <p>• Your physical playgrounds search coords has been isolated and removed from other families' maps.</p>
              <p>• Inbound and outbound secure chats have been disabled to ensure mutual family safety.</p>
              <p>• Event scheduling, toy swap/rent listings, and referral bonuses have been locked.</p>
            </div>

            <div className="pt-2 flex flex-col gap-2 select-none">
              <a
                href="mailto:support@vernunt.com?subject=Profile%20Suspension%20Appeal"
                className="w-full py-3 bg-rose-500 hover:bg-rose-650 text-white font-serif font-black text-xs rounded-2xl shadow-md tracking-wider transition uppercase"
              >
                Submit Official Verification Appeal
              </a>
              <button
                type="button"
                onClick={handleLogOut}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-705 font-bold text-xs rounded-2xl transition cursor-pointer"
              >
                Exit Session
              </button>
            </div>
          </div>
        ) : appMode === 'dashboard' && (
          <div id="dashboard-content-wrapper" className="space-y-6 animate-fade-in">
            
            {/* Visual CMS: Admin Custom Page Blocks (Editable & deletable by admin visually in-place) */}
            <PageCustomBlocksSection pageId={activeTab || 'home'} isAdmin={isSuperAdmin} />

            {/* Calm Dismissible In-App Completion Strip (Playmates KYC Gate) */}
            {userProfile &&
              !isPlaymatesKycApproved(userProfile) &&
              !dismissedKycStrip &&
              activeTab !== 'radar' && (
                <div
                  id="banner-kyc-pending"
                  className="bg-amber-50/90 border border-amber-200/80 text-slate-900 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left animate-fade-in"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                    <p className="text-xs sm:text-[13px] text-slate-800 truncate">
                      {isPlaymatesKycPending(userProfile)
                        ? 'Playmates verification is under review — Parks, Events, Shop & Swap are ready.'
                        : hasVerifiedParentReferralPreview(userProfile)
                        ? 'Invited by a verified parent — preview locked Playmates or verify KYC to connect.'
                        : 'Complete child profile & KYC to unlock Playmates.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      id="btn-finish-kyc-banner"
                      onClick={() => {
                        setActiveTab('radar');
                        setPlaymateSubCategory('playmates');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer whitespace-nowrap"
                    >
                      {isPlaymatesKycPending(userProfile) ? 'View status' : 'Finish →'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissedKycStrip(true)}
                      aria-label="Dismiss reminder"
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-amber-100/70 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

            {/* Biometric / Facial Audit Pending Status Message Banner */}
            {(userProfile?.facialAuditRequired || userProfile?.faceVerificationStatus === 'pending_admin') && (
              <div 
                id="banner-facial-recognition-pending" 
                className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white rounded-2xl p-4 sm:p-5 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4 border border-amber-400/50 animate-fade-in text-left"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30 text-xl">
                    🛡️
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-serif font-black text-sm sm:text-base tracking-wide">
                        Profile Pending for Photo Verification
                      </span>
                      <span className="bg-white/20 text-white text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border border-white/30">
                        Vernunt Review Required
                      </span>
                    </div>
                    <p className="text-white/90 text-xs leading-relaxed max-w-2xl font-medium">
                      Your profile registration is submitted. Vernunt is reviewing your parent and child photos for neighborhood safety. <strong>Once verified, an instant confirmation Email &amp; SMS with your login link will be sent to {userProfile?.phoneNumber || userProfile?.email || 'your registered contact'}.</strong>
                    </p>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2 w-full sm:w-auto justify-end">
                  <span className="text-[10px] font-bold bg-white/15 px-3 py-1.5 rounded-xl border border-white/20 text-amber-50 whitespace-nowrap">
                    ⏳ In Safety Queue
                  </span>
                </div>
              </div>
            )}

            {/* Promotional Campaign/Advertisement Placement: app_top */}
            {banners.filter(b => b.placement === 'app_top' && b.active).map((b) => (
              <div 
                key={b.id} 
                id={`app-top-promo-${b.id}`} 
                className="bg-gradient-to-r from-orange-50 to-amber-50/50 rounded-2xl border border-orange-100 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xs text-left animate-fade-in"
              >
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="w-14 h-10 rounded-lg overflow-hidden shrink-0 border border-orange-200">
                    <img 
                      src={b.imageUrl} 
                      alt={b.title} 
                      className="w-full h-full object-cover" 
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 bg-orange-600/10 text-orange-705 text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded mb-0.5">
                      🔥 Announcement
                    </span>
                    <h5 className="text-[11px] font-bold text-slate-800 tracking-wide leading-snug">
                      {b.title}
                    </h5>
                  </div>
                </div>
                {b.linkUrl && b.linkUrl !== '#' && (
                  <a 
                    href={b.linkUrl} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="w-full sm:w-auto px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-serif font-black text-[10px] rounded-xl text-center uppercase tracking-wider shrink-0 transition font-bold"
                  >
                    Details ↗
                  </a>
                )}
              </div>
            ))}


            {/* Tab: Home Discovery Feed (Exact UI/UX from screenshot) */}
            {activeTab === 'home' && (
              <VernuntHomepage
                userProfile={userProfile}
                selectedLocality={selectedLocality}
                playmates={playmates}
                events={activeEventsList}
                banners={banners}
                onStartSignUp={handleStartSignUp}
                onQuickStart={() => handleStartSignUp('Parent')}
                onGoogleSignIn={() => setShowGoogleAccountModal(true)}
                onSelectGoogleAccount={handleSelectGoogleAccount}
                onOpenStore={(catOrAction) => {
                  if (catOrAction === 'checkout' || catOrAction === 'cart' || (typeof catOrAction === 'string' && catOrAction.startsWith('category:'))) {
                    setStoreInitialAction(catOrAction);
                  } else if (catOrAction && typeof catOrAction === 'string') {
                    setStoreInitialAction(`product:${catOrAction}`);
                  } else {
                    setStoreInitialAction(undefined);
                  }
                  setActiveTab('store');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenSwapRent={(productGroupKey) => {
                  setSwapRentInitialProductKey(productGroupKey || null);
                  setActiveTab('swap_rent');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenEvents={(_evtId) => {
                  setActiveTab('events');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenPlaymates={(playmateId) => {
                  setActiveTab('radar');
                  setPlaymateSubCategory('playmates');
                  if (playmateId) {
                    const p = playmates.find(item => item.id === playmateId);
                    if (p) setSelectedPlaymate(p);
                  }
                  if (!userProfile) {
                    setTimeout(() => {
                      const el = document.getElementById('playtime-auth-gate');
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }
                    }, 120);
                    setShowParentAuthModal(true);
                  } else {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                onOpenParks={() => {
                  setActiveTab('radar');
                  setPlaymateSubCategory('parks');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenPlanner={() => {
                  setActiveTab('radar');
                  setPlaymateSubCategory('planner');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenCreches={
                  ENABLE_CRECHES_UI
                    ? () => {
                        setActiveTab('care');
                        window.history.pushState({}, '', '/creches');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    : undefined
                }
                onOpenGroups={() => {
                  setActiveTab('groups');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenTracker={() => {
                  setActiveTab('portfolio');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenCommunity={() => {
                  setActiveTab('community');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenContactUs={() => {
                  setShowNotificationDrawer(true);
                }}
                onOpenPrivacy={() => {
                  setLegalModalTab('privacy');
                  setShowLegalModal(true);
                  window.history.pushState({}, '', '/legal/privacy');
                }}
                onOpenTerms={() => {
                  setLegalModalTab('terms');
                  setShowLegalModal(true);
                  window.history.pushState({}, '', '/legal/terms');
                }}
                onSelectPlaymate={(p) => {
                  setSelectedPlaymate(p);
                  setActiveTab('radar');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenAuthModal={() => setShowParentAuthModal(true)}
                language={language}
                unreadNotificationsCount={notificationsHistory.length}
                hideHeader={true}
              />
            )}

            {/* Tab: Unified Explore & Discovery Hub */}
            {activeTab === 'explore' && (
              <UnifiedExploreHub
                currentProfile={userProfile}
                bookingsList={bookingsList}
                onAddBooking={(newBooking) => {
                  setBookingsList(prev => [newBooking, ...prev]);
                  confetti({ particleCount: 140, spread: 75 });
                }}
                onUpdateRole={(newRole) => {
                  setUserRole(newRole);
                  if (userProfile) {
                    setUserProfile({ ...userProfile, userRole: newRole });
                  }
                }}
                globalCommissionRate={globalCommissionRate}
                onUpdateUserProfile={(profileObj) => {
                  setUserProfile(profileObj);
                }}
                onNavigateToTab={(t) => setActiveTab(t as any)}
                onContactSupport={() => setShowContactUsModal(true)}
                onOpenGoogleMerchantModal={() => setShowGoogleSeoModal(true)}
              />
            )}

            {/* Tab: Playtime (Unified SoftCategoryNavHeader matching Home, Events, Shop & Swap/Rent) */}
            {(activeTab === 'radar' || activeTab === 'parks') && (
              <div id="radar-dashboard-section" className="w-full space-y-5">
                {(() => {
                  const activePlaytimeTab: PlaytimeSoftTabId =
                    activeTab === 'parks' || playmateSubCategory === 'parks'
                      ? 'parks'
                      : playmateSubCategory === 'planner'
                      ? 'planner'
                      : 'playmates';

                  const activeQuickFilterId =
                    maxDistanceKm <= 1.0 && filterAgeGroup === 'All'
                      ? 'closest'
                      : filterAgeGroup === 'All'
                      ? 'all'
                      : filterAgeGroup;

                  const playtimeSoftCats = buildPlaytimeSoftCategories({
                    playmates: filteredPlaymates.length || undefined,
                  });

                  const handlePlaytimeTabSelect = (id: string) => {
                    const nextTab = id as PlaytimeSoftTabId;
                    setPlaymateSubCategory(nextTab);
                    if (activeTab === 'parks') setActiveTab('radar');
                    if (nextTab === 'playmates' && !userProfile) {
                      setTimeout(() => {
                        const el = document.getElementById('playtime-auth-gate');
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 120);
                    }
                  };

                  const handlePlaytimeQuickFilter = (subId: string) => {
                    if (subId === 'all') {
                      setFilterAgeGroup('All');
                      setMaxDistanceKm(5.0);
                    } else if (subId === 'closest') {
                      setFilterAgeGroup('All');
                      setMaxDistanceKm(1.0);
                    } else {
                      setFilterAgeGroup(subId);
                      if (maxDistanceKm < 3.0) setMaxDistanceKm(5.0);
                    }
                    document.getElementById('playtime-tab-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  };

                  return (
                    <SoftCategoryNavHeader
                      topBar={
                        <div className="flex items-center gap-2 sm:gap-3">
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={filterSearchQuery}
                              onChange={(e) => {
                                setFilterSearchQuery(e.target.value);
                                if (activePlaytimeTab !== 'playmates') {
                                  setPlaymateSubCategory('playmates');
                                  if (activeTab === 'parks') setActiveTab('radar');
                                }
                              }}
                              placeholder="Search kids by name, area, or interest..."
                              aria-label="Search playmates"
                              className="w-full pl-10 pr-9 py-2.5 bg-white rounded-full text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition focus:ring-2 focus:ring-emerald-900/15"
                            />
                            {filterSearchQuery && (
                              <button
                                type="button"
                                onClick={() => setFilterSearchQuery('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                                aria-label="Clear search"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePlaytimeTabSelect(activePlaytimeTab === 'planner' ? 'playmates' : 'planner')}
                            className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 sm:px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {activePlaytimeTab === 'planner' ? (
                              <>
                                <Users className="w-3.5 h-3.5 shrink-0" />
                                <span>Playmates</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Plan Date</span>
                              </>
                            )}
                          </button>
                        </div>
                      }
                      categories={playtimeSoftCats}
                      selectedId={activePlaytimeTab}
                      onSelect={handlePlaytimeTabSelect}
                      subcategories={activePlaytimeTab === 'playmates' ? PLAYTIME_QUICK_FILTER_SUBCATEGORIES : undefined}
                      selectedSubcategoryId={activeQuickFilterId}
                      onSelectSubcategory={handlePlaytimeQuickFilter}
                      showSubcategoriesRow={activePlaytimeTab === 'playmates'}
                      subcategoryAriaLabel="Quick age and distance filters"
                      showBanner={!filterSearchQuery.trim()}
                      onBannerCtaClick={() => {
                        document.getElementById('playtime-tab-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    />
                  );
                })()}

                <div id="playtime-tab-content" className="px-3 sm:px-6 lg:px-8 space-y-6 scroll-mt-20">

                {/* Sub-Category 1: Nearby Playmates Carousel (Full for KYC-verified, locked preview for referral-invited, blocked gate for direct unverified) */}
                {playmateSubCategory === 'playmates' && activeTab !== 'parks' && userProfile && (() => {
                  const isVerifiedForPlaymates = isPlaymatesKycApproved(userProfile);
                  const canPreviewLockedProfiles = hasVerifiedParentReferralPreview(userProfile);

                  if (isVerifiedForPlaymates || (canPreviewLockedProfiles && !showKycGateFromPreview)) {
                    const isPreviewOnly = !isVerifiedForPlaymates;
                    return (
                      <PlaymateCarouselDashboard
                        playmates={playmates}
                        filteredPlaymates={filteredPlaymates}
                        userProfile={userProfile}
                        userLat={userLat}
                        userLng={userLng}
                        connectedIds={connectedIds}
                        savedProfileIds={savedProfileIds}
                        isReferralPreviewMode={isPreviewOnly}
                        onRequestKycUnlock={() => {
                          setShowKycGateFromPreview(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        onNavigateToParks={() => {
                          setPlaymateSubCategory('parks');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        onSelectPlaymate={(p) => {
                          if (isPreviewOnly) {
                            setShowKycGateFromPreview(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            return;
                          }
                          handleSelectPlaymate(p);
                          setDetailModalProfile(p);
                        }}
                        onQuickChat={(p, template) => {
                          if (isPreviewOnly) {
                            setShowKycGateFromPreview(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            return;
                          }
                          handleOpenChatTrigger(p, template);
                        }}
                        onToggleSave={(id) => {
                          if (isPreviewOnly) {
                            setShowKycGateFromPreview(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            return;
                          }
                          handleToggleSaveProfile(id);
                        }}
                        filterSearchQuery={filterSearchQuery}
                        setFilterSearchQuery={setFilterSearchQuery}
                        maxDistanceKm={maxDistanceKm}
                        setMaxDistanceKm={setMaxDistanceKm}
                        filterPlayStyle={filterPlayStyle}
                        setFilterPlayStyle={setFilterPlayStyle}
                        filterAgeGroup={filterAgeGroup}
                        setFilterAgeGroup={setFilterAgeGroup}
                        filterGender={filterGender}
                        setFilterGender={setFilterGender}
                        filterLanguage={filterLanguage}
                        setFilterLanguage={setFilterLanguage}
                        filterMinAge={filterMinAge}
                        setFilterMinAge={setFilterMinAge}
                        filterMaxAge={filterMaxAge}
                        setFilterMaxAge={setFilterMaxAge}
                        selectedInterests={selectedInterests}
                        setSelectedInterests={setSelectedInterests}
                        selectedPreferredActivities={selectedPreferredActivities}
                        setSelectedPreferredActivities={setSelectedPreferredActivities}
                        filterAvailableDay={filterAvailableDay}
                        setFilterAvailableDay={setFilterAvailableDay}
                        filterAvailableTime={filterAvailableTime}
                        setFilterAvailableTime={setFilterAvailableTime}
                        filterOnlyConnected={filterOnlyConnected}
                        setFilterOnlyConnected={setFilterOnlyConnected}
                        filterOnlySaved={filterOnlySaved}
                        setFilterOnlySaved={setFilterOnlySaved}
                        filterActivityRecency={filterActivityRecency}
                        setFilterActivityRecency={setFilterActivityRecency}
                        radarRecentSearches={radarRecentSearches}
                        commitRadarSearchQuery={commitRadarSearchQuery}
                        clearRecentRadarSearches={clearRecentRadarSearches}
                        onResetFilters={() => {
                          setMaxDistanceKm(3.0);
                          setFilterPlayStyle('All');
                          setFilterAgeGroup('All');
                          setFilterGender('All');
                          setFilterLanguage('All');
                          setFilterSearchQuery('');
                          setFilterMinAge(0);
                          setFilterMaxAge(15);
                          setSelectedInterests([]);
                          setSelectedPreferredActivities([]);
                          setFilterAvailableDay('All');
                          setFilterAvailableTime('All');
                          setFilterOnlyConnected(false);
                          setFilterOnlySaved(false);
                          setFilterActivityRecency('All');
                        }}
                      />
                    );
                  }

                  return (
                    <PlaymatesKycGate
                      userProfile={userProfile}
                      onBackToPreviews={
                        canPreviewLockedProfiles
                          ? () => setShowKycGateFromPreview(false)
                          : undefined
                      }
                      onProfileUpdated={(updated) => {
                        setUserProfile(updated);
                        persistAuthSession(updated, updated.userRole || 'Parent');
                      }}
                      onNavigateToParks={() => {
                        setPlaymateSubCategory('parks');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onNavigateTab={(tab) => {
                        setActiveTab(tab);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    />
                  );
                })()}

                {/* Sub-Category 1: Locked Full Tab Auth by Default (When not Logged In) */}
                {playmateSubCategory === 'playmates' && activeTab !== 'parks' && !userProfile && (
                  <div id="playtime-auth-gate" className="w-full scroll-mt-24">
                    <PlaytimeLockedTabAuth
                      onSuccessLogin={(loggedInProfile) => {
                        setUserProfile(loggedInProfile);
                        const user_role = loggedInProfile.userRole || 'Parent';
                        setUserRole(user_role);
                        persistAuthSession(loggedInProfile, user_role);
                        confetti({ particleCount: 120, spread: 75 });
                      }}
                      onStartSignup={(details) => {
                        setPendingRegisterDetails({
                          phone: details.phone,
                          email: details.email,
                          phoneVerified: details.phoneVerified,
                          emailVerified: details.emailVerified
                        });
                        handleStartSignUp('Parent', details);
                      }}
                      onGoogleSignIn={() => setShowGoogleAccountModal(true)}
                    />
                  </div>
                )}

                {/* Sub-Category 2: Bangalore Parks & Playtime Connect */}
                {(playmateSubCategory === 'parks' || activeTab === 'parks') && (
                  <div className="w-full">
                    <BangaloreParksHub
                      userProfile={effectiveProfile}
                      connectedIds={connectedIds}
                      connectedParents={playmates.filter(p => connectedIds.includes(p.id))}
                      userLat={userLat}
                      userLng={userLng}
                      daycarePlayhomes={daycarePlayhomes}
                      onOpenCrechesTab={
                        ENABLE_CRECHES_UI
                          ? () => {
                              setActiveTab('care');
                              window.history.pushState({}, '', '/creches');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }
                          : undefined
                      }
                      initialSelectedParkId={selectedParkIdForHub}
                      onOpenChatWithParent={(targetUserId) => {
                        setActiveTab('chat');
                        const target = playmates.find(p => p.id === targetUserId);
                        if (target) setSelectedPlaymate(target);
                      }}
                      onRequireAuth={() => {
                        setShowParentAuthModal(true);
                      }}
                    />
                  </div>
                )}

                {/* Sub-Category 3: Playdate Planner (Scheduling, Custom Locations & Cost Splitting) */}
                {playmateSubCategory === 'planner' && (
                  <div className="w-full">
                    <PlaydatePlanner 
                      playmates={playmates} 
                      userProfile={effectiveProfile} 
                      activeCompanion={selectedPlaymate}
                      onOpenPushModal={() => setShowPushNotificationModal(true)}
                      onRequireAuth={() => setShowParentAuthModal(true)}
                    />
                  </div>
                )}
                </div>
              </div>
            )}

            <Suspense fallback={<TabLoadingFallback />}>
            {/* Tab: Peanut-Style Vernunt Groups & Circles */}
            {activeTab === 'groups' && (
              <VernuntGroupsHub 
                userProfile={userProfile} 
                onOpenCommunityMeetups={() => setActiveTab('community')} 
                onOpenLogin={() => {
                  capturePostAuthReturnTab('groups');
                  setAppMode('register');
                }}
                onUserAuthenticated={(newProfile) => {
                  setUserProfile(newProfile);
                  try {
                    localStorage.setItem('vernunt_user_session', JSON.stringify({ userProfile: newProfile, userRole: 'Parent' }));
                  } catch (e) {
                    console.error(e);
                  }
                }}
              />
            )}

            {/* Tab: Community Hosting (renamed from host events) */}
            {activeTab === 'community' && (
              <CommunityHostingHub 
                userProfile={effectiveProfile} 
              />
            )}

            {/* Tab: Vernunt Pages Micro-Blogging & Audio Pods */}
            {activeTab === 'pages' && (
              <VernuntPagesFeed 
                userProfile={effectiveProfile} 
              />
            )}

            {/* Tab: Instant chats log */}
            {activeTab === 'chat' && (
              <ChatPanel 
                playmates={playmates} 
                userProfile={effectiveProfile} 
                activePlaymate={selectedPlaymate} 
                initialMessage={chatPreFilledMessage}
                onClearInitialMessage={() => setChatPreFilledMessage('')}
                onBackToRadar={() => setActiveTab('radar')}
                connectedIds={connectedIds}
                interestsSent={interestsSent}
                interestsReceived={interestsReceived}
                onAcceptConnection={handleAcceptConnection}
                onSendConnection={handleSendConnectionRequest}
                onTriggerAadhaarVerification={ensureAadhaarVerified}
              />
            )}

            {/* Tab: Structured schedules */}
            {activeTab === 'planner' && (
              <PlaydatePlanner 
                playmates={playmates} 
                userProfile={effectiveProfile} 
                activeCompanion={selectedPlaymate}
                onOpenPushModal={() => setShowPushNotificationModal(true)}
              />
            )}


            {/* Tab: Community Board walk plans */}
            {activeTab === 'events' && (
              <EventsTab 
                userProfile={userProfile} 
                eventsList={eventsList}
                setEventsList={setEventsList}
                initialOpenCreateWizard={openEventWizardOnMount}
                onOpenPushModal={() => setShowPushNotificationModal(true)}
                onAddBooking={(newBooking) => {
                  setBookingsList(prev => [newBooking, ...prev]);
                  confetti({ particleCount: 150, spread: 80 });
                }}
                onUpdateRole={(newRole) => {
                  setUserRole(newRole as any);
                  if (userProfile) {
                    setUserProfile({ ...userProfile, userRole: newRole as any });
                  }
                }}
                globalCommissionRate={globalCommissionRate}
                onUpdateUserProfile={(profileObj) => {
                  setUserProfile(profileObj);
                }}
                onOpenLogin={() => {
                  setShowParentAuthModal(true);
                }}
                onNavigateToHostPortal={() => {
                  handleOpenPortal('host');
                }}
              />
            )}

            {/* Tab: Consolidated Business dashboard */}
            {activeTab === 'business' && userProfile && (
              <BusinessDashboard 
                userProfile={userProfile}
                onUpdateProfile={(updated) => {
                  setUserProfile(updated);
                }}
                playmates={playmates}
                eventsList={eventsList}
                setEventsList={setEventsList}
                bookingsList={bookingsList}
                globalCommissionRate={globalCommissionRate}
                setGlobalCommissionRate={setGlobalCommissionRate}
                userRole={userRole}
                onUpdateRole={(newRole) => {
                  setUserRole(newRole);
                  if (userProfile) {
                    setUserProfile({ ...userProfile, userRole: newRole });
                  }
                }}
              />
            )}

            {/* Tab: Milestone portfolio & playground achievements */}
            {activeTab === 'portfolio' && (
              <PortfoliosTab 
                currentProfile={effectiveProfile} 
              />
            )}

            {/* Tab: Family Profile & Safety Vault Hub */}
            {activeTab === 'profile' && effectiveProfile && (
              <FamilyProfileHub
                userProfile={effectiveProfile}
                isAdmin={isSuperAdmin}
                isGuest={!userProfile}
                connectedPlaymates={playmates.filter(p => connectedIds.includes(p.id))}
                bookingsList={bookingsList}
                walletBalance={wallet.balance}
                onEditProfile={() => setShowEditProfileModal(true)}
                onOpenMatchingPreferences={() => setShowPostKycPreferencesModal(true)}
                onOpenAadhaarVerification={() => setShowAadhaarVerifyModal(true)}
                onOpenWallet={() => setShowWalletModal(true)}
                onOpenVIPBilling={() => setActiveTab('billing')}
                onOpenReferrals={() => setActiveTab('referrals')}
                onOpenChatWithPlaymate={(p) => handleOpenChatTrigger(p)}
                onNavigateToTab={(t) => setActiveTab(t as any)}
                onOpenSupport={() => setShowContactUsModal(true)}
                onOpenSignIn={() => setShowParentAuthModal(true)}
                onPasswordChanged={() => {
                  triggerToast('Account password updated successfully.', 'Password Updated');
                }}
                onNotify={(msg, title) => triggerToast(msg, title)}
                onSignOut={handleSignOut}
              />
            )}


            {/* Tab: System Admin panel */}
            {activeTab === 'admin' && (isSuperAdmin || userRole === 'Admin' || userProfile?.userRole === 'Admin' || (typeof window !== 'undefined' && (window.location.pathname.startsWith('/admin') || new URLSearchParams(window.location.search).get('portal') === 'admin' || new URLSearchParams(window.location.search).get('tab') === 'admin'))) && (
              <AdminDashboard 
                userProfile={userProfile || {
                  id: 'admin-console-root',
                  parentName: 'System Administrator (Ardha)',
                  childName: 'Vernunt System',
                  childAge: 10,
                  childGender: 'Other',
                  gradeLevel: 'Above Grade 3',
                  phoneNumber: '9845012345',
                  email: 'ardha@vernunt.com',
                  userRole: 'Admin',
                  verificationStatus: VerificationStatus.VERIFIED,
                  aadhaarVerified: true,
                  bio: 'Vernunt System Administrator & Platform Safety Controller',
                  location: { lat: 12.9716, lng: 77.5946, address: 'Bangalore, India' },
                  interests: ['Platform Operations', 'Child Safety', 'KYC Review']
                }}
                playmates={playmates}
                eventsList={eventsList}
                setEventsList={setEventsList}
                onSwitchRoleView={isSuperAdmin ? handleSwitchRoleView : undefined}
                onImpersonateUser={isSuperAdmin ? handleImpersonateUser : undefined}
                onDeleteUsers={(deletedIds) => {
                  const delSet = new Set(deletedIds);
                  setPlaymates(prev => {
                    const next = prev.filter(p => !delSet.has(p.id));
                    try {
                      localStorage.setItem('vernunt_offline_playmates_v5', JSON.stringify(next));
                    } catch {
                      // ignore storage error
                    }
                    return next;
                  });
                }}
              />
            )}

            {/* Tab: Affiliate Partner Center (Vernunt Affiliate Model) */}
            {activeTab === 'affiliate' && (
              <AffiliateDashboard 
                userProfile={effectiveProfile}
                onUpdateUserProfile={(updated) => setUserProfile(updated)}
                eventsList={activeEventsList}
              />
            )}

            {/* Tab: Parental Referral Rewards Center */}
            {activeTab === 'referrals' && (
              <ReferralPortal 
                userProfile={effectiveProfile}
                onUpdateUserProfile={(updated) => setUserProfile(updated)}
                allPlaymates={playmates}
              />
            )}

            {/* Tab: Subscription & Billing Portal */}
            {activeTab === 'billing' && (
              <BillingPortal 
                userProfile={effectiveProfile}
                onUpdateUserProfile={(updated) => setUserProfile(updated)}
                onNavigateToReferrals={() => setActiveTab('referrals')}
              />
            )}

            {/* Tab: 1000+ Child Guides & SEO Knowledge Base */}
            {activeTab === 'knowledge' && (
              <KnowledgeHub
                initialSlug={selectedGuideSlug}
                onNavigateToRadar={() => setActiveTab('radar')}
              />
            )}

            {/* Tab: Verified Daycares & Home Playhomes (hidden via ENABLE_CRECHES_UI flag until re-enabled) */}
            {ENABLE_CRECHES_UI && (activeTab === 'care' || (activeTab as string) === 'daycare') && (
              <DaycareSittingTab
                daycarePlayhomes={daycarePlayhomes}
                careBookings={careBookings}
                currentUserProfile={effectiveProfile}
                userLat={userLat}
                userLng={userLng}
                onSaveDaycareProfile={handleSaveDaycareProfile}
                onAddCareBooking={handleAddCareBooking}
                onUpdateBookingStatus={handleUpdateBookingStatus}
                onOpenChatWithUser={(opponentId) => {
                  const target = playmates.find(p => p.id === opponentId);
                  if (target) setSelectedPlaymate(target);
                  setActiveTab('chat');
                }}
                onOpenUserProfile={(u) => {
                  setSelectedPlaymate(u);
                  setActiveTab('radar');
                }}
              />
            )}

            {/* Tab: Vernunt In-App E-commerce Store */}
            {activeTab === 'store' && (
              <VernuntStore 
                userProfile={userProfile}
                selectedLocality={selectedLocality}
                initialAction={storeInitialAction}
                onClearInitialAction={() => setStoreInitialAction(undefined)}
                onNavigateToTab={(t) => setActiveTab(t as any)}
                onContactSupport={() => setShowContactUsModal(true)}
                onOpenGoogleMerchantModal={() => setShowGoogleSeoModal(true)}
                onRequireAuth={() => setShowParentAuthModal(true)}
              />
            )}

            {/* Tab: Swap, Rent & Buy Pre-Owned Kids Products Portal (Bangalore-only + 2-Step Verification) */}
            {activeTab === 'swap_rent' && (
              <SwapRentPortal
                userProfile={userProfile}
                isAdmin={isSuperAdmin}
                onRequireAuth={() => setShowParentAuthModal(true)}
                selectedLocality={selectedLocality}
                initialProductGroupKey={swapRentInitialProductKey}
                onClearInitialProductGroupKey={() => setSwapRentInitialProductKey(null)}
                onExploreShop={() => {
                  setActiveTab('store');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenLocationPicker={() => {
                  setShowLocationPicker(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {/* Dedicated Portal: Vendor / Seller Dashboard (https://app.vernunt.com/vendor) */}
            {activeTab === 'vendor' && (
              <VendorDashboard
                userProfile={actingUserProfile}
                currentUserProfile={actingUserProfile}
                isAdmin={isSuperAdmin}
                adminPreviewMode={isSuperAdmin && (activeAdminViewAs === 'vendor' || Boolean(activeImpersonatedUser))}
                onNavigateHome={() => {
                  window.history.pushState({}, '', '/');
                  setActiveTab('home');
                }}
                onBackToStore={() => {
                  setActiveTab('store');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenHelpSop={() => setActiveTab('help')}
              />
            )}

            {/* Dedicated Portal: Event Host & Activity Station (https://app.vernunt.com/host) */}
            {activeTab === 'host' && (
              <HostDashboard
                currentUserProfile={actingUserProfile}
                events={eventsList}
                adminPreviewMode={isSuperAdmin && (activeAdminViewAs === 'host' || Boolean(activeImpersonatedUser))}
                onAddEvent={handleAddEvent}
                onUpdateEvent={handleUpdateEvent}
                onHostAuthenticated={(hostProfile) => {
                  setUserProfile(hostProfile);
                  const resolvedRole = (hostProfile.userRole || 'Event Organizer') as any;
                  setUserRole(resolvedRole);
                  setAppMode('dashboard');
                  persistAuthSession(hostProfile, resolvedRole);
                  setActiveTab('host');
                  window.history.pushState({}, '', '/host');
                }}
                onProfileUpdated={(updatedProfile) => {
                  setUserProfile(updatedProfile);
                  const resolvedRole = (updatedProfile.userRole || 'Parent') as any;
                  setUserRole(resolvedRole);
                  persistAuthSession(updatedProfile, resolvedRole);
                }}
                onSignOut={() => {
                  handleLogOut();
                }}
                onNavigateHome={() => {
                  window.history.pushState({}, '', '/');
                  setActiveTab('home');
                }}
                onOpenHelpSop={() => setActiveTab('help')}
              />
            )}

            {/* Help & Standard Operating Procedures (SOP) Hub */}
            {activeTab === 'help' && (
              <HelpCenterAndSopDesk
                onClose={() => setActiveTab('radar')}
                onNavigateToPortal={(p) => handleOpenPortal(p)}
              />
            )}

            {/* Dedicated Page: About Us & Leadership Team */}
            {activeTab === 'about' && (
              <AboutUsTab
                onOpenSafetyCompliance={() => setShowChildComplianceModal(true)}
                onOpenContactUs={() => setShowContactUsModal(true)}
              />
            )}
            </Suspense>

          </div>
        )}

      </main>

      {/* Persistent global footer with safe clearance for fixed bottom navigation */}
      <footer
        id="global-page-footer"
        className={`bg-slate-950 border-t border-slate-800/80 pt-10 sm:pt-12 text-slate-300 transition-all ${
          appMode === 'dashboard'
            ? 'pb-40 sm:pb-44 md:pb-48 portrait:pb-[calc(10rem+20px)] sm:portrait:pb-[calc(11rem+20px)] md:portrait:pb-[calc(12rem+20px)]'
            : 'pb-16 sm:pb-20 portrait:pb-[calc(4rem+20px)] sm:portrait:pb-[calc(5rem+20px)]'
        }`}
      >
        <div className="w-full px-3 sm:px-6 lg:px-8">

          {/* Top Row: Brand Identity + Compact Mobile App Strip */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-slate-800/80">
            <div className="space-y-3 max-w-xl">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="bg-white rounded-xl px-2.5 py-1 inline-flex items-center shadow-sm">
                  <VernuntLogo size="xs" />
                </div>
                <span className="text-xs font-medium text-slate-400">
                  India&apos;s Verified Child-Safe Parent Network
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed">
                Verified neighborhood kids playmate radar, zero-fee pre-owned swap &amp; rent exchange, and trusted family community across Bengaluru.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  DigiLocker Verified
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  DPDP 2023 &amp; COPPA Safe
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Fingerprint className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  Ghost Privacy
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-1" aria-label="Vernunt social links">
                <span className="text-[11px] font-medium text-slate-400">Follow us:</span>
                <a
                  id="footer-social-instagram"
                  href="https://www.instagram.com/vernunt.com_playpartner?evlk=ODllNTZlbGd1ZjM3"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow Vernunt on Instagram"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-pink-500/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                  <span>Instagram</span>
                </a>
                <a
                  id="footer-social-linkedin"
                  href="https://www.linkedin.com/company/vernunt/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow Vernunt on LinkedIn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
                >
                  <Linkedin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>LinkedIn</span>
                </a>
              </div>
            </div>

            {/* Compact App Download Strip */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 w-full lg:w-auto lg:min-w-[390px] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">Vernunt on Mobile</p>
                <span className="text-[11px] text-slate-400">Android v1.0.0 &middot; iOS Web App</span>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <a
                    href="/api/download/android-apk"
                    download="vernunt-app.apk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-0 min-h-[40px] py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Android APK</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowAndroidPlayStoreModal(true)}
                    title="Android Install Guide"
                    className="min-h-[40px] px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Guide
                  </button>
                </div>
                <button
                  type="button"
                  id="btn-footer-ios-install"
                  onClick={() => setShowIosAppModal(true)}
                  className="w-full sm:w-auto min-h-[40px] py-2 px-3.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Apple className="w-3.5 h-3.5 shrink-0" />
                  <span>Install on iOS</span>
                </button>
              </div>
            </div>
          </div>

          {/* Balanced 2-Column Mobile / 4-Column Desktop Navigation Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8 py-8 text-left">

            {/* Column 1: Explore */}
            <div>
              <h4 className="text-[13px] font-semibold text-white mb-3">
                Explore
              </h4>
              <ul className="space-y-2 text-xs sm:text-[13px]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('radar');
                      setPlaymateSubCategory('playmates');
                      window.history.pushState({}, '', '/radar');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Playmate Radar
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    id="footer-link-swap-rent"
                    onClick={() => {
                      setActiveTab('swap_rent');
                      window.history.pushState({}, '', '/swap-rent');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-300 font-medium hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Swap / Rent Kids Products
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('store');
                      window.history.pushState({}, '', '/store');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Vernunt Store &amp; Play Gear
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('events');
                      window.history.pushState({}, '', '/events');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Events, Workshops &amp; Camps
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('radar');
                      setPlaymateSubCategory('parks');
                      window.history.pushState({}, '', '/parks');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Bangalore Parks &amp; Play
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('groups');
                      window.history.pushState({}, '', '/groups');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Vernunt Groups &amp; Pods
                  </button>
                </li>
                {ENABLE_CRECHES_UI && (
                  <li>
                    <button
                      type="button"
                      id="footer-link-nearby-creches"
                      onClick={() => {
                        setActiveTab('care');
                        window.history.pushState({}, '', '/creches');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                    >
                      Nearby Crèches &amp; Daycares
                    </button>
                  </li>
                )}
              </ul>
            </div>

            {/* Column 2: Community & Partners */}
            <div>
              <h4 className="text-[13px] font-semibold text-white mb-3">
                Community &amp; Partners
              </h4>
              <ul className="space-y-2 text-xs sm:text-[13px]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('knowledge');
                      setIsGuestViewingKnowledge(false);
                      setGuestKnowledgeSlug(undefined);
                      window.history.pushState({}, '', '/knowledge');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    1,000+ Child Growth Guides
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('about');
                      window.history.pushState({}, '', '/about');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    About Vernunt &amp; Our Story
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAboutUsModal(true);
                      window.history.pushState({}, '', '/about');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Meet Our Leadership Team
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    id="btn-footer-vendor-portal"
                    onClick={() => handleOpenPortal('vendor')}
                    className="text-slate-300 font-medium hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Product Vendor Portal
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    id="btn-footer-host-portal"
                    onClick={() => handleOpenPortal('host')}
                    className="text-slate-300 font-medium hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Event &amp; Host Registration
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setShowContactUsModal(true);
                      window.history.pushState({}, '', '/contact');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Help &amp; Support Hub
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 3: Safety & Privacy */}
            <div>
              <h4 className="text-[13px] font-semibold text-white mb-3">
                Safety &amp; Privacy
              </h4>
              <ul className="space-y-2 text-xs sm:text-[13px]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setShowChildComplianceModal(true);
                      window.history.pushState({}, '', '/safety');
                    }}
                    className="text-slate-300 font-medium hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Safety &amp; Compliance Standards
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setShowChildComplianceModal(true);
                      window.history.pushState({}, '', '/safety');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    COPPA &amp; DPDP Protocols
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setDpdpInitialTab('consents');
                      setShowDpdpPrivacyModal(true);
                      window.history.pushState({}, '', '/dpdp-rights');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    DPDP Data Rights &amp; Nominee
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('privacy');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/privacy');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Privacy Policy (DPDP 2023)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setShowContactsPrivacyModal(true);
                      window.history.pushState({}, '', '/privacy-mode');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Contacts &amp; Ghost Mode
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('child-safety');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/child-safety');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    POCSO &amp; Child Protection
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: Policies & Legal */}
            <div>
              <h4 className="text-[13px] font-semibold text-white mb-3">
                Policies &amp; Legal
              </h4>
              <ul className="space-y-2 text-xs sm:text-[13px]">
                <li>
                  <button
                    type="button"
                    id="btn-footer-tac-toggle"
                    onClick={() => {
                      setLegalModalTab('terms');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/terms');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Terms &amp; Conditions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('safety');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/safety');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Safety &amp; Meetup Release
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('shipping');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/shipping');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Shipping &amp; Logistics Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('refund');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/refund');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Returns &amp; Refund Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('cookie');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/cookie');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Cookie &amp; Consent Settings
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('seller-terms');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/seller-terms');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Seller Indemnity Terms
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('groups-privacy');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/groups-privacy');
                    }}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left leading-snug"
                  >
                    Groups &amp; Chat Safe Harbor
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('agreements');
                      setShowLegalModal(true);
                      window.history.pushState({}, '', '/legal/agreements');
                    }}
                    className="text-emerald-300 hover:text-emerald-200 font-semibold transition-colors cursor-pointer text-left leading-snug"
                  >
                    Agreements &amp; PDF Downloads
                  </button>
                </li>
              </ul>
            </div>

          </div>

          {/* Bottom Legal & Copyright Bar */}
          <div className="border-t border-slate-800/80 pt-5 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <div className="text-center md:text-left space-y-1">
              <p>
                &copy; {new Date().getFullYear()} <strong className="text-white font-semibold">Vernunt Ventures LLP</strong>, Ground Floor, 7th Main, Narayana Nagar 2nd Block, BENGALURU, 560062
              </p>
              <p className="text-[11px] text-slate-400">
                Support:{' '}
                <a href="mailto:support@vernunt.com" className="text-slate-200 hover:text-white underline underline-offset-2">
                  support@vernunt.com
                </a>{' '}
                &middot;{' '}
                <a href="tel:+918867067531" className="text-slate-200 hover:text-white underline underline-offset-2">
                  +91 88670 67531
                </a>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-4 gap-y-1.5 text-xs font-medium text-slate-400">
              <button
                type="button"
                id="footer-link-terms"
                onClick={() => {
                  setLegalModalTab('terms');
                  setShowLegalModal(true);
                  window.history.pushState({}, '', '/legal/terms');
                }}
                className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Terms
              </button>
              <span aria-hidden="true" className="text-slate-700">&middot;</span>
              <button
                type="button"
                id="footer-link-privacy"
                onClick={() => {
                  setLegalModalTab('privacy');
                  setShowLegalModal(true);
                  window.history.pushState({}, '', '/legal/privacy');
                }}
                className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Privacy
              </button>
              <span aria-hidden="true" className="text-slate-700">&middot;</span>
              <button
                type="button"
                id="footer-link-child-safety"
                onClick={() => {
                  setShowChildComplianceModal(true);
                  window.history.pushState({}, '', '/safety');
                }}
                className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Child Safety
              </button>
              <span aria-hidden="true" className="text-slate-700">&middot;</span>
              <button
                type="button"
                id="footer-link-contact-support"
                onClick={() => {
                  setShowContactUsModal(true);
                  window.history.pushState({}, '', '/contact');
                }}
                className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Contact Support
              </button>
            </div>
          </div>

          {/* Safe clearance spacer ensuring fixed bottom navigation never overlaps footer links */}
          <div className="h-6 sm:h-8" aria-hidden="true" />

        </div>
      </footer>

      {/* Global Modals overlay injections */}
      <AndroidPlayStoreModal 
        isOpen={showAndroidPlayStoreModal}
        onClose={() => setShowAndroidPlayStoreModal(false)}
      />
      <IosAppInstallModal 
        isOpen={showIosAppModal}
        onClose={() => setShowIosAppModal(false)}
      />
      {detailModalProfile && (
        <PlaymateDetailModal 
          profile={detailModalProfile}
          onClose={() => setDetailModalProfile(null)}
          onInitiatePlaydate={handleBookPlaydateTrigger}
          onOpenChat={handleOpenChatTrigger}
          onOpenReport={(p) => setActiveReportProfile(p)}
          onOpenVerify={(p) => setActiveVerifyProfile(p)}
          isConnected={connectedIds.includes(detailModalProfile.id)}
          isInterestSent={interestsSent.includes(detailModalProfile.id)}
          isInterestReceived={interestsReceived.includes(detailModalProfile.id)}
          isSaved={savedProfileIds.includes(detailModalProfile.id)}
          onToggleSave={handleToggleSaveProfile}
          onAcceptConnection={handleAcceptConnection}
          onSendConnection={handleSendConnectionRequest}
          currentUserLat={userLat}
          currentUserLng={userLng}
          currentUserProfile={userProfile}
          onUnlockPhone={handleUnlockPhoneByCredit}
          onNavigateToReferrals={() => setActiveTab('referrals')}
          onBlockProfile={handleBlockParent}
        />
      )}

      {activeReportProfile && (
        <ReportModal 
          profile={activeReportProfile} 
          onClose={() => setActiveReportProfile(null)} 
        />
      )}

      {activeVerifyProfile && (
        <VerificationModal 
          profile={activeVerifyProfile} 
          onClose={() => setActiveVerifyProfile(null)} 
          onVerifyCompleted={handleCompleteVerification}
        />
      )}

      {showSOSModal && (
        <EmergencySOSModal 
          onClose={() => setShowSOSModal(false)}
          userProfile={userProfile}
        />
      )}

      {showLegalModal && (
        <LegalPolicyModal 
          isOpen={showLegalModal}
          initialTab={legalModalTab}
          onClose={() => setShowLegalModal(false)}
          onKeepClose={() => setShowLegalModal(false)}
          onOpenShare={(tab) => handleOpenShare(tab)}
          userProfile={userProfile}
        />
      )}

      {showDpdpPrivacyModal && (
        <PrivacyAndDataModal
          isOpen={showDpdpPrivacyModal}
          initialTab={dpdpInitialTab}
          onClose={() => setShowDpdpPrivacyModal(false)}
          userProfile={userProfile}
          onUpdateProfile={(updated) => {
            setUserProfile(updated);
          }}
          onAccountDeleted={() => {
            setShowDpdpPrivacyModal(false);
            handleLogOut();
          }}
        />
      )}

      {/* Exclusive Google Wallet Passes Hub Modal */}
      {showWalletModal && (
        <WalletModal
          isOpen={showWalletModal}
          onClose={() => setShowWalletModal(false)}
          initialAction={walletModalAction}
          userProfile={userProfile}
          bookingsList={bookingsList}
          onBalanceUpdated={(newBal) => {
            setWallet(prev => ({ ...prev, balance: newBal }));
          }}
        />
      )}

      {showEditProfileModal && userProfile && (
        <EditProfileModal 
          currentProfile={userProfile}
          onClose={() => setShowEditProfileModal(false)}
          onSave={(updated) => {
            setUserProfile(updated);
            setShowEditProfileModal(false);
            confetti({ particleCount: 80, spread: 50 });
          }}
        />
      )}

      {showAadhaarVerifyModal && userProfile && (
        <Suspense fallback={null}>
        <AadhaarVerificationModal 
          userProfile={userProfile}
          onClose={() => {
            setShowAadhaarVerifyModal(false);
            aadhaarSuccessCallbackRef.current = null;
          }}
          onVerifySuccess={handleAadhaarVerifySuccess}
          actionMessage={aadhaarActionMessage}
        />
        </Suspense>
      )}

      {/* Dynamic Event QR Pass & Check-In Modal */}
      {showDynamicQrModal && (
        <Suspense fallback={null}>
        <EventDynamicQrPassModal
          eventsList={eventsList}
          bookingsList={bookingsList}
          userProfile={userProfile}
          onClose={() => setShowDynamicQrModal(false)}
          onOpenOrganizerGateCheckIn={(event) => {
            setOrganizerGateEvent(event);
          }}
          onUpdateBooking={(updatedBooking) => {
            setBookingsList(prev => prev.map(b => b.id === updatedBooking.id ? updatedBooking : b));
          }}
        />
        </Suspense>
      )}

      {/* Organizer Camera Check-In Station Desk */}
      {organizerGateEvent && (
        <Suspense fallback={null}>
        <EventOrganizerCheckInStation
          event={organizerGateEvent}
          userProfile={userProfile}
          onClose={() => setOrganizerGateEvent(null)}
          onUpdateEvent={(updated) => {
            setEventsList(prev => prev.map(e => e.id === updated.id ? updated : e));
          }}
        />
        </Suspense>
      )}

      {/* Real-time 1km Immediate Proximity Alert Toast (Non-blocking) */}
      <ProximityAlertToast
        alerts={proximityAlerts}
        onDismiss={handleDismissProximityAlert}
        onView={handleViewProximityAlert}
      />

      {/* Real-time Toast notification */}
      {showPushToast && latestNotification && (
        <div id="push-notification-toast" className="fixed top-20 right-5 w-full max-w-sm bg-slate-900 border border-slate-800 text-white p-4 rounded-2xl shadow-2xl z-[120] flex gap-3 items-start animate-fade-in">
          <div className="p-2 bg-orange-500 rounded-xl text-slate-950 mt-0.5 text-center flex items-center justify-center font-bold text-xs">
            🔔
          </div>
          <div className="flex-1 space-y-1 text-left">
            <div className="flex justify-between items-center">
              <span className="text-[8px] uppercase tracking-widest font-black text-orange-400">🔔 Push Announcement</span>
              <button 
                onClick={() => setShowPushToast(false)}
                className="text-slate-400 hover:text-white transition font-bold text-xs"
              >
                ✕
              </button>
            </div>
            <h4 className="text-xs font-black font-serif leading-snug">{latestNotification.title}</h4>
            <p className="text-[10.5px] text-slate-300 leading-normal font-medium">{latestNotification.body}</p>
            {latestNotification.imageUrl && (
              <img 
                src={latestNotification.imageUrl} 
                alt="campaign" 
                className="w-full h-24 object-cover rounded-xl mt-1.5 border border-slate-800"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="flex justify-end gap-1.5 pt-1 text-[10px]">
              <button 
                onClick={() => setShowPushToast(false)}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-bold transition"
              >
                Dismiss
              </button>
              <button 
                onClick={() => {
                  setShowPushToast(false);
                  setShowNotificationDrawer(true);
                }}
                className="px-2.5 py-1 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded font-black transition"
              >
                View History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Slide-Over Explorer Side Drawer Menu (Unobstructed & Clean) */}
      {isSideMenuOpen && (
        <div 
          id="side-menu-drawer" 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[999] flex justify-end overflow-hidden"
          style={{ isolation: 'isolate' }}
        >
          {/* Backdrop dismiss overlay */}
          <div 
            className="absolute inset-0 transition-opacity" 
            onClick={() => setIsSideMenuOpen(false)} 
            aria-hidden="true"
          />
          
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col text-left relative z-10 animate-fade-in-right overflow-hidden">
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-rose-100/70 rounded-xl text-rose-700 flex items-center justify-center shadow-2xs border border-rose-200/60">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm font-serif text-slate-900">Explore Vernunt</h3>
                    <span className="text-[9px] font-black uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded-full font-mono">
                      Step-by-Step
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">Explore all features one by one at your own pace</p>
                </div>
              </div>
              <button 
                id="btn-close-side-drawer"
                onClick={() => setIsSideMenuOpen(false)}
                className="p-2 hover:bg-slate-200/70 rounded-xl text-slate-400 hover:text-slate-800 transition cursor-pointer"
                aria-label="Close feature explorer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* User profile mini summary */}
            <div className="px-5 py-3 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <img 
                    src={userProfile?.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'} 
                    alt={userProfile?.parentName || 'Parent'} 
                    className={`w-10 h-10 rounded-full object-cover border border-rose-200 shrink-0 ${
                      !userProfile?.aadhaarVerified ? 'blur-xs saturate-50 brightness-90' : ''
                    }`}
                    referrerPolicy="no-referrer"
                  />
                  {!userProfile?.aadhaarVerified && (
                    <div 
                      className="absolute inset-0 bg-slate-950/60 rounded-full flex items-center justify-center shadow-xs"
                      title="Profile photo locked until Aadhaar & KYC verified"
                    >
                      <EyeOff className="w-4 h-4 text-amber-400" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-slate-800 truncate leading-tight">{userProfile?.parentName || 'Parent Member'}</h4>
                    {!userProfile?.aadhaarVerified && (
                      <span className="inline-flex items-center gap-0.5 text-[8.5px] font-black uppercase text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded-full">
                        <EyeOff className="w-2.5 h-2.5 text-amber-700" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded ${
                      userProfile?.userRole === 'Admin' 
                        ? 'bg-rose-100 text-rose-800 border border-rose-200' 
                        : userProfile?.userRole !== 'Parent' 
                        ? 'bg-slate-900 text-white' 
                        : 'bg-rose-50 text-rose-700 border border-rose-100'
                    }`}>
                      {userProfile?.userRole || 'Parent'}
                    </span>
                    <span className="text-[10px] text-slate-400">•</span>
                    <span className="text-[10px] text-slate-500 font-medium flex items-center gap-0.5">
                      <span>🛡️ Trust</span>
                      <strong className="text-rose-700">{calculateTrustScore(userProfile)}/100</strong>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsSideMenuOpen(false);
                  setShowProfilePrivacyModal(true);
                }}
                className="text-[11px] font-bold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100/70 border border-rose-200/70 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
              >
                Edit Profile
              </button>
            </div>

            {/* Feature Search Box & Category Filters */}
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/40 space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  id="input-drawer-feature-search"
                  placeholder="Search features (e.g. playmates, parks, events, store)..."
                  value={drawerSearchQuery}
                  onChange={(e) => setDrawerSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
                />
                {drawerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDrawerSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'play', label: '🧸 Social' },
                  { id: 'learning', label: '🎪 Learning' },
                  { id: 'finance', label: '₹ Family' },
                  { id: 'tools', label: '🛡️ Tools' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setDrawerCategory(cat.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                      drawerCategory === cat.id
                        ? 'bg-rose-700 text-white shadow-2xs'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Feature Cards (Unobstructed & Clean) */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-3 space-y-2.5 divide-y divide-slate-100">
              <div className="space-y-2">
                {TAB_DEFINITIONS
                  .filter((tab) => {
                    // Role guards
                    if (tab.id === 'admin' && !(isSuperAdmin || userRole === 'Admin' || userProfile?.userRole === 'Admin' || (typeof window !== 'undefined' && (window.location.pathname.startsWith('/admin') || new URLSearchParams(window.location.search).get('portal') === 'admin' || new URLSearchParams(window.location.search).get('tab') === 'admin')))) return false;
                    if (tab.id === 'business' && userProfile?.userRole === 'Parent') return false;
                    
                    // Category filter
                    if (drawerCategory !== 'all' && tab.category !== drawerCategory) return false;

                    // Search query filter
                    if (drawerSearchQuery.trim()) {
                      const q = drawerSearchQuery.toLowerCase();
                      const matchLabel = tab.label.toLowerCase().includes(q);
                      const matchDesc = tab.description.toLowerCase().includes(q);
                      const matchShort = (tab.shortLabel || '').toLowerCase().includes(q);
                      if (!matchLabel && !matchDesc && !matchShort) return false;
                    }
                    return true;
                  })
                  .map((tab) => {
                    const IconComponent = tab.icon;
                    const isActive = activeTab === tab.id;
                    const isBilling = tab.id === 'billing';

                    return (
                      <button
                        key={tab.id}
                        id={`drawer-tab-btn-${tab.id}`}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id as any);
                          setIsSideMenuOpen(false);
                        }}
                        className={`w-full text-left p-3 rounded-2xl transition flex items-start gap-3 cursor-pointer group border ${
                          isActive
                            ? 'bg-rose-50 border-rose-300 shadow-xs'
                            : 'bg-white hover:bg-slate-50 border-slate-200/80 hover:border-rose-200'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                          isActive
                            ? 'bg-rose-700 text-white'
                            : isBilling
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700 group-hover:bg-rose-100 group-hover:text-rose-700'
                        }`}>
                          <IconComponent className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5 mb-0.5">
                            <span className={`text-xs font-bold truncate ${isActive ? 'text-rose-900 font-black' : 'text-slate-800'}`}>
                              {tab.label}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {isActive && (
                                <span className="text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-full bg-rose-700 text-white font-mono shadow-2xs">
                                  Active
                                </span>
                              )}
                              {tab.badge && !isActive && (
                                <span className="text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 font-mono">
                                  {tab.badge}
                                </span>
                              )}
                              {tab.isPopular && !tab.badge && !isActive && (
                                <span className="text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-mono">
                                  Core
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-500 font-medium line-clamp-2 leading-relaxed">
                            {tab.description}
                          </p>
                        </div>

                        <ArrowRight className={`w-4 h-4 shrink-0 mt-2 transition-transform duration-200 ${
                          isActive ? 'text-rose-700 translate-x-0.5' : 'text-slate-300 group-hover:text-rose-600 group-hover:translate-x-1'
                        }`} />
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Collapsible Secondary Account & Support Tools (Never blocks menu!) */}
            <div className="p-3 border-t border-slate-200 bg-slate-50/80 shrink-0 space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  id="btn-toggle-drawer-tools"
                  onClick={() => setIsDrawerToolsExpanded(prev => !prev)}
                  className="text-xs font-bold text-slate-700 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer py-1 px-2 rounded-lg hover:bg-slate-200/60 transition"
                >
                  <span>⚙️ Account, Privacy &amp; Support</span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {isDrawerToolsExpanded ? '▲ hide' : '▼ expand'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsSideMenuOpen(false)}
                  className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  Close
                </button>
              </div>

              {/* Expanded Tools Block */}
              {isDrawerToolsExpanded && (
                <div className="space-y-1.5 pt-1.5 border-t border-slate-200/80 max-h-48 overflow-y-auto animate-fadeIn pr-1">
                  <button 
                    id="btn-drawer-about-us"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowAboutUsModal(true);
                    }}
                    className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5">👥 <span>About Us &amp; Leadership Team</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-700" />
                  </button>

                  <button 
                    id="btn-drawer-contact-us"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowContactUsModal(true);
                    }}
                    className="w-full py-2 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5">📞 <span>Help &amp; Support Hub</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose-700" />
                  </button>

                  <button 
                    id="btn-drawer-call-support"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setVoiceInitialLanguage('en-IN');
                      setShowKannadaVoiceModal(true);
                    }}
                    className="w-full py-2 px-3 bg-gradient-to-r from-red-800 via-rose-800 to-amber-700 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5">🎙️ <span>Voice Call Support</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-white" />
                  </button>

                  <button 
                    id="btn-drawer-app-guide"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowAppGuideModal(true);
                    }}
                    className="w-full py-2 px-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5">💡 <span>Step-by-Step App Walkthrough Guide</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-700" />
                  </button>

                  <button 
                    id="btn-drawer-instagram-flyer"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowInstagramFlyerModal(true);
                    }}
                    className="w-full py-2 px-3 bg-gradient-to-r from-purple-800 via-rose-800 to-amber-700 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5">📸 <span>Instagram Influencer Collabs</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-white" />
                  </button>

                  <button 
                    id="btn-drawer-child-safety"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowChildComplianceModal(true);
                    }}
                    className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> <span>Child Safety &amp; COPPA (A+)</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
                  </button>

                  <button 
                    id="btn-drawer-contacts-privacy"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowContactsPrivacyModal(true);
                    }}
                    className="w-full py-2 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5 text-rose-700" /> <span>Contacts Privacy &amp; Ghost Mode</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose-700" />
                  </button>

                  <button 
                    id="btn-drawer-trustscore"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      setShowTrustScoreExplanation(true);
                    }}
                    className="w-full py-2 px-3 bg-rose-50 hover:bg-rose-100/70 border border-rose-200 text-rose-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-between text-left"
                  >
                    <span className="flex items-center gap-1.5">🛡️ <span>Trust Score Rating ({calculateTrustScore(userProfile)}/100)</span></span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose-700" />
                  </button>

                  <button 
                    id="btn-drawer-logout"
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      handleLogOut();
                    }}
                    className="w-full py-2 px-3 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out of Vernunt</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Push Alerts History list DRAWER */}
      {showNotificationDrawer && (
        <div 
          id="notifications-drawer" 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[999] flex justify-end overflow-hidden"
          style={{ isolation: 'isolate' }}
        >
          <div className="absolute inset-0" onClick={() => setShowNotificationDrawer(false)} aria-hidden="true" />
          <div className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col p-6 text-left relative z-10 animate-fade-in-right">
            <div className="flex justify-between items-center border-b pb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-orange-50 rounded-full text-orange-600 border border-orange-100">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm font-serif text-slate-900">Broadcast Alerts Room</h3>
                  <p className="text-[9px] text-slate-400 uppercase font-black tracking-wider leading-none">Security notifications from our support desk</p>
                </div>
              </div>
              <button 
                onClick={() => setShowNotificationDrawer(false)}
                className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-900 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1km Immediate Proximity Live Beacon Test Section */}
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-2 mt-2">
              <div className="flex items-center justify-between">
                <span className="text-[9.5px] font-black uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  1km Immediate Proximity Live Radar
                </span>
                <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">Active</span>
              </div>
              <p className="text-[10px] text-emerald-900 leading-snug">
                Subtle non-blocking notifications are triggered in real-time when verified playmates or family community events are active within your walking radius.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3.5 py-4">
              {notificationsHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 space-y-2 py-20">
                  <span className="text-3xl text-slate-350">🔔</span>
                  <p className="text-xs font-bold font-serif">No broad messages sent yet.</p>
                  <p className="text-[10px] max-w-[240px] leading-relaxed mx-auto">Admin dashboard pushes appear here in real-time with lovely synthesized chime vibrations!</p>
                </div>
              ) : (
                notificationsHistory.map((note) => (
                  <div key={note.id} className="p-3.5 bg-slate-50 border border-slate-150 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-[8px] font-black uppercase text-slate-400">
                      <span>👤 {note.senderName || 'Staff Administrator'}</span>
                      <span className="font-mono">{note.createdAt ? new Date(note.createdAt).toLocaleTimeString() : 'Active'}</span>
                    </div>
                    <h4 className="text-xs font-black text-slate-800 leading-tight">{note.title}</h4>
                    <p className="text-[10.5px] text-slate-600 leading-normal font-bold">{note.body}</p>
                    {note.imageUrl && (
                      <img 
                        src={note.imageUrl} 
                        alt="attachment" 
                        className="w-full h-28 object-cover rounded-xl mt-1.5 border border-slate-150 bg-slate-100"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                ))
              )}
            </div>

            <button 
              onClick={() => setShowNotificationDrawer(false)}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-2xl text-xs transition cursor-pointer"
            >
              Back to Playground Radar
            </button>
          </div>
        </div>
      )}

      {/* Aadhaar Safegard explanation dialog */}
      {showAadhaarExplanation && (
        <div id="aadhaar-explanation-modal" className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-[9999] overflow-y-auto animate-fade-in">
          <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-100 p-6 space-y-4 flex flex-col max-h-[85vh] my-auto">
            <div className="flex items-center gap-2 text-emerald-600 shrink-0 select-none">
              <ShieldCheck className="w-6 h-6 fill-emerald-100/30" />
              <h3 className="font-serif font-black text-sm text-slate-900">National Aadhaar Mandate</h3>
            </div>
            
            <div className="space-y-3.5 text-[11px] text-slate-600 leading-relaxed text-left overflow-y-auto flex-1 pr-1">
              <p>
                To provide safe playground coordinates and private messenger access on <strong>Vernunt</strong>, secure identity correlation via Indian National Aadhaar cards is required.
              </p>
              
              <div className="space-y-1.5 bg-emerald-50/50 p-3 rounded-2xl border border-emerald-100/60 leading-normal">
                <h4 className="font-black text-emerald-900 text-[10px] uppercase tracking-wider">
                  🛡️ Restricting Bad Actors
                </h4>
                <p className="text-slate-600 text-[10.5px]">
                  Correlating bio-names via central UIDAI registries instantly wipes out dummy records, spammers, and visual profile spoofing.
                </p>
              </div>

              <div className="space-y-1.5 bg-indigo-50/50 p-3 rounded-2xl border border-indigo-100/60 leading-normal">
                <h4 className="font-black text-indigo-900 text-[10px] uppercase tracking-wider">
                  🤝 Enhancing Neighborhood Trust
                </h4>
                <p className="text-slate-600 text-[10.5px]">
                  Knowing that each participant has cleared identity matches allows worry-free chats and successful local playdate scheduling.
                </p>
              </div>
            </div>

            <button 
              onClick={() => setShowAadhaarExplanation(false)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-xl text-xs transition shrink-0"
            >
              I Understand, Close Safety Deck
            </button>
          </div>
        </div>
      )}

      {/* TrustScore score breakdown dialog */}
      {showTrustScoreExplanation && (
        <div id="trustscore-explanation-modal" className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-[9999] overflow-y-auto animate-fade-incol-span-12">
          <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-100 p-6 space-y-4 text-left flex flex-col max-h-[85vh] my-auto">
            <div className="flex items-center gap-2 text-orange-600 shrink-0 select-none">
              <Award className="w-6 h-6" />
              <div>
                <h3 className="font-serif font-black text-sm text-slate-900 leading-none">Community Trust Score Matrix</h3>
                <p className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wide mt-1">Calculated factor breakdown</p>
              </div>
            </div>

            <div className="p-4 bg-gradient-to-r from-orange-500 to-amber-500 rounded-2xl text-white text-center space-y-0.5 shrink-0 select-none">
              <span className="text-[9px] uppercase font-bold tracking-widest text-orange-100">Calculated Safety Grade</span>
              <div className="text-2xl font-serif font-black">{calculateTrustScore(userProfile)}/100</div>
              <p className="text-[9.5px] text-orange-50/90 leading-tight">
                {calculateTrustScore(userProfile) >= 80 ? '🌟 Tier 1 - Highly Trusted Playground Parent' : 'Complete Aadhaar and criminal checks to access top safety tiers.'}
              </p>
            </div>

            <div className="space-y-2 text-[11px] overflow-y-auto flex-1 pr-1">
              <h4 className="font-black text-slate-700 uppercase text-[9px] tracking-wider mb-0.5">Points Criteria:</h4>
              
              <div className="flex justify-between items-center p-2 bg-slate-50 border border-slate-100 rounded-xl">
                <div>
                  <span className="font-black text-slate-800 block">Base Profile Creation</span>
                  <p className="text-[9px] text-slate-450">Account initialized successfully.</p>
                </div>
                <div className="font-mono font-black text-emerald-600 text-xs text-right shrink-0 pr-1">+50 Pts</div>
              </div>

              <div className={`flex justify-between items-center p-2 border rounded-xl ${
                userProfile?.aadhaarVerified ? 'bg-emerald-50/40 border-emerald-100' : 'bg-slate-50/50 border-slate-100'
              }`}>
                <div>
                  <span className={`font-black block ${userProfile?.aadhaarVerified ? 'text-emerald-950' : 'text-slate-500'}`}>
                    Aadhaar Verification
                  </span>
                  <p className="text-[9px] text-slate-450">Correlated biometric credentials verified.</p>
                </div>
                <div className={`font-mono font-black text-xs text-right shrink-0 pr-1 ${userProfile?.aadhaarVerified ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {userProfile?.aadhaarVerified ? '+25 Pts' : '0 Pts'}
                </div>
              </div>

              <div className={`flex justify-between items-center p-2 border rounded-xl ${
                userProfile?.criminalRecordChecked ? 'bg-emerald-50/40 border-emerald-100' : 'bg-slate-50/50 border-slate-100'
              }`}>
                <div>
                  <span className={`font-black block ${userProfile?.criminalRecordChecked ? 'text-emerald-950' : 'text-slate-500'}`}>
                    Criminal Record Match Checked
                  </span>
                  <p className="text-[9px] text-slate-450">No negative records found in crime registries.</p>
                </div>
                <div className={`font-mono font-black text-xs text-right shrink-0 pr-1 ${userProfile?.criminalRecordChecked ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {userProfile?.criminalRecordChecked ? '+15 Pts' : '0 Pts'}
                </div>
              </div>

              <div className="flex justify-between items-center p-2 bg-slate-50 border border-slate-100 rounded-xl">
                <div>
                  <span className="font-black text-slate-800 block">Peer Reviews Recommendations</span>
                  <p className="text-[9px] text-slate-450">Positive ratings on completed playdates.</p>
                </div>
                <div className="font-mono font-black text-emerald-600 text-xs text-right shrink-0 pr-1">
                  +{Math.min(10, (userProfile?.positiveReviewsCount ?? (userProfile?.aadhaarVerified ? 4 : 1)) * 2)} Pts
                </div>
              </div>
            </div>

            <button 
              onClick={() => setShowTrustScoreExplanation(false)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-xl text-xs transition shrink-0"
            >
              Dismiss Safety Matrix
            </button>
          </div>
        </div>
      )}

      {/* Contacts Privacy & Ghost Mode Modal */}
      {showContactsPrivacyModal && (
        <ContactsPrivacyModal
          isOpen={showContactsPrivacyModal}
          onClose={() => setShowContactsPrivacyModal(false)}
          userProfile={userProfile}
          onUpdateProfile={(updated) => setUserProfile(updated)}
        />
      )}

      {/* Parent Login & Sign Up Modal (Mobile OTP / Email OTP / Password) */}
      {showParentAuthModal && (
        <ParentAuthModal
          isOpen={showParentAuthModal}
          onClose={() => setShowParentAuthModal(false)}
          quickOtpMode={activeTab === 'swap_rent' || activeTab === 'store' || activeTab === 'events'}
          onNavigateToHostPortal={() => {
            setShowParentAuthModal(false);
            handleOpenPortal('host');
          }}
          onSuccessLogin={(loggedInProfile) => {
            // Pure Event Hosts must use app.vernunt.com/host; Admins can log in from anywhere
            if (!isAdminUser(loggedInProfile) && isPureEventHost(loggedInProfile)) {
              setShowParentAuthModal(false);
              handleOpenPortal('host');
              return;
            }
            setUserProfile(loggedInProfile);
            const user_role = loggedInProfile.userRole || 'Parent';
            setUserRole(user_role);
            setAppMode('dashboard');
            persistAuthSession(loggedInProfile, user_role);
            setShowParentAuthModal(false);
            setActiveTab(resolvePostAuthTargetTab(user_role));
          }}
          onStartSignup={(details) => {
            capturePostAuthReturnTab();
            setShowParentAuthModal(false);
            setPendingRegisterDetails({
              phone: details.phone,
              email: details.email,
              phoneVerified: details.phoneVerified,
              emailVerified: details.emailVerified
            });
            handleStartSignUp('Parent', details);
          }}
        />
      )}

      {/* Optional Post-KYC Family Matching Preferences Modal */}
      {showPostKycPreferencesModal && userProfile && (
        <PostKycPreferencesModal
          isOpen={showPostKycPreferencesModal}
          userProfile={userProfile}
          onClose={() => setShowPostKycPreferencesModal(false)}
          onSaved={(updated, skipped) => {
            try {
              localStorage.setItem(`vernunt_post_kyc_prefs_prompted_${updated.id}`, '1');
            } catch {
              // ignore storage errors
            }
            setUserProfile(updated);
            persistAuthSession(updated, updated.userRole || 'Parent');
            if (!skipped) {
              triggerToast('Your optional family matching preferences have been saved privately.', 'Preferences Saved');
            }
          }}
        />
      )}

      {/* Non-blocking Express Sign-Up Welcome Toast */}
      {expressWelcomeToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[160] max-w-sm w-[calc(100%-2rem)] bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-slate-700/60 flex items-center justify-between gap-3 animate-fade-in"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs sm:text-[13px] font-medium truncate">{expressWelcomeToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setExpressWelcomeToast('')}
            aria-label="Close welcome notice"
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 5-Second Parent Registration Prompt to Find PlayTime Partners */}
      <ParentPlaytimePromptModal
        isOpen={showParentPlaytimePrompt}
        onClose={dismissParentPlaytimePrompt}
        onRegisterAsParent={() => {
          dismissParentPlaytimePrompt();
          setShowParentAuthModal(true);
        }}
        onSignIn={() => {
          dismissParentPlaytimePrompt();
          setShowParentAuthModal(true);
        }}
      />

      {/* Role Selection Modal for Unregistered Users on Authentication */}
      <RoleSelectionModal
        isOpen={showRoleSelectModal}
        onSelectRole={(role) => handleStartSignUp(role, pendingRegisterDetails)}
        onClose={() => {
          setShowRoleSelectModal(false);
          setIsLoading(false);
          setIsAuthenticating(false);
        }}
        verifiedEmail={pendingAuthUser?.email}
        verifiedPhone={pendingAuthUser?.phone}
        phoneVerified={pendingRegisterDetails?.phoneVerified || false}
        language={language}
      />

      {/* Child Safety & COPPA / DPDP Compliance Modal */}
      {showChildComplianceModal && (
        <ChildSafetyComplianceModal
          isOpen={showChildComplianceModal}
          onClose={() => setShowChildComplianceModal(false)}
        />
      )}

      {/* Background Sync Outbox Drawer */}
      <SyncOutboxDrawer
        isOpen={isOutboxDrawerOpen}
        onClose={() => setIsOutboxDrawerOpen(false)}
      />

      {/* Contact Us & Customer Support Hub Modal */}
      {showContactUsModal && (
        <ContactUsModal
          isOpen={showContactUsModal}
          onClose={() => setShowContactUsModal(false)}
          onOpenVoiceSupport={(lang) => {
            setVoiceInitialLanguage(lang || 'en-IN');
            setShowKannadaVoiceModal(true);
          }}
        />
      )}

      {/* About Us & Leadership Team Modal */}
      {showAboutUsModal && (
        <AboutUsModal
          isOpen={showAboutUsModal}
          onClose={() => setShowAboutUsModal(false)}
          onOpenContactUs={() => setShowContactUsModal(true)}
          onOpenSafetyCompliance={() => setShowChildComplianceModal(true)}
          onOpenShare={() => handleOpenShare('about')}
        />
      )}

      {/* Universal Social Share Modal for All Pages & Footer Links */}
      <UniversalSocialShareModal
        isOpen={showSocialShareModal}
        onClose={() => setShowSocialShareModal(false)}
        initialItem={activeShareItem}
        onNavigateToItem={handleNavigateFromShare}
      />

      {/* Multilingual AI Voice Calling Agent & Telephony Enquiry Assistant */}
      {showKannadaVoiceModal && (
        <Suspense fallback={null}>
        <KannadaVoiceAgentModal
          isOpen={showKannadaVoiceModal}
          onClose={() => setShowKannadaVoiceModal(false)}
          initialLanguage={voiceInitialLanguage}
          onNavigateToSection={(tab) => {
            setAppMode('dashboard');
            setActiveTab(tab as any);
          }}
        />
        </Suspense>
      )}

      {/* Event Buyer Registration Modal */}
      {showEventBuyerRegModal && (
        <Suspense fallback={null}>
        <EventBuyerRegistrationModal
          isOpen={showEventBuyerRegModal}
          onClose={() => setShowEventBuyerRegModal(false)}
          onSuccess={(profile, quickBooking) => {
            setUserProfile(profile);
            setUserRole('Parent');
            setShowEventBuyerRegModal(false);
            setAppMode('dashboard');
            setActiveTab('events');
            if (quickBooking) {
              setBookingsList(prev => [quickBooking, ...prev]);
            }
            confetti({ particleCount: 120, spread: 70 });
          }}
          actionTitle="Event Ticket Buyer Instant Pass"
          userProfile={userProfile}
        />
        </Suspense>
      )}

      {/* Instagram Influencer Flyer Generator Modal */}
      {showInstagramFlyerModal && (
        <Suspense fallback={null}>
        <InstagramFlyerModal
          isOpen={showInstagramFlyerModal}
          onClose={() => setShowInstagramFlyerModal(false)}
          defaultAffiliateCode={userProfile?.referralCode}
        />
        </Suspense>
      )}

      {/* Profile Privacy & Visibility Settings Modal */}
      {showProfilePrivacyModal && (
        <ProfilePrivacyModal
          isOpen={showProfilePrivacyModal}
          onClose={() => setShowProfilePrivacyModal(false)}
          userProfile={userProfile}
          onUpdateProfile={(updated) => {
            setUserProfile(prev => prev ? { ...prev, ...updated } : null);
          }}
        />
      )}

      {/* In-App Step-by-Step App Walkthrough Guide Modal */}
      {showAppGuideModal && (
        <VernuntAppGuideModal
          isOpen={showAppGuideModal}
          onClose={() => setShowAppGuideModal(false)}
          onNavigateToTab={(tabId) => {
            setAppMode('dashboard');
            setActiveTab(tabId as any);
          }}
        />
      )}

      {/* Google Merchant Center & Google Search Console Integration Hub Modal */}
      {showGoogleSeoModal && (
        <Suspense fallback={null}>
          <GoogleSearchConsoleAndMerchantModal
            isOpen={showGoogleSeoModal}
            onClose={() => setShowGoogleSeoModal(false)}
            onNavigateToTab={(tabId) => {
              setAppMode('dashboard');
              setActiveTab(tabId as any);
            }}
          />
        </Suspense>
      )}

      {/* Dedicated Portal Auth Modal: Vendor (app.vernunt.com/vendor), Host (/host), Care (/care) with SMS OTP */}
      <PortalAuthModal
        isOpen={portalAuthModalState.isOpen}
        portalType={portalAuthModalState.portalType}
        onClose={() => setPortalAuthModalState(prev => ({ ...prev, isOpen: false }))}
        onSuccess={(profile, portal) => {
          setPortalAuthModalState({ isOpen: false, portalType: portal });
          handlePortalAuthSuccess(profile, portal);
        }}
      />


      {/* Conditionally Render Animated Loader overlay */}
      {isLoading && (
        <LoadingScreen 
          onFinished={() => setIsLoading(false)} 
          title={loadingTitle} 
        />
      )}

      {/* Real-time Firebase Cloud Messaging (FCM) Push Notifications Modal */}
      {showPushNotificationModal && (
        <PushNotificationModal
          isOpen={showPushNotificationModal}
          onClose={() => setShowPushNotificationModal(false)}
          userProfile={userProfile}
          onShowToast={(title, msg) => {
            triggerToast(msg, title);
          }}
        />
      )}

      {/* Foreground Real-Time Push Toast Banner */}
      <ForegroundPushToast
        onNavigateTab={(tab) => {
          setAppMode('dashboard');
          setActiveTab(tab as any);
        }}
      />

      {/* Fixed Footer Navigation Carousel (Home, Playtime, Events, Shop, Swap/Rent, Profile) */}
      {appMode === 'dashboard' && (
        <FooterNavCarousel
          tabs={bottomNavTabs}
          activeTab={activeTab}
          hideWhenElementVisibleId={
            activeTab === 'home' ? 'home-subcategory-tabs-container' : undefined
          }
          onSelectTab={(tabId) => {
            if (tabId === 'profile') {
              if (userProfile) {
                setActiveTab('profile');
              } else {
                setShowParentAuthModal(true);
              }
            } else {
              setActiveTab(tabId as any);
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* Admin Visual Frontend CMS & In-Place Page Editor (Available ONLY to authorized administrators in Admin view) */}
      {showAdminChrome && activeTab !== 'admin' && (
        <OptionalChunkErrorBoundary>
          <Suspense fallback={null}>
            <AdminVisualPageEditor 
              currentPageId={activeTab || 'home'} 
              isAdmin={showAdminChrome} 
              onNavigateTab={(tab) => setActiveTab(tab as any)} 
            />
          </Suspense>
        </OptionalChunkErrorBoundary>
      )}

      {/* Strictly Admin-only Floating Role & Registered-User Switcher Bar */}
      <AdminRoleSwitcherBar
        isSuperAdmin={isSuperAdmin}
        activeView={activeAdminViewAs}
        onSwitchView={handleSwitchRoleView}
        impersonatedUser={activeImpersonatedUser}
        availableUsers={playmates}
        onSwitchAsUser={handleImpersonateUser}
      />

      {/* Zero-Cost Onboarding & App Guide Chat (100% Local · No External AI or API Charges) */}
      {activeTab !== 'admin' && (
        <VernuntGuideChat
          context={{
            isSignedIn: Boolean(userProfile),
            parentName: userProfile?.parentName,
            childName: userProfile?.childName,
            isKycVerified: Boolean(
              userProfile?.aadhaarVerified || userProfile?.verificationStatus === 'VERIFIED'
            ),
            kycStatus: userProfile?.verificationStatus,
            localityName:
              selectedLocality?.name || userProfile?.neighbourhood || 'Bengaluru',
            playmatesCount: playmates.length,
            eventsCount: activeEventsList.length,
          }}
          onAction={(actionId: GuideActionId) => {
            const goTab = (tab: string, subCategory?: 'playmates' | 'parks' | 'planner') => {
              setAppMode('dashboard');
              if (subCategory) setPlaymateSubCategory(subCategory);
              setActiveTab(tab as any);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            };

            switch (actionId) {
              case 'open_home':
                goTab('home');
                break;
              case 'open_parent_auth':
                setShowParentAuthModal(true);
                break;
              case 'open_aadhaar':
                if (!userProfile) {
                  setShowParentAuthModal(true);
                } else {
                  setShowAadhaarVerifyModal(true);
                }
                break;
              case 'open_profile':
                if (!userProfile) {
                  setShowParentAuthModal(true);
                } else {
                  goTab('profile');
                }
                break;
              case 'open_radar':
                goTab('radar', 'playmates');
                break;
              case 'open_parks':
                goTab('radar', 'parks');
                break;
              case 'open_planner':
                goTab('radar', 'planner');
                break;
              case 'open_events':
                goTab('events');
                break;
              case 'open_store':
                goTab('store');
                break;
              case 'open_swap_rent':
                goTab('swap_rent');
                break;
              case 'open_daycare':
                if (ENABLE_CRECHES_UI) {
                  goTab('care');
                }
                break;
              case 'open_chat':
                if (!userProfile) {
                  setShowParentAuthModal(true);
                } else {
                  goTab('chat');
                }
                break;
              case 'open_knowledge':
                goTab('knowledge');
                break;
              case 'open_vendor_portal':
              case 'open_partner_onboarding':
                handleOpenPortal('vendor');
                break;
              case 'open_host_portal':
                handleOpenPortal('host');
                break;
              case 'open_care_portal':
                handleOpenPortal('care');
                break;
              case 'open_billing':
                goTab('billing');
                break;
              case 'open_referrals':
                goTab('referrals');
                break;
              case 'open_help_center':
                goTab('help');
                break;
              case 'open_contact_us':
                setShowContactUsModal(true);
                break;
              case 'open_legal':
                setLegalModalTab('privacy');
                setShowLegalModal(true);
                break;
              case 'open_privacy_center':
                setDpdpInitialTab('consents');
                setShowDpdpPrivacyModal(true);
                break;
            }
          }}
        />
      )}

      {/* Global DPDP Act 2023 Section 5 & 6 Cookie & Consent Notice Banner */}
      {activeTab !== 'admin' && (
        <CookieConsentBanner
          onOpenCookiePolicy={() => {
            setLegalModalTab('cookie');
            setShowLegalModal(true);
          }}
          onOpenPrivacyCenter={() => {
            setDpdpInitialTab('consents');
            setShowDpdpPrivacyModal(true);
          }}
        />
      )}

      {/* Global Bank-Verified Razorpay Checkout Status & UPI Fallback Modal */}
      <RazorpayStatusModal />

    </div>
  );
}
