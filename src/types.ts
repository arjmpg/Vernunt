export enum VerificationStatus {
  UNVERIFIED = 'UNVERIFIED',
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED'
}

export enum LocationSharing {
  PRECISE = 'PRECISE',
  APPROXIMATE = 'APPROXIMATE',
  HIDDEN = 'HIDDEN'
}

export type UserRole = 'Parent' | 'Daycare Center' | 'Event Organizer' | 'Portfolio Professional' | 'Influencer' | 'Vendor' | 'Admin' | 'eventbuyers' | 'EventBuyer';

export type ChildProfileVisibility = 'PRIVATE' | 'CONNECTIONS' | 'PUBLIC';

export type ConsentType = 'PARENT_AUTHORITY' | 'TERMS_OF_SERVICE' | 'DPDP_PRIVACY' | 'MARKETING_EMAIL' | 'COOKIE_ANALYTICS';

export interface UserConsentRecord {
  id: string;
  userId: string;
  childProfileId?: string;
  consentType: ConsentType;
  policyVersion: string;
  timestamp: string;
  status: 'GRANTED' | 'WITHDRAWN' | 'REVOKED';
  ipHash?: string;
}

export type PrivacyRequestType = 
  | 'DATA_ACCESS' 
  | 'DATA_DOWNLOAD' 
  | 'ACCOUNT_DELETION' 
  | 'CHILD_PROFILE_DELETION' 
  | 'DATA_CORRECTION' 
  | 'CONSENT_WITHDRAWAL';

export type PrivacyRequestStatus = 
  | 'PENDING' 
  | 'VERIFYING' 
  | 'APPROVED' 
  | 'PROCESSING' 
  | 'COMPLETED' 
  | 'REJECTED';

export interface PrivacyRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  requestType: PrivacyRequestType;
  status: PrivacyRequestStatus;
  notes?: string;
  createdAt: string;
  processedAt?: string;
}

export interface ContentReportRecord {
  id: string;
  reporterId: string;
  reporterEmail?: string;
  targetType: 'profile' | 'child_profile' | 'post' | 'message' | 'review';
  targetId: string;
  reason: string;
  details?: string;
  status: 'PENDING' | 'INVESTIGATING' | 'WARNED' | 'ACTION_TAKEN' | 'DISMISSED';
  createdAt: string;
}

export interface CookiePreferences {
  essential: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export interface AssetLicenseRecord {
  id: string;
  name: string;
  type: 'image' | 'font' | 'icon' | 'illustration';
  source: string;
  creator: string;
  license: string;
  licenseUrl?: string;
  commercialUse: boolean;
  attributionRequired: boolean;
  expiry?: string;
  verified: boolean;
}

export type DevelopmentStage = 
  | 'Newborn (0-3 months)'
  | 'Infant (4-11 months)'
  | 'Toddler (1-2 years)'
  | 'Early Preschooler (3-4 years)'
  | 'School-Age (5-8 years)';

export interface ChildProfile {
  id: string;
  parentName: string;
  childName: string;
  childAge: number;
  childGender: 'Boy' | 'Girl' | 'Other';
  birthDate?: string; // YYYY-MM-DD format
  developmentStage?: DevelopmentStage;
  gradeLevel: string; // e.g. "Toddler", "Preschool", "Kindergarten", "1st Grade", "2nd Grade", "3rd Grade"
  playStyle: string;
  bio: string;
  location: {
    lat: number;
    lng: number;
    address: string;
    distance?: number; // Calculated proximity
  };
  locationSharing: LocationSharing;
  profileVisibility?: ChildProfileVisibility; // Safest default: 'PRIVATE'
  neighbourhood?: string; // Fuzzed area (e.g. "Indiranagar / Koramangala")
  fuzzedLatitude?: number; // Obfuscated jitter coordinate for radar privacy
  fuzzedLongitude?: number; // Obfuscated jitter coordinate for radar privacy
  verificationStatus: VerificationStatus;
  interests: string[];
  photoUrl: string;
  parentPhotoUrl?: string; // Parent photo (MANDATORY at initial sign-up for trust & safety)
  childPhotoUrl?: string; // Child photo (MANDATORY at initial sign-up for verified family matching)
  ageUnit?: 'years' | 'months';
  parentsIncome?: string; // Optional post-KYC private matching field - never shown publicly
  caste?: string; // Optional post-KYC private matching field - never shown publicly
  religion?: string; // Optional post-KYC private matching field - never shown publicly
  postKycPreferencesPrompted?: boolean; // Whether optional post-KYC family matching preferences prompt was shown/answered
  postKycPreferencesSkipped?: boolean; // Whether the parent chose to skip optional post-KYC matching preferences
  postKycPreferencesUpdatedAt?: string; // ISO timestamp of last optional matching preference save/skip
  generalAvailability?: string[]; // e.g. ['Weekdays After School', 'Weekends']
  childPrivacySetting?: 'full' | 'first_name_only' | 'connections_only'; // Child info privacy control
  parentProfession?: string;
  parentGender?: 'Mother' | 'Father' | 'Other';
  profileVisibilityAudience?: 'moms_only' | 'dads_only' | 'both_moms_and_dads';
  pregnancyDueDate?: string;
  pregnancyCurrentWeek?: number;
  isExpectingOrPregnant?: boolean;
  biometricCredentialId?: string;
  biometricEnabled?: boolean;
  motherTongue?: string;
  languagesKnown?: string[];
  phoneNumber?: string;
  phone?: string;
  phoneVerified?: boolean;
  phonePrivacyOption?: 'lock_permanently' | 'show_after_acceptance' | 'show_after_referral';
  referralCode?: string;
  referredByCode?: string;
  referredByVerifiedParent?: boolean;
  referredByParentId?: string;
  referredByParentName?: string;
  referralCount?: number;
  contactViewCredits?: number;
  unlockedPhoneIds?: string[];
  email?: string;
  aadhaarNumber?: string;
  aadhaarVerified?: boolean;
  aadhaarDocUrl?: string; // Uploaded Aadhaar card document URL / base64 proof
  aadhaarDocName?: string; // Uploaded Aadhaar card document filename
  aadhaarDocSize?: number; // File size in bytes (max 3MB)
  childBirthCertificateUrl?: string; // Uploaded Child Birth Certificate document / image URL
  childBirthCertificateName?: string; // Uploaded Child Birth Certificate document filename
  childBirthCertificateSize?: number; // File size in bytes
  birthCertificateDocUrl?: string; // Alias used by full registration flow
  birthCertificateDocName?: string;
  birthCertificateDocSize?: number;
  childIdentityDocType?: 'Child Aadhaar Card' | 'Birth Certificate';
  kycSkipped?: boolean; // Whether the user skipped KYC document submission at registration
  kycStatus?: 'pending' | 'verified' | 'rejected' | 'skipped' | 'none'; // Current KYC approval workflow status
  authProvider?: 'google' | 'phone_otp' | 'email_otp' | string; // Initial sign-up authentication method
  profileComplete?: boolean; // Whether parent completed child details and KYC submission
  
