import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ScanFace,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { MatchPipelineStage, devMatchError } from '../../services/matchingService';

interface PipelineStepDef {
  id: MatchPipelineStage;
  label: string;
  percent: number;
}

const PIPELINE_STEPS: PipelineStepDef[] = [
  { id: 'descriptor_ready', label: 'Reading 128-D selfie descriptor', percent: 20 },
  { id: 'loading_index', label: 'Loading event face index', percent: 45 },
  { id: 'calculating_distances', label: 'Calculating Euclidean distances', percent: 70 },
  { id: 'preparing_photos', label: 'Preparing matched photos', percent: 90 },
  { id: 'completed', label: 'Results ready', percent: 100 },
];

export const SearchingPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { publicEvents, registrationDraft, runAttendeeFaceSearch } = useApp();

  const [completedStepIdx, setCompletedStepIdx] = useState<number>(-1);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [failedStepIdx, setFailedStepIdx] = useState<number | null>(null);
  const [progress, setProgress] = useState<number>(5);
  const [searching, setSearching] = useState<boolean>(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  const searchRunIdRef = useRef<number>(0);

  const event = publicEvents.find((e) => e.id === eventId) || publicEvents[0];
  const targetEventId = eventId || event?.id || '';

  const handleStageUpdate = useCallback((stage: MatchPipelineStage) => {
    const idx = PIPELINE_STEPS.findIndex((s) => s.id === stage);
    if (idx < 0) return;

    if (stage === 'completed') {
      setCompletedStepIdx(PIPELINE_STEPS.length - 1);
      setActiveStepIdx(PIPELINE_STEPS.length - 1);
      setProgress(100);
      return;
    }

    setCompletedStepIdx(idx - 1);
    setActiveStepIdx(idx);
    setProgress(PIPELINE_STEPS[idx].percent);
  }, []);

  useEffect(() => {
    const runId = ++searchRunIdRef.current;
    let navTimer: ReturnType<typeof setTimeout> | undefined;

    setSearching(true);
    setSearchError(null);
    setFailedStepIdx(null);
    setCompletedStepIdx(-1);
    setActiveStepIdx(0);
    setProgress(10);

    const executeSearch = async () => {
      let currentStageIdx = 0;
      try {
        await runAttendeeFaceSearch({
          eventId: targetEventId,
          onStage: (stage) => {
            if (searchRunIdRef.current !== runId) return;
            const idx = PIPELINE_STEPS.findIndex((s) => s.id === stage);
            if (idx >= 0) currentStageIdx = idx;
            handleStageUpdate(stage);
          },
        });

        if (searchRunIdRef.current !== runId) return;
        setCompletedStepIdx(PIPELINE_STEPS.length - 1);
        setProgress(100);
        setSearching(false);

        navTimer = setTimeout(() => {
          navigate(`/events/${targetEventId}/my-photos`, { replace: true });
        }, 350);
      } catch (err) {
        if (searchRunIdRef.current !== runId) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to complete face matching search.';
        devMatchError('SearchingPage_executeSearch', targetEventId, err);
        setFailedStepIdx(currentStageIdx);
        setSearchError(msg);
        setSearching(false);
      }
    };

    executeSearch();

    return () => {
      if (navTimer) clearTimeout(navTimer);
    };
  }, [targetEventId, retryNonce, navigate, runAttendeeFaceSearch, handleStageUpdate]);

  const activeLabel =
    searchError && failedStepIdx !== null
      ? `Failed at: ${PIPELINE_STEPS[failedStepIdx]?.label || 'Matching'}`
      : PIPELINE_STEPS[activeStepIdx]?.label || 'Preparing matched photos';

  return (
    <div className="py-16 sm:py-24">
      <div className="mx-auto max-w-xl px-4 sm:px-6 text-center">
        <div className="rounded-3xl border border-ivory-300 bg-white p-8 sm:p-12 shadow-card">
          {searchError ? (
            <div className="py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-crimson-600">
                <AlertCircle className="h-8 w-8" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-bold text-navy-900">
                Face Matching Interrupted
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {searchError}
              </p>

              {/* Show step breakdown with failed step marked */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2 text-left text-xs">
                {PIPELINE_STEPS.map((step, idx) => {
                  const isDone = idx <= completedStepIdx;
                  const isFailed = idx === failedStepIdx;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-2 rounded-xl px-3 py-2 border ${
                        isFailed
                          ? 'border-crimson-600/40 bg-rose-50 text-crimson-700 font-semibold'
                          : isDone
                            ? 'border-emerald-200 bg-emerald-50/60 text-navy-900 font-medium'
                            : 'border-ivory-200 bg-ivory-50 text-slate-400'
                      }`}
                    >
                      {isFailed ? (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-crimson-600" />
                      ) : (
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isDone ? 'text-emerald-600' : 'text-slate-300'
                          }`}
                        />
                      )}
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-6 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-amberwarm-400" />
                  Retry Matching
                </button>
                <Link
                  to={`/events/${targetEventId}/scan`}
                  className="inline-flex items-center gap-2 rounded-full bg-crimson-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-crimson-700"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to Selfie Scan
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="relative mx-auto flex h-36 w-36 items-center justify-center">
                <motion.div
                  animate={searching ? { rotate: 360 } : { rotate: 0 }}
                  transition={{ repeat: searching ? Infinity : 0, duration: 4, ease: 'linear' }}
                  className="absolute inset-0 rounded-full border-2 border-dashed border-crimson-600/60"
                />
                <motion.div
                  animate={searching ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                  transition={{ repeat: searching ? Infinity : 0, duration: 1.8, ease: 'easeInOut' }}
                  className="absolute inset-3 rounded-full border-2 border-amberwarm-400/70"
                />
                <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-navy-900 text-white shadow-lg">
                  {registrationDraft?.selfieUrl ? (
                    <img
                      src={registrationDraft.selfieUrl}
                      alt="Scanning selfie"
                      className="h-full w-full object-cover opacity-80"
                    />
                  ) : (
                    <ScanFace className="h-10 w-10 text-amberwarm-400" />
                  )}
                  {searching && (
                    <motion.div
                      animate={{ y: [-38, 38, -38] }}
                      transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
                      className="absolute inset-x-0 h-0.5 bg-amberwarm-400 shadow-[0_0_10px_#F5B82E]"
                    />
                  )}
                </div>
              </div>

              <span className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-ivory-100 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-crimson-600">
                <Sparkles className="h-3.5 w-3.5" />
                Euclidean Face Matching
              </span>

              <h1 className="mt-3 font-serif text-3xl font-bold text-navy-900">
                {progress >= 100 ? 'Moments Found!' : 'Finding Your Moments...'}
              </h1>

              <p className="mt-2 text-sm text-slate-600">
                Comparing your facial descriptor against indexed photos from{' '}
                <strong className="text-navy-900">{event?.title || 'this event'}</strong>
              </p>

              <div className="mt-7">
                <div className="flex items-center justify-between text-xs font-semibold text-navy-900 mb-2">
                  <span>{activeLabel}...</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-ivory-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-navy-900 via-crimson-600 to-amberwarm-500 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2 text-left text-xs text-slate-600">
                {PIPELINE_STEPS.map((step, idx) => {
                  const isCompleted = idx <= completedStepIdx;
                  const isActive = idx === activeStepIdx && !isCompleted;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-2 rounded-xl px-3 py-2 border ${
                        isCompleted
                          ? 'border-emerald-200 bg-emerald-50/70 text-navy-900 font-semibold'
                          : isActive
                            ? 'border-amberwarm-400/60 bg-amberwarm-400/10 text-navy-900 font-medium'
                            : 'border-ivory-200 bg-ivory-50 text-slate-400'
                      }`}
                    >
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isCompleted
                            ? 'text-emerald-600'
                            : isActive
                              ? 'text-amberwarm-600 animate-pulse'
                              : 'text-slate-300'
                        }`}
                      />
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
