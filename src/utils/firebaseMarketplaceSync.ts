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
    const rawUrl = typeof docObj.fileUrl === 'string' ? docObj.fileUrl : '';
    // Keep compact previews/URLs while protecting Firestore 1 MiB document size limit
    const safeUrl = rawUrl.length <= 120000 ? rawUrl : 'stored_on_verified_upload';
    compacted[key] = {
      documentId: String(docObj.documentId || key),
      label: String(docObj.label || key),
      fileName: String(docObj.fileName || ''),
      mimeType: String(docObj.mimeType || ''),
      uploadedAt: String(docObj.uploadedAt || new Date().toISOString()),
      fileUrl: safeUrl,
    };
  });
  return compacted;
}

function compactProductForFirestore(product: StoreProduct, ownerUid: string): Record<string, any> {
  const safeFeatured =
    typeof product.featuredImage === 'string' && product.featuredImage.length <= 350000
      ? product.featuredImage
      : '';
  const safeGallery = Array.isArray(product.galleryImages)
    ? product.galleryImages
        .filter((img) => typeof img === 'string' && img.length > 0 && img.length <= 220000)
        .slice(0, 6)
    : [];

  return stripUndefinedDeep({
    ...product,
    ownerUid,
    featuredImage: safeFeatured,
    galleryImages: safeGallery.length > 0 ? safeGallery : safeFeatured ? [safeFeatured] : [],
    updatedAt: new Date().toISOString(),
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
    const cleanProfile = stripUndefinedDeep({
      ...profile,
      id: targetUid,
      kycDocuments: compactKycDocumentsForFirestore(profile.kycDocuments),
      companyDocUrl:
        typeof profile.companyDocUrl === 'string' && profile.companyDocUrl.length <= 120000
          ? profile.companyDocUrl
          : undefined,
      idDocUrl:
        typeof profile.idDocUrl === 'string' && profile.idDocUrl.length <= 120000
          ? profile.idDocUrl
          : undefined,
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
    const payload = stripUndefinedDeep({
      ...vendor,
      id: vendor.id,
      ownerUid: (vendor as any).ownerUid || currentUid,
      kycDocuments: compactKycDocumentsForFirestore(vendor.kycDocuments),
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
    const payload = stripUndefinedDeep({
      ...partner,
      id: partnerId,
      ownerUid: partner.ownerUid || currentUid,
      companyDocUrl:
        typeof partner.companyDocUrl === 'string' && partner.companyDocUrl.length <= 120000
          ? partner.companyDocUrl
          : undefined,
      idDocUrl:
        typeof partner.idDocUrl === 'string' && partner.idDocUrl.length <= 120000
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

  try {
    const payload = compactProductForFirestore(product, (product as any).ownerUid || currentUid);
    await setDoc(doc(db, 'marketplace_products', product.id), payload, { merge: true });
    return { synced: true, id: product.id };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed saving product to Firestore:', err?.message || err);
    return { synced: false, id: product.id, error: err?.message || 'firestore_write_failed' };
  }
}

export async function loadRealProductsFromFirestore(): Promise<StoreProduct[]> {
  try {
    const snap = await getDocs(query(collection(db, 'marketplace_products'), limit(200)));
    return snap.docs.map((d) => ({ ...(d.data() as StoreProduct), id: d.id }));
  } catch (err: any) {
    console.warn('[FirestoreSync] Could not load marketplace products from Firestore:', err?.message || err);
    return [];
  }
}

export async function deleteRealProductFromFirestore(
  productId: string
): Promise<{ synced: boolean; error?: string }> {
  if (!auth.currentUser || !productId) {
    return { synced: false, error: 'firebase_auth_required' };
  }
  try {
    await deleteDoc(doc(db, 'marketplace_products', productId));
    return { synced: true };
  } catch (err: any) {
    console.warn('[FirestoreSync] Failed deleting product from Firestore:', err?.message || err);
    return { synced: false, error: err?.message || 'firestore_delete_failed' };
  }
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