  // Official DigiLocker (Government of India) e-Aadhaar verification
  digilockerVerified?: boolean;
  digilockerDocUri?: string; // e.g. "in.gov.uidai-adhr-XXXX1234"
  digilockerTxnId?: string; // DigiLocker Transaction Reference
  digilockerVerifiedAt?: string; // Timestamp of DigiLocker UIDAI verification
  digilockerIssuedName?: string; // Full name as per UIDAI DigiLocker
  digilockerMaskedAadhaar?: string; // e.g. "XXXX-XXXX-8924"
  digilockerUidaiTimestamp?: string;
  digilockerAddress?: string; // Verified residential address from DigiLocker repository
  digilockerPincode?: string;
  digilockerGender?: string;
  digilockerDob?: string;
  verificationMethod?: 'digilocker' | 'manual_upload' | 'admin_verified' | 'admin_bulk_verified' | 'biometric_admin_verified';
  updatedAt?: string;
  userRole?: UserRole;
  
  // Influencer & Community Ambassador specific fields
  instagramHandle?: string; // e.g. "@bangalore_mommy_diaries"
  instagramUrl?: string; // e.g. "https://instagram.com/bangalore_mommy_diaries"
  influencerFollowers?: string; // e.g. "24.5K"
  influencerBio?: string;
  isInfluencerSpotlight?: boolean;
  freeTicketsQuota?: number; // Quota for 0% commission event ticketing (up to 1,000 tickets)
  freeTicketsUsed?: number;
  assignedCouponCodes?: string[]; // Coupon codes created for or managed by this influencer
  usedCouponCode?: string; // Coupon code applied by user to activate free pass
  
  // Address & Community parameters (Indian standard KYC)
  currentAddress?: string;
  permanentAddress?: string;
  isSameAddress?: boolean;
  apartmentCommunityName?: string;
  addressProofDocName?: string;
  addressProofDocUrl?: string;
  addressProofDocType?: 'Aadhaar Card' | 'Voter ID' | 'Indian Passport' | 'Electricity Bill' | 'Rental Agreement' | 'Gas Bill' | 'Driving License';
  addressProofDocSize?: number;
  kycSubmitted?: boolean;
  kycSubmittedAt?: string;
  kycVerifiedAt?: string;
  kycRejectionReason?: string;
  missingFieldsRequestedAt?: string;
  missingFieldsRequested?: Array<{ key?: string; label: string; status: 'missing' | 'reupload'; note?: string }>;
  missingFieldsNote?: string;
  
  // Babysitting & Daycare hosting fields for parents
  offersBabysitting?: boolean;
  hourlyBabysittingRate?: number;
  hourlyRateNeighborHome?: number; // Rate at Neighbour / Sitter's premises (e.g. Rs.180/hr)
  hourlyRateParentHome?: number; // Rate at Parent's premises (e.g. Rs.260/hr)
  halfDayBabysittingRate?: number;
  fullDayBabysittingRate?: number;
  babysittingCapacity?: number;
  babysittingType?: CareProviderType;
  babysittingBio?: string;
  babysittingAmenities?: string[];
  babysittingPhotos?: string[];
  daycareProfileId?: string;
  
  // Security & Admin-Only Telemetry (Hidden from public users, visible ONLY to Administrators)
  ipAddress?: string; // Client IP address captured during login/registration
  capturedLat?: number; // Exact GPS / network latitude
  capturedLng?: number; // Exact GPS / network longitude
  capturedLocationInfo?: string; // Capture method / accuracy description
  capturedAt?: string; // Timestamp of IP & location capture
  createdAt?: string; // ISO 8601 registration / creation timestamp
  registeredAt?: string; // Alias timestamp for user onboarding date

  criminalRecordChecked?: boolean;
  positiveReviewsCount?: number;
  attendedEventsCount?: number;
  checkedInEvents?: string[];
  availableDays?: string[];
  availableTimes?: string[];
  
  // Custom Class & Activity / Portfolio Specialists Parameters
  hostingEntityType?: 'Individual' | 'Company' | 'center' | 'individual';
  specialistEntityType?: 'Individual' | 'Company' | 'center' | 'individual';
  companyName?: string;
  companyRegNumber?: string;
  companyWebsite?: string;
  repDesignation?: string;
  specialistTitle?: string;
  experienceYears?: number;
  highestQualification?: string;
  consultFees?: number;
  clinicAddress?: string;
  hostingSpecialties?: string[];
  idDocumentName?: string;
  idDocUrl?: string;
  companyDocName?: string;
  companyDocUrl?: string;

  // Event Host Admin Approval Workflow (app.vernunt.com/host)
  hostApprovalStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  isApprovedEventHost?: boolean;
  hostApplicationSubmittedAt?: string;
  hostApprovedAt?: string;
  hostRejectionReason?: string;
  hostCategory?: string;
  
  // Kids Connect Subscription Settings
  subscriptionActive?: boolean;
  subscriptionPlan?: 'monthly' | 'quarterly' | 'halfyearly' | 'yearly';
  subscriptionExpiryDate?: string;

  // Premium Hosting & Listing Settings (Portfolio Professionals / Event Organizers)
  businessListingModel?: 'subscription' | 'commission'; // If subscription, upfront payment. If commission, booking fee split.
  businessSubscriptionActive?: boolean;
  businessSubscriptionPlan?: 'monthly' | 'quarterly' | 'halfyearly' | 'yearly';
  businessSubscriptionExpiryDate?: string;
  businessCommissionRate?: number; // Custom commission rate override

  // Admin Lock & Block overrides
  isLocked?: boolean;
  isBlocked?: boolean;

  // Face-to-Selfie verification details for child safety
  selfiePhotoUrl?: string;
  stepAPhotoSource?: 'selfie' | 'gallery';
  facialAuditRequired?: boolean;
  faceVerificationStatus?: 'none' | 'verified' | 'failed' | 'pending_admin' | 'approved' | 'rejected';
  faceVerificationScore?: number;
  faceVerificationTimestamp?: string;

  // Real-time Availability & Dynamic Presence indicators
  activityStatus?: 'Currently Active' | 'Away' | 'Available for Play';
  lookingForImmediatePlaydate?: boolean;
  lastActiveAt?: string;
  savedProfileIds?: string[];
  preferredActivities?: string[];

