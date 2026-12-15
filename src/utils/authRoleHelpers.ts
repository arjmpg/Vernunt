import { ChildProfile, VerificationStatus } from '../types.ts';

export const ADMIN_EMAILS = ['arjunmpgupta@gmail.com', 'ardha@vernunt.com'];

export const isAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
};

export const isAdminUser = (profile?: Partial<ChildProfile> | null): boolean => {
  if (!profile) return false;
  if (profile.userRole === 'Admin') return true;
  if (isAdminEmail(profile.email)) return true;
  return false;
};

/**
 * Pure Event Host account (signed up as Event Organizer, not an Admin).
 * These accounts must log in exclusively via app.vernunt.com/host.
 */
export const isPureEventHost = (profile?: Partial<ChildProfile> | null): boolean => {
  if (!profile) return false;
  if (isAdminUser(profile)) return false;
  return profile.userRole === 'Event Organizer';
};

/**
 * Whether a user is authorized to access the Host Dashboard and create/manage events, classes, or activities.
 * - Admins always have full access from anywhere.
 * - New Event Organizers and Parents upgrading to Event Host MUST have Admin approval (`hostApprovalStatus === 'approved'` or `isApprovedEventHost === true`).
 * - Existing legacy Event Organizers already verified by Admin (`verificationStatus === 'VERIFIED'` and not pending/rejected) remain approved.
 */
export const isApprovedEventHost = (profile?: Partial<ChildProfile> | null): boolean => {
  if (!profile) return false;
  if (isAdminUser(profile)) return true;
  if (profile.hostApprovalStatus === 'approved' || profile.isApprovedEventHost === true) {
    return true;
  }
  if (
    profile.userRole === 'Event Organizer' &&
    profile.hostApprovalStatus !== 'pending' &&
    profile.hostApprovalStatus !== 'rejected' &&
    (profile.verificationStatus === VerificationStatus.VERIFIED ||
      String(profile.verificationStatus || '').toUpperCase() === 'VERIFIED' ||
      profile.kycStatus === 'verified')
  ) {
    return true;
  }
  return false;
};

/**
 * Whether a user has a pending Event Host application waiting for Admin approval.
 */
export const isPendingEventHost = (profile?: Partial<ChildProfile> | null): boolean => {
  if (!profile) return false;
  if (isAdminUser(profile)) return false;
  if (isApprovedEventHost(profile)) return false;
  if (profile.hostApprovalStatus === 'pending') return true;
  if (profile.userRole === 'Event Organizer' && profile.hostApprovalStatus !== 'rejected') {
    return true;
  }
  return false;
};

export const isRejectedEventHost = (profile?: Partial<ChildProfile> | null): boolean => {
  if (!profile) return false;
  if (isAdminUser(profile)) return false;
  return profile.hostApprovalStatus === 'rejected';
};
