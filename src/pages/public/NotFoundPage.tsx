import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, ArrowLeft } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-warm-paper">
      <div className="max-w-md w-full rounded-3xl border border-ivory-300 bg-white p-8 sm:p-10 text-center shadow-card">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-crimson-600/10 text-crimson-600">
          <Camera className="h-8 w-8" />
        </div>
        <p className="mt-5 font-serif text-5xl font-bold text-navy-900">404</p>
        <h1 className="mt-2 font-serif text-2xl font-bold text-navy-900">
          Frame Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          The page or gallery link you’re looking for doesn’t exist or may have been archived.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-6 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return Home
          </Link>
          <Link
            to="/events"
            className="inline-flex items-center gap-2 rounded-full bg-amberwarm-500 px-6 py-2.5 text-xs font-bold text-navy-950 hover:bg-amberwarm-400"
          >
            Browse Events
          </Link>
        </div>
      </div>
    </div>
  );
};
