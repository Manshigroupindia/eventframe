import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { User } from 'firebase/auth';
import { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  loginAdminWithFirebase,
  logoutAdminFromFirebase,
  mapFirebaseAuthError,
  subscribeToAdminAuth,
} from '../services/authService';
import {
  CreateEventInput,
  CreateRegistrationInput,
  DEFAULT_ADMIN_SETTINGS,
  DashboardCounts,
  createEventDoc,
  createPhotoDoc,
  createRegistrationDoc,
  deleteAttendeePersonalData,
  deleteEventDoc,
  deletePhotoDocAndDescriptors,
  fetchAdminEventsPage,
  fetchAdminSettings,
  fetchDashboardCounts,
  fetchDownloadLogsPage,
  fetchPhotosByEventPage,
  fetchPublishedEvents,
  fetchRecentPhotos,
  fetchRegistrationsPage,
  mapFirestoreError,
  markPhotoProcessingStatus,
  saveAdminSettings,
  savePhotoDescriptorsAndComplete,
  updateEventDoc,
  updateRegistrationSelfiePreview,
  withTimeout,
} from '../services/firestoreService';
import {
  deleteFromCloudinarySafely,
  uploadImageToCloudinary,
} from '../services/cloudinaryService';
import { prepareImageForUploadAndIndexing } from '../services/imageProcessingService';
import {
  ensureFaceModelsLoaded,
  extractEventPhotoDescriptors,
} from '../services/faceRecognitionService';
import {
  DEFAULT_MATCH_THRESHOLD,
  MatchPipelineStage,
  devMatchLog,
  purgeDevAttendeeRecords,
  reconcileDevServerWithFirestore,
  recordAttendeeDownloadLog,
  removePhotoFromDevServer,
  syncDescriptorsToDevServer,
  searchMatchingPhotosForAttendee,
} from '../services/matchingService';
import {
  BackfillWatermarksResponse,
  applyWatermarkViaBackend,
  backfillWatermarksViaBackend,
  isWatermarkBackendConfigured,
} from '../services/watermarkService';
import {
  AdminSettings,
  AttendeeRegistration,
  DownloadLog,
  EventItem,
  EventPhoto,
  MatchedPhotoResult,
  ToastMessage,
  UploadQueueItem,
} from '../types';

export interface RegistrationDraft {
  id?: string;
  fullName: string;
  mobile: string;
  email: string;
  eventId: string;
  consent: boolean;
  selfieUrl?: string;
  selfieDescriptor?: number[];
}

export interface MatchSearchSummary {
  thresholdUsed: number;
  mode: 'server' | 'development-local';
  searchedAt: string;
}