  // Babysitting & Daycare Additional Care Options
  babysittingSlots?: string[];
  careProviderType?: CareProviderType;

  // Mobile Phone Contacts Privacy & Visibility Settings
  contactsPrivacy?: UserContactsPrivacy;

  // Vernunt User In-App Wallet
  walletBalance?: number; // In-App Wallet available funds (INR)
  wallet?: UserWallet;

  // Vernunt Affiliate Model Settings & Stats
  isAffiliate?: boolean;
  affiliateStatus?: 'active' | 'pending' | 'rejected' | 'inactive';
  affiliateCode?: string; // Custom affiliate referral slug e.g. "SARAH-KIDS"
  affiliateCommissionRate?: number; // Custom commission percentage (e.g. 15%)
  affiliateTier?: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Ambassador';
  affiliateEarningsTotal?: number; // Total INR earned through referral bookings
  affiliateEarningsPaid?: number; // Total INR paid out to affiliate
  affiliateEarningsUnpaid?: number; // Unpaid/pending balance in INR
  affiliateTotalClicks?: number; // Total clicks tracked through affiliate links
  affiliateTotalConversions?: number; // Total successful bookings generated
  affiliatePayoutMethod?: 'upi' | 'bank_transfer' | 'store_credit';
  affiliatePayoutDetails?: {
    upiId?: string;
    accountHolder?: string;
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
  };
  affiliateCoupons?: string[]; // Coupons assigned specifically to this affiliate
  affiliateCampaigns?: AffiliateCampaign[];
  affiliateParentId?: string; // Multi-tier sub-affiliate parent

  // B2B & Portfolio Service Level Agreement (SLA) Compliance Record
  slaAccepted?: boolean;
  slaAcceptedAt?: string;
  slaType?: string;
  slaVersion?: string;
}

export interface AffiliateCampaign {
  id: string;
  title: string;
  slug: string;
  targetUrl: string;
  clicks: number;
  conversions: number;
  revenue: number;
  earnings: number;
  createdAt: string;
}

export interface AffiliateReferralTransaction {
  id: string;
  affiliateId: string;
  affiliateName: string;
  affiliateCode: string;
  orderId: string;
  bookingId?: string;
  itemType: 'Event' | 'Class' | 'Activity' | 'Competition' | 'Specialist' | 'Subscription';
  itemTitle: string;
  itemId: string;
  buyerName: string;
  buyerEmail?: string;
  orderTotal: number;
  commissionRate: number;
  commissionAmount: number;
  status: 'Pending' | 'Paid' | 'Rejected' | 'Refunded';
  payoutStatus?: 'Unpaid' | 'Processing' | 'Paid';
  payoutTransactionId?: string;
  payoutDate?: string;
  createdAt: string;
  campaignSlug?: string;
}

export interface AffiliatePayoutBatch {
  id: string;
  affiliateId: string;
  affiliateName: string;
  amount: number;
  payoutMethod: 'upi' | 'bank_transfer' | 'store_credit';
  payoutDetails: string;
  referenceNumber: string;
  status: 'Completed' | 'Processing' | 'Failed';
  transactionCount: number;
  processedAt: string;
  processedBy?: string;
}

export interface SubscriptionPlan {
  id: string;
  title: string;
  price: number;
  period: string;
  popular?: boolean;
  saving?: string | null;
  color?: string;
  durationDays: number;
  description: string;
  capabilities: string[];
  isCustom?: boolean;
  isActive?: boolean;
}

export interface UserContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  source?: 'sim' | 'gmail' | 'phone' | 'icloud' | 'whatsapp' | 'manual';
  relationship?: 'Family' | 'Friend' | 'Neighbor' | 'School' | 'Work' | 'Other';
  visibility: 'visible' | 'hidden' | 'connected'; // 'visible' = can view profile, 'hidden' = ghost mode (profile hidden from this contact), 'connected' = connected/friends
  syncedAt: string;
  avatarUrl?: string;
  notes?: string;
}

export interface UserContactsPrivacy {
  autoHideFromAllContacts: boolean; // Hide child profile from entire mobile phone book by default
  allowContactsAutoConnect: boolean; // Automatically discover mutual contacts on Vernunt
  contactsPermissionGranted: boolean;
  silentSyncEnabled?: boolean; // Silent background synchronization
  blockedNumbers?: string[]; // Manually shielded/blocked numbers
  lastSyncedAt?: string;
  contacts: UserContact[];
}

export interface Playdate {
  id: string;
  title: string;
  hostId: string;
  guestId: string;
  date: string;
  time: string;
  location: string;
  status: 'Pending' | 'Accepted' | 'Declined' | 'Completed';
  notes?: string;
  isGroup?: boolean;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  timestamp: string;
}

export interface ChatThread {
  id: string;
  opponentId: string;
  messages: Message[];
  lastUpdated: string;
}

export interface TicketTier {
  id: string;
  name: string; // e.g. "VIP Family Pass", "Standard Kid + 1 Parent", "Early Bird"
  price: number; // in INR (0 = Free)
  capacity: number;
  remainingStock: number;
  description?: string;
  minPerOrder?: number;
  maxPerOrder?: number;
  includesKit?: boolean;
  ageGroup?: string; // e.g. "3-6 years", "All Ages"
}

export interface EventMenuItem {
  id: string;
  name: string; // e.g. "Fresh Mango Smoothie", "Kid-Safe Fruit Platter", "Nut-Free Energy Muffin"
  price: number; // Price per item in INR
  photoUrl?: string; // Optional food/refreshment photo
  description?: string; // Short item description/ingredients
  category?: 'Drink' | 'Snack' | 'Meal' | 'Dessert' | 'Kit' | 'Other';
  availableQuantity?: number; // Optional host inventory limit
  isVegetarian?: boolean;
}

export interface EventSelectedMenuItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  photoUrl?: string;
}

export interface WalletTransaction {
  id: string;
  type: 'deposit' | 'withdrawal' | 'payment_debit' | 'refund_credit';
  amount: number; // In INR
  description: string;
  timestamp: string; // ISO 8601
  referenceId?: string; // e.g. Payment transaction ID, bank reference, or order ID
  channel?: 'UPI' | 'Online Gateway' | 'Bank Transfer' | 'App Checkout';
  status: 'Completed' | 'Pending' | 'Failed';
}

export interface UserWallet {
  balance: number; // Current spendable wallet balance in INR
  transactions: WalletTransaction[];
  lastUpdated: string;
}

