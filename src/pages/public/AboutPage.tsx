import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, Award, ShieldCheck, Sparkles, ArrowRight } from 'lucide-react';
import { MEDIA_ASSETS } from '../../config/media';

const SERVICES = [
  {
    title: 'Editorial Gala & Pageant Coverage',
    description:
      'Multi-camera lighting and candid documentary teams capturing every crowning moment, arrival, and table toast.',
    icon: Sparkles,
  },
  {
    title: 'Private Face-Matched Delivery',
    description:
      'Guests locate only their own portraits within seconds via guided selfie verification—no scrolling through thousands of public folders.',
    icon: ShieldCheck,
  },
  {
    title: 'Same-Evening Studio Turnaround',
    description:
      'Live wireless camera tethering and rapid color calibration so highlights reach attendees before the applause settles.',
    icon: Camera,
  },
  {
    title: 'Corporate Summits & Runways',
    description:
      'Tailored telephoto coverage for keynote speakers, press walls, and high-tempo couture catwalks.',
    icon: Award,
  },
];

export const AboutPage: React.FC = () => {
  return (
    <div className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top Story Split */}
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-crimson-600">
              <span className="h-[2px] w-6 bg-crimson-600" />
              Our Craft &amp; Story
            </div>
            <h1 className="mt-2 font-serif text-3xl sm:text-5xl font-bold leading-tight text-navy-900">
              Preserving Live Moments with{' '}
              <span className="text-crimson-600">Editorial Precision</span>
            </h1>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-600">
              EventFrame was founded by veteran documentary photographers and media engineers who
              saw a persistent problem at major events: thousands of extraordinary photographs
              remained buried in massive shared folders where attendees could never find
              themselves.
            </p>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">
              We pair seasoned live-event photography crews with privacy-first face matching so
              every guest receives their own curated gallery in seconds, while organizers
              maintain complete control over brand presentation and image rights.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link
                to="/events"
                className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-6 py-3 text-sm font-semibold text-white shadow-pill hover:bg-crimson-700 transition-colors"
              >
                Explore Events
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-ivory-400 bg-white px-6 py-3 text-sm font-semibold text-navy-900 hover:bg-ivory-100 transition-colors"
              >
                Book Coverage
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 grid gap-4 sm:grid-cols-2">
            <div className="overflow-hidden rounded-3xl border border-ivory-300 bg-white shadow-card">
              <img
                src={MEDIA_ASSETS.aboutGear}
                alt="EventFrame DSLR camera, prime lens, film strips and matte prints"
                className="h-72 w-full object-cover"
              />
            </div>
            <div className="overflow-hidden rounded-3xl border border-ivory-300 bg-white shadow-card sm:mt-8">
              <img
                src={MEDIA_ASSETS.howPhotographer}
                alt="EventFrame photographer operating tripod DSLR at event"
                className="h-72 w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Mission Banner */}
        <div className="mt-16 rounded-3xl bg-navy-900 p-8 sm:p-12 text-white shadow-card">
          <div className="grid gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-amberwarm-400">
                Our Mission
              </span>
              <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-bold">
                Make Every Guest Feel Seen — Without Compromising Privacy
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Great photography deserves to be held, printed, and cherished by the people in
                the frame. Our mission is to bridge studio-grade live storytelling with
                respectful, encrypted personal delivery.
              </p>
            </div>
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white/10 p-5 border border-white/10">
                <p className="font-serif text-3xl font-bold text-amberwarm-400">120+</p>
                <p className="mt-1 text-xs text-slate-200">Premier Events Covered</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-5 border border-white/10">
                <p className="font-serif text-3xl font-bold text-amberwarm-400">50K+</p>
                <p className="mt-1 text-xs text-slate-200">Curated High-Res Frames</p>
              </div>
            </div>
          </div>
        </div>

        {/* Services Grid */}
        <div className="mt-16">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-[0.15em] text-crimson-600">
              Studio Capabilities
            </span>
            <h2 className="mt-2 font-serif text-3xl font-bold text-navy-900">
              What EventFrame Delivers
            </h2>
          </div>

          <div className="mt-9 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((service) => {
              const Icon = service.icon;
              return (
                <div
                  key={service.title}
                  className="rounded-2xl border border-ivory-300 bg-white p-6 shadow-card"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-crimson-600/10 text-crimson-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-serif text-lg font-bold text-navy-900">
                    {service.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {service.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
