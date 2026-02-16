import { useJobPoller } from '../hooks/useJobStatus';
import clsx from 'clsx';

interface ProcessingPageProps {
  analyzeJobId: string | null;
  generateJobId: string | null;
  onComplete: () => void;
  onError: (msg: string) => void;
}

const ANALYZE_STAGES = [
  { key: 'queued', label: 'Queued' },
  { key: 'extracting_frames', label: 'Extracting Frames' },
  { key: 'detecting_scenes', label: 'Detecting Scenes' },
  { key: 'analyzing_motion', label: 'Analyzing Motion' },
  { key: 'estimating_rhythm', label: 'Estimating Rhythm' },
  { key: 'narrating', label: 'Narrative Analysis' },
];

const GENERATE_STAGES = [
  { key: 'generating_cuemap', label: 'Building Cue-Map' },
  { key: 'generating_music', label: 'Generating Music' },
  { key: 'rendering_audio', label: 'Rendering Audio' },
];

export function ProcessingPage({ analyzeJobId, generateJobId, onComplete, onError }: ProcessingPageProps) {
  const analyze = useJobPoller(analyzeJobId);
  const generate = useJobPoller(generateJobId);

  const activeJob = generateJobId ? generate : analyze;
  const stages = generateJobId ? [...ANALYZE_STAGES, ...GENERATE_STAGES] : ANALYZE_STAGES;

  // Check for completion
  if (activeJob.status?.stage === 'complete' && generateJobId) {
    setTimeout(onComplete, 500);
  }

  // Check for errors
  if (activeJob.status?.stage === 'failed') {
    setTimeout(() => onError(activeJob.status?.error || 'Processing failed'), 100);
  }

  const currentStageIdx = stages.findIndex(s => s.key === activeJob.status?.stage);
  const progress = activeJob.status?.progress || 0;

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-white">Processing Your Video</h2>
        <p className="mt-2 text-gray-400">
          {activeJob.status?.message || 'Starting...'}
        </p>
      </div>

      {/* Progress bar */}
      <div className="card">
        <div className="relative h-2 overflow-hidden rounded-full bg-gray-800">
          <div
            className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400 transition-all duration-500"
            style={{ width: `${Math.max(2, progress * 100)}%` }}
          />
        </div>
        <p className="mt-2 text-right text-sm text-gray-500">
          {(progress * 100).toFixed(0)}%
        </p>
      </div>

      {/* Stage stepper */}
      <div className="card space-y-0">
        {stages.map((stage, i) => {
          const isComplete = i < currentStageIdx;
          const isCurrent = i === currentStageIdx;
          const isPending = i > currentStageIdx;

          return (
            <div key={stage.key} className="flex items-center gap-3 py-2.5">
              {/* Status indicator */}
              <div className={clsx(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                isComplete && 'bg-green-500/20 text-green-400',
                isCurrent && 'bg-brand-500/20 text-brand-400',
                isPending && 'bg-gray-800 text-gray-600',
              )}>
                {isComplete ? (
                  <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                ) : isCurrent ? (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <span>{i + 1}</span>
                )}
              </div>

              {/* Label */}
              <span className={clsx(
                'text-sm',
                isComplete && 'text-gray-400',
                isCurrent && 'font-medium text-white',
                isPending && 'text-gray-600',
              )}>
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Error display */}
      {activeJob.error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {activeJob.error}
        </div>
      )}
    </div>
  );
}