export interface EventScheduleItem {
  id: string;
  time: string; // e.g. "10:00 AM"
  title: string; // e.g. "Warm-up & Interactive Storytelling"
  speaker?: string;
  description?: string;
}

export interface EventCoupon {
  code: string;
  discountType: 'percentage' | 'flat';
  discountValue: number; // e.g. 15 for 15% or 100 for Rs.100 off
  minPurchase?: number;
  validUntil?: string;
  description?: string;
}

export interface AdminCouponCode {
  id: string;
  code: string; // e.g. "INFLUENCER365", "VIPMOM", "VERNUNT1YEAR"
  title: string; // e.g. "VIP Parent Pass"
  benefitType: 'free_1_year_vip' | 'free_pass' | 'percentage' | 'flat';
  durationDays: number; // e.g. 365 days
  discountValue?: number;
  isActive: boolean;
  maxRedemptions?: number; // e.g. 500
  timesRedeemed: number;
  redeemedByUsers?: {
    userId: string;
    userName: string;
    userEmail?: string;
    redeemedAt: string;
  }[];
  validUntil?: string; // ISO date
  creatorRole?: string;
  assignedInfluencerName?: string; // e.g. "Priya Sharma (@bangalore_mommy)"
  notes?: string;
  createdAt: string;
}

export interface EventAttendee {
  id: string;
  ticketNumber: string; // e.g. "VERN-EVT-8924-819"
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  childName?: string;
  childAge?: number;
  ticketTierName: string;
  tierId?: string;
  quantity: number;
  amountPaid: number;
  checkedIn: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
  specialRequirements?: string;
  emergencyPhone?: string;
  qrPayload?: string;
  paymentId?: string;
  createdAt: string;
  // Extended event registration & pass tracking fields
  registrationStatus?: 'Upcoming' | 'Checking In' | 'Completed' | 'Attended' | 'Cancelled';
  checkInStatus?: 'Upcoming' | 'Checking In' | 'Completed';
  isPastEvent?: boolean;
  downloadUrl?: string;
  seatNumber?: string;
  bookingRef?: string;
  passType?: 'General' | 'VIP' | 'Workshop' | 'EarlyBird' | 'ParentPass' | string;
}

export type GatheringSubCategory = 'all' | 'event' | 'activity' | 'classes';

export interface EventAddOn {
  id: string;
  name: string;
  description?: string;
  price: number; // Positive for extra charge (+₹), negative for discount (-₹)
  chargeType: 'per_student' | 'flat' | 'per_unit';
  unitLabel?: string; // e.g. 'extra guide', 'kit', 'meal'
  badge?: string; // e.g. 'ISO Certified', 'Admin Custom'
  recommendedNote?: string;
  isAdminCustom?: boolean;
  createdBy?: string;
  createdAt?: string;
}

export interface SelectedEventAddOn {
  id: string;
  name: string;
  price: number;
  chargeType: 'per_student' | 'flat' | 'per_unit';
  quantity: number; // Number of students (for per_student), 1 (for flat), or unit count (for per_unit)
  unitLabel?: string;
  lineTotal: number;
}

export interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  hostName: string;
  attendeesCount: number;
  attendeesUnitLabel?: string; // e.g. 'Kids' | 'Students' | 'Families' (defaults to 'Families')
  joined: boolean;
  category: string;
  photoUrl: string;
  videoUrl?: string;
  galleryImages?: string[];
  minAge?: number;
  accompanyingParentFee?: number; // Extra fee per accompanying parent / extra person (0 extra when solo)
  accompanyingParentLabel?: string;
  safetyFeatures?: string[];
  tags?: string[];
  ticketPrice?: number; // Base Price in INR (0 means FREE)
  commissionPercentage?: number; // Custom admin override percentage (default e.g. 10%)
  freeTicketsQuota?: number; // Admin-configured number of free tickets (0% platform commission)
  freeTicketsIssued?: number; // Count of free tickets issued/claimed so far
  isInfluencerHost?: boolean; // Whether hosted by verified influencer ambassador
  hostRole?: 'influencer' | 'parent' | 'daycare' | 'specialist' | string;
  customCommissionRate?: number; // Granular admin commission rate override (e.g. 2.5%)
  lat?: number;
  lng?: number;
  iconEmoji?: string;
  // Multi-day & Category Extensions
  startDate?: string;
  endDate?: string;
  itemCategoryType?: 'activity' | 'event' | 'classes';
  deliveryMode?: 'virtual' | 'physical';
  googleChatLink?: string;
  virtualPlatform?: string;
  virtualMeetingDetails?: string;
  externalRegistrationUrl?: string;
  externalPortalUrl?: string;
  subjectSkill?: string;
  batchSchedule?: string;
  batchSize?: number;
  prerequisites?: string;
  activityTheme?: string;
  suppliesProvided?: string;
  thingsToBring?: string;
  eventGenre?: string;
  chiefGuest?: string;
  dressCode?: string;
  refreshmentsIncluded?: string;
  isMock?: boolean;
  // Vernunt Events Advanced Parameters
  ticketTiers?: TicketTier[];
  menuItems?: EventMenuItem[]; // Host-configured event refreshments, meal combos & activity kits
  scheduleAgenda?: EventScheduleItem[];
  targetAgeRange?: string; // e.g. "2 - 8 Years"
  maxCapacity?: number;
  venueAddressDetails?: string;
  googleMapsUrl?: string;
  organizerContact?: {
    name: string;
    phone?: string;
    email?: string;
    bio?: string;
    avatarUrl?: string;
  };
  isRecurring?: boolean;
  recurringSlots?: string[]; // e.g. ["10:00 AM - 11:30 AM", "03:00 PM - 04:30 PM"]
  blockedSlots?: string[]; // Slots temporarily blocked by host (cannot be booked until made available)
  blockedDateSlots?: Record<string, string[]>; // Per-date blocked slots keyed by YYYY-MM-DD (supports "slot" or "courtIndex::slot")
  approvalStatus?: 'pending' | 'approved' | 'rejected'; // Mandatory admin approval status for host-listed classes, courts, and events
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  organizerPhone?: string;
  featured?: boolean;
  eventType?: 'event' | 'class' | 'activity' | 'workshop' | 'competition' | 'carnival' | string;
  slug?: string;
  isSponsored?: boolean;
  sponsoredBy?: string;
  sponsorLogos?: string[];
  affiliateCommissionRate?: number; // Override commission for affiliates promoting this specific event/class
  distance?: number; // Calculated proximity from active parent coordinates
  customQuestions?: {
    askChildAge?: boolean;
    askDietaryAllergies?: boolean;
    askEmergencyPhone?: boolean;
    customNotePrompt?: string;
  };
  // Group / Educational Tour Pricing, Brochure & Add-Ons
  minBatchSize?: number; // Minimum students/attendees per booking (e.g. 30)
  brochurePdfUrl?: string; // Direct URL to official event brochure PDF
  transportIncluded?: boolean;
  transportOptOutDiscount?: number; // Discount per student if transport not required (e.g. 400)
  includedGuideRatio?: string; // e.g. "1 Guide per 30 Students (Included)"
  bookingHelpPhone?: string; // Contact phone number for booking assistance
  groupPlatformFeePercent?: number; // Optional platform & payment gateway % charged at checkout for group batches (e.g. 2)
  groupPlatformFeeMinQty?: number; // Minimum quantity threshold to apply groupPlatformFeePercent (e.g. 30)
  eventAddOns?: EventAddOn[];
  tourHighlights?: string[];
  learningOutcomes?: string[];
  // Sports Court Bookings (placed under Activities) & Structured Class Categories
  activitySubType?: 'sports_court' | 'sports_camp' | 'swimming' | 'chess' | 'adventure' | 'workshop' | 'general';
  classCategory?: string;
  classSubCategory?: string;
  courtDetails?: SportsCourtDetails;
  hostId?: string;
  organizerEmail?: string;
}

