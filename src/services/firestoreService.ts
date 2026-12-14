import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  DocumentSnapshot,
  QueryDocumentSnapshot,
} from 'firebase/firestore';
import { FirebaseError } from 'firebase/app';
import { db } from '../config/firebase';
import {
  AdminSettings,
  AttendeeRegistration,
  DownloadLog,
  EventItem,
  EventPhoto,
  FaceBox,
  FirestoreEventStatus,
  MatchResult,
  PhotoDescriptorRecord,
  PhotoProcessingStatus,
} from '../types';

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  adminName: 'Studio Administrator',
  adminEmail: 'admin@eventframe.studio',
  adminRole: 'Lead Studio Director',
  agencyName: 'EventFrame',
  tagline: 'Capture • Find • Download',
  supportEmail: 'concierge@eventframe.studio',
  supportPhone: '+91 11 4890 2210',
  retentionDays: 90,
  autoDeleteSelfiesAfterDays: 7,
  faceMatchThreshold: Number(import.meta.env.VITE_FACE_MATCH_THRESHOLD) || 0.52,
  requireExplicitConsent: true,
  allowFullResolutionDownloads: true,
  enableWatermarkOnPreview: false,
  autoPublishNewPhotos: true,
};

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs = 12000,
  operationLabel = 'Database operation'
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `${operationLabel} timed out after ${Math.round(timeoutMs / 1000)}s. If you see ERR_BLOCKED_BY_CLIENT in DevTools, disable ad blockers or privacy shields for firestore.googleapis.com.`
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const mapFirestoreError = (error: unknown): string => {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return 'Firestore permission denied. Verify your admin sign-in or Firestore Security Rules.';
      case 'unavailable':
        return 'Firestore is unreachable or blocked by the browser (check ad blockers/privacy extensions for firestore.googleapis.com or your network connection).';
      case 'not-found':
        return 'The requested record could not be found in Firestore.';
      case 'failed-precondition':
        return 'A Firestore index or precondition is missing for this query.';
      default:
        return error.message || 'Database request failed.';
    }
  }
  return error instanceof Error ? error.message : 'Unexpected database error.';
};

const formatTimestamp = (value: unknown, fallback = 'Just now'): string => {
  if (!value) return fallback;
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof value === 'string') return value;
  return fallback;
};

const toSlug = (text: string): string =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `event-${Date.now()}`;

const mapEventDoc = (snap: DocumentSnapshot): EventItem => {
  const d = snap.data() || {};
  return {
    id: snap.id,
    title: String(d.title || 'Untitled Event'),
    slug: String(d.slug || snap.id),
    description: String(d.description || ''),
    eventDate: String(d.eventDate || ''),
    eventTime: String(d.eventTime || ''),
    venue: String(d.venue || ''),
    city: String(d.city || ''),
    coverImage: String(d.coverImage || '/images/event-gala.jpg'),
    status: (d.status as FirestoreEventStatus) || 'draft',
    createdAt: formatTimestamp(d.createdAt, ''),
    updatedAt: formatTimestamp(d.updatedAt, ''),
    subtitle: typeof d.subtitle === 'string' ? d.subtitle : undefined,
    category: typeof d.category === 'string' ? d.category : 'Gala & Hospitality',
    highlights: Array.isArray(d.highlights) ? d.highlights : undefined,
    photographerTeam:
      typeof d.photographerTeam === 'string' ? d.photographerTeam : 'EventFrame Studio Unit',
    photoCount: typeof d.photoCount === 'number' ? d.photoCount : 0,
    registrationCount: typeof d.registrationCount === 'number' ? d.registrationCount : 0,
  };
};

