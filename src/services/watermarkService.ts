import { WatermarkStatus } from '../types';

export const WATERMARK_ASSET_URL = '/branding/sticker.png';
export const WATERMARK_WIDTH_RATIO = 0.21; // ~19.6% visible Deven Jha Productions badge width
export const WATERMARK_RIGHT_MARGIN_RATIO = 0.015;

export interface ApplyWatermarkResponse {
  ok: boolean;
  skipped?: boolean;
  photoId: string;
  eventId: string;
  watermarkStatus: WatermarkStatus;
  watermarkedUrl: string;
  watermarkedThumbnailUrl: string;
  watermarkVersion: string;
}

export interface BackfillWatermarksResponse {
  ok: boolean;
  totalInScope: number;
  skippedAlreadyWatermarked: number;
  processedCount: number;
  completedCount: number;
  failedCount: number;
  remainingPendingCount: number;
  results: {
    photoId: string;
    eventId: string;
    fileName: string;
    watermarkStatus: WatermarkStatus;
    error?: string;
  }[];
}

const getBackendBaseUrl = (): string =>
  (import.meta.env.VITE_MATCHING_BACKEND_URL || '').trim().replace(/\/$/, '');

export const isWatermarkBackendConfigured = (): boolean => Boolean(getBackendBaseUrl());

const postAdminWatermarkApi = async <T>(
  path: string,
  adminIdToken: string,
  payload: Record<string, unknown>,
  timeoutMs = 30000
): Promise<T> => {
  const baseUrl = getBackendBaseUrl();
  if (!baseUrl) {
    throw new Error(
      'Watermark backend URL (VITE_MATCHING_BACKEND_URL) is not configured.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminIdToken}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error || `Watermark API failed (HTTP ${res.status}).`
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Watermark processing request timed out.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

export const applyWatermarkViaBackend = (
  photoId: string,
  adminIdToken: string,
  force = false
): Promise<ApplyWatermarkResponse> =>
  postAdminWatermarkApi<ApplyWatermarkResponse>(
    '/admin/watermark/apply',
    adminIdToken,
    { photoId, force },
    25000
  );

export const backfillWatermarksViaBackend = (
  adminIdToken: string,
  options: { eventId?: string; batchSize?: number; includeFailed?: boolean } = {}
): Promise<BackfillWatermarksResponse> =>
  postAdminWatermarkApi<BackfillWatermarksResponse>(
    '/admin/watermark/backfill',
    adminIdToken,
    {
      ...(options.eventId ? { eventId: options.eventId } : {}),
      batchSize: options.batchSize ?? 8,
      includeFailed: options.includeFailed ?? true,
    },
    45000
  );

// ==========================================
// EXACT `sticker.png` CLIENT FALLBACK COMPOSITOR
// Used ONLY when a photo does not yet have a server-derived
// `watermarkedUrl` (e.g., pre-backfill legacy records or local dev).
// Never double-watermarks photos that already carry `isWatermarked: true`.
// ==========================================

let cachedStickerBitmapPromise: Promise<ImageBitmap | HTMLImageElement> | null = null;
const compositedPreviewCache = new Map<string, string>();

const loadStickerAsset = async (): Promise<ImageBitmap | HTMLImageElement> => {
  if (cachedStickerBitmapPromise) return cachedStickerBitmapPromise;

  cachedStickerBitmapPromise = (async () => {
    const res = await fetch(WATERMARK_ASSET_URL);
    if (!res.ok) {
      throw new Error('Could not load Deven Jha Productions watermark asset (sticker.png).');
    }
    const blob = await res.blob();
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob);
    }
    return await loadBlobIntoImage(blob);
  })().catch((err) => {
    cachedStickerBitmapPromise = null;
    throw err;
  });

  return cachedStickerBitmapPromise;
};

const loadBlobIntoImage = (blob: Blob): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode photo for watermarking.'));
    };
    img.src = url;
  });

const decodeBlobUpright = async (
  blob: Blob
): Promise<ImageBitmap | HTMLImageElement> => {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      // Fallback to standard HTMLImageElement
    }
  }
  return await loadBlobIntoImage(blob);
};

