import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

interface DescriptorRecord {
  id: string;
  photoId: string;
  eventId: string;
  cloudinaryPublicId: string;
  imageUrl: string;
  thumbnailUrl: string;
  watermarkedUrl?: string;
  watermarkedThumbnailUrl?: string;
  fileName: string;
  faceIndex: number;
  descriptor: number[];
  confidence: number;
}

interface PendingMatchRecord {
  id: string;
  registrationId: string;
  eventId: string;
  selfieUrl?: string;
  matchedPhotoIds: string[];
  thresholdUsed: number;
  bestDistance: number | null;
  createdAtIso: string;
}

interface PendingDownloadRecord {
  id: string;
  registrationId: string;
  eventId: string;
  downloadedPhotoIds: string[];
  downloadedAtIso: string;
}

const CACHE_DIR = path.resolve(process.cwd(), '.dev-cache');
const DESCRIPTORS_FILE = path.join(CACHE_DIR, 'descriptors.json');
const PENDING_MATCHES_FILE = path.join(CACHE_DIR, 'pending-matches.json');
const PENDING_DOWNLOADS_FILE = path.join(CACHE_DIR, 'pending-downloads.json');

const ensureCacheDir = () => {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
};

const readJson = <T>(filePath: string, fallback: T): T => {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
};

const writeJson = (filePath: string, data: unknown) => {
  ensureCacheDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
};

const readBody = (req: IncomingMessage): Promise<Record<string, unknown>> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });

const sendJson = (res: ServerResponse, status: number, payload: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
};

const euclideanDistance = (a: number[], b: number[]): number => {
  if (a.length !== b.length || a.length === 0) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
};

/**
 * Vite dev-server-only middleware (`configureServer`).
 * Never included in production `vite build` output.
 * Simulates server-side descriptor isolation so unauthenticated public visitors
 * never read `photoDescriptors` directly from Firestore in local development.
 */
