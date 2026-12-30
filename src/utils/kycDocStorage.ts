import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase.ts';

const CHUNK_CHAR_SIZE = 420_000;
const SINGLE_DOC_MAX_CHARS = 580_000;

export interface DurableKycUploadResult {
  docId: string;
  docUrl: string;
  previewUrl: string;
  cloudBackedUp: boolean;
  serverBackedUp: boolean;
  clientBackedUp: boolean;
  storageMode: 'cloud_doc' | 'data_url' | 'server_disk';
}

export function isValidKycDocId(id: string): boolean {
  return Boolean(id) && id.length <= 140 && /^[a-zA-Z0-9._-]+$/.test(id) && !id.includes('..');
}

export function extractKycDocIdFromUrl(rawUrl: string): string | null {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.startsWith('data:') || clean === '#') return null;
  if (clean.startsWith('/uploads/aadhaar/')) {
    const tail = decodeURIComponent(clean.slice('/uploads/aadhaar/'.length).split('?')[0]);
    return isValidKycDocId(tail) ? tail : null;
  }
  if (!clean.startsWith('http://') && !clean.startsWith('https://') && !clean.startsWith('/')) {
    return isValidKycDocId(clean) ? clean : null;
  }
  return null;
}

export function compressKycImageDataUrl(
  inputDataUrl: string,
  mimeType: string,
  options?: { maxSide?: number; maxChars?: number }
): Promise<string> {
  const isImage = mimeType.startsWith('image/') && !mimeType.includes('svg');
  if (!isImage) return Promise.resolve(inputDataUrl);

  const maxSideStart = options?.maxSide ?? 1280;
  const maxChars = options?.maxChars ?? 220_000;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const passes = [
          { maxSide: maxSideStart, quality: 0.8 },
          { maxSide: Math.min(maxSideStart, 1100), quality: 0.72 },
          { maxSide: Math.min(maxSideStart, 960), quality: 0.64 },
          { maxSide: Math.min(maxSideStart, 820), quality: 0.54 },
          { maxSide: Math.min(maxSideStart, 720), quality: 0.46 }
        ];
        let best = inputDataUrl;
        for (const pass of passes) {
          const w = img.width || 1;
          const h = img.height || 1;
          const scale = Math.min(1, pass.maxSide / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const candidate = canvas.toDataURL('image/jpeg', pass.quality);
          if (candidate.length < best.length || best === inputDataUrl) {
            best = candidate;
          }
          if (candidate.length <= maxChars) {
            resolve(candidate);
            return;
          }
        }
        resolve(best);
      } catch {
        resolve(inputDataUrl);
      }
    };
    img.onerror = () => resolve(inputDataUrl);
    img.src = inputDataUrl;
  });
}

function splitDataUrl(dataUrl: string, fallbackMime: string): { mimeType: string; base64: string } {
  if (dataUrl.includes(';base64,')) {
    const [header, body] = dataUrl.split(';base64,');
    return {
      mimeType: header.replace(/^data:/i, '') || fallbackMime,
      base64: body || ''
    };
  }
  return { mimeType: fallbackMime, base64: dataUrl };
}

