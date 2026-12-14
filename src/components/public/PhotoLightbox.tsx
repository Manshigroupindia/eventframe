import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Check,
  Camera,
  Sparkles,
  Maximize2,
} from 'lucide-react';
import { EventPhoto } from '../../types';
import { getWatermarkedPreviewUrl } from '../../services/watermarkService';

interface PhotoLightboxProps {
  photos: EventPhoto[];
  currentIndex: number | null;
  selectedIds: string[];
  onClose: () => void;
  onNavigate: (index: number) => void;
  onToggleSelect: (photoId: string) => void;
  onDownloadSingle: (photo: EventPhoto) => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  photos,
  currentIndex,
  selectedIds,
  onClose,
  onNavigate,
  onToggleSelect,
  onDownloadSingle,
}) => {
  const isOpen = currentIndex !== null && photos[currentIndex] !== undefined;
  const photo = isOpen ? photos[currentIndex] : null;
  const [fallbackPreviewUrl, setFallbackPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!photo) {
      setFallbackPreviewUrl(null);
      return;
    }

    const rawUrl = photo.watermarkedUrl || photo.imageUrl;
    if (photo.watermarkedUrl || photo.watermarkStatus === 'completed') {
      setFallbackPreviewUrl(rawUrl);
      return;
    }

    setFallbackPreviewUrl(null);
    void getWatermarkedPreviewUrl({
      url: rawUrl,
      isWatermarked: false,
      fileName: photo.fileName,
    })
      .then((resolved) => {
        if (active) setFallbackPreviewUrl(resolved);
      })
      .catch(() => {
        if (active) setFallbackPreviewUrl(rawUrl);
      });

    return () => {
      active = false;
    };
  }, [photo]);

  useEffect(() => {
    if (!isOpen || currentIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onNavigate((currentIndex + 1) % photos.length);
      if (e.key === 'ArrowLeft')
        onNavigate((currentIndex - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, currentIndex, photos.length, onClose, onNavigate]);

  if (!isOpen || !photo || currentIndex === null) return null;

  const isSelected = selectedIds.includes(photo.id);
  const displayName = photo.fileName.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-navy-950/95 text-white backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Full screen photo preview"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <p className="truncate font-serif text-base sm:text-lg font-semibold">
            {displayName}
          </p>
          <p className="text-xs text-slate-300">
            Photo {currentIndex + 1} of {photos.length}
            {photo.resolution ? ` • ${photo.resolution}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleSelect(photo.id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              isSelected
                ? 'bg-amberwarm-500 text-navy-950'
                : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            {isSelected ? 'Selected' : 'Select'}
          </button>

          <button
            type="button"
            onClick={() => onDownloadSingle(photo)}
            className="inline-flex items-center gap-1.5 rounded-full bg-crimson-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-crimson-500 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Download HD
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
            aria-label="Close lightbox"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center p-4 sm:p-10 overflow-hidden">
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onNavigate((currentIndex - 1 + photos.length) % photos.length)}
            className="absolute left-3 sm:left-6 z-10 rounded-full border border-white/20 bg-navy-900/80 p-3 text-white hover:bg-navy-800 transition-colors"
            aria-label="Previous photo"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <img
          src={photo.watermarkedUrl || fallbackPreviewUrl || photo.imageUrl}
          alt={displayName}
          className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-2xl"
        />

        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onNavigate((currentIndex + 1) % photos.length)}
            className="absolute right-3 sm:right-6 z-10 rounded-full border border-white/20 bg-navy-900/80 p-3 text-white hover:bg-navy-800 transition-colors"
            aria-label="Next photo"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="border-t border-white/10 bg-navy-950/90 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-6 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Camera className="h-3.5 w-3.5 text-amberwarm-400" />
            {photo.photographer || 'EventFrame Studio'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amberwarm-400" />
            {photo.uploadedAt}
          </span>
          {photo.resolution && (
            <span className="inline-flex items-center gap-1.5">
              <Maximize2 className="h-3.5 w-3.5 text-amberwarm-400" />
              {photo.resolution}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
