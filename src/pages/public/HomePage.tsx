import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Users,
  ShieldCheck,
  Search,
  Play,
  ArrowRight,
  Calendar,
  UserCheck,
  ScanFace,
  Download,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { MEDIA_ASSETS } from '../../config/media';
import { useApp } from '../../context/AppContext';
import { EventCard } from '../../components/public/EventCard';
import { WatchDemoModal } from '../../components/public/WatchDemoModal';
import { getEventDisplayBucket } from '../../types';

const HOW_IT_WORKS_STEPS = [
  {
    step: 1,
    title: 'Select Event',
    description: 'Choose your event from the list.',
    icon: Calendar,
  },
  {
    step: 2,
    title: 'Fill Details',
    description: 'Enter your Name, Mobile & Email.',
    icon: UserCheck,
  },
  {
    step: 3,
    title: 'Scan Your Face',
    description: 'Capture a selfie for face matching.',
    icon: ScanFace,
  },
  {
    step: 4,
    title: 'Download Photos',
    description: 'Get your photos instantly.',
    icon: Download,
  },
];

export const HomePage: React.FC = () => {
  const { publicEvents, publicEventsLoading, publicEventsError, refreshPublicEvents } =
    useApp();
  const [demoOpen, setDemoOpen] = useState(false);

  const featuredEvents = publicEvents
    .filter((ev) => {
      const bucket = getEventDisplayBucket(ev);
      return bucket === 'current' || bucket === 'upcoming';
    })
    .slice(0, 3);

  const displayEvents =
    featuredEvents.length > 0 ? featuredEvents : publicEvents.slice(0, 3);

  return (
    <div>
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden border-b border-ivory-300/70 bg-ivory-50">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center lg:grid-cols-12 min-h-[540px] lg:min-h-[580px]">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="relative z-10 py-12 lg:py-16 lg:col-span-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-ivory-300 bg-ivory-200/80 px-3.5 py-1.5 text-xs font-semibold text-navy-900 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-crimson-600" />
                Your Event Photos. Just a Click Away!
              </div>

              <h1 className="mt-5 font-serif text-4xl font-bold leading-[1.08] tracking-tight text-navy-900 sm:text-5xl lg:text-[3.4rem]">
                Find Your Photos from{' '}
                <span className="text-crimson-600">Our Events</span>
              </h1>

              <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">
                Scan your face, discover your moments, and download your photos instantly!
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/events"
                  className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-6 py-3 text-sm font-semibold text-white shadow-pill transition-all hover:bg-crimson-700 hover:-translate-y-0.5"
                >
                  <Search className="h-4 w-4" />
                  Browse Events
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="inline-flex items-center gap-2.5 rounded-full border border-ivory-400 bg-white px-5 py-3 text-sm font-semibold text-navy-900 shadow-sm transition-all hover:border-navy-900/40 hover:bg-ivory-100"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-900 text-white">
                    <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                  </span>
                  Watch Demo
                </button>
              </div>

              {/* 2. PHOTOGRAPHY STATISTICS */}
              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-ivory-300 pt-7 max-w-lg">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-ivory-300 text-navy-900 shadow-sm">
                    <Camera className="h-4 w-4 text-navy-900" />
                  </div>
                  <div>
                    <p className="font-serif text-xl sm:text-2xl font-bold text-navy-900 leading-none">
                      50K+
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                      Photos Processed
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-ivory-300 text-navy-900 shadow-sm">
                    <Users className="h-4 w-4 text-navy-900" />
                  </div>
                  <div>
                    <p className="font-serif text-xl sm:text-2xl font-bold text-navy-900 leading-none">
                      10K+
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                      Happy Attendees
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-ivory-300 text-navy-900 shadow-sm">
                    <ShieldCheck className="h-4 w-4 text-navy-900" />
                  </div>
                  <div>
                    <p className="font-serif text-xl sm:text-2xl font-bold text-navy-900 leading-none">
                      100%
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                      Your Privacy Our Priority
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Right Photographer Visual */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="relative lg:col-span-6 pb-8 lg:pb-0 lg:h-[580px] flex items-center justify-end"
            >
              <div className="relative h-80 sm:h-[420px] lg:h-[520px] w-full overflow-hidden rounded-3xl lg:rounded-none lg:rounded-l-[2.5rem] shadow-card lg:shadow-none">
                <img
                  src={MEDIA_ASSETS.heroPhotographer}
                  alt="EventFrame photographer capturing live stage moments with a DSLR camera"
                  className="h-full w-full object-cover object-center"
                />
                <div className="hidden lg:block absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-ivory-50 via-ivory-50/75 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950/25 via-transparent to-transparent" />

                <div className="pointer-events-none absolute top-5 right-5 h-7 w-7 border-t-2 border-r-2 border-white/85" />
                <div className="pointer-events-none absolute bottom-5 right-5 h-7 w-7 border-b-2 border-r-2 border-white/85" />
                <div className="pointer-events-none absolute top-5 left-5 lg:left-24 h-7 w-7 border-t-2 border-l-2 border-white/60" />
                <div className="pointer-events-none absolute bottom-5 left-5 lg:left-24 h-7 w-7 border-b-2 border-l-2 border-white/60" />

                <div className="absolute bottom-4 left-4 lg:left-28 rounded-full bg-navy-950/75 px-3.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm border border-white/15">
                  EventFrame Live Editorial Coverage
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 3. CURRENT & UPCOMING EVENTS (FIRESTORE) */}
      <section className="py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-crimson-600">
                <span className="h-[2px] w-6 bg-crimson-600" />
                Our Events
              </div>
              <h2 className="mt-1.5 font-serif text-3xl font-bold text-navy-900 sm:text-[2.1rem]">
                Current &amp; Upcoming Events
              </h2>
            </div>

            <Link
              to="/events"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:text-crimson-600 transition-colors"
            >
              View All Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {publicEventsLoading ? (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-48 animate-pulse rounded-2xl border border-ivory-300 bg-white/80 p-5 flex items-center justify-center"
                >
                  <Loader2 className="h-6 w-6 animate-spin text-crimson-600/60" />
                </div>
              ))}
            </div>
          ) : publicEventsError ? (
            <div className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-crimson-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-navy-900">
                    Unable to load published events
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{publicEventsError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={refreshPublicEvents}
                className="rounded-full bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Retry
              </button>
            </div>
          ) : displayEvents.length > 0 ? (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {displayEvents.map((event) => (
                <EventCard key={event.id} event={event} compact />
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-3xl border border-dashed border-ivory-400 bg-white px-6 py-12 text-center">
              <Camera className="mx-auto h-9 w-9 text-crimson-600" />
              <h3 className="mt-3 font-serif text-xl font-bold text-navy-900">
                No Published Events Yet
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
                Upcoming events published from the EventFrame studio console will appear here
                automatically.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 4. HOW IT WORKS - 4 SIMPLE STEPS */}
      <section className="relative overflow-hidden border-y border-ivory-300/80 bg-ivory-200/45 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="hidden lg:block lg:col-span-3">
              <div className="relative overflow-hidden rounded-2xl border border-ivory-300 bg-white shadow-card">
                <img
                  src={MEDIA_ASSETS.howPhotographer}
                  alt="Photographer setting up DSLR camera on tripod at event"
                  className="h-72 w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950/35 via-transparent to-transparent" />
                <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-navy-900 shadow-sm">
                  Studio-Grade Capture
                </span>
              </div>
            </div>

            <div className="lg:col-span-9">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-crimson-600">
                    <span className="h-[2px] w-6 bg-crimson-600" />
                    How It Works
                  </div>
                  <h2 className="mt-1.5 font-serif text-3xl font-bold leading-tight text-navy-900 sm:text-[2.2rem]">
                    Get Your Photos in <br className="hidden sm:block" />
                    <span className="text-crimson-600">4 Simple Steps</span>
                  </h2>
                </div>

                <div className="relative inline-block self-start sm:self-end text-left sm:text-right">
                  <p className="font-script text-2xl sm:text-[1.75rem] font-bold leading-tight text-navy-900 -rotate-2">
                    Just a Selfie...
                    <br />
                    And Get Your Photos!
                  </p>
                  <svg
                    viewBox="0 0 180 14"
                    className="mt-1 h-3 w-40 text-crimson-600 sm:ml-auto"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 10C48 3 125 2 178 9"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {HOW_IT_WORKS_STEPS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.step} className="relative flex flex-col items-center text-center">
                      {idx < HOW_IT_WORKS_STEPS.length - 1 && (
                        <ArrowRight
                          className="hidden lg:block absolute -right-4 top-7 h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                      )}

                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-ivory-400 bg-white shadow-sm">
                        <Icon className="h-6 w-6 text-crimson-600" />
                        <span className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[11px] font-bold text-white">
                          {item.step}
                        </span>
                      </div>

                      <h3 className="mt-4 font-serif text-lg font-bold text-navy-900">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 max-w-[190px]">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. PRIVACY & FACE RECOGNITION SECTION */}
      <section className="py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-ivory-300 bg-ivory-50 shadow-card">
            <div className="hidden lg:block absolute inset-y-0 right-0 w-1/3 opacity-20 pointer-events-none">
              <img
                src={MEDIA_ASSETS.events.gala}
                alt=""
                className="h-full w-full object-cover grayscale"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-ivory-50 via-ivory-50/70 to-transparent" />
            </div>

            <div className="relative z-10 grid items-center gap-8 p-7 sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
                  Your Privacy, Our Priority
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Advanced face matching technology ensures you get only your photos. Your
                  biometric selfie is strictly scoped to the selected event and never shared
                  publicly.
                </p>
                <div className="mt-6">
                  <Link
                    to="/privacy"
                    className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-5 py-2.5 text-xs font-semibold text-white transition-all hover:bg-navy-800 hover:-translate-y-0.5"
                  >
                    Learn More
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="flex justify-center lg:col-span-3">
                <div className="relative flex h-36 w-36 items-center justify-center">
                  <div className="absolute inset-0 rounded-full border-2 border-amberwarm-400/50 border-t-transparent border-b-transparent rotate-12" />
                  <div className="absolute inset-2 rounded-full border border-amberwarm-500/40 border-l-transparent border-r-transparent -rotate-12" />
                  <div className="flex h-24 w-20 items-center justify-center rounded-2xl bg-navy-900 text-white shadow-lg border-2 border-amberwarm-400/80">
                    <Lock className="h-9 w-9 text-white" />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-3.5">
                {[
                  {
                    title: 'Secure Face Recognition',
                    desc: 'Encrypted matching strictly within your chosen event.',
                  },
                  {
                    title: 'Your Photos Only',
                    desc: 'Private gallery access reserved exclusively for you.',
                  },
                  {
                    title: 'No Data Sharing',
                    desc: 'Zero third-party distribution or ad profiling.',
                  },
                ].map((point) => (
                  <div key={point.title} className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-amberwarm-500 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-navy-900">{point.title}</p>
                      <p className="text-xs text-slate-500">{point.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. RELIVE YOUR BEST MOMENTS CTA BANNER */}
      <section className="pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-navy-950 text-white shadow-card-hover">
            <div className="hidden md:flex absolute -left-8 top-1/2 -translate-y-1/2 opacity-10 pointer-events-none">
              <Camera className="h-52 w-52 text-white" strokeWidth={1.2} />
            </div>

            <div className="relative z-10 grid items-center gap-6 px-7 py-9 sm:px-12 lg:grid-cols-12">
              <div className="lg:col-span-6 lg:pl-20">
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white">
                  Relive Your Best Moments
                </h2>
                <p className="mt-1.5 text-sm text-slate-300">
                  Because every moment matters!
                </p>
              </div>

              <div className="lg:col-span-3 flex lg:justify-center">
                <Link
                  to="/events"
                  className="inline-flex items-center gap-2 rounded-full bg-amberwarm-500 px-6 py-3 text-sm font-bold text-navy-950 shadow-sm transition-all hover:bg-amberwarm-400 hover:-translate-y-0.5"
                >
                  Explore Events
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="hidden lg:block lg:col-span-3">
                <div className="relative -mr-14 rotate-[-7deg] rounded-lg bg-navy-900/95 p-2 border border-white/15 shadow-2xl">
                  <div className="h-2.5 w-full film-perforations mb-1.5" />
                  <div className="grid grid-cols-3 gap-1.5">
                    <img
                      src={MEDIA_ASSETS.gallery.candidCouple}
                      alt=""
                      className="h-14 w-full rounded object-cover"
                    />
                    <img
                      src={MEDIA_ASSETS.events.runway}
                      alt=""
                      className="h-14 w-full rounded object-cover"
                    />
                    <img
                      src={MEDIA_ASSETS.events.pageant}
                      alt=""
                      className="h-14 w-full rounded object-cover"
                    />
                  </div>
                  <div className="h-2.5 w-full film-perforations mt-1.5" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <WatchDemoModal isOpen={demoOpen} onClose={() => setDemoOpen(false)} />
    </div>
  );
};
