import React from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Images,
  Users,
  Download,
  CheckCircle2,
  Plus,
  UploadCloud,
  ArrowUpRight,
  Clock,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EventStatusBadge } from '../../components/common/StatusBadge';
import { formatEventDisplayDate } from '../../types';

export const AdminDashboardPage: React.FC = () => {
  const {
    adminLoading,
    adminError,
    dashboardCounts,
    adminEvents,
    adminRegistrations,
    adminDownloads,
    recentUploads,
    refreshAdminData,
  } = useApp();

  const eventTitleMap = new Map(adminEvents.map((e) => [e.id, e.title]));
  const totalDownloadedPhotos = adminDownloads.reduce(
    (acc, item) => acc + (item.downloadCount || 0),
    0
  );

  const KPI_CARDS = [
    {
      label: 'Total Events',
      value: dashboardCounts.totalEvents.toLocaleString(),
      sub: 'Across all statuses',
      icon: CalendarDays,
      accent: 'bg-navy-900 text-white',
    },
    {
      label: 'Published Events',
      value: dashboardCounts.publishedEvents.toLocaleString(),
      sub: 'Live on public site',
      icon: CheckCircle2,
      accent: 'bg-emerald-600 text-white',
    },
    {
      label: 'Total Uploaded Photos',
      value: dashboardCounts.totalPhotos.toLocaleString(),
      sub: 'Cloudinary + Firestore',
      icon: Images,
      accent: 'bg-crimson-600 text-white',
    },
    {
      label: 'Total Registrations',
      value: dashboardCounts.totalRegistrations.toLocaleString(),
      sub: 'Firestore attendee records',
      icon: Users,
      accent: 'bg-amberwarm-500 text-navy-950',
    },
    {
      label: 'Total Downloads',
      value:
        totalDownloadedPhotos > 0
          ? totalDownloadedPhotos.toLocaleString()
          : dashboardCounts.totalDownloadLogs.toLocaleString(),
      sub: `${dashboardCounts.totalDownloadLogs} recorded log${dashboardCounts.totalDownloadLogs === 1 ? '' : 's'}`,
      icon: Download,
      accent: 'bg-navy-900 text-amberwarm-400',
    },
  ];

  // Build simple event-wise bar distribution from real Firestore events
  const statusBuckets = [
    {
      label: 'Published',
      count: adminEvents.filter((e) => e.status === 'published').length,
      color: 'bg-emerald-600',
    },
    {
      label: 'Draft',
      count: adminEvents.filter((e) => e.status === 'draft').length,
      color: 'bg-crimson-600',
    },
    {
      label: 'Completed',
      count: adminEvents.filter((e) => e.status === 'completed').length,
      color: 'bg-navy-900',
    },
  ];
  const maxBucket = Math.max(1, ...statusBuckets.map((b) => b.count));

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Studio Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time Firestore metrics for events, Cloudinary uploads, registrations, and
            download logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={refreshAdminData}
            disabled={adminLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/admin/photos"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 shadow-sm"
          >
            <UploadCloud className="h-4 w-4 text-crimson-600" />
            Upload Photos
          </Link>
          <Link
            to="/admin/events/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 shadow-sm"
          >
            <Plus className="h-4 w-4 text-amberwarm-400" />
            Create Event
          </Link>
        </div>
      </div>

      {adminError && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-crimson-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Firestore Load Notice</p>
            <p className="mt-0.5">{adminError}</p>
          </div>
        </div>
      )}

      {/* 5 Core KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {KPI_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-2 font-serif text-3xl font-bold text-navy-900">
                    {adminLoading ? '—' : card.value}
                  </p>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-[11px] font-medium text-slate-500">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Analytics Chart + Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-navy-900">
                Event Pipeline Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Live distribution of Firestore events by status
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {statusBuckets.map((bucket) => {
              const pct = Math.round((bucket.count / maxBucket) * 100);
              return (
                <div key={bucket.label}>
                  <div className="flex items-center justify-between text-xs font-semibold text-navy-900 mb-1.5">
                    <span>{bucket.label}</span>
                    <span>{bucket.count} events</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${bucket.color}`}
                      style={{ width: `${bucket.count === 0 ? 0 : Math.max(6, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="font-serif text-lg font-bold text-navy-900">Quick Actions</h2>
            <p className="text-xs text-slate-500">Frequent studio workflows</p>

            <div className="mt-4 space-y-2.5">
              <Link
                to="/admin/events/new"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-navy-900 hover:border-crimson-600 hover:bg-rose-50/40 transition-colors"
              >
                <span>+ New Event Gallery</span>
                <ArrowUpRight className="h-4 w-4 text-crimson-600" />
              </Link>
              <Link
                to="/admin/photos"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-navy-900 hover:border-crimson-600 hover:bg-rose-50/40 transition-colors"
              >
                <span>Upload Photos to Cloudinary</span>
                <ArrowUpRight className="h-4 w-4 text-crimson-600" />
              </Link>
              <Link
                to="/admin/attendees"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-navy-900 hover:border-crimson-600 hover:bg-rose-50/40 transition-colors"
              >
                <span>Inspect Attendee Registrations</span>
                <ArrowUpRight className="h-4 w-4 text-crimson-600" />
              </Link>
              <Link
                to="/admin/settings"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-navy-900 hover:border-crimson-600 hover:bg-rose-50/40 transition-colors"
              >
                <span>Website &amp; Retention Settings</span>
                <ArrowUpRight className="h-4 w-4 text-crimson-600" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity Grids */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Registrations */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg font-bold text-navy-900">
              Recent Registrations
            </h2>
            <Link
              to="/admin/attendees"
              className="text-xs font-semibold text-crimson-600 hover:underline"
            >
              View All
            </Link>
          </div>
          {adminLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-crimson-600" />
            </div>
          ) : adminRegistrations.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {adminRegistrations.slice(0, 5).map((reg) => (
                <div key={reg.id} className="flex items-center justify-between py-3 gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">
                      {reg.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {eventTitleMap.get(reg.eventId) || reg.eventId}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {reg.createdAt}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">
              No attendee registrations recorded yet.
            </p>
          )}
        </div>

        {/* Recent Events */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg font-bold text-navy-900">Recent Events</h2>
            <Link
              to="/admin/events"
              className="text-xs font-semibold text-crimson-600 hover:underline"
            >
              Manage
            </Link>
          </div>
          {adminLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-crimson-600" />
            </div>
          ) : adminEvents.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {adminEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between py-3 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={ev.coverImage}
                      alt={ev.title}
                      className="h-10 w-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">
                        {ev.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {formatEventDisplayDate(ev.eventDate)} • {ev.city}
                      </p>
                    </div>
                  </div>
                  <EventStatusBadge status={ev.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">
              No events created in Firestore yet.
            </p>
          )}
        </div>

        {/* Recent Uploads */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg font-bold text-navy-900">Recent Uploads</h2>
            <Link
              to="/admin/photos"
              className="text-xs font-semibold text-crimson-600 hover:underline"
            >
              Uploader
            </Link>
          </div>
          {adminLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-crimson-600" />
            </div>
          ) : recentUploads.length > 0 ? (
            <div className="space-y-3">
              {recentUploads.slice(0, 5).map((photo) => (
                <div
                  key={photo.id}
                  className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 border border-slate-100"
                >
                  <img
                    src={photo.thumbnailUrl}
                    alt={photo.fileName}
                    className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">
                      {photo.fileName}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 truncate">
                      <Clock className="h-3 w-3 shrink-0" />
                      {eventTitleMap.get(photo.eventId) || photo.eventId}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">
              No photos uploaded to Cloudinary yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
