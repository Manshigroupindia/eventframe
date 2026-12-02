import React, { useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Camera,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EventCard } from '../../components/public/EventCard';
import { PublicEventBucket, getEventDisplayBucket } from '../../types';

const STATUS_TABS: { value: 'all' | PublicEventBucket; label: string }[] = [
  { value: 'all', label: 'All Events' },
  { value: 'current', label: 'Current / Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past Archives' },
];

export const EventsPage: React.FC = () => {
  const { publicEvents, publicEventsLoading, publicEventsError, refreshPublicEvents } =
    useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | PublicEventBucket>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(publicEvents.map((e) => e.category || 'Gala & Hospitality'))
    );
    return ['all', ...unique];
  }, [publicEvents]);

  const filteredEvents = useMemo(() => {
    return publicEvents.filter((event) => {
      const bucket = getEventDisplayBucket(event);
      const matchesStatus = selectedStatus === 'all' || bucket === selectedStatus;
      const cat = event.category || 'Gala & Hospitality';
      const matchesCategory = selectedCategory === 'all' || cat === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        event.title.toLowerCase().includes(q) ||
        event.city.toLowerCase().includes(q) ||
        event.venue.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q);
      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [publicEvents, selectedStatus, selectedCategory, searchQuery]);

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedStatus('all');
    setSelectedCategory('all');
  };

  return (
    <div className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-crimson-600">
            <span className="h-[2px] w-6 bg-crimson-600" />
            Event Directory
          </div>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold text-navy-900">
            Explore Our Covered Events
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
            Select an event you attended to register, scan your selfie, and unlock your private
            high-resolution photo gallery.
          </p>
        </div>

        {/* Search & Filter Controls */}
        <div className="mt-8 rounded-2xl border border-ivory-300 bg-white p-4 sm:p-5 shadow-card">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by event name, city, or venue..."
                className="w-full rounded-xl border border-ivory-300 bg-ivory-50 py-2.5 pl-10 pr-9 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-900 focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 text-slate-500 shrink-0" />
              <label htmlFor="category-filter" className="text-xs font-semibold text-slate-600">
                Category:
              </label>
              <select
                id="category-filter"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-xl border border-ivory-300 bg-ivory-50 px-3 py-2 text-xs font-semibold text-navy-900 focus:border-navy-900 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ivory-200 pt-4">
            {STATUS_TABS.map((tab) => {
              const active = selectedStatus === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setSelectedStatus(tab.value)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'border border-ivory-300 bg-ivory-50 text-slate-600 hover:bg-ivory-200/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            <span className="ml-auto text-xs font-medium text-slate-500">
              Showing {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}
            </span>
          </div>
        </div>

        {/* Loading / Error / Grid / Empty States */}
        {publicEventsLoading ? (
          <div className="mt-12 flex flex-col items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-crimson-600" />
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading published events...
            </p>
          </div>
        ) : publicEventsError ? (
          <div className="mt-10 rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
            <AlertCircle className="mx-auto h-9 w-9 text-crimson-600" />
            <h3 className="mt-3 font-serif text-xl font-bold text-navy-900">
              Could Not Load Events
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
              {publicEventsError}
            </p>
            <button
              type="button"
              onClick={refreshPublicEvents}
              className="mt-5 rounded-full bg-navy-900 px-5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Try Again
            </button>
          </div>
        ) : filteredEvents.length > 0 ? (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} showStatusBadge />
            ))}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-dashed border-ivory-400 bg-white px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ivory-100 text-crimson-600">
              <Camera className="h-7 w-7" />
            </div>
            <h3 className="mt-4 font-serif text-xl font-bold text-navy-900">
              No matching events found
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-slate-500">
              {publicEvents.length === 0
                ? 'No published events are available yet. Please check back soon.'
                : 'Try adjusting your search keywords or resetting the status and category filters.'}
            </p>
            {publicEvents.length > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 rounded-full bg-navy-900 px-5 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors"
              >
                Reset All Filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
