import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Camera,
  CheckCircle2,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EventStatusBadge } from '../../components/common/StatusBadge';
import {
  EventItem,
  formatEventDisplayDate,
  getEventDisplayBucket,
} from '../../types';
import {
  fetchPublishedEventById,
  mapFirestoreError,
} from '../../services/firestoreService';

export const EventDetailsPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const { publicEvents } = useApp();

  const cachedEvent = publicEvents.find((ev) => ev.id === eventId) || null;
  const [event, setEvent] = useState<EventItem | null>(cachedEvent);
  const [loading, setLoading] = useState<boolean>(!cachedEvent);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!eventId) return;

    const existing = publicEvents.find((ev) => ev.id === eventId);
    if (existing) {
      setEvent(existing);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    fetchPublishedEventById(eventId)
      .then((fetched) => {
        if (!active) return;
        setEvent(fetched);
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
  }, [eventId, publicEvents]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-crimson-600" />
        <p className="mt-3 text-sm text-slate-600">Loading event details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-crimson-600" />
        <h1 className="mt-3 font-serif text-3xl font-bold text-navy-900">
          Unable to Load Event
        </h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <Link
          to="/events"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Events
        </Link>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-serif text-3xl font-bold text-navy-900">Event Not Found</h1>
        <p className="mt-3 text-sm text-slate-600">
          This event gallery may have moved or is currently unpublished.
        </p>
        <Link
          to="/events"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Events
        </Link>
      </div>
    );
  }

  const bucket = getEventDisplayBucket(event);
  const highlights =
    event.highlights && event.highlights.length > 0
      ? event.highlights
      : [
          'Editorial multi-camera live event coverage',
          'Private attendee photo discovery with explicit consent',
          'High-resolution archival downloads',
        ];

  return (
    <div className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Events Directory
        </Link>

        {/* Hero Cover Card */}
        <div className="mt-5 overflow-hidden rounded-3xl border border-ivory-300 bg-white shadow-card">
          <div className="relative h-72 sm:h-96 lg:h-[430px] w-full bg-navy-950">
            <img
              src={event.coverImage}
              alt={event.title}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/35 to-transparent" />

            <div className="absolute bottom-6 left-6 right-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <EventStatusBadge status={bucket} />
                <h1 className="mt-3 font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                  {event.title}
                </h1>
                {event.subtitle && (
                  <p className="mt-1.5 text-sm sm:text-base text-slate-200">
                    {event.subtitle}
                  </p>
                )}
              </div>

              <Link
                to={`/events/${event.id}/register`}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-crimson-600 px-7 py-3.5 text-sm font-bold text-white shadow-pill transition-all hover:bg-crimson-500 hover:-translate-y-0.5 shrink-0"
              >
                <ScanFace className="h-4 w-4" />
                Find My Photos
              </Link>
            </div>
          </div>

          <div className="grid gap-4 border-t border-ivory-200 bg-ivory-50/70 px-6 py-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3">
              <Calendar className="h-5 w-5 text-crimson-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Event Date
                </p>
                <p className="text-sm font-semibold text-navy-900">
                  {formatEventDisplayDate(event.eventDate)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-crimson-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Timings
                </p>
                <p className="text-sm font-semibold text-navy-900">
                  {event.eventTime || 'Full Day Coverage'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-crimson-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Venue &amp; City
                </p>
                <p className="text-sm font-semibold text-navy-900">
                  {event.venue}, {event.city}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Camera className="h-5 w-5 text-crimson-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Category
                </p>
                <p className="text-sm font-semibold text-navy-900">
                  {event.category || 'Editorial Event'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Details Body & Registration Card */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-3xl border border-ivory-300 bg-white p-6 sm:p-8 shadow-card">
              <h2 className="font-serif text-2xl font-bold text-navy-900">
                About This Event Coverage
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">
                {event.description}
              </p>

              <div className="mt-6 border-t border-ivory-200 pt-6">
                <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-navy-900">
                  <Sparkles className="h-4 w-4 text-amberwarm-500" />
                  Event Photography Highlights
                </h3>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {highlights.map((highlight) => (
                    <li
                      key={highlight}
                      className="flex items-start gap-2.5 rounded-xl bg-ivory-50 p-3.5 text-xs sm:text-sm text-navy-900 border border-ivory-200"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-3xl border border-ivory-300 bg-white p-6 shadow-card">
              <h3 className="font-serif text-xl font-bold text-navy-900">
                Attendee Photo Access
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                To protect guest privacy, EventFrame galleries are never browsable publicly.
                Complete registration and verification to receive your matched gallery.
              </p>

              <div className="mt-5 space-y-2.5 rounded-2xl bg-ivory-50 p-4 border border-ivory-200 text-xs text-slate-600">
                <p>
                  <strong className="text-navy-900">Step 1:</strong> Confirm your name, mobile,
                  and email.
                </p>
                <p>
                  <strong className="text-navy-900">Step 2:</strong> Capture a quick guided selfie.
                </p>
                <p>
                  <strong className="text-navy-900">Step 3:</strong> Access your private photo
                  collection.
                </p>
              </div>

              <Link
                to={`/events/${event.id}/register`}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full bg-navy-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-navy-800"
              >
                <ScanFace className="h-4 w-4 text-amberwarm-400" />
                Start Registration &amp; Face Scan
              </Link>

              <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Consent-first biometric protection
              </div>
            </div>

            <div className="rounded-2xl border border-ivory-300 bg-ivory-50 p-5 text-xs text-slate-600">
              <p className="font-bold text-navy-900">Lead Photography Unit</p>
              <p className="mt-1">{event.photographerTeam || 'EventFrame Studio Unit'}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
