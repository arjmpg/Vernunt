import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase.ts';
import type { VendorProfile } from '../types/vendor.ts';
import type { StoreProduct } from '../types/store.ts';
import { uploadAndPersistKycDoc } from './kycDocStorage.ts';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([key, val]) => {
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    });
    return out as T;
  }
  return value;
}

function compactKycDocumentsForFirestore(
  kycDocs?: Record<string, any>
): Record<string, any> | undefined {
  if (!kycDocs || typeof kycDocs !== 'object') return undefined;
  const compacted: Record<string, any> = {};
  Object.entries(kycDocs).forEach(([key, docObj]) => {
    if (!docObj || typeof docObj !== 'object') return;
    const candidateFileUrl =
      typeof docObj.fileUrl === 'string' && docObj.fileUrl !== 'stored_on_verified_upload'
        ? docObj.fileUrl.trim()
        : '';
    const candidateDataUrl =
      typeof docObj.dataUrl === 'string' && docObj.dataUrl !== 'stored_on_verified_upload'
        ? docObj.dataUrl.trim()
        : '';
    const rawUrl = candidateFileUrl || candidateDataUrl;
    const isRemoteOrCloudPointer =
      rawUrl.startsWith('/uploads/') ||
      rawUrl.startsWith('https://') ||
      rawUrl.startsWith('http://');
    // Never overwrite real URLs with placeholder text. Keep compact inline data URLs <= 220 KB.
    const safeFileUrl = isRemoteOrCloudPointer
      ? rawUrl
      : rawUrl.length <= 220000
      ? rawUrl
      : undefined;
    const safeDataUrl =
      candidateDataUrl && !candidateDataUrl.startsWith('data:')
        ? candidateDataUrl
        : candidateDataUrl && candidateDataUrl.length <= 180000
        ? candidateDataUrl
        : undefined;
    compacted[key] = {
      documentId: String(docObj.documentId || docObj.docId || key),
      docId: typeof docObj.docId === 'string' ? docObj.docId : undefined,
      label: String(docObj.label || key),
      fileName: String(docObj.fileName || ''),
      fileSizeKB: Number(docObj.fileSizeKB || 0) || undefined,
      mimeType: String(docObj.mimeType || ''),
      uploadedAt: String(docObj.uploadedAt || new Date().toISOString()),
      fileUrl: safeFileUrl || undefined,
      dataUrl: safeDataUrl || (isRemoteOrCloudPointer ? rawUrl : undefined),
    };
  });
  return compacted;
}

async function offloadLargeKycDocsForFirestore(
  kycDocs?: Record<string, any>
): Promise<Record<string, any> | undefined> {
  if (!kycDocs || typeof kycDocs !== 'object') return undefined;
  const entries = Object.entries(kycDocs);
  const out: Record<string, any> = {};
  for (const [key, docObj] of entries) {
    if (!docObj || typeof docObj !== 'object') continue;
    const rawFileUrl =
      typeof docObj.fileUrl === 'string' && docObj.fileUrl !== 'stored_on_verified_upload'
        ? docObj.fileUrl.trim()
        : '';
    const rawDataUrl =
      typeof docObj.dataUrl === 'string' && docObj.dataUrl !== 'stored_on_verified_upload'
        ? docObj.dataUrl.trim()
        : '';
    const dataSource = rawDataUrl.startsWith('data:')
      ? rawDataUrl
      : rawFileUrl.startsWith('data:')
      ? rawFileUrl
      : '';
    const alreadyPointer =
      rawFileUrl.startsWith('/uploads/') ||
      rawFileUrl.startsWith('https://') ||
      rawFileUrl.startsWith('http://');

    if (!alreadyPointer && dataSource && dataSource.length > 100_000) {
      try {
        const mimeType =
          String(docObj.mimeType || '').trim() ||
          (dataSource.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg');
        const uploaded = await uploadAndPersistKycDoc({
          rawDataUrl: dataSource,
          fileName: String(docObj.fileName || `${key}.pdf`),
          mimeType,
          docPrefix: `kyc_${key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc'}`,
        });
        out[key] = {
          ...docObj,
          docId: uploaded.docId,
          mimeType,
          fileUrl: uploaded.docUrl,
          dataUrl:
            uploaded.previewUrl.startsWith('data:') && uploaded.previewUrl.length <= 180_000
              ? uploaded.previewUrl
              : uploaded.cloudBackedUp
              ? undefined
              : uploaded.docUrl,
        };
        continue;
      } catch (err) {
        console.warn('[FirestoreSync] Could not offload large KYC doc:', key, err);
      }
    }
    out[key] = docObj;
  }
  return compactKycDocumentsForFirestore(out);
}

function sanitizeFirestoreDocId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  return cleaned.slice(0, 120);
}

