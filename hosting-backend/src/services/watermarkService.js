'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('../config/env');
const { signCloudinaryParams } = require('./cloudinaryService');

const WATERMARK_ASSET_PATH = path.resolve(__dirname, '../../assets/sticker.png');

const formatOverlayLayerId = (publicId) =>
  String(publicId || config.watermarkPublicId)
    .trim()
    .replace(/\//g, ':');

const isPngFileName = (fileName) =>
  typeof fileName === 'string' && /\.png$/i.test(fileName.trim());

/**
 * Builds Cloudinary overlay transformation strings preserving sticker.png's
 * exact aspect ratio and transparency in the bottom-right corner (~21% width
 * of full canvas = ~19.6% visible badge width across portrait, landscape, square).
 */
const buildCloudinaryWatermarkTransforms = ({
  watermarkPublicId = config.watermarkPublicId,
  preservePng = false,
} = {}) => {
  const layerId = formatOverlayLayerId(watermarkPublicId);
  const overlaySegment = `a_exif/l_${layerId}/c_scale,fl_relative,w_0.21/fl_layer_apply,fl_relative,g_south_east,x_0.015,y_0`;
  const fullFormat = preservePng ? 'q_auto:best,f_png' : 'q_92,f_jpg';

  return {
    fullResTransform: `${overlaySegment}/${fullFormat}`,
    thumbnailTransform: `${overlaySegment}/w_640,c_limit,q_auto,f_auto`,
  };
};

const buildDerivedUrlFromOriginal = (originalUrl, transform) => {
  if (typeof originalUrl !== 'string' || !originalUrl.includes('/image/upload/')) {
    return '';
  }
  return originalUrl.replace('/image/upload/', `/image/upload/${transform}/`);
};

const assertCloudinaryCredentials = () => {
  if (!config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    const err = new Error(
      'Cloudinary server credentials are not configured (CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET).'
    );
    err.statusCode = 503;
    throw err;
  }
};

/**
 * Ensures the exact Deven Jha Productions PNG (`assets/sticker.png`) exists
 * on Cloudinary under `config.watermarkPublicId` without modifying or recreating it.
 */
const ensureWatermarkAssetService = async ({
  db,
  serverTimestamp,
  fetchFn = fetch,
  forceCheck = false,
}) => {
  assertCloudinaryCredentials();

  const targetPublicId = config.watermarkPublicId;
  const brandingRef = db.collection('settings').doc('watermarkBranding');

  if (!forceCheck) {
    const snap = await brandingRef.get().catch(() => null);
    const cached = snap && snap.exists ? snap.data() || {} : null;
    if (
      cached &&
      cached.watermarkPublicId === targetPublicId &&
      cached.watermarkVersion === config.watermarkVersion &&
      cached.verified === true &&
      typeof cached.watermarkAssetUrl === 'string' &&
      cached.watermarkAssetUrl.startsWith('https://')
    ) {
      return {
        ok: true,
        alreadyPresent: true,
        watermarkPublicId: targetPublicId,
        watermarkAssetUrl: cached.watermarkAssetUrl,
      };
    }
  }

  if (!fs.existsSync(WATERMARK_ASSET_PATH)) {
    const err = new Error('Watermark asset sticker.png is missing from backend assets.');
    err.statusCode = 500;
    throw err;
  }

  const assetBuffer = fs.readFileSync(WATERMARK_ASSET_PATH);
  const timestamp = Math.floor(Date.now() / 1000);
  const signParams = {
    invalidate: 'false',
    overwrite: 'false',
    public_id: targetPublicId,
    timestamp: String(timestamp),
    unique_filename: 'false',
  };
  const signature = signCloudinaryParams(signParams, config.cloudinaryApiSecret);

  const form = new FormData();
  form.append('file', new Blob([assetBuffer], { type: 'image/png' }), 'sticker.png');
  form.append('public_id', targetPublicId);
  form.append('overwrite', 'false');
  form.append('unique_filename', 'false');
  form.append('invalidate', 'false');
  form.append('timestamp', String(timestamp));
  form.append('api_key', config.cloudinaryApiKey);
  form.append('signature', signature);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const uploadRes = await fetchFn(
      `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/image/upload`,
      {
        method: 'POST',
        body: form,
        signal: controller.signal,
      }
    );

    const data = await uploadRes.json().catch(() => ({}));
    if (!uploadRes.ok || !data.secure_url) {
      const msg =
        (data && data.error && data.error.message) ||
        `Failed to ensure watermark asset on Cloudinary (HTTP ${uploadRes.status}).`;
      const err = new Error(msg);
      err.statusCode = 502;
      throw err;
    }

    const secureAssetUrl = String(data.secure_url).replace(/^http:\/\//i, 'https://');
    await brandingRef.set(
      {
        watermarkPublicId: String(data.public_id || targetPublicId),
        watermarkAssetUrl: secureAssetUrl,
        watermarkVersion: config.watermarkVersion,
        verified: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return {
      ok: true,
      alreadyPresent: false,
      watermarkPublicId: String(data.public_id || targetPublicId),
      watermarkAssetUrl: secureAssetUrl,
    };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      const timeoutErr = new Error('Watermark asset upload to Cloudinary timed out.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const isPhotoAlreadyWatermarked = (photoData) =>
  Boolean(
    photoData &&
      photoData.watermarkStatus === 'completed' &&
      photoData.watermarkVersion === config.watermarkVersion &&
      typeof photoData.watermarkedUrl === 'string' &&
      photoData.watermarkedUrl.startsWith('https://')
  );

/**
 * Generates derived watermarked URLs via Cloudinary signed `/image/explicit`
 * without altering or overwriting the original asset used by face recognition.
 */
const applyWatermarkToPhotoService = async ({
  db,
  serverTimestamp,
  photoId,
  force = false,
  skipAssetEnsure = false,
  fetchFn = fetch,
}) => {
  if (typeof photoId !== 'string' || !photoId.trim()) {
    const err = new Error('Missing photoId');
    err.statusCode = 400;
    throw err;
  }

  assertCloudinaryCredentials();

  const cleanPhotoId = photoId.trim();
  const photoRef = db.collection('photos').doc(cleanPhotoId);
  const photoSnap = await photoRef.get();

  if (!photoSnap.exists) {
    const err = new Error('Photo record not found.');
    err.statusCode = 404;
    throw err;
  }

  const photoData = photoSnap.data() || {};
  if (!force && isPhotoAlreadyWatermarked(photoData)) {
    return {
      ok: true,
      skipped: true,
      photoId: cleanPhotoId,
      eventId: String(photoData.eventId || ''),
      watermarkStatus: 'completed',
      watermarkedUrl: photoData.watermarkedUrl,
      watermarkedThumbnailUrl:
        photoData.watermarkedThumbnailUrl || photoData.watermarkedUrl,
      watermarkVersion: photoData.watermarkVersion,
    };
  }

  if (!photoData.cloudinaryPublicId || typeof photoData.cloudinaryPublicId !== 'string') {
    const err = new Error('Photo is missing cloudinaryPublicId.');
    err.statusCode = 400;
    throw err;
  }

  await photoRef.update({
    watermarkStatus: 'processing',
    watermarkError: '',
  });

  try {
    if (!skipAssetEnsure) {
      await ensureWatermarkAssetService({ db, serverTimestamp, fetchFn });
    }

    const preservePng = isPngFileName(photoData.fileName);
    const { fullResTransform, thumbnailTransform } = buildCloudinaryWatermarkTransforms({
      watermarkPublicId: config.watermarkPublicId,
      preservePng,
    });

    const timestamp = Math.floor(Date.now() / 1000);
    const eagerSpec = `${fullResTransform}|${thumbnailTransform}`;
    const explicitParams = {
      eager: eagerSpec,
      eager_async: 'false',
      public_id: photoData.cloudinaryPublicId,
      timestamp: String(timestamp),
      type: 'upload',
    };
    const signature = signCloudinaryParams(explicitParams, config.cloudinaryApiSecret);

    const body = new URLSearchParams({
      ...explicitParams,
      api_key: config.cloudinaryApiKey,
      signature,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    let data = {};
    let explicitOk = false;
    let explicitStatus = 500;

    try {
      const cloudRes = await fetchFn(
        `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/image/explicit`,
        {
          method: 'POST',
          body,
          signal: controller.signal,
        }
      );
      explicitOk = cloudRes.ok;
      explicitStatus = cloudRes.status;
      data = await cloudRes.json().catch(() => ({}));
    } finally {
      clearTimeout(timer);
    }

    if (!explicitOk) {
      const reason =
        (data && data.error && data.error.message) ||
        `Cloudinary watermark derivation failed (HTTP ${explicitStatus}).`;
      const err = new Error(reason);
      err.statusCode = 502;
      throw err;
    }

    const eagerList = Array.isArray(data.eager) ? data.eager : [];
    const eagerFull = eagerList[0] && eagerList[0].secure_url
      ? String(eagerList[0].secure_url).replace(/^http:\/\//i, 'https://')
      : buildDerivedUrlFromOriginal(photoData.imageUrl, fullResTransform);
    const eagerThumb = eagerList[1] && eagerList[1].secure_url
      ? String(eagerList[1].secure_url).replace(/^http:\/\//i, 'https://')
      : buildDerivedUrlFromOriginal(photoData.imageUrl, thumbnailTransform);

    if (!eagerFull || !eagerFull.startsWith('https://')) {
      const err = new Error('Cloudinary did not return a valid watermarked image URL.');
      err.statusCode = 502;
      throw err;
    }

    const finalThumb = eagerThumb || eagerFull;

    // Update existing `photos` doc in place (original `imageUrl` untouched!)
    await photoRef.update({
      watermarkedUrl: eagerFull,
      watermarkedThumbnailUrl: finalThumb,
      watermarkStatus: 'completed',
      watermarkError: '',
      watermarkVersion: config.watermarkVersion,
      watermarkedAt: serverTimestamp(),
    });

    // Propagate watermarked delivery URLs onto existing `photoDescriptors` for this photo
    const descSnap = await db
      .collection('photoDescriptors')
      .where('photoId', '==', cleanPhotoId)
      .get();

    if (descSnap.docs.length > 0) {
      await Promise.all(
        descSnap.docs.map((d) =>
          d.ref.update({
            watermarkedUrl: eagerFull,
            watermarkedThumbnailUrl: finalThumb,
            watermarkVersion: config.watermarkVersion,
          })
        )
      );
    }

    return {
      ok: true,
      skipped: false,
      photoId: cleanPhotoId,
      eventId: String(photoData.eventId || ''),
      watermarkStatus: 'completed',
      watermarkedUrl: eagerFull,
      watermarkedThumbnailUrl: finalThumb,
      watermarkVersion: config.watermarkVersion,
    };
  } catch (err) {
    const safeMsg =
      err instanceof Error ? err.message.slice(0, 300) : 'Watermark generation failed.';
    await photoRef
      .update({
        watermarkStatus: 'failed',
        watermarkError: safeMsg,
      })
      .catch(() => {});
    throw err;
  }
};

/**
 * Safely processes previously uploaded photos in bounded batches so existing
 * photos receive derived watermarks without duplicates or timeouts.
 */
const backfillWatermarksService = async ({
  db,
  serverTimestamp,
  eventId,
  batchSize = 10,
  includeFailed = true,
  fetchFn = fetch,
}) => {
  assertCloudinaryCredentials();

  const parsedBatch = Number(batchSize);
  const clampedBatch = Number.isFinite(parsedBatch)
    ? Math.max(1, Math.min(25, Math.floor(parsedBatch)))
    : 10;

  const cleanEventId = typeof eventId === 'string' && eventId.trim() ? eventId.trim() : '';

  const photosSnap = cleanEventId
    ? await db.collection('photos').where('eventId', '==', cleanEventId).get()
    : await db.collection('photos').get();

  let skippedAlreadyWatermarked = 0;
  const candidates = [];

  for (const docSnap of photosSnap.docs) {
    const data = docSnap.data() || {};
    if (isPhotoAlreadyWatermarked(data)) {
      skippedAlreadyWatermarked += 1;
      continue;
    }
    if (!includeFailed && data.watermarkStatus === 'failed') {
      continue;
    }
    candidates.push({
      id: docSnap.id,
      eventId: String(data.eventId || ''),
      fileName: String(data.fileName || ''),
    });
  }

  const batch = candidates.slice(0, clampedBatch);
  if (batch.length > 0) {
    await ensureWatermarkAssetService({ db, serverTimestamp, fetchFn });
  }

  const results = [];
  let completedCount = 0;
  let failedCount = 0;

  for (const item of batch) {
    try {
      const outcome = await applyWatermarkToPhotoService({
        db,
        serverTimestamp,
        photoId: item.id,
        force: includeFailed,
        skipAssetEnsure: true,
        fetchFn,
      });
      completedCount += 1;
      results.push({
        photoId: item.id,
        eventId: item.eventId,
        fileName: item.fileName,
        watermarkStatus: outcome.watermarkStatus,
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        photoId: item.id,
        eventId: item.eventId,
        fileName: item.fileName,
        watermarkStatus: 'failed',
        error: err instanceof Error ? err.message : 'Watermark generation failed.',
      });
    }
  }

  return {
    ok: true,
    totalInScope: photosSnap.docs.length,
    skippedAlreadyWatermarked,
    processedCount: batch.length,
    completedCount,
    failedCount,
    remainingPendingCount: Math.max(0, candidates.length - batch.length),
    results,
  };
};

module.exports = {
  WATERMARK_ASSET_PATH,
  formatOverlayLayerId,
  buildCloudinaryWatermarkTransforms,
  buildDerivedUrlFromOriginal,
  isPhotoAlreadyWatermarked,
  ensureWatermarkAssetService,
  applyWatermarkToPhotoService,
  backfillWatermarksService,
};
