import * as faceapi from '@vladmandic/face-api';
import {
  MatchedPhotoResult,
  PhotoDescriptorRecord,
} from '../types';
import {
  createDownloadLogDoc,
  fetchEventPhotoDescriptors,
  saveMatchResultDoc,
  updateRegistrationSelfiePreview,
  withTimeout,
} from './firestoreService';
import { auth } from '../config/firebase';

export const DEFAULT_MATCH_THRESHOLD =
  Number(import.meta.env.VITE_FACE_MATCH_THRESHOLD) || 0.52;

export type MatchPipelineStage =
  | 'descriptor_ready'
  | 'loading_index'
  | 'calculating_distances'
  | 'preparing_photos'
  | 'completed';

export const devMatchLog = (message: string, details?: Record<string, unknown>) => {
  if (!import.meta.env.DEV) return;
  if (details) {
    console.info(message, details);
  } else {
    console.info(message);
  }
};

export const devMatchError = (
  operation: string,
  eventId: string,
  error: unknown
) => {
  if (!import.meta.env.DEV) return;
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[MATCH] Error during ${operation}`, { eventId, error: message });
};

/**
 * Strictly true ONLY when running `vite dev` with explicit dev flag enabled.
 * Never true in production `vite build` bundles (`import.meta.env.PROD === true`).
 */
export const isDevClientMatchingAllowed = (): boolean => {
  return (
    import.meta.env.DEV === true &&
    import.meta.env.PROD !== true &&
    import.meta.env.VITE_ENABLE_DEV_CLIENT_MATCHING === 'true'
  );
};

export const getMatchingBackendUrl = (): string => {
  return (import.meta.env.VITE_MATCHING_BACKEND_URL || '').trim().replace(/\/$/, '');
};

const fetchWithTimeout = async (
  url: string,
  options: RequestInit,
  timeoutMs = 15000,
  operationLabel = 'Matching request'
): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        `${operationLabel} timed out after ${Math.round(timeoutMs / 1000)}s. Check your network connection and retry.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

export const computeEuclideanDistance = (a: number[], b: number[]): number => {
  if (a.length !== b.length || a.length === 0) {
    return Number.POSITIVE_INFINITY;
  }
  return faceapi.euclideanDistance(a, b);
};

export const distanceToConfidencePercent = (distance: number): number => {
  const clamped = Math.max(0, Math.min(1, 1 - distance));
  return Math.round(clamped * 100);
};

/**
 * Pure reusable matching utility for unit verification & shared logic.
 */
export const matchDescriptorAgainstEventFaces = (
  attendeeDescriptor: number[],
  eventFaces: PhotoDescriptorRecord[],
  eventId: string,
  threshold: number = DEFAULT_MATCH_THRESHOLD
): MatchedPhotoResult[] => {
  const groupedByPhoto = new Map<string, MatchedPhotoResult>();

  for (const face of eventFaces) {
    if (face.eventId !== eventId) continue;

    const distance = computeEuclideanDistance(attendeeDescriptor, face.descriptor);
    if (distance > threshold) continue;

    const existing = groupedByPhoto.get(face.photoId);
    if (!existing) {
      const hasServerWatermark = Boolean(
        face.watermarkedUrl && isSafeDisplayUrl(face.watermarkedUrl)
      );
      groupedByPhoto.set(face.photoId, {
        photoId: face.photoId,
        eventId: face.eventId,
        imageUrl: hasServerWatermark ? face.watermarkedUrl! : face.imageUrl,
        thumbnailUrl: hasServerWatermark
          ? face.watermarkedThumbnailUrl || face.watermarkedUrl!
          : face.thumbnailUrl || face.imageUrl,
        ...(hasServerWatermark
          ? {
              watermarkedUrl: face.watermarkedUrl,
              watermarkedThumbnailUrl:
                face.watermarkedThumbnailUrl || face.watermarkedUrl,
            }
          : {}),
        isWatermarked: hasServerWatermark,
        fileName: face.fileName,
        distance: Number(distance.toFixed(4)),
        confidence: distanceToConfidencePercent(distance),
        matchedFacesCount: 1,
      });
    } else {
      existing.matchedFacesCount += 1;
      if (distance < existing.distance) {
        existing.distance = Number(distance.toFixed(4));
        existing.confidence = distanceToConfidencePercent(distance);
      }
    }
  }

  return Array.from(groupedByPhoto.values()).sort((a, b) => a.distance - b.distance);
};

const isSafeDisplayUrl = (url: unknown): url is string => {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('/');
};

/**
 * Validates and normalizes matched photo metadata so one malformed or incomplete
 * record never breaks the rest of the gallery or leaks photos from another event.
 */
const sanitizeMatchedPhotos = (
  rawMatches: unknown[],
  expectedEventId: string
): MatchedPhotoResult[] => {
  const deduped = new Map<string, MatchedPhotoResult>();

  for (const entry of rawMatches) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<MatchedPhotoResult>;

    if (!item.photoId || typeof item.photoId !== 'string') continue;
    if (item.eventId !== expectedEventId) continue; // strict event isolation

    const imageUrl = isSafeDisplayUrl(item.imageUrl) ? item.imageUrl.trim() : '';
    const thumbnailUrl = isSafeDisplayUrl(item.thumbnailUrl)
      ? item.thumbnailUrl.trim()
      : imageUrl;
    const watermarkedUrl = isSafeDisplayUrl(item.watermarkedUrl)
      ? item.watermarkedUrl.trim()
      : undefined;
    const watermarkedThumbnailUrl = isSafeDisplayUrl(item.watermarkedThumbnailUrl)
      ? item.watermarkedThumbnailUrl.trim()
      : watermarkedUrl;

    if (!imageUrl) continue;

    const distance =
      typeof item.distance === 'number' && Number.isFinite(item.distance)
        ? Number(item.distance.toFixed(4))
        : 0.5;

    const normalized: MatchedPhotoResult = {
      photoId: item.photoId,
      eventId: expectedEventId,
      imageUrl: watermarkedUrl || imageUrl,
      thumbnailUrl: watermarkedThumbnailUrl || thumbnailUrl,
      ...(watermarkedUrl ? { watermarkedUrl, watermarkedThumbnailUrl } : {}),
      isWatermarked: Boolean(item.isWatermarked || watermarkedUrl),
      fileName:
        typeof item.fileName === 'string' && item.fileName.trim()
          ? item.fileName.trim()
          : `matched-photo-${item.photoId}.jpg`,
      distance,
      confidence:
        typeof item.confidence === 'number' && Number.isFinite(item.confidence)
          ? item.confidence
          : distanceToConfidencePercent(distance),
      matchedFacesCount:
        typeof item.matchedFacesCount === 'number' && item.matchedFacesCount > 0
          ? item.matchedFacesCount
          : 1,
    };

    const existing = deduped.get(normalized.photoId);
    if (!existing || normalized.distance < existing.distance) {
      deduped.set(normalized.photoId, normalized);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => a.distance - b.distance);
};

// ==========================================
// DEV-ONLY LOCAL MATCHING SERVER SYNC HELPERS
// ==========================================

export const syncDescriptorsToDevServer = async (params: {
  eventId: string;
  photoId?: string;
  descriptors: PhotoDescriptorRecord[];
}): Promise<void> => {
  if (!import.meta.env.DEV || !isDevClientMatchingAllowed() || getMatchingBackendUrl()) return;
  try {
    await fetchWithTimeout(
      '/__dev-matching/descriptors/sync',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
      8000,
      'Syncing descriptors to dev server'
    );
  } catch {
    // Non-fatal in dev sync
  }
};

export const removePhotoFromDevServer = async (photoId: string): Promise<void> => {
  if (!import.meta.env.DEV || !isDevClientMatchingAllowed() || getMatchingBackendUrl()) return;
  try {
    await fetchWithTimeout(
      `/__dev-matching/descriptors/photo/${encodeURIComponent(photoId)}`,
      { method: 'DELETE' },
      6000
    );
  } catch {
    // Ignore
  }
};

export const purgeDevAttendeeRecords = async (registrationId: string): Promise<void> => {
  if (!import.meta.env.DEV || !isDevClientMatchingAllowed() || getMatchingBackendUrl()) return;
  try {
    await fetchWithTimeout(
      '/__dev-matching/attendee/delete',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationId }),
      },
      6000
    );
  } catch {
    // Ignore
  }
};