function getIsoTimestampMs(value: unknown): number {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

function isRemoteOrLocalPathUrl(url: string): boolean {
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/') ||
    url.startsWith('assets/')
  );
}

function compactImageForFirestore(raw: unknown, maxDataUrlLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (isRemoteOrLocalPathUrl(trimmed)) return trimmed;
  return trimmed.length <= maxDataUrlLen ? trimmed : undefined;
}

function compactProductForFirestore(product: StoreProduct, ownerUid: string): Record<string, any> {
  const safeId = sanitizeFirestoreDocId(product.id);
  const safeName = String(product.name || 'Untitled Product').trim().slice(0, 250) || 'Untitled Product';
  const safePrice = Number.isFinite(Number(product.price)) && Number(product.price) >= 0 ? Number(product.price) : 0;
  const safeStock =
    product.stockQuantity !== undefined && Number.isFinite(Number(product.stockQuantity)) && Number(product.stockQuantity) >= 0
      ? Number(product.stockQuantity)
      : undefined;

  // Never overwrite an existing Firestore image with an empty string when a raw data URL exceeds doc limits.
  const safeFeatured = compactImageForFirestore(product.featuredImage, 280000);
  let remainingImageBudget = safeFeatured && !isRemoteOrLocalPathUrl(safeFeatured) ? Math.max(0, 650000 - safeFeatured.length) : 650000;
  const safeGallery: string[] | undefined = Array.isArray(product.galleryImages)
    ? product.galleryImages
        .map((img) => compactImageForFirestore(img, 180000))
        .filter((img): img is string => {
          if (!img) return false;
          if (isRemoteOrLocalPathUrl(img)) return true;
          if (img === safeFeatured) return true;
          if (img.length <= remainingImageBudget) {
            remainingImageBudget -= img.length;
            return true;
          }
          return false;
        })
        .slice(0, 5)
    : undefined;

  const allowedStatuses = ['approved', 'pending', 'draft', 'rejected'];
  const rawApproval = String(product.approvalStatus || '').trim();
  const safeApprovalStatus = allowedStatuses.includes(rawApproval) ? rawApproval : undefined;

  const payload: Record<string, any> = {
    ...product,
    id: safeId,
    ownerUid,
    name: safeName,
    price: safePrice,
    updatedAt: (product as any).updatedAt || new Date().toISOString(),
  };

  if (safeStock !== undefined) payload.stockQuantity = safeStock;
  else delete payload.stockQuantity;

  if (safeApprovalStatus) payload.approvalStatus = safeApprovalStatus;
  else delete payload.approvalStatus;

  if (safeFeatured) {
    payload.featuredImage = safeFeatured;
  } else {
    delete payload.featuredImage;
  }

  if (safeGallery && safeGallery.length > 0) {
    payload.galleryImages = safeGallery;
  } else if (safeFeatured) {
    payload.galleryImages = [safeFeatured];
  } else {
    delete payload.galleryImages;
  }

  return stripUndefinedDeep(payload);
}

/**
 * Authoritative merge across localStorage cache, ephemeral backend JSON, and persistent Firestore.
 * - Firestore ALWAYS wins over stale baked-in repo JSON (data/real-products.json).
 * - If both sides carry updatedAt timestamps, the newer edit wins.
 * - Soft-delete tombstones (isDeleted: true) permanently hide deleted products everywhere.
 */