export const devMatchingPlugin = (): Plugin => ({
  name: 'eventframe-dev-matching-server',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = req.url || '';
      if (!url.startsWith('/__dev-matching')) {
        next();
        return;
      }

      try {
        // 1. Admin syncs indexed descriptors for an event/photo into local dev server store
        if (url === '/__dev-matching/descriptors/sync' && req.method === 'POST') {
          const body = await readBody(req);
          const eventId = String(body.eventId || '');
          const photoId = typeof body.photoId === 'string' ? body.photoId : null;
          const incoming = Array.isArray(body.descriptors)
            ? (body.descriptors as DescriptorRecord[])
            : [];

          if (!eventId) {
            sendJson(res, 400, { error: 'Missing eventId' });
            return;
          }

          const all = readJson<DescriptorRecord[]>(DESCRIPTORS_FILE, []);
          const filtered = photoId
            ? all.filter((d) => d.photoId !== photoId)
            : all.filter((d) => d.eventId !== eventId);

          writeJson(DESCRIPTORS_FILE, [...filtered, ...incoming]);
          sendJson(res, 200, { ok: true, count: incoming.length });
          return;
        }

        // 2. Admin deletes descriptors for a deleted photo
        if (
          url.startsWith('/__dev-matching/descriptors/photo/') &&
          req.method === 'DELETE'
        ) {
          const photoId = decodeURIComponent(
            url.replace('/__dev-matching/descriptors/photo/', '')
          );
          const all = readJson<DescriptorRecord[]>(DESCRIPTORS_FILE, []);
          writeJson(
            DESCRIPTORS_FILE,
            all.filter((d) => d.photoId !== photoId)
          );
          sendJson(res, 200, { ok: true });
          return;
        }

        // 3. Public visitor server-side matching endpoint (returns ONLY matched photos)
        if (url === '/__dev-matching/match' && req.method === 'POST') {
          const body = await readBody(req);
          const registrationId = String(body.registrationId || '');
          const eventId = String(body.eventId || '');
          const selfieUrl =
            typeof body.selfieUrl === 'string' && body.selfieUrl.startsWith('https://')
              ? body.selfieUrl
              : undefined;
          const threshold =
            typeof body.threshold === 'number' ? body.threshold : 0.52;
          const selfieDescriptor = Array.isArray(body.selfieDescriptor)
            ? (body.selfieDescriptor as number[])
            : [];

          if (
            !registrationId ||
            !eventId ||
            selfieDescriptor.length !== 128 ||
            selfieDescriptor.some((n) => typeof n !== 'number' || !Number.isFinite(n))
          ) {
            sendJson(res, 400, {
              error: 'Invalid registrationId, eventId, or 128-d selfieDescriptor.',
            });
            return;
          }

          const allDescriptors = readJson<DescriptorRecord[]>(DESCRIPTORS_FILE, []);
          const eventFaces = allDescriptors.filter((d) => d.eventId === eventId);

          const grouped = new Map<
            string,
            {
              photoId: string;
              eventId: string;
              imageUrl: string;
              thumbnailUrl: string;
              watermarkedUrl?: string;
              watermarkedThumbnailUrl?: string;
              isWatermarked: boolean;
              fileName: string;
              distance: number;
              confidence: number;
              matchedFacesCount: number;
            }
          >();

          for (const face of eventFaces) {
            const distance = euclideanDistance(selfieDescriptor, face.descriptor);
            if (distance > threshold) continue;

            const confidence = Math.round(
              Math.max(0, Math.min(1, 1 - distance)) * 100
            );
            const existing = grouped.get(face.photoId);
            const hasServerWatermark = Boolean(
              face.watermarkedUrl && face.watermarkedUrl.startsWith('https://')
            );

            if (!existing) {
              grouped.set(face.photoId, {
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
                confidence,
                matchedFacesCount: 1,
              });
            } else {
              existing.matchedFacesCount += 1;
              if (distance < existing.distance) {
                existing.distance = Number(distance.toFixed(4));
                existing.confidence = confidence;
              }
            }
          }

          const matches = Array.from(grouped.values()).sort(
            (a, b) => a.distance - b.distance
          );

          const pendingMatches = readJson<PendingMatchRecord[]>(
            PENDING_MATCHES_FILE,
            []
          );
          const matchRecord: PendingMatchRecord = {
            id: `dev-match-${Date.now()}`,
            registrationId,
            eventId,
            ...(selfieUrl ? { selfieUrl } : {}),
            matchedPhotoIds: matches.map((m) => m.photoId),
            thresholdUsed: threshold,
            bestDistance: matches[0]?.distance ?? null,
            createdAtIso: new Date().toISOString(),
          };
          writeJson(PENDING_MATCHES_FILE, [...pendingMatches, matchRecord]);

          sendJson(res, 200, {
            matches,
            thresholdUsed: threshold,
            matchResultId: matchRecord.id,
            mode: 'development-local',
            indexedFacesChecked: eventFaces.length,
          });
          return;
        }

        // 4. Public visitor records download log
        if (url === '/__dev-matching/download' && req.method === 'POST') {
          const body = await readBody(req);
          const registrationId = String(body.registrationId || '');
          const eventId = String(body.eventId || '');
          const downloadedPhotoIds = Array.isArray(body.downloadedPhotoIds)
            ? (body.downloadedPhotoIds as string[])
            : [];

          if (!registrationId || !eventId || downloadedPhotoIds.length === 0) {
            sendJson(res, 400, { error: 'Invalid download payload.' });
            return;
          }

          const pendingDownloads = readJson<PendingDownloadRecord[]>(
            PENDING_DOWNLOADS_FILE,
            []
          );
          const record: PendingDownloadRecord = {
            id: `dev-dl-${Date.now()}`,
            registrationId,
            eventId,
            downloadedPhotoIds,
            downloadedAtIso: new Date().toISOString(),
          };
          writeJson(PENDING_DOWNLOADS_FILE, [...pendingDownloads, record]);
          sendJson(res, 200, { ok: true, id: record.id });
          return;
        }

        // 5. Admin fetches pending visitor matches/downloads to persist into Firestore
        if (url === '/__dev-matching/pending-sync' && req.method === 'GET') {
          const matches = readJson<PendingMatchRecord[]>(PENDING_MATCHES_FILE, []);
          const downloads = readJson<PendingDownloadRecord[]>(
            PENDING_DOWNLOADS_FILE,
            []
          );
          sendJson(res, 200, { matches, downloads });
          return;
        }

        // 6. Admin acknowledges synced pending items
        if (url === '/__dev-matching/pending-sync/ack' && req.method === 'POST') {
          const body = await readBody(req);
          const matchIds = new Set(
            Array.isArray(body.matchIds) ? (body.matchIds as string[]) : []
          );
          const downloadIds = new Set(
            Array.isArray(body.downloadIds) ? (body.downloadIds as string[]) : []
          );

          const remainingMatches = readJson<PendingMatchRecord[]>(
            PENDING_MATCHES_FILE,
            []
          ).filter((m) => !matchIds.has(m.id));
          const remainingDownloads = readJson<PendingDownloadRecord[]>(
            PENDING_DOWNLOADS_FILE,
            []
          ).filter((d) => !downloadIds.has(d.id));

          writeJson(PENDING_MATCHES_FILE, remainingMatches);
          writeJson(PENDING_DOWNLOADS_FILE, remainingDownloads);
          sendJson(res, 200, { ok: true });
          return;
        }

        // 7. Purge pending dev cache records when admin deletes an attendee
        if (url === '/__dev-matching/attendee/delete' && req.method === 'POST') {
          const body = await readBody(req);
          const registrationId = String(body.registrationId || '');
          if (registrationId) {
            writeJson(
              PENDING_MATCHES_FILE,
              readJson<PendingMatchRecord[]>(PENDING_MATCHES_FILE, []).filter(
                (m) => m.registrationId !== registrationId
              )
            );
            writeJson(
              PENDING_DOWNLOADS_FILE,
              readJson<PendingDownloadRecord[]>(PENDING_DOWNLOADS_FILE, []).filter(
                (d) => d.registrationId !== registrationId
              )
            );
          }
          sendJson(res, 200, { ok: true });
          return;
        }

        sendJson(res, 404, { error: 'Unknown dev-matching route' });
      } catch (err) {
        sendJson(res, 500, {
          error: err instanceof Error ? err.message : 'Dev matching server error',
        });
      }
    });
  },
});
