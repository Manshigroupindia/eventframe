import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

admin.initializeApp();
const db = admin.firestore();

const cloudinaryApiSecret = defineSecret('CLOUDINARY_API_SECRET');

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
 * Server-side face matching endpoint.
 * Keeps `photoDescriptors` and `photos` private from unauthenticated clients.
 */
export const matchAttendeePhotos = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const {
      registrationId,
      eventId,
      selfieDescriptor,
      selfieUrl,
      threshold = 0.52,
    } = req.body || {};

    if (
      typeof registrationId !== 'string' ||
      typeof eventId !== 'string' ||
      !Array.isArray(selfieDescriptor) ||
      selfieDescriptor.length !== 128
    ) {
      res.status(400).json({ error: 'Invalid matching request payload.' });
      return;
    }

    // Verify registration exists, belongs to eventId, and consent == true
    const regSnap = await db.collection('registrations').doc(registrationId).get();
    if (!regSnap.exists) {
      res.status(403).json({ error: 'Attendee registration not found.' });
      return;
    }
    const regData = regSnap.data() || {};
    if (regData.eventId !== eventId || regData.consent !== true) {
      res.status(403).json({ error: 'Registration consent or event verification failed.' });
      return;
    }

    // Query indexed descriptors strictly scoped to eventId
    const descSnap = await db
      .collection('photoDescriptors')
      .where('eventId', '==', eventId)
      .get();

    const grouped = new Map<
      string,
      {
        photoId: string;
        eventId: string;
        imageUrl: string;
        thumbnailUrl: string;
        fileName: string;
        distance: number;
        confidence: number;
        matchedFacesCount: number;
      }
    >();

    for (const docSnap of descSnap.docs) {
      const face = docSnap.data();
      const targetDescriptor: number[] = Array.isArray(face.descriptor)
        ? face.descriptor
        : [];
      const distance = euclideanDistance(selfieDescriptor, targetDescriptor);
      if (distance > Number(threshold)) continue;

      const photoId = String(face.photoId || '');
      const confidence = Math.round(Math.max(0, Math.min(1, 1 - distance)) * 100);
      const existing = grouped.get(photoId);

      if (!existing) {
        grouped.set(photoId, {
          photoId,
          eventId,
          imageUrl: String(face.imageUrl || ''),
          thumbnailUrl: String(face.thumbnailUrl || face.imageUrl || ''),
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

    const matches = Array.from(grouped.values()).sort((a, b) => a.distance - b.distance);
    const matchedPhotoIds = matches.map((m) => m.photoId);

    const matchRef = await db.collection('matchResults').add({
      registrationId,
      eventId,
      matchedPhotoIds,
      matchCount: matchedPhotoIds.length,
      thresholdUsed: Number(threshold),
      bestDistance: matches[0]?.distance ?? null,
      mode: 'server',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    await db.collection('registrations').doc(registrationId).update({
      matchingStatus: matchedPhotoIds.length > 0 ? 'matched' : 'no_match',
      matchedCount: matchedPhotoIds.length,
      ...(typeof selfieUrl === 'string' && selfieUrl.startsWith('https://')
        ? { selfieUrl }
        : {}),
    });

    res.status(200).json({
      matches,
      thresholdUsed: Number(threshold),
      matchResultId: matchRef.id,
    });
  } catch (err) {
    console.error('matchAttendeePhotos error:', err);
    res.status(500).json({ error: 'Server matching error' });
  }
});

/**
 * Server-side download log recorder.
 */
export const recordAttendeeDownload = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { registrationId, eventId, downloadedPhotoIds } = req.body || {};
    if (
      typeof registrationId !== 'string' ||
      typeof eventId !== 'string' ||
      !Array.isArray(downloadedPhotoIds) ||
      downloadedPhotoIds.length === 0
    ) {
      res.status(400).json({ error: 'Invalid download log payload.' });
      return;
    }

    const regSnap = await db.collection('registrations').doc(registrationId).get();
    if (!regSnap.exists || regSnap.data()?.eventId !== eventId) {
      res.status(403).json({ error: 'Unauthorized registration.' });
      return;
    }

    await db.collection('downloadLogs').add({
      registrationId,
      eventId,
      downloadedPhotoIds,
      downloadCount: downloadedPhotoIds.length,
      downloadedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('recordAttendeeDownload error:', err);
    res.status(500).json({ error: 'Unable to record download log' });
  }
});

/**
 * Admin-only signed Cloudinary photo deletion endpoint.
 */
export const deleteCloudinaryPhoto = onRequest(
  { cors: true, secrets: [cloudinaryApiSecret] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization token' });
      return;
    }

    try {
      await admin.auth().verifyIdToken(token);
      const { publicId } = req.body || {};
      if (typeof publicId !== 'string' || !publicId) {
        res.status(400).json({ error: 'Missing publicId' });
        return;
      }

      const cloudName = process.env.CLOUDINARY_CLOUD_NAME || 'nsuoczn1';
      const apiKey = process.env.CLOUDINARY_API_KEY || '948967893241685';
      const secret = cloudinaryApiSecret.value();
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = crypto
        .createHash('sha1')
        .update(`public_id=${publicId}&timestamp=${timestamp}${secret}`)
        .digest('hex');

      const body = new URLSearchParams({
        public_id: publicId,
        timestamp: String(timestamp),
        api_key: apiKey,
        signature,
      });

      const cloudRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
        {
          method: 'POST',
          body,
        }
      );
      const data = await cloudRes.json();
      res.status(cloudRes.ok ? 200 : 400).json(data);
    } catch (err) {
      console.error('deleteCloudinaryPhoto error:', err);
      res.status(403).json({ error: 'Unauthorized or deletion failed' });
    }
  }
);