function makeDocId(mimeType: string, originalName?: string): string {
  const lower = `${mimeType} ${originalName || ''}`.toLowerCase();
  let ext = 'jpg';
  if (lower.includes('pdf')) ext = 'pdf';
  else if (lower.includes('png')) ext = 'png';
  else if (lower.includes('webp')) ext = 'webp';
  return `aadhaar_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
}

async function saveKycDocToFirestoreClient(
  docId: string,
  base64: string,
  mimeType: string,
  fileName: string,
  ownerUid: string
): Promise<boolean> {
  if (!ownerUid || !base64 || !isValidKycDocId(docId)) return false;
  try {
    const uploadedAt = new Date().toISOString();
    if (base64.length <= SINGLE_DOC_MAX_CHARS) {
      await setDoc(doc(db, 'kyc_document_files', docId), {
        fileName,
        ownerUid,
        mimeType,
        base64,
        chunkCount: 0,
        size: Math.round((base64.length * 3) / 4),
        uploadedAt
      });
      return true;
    }

    // Split large files (e.g. 1-3 MB e-Aadhaar PDFs) into safe chunks (<500 KB each)
    const chunks: string[] = [];
    for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
      chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
    }
    await setDoc(doc(db, 'kyc_document_files', docId), {
      fileName,
      ownerUid,
      mimeType,
      chunkCount: chunks.length,
      size: Math.round((base64.length * 3) / 4),
      uploadedAt
    });
    for (let i = 0; i < chunks.length; i++) {
      await setDoc(doc(db, 'kyc_document_files', docId, 'chunks', String(i)), {
        ownerUid,
        index: i,
        data: chunks[i]
      });
    }
    return true;
  } catch (err) {
    console.warn('[KYC Durable Cloud Backup Note]:', err);
    return false;
  }
}

export async function fetchKycDocFromFirestore(
  rawUrlOrId: string
): Promise<{ dataUrl: string; mimeType: string; fileName?: string } | null> {
  const docId = extractKycDocIdFromUrl(rawUrlOrId);
  if (!docId) return null;
  try {
    const snap = await getDoc(doc(db, 'kyc_document_files', docId));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    const mimeType = String(
      data.mimeType || (docId.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
    );

    if (typeof data.base64 === 'string' && data.base64.length > 0) {
      return {
        dataUrl: `data:${mimeType};base64,${data.base64}`,
        mimeType,
        fileName: typeof data.fileName === 'string' ? data.fileName : undefined
      };
    }

    const chunkCount = Number(data.chunkCount || 0);
    if (chunkCount > 0) {
      const parts: string[] = [];
      for (let i = 0; i < chunkCount; i++) {
        const chunkSnap = await getDoc(doc(db, 'kyc_document_files', docId, 'chunks', String(i)));
        if (!chunkSnap.exists()) return null;
        const part = chunkSnap.data()?.data;
        if (typeof part !== 'string') return null;
        parts.push(part);
      }
      return {
        dataUrl: `data:${mimeType};base64,${parts.join('')}`,
        mimeType,
        fileName: typeof data.fileName === 'string' ? data.fileName : undefined
      };
    }
    return null;
  } catch (err) {
    console.warn('[KYC Admin Firestore Fallback Note]:', err);
    return null;
  }
}

export async function uploadAndPersistKycDoc(params: {
  rawDataUrl: string;
  fileName: string;
  mimeType: string;
  docPrefix?: string;
}): Promise<DurableKycUploadResult> {
  const isPdf =
    params.mimeType.toLowerCase().includes('pdf') ||
    params.fileName.toLowerCase().endsWith('.pdf');
  const effectiveMime = isPdf ? 'application/pdf' : 'image/jpeg';

  const compactDataUrl = isPdf
    ? params.rawDataUrl
    : await compressKycImageDataUrl(params.rawDataUrl, params.mimeType, {
        maxSide: 1280,
        maxChars: 220_000
      });

  const { base64, mimeType } = splitDataUrl(compactDataUrl, effectiveMime);
  const baseDocId = makeDocId(mimeType, params.fileName);
  const docId = params.docPrefix
    ? `${params.docPrefix}_${baseDocId.replace(/^aadhaar_/, '')}`
    : baseDocId;

  const ownerUid = auth.currentUser?.uid || '';

  // Write to BOTH durable cloud store (if signed in) and server API in parallel
  const [clientBackedUp, serverRes] = await Promise.all([
    ownerUid
      ? saveKycDocToFirestoreClient(docId, base64, mimeType, params.fileName, ownerUid)
      : Promise.resolve(false),
    fetch('/api/upload-aadhaar-doc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        file: compactDataUrl,
        fileName: params.fileName,
        preferredFileName: docId,
        mimeType,
        userId: ownerUid || undefined
      })
    })
      .then(async (r) => (r.ok ? await r.json() : null))
      .catch(() => null)
  ]);

  const serverBackedUp = Boolean(serverRes?.cloudBackedUp);
  const cloudBackedUp = clientBackedUp || serverBackedUp;
  const serverDocUrl =
    typeof serverRes?.documentUrl === 'string' && serverRes.documentUrl
      ? serverRes.documentUrl
      : `/uploads/aadhaar/${docId}`;

  // When cloud backup is confirmed, store the tiny URL pointer so users/{uid} never exceeds 1 MB.
  // Otherwise fall back to the compact data URL (<= 220 KB for images) so the bytes are never lost!
  let finalUrl: string;
  let storageMode: DurableKycUploadResult['storageMode'];
  if (cloudBackedUp) {
    finalUrl = clientBackedUp ? `/uploads/aadhaar/${docId}` : serverDocUrl;
    storageMode = 'cloud_doc';
  } else if (!isPdf || compactDataUrl.length <= SINGLE_DOC_MAX_CHARS) {
    finalUrl = serverRes?.fallbackDataUrl || compactDataUrl;
    storageMode = 'data_url';
  } else {
    finalUrl = serverDocUrl;
    storageMode = 'server_disk';
  }

  return {
    docId,
    docUrl: finalUrl,
    previewUrl: isPdf ? 'pdf' : compactDataUrl,
    cloudBackedUp,
    serverBackedUp,
    clientBackedUp,
    storageMode
  };
}