/**
 * Admin-only dev helper: syncs pending visitor matches/downloads into Firestore and
 * keeps the local dev server descriptor cache hydrated with Firestore descriptors.
 */
export const reconcileDevServerWithFirestore = async (
  eventIds: string[]
): Promise<boolean> => {
  if (
    !import.meta.env.DEV ||
    !isDevClientMatchingAllowed() ||
    getMatchingBackendUrl() ||
    !auth.currentUser
  ) {
    return false;
  }

  let syncedAny = false;

  try {
    const pendingRes = await fetchWithTimeout(
      '/__dev-matching/pending-sync',
      { method: 'GET' },
      6000
    );
    if (pendingRes.ok) {
      const pending = (await pendingRes.json()) as {
        matches?: {
          id: string;
          registrationId: string;
          eventId: string;
          selfieUrl?: string;
          matchedPhotoIds: string[];
          thresholdUsed: number;
          bestDistance: number | null;
        }[];
        downloads?: {
          id: string;
          registrationId: string;
          eventId: string;
          downloadedPhotoIds: string[];
        }[];
      };

      const ackMatchIds: string[] = [];
      const ackDownloadIds: string[] = [];

      for (const m of pending.matches || []) {
        try {
          await saveMatchResultDoc({
            registrationId: m.registrationId,
            eventId: m.eventId,
            matchedPhotoIds: m.matchedPhotoIds,
            thresholdUsed: m.thresholdUsed,
            bestDistance: m.bestDistance,
            mode: 'development-local',
          });
          if (m.selfieUrl) {
            await withTimeout(
              updateRegistrationSelfiePreview(m.registrationId, m.selfieUrl),
              6000,
              'Updating selfie preview'
            );
          }
          ackMatchIds.push(m.id);
          syncedAny = true;
        } catch (err) {
          devMatchError('reconcile_match_to_firestore', m.eventId, err);
          // Only ack permanent errors, keep pending if Firestore was blocked/unavailable
          const msg = err instanceof Error ? err.message : '';
          if (!msg.includes('timed out') && !msg.includes('unreachable')) {
            ackMatchIds.push(m.id);
          }
        }
      }

      for (const d of pending.downloads || []) {
        try {
          await withTimeout(
            createDownloadLogDoc({
              registrationId: d.registrationId,
              eventId: d.eventId,
              downloadedPhotoIds: d.downloadedPhotoIds,
            }),
            8000,
            'Saving download log'
          );
          ackDownloadIds.push(d.id);
          syncedAny = true;
        } catch (err) {
          devMatchError('reconcile_download_to_firestore', d.eventId, err);
        }
      }

      if (ackMatchIds.length > 0 || ackDownloadIds.length > 0) {
        await fetchWithTimeout(
          '/__dev-matching/pending-sync/ack',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              matchIds: ackMatchIds,
              downloadIds: ackDownloadIds,
            }),
          },
          6000
        );
      }
    }

    for (const eventId of eventIds) {
      const descriptors = await withTimeout(
        fetchEventPhotoDescriptors(eventId),
        10000,
        'Fetching event descriptors'
      );
      if (descriptors.length > 0) {
        await syncDescriptorsToDevServer({ eventId, descriptors });
      }
    }
  } catch (err) {
    devMatchError('reconcile_dev_server', eventIds[0] || 'all', err);
  }

  return syncedAny;
};

