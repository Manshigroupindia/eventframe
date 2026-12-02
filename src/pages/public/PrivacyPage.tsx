import React from 'react';
import { ShieldCheck, Lock, Trash2, EyeOff, FileCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';

const POLICY_SECTIONS = [
  {
    icon: FileCheck,
    title: '1. Event Photography Coverage & Purpose',
    body: 'EventFrame partners with event organizers to capture documentary and editorial photography at concerts, galas, summits, and runway showcases. Photographs are hosted securely so registered attendees can retrieve only the moments in which they appear.',
  },
  {
    icon: Lock,
    title: '2. Selfie Collection & Biometric Face Matching',
    body: 'When you choose to locate your photos, we ask you to capture a live selfie. Facial geometry embeddings generated from your selfie are compared strictly against photographs belonging to the specific event you selected. We do not build cross-event surveillance profiles or sell biometric identifiers.',
  },
  {
    icon: EyeOff,
    title: '3. Private Access & Zero Public Browsing',
    body: 'EventFrame galleries are not publicly browsable by other guests. Only photographs matched to your verified selfie and registration session are displayed in your private gallery.',
  },
  {
    icon: ShieldCheck,
    title: '4. Explicit Consent & Data Retention',
    body: 'Biometric matching begins only after you check the explicit consent box during attendee registration. Verification selfies are automatically purged on a rolling retention schedule (default 7 days), while archived event galleries are retained per the event organizer’s retention window.',
  },
  {
    icon: Trash2,
    title: '5. Your Rights & Deletion Requests',
    body: 'You may request immediate deletion of your selfie, registration record, or removal of specific photographs featuring you at any time. Contact our privacy desk with your event name and registration email, and our team will honor verified deletion requests within 48 hours.',
  },
];

export const PrivacyPage: React.FC = () => {
  const { adminSettings } = useApp();

  return (
    <div className="py-12 sm:py-16">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-ivory-300 bg-white p-7 sm:p-11 shadow-card">
          <div className="border-b border-ivory-200 pb-6">
            <span className="text-xs font-bold uppercase tracking-[0.15em] text-crimson-600">
              Trust &amp; Governance
            </span>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold text-navy-900">
              Privacy &amp; Biometric Data Policy
            </h1>
            <p className="mt-2 text-xs font-medium text-slate-500">
              Last Updated: December 2026 • Applicable to EventFrame Public Galleries
            </p>
          </div>

          <div className="mt-6 rounded-2xl bg-ivory-50 border border-ivory-300 p-5 text-sm text-navy-900 leading-relaxed">
            Your face belongs to you. EventFrame is architected so attendees see{' '}
            <strong>only their own photos</strong>, selfies expire automatically after{' '}
            <strong>{adminSettings.autoDeleteSelfiesAfterDays} days</strong>, and zero personal
            data is shared with third-party advertisers.
          </div>

          <div className="mt-8 space-y-7">
            {POLICY_SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <section key={section.title} className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900/5 text-crimson-600 mt-0.5">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-serif text-xl font-bold text-navy-900">
                      {section.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {section.body}
                    </p>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-2xl bg-navy-900 p-6 text-white">
            <div>
              <p className="font-serif text-lg font-bold">Need a Data Deletion Request?</p>
              <p className="mt-1 text-xs text-slate-300">
                Email {adminSettings.supportEmail} or submit a request via our Contact page.
              </p>
            </div>
            <Link
              to="/contact"
              className="shrink-0 rounded-full bg-amberwarm-500 px-5 py-2.5 text-xs font-bold text-navy-950 hover:bg-amberwarm-400 transition-colors"
            >
              Submit Deletion Request
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
