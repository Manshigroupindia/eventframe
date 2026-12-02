import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  RefreshCw,
  ShieldCheck,
  ScanFace,
  VideoOff,
  CheckCircle2,
  Upload,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  ensureFaceModelsLoaded,
  extractSingleSelfieDescriptor,
} from '../../services/faceRecognitionService';
import { prepareImageForUploadAndIndexing } from '../../services/imageProcessingService';
import { devMatchLog } from '../../services/matchingService';

export const FaceScanPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { publicEvents, registrationDraft, attachSelfieDescriptor, addToast } =
    useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'requesting' | 'live' | 'fallback'>(
    'requesting'
  );
  const [modelsReady, setModelsReady] = useState(false);
  const [modelStatusText, setModelStatusText] = useState(
    'Downloading face recognition models...'
  );
  const [modelError, setModelError] = useState<string | null>(null);

  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [capturedSource, setCapturedSource] = useState<File | string | null>(null);
  const [verifiedDescriptor, setVerifiedDescriptor] = useState<number[] | null>(null);
  const [verifiedConfidence, setVerifiedConfidence] = useState<number | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const event = publicEvents.find((e) => e.id === eventId) || publicEvents[0];

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('fallback');
      return;
    }

    try {
      setCameraState('requesting');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraState('live');
    } catch {
      setCameraState('fallback');
    }
  };

  useEffect(() => {
    ensureFaceModelsLoaded((stage) => setModelStatusText(stage))
      .then(() => {
        setModelsReady(true);
        setModelError(null);
      })
      .catch((err) => {
        setModelsReady(false);
        setModelError(
          err instanceof Error
            ? err.message
            : 'Unable to load local face recognition models.'
        );
      });

    startCamera();
    return () => {
      stopStream();
    };
  }, []);

  const analyzeSelfieSource = async (previewUrl: string, source: File | string) => {
    setCapturedPreviewUrl(previewUrl);
    setCapturedSource(source);
    setVerifiedDescriptor(null);
    setVerifiedConfidence(null);
    setAnalysisError(null);
    setAnalyzing(true);

    try {
      const result = await extractSingleSelfieDescriptor(source, (stage) =>
        setModelStatusText(stage)
      );
      setVerifiedDescriptor(result.descriptor);
      setVerifiedConfidence(result.confidence);
      devMatchLog('[MATCH] Selfie descriptor ready', {
        eventId: event?.id || eventId || '',
        confidence: result.confidence,
      });
      addToast({
        type: 'success',
        title: 'Face Verified',
        description: `Single face detected (${Math.round(result.confidence * 100)}% detection confidence).`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Face detection failed on this image.';
      setAnalysisError(msg);
      addToast({
        type: 'error',
        title: 'Selfie Check Failed',
        description: msg,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCaptureFromCamera = async () => {
    if (cameraState === 'live' && videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 640;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        stopStream();
        await analyzeSelfieSource(dataUrl, dataUrl);
        return;
      }
    }

    // If no live webcam is attached, prompt file upload
    uploadInputRef.current?.click();
  };

  const handleUploadSelfieFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopStream();
    setAnalysisError(null);
    setAnalyzing(true);
    try {
      const prepared = await prepareImageForUploadAndIndexing(file, (note) =>
        setModelStatusText(note)
      );
      await analyzeSelfieSource(prepared.previewUrl, prepared.uploadFile);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unsupported selfie image format.';
      setAnalysisError(msg);
      setAnalyzing(false);
    }
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const handleRetake = () => {
    setCapturedPreviewUrl(null);
    setCapturedSource(null);
    setVerifiedDescriptor(null);
    setVerifiedConfidence(null);
    setAnalysisError(null);
    startCamera();
  };

  const handleContinue = async () => {
    if (!verifiedDescriptor || !capturedSource || !capturedPreviewUrl || continuing) return;
    setContinuing(true);
    try {
      await attachSelfieDescriptor({
        selfieUrl: capturedPreviewUrl,
        selfieFileOrDataUrl: capturedSource,
        descriptor: verifiedDescriptor,
      });
      stopStream();
      navigate(`/events/${event?.id || eventId}/searching`);
    } finally {
      setContinuing(false);
    }
  };

  return (
    <div className="py-10 sm:py-14">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Link
          to={`/events/${event?.id || eventId}/register`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Registration
        </Link>

        <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-slate-500">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
            ✓
          </span>
          <span>Guest Details</span>
          <span className="h-[1px] w-8 bg-ivory-400" />
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-crimson-600 text-white">
            2
          </span>
          <span className="text-navy-900">Face Scan</span>
          <span className="h-[1px] w-8 bg-ivory-400" />
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ivory-200 text-slate-500">
            3
          </span>
          <span>Your Photos</span>
        </div>

        {/* Model initialization status */}
        {modelError ? (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-crimson-600/30 bg-rose-50 px-4 py-3 text-xs text-crimson-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{modelError}</span>
          </div>
        ) : !modelsReady ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-amberwarm-400/50 bg-amberwarm-400/10 px-4 py-3 text-xs font-medium text-navy-900">
            <Loader2 className="h-4 w-4 animate-spin text-crimson-600 shrink-0" />
            <span>{modelStatusText}</span>
          </div>
        ) : null}

        <div className="mt-6 grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-3xl border border-ivory-300 bg-white p-6 sm:p-8 shadow-card">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-[0.15em] text-crimson-600">
                Biometric Verification
              </span>
              <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-navy-900">
                Capture or Upload Selfie
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
                {registrationDraft?.fullName
                  ? `Hi ${registrationDraft.fullName}, provide a clear solo selfie to match photos from ${event?.title || 'this event'}.`
                  : `Provide a clear solo selfie to match photos from ${event?.title || 'this event'}.`}
              </p>
            </div>

            <div className="mt-6 flex flex-col items-center">
              <div className="relative h-72 w-72 sm:h-80 sm:w-80 overflow-hidden rounded-full border-4 border-ivory-300 bg-navy-950 shadow-inner flex items-center justify-center">
                {capturedPreviewUrl ? (
                  <img
                    src={capturedPreviewUrl}
                    alt="Captured attendee selfie"
                    className="h-full w-full object-cover"
                  />
                ) : cameraState === 'live' ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover scale-x-[-1]"
                  />
                ) : (
                  <div className="relative h-full w-full flex flex-col items-center justify-center p-6 text-center text-white">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm mb-3">
                      {cameraState === 'requesting' ? (
                        <Camera className="h-6 w-6 text-amberwarm-400 animate-pulse" />
                      ) : (
                        <VideoOff className="h-6 w-6 text-amberwarm-400" />
                      )}
                    </div>
                    <p className="text-xs font-semibold">
                      {cameraState === 'requesting'
                        ? 'Requesting Camera Access...'
                        : 'Camera Not Detected'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-300 max-w-[205px]">
                      {cameraState === 'requesting'
                        ? 'Allow webcam access or upload a clear selfie photo below.'
                        : 'No webcam found. Use "Upload Selfie Photo" below to test with a real portrait.'}
                    </p>
                  </div>
                )}

                <div
                  className={`pointer-events-none absolute inset-4 rounded-full border-2 border-dashed transition-colors ${
                    verifiedDescriptor
                      ? 'border-emerald-400'
                      : analysisError
                        ? 'border-crimson-500'
                        : 'border-amberwarm-400/90'
                  }`}
                />

                {analyzing && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-navy-950/65 text-white backdrop-blur-xs">
                    <Loader2 className="h-8 w-8 animate-spin text-amberwarm-400" />
                    <p className="mt-2 text-xs font-semibold">Detecting face...</p>
                  </div>
                )}

                {verifiedDescriptor && !analyzing && (
                  <div className="absolute bottom-4 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white shadow">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Face Verified (
                    {verifiedConfidence ? `${Math.round(verifiedConfidence * 100)}%` : 'OK'})
                  </div>
                )}
              </div>

              <canvas ref={canvasRef} className="hidden" />
              <input
                ref={uploadInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/*"
                onChange={handleUploadSelfieFile}
                className="hidden"
              />

              {analysisError && (
                <div className="mt-5 w-full flex items-start gap-2 rounded-2xl border border-crimson-600/30 bg-rose-50 px-4 py-3 text-xs font-medium text-crimson-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{analysisError}</span>
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 w-full">
                {!capturedPreviewUrl ? (
                  <>
                    {cameraState === 'live' && (
                      <button
                        type="button"
                        disabled={!modelsReady || analyzing}
                        onClick={handleCaptureFromCamera}
                        className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-6 py-3 text-sm font-semibold text-white shadow-pill transition-all hover:bg-crimson-700 disabled:opacity-50"
                      >
                        <Camera className="h-4 w-4" />
                        Capture Selfie
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!modelsReady || analyzing}
                      onClick={() => uploadInputRef.current?.click()}
                      className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-all disabled:opacity-50 ${
                        cameraState === 'live'
                          ? 'border border-ivory-400 bg-white text-navy-900 hover:bg-ivory-100'
                          : 'bg-crimson-600 text-white shadow-pill hover:bg-crimson-700'
                      }`}
                    >
                      <Upload className="h-4 w-4" />
                      Upload Selfie Photo
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={handleRetake}
                      className="inline-flex items-center gap-2 rounded-full border border-ivory-400 bg-white px-5 py-3 text-sm font-semibold text-navy-900 hover:bg-ivory-100 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Retake / Choose Another
                    </button>

                    <button
                      type="button"
                      disabled={!verifiedDescriptor || analyzing || continuing}
                      onClick={handleContinue}
                      className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-7 py-3 text-sm font-semibold text-white shadow-sm hover:bg-navy-800 transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      {continuing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-amberwarm-400" />
                          Preparing Search...
                        </>
                      ) : (
                        <>
                          Continue &amp; Search Photos
                          <ArrowRight className="h-4 w-4 text-amberwarm-400" />
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-ivory-300 bg-white p-6 shadow-card">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amberwarm-500/15 text-amberwarm-600">
                  <ScanFace className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-serif text-lg font-bold text-navy-900">
                    Selfie Requirements
                  </h2>
                  <p className="text-xs text-slate-500">Strictly 1 clear face required</p>
                </div>
              </div>

              <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600">
                <li className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-crimson-600 shrink-0" />
                  Ensure only your face is visible in the frame (group selfies are rejected).
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-crimson-600 shrink-0" />
                  Use bright, even lighting and avoid motion blur.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-crimson-600 shrink-0" />
                  Your 128-d descriptor is compared strictly against photos from{' '}
                  <strong>{event?.title || 'your selected event'}</strong>.
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border border-ivory-300 bg-navy-900 p-6 text-white shadow-card">
              <div className="flex items-center gap-2 text-amberwarm-400">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="font-serif text-lg font-bold text-white">
                  Privacy Commitment
                </h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                Your selfie is processed exclusively to match photographs from{' '}
                <strong className="text-white">{event?.title || 'this event'}</strong> and is
                never shared publicly or sold to third parties.
              </p>
              <Link
                to="/privacy"
                className="mt-4 inline-block text-xs font-semibold text-amberwarm-400 hover:underline"
              >
                Read our Biometric Privacy Policy →
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
