import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, Home, Search } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';

const NAV_ITEMS = [
  { label: 'Home', to: '/', showHomeIcon: true },
  { label: 'Events', to: '/events' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
  { label: 'Privacy', to: '/privacy' },
];

export const PublicNavbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b border-ivory-300/70 bg-ivory-50/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="focus:outline-none" onClick={() => setMobileOpen(false)}>
          <BrandLogo />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 text-sm font-semibold transition-colors pb-1 border-b-2 ${
                  isActive
                    ? 'text-crimson-600 border-crimson-600'
                    : 'text-navy-900/80 border-transparent hover:text-crimson-600'
                }`
              }
            >
              {item.showHomeIcon && <Home className="h-3.5 w-3.5" />}
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Action CTA (No Admin Link in Public UI) */}
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/events')}
            className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-navy-800 hover:-translate-y-0.5"
          >
            <Search className="h-4 w-4 text-amberwarm-400" />
            Find My Photos
          </button>
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center rounded-lg border border-ivory-300 bg-white p-2 text-navy-900 hover:bg-ivory-100"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-ivory-300 bg-ivory-50 px-4 py-4 space-y-2">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-crimson-600/10 text-crimson-600'
                    : 'text-navy-900 hover:bg-ivory-200/70'
                }`
              }
            >
              {item.showHomeIcon && <Home className="h-4 w-4" />}
              {item.label}
            </NavLink>
          ))}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                navigate('/events');
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white"
            >
              <Search className="h-4 w-4 text-amberwarm-400" />
              Find My Photos
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
