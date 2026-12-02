import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Image as ImageIcon,
  AlertCircle,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MEDIA_ASSETS } from '../../config/media';
import { FirestoreEventStatus } from '../../types';
import {
  fetchAdminEventById,
  mapFirestoreError,
} from '../../services/firestoreService';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
import { prepareImageForUploadAndIndexing } from '../../services/imageProcessingService';

const COVER_PRESETS = [
  { label: 'Pageant Stage', url: MEDIA_ASSETS.events.pageant },
  { label: 'Beauty & Makeup', url: MEDIA_ASSETS.events.beauty },
  { label: 'Fashion Runway', url: MEDIA_ASSETS.events.runway },
  { label: 'Corporate Summit', url: MEDIA_ASSETS.events.summit },
  { label: 'Grand Gala', url: MEDIA_ASSETS.events.gala },
];

export const AdminEventFormPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { adminEvents, createEvent, updateEvent, addToast } = useApp();

  const isEditing = Boolean(eventId);
  const cached = eventId ? adminEvents.find((e) => e.id === eventId) : undefined;

  const [loadingDoc, setLoadingDoc] = useState(Boolean(isEditing && !cached));
  const [title, setTitle] = useState(cached?.title || '');
  const [subtitle, setSubtitle] = useState(cached?.subtitle || '');
  const [description, setDescription] = useState(cached?.description || '');
  const [eventDate, setEventDate] = useState(cached?.eventDate || '2027-01-15');
  const [eventTime, setEventTime] = useState(cached?.eventTime || '06:00 PM – 10:30 PM');
  const [venue, setVenue] = useState(cached?.venue || '');
  const [city, setCity] = useState(cached?.city || 'Delhi / NCR');
  const [category, setCategory] = useState(cached?.category || 'Gala & Hospitality');
  const [coverImage, setCoverImage] = useState(
    cached?.coverImage || MEDIA_ASSETS.events.gala
  );
  const [status, setStatus] = useState<FirestoreEventStatus>(
    cached?.status || 'published'
  );
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!eventId || cached) return;
    setLoadingDoc(true);
    fetchAdminEventById(eventId)
      .then((ev) => {
        if (!ev) {
          setError('Event document not found in Firestore.');
          return;
        }
        setTitle(ev.title);
        setSubtitle(ev.subtitle || '');
        setDescription(ev.description);
        setEventDate(ev.eventDate || '2027-01-15');
        setEventTime(ev.eventTime || '');
        setVenue(ev.venue);
        setCity(ev.city);
        setCategory(ev.category || 'Gala & Hospitality');
        setCoverImage(ev.coverImage);
        setStatus(ev.status);
      })
      .catch((err) => setError(mapFirestoreError(err)))
      .finally(() => setLoadingDoc(false));
  }, [eventId, cached]);

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setError('');
    try {
      const folderKey = eventId || 'covers';
      const prepared = await prepareImageForUploadAndIndexing(file);
      const uploaded = await uploadImageToCloudinary(prepared.uploadFile, folderKey);
      setCoverImage(uploaded.secureUrl);
      addToast({
        type: 'success',
        title: 'Cover Image Uploaded',
        description: 'Stored securely on Cloudinary.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingCover) return;
    if (!title.trim() || !venue.trim() || !city.trim() || !description.trim()) {
      setError('Please complete Event Name, Description, Venue, and City.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        eventDate,
        eventTime: eventTime.trim(),
        venue: venue.trim(),
        city: city.trim(),
        category,
        coverImage: coverImage.trim(),
        status,
      };

      if (isEditing && eventId) {
        await updateEvent(eventId, payload);
      } else {
        await createEvent(payload);
      }
      navigate('/admin/events');
    } catch (err) {
      setError(mapFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loadingDoc) {
    return (
      <div className="py-16 flex flex-col items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
        <p className="mt-2 text-xs text-slate-500">Loading event from Firestore...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link
          to="/admin/events"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Events
        </Link>
        <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-navy-900">
          {isEditing ? `Edit Event: ${title}` : 'Create New Event'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Saved directly to the Firestore <code className="text-xs">events</code>{' '}
          collection.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6"
      >
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-crimson-600/30 bg-rose-50 px-4 py-3 text-xs font-medium text-crimson-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ev-name"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Event Name <span className="text-crimson-600">*</span>
            </label>
            <input
              id="ev-name"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Iconic Creation Of God"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ev-subtitle"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Tagline / Subtitle
            </label>
            <input
              id="ev-subtitle"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Annual VIP Gala & Awards"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="ev-desc"
            className="block text-xs font-bold uppercase tracking-wider text-navy-900"
          >
            Event Description <span className="text-crimson-600">*</span>
          </label>
          <textarea
            id="ev-desc"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the event, photography coverage scope, and highlights..."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="ev-date"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Event Date
            </label>
            <input
              id="ev-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ev-time"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Event Time
            </label>
            <input
              id="ev-time"
              type="text"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              placeholder="06:30 PM – 11:00 PM"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ev-venue"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Venue <span className="text-crimson-600">*</span>
            </label>
            <input
              id="ev-venue"
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Taj Palace Ballroom"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ev-city"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              City <span className="text-crimson-600">*</span>
            </label>
            <input
              id="ev-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Delhi / NCR"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ev-category"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Category
            </label>
            <select
              id="ev-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            >
              <option value="Pageant & Awards">Pageant &amp; Awards</option>
              <option value="Beauty & Lifestyle">Beauty &amp; Lifestyle</option>
              <option value="Fashion & Runway">Fashion &amp; Runway</option>
              <option value="Corporate & Summit">Corporate &amp; Summit</option>
              <option value="Gala & Hospitality">Gala &amp; Hospitality</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ev-status"
              className="block text-xs font-bold uppercase tracking-wider text-navy-900"
            >
              Firestore Status
            </label>
            <select
              id="ev-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as FirestoreEventStatus)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            >
              <option value="published">Published (Visible on Public Site)</option>
              <option value="draft">Draft (Hidden from Public Site)</option>
              <option value="completed">Completed (Closed / Archived)</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <label className="block text-xs font-bold uppercase tracking-wider text-navy-900">
            Cover Image (Cloudinary or Preset URL)
          </label>
          <div className="mt-3 grid gap-5 sm:grid-cols-12 items-start">
            <div className="sm:col-span-5">
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {coverImage ? (
                  <img
                    src={coverImage}
                    alt="Event cover preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <ImageIcon className="h-8 w-8" />
                  </div>
                )}
              </div>
            </div>

            <div className="sm:col-span-7 space-y-3">
              <input
                type="text"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                placeholder="https://res.cloudinary.com/..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-navy-900 focus:bg-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50">
                  {uploadingCover ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-crimson-600" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5 text-crimson-600" />
                  )}
                  {uploadingCover ? 'Uploading...' : 'Upload Cover to Cloudinary'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/*"
                    disabled={uploadingCover}
                    onChange={handleCoverFile}
                    className="hidden"
                  />
                </label>

                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setCoverImage(preset.url)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors ${
                      coverImage === preset.url
                        ? 'border-crimson-600 bg-rose-50 text-crimson-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
          <Link
            to="/admin/events"
            className="rounded-lg border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || uploadingCover}
            className="inline-flex items-center gap-2 rounded-lg bg-crimson-600 px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-crimson-700 transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      </form>
    </div>
  );
};
