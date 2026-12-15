import { ChildProfile, LocationSharing, VerificationStatus } from '../types';

export const PLAY_REVIEWER_EMAIL = 'playreviewer@vernunt.com';
export const PLAY_REVIEWER_PHONE = '9000000001';

export function isPlayReviewerEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === PLAY_REVIEWER_EMAIL;
}

export function isPlayReviewerPhone(phone?: string | null): boolean {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  return digits === PLAY_REVIEWER_PHONE;
}

export function isPlayReviewerContact(contact?: string | null, type?: 'phone' | 'email'): boolean {
  if (type === 'email') return isPlayReviewerEmail(contact);
  if (type === 'phone') return isPlayReviewerPhone(contact);
  return isPlayReviewerEmail(contact) || isPlayReviewerPhone(contact);
}

export function createPlayReviewerProfile(): ChildProfile {
  return {
    id: 'google-play-reviewer',
    parentName: 'Play Review Parent',
    childName: 'Aarav',
    childAge: 5,
    childGender: 'Boy',
    gradeLevel: 'Kindergarten',
    playStyle: 'Active & Creative',
    bio: 'Verified parent reviewer account in Bangalore.',
    location: {
      lat: 12.9784,
      lng: 77.6408,
      address: 'Indiranagar, Bangalore, Karnataka',
    },
    locationSharing: LocationSharing.PRECISE,
    verificationStatus: VerificationStatus.VERIFIED,
    interests: ['Park Play', 'STEM Toys', 'Storytelling', 'Art & Craft'],
    photoUrl: 'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&q=80&w=200',
    userRole: 'Parent',
    email: PLAY_REVIEWER_EMAIL,
    phoneNumber: PLAY_REVIEWER_PHONE,
    aadhaarVerified: true,
    kycStatus: 'verified',
  };
}
