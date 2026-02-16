import type {
  Scene, MotionSample, MotionPeak, CameraSegment, RhythmAnalysis, KeyMoment,
} from '@syncscore/shared';
import { RawSceneCut } from './ffmpeg.js';

// ── Scene merging: deduplicate near-duplicate cuts ──

export function mergeSceneCuts(
  rawCuts: RawSceneCut[],
  durationMs: number,
  minGapMs: number = 500,
): Scene[] {
  if (rawCuts.length === 0) {
    return [{ id: 's0', startMs: 0, endMs: durationMs, confidence: 1.0 }];
  }

  // Sort by time
  const sorted = [...rawCuts].sort((a, b) => a.tMs - b.tMs);

  // Merge cuts that are too close
  const merged: RawSceneCut[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    if (sorted[i].tMs - prev.tMs < minGapMs) {
      // Keep the one with higher score
      if (sorted[i].score > prev.score) {
        merged[merged.length - 1] = sorted[i];
      }
    } else {
      merged.push(sorted[i]);
    }
  }

  // Build scene segments
  const scenes: Scene[] = [];
  let prevMs = 0;
  for (let i = 0; i < merged.length; i++) {
    scenes.push({
      id: `s${i}`,
      startMs: prevMs,
      endMs: merged[i].tMs,
      confidence: Math.min(1, merged[i].score),
    });
    prevMs = merged[i].tMs;
  }
  // Final scene
  scenes.push({
    id: `s${merged.length}`,
    startMs: prevMs,
    endMs: durationMs,
    confidence: 0.8,
  });

  return scenes;
}

// ── Motion peak detection ──

export function detectMotionPeaks(
  motion: MotionSample[],
  threshold: number = 0.6,
  minSpacingMs: number = 300,
): MotionPeak[] {
  if (motion.length < 3) return [];

  const peaks: MotionPeak[] = [];
  for (let i = 1; i < motion.length - 1; i++) {
    const prev = motion[i - 1].intensity;
    const curr = motion[i].intensity;
    const next = motion[i + 1].intensity;

    if (curr > prev && curr > next && curr >= threshold) {
      // Check if it's a sudden impact or a gradual ramp
      const rampUp = curr - prev;
      const type: 'impact' | 'ramp' = rampUp > 0.3 ? 'impact' : 'ramp';

      // Check minimum spacing
      if (peaks.length > 0) {
        const lastPeak = peaks[peaks.length - 1];
        if (motion[i].tMs - lastPeak.tMs < minSpacingMs) {
          // Keep the stronger peak
          if (curr > lastPeak.intensity) {
            peaks[peaks.length - 1] = { tMs: motion[i].tMs, intensity: curr, type };
          }
          continue;
        }
      }

      peaks.push({ tMs: motion[i].tMs, intensity: curr, type });
    }
  }

  return peaks;
}

// ── Camera motion classification (heuristic from motion data) ──

export function classifyCameraMotion(
  motion: MotionSample[],
  windowMs: number = 1000,
): CameraSegment[] {
  if (motion.length < 2) {
    return [{ tMs: 0, mode: 'static', confidence: 0.5 }];
  }

  const segments: CameraSegment[] = [];
  let windowStart = 0;

  for (let i = 0; i < motion.length; i++) {
    if (motion[i].tMs - motion[windowStart].tMs >= windowMs || i === motion.length - 1) {
      const window = motion.slice(windowStart, i + 1);
      const avgIntensity = window.reduce((sum, s) => sum + s.intensity, 0) / window.length;
      const variance = window.reduce((sum, s) => sum + (s.intensity - avgIntensity) ** 2, 0) / window.length;

      let mode: 'static' | 'handheld' | 'pan' | 'zoom';
      let confidence: number;

      if (avgIntensity < 0.1) {
        mode = 'static';
        confidence = 0.8;
      } else if (variance < 0.02 && avgIntensity > 0.1 && avgIntensity < 0.4) {
        mode = 'pan';
        confidence = 0.6;
      } else if (variance > 0.05) {
        mode = 'handheld';
        confidence = 0.7;
      } else {
        mode = avgIntensity > 0.5 ? 'zoom' : 'pan';
        confidence = 0.5;
      }

      segments.push({ tMs: motion[windowStart].tMs, mode, confidence });
      windowStart = i;
    }
  }

  return segments;
}

