import type { NarrativeInsights } from '@syncscore/shared';
import type { VisionNarrator, NarratorMetadata } from './VisionNarrator.js';

/**
 * Fallback narrator that generates plausible narrative insights
 * from deterministic metadata alone (no API key required).
 */
export class FallbackNarrator implements VisionNarrator {
  name = 'fallback';

  async analyze(_framePaths: string[], metadata: NarratorMetadata): Promise<NarrativeInsights> {
    const { durationMs, scenes } = metadata;
    const numScenes = scenes.length;
    const durSec = durationMs / 1000;

    // Determine pacing
    const cutsPerSec = numScenes / durSec;
    const isFast = cutsPerSec > 0.5;
    const isSlow = cutsPerSec < 0.15;

    // Build a narrative arc based on structure
    const arc = buildArc(durationMs, isFast);
    const beatSheet = buildBeatSheet(scenes, durationMs);

    const mood = isFast ? 'energetic' : isSlow ? 'contemplative' : 'moderate';
    const styleHints = isFast
      ? [{ tag: 'electronic', weight: 0.6 }, { tag: 'driving', weight: 0.7 }]
      : isSlow
        ? [{ tag: 'ambient', weight: 0.7 }, { tag: 'cinematic', weight: 0.6 }]
        : [{ tag: 'cinematic', weight: 0.7 }, { tag: 'modern', weight: 0.5 }];

    const instrumentationHints = isFast
      ? [{ instrument: 'synth', weight: 0.8 }, { instrument: 'drums', weight: 0.7 }]
      : [{ instrument: 'piano', weight: 0.7 }, { instrument: 'strings', weight: 0.6 }, { instrument: 'pads', weight: 0.5 }];

    return {
      logline: `A ${durSec.toFixed(0)}-second video with ${numScenes} scenes and ${mood} pacing.`,
      setting: 'Unknown (fallback analysis)',
      overallMood: mood,
      arc,
      beatSheet,
      styleHints,
      instrumentationHints,
      doNotDo: ['Avoid abrupt silence', 'Avoid clashing genres'],
    };
  }
}

function buildArc(durationMs: number, isFast: boolean) {
  const third = durationMs / 3;
  if (isFast) {
    return [
      { startMs: 0, endMs: Math.round(third * 0.8), label: 'intro', valence: 0.2, arousal: 0.4 },
      { startMs: Math.round(third * 0.8), endMs: Math.round(third * 2.2), label: 'build', valence: 0.5, arousal: 0.7 },
      { startMs: Math.round(third * 2.2), endMs: durationMs, label: 'climax', valence: 0.7, arousal: 0.9 },
    ];
  }
  return [
    { startMs: 0, endMs: Math.round(third), label: 'opening', valence: 0.3, arousal: 0.3 },
    { startMs: Math.round(third), endMs: Math.round(third * 2), label: 'development', valence: 0.5, arousal: 0.5 },
    { startMs: Math.round(third * 2), endMs: durationMs, label: 'resolution', valence: 0.4, arousal: 0.4 },
  ];
}

function buildBeatSheet(scenes: { startMs: number; endMs: number }[], durationMs: number) {
  const beats = [];
  // Opening beat
  beats.push({ tMs: 0, label: 'Opening', whatHappens: 'Video begins', moodShift: 'establish' });

  // Mark significant scene transitions
  for (let i = 1; i < Math.min(scenes.length, 6); i++) {
    beats.push({
      tMs: scenes[i].startMs,
      label: `Scene ${i + 1}`,
      whatHappens: `Transition to new scene`,
      moodShift: i === Math.floor(scenes.length / 2) ? 'shift' : undefined,
    });
  }

  // Midpoint
  const mid = Math.round(durationMs / 2);
  beats.push({ tMs: mid, label: 'Midpoint', whatHappens: 'Halfway through', moodShift: 'turn' });

  // Ending
  beats.push({ tMs: Math.round(durationMs * 0.9), label: 'Resolution', whatHappens: 'Approaching end' });

  return beats.sort((a, b) => a.tMs - b.tMs);
}