const mapPhotoDoc = (snap: DocumentSnapshot): EventPhoto => {
  const d = snap.data() || {};
  return {
    id: snap.id,
    eventId: String(d.eventId || ''),
    cloudinaryPublicId: String(d.cloudinaryPublicId || ''),
    imageUrl: String(d.imageUrl || ''),
    thumbnailUrl: String(d.thumbnailUrl || d.imageUrl || ''),
    fileName: String(d.fileName || 'photo.jpg'),
    watermarkedUrl:
      typeof d.watermarkedUrl === 'string' && d.watermarkedUrl
        ? d.watermarkedUrl
        : undefined,
    watermarkedThumbnailUrl:
      typeof d.watermarkedThumbnailUrl === 'string' && d.watermarkedThumbnailUrl
        ? d.watermarkedThumbnailUrl
        : undefined,
    watermarkStatus:
      (d.watermarkStatus as EventPhoto['watermarkStatus']) || 'pending',
    watermarkError:
      typeof d.watermarkError === 'string' && d.watermarkError
        ? d.watermarkError
        : undefined,
    watermarkVersion:
      typeof d.watermarkVersion === 'string' && d.watermarkVersion
        ? d.watermarkVersion
        : undefined,
    watermarkedAt: d.watermarkedAt ? formatTimestamp(d.watermarkedAt) : undefined,
    uploadedAt: formatTimestamp(d.uploadedAt),
    processingStatus: (d.processingStatus as PhotoProcessingStatus) || 'pending',
    faceCount: typeof d.faceCount === 'number' ? d.faceCount : 0,
    processingError:
      typeof d.processingError === 'string' && d.processingError ? d.processingError : undefined,
    resolution: typeof d.resolution === 'string' ? d.resolution : undefined,
    fileSize: typeof d.fileSize === 'string' ? d.fileSize : undefined,
    photographer: typeof d.photographer === 'string' ? d.photographer : undefined,
  };
};

const mapRegistrationDoc = (snap: DocumentSnapshot): AttendeeRegistration => {
  const d = snap.data() || {};
  return {
    id: snap.id,
    fullName: String(d.fullName || 'Guest'),
    mobile: String(d.mobile || ''),
    email: String(d.email || ''),
    eventId: String(d.eventId || ''),
    selfieUrl: typeof d.selfieUrl === 'string' ? d.selfieUrl : undefined,
    consent: Boolean(d.consent),
    createdAt: formatTimestamp(d.createdAt),
    matchingStatus:
      (d.matchingStatus as AttendeeRegistration['matchingStatus']) || 'pending',
    matchedCount: typeof d.matchedCount === 'number' ? d.matchedCount : 0,
  };
};

const mapDownloadLogDoc = (snap: DocumentSnapshot): DownloadLog => {
  const d = snap.data() || {};
  return {
    id: snap.id,
    registrationId: String(d.registrationId || ''),
    eventId: String(d.eventId || ''),
    downloadedPhotoIds: Array.isArray(d.downloadedPhotoIds) ? d.downloadedPhotoIds : [],
    downloadCount: typeof d.downloadCount === 'number' ? d.downloadCount : 0,
    downloadedAt: formatTimestamp(d.downloadedAt),
  };
};

// ==========================================
// EVENTS COLLECTION
// ==========================================