export interface SportsCourtDetails {
  sportType:
    | 'Tennis'
    | 'Football / Turf'
    | 'Badminton'
    | 'Basketball'
    | 'Cricket / Box Cricket'
    | 'Pickleball'
    | 'Squash'
    | 'Table Tennis'
    | 'Swimming Lane'
    | 'Volleyball'
    | 'Skating Rink'
    | 'Multi-Sport Court';
  courtSubType: string;
  surfaceType: string;
  environment: 'Indoor' | 'Outdoor' | 'Covered Outdoor';
  lightingAvailable: boolean;
  courtsCount: number;
  maxPlayersPerCourt: number;
  slotDurationMinutes: 30 | 45 | 60 | 90 | 120;
  hourlyRate: number;
  peakHourlyRate?: number;
  peakHoursLabel?: string;
  equipmentRentalAvailable: boolean;
  equipmentRentalNote?: string;
  amenities: string[];
  rulesAndShoePolicy?: string;
  openDays?: string;
  operatingHours?: string;
  bookingTimeSlots?: string[];
  blockedSlots?: string[];
  blockedDateSlots?: Record<string, string[]>;
  allowCoachingAddon?: boolean;
  coachingAddonPrice?: number;
  instantConfirmation?: boolean;
  cancellationPolicy?: string;
}

export interface SpecialistProfile {
  id: string;
  name: string;
  title: string; // e.g., "Senior Child Nutritionist", "Lego Master & Creative Coach"
  category: 'Nutritionist' | 'Tutor' | 'Makeup Artist' | 'Pediatrician' | 'Therapist' | 'Coach' | 'Gynecologist' | 'Other' | string;
  rating: number;
  reviewsCount: number;
  experienceYears: number;
  bio: string;
  location: string;
  photoUrl: string;
  sessionFee: number; // consultation price (e.g. 499)
  availableSlots: string[]; // e.g. ["10:30 AM", "02:00 PM", "04:30 PM"]
  specialties: string[]; // ["Meal Design", "Allergy Friendly"]
  languages: string[]; // ["English", "Hindi"]
  commissionPercentage?: number; // bulk or individual commission percentage
  phone?: string;
  email?: string;
  qualifications?: string;
  hospitalAffiliation?: string;
  clinicAddress?: string;
  googleRatingText?: string;
  verifiedReviewText?: string;
  slug?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  claimed?: boolean;
  claimedByEmail?: string;
  claimedByPhone?: string;
  claimedAt?: string;
  claimStatus?: 'unclaimed' | 'pending' | 'approved' | 'rejected';
  claimRegistrationNumber?: string;
  claimIdDocUrl?: string;
  slaAccepted?: boolean;
  slaAcceptedAt?: string;
  slaType?: string;
  slaVersion?: string;
}