// ── Rhythm / BPM estimation ──

export function estimateRhythm(
  motion: MotionSample[],
  peaks: MotionPeak[],
  scenes: Scene[],
  durationMs: number,
): RhythmAnalysis {
  // Estimate cut rate (cuts per second)
  const cutRate = scenes.length / (durationMs / 1000);

  // Peak frequency
  const peakRate = peaks.length > 1
    ? peaks.length / (durationMs / 1000)
    : cutRate;

  // Map to BPM range: fast cuts/peaks → higher BPM
  const baseBpm = Math.round(60 + cutRate * 30 + peakRate * 20);
  const minBpm = Math.max(60, Math.round(baseBpm * 0.85));
  const maxBpm = Math.min(200, Math.round(baseBpm * 1.15));
  const bestBpm = snapToMusicalBpm(baseBpm);

  // Find downbeat candidates from strong peaks and scene starts
  const downbeatCandidates: number[] = [];
  for (const scene of scenes) {
    downbeatCandidates.push(scene.startMs);
  }
  for (const peak of peaks) {
    if (peak.type === 'impact' && peak.intensity > 0.7) {
      downbeatCandidates.push(peak.tMs);
    }
  }

  // Confidence based on consistency of peak spacing
  let confidence = 0.5;
  if (peaks.length > 3) {
    const intervals = [];
    for (let i = 1; i < peaks.length; i++) {
      intervals.push(peaks[i].tMs - peaks[i - 1].tMs);
    }
    const avgInterval = intervals.reduce((s, v) => s + v, 0) / intervals.length;
    const intervalVariance = intervals.reduce((s, v) => s + (v - avgInterval) ** 2, 0) / intervals.length;
    const cv = Math.sqrt(intervalVariance) / avgInterval;
    confidence = Math.max(0.2, Math.min(0.95, 1 - cv));
  }

  return {
    suggestedBpm: [minBpm, maxBpm],
    bestBpm,
    beatGridConfidence: confidence,
    downbeatCandidates: [...new Set(downbeatCandidates)].sort((a, b) => a - b),
  };
}

function snapToMusicalBpm(raw: number): number {
  // Snap to common musical tempos
  const common = [72, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 128, 130, 135, 140, 145, 150, 160, 170, 180];
  let closest = common[0];
  let dist = Math.abs(raw - closest);
  for (const bpm of common) {
    const d = Math.abs(raw - bpm);
    if (d < dist) {
      dist = d;
      closest = bpm;
    }
  }
  return closest;
}

// ── Key moment aggregation ──

export function aggregateKeyMoments(
  scenes: Scene[],
  peaks: MotionPeak[],
  durationMs: number,
): KeyMoment[] {
  const moments: KeyMoment[] = [];

  // Scene boundaries
  for (const scene of scenes) {
    if (scene.startMs > 0) {
      moments.push({
        tMs: scene.startMs,
        reason: 'scene_cut',
        weight: scene.confidence,
      });
    }
  }

  // Strong motion peaks
  for (const peak of peaks) {
    if (peak.intensity >= 0.7) {
      moments.push({
        tMs: peak.tMs,
        reason: peak.type === 'impact' ? 'motion_impact' : 'motion_ramp',
        weight: peak.intensity,
      });
    }
  }

  // Structural moments: 1/4, 1/2, 3/4 marks
  for (const frac of [0.25, 0.5, 0.75]) {
    moments.push({
      tMs: Math.round(durationMs * frac),
      reason: 'structural_marker',
      weight: 0.5,
    });
  }

  return moments.sort((a, b) => a.tMs - b.tMs);
}
