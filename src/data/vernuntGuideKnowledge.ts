export type GuideActionId =
  | 'open_home'
  | 'open_parent_auth'
  | 'open_aadhaar'
  | 'open_profile'
  | 'open_radar'
  | 'open_parks'
  | 'open_planner'
  | 'open_events'
  | 'open_store'
  | 'open_swap_rent'
  | 'open_daycare'
  | 'open_chat'
  | 'open_knowledge'
  | 'open_vendor_portal'
  | 'open_host_portal'
  | 'open_care_portal'
  | 'open_partner_onboarding'
  | 'open_billing'
  | 'open_referrals'
  | 'open_help_center'
  | 'open_contact_us'
  | 'open_legal'
  | 'open_privacy_center';

export interface GuideAction {
  id: GuideActionId;
  label: string;
  primary?: boolean;
}

export interface GuideReply {
  topicId: string;
  title: string;
  body: string;
  steps?: string[];
  actions?: GuideAction[];
  followUps?: string[];
}

export interface GuideUserContext {
  isSignedIn: boolean;
  parentName?: string;
  childName?: string;
  isKycVerified: boolean;
  kycStatus?: string;
  localityName: string;
  playmatesCount: number;
  eventsCount: number;
}

export interface QuickTopic {
  id: string;
  label: string;
  query: string;
}

export const QUICK_GUIDE_TOPICS: QuickTopic[] = [
  { id: 'onboarding', label: 'Onboarding steps', query: 'How do I get started and complete onboarding?' },
  { id: 'kyc', label: 'Aadhaar KYC', query: 'How do I complete Aadhaar verification?' },
  { id: 'playmates', label: 'Find playmates', query: 'How do I find nearby playmates and parks?' },
  { id: 'events', label: 'Events & QR pass', query: 'How do I book kids events and get my QR pass?' },
  { id: 'store', label: 'Vernunt Store', query: 'How does the Vernunt Store work?' },
  { id: 'swap_rent', label: 'Swap / Rent Products', query: 'How do I swap or rent kids products?' },
  { id: 'partner', label: 'Vendor / Partner', query: 'How do I onboard as a vendor, host, or daycare partner?' },
];

interface KnowledgeTopic {
  id: string;
  title: string;
  phrases: string[];
  keywords: string[];
  buildReply: (ctx: GuideUserContext) => GuideReply;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'to', 'of', 'in', 'on',
  'for', 'at', 'by', 'with', 'about', 'into', 'from', 'as', 'it', 'its', 'my',
  'me', 'i', 'we', 'our', 'you', 'your', 'can', 'could', 'would', 'should',
  'do', 'does', 'did', 'will', 'please', 'tell', 'show', 'want', 'need', 'this',
  'that', 'there', 'here', 'just', 'get', 'have', 'has', 'had', 'and', 'or', 'if',
]);

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(' ')
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

