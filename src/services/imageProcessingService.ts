import heic2any from 'heic2any';

const SUPPORTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
const HEIC_EXTENSIONS = ['.heic', '.heif'];
const MAX_INPUT_FILE_BYTES = 25 * 1024 * 1024; // 25 MB input guard for raw HEIC/photos
const MAX_CONVERTED_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB Cloudinary preset guard

const getExtension = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
};

export const isHeicOrHeifFile = (file: File): boolean => {
  const ext = getExtension(file.name);
  const mime = (file.type || '').toLowerCase();
  return (
    HEIC_EXTENSIONS.includes(ext) ||
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence'
  );
};

export const isSupportedPhotoFile = (file: File): boolean => {
  const ext = getExtension(file.name);
  const mime = (file.type || '').toLowerCase();
  if (isHeicOrHeifFile(file)) return true;
  if (SUPPORTED_EXTENSIONS.includes(ext)) return true;
  return (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp'
  );
};

export interface PreparedPhotoFile {
  uploadFile: File;
  originalFileName: string;
  wasConvertedFromHeic: boolean;
  previewUrl: string;
  sizeLabel: string;
}

/**
 * Validates supported image formats (.jpg, .jpeg, .png, .webp, .heic, .heif).
 * Converts HEIC/HEIF files to high-quality JPEG in the browser so Cloudinary and
 * face-api.js receive a universally decodable JPEG File while preserving the original filename.
 */
export const prepareImageForUploadAndIndexing = async (
  file: File,
  onStatus?: (note: string) => void
): Promise<PreparedPhotoFile> => {
  if (!isSupportedPhotoFile(file)) {
    throw new Error(
      `Unsupported format for "${file.name}". Allowed: JPG, JPEG, PNG, WebP, HEIC, HEIF.`
    );
  }

  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error(
      `"${file.name}" exceeds the 25 MB maximum input file size.`
    );
  }

  if (!isHeicOrHeifFile(file)) {
    if (file.size > MAX_CONVERTED_UPLOAD_BYTES) {
      throw new Error(
        `"${file.name}" exceeds the 15 MB Cloudinary upload limit.`
      );
    }
    return {
      uploadFile: file,
      originalFileName: file.name,
      wasConvertedFromHeic: false,
      previewUrl: URL.createObjectURL(file),
      sizeLabel: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
    };
  }

  onStatus?.('Converting HEIC/HEIF to JPEG...');
  // Yield to browser paint loop so the UI stays responsive on large HEIC files
  await new Promise((resolve) => setTimeout(resolve, 20));

  try {
    const convertedResult = await heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.88,
    });

    const jpegBlob = Array.isArray(convertedResult)
      ? convertedResult[0]
      : convertedResult;

    if (!(jpegBlob instanceof Blob) || jpegBlob.size === 0) {
      throw new Error('HEIC conversion produced an empty JPEG image.');
    }

    if (jpegBlob.size > MAX_CONVERTED_UPLOAD_BYTES) {
      // Second pass at slightly lower quality if large HEIC exceeds 15 MB
      onStatus?.('Optimizing converted JPEG size...');
      const compressedResult = await heic2any({
        blob: file,
        toType: 'image/jpeg',
        quality: 0.76,
      });
      const compressedBlob = Array.isArray(compressedResult)
        ? compressedResult[0]
        : compressedResult;

      if (!(compressedBlob instanceof Blob) || compressedBlob.size > MAX_CONVERTED_UPLOAD_BYTES) {
        throw new Error(
          `Converted JPEG for "${file.name}" still exceeds the 15 MB upload limit.`
        );
      }

      const baseName = file.name.replace(/\.(heic|heif)$/i, '') || 'photo';
      const uploadFile = new File([compressedBlob], `${baseName}.jpg`, {
        type: 'image/jpeg',
      });

      return {
        uploadFile,
        originalFileName: file.name,
        wasConvertedFromHeic: true,
        previewUrl: URL.createObjectURL(uploadFile),
        sizeLabel: `${(uploadFile.size / (1024 * 1024)).toFixed(2)} MB`,
      };
    }

    const baseName = file.name.replace(/\.(heic|heif)$/i, '') || 'photo';
    const uploadFile = new File([jpegBlob], `${baseName}.jpg`, {
      type: 'image/jpeg',
    });

    return {
      uploadFile,
      originalFileName: file.name,
      wasConvertedFromHeic: true,
      previewUrl: URL.createObjectURL(uploadFile),
      sizeLabel: `${(uploadFile.size / (1024 * 1024)).toFixed(2)} MB`,
    };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : 'Unable to decode HEIC/HEIF image.';
    throw new Error(`HEIC conversion failed for "${file.name}": ${reason}`);
  }
};
