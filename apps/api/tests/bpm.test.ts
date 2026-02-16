import { describe, it, expect } from 'vitest';
import { estimateRhythm } from '../src/services/analyzer.js';
import type { MotionSample, MotionPeak, Scene } from '@syncscore/shared';

describe('estimateRhythm / BPM selection', () => {
  it('should return a BPM within reasonable range', () => {
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.3 },
      { tMs: 500, intensity: 0.5 },
      { tMs: 1000, intensity: 0.7 },
    ];
    const peaks: MotionPeak[] = [
      { tMs: 500, intensity: 0.7, type: 'impact' },
    ];
    const scenes: Scene[] = [
      { id: 's0', startMs: 0, endMs: 5000, confidence: 0.8 },
      { id: 's1', startMs: 5000, endMs: 10000, confidence: 0.7 },
    ];

    const result = estimateRhythm(motion, peaks, scenes, 10000);

    expect(result.bestBpm).toBeGreaterThanOrEqual(60);
    expect(result.bestBpm).toBeLessThanOrEqual(200);
    expect(result.suggestedBpm[0]).toBeLessThanOrEqual(result.suggestedBpm[1]);
    expect(result.beatGridConfidence).toBeGreaterThanOrEqual(0);
    expect(result.beatGridConfidence).toBeLessThanOrEqual(1);
  });

  it('should snap BPM to common musical tempos', () => {
    const motion: MotionSample[] = Array.from({ length: 20 }, (_, i) => ({
      tMs: i * 500,
      intensity: Math.sin(i * 0.5) * 0.3 + 0.5,
    }));
    const peaks: MotionPeak[] = [];
    const scenes: Scene[] = [
      { id: 's0', startMs: 0, endMs: 10000, confidence: 1.0 },
    ];

    const result = estimateRhythm(motion, peaks, scenes, 10000);

    // Should be one of the common BPM values
    const commonBpms = [72, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 128, 130, 135, 140, 145, 150, 160, 170, 180];
    expect(commonBpms).toContain(result.bestBpm);
  });

  it('should produce higher BPM for faster cut rate', () => {
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.5 },
      { tMs: 5000, intensity: 0.5 },
    ];
    const peaks: MotionPeak[] = [];

    // Slow: 2 scenes in 10s
    const slowScenes: Scene[] = [
      { id: 's0', startMs: 0, endMs: 5000, confidence: 0.8 },
      { id: 's1', startMs: 5000, endMs: 10000, confidence: 0.8 },
    ];

    // Fast: 6 scenes in 10s
    const fastScenes: Scene[] = Array.from({ length: 6 }, (_, i) => ({
      id: `s${i}`,
      startMs: i * 1667,
      endMs: (i + 1) * 1667,
      confidence: 0.8,
    }));

    const slow = estimateRhythm(motion, peaks, slowScenes, 10000);
    const fast = estimateRhythm(motion, peaks, fastScenes, 10000);

    expect(fast.bestBpm).toBeGreaterThanOrEqual(slow.bestBpm);
  });

  it('should include scene starts in downbeat candidates', () => {
    const motion: MotionSample[] = [];
    const peaks: MotionPeak[] = [];
    const scenes: Scene[] = [
      { id: 's0', startMs: 0, endMs: 5000, confidence: 0.8 },
      { id: 's1', startMs: 5000, endMs: 10000, confidence: 0.8 },
    ];

    const result = estimateRhythm(motion, peaks, scenes, 10000);

    expect(result.downbeatCandidates).toContain(0);
    expect(result.downbeatCandidates).toContain(5000);
  });
});