const KNOWLEDGE_TOPICS: KnowledgeTopic[] = [
  {
    id: 'greeting',
    title: 'Welcome to Vernunt',
    phrases: ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening', 'namaste', 'namaskara'],
    keywords: ['hi', 'hello', 'hey', 'namaste', 'start', 'welcome'],
    buildReply: (ctx) => ({
      topicId: 'greeting',
      title: ctx.parentName ? `Hello, ${ctx.parentName}` : 'Welcome to Vernunt Guide',
      body: ctx.isSignedIn
        ? `You are signed in and browsing ${ctx.localityName}. Ask me anything about completing verification, finding playmates, booking events, shopping in the Store, or onboarding as a partner.`
        : `I can walk you through signing up, Aadhaar verification, discovering nearby playmates and parks in ${ctx.localityName}, booking events, shopping in the Store, or joining as a partner.`,
      actions: ctx.isSignedIn
        ? [
            ctx.isKycVerified
              ? { id: 'open_radar', label: 'Explore Playmates', primary: true }
              : { id: 'open_aadhaar', label: 'Complete Aadhaar KYC', primary: true },
            { id: 'open_events', label: 'Browse Events' },
          ]
        : [
            { id: 'open_parent_auth', label: 'Sign Up / Sign In', primary: true },
            { id: 'open_help_center', label: 'Open Help Center' },
          ],
      followUps: [
        'How do I complete onboarding?',
        'How does Aadhaar verification work?',
        'Is this guide chat free?',
      ],
    }),
  },
  {
    id: 'onboarding',
    title: 'Getting Started & Onboarding',
    phrases: [
      'how to sign up',
      'how do i sign up',
      'create account',
      'getting started',
      'onboarding steps',
      'new user',
      'how to register',
      'how to use vernunt',
      'how to login',
      'parent photo',
    ],
    keywords: [
      'onboard', 'onboarding', 'signup', 'register', 'registration', 'account',
      'login', 'signin', 'started', 'begin', 'setup', 'profile', 'photo', 'guide', 'walkthrough',
    ],
    buildReply: (ctx) => ({
      topicId: 'onboarding',
      title: 'Parent Onboarding Checklist',
      body: ctx.isSignedIn
        ? `Your parent account is active${ctx.isKycVerified ? ' and Aadhaar-verified' : ''}. Here is the full onboarding flow so you can check anything remaining:`
        : 'Setting up your Vernunt account takes about 2 minutes and keeps every family in the neighborhood verified:',
      steps: [
        'Open Sign Up / Sign In and choose your role (Parent, Store Vendor, Event Host, or Daycare Center).',
        'For Parent accounts, add your name, child age, interests, locality, and upload a clear parent profile photo (mandatory for safety).',
        'Verify your email or phone via OTP to activate your profile.',
        'Complete Aadhaar / DigiLocker KYC so you can connect with nearby families and unlock full trust badges.',
      ],
      actions: ctx.isSignedIn
        ? [
            { id: 'open_profile', label: 'Review My Profile', primary: true },
            ...(!ctx.isKycVerified ? [{ id: 'open_aadhaar' as GuideActionId, label: 'Start Aadhaar KYC' }] : []),
          ]
        : [
            { id: 'open_parent_auth', label: 'Start Parent Sign Up', primary: true },
            { id: 'open_partner_onboarding', label: 'Partner Onboarding' },
          ],
      followUps: [
        'Why is Aadhaar verification required?',
        'How do I change my locality?',
        'How do I find nearby playmates?',
      ],
    }),
  },
  {
    id: 'kyc',
    title: 'Aadhaar & KYC Verification',
    phrases: [
      'aadhaar verification',
      'aadhar verification',
      'complete kyc',
      'upload aadhaar',
      'digilocker',
      'file too big',
      '3 mb',
      '3mb',
      'verification pending',
      'why aadhaar',
    ],
    keywords: [
      'aadhaar', 'aadhar', 'kyc', 'verify', 'verification', 'digilocker',
      'document', 'upload', 'pdf', 'pending', 'approved', 'rejected', 'trust', 'badge',
    ],
    buildReply: (ctx) => ({
      topicId: 'kyc',
      title: 'Aadhaar & Identity Verification',
      body: ctx.isKycVerified
        ? 'Your Aadhaar verification is already complete. Verified families display a trusted badge when connecting with neighbors.'
        : 'Every parent, daycare staff member, and event organizer on Vernunt undergoes identity verification to keep children safe.',
      steps: [
        'Open the Aadhaar Verification modal from your profile or the button below.',
        'Upload your masked Aadhaar image (JPG, PNG, WebP) or e-Aadhaar PDF. Files must be strictly under 3 MB.',
        'If your PDF or photo is over 3 MB, compress it or take a clear cropped photo before uploading.',
        'Once submitted, your status shows as Pending until reviewed, and you receive an email update when approved.',
      ],
      actions: [
        { id: 'open_aadhaar', label: 'Open Aadhaar Verification', primary: true },
        { id: 'open_profile', label: 'Check Profile Status' },
      ],
      followUps: [
        'How is my child privacy protected?',
        'How do I find nearby playmates?',
        'Contact support about verification',
      ],
    }),
  },
  {
    id: 'playmates',
    title: 'Nearby Playmates, Parks & Planner',
    phrases: [
      'find playmates',
      'nearby playmates',
      'playtime partner',
      'playdate planner',
      'nearby parks',
      'kids parks',
      'connect with parents',
      'send connection',
    ],
    keywords: [
      'playmate', 'playmates', 'playdate', 'playdates', 'radar', 'friends',
      'neighbor', 'neighbour', 'neighborhood', 'locality', 'park', 'parks',
      'playground', 'planner', 'connect', 'connection', 'distance',
    ],
    buildReply: (ctx) => ({
      topicId: 'playmates',
      title: `Playmates & Parks in ${ctx.localityName}`,
      body: `Vernunt currently shows ${ctx.playmatesCount} family profiles in your discovery feed. Playmate Radar matches children by age group, interests, and nearby locality without exposing exact home addresses.`,
      steps: [
        'Open Playmates Radar and set your locality from the header location selector.',
        'Filter profiles by child age, shared interests, or distance.',
        'Tap Connect to send a parent-to-parent request. Once accepted, you can message safely in Parent Chat.',
        'Switch to the Parks & Play or Playdate Planner sub-tabs to pick public parks and schedule group playdates.',
      ],
      actions: [
        { id: 'open_radar', label: 'Open Playmates Radar', primary: true },
        { id: 'open_parks', label: 'Explore Parks & Play' },
      ],
      followUps: [
        'How do I open Parent Chat?',
        'How does location privacy work?',
        'How do I book kids events?',
      ],
    }),
  },
  {
    id: 'events',
    title: 'Kids Events, Workshops & QR Passes',
    phrases: [
      'book event',
      'kids events',
      'qr pass',
      'event ticket',
      'workshop',
      'cancel ticket',
      'check in',
      'host event',
    ],
    keywords: [
      'event', 'events', 'workshop', 'workshops', 'ticket', 'tickets',
      'qr', 'pass', 'booking', 'attend', 'camp', 'classes', 'activity', 'activities',
    ],
    buildReply: (ctx) => ({
      topicId: 'events',
      title: 'Events, Workshops & Dynamic QR Passes',
      body: `There are ${ctx.eventsCount} active events listed right now. You can discover weekend camps, robotics/art workshops, and family meetups tailored to your child's age.`,
      steps: [
        'Open the Events tab and filter by category, locality, or age range.',
        'Select an event, choose your ticket quantity and any optional add-ons, and complete checkout via UPI / Razorpay.',
        'Your Dynamic QR Pass is generated immediately after booking and saved for offline check-in at the venue.',
        'Organizers scan your QR pass at entry for fast, verified check-in.',
      ],
      actions: [
        { id: 'open_events', label: 'Browse Events', primary: true },
        { id: 'open_host_portal', label: 'Host an Event' },
      ],
      followUps: [
        'How do payments and UPI checkout work?',
        'How do I onboard as an Event Host?',
        'Where can I see my billing history?',
      ],
    }),
  },
  {
    id: 'store',
    title: 'Vernunt Store, Delivery & Coupons',
    phrases: [
      'vernunt store',
      'buy toys',
      'baby food',
      'montessori toys',
      'track order',
      'pincode delivery',
      'promo code',
      'scratch card',
    ],
    keywords: [
      'store', 'shop', 'shopping', 'product', 'products', 'toy', 'toys',
      'food', 'organic', 'montessori', 'cart', 'order', 'orders', 'delivery',
      'shipping', 'shiprocket', 'pincode', 'coupon', 'coupons', 'discount',
    ],
    buildReply: () => ({
      topicId: 'store',
      title: 'Shopping in the Vernunt Store',
      body: 'Vernunt Store curates non-toxic Montessori toys, organic kids snacks, and family essentials from verified Indian vendors.',
      steps: [
        'Open the Store tab and browse by age group or category, or use the search bar.',
        'Enter your 6-digit pincode on a product to check delivery availability and estimated dispatch time.',
        'Add items to your cart, apply any available coupon or scratch-card reward, and check out securely with UPI, Google Pay, or cards.',
        'Track shipments and order updates directly from your orders/billing view.',
      ],
      actions: [
        { id: 'open_store', label: 'Open Vernunt Store', primary: true },
        { id: 'open_vendor_portal', label: 'Sell on Vernunt Store' },
      ],
      followUps: [
        'How do I swap or rent kids products?',
        'How do I become a Store Vendor?',
        'How do coupons and referrals work?',
      ],
    }),
  },
  {
    id: 'swap_rent',
    title: 'Swap or Rent Kids Products',
    phrases: [
      'swap toys',
      'rent toys',
      'swap books',
      'rent books',
      'swap kids products',
      'rent kids products',
      'swap or rent',
      'exchange kids products',
      'negotiate rent',
      'list my product',
    ],
    keywords: [
      'swap', 'swapping', 'rent', 'renting', 'rental', 'exchange', 'kids', 'products', 'book', 'books', 'negotiate',
    ],
    buildReply: () => ({
      topicId: 'swap_rent',
      title: 'Swap or Rent Kids Products (Vernunt Verified)',
      body: 'Vernunt lets families swap or rent Vernunt-verified kids products without KYC—just verify with Mobile or Email OTP. Compare multiple quotes on one product page and Vernunt will verify, sanitize, and deliver it.',
      steps: [
        'Upload photos (1 main + up to 3 additional, max 2 MB each), brand name, condition, and details of your kids product (MRP in multiples of ₹500) and choose Swap Only, Rent Only, or Both.',
        'Vernunt reviews your submission (and contacts you if extra details are needed) before verifying it live on the portal.',
        'Open any product to compare all user quotes sorted lowest first, inspect each seller’s photos, and choose Rent Now, Make Offer, or Swap Item.',
        'Once confirmed, Vernunt will verify, sanitize, and deliver it straight to your doorstep.',
      ],
      actions: [
        { id: 'open_swap_rent', label: 'Open Swap / Rent Portal', primary: true },
        { id: 'open_store', label: 'Open Vernunt Store' },
      ],
      followUps: [
        'How is my privacy protected on Vernunt?',
        'How does the Vernunt Store work?',
        'How do I contact support?',
      ],
    }),
  },
  {
    id: 'partner',
    title: 'Vendor, Event Host & Partner Onboarding',
    phrases: [
      'become a vendor',
      'sell products',
      'partner onboarding',
      'event organizer',
      'host portal',
      'vendor portal',
      'register business',
      'daycare portal',
      'b2b partner',
    ],
    keywords: [
      'vendor', 'vendors', 'seller', 'sell', 'host', 'hosts', 'organizer',
      'partner', 'partners', 'business', 'portal', 'b2b', 'corporate', 'commission',
    ],
    buildReply: () => ({
      topicId: 'partner',
      title: 'Partner, Vendor, Host & Daycare Onboarding',
      body: 'Vernunt offers dedicated portals for Store Vendors, Event Organizers, Daycare Centers, and B2B/Corporate partners.',
      steps: [
        'Choose your partner portal below (Store Vendor, Event Host, Daycare Center, or Partner Onboarding).',
        'Verify your mobile number via SMS OTP or email and fill in your business details, locality, and license/GST info if applicable.',
        'Upload your identity/business documents for Vernunt verification.',
        'Once approved, you can list products, publish ticketed events with QR passes, or accept daycare bookings.',
      ],
      actions: [
        { id: 'open_vendor_portal', label: 'Vendor Portal', primary: true },
        { id: 'open_host_portal', label: 'Event Host Portal' },
      ],
      followUps: [
        'How do I register a Daycare Center?',
        'Open B2B Partner Onboarding',
        'Contact support for partner help',
      ],
    }),
  },
  {
    id: 'partner_b2b',
    title: 'B2B & Corporate Partner Registration',
    phrases: ['b2b partner', 'corporate partner', 'open b2b partner onboarding', 'register a daycare center'],
    keywords: ['b2b', 'corporate', 'school', 'academy', 'sla', 'agreement'],
    buildReply: () => ({
      topicId: 'partner_b2b',
      title: 'B2B Partner & Daycare Center Portals',
      body: 'Schools, activity academies, daycare operators, and corporate family-benefit partners can apply through the dedicated onboarding desk.',
      actions: [
        { id: 'open_partner_onboarding', label: 'Open Partner Onboarding', primary: true },
        { id: 'open_care_portal', label: 'Open Daycare Portal' },
      ],
      followUps: [
        'How do I onboard as a Store Vendor?',
        'How does Aadhaar KYC work?',
      ],
    }),
  },
  {
    id: 'chat_stories_knowledge',
    title: 'Parent Chat & Knowledge Hub',
    phrases: [
      'parent chat',
      'message parent',
      'knowledge hub',
    ],
    keywords: [
      'chat', 'message', 'messaging', 'inbox',
      'knowledge', 'articles', 'blog',
    ],
    buildReply: (ctx) => ({
      topicId: 'chat_stories_knowledge',
      title: 'Parent Chat & Parenting Knowledge Hub',
      body: 'Beyond playmates and events, Vernunt includes direct Parent Chat for accepted connections and a Knowledge Hub of vetted parenting guides.',
      steps: [
        'Parent Chat: Message accepted neighborhood connections to coordinate playdates.',
        'Knowledge Hub: Read vetted early childhood guides and parenting tips.',
      ],
      actions: [
        ctx.isSignedIn
          ? { id: 'open_chat', label: 'Open Parent Chat', primary: true }
          : { id: 'open_parent_auth', label: 'Sign In to Chat', primary: true },
        { id: 'open_knowledge', label: 'Open Knowledge Hub' },
      ],
      followUps: [
        'How do I swap or rent kids products?',
        'How do I find nearby playmates?',
        'How is child privacy protected?',
      ],
    }),
  },
  {
    id: 'billing_pricing',
    title: 'Pricing, Payments, Wallet & Referrals',
    phrases: [
      'any charges',
      'is it free',
      'how much does it cost',
      'no charges',
      'payment failed',
      'upi payment',
      'razorpay',
      'vernunt wallet',
      'referral',
      'refund',
    ],
    keywords: [
      'charge', 'charges', 'cost', 'costs', 'free', 'fee', 'fees', 'price', 'pricing',
      'pay', 'payment', 'payments', 'upi', 'razorpay', 'wallet', 'billing', 'invoice',
      'refund', 'referral', 'referrals', 'reward', 'rewards',
    ],
    buildReply: () => ({
      topicId: 'billing_pricing',
      title: 'Zero-Cost App Guide, Google Wallet & Payments',
      body: 'Using this App Guide chat, creating a Parent account, browsing neighborhood profiles, and saving passes to Google Wallet are 100% free. Vernunt exclusively supports Google Wallet for digital event tickets and your Verified Family Pass.',
      steps: [
        'Save any confirmed Event Ticket or your Verified Family Pass straight to Google Wallet from your ticket view or Profile → Google Wallet.',
        'Paid store orders, event tickets, and daycare bookings use bank-verified Razorpay checkout with Google Pay / UPI, Cards, and NetBanking.',
        'View receipts and order history anytime in Billing, or invite parents from Referrals to earn discounts.',
      ],
      actions: [
        { id: 'open_billing', label: 'Open Billing & History', primary: true },
        { id: 'open_referrals', label: 'Open Referrals' },
      ],
      followUps: [
        'How do I book kids events?',
        'How does the Vernunt Store work?',
        'Contact support about a payment',
      ],
    }),
  },
  {
    id: 'privacy_safety',
    title: 'DPDP Act 2023 Rights, Privacy & Child Safety',
    phrases: [
      'child safety',
      'location privacy',
      'dpdp',
      'dpdp act',
      'pocso',
      'data privacy',
      'delete account',
      'erase data',
      'withdraw consent',
      'download my data',
      'export data',
      'add nominee',
      'right to nominate',
      'grievance officer',
      'data protection',
      'report user',
      'emergency sos',
      'is vernunt safe',
    ],
    keywords: [
      'safety', 'safe', 'privacy', 'private', 'dpdp', 'pocso', 'sos', 'emergency',
      'report', 'block', 'address', 'legal', 'policy', 'terms', 'cookie', 'delete',
      'erasure', 'erase', 'consent', 'withdraw', 'nominee', 'nominate', 'grievance',
      'dpo', 'dpbi', 'export', 'download', 'correct', 'correction',
    ],
    buildReply: () => ({
      topicId: 'privacy_safety',
      title: 'DPDP Act 2023 Privacy & Data Rights Center',
      body: 'Vernunt is compliant with India’s Digital Personal Data Protection (DPDP) Act, 2023 (Sections 5–15). You can manage all privacy rights directly in our DPDP Privacy & Data Rights Center:',
      steps: [
        'Section 5 & 6: Read the itemized Privacy Notice in English + 7 Indian languages and toggle or withdraw optional consents in one click.',
        'Section 9 (Child Safety): Child profiles stay private by default, locations are fuzzed (1.5–2 km), raw Aadhaar numbers are masked, and zero targeted ads or tracking apply to minors.',
        'Section 11 & 12: Download your full personal data & processor disclosure JSON, correct profile details, or permanently erase a child profile or your full account.',
        'Section 13 & 14: Register a family Nominee (Right to Nominate) or file a statutory Grievance with our Data Protection Officer (grievance@vernunt.com) with DPBI escalation notice.',
      ],
      actions: [
        { id: 'open_privacy_center', label: 'Open DPDP Privacy Center', primary: true },
        { id: 'open_legal', label: 'Read Full Privacy Policy' },
      ],
      followUps: [
        'How does Aadhaar verification work?',
        'How do I delete my account or child profile?',
        'How do I contact support?',
      ],
    }),
  },
  {
    id: 'support',
    title: 'Help Center & Contact Support',
    phrases: [
      'contact support',
      'customer care',
      'talk to human',
      'help center',
      'sop desk',
      'raise ticket',
      'email support',
      'need help',
    ],
    keywords: [
      'support', 'contact', 'help', 'issue', 'problem', 'bug', 'error',
      'email', 'phone', 'helpline', 'sop', 'desk', 'complaint', 'stuck',
    ],
    buildReply: () => ({
      topicId: 'support',
      title: 'Help Center & Direct Support',
      body: 'If you are stuck during onboarding, facing a KYC/payment issue, or want to reach our team directly, you can open our full Help Center & SOP Desk or send a message through Contact Us.',
      actions: [
        { id: 'open_contact_us', label: 'Contact Vernunt Support', primary: true },
        { id: 'open_help_center', label: 'Open Help Center' },
      ],
      followUps: [
        'How do I complete onboarding?',
        'How do I upload Aadhaar KYC?',
        'How do payments work?',
      ],
    }),
  },
];

