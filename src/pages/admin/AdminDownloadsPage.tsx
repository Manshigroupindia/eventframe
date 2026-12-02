import React, { useMemo, useState } from 'react';
import { Search, Download, Loader2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const AdminDownloadsPage: React.FC = () => {
  const {
    adminDownloads,
    adminEvents,
    adminRegistrations,
    adminLoading,
    downloadsHasMore,
    loadMoreDownloads,
  } = useApp();

  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [loadingMore, setLoadingMore] = useState(false);

  const eventMap = useMemo(
    () => new Map(adminEvents.map((e) => [e.id, e.title])),
    [adminEvents]
  );
  const attendeeMap = useMemo(
    () => new Map(adminRegistrations.map((r) => [r.id, r])),
    [adminRegistrations]
  );

  const filtered = useMemo(() => {
    return adminDownloads.filter((dl) => {
      const matchesEvent = eventFilter === 'all' || dl.eventId === eventFilter;
      const attendee = attendeeMap.get(dl.registrationId);
      const eventTitle = eventMap.get(dl.eventId) || dl.eventId;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        dl.registrationId.toLowerCase().includes(q) ||
        (attendee?.fullName || '').toLowerCase().includes(q) ||
        (attendee?.email || '').toLowerCase().includes(q) ||
        eventTitle.toLowerCase().includes(q);
      return matchesEvent && matchesQuery;
    });
  }, [adminDownloads, search, eventFilter, attendeeMap, eventMap]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      await loadMoreDownloads();
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Download History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Audit attendee photo download logs from Firestore <code className="text-xs">downloadLogs</code>.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 shadow-sm">
          <Download className="h-4 w-4 text-crimson-600" />
          {filtered.reduce((acc, item) => acc + item.downloadCount, 0)} Photos Downloaded
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search attendee, registration ID, or event..."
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
        {adminLoading && adminDownloads.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
            <p className="mt-2 text-xs text-slate-500">Loading download logs...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Attendee / Registration</th>
                  <th className="px-5 py-3.5">Event</th>
                  <th className="px-5 py-3.5 text-center">Photos Count</th>
                  <th className="px-5 py-3.5 text-right">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((dl) => {
                  const attendee = attendeeMap.get(dl.registrationId);
                  return (
                    <tr key={dl.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-bold text-navy-900">
                          {attendee?.fullName || dl.registrationId}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {attendee?.email || `ID: ${dl.registrationId}`}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-navy-900">
                        {eventMap.get(dl.eventId) || dl.eventId}
                      </td>
                      <td className="px-5 py-3.5 text-center font-bold text-navy-900">
                        {dl.downloadCount}
                      </td>
                      <td className="px-5 py-3.5 text-right text-slate-500">
                        {dl.downloadedAt}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!adminLoading && filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">
            No download logs recorded in Firestore yet.
          </div>
        )}
      </div>

      {downloadsHasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={handleLoadMore}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
          >
            {loadingMore ? 'Loading...' : 'Load More Logs'}
          </button>
        </div>
      )}
    </div>
  );
};
