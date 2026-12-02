import React, { useState } from 'react';
import { Mail, Phone, MapPin, Send, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ContactPage: React.FC = () => {
  const { addToast, adminSettings } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (name.trim().length < 2) nextErrors.name = 'Please enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (message.trim().length < 10) {
      nextErrors.message = 'Please provide a brief message (at least 10 characters).';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitted(true);
    addToast({
      type: 'success',
      title: 'Inquiry Sent',
      description: 'Our studio concierge team will respond within 1 business day.',
    });
  };

  return (
    <div className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-crimson-600">
            <span className="h-[2px] w-6 bg-crimson-600" />
            Get In Touch
          </div>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold text-navy-900">
            Contact EventFrame Studio
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600">
            Planning an upcoming gala, runway show, or corporate summit? Reach out for
            photography coverage or attendee photo assistance.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          {/* Contact Information */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-ivory-300 bg-navy-900 p-7 text-white shadow-card">
              <h2 className="font-serif text-2xl font-bold">Studio Concierge</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Dedicated support for event organizers, press inquiries, and guest photo
                recovery requests.
              </p>

              <div className="mt-7 space-y-5 text-sm">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amberwarm-400">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs text-slate-300">Email</p>
                    <p className="font-semibold text-white">{adminSettings.supportEmail}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amberwarm-400">
                    <Phone className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs text-slate-300">Studio Desk</p>
                    <p className="font-semibold text-white">{adminSettings.supportPhone}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amberwarm-400">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs text-slate-300">Flagship Studio</p>
                    <p className="font-semibold text-white">
                      Suite 402, Connaught Atelier, New Delhi 110001
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amberwarm-400">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs text-slate-300">Operating Hours</p>
                    <p className="font-semibold text-white">Mon – Sat • 09:30 AM – 07:30 PM IST</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="lg:col-span-7 rounded-3xl border border-ivory-300 bg-white p-6 sm:p-9 shadow-card">
            {submitted ? (
              <div className="py-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="mt-4 font-serif text-2xl font-bold text-navy-900">
                  Thank You, {name}!
                </h3>
                <p className="mt-2 max-w-md mx-auto text-sm text-slate-600">
                  Your message has been received by our studio team. We’ll get back to you at{' '}
                  <strong className="text-navy-900">{email}</strong> shortly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setEmail('');
                    setPhone('');
                    setMessage('');
                  }}
                  className="mt-6 rounded-full bg-navy-900 px-6 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <h2 className="font-serif text-2xl font-bold text-navy-900">
                  Send Us a Message
                </h2>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-bold uppercase tracking-wider text-navy-900"
                    >
                      Your Name <span className="text-crimson-600">*</span>
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errors.name) setErrors({ ...errors, name: undefined });
                      }}
                      placeholder="Full Name"
                      className={`mt-2 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none ${
                        errors.name
                          ? 'border-crimson-600 bg-rose-50/40'
                          : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                      }`}
                    />
                    {errors.name && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-crimson-600">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-bold uppercase tracking-wider text-navy-900"
                    >
                      Email Address <span className="text-crimson-600">*</span>
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors({ ...errors, email: undefined });
                      }}
                      placeholder="you@company.com"
                      className={`mt-2 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none ${
                        errors.email
                          ? 'border-crimson-600 bg-rose-50/40'
                          : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                      }`}
                    />
                    {errors.email && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-crimson-600">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {errors.email}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-phone"
                    className="block text-xs font-bold uppercase tracking-wider text-navy-900"
                  >
                    Phone Number (Optional)
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98000 00000"
                    className="mt-2 w-full rounded-xl border border-ivory-300 bg-ivory-50 px-4 py-3 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-bold uppercase tracking-wider text-navy-900"
                  >
                    Message <span className="text-crimson-600">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (errors.message) setErrors({ ...errors, message: undefined });
                    }}
                    placeholder="Tell us about your event date, venue, or photo inquiry..."
                    className={`mt-2 w-full rounded-xl border px-4 py-3 text-sm focus:outline-none ${
                      errors.message
                        ? 'border-crimson-600 bg-rose-50/40'
                        : 'border-ivory-300 bg-ivory-50 focus:border-navy-900 focus:bg-white'
                    }`}
                  />
                  {errors.message && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-crimson-600">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {errors.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-7 py-3 text-sm font-semibold text-white shadow-pill hover:bg-crimson-700 transition-colors"
                >
                  <Send className="h-4 w-4" />
                  Send Inquiry
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
