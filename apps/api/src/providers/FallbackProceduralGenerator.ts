import type { CueMap, VariantMeta } from '@syncscore/shared';
import type { MusicGenerator, GenerationContext } from './MusicGenerator.js';
import { normalizeAndExport, generateSilence } from '../services/ffmpeg.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/**
 * Procedural music generator that creates audio from cue-map data
 * without any external API. Uses FFmpeg's audio synthesis capabilities
 * to generate tones, drums, and textures based on the cue-map.
 */

const VARIANT_PROFILES = [
  {
    id: 'A',
    label: 'Cinematic Tonal',
    style: 'cinematic tonal',
    tags: ['cinematic', 'tonal', 'warm'],
    baseFreq: 261.63, // C4
    padFreq: 130.81,  // C3
    brightness: 0.7,
  },
  {
    id: 'B',
    label: 'Minimalist Pulse',
    style: 'minimalist pulse',
    tags: ['minimalist', 'pulse', 'clean'],
    baseFreq: 293.66, // D4
    padFreq: 146.83,  // D3
    brightness: 0.4,
  },
  {
    id: 'C',
    label: 'Rhythmic Drive',
    style: 'rhythmic drive',
    tags: ['rhythmic', 'driving', 'energetic'],
    baseFreq: 196.00, // G3
    padFreq: 98.00,   // G2
    brightness: 0.9,
  },
];

// Note frequencies for common scales
const NOTE_FREQS: Record<string, number[]> = {
  'C_major': [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88],
  'Am_minor': [220.00, 246.94, 261.63, 293.66, 329.63, 349.23, 392.00],
  'D_major': [293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 554.37],
  'Dm_dorian': [293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25],
  'G_mixolydian': [196.00, 220.00, 246.94, 261.63, 293.66, 329.63, 349.23],
};

export class FallbackProceduralGenerator implements MusicGenerator {
  name = 'fallback';

  async generateVariants(ctx: GenerationContext): Promise<VariantMeta[]> {
    const { analysis, cueMap, assetDir } = ctx;
    const audioDir = path.join(assetDir, 'audio');
    await fs.mkdir(audioDir, { recursive: true });

    const variants: VariantMeta[] = [];

    for (const profile of VARIANT_PROFILES) {
      const rawPath = path.join(audioDir, `${profile.id}_raw.wav`);
      const wavPath = path.join(audioDir, `${profile.id}.wav`);
      const mp3Path = path.join(audioDir, `${profile.id}.mp3`);
      const cueMapPath = path.join(audioDir, `${profile.id}_cuemap.json`);

      try {
        await synthesizeVariant(rawPath, cueMap, analysis.durationMs, profile);
        await normalizeAndExport(rawPath, wavPath, mp3Path, analysis.durationMs);
        await fs.unlink(rawPath).catch(() => {});
      } catch (err) {
        console.error(`Fallback generation failed for ${profile.id}, creating silence:`, err);
        await generateSilence(wavPath, analysis.durationMs);
        await exec('ffmpeg', ['-i', wavPath, '-codec:a', 'libmp3lame', '-b:a', '256k', '-y', mp3Path]);
      }

      await fs.writeFile(cueMapPath, JSON.stringify(cueMap, null, 2));

      variants.push({
        variantId: profile.id,
        label: profile.label,
        style: profile.style,
        tags: profile.tags,
        bpm: cueMap.bpm,
        key: cueMap.harmonyPlan.key,
        durationMs: analysis.durationMs,
        wavPath: `audio/${profile.id}.wav`,
        mp3Path: `audio/${profile.id}.mp3`,
        cueMapPath: `audio/${profile.id}_cuemap.json`,
      });
    }

    return variants;
  }
}

