import React from 'react';
import { X, Calendar, UserCheck, ScanFace, Download, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';

interface WatchDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEMO_STEPS = [
  {
    step: '01',
    title: 'Select Your Event',
    description:
      'Browse active or archived galas, runways, and corporate summits captured by EventFrame.',
    icon: Calendar,
  },
  {
    step: '02',
    title: 'Quick Guest Registration',
    description:
      'Enter your name, mobile number, and email with explicit biometric privacy consent.',
    icon: UserCheck,
  },
  {
    step: '03',
    title: 'Capture a Secure Selfie',
    description:
      'Take a quick live portrait inside our guided frame. Your selfie is never shared publicly.',
    icon: ScanFace,
  },
  {
    step: '04',
    title: 'Download High-Res Moments',
    description:
      'Preview every matched photograph in your private gallery and download individually or all at once.',
    icon: Download,
  },
];

export const WatchDemoModal: React.FC<WatchDemoModalProps> = ({ isOpen, onClose }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-ivory-300 bg-ivory-50 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ivory-300 bg-white px-6 py-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-crimson-600">
                  Interactive Walkthrough
                </span>
                <h3
                  id="demo-modal-title"
                  className="font-serif text-xl font-bold text-navy-900"
                >
                  How EventFrame Delivers Your Photos
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-ivory-300 p-2 text-slate-500 hover:bg-ivory-100 hover:text-navy-900"
                aria-label="Close demo preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                {DEMO_STEPS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.step}
                      className="rounded-2xl border border-ivory-300 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-crimson-600/10 text-crimson-600">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="font-serif text-sm font-bold text-amberwarm-600">
                          Step {item.step}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-navy-900">{item.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-navy-900 px-5 py-4 text-white">
                <p className="text-xs text-slate-200">
                  Ready to try the complete attendee flow? Pick any event to preview registration,
                  face scan, and private gallery delivery.
                </p>
                <Link
                  to="/events"
                  onClick={onClose}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-amberwarm-500 px-4 py-2 text-xs font-bold text-navy-950 hover:bg-amberwarm-400 transition-colors"
                >
                  Try Live Flow
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
