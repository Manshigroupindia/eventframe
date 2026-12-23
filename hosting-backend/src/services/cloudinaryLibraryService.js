'use strict';

const config = require('../config/env');

const CACHE_TTL_MS = 120 * 1000;
const DELETE_CHUNK_SIZE = 25; // Kept compact for clean query-string length & well within Cloudinary max 100

// In-memory TTL cache keyed by cloudName to avoid repeated Admin API calls
const libraryCache = new Map();

const assertCloudinaryCredentials = () => {
  if (!config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    const err = new Error(
      'Cloudinary server credentials are not configured (CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET).'
    );
    err.statusCode = 503;
    throw err;
  }
};

const getBasicAuthHeader = () =>
  `Basic ${Buffer.from(
    `${config.cloudinaryApiKey}:${config.cloudinaryApiSecret}`,
    'utf8'
  ).toString('base64')}`;

const deriveFolderFromPublicId = (publicId) => {
  const idx = String(publicId || '').lastIndexOf('/');
  return idx > 0 ? String(publicId).slice(0, idx) : '';
};

const deriveFileNameFromAsset = (res) => {
  const displayName =
    typeof res.display_name === 'string' && res.display_name.trim()
      ? res.display_name.trim()
      : '';
  const publicId = String(res.public_id || '');
  const base = displayName || publicId.split('/').pop() || publicId || 'asset';
  const format = typeof res.format === 'string' && res.format.trim() ? res.format.trim() : '';
  if (format && !base.toLowerCase().endsWith(`.${format.toLowerCase()}`)) {
    return `${base}.${format}`;
  }
  return base;
};

const buildThumbnailUrl = (secureUrl) => {
  if (typeof secureUrl !== 'string' || !secureUrl.includes('/image/upload/')) {
    return secureUrl || '';
  }
  return secureUrl.replace(
    '/image/upload/',
    '/image/upload/w_400,c_limit,q_auto,f_auto/'
  );
};

/**
 * Strips version/transform segments from a Cloudinary upload URL so canonical
 * URL matching remains reliable regardless of delivery transformations.
 */
