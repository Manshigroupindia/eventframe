import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  User,
  Phone,
  Mail,
  Calendar,
  ShieldCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEventDisplayDate } from '../../types';

interface FormErrors {
  fullName?: string;
  mobile?: string;
  email?: string;
  eventId?: string;
  consent?: string;
  submit?: string;
}

export const RegisterPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const {
    publicEvents,
    publicEventsLoading,
    submitAttendeeRegistration,
    registrationDraft,
  } = useApp();

  const [fullName, setFullName] = useState(registrationDraft?.fullName || '');
  const [mobile, setMobile] = useState(registrationDraft?.mobile || '');
  const [email, setEmail] = useState(registrationDraft?.email || '');
  const [selectedEventId, setSelectedEventId] = useState(eventId || '');
  const [consentAccepted, setConsentAccepted] = useState(
    registrationDraft?.consent || false
  );
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (publicEvents.length === 0) return;
    const match = publicEvents.find((e) => e.id === eventId);
    if (match) {
      setSelectedEventId(match.id);
    } else if (!selectedEventId) {
      setSelectedEventId(publicEvents[0].id);
    }
  }, [publicEvents, eventId, selectedEventId]);

  const selectedEvent = publicEvents.find((e) => e.id === selectedEventId);

  const validate = (): boolean => {
    const next: FormErrors = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name (at least 2 characters).';
    }
    const cleanDigits = mobile.replace(/\D/g, '');
    if (cleanDigits.length < 10 || cleanDigits.length > 15) {
      next.mobile = 'Please enter a valid 10-digit mobile number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!selectedEventId) {
      next.eventId = 'Please select a published event.';
    }
    if (!consentAccepted) {
      next.consent =
        'Please agree to the biometric face-matching privacy consent to continue.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    setSubmitting(true);
    setErrors({});
    const result = await submitAttendeeRegistration({
      fullName: fullName.trim(),
      mobile: mobile.trim(),
      email: email.trim(),
      eventId: selectedEventId,
      consent: consentAccepted,
    });
    setSubmitting(false);

    if (result.ok) {
      navigate(`/events/${selectedEventId}/scan`);
    } else if (result.error) {
      setErrors({ submit: result.error });
    }
  };

  return (
    <div className="py-10 sm:py-14">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <Link
          to={selectedEvent ? `/events/${selectedEvent.id}` : '/events'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Event Details
        </Link>

        <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-slate-500">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-crimson-600 text-white">
            1
          </span>
          <span className="text-navy-900">Guest Details</span>
          <span className="h-[1px] w-8 bg-ivory-400" />
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ivory-200 text-slate-500">
            2
          </span>
          <span>Face Scan</span>
          <span className="h-[1px] w-8 bg-ivory-400" />
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ivory-200 text-slate-500">
            3
          </span>
          <span>Your Photos</span>
        </div>

        <div className="mt-6 rounded-3xl border border-ivory-300 bg-white p-6 sm:p-10 shadow-card">
          <div className="border-b border-ivory-200 pb-6">
            <span className="text-xs font-bold uppercase tracking-[0.15em] text-crimson-600">
              Attendee Registration
            </span>
            <h1 className="mt-1.5 font-serif text-2xl sm:text-3xl font-bold text-navy-900">
              Register to Find Your Event Photos
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Your details verify your guest access and let us deliver your matched gallery
              privately.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
            {errors.submit && (
              <div className="flex items-start gap-2 rounded-xl border border-crimson-600/30 bg-rose-50 px-4 py-3 text-xs font-medium text-crimson-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errors.submit}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="reg-full-name"
                className="block text-xs font-bold uppercase tracking-wider text-navy-900"
              >
                Full Name <span className="text-crimson-600">*</span>
              </label>
              <div className="relative mt-2">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="reg-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors({ ...errors, fullName: undefined });
                  }}
                  placeholder="e.g. Priya Sharma"
                  className={`w-full rounded-xl border py-3 pl-10 pr-4 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none ${
                    errors.fullName
                      ? 'border-crimson-600 bg-rose-50/40'
                      : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                  }`}
                />
              </div>
              {errors.fullName && (
                <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-crimson-600">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.fullName}
                </p>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-mobile"
                  className="block text-xs font-bold uppercase tracking-wider text-navy-900"
                >
                  Mobile Number <span className="text-crimson-600">*</span>
                </label>
                <div className="relative mt-2">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-mobile"
                    type="tel"
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value);
                      if (errors.mobile) setErrors({ ...errors, mobile: undefined });
                    }}
                    placeholder="+91 98112 45890"
                    className={`w-full rounded-xl border py-3 pl-10 pr-4 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none ${
                      errors.mobile
                        ? 'border-crimson-600 bg-rose-50/40'
                        : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                    }`}
                  />
                </div>
                {errors.mobile && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-crimson-600">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {errors.mobile}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-bold uppercase tracking-wider text-navy-900"
                >
                  Email Address <span className="text-crimson-600">*</span>
                </label>
                <div className="relative mt-2">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors({ ...errors, email: undefined });
                    }}
                    placeholder="priya.sharma@example.com"
                    className={`w-full rounded-xl border py-3 pl-10 pr-4 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none ${
                      errors.email
                        ? 'border-crimson-600 bg-rose-50/40'
                        : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                    }`}
                  />
                </div>
                {errors.email && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-crimson-600">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-event"
                className="block text-xs font-bold uppercase tracking-wider text-navy-900"
              >
                Selected Event <span className="text-crimson-600">*</span>
              </label>
              <div className="relative mt-2">
                <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <select
                  id="reg-event"
                  disabled={publicEventsLoading || publicEvents.length === 0}
                  value={selectedEventId}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value);
                    if (errors.eventId) setErrors({ ...errors, eventId: undefined });
                  }}
                  className={`w-full rounded-xl border py-3 pl-10 pr-4 text-sm font-medium text-navy-900 focus:outline-none ${
                    errors.eventId
                      ? 'border-crimson-600 bg-rose-50/40'
                      : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                  }`}
                >
                  {publicEvents.length === 0 ? (
                    <option value="">No published events available</option>
                  ) : (
                    publicEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} — {formatEventDisplayDate(ev.eventDate)} ({ev.city})
                      </option>
                    ))
                  )}
                </select>
              </div>
              {errors.eventId && (
                <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-crimson-600">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.eventId}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-ivory-300 bg-ivory-50 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => {
                    setConsentAccepted(e.target.checked);
                    if (errors.consent) {
                      setErrors({ ...errors, consent: undefined });
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-ivory-400 text-crimson-600 focus:ring-crimson-600"
                />
                <span className="text-xs leading-relaxed text-slate-700">
                  I consent to EventFrame recording my registration and using a temporary
                  selfie solely for matching within the selected event gallery, in accordance
                  with the{' '}
                  <Link
                    to="/privacy"
                    target="_blank"
                    className="font-semibold text-crimson-600 underline"
                  >
                    Privacy Policy
                  </Link>{' '}
                  and{' '}
                  <Link
                    to="/terms"
                    target="_blank"
                    className="font-semibold text-crimson-600 underline"
                  >
                    Terms &amp; Conditions
                  </Link>
                  .
                </span>
              </label>
              {errors.consent && (
                <p className="mt-2 flex items-center gap-1 text-xs font-medium text-crimson-600">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.consent}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Private &amp; encrypted Firestore registration
              </span>

              <button
                type="submit"
                disabled={submitting || publicEvents.length === 0}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-crimson-600 px-8 py-3.5 text-sm font-semibold text-white shadow-pill transition-all hover:bg-crimson-700 hover:-translate-y-0.5 disabled:opacity-50 disabled:pointer-events-none"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Registration...
                  </>
                ) : (
                  <>
                    Continue to Face Scan
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
