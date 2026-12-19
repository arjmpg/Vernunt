import { ChildProfile, LocationSharing, VerificationStatus } from '../types';

export const UAT_PARENT_ID = 'uat-parent-temp';
export const UAT_PARENT_EMAIL = 'uat-parent@vernunt.com';
export const UAT_PARENT_PHONE = '9000000002';

export function isUatParentEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === UAT_PARENT_EMAIL;
}

export function isUatParentPhone(phone?: string | null): boolean {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  return digits === UAT_PARENT_PHONE;
}

export function isUatParentContact(contact?: string | null, type?: 'phone' | 'email'): boolean {
  if (type === 'email') return isUatParentEmail(contact);
  if (type === 'phone') return isUatParentPhone(contact);
  return isUatParentEmail(contact) || isUatParentPhone(contact);
}

export function createUatParentProfile(): ChildProfile {
  return {
    id: UAT_PARENT_ID,
    parentName: 'UAT Test Parent',
    childName: 'Ananya',
    childAge: 5,
    childGender: 'Girl',
    gradeLevel: 'UKG',
    playStyle: 'Curious & Social',
    bio: 'Temporary UAT parent test account for closed testing in Bengaluru.',
    location: {
      lat: 12.9784,
      lng: 77.6408,
      address: 'Indiranagar, Bengaluru, Karnataka',
    },
    locationSharing: LocationSharing.APPROXIMATE,
    profileVisibility: 'CONNECTIONS',
    neighbourhood: 'Indiranagar, Bengaluru',
    verificationStatus: VerificationStatus.VERIFIED,
    interests: ['STEM Toys', 'Park Play', 'Storytelling', 'Art & Craft'],
    photoUrl: 'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&q=80&w=200',
    userRole: 'Parent',
    email: UAT_PARENT_EMAIL,
    phoneNumber: UAT_PARENT_PHONE,
    phoneVerified: true,
    emailVerified: true,
    aadhaarVerified: true,
    kycStatus: 'verified',
  };
}
