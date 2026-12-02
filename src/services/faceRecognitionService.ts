import * as tf from '@tensorflow/tfjs';
import * as faceapi from '@vladmandic/face-api';
import { FaceBox } from '../types';

export type ModelLoadState = 'idle' | 'loading' | 'ready' | 'error';

export interface DetectedFaceDescriptor {
  descriptor: number[];
  box: FaceBox;
  confidence: number;
}

export interface ImageQualityReport {
  sharpness: number;
  brightness: number;
  isBlurry: boolean;
  isTooDark: boolean;
}

const MODELS_BASE_URL = '/models';
const REQUIRED_MANIFESTS = [
  `${MODELS_BASE_URL}/ssd_mobilenetv1_model-weights_manifest.json`,
  `${MODELS_BASE_URL}/tiny_face_detector_model-weights_manifest.json`,
  `${MODELS_BASE_URL}/face_landmark_68_model-weights_manifest.json`,
  `${MODELS_BASE_URL}/face_recognition_model-weights_manifest.json`,
];

let modelLoadPromise: Promise<void> | null = null;
let currentModelState: ModelLoadState = 'idle';
let modelErrorMessage: string | null = null;

export const getFaceModelStatus = (): {
  state: ModelLoadState;
  error: string | null;
} => ({
  state: currentModelState,
  error: modelErrorMessage,
});

/**
 * Verifies local model files under /public/models and loads TensorFlow.js + face-api models.
 */
export const ensureFaceModelsLoaded = async (
  onStage?: (stageLabel: string) => void
): Promise<void> => {
  if (currentModelState === 'ready') return;
  if (modelLoadPromise) return modelLoadPromise;

  modelLoadPromise = (async () => {
    currentModelState = 'loading';
    modelErrorMessage = null;

    try {
      onStage?.('Initializing TensorFlow.js engine...');
      await tf.ready();
      try {
        if (tf.getBackend() !== 'webgl') {
          await tf.setBackend('webgl');
        }
      } catch {
        await tf.setBackend('cpu');
      }

      onStage?.('Verifying local face recognition model files...');
      for (const manifestUrl of REQUIRED_MANIFESTS) {
        const res = await fetch(manifestUrl, { method: 'HEAD' });
        if (!res.ok) {
          throw new Error(
            `Required model file missing at ${manifestUrl} (HTTP ${res.status}). Ensure models exist in public/models.`
          );
        }
      }

      onStage?.('Loading SSD MobileNetV1 & Tiny Face Detector...');
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODELS_BASE_URL),
        faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_BASE_URL),
      ]);

      onStage?.('Loading Face Landmark 68 & Face Recognition Nets...');
      await Promise.all([
        faceapi.nets.faceLandmark68Net.loadFromUri(MODELS_BASE_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODELS_BASE_URL),
      ]);

      currentModelState = 'ready';
      onStage?.('Face recognition models ready');
    } catch (err) {
      currentModelState = 'error';
      modelLoadPromise = null;
      modelErrorMessage =
        err instanceof Error
          ? err.message
          : 'Failed to load face recognition models from /models.';
      throw new Error(modelErrorMessage);
    }
  })();

  return modelLoadPromise;
};

/**
 * Loads a File, data URL, or CORS-enabled HTTPS image URL into an HTMLImageElement.
 */
export const loadImageElement = (source: File | string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl: string | null = null;

    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image for face detection. Check CORS or image format.'));
    };

    if (typeof source === 'string') {
      img.src = source;
    } else {
      objectUrl = URL.createObjectURL(source);
      img.src = objectUrl;
    }
  });
};

/**
 * Estimates image sharpness (Laplacian variance) and brightness on a downscaled canvas
 * to catch extremely blurry or pitch-black selfies before matching.
 */
export const assessImageQuality = (img: HTMLImageElement): ImageQualityReport => {
  const sampleSize = 160;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { sharpness: 100, brightness: 128, isBlurry: false, isTooDark: false };
  }

  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  const gray = new Float32Array(sampleSize * sampleSize);
  let sumBrightness = 0;
  for (let i = 0; i < gray.length; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sumBrightness += lum;
  }

  const brightness = sumBrightness / gray.length;

  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < sampleSize - 1; y++) {
    for (let x = 1; x < sampleSize - 1; x++) {
      const idx = y * sampleSize + x;
      const lap =
        gray[idx - sampleSize] +
        gray[idx + sampleSize] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }

  const mean = lapSum / Math.max(1, count);
  const variance = lapSqSum / Math.max(1, count) - mean * mean;

  return {
    sharpness: variance,
    brightness,
    isBlurry: variance < 18,
    isTooDark: brightness < 28,
  };
};

