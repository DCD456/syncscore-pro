import { useRef, useCallback, useEffect } from 'react';

const DRIFT_THRESHOLD_S = 0.04;    // 40ms
const SEVERE_DRIFT_S = 0.15;       // 150ms
const SYNC_CHECK_INTERVAL_MS = 250;

export interface AudioSyncControls {
  play: () => void;
  pause: () => void;
  stop: () => void;
  seek: (timeSec: number) => void;
  isPlaying: () => boolean;
}

export function useAudioSync(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  audioUrl: string | null,
): AudioSyncControls {
  const ctxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);
  const playingRef = useRef(false);
  const syncTimerRef = useRef<ReturnType<typeof setInterval>>();
  const gainRef = useRef<GainNode | null>(null);

  // Load audio buffer when URL changes
  useEffect(() => {
    if (!audioUrl) return;

    let cancelled = false;

    const load = async () => {
      try {
        const ctx = new AudioContext();
        ctxRef.current = ctx;

        const resp = await fetch(audioUrl);
        const arrayBuf = await resp.arrayBuffer();
        if (cancelled) return;

        const audioBuffer = await ctx.decodeAudioData(arrayBuf);
        if (cancelled) return;

        bufferRef.current = audioBuffer;

        const gain = ctx.createGain();
        gain.connect(ctx.destination);
        gainRef.current = gain;
      } catch (err) {
        console.error('[audio-sync] Failed to load audio:', err);
      }
    };

    load();

    return () => {
      cancelled = true;
      stopPlayback();
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
      bufferRef.current = null;
    };
  }, [audioUrl]);

  const stopPlayback = useCallback(() => {
    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch { /* ignore */ }
      sourceRef.current = null;
    }
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = undefined;
    }
    playingRef.current = false;
  }, []);

  const startAudioFromOffset = useCallback((offsetSec: number) => {
    const ctx = ctxRef.current;
    const buffer = bufferRef.current;
    const gain = gainRef.current;
    if (!ctx || !buffer || !gain) return;

    // Stop existing source
    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch { /* ignore */ }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.start(0, offsetSec);
    sourceRef.current = source;
    startTimeRef.current = ctx.currentTime;
    offsetRef.current = offsetSec;
  }, []);

  const startDriftCorrection = useCallback(() => {
    if (syncTimerRef.current) clearInterval(syncTimerRef.current);

    syncTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      const ctx = ctxRef.current;
      if (!video || !ctx || !playingRef.current) return;

      const audioElapsed = ctx.currentTime - startTimeRef.current;
      const audioPosition = offsetRef.current + audioElapsed;
      const videoPosition = video.currentTime;
      const drift = videoPosition - audioPosition;

      if (Math.abs(drift) > SEVERE_DRIFT_S) {
        // Severe drift: restart audio at video's position
        console.warn(`[audio-sync] Severe drift ${(drift * 1000).toFixed(0)}ms, resyncing audio`);
        startAudioFromOffset(videoPosition);
      } else if (Math.abs(drift) > DRIFT_THRESHOLD_S) {
        // Moderate drift: nudge video
        video.currentTime = audioPosition;
      }
    }, SYNC_CHECK_INTERVAL_MS);
  }, [videoRef, startAudioFromOffset]);

  const play = useCallback(() => {
    const video = videoRef.current;
    if (!video || !bufferRef.current) return;

    if (ctxRef.current?.state === 'suspended') {
      ctxRef.current.resume();
    }

    const startOffset = video.currentTime;
    startAudioFromOffset(startOffset);
    video.play();
    playingRef.current = true;
    startDriftCorrection();
  }, [videoRef, startAudioFromOffset, startDriftCorrection]);

  const pause = useCallback(() => {
    const video = videoRef.current;
    if (video) video.pause();
    stopPlayback();
  }, [videoRef, stopPlayback]);

  const stop = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    stopPlayback();
  }, [videoRef, stopPlayback]);

  const seek = useCallback((timeSec: number) => {
    const video = videoRef.current;
    if (video) video.currentTime = timeSec;

    if (playingRef.current) {
      startAudioFromOffset(timeSec);
    }
  }, [videoRef, startAudioFromOffset]);

  const isPlaying = useCallback(() => playingRef.current, []);

  return { play, pause, stop, seek, isPlaying };
}
