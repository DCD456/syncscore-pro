import { describe, it, expect } from 'vitest';
import { generateCueMap } from '../src/services/cuemap.js';
import type { Analysis } from '@syncscore/shared';

function createMockAnalysis(overrides?: Partial<Analysis>): Analysis {
  return {
    assetId: 'test-asset',
    durationMs: 30000,
    fpsUsed: 2,
    video: { width: 1920, height: 1080, codec: 'h264', avgFps: 30 },
    scenes: [
      { id: 's0', startMs: 0, endMs: 10000, confidence: 0.9 },
      { id: 's1', startMs: 10000, endMs: 20000, confidence: 0.8 },
      { id: 's2', startMs: 20000, endMs: 30000, confidence: 0.7 },
    ],
    motion: Array.from({ length: 30 }, (_, i) => ({
      tMs: i * 1000,
      intensity: Math.sin(i * 0.3) * 0.3 + 0.5,
    })),
    motionPeaks: [
      { tMs: 5000, intensity: 0.8, type: 'impact' },
      { tMs: 15000, intensity: 0.9, type: 'impact' },
      { tMs: 25000, intensity: 0.7, type: 'ramp' },
    ],
    camera: [{ tMs: 0, mode: 'static', confidence: 0.8 }],
    rhythm: {
      suggestedBpm: [100, 130],
      bestBpm: 120,
      beatGridConfidence: 0.7,
      downbeatCandidates: [0, 10000, 20000],
    },
    narrative: {
      logline: 'Test video',
      setting: 'Test',
      overallMood: 'neutral',
      arc: [
        { startMs: 0, endMs: 10000, label: 'intro', valence: 0.3, arousal: 0.3 },
        { startMs: 10000, endMs: 20000, label: 'build', valence: 0.5, arousal: 0.6 },
        { startMs: 20000, endMs: 30000, label: 'climax', valence: 0.7, arousal: 0.8 },
      ],
      beatSheet: [
        { tMs: 0, label: 'Opening', whatHappens: 'Start' },
        { tMs: 15000, label: 'Midpoint', whatHappens: 'Peak', moodShift: 'intensify' },
      ],
      styleHints: [{ tag: 'cinematic', weight: 0.8 }],
      instrumentationHints: [{ instrument: 'piano', weight: 0.7 }],
      doNotDo: [],
    },
    keyMoments: [
      { tMs: 10000, reason: 'scene_cut', weight: 0.9 },
      { tMs: 15000, reason: 'motion_impact', weight: 0.9 },
    ],
    ...overrides,
  };
}

describe('generateCueMap', () => {
  it('should produce a valid cue-map structure', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    expect(cueMap.bpm).toBe(120);
    expect(cueMap.timeSignature).toBe('4/4');
    expect(cueMap.beatGrid).toBeDefined();
    expect(cueMap.sections.length).toBeGreaterThan(0);
    expect(cueMap.hits.length).toBeGreaterThan(0);
    expect(cueMap.harmonyPlan).toBeDefined();
    expect(cueMap.motifPlan.length).toBeGreaterThan(0);
    expect(cueMap.mixAutomation.length).toBeGreaterThan(0);
  });

  it('should generate beat grid covering entire duration', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    const beats = cueMap.beatGrid.beats;
    expect(beats[0].tMs).toBe(0);
    expect(beats[beats.length - 1].tMs).toBeGreaterThanOrEqual(analysis.durationMs - 1000);
  });

  it('should have first section start at 0 and last section end at duration', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    expect(cueMap.sections[0].startMs).toBe(0);
    expect(cueMap.sections[cueMap.sections.length - 1].endMs).toBe(analysis.durationMs);
  });

  it('should enforce minimum hit spacing (>= 450ms)', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    for (let i = 1; i < cueMap.hits.length; i++) {
      const gap = cueMap.hits[i].tMs - cueMap.hits[i - 1].tMs;
      expect(gap).toBeGreaterThanOrEqual(450);
    }
  });

  it('should place hits within video duration', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    for (const hit of cueMap.hits) {
      expect(hit.tMs).toBeGreaterThanOrEqual(0);
      expect(hit.tMs).toBeLessThanOrEqual(analysis.durationMs);
    }
  });

  it('should choose key/mode based on mood', () => {
    const sadAnalysis = createMockAnalysis({
      narrative: {
        ...createMockAnalysis().narrative,
        overallMood: 'melancholic and sad',
      },
    });

    const cueMap = generateCueMap(sadAnalysis);
    expect(cueMap.harmonyPlan.mode).toBe('minor');
  });

  it('should include downbeat markers in beat grid', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    const downbeats = cueMap.beatGrid.beats.filter(b => b.isDownbeat);
    expect(downbeats.length).toBeGreaterThan(0);
    // First beat should be a downbeat
    expect(cueMap.beatGrid.beats[0].isDownbeat).toBe(true);
  });

  it('should have sections with energy values between 0 and 1', () => {
    const analysis = createMockAnalysis();
    const cueMap = generateCueMap(analysis);

    for (const section of cueMap.sections) {
      expect(section.energy).toBeGreaterThanOrEqual(0);
      expect(section.energy).toBeLessThanOrEqual(1);
    }
  });
});
