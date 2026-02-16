import { useState, useCallback } from 'react';
import { UploadPage, type UploadOptions } from './pages/UploadPage';
import { ProcessingPage } from './pages/ProcessingPage';
import { ResultsPage } from './pages/ResultsPage';
import { startAnalysis, startGeneration } from './api/client';

type AppState =
  | { step: 'upload' }
  | { step: 'processing'; assetId: string; analyzeJobId: string | null; generateJobId: string | null }
  | { step: 'results'; assetId: string }
  | { step: 'error'; message: string };

export default function App() {
  const [state, setState] = useState<AppState>({ step: 'upload' });

  const handleUploadComplete = useCallback(async (assetId: string, moodNote: string, options: UploadOptions) => {
    try {
      // Start analysis
      const analyzeResult = await startAnalysis(assetId, {
        moodNote: moodNote || undefined,
        ...options,
      });

      setState({
        step: 'processing',
        assetId,
        analyzeJobId: analyzeResult.jobId,
        generateJobId: null,
      });

      // Poll analysis, then trigger generation
      const pollAnalysis = async () => {
        const { getJobStatus } = await import('./api/client');

        const check = async (): Promise<void> => {
          const status = await getJobStatus(analyzeResult.jobId);

          if (status.stage === 'failed') {
            setState({ step: 'error', message: status.error || 'Analysis failed' });
            return;
          }

          if (status.stage === 'complete') {
            // Start generation
            const genResult = await startGeneration(assetId, { moodNote: moodNote || undefined });
            setState(prev => {
              if (prev.step !== 'processing') return prev;
              return { ...prev, generateJobId: genResult.jobId };
            });
            return;
          }

          // Keep polling
          setTimeout(check, 1000);
        };

        check();
      };

      pollAnalysis();
    } catch (err: any) {
      setState({ step: 'error', message: err.message || 'Failed to start processing' });
    }
  }, []);

  const handleProcessingComplete = useCallback(() => {
    if (state.step === 'processing') {
      setState({ step: 'results', assetId: state.assetId });
    }
  }, [state]);

  const handleError = useCallback((message: string) => {
    setState({ step: 'error', message });
  }, []);

  const handleReset = useCallback(() => {
    setState({ step: 'upload' });
  }, []);

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      {state.step === 'upload' && (
        <UploadPage onUploadComplete={handleUploadComplete} />
      )}

      {state.step === 'processing' && (
        <ProcessingPage
          analyzeJobId={state.analyzeJobId}
          generateJobId={state.generateJobId}
          onComplete={handleProcessingComplete}
          onError={handleError}
        />
      )}

      {state.step === 'results' && (
        <ResultsPage assetId={state.assetId} onReset={handleReset} />
      )}

      {state.step === 'error' && (
        <div className="mx-auto max-w-md space-y-6 text-center">
          <div className="card">
            <svg className="mx-auto h-12 w-12 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <h3 className="mt-4 text-lg font-semibold text-white">Something went wrong</h3>
            <p className="mt-2 text-sm text-gray-400">{state.message}</p>
            <button onClick={handleReset} className="btn-primary mt-6">
              Try Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
