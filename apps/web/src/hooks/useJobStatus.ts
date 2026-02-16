import { useState, useEffect, useRef, useCallback } from 'react';
import type { JobStatus } from '@syncscore/shared';
import { getJobStatus } from '../api/client';

export function useJobPoller(jobId: string | null, intervalMs: number = 1000) {
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval>>();

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  useEffect(() => {
    if (!jobId) return;

    let active = true;

    const poll = async () => {
      try {
        const s = await getJobStatus(jobId);
        if (!active) return;
        setStatus(s);
        setError(null);

        if (s.stage === 'complete' || s.stage === 'failed') {
          stop();
        }
      } catch (err: any) {
        if (!active) return;
        setError(err.message);
      }
    };

    // Initial poll
    poll();
    timerRef.current = setInterval(poll, intervalMs);

    return () => {
      active = false;
      stop();
    };
  }, [jobId, intervalMs, stop]);

  return { status, error, stop };
}
