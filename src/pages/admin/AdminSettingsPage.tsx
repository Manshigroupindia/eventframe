import React, { useEffect, useState } from 'react';
import {
  Save,
  User,
  Globe,
  ShieldCheck,
  HardDrive,
  Sliders,
  Loader2,
  ScanFace,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { mapFirestoreError } from '../../services/firestoreService';

export const AdminSettingsPage: React.FC = () => {
  const { adminSettings, updateAdminSettings, addToast } = useApp();
  const [form, setForm] = useState(adminSettings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(adminSettings);
  }, [adminSettings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updateAdminSettings(form);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Save Failed',
        description: mapFirestoreError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Studio Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure administrator profile, branding, face matching threshold, and retention in
            Firestore.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-crimson-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-crimson-700 transition-colors disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      {/* 1. Admin Profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <User className="h-4 w-4 text-crimson-600" />
          <h2 className="font-serif text-lg font-bold text-navy-900">Admin Profile</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-bold text-slate-600">Full Name</label>
            <input
              type="text"
              value={form.adminName}
              onChange={(e) => setForm({ ...form, adminName: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Admin Email</label>
            <input
              type="email"
              value={form.adminEmail}
              onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Role Title</label>
            <input
              type="text"
              value={form.adminRole}
              onChange={(e) => setForm({ ...form, adminRole: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 2. Face Matching Accuracy Threshold */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ScanFace className="h-4 w-4 text-crimson-600" />
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Face Matching Threshold
          </h2>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-navy-900">
            <span>Euclidean Distance Cutoff (lower = stricter match)</span>
            <span className="rounded-full bg-navy-900 px-3 py-1 text-white">
              {form.faceMatchThreshold.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0.35}
            max={0.68}
            step={0.01}
            value={form.faceMatchThreshold}
            onChange={(e) =>
              setForm({ ...form, faceMatchThreshold: Number(e.target.value) })
            }
            className="w-full accent-crimson-600"
          />
          <div className="flex justify-between text-[11px] text-slate-500">
            <span>0.35 (Very Strict)</span>
            <span>0.52 (Recommended Balance)</span>
            <span>0.68 (Lenient)</span>
          </div>
        </div>
      </section>

      {/* 3. Website Branding */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Globe className="h-4 w-4 text-crimson-600" />
          <h2 className="font-serif text-lg font-bold text-navy-900">Website Branding</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-600">Brand Name</label>
            <input
              type="text"
              value={form.agencyName}
              onChange={(e) => setForm({ ...form, agencyName: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Tagline</label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Support Email</label>
            <input
              type="email"
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Support Phone</label>
            <input
              type="text"
              value={form.supportPhone}
              onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 4. Photo Retention Settings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <HardDrive className="h-4 w-4 text-crimson-600" />
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Photo Retention Policy
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-600">
              Event Gallery Retention (Days)
            </label>
            <input
              type="number"
              min={7}
              max={365}
              value={form.retentionDays}
              onChange={(e) =>
                setForm({ ...form, retentionDays: Number(e.target.value) || 90 })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">
              Auto-Delete Verification Selfies (Days)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={form.autoDeleteSelfiesAfterDays}
              onChange={(e) =>
                setForm({
                  ...form,
                  autoDeleteSelfiesAfterDays: Number(e.target.value) || 7,
                })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 5. Privacy & General Configuration */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ShieldCheck className="h-4 w-4 text-crimson-600" />
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Privacy &amp; General Configuration
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              key: 'requireExplicitConsent' as const,
              title: 'Require Explicit Biometric Consent',
              desc: 'Mandate checkbox consent before camera scan.',
            },
            {
              key: 'allowFullResolutionDownloads' as const,
              title: 'Allow Full-Resolution Downloads',
              desc: 'Let attendees download original print-ready JPEGs.',
            },
            {
              key: 'enableWatermarkOnPreview' as const,
              title: 'Preview Watermark Overlay',
              desc: 'Display subtle studio mark inside lightbox previews.',
            },
            {
              key: 'autoPublishNewPhotos' as const,
              title: 'Auto-Publish Indexed Photos',
              desc: 'Make uploaded frames searchable immediately after indexing.',
            },
          ].map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 cursor-pointer hover:bg-slate-100/70 transition-colors"
            >
              <input
                type="checkbox"
                checked={form[toggle.key]}
                onChange={(e) => setForm({ ...form, [toggle.key]: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-crimson-600 focus:ring-crimson-600"
              />
              <div>
                <p className="text-xs font-bold text-navy-900">{toggle.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{toggle.desc}</p>
              </div>
            </label>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-navy-900/5 px-4 py-3 text-xs text-slate-600">
          <Sliders className="h-4 w-4 text-navy-900 shrink-0" />
          <span>
            Persisted in Firestore document <code className="text-[11px]">settings/general</code>
            {form.updatedAt ? ` • Last updated ${form.updatedAt}` : ''}.
          </span>
        </div>
      </section>
    </form>
  );
};