export interface SpecialistClaimRequest {
  id: string;
  specialistId: string;
  specialistName: string;
  specialistCategory: string;
  specialistHospital?: string;
  specialistLocation: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  registrationNumber: string;
  idCardDocName: string;
  idCardDocUrl: string;
  idCardDocSize?: number;
  declarationAccepted: boolean;
  slaAccepted?: boolean;
  slaAcceptedAt?: string;
  slaType?: string;
  slaVersion?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface Booking {
  id: string;
  itemId: string; // Event ID or Specialist ID
  itemTitle: string;
  type: 'EventTicket' | 'SpecialistAppointment';
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  amountPaid: number;
  commissionPercentage: number;
  commissionEarned: number;
  hostEarned: number;
  dateStr: string;
  timeSelected: string;
  paymentId?: string;
  paymentGateway?: 'OnlineGateway' | 'VernuntWallet' | 'Free' | 'COD' | 'Hybrid';
  paymentStatus?: 'NOT_REQUIRED' | 'PAID' | 'PENDING' | 'FAILED';
  status: 'Paid' | 'Refunded';
  // Vernunt Affiliate Tracking & Attribution
  affiliateId?: string;
  affiliateName?: string;
  affiliateCode?: string;
  affiliateCommissionEarned?: number;
  affiliateCommissionRate?: number;
  // Vernunt Events E-Ticket & Pass Details
  ticketNumber?: string; // e.g. "VERN-EVT-9012-748"
  ticketTierName?: string;
  tierName?: string;
  tierId?: string;
  childName?: string;
  childAge?: number;
  specialRequirements?: string;
  emergencyPhone?: string;
  eventVenue?: string;
  qrPayload?: string;
  checkedIn?: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
  quantity?: number;
  selectedMenuItems?: EventSelectedMenuItem[]; // Menu pre-orders with quantities
  menuSubtotal?: number; // Total spent on event menu items
  selectedAddOns?: SelectedEventAddOn[]; // Selected event add-ons (food, extra guides, admin custom add-ons)
  addOnsSubtotal?: number; // Net total of selected event add-ons
  transportOptedOut?: boolean; // Whether buyer opted out of included transport
  transportDiscountAmount?: number; // Total discount applied for opting out of transport
  accompanyingParentCount?: number; // Number of accompanying parents / extra persons added
  accompanyingParentFeeTotal?: number; // Extra charge for accompanying parents / extra persons
  walletAmountUsed?: number; // Amount debited from wallet
  onlineAmountPaid?: number; // Remainder paid online through payment gateway
  paymentMethodUsed?: 'OnlineGateway' | 'VernuntWallet' | 'Hybrid' | 'Free';
  createdAt?: string;
}

export interface MarketItem {
  id: string;
  title: string;
  price: number;
  description: string;
  sellerName: string;
  category: 'Toys & Lego' | 'Books & Comics' | 'Clothing & Gear' | 'Learning Kits' | 'Baby & Kids Food';
  imageUrl: string;
  contactEmail: string;
}

export type CareProviderType = 'Neighbour Parent' | 'Home Care Center' | 'Babysitter & Nanny' | 'Certified Playhome' | 'Home Daycare' | 'Montessori Daycare' | 'Pre-school & Daycare' | 'Infant Creche' | 'Experienced Sitter' | 'Independent Caregiver';

export interface DaycarePlayhomeProfile {
  id: string;
  userId?: string;
  title: string; // e.g. "Mrs. Sharma's Warm Playhome & Daycare" or "Bright Horizons Montessori Daycare"
  hostName: string; // Parent, Individual Caregiver or Director Name
  providerType: CareProviderType;
  providerEntityType?: 'Individual' | 'Company'; // Individual Home Provider vs Commercial Facility
  careServiceModes?: ('host_at_my_home' | 'visit_parents_home')[]; // Whether provider hosts at home, visits parent's home, or both
  hourlyRate: number; // In INR (e.g. 150, 300, 0 for free reciprocal exchange)
  hourlyRateNeighborHome?: number; // Rate at Provider's Home / Center premises (₹/hr)
  hourlyRateParentHome?: number; // Rate to visit Parent's premises / In-home care (₹/hr)
  visitingRadiusKm?: number; // Distance radius provider is willing to travel to visit parent's house (e.g. 5km)
  halfDayRate?: number; // In INR (e.g. 500)
  fullDayRate?: number; // In INR (e.g. 900)
  monthlyDaycareFee?: number; // In INR (e.g. 8500)
  bio: string;
  location: {
    lat: number;
    lng: number;
    address: string;
    distance?: number; // Proximity from active parent
  };
  rating: number;
  reviewsCount: number;
  experienceYears: number;
  maxCapacity: number;
  currentOccupancy: number;
  statutoryPartnerBadge?: string; // e.g. "Verified Vernunt Statutory Partner"
  partnerApplicationId?: string;
  isWithin500mTechPark?: boolean;
  nearestTechParks?: string;
  acceptedAgeGroups: string[]; // e.g. ["6m - 2 yrs", "2 - 5 yrs", "5 - 10 yrs"]
  availableDays: string[]; // e.g. ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
  availableTimeSlots: string[]; // e.g. ["09:00 AM - 01:00 PM", "02:00 PM - 06:00 PM", "06:00 PM - 09:00 PM", "Full Day (9 AM - 6 PM)"]
  amenities: string[]; // e.g. ["CCTV Monitored", "AC & Childproofed", "Organic Snacks/Milk", "Baby Cribs/Cots", "Montessori Toys", "First Aid Certified", "Pet Free", "Soft Play Area"]
  photos: string[];
  avatarUrl: string;
  phone?: string;
  email?: string;
  aadhaarVerified: boolean;
  digilockerVerified?: boolean;
  digilockerDocUri?: string;
  digilockerTxnId?: string;
  digilockerVerifiedAt?: string;
  policeVerified?: boolean;
  isAcceptingNow: boolean;
  instantBooking: boolean;
  parentKidNames?: string; // If neighbour parent, e.g. "Mom of Aarav (4y)"
  emergencyContact?: string;
  
  // Daycare Center & Pre-school specific verification and operational specifications
  licenseNumber?: string; // Govt Registration / Municipal / Trust License No
  licenseDocName?: string; // Document filename
  licenseDocUrl?: string; // Uploaded License document base64/URL
  policeDocName?: string;
  policeDocUrl?: string;
  establishedYear?: number; // e.g. 2018
  directorName?: string;
  staffToChildRatio?: string; // e.g. "1:4"
  cctvAccessAvailable?: boolean;
  indoorSqft?: number;
  outdoorPlayArea?: boolean;
  medicalTieUp?: string; // e.g. "Cloudnine Pediatric Hospital (500m)"
  mealOptions?: string[]; // e.g. ["Organic Purees", "Vegetarian Home-Cooked", "Snacks & Milk"]
  
  // B2B Service Level Agreement (SLA) Compliance
  slaAccepted?: boolean;
  slaAcceptedAt?: string;
  slaType?: string;
  slaVersion?: string;
  
  // Host Availability & Booking Calendar specifications
  calendarSchedule?: {
    operatingDays?: string[]; // e.g. ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    defaultDailySlots?: {
      id: string;
      label: string; // "Morning Care", "Afternoon Session", "Evening Sitter", "Full Day"
      startTime: string; // "09:00 AM"
      endTime: string; // "01:00 PM"
      maxCapacity?: number;
      serviceModes?: ('host_at_my_home' | 'visit_parents_home')[];
    }[];
    blockedDates?: string[]; // e.g. ["2026-10-24", "2026-10-25"] (vacations, personal leave)
    customDateAvailability?: {
      date: string; // "YYYY-MM-DD"
      isAvailable: boolean;
      slots?: string[];
      note?: string; // e.g. "Diwali Special Weekend Care", "Limited Evening Hours"
    }[];
  };
  
  reviews?: {
    id: string;
    parentName: string;
    rating: number;
    comment: string;
    date: string;
  }[];
}

export type CareBookingStatus = 'Pending' | 'Accepted' | 'Declined' | 'Dropped Off' | 'In Care' | 'Ready for Pickup' | 'Completed' | 'Cancelled';

export interface CareBookingRequest {
  id: string;
  parentId: string;
  parentName: string;
  parentPhone: string;
  parentPhotoUrl?: string;
  childName: string;
  childAge: number;
  childGender?: string;
  providerId: string;
  providerName: string;
  providerTitle: string;
  providerType: CareProviderType;
  providerHourlyRate: number;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  totalAmount: number;
  serviceMode?: 'host_at_my_home' | 'visit_parents_home'; // Whether care takes place at provider's home/center or parent's home
  serviceLocationAddress?: string;
  status: CareBookingStatus;
  dropOffPin: string; // 4-digit security PIN for drop-off handshake
  pickupPin: string; // 4-digit security PIN for pickup handshake
  specialInstructions?: string; // e.g. "Allergic to peanuts, nap at 2 PM, bottle feeding formula packed"
  emergencyContact: string;
  dropOffTime?: string;
  pickupTime?: string;
  createdAt: string;
  updatedAt?: string;
  senderRole: 'parent' | 'provider';
  careActivityLog?: {
    timestamp: string;
    activity: string; // "Snack Time", "Story Reading", "Nap Time", "Lego Play"
    note?: string;
  }[];
}

