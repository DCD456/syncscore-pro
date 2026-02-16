import type { VariantMeta } from '@syncscore/shared';
import type { MusicGenerator, GenerationContext } from './MusicGenerator.js';
import { normalizeAndExport } from '../services/ffmpeg.js';
import fs from 'node:fs/promises';
import path from 'node:path';

interface StabilityResponse {
  audio: string; // base64
  finish_reason: string;
}

const VARIANT_PROFILES = [
  {
    id: 'A',
    label: 'Cinematic Orchestral',
    style: 'cinematic orchestral score',
    tags: ['cinematic', 'orchestral', 'dramatic'],
    instrumentEmphasis: 'strings, brass, timpani, piano',
    textureNote: 'full orchestral arrangement with sweeping dynamics',
  },
  {
    id: 'B',
    label: 'Minimalist Warm',
    style: 'minimalist warm ambient',
    tags: ['minimalist', 'warm', 'ambient'],
    instrumentEmphasis: 'piano, soft pads, subtle strings, light percussion',
    textureNote: 'sparse and intimate with gentle texture changes',
  },
  {
    id: 'C',
    label: 'Energetic Hybrid',
    style: 'energetic hybrid electronic-acoustic',
    tags: ['energetic', 'hybrid', 'modern'],
    instrumentEmphasis: 'synth bass, electronic drums, guitar, synth leads',
    textureNote: 'driving rhythmic pulse with electronic and acoustic blend',
  },
];

export class StabilityAudioGenerator implements MusicGenerator {
  name = 'stability';
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateVariants(ctx: GenerationContext): Promise<VariantMeta[]> {
    const { analysis, cueMap, moodNote, assetDir } = ctx;
    const audioDir = path.join(assetDir, 'audio');
    await fs.mkdir(audioDir, { recursive: true });

    const variants: VariantMeta[] = [];

    for (const profile of VARIANT_PROFILES) {
      const prompt = buildPrompt(analysis, cueMap, profile, moodNote);
      const durationSec = analysis.durationMs / 1000;

      // Call Stability Audio API
      const rawAudioPath = path.join(audioDir, `${profile.id}_raw.wav`);
      const wavPath = path.join(audioDir, `${profile.id}.wav`);
      const mp3Path = path.join(audioDir, `${profile.id}.mp3`);
      const cueMapPath = path.join(audioDir, `${profile.id}_cuemap.json`);

      try {
        const audioData = await this.callStabilityApi(prompt, durationSec);
        await fs.writeFile(rawAudioPath, audioData);

        // Normalize and export
        await normalizeAndExport(rawAudioPath, wavPath, mp3Path, analysis.durationMs);

        // Clean up raw file
        await fs.unlink(rawAudioPath).catch(() => {});
      } catch (err) {
        console.error(`Stability API failed for variant ${profile.id}:`, err);
        throw err;
      }

      // Write variant-specific cue-map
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

  private async callStabilityApi(prompt: string, durationSec: number): Promise<Buffer> {
    const response = await fetch('https://api.stability.ai/v2beta/audio/stable-audio/generate', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'audio/*',
      },
      body: JSON.stringify({
        prompt,
        duration: Math.min(durationSec, 60),
        output_format: 'wav',
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Stability API error ${response.status}: ${text}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }
}

function buildPrompt(
  analysis: any,
  cueMap: any,
  profile: typeof VARIANT_PROFILES[0],
  moodNote?: string,
): string {
  const parts: string[] = [];

  parts.push(`${profile.style} music score`);
  parts.push(`${cueMap.bpm} BPM, key of ${cueMap.harmonyPlan.key} ${cueMap.harmonyPlan.mode}`);
  parts.push(`Instruments: ${profile.instrumentEmphasis}`);
  parts.push(`Style: ${profile.textureNote}`);

  if (analysis.narrative?.overallMood) {
    parts.push(`Mood: ${analysis.narrative.overallMood}`);
  }

  if (moodNote) {
    parts.push(`Direction: ${moodNote}`);
  }

  // Add energy arc
  const energyDesc = cueMap.sections.map((s: any) =>
    `${s.name}: ${s.energy > 0.7 ? 'high' : s.energy > 0.4 ? 'medium' : 'low'} energy`
  ).join(', ');
  parts.push(`Energy arc: ${energyDesc}`);

  // Add style hints from narrative
  if (analysis.narrative?.styleHints?.length > 0) {
    const hints = analysis.narrative.styleHints
      .filter((h: any) => h.weight > 0.4)
      .map((h: any) => h.tag)
      .join(', ');
    if (hints) parts.push(`Style cues: ${hints}`);
  }

  return parts.join('. ') + '.';
}
