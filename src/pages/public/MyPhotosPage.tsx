import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Download,
  CheckSquare,
  Square,
  Maximize2,
  Images,
  RefreshCw,
  ArrowLeft,
  Camera,
  ShieldCheck,
  AlertTriangle,
  ImageOff,
  Loader2,
} from 'lucide-react';
import { MatchSearchSummary, useApp } from '../../context/AppContext';
import { PhotoLightbox } from '../../components/public/PhotoLightbox';
import {
  EventPhoto,
  MatchedPhotoResult,
  formatEventDisplayDate,
} from '../../types';
import { devMatchLog } from '../../services/matchingService';
import {
  ZipEntryInput,
  buildZipArchiveBlob,
  downloadBlobFile,
  getWatermarkedPreviewUrl,
  resolveWatermarkedDownloadBlob,
} from '../../services/watermarkService';

export const MyPhotosPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const {
    publicEvents,
    registrationDraft,
    matchedPhotos,
    matchSearchSummary,
    logAttendeeDownload,
    addToast,
  } = useApp();

  const event = publicEvents.find((e) => e.id === eventId) || publicEvents[0];
  const targetEventId = eventId || event?.id || '';

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Set<string>>(new Set());
  const [fallbackPreviews, setFallbackPreviews] = useState<Record<string, string>>({});
  const [downloadingMode, setDownloadingMode] = useState<string | null>(null);
  const [downloadProgressLabel, setDownloadProgressLabel] = useState<string | null>(null);

  // Restore from sessionStorage if the visitor reloaded the results page directly
  const { effectiveMatches, effectiveSummary } = useMemo(() => {
    let rawMatches = matchedPhotos;
    let rawSummary: MatchSearchSummary | null = matchSearchSummary;

    if (rawMatches.length === 0 && targetEventId) {
      try {
        const cached = sessionStorage.getItem(`ef_match_results_${targetEventId}`);
        if (cached) {
          const parsed = JSON.parse(cached) as {
            matches?: MatchedPhotoResult[];
            summary?: MatchSearchSummary;
          };
          if (Array.isArray(parsed.matches)) {
            rawMatches = parsed.matches;
          }
          if (parsed.summary) {
            rawSummary = parsed.summary;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    // Enforce strict event isolation on rendering
    const scopedMatches = rawMatches.filter((m) => m.eventId === targetEventId);
    return { effectiveMatches: scopedMatches, effectiveSummary: rawSummary };
  }, [matchedPhotos, matchSearchSummary, targetEventId]);

  useEffect(() => {
    devMatchLog('[MATCH] Results screen ready', {
      eventId: targetEventId,
      renderedCount: effectiveMatches.length,
    });
  }, [targetEventId, effectiveMatches.length]);

  // For any legacy photo not yet backfilled server-side, composite sticker.png cleanly for preview
  useEffect(() => {
    let active = true;
    const missingWatermark = effectiveMatches.filter(
      (m) => !m.isWatermarked && !m.watermarkedUrl
    );
    if (missingWatermark.length === 0) return;

    void Promise.all(
      missingWatermark.map(async (item) => {
        try {
          const preview = await getWatermarkedPreviewUrl({
            url: item.thumbnailUrl || item.imageUrl,
            isWatermarked: false,
            fileName: item.fileName,
          });
          return [item.photoId, preview] as const;
        } catch {
          return null;
        }
      })
    ).then((pairs) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) updates[pair[0]] = pair[1];
      }
      if (Object.keys(updates).length > 0) {
        setFallbackPreviews((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [effectiveMatches]);

  const lightboxPhotos: EventPhoto[] = useMemo(
    () =>
      effectiveMatches.map((m) => {
        const isAlreadyWatermarked = Boolean(m.isWatermarked || m.watermarkedUrl);
        return {
          id: m.photoId,
          eventId: m.eventId,
          cloudinaryPublicId: m.photoId,
          imageUrl: m.watermarkedUrl || m.imageUrl,
          thumbnailUrl:
            m.watermarkedThumbnailUrl ||
            fallbackPreviews[m.photoId] ||
            m.thumbnailUrl,
          ...(m.watermarkedUrl ? { watermarkedUrl: m.watermarkedUrl } : {}),
          ...(m.watermarkedThumbnailUrl
            ? { watermarkedThumbnailUrl: m.watermarkedThumbnailUrl }
            : {}),
          watermarkStatus: isAlreadyWatermarked ? 'completed' : 'pending',
          fileName: m.fileName,
          uploadedAt: `${m.confidence}% Match (dist ${m.distance.toFixed(3)})`,
          processingStatus: 'completed',
          faceCount: m.matchedFacesCount,
        };
      }),
    [effectiveMatches, fallbackPreviews]
  );

  const allSelected =
    effectiveMatches.length > 0 && selectedIds.length === effectiveMatches.length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(effectiveMatches.map((p) => p.photoId));
    }
  };

  const markImageBroken = (photoId: string) => {
    setBrokenPhotoIds((prev) => {
      if (prev.has(photoId)) return prev;
      const next = new Set(prev);
      next.add(photoId);
      return next;
    });
  };

  const toDownloadInput = (photo: MatchedPhotoResult | EventPhoto) => {
    const isWatermarked =
      'isWatermarked' in photo
        ? Boolean(photo.isWatermarked || photo.watermarkedUrl)
        : Boolean(
            photo.watermarkedUrl ||
              ('watermarkStatus' in photo && photo.watermarkStatus === 'completed')
          );

    return {
      imageUrl: photo.imageUrl,
      watermarkedUrl: photo.watermarkedUrl,
      isWatermarked,
      fileName: photo.fileName,
    };
  };

  const handleDownloadSingle = async (photo: MatchedPhotoResult | EventPhoto) => {
    if (downloadingMode) return;
    const id = 'photoId' in photo ? photo.photoId : photo.id;
    setDownloadingMode(`single:${id}`);
    setDownloadProgressLabel(`Preparing watermarked photo "${photo.fileName}"...`);
    try {
      const { blob, downloadFileName } = await resolveWatermarkedDownloadBlob(
        toDownloadInput(photo)
      );
      downloadBlobFile(blob, downloadFileName);
      await logAttendeeDownload(targetEventId, [id]);
      addToast({
        type: 'success',
        title: 'Watermarked Photo Saved',
        description: `Downloaded "${downloadFileName}" with Deven Jha Productions watermark.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Download Failed',
        description:
          err instanceof Error
            ? err.message
            : 'Unable to download watermarked photo. Please retry.',
      });
    } finally {
      setDownloadingMode(null);
      setDownloadProgressLabel(null);
    }
  };

  const downloadBulkItems = async (
    items: MatchedPhotoResult[],
    modeKey: 'selected' | 'all'
  ) => {
    if (items.length === 0 || downloadingMode) return;
    setDownloadingMode(modeKey);
    try {
      if (items.length === 1) {
        setDownloadProgressLabel(`Preparing watermarked photo "${items[0].fileName}"...`);
        const { blob, downloadFileName } = await resolveWatermarkedDownloadBlob(
          toDownloadInput(items[0])
        );
        downloadBlobFile(blob, downloadFileName);
      } else {
        const zipEntries: ZipEntryInput[] = [];
        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          setDownloadProgressLabel(
            `Preparing watermarked ZIP (${idx + 1}/${items.length}): ${item.fileName}...`
          );
          const { blob, downloadFileName } = await resolveWatermarkedDownloadBlob(
            toDownloadInput(item)
          );
          const buffer = await blob.arrayBuffer();
          zipEntries.push({
            fileName: downloadFileName,
            data: new Uint8Array(buffer),
          });
        }
        const zipBlob = buildZipArchiveBlob(zipEntries);
        const eventSlug = (event?.slug || targetEventId || 'eventframe')
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-');
        const zipName = `${eventSlug}-${modeKey === 'all' ? 'all-photos' : 'selected-photos'}.zip`;
        downloadBlobFile(zipBlob, zipName);
      }

      await logAttendeeDownload(
        targetEventId,
        items.map((c) => c.photoId)
      );
      addToast({
        type: 'success',
        title:
          items.length === 1
            ? 'Watermarked Photo Downloaded'
            : `Downloaded ${items.length} Watermarked Photos (ZIP)`,
        description:
          items.length === 1
            ? 'Your watermarked photograph has been saved.'
            : 'All photos inside the ZIP archive contain the Deven Jha Productions watermark.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Bulk Download Failed',
        description:
          err instanceof Error
            ? err.message
            : 'Could not prepare watermarked download bundle.',
      });
    } finally {
      setDownloadingMode(null);
      setDownloadProgressLabel(null);
    }
  };

  const handleDownloadSelected = async () => {
    if (selectedIds.length === 0) return;
    const chosen = effectiveMatches.filter((p) => selectedIds.includes(p.photoId));
    await downloadBulkItems(chosen, 'selected');
  };

  const handleDownloadAll = async () => {
    await downloadBulkItems(effectiveMatches, 'all');
  };

  return (
    <div className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={event ? `/events/${event.id}` : '/events'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Event
          </Link>

          <Link
            to={`/events/${targetEventId}/scan`}
            className="inline-flex items-center gap-1.5 rounded-full border border-ivory-300 bg-white px-4 py-1.5 text-xs font-semibold text-navy-900 hover:bg-ivory-100"
          >
            <RefreshCw className="h-3.5 w-3.5 text-crimson-600" />
            New Selfie Scan
          </Link>
        </div>

        {effectiveSummary?.mode === 'development-local' && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              <strong>Development-Only Local Matching Mode:</strong> Results were matched
              using real 128-d face descriptors &amp; Euclidean distance (threshold{' '}
              <code>{effectiveSummary.thresholdUsed}</code>) via local dev backend. Production
              deployments require server-side Cloud Functions (
              <code>VITE_MATCHING_BACKEND_URL</code>).
            </p>
          </div>
        )}

        <div className="mt-4 rounded-3xl border border-ivory-300 bg-white p-6 sm:p-8 shadow-card">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              {registrationDraft?.selfieUrl && (
                <img
                  src={registrationDraft.selfieUrl}
                  alt={registrationDraft.fullName}
                  className="h-16 w-16 rounded-full object-cover border-2 border-amberwarm-400 shadow-sm shrink-0"
                />
              )}
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-[11px] font-bold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Your Private Matched Gallery
                </span>
                <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-navy-900">
                  {registrationDraft?.fullName
                    ? `${registrationDraft.fullName}’s Moments`
                    : 'Your Matched Event Photos'}
                </h1>
                {event && (
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="font-semibold text-navy-900">{event.title}</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-crimson-600" />
                      {formatEventDisplayDate(event.eventDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-crimson-600" />
                      {event.city}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-ivory-300 bg-ivory-50 px-5 py-3.5">
              <Images className="h-6 w-6 text-crimson-600" />
              <div>
                <p className="font-serif text-2xl font-bold text-navy-900 leading-none">
                  {effectiveMatches.length}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Matched Photos
                </p>
              </div>
            </div>
          </div>

          {effectiveMatches.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-200 pt-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="inline-flex items-center gap-2 rounded-full border border-ivory-300 bg-ivory-50 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-ivory-200/70 transition-colors"
                >
                  {allSelected ? (
                    <CheckSquare className="h-4 w-4 text-crimson-600" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-400" />
                  )}
                  {allSelected ? 'Deselect All' : 'Select All'}
                </button>
                <span className="text-xs font-medium text-slate-500">
                  {selectedIds.length} selected
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadSelected}
                  disabled={selectedIds.length === 0 || Boolean(downloadingMode)}
                  className="inline-flex items-center gap-2 rounded-full border border-navy-900 bg-white px-5 py-2 text-xs font-semibold text-navy-900 transition-colors hover:bg-navy-900 hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                >
                  {downloadingMode === 'selected' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download Selected ({selectedIds.length})
                </button>

                <button
                  type="button"
                  onClick={handleDownloadAll}
                  disabled={Boolean(downloadingMode)}
                  className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-crimson-700 transition-colors disabled:opacity-50"
                >
                  {downloadingMode === 'all' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download All ({effectiveMatches.length})
                </button>
              </div>
            </div>
          )}
          {downloadProgressLabel && (
            <p className="mt-3 text-xs font-semibold text-navy-900 flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-crimson-600" />
              {downloadProgressLabel}
            </p>
          )}
        </div>

        {effectiveMatches.length > 0 ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {effectiveMatches.map((photo, index) => {
              const isSelected = selectedIds.includes(photo.photoId);
              const isBroken = brokenPhotoIds.has(photo.photoId);
              const displayTitle = photo.fileName
                .replace(/\.[^/.]+$/, '')
                .replace(/[-_]/g, ' ');
              return (
                <div
                  key={photo.photoId}
                  className={`group relative overflow-hidden rounded-2xl border bg-white shadow-card transition-all ${
                    isSelected
                      ? 'border-crimson-600 ring-2 ring-crimson-600/25'
                      : 'border-ivory-300 hover:shadow-card-hover'
                  }`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-navy-950 flex items-center justify-center">
                    {isBroken ? (
                      <div className="flex flex-col items-center justify-center px-4 text-center text-slate-300">
                        <ImageOff className="h-8 w-8 text-amberwarm-400 mb-2" />
                        <p className="text-xs font-semibold">Image preview unavailable</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Click Save to open original file
                        </p>
                      </div>
                    ) : (
                      <img
                        src={
                          photo.watermarkedThumbnailUrl ||
                          fallbackPreviews[photo.photoId] ||
                          photo.thumbnailUrl ||
                          photo.imageUrl
                        }
                        alt={displayTitle}
                        onClick={() => setLightboxIndex(index)}
                        onError={() => markImageBroken(photo.photoId)}
                        className="h-full w-full cursor-pointer object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => toggleSelect(photo.photoId)}
                      aria-label={
                        isSelected ? `Deselect ${displayTitle}` : `Select ${displayTitle}`
                      }
                      className={`absolute top-3 left-3 flex h-8 w-8 items-center justify-center rounded-full shadow-md transition-colors ${
                        isSelected
                          ? 'bg-crimson-600 text-white'
                          : 'bg-white/90 text-navy-900 hover:bg-white'
                      }`}
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setLightboxIndex(index)}
                      aria-label={`Preview ${displayTitle}`}
                      className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-navy-950/70 text-white opacity-90 hover:bg-navy-900 transition-opacity"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>

                    <span className="absolute bottom-2.5 left-2.5 rounded-full bg-navy-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-amberwarm-400 backdrop-blur-sm">
                      {photo.confidence}% Match • dist {photo.distance.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-serif text-base font-bold text-navy-900">
                        {displayTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Event-verified high resolution
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(downloadingMode)}
                      onClick={() => handleDownloadSingle(photo)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amberwarm-500 px-3.5 py-1.5 text-xs font-bold text-navy-950 hover:bg-amberwarm-400 transition-colors disabled:opacity-50"
                    >
                      {downloadingMode === `single:${photo.photoId}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-dashed border-ivory-400 bg-white px-6 py-16 text-center shadow-card">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ivory-100 text-crimson-600">
              <Camera className="h-8 w-8" />
            </div>
            <h2 className="mt-5 font-serif text-2xl font-bold text-navy-900">
              No Matched Photos Found
            </h2>
            <p className="mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
              No indexed photos in{' '}
              <strong className="text-navy-900">{event?.title || 'this event'}</strong>{' '}
              matched your selfie within the active similarity threshold. Try retaking a
              clearer front-facing selfie or check back after photographers finish uploading.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={`/events/${targetEventId}/scan`}
                className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-crimson-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retake Selfie Scan
              </Link>
              <Link
                to="/events"
                className="inline-flex items-center gap-2 rounded-full border border-ivory-300 bg-ivory-50 px-6 py-2.5 text-xs font-semibold text-navy-900 hover:bg-ivory-200/70"
              >
                Browse Other Events
              </Link>
            </div>
          </div>
        )}
      </div>

      <PhotoLightbox
        photos={lightboxPhotos}
        currentIndex={lightboxIndex}
        selectedIds={selectedIds}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(idx) => setLightboxIndex(idx)}
        onToggleSelect={toggleSelect}
        onDownloadSingle={handleDownloadSingle}
      />
    </div>
  );
};