/**
 * Validates and extracts a single 128-d face descriptor from an attendee selfie.
 * Enforces: valid image dimensions, adequate clarity/lighting, and strictly 1 face.
 */
export const extractSingleSelfieDescriptor = async (
  source: File | string,
  onStage?: (stage: string) => void
): Promise<{
  descriptor: number[];
  confidence: number;
  box: FaceBox;
  quality: ImageQualityReport;
}> => {
  await ensureFaceModelsLoaded(onStage);

  onStage?.('Inspecting selfie quality...');
  const img = await loadImageElement(source);

  if (img.naturalWidth < 120 || img.naturalHeight < 120) {
    throw new Error(
      'Image resolution is too small. Please capture or upload a clearer photo (at least 120×120).'
    );
  }

  const quality = assessImageQuality(img);
  if (quality.isTooDark) {
    throw new Error(
      'The selfie appears too dark. Please move into brighter lighting and try again.'
    );
  }
  if (quality.isBlurry) {
    throw new Error(
      'The selfie appears too blurry or lacks facial contrast. Hold the camera steady and retake.'
    );
  }

  onStage?.('Detecting face & facial landmarks...');
  const ssdOptions = new faceapi.SsdMobilenetv1Options({
    minConfidence: 0.5,
    maxResults: 10,
  });

  let detections = await faceapi
    .detectAllFaces(img, ssdOptions)
    .withFaceLandmarks()
    .withFaceDescriptors();

  // Fallback check with TinyFaceDetector if SSD found nothing
  if (detections.length === 0) {
    const tinyOptions = new faceapi.TinyFaceDetectorOptions({
      inputSize: 416,
      scoreThreshold: 0.45,
    });
    detections = await faceapi
      .detectAllFaces(img, tinyOptions)
      .withFaceLandmarks()
      .withFaceDescriptors();
  }

  if (detections.length === 0) {
    throw new Error(
      'No face detected in your selfie. Look straight into the camera with your face clearly visible.'
    );
  }

  if (detections.length > 1) {
    throw new Error(
      `Multiple faces detected (${detections.length}). For accurate matching, please capture a solo selfie with only your face in frame.`
    );
  }

  const det = detections[0];
  if (det.detection.box.width < 40 || det.detection.box.height < 40) {
    throw new Error(
      'Detected face is too small or far from the camera. Please move closer and retake.'
    );
  }

  onStage?.('Generated 128-d facial descriptor');
  return {
    descriptor: Array.from(det.descriptor),
    confidence: Number(det.detection.score.toFixed(4)),
    box: {
      x: Math.round(det.detection.box.x),
      y: Math.round(det.detection.box.y),
      width: Math.round(det.detection.box.width),
      height: Math.round(det.detection.box.height),
    },
    quality,
  };
};

/**
 * Detects ALL faces inside an event photograph and returns 128-d descriptors for each.
 * Supports 0..N faces (e.g. solo portraits, couples, group tables, stage shots).
 */
export const extractEventPhotoDescriptors = async (
  source: File | string,
  onStage?: (stage: string) => void
): Promise<DetectedFaceDescriptor[]> => {
  await ensureFaceModelsLoaded(onStage);
  const img = await loadImageElement(source);

  onStage?.('Detecting faces in event photograph...');
  const ssdOptions = new faceapi.SsdMobilenetv1Options({
    minConfidence: 0.45,
    maxResults: 40,
  });

  const detections = await faceapi
    .detectAllFaces(img, ssdOptions)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return detections.map((det) => ({
    descriptor: Array.from(det.descriptor),
    confidence: Number(det.detection.score.toFixed(4)),
    box: {
      x: Math.round(det.detection.box.x),
      y: Math.round(det.detection.box.y),
      width: Math.round(det.detection.box.width),
      height: Math.round(det.detection.box.height),
    },
  }));
};