export function mergeProductsWithFirestore(
  localItems: StoreProduct[],
  apiItems: StoreProduct[],
  fsItems: StoreProduct[],
  options?: { includeDrafts?: boolean }
): StoreProduct[] {
  const includeDrafts = options?.includeDrafts ?? true;
  const map = new Map<string, StoreProduct>();
  const deletedIds = new Set<string>();

  const applyItem = (item: StoreProduct, source: 'local' | 'api' | 'firestore') => {
    if (!item || !item.id) return;
    if ((item as any).isDeleted === true) {
      deletedIds.add(item.id);
      map.delete(item.id);
      return;
    }
    if (!item.name) return;
    if (deletedIds.has(item.id)) {
      // Allow a strictly newer Firestore undelete to win; otherwise keep deleted.
      if (source === 'firestore') {
        deletedIds.delete(item.id);
      } else {
        return;
      }
    }

    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      return;
    }

    const isLegacyBadImage = (url: unknown): boolean =>
      typeof url === 'string' &&
      (url.includes('images.unsplash.com') || url === '/assets/products/diaper-rash-cream.jpg');
    const isVerifiedLocalProduct = (url: unknown): boolean =>
      typeof url === 'string' &&
      url.startsWith('/assets/products/') &&
      url !== '/assets/products/diaper-rash-cream.jpg';

    if (source === 'firestore') {
      const existingTs = getIsoTimestampMs((existing as any).updatedAt);
      const fsTs = getIsoTimestampMs((item as any).updatedAt);
      // Firestore always wins when timestamp is newer, equal, or missing (survives republish/redeploy),
      // EXCEPT when Firestore still holds a legacy mismatched Unsplash stock URL while the updated
      // catalog now supplies a verified local /assets/products/ image.
      if (fsTs === 0 || fsTs >= existingTs) {
        const fsImgIsLegacy = isLegacyBadImage(item.featuredImage);
        const existingIsVerified = isVerifiedLocalProduct(existing.featuredImage);
        const resolvedFeaturedImage =
          fsImgIsLegacy && existingIsVerified
            ? existing.featuredImage
            : (item.featuredImage || existing.featuredImage);
        const fsGalleryIsLegacy =
          Array.isArray(item.galleryImages) &&
          item.galleryImages.length > 0 &&
          item.galleryImages.every((u) => isLegacyBadImage(u));
        const resolvedGalleryImages =
          fsGalleryIsLegacy && existingIsVerified
            ? (Array.isArray(existing.galleryImages) && existing.galleryImages.length > 0
                ? existing.galleryImages
                : [existing.featuredImage])
            : (Array.isArray(item.galleryImages) && item.galleryImages.length > 0
                ? item.galleryImages
                : existing.galleryImages);
        const isLegacyCastingSplit =
          item.id === 'prod-kids-3d-casting' &&
          (item.advancePaymentPercent === 50 ||
            (Array.isArray(item.badges) && item.badges.some((b) => /50%/.test(String(b)))) ||
            (typeof item.description === 'string' && /Pay 50% advance/i.test(item.description)));
        map.set(item.id, {
          ...existing,
          ...item,
          ...(isLegacyCastingSplit
            ? {
                advancePaymentPercent: existing.advancePaymentPercent ?? 10,
                vendorSplitPercent: existing.vendorSplitPercent ?? 0,
                platformCommissionPercent: existing.platformCommissionPercent ?? 10,
                badges: existing.badges,
                description: existing.description,
              }
            : {}),
          featuredImage: resolvedFeaturedImage,
          galleryImages: resolvedGalleryImages,
          createdAt: item.createdAt || existing.createdAt,
        });
      }
      return;
    }

    if (source === 'api') {
      const existingTs = getIsoTimestampMs((existing as any).updatedAt);
      const apiTs = getIsoTimestampMs((item as any).updatedAt);
      const existingIsLegacy = isLegacyBadImage(existing.featuredImage);
      const apiIsVerified = isVerifiedLocalProduct(item.featuredImage);
      if (apiTs > existingTs) {
        map.set(item.id, {
          ...existing,
          ...item,
          featuredImage: item.featuredImage || existing.featuredImage,
          galleryImages:
            Array.isArray(item.galleryImages) && item.galleryImages.length > 0
              ? item.galleryImages
              : existing.galleryImages,
          createdAt: item.createdAt || existing.createdAt,
        });
      } else if (existingIsLegacy && apiIsVerified) {
        map.set(item.id, {
          ...existing,
          featuredImage: item.featuredImage,
          galleryImages:
            Array.isArray(item.galleryImages) && item.galleryImages.length > 0
              ? item.galleryImages
              : [item.featuredImage],
        });
      }
    }
  };

  localItems.forEach((p) => applyItem(p, 'local'));
  apiItems.forEach((p) => applyItem(p, 'api'));
  fsItems.forEach((p) => applyItem(p, 'firestore'));

  return Array.from(map.values()).filter((p) => {
    if ((p as any).isDeleted === true || deletedIds.has(p.id)) return false;
    if (!includeDrafts && p.approvalStatus === 'draft') return false;
    return true;
  });
}

