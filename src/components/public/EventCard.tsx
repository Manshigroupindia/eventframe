import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, ArrowRight, Images } from 'lucide-react';
import {
  EventItem,
  formatEventDisplayDate,
  getEventDisplayBucket,
} from '../../types';
import { EventStatusBadge } from '../common/StatusBadge';

interface EventCardProps {
  event: EventItem;
  compact?: boolean;
  showStatusBadge?: boolean;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  compact = false,
  showStatusBadge = false,
}) => {
  const bucket = getEventDisplayBucket(event);

  return (
    <article className="group flex flex-col sm:flex-row overflow-hidden rounded-2xl border border-ivory-300/90 bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
      {/* Left Cover Image */}
      <div
        className={`relative overflow-hidden bg-navy-900 shrink-0 ${
          compact ? 'sm:w-[44%] h-48 sm:h-auto' : 'sm:w-[45%] h-52 sm:h-auto'
        }`}
      >
        <img
          src={event.coverImage}
          alt={event.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/50 via-transparent to-transparent" />
        <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-navy-950/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
          <Images className="h-3 w-3 text-amberwarm-400" />
          {event.category || 'Event Coverage'}
        </div>
      </div>

      {/* Right Event Content */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          {showStatusBadge && (
            <div className="mb-2.5">
              <EventStatusBadge status={bucket} />
            </div>
          )}

          <div className="space-y-1.5 text-xs font-medium text-slate-600">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-crimson-600 shrink-0" />
              <span>{formatEventDisplayDate(event.eventDate)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-crimson-600 shrink-0" />
              <span className="truncate">{event.city}</span>
            </div>
          </div>

          <h3 className="mt-2.5 font-serif text-lg font-bold leading-snug text-navy-900 group-hover:text-crimson-600 transition-colors">
            {event.title}
          </h3>

          {!compact && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
              {event.subtitle ? `${event.subtitle} • ` : ''}
              {event.venue}
            </p>
          )}
        </div>

        <div className="mt-4 pt-1">
          <Link
            to={`/events/${event.id}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-amberwarm-500 px-4 py-1.5 text-xs font-bold text-navy-950 shadow-sm transition-all hover:bg-amberwarm-400 group-hover:gap-2.5"
          >
            View Event
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
};
