import type {
  Analysis, CueMap, CueSection, CueHit, CueTransition,
  Beat, BeatGrid, HarmonyPlan, ChordProgression, MotifEntry, MixAutomationPoint,
} from '@syncscore/shared';

const MIN_HIT_SPACING_MS = 450;
const MIN_SECTION_DURATION_MS = 2000;

export function generateCueMap(analysis: Analysis): CueMap {
  const { durationMs, rhythm, scenes, motionPeaks, narrative, keyMoments } = analysis;
  const bpm = rhythm.bestBpm;
  const msPerBeat = 60000 / bpm;
  const beatsPerBar = 4; // default 4/4

  // Determine time signature from narrative hints
  const timeSignature = narrative.styleHints.some(h => h.tag === 'waltz' || h.tag === '3/4')
    ? '3/4' as const
    : '4/4' as const;

  const beatGrid = buildBeatGrid(bpm, durationMs, timeSignature);
  const sections = buildSections(scenes, narrative, durationMs, msPerBeat, beatsPerBar);
  const hits = buildHits(scenes, motionPeaks, narrative, keyMoments, durationMs);
  const transitions = buildTransitions(sections, narrative);
  const harmonyPlan = buildHarmonyPlan(sections, narrative, durationMs);
  const motifPlan = buildMotifPlan(sections, narrative);
  const mixAutomation = buildMixAutomation(sections, narrative, durationMs);

  return {
    bpm,
    timeSignature,
    beatGrid,
    sections,
    hits,
    transitions,
    harmonyPlan,
    motifPlan,
    mixAutomation,
  };
}

function buildBeatGrid(bpm: number, durationMs: number, timeSig: '4/4' | '3/4'): BeatGrid {
  const msPerBeat = 60000 / bpm;
  const beatsPerBar = timeSig === '3/4' ? 3 : 4;
  const beats: Beat[] = [];
  let index = 0;
  let tMs = 0;

  while (tMs <= durationMs) {
    beats.push({
      index,
      tMs: Math.round(tMs),
      isDownbeat: index % beatsPerBar === 0,
    });
    index++;
    tMs += msPerBeat;
  }

  return { t0Ms: 0, bpm, beats };
}

function buildSections(
  scenes: Analysis['scenes'],
  narrative: Analysis['narrative'],
  durationMs: number,
  msPerBeat: number,
  beatsPerBar: number,
): CueSection[] {
  // Use narrative arc segments as primary sections, aligned to scene cuts
  const arcSegments = narrative.arc.length > 0 ? narrative.arc : [
    { startMs: 0, endMs: durationMs, label: 'main', valence: 0, arousal: 0.5 },
  ];

  const sections: CueSection[] = [];
  const barMs = msPerBeat * beatsPerBar;

  for (const seg of arcSegments) {
    // Snap start to nearest bar boundary
    const snappedStart = snapToBar(seg.startMs, barMs);
    const snappedEnd = snapToBar(seg.endMs, barMs);

    if (snappedEnd - snappedStart < MIN_SECTION_DURATION_MS) continue;

    const energy = (seg.arousal + Math.max(0, seg.valence)) / 2;
    const texture = energyToTexture(energy);

    sections.push({
      name: seg.label,
      startMs: Math.max(0, snappedStart),
      endMs: Math.min(durationMs, snappedEnd),
      energy: Math.min(1, Math.max(0, energy)),
      texture,
      notes: `Mood: ${narrative.overallMood}, valence: ${seg.valence.toFixed(2)}`,
    });
  }

  // Ensure first section starts at 0
  if (sections.length > 0 && sections[0].startMs > 0) {
    sections[0].startMs = 0;
  }

  // Ensure last section ends at duration
  if (sections.length > 0) {
    sections[sections.length - 1].endMs = durationMs;
  }

  // If no sections, create a default
  if (sections.length === 0) {
    sections.push({
      name: 'main',
      startMs: 0,
      endMs: durationMs,
      energy: 0.5,
      texture: 'medium',
      notes: 'Default section',
    });
  }

  return sections;
}

function buildHits(
  scenes: Analysis['scenes'],
  peaks: Analysis['motionPeaks'],
  narrative: Analysis['narrative'],
  keyMoments: Analysis['keyMoments'],
  durationMs: number,
): CueHit[] {
  const candidates: { tMs: number; strength: number; type: CueHit['type']; notes: string }[] = [];

  // Scene cuts → impacts
  for (const scene of scenes) {
    if (scene.startMs > 0 && scene.confidence > 0.4) {
      candidates.push({
        tMs: scene.startMs,
        strength: scene.confidence,
        type: 'impact',
        notes: 'Scene cut',
      });
    }
  }

  // Motion peaks → stingers/accents
  for (const peak of peaks) {
    if (peak.intensity >= 0.5) {
      candidates.push({
        tMs: peak.tMs,
        strength: peak.intensity,
        type: peak.type === 'impact' ? 'stinger' : 'accent',
        notes: `Motion ${peak.type}`,
      });
    }
  }

  // Narrative beat sheet hero moments
  for (const beat of narrative.beatSheet) {
    if (beat.moodShift) {
      candidates.push({
        tMs: beat.tMs,
        strength: 0.7,
        type: 'stinger',
        notes: `Narrative: ${beat.label}`,
      });
    }
  }

  // Key moments
  for (const km of keyMoments) {
    if (km.weight >= 0.7) {
      candidates.push({
        tMs: km.tMs,
        strength: km.weight,
        type: 'accent',
        notes: km.reason,
      });
    }
  }

  // Sort by time and enforce minimum spacing
  candidates.sort((a, b) => a.tMs - b.tMs);
  const hits: CueHit[] = [];

  for (const c of candidates) {
    if (c.tMs < 0 || c.tMs > durationMs) continue;
    if (hits.length > 0 && c.tMs - hits[hits.length - 1].tMs < MIN_HIT_SPACING_MS) {
      // Keep the stronger one
      if (c.strength > hits[hits.length - 1].strength) {
        hits[hits.length - 1] = c;
      }
      continue;
    }
    hits.push(c);
  }

  return hits;
}