export const fetchPublishedEvents = async (maxItems = 50): Promise<EventItem[]> => {
  const q = query(
    collection(db, 'events'),
    where('status', '==', 'published'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  const list = snap.docs.map(mapEventDoc);
  return list.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
};

export const fetchPublishedEventById = async (
  eventId: string
): Promise<EventItem | null> => {
  const ref = doc(db, 'events', eventId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const item = mapEventDoc(snap);
  return item.status === 'published' ? item : null;
};

export const fetchAdminEventById = async (
  eventId: string
): Promise<EventItem | null> => {
  const snap = await getDoc(doc(db, 'events', eventId));
  if (!snap.exists()) return null;
  return mapEventDoc(snap);
};

export const fetchAdminEventsPage = async (
  pageSize = 25,
  cursor: QueryDocumentSnapshot | null = null
): Promise<PaginatedResult<EventItem>> => {
  const baseQuery = cursor
    ? query(
        collection(db, 'events'),
        orderBy('createdAt', 'desc'),
        startAfter(cursor),
        limit(pageSize)
      )
    : query(collection(db, 'events'), orderBy('createdAt', 'desc'), limit(pageSize));

  const snap = await getDocs(baseQuery);
  return {
    items: snap.docs.map(mapEventDoc),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length === pageSize,
  };
};

export interface CreateEventInput {
  title: string;
  slug?: string;
  description: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  city: string;
  coverImage: string;
  status: FirestoreEventStatus;
  subtitle?: string;
  category?: string;
  highlights?: string[];
  photographerTeam?: string;
}

export const createEventDoc = async (input: CreateEventInput): Promise<EventItem> => {
  const slug = input.slug?.trim() ? toSlug(input.slug) : toSlug(input.title);
  const payload = {
    title: input.title.trim(),
    slug,
    description: input.description.trim(),
    eventDate: input.eventDate,
    eventTime: input.eventTime.trim(),
    venue: input.venue.trim(),
    city: input.city.trim(),
    coverImage: input.coverImage.trim(),
    status: input.status,
    subtitle: input.subtitle?.trim() || '',
    category: input.category || 'Gala & Hospitality',
    highlights:
      input.highlights && input.highlights.length > 0
        ? input.highlights
        : [
            'Editorial multi-camera live event coverage',
            'Private attendee gallery delivery via consent verification',
            'Full-resolution archival image downloads',
          ],
    photographerTeam: input.photographerTeam || 'EventFrame Studio Unit',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, 'events'), payload);
  const saved = await getDoc(ref);
  return mapEventDoc(saved);
};

export const updateEventDoc = async (
  eventId: string,
  updates: Partial<CreateEventInput>
): Promise<void> => {
  const cleanUpdates = {
    ...updates,
    ...(typeof updates.title === 'string' && !updates.slug
      ? { slug: toSlug(updates.title) }
      : {}),
    updatedAt: serverTimestamp(),
  };
  await updateDoc(doc(db, 'events', eventId), cleanUpdates);
};

export const deleteEventDoc = async (eventId: string): Promise<void> => {
  await deleteDoc(doc(db, 'events', eventId));
};

// ==========================================
// REGISTRATIONS COLLECTION
// ==========================================

export interface CreateRegistrationInput {
  fullName: string;
  mobile: string;
  email: string;
  eventId: string;
  selfieUrl?: string;
  consent: boolean;
}

export const createRegistrationDoc = async (
  input: CreateRegistrationInput
): Promise<string> => {
  const payload: Record<string, unknown> = {
    fullName: input.fullName.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    eventId: input.eventId,
    consent: input.consent,
    createdAt: serverTimestamp(),
  };
  if (input.selfieUrl) {
    payload.selfieUrl = input.selfieUrl;
  }
  const ref = await withTimeout(
    addDoc(collection(db, 'registrations'), payload),
    12000,
    'Saving attendee registration'
  );
  return ref.id;
};

export const updateRegistrationSelfiePreview = async (
  registrationId: string,
  selfieUrl: string
): Promise<void> => {
  await updateDoc(doc(db, 'registrations', registrationId), {
    selfieUrl,
  });
};

export const fetchRegistrationsPage = async (
  pageSize = 25,
  cursor: QueryDocumentSnapshot | null = null
): Promise<PaginatedResult<AttendeeRegistration>> => {
  const q = cursor
    ? query(
        collection(db, 'registrations'),
        orderBy('createdAt', 'desc'),
        startAfter(cursor),
        limit(pageSize)
      )
    : query(
        collection(db, 'registrations'),
        orderBy('createdAt', 'desc'),
        limit(pageSize)
      );
  const snap = await getDocs(q);
  return {
    items: snap.docs.map(mapRegistrationDoc),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length === pageSize,
  };
};

export const fetchRegistrationById = async (
  registrationId: string
): Promise<AttendeeRegistration | null> => {
  const snap = await getDoc(doc(db, 'registrations', registrationId));
  if (!snap.exists()) return null;
  return mapRegistrationDoc(snap);
};

export const fetchRegistrationCountForEvent = async (
  eventId: string
): Promise<number> => {
  const q = query(collection(db, 'registrations'), where('eventId', '==', eventId));
  const snap = await getCountFromServer(q);
  return snap.data().count;
};

/**
 * Deletes an attendee's personal registration record, selfie reference, match results,
 * and download logs from Firestore (Admin privacy / deletion request action).
 */
export const deleteAttendeePersonalData = async (
  registrationId: string
): Promise<void> => {
  const [matchesSnap, logsSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'matchResults'),
        where('registrationId', '==', registrationId)
      )
    ),
    getDocs(
      query(
        collection(db, 'downloadLogs'),
        where('registrationId', '==', registrationId)
      )
    ),
  ]);

  const batch = writeBatch(db);
  batch.delete(doc(db, 'registrations', registrationId));
  matchesSnap.docs.forEach((d) => batch.delete(d.ref));
  logsSnap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
};

