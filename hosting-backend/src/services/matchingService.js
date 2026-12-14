'use strict';

const config = require('../config/env');

const euclideanDistance = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return Number.POSITIVE_INFINITY;
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
};

const isValidDescriptor = (descriptor) =>
  Array.isArray(descriptor) &&
  descriptor.length === 128 &&
  descriptor.every((n) => typeof n === 'number' && Number.isFinite(n));

const sanitizeThreshold = (rawThreshold) => {
  if (rawThreshold === undefined || rawThreshold === null) {
    return config.defaultMatchThreshold;
  }
  const num = Number(rawThreshold);
  if (!Number.isFinite(num) || num <= 0 || num > 1.5) {
    return null;
  }
  return num;
};

/**
 * Matches an attendee's 128-d selfie descriptor against `photoDescriptors`
 * strictly scoped to `eventId`, saves the result in `matchResults`, and updates
 * the registration status without exposing raw descriptors to the visitor.
 */
const matchAttendeePhotosService = async ({
  db,
  getDbFn,
  serverTimestamp,
  registrationId,
  eventId,
  selfieDescriptor,
  selfieUrl,
  threshold,
}) => {
  if (
    typeof registrationId !== 'string' ||
    !registrationId.trim() ||
    typeof eventId !== 'string' ||
    !eventId.trim() ||
    !isValidDescriptor(selfieDescriptor)
  ) {
    const err = new Error('Invalid matching request payload.');
    err.statusCode = 400;
    throw err;
  }

  const parsedThreshold = sanitizeThreshold(threshold);
  if (parsedThreshold === null) {
    const err = new Error('Invalid threshold value. Expected a number between 0 and 1.5.');
    err.statusCode = 400;
    throw err;
  }

  const firestore = db || (typeof getDbFn === 'function' ? getDbFn() : null);
  if (!firestore) {
    const err = new Error('Firestore service is unavailable.');
    err.statusCode = 503;
    throw err;
  }

  const cleanRegId = registrationId.trim();
  const cleanEventId = eventId.trim();

  // Verify registration exists, belongs to the requested event, and has explicit consent
  const regSnap = await firestore.collection('registrations').doc(cleanRegId).get();
  if (!regSnap.exists) {
    const err = new Error('Attendee registration not found.');
    err.statusCode = 403;
    throw err;
  }

  const regData = regSnap.data() || {};
  if (regData.eventId !== cleanEventId || regData.consent !== true) {
    const err = new Error('Registration consent or event verification failed.');
    err.statusCode = 403;
    throw err;
  }

  // Query indexed face descriptors strictly isolated to the selected event
  const descSnap = await firestore
    .collection('photoDescriptors')
    .where('eventId', '==', cleanEventId)
    .get();

  const grouped = new Map();

  for (const docSnap of descSnap.docs) {
    const face = docSnap.data() || {};
    if (face.eventId !== cleanEventId) continue;

    const targetDescriptor = Array.isArray(face.descriptor) ? face.descriptor : [];
    const distance = euclideanDistance(selfieDescriptor, targetDescriptor);
    if (distance > parsedThreshold) continue;

    const photoId = String(face.photoId || '');
    if (!photoId) continue;

    const confidence = Math.round(Math.max(0, Math.min(1, 1 - distance)) * 100);
    const existing = grouped.get(photoId);

    if (!existing) {
      grouped.set(photoId, {
        photoId,
        eventId: cleanEventId,
        imageUrl: String(face.imageUrl || ''),
        thumbnailUrl: String(face.thumbnailUrl || face.imageUrl || ''),
        watermarkedUrl: String(face.watermarkedUrl || ''),
        watermarkedThumbnailUrl: String(
          face.watermarkedThumbnailUrl || face.watermarkedUrl || ''
        ),
        fileName: String(face.fileName || ''),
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

  const rawMatches = Array.from(grouped.values()).sort((a, b) => a.distance - b.distance);

  // Hydrate latest watermarked delivery URLs from `photos` without leaking original URLs
  const matches = await Promise.all(
    rawMatches.map(async (item) => {
      let photoData = null;
      try {
        const photoSnap = await firestore.collection('photos').doc(item.photoId).get();
        if (photoSnap && photoSnap.exists) {
          photoData = photoSnap.data() || null;
        }
      } catch {
        photoData = null;
      }

      // Preserve strict event isolation if photo record exists
      if (photoData && photoData.eventId && photoData.eventId !== cleanEventId) {
        return null;
      }

      const watermarkedUrl = String(
        (photoData && photoData.watermarkedUrl) || item.watermarkedUrl || ''
      );
      const watermarkedThumbnailUrl = String(
        (photoData && photoData.watermarkedThumbnailUrl) ||
          item.watermarkedThumbnailUrl ||
          watermarkedUrl ||
          ''
      );

      const hasServerWatermark =
        Boolean(watermarkedUrl && watermarkedUrl.startsWith('https://')) &&
        (!photoData || photoData.watermarkStatus === 'completed' || !photoData.watermarkStatus);

      return {
        ...item,
        imageUrl: hasServerWatermark ? watermarkedUrl : item.imageUrl,
        thumbnailUrl: hasServerWatermark
          ? watermarkedThumbnailUrl || watermarkedUrl
          : item.thumbnailUrl,
        ...(hasServerWatermark
          ? { watermarkedUrl, watermarkedThumbnailUrl: watermarkedThumbnailUrl || watermarkedUrl }
          : {}),
        isWatermarked: hasServerWatermark,
      };
    })
  );

  const filteredMatches = matches.filter(Boolean);
  const matchedPhotoIds = filteredMatches.map((m) => m.photoId);

  const matchRef = await firestore.collection('matchResults').add({
    registrationId: cleanRegId,
    eventId: cleanEventId,
    matchedPhotoIds,
    matchCount: matchedPhotoIds.length,
    thresholdUsed: parsedThreshold,
    bestDistance: filteredMatches[0] ? filteredMatches[0].distance : null,
    mode: 'server',
    createdAt: serverTimestamp(),
  });

  await firestore
    .collection('registrations')
    .doc(cleanRegId)
    .update({
      matchingStatus: matchedPhotoIds.length > 0 ? 'matched' : 'no_match',
      matchedCount: matchedPhotoIds.length,
      ...(typeof selfieUrl === 'string' && selfieUrl.startsWith('https://')
        ? { selfieUrl }
        : {}),
    });

  return {
    matches: filteredMatches,
    thresholdUsed: parsedThreshold,
    matchResultId: matchRef.id,
  };
};

/**
 * Validates attendee registration & records download log in `downloadLogs`.
 */
const recordAttendeeDownloadService = async ({
  db,
  getDbFn,
  serverTimestamp,
  registrationId,
  eventId,
  downloadedPhotoIds,
}) => {
  if (
    typeof registrationId !== 'string' ||
    !registrationId.trim() ||
    typeof eventId !== 'string' ||
    !eventId.trim() ||
    !Array.isArray(downloadedPhotoIds) ||
    downloadedPhotoIds.length === 0 ||
    downloadedPhotoIds.length > 500 ||
    downloadedPhotoIds.some((id) => typeof id !== 'string' || !id.trim())
  ) {
    const err = new Error('Invalid download log payload.');
    err.statusCode = 400;
    throw err;
  }

  const firestore = db || (typeof getDbFn === 'function' ? getDbFn() : null);
  if (!firestore) {
    const err = new Error('Firestore service is unavailable.');
    err.statusCode = 503;
    throw err;
  }

  const cleanRegId = registrationId.trim();
  const cleanEventId = eventId.trim();
  const cleanPhotoIds = downloadedPhotoIds.map((id) => id.trim());

  const regSnap = await firestore.collection('registrations').doc(cleanRegId).get();
  if (!regSnap.exists || (regSnap.data() || {}).eventId !== cleanEventId) {
    const err = new Error('Unauthorized registration.');
    err.statusCode = 403;
    throw err;
  }

  await firestore.collection('downloadLogs').add({
    registrationId: cleanRegId,
    eventId: cleanEventId,
    downloadedPhotoIds: cleanPhotoIds,
    downloadCount: cleanPhotoIds.length,
    downloadedAt: serverTimestamp(),
  });

  return { ok: true };
};

module.exports = {
  euclideanDistance,
  isValidDescriptor,
  matchAttendeePhotosService,
  recordAttendeeDownloadService,
};