export async function saveRealUserProfileToFirestore(
  uid: string,
  profile: Record<string, any>
): Promise<{ synced: boolean; uid: string; error?: string }> {
  const currentUid = auth.currentUser?.uid;
  const targetUid = currentUid || uid;
  if (!currentUid || !targetUid) {
    return { synced: false, uid: targetUid || '', error: 'firebase_auth_required' };
  }

  try {
    const offloadedKycDocs = await offloadLargeKycDocsForFirestore(profile.kycDocuments);
    let safeCompanyDocUrl =
      typeof profile.companyDocUrl === 'string' && profile.companyDocUrl !== 'stored_on_verified_upload'
        ? profile.companyDocUrl
        : undefined;
    if (safeCompanyDocUrl && safeCompanyDocUrl.startsWith('data:') && safeCompanyDocUrl.length > 120000) {
      const up = await uploadAndPersistKycDoc({
        rawDataUrl: safeCompanyDocUrl,
        fileName: String(profile.companyDocName || 'company_doc.pdf'),
        mimeType: safeCompanyDocUrl.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg',
        docPrefix: 'company',
      }).catch(() => null);
      safeCompanyDocUrl = up?.docUrl || undefined;
    }
    let safeIdDocUrl =
      typeof profile.idDocUrl === 'string' && profile.idDocUrl !== 'stored_on_verified_upload'
        ? profile.idDocUrl
        : undefined;
    if (safeIdDocUrl && safeIdDocUrl.startsWith('data:') && safeIdDocUrl.length > 120000) {
      const up = await uploadAndPersistKycDoc({
        rawDataUrl: safeIdDocUrl,
        fileName: String(profile.idDocumentName || 'id_doc.pdf'),
        mimeType: safeIdDocUrl.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg',
        docPrefix: 'id_doc',
      }).catch(() => null);
      safeIdDocUrl = up?.docUrl || undefined;
    }
    const cleanProfile = stripUndefinedDeep({
      ...profile,
      id: targetUid,
      kycDocuments: offloadedKycDocs,
      companyDocUrl: safeCompanyDocUrl,
      idDocUrl: safeIdDocUrl,
      updatedAt: new Date().toISOString(),
    });
    // Prevent non-admin client writes from attempting privileged field escalation
    delete (cleanProfile as any).verificationStatus;
    if ((cleanProfile as any).userRole === 'Admin') {
      delete (cleanProfile as any).userRole;
    }

    await setDoc(doc(db, 'users', targetUid), cleanProfile, { merge: true });
    return { synced: true, uid: targetUid };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed saving user profile:', err?.message || err);
    return { synced: false, uid: targetUid, error: err?.message || 'firestore_write_failed' };
  }
}

export async function loadRealUserProfileFromFirestore(
  uid: string
): Promise<Record<string, any> | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? snap.data() : null;
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed loading user profile:', err?.message || err);
    return null;
  }
}

