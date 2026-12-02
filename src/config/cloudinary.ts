export const CLOUDINARY_CONFIG = {
  cloudName: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'nsuoczn1',
  uploadPreset: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'eventframe',
  apiKey: import.meta.env.VITE_CLOUDINARY_API_KEY || '948967893241685',
  deleteEndpoint: import.meta.env.VITE_CLOUDINARY_DELETE_ENDPOINT || '',
  maxFileSizeBytes: 15 * 1024 * 1024, // 15 MB per photo guard
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
} as const;

export const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloudName}/image/upload`;
export const CLOUDINARY_DELETE_BY_TOKEN_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloudName}/delete_by_token`;
