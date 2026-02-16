import { useRef, useEffect } from 'react';
import type { Analysis, CueMap } from '@syncscore/shared';

interface TimelineProps {
  analysis: Analysis;
  cueMap?: CueMap | null;
  currentTimeMs: number;
  durationMs: number;
  onSeek?: (tMs: number) => void;
}

export function Timeline({ analysis, cueMap, currentTimeMs, durationMs, onSeek }: TimelineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    // Clear
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);

    const timeToX = (tMs: number) => (tMs / durationMs) * w;

    // Motion intensity graph
    if (analysis.motion.length > 0) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.5)';
      ctx.lineWidth = 1;

      const motionH = h * 0.3;
      const motionY = h * 0.05;

      ctx.moveTo(timeToX(analysis.motion[0].tMs), motionY + motionH * (1 - analysis.motion[0].intensity));
      for (const sample of analysis.motion) {
        ctx.lineTo(timeToX(sample.tMs), motionY + motionH * (1 - sample.intensity));
      }
      ctx.stroke();

      // Fill under curve
      ctx.lineTo(timeToX(analysis.motion[analysis.motion.length - 1].tMs), motionY + motionH);
      ctx.lineTo(timeToX(analysis.motion[0].tMs), motionY + motionH);
      ctx.closePath();
      ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
      ctx.fill();
    }

    // Scene cut markers
    for (const scene of analysis.scenes) {
      if (scene.startMs > 0) {
        const x = timeToX(scene.startMs);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Cue-map hits
    if (cueMap) {
      for (const hit of cueMap.hits) {
        const x = timeToX(hit.tMs);
        const hitH = h * 0.15 * hit.strength;
        const color = hit.type === 'stinger' ? '#f43f5e'
          : hit.type === 'impact' ? '#f59e0b'
          : '#8b5cf6';

        ctx.fillStyle = color;
        ctx.fillRect(x - 1, h - hitH - 2, 3, hitH);
      }

      // Section labels
      ctx.font = '10px Inter, sans-serif';
      ctx.textBaseline = 'bottom';
      for (const section of cueMap.sections) {
        const x = timeToX(section.startMs) + 4;
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText(section.name, x, h - 2);

        // Energy bar
        const sectionW = timeToX(section.endMs) - timeToX(section.startMs);
        ctx.fillStyle = `rgba(99, 102, 241, ${section.energy * 0.15})`;
        ctx.fillRect(timeToX(section.startMs), h * 0.4, sectionW, h * 0.2);
      }
    }

    // Playhead
    const playX = timeToX(currentTimeMs);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, h);
    ctx.stroke();

    // Playhead cap
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(playX, 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }, [analysis, cueMap, currentTimeMs, durationMs]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSeek) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const tMs = (x / rect.width) * durationMs;
    onSeek(Math.max(0, Math.min(durationMs, tMs)));
  };

  return (
    <canvas
      ref={canvasRef}
      className="h-24 w-full cursor-crosshair rounded-lg"
      onClick={handleClick}
    />
  );
}
