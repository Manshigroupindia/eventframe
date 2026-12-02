import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  Clock,
  ShieldCheck,
  Download,
  Images,
  Loader2,
  User,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AttendeeRegistration,
  DownloadLog,
  EventPhoto,
  MatchResult,
} from '../../types';
import {
  fetchDownloadLogsByRegistration,
  fetchMatchResultsByRegistration,
  fetchPhotosByEventPage,
  fetchRegistrationById,
  mapFirestoreError,
} from '../../services/firestoreService';

export const AdminAttendeeDetailsPage: React.FC = () => {
  const { attendeeId } = useParams<{ attendeeId: string }>();
  const navigate = useNavigate();
  const { adminRegistrations, adminEvents, deleteAttendeeData, addToast } = useApp();

  const cached = adminRegistrations.find((a) => a.id === attendeeId) || null;
  const [attendee, setAttendee] = useState<AttendeeRegistration | null>(cached);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [matchedPhotosPreview, setMatchedPhotosPreview] = useState<EventPhoto[]>([]);
  const [downloads, setDownloads] = useState<DownloadLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!attendeeId) return;

    setLoading(true);
    setError(null);
    Promise.all([
      cached ? Promise.resolve(cached) : fetchRegistrationById(attendeeId),
      fetchMatchResultsByRegistration(attendeeId),
      fetchDownloadLogsByRegistration(attendeeId),
    ])
      .then(async ([reg, matches, logs]) => {
        if (!active) return;
        setAttendee(reg);
        setMatchResults(matches);
        setDownloads(logs);

        if (reg && matches.length > 0) {
          const allMatchedIds = new Set(matches.flatMap((m) => m.matchedPhotoIds));
          if (allMatchedIds.size > 0) {
            const eventPage = await fetchPhotosByEventPage(reg.eventId, 100);
            if (!active) return;
            setMatchedPhotosPreview(
              eventPage.items.filter((p) => allMatchedIds.has(p.id))
            );
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(mapFirestoreError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attendeeId, cached]);

  const handleDelete = async () => {
    if (!attendee) return;
    setDeleting(true);
    try {
      await deleteAttendeeData(attendee.id);
      navigate('/admin/attendees', { replace: true });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        description: mapFirestoreError(err),
      });
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
        <p className="mt-2 text-xs text-slate-500">Loading attendee details...</p>
      </div>
    );
  }

  if (error || !attendee) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="font-serif text-2xl font-bold text-navy-900">
          {error ? 'Unable to Load Attendee' : 'Attendee Not Found'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {error || 'The requested registration record does not exist in Firestore.'}
        </p>
        <Link
          to="/admin/attendees"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-navy-900 px-5 py-2 text-xs font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Attendees
        </Link>
      </div>
    );
  }

  const eventTitle =
    adminEvents.find((e) => e.id === attendee.eventId)?.title || attendee.eventId;
  const latestMatch = matchResults[0];
  const totalMatchedCount =
    latestMatch?.matchCount ?? attendee.matchedCount ?? matchedPhotosPreview.length;
  const totalDownloadsCount = downloads.reduce((acc, d) => acc + d.downloadCount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/admin/attendees"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Attendees
          </Link>
          <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Attendee Profile
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-crimson-700 hover:bg-crimson-600 hover:text-white transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Selfie &amp; Personal Data
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col items-center text-center">
          {attendee.selfieUrl ? (
            <div className="h-36 w-36 overflow-hidden rounded-full border-4 border-amberwarm-400 shadow-md">
              <img
                src={attendee.selfieUrl}
                alt={attendee.fullName}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-36 w-36 items-center justify-center rounded-full border-4 border-ivory-300 bg-navy-900 text-white">
              <User className="h-14 w-14 text-amberwarm-400" />
            </div>
          )}
          <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            {attendee.consent ? 'Privacy Consent Accepted' : 'Consent Pending'}
          </span>
          <h2 className="mt-3 font-serif text-xl font-bold text-navy-900">
            {attendee.fullName}
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-1">{attendee.id}</p>
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <h3 className="font-serif text-lg font-bold text-navy-900 border-b border-slate-100 pb-3">
            Registration &amp; Event Details
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="h-4 w-4 text-crimson-600 mt-1" />
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">Email</p>
                <p className="font-medium text-navy-900">{attendee.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="h-4 w-4 text-crimson-600 mt-1" />
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">Mobile</p>
                <p className="font-medium text-navy-900">{attendee.mobile}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Calendar className="h-4 w-4 text-crimson-600 mt-1" />
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">
                  Selected Event
                </p>
                <p className="font-medium text-navy-900">{eventTitle}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="h-4 w-4 text-crimson-600 mt-1" />
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">
                  Registration Timestamp
                </p>
                <p className="font-medium text-navy-900">{attendee.createdAt}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <p className="text-xs font-semibold text-slate-500">Matched Photos</p>
              <p className="mt-1 font-serif text-2xl font-bold text-navy-900">
                {totalMatchedCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <p className="text-xs font-semibold text-slate-500">Total Downloads</p>
              <p className="mt-1 font-serif text-2xl font-bold text-navy-900">
                {totalDownloadsCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <p className="text-xs font-semibold text-slate-500">Best Distance</p>
              <p className="mt-1 font-serif text-2xl font-bold text-navy-900">
                {latestMatch?.bestDistance !== null && latestMatch?.bestDistance !== undefined
                  ? latestMatch.bestDistance.toFixed(3)
                  : '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Inspect Matching Results */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Images className="h-4 w-4 text-crimson-600" />
            <h3 className="font-serif text-lg font-bold text-navy-900">
              Face Match Results ({matchResults.length})
            </h3>
          </div>
          {latestMatch?.thresholdUsed !== undefined && (
            <span className="text-xs font-medium text-slate-500">
              Threshold: {latestMatch.thresholdUsed} • Mode: {latestMatch.mode}
            </span>
          )}
        </div>

        {matchedPhotosPreview.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-5">
            {matchedPhotosPreview.map((p) => (
              <div
                key={p.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              >
                <img
                  src={p.thumbnailUrl || p.imageUrl}
                  alt={p.fileName}
                  className="h-28 w-full object-cover"
                />
                <p className="truncate px-2.5 py-1.5 text-[11px] font-semibold text-navy-900">
                  {p.fileName}
                </p>
              </div>
            ))}
          </div>
        )}

        {matchResults.length > 0 ? (
          <div className="divide-y divide-slate-100 text-xs">
            {matchResults.map((mr) => (
              <div key={mr.id} className="flex items-center justify-between py-3">
                <span>
                  {mr.matchCount} matched photo{mr.matchCount === 1 ? '' : 's'} (threshold{' '}
                  {mr.thresholdUsed ?? '—'})
                </span>
                <span className="text-slate-500">{mr.createdAt}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No match results recorded in Firestore for this attendee yet.
          </p>
        )}
      </div>

      {/* Download History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Download className="h-4 w-4 text-crimson-600" />
          <h3 className="font-serif text-lg font-bold text-navy-900">
            Attendee Download Logs ({downloads.length})
          </h3>
        </div>
        {downloads.length > 0 ? (
          <div className="divide-y divide-slate-100 text-xs">
            {downloads.map((dl) => (
              <div key={dl.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-semibold text-navy-900">
                    Downloaded {dl.downloadCount} photo{dl.downloadCount > 1 ? 's' : ''}
                  </p>
                  <p className="text-slate-500">Event: {eventTitle}</p>
                </div>
                <span className="text-slate-500">{dl.downloadedAt}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No download logs recorded for this attendee yet.
          </p>
        )}
      </div>

      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-crimson-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-serif text-lg font-bold text-navy-900">
              Delete Attendee Personal Data?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Are you sure you want to delete <strong>{attendee.fullName}</strong>’s
              registration, selfie reference, match results, and download logs?
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-lg bg-crimson-600 px-4 py-2 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