export async function saveRealVendorToFirestore(
  vendor: VendorProfile
): Promise<{ synced: boolean; id: string; error?: string }> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    return { synced: false, id: vendor.id, error: 'firebase_auth_required' };
  }

  try {
    const offloadedKycDocs = await offloadLargeKycDocsForFirestore(vendor.kycDocuments);
    const payload = stripUndefinedDeep({
      ...vendor,
      id: vendor.id,
      ownerUid: (vendor as any).ownerUid || currentUid,
      kycDocuments: offloadedKycDocs,
      updatedAt: new Date().toISOString(),
      createdAt: (vendor as any).createdAt || new Date().toISOString(),
    });
    await setDoc(doc(db, 'vendors', vendor.id), payload, { merge: true });
    return { synced: true, id: vendor.id };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed saving vendor profile:', err?.message || err);
    return { synced: false, id: vendor.id, error: err?.message || 'firestore_write_failed' };
  }
}

export async function loadRealVendorsFromFirestore(
  ownerUid?: string
): Promise<VendorProfile[]> {
  if (!auth.currentUser) return [];
  try {
    const colRef = collection(db, 'vendors');
    const q = ownerUid
      ? query(colRef, where('ownerUid', '==', ownerUid), limit(50))
      : query(colRef, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as VendorProfile), id: d.id }));
  } catch (err: any) {
    console.warn('[FirestoreSync] Could not list vendors from Firestore:', err?.message || err);
    return [];
  }
}

export async function saveRealPartnerToFirestore(
  partner: Record<string, any>
): Promise<{ synced: boolean; id: string; error?: string }> {
  const currentUid = auth.currentUser?.uid;
  const partnerId = String(partner.id || `partner_${Date.now()}`);
  if (!currentUid) {
    return { synced: false, id: partnerId, error: 'firebase_auth_required' };
  }

  try {
    const safeOrgName =
      String(partner.organizationName || partner.representativeName || 'Event Host').trim().slice(0, 200) ||
      'Event Host';
    const safeEmail = String(partner.email || '').trim().slice(0, 180);
    const offloadedKycDocs = await offloadLargeKycDocsForFirestore(partner.kycDocuments);
    const payload = stripUndefinedDeep({
      ...partner,
      id: partnerId,
      ownerUid: partner.ownerUid || currentUid,
      organizationName: safeOrgName,
      email: safeEmail,
      kycDocuments: offloadedKycDocs,
      companyDocUrl:
        typeof partner.companyDocUrl === 'string' && partner.companyDocUrl !== 'stored_on_verified_upload'
          ? partner.companyDocUrl
          : undefined,
      idDocUrl:
        typeof partner.idDocUrl === 'string' && partner.idDocUrl !== 'stored_on_verified_upload'
          ? partner.idDocUrl
          : undefined,
      updatedAt: new Date().toISOString(),
      createdAt: partner.createdAt || new Date().toISOString(),
    });
    await setDoc(doc(db, 'partners', partnerId), payload, { merge: true });
    return { synced: true, id: partnerId };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed saving partner profile:', err?.message || err);
    return { synced: false, id: partnerId, error: err?.message || 'firestore_write_failed' };
  }
}

export async function saveRealProductToFirestore(
  product: StoreProduct
): Promise<{ synced: boolean; id: string; error?: string }> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    return { synced: false, id: product.id, error: 'firebase_auth_required' };
  }

  const safeId = sanitizeFirestoreDocId(product.id);
  if (!safeId) {
    return { synced: false, id: product.id, error: 'invalid_product_id' };
  }

  try {
    const stampedProduct = {
      ...product,
      id: safeId,
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    } as StoreProduct;
    const payload = compactProductForFirestore(stampedProduct, (product as any).ownerUid || currentUid);
    await setDoc(doc(db, 'marketplace_products', safeId), payload, { merge: true });
    return { synced: true, id: safeId };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed saving product to Firestore:', err?.message || err);
    return { synced: false, id: safeId, error: err?.message || 'firestore_write_failed' };
  }
}

export async function loadRealProductsFromFirestore(): Promise<StoreProduct[]> {
  try {
    const snap = await getDocs(query(collection(db, 'marketplace_products'), limit(500)));
    return snap.docs.map((d) => ({ ...(d.data() as StoreProduct), id: d.id }));
  } catch (err: any) {
    console.warn('[FirestoreSync] Could not load marketplace products from Firestore:', err?.message || err);
    return [];
  }
}

