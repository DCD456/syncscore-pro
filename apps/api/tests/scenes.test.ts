import { describe, it, expect } from 'vitest';
import { mergeSceneCuts } from '../src/services/analyzer.js';
import type { RawSceneCut } from '../src/services/ffmpeg.js';

describe('mergeSceneCuts', () => {
  const durationMs = 30000;

  it('should return single scene for no cuts', () => {
    const scenes = mergeSceneCuts([], durationMs);
    expect(scenes).toHaveLength(1);
    expect(scenes[0].startMs).toBe(0);
    expect(scenes[0].endMs).toBe(durationMs);
  });

  it('should create segments from cut points', () => {
    const cuts: RawSceneCut[] = [
      { tMs: 5000, score: 0.8 },
      { tMs: 15000, score: 0.6 },
      { tMs: 25000, score: 0.7 },
    ];
    const scenes = mergeSceneCuts(cuts, durationMs);

    expect(scenes).toHaveLength(4); // 3 cuts = 4 segments
    expect(scenes[0].startMs).toBe(0);
    expect(scenes[0].endMs).toBe(5000);
    expect(scenes[3].endMs).toBe(durationMs);
  });

  it('should merge near-duplicate cuts within minGapMs', () => {
    const cuts: RawSceneCut[] = [
      { tMs: 5000, score: 0.8 },
      { tMs: 5300, score: 0.6 }, // within 500ms of first
      { tMs: 15000, score: 0.7 },
    ];
    const scenes = mergeSceneCuts(cuts, durationMs, 500);

    // 5000 and 5300 should merge (keep higher score)
    expect(scenes).toHaveLength(3);
    expect(scenes[0].endMs).toBe(5000); // kept the one with score 0.8
  });

  it('should keep the higher score when merging', () => {
    const cuts: RawSceneCut[] = [
      { tMs: 5000, score: 0.5 },
      { tMs: 5200, score: 0.9 }, // higher score, within merge window
    ];
    const scenes = mergeSceneCuts(cuts, durationMs, 500);

    expect(scenes).toHaveLength(2);
    // The merged cut should be at 5200 (higher score)
    expect(scenes[0].endMs).toBe(5200);
  });

  it('should handle unsorted input', () => {
    const cuts: RawSceneCut[] = [
      { tMs: 15000, score: 0.7 },
      { tMs: 5000, score: 0.8 },
    ];
    const scenes = mergeSceneCuts(cuts, durationMs);

    expect(scenes).toHaveLength(3);
    expect(scenes[0].startMs).toBe(0);
    expect(scenes[0].endMs).toBe(5000);
  });
});
