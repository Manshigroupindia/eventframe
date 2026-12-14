export type FirestoreEventStatus = 'draft' | 'published' | 'completed';
export type PublicEventBucket = 'current' | 'upcoming' | 'past' | 'draft';
export type PhotoProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type WatermarkStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface EventItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  eventDate: string; // YYYY-MM-DD
  eventTime: string;
  venue: string;
  city: string;
  coverImage: string;
  status: FirestoreEventStatus;
  createdAt: string;
  updatedAt: string;
  subtitle?: string;
  category?: string;
  highlights?: string[];
  photographerTeam?: string;
  photoCount?: number;
  registrationCount?: number;
}

export interface EventPhoto {
  id: string;
  eventId: string;
  cloudinaryPublicId: string;
  imageUrl: string;
  thumbnailUrl: string;
  watermarkedUrl?: string;
  watermarkedThumbnailUrl?: string;
  watermarkStatus?: WatermarkStatus;
  watermarkError?: string;
  watermarkVersion?: string;
  watermarkedAt?: string;
  fileName: string;
  uploadedAt: string;
  processingStatus: PhotoProcessingStatus;
  faceCount: number;
  processingError?: string;
  resolution?: string;
  fileSize?: string;
  photographer?: string;
}

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PhotoDescriptorRecord {
  id: string;
  photoId: string;
  eventId: string;
  cloudinaryPublicId: string;
  imageUrl: string;
  thumbnailUrl: string;
  watermarkedUrl?: string;
  watermarkedThumbnailUrl?: string;
  fileName: string;
  faceIndex: number;
  descriptor: number[]; // 128-dim face-api descriptor
  box: FaceBox;
  confidence: number;
  createdAt?: string;
}

export interface MatchedPhotoResult {
  photoId: string;
  eventId: string;
  imageUrl: string;
  thumbnailUrl: string;
  watermarkedUrl?: string;
  watermarkedThumbnailUrl?: string;
  isWatermarked?: boolean;
  fileName: string;
  distance: number; // Euclidean distance (lower = stronger match)
  confidence: number; // 0..100 normalized similarity percentage
  matchedFacesCount: number;
}

export interface AttendeeRegistration {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  eventId: string;
  selfieUrl?: string;
  consent: boolean;
  createdAt: string;
  matchingStatus?: 'pending' | 'matched' | 'no_match';
  matchedCount?: number;
  eventName?: string;
  matchedPhotoCount?: number;
  downloadCount?: number;
}

export interface MatchResult {
  id: string;
  registrationId: string;
  eventId: string;
  matchedPhotoIds: string[];
  matchCount: number;
  thresholdUsed?: number;
  bestDistance?: number | null;
  mode?: 'server' | 'development-local';
  createdAt: string;
}

export interface DownloadLog {
  id: string;
  registrationId: string;
  eventId: string;
  downloadedPhotoIds: string[];
  downloadCount: number;
  downloadedAt: string;
  attendeeName?: string;
  attendeeEmail?: string;
  eventName?: string;
}

export interface AdminSettings {
  adminName: string;
  adminEmail: string;
  adminRole: string;
  agencyName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  retentionDays: number;
  autoDeleteSelfiesAfterDays: number;
  faceMatchThreshold: number;
  requireExplicitConsent: boolean;
  allowFullResolutionDownloads: boolean;
  enableWatermarkOnPreview: boolean;
  autoPublishNewPhotos: boolean;
  updatedAt?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface UploadQueueItem {
  localId: string;
  fileName: string;
  sizeLabel: string;
  progress: number;
  status:
    | 'queued'
    | 'converting'
    | 'uploading'
    | 'indexing'
    | 'watermarking'
    | 'success'
    | 'error';
  statusNote?: string;
  errorMessage?: string;
  facesDetected?: number;
  watermarkStatus?: WatermarkStatus;
  previewUrl?: string;
}

export const formatEventDisplayDate = (isoDate: string): string => {
  if (!isoDate) return 'Date TBA';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const getEventDisplayBucket = (event: EventItem): PublicEventBucket => {
  if (event.status === 'draft') return 'draft';
  if (event.status === 'completed') return 'past';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const eventDay = new Date(`${event.eventDate}T00:00:00`);

  if (Number.isNaN(eventDay.getTime())) return 'upcoming';

  const diffDays = Math.round(
    (eventDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays >= -7 && diffDays <= 7) return 'current';
  if (diffDays > 7) return 'upcoming';
  return 'past';
};