const isPngFileName = (fileName: string): boolean => /\.png$/i.test(fileName.trim());

export const normalizeWatermarkDownloadFileName = (
  fileName: string,
  blobType?: string
): string => {
  const clean = fileName.trim() || 'eventframe-photo.jpg';
  if (blobType === 'image/png' || isPngFileName(clean)) {
    return clean.replace(/\.[^/.]+$/, '') + '.png';
  }
  return clean.replace(/\.[^/.]+$/, '') + '.jpg';
};

export const compositeStickerOnImageBlob = async (
  sourceBlob: Blob,
  fileName = 'photo.jpg'
): Promise<Blob> => {
  const [photoSource, stickerSource] = await Promise.all([
    decodeBlobUpright(sourceBlob),
    loadStickerAsset(),
  ]);

  const width =
    photoSource instanceof HTMLImageElement
      ? photoSource.naturalWidth
      : photoSource.width;
  const height =
    photoSource instanceof HTMLImageElement
      ? photoSource.naturalHeight
      : photoSource.height;

  const stickerW =
    stickerSource instanceof HTMLImageElement
      ? stickerSource.naturalWidth
      : stickerSource.width;
  const stickerH =
    stickerSource instanceof HTMLImageElement
      ? stickerSource.naturalHeight
      : stickerSource.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for watermarking.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photoSource, 0, 0, width, height);

  // Proportional bottom-right placement preserving sticker.png's exact aspect ratio
  const stickerRatio = stickerW / Math.max(1, stickerH);
  const targetWidth = Math.max(80, Math.round(width * WATERMARK_WIDTH_RATIO));
  const targetHeight = Math.round(targetWidth / stickerRatio);
  const rightPadding = Math.round(width * WATERMARK_RIGHT_MARGIN_RATIO);
  const dx = Math.max(0, width - targetWidth - rightPadding);
  const dy = Math.max(0, height - targetHeight);

  ctx.drawImage(stickerSource, dx, dy, targetWidth, targetHeight);

  if (typeof ImageBitmap !== 'undefined' && photoSource instanceof ImageBitmap) {
    photoSource.close();
  }

  const outputMime = isPngFileName(fileName) ? 'image/png' : 'image/jpeg';
  const quality = outputMime === 'image/png' ? undefined : 0.93;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) {
          reject(new Error('Failed to encode watermarked image.'));
          return;
        }
        resolve(result);
      },
      outputMime,
      quality
    );
  });
};

export interface WatermarkDownloadInput {
  imageUrl: string;
  watermarkedUrl?: string;
  isWatermarked?: boolean;
  fileName: string;
}

/**
 * Resolves downloadable image bytes guaranteed to embed the Deven Jha Productions
 * watermark once and only once (never double-watermarking server-derived assets).
 */
export const resolveWatermarkedDownloadBlob = async (
  photo: WatermarkDownloadInput
): Promise<{ blob: Blob; downloadFileName: string }> => {
  const alreadyWatermarked = Boolean(
    photo.isWatermarked ||
      (photo.watermarkedUrl && photo.watermarkedUrl === photo.imageUrl)
  );
  const targetUrl = photo.watermarkedUrl || photo.imageUrl;

  const response = await fetch(targetUrl, { mode: 'cors' });
  if (!response.ok) {
    throw new Error(`Failed to fetch photo for download (HTTP ${response.status}).`);
  }

  const fetchedBlob = await response.blob();
  if (alreadyWatermarked) {
    return {
      blob: fetchedBlob,
      downloadFileName: normalizeWatermarkDownloadFileName(
        photo.fileName,
        fetchedBlob.type
      ),
    };
  }

  const compositedBlob = await compositeStickerOnImageBlob(fetchedBlob, photo.fileName);
  return {
    blob: compositedBlob,
    downloadFileName: normalizeWatermarkDownloadFileName(
      photo.fileName,
      compositedBlob.type
    ),
  };
};

/**
 * Generates and caches a watermarked object URL for display/lightbox previews
 * ONLY when a photo has not yet received its server-derived Cloudinary watermark.
 */