export interface EventTicketPurchase {
  id: string;
  eventId: string;
  eventTitle: string;
  eventType?: string;
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  ticketTierName?: string;
  ticketQuantity: number;
  ticketPrice: number;
  totalPaid: number;
  purchasedAt: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  buyerRole?: 'eventbuyers' | 'EventBuyer' | 'Parent' | string;
  status: 'confirmed' | 'cancelled' | 'attended';
  qrPassCode: string;
  bookingReference: string;
  // Extended event registration & pass history fields
  registrationStatus?: 'Upcoming' | 'Checking In' | 'Completed' | 'Attended' | 'Cancelled';
  checkInStatus?: 'Upcoming' | 'Checking In' | 'Completed';
  isPastEvent?: boolean;
  childName?: string;
  childAge?: number;
  downloadUrl?: string;
  seatNumber?: string;
  venueAddress?: string;
  organizerName?: string;
  organizerPhone?: string;
  notes?: string;
}

export interface KidStory {
  id: string;
  kidName: string;
  kidAge: number;
  kidCity: string;
  title: string; // Catchy headline like YourStory
  summary: string; // Short lead synopsis (max 280 chars)
  content: string; // Rich editorial text & paragraphs
  achievements: string[]; // List of accolades, awards, milestones
  instagramUrl?: string; // e.g. https://instagram.com/kid_handle
  photoUrl: string; // Child portrait/achievement photo (max 1 MB limit enforced)
  category: 'Young Innovators' | 'Arts & Culture' | 'Sports' | 'Academics' | 'Music & Dance' | 'Coding & Tech' | 'Social Impact' | 'Chess & Mind Sports' | 'Other' | string;
  parentName: string;
  parentEmail: string;
  parentPhone?: string;
  submittedAt: string;
  approvedAt?: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  rejectionReason?: string;
  slug: string; // e.g. "aarav-sharma-national-chess-prodigy-bangalore"
  viewsCount?: number;
  likesCount?: number;
  featured?: boolean;
  instagramFollowers?: number | string; // Extracted follower count e.g. "14.8K" or 14800
  kidRadarId?: string; // Reference to connect in Search Radar
  chapterNumber?: number; // Story chapter for the same child
  googleWebStoryUrl?: string; // Canonical Google AMP Web Story URL (e.g. "https://app.vernunt.com/web-stories/aarav-sharma-speedcubing-champion-bangalore")
  googleIndexedAt?: string; // Timestamp when story was dispatched to Googlebot & IndexNow
  googleIndexingStatus?: 'indexed' | 'queued' | 'verified';
}

// Vernunt Groups (Peanut style mom & parent communities)
export type GroupPrivacyTier = 'Public' | 'Private' | 'Invite-Only';
export type GroupGenderRestriction = 'Female Only' | 'Male Only' | 'Both';

export interface GroupEditor {
  id?: string;
  emailOrPhone: string;
  addedAt: string;
  addedBy: string;
}

export interface GroupPinnedAnnouncement {
  id: string;
  title: string;
  content: string;
  authorName: string;
  createdAt: string;
}

export interface GroupJoinRequest {
  userId: string;
  userName: string;
  userPhone?: string;
  userPhoto?: string;
  requestedAt: string;
  note?: string;
}

export interface VernuntGroup {
  id: string;
  name: string;
  description: string;
  coverUrl?: string;
  avatarEmoji: string;
  privacyTier: GroupPrivacyTier;
  genderRestriction: GroupGenderRestriction;
  creatorId: string;
  creatorName: string;
  creatorRole: string;
  creatorGender?: 'Mother' | 'Father' | 'Other';
  createdAt: string;
  rules: string[];
  pinnedAnnouncements: GroupPinnedAnnouncement[];
  editors: GroupEditor[];
  memberIds: string[];
  membersCount: number;
  pendingJoinRequests: GroupJoinRequest[];
  category: string;
  tags?: string[];
  inviteSlug: string;
}

export interface VernuntGroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  senderGender?: string;
  isAnonymous?: boolean;
  content: string;
  attachments?: string[];
  likesCount: number;
  likedBy?: string[];
  repliesCount?: number;
  createdAt: string;
}

// In-App Micro-Blogging: Vernunt Pages & Feed
export interface VernuntPagePost {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorGender?: 'Mother' | 'Father' | 'Other';
  isAnonymous: boolean;
  anonymousAlias?: string; // e.g. "Anonymous Mom of 2"
  title: string;
  content: string;
  topic: string; // e.g. "Birth Stories", "Postpartum & Mental Health", "Parenting Hacks", "TTC & Fertility", "PCOS & Women's Health", "Menopause", "Toddler Tantrums", "Marriage Struggles"
  photos?: string[];
  tags?: string[];
  likesCount: number;
  likedBy?: string[];
  commentsCount: number;
  createdAt: string;
  comments?: {
    id: string;
    authorName: string;
    authorPhoto?: string;
    isAnonymous?: boolean;
    content: string;
    createdAt: string;
  }[];
}

// Vernunt Pods (Live Audio Broadcasting)
export interface VernuntAudioPod {
  id: string;
  title: string;
  description: string;
  hostId: string;
  hostName: string;
  hostPhoto?: string;
  category: string;
  isLive: boolean;
  listenersCount: number;
  speakers: {
    id: string;
    name: string;
    avatarUrl?: string;
    isSpeaking?: boolean;
    isMuted?: boolean;
  }[];
  raisedHands?: {
    id: string;
    name: string;
    avatarUrl?: string;
  }[];
  scheduledFor?: string;
}

// Writer & Mother Pitch Submission Portal
export interface WriterPitchSubmission {
  id: string;
  authorName: string;
  email: string;
  phone: string;
  coreTheme: string;
  title: string;
  pitchSynopsis: string;
  fullArticleDraft?: string;
  authorBio: string;
  status: 'Submitted' | 'Under Review' | 'Accepted' | 'Published';
  submittedAt: string;
}

// Parents Created Meetups (Community Hosting)
export interface CommunityHostMeetup {
  id: string;
  title: string;
  description: string;
  category: string;
  subcategory: string;
  deliveryMode: 'physical' | 'virtual';
  googleMeetLink?: string;
  venueAddress: string;
  date: string;
  time: string;
  hostId: string;
  hostName: string;
  hostPhoto?: string;
  hostGender?: 'Mother' | 'Father' | 'Other';
  maxCapacity: number;
  feeType: 'free' | 'contribution';
  contributionFee?: number;
  rsvpGoing: string[];
  rsvpMaybe: string[];
  rsvpWaitlist: string[];
  accessRestriction: 'open' | 'restricted_community' | 'restricted_school';
  restrictedAudienceName?: string;
  accessPasscode?: string;
  comments?: {
    id: string;
    userName: string;
    userPhoto?: string;
    content: string;
    createdAt: string;
  }[];
  createdAt: string;
}

