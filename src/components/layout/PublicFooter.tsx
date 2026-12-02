import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, Instagram, Youtube, Facebook, Twitter } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';

export const PublicFooter: React.FC = () => {
  return (
    <footer className="border-t-2 border-amberwarm-400/70 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div>
            <Link to="/">
              <BrandLogo />
            </Link>
            <p className="mt-2.5 max-w-xs text-xs leading-relaxed text-slate-500">
              Editorial event photography and private, consent-first photo delivery for galas,
              runways, summits, and milestone celebrations.
            </p>
          </div>

          <nav
            className="flex flex-wrap items-center gap-x-7 gap-y-2 text-sm font-medium text-navy-900/80"
            aria-label="Footer navigation"
          >
            <Link to="/" className="hover:text-crimson-600 transition-colors">
              Home
            </Link>
            <Link to="/events" className="hover:text-crimson-600 transition-colors">
              Events
            </Link>
            <Link to="/about" className="hover:text-crimson-600 transition-colors">
              About
            </Link>
            <Link to="/contact" className="hover:text-crimson-600 transition-colors">
              Contact
            </Link>
            <Link to="/privacy" className="hover:text-crimson-600 transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-crimson-600 transition-colors">
              Terms
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <a
              href="#social-youtube"
              onClick={(e) => e.preventDefault()}
              aria-label="EventFrame on YouTube"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 text-white transition-transform hover:-translate-y-0.5 hover:bg-crimson-600"
            >
              <Youtube className="h-4 w-4" />
            </a>
            <a
              href="#social-instagram"
              onClick={(e) => e.preventDefault()}
              aria-label="EventFrame on Instagram"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 text-white transition-transform hover:-translate-y-0.5 hover:bg-crimson-600"
            >
              <Instagram className="h-4 w-4" />
            </a>
            <a
              href="#social-facebook"
              onClick={(e) => e.preventDefault()}
              aria-label="EventFrame on Facebook"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 text-white transition-transform hover:-translate-y-0.5 hover:bg-crimson-600"
            >
              <Facebook className="h-4 w-4" />
            </a>
            <a
              href="#social-x"
              onClick={(e) => e.preventDefault()}
              aria-label="EventFrame on X"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 text-white transition-transform hover:-translate-y-0.5 hover:bg-crimson-600"
            >
              <Twitter className="h-4 w-4" />
            </a>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-ivory-200 pt-6 text-xs text-slate-500 sm:flex-row">
          <p className="inline-flex items-center gap-1.5">
            <Camera className="h-3.5 w-3.5 text-crimson-600" />
            © 2026 EventFrame Photography Studio. All Rights Reserved.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-navy-900 transition-colors">
              Biometric & Privacy Notice
            </Link>
            <span>•</span>
            <Link to="/terms" className="hover:text-navy-900 transition-colors">
              Terms of Photo Use
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