export const getWatermarkedPreviewUrl = async (params: {
  url: string;
  isWatermarked?: boolean;
  fileName?: string;
}): Promise<string> => {
  if (params.isWatermarked || !params.url) return params.url;

  const cached = compositedPreviewCache.get(params.url);
  if (cached) return cached;

  const res = await fetch(params.url, { mode: 'cors' });
  if (!res.ok) return params.url;

  const rawBlob = await res.blob();
  const watermarkedBlob = await compositeStickerOnImageBlob(
    rawBlob,
    params.fileName || 'preview.jpg'
  );
  const objectUrl = URL.createObjectURL(watermarkedBlob);
  compositedPreviewCache.set(params.url, objectUrl);
  return objectUrl;
};

// ==========================================
// PURE TYPESCRIPT ZIP ARCHIVE BUILDER (STORE / CRC32)
// Enables single-click bulk & ZIP exports of watermarked photos.
// ==========================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export const computeCrc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const deduplicateZipEntryNames = (rawNames: string[]): string[] => {
  const seen = new Map<string, number>();
  return rawNames.map((raw) => {
    const clean = raw.replace(/[\\/:*?"<>|]/g, '_').trim() || 'photo.jpg';
    const key = clean.toLowerCase();
    const count = seen.get(key) || 0;
    seen.set(key, count + 1);
    if (count === 0) return clean;
    const dot = clean.lastIndexOf('.');
    return dot >= 0
      ? `${clean.slice(0, dot)} (${count + 1})${clean.slice(dot)}`
      : `${clean} (${count + 1})`;
  });
};

export interface ZipEntryInput {
  fileName: string;
  data: Uint8Array;
}

export const buildZipArchiveBlob = (entries: ZipEntryInput[]): Blob => {
  const encoder = new TextEncoder();
  const uniqueNames = deduplicateZipEntryNames(entries.map((e) => e.fileName));

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  entries.forEach((entry, idx) => {
    const nameBytes = encoder.encode(uniqueNames[idx]);
    const data = entry.data;
    const crc = computeCrc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lView = new DataView(localHeader.buffer);
    lView.setUint32(0, 0x04034b50, true);
    lView.setUint16(4, 20, true); // version needed 2.0
    lView.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lView.setUint16(8, 0, true); // method 0 = Store (JPEG already compressed)
    lView.setUint16(10, dosTime, true);
    lView.setUint16(12, dosDate, true);
    lView.setUint32(14, crc, true);
    lView.setUint32(18, data.length, true);
    lView.setUint32(22, data.length, true);
    lView.setUint16(26, nameBytes.length, true);
    lView.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cView = new DataView(centralHeader.buffer);
    cView.setUint32(0, 0x02014b50, true);
    cView.setUint16(4, 20, true);
    cView.setUint16(6, 20, true);
    cView.setUint16(8, 0x0800, true);
    cView.setUint16(10, 0, true);
    cView.setUint16(12, dosTime, true);
    cView.setUint16(14, dosDate, true);
    cView.setUint32(16, crc, true);
    cView.setUint32(20, data.length, true);
    cView.setUint32(24, data.length, true);
    cView.setUint16(28, nameBytes.length, true);
    cView.setUint16(30, 0, true);
    cView.setUint16(32, 0, true);
    cView.setUint16(34, 0, true);
    cView.setUint16(36, 0, true);
    cView.setUint32(38, 0, true);
    cView.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  });

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  eView.setUint32(0, 0x06054b50, true);
  eView.setUint16(4, 0, true);
  eView.setUint16(6, 0, true);
  eView.setUint16(8, entries.length, true);
  eView.setUint16(10, entries.length, true);
  eView.setUint32(12, centralSize, true);
  eView.setUint32(16, offset, true);
  eView.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const outputBuffer = new ArrayBuffer(totalLength);
  const out = new Uint8Array(outputBuffer);
  let cursor = 0;

  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);

  return new Blob([outputBuffer], { type: 'application/zip' });
};

export const downloadBlobFile = (blob: Blob, fileName: string): void => {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
};