export function resolveVernuntGuideQuery(
  rawQuery: string,
  ctx: GuideUserContext
): GuideReply {
  const normalized = normalizeText(rawQuery);
  const tokens = tokenize(rawQuery);

  if (!normalized) {
    return KNOWLEDGE_TOPICS[0].buildReply(ctx);
  }

  let bestTopic: KnowledgeTopic | null = null;
  let bestScore = 0;

  for (const topic of KNOWLEDGE_TOPICS) {
    let score = 0;

    // Exact phrase match gets highest confidence
    for (const phrase of topic.phrases) {
      if (normalized.includes(phrase)) {
        score += 12 + phrase.split(' ').length * 2;
      }
    }

    // Token / prefix matching against topic keywords
    for (const token of tokens) {
      for (const kw of topic.keywords) {
        if (token === kw) {
          score += 6;
        } else if (token.length >= 4 && (kw.startsWith(token) || token.startsWith(kw))) {
          score += 3;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestTopic = topic;
    }
  }

  if (bestTopic && bestScore >= 3) {
    return bestTopic.buildReply(ctx);
  }

  // Honest fallback when the question is outside known app topics
  return {
    topicId: 'fallback',
    title: 'Let me point you to the right place',
    body: `I couldn't find an exact answer for "${rawQuery.trim()}" in the built-in Vernunt guide. You can pick one of the common topics below, browse the full Help Center, or message our support team directly.`,
    actions: [
      { id: 'open_help_center', label: 'Open Help Center', primary: true },
      { id: 'open_contact_us', label: 'Contact Support' },
    ],
    followUps: [
      'How do I complete onboarding?',
      'How do I complete Aadhaar verification?',
      'How do I find nearby playmates?',
      'How do I onboard as a vendor or host?',
    ],
  };
}