function buildTransitions(sections: CueSection[], narrative: Analysis['narrative']): CueTransition[] {
  const transitions: CueTransition[] = [];

  for (let i = 0; i < sections.length - 1; i++) {
    const current = sections[i];
    const next = sections[i + 1];
    const energyDiff = next.energy - current.energy;

    if (Math.abs(energyDiff) > 0.1) {
      const transitionTime = current.endMs - 500; // 500ms before section change
      if (transitionTime > current.startMs) {
        transitions.push({
          tMs: Math.max(0, transitionTime),
          type: energyDiff > 0 ? 'riser' : 'drop',
          intensity: Math.min(1, Math.abs(energyDiff) * 2),
        });
      }
    }
  }

  return transitions;
}

function buildHarmonyPlan(
  sections: CueSection[],
  narrative: Analysis['narrative'],
  durationMs: number,
): HarmonyPlan {
  // Choose key/mode from narrative mood
  const mood = narrative.overallMood.toLowerCase();
  let key = 'C';
  let mode: HarmonyPlan['mode'] = 'major';

  if (mood.includes('sad') || mood.includes('melanchol') || mood.includes('dark') || mood.includes('tense')) {
    key = 'Am';
    mode = 'minor';
  } else if (mood.includes('epic') || mood.includes('heroic')) {
    key = 'D';
    mode = 'major';
  } else if (mood.includes('chill') || mood.includes('laid') || mood.includes('groove')) {
    key = 'G';
    mode = 'mixolydian';
  } else if (mood.includes('mysterious') || mood.includes('eerie')) {
    key = 'Dm';
    mode = 'dorian';
  }

  // Create progressions per section
  const progressions: ChordProgression[] = sections.map(section => ({
    startMs: section.startMs,
    endMs: section.endMs,
    romanNumerals: getProgression(section.energy, mode),
  }));

  return { key, mode, progressions };
}

function getProgression(energy: number, mode: HarmonyPlan['mode']): string[] {
  if (mode === 'minor') {
    return energy > 0.6
      ? ['i', 'VI', 'III', 'VII']
      : ['i', 'iv', 'v', 'i'];
  }
  if (mode === 'dorian') {
    return ['i', 'IV', 'v', 'i'];
  }
  if (mode === 'mixolydian') {
    return ['I', 'bVII', 'IV', 'I'];
  }
  // Major
  return energy > 0.6
    ? ['I', 'V', 'vi', 'IV']
    : ['I', 'IV', 'V', 'I'];
}

function buildMotifPlan(sections: CueSection[], narrative: Analysis['narrative']): MotifEntry[] {
  const motifs: MotifEntry[] = [];
  const motifIds = ['A', 'B', 'C'];
  const variations = ['intro', 'main', 'development', 'reprise'];

  sections.forEach((section, i) => {
    const motifId = motifIds[i % motifIds.length];
    const variation = i === 0 ? 'intro' : i === sections.length - 1 ? 'reprise' : variations[Math.min(i, variations.length - 1)];
    motifs.push({
      startMs: section.startMs,
      endMs: section.endMs,
      motifId,
      variation,
    });
  });

  return motifs;
}

function buildMixAutomation(
  sections: CueSection[],
  narrative: Analysis['narrative'],
  durationMs: number,
): MixAutomationPoint[] {
  const points: MixAutomationPoint[] = [];

  for (const section of sections) {
    const t = section.startMs;
    points.push({ tMs: t, param: 'density', value: section.energy });
    points.push({ tMs: t, param: 'brightness', value: Math.min(1, section.energy + 0.1) });
    points.push({ tMs: t, param: 'bass', value: section.energy > 0.5 ? 0.7 : 0.4 });
    points.push({ tMs: t, param: 'reverb', value: section.energy > 0.6 ? 0.3 : 0.6 });
  }

  return points.sort((a, b) => a.tMs - b.tMs);
}

function snapToBar(tMs: number, barMs: number): number {
  return Math.round(tMs / barMs) * barMs;
}

function energyToTexture(energy: number): string {
  if (energy < 0.25) return 'sparse';
  if (energy < 0.5) return 'light';
  if (energy < 0.75) return 'medium';
  return 'dense';
}
