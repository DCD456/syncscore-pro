import { useState, useRef, useEffect, useCallback } from 'react';
import type { Analysis, VariantMeta, CueMap } from '@syncscore/shared';
import { VideoPlayer } from '../components/VideoPlayer';
import { VariantCard } from '../components/VariantCard';
import { Timeline } from '../components/Timeline';
import { useAudioSync } from '../hooks/useAudioSync';
import { getVideoUrl, getAudioUrl, getCueMapUrl, getAssetInfo } from '../api/client';

interface ResultsPageProps {
  assetId: string;
  onReset: () => void;
}

export function ResultsPage({ assetId, onReset }: ResultsPageProps) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [variants, setVariants] = useState<VariantMeta[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [cueMap, setCueMap] = useState<CueMap | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [loading, setLoading] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);

  // Determine audio URL for active preview
  const audioUrl = activePreviewId ? getAudioUrl(assetId, activePreviewId) : null;
  const sync = useAudioSync(videoRef, audioUrl);

  // Load asset data
  useEffect(() => {
    const load = async () => {
      try {
        const data = await getAssetInfo(assetId);
        setAnalysis(data.analysis);
        setVariants(data.variants || []);
        if (data.variants?.length > 0) {
          setSelectedVariantId(data.variants[0].variantId);
        }
      } catch (err) {
        console.error('Failed to load asset:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [assetId]);

  // Load cue-map for active variant
  useEffect(() => {
    if (!activePreviewId) return;
    fetch(getCueMapUrl(assetId, activePreviewId))
      .then(r => r.json())
      .then(setCueMap)
      .catch(() => setCueMap(null));
  }, [assetId, activePreviewId]);

  // Update current time from video
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => setCurrentTimeMs(video.currentTime * 1000);
    video.addEventListener('timeupdate', onTime);
    return () => video.removeEventListener('timeupdate', onTime);
  }, []);

  const handlePreview = useCallback((variantId: string) => {
    if (activePreviewId === variantId) {
      // Toggle off
      sync.stop();
      setActivePreviewId(null);
    } else {
      // Stop current, switch
      sync.stop();
      setActivePreviewId(variantId);
      // Audio sync hook will reload for the new URL, then we play
      setTimeout(() => sync.play(), 300);
    }
  }, [activePreviewId, sync]);

  const handleSeek = useCallback((tMs: number) => {
    sync.seek(tMs / 1000);
  }, [sync]);

  const handleDownload = (variantId: string, format: 'wav' | 'mp3' | 'cuemap' | 'analysis') => {
    let url: string;
    let filename: string;

    if (format === 'cuemap') {
      url = getCueMapUrl(assetId, variantId);
      filename = `syncscore_${variantId}_cuemap.json`;
    } else if (format === 'analysis') {
      url = `/api/asset/${assetId}`;
      filename = `syncscore_analysis.json`;
    } else {
      url = getAudioUrl(assetId, variantId, format);
      filename = `syncscore_${variantId}.${format}`;
    }

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <svg className="h-8 w-8 animate-spin text-brand-400" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    );
  }

  const durationMs = analysis?.durationMs || 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Your Score Options</h2>
          <p className="text-sm text-gray-400">Preview, compare, and download</p>
        </div>
        <button onClick={onReset} className="btn-secondary text-sm">
          New Project
        </button>
      </div>

      {/* Video + Timeline */}
      <div className="card space-y-4">
        <div className="overflow-hidden rounded-lg bg-black">
          <VideoPlayer
            ref={videoRef}
            src={getVideoUrl(assetId)}
            className="mx-auto max-h-[400px] w-full object-contain"
          />
        </div>

        {/* Playback controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => activePreviewId ? sync.play() : null}
            disabled={!activePreviewId}
            className="btn-primary px-3 py-1.5"
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
            </svg>
          </button>
          <button
            onClick={() => sync.pause()}
            disabled={!activePreviewId}
            className="btn-secondary px-3 py-1.5"
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
            </svg>
          </button>
          <button
            onClick={() => sync.stop()}
            disabled={!activePreviewId}
            className="btn-secondary px-3 py-1.5"
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M4.75 3A.75.75 0 004 3.75v12.5c0 .414.336.75.75.75h10.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75H4.75z" />
            </svg>
          </button>
          <span className="ml-2 font-mono text-sm text-gray-400">
            {formatTime(currentTimeMs)} / {formatTime(durationMs)}
          </span>
          {!activePreviewId && (
            <span className="ml-auto text-xs text-gray-500">Select a variant to preview</span>
          )}
        </div>

        {/* Timeline */}
        {analysis && (
          <Timeline
            analysis={analysis}
            cueMap={cueMap}
            currentTimeMs={currentTimeMs}
            durationMs={durationMs}
            onSeek={handleSeek}
          />
        )}
      </div>

      {/* Variant cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {variants.map((v, i) => (
          <VariantCard
            key={v.variantId}
            variant={v}
            index={i}
            isActive={activePreviewId === v.variantId}
            isSelected={selectedVariantId === v.variantId}
            onPreview={() => handlePreview(v.variantId)}
            onSelect={() => setSelectedVariantId(v.variantId)}
          />
        ))}
      </div>

      {/* Download section */}
      {selectedVariantId && (
        <div className="card">
          <h3 className="mb-4 text-lg font-semibold text-white">Download</h3>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => handleDownload(selectedVariantId, 'wav')}
              className="btn-primary"
            >
              Download WAV
            </button>
            <button
              onClick={() => handleDownload(selectedVariantId, 'mp3')}
              className="btn-primary"
            >
              Download MP3
            </button>
            <button
              onClick={() => handleDownload(selectedVariantId, 'cuemap')}
              className="btn-secondary"
            >
              Cue-Map JSON
            </button>
            <button
              onClick={() => handleDownload(selectedVariantId, 'analysis')}
              className="btn-secondary"
            >
              Analysis JSON
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const frac = Math.floor((ms % 1000) / 100);
  return `${min}:${sec.toString().padStart(2, '0')}.${frac}`;
}
