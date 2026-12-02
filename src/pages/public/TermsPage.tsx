import React from 'react';
import { FileText } from 'lucide-react';
import { Link } from 'react-router-dom';

const TERMS_SECTIONS = [
  {
    title: '1. Event Photo Access & Eligibility',
    body: 'Access to EventFrame event galleries is intended strictly for registered event attendees, invited guests, and authorized event organizers. By registering and submitting a selfie, you confirm that you attended the selected event and are searching solely for photographs of yourself.',
  },
  {
    title: '2. Personal Downloads & Usage License',
    body: 'Photographs downloaded from your private gallery are licensed for personal, non-commercial sharing (such as social media, personal keepsakes, and framed prints). Commercial resale, stock redistribution, or misleading editorial alteration is prohibited unless expressly authorized in writing by EventFrame and the event organizer.',
  },
  {
    title: '3. Acceptable Use & Impersonation Prohibition',
    body: 'You must not upload another individual’s photograph or selfie in an attempt to access their private gallery, scrape automated galleries, or circumvent privacy controls. Misuse may result in immediate revocation of access.',
  },
  {
    title: '4. Photographer Copyright & Credits',
    body: 'Unless otherwise agreed with the commissioning organization, EventFrame Photography Studio retains copyright over captured imagery. When sharing images publicly, retaining natural framing without derogatory edits is appreciated.',
  },
  {
    title: '5. Availability & Service Changes',
    body: 'Galleries remain online during the event organizer’s active retention window. EventFrame may update matching tools, archive schedules, or platform terms as required by law or operational standards.',
  },
];

export const TermsPage: React.FC = () => {
  return (
    <div className="py-12 sm:py-16">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-ivory-300 bg-white p-7 sm:p-11 shadow-card">
          <div className="flex items-start justify-between gap-4 border-b border-ivory-200 pb-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.15em] text-crimson-600">
                Legal Guidelines
              </span>
              <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold text-navy-900">
                Terms &amp; Conditions
              </h1>
              <p className="mt-2 text-xs font-medium text-slate-500">
                Effective December 2026 • EventFrame Platform
              </p>
            </div>
            <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-2xl bg-ivory-100 text-navy-900">
              <FileText className="h-6 w-6" />
            </div>
          </div>

          <div className="mt-8 space-y-6">
            {TERMS_SECTIONS.map((item) => (
              <section key={item.title} className="border-b border-ivory-200/70 pb-5 last:border-b-0">
                <h2 className="font-serif text-xl font-bold text-navy-900">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ivory-50 border border-ivory-300 p-5 text-xs text-slate-600">
            <span>Questions regarding commercial licensing or press usage?</span>
            <Link
              to="/contact"
              className="font-bold text-crimson-600 hover:underline"
            >
              Contact Studio Licensing →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
