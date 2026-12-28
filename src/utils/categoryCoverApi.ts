import { authFetch } from './adminAuthHeaders.ts';

export type CategoryCoverScope = 'home' | 'shop' | 'swap_rent' | 'events';

export interface CategoryCoverConfig {
  scope: CategoryCoverScope;
  categoryId: string;
  linkedProductId?: string;
  linkedProductName?: string;
  linkedProductImage?: string;
  linkedProductPrice?: number;
  customBannerImage?: string;
  customTitle?: string;
  customDescription?: string;
  customCtaLabel?: string;
  updatedAt: string;
  updatedBy?: string;
}

const LOCAL_CACHE_PREFIX = 'vernunt_category_covers_v1_';

export function getCachedCategoryCovers(
  scope: CategoryCoverScope
): Record<string, CategoryCoverConfig> {
  try {
    const raw = localStorage.getItem(`${LOCAL_CACHE_PREFIX}${scope}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function setCachedCategoryCovers(
  scope: CategoryCoverScope,
  covers: Record<string, CategoryCoverConfig>
): void {
  try {
    localStorage.setItem(`${LOCAL_CACHE_PREFIX}${scope}`, JSON.stringify(covers));
  } catch {
    // ignore storage errors
  }
}

export async function fetchCategoryCovers(
  scope: CategoryCoverScope
): Promise<Record<string, CategoryCoverConfig>> {
  try {
    const res = await fetch(
      `/api/marketplace/category-covers?scope=${encodeURIComponent(scope)}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return getCachedCategoryCovers(scope);
    const data = await res.json();
    const covers =
      data && data.covers && typeof data.covers === 'object'
        ? (data.covers as Record<string, CategoryCoverConfig>)
        : {};
    setCachedCategoryCovers(scope, covers);
    return covers;
  } catch {
    return getCachedCategoryCovers(scope);
  }
}

export async function saveCategoryCover(
  scope: CategoryCoverScope,
  categoryId: string,
  payload: Omit<CategoryCoverConfig, 'scope' | 'categoryId' | 'updatedAt' | 'updatedBy'>
): Promise<{ success: boolean; cover?: CategoryCoverConfig; error?: string }> {
  try {
    const res = await authFetch(
      `/api/marketplace/category-covers/${encodeURIComponent(scope)}/${encodeURIComponent(categoryId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `Failed to save cover link (HTTP ${res.status}).`,
      };
    }
    const existing = getCachedCategoryCovers(scope);
    existing[categoryId] = data.cover;
    setCachedCategoryCovers(scope, existing);
    return { success: true, cover: data.cover as CategoryCoverConfig };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unable to save cover link.',
    };
  }
}

export async function resetCategoryCover(
  scope: CategoryCoverScope,
  categoryId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await authFetch(
      `/api/marketplace/category-covers/${encodeURIComponent(scope)}/${encodeURIComponent(categoryId)}`,
      { method: 'DELETE' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `Failed to reset cover (HTTP ${res.status}).`,
      };
    }
    const existing = getCachedCategoryCovers(scope);
    delete existing[categoryId];
    setCachedCategoryCovers(scope, existing);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unable to reset cover.',
    };
  }
}