const normalizeCloudinaryUploadUrl = (url) => {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim().replace(/^http:\/\//i, 'https://');
  const marker = '/image/upload/';
  const idx = trimmed.indexOf(marker);
  if (idx < 0) return trimmed;
  const tail = trimmed.slice(idx + marker.length).split('?')[0];
  const segments = tail.split('/').filter(Boolean);
  const versionIdx = segments.findIndex((seg) => /^v\d+$/.test(seg));
  const assetPath =
    versionIdx >= 0 ? segments.slice(versionIdx + 1).join('/') : segments[segments.length - 1] || '';
  return `${trimmed.slice(0, idx + marker.length)}${assetPath}`.toLowerCase();
};

const stripPublicIdExtension = (publicId) =>
  String(publicId || '').replace(/\.[^/.]+$/, '').trim().toLowerCase();

/**
 * Fetches ALL image assets (`resource_type=image&type=upload`) from Cloudinary
 * Admin API using `next_cursor` until every page has been retrieved.
 */
const fetchAllCloudinaryImages = async ({ fetchFn = fetch, forceRefresh = false } = {}) => {
  assertCloudinaryCredentials();

  const cacheKey = config.cloudinaryCloudName;
  const cached = libraryCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { assets: cached.assets, cachedAt: cached.cachedAtIso };
  }

  const allResources = [];
  let nextCursor = null;
  let pageCount = 0;
  const maxPages = 100; // Supports up to 50,000 image assets cleanly

  do {
    pageCount += 1;
    const params = new URLSearchParams({
      max_results: '500',
      direction: 'desc',
    });
    if (nextCursor) {
      params.set('next_cursor', nextCursor);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let res;
    let data = {};

    try {
      res = await fetchFn(
        `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/resources/image/upload?${params.toString()}`,
        {
          method: 'GET',
          headers: {
            Authorization: getBasicAuthHeader(),
          },
          signal: controller.signal,
        }
      );
      data = await res.json().catch(() => ({}));
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const timeoutErr = new Error('Cloudinary Admin API listing request timed out.');
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const message =
        (data && data.error && data.error.message) ||
        `Cloudinary Admin API failed (HTTP ${res.status}).`;
      const err = new Error(message);
      err.statusCode = res.status === 401 || res.status === 403 ? 502 : res.status;
      throw err;
    }

    const batch = Array.isArray(data.resources) ? data.resources : [];
    for (const item of batch) {
      const publicId = String(item.public_id || '');
      if (!publicId) continue;
      const secureUrl = String(item.secure_url || item.url || '').replace(
        /^http:\/\//i,
        'https://'
      );
      const originalUrl = String(item.url || secureUrl);
      const folder =
        typeof item.asset_folder === 'string' && item.asset_folder.trim()
          ? item.asset_folder.trim()
          : typeof item.folder === 'string' && item.folder.trim()
            ? item.folder.trim()
            : deriveFolderFromPublicId(publicId);

      allResources.push({
        assetId: String(item.asset_id || ''),
        publicId,
        fileName: deriveFileNameFromAsset(item),
        format: String(item.format || ''),
        width: typeof item.width === 'number' ? item.width : 0,
        height: typeof item.height === 'number' ? item.height : 0,
        bytes: typeof item.bytes === 'number' ? item.bytes : 0,
        folder,
        createdAt: String(item.created_at || ''),
        originalUrl,
        secureUrl,
        thumbnailUrl: buildThumbnailUrl(secureUrl),
      });
    }

    nextCursor =
      typeof data.next_cursor === 'string' && data.next_cursor.trim()
        ? data.next_cursor.trim()
        : null;
  } while (nextCursor && pageCount < maxPages);

  const cachedAtIso = new Date().toISOString();
  libraryCache.set(cacheKey, {
    assets: allResources,
    fetchedAt: Date.now(),
    cachedAtIso,
  });

  return { assets: allResources, cachedAt: cachedAtIso };
};

const invalidateCloudinaryLibraryCache = () => {
  libraryCache.delete(config.cloudinaryCloudName);
};

/**
 * Loads Firestore `photos` and `events` to identify which Cloudinary assets
 * belong to EventFrame events by public ID, asset ID, or normalized URL.
 */
const buildEventPhotoLinkIndex = async (db) => {
  const byPublicId = new Map();
  const byAssetId = new Map();
  const byUrl = new Map();
  const eventTitleMap = new Map();
  let totalFirestorePhotos = 0;
  let firestoreLinkAvailable = false;

  if (!db) {
    return {
      byPublicId,
      byAssetId,
      byUrl,
      eventTitleMap,
      totalFirestorePhotos,
      firestoreLinkAvailable,
    };
  }

  let eventsSnap;
  let photosSnap;
  let timer;

  try {
    [eventsSnap, photosSnap] = await Promise.race([
      Promise.all([db.collection('events').get(), db.collection('photos').get()]),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Firestore link index lookup timed out after 4s.')),
          4000
        );
      }),
    ]);
    firestoreLinkAvailable = true;
  } catch (err) {
    console.warn(
      '[CLOUDINARY_LIBRARY] Firestore link lookup unavailable, protecting event folder paths by default:',
      err instanceof Error ? err.message : String(err)
    );
    return {
      byPublicId,
      byAssetId,
      byUrl,
      eventTitleMap,
      totalFirestorePhotos,
      firestoreLinkAvailable: false,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }

  for (const evDoc of eventsSnap.docs) {
    const ev = evDoc.data() || {};
    eventTitleMap.set(evDoc.id, String(ev.title || evDoc.id));
  }

  totalFirestorePhotos = photosSnap.docs.length;

  for (const pDoc of photosSnap.docs) {
    const p = pDoc.data() || {};
    const eventId = String(p.eventId || '');
    const linkInfo = {
      photoDocId: pDoc.id,
      eventId,
      eventTitle: eventTitleMap.get(eventId) || eventId || 'EventFrame Event',
      cloudinaryPublicId: String(p.cloudinaryPublicId || ''),
    };

    if (p.cloudinaryPublicId) {
      const pid = String(p.cloudinaryPublicId).trim();
      byPublicId.set(pid, linkInfo);
      byPublicId.set(stripPublicIdExtension(pid), linkInfo);
    }
    if (p.cloudinaryAssetId || p.assetId) {
      byAssetId.set(String(p.cloudinaryAssetId || p.assetId).trim(), linkInfo);
    }
    for (const candidateUrl of [p.imageUrl, p.watermarkedUrl]) {
      if (typeof candidateUrl === 'string' && candidateUrl.trim()) {
        const norm = normalizeCloudinaryUploadUrl(candidateUrl);
        if (norm) byUrl.set(norm, linkInfo);
      }
    }
  }

  return {
    byPublicId,
    byAssetId,
    byUrl,
    eventTitleMap,
    totalFirestorePhotos,
    firestoreLinkAvailable,
  };
};

