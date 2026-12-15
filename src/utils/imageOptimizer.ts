/**
 * Lightweight responsive product image URL optimizer.
 * - For local Vernunt assets (/assets/*, /images/*, /uploads/*), appends `?w=&q=` so the
 *   server-side Sharp WebP/JPEG optimizer returns tiny, cached, right-sized images (often 20x–40x smaller).
 * - For Unsplash URLs, rewrites `w`, `q`, and `fm=webp` so thumbnails & cards never download full-size images.
 */
export function getOptimizedImageUrl(
  rawUrl: string | undefined | null,
  width: number,
  quality = 80
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  const safeW = Math.max(80, Math.min(1400, Math.round(width)));
  const safeQ = Math.max(50, Math.min(90, Math.round(quality)));

  // Local static assets or uploads handled by server Sharp image optimizer
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('/uploads/')
  ) {
    const [base, existingQuery = ''] = trimmed.split('?');
    const params = new URLSearchParams(existingQuery);
    params.set('w', String(safeW));
    params.set('q', String(safeQ));
    return `${base}?${params.toString()}`;
  }

  // Unsplash CDN optimization: ensure WebP format and right-sized width
  if (trimmed.includes('images.unsplash.com/')) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.set('w', String(safeW));
      parsed.searchParams.set('q', String(safeQ));
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fm', 'webp');
      parsed.searchParams.set('fit', 'crop');
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

const preloadedImageUrls = new Set<string>();

export function preloadOptimizedImage(url: string | undefined | null, width = 900, quality = 82): void {
  if (typeof window === 'undefined' || !url) return;
  const optimized = getOptimizedImageUrl(url, width, quality);
  if (!optimized || preloadedImageUrls.has(optimized)) return;
  preloadedImageUrls.add(optimized);
  if (preloadedImageUrls.size > 150) {
    const first = preloadedImageUrls.values().next().value;
    if (first) preloadedImageUrls.delete(first);
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = optimized;
}

/**
 * Client-side canvas image compression (returns lightweight WebP or JPEG data URL).
 * Keeps photos crisp while shrinking multi-MB phone photos down to ~50–180 KB.
 */
export function compressImageToDataUrl(
  file: File,
  options?: { maxDimension?: number; maxKB?: number; preferWebp?: boolean }
): Promise<{ dataUrl: string; sizeKB: number; originalSizeKB: number }> {
  const maxDimension = options?.maxDimension ?? 1400;
  const maxKB = options?.maxKB ?? 220;
  const preferWebp = options?.preferWebp ?? true;

  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
      return;
    }
    const originalSizeKB = Math.max(1, Math.round(file.size / 1024));
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image canvas.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Prefer WebP when browser canvas supports encoding WebP, otherwise JPEG
        let mime = 'image/jpeg';
        if (preferWebp) {
          const probe = canvas.toDataURL('image/webp', 0.8);
          if (probe.startsWith('data:image/webp')) {
            mime = 'image/webp';
          }
        }

        let quality = 0.84;
        let dataUrl = canvas.toDataURL(mime, quality);
        let approxKB = Math.round((dataUrl.length * 3) / 4 / 1024);

        while (approxKB > maxKB && quality > 0.35) {
          quality = Number((quality - 0.1).toFixed(2));
          dataUrl = canvas.toDataURL(mime, quality);
          approxKB = Math.round((dataUrl.length * 3) / 4 / 1024);
        }

        resolve({ dataUrl, sizeKB: Math.max(1, approxKB), originalSizeKB });
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = String(event.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file from device.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Automatically compresses a vendor/admin/seller product photo and uploads it to the server
 * as a lightweight WebP file (/uploads/products/*.webp), so it automatically benefits from
 * responsive thumbnail/hero resizing (?w=180 / ?w=480 / ?w=900) and long-term caching.
 * Gracefully falls back to compressed client-side WebP/JPEG data URL if offline.
 */
export async function uploadAndCompressProductImage(
  file: File
): Promise<{ url: string; sizeKB: number; originalSizeKB: number }> {
  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));
  // Pre-compress client-side to cap upload dimensions at 1600px (fast upload even on slow 4G)
  const preCompressed = await compressImageToDataUrl(file, {
    maxDimension: 1600,
    maxKB: 450,
    preferWebp: true,
  });

  try {
    const resp = await fetch('/api/uploads/product-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: preCompressed.dataUrl }),
    });
    if (resp.ok) {
      const json = await resp.json();
      if (json?.ok && typeof json.url === 'string' && json.url.startsWith('/uploads/products/')) {
        return {
          url: json.url,
          sizeKB: Number(json.sizeKB) || preCompressed.sizeKB,
          originalSizeKB,
        };
      }
    }
  } catch {
    // Fall back to lightweight client-side compressed data URL when offline
  }

  // Fallback: tighten to <= 180 KB so Firestore/localStorage stays fast
  if (preCompressed.sizeKB > 180) {
    const tighter = await compressImageToDataUrl(file, {
      maxDimension: 1100,
      maxKB: 180,
      preferWebp: true,
    });
    return { url: tighter.dataUrl, sizeKB: tighter.sizeKB, originalSizeKB };
  }

  return { url: preCompressed.dataUrl, sizeKB: preCompressed.sizeKB, originalSizeKB };
}