// ==========================================
// PHOTOS & FACE DESCRIPTORS COLLECTIONS
// ==========================================

export interface CreatePhotoInput {
  eventId: string;
  cloudinaryPublicId: string;
  imageUrl: string;
  thumbnailUrl: string;
  fileName: string;
  processingStatus?: PhotoProcessingStatus;
  watermarkStatus?: EventPhoto['watermarkStatus'];
  faceCount?: number;
  resolution?: string;
  fileSize?: string;
  photographer?: string;
}

export const createPhotoDoc = async (input: CreatePhotoInput): Promise<EventPhoto> => {
  const ref = await addDoc(collection(db, 'photos'), {
    eventId: input.eventId,
    cloudinaryPublicId: input.cloudinaryPublicId,
    imageUrl: input.imageUrl,
    thumbnailUrl: input.thumbnailUrl,
    fileName: input.fileName,
    uploadedAt: serverTimestamp(),
    processingStatus: input.processingStatus || 'pending',
    watermarkStatus: input.watermarkStatus || 'pending',
    watermarkError: '',
    faceCount: input.faceCount ?? 0,
    processingError: '',
    resolution: input.resolution || '',
    fileSize: input.fileSize || '',
    photographer: input.photographer || '',
  });
  const saved = await getDoc(ref);
  return mapPhotoDoc(saved);
};

export const markPhotoProcessingStatus = async (
  photoId: string,
  processingStatus: PhotoProcessingStatus,
  processingError = ''
): Promise<void> => {
  await updateDoc(doc(db, 'photos', photoId), {
    processingStatus,
    processingError,
  });
};

export const savePhotoDescriptorsAndComplete = async (params: {
  photo: EventPhoto;
  faces: { descriptor: number[]; box: FaceBox; confidence: number }[];
}): Promise<PhotoDescriptorRecord[]> => {
  const { photo, faces } = params;

  // Remove any stale descriptors for this photoId before writing (idempotent retry)
  const staleSnap = await getDocs(
    query(collection(db, 'photoDescriptors'), where('photoId', '==', photo.id))
  );

  const batch = writeBatch(db);
  staleSnap.docs.forEach((d) => batch.delete(d.ref));

  const createdRecords: PhotoDescriptorRecord[] = [];

  faces.forEach((face, idx) => {
    const ref = doc(collection(db, 'photoDescriptors'));
    const record = {
      photoId: photo.id,
      eventId: photo.eventId,
      cloudinaryPublicId: photo.cloudinaryPublicId,
      imageUrl: photo.imageUrl,
      thumbnailUrl: photo.thumbnailUrl || photo.imageUrl,
      ...(photo.watermarkedUrl ? { watermarkedUrl: photo.watermarkedUrl } : {}),
      ...(photo.watermarkedThumbnailUrl
        ? { watermarkedThumbnailUrl: photo.watermarkedThumbnailUrl }
        : {}),
      fileName: photo.fileName,
      faceIndex: idx,
      descriptor: face.descriptor,
      box: face.box,
      confidence: face.confidence,
      createdAt: serverTimestamp(),
    };
    batch.set(ref, record);
    createdRecords.push({
      id: ref.id,
      photoId: photo.id,
      eventId: photo.eventId,
      cloudinaryPublicId: photo.cloudinaryPublicId,
      imageUrl: photo.imageUrl,
      thumbnailUrl: photo.thumbnailUrl || photo.imageUrl,
      ...(photo.watermarkedUrl ? { watermarkedUrl: photo.watermarkedUrl } : {}),
      ...(photo.watermarkedThumbnailUrl
        ? { watermarkedThumbnailUrl: photo.watermarkedThumbnailUrl }
        : {}),
      fileName: photo.fileName,
      faceIndex: idx,
      descriptor: face.descriptor,
      box: face.box,
      confidence: face.confidence,
    });
  });

  batch.update(doc(db, 'photos', photo.id), {
    processingStatus: 'completed',
    faceCount: faces.length,
    processingError: '',
  });

  await batch.commit();
  return createdRecords;
};

