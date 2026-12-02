import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ProtectedAdminRoute: React.FC = () => {
  const { isAdminAuthenticated, authLoading } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-navy-900">
        <Loader2 className="h-8 w-8 animate-spin text-crimson-600" />
        <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Verifying Studio Session...
        </p>
      </div>
    );
  }

  if (!isAdminAuthenticated) {
    return <Navigate to="/admin" replace />;
  }

  return <Outlet />;
};
