export type UserPlatformRole = 'Parent' | 'Event Organizer' | 'Portfolio Professional' | 'Influencer' | 'Vendor';

export interface RegistrationFieldItem {
  name: string;
  desc: string;
  icon: string;
  isMandatory: boolean;
}

export interface UserRoleMeta {
  role: UserPlatformRole;
  label: string;
  shortLabel: string;
  badge: string;
  icon: string;
  description: string;
  requiredFields: RegistrationFieldItem[];
}

export const USER_ROLES_CONFIG: Record<UserPlatformRole, UserRoleMeta> = {
  'Parent': {
    role: 'Parent',
    label: 'Parent & Kid Profile',
    shortLabel: 'Parent',
    badge: 'Verified Family Access',
    icon: '👪',
    description: 'Find verified neighborhood playmates, explore Bangalore parks, discover family events, and coordinate safe playdates.',
    requiredFields: [
      { name: 'Parent Contact (Mobile / Email)', desc: '10-digit mobile number with OTP verification', icon: '📱', isMandatory: true },
      { name: 'Parent Full Name', desc: 'Mother, father, or legal parent name', icon: '👤', isMandatory: true },
      { name: 'Child Details (Name, Age & Gender)', desc: 'Age (0-17 yrs) and interests for peer matching', icon: '👶', isMandatory: true },
      { name: 'Playmate Interests & Preferred Activities', desc: 'Park play, Lego, sports, crafts, storytelling', icon: '🎨', isMandatory: true },
      { name: 'Neighborhood & Pincode', desc: 'Proximity radar location (strictly parent protected)', icon: '📍', isMandatory: true },
      { name: 'Parent Aadhaar ID Verification', desc: 'Secure zero-knowledge neighborhood trust badging', icon: '🛡️', isMandatory: true }
    ]
  },
  'Event Organizer': {
    role: 'Event Organizer',
    label: 'Events, Activity & Classes Host',
    shortLabel: 'Event Host',
    badge: 'Zero Commission Ticketing',
    icon: '🎪',
    description: 'Publish weekend workshops, sports camps, arts and robotics classes, and validate entries with real-time QR scanners.',
    requiredFields: [
      { name: 'Organizer / Brand Name', desc: 'Official workshop or academy brand', icon: '🏷️', isMandatory: true },
      { name: 'Host Contact Details & Email OTP', desc: 'Verified mobile and operational email', icon: '📞', isMandatory: true },
      { name: 'Event Specialties & Domains', desc: 'STEM, arts, sports, drama, robotics, camps', icon: '🎯', isMandatory: true },
      { name: 'Activity Venue / Studio Address', desc: 'Address where sessions and camps are hosted', icon: '🗺️', isMandatory: true },
      { name: 'Pass Pricing & Check-In Station', desc: 'Ticket tiers, pass limits, and check-in config', icon: '🎟️', isMandatory: true },
      { name: 'Host Identity / Business Document', desc: 'Aadhaar ID or business verification certificate', icon: '🛡️', isMandatory: true }
    ]
  },
  'Portfolio Professional': {
    role: 'Portfolio Professional',
    label: 'Kids Specialist, Doctor & Pediatrician',
    shortLabel: 'Kids Specialist',
    badge: 'Verified Specialist Profile',
    icon: '🩺',
    description: 'Offer pediatric consultations, child therapy, nutrition guidance, and developmental coaching to local neighborhood families.',
    requiredFields: [
      { name: 'Specialist Full Name (Dr. / Consultant)', desc: 'Official doctor or healthcare professional name', icon: '👨‍⚕️', isMandatory: true },
      { name: 'Specialization Category', desc: 'Pediatrician, Speech Therapist, Psychologist, etc.', icon: '🩺', isMandatory: true },
      { name: 'Medical / Council Registration No.', desc: 'State medical council or board license number', icon: '📜', isMandatory: true },
      { name: 'Clinic / Hospital Consultation Address', desc: 'Physical clinic, chamber, or hospital location', icon: '🏥', isMandatory: true },
      { name: 'Professional Contact & Email OTP', desc: 'Direct doctor mobile number and email', icon: '📱', isMandatory: true },
      { name: 'Medical Degree / License Upload', desc: 'Mandatory clinical certificate verification', icon: '📑', isMandatory: true }
    ]
  },
  'Influencer': {
    role: 'Influencer',
    label: 'Community Creator & Influencer Ambassador',
    shortLabel: 'Creator Ambassador',
    badge: '1,000 Free Tickets VIP Pass',
    icon: '⭐',
    description: 'Parenting vloggers, family creators, and local ambassadors with VIP spotlight, priority radar placement, and zero platform commissions.',
    requiredFields: [
      { name: 'Creator Full Name & Display Name', desc: 'Personal and brand handle identity', icon: '✨', isMandatory: true },
      { name: 'Social Profile URL & Handle', desc: 'Instagram, YouTube, or family blog handle', icon: '📱', isMandatory: true },
      { name: 'Audience Reach & Follower Tier', desc: '10K+, 50K+, 100K+ reach bracket', icon: '📊', isMandatory: true },
      { name: 'Primary Family & Parenting Topics', desc: 'Play ideas, kid activities, education, nutrition', icon: '🎬', isMandatory: true },
      { name: 'Creator Mobile & Email Verification', desc: 'OTP-verified creator channels', icon: '📲', isMandatory: true },
      { name: 'Profile Avatar Photo & Bio', desc: 'Featured badge on community spotlight deck', icon: '🖼️', isMandatory: true }
    ]
  },
  'Vendor': {
    role: 'Vendor',
    label: 'Kids Brand & Product Vendor / Seller',
    shortLabel: 'Store Vendor',
    badge: 'Zero Commission 60-Day Trial',
    icon: '🛍️',
    description: 'Sell toys, Montessori kits, books, kids wear, organic snacks, and nursery gear directly to parents with automated shipping integration.',
    requiredFields: [
      { name: 'Brand & Store Trade Name', desc: 'Official seller store name, brand slug & business email', icon: '🏪', isMandatory: true },
      { name: 'Business Entity & Legal Type', desc: 'Individual, Sole Proprietorship, Partnership, LLP, or Pvt Ltd company', icon: '🏢', isMandatory: true },
      { name: 'PAN, Aadhaar & GSTIN Compliance', desc: 'Mandatory PAN & Aadhaar (GSTIN optional for Individual / Sole Proprietorship)', icon: '📑', isMandatory: true },
      { name: 'Warehouse & Shipping Pickup Hub', desc: 'Dispatch address, landmark, city, state & 6-digit pincode', icon: '📦', isMandatory: true },
      { name: 'Automated Shipping & Courier Sync', desc: 'Delhivery, BlueDart, Shadowfax automated AWB & doorstep pickup', icon: '🚀', isMandatory: true },
      { name: 'Bank Details & UPI for Sales Payouts', desc: 'Account holder, bank name, account number, IFSC & UPI ID', icon: '💳', isMandatory: true },
      { name: 'BIS Toys Certification / FSSAI License', desc: 'Non-toxic toy safety or kid food safety license number', icon: '🛡️', isMandatory: true },
      { name: 'Authorized Signatory Aadhaar & Cheque', desc: 'Identity verification & cancelled cheque / GST certificate', icon: '📄', isMandatory: true }
    ]
  }
};