/**
 * Writes a soft-delete tombstone so deleted products (including baked-in repo seed items)
 * never reappear after republishing, pushing to GitHub, or reloading.
 */
export async function markRealProductDeletedInFirestore(
  productId: string,
  existingProduct?: Partial<StoreProduct> & { ownerUid?: string }
): Promise<{ synced: boolean; error?: string }> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || !productId) {
    return { synced: false, error: 'firebase_auth_required' };
  }
  const safeId = sanitizeFirestoreDocId(productId);
  if (!safeId) {
    return { synced: false, error: 'invalid_product_id' };
  }
  try {
    const safeName = String(existingProduct?.name || 'Deleted Product').trim().slice(0, 250) || 'Deleted Product';
    await setDoc(
      doc(db, 'marketplace_products', safeId),
      {
        id: safeId,
        ownerUid: existingProduct?.ownerUid || currentUid,
        name: safeName,
        price: 0,
        isActive: false,
        isDeleted: true,
        approvalStatus: 'draft',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return { synced: true };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed marking product deleted in Firestore:', err?.message || err);
    return { synced: false, error: err?.message || 'firestore_delete_failed' };
  }
}

export async function deleteRealProductFromFirestore(
  productId: string,
  existingProduct?: Partial<StoreProduct> & { ownerUid?: string }
): Promise<{ synced: boolean; error?: string }> {
  const tombstoneRes = await markRealProductDeletedInFirestore(productId, existingProduct);
  if (tombstoneRes.synced) return tombstoneRes;
  if (!auth.currentUser || !productId) {
    return { synced: false, error: 'firebase_auth_required' };
  }
  try {
    await deleteDoc(doc(db, 'marketplace_products', sanitizeFirestoreDocId(productId)));
    return { synced: true };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed deleting product from Firestore:', err?.message || err);
    return { synced: false, error: err?.message || 'firestore_delete_failed' };
  }
}

export async function syncAllProductsToFirestore(
  products: StoreProduct[]
): Promise<{ total: number; synced: number; failed: number; error?: string }> {
  if (!auth.currentUser) {
    return { total: products.length, synced: 0, failed: products.length, error: 'firebase_auth_required' };
  }
  let synced = 0;
  let failed = 0;
  let lastError: string | undefined;

  for (const prod of products) {
    if (!prod || !prod.id || !prod.name) continue;
    const res = await saveRealProductToFirestore(prod);
    if (res.synced) {
      synced += 1;
    } else {
      failed += 1;
      lastError = res.error;
    }
  }
  return { total: synced + failed, synced, failed, error: lastError };
}

// =========================================================================
// SWAP / RENT / PRE-OWNED LISTINGS (FIRESTORE PERSISTENT BACKUP — NO PII)
// =========================================================================

function compactSwapRentListingForFirestore(
  listing: Record<string, any>,
  ownerUid: string
): Record<string, any> {
  const safeId = sanitizeFirestoreDocId(listing.id);
  const safeImage = compactImageForFirestore(listing.imageUrl, 280000);
  let remainingListingBudget = safeImage && !isRemoteOrLocalPathUrl(safeImage) ? Math.max(0, 650000 - safeImage.length) : 650000;
  const safeAdditional = Array.isArray(listing.additionalImages)
    ? listing.additionalImages
        .map((img: unknown) => compactImageForFirestore(img, 180000))
        .filter((img: unknown): img is string => {
          if (typeof img !== 'string' || img.length === 0) return false;
          if (isRemoteOrLocalPathUrl(img)) return true;
          if (img.length <= remainingListingBudget) {
            remainingListingBudget -= img.length;
            return true;
          }
          return false;
        })
        .slice(0, 4)
    : undefined;

  // Strictly omit ownerEmail / ownerPhone so public catalog docs never expose PII.
  const payload: Record<string, any> = {
    id: safeId,
    ownerUid,
    ownerDisplayName: String(listing.ownerDisplayName || 'Vernunt Family').slice(0, 120),
    title: String(listing.title || 'Pre-Owned Item').trim().slice(0, 200) || 'Pre-Owned Item',
    category: String(listing.category || 'Toys').slice(0, 60),
    ageGroup: String(listing.ageGroup || '1–3y').slice(0, 60),
    gender: String(listing.gender || 'Unisex').slice(0, 30),
    condition: String(listing.condition || 'Like New').slice(0, 80),
    brand: String(listing.brand || listing.brandOrAuthor || '').slice(0, 120),
    brandOrAuthor: String(listing.brandOrAuthor || listing.brand || '').slice(0, 120),
    description: String(listing.description || '').slice(0, 3000),
    mrp: Number.isFinite(Number(listing.mrp)) && Number(listing.mrp) >= 0 ? Number(listing.mrp) : 0,
    listingMode: String(listing.listingMode || 'swap').slice(0, 40),
    availableForSwap: Boolean(listing.availableForSwap),
    availableForRent: Boolean(listing.availableForRent),
    availableForBuy: Boolean(listing.availableForBuy),
    rentPrice: Number.isFinite(Number(listing.rentPrice)) && Number(listing.rentPrice) >= 0 ? Number(listing.rentPrice) : 0,
    rentPeriod: String(listing.rentPeriod || 'Monthly').slice(0, 30),
    buyPrice: Number.isFinite(Number(listing.buyPrice)) && Number(listing.buyPrice) >= 0 ? Number(listing.buyPrice) : 0,
    swapShippingCharge: Number.isFinite(Number(listing.swapShippingCharge)) ? Number(listing.swapShippingCharge) : 0,
    rentShippingCharge: Number.isFinite(Number(listing.rentShippingCharge)) ? Number(listing.rentShippingCharge) : 0,
    buyShippingCharge: Number.isFinite(Number(listing.buyShippingCharge)) ? Number(listing.buyShippingCharge) : 0,
    status: String(listing.status || 'PENDING_ADMIN_APPROVAL').slice(0, 50),
    adminNote: listing.adminNote ? String(listing.adminNote).slice(0, 1000) : undefined,
    aiPreScreened: listing.aiPreScreened !== undefined ? Boolean(listing.aiPreScreened) : undefined,
    aiCategory: listing.aiCategory ? String(listing.aiCategory).slice(0, 60) : undefined,
    aiConditionGrade: listing.aiConditionGrade ? String(listing.aiConditionGrade).slice(0, 80) : undefined,
    ecdAgeBracket: listing.ecdAgeBracket ? String(listing.ecdAgeBracket).slice(0, 40) : undefined,
    aiSuggestedPrice: Number.isFinite(Number(listing.aiSuggestedPrice)) ? Number(listing.aiSuggestedPrice) : undefined,
    aiSuggestedRentPrice: Number.isFinite(Number(listing.aiSuggestedRentPrice)) ? Number(listing.aiSuggestedRentPrice) : undefined,
    expiryDate: listing.expiryDate ? String(listing.expiryDate).slice(0, 40) : undefined,
    batchNumber: listing.batchNumber ? String(listing.batchNumber).slice(0, 80) : undefined,
    sealIntact: listing.sealIntact !== undefined ? Boolean(listing.sealIntact) : undefined,
    isDeleted: Boolean(listing.isDeleted),
    createdAt: listing.createdAt || new Date().toISOString(),
    updatedAt: listing.updatedAt || new Date().toISOString(),
    approvedAt: listing.approvedAt || undefined,
  };

  if (safeImage) payload.imageUrl = safeImage;
  if (safeAdditional && safeAdditional.length > 0) payload.additionalImages = safeAdditional;
  if (typeof listing.videoUrl === 'string' && listing.videoUrl.trim().length > 0 && listing.videoUrl.trim().length <= 500) {
    payload.videoUrl = listing.videoUrl.trim();
  }
  if (listing.videoProvider === 'youtube' || listing.videoProvider === 'local') {
    payload.videoProvider = listing.videoProvider;
  }
  if (typeof listing.youtubeVideoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(listing.youtubeVideoId.trim())) {
    payload.youtubeVideoId = listing.youtubeVideoId.trim();
  }

  return stripUndefinedDeep(payload);
}

export async function saveSwapRentListingToFirestore(
  listing: Record<string, any>
): Promise<{ synced: boolean; id: string; error?: string }> {
  const currentUid = auth.currentUser?.uid;
  const safeId = sanitizeFirestoreDocId(listing?.id || '');
  if (!currentUid || !safeId) {
    return { synced: false, id: safeId || '', error: 'firebase_auth_required' };
  }
  try {
    const payload = compactSwapRentListingForFirestore(
      { ...listing, updatedAt: new Date().toISOString() },
      listing.ownerUid || currentUid
    );
    await setDoc(doc(db, 'swap_rent_listings', safeId), payload, { merge: true });
    return { synced: true, id: safeId };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed saving swap/rent listing to Firestore:', err?.message || err);
    return { synced: false, id: safeId, error: err?.message || 'firestore_write_failed' };
  }
}

export async function loadSwapRentListingsFromFirestore(): Promise<Record<string, any>[]> {
  try {
    const snap = await getDocs(query(collection(db, 'swap_rent_listings'), limit(500)));
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } catch (err: any) {
    console.warn('[FirestoreSync] Could not load swap/rent listings from Firestore:', err?.message || err);
    return [];
  }
}

export function mergeSwapRentListingsWithFirestore<T extends { id: string; updatedAt?: string; isDeleted?: boolean; status?: string; imageUrl?: string; additionalImages?: string[] }>(
  apiListings: T[],
  fsListings: Record<string, any>[],
  options?: { onlyApproved?: boolean; currentUid?: string }
): T[] {
  const map = new Map<string, any>();
  const deletedIds = new Set<string>();

  apiListings.forEach((l) => {
    if (l && l.id) map.set(l.id, l);
  });

  fsListings.forEach((fsItem) => {
    if (!fsItem || !fsItem.id) return;
    if (fsItem.isDeleted === true) {
      deletedIds.add(fsItem.id);
      map.delete(fsItem.id);
      return;
    }
    const existing = map.get(fsItem.id);
    if (!existing) {
      map.set(fsItem.id, {
        ...fsItem,
        isMine: Boolean(options?.currentUid && fsItem.ownerUid === options.currentUid),
      });
      return;
    }
    const existingTs = getIsoTimestampMs(existing.updatedAt);
    const fsTs = getIsoTimestampMs(fsItem.updatedAt);
    if (fsTs === 0 || fsTs >= existingTs) {
      map.set(fsItem.id, {
        ...existing,
        ...fsItem,
        imageUrl: fsItem.imageUrl || existing.imageUrl,
        additionalImages:
          Array.isArray(fsItem.additionalImages) && fsItem.additionalImages.length > 0
            ? fsItem.additionalImages
            : existing.additionalImages,
        isMine: Boolean(existing.isMine || (options?.currentUid && fsItem.ownerUid === options.currentUid)),
      });
    }
  });

  return Array.from(map.values()).filter((item) => {
    if (!item || item.isDeleted || deletedIds.has(item.id)) return false;
    if (options?.onlyApproved && item.status !== 'APPROVED') return false;
    return true;
  }) as T[];
}

export async function recordFirebaseSmsNotification(payload: {
  id?: string;
  userId?: string;
  recipientPhone: string;
  message: string;
  category: string;
  metadata?: Record<string, any>;
}): Promise<{ synced: boolean; id: string }> {
  const notifId = payload.id || `fbsms_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    return { synced: false, id: notifId };
  }

  try {
    await setDoc(
      doc(db, 'sms_notifications', notifId),
      stripUndefinedDeep({
        id: notifId,
        userId: payload.userId || currentUid,
        recipientPhone: payload.recipientPhone,
        message: payload.message.slice(0, 1500),
        category: payload.category.slice(0, 80),
        provider: 'google_firebase',
        status: 'queued_firebase',
        metadata: payload.metadata || {},
        createdAt: new Date().toISOString(),
      })
    );
    return { synced: true, id: notifId };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed recording Firebase notification:', err?.message || err);
    return { synced: false, id: notifId };
  }
}
