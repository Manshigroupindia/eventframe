import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UploadCloud,
  Trash2,
  Images,
  CheckCircle2,
  Loader2,
  AlertCircle,
  XCircle,
  FolderOpen,
  RefreshCw,
  ScanFace,
  Calendar,
  MapPin,
  Stamp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  EventPhoto,
  UploadQueueItem,
  formatEventDisplayDate,
} from '../../types';
import { EventStatusBadge, ProcessingBadge } from '../../components/common/StatusBadge';
import {
  fetchPhotoCountForEvent,
  mapFirestoreError,
} from '../../services/firestoreService';
import { ensureFaceModelsLoaded } from '../../services/faceRecognitionService';
import { isWatermarkBackendConfigured } from '../../services/watermarkService';

export const AdminPhotosPage: React.FC = () => {
  const {
    adminEvents,
    adminLoading,
    adminError,
    refreshAdminData,
    selectedPhotoEventId,
    setSelectedPhotoEventId,
    fetchEventPhotos,
    uploadEventPhotos,
    processOrRetryEventPhoto,
    applyOrRetryPhotoWatermark,
    backfillExistingPhotoWatermarks,
    deleteEventPhoto,
    addToast,
  } = useApp();

  const [photos, setPhotos] = useState<EventPhoto[]>([]);
  const [totalEventCount, setTotalEventCount] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingPhotos, setLoadingPhotos] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [photosError, setPhotosError] = useState<string | null>(null);

  const [modelReady, setModelReady] = useState(false);
  const [modelLoadingText, setModelLoadingText] = useState('Initializing TensorFlow.js...');
  const [modelError, setModelError] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);
  const [watermarkRetryingId, setWatermarkRetryingId] = useState<string | null>(null);
  const [backfillingScope, setBackfillingScope] = useState<'event' | 'all' | null>(null);
  const [backfillStatusText, setBackfillStatusText] = useState<string | null>(null);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [failedUploadFiles, setFailedUploadFiles] = useState<File[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadRequestIdRef = useRef(0);

  useEffect(() => {
    ensureFaceModelsLoaded((stage) => setModelLoadingText(stage))
      .then(() => {
        setModelReady(true);
        setModelError(null);
      })
      .catch((err) => {
        setModelReady(false);
        setModelError(
          err instanceof Error ? err.message : 'Failed to load face recognition models.'
        );
      });
  }, []);

  // Ensure selectedPhotoEventId stays valid if events list changes
  useEffect(() => {
    if (
      selectedPhotoEventId &&
      adminEvents.length > 0 &&
      !adminEvents.some((ev) => ev.id === selectedPhotoEventId)
    ) {
      setSelectedPhotoEventId('');
    }
  }, [adminEvents, selectedPhotoEventId, setSelectedPhotoEventId]);

  const selectedEvent = useMemo(
    () => adminEvents.find((e) => e.id === selectedPhotoEventId) || null,
    [adminEvents, selectedPhotoEventId]
  );

  const loadPhotos = useCallback(
    async (eventId: string) => {
      const requestId = ++loadRequestIdRef.current;

      if (!eventId) {
        setPhotos([]);
        setTotalEventCount(0);
        setHasMore(false);
        setPhotosError(null);
        setLoadingPhotos(false);
        return;
      }

      setLoadingPhotos(true);
      setPhotosError(null);

      try {
        const [page, count] = await Promise.all([
          fetchEventPhotos(eventId, true),
          fetchPhotoCountForEvent(eventId),
        ]);

        if (loadRequestIdRef.current !== requestId) return;
        setPhotos(page.photos);
        setHasMore(page.hasMore);
        setTotalEventCount(count);
      } catch (err) {
        if (loadRequestIdRef.current !== requestId) return;
        setPhotos([]);
        setTotalEventCount(0);
        setHasMore(false);
        setPhotosError(mapFirestoreError(err));
      } finally {
        if (loadRequestIdRef.current === requestId) {
          setLoadingPhotos(false);
        }
      }
    },
    [fetchEventPhotos]
  );

  useEffect(() => {
    if (selectedEvent) {
      loadPhotos(selectedEvent.id);
    } else {
      setPhotos([]);
      setTotalEventCount(0);
      setHasMore(false);
      setPhotosError(null);
      setLoadingPhotos(false);
    }
  }, [selectedEvent, loadPhotos]);

  const stats = useMemo(() => {
    const processed = photos.filter((p) => p.processingStatus === 'completed').length;
    const failed = photos.filter((p) => p.processingStatus === 'failed').length;
    const pendingOrProcessing = photos.filter(
      (p) => p.processingStatus === 'pending' || p.processingStatus === 'processing'
    ).length;
    const detectedFaces = photos.reduce((acc, p) => acc + (p.faceCount || 0), 0);
    const watermarked = photos.filter((p) => p.watermarkStatus === 'completed').length;
    const watermarkPendingOrFailed = photos.filter(
      (p) => p.watermarkStatus !== 'completed'
    ).length;
    return {
      total: Math.max(totalEventCount, photos.length),
      processed,
      failed,
      pendingOrProcessing,
      detectedFaces,
      watermarked,
      watermarkPendingOrFailed,
    };
  }, [photos, totalEventCount]);

  const queueSummary = useMemo(() => {
    const total = uploadQueue.length;
    const succeeded = uploadQueue.filter((i) => i.status === 'success').length;
    const failed = uploadQueue.filter((i) => i.status === 'error').length;
    return { total, succeeded, failed };
  }, [uploadQueue]);

  const processUploadBatch = async (rawFiles: File[], skipDuplicateCheck = false) => {
    if (!selectedEvent) {
      addToast({
        type: 'error',
        title: 'Event Selection Required',
        description: 'Please select an event before uploading photos.',
      });
      return;
    }

    if (rawFiles.length === 0 || uploading) return;

    const existingNames = new Set(
      photos.map((p) => p.fileName.trim().toLowerCase())
    );
    const seenInBatch = new Set<string>();
    const uniqueFiles: File[] = [];
    let skippedCount = 0;

    for (const file of rawFiles) {
      const normalized = file.name.trim().toLowerCase();
      if (!skipDuplicateCheck && (existingNames.has(normalized) || seenInBatch.has(normalized))) {
        skippedCount++;
        continue;
      }
      seenInBatch.add(normalized);
      uniqueFiles.push(file);
    }

    if (skippedCount > 0) {
      addToast({
        type: 'info',
        title: `Skipped ${skippedCount} Duplicate File${skippedCount > 1 ? 's' : ''}`,
        description: 'Files already uploaded to this event were skipped to prevent duplicate indexing.',
      });
    }

    if (uniqueFiles.length === 0) return;

    setUploading(true);
    setFailedUploadFiles([]);
    try {
      const result = await uploadEventPhotos(
        selectedEvent.id,
        uniqueFiles,
        setUploadQueue
      );
      if (result.uploaded.length > 0) {
        setPhotos((prev) => [...result.uploaded, ...prev]);
        setTotalEventCount((prev) => prev + result.uploaded.length);
      }
      setFailedUploadFiles(result.failedFiles);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Upload & Indexing Error',
        description: err instanceof Error ? err.message : 'Unable to upload photos.',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    await processUploadBatch(Array.from(fileList), false);
  };

  const handleRetryFailedUploads = async () => {
    if (failedUploadFiles.length === 0 || uploading) return;
    await processUploadBatch([...failedUploadFiles], true);
  };

  const handleRetrySingle = async (photo: EventPhoto) => {
    setRetryingId(photo.id);
    try {
      const updated = await processOrRetryEventPhoto(photo);
      setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Retry Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setRetryingId(null);
    }
  };

  const handleRetryAllFailed = async () => {
    const targets = photos.filter(
      (p) => p.processingStatus === 'failed' || p.processingStatus === 'pending'
    );
    if (targets.length === 0 || retryingAll) return;
    setRetryingAll(true);
    try {
      for (const item of targets) {
        const updated = await processOrRetryEventPhoto(item);
        setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      }
    } finally {
      setRetryingAll(false);
    }
  };

  const handleRetryWatermark = async (photo: EventPhoto) => {
    setWatermarkRetryingId(photo.id);
    try {
      const updated = await applyOrRetryPhotoWatermark(photo, true);
      setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch {
      // Toast already surfaced by applyOrRetryPhotoWatermark; reload list to reflect failed status
      if (selectedEvent) await loadPhotos(selectedEvent.id);
    } finally {
      setWatermarkRetryingId(null);
    }
  };

  const handleBackfillWatermarks = async (scope: 'event' | 'all') => {
    if (backfillingScope) return;
    setBackfillingScope(scope);
    setBackfillStatusText('Preparing Deven Jha Productions watermark batch...');
    try {
      await backfillExistingPhotoWatermarks({
        eventId: scope === 'event' ? selectedEvent?.id : undefined,
        batchSize: 8,
        onBatchProgress: (summary) => {
          setBackfillStatusText(
            `Processed batch: ${summary.completedCount} watermarked, ${summary.failedCount} failed, ${summary.remainingPendingCount} remaining...`
          );
        },
      });
      if (selectedEvent) {
        await loadPhotos(selectedEvent.id);
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Watermark Backfill Error',
        description:
          err instanceof Error
            ? err.message
            : 'Unable to run Cloudinary watermark backfill.',
      });
    } finally {
      setBackfillingScope(null);
      setBackfillStatusText(null);
    }
  };

  const handleLoadMore = async () => {
    if (!selectedEvent || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await fetchEventPhotos(selectedEvent.id, false);
      setPhotos((prev) => [...prev, ...next.photos]);
      setHasMore(next.hasMore);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Load Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const handleDelete = async (photo: EventPhoto) => {
    setDeletingId(photo.id);
    try {
      await deleteEventPhoto(photo);
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      setTotalEventCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Photo Management &amp; Face Indexing
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Select an event, upload JPG/PNG/WebP/HEIC/HEIF photos to Cloudinary, and index
            facial descriptors in Firestore.
          </p>
        </div>

        <button
          type="button"
          disabled={adminLoading}
          onClick={() => {
            refreshAdminData();
            if (selectedEvent) loadPhotos(selectedEvent.id);
          }}
          className="self-start inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Model Readiness Banner */}
      {modelError ? (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-crimson-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Face Recognition Models Error</p>
            <p className="mt-0.5">{modelError}</p>
          </div>
        </div>
      ) : !modelReady ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Loader2 className="h-4 w-4 animate-spin text-amber-600 shrink-0" />
          <span>{modelLoadingText}</span>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <ScanFace className="h-4 w-4 text-emerald-600" />
            TensorFlow.js, face-api models &amp; HEIC/HEIF converter ready
          </span>
          <span className="text-[11px] font-medium text-emerald-700">
            Supports JPG, PNG, WebP, HEIC, HEIF
          </span>
        </div>
      )}

      {/* Existing Photos Watermark Backfill Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amberwarm-400/20 text-navy-900">
              <Stamp className="h-4 w-4 text-crimson-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-navy-900">
                Deven Jha Productions Watermark Pipeline
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                New uploads automatically generate a separate watermarked version while keeping
                original images untouched for face recognition. Run a safe batch job to watermark
                previously uploaded photos.
              </p>
              {backfillStatusText && (
                <p className="mt-1.5 text-xs font-semibold text-navy-900">
                  {backfillStatusText}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {selectedEvent && (
              <button
                type="button"
                disabled={Boolean(backfillingScope) || !isWatermarkBackendConfigured()}
                onClick={() => handleBackfillWatermarks('event')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-navy-900 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-navy-900 hover:text-white transition-colors disabled:opacity-50"
              >
                {backfillingScope === 'event' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Stamp className="h-3.5 w-3.5" />
                )}
                Watermark Event Photos
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(backfillingScope) || !isWatermarkBackendConfigured()}
              onClick={() => handleBackfillWatermarks('all')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors disabled:opacity-50"
            >
              {backfillingScope === 'all' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Stamp className="h-3.5 w-3.5 text-amberwarm-400" />
              )}
              Watermark All Existing Photos
            </button>
          </div>
        </div>
        {!isWatermarkBackendConfigured() && (
          <p className="mt-2 text-[11px] text-amber-700">
            Configure <code>VITE_MATCHING_BACKEND_URL</code> to enable server-side Cloudinary
            watermark derivation; attendee previews and downloads still embed{' '}
            <code>sticker.png</code> safely on the client as fallback.
          </p>
        )}
      </section>

      {/* 1. Prominent Event Selector Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <label
              htmlFor="photo-event-select"
              className="block text-xs font-bold uppercase tracking-wider text-crimson-600"
            >
              Step 1 — Select Target Event *
            </label>
            <p className="mt-1 text-xs text-slate-500">
              All uploaded photos and indexed face descriptors are saved strictly under the
              selected event ID.
            </p>
          </div>

          <div className="w-full lg:w-[440px]">
            {adminLoading && adminEvents.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-crimson-600" />
                Loading events from Firestore...
              </div>
            ) : (
              <select
                id="photo-event-select"
                disabled={uploading || adminEvents.length === 0}
                value={selectedPhotoEventId}
                onChange={(e) => {
                  setSelectedPhotoEventId(e.target.value);
                  setUploadQueue([]);
                  setFailedUploadFiles([]);
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-navy-900 shadow-sm focus:border-navy-900 focus:bg-white focus:outline-none disabled:opacity-60"
              >
                <option value="">-- Select an Event --</option>
                {adminEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} — {formatEventDisplayDate(ev.eventDate)} [{ev.status.toUpperCase()}]
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {adminError && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-crimson-700">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {adminError}
            </span>
            <button
              type="button"
              onClick={refreshAdminData}
              className="rounded-lg bg-crimson-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-crimson-700"
            >
              Retry
            </button>
          </div>
        )}
      </section>

      {!adminLoading && adminEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FolderOpen className="mx-auto h-10 w-10 text-crimson-600" />
          <h2 className="mt-3 font-serif text-xl font-bold text-navy-900">
            No Events Found in Firestore
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Create an event first before uploading photographs and indexing faces.
          </p>
          <Link
            to="/admin/events/new"
            className="mt-5 inline-flex rounded-lg bg-crimson-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-crimson-700"
          >
            Create Event
          </Link>
        </div>
      ) : !selectedEvent ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Images className="mx-auto h-10 w-10 text-navy-900/50" />
          <h2 className="mt-3 font-serif text-xl font-bold text-navy-900">
            Select an Event to Manage Photos
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
            Choose an event from the selector above to view existing photos, upload new
            JPG/PNG/HEIC batches, and index faces.
          </p>
        </div>
      ) : (
        <>
          {/* Selected Event Summary Banner */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-navy-900/15 bg-navy-900 px-5 py-4 text-white shadow-sm">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-amberwarm-400">
                Uploading &amp; Managing Photos For
              </span>
              <h2 className="mt-0.5 font-serif text-xl font-bold text-white">
                {selectedEvent.title}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-amberwarm-400" />
                  {formatEventDisplayDate(selectedEvent.eventDate)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-amberwarm-400" />
                  {selectedEvent.venue}, {selectedEvent.city}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <EventStatusBadge status={selectedEvent.status} />
            </div>
          </div>

          {/* 4 Event Processing Counters */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Uploaded Photos
              </p>
              <p className="mt-1.5 font-serif text-2xl font-bold text-navy-900">
                {stats.total}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Processed Photos
              </p>
              <p className="mt-1.5 font-serif text-2xl font-bold text-emerald-700">
                {stats.processed}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Detected Faces
              </p>
              <p className="mt-1.5 font-serif text-2xl font-bold text-navy-900">
                {stats.detectedFaces}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Failed / Pending
                </p>
                <p className="mt-1.5 font-serif text-2xl font-bold text-crimson-600">
                  {stats.failed + stats.pendingOrProcessing}
                </p>
              </div>
              {stats.failed + stats.pendingOrProcessing > 0 && (
                <button
                  type="button"
                  disabled={retryingAll || !modelReady}
                  onClick={handleRetryAllFailed}
                  className="inline-flex items-center gap-1 rounded-lg bg-crimson-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${retryingAll ? 'animate-spin' : ''}`}
                  />
                  Retry All
                </button>
              )}
            </div>
          </div>

          {/* Drag & Drop Cloudinary + HEIC Conversion + Face Indexing Panel */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
              isDragging
                ? 'border-crimson-600 bg-rose-50/60'
                : 'border-slate-300 bg-white hover:border-navy-900/50'
            }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900/5 text-crimson-600">
              {uploading ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <UploadCloud className="h-7 w-7" />
              )}
            </div>

            <h3 className="mt-4 font-serif text-xl font-bold text-navy-900">
              {uploading
                ? `Uploading & Indexing for ${selectedEvent.title}...`
                : `Upload Photos to ${selectedEvent.title}`}
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 max-w-lg mx-auto">
              Drag and drop mixed batches of <strong>JPG, JPEG, PNG, WebP, HEIC, or HEIF</strong>{' '}
              photos. HEIC/HEIF files convert automatically to high-quality JPEG before
              Cloudinary upload and face indexing.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/*"
                multiple
                disabled={uploading || !modelReady}
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading || !modelReady}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 transition-colors disabled:opacity-50"
              >
                <Images className="h-4 w-4 text-amberwarm-400" />
                {uploading
                  ? 'Upload & Indexing in Progress...'
                  : 'Select Photos to Upload & Index'}
              </button>
            </div>

            {/* Bulk Upload Queue & Summary */}
            {uploadQueue.length > 0 && (
              <div className="mt-6 max-w-2xl mx-auto text-left space-y-3 border-t border-slate-100 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-navy-900">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Total: {queueSummary.total}</span>
                    <span className="text-emerald-700">
                      Successful: {queueSummary.succeeded}
                    </span>
                    <span className="text-crimson-600">
                      Failed: {queueSummary.failed}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {!uploading && failedUploadFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRetryFailedUploads}
                        className="inline-flex items-center gap-1 rounded-lg bg-crimson-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-crimson-700"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry Failed Uploads ({failedUploadFiles.length})
                      </button>
                    )}
                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadQueue([]);
                          setFailedUploadFiles([]);
                        }}
                        className="text-slate-500 hover:text-crimson-600"
                      >
                        Clear Queue
                      </button>
                    )}
                  </div>
                </div>

                {uploadQueue.map((item) => (
                  <div
                    key={item.localId}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.fileName}
                        className="h-10 w-10 rounded-lg object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-[10px] font-bold text-slate-500">
                        HEIC
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-navy-900">
                          {item.fileName}
                        </p>
                        <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                          {item.status === 'success'
                            ? `Indexed (${item.facesDetected ?? 0} faces)${
                                item.watermarkStatus === 'completed'
                                  ? ' • Watermarked'
                                  : ''
                              }`
                            : item.status === 'converting'
                              ? item.statusNote || 'Converting HEIC...'
                              : item.status === 'indexing'
                                ? 'Detecting faces...'
                                : item.status === 'watermarking'
                                  ? 'Applying watermark...'
                                  : item.status === 'error'
                                    ? 'Failed'
                                    : `${item.progress}%`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full transition-all duration-150 ${
                            item.status === 'error'
                              ? 'bg-crimson-600'
                              : item.status === 'success'
                                ? 'bg-emerald-600'
                                : 'bg-navy-900'
                          }`}
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      {item.statusNote && item.status !== 'error' && item.status !== 'success' && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          {item.statusNote}
                        </p>
                      )}
                      {item.errorMessage && (
                        <p className="mt-1 text-[11px] text-crimson-600">
                          {item.errorMessage}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">
                      {item.status === 'success' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      {item.status === 'error' && (
                        <XCircle className="h-4 w-4 text-crimson-600" />
                      )}
                      {(item.status === 'converting' ||
                        item.status === 'uploading' ||
                        item.status === 'indexing' ||
                        item.status === 'watermarking') && (
                        <Loader2 className="h-4 w-4 animate-spin text-navy-900" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Firestore Photo Gallery */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Event Photos ({stats.total})
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Completed photos are skipped on re-upload to avoid duplicate indexing
              </span>
            </div>

            {loadingPhotos ? (
              <div className="py-12 flex flex-col items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
                <p className="mt-2 text-xs text-slate-500">
                  Loading event photos from Firestore...
                </p>
              </div>
            ) : photosError ? (
              <div className="my-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-crimson-700">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {photosError}
                </span>
                <button
                  type="button"
                  onClick={() => loadPhotos(selectedEvent.id)}
                  className="shrink-0 rounded-lg bg-crimson-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-crimson-700"
                >
                  Retry Loading
                </button>
              </div>
            ) : photos.length > 0 ? (
              <>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition-shadow hover:shadow-md"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-navy-950">
                        <img
                          src={photo.thumbnailUrl || photo.imageUrl}
                          alt={photo.fileName}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                        <button
                          type="button"
                          disabled={deletingId === photo.id}
                          onClick={() => handleDelete(photo)}
                          aria-label={`Delete ${photo.fileName}`}
                          className="absolute top-2 right-2 rounded-lg bg-navy-950/75 p-1.5 text-white opacity-90 hover:bg-crimson-600 transition-colors disabled:opacity-50"
                        >
                          {deletingId === photo.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="p-3 space-y-2">
                        <p className="truncate text-xs font-bold text-navy-900">
                          {photo.fileName}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <ProcessingBadge status={photo.processingStatus} />
                          <span className="text-[11px] font-medium text-slate-500">
                            {photo.faceCount} face{photo.faceCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                              photo.watermarkStatus === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : photo.watermarkStatus === 'failed'
                                  ? 'bg-rose-50 text-crimson-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            <Stamp className="h-2.5 w-2.5" />
                            {photo.watermarkStatus === 'completed'
                              ? 'Watermarked'
                              : photo.watermarkStatus === 'failed'
                                ? 'Watermark Failed'
                                : 'Watermark Pending'}
                          </span>
                        </div>
                        {photo.watermarkError && (
                          <p className="text-[11px] text-crimson-600 line-clamp-2">
                            {photo.watermarkError}
                          </p>
                        )}
                        {photo.processingError && (
                          <p className="text-[11px] text-crimson-600 line-clamp-2">
                            {photo.processingError}
                          </p>
                        )}
                        {photo.watermarkStatus !== 'completed' &&
                          isWatermarkBackendConfigured() && (
                            <button
                              type="button"
                              disabled={watermarkRetryingId === photo.id}
                              onClick={() => handleRetryWatermark(photo)}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-navy-900/20 bg-slate-100 py-1.5 text-[11px] font-semibold text-navy-900 hover:bg-slate-200 disabled:opacity-50"
                            >
                              <Stamp
                                className={`h-3 w-3 ${
                                  watermarkRetryingId === photo.id ? 'animate-pulse' : ''
                                }`}
                              />
                              {watermarkRetryingId === photo.id
                                ? 'Watermarking...'
                                : 'Apply / Retry Watermark'}
                            </button>
                          )}
                        {(photo.processingStatus === 'failed' ||
                          photo.processingStatus === 'pending') && (
                          <button
                            type="button"
                            disabled={retryingId === photo.id || !modelReady}
                            onClick={() => handleRetrySingle(photo)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-crimson-600/30 bg-rose-50 py-1.5 text-[11px] font-semibold text-crimson-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                retryingId === photo.id ? 'animate-spin' : ''
                              }`}
                            />
                            {retryingId === photo.id
                              ? 'Indexing...'
                              : 'Retry Face Indexing'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {hasMore && (
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={handleLoadMore}
                      className="rounded-lg border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {loadingMore ? 'Loading...' : 'Load More Photos'}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                No photographs uploaded to <strong>{selectedEvent.title}</strong> yet.
                Drop JPG, PNG, WebP, or HEIC images above to upload and index faces.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