export const fetchEventPhotoDescriptors = async (
  eventId: string
): Promise<PhotoDescriptorRecord[]> => {
  const q = query(
    collection(db, 'photoDescriptors'),
    where('eventId', '==', eventId)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      photoId: String(data.photoId || ''),
      eventId: String(data.eventId || ''),
      cloudinaryPublicId: String(data.cloudinaryPublicId || ''),
      imageUrl: String(data.imageUrl || ''),
      thumbnailUrl: String(data.thumbnailUrl || data.imageUrl || ''),
      ...(typeof data.watermarkedUrl === 'string' && data.watermarkedUrl
        ? { watermarkedUrl: data.watermarkedUrl }
        : {}),
      ...(typeof data.watermarkedThumbnailUrl === 'string' &&
      data.watermarkedThumbnailUrl
        ? { watermarkedThumbnailUrl: data.watermarkedThumbnailUrl }
        : {}),
      fileName: String(data.fileName || ''),
      faceIndex: typeof data.faceIndex === 'number' ? data.faceIndex : 0,
      descriptor: Array.isArray(data.descriptor) ? data.descriptor : [],
      box: (data.box as FaceBox) || { x: 0, y: 0, width: 0, height: 0 },
      confidence: typeof data.confidence === 'number' ? data.confidence : 0,
      createdAt: formatTimestamp(data.createdAt),
    };
  });
};

export const fetchPhotosByEventPage = async (
  eventId: string,
  pageSize = 60,
  cursor: QueryDocumentSnapshot | null = null
): Promise<PaginatedResult<EventPhoto>> => {
  const q = cursor
    ? query(
        collection(db, 'photos'),
        where('eventId', '==', eventId),
        startAfter(cursor),
        limit(pageSize)
      )
    : query(collection(db, 'photos'), where('eventId', '==', eventId), limit(pageSize));

  const snap = await getDocs(q);
  return {
    items: snap.docs.map(mapPhotoDoc),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length === pageSize,
  };
};

export const fetchRecentPhotos = async (maxItems = 8): Promise<EventPhoto[]> => {
  const q = query(
    collection(db, 'photos'),
    orderBy('uploadedAt', 'desc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs.map(mapPhotoDoc);
};

export const fetchPhotoCountForEvent = async (eventId: string): Promise<number> => {
  const q = query(collection(db, 'photos'), where('eventId', '==', eventId));
  const snap = await getCountFromServer(q);
  return snap.data().count;
};

export const deletePhotoDocAndDescriptors = async (photoId: string): Promise<void> => {
  const descSnap = await getDocs(
    query(collection(db, 'photoDescriptors'), where('photoId', '==', photoId))
  );
  const batch = writeBatch(db);
  batch.delete(doc(db, 'photos', photoId));
  descSnap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
};

// ==========================================
// MATCH RESULTS & DOWNLOAD LOGS
// ==========================================

export const saveMatchResultDoc = async (params: {
  registrationId: string;
  eventId: string;
  matchedPhotoIds: string[];
  thresholdUsed: number;
  bestDistance: number | null;
  mode: 'server' | 'development-local';
}): Promise<string> => {
  const ref = await withTimeout(
    addDoc(collection(db, 'matchResults'), {
      registrationId: params.registrationId,
      eventId: params.eventId,
      matchedPhotoIds: params.matchedPhotoIds,
      matchCount: params.matchedPhotoIds.length,
      thresholdUsed: params.thresholdUsed,
      bestDistance: params.bestDistance,
      mode: params.mode,
      createdAt: serverTimestamp(),
    }),
    8000,
    'Saving match result'
  );

  // Update registration summary if authenticated (admin/server context)
  try {
    await withTimeout(
      updateDoc(doc(db, 'registrations', params.registrationId), {
        matchingStatus: params.matchedPhotoIds.length > 0 ? 'matched' : 'no_match',
        matchedCount: params.matchedPhotoIds.length,
      }),
      6000,
      'Updating registration summary'
    );
  } catch {
    // Public visitors do not have update rights on registrations
  }

  return ref.id;
};

export const fetchMatchResultsByRegistration = async (
  registrationId: string
): Promise<MatchResult[]> => {
  const q = query(
    collection(db, 'matchResults'),
    where('registrationId', '==', registrationId),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      registrationId: String(data.registrationId || ''),
      eventId: String(data.eventId || ''),
      matchedPhotoIds: Array.isArray(data.matchedPhotoIds) ? data.matchedPhotoIds : [],
      matchCount: typeof data.matchCount === 'number' ? data.matchCount : 0,
      thresholdUsed:
        typeof data.thresholdUsed === 'number' ? data.thresholdUsed : undefined,
      bestDistance:
        typeof data.bestDistance === 'number' ? data.bestDistance : null,
      mode: data.mode === 'server' ? 'server' : 'development-local',
      createdAt: formatTimestamp(data.createdAt),
    };
  });
};

