import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Calendar,
  MapPin,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EventStatusBadge } from '../../components/common/StatusBadge';
import { EventItem, formatEventDisplayDate } from '../../types';
import { mapFirestoreError } from '../../services/firestoreService';

export const AdminEventsPage: React.FC = () => {
  const {
    adminEvents,
    adminLoading,
    adminEventsHasMore,
    loadMoreAdminEvents,
    toggleEventPublish,
    deleteEvent,
    addToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [eventToDelete, setEventToDelete] = useState<EventItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const filteredEvents = useMemo(() => {
    return adminEvents.filter((ev) => {
      const matchesStatus = statusFilter === 'all' || ev.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.city.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [adminEvents, search, statusFilter]);

  const handleToggle = async (ev: EventItem) => {
    setBusyId(ev.id);
    try {
      await toggleEventPublish(ev);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return;
    setBusyId(eventToDelete.id);
    try {
      await deleteEvent(eventToDelete.id);
      setEventToDelete(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      await loadMoreAdminEvents();
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Manage Events
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, edit, publish, and organize Firestore event galleries.
          </p>
        </div>

        <Link
          to="/admin/events/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-crimson-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-crimson-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Create New Event
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events or cities..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['all', 'published', 'draft', 'completed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Events Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {adminLoading && adminEvents.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
            <p className="mt-2 text-xs font-medium text-slate-500">
              Loading events from Firestore...
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Event &amp; Cover</th>
                  <th className="px-5 py-3.5">Schedule &amp; Location</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Slug</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredEvents.map((ev) => {
                  const isPublished = ev.status === 'published';
                  const isBusy = busyId === ev.id;
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3.5">
                          <img
                            src={ev.coverImage}
                            alt={ev.title}
                            className="h-14 w-20 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-serif font-bold text-navy-900 truncate max-w-[220px]">
                              {ev.title}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[220px]">
                              {ev.category || 'Editorial Event'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5 font-medium text-navy-900">
                          <Calendar className="h-3.5 w-3.5 text-crimson-600" />
                          {formatEventDisplayDate(ev.eventDate)}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-slate-500">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {ev.venue}, {ev.city}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <EventStatusBadge status={ev.status} />
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-500 font-mono">
                        {ev.slug}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggle(ev)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                              isPublished
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {isPublished ? (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                Published
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                Publish
                              </>
                            )}
                          </button>

                          <Link
                            to={`/admin/events/${ev.id}/edit`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Link>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setEventToDelete(ev)}
                            aria-label={`Delete ${ev.title}`}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-crimson-600 hover:bg-crimson-600 hover:text-white transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!adminLoading && filteredEvents.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">
            {adminEvents.length === 0
              ? 'No events in Firestore yet. Click "Create New Event" to add your first event.'
              : 'No events match the current search or filter.'}
          </div>
        )}
      </div>

      {adminEventsHasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={handleLoadMore}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
          >
            {loadingMore ? 'Loading...' : 'Load More Events'}
          </button>
        </div>
      )}

      {eventToDelete && (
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
              Delete Event?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Are you sure you want to permanently remove{' '}
              <strong>{eventToDelete.title}</strong> from Firestore?
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEventToDelete(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === eventToDelete.id}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-crimson-600 px-4 py-2 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
              >
                {busyId === eventToDelete.id ? 'Deleting...' : 'Delete Event'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