// Baby Vaccine Tracker
export interface BabyVaccine {
  id: string;
  name: string;
  recommendedAge: string;
  dueAgeWeeks: number;
  protectsAgainst: string;
  mandatory: boolean;
  status: 'received' | 'upcoming' | 'pending';
  receivedDate?: string;
  clinicAdministered?: string;
  reminderEnabled?: boolean;
  reminderDate?: string;
  notes?: string;
}

// Baby Growth & Milestone
export type MilestoneCategory = 'Motor' | 'Cognitive' | 'Speech' | 'Social' | 'Self-Care' | 'Teething';

export type MilestoneStatus = 'achieved' | 'emerging' | 'upcoming';

export interface BabyMilestone {
  id: string;
  category: MilestoneCategory;
  title: string;
  description?: string;
  expectedAgeMonths: number;
  achieved: boolean;
  status?: MilestoneStatus;
  achievedDate?: string;
  notes?: string;
  redFlags?: string;
  parentTips?: string;
}

// Social Share & Multi-Channel Attribution Record
export type SocialSharePlatform = 
  | 'whatsapp_direct' 
  | 'whatsapp_general' 
  | 'facebook' 
  | 'twitter' 
  | 'telegram' 
  | 'linkedin' 
  | 'email' 
  | 'native_share' 
  | 'link_copy'
  | 'qr_flyer';

export interface SocialShareRecord {
  id: string; // Unique share identifier / token (e.g. "sh_1741234567")
  eventId: string;
  eventTitle: string;
  eventCategory?: string;
  eventDate?: string;
  eventLocation?: string;
  
  // SENDER (From which account or which mobile number)
  senderUserId?: string;
  senderName: string;
  senderPhone?: string;
  senderEmail?: string;
  senderRole?: string;
  
  // RECIPIENT (To which mobile number or contact)
  recipientPhone?: string;
  recipientName?: string;
  
  // CHANNEL & TOKEN
  platform: SocialSharePlatform;
  shareToken: string;
  shareUrl: string;
  referralCode?: string;
  
  // ENGAGEMENT METRICS
  clicksCount: number;
  conversionsCount: number;
  attributedBookings?: string[];
  
  // TELEMETRY & AUDIT
  createdAt: string;
  timestamp: number;
  ipAddress?: string;
  userAgent?: string;
}

// -------------------------------------------------------------
// BANGALORE PARKS & PLAYTIME CONNECT DATA SCHEMAS
// -------------------------------------------------------------

export type BangaloreParkZone = 'Central' | 'South' | 'North' | 'East' | 'West' | 'Outer / Greater';

export type ParkSpaceCategory = 'all' | 'parks_playgrounds' | 'community_centers' | 'indoor_paid';

export interface ParkEquipmentItem {
  id: string;
  name: string;
  category: 'swings' | 'slides' | 'sandbox' | 'climbing' | 'sensory' | 'spinners' | 'sports';
  ageRange?: string; // e.g. '1-3 yrs (Toddlers)', '3-8 yrs', 'All Ages'
  description?: string;
  safetySurface?: string; // e.g. 'Rubberized EPDM', 'Clean River Sand', 'Soft Grass'
  status?: 'Operational' | 'Maintenance' | 'New';
  count?: number;
  icon?: string;
}

export interface ParkAccessibilityFeature {
  id: string;
  title: string;
  description: string;
  available: boolean;
  category: 'mobility' | 'adaptive_play' | 'sensory' | 'restrooms' | 'convenience';
  badge?: string;
  icon?: string;
}

export interface ParkGalleryPhoto {
  url: string;
  caption: string;
  tag?: 'Play Area' | 'Swings & Slides' | 'Sandbox' | 'Walking Track' | 'Shade & Lawns' | 'Accessibility';
  photographer?: string;
}

export interface BangalorePark {
  id: string;
  name: string;
  kannadaName?: string;
  locality: string;
  zone: BangaloreParkZone;
  address: string;
  pincode: string;
  lat: number;
  lng: number;
  category?: 'parks_playgrounds' | 'community_centers' | 'indoor_paid';
  playTip?: string;
  googlePlaceId?: string;
  areaAcres?: number;
  timings: string;
  entryFee: string;
  facilities: string[];
  highlights: string[];
  imageUrl: string;
  galleryImages?: (string | ParkGalleryPhoto)[];
  equipment?: ParkEquipmentItem[];
  accessibilityFeatures?: ParkAccessibilityFeature[];
  accessibilityRating?: 'High' | 'Moderate' | 'Basic';
  accessibilitySummary?: string;
  googleMapsUrl: string;
  placeRating?: number;
  reviewsCount?: number;
  bbmpWard?: string;
  isPopular?: boolean;
  distanceKm?: number;
  activeVisitsCount?: number;
  isCustomAdded?: boolean;
  isApproved?: boolean;
  approvalStatus?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  verified?: boolean;
  accessible?: boolean;
  hasCafeteria?: boolean;
  live_visitor_count?: number;
  boundaryRadiusMeters?: number;
  submittedByUserId?: string;
  submittedByUserName?: string;
  submittedAt?: string;
}

export interface ParkCheckinRecord {
  id: string;
  parkId: string;
  parkName: string;
  userId: string;
  parentName: string;
  childName?: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  boundaryMeters: number;
  timestamp: string;
}

export interface ParkVisitRsvp {
  userId: string;
  parentName: string;
  parentPhotoUrl?: string;
  childName: string;
  childAge: number;
  childInterests?: string[];
  message?: string;
  joinedAt: string;
}

export interface ParkVisitBroadcast {
  id: string;
  parkId: string;
  parkName: string;
  parkLocality: string;
  parkAddress: string;
  parkLat: number;
  parkLng: number;
  parentUserId: string;
  parentName: string;
  parentPhotoUrl?: string;
  childName: string;
  childAge: number;
  childInterests: string[];
  visitDate: string; // YYYY-MM-DD
  timeSlot: string; // e.g. "04:30 PM - 06:00 PM"
  timeCategory: 'morning' | 'midday' | 'evening' | 'sunset';
  plannedActivity: string;
  notes?: string;
  isOpenInvitation: boolean;
  audience?: 'connected_only';
  visibleToParentIds?: string[];
  rsvps: ParkVisitRsvp[];
  createdAt: string;
  updatedAt: string;
}