export const createDownloadLogDoc = async (params: {
  registrationId: string;
  eventId: string;
  downloadedPhotoIds: string[];
}): Promise<string> => {
  const ref = await addDoc(collection(db, 'downloadLogs'), {
    registrationId: params.registrationId,
    eventId: params.eventId,
    downloadedPhotoIds: params.downloadedPhotoIds,
    downloadCount: params.downloadedPhotoIds.length,
    downloadedAt: serverTimestamp(),
  });
  return ref.id;
};

export const fetchDownloadLogsPage = async (
  pageSize = 30,
  cursor: QueryDocumentSnapshot | null = null
): Promise<PaginatedResult<DownloadLog>> => {
  const q = cursor
    ? query(
        collection(db, 'downloadLogs'),
        orderBy('downloadedAt', 'desc'),
        startAfter(cursor),
        limit(pageSize)
      )
    : query(
        collection(db, 'downloadLogs'),
        orderBy('downloadedAt', 'desc'),
        limit(pageSize)
      );
  const snap = await getDocs(q);
  return {
    items: snap.docs.map(mapDownloadLogDoc),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length === pageSize,
  };
};

export const fetchDownloadLogsByRegistration = async (
  registrationId: string
): Promise<DownloadLog[]> => {
  const q = query(
    collection(db, 'downloadLogs'),
    where('registrationId', '==', registrationId),
    limit(25)
  );
  const snap = await getDocs(q);
  return snap.docs.map(mapDownloadLogDoc);
};

// ==========================================
// SETTINGS COLLECTION
// ==========================================

export const fetchAdminSettings = async (): Promise<AdminSettings> => {
  const snap = await getDoc(doc(db, 'settings', 'general'));
  if (!snap.exists()) {
    return DEFAULT_ADMIN_SETTINGS;
  }
  const d = snap.data();
  return {
    ...DEFAULT_ADMIN_SETTINGS,
    ...d,
    updatedAt: formatTimestamp(d.updatedAt, ''),
  };
};

export const saveAdminSettings = async (settings: AdminSettings): Promise<void> => {
  await setDoc(
    doc(db, 'settings', 'general'),
    {
      ...settings,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
};

// ==========================================
// DASHBOARD AGGREGATE COUNTS
// ==========================================

export interface DashboardCounts {
  totalEvents: number;
  publishedEvents: number;
  totalPhotos: number;
  totalRegistrations: number;
  totalDownloadLogs: number;
}

export const fetchDashboardCounts = async (): Promise<DashboardCounts> => {
  const [eventsSnap, publishedSnap, photosSnap, regSnap, dlSnap] = await Promise.all([
    getCountFromServer(collection(db, 'events')),
    getCountFromServer(
      query(collection(db, 'events'), where('status', '==', 'published'))
    ),
    getCountFromServer(collection(db, 'photos')),
    getCountFromServer(collection(db, 'registrations')),
    getCountFromServer(collection(db, 'downloadLogs')),
  ]);

  return {
    totalEvents: eventsSnap.data().count,
    publishedEvents: publishedSnap.data().count,
    totalPhotos: photosSnap.data().count,
    totalRegistrations: regSnap.data().count,
    totalDownloadLogs: dlSnap.data().count,
  };
};
