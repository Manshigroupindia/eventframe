import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Eye,
  Users,
  Loader2,
  CheckCircle2,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AttendeeRegistration } from '../../types';
import { mapFirestoreError } from '../../services/firestoreService';

export const AdminAttendeesPage: React.FC = () => {
  const {
    adminRegistrations,
    adminEvents,
    adminLoading,
    registrationsHasMore,
    loadMoreRegistrations,
    deleteAttendeeData,
    addToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [loadingMore, setLoadingMore] = useState(false);
  const [attendeeToDelete, setAttendeeToDelete] =
    useState<AttendeeRegistration | null>(null);
  const [deleting, setDeleting] = useState(false);

  const eventMap = useMemo(
    () => new Map(adminEvents.map((e) => [e.id, e.title])),
    [adminEvents]
  );

  // Event-wise attendee count summary
  const eventCounts = useMemo(() => {
    const counts = new Map<string, number>();
    adminRegistrations.forEach((r) => {
      counts.set(r.eventId, (counts.get(r.eventId) || 0) + 1);
    });
    return adminEvents.map((ev) => ({
      id: ev.id,
      title: ev.title,
      count: counts.get(ev.id) || 0,
    }));
  }, [adminEvents, adminRegistrations]);

  const filtered = useMemo(() => {
    return adminRegistrations.filter((reg) => {
      const matchesEvent = eventFilter === 'all' || reg.eventId === eventFilter;
      const eventTitle = (eventMap.get(reg.eventId) || reg.eventId).toLowerCase();
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        reg.fullName.toLowerCase().includes(q) ||
        reg.email.toLowerCase().includes(q) ||
        reg.mobile.toLowerCase().includes(q) ||
        eventTitle.includes(q);
      return matchesEvent && matchesQuery;
    });
  }, [adminRegistrations, search, eventFilter, eventMap]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      await loadMoreRegistrations();
    } finally {
      setLoadingMore(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!attendeeToDelete) return;
    setDeleting(true);
    try {
      await deleteAttendeeData(attendeeToDelete.id);
      setAttendeeToDelete(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Attendee Registrations &amp; Matches
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect submitted details, selfie previews, matching status, and handle deletion
            requests.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 shadow-sm">
          <Users className="h-4 w-4 text-crimson-600" />
          {filtered.length} Attendees
        </div>
      </div>

      {/* Event-wise Attendee Count Pills */}
      {eventCounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEventFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
              eventFilter === 'all'
                ? 'border-navy-900 bg-navy-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            All Events ({adminRegistrations.length})
          </button>
          {eventCounts.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setEventFilter(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                eventFilter === item.id
                  ? 'border-crimson-600 bg-crimson-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.title} ({item.count})
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or phone..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 focus:border-navy-900 focus:outline-none"
        >
          <option value="all">All Events</option>
          {adminEvents.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {adminLoading && adminRegistrations.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
            <p className="mt-2 text-xs text-slate-500">
              Loading registrations from Firestore...
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Attendee &amp; Selfie</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">Event</th>
                  <th className="px-5 py-3.5 text-center">Matching Status</th>
                  <th className="px-5 py-3.5 text-center">Matches</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        {reg.selfieUrl ? (
                          <img
                            src={reg.selfieUrl}
                            alt={reg.fullName}
                            className="h-10 w-10 rounded-full object-cover border border-amberwarm-400 shrink-0"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-900 font-serif text-sm font-bold text-white">
                            {reg.fullName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <span className="text-sm font-bold text-navy-900">
                            {reg.fullName}
                          </span>
                          <p className="text-[11px] text-slate-400">{reg.createdAt}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <p className="font-medium text-navy-900">{reg.mobile}</p>
                      <p className="text-[11px] text-slate-500">{reg.email}</p>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-navy-900">
                      {eventMap.get(reg.eventId) || reg.eventId}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      {reg.matchingStatus === 'matched' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Matched
                        </span>
                      ) : reg.matchingStatus === 'no_match' ? (
                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 border border-amber-200">
                          No Match
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center font-bold text-navy-900">
                      {reg.matchedCount ?? 0}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/admin/attendees/${reg.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:bg-navy-900 hover:text-white transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </Link>
                        <button
                          type="button"
                          onClick={() => setAttendeeToDelete(reg)}
                          aria-label={`Delete data for ${reg.fullName}`}
                          className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-crimson-600 hover:bg-crimson-600 hover:text-white transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!adminLoading && filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">
            {adminRegistrations.length === 0
              ? 'No attendee registrations saved in Firestore yet.'
              : 'No attendees match your search criteria.'}
          </div>
        )}
      </div>

      {registrationsHasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={handleLoadMore}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
          >
            {loadingMore ? 'Loading...' : 'Load More Registrations'}
          </button>
        </div>
      )}

      {attendeeToDelete && (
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
              This will permanently remove <strong>{attendeeToDelete.fullName}</strong>’s
              registration, selfie reference, match results, and download logs from Firestore.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAttendeeToDelete(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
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
