import {
  CLOUDINARY_CONFIG,
  CLOUDINARY_DELETE_BY_TOKEN_URL,
  CLOUDINARY_UPLOAD_URL,
} from '../config/cloudinary';

export interface CloudinaryUploadResponse {
  publicId: string;
  secureUrl: string;
  thumbnailUrl: string;
  originalFileName: string;
  width?: number;
  height?: number;
  bytes?: number;
  deleteToken?: string;
}

// Transient in-memory delete tokens returned by unsigned Cloudinary uploads
// (valid for ~10 minutes when "Return delete token" is enabled on the preset).
const transientDeleteTokens = new Map<string, string>();

export const buildCloudinaryThumbnailUrl = (secureUrl: string): string => {
  if (!secureUrl.includes('/image/upload/')) return secureUrl;
  return secureUrl.replace(
    '/image/upload/',
    '/image/upload/w_640,c_limit,q_auto,f_auto/'
  );
};

export const validateImageForUpload = (file: File): string | null => {
  const lowerName = file.name.toLowerCase();
  const hasSupportedExt = /\.(jpe?g|png|webp|heic|heif)$/i.test(lowerName);
  if (!file.type.startsWith('image/') && !hasSupportedExt) {
    return `"${file.name}" is not a supported image file.`;
  }
  if (file.size > CLOUDINARY_CONFIG.maxFileSizeBytes) {
    return `"${file.name}" exceeds the 15 MB per-image limit.`;
  }
  return null;
};

export const uploadImageToCloudinary = (
  file: File,
  eventId: string,
  onProgress?: (percent: number) => void
): Promise<CloudinaryUploadResponse> => {
  return new Promise((resolve, reject) => {
    const validationError = validateImageForUpload(file);
    if (validationError) {
      reject(new Error(validationError));
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_CONFIG.uploadPreset);
    formData.append('folder', `eventframe/events/${eventId}`);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', CLOUDINARY_UPLOAD_URL);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
          if (onProgress) onProgress(100);
          const secureUrl = String(data.secure_url).replace(/^http:\/\//i, 'https://');
          const publicId = String(data.public_id);
          if (data.delete_token) {
            transientDeleteTokens.set(publicId, String(data.delete_token));
          }

          resolve({
            publicId,
            secureUrl,
            thumbnailUrl: buildCloudinaryThumbnailUrl(secureUrl),
            originalFileName: file.name,
            width: typeof data.width === 'number' ? data.width : undefined,
            height: typeof data.height === 'number' ? data.height : undefined,
            bytes: typeof data.bytes === 'number' ? data.bytes : file.size,
            deleteToken: data.delete_token ? String(data.delete_token) : undefined,
          });
        } else {
          const msg =
            data?.error?.message ||
            `Cloudinary upload failed (HTTP ${xhr.status}).`;
          reject(new Error(msg));
        }
      } catch {
        reject(new Error('Unexpected response from Cloudinary upload API.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading to Cloudinary.'));
    };

    xhr.send(formData);
  });
};

export interface CloudinaryDeleteResult {
  cloudinaryDeleted: boolean;
  message: string;
}

/**
 * Deletes an uploaded Cloudinary asset safely without exposing an API Secret in the client:
 * 1. If a transient `delete_token` exists (returned within 10 minutes of unsigned upload),
 *    uses Cloudinary's official `delete_by_token` endpoint.
 * 2. Otherwise, if a signed backend Cloud Function endpoint (`VITE_CLOUDINARY_DELETE_ENDPOINT`)
 *    is configured, forwards the admin ID token and `publicId` there.
 * 3. If neither is available, skips direct `/image/destroy` (which requires API Secret) and
 *    reports clearly so Firestore metadata can still be cleaned safely.
 */
export const deleteFromCloudinarySafely = async (
  publicId: string,
  adminIdToken?: string
): Promise<CloudinaryDeleteResult> => {
  const token = transientDeleteTokens.get(publicId);
  if (token) {
    try {
      const formData = new FormData();
      formData.append('token', token);
      const res = await fetch(CLOUDINARY_DELETE_BY_TOKEN_URL, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        transientDeleteTokens.delete(publicId);
        return {
          cloudinaryDeleted: true,
          message: 'Asset deleted from Cloudinary and Firestore.',
        };
      }
    } catch {
      // Fall through to backend endpoint check or safe fallback
    }
  }

  if (CLOUDINARY_CONFIG.deleteEndpoint && adminIdToken) {
    try {
      const res = await fetch(CLOUDINARY_CONFIG.deleteEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminIdToken}`,
        },
        body: JSON.stringify({ publicId }),
      });
      if (res.ok) {
        return {
          cloudinaryDeleted: true,
          message: 'Asset deleted from Cloudinary and Firestore.',
        };
      }
    } catch {
      return {
        cloudinaryDeleted: false,
        message:
          'Firestore metadata removed, but the Cloudinary delete endpoint could not be reached.',
      };
    }
  }

  return {
    cloudinaryDeleted: false,
    message:
      'Photo metadata removed from Firestore. Remote Cloudinary asset purge for older uploads requires a signed backend Cloud Function (API Secret is never exposed in frontend code).',
  };
};
