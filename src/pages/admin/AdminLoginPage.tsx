import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
} from 'lucide-react';
import { BrandLogo } from '../../components/common/BrandLogo';
import { useApp } from '../../context/AppContext';
import {
  mapFirebaseAuthError,
  sendAdminResetEmail,
} from '../../services/authService';

export const AdminLoginPage: React.FC = () => {
  const { isAdminAuthenticated, authLoading, loginAdmin, addToast } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-warm-paper text-navy-900">
        <Loader2 className="h-8 w-8 animate-spin text-crimson-600" />
        <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Checking Studio Session...
        </p>
      </div>
    );
  }

  if (isAdminAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid Firebase admin email address.');
      return;
    }
    if (password.length < 6) {
      setError('Please enter your Firebase admin password (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    const res = await loginAdmin(email, password);
    setSubmitting(false);

    if (res.ok) {
      navigate('/admin/dashboard', { replace: true });
    } else {
      setError(res.error || 'Authentication failed.');
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) {
      setResetError('Please enter a valid email address.');
      return;
    }
    setResetSubmitting(true);
    try {
      await sendAdminResetEmail(resetEmail);
      setResetSent(true);
      addToast({
        type: 'info',
        title: 'Password Reset Sent',
        description: `Reset instructions sent to ${resetEmail}.`,
      });
    } catch (err) {
      setResetError(mapFirebaseAuthError(err));
    } finally {
      setResetSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-warm-paper px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-3xl border border-ivory-300 bg-white p-7 sm:p-10 shadow-card-hover">
          <div className="flex flex-col items-center text-center">
            <BrandLogo size="lg" />
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-navy-900/5 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-navy-900">
              <ShieldCheck className="h-3.5 w-3.5 text-crimson-600" />
              Studio Admin Portal
            </span>
            <h1 className="mt-3 font-serif text-2xl font-bold text-navy-900">
              Sign In to Dashboard
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Authenticate with your EventFrame Firebase administrator account.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-crimson-600/30 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-crimson-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-bold uppercase tracking-wider text-navy-900"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@eventframe.studio"
                  className="w-full rounded-xl border border-ivory-300 bg-ivory-50 py-3 pl-10 pr-4 text-sm text-navy-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-bold uppercase tracking-wider text-navy-900"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-ivory-300 bg-ivory-50 py-3 pl-10 pr-11 text-sm text-navy-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-navy-900"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-ivory-400 text-crimson-600 focus:ring-crimson-600"
                />
                Remember me
              </label>

              <button
                type="button"
                onClick={() => {
                  setResetSent(false);
                  setResetError('');
                  setResetEmail(email);
                  setForgotOpen(true);
                }}
                className="font-semibold text-crimson-600 hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full bg-navy-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-navy-800 disabled:opacity-60 disabled:pointer-events-none"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-amberwarm-400" />
                  Signing In...
                </>
              ) : (
                <>
                  Sign In to Studio
                  <ArrowRight className="h-4 w-4 text-amberwarm-400" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-ivory-300 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-navy-900">
                Reset Admin Password
              </h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-navy-900"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {resetSent ? (
              <div className="mt-4 text-center py-4">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <p className="mt-3 text-sm font-semibold text-navy-900">
                  Reset Instructions Sent
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Check <strong>{resetEmail}</strong> for a Firebase password recovery email.
                </p>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="mt-5 w-full rounded-full bg-navy-900 py-2.5 text-xs font-semibold text-white"
                >
                  Return to Login
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetSubmit} className="mt-4 space-y-4">
                <p className="text-xs text-slate-600">
                  Enter your administrator email address to receive a Firebase password reset
                  link.
                </p>
                {resetError && (
                  <p className="text-xs font-medium text-crimson-600">{resetError}</p>
                )}
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="admin@eventframe.studio"
                  className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="w-full rounded-full bg-crimson-600 py-2.5 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-60"
                >
                  {resetSubmitting ? 'Sending...' : 'Send Recovery Link'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