interface AppContextValue {
  // Public events
  publicEvents: EventItem[];
  publicEventsLoading: boolean;
  publicEventsError: string | null;
  refreshPublicEvents: () => Promise<void>;
  // Public attendee registration & Phase 3 face matching
  registrationDraft: RegistrationDraft | null;
  matchedPhotos: MatchedPhotoResult[];
  matchSearchSummary: MatchSearchSummary | null;
  submitAttendeeRegistration: (
    input: CreateRegistrationInput
  ) => Promise<{ ok: boolean; registrationId?: string; error?: string }>;
  attachSelfieDescriptor: (params: {
    selfieUrl: string;
    selfieFileOrDataUrl: File | string;
    descriptor: number[];
  }) => Promise<void>;
  runAttendeeFaceSearch: (params?: {
    eventId?: string;
    threshold?: number;
    onStage?: (stage: MatchPipelineStage) => void;
  }) => Promise<{
    matches: MatchedPhotoResult[];
    thresholdUsed: number;
    mode: 'server' | 'development-local';
  }>;
  logAttendeeDownload: (eventId: string, photoIds: string[]) => Promise<void>;
  // Admin authentication
  adminUser: User | null;
  isAdminAuthenticated: boolean;
  authLoading: boolean;
  loginAdmin: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logoutAdmin: () => Promise<void>;
  // Admin data
  adminLoading: boolean;
  adminError: string | null;
  dashboardCounts: DashboardCounts;
  adminEvents: EventItem[];
  adminEventsHasMore: boolean;
  loadMoreAdminEvents: () => Promise<void>;
  recentUploads: EventPhoto[];
  adminRegistrations: AttendeeRegistration[];
  registrationsHasMore: boolean;
  loadMoreRegistrations: () => Promise<void>;
  adminDownloads: DownloadLog[];
  downloadsHasMore: boolean;
  loadMoreDownloads: () => Promise<void>;
  adminSettings: AdminSettings;
  refreshAdminData: () => Promise<void>;
  // Event CRUD
  createEvent: (input: CreateEventInput) => Promise<EventItem>;
  updateEvent: (eventId: string, updates: Partial<CreateEventInput>) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;
  toggleEventPublish: (event: EventItem) => Promise<void>;
  // Photo upload & face indexing
  selectedPhotoEventId: string;
  setSelectedPhotoEventId: (eventId: string) => void;
  fetchEventPhotos: (
    eventId: string,
    reset?: boolean
  ) => Promise<{ photos: EventPhoto[]; hasMore: boolean }>;
  uploadEventPhotos: (
    eventId: string,
    files: File[],
    onQueueChange: (items: UploadQueueItem[]) => void
  ) => Promise<{ uploaded: EventPhoto[]; failedFiles: File[] }>;
  processOrRetryEventPhoto: (photo: EventPhoto) => Promise<EventPhoto>;
  applyOrRetryPhotoWatermark: (photo: EventPhoto, force?: boolean) => Promise<EventPhoto>;
  backfillExistingPhotoWatermarks: (options?: {
    eventId?: string;
    batchSize?: number;
    onBatchProgress?: (summary: BackfillWatermarksResponse) => void;
  }) => Promise<{ processedCount: number; completedCount: number; failedCount: number }>;
  deleteEventPhoto: (photo: EventPhoto) => Promise<void>;
  // Attendee deletion & settings
  deleteAttendeeData: (registrationId: string) => Promise<void>;
  updateAdminSettings: (settings: AdminSettings) => Promise<void>;
  // Toasts
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const DUPLICATE_REG_STORAGE_KEY = 'ef_submitted_registrations_v1';

const getSubmittedRegistrationKeys = (): string[] => {
  try {
    const raw = sessionStorage.getItem(DUPLICATE_REG_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const markRegistrationSubmitted = (key: string) => {
  try {
    const existing = getSubmittedRegistrationKeys();
    if (!existing.includes(key)) {
      sessionStorage.setItem(
        DUPLICATE_REG_STORAGE_KEY,
        JSON.stringify([...existing, key])
      );
    }
  } catch {
    // Ignore storage errors
  }
};

const dataUrlToFile = async (dataUrl: string, fileName: string): Promise<File> => {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName, { type: blob.type || 'image/jpeg' });
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [publicEvents, setPublicEvents] = useState<EventItem[]>([]);
  const [publicEventsLoading, setPublicEventsLoading] = useState<boolean>(true);
  const [publicEventsError, setPublicEventsError] = useState<string | null>(null);

  const [registrationDraft, setRegistrationDraft] = useState<RegistrationDraft | null>(
    null
  );
  const [matchedPhotos, setMatchedPhotos] = useState<MatchedPhotoResult[]>([]);
  const [matchSearchSummary, setMatchSearchSummary] =
    useState<MatchSearchSummary | null>(null);

  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const [adminLoading, setAdminLoading] = useState<boolean>(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [dashboardCounts, setDashboardCounts] = useState<DashboardCounts>({
    totalEvents: 0,
    publishedEvents: 0,
    totalPhotos: 0,
    totalRegistrations: 0,
    totalDownloadLogs: 0,
  });

  const [adminEvents, setAdminEvents] = useState<EventItem[]>([]);
  const [adminEventsCursor, setAdminEventsCursor] =
    useState<QueryDocumentSnapshot | null>(null);
  const [adminEventsHasMore, setAdminEventsHasMore] = useState<boolean>(false);

  const [recentUploads, setRecentUploads] = useState<EventPhoto[]>([]);

  const [adminRegistrations, setAdminRegistrations] = useState<AttendeeRegistration[]>(
    []
  );
  const [registrationsCursor, setRegistrationsCursor] =
    useState<QueryDocumentSnapshot | null>(null);
  const [registrationsHasMore, setRegistrationsHasMore] = useState<boolean>(false);

  const [adminDownloads, setAdminDownloads] = useState<DownloadLog[]>([]);
  const [downloadsCursor, setDownloadsCursor] =
    useState<QueryDocumentSnapshot | null>(null);
  const [downloadsHasMore, setDownloadsHasMore] = useState<boolean>(false);

  const [adminSettings, setAdminSettings] = useState<AdminSettings>(
    DEFAULT_ADMIN_SETTINGS
  );

  const [selectedPhotoEventId, setSelectedPhotoEventIdState] = useState<string>(() => {
    try {
      return sessionStorage.getItem('ef_admin_photo_event_id') || '';
    } catch {
      return '';
    }
  });

  const setSelectedPhotoEventId = useCallback((eventId: string) => {
    setSelectedPhotoEventIdState(eventId);
    try {
      if (eventId) {
        sessionStorage.setItem('ef_admin_photo_event_id', eventId);
      } else {
        sessionStorage.removeItem('ef_admin_photo_event_id');
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const photoCursorsRef = useRef<Record<string, QueryDocumentSnapshot | null>>({});

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshPublicEvents = useCallback(async () => {
    setPublicEventsLoading(true);
    setPublicEventsError(null);
    try {
      const items = await fetchPublishedEvents(50);
      setPublicEvents(items);
    } catch (err) {
      setPublicEventsError(mapFirestoreError(err));
    } finally {
      setPublicEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPublicEvents();
  }, [refreshPublicEvents]);

  const refreshAdminData = useCallback(async () => {
    if (!adminUser) return;
    setAdminLoading(true);
    setAdminError(null);
    try {
      const [counts, evPage, regPage, dlPage, uploads, settingsDoc] = await Promise.all([
        fetchDashboardCounts(),
        fetchAdminEventsPage(25, null),
        fetchRegistrationsPage(25, null),
        fetchDownloadLogsPage(25, null),
        fetchRecentPhotos(8),
        fetchAdminSettings(),
      ]);

      setDashboardCounts(counts);
      setAdminEvents(evPage.items);
      setAdminEventsCursor(evPage.lastDoc);
      setAdminEventsHasMore(evPage.hasMore);

      // In local dev mode, reconcile any pending visitor matches/downloads into Firestore
      // and ensure the local dev matching server has up-to-date event descriptors.
      const didSyncPending = await reconcileDevServerWithFirestore(
        evPage.items.map((e) => e.id)
      );
      if (didSyncPending) {
        const [freshCounts, freshRegs, freshDls] = await Promise.all([
          fetchDashboardCounts(),
          fetchRegistrationsPage(25, null),
          fetchDownloadLogsPage(25, null),
        ]);
        setDashboardCounts(freshCounts);
        setAdminRegistrations(freshRegs.items);
        setRegistrationsCursor(freshRegs.lastDoc);
        setRegistrationsHasMore(freshRegs.hasMore);
        setAdminDownloads(freshDls.items);
        setDownloadsCursor(freshDls.lastDoc);
        setDownloadsHasMore(freshDls.hasMore);
      } else {
        setAdminRegistrations(regPage.items);
        setRegistrationsCursor(regPage.lastDoc);
        setRegistrationsHasMore(regPage.hasMore);

        setAdminDownloads(dlPage.items);
        setDownloadsCursor(dlPage.lastDoc);
        setDownloadsHasMore(dlPage.hasMore);
      }

      setRecentUploads(uploads);
      setAdminSettings(settingsDoc);
    } catch (err) {
      setAdminError(mapFirestoreError(err));
    } finally {
      setAdminLoading(false);
    }
  }, [adminUser]);

  useEffect(() => {
    const unsubscribe = subscribeToAdminAuth((user) => {
      setAdminUser(user);
      setAuthLoading(false);
      if (!user) {
        setAdminEvents([]);
        setAdminRegistrations([]);
        setAdminDownloads([]);
        setRecentUploads([]);
        setDashboardCounts({
          totalEvents: 0,
          publishedEvents: 0,
          totalPhotos: 0,
          totalRegistrations: 0,
          totalDownloadLogs: 0,
        });
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (adminUser) {
      refreshAdminData();
    }
  }, [adminUser, refreshAdminData]);

  const loginAdmin = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const user = await loginAdminWithFirebase(email, password);
      addToast({
        type: 'success',
        title: 'Signed In to EventFrame Studio',
        description: `Authenticated as ${user.email || email}`,
      });
      return { ok: true };
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      return { ok: false, error: msg };
    }
  };

  const logoutAdmin = async (): Promise<void> => {
    await logoutAdminFromFirebase();
    addToast({
      type: 'info',
      title: 'Signed Out',
      description: 'Your Firebase admin session has ended.',
    });
  };

  const submitAttendeeRegistration = async (
    input: CreateRegistrationInput
  ): Promise<{ ok: boolean; registrationId?: string; error?: string }> => {
    const dedupKey = `${input.eventId}::${input.email.trim().toLowerCase()}`;
    const existingKeys = getSubmittedRegistrationKeys();
    if (existingKeys.includes(dedupKey)) {
      const duplicateMessage =
        'You have already registered with this email for the selected event.';
      addToast({
        type: 'info',
        title: 'Already Registered',
        description: duplicateMessage,
      });
      return { ok: false, error: duplicateMessage };
    }

    try {
      const registrationId = await createRegistrationDoc(input);
      markRegistrationSubmitted(dedupKey);
      setMatchedPhotos([]);
      setMatchSearchSummary(null);
      setRegistrationDraft({
        id: registrationId,
        fullName: input.fullName.trim(),
        mobile: input.mobile.trim(),
        email: input.email.trim().toLowerCase(),
        eventId: input.eventId,
        consent: input.consent,
      });
      addToast({
        type: 'success',
        title: 'Registration Confirmed',
        description: 'Now capture or upload a selfie to find your matched photos.',
      });
      return { ok: true, registrationId };
    } catch (err) {
      const msg = mapFirestoreError(err);
      addToast({
        type: 'error',
        title: 'Registration Failed',
        description: msg,
      });
      return { ok: false, error: msg };
    }
  };

  const attachSelfieDescriptor = async (params: {
    selfieUrl: string;
    selfieFileOrDataUrl: File | string;
    descriptor: number[];
  }): Promise<void> => {
    let hostedSelfieUrl = params.selfieUrl;

    // Optionally upload selfie to Cloudinary so admin preview uses HTTPS URL (not Firestore binary)
    try {
      const eventKey = registrationDraft?.eventId || 'selfies';
      const fileToUpload =
        typeof params.selfieFileOrDataUrl === 'string'
          ? await dataUrlToFile(
              params.selfieFileOrDataUrl,
              `selfie-${Date.now()}.jpg`
            )
          : params.selfieFileOrDataUrl;
      const cloudRes = await withTimeout(
        uploadImageToCloudinary(fileToUpload, `selfies-${eventKey}`),
        8000,
        'Uploading selfie preview'
      );
      hostedSelfieUrl = cloudRes.secureUrl;

      if (registrationDraft?.id && adminUser) {
        await withTimeout(
          updateRegistrationSelfiePreview(registrationDraft.id, hostedSelfieUrl),
          6000,
          'Updating selfie preview'
        );
      }
    } catch {
      // Non-fatal: keep local preview URL if selfie upload is skipped
    }

    setRegistrationDraft((prev) =>
      prev
        ? {
            ...prev,
            selfieUrl: hostedSelfieUrl,
            selfieDescriptor: params.descriptor,
          }
        : {
            fullName: 'Guest Attendee',
            mobile: '',
            email: '',
            eventId: publicEvents[0]?.id || '',
            consent: true,
            selfieUrl: hostedSelfieUrl,
            selfieDescriptor: params.descriptor,
          }
    );
  };

  const registrationDraftRef = useRef<RegistrationDraft | null>(registrationDraft);
  registrationDraftRef.current = registrationDraft;

  const faceMatchThresholdRef = useRef<number>(adminSettings.faceMatchThreshold);
  faceMatchThresholdRef.current = adminSettings.faceMatchThreshold;

  const runAttendeeFaceSearch = useCallback(
    async (params?: {
      eventId?: string;
      threshold?: number;
      onStage?: (stage: MatchPipelineStage) => void;
    }) => {
      const draft = registrationDraftRef.current;
      const targetEventId = params?.eventId || draft?.eventId || '';
      const descriptor = draft?.selfieDescriptor;

      if (!targetEventId || !descriptor || descriptor.length === 0) {
        throw new Error(
          'Missing attendee selfie descriptor. Please capture or upload a clear selfie first.'
        );
      }

      const threshold =
        params?.threshold ??
        faceMatchThresholdRef.current ??
        DEFAULT_MATCH_THRESHOLD;

      const result = await searchMatchingPhotosForAttendee({
        registrationId: draft?.id || `guest-${Date.now()}`,
        eventId: targetEventId,
        selfieDescriptor: descriptor,
        selfieUrl: draft?.selfieUrl?.startsWith('https://')
          ? draft.selfieUrl
          : undefined,
        threshold,
        onStage: params?.onStage,
      });

      const summary: MatchSearchSummary = {
        thresholdUsed: result.thresholdUsed,
        mode: result.mode,
        searchedAt: new Date().toLocaleTimeString(),
      };

      setMatchedPhotos(result.matches);
      setMatchSearchSummary(summary);

      try {
        sessionStorage.setItem(
          `ef_match_results_${targetEventId}`,
          JSON.stringify({ matches: result.matches, summary })
        );
      } catch {
        // Ignore storage errors
      }

      devMatchLog('[MATCH] Results state updated', {
        eventId: targetEventId,
        matchedCount: result.matches.length,
        mode: result.mode,
      });
      params?.onStage?.('completed');

      return result;
    },
    []
  );

  const logAttendeeDownload = async (eventId: string, photoIds: string[]) => {
    if (!registrationDraft?.id || photoIds.length === 0) return;
    try {
      await recordAttendeeDownloadLog({
        registrationId: registrationDraft.id,
        eventId,
        downloadedPhotoIds: photoIds,
      });
      if (adminUser) {
        refreshAdminData();
      }
    } catch {
      // Do not block browser file save if logging fails
    }
  };

  const loadMoreAdminEvents = async () => {
    if (!adminEventsHasMore || !adminEventsCursor) return;
    const next = await fetchAdminEventsPage(25, adminEventsCursor);
    setAdminEvents((prev) => [...prev, ...next.items]);
    setAdminEventsCursor(next.lastDoc);
    setAdminEventsHasMore(next.hasMore);
  };

  const loadMoreRegistrations = async () => {
    if (!registrationsHasMore || !registrationsCursor) return;
    const next = await fetchRegistrationsPage(25, registrationsCursor);
    setAdminRegistrations((prev) => [...prev, ...next.items]);
    setRegistrationsCursor(next.lastDoc);
    setRegistrationsHasMore(next.hasMore);
  };

  const loadMoreDownloads = async () => {
    if (!downloadsHasMore || !downloadsCursor) return;
    const next = await fetchDownloadLogsPage(25, downloadsCursor);
    setAdminDownloads((prev) => [...prev, ...next.items]);
    setDownloadsCursor(next.lastDoc);
    setDownloadsHasMore(next.hasMore);
  };

  const createEvent = async (input: CreateEventInput): Promise<EventItem> => {
    const created = await createEventDoc(input);
    await Promise.all([refreshAdminData(), refreshPublicEvents()]);
    addToast({
      type: 'success',
      title: 'Event Created',
      description: `"${created.title}" (${created.id}) saved to Firestore.`,
    });
    return created;
  };

  const updateEvent = async (
    eventId: string,
    updates: Partial<CreateEventInput>
  ): Promise<void> => {
    await updateEventDoc(eventId, updates);
    await Promise.all([refreshAdminData(), refreshPublicEvents()]);
    addToast({
      type: 'success',
      title: 'Event Updated',
      description: 'Event details have been updated in Firestore.',
    });
  };

  const deleteEvent = async (eventId: string): Promise<void> => {
    await deleteEventDoc(eventId);
    await Promise.all([refreshAdminData(), refreshPublicEvents()]);
    addToast({
      type: 'info',
      title: 'Event Deleted',
      description: 'The event was removed from Firestore.',
    });
  };

  const toggleEventPublish = async (event: EventItem): Promise<void> => {
    const nextStatus = event.status === 'published' ? 'draft' : 'published';
    await updateEventDoc(event.id, { status: nextStatus });
    await Promise.all([refreshAdminData(), refreshPublicEvents()]);
    addToast({
      type: 'success',
      title: nextStatus === 'published' ? 'Event Published' : 'Event Unpublished',
      description:
        nextStatus === 'published'
          ? `"${event.title}" is now visible on the public website.`
          : `"${event.title}" has been moved to drafts.`,
    });
  };

  const fetchEventPhotos = useCallback(
    async (
      eventId: string,
      reset = true
    ): Promise<{ photos: EventPhoto[]; hasMore: boolean }> => {
      if (!eventId) {
        return { photos: [], hasMore: false };
      }
      const cursor = reset ? null : photoCursorsRef.current[eventId] || null;
      const res = await fetchPhotosByEventPage(eventId, 60, cursor);
      photoCursorsRef.current[eventId] = res.lastDoc;
      return { photos: res.items, hasMore: res.hasMore };
    },
    []
  );

  const indexSinglePhotoInternal = async (
    photo: EventPhoto,
    source: File | string
  ): Promise<EventPhoto> => {
    // Prevent duplicate indexing of already completed photos
    if (photo.processingStatus === 'completed') {
      return photo;
    }

    await markPhotoProcessingStatus(photo.id, 'processing', '');
    try {
      const faces = await extractEventPhotoDescriptors(source);
      const savedDescriptors = await savePhotoDescriptorsAndComplete({
        photo,
        faces,
      });
      await syncDescriptorsToDevServer({
        eventId: photo.eventId,
        photoId: photo.id,
        descriptors: savedDescriptors,
      });

      return {
        ...photo,
        processingStatus: 'completed',
        faceCount: faces.length,
        processingError: undefined,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Face indexing failed for this photo.';
      await markPhotoProcessingStatus(photo.id, 'failed', message);
      return {
        ...photo,
        processingStatus: 'failed',
        processingError: message,
      };
    }
  };

  const uploadEventPhotos = async (
    eventId: string,
    files: File[],
    onQueueChange: (items: UploadQueueItem[]) => void
  ): Promise<{ uploaded: EventPhoto[]; failedFiles: File[] }> => {
    if (!adminUser) {
      throw new Error('Admin authentication is required to upload photos.');
    }
    if (!eventId || !adminEvents.some((ev) => ev.id === eventId)) {
      throw new Error('Please select a valid event before uploading photos.');
    }

    await ensureFaceModelsLoaded();

    const queue: UploadQueueItem[] = files.map((file, idx) => ({
      localId: `${Date.now()}-${idx}-${file.name}`,
      fileName: file.name,
      sizeLabel: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      progress: 0,
      status: 'queued',
      previewUrl:
        file.type.startsWith('image/') && !/heic|heif/i.test(file.type)
          ? URL.createObjectURL(file)
          : undefined,
    }));

    onQueueChange([...queue]);

    const processedPhotos: EventPhoto[] = [];
    const failedFiles: File[] = [];

    for (let i = 0; i < files.length; i++) {
      const originalFile = files[i];

      try {
        // Step 1: Validate & convert HEIC/HEIF -> JPEG if needed
        queue[i] = {
          ...queue[i],
          status: 'converting',
          progress: 5,
          statusNote: 'Preparing image...',
        };
        onQueueChange([...queue]);

        const prepared = await prepareImageForUploadAndIndexing(
          originalFile,
          (note) => {
            queue[i] = { ...queue[i], statusNote: note };
            onQueueChange([...queue]);
          }
        );

        queue[i] = {
          ...queue[i],
          status: 'uploading',
          progress: 18,
          sizeLabel: prepared.sizeLabel,
          previewUrl: prepared.previewUrl,
          statusNote: prepared.wasConvertedFromHeic
            ? 'Converted HEIC → JPEG, uploading...'
            : 'Uploading to Cloudinary...',
        };
        onQueueChange([...queue]);

        // Step 2: Upload converted JPEG (or original JPG/PNG/WebP) to Cloudinary
        const cloudinaryRes = await uploadImageToCloudinary(
          prepared.uploadFile,
          eventId,
          (pct) => {
            queue[i] = {
              ...queue[i],
              progress: Math.min(82, 18 + Math.round(pct * 0.64)),
            };
            onQueueChange([...queue]);
          }
        );

        const resolution =
          cloudinaryRes.width && cloudinaryRes.height
            ? `${cloudinaryRes.width} × ${cloudinaryRes.height}`
            : undefined;

        // Step 3: Save metadata in Firestore `photos` with original filename & eventId
        const createdPhoto = await createPhotoDoc({
          eventId,
          cloudinaryPublicId: cloudinaryRes.publicId,
          imageUrl: cloudinaryRes.secureUrl,
          thumbnailUrl: cloudinaryRes.thumbnailUrl,
          fileName: prepared.originalFileName,
          processingStatus: 'pending',
          faceCount: 0,
          resolution,
          fileSize: prepared.sizeLabel,
          photographer: adminSettings.adminName,
        });

        queue[i] = {
          ...queue[i],
          status: 'indexing',
          progress: 88,
          statusNote: 'Detecting faces & generating descriptors...',
        };
        onQueueChange([...queue]);

        // Step 4: Generate face descriptors from original/converted JPEG (never watermarked!)
        let indexedPhoto = await indexSinglePhotoInternal(
          createdPhoto,
          prepared.uploadFile
        );

        // Step 5: Generate watermarked delivery & download version before completing upload
        if (isWatermarkBackendConfigured()) {
          queue[i] = {
            ...queue[i],
            status: 'watermarking',
            progress: 94,
            statusNote: 'Embedding Deven Jha Productions watermark...',
          };
          onQueueChange([...queue]);

          try {
            const adminToken = await adminUser.getIdToken();
            const wmResult = await applyWatermarkViaBackend(indexedPhoto.id, adminToken);
            indexedPhoto = {
              ...indexedPhoto,
              watermarkStatus: wmResult.watermarkStatus,
              watermarkedUrl: wmResult.watermarkedUrl,
              watermarkedThumbnailUrl: wmResult.watermarkedThumbnailUrl,
              watermarkVersion: wmResult.watermarkVersion,
              watermarkError: undefined,
            };
          } catch (wmErr) {
            const wmMessage =
              wmErr instanceof Error ? wmErr.message : 'Watermark derivation failed.';
            indexedPhoto = {
              ...indexedPhoto,
              watermarkStatus: 'failed',
              watermarkError: wmMessage,
            };
          }
        }

        processedPhotos.push(indexedPhoto);

        if (indexedPhoto.processingStatus === 'completed') {
          const watermarkNote =
            indexedPhoto.watermarkStatus === 'completed'
              ? 'Watermarked & indexed'
              : indexedPhoto.watermarkStatus === 'failed'
                ? 'Indexed (watermark retry needed)'
                : prepared.wasConvertedFromHeic
                  ? 'Converted from HEIC & indexed'
                  : 'Uploaded & indexed';
          queue[i] = {
            ...queue[i],
            status: 'success',
            progress: 100,
            facesDetected: indexedPhoto.faceCount,
            watermarkStatus: indexedPhoto.watermarkStatus,
            statusNote: watermarkNote,
          };
        } else {
          failedFiles.push(originalFile);
          queue[i] = {
            ...queue[i],
            status: 'error',
            progress: 100,
            watermarkStatus: indexedPhoto.watermarkStatus,
            errorMessage: indexedPhoto.processingError || 'Face indexing failed.',
          };
        }
        onQueueChange([...queue]);
      } catch (err) {
        failedFiles.push(originalFile);
        queue[i] = {
          ...queue[i],
          status: 'error',
          errorMessage:
            err instanceof Error ? err.message : 'Failed to convert, upload, or index image.',
        };
        onQueueChange([...queue]);
      }
    }

    if (processedPhotos.length > 0) {
      await refreshAdminData();
      const totalFaces = processedPhotos.reduce((sum, p) => sum + p.faceCount, 0);
      addToast({
        type: 'success',
        title: `${processedPhotos.length} Photo${processedPhotos.length > 1 ? 's' : ''} Uploaded`,
        description: `Indexed ${totalFaces} detected face${totalFaces === 1 ? '' : 's'} for the selected event.`,
      });
    }

    return { uploaded: processedPhotos, failedFiles };
  };

  const processOrRetryEventPhoto = async (photo: EventPhoto): Promise<EventPhoto> => {
    if (photo.processingStatus === 'completed') {
      return photo;
    }
    await ensureFaceModelsLoaded();
    const updated = await indexSinglePhotoInternal(photo, photo.imageUrl);
    await refreshAdminData();
    addToast({
      type: updated.processingStatus === 'completed' ? 'success' : 'error',
      title:
        updated.processingStatus === 'completed'
          ? 'Photo Indexed'
          : 'Re-indexing Failed',
      description:
        updated.processingStatus === 'completed'
          ? `Detected ${updated.faceCount} face${updated.faceCount === 1 ? '' : 's'} in ${updated.fileName}.`
          : updated.processingError,
    });
    return updated;
  };

  const applyOrRetryPhotoWatermark = async (
    photo: EventPhoto,
    force = false
  ): Promise<EventPhoto> => {
    if (!adminUser) {
      throw new Error('Admin authentication is required to apply watermarks.');
    }
    const idToken = await adminUser.getIdToken();
    try {
      const result = await applyWatermarkViaBackend(photo.id, idToken, force);
      const updated: EventPhoto = {
        ...photo,
        watermarkStatus: result.watermarkStatus,
        watermarkedUrl: result.watermarkedUrl,
        watermarkedThumbnailUrl: result.watermarkedThumbnailUrl,
        watermarkVersion: result.watermarkVersion,
        watermarkError: undefined,
      };
      addToast({
        type: 'success',
        title: result.skipped ? 'Already Watermarked' : 'Watermark Applied',
        description: result.skipped
          ? `"${photo.fileName}" already has the current Deven Jha Productions watermark.`
          : `Generated watermarked display & download versions for "${photo.fileName}".`,
      });
      await refreshAdminData();
      return updated;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Watermark generation failed.';
      addToast({
        type: 'error',
        title: 'Watermark Failed',
        description: message,
      });
      throw err;
    }
  };

  const backfillExistingPhotoWatermarks = async (options?: {
    eventId?: string;
    batchSize?: number;
    onBatchProgress?: (summary: BackfillWatermarksResponse) => void;
  }): Promise<{ processedCount: number; completedCount: number; failedCount: number }> => {
    if (!adminUser) {
      throw new Error('Admin authentication is required to backfill watermarks.');
    }
    const idToken = await adminUser.getIdToken();
    const batchSize = options?.batchSize ?? 8;

    let totalProcessed = 0;
    let totalCompleted = 0;
    let totalFailed = 0;
    let remaining = 1;
    let iterations = 0;

    while (remaining > 0 && iterations < 100) {
      iterations += 1;
      const summary = await backfillWatermarksViaBackend(idToken, {
        eventId: options?.eventId,
        batchSize,
        includeFailed: iterations === 1,
      });
      totalProcessed += summary.processedCount;
      totalCompleted += summary.completedCount;
      totalFailed += summary.failedCount;
      remaining = summary.remainingPendingCount;
      options?.onBatchProgress?.(summary);
      if (summary.processedCount === 0) break;
    }

    await refreshAdminData();
    addToast({
      type: totalFailed > 0 ? 'info' : 'success',
      title:
        totalProcessed === 0
          ? 'All Photos Already Watermarked'
          : 'Watermark Backfill Complete',
      description:
        totalProcessed === 0
          ? 'No pending existing photos needed watermarking.'
          : `Processed ${totalProcessed} photo(s): ${totalCompleted} watermarked, ${totalFailed} failed.`,
    });

    return {
      processedCount: totalProcessed,
      completedCount: totalCompleted,
      failedCount: totalFailed,
    };
  };

  const deleteEventPhoto = async (photo: EventPhoto): Promise<void> => {
    if (!adminUser) {
      throw new Error('Admin authentication is required to delete photos.');
    }
    const idToken = await adminUser.getIdToken();
    const cloudResult = await deleteFromCloudinarySafely(
      photo.cloudinaryPublicId,
      idToken
    );
    await deletePhotoDocAndDescriptors(photo.id);
    await removePhotoFromDevServer(photo.id);
    await refreshAdminData();
    addToast({
      type: cloudResult.cloudinaryDeleted ? 'success' : 'info',
      title: 'Photo & Descriptors Removed',
      description: cloudResult.message,
    });
  };

  const deleteAttendeeData = async (registrationId: string): Promise<void> => {
    if (!adminUser) {
      throw new Error('Admin authentication is required.');
    }
    await deleteAttendeePersonalData(registrationId);
    await purgeDevAttendeeRecords(registrationId);
    await refreshAdminData();
    addToast({
      type: 'info',
      title: 'Attendee Data Deleted',
      description:
        'Registration, selfie reference, match results, and download logs were permanently removed.',
    });
  };

  const updateAdminSettings = async (settings: AdminSettings): Promise<void> => {
    await saveAdminSettings(settings);
    setAdminSettings(settings);
    addToast({
      type: 'success',
      title: 'Settings Saved',
      description: 'Configuration updated in Firestore settings/general.',
    });
  };

  return (
    <AppContext.Provider
      value={{
        publicEvents,
        publicEventsLoading,
        publicEventsError,
        refreshPublicEvents,
        registrationDraft,
        matchedPhotos,
        matchSearchSummary,
        submitAttendeeRegistration,
        attachSelfieDescriptor,
        runAttendeeFaceSearch,
        logAttendeeDownload,
        adminUser,
        isAdminAuthenticated: Boolean(adminUser),
        authLoading,
        loginAdmin,
        logoutAdmin,
        adminLoading,
        adminError,
        dashboardCounts,
        adminEvents,
        adminEventsHasMore,
        loadMoreAdminEvents,
        recentUploads,
        adminRegistrations,
        registrationsHasMore,
        loadMoreRegistrations,
        adminDownloads,
        downloadsHasMore,
        loadMoreDownloads,
        adminSettings,
        refreshAdminData,
        createEvent,
        updateEvent,
        deleteEvent,
        toggleEventPublish,
        selectedPhotoEventId,
        setSelectedPhotoEventId,
        fetchEventPhotos,
        uploadEventPhotos,
        processOrRetryEventPhoto,
        applyOrRetryPhotoWatermark,
        backfillExistingPhotoWatermarks,
        deleteEventPhoto,
        deleteAttendeeData,
        updateAdminSettings,
        toasts,
        addToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
};
