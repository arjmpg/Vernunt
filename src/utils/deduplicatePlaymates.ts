import { ChildProfile } from '../types.ts';

function normalizeEmail(email?: string): string {
  return String(email || '').trim().toLowerCase();
}

function normalizePhone10(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

function normalizeText(val?: string): string {
  return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function scoreProfileRichness(p: ChildProfile): number {
  let score = 0;
  if (p.aadhaarVerified || p.digilockerVerified) score += 4;
  if (p.verificationStatus === 'VERIFIED') score += 3;
  if (p.photoUrl && !p.photoUrl.includes('placeholder')) score += 3;
  if (Array.isArray(p.interests) && p.interests.length > 0) score += 2;
  if (p.bio && p.bio.trim().length > 10) score += 2;
  if (p.childName && p.childName.trim() && p.childName.trim().toUpperCase() !== 'N/A') score += 2;
  if (Number(p.childAge) > 0) score += 1;
  return score;
}

const NON_PARENT_ROLES = new Set([
  'daycare center',
  'event organizer',
  'portfolio professional',
  'influencer',
  'vendor',
  'admin',
  'eventbuyers',
  'eventbuyer',
]);

const BUSINESS_NAME_REGEX =
  /\b(topspin|tennis|academy|coaching|coach|classes|courts?|turf|studio|preschool|daycare|playhome|school|arena|sports\s+club|llp|pvt\.?\s*ltd|limited|solutions|services)\b/i;

function isNonParentPartnerAccount(p: ChildProfile): boolean {
  const roleNorm = normalizeText(p.userRole);
  if (roleNorm && NON_PARENT_ROLES.has(roleNorm)) return true;
  if (roleNorm && (roleNorm.includes('organizer') || roleNorm.includes('host') || roleNorm.includes('vendor') || roleNorm.includes('academy') || roleNorm.includes('admin') || roleNorm.includes('daycare'))) {
    return true;
  }

  const anyP = p as Record<string, any>;
  if (p.isApprovedEventHost === true) return true;
  if (p.hostApprovalStatus || anyP.vendorApprovalStatus || anyP.isHost || anyP.isVendor) return true;

  const cleanChild = normalizeText(p.childName);
  const cleanCompany = normalizeText(p.companyName || anyP.organizationName || anyP.hostOrganizationName);
  const cleanParent = normalizeText(p.parentName);

  // If childName matches the business/company name, it's a business listing, not a kid playdate profile
  if (cleanCompany && cleanChild && cleanChild === cleanCompany) return true;
  if (cleanChild && BUSINESS_NAME_REGEX.test(cleanChild)) return true;
  if (cleanParent && BUSINESS_NAME_REGEX.test(cleanParent) && (!cleanChild || cleanChild === cleanParent || BUSINESS_NAME_REGEX.test(cleanChild))) {
    return true;
  }

  const bioLower = normalizeText(p.bio);
  if (bioLower.includes('coaching') && (bioLower.includes('court') || bioLower.includes('academy') || bioLower.includes('class'))) {
    return true;
  }

  return false;
}

/**
 * Deduplicates playmate profiles across id, email, 10-digit phone number,
 * and normalized (parentName + childName + childAge) identity so no profile
 * ever renders more than once in Discover Playmates or Playtime feeds.
 */
export function deduplicatePlaymates(
  profiles: ChildProfile[],
  options?: { excludeInvalidChildren?: boolean; excludePartners?: boolean }
): ChildProfile[] {
  const excludeInvalidChildren = options?.excludeInvalidChildren ?? false;
  const excludePartners = options?.excludePartners ?? excludeInvalidChildren;

  const uniqueList: ChildProfile[] = [];
  const keyToIndex = new Map<string, number>();

  for (const raw of profiles) {
    if (!raw || !raw.id) continue;

    // Skip synthetic ping/test records
    if (raw.id.startsWith('test_ping_')) continue;

    // Exclude hosts, academies, courts, vendors, and non-parent business accounts from playmate discovery
    if (excludePartners && isNonParentPartnerAccount(raw)) continue;

    const cleanChild = normalizeText(raw.childName);
    const isInvalidChild = !cleanChild || cleanChild === 'n/a' || cleanChild === 'none';
    if (excludeInvalidChildren && isInvalidChild) continue;

    const idKey = `id:${raw.id}`;
    const email = normalizeEmail((raw as any).email);
    const emailKey = email && email.includes('@') ? `email:${email}` : '';
    const phone10 = normalizePhone10((raw as any).phone || raw.phoneNumber);
    const phoneKey = phone10 ? `phone:${phone10}` : '';

    const cleanParent = normalizeText(raw.parentName);
    const ageNum = Number(raw.childAge) || 0;
    const identityKey =
      cleanChild && !isInvalidChild && cleanParent
        ? `identity:${cleanParent}|${cleanChild}|${ageNum}`
        : '';

    const keys = [idKey, emailKey, phoneKey, identityKey].filter(Boolean);

    let existingIndex = -1;
    for (const k of keys) {
      const idx = keyToIndex.get(k);
      if (idx !== undefined) {
        existingIndex = idx;
        break;
      }
    }

    if (existingIndex >= 0) {
      const existing = uniqueList[existingIndex];
      const existingScore = scoreProfileRichness(existing);
      const incomingScore = scoreProfileRichness(raw);

      // Keep the richer profile while filling any missing fields from the other
      const merged: ChildProfile =
        incomingScore > existingScore
          ? {
              ...existing,
              ...raw,
              interests: (raw.interests && raw.interests.length > 0) ? raw.interests : existing.interests,
              photoUrl: raw.photoUrl || existing.photoUrl
            }
          : {
              ...raw,
              ...existing,
              interests: (existing.interests && existing.interests.length > 0) ? existing.interests : raw.interests,
              photoUrl: existing.photoUrl || raw.photoUrl
            };

      uniqueList[existingIndex] = merged;
      for (const k of keys) {
        keyToIndex.set(k, existingIndex);
      }
    } else {
      const nextIdx = uniqueList.length;
      uniqueList.push(raw);
      for (const k of keys) {
        keyToIndex.set(k, nextIdx);
      }
    }
  }

  return uniqueList;
}