// ==========================================
// PUBLIC ATTENDEE MATCHING & DOWNLOAD LOGGING
// ==========================================

export interface AttendeeMatchSearchResponse {
  matches: MatchedPhotoResult[];
  thresholdUsed: number;
  mode: 'server' | 'development-local';
  matchResultId?: string;
}

/**
 * Executes attendee photo matching with real step callbacks, timeouts, and error reporting.
 */
export const searchMatchingPhotosForAttendee = async (params: {
  registrationId: string;
  eventId: string;
  selfieDescriptor: number[];
  selfieUrl?: string;
  threshold?: number;
  onStage?: (stage: MatchPipelineStage) => void;
}): Promise<AttendeeMatchSearchResponse> => {
  const threshold = params.threshold ?? DEFAULT_MATCH_THRESHOLD;
  const backendUrl = getMatchingBackendUrl();

  try {
    params.onStage?.('descriptor_ready');
    devMatchLog('[MATCH] Selfie descriptor ready', {
      eventId: params.eventId,
      dimensions: params.selfieDescriptor.length,
    });

    params.onStage?.('loading_index');

    if (backendUrl) {
      const res = await fetchWithTimeout(
        `${backendUrl}/matchAttendeePhotos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            registrationId: params.registrationId,
            eventId: params.eventId,
            selfieDescriptor: params.selfieDescriptor,
            selfieUrl: params.selfieUrl,
            threshold,
          }),
        },
        15000,
        'Server face matching'
      );

      devMatchLog('[MATCH] Event face index loaded', { eventId: params.eventId, mode: 'server' });
      params.onStage?.('calculating_distances');

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || `Server matching request failed (HTTP ${res.status}).`
        );
      }

      devMatchLog('[MATCH] Distance calculation completed', {
        eventId: params.eventId,
        threshold,
      });

      const rawMatches = Array.isArray(data.matches) ? data.matches : [];
      devMatchLog('[MATCH] Matches identified', {
        eventId: params.eventId,
        rawCount: rawMatches.length,
      });

      params.onStage?.('preparing_photos');
      const sanitized = sanitizeMatchedPhotos(rawMatches, params.eventId);
      devMatchLog('[MATCH] Photo metadata fetched', {
        eventId: params.eventId,
        validCount: sanitized.length,
      });

      return {
        matches: sanitized,
        thresholdUsed:
          typeof data.thresholdUsed === 'number' ? data.thresholdUsed : threshold,
        mode: 'server',
        matchResultId: data.matchResultId,
      };
    }

    if (!import.meta.env.DEV || !isDevClientMatchingAllowed()) {
      throw new Error(
        'Secure matching backend is not configured. Deploy Firebase Cloud Functions and set VITE_MATCHING_BACKEND_URL.'
      );
    }

    // Call development-only local Node backend
    const devRes = await fetchWithTimeout(
      '/__dev-matching/match',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: params.registrationId,
          eventId: params.eventId,
          selfieDescriptor: params.selfieDescriptor,
          selfieUrl: params.selfieUrl,
          threshold,
        }),
      },
      15000,
      'Local development face matching'
    );

    const devData = await devRes.json().catch(() => ({}));
    if (!devRes.ok) {
      throw new Error(
        devData?.error ||
          'Local development matching server failed. Ensure Vite dev server (`npm run dev`) is running.'
      );
    }

    devMatchLog('[MATCH] Event face index loaded', {
      eventId: params.eventId,
      indexedFacesChecked: devData.indexedFacesChecked ?? 0,
      mode: 'development-local',
    });
    params.onStage?.('calculating_distances');

    devMatchLog('[MATCH] Distance calculation completed', {
      eventId: params.eventId,
      threshold,
    });

    const rawMatches = Array.isArray(devData.matches) ? devData.matches : [];
    devMatchLog('[MATCH] Matches identified', {
      eventId: params.eventId,
      rawCount: rawMatches.length,
    });

    params.onStage?.('preparing_photos');
    const sanitized = sanitizeMatchedPhotos(rawMatches, params.eventId);
    devMatchLog('[MATCH] Photo metadata fetched', {
      eventId: params.eventId,
      validCount: sanitized.length,
    });

    // Fire-and-forget Firestore reconcile so blocked Firestore (e.g. ad blocker ERR_BLOCKED_BY_CLIENT)
    // NEVER blocks rendering the visitor's matched photos!
    if (auth.currentUser && params.registrationId) {
      void reconcileDevServerWithFirestore([]).catch((err) => {
        devMatchError('background_firestore_reconcile', params.eventId, err);
      });
    }

    return {
      matches: sanitized,
      thresholdUsed:
        typeof devData.thresholdUsed === 'number' ? devData.thresholdUsed : threshold,
      mode: 'development-local',
      matchResultId: devData.matchResultId,
    };
  } catch (err) {
    devMatchError('searchMatchingPhotosForAttendee', params.eventId, err);
    throw err;
  }
};

export const recordAttendeeDownloadLog = async (params: {
  registrationId: string;
  eventId: string;
  downloadedPhotoIds: string[];
}): Promise<void> => {
  const backendUrl = getMatchingBackendUrl();
  if (backendUrl) {
    await fetchWithTimeout(
      `${backendUrl}/recordAttendeeDownload`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
      10000,
      'Recording download log'
    );
    return;
  }

  if (import.meta.env.DEV && isDevClientMatchingAllowed()) {
    await fetchWithTimeout(
      '/__dev-matching/download',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
      8000,
      'Recording dev download log'
    );
    if (auth.currentUser) {
      void reconcileDevServerWithFirestore([]).catch(() => {});
    }
  }
};
