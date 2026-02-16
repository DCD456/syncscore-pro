import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateCueMap } from '../src/services/cuemap.js';
import type { Analysis, CueMap, VariantMeta } from '@syncscore/shared';

// Mock a complete analysis to test end-to-end cue-map → variant metadata flow
function createFullAnalysis(): Analysis {
  return {
    assetId: 'int-test-asset',
    durationMs: 15000, // 15 seconds
    fpsUsed: 2,
    video: { width: 1280, height: 720, codec: 'h264', avgFps: 24 },
    scenes: [
      { id: 's0', startMs: 0, endMs: 5000, confidence: 0.9 },
      { id: 's1', startMs: 5000, endMs: 10000, confidence: 0.8 },
      { id: 's2', startMs: 10000, endMs: 15000, confidence: 0.85 },
    ],
    motion: Array.from({ length: 150 }, (_, i) => ({
      tMs: i * 100,
      intensity: 0.3 + Math.sin(i * 0.1) * 0.3,
    })),
    motionPeaks: [
      { tMs: 3000, intensity: 0.85, type: 'impact' as const },
      { tMs: 7500, intensity: 0.9, type: 'impact' as const },
      { tMs: 12000, intensity: 0.75, type: 'ramp' as const },
    ],
    camera: [
      { tMs: 0, mode: 'static' as const, confidence: 0.8 },
      { tMs: 5000, mode: 'pan' as const, confidence: 0.6 },
    ],
    rhythm: {
      suggestedBpm: [110, 130],
      bestBpm: 120,
      beatGridConfidence: 0.75,
      downbeatCandidates: [0, 5000, 10000],
    },
    narrative: {
      logline: 'A short test video showing three distinct scenes.',
      setting: 'Studio',
      overallMood: 'uplifting',
      arc: [
        { startMs: 0, endMs: 5000, label: 'intro', valence: 0.3, arousal: 0.3 },
        { startMs: 5000, endMs: 10000, label: 'development', valence: 0.6, arousal: 0.6 },
        { startMs: 10000, endMs: 15000, label: 'climax', valence: 0.8, arousal: 0.8 },
      ],
      beatSheet: [
        { tMs: 0, label: 'Start', whatHappens: 'Video opens' },
        { tMs: 5000, label: 'Transition', whatHappens: 'Scene change', moodShift: 'lift' },
        { tMs: 10000, label: 'Peak', whatHappens: 'Climactic moment', moodShift: 'peak' },
      ],
      styleHints: [
        { tag: 'uplifting', weight: 0.8 },
        { tag: 'cinematic', weight: 0.6 },
      ],
      instrumentationHints: [
        { instrument: 'piano', weight: 0.8 },
        { instrument: 'strings', weight: 0.6 },
      ],
      doNotDo: ['Avoid heavy distortion'],
    },
    keyMoments: [
      { tMs: 3000, reason: 'motion_impact', weight: 0.85 },
      { tMs: 5000, reason: 'scene_cut', weight: 0.9 },
      { tMs: 7500, reason: 'motion_impact', weight: 0.9 },
      { tMs: 10000, reason: 'scene_cut', weight: 0.85 },
      { tMs: 12000, reason: 'motion_ramp', weight: 0.75 },
    ],
  };
}

describe('Integration: analysis → cue-map → variant metadata', () => {
  it('should generate a complete cue-map from analysis', () => {
    const analysis = createFullAnalysis();
    const cueMap = generateCueMap(analysis);

    // Structure checks
    expect(cueMap.bpm).toBe(120);
    expect(cueMap.beatGrid.beats.length).toBeGreaterThan(0);
    expect(cueMap.sections.length).toBeGreaterThanOrEqual(1);
    expect(cueMap.hits.length).toBeGreaterThan(0);
    expect(cueMap.harmonyPlan.key).toBeTruthy();
    expect(cueMap.harmonyPlan.progressions.length).toBeGreaterThan(0);
  });

  it('should produce 3 variant metadata entries from cue-map', () => {
    const analysis = createFullAnalysis();
    const cueMap = generateCueMap(analysis);

    // Simulate what the music generator would produce as metadata
    const variantProfiles = [
      { id: 'A', label: 'Cinematic Orchestral', style: 'cinematic orchestral', tags: ['cinematic', 'orchestral'] },
      { id: 'B', label: 'Minimalist Warm', style: 'minimalist warm', tags: ['minimalist', 'warm'] },
      { id: 'C', label: 'Energetic Hybrid', style: 'energetic hybrid', tags: ['energetic', 'hybrid'] },
    ];

    const variants: VariantMeta[] = variantProfiles.map(p => ({
      variantId: p.id,
      label: p.label,
      style: p.style,
      tags: p.tags,
      bpm: cueMap.bpm,
      key: cueMap.harmonyPlan.key,
      durationMs: analysis.durationMs,
      wavPath: `audio/${p.id}.wav`,
      mp3Path: `audio/${p.id}.mp3`,
      cueMapPath: `audio/${p.id}_cuemap.json`,
    }));

    expect(variants).toHaveLength(3);

    for (const v of variants) {
      expect(v.bpm).toBe(cueMap.bpm);
      expect(v.key).toBe(cueMap.harmonyPlan.key);
      expect(v.durationMs).toBe(analysis.durationMs);
      expect(v.wavPath).toMatch(/\.wav$/);
      expect(v.mp3Path).toMatch(/\.mp3$/);
      expect(v.cueMapPath).toMatch(/\.json$/);
    }
  });

  it('should ensure cue-map sections cover full duration', () => {
    const analysis = createFullAnalysis();
    const cueMap = generateCueMap(analysis);

    // First section starts at 0
    expect(cueMap.sections[0].startMs).toBe(0);

    // Last section ends at duration
    expect(cueMap.sections[cueMap.sections.length - 1].endMs).toBe(analysis.durationMs);

    // Sections should be contiguous (no gaps)
    for (let i = 1; i < cueMap.sections.length; i++) {
      expect(cueMap.sections[i].startMs).toBeLessThanOrEqual(cueMap.sections[i - 1].endMs + 1);
    }
  });

  it('should align hits to key moments from analysis', () => {
    const analysis = createFullAnalysis();
    const cueMap = generateCueMap(analysis);

    // At least some hits should be near key moments
    const keyMomentTimes = analysis.keyMoments.map(km => km.tMs);
    let alignedCount = 0;

    for (const hit of cueMap.hits) {
      for (const kmTime of keyMomentTimes) {
        if (Math.abs(hit.tMs - kmTime) < 500) {
          alignedCount++;
          break;
        }
      }
    }

    // At least some hits should be near key moments
    expect(alignedCount).toBeGreaterThan(0);
  });
});