const resolveAssetEventLink = (asset, linkIndex) => {
  const pid = String(asset.publicId || '').trim();
  const assetId = String(asset.assetId || '').trim();
  const normUrl = normalizeCloudinaryUploadUrl(asset.secureUrl || asset.originalUrl);

  const match =
    linkIndex.byPublicId.get(pid) ||
    linkIndex.byPublicId.get(stripPublicIdExtension(pid)) ||
    (assetId ? linkIndex.byAssetId.get(assetId) : undefined) ||
    (normUrl ? linkIndex.byUrl.get(normUrl) : undefined);

  if (match) {
    return {
      linkedToEvent: true,
      linkStatus: 'Linked to Event',
      linkedEventId: match.eventId || null,
      linkedEventName: match.eventTitle || null,
      linkedPhotoId: match.photoDocId || null,
    };
  }

  // Additional safety guard: if asset lives inside an event upload path (`eventframe/events/<eventId>/...`)
  // while Firestore migration/sync is incomplete, treat it as linked so event photos remain protected.
  const eventPathMatch = pid.match(/^eventframe\/events\/([^/]+)\//i);
  if (eventPathMatch) {
    const folderEventId = eventPathMatch[1];
    const folderEventName = linkIndex.eventTitleMap.get(folderEventId) || null;
    if (folderEventName || linkIndex.totalFirestorePhotos === 0) {
      return {
        linkedToEvent: true,
        linkStatus: 'Linked to Event',
        linkedEventId: folderEventId,
        linkedEventName: folderEventName || `Event (${folderEventId})`,
        linkedPhotoId: null,
      };
    }
  }

  return {
    linkedToEvent: false,
    linkStatus: 'Not Linked to Any Event',
    linkedEventId: null,
    linkedEventName: null,
    linkedPhotoId: null,
  };
};

/**
 * Fetches, enriches with EventFrame link metadata, filters, sorts, and paginates
 * Cloudinary image assets.
 */
const listCloudinaryMediaService = async ({
  db,
  fetchFn = fetch,
  page = 1,
  pageSize = 48,
  search = '',
  folder = '__all__',
  sort = 'newest',
  linkFilter = 'all',
  refresh = false,
}) => {
  const [{ assets, cachedAt }, linkIndex] = await Promise.all([
    fetchAllCloudinaryImages({ fetchFn, forceRefresh: Boolean(refresh) }),
    buildEventPhotoLinkIndex(db),
  ]);

  const enriched = assets.map((asset) => ({
    ...asset,
    ...resolveAssetEventLink(asset, linkIndex),
  }));

  let linkedCount = 0;
  let unlinkedCount = 0;
  const folderCountsMap = new Map();

  for (const item of enriched) {
    if (item.linkedToEvent) linkedCount += 1;
    else unlinkedCount += 1;
    const folderKey = item.folder || '__root__';
    folderCountsMap.set(folderKey, (folderCountsMap.get(folderKey) || 0) + 1);
  }

  const folders = Array.from(folderCountsMap.entries())
    .map(([name, count]) => ({
      value: name,
      label: name === '__root__' ? '/ (Root Folder)' : name,
      count,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const cleanSearch = String(search || '').trim().toLowerCase();
  const cleanFolder = String(folder || '__all__').trim();

  const filtered = enriched.filter((item) => {
    if (cleanFolder !== '__all__') {
      const itemFolder = item.folder || '__root__';
      if (itemFolder !== cleanFolder) return false;
    }

    if (linkFilter === 'linked' && !item.linkedToEvent) return false;
    if (linkFilter === 'unlinked' && item.linkedToEvent) return false;

    if (cleanSearch) {
      const haystack = [
        item.fileName,
        item.publicId,
        item.assetId,
        item.folder,
        item.linkedEventName || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(cleanSearch)) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    const timeA = Date.parse(a.createdAt || '') || 0;
    const timeB = Date.parse(b.createdAt || '') || 0;
    return sort === 'oldest' ? timeA - timeB : timeB - timeA;
  });

  const parsedPageSize = Math.max(1, Math.min(100, Number(pageSize) || 48));
  const totalPages = Math.max(1, Math.ceil(filtered.length / parsedPageSize));
  const parsedPage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const startIdx = (parsedPage - 1) * parsedPageSize;
  const pageItems = filtered.slice(startIdx, startIdx + parsedPageSize);

  return {
    items: pageItems,
    page: parsedPage,
    pageSize: parsedPageSize,
    totalCount: enriched.length,
    filteredCount: filtered.length,
    totalPages,
    linkedCount,
    unlinkedCount,
    folders,
    allMatchingAssets: filtered.map((item) => ({
      publicId: item.publicId,
      assetId: item.assetId,
      fileName: item.fileName,
      linkedToEvent: item.linkedToEvent,
      linkedEventName: item.linkedEventName,
    })),
    cacheUpdatedAt: cachedAt,
  };
};

/**
 * Deletes explicitly selected Cloudinary assets in chunks via Admin API
 * `delete_resources`, keeps Firestore `photos`/`photoDescriptors` consistent
 * while preserving events, registrations, and download history, and records an
 * audit log per asset in `cloudinaryAuditLogs`.
 */
const bulkDeleteCloudinaryMediaService = async ({
  db,
  serverTimestamp,
  adminUser,
  assets,
  confirmText,
  allowLinkedDeletion = false,
  fetchFn = fetch,
}) => {
  assertCloudinaryCredentials();

  if (String(confirmText || '').trim() !== 'DELETE') {
    const err = new Error('Explicit DELETE confirmation text is required.');
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(assets) || assets.length === 0 || assets.length > 500) {
    const err = new Error('Select between 1 and 500 assets to delete.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedAssets = [];
  const seenPublicIds = new Set();

  for (const raw of assets) {
    const publicId =
      typeof raw === 'string'
        ? raw.trim()
        : raw && typeof raw.publicId === 'string'
          ? raw.publicId.trim()
          : '';
    if (!publicId || seenPublicIds.has(publicId)) continue;
    seenPublicIds.add(publicId);
    normalizedAssets.push({
      publicId,
      assetId: raw && typeof raw.assetId === 'string' ? raw.assetId.trim() : '',
      fileName:
        raw && typeof raw.fileName === 'string' && raw.fileName.trim()
          ? raw.fileName.trim()
          : publicId.split('/').pop() || publicId,
      secureUrl: raw && typeof raw.secureUrl === 'string' ? raw.secureUrl.trim() : '',
    });
  }

  if (normalizedAssets.length === 0) {
    const err = new Error('No valid Cloudinary public IDs supplied.');
    err.statusCode = 400;
    throw err;
  }

  const linkIndex = await buildEventPhotoLinkIndex(db);
  const inspectedAssets = normalizedAssets.map((item) => ({
    ...item,
    ...resolveAssetEventLink(item, linkIndex),
  }));

  const linkedAssets = inspectedAssets.filter((item) => item.linkedToEvent);
  if (linkedAssets.length > 0 && allowLinkedDeletion !== true) {
    const err = new Error(
      `${linkedAssets.length} selected asset(s) are linked to EventFrame events and are protected by default. Confirm linked-photo deletion explicitly or exclude them.`
    );
    err.statusCode = 403;
    err.linkedAssets = linkedAssets.map((item) => ({
      publicId: item.publicId,
      fileName: item.fileName,
      linkedEventName: item.linkedEventName,
    }));
    throw err;
  }

  // Delete in chunks via Cloudinary Admin API (`DELETE /resources/image/upload`)
  const cloudStatusByPublicId = new Map();

  for (let i = 0; i < inspectedAssets.length; i += DELETE_CHUNK_SIZE) {
    const chunk = inspectedAssets.slice(i, i + DELETE_CHUNK_SIZE);
    const params = new URLSearchParams();
    for (const item of chunk) {
      params.append('public_ids[]', item.publicId);
    }
    params.set('invalidate', 'true');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let res;
    let data = {};

    try {
      res = await fetchFn(
        `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/resources/image/upload?${params.toString()}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: getBasicAuthHeader(),
          },
          signal: controller.signal,
        }
      );
      data = await res.json().catch(() => ({}));
    } catch (err) {
      const msg =
        err && err.name === 'AbortError'
          ? 'Cloudinary delete_resources timed out.'
          : err instanceof Error
            ? err.message
            : 'Cloudinary deletion request failed.';
      for (const item of chunk) {
        cloudStatusByPublicId.set(item.publicId, { status: 'failed', error: msg });
      }
      continue;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const msg =
        (data && data.error && data.error.message) ||
        `Cloudinary delete_resources failed (HTTP ${res.status}).`;
      for (const item of chunk) {
        cloudStatusByPublicId.set(item.publicId, { status: 'failed', error: msg });
      }
      continue;
    }

    const deletedMap = data && typeof data.deleted === 'object' ? data.deleted : {};
    for (const item of chunk) {
      const outcome = deletedMap[item.publicId];
      if (outcome === 'deleted' || outcome === 'not_found') {
        cloudStatusByPublicId.set(item.publicId, { status: outcome });
      } else {
        cloudStatusByPublicId.set(item.publicId, {
          status: 'failed',
          error: outcome ? `Cloudinary status: ${outcome}` : 'Asset not returned by delete_resources.',
        });
      }
    }
  }

  let deletedCount = 0;
  let notFoundCount = 0;
  let failedCount = 0;
  let firestorePhotosRemoved = 0;
  const results = [];

  for (const item of inspectedAssets) {
    const cloudOutcome = cloudStatusByPublicId.get(item.publicId) || {
      status: 'failed',
      error: 'Unknown deletion outcome.',
    };
    const isRemoved = cloudOutcome.status === 'deleted' || cloudOutcome.status === 'not_found';

    if (cloudOutcome.status === 'deleted') deletedCount += 1;
    else if (cloudOutcome.status === 'not_found') notFoundCount += 1;
    else failedCount += 1;

    let firestoreRemovedForAsset = false;

    if (isRemoved && db) {
      // Remove matching photo records + descriptors only; NEVER delete events, registrations, or downloadLogs.
      try {
        const matchedPhotoIds = new Set();
        if (item.linkedPhotoId) matchedPhotoIds.add(item.linkedPhotoId);

        const byPubSnap = await db
          .collection('photos')
          .where('cloudinaryPublicId', '==', item.publicId)
          .get();
        for (const docSnap of byPubSnap.docs) {
          matchedPhotoIds.add(docSnap.id);
        }

        for (const photoId of matchedPhotoIds) {
          const descSnap = await db
            .collection('photoDescriptors')
            .where('photoId', '==', photoId)
            .get();
          for (const d of descSnap.docs) {
            await d.ref.delete();
          }
          await db.collection('photos').doc(photoId).delete();
          firestorePhotosRemoved += 1;
          firestoreRemovedForAsset = true;
        }
      } catch (fsErr) {
        console.error('[CLOUDINARY_LIBRARY] Firestore photo sync failed:', {
          publicId: item.publicId,
          message: fsErr instanceof Error ? fsErr.message : String(fsErr),
        });
      }
    }

    // Write immutable audit record in Firestore `cloudinaryAuditLogs`
    if (db) {
      try {
        await db.collection('cloudinaryAuditLogs').add({
          adminUid: (adminUser && adminUser.uid) || '',
          adminEmail: (adminUser && adminUser.email) || '',
          publicId: item.publicId,
          assetId: item.assetId || '',
          fileName: item.fileName,
          linkedToEvent: Boolean(item.linkedToEvent),
          linkedEventId: item.linkedEventId || null,
          linkedEventName: item.linkedEventName || null,
          result: cloudOutcome.status,
          ...(cloudOutcome.error ? { error: cloudOutcome.error } : {}),
          firestorePhotoRemoved: firestoreRemovedForAsset,
          deletedAt: serverTimestamp(),
        });
      } catch (auditErr) {
        console.error('[CLOUDINARY_LIBRARY] Failed to write audit log:', {
          publicId: item.publicId,
          message: auditErr instanceof Error ? auditErr.message : String(auditErr),
        });
      }
    }

    results.push({
      publicId: item.publicId,
      assetId: item.assetId,
      fileName: item.fileName,
      linkedToEvent: Boolean(item.linkedToEvent),
      linkedEventName: item.linkedEventName,
      status: cloudOutcome.status,
      firestorePhotoRemoved: firestoreRemovedForAsset,
      ...(cloudOutcome.error ? { error: cloudOutcome.error } : {}),
    });
  }

  invalidateCloudinaryLibraryCache();

  return {
    ok: failedCount === 0,
    deletedCount,
    notFoundCount,
    failedCount,
    firestorePhotosRemoved,
    results,
  };
};

const formatAuditTimestamp = (value) => {
  if (!value) return 'Just now';
  if (typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return 'Just now';
};

const listCloudinaryAuditLogsService = async ({ db, limitCount = 30 }) => {
  const clampedLimit = Math.max(1, Math.min(100, Number(limitCount) || 30));
  const col = db.collection('cloudinaryAuditLogs');
  let timer;
  let snap;

  try {
    const queryPromise =
      typeof col.orderBy === 'function'
        ? col.orderBy('deletedAt', 'desc').limit(clampedLimit).get()
        : col.get();

    snap = await Promise.race([
      queryPromise,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Audit log query timed out after 4s.')),
          4000
        );
      }),
    ]);
  } catch (err) {
    console.warn(
      '[CLOUDINARY_LIBRARY] Audit log query unavailable:',
      err instanceof Error ? err.message : String(err)
    );
    return { items: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }

  const items = snap.docs.slice(0, clampedLimit).map((docSnap) => {
    const d = docSnap.data() || {};
    return {
      id: docSnap.id,
      adminUid: String(d.adminUid || ''),
      adminEmail: String(d.adminEmail || ''),
      publicId: String(d.publicId || ''),
      assetId: String(d.assetId || ''),
      fileName: String(d.fileName || ''),
      linkedToEvent: Boolean(d.linkedToEvent),
      linkedEventId: d.linkedEventId ? String(d.linkedEventId) : null,
      linkedEventName: d.linkedEventName ? String(d.linkedEventName) : null,
      result: String(d.result || 'deleted'),
      error: d.error ? String(d.error) : undefined,
      firestorePhotoRemoved: Boolean(d.firestorePhotoRemoved),
      deletedAt: formatAuditTimestamp(d.deletedAt),
    };
  });

  return { items };
};

module.exports = {
  DELETE_CHUNK_SIZE,
  normalizeCloudinaryUploadUrl,
  fetchAllCloudinaryImages,
  invalidateCloudinaryLibraryCache,
  listCloudinaryMediaService,
  bulkDeleteCloudinaryMediaService,
  listCloudinaryAuditLogsService,
};