async function synthesizeVariant(
  outputPath: string,
  cueMap: CueMap,
  durationMs: number,
  profile: typeof VARIANT_PROFILES[0],
): Promise<void> {
  const durSec = durationMs / 1000;
  const msPerBeat = 60000 / cueMap.bpm;

  // Build an FFmpeg filter graph that layers multiple audio sources
  const filters: string[] = [];
  const inputs: string[] = [];
  let inputIdx = 0;

  // Get scale frequencies
  const scaleKey = `${cueMap.harmonyPlan.key}_${cueMap.harmonyPlan.mode}`;
  const scale = NOTE_FREQS[scaleKey] || NOTE_FREQS['C_major']!;

  // Layer 1: Pad/drone following sections
  for (const section of cueMap.sections) {
    const startSec = section.startMs / 1000;
    const secDur = (section.endMs - section.startMs) / 1000;
    if (secDur <= 0) continue;

    const padFreq = profile.padFreq * (section.energy > 0.5 ? 1 : 0.75);
    const volume = 0.15 * section.energy + 0.05;

    inputs.push('-f', 'lavfi', '-i',
      `sine=frequency=${padFreq}:duration=${secDur.toFixed(3)}:sample_rate=44100`);
    filters.push(
      `[${inputIdx}]adelay=${Math.round(section.startMs)}|${Math.round(section.startMs)},volume=${volume.toFixed(3)},lowpass=f=${800 + profile.brightness * 2000}[pad${inputIdx}]`
    );
    inputIdx++;
  }

  // Layer 2: Beat grid — kick on downbeats, hi-hat on beats
  const kickBeats = cueMap.beatGrid.beats.filter(b => b.isDownbeat && b.tMs < durationMs);
  const hihatBeats = cueMap.beatGrid.beats.filter(b => !b.isDownbeat && b.tMs < durationMs);

  // Kick drum (low sine burst)
  if (kickBeats.length > 0) {
    inputs.push('-f', 'lavfi', '-i', `sine=frequency=60:duration=${durSec.toFixed(3)}:sample_rate=44100`);
    const kickDelays = kickBeats.map(b => {
      const vol = getSectionEnergy(cueMap, b.tMs) * 0.3 + 0.05;
      return b.tMs;
    });
    // Create a kick pattern using volume automation
    const kickFilter = buildPercussionFilter(inputIdx, kickBeats.map(b => b.tMs), durationMs, 0.02, 0.25);
    filters.push(`[${inputIdx}]${kickFilter}[kick]`);
    inputIdx++;
  }

  // Hi-hat (noise burst)
  if (hihatBeats.length > 0 && profile.brightness > 0.5) {
    inputs.push('-f', 'lavfi', '-i', `anoisesrc=duration=${durSec.toFixed(3)}:color=white:seed=42:sample_rate=44100`);
    const hhFilter = buildPercussionFilter(inputIdx, hihatBeats.map(b => b.tMs), durationMs, 0.008, 0.08 * profile.brightness);
    filters.push(`[${inputIdx}]highpass=f=6000,${hhFilter}[hh]`);
    inputIdx++;
  }

  // Layer 3: Hits — stinger tones at hit points
  for (const hit of cueMap.hits) {
    if (hit.tMs >= durationMs) continue;
    const hitFreq = scale[0] * (hit.type === 'impact' ? 2 : 1.5);
    const hitDur = hit.type === 'stinger' ? 0.3 : 0.15;
    const hitVol = hit.strength * 0.4;

    inputs.push('-f', 'lavfi', '-i',
      `sine=frequency=${hitFreq}:duration=${hitDur.toFixed(3)}:sample_rate=44100`);
    filters.push(
      `[${inputIdx}]afade=t=out:st=0:d=${hitDur.toFixed(3)},adelay=${Math.round(hit.tMs)}|${Math.round(hit.tMs)},volume=${hitVol.toFixed(3)}[hit${inputIdx}]`
    );
    inputIdx++;
  }

  // Layer 4: Melodic fragments following motif plan
  for (const motif of cueMap.motifPlan) {
    const motifDur = (motif.endMs - motif.startMs) / 1000;
    if (motifDur <= 0) continue;
    const noteIdx = motif.motifId === 'A' ? 0 : motif.motifId === 'B' ? 2 : 4;
    const freq = scale[noteIdx % scale.length] || profile.baseFreq;
    const vol = 0.1 + (motif.variation === 'main' ? 0.05 : 0);

    inputs.push('-f', 'lavfi', '-i',
      `sine=frequency=${freq}:duration=${Math.min(motifDur, 4).toFixed(3)}:sample_rate=44100`);
    filters.push(
      `[${inputIdx}]afade=t=in:st=0:d=0.1,afade=t=out:st=${Math.max(0, Math.min(motifDur, 4) - 0.2).toFixed(3)}:d=0.2,adelay=${Math.round(motif.startMs)}|${Math.round(motif.startMs)},volume=${vol.toFixed(3)}[motif${inputIdx}]`
    );
    inputIdx++;
  }

  if (inputIdx === 0) {
    // No audio layers generated, create silence
    await generateSilence(outputPath, durationMs);
    return;
  }

  // Limit total inputs to avoid FFmpeg command line limits
  const maxInputs = 30;
  if (inputIdx > maxInputs) {
    // Truncate to max inputs
    inputs.splice(maxInputs * 4); // 4 args per input (-f lavfi -i <src>)
    filters.splice(maxInputs);
    inputIdx = maxInputs;
  }

  // Build amix filter
  const mixLabels: string[] = [];
  for (let i = 0; i < filters.length; i++) {
    const labelMatch = filters[i].match(/\[(\w+)\]$/);
    if (labelMatch) mixLabels.push(labelMatch[1]);
  }

  if (mixLabels.length === 0) {
    await generateSilence(outputPath, durationMs);
    return;
  }

  const mixInput = mixLabels.map(l => `[${l}]`).join('');
  const filterComplex = [
    ...filters,
    `${mixInput}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=2[out]`,
  ].join(';');

  const args = [
    ...inputs,
    '-filter_complex', filterComplex,
    '-map', '[out]',
    '-ar', '44100',
    '-t', durSec.toFixed(3),
    '-y',
    outputPath,
  ];

  await exec('ffmpeg', args, { maxBuffer: 50 * 1024 * 1024 });
}

function getSectionEnergy(cueMap: CueMap, tMs: number): number {
  for (const section of cueMap.sections) {
    if (tMs >= section.startMs && tMs < section.endMs) return section.energy;
  }
  return 0.5;
}

function buildPercussionFilter(
  _inputIdx: number,
  hitTimes: number[],
  durationMs: number,
  decaySec: number,
  volume: number,
): string {
  // Create an envelope that gates the input at hit times
  // Use volume expression with enable expressions for each hit
  const durSec = durationMs / 1000;

  // Use astreamselect or volume automation
  // Simpler: use agate with a sidechain, but that's complex.
  // Instead, multiply by a volume envelope that's 0 except at hit points.
  // FFmpeg approach: chain multiple volume enable filters

  // Limit to first 64 hits to avoid command line overflow
  const limited = hitTimes.slice(0, 64);

  if (limited.length === 0) {
    return `volume=0`;
  }

  // Create enable expression: sum of Gaussian-like pulses
  // between(t, hitTime, hitTime + decay) for each hit
  const enables = limited.map(t => {
    const startSec = (t / 1000).toFixed(4);
    const endSec = ((t + decaySec * 1000) / 1000).toFixed(4);
    return `between(t,${startSec},${endSec})`;
  }).join('+');

  return `volume='${volume} * (${enables})':eval=frame`;
}
