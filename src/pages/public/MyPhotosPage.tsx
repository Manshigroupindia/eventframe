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
} from 'lucide-react';
import { MatchSearchSummary, useApp } from '../../context/AppContext';
import { PhotoLightbox } from '../../components/public/PhotoLightbox';
import {
  EventPhoto,
  MatchedPhotoResult,
  formatEventDisplayDate,
} from '../../types';
import { devMatchLog } from '../../services/matchingService';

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

  const lightboxPhotos: EventPhoto[] = useMemo(
    () =>
      effectiveMatches.map((m) => ({
        id: m.photoId,
        eventId: m.eventId,
        cloudinaryPublicId: m.photoId,
        imageUrl: m.imageUrl,
        thumbnailUrl: m.thumbnailUrl,
        fileName: m.fileName,
        uploadedAt: `${m.confidence}% Match (dist ${m.distance.toFixed(3)})`,
        processingStatus: 'completed',
        faceCount: m.matchedFacesCount,
      })),
    [effectiveMatches]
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

  const downloadImageUrl = async (url: string, fileName: string) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Image download failed');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDownloadSingle = async (photo: MatchedPhotoResult | EventPhoto) => {
    const id = 'photoId' in photo ? photo.photoId : photo.id;
    await downloadImageUrl(photo.imageUrl, photo.fileName);
    await logAttendeeDownload(targetEventId, [id]);
    addToast({
      type: 'success',
      title: 'Download Started',
      description: `Downloading "${photo.fileName}" in high resolution.`,
    });
  };

  const handleDownloadSelected = async () => {
    if (selectedIds.length === 0) return;
    const chosen = effectiveMatches.filter((p) => selectedIds.includes(p.photoId));
    for (const item of chosen) {
      await downloadImageUrl(item.imageUrl, item.fileName);
    }
    await logAttendeeDownload(
      targetEventId,
      chosen.map((c) => c.photoId)
    );
    addToast({
      type: 'success',
      title: `Downloaded ${chosen.length} Selected Photo${chosen.length > 1 ? 's' : ''}`,
      description: 'Your selected high-resolution moments have been saved.',
    });
  };

  const handleDownloadAll = async () => {
    if (effectiveMatches.length === 0) return;
    for (const item of effectiveMatches) {
      await downloadImageUrl(item.imageUrl, item.fileName);
    }
    await logAttendeeDownload(
      targetEventId,
      effectiveMatches.map((m) => m.photoId)
    );
    addToast({
      type: 'success',
      title: `Downloaded All ${effectiveMatches.length} Photos`,
      description: `All matched photographs for ${event?.title || 'this event'} saved.`,
    });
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
                  disabled={selectedIds.length === 0}
                  className="inline-flex items-center gap-2 rounded-full border border-navy-900 bg-white px-5 py-2 text-xs font-semibold text-navy-900 transition-colors hover:bg-navy-900 hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Selected ({selectedIds.length})
                </button>

                <button
                  type="button"
                  onClick={handleDownloadAll}
                  className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-crimson-700 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download All ({effectiveMatches.length})
                </button>
              </div>
            </div>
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
                        src={photo.thumbnailUrl || photo.imageUrl}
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
                      onClick={() => handleDownloadSingle(photo)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amberwarm-500 px-3.5 py-1.5 text-xs font-bold text-navy-950 hover:bg-amberwarm-400 transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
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
