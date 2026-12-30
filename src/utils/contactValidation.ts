/**
 * Detects synthetic placeholder emails previously generated for phone-only sign-ups
 * (e.g. parent_9060028810@vernunt.com, influencer_9876543210@vernunt.com, 9876543210@phone.vernunt.com).
 * These mailboxes do not exist and must never be treated as real recipient addresses.
 */
export function isSyntheticPlaceholderEmail(email?: string | null): boolean {
  if (!email) return true;
  const cleaned = String(email).trim().toLowerCase();
  if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) return true;
  return (
    /^(parent|influencer|user|member|host|vendor|daycare|specialist)[_-]\d+@vernunt\.com$/i.test(cleaned) ||
    /@(phone|mobile|temp)\.vernunt\.com$/i.test(cleaned)
  );
}

/**
 * Returns a trimmed lowercase email only if it is a real deliverable address, otherwise ''.
 */
export function getRealEmail(email?: string | null): string {
  if (!email) return '';
  const cleaned = String(email).trim().toLowerCase();
  return isSyntheticPlaceholderEmail(cleaned) ? '' : cleaned;
}

/**
 * Strict basic validation for user-entered real email addresses.
 */
export function isValidRealEmail(email?: string | null): boolean {
  if (!email) return false;
  const cleaned = String(email).trim().toLowerCase();
  if (isSyntheticPlaceholderEmail(cleaned)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
}
