import OpenAI from 'openai';
import fs from 'node:fs';
import type { NarrativeInsights } from '@syncscore/shared';
import type { VisionNarrator, NarratorMetadata } from './VisionNarrator.js';

export class OpenAIVisionNarrator implements VisionNarrator {
  name = 'openai';
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  async analyze(framePaths: string[], metadata: NarratorMetadata): Promise<NarrativeInsights> {
    // Select up to 8 evenly spaced frames to keep token cost manageable
    const selected = selectFrames(framePaths, 8);

    const imageContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = selected.map(fp => ({
      type: 'image_url' as const,
      image_url: {
        url: `data:image/jpeg;base64,${fs.readFileSync(fp).toString('base64')}`,
        detail: 'low' as const,
      },
    }));

    const systemPrompt = `You are a film composer's assistant analyzing video frames to create a musical score.
Analyze the provided video frames and return a JSON object with these EXACT fields:

{
  "logline": "one-sentence summary of what happens in the video",
  "setting": "where/when the video takes place",
  "characters": ["list of visible characters/subjects"] or null,
  "overallMood": "primary emotional mood (e.g. uplifting, tense, melancholic, playful)",
  "arc": [{"startMs": number, "endMs": number, "label": "act/phase name", "valence": -1 to 1, "arousal": 0 to 1}],
  "beatSheet": [{"tMs": number, "label": "beat name", "whatHappens": "description", "moodShift": "optional mood change"}],
  "styleHints": [{"tag": "genre/style tag", "weight": 0 to 1}],
  "instrumentationHints": [{"instrument": "name", "weight": 0 to 1}],
  "doNotDo": ["things the music should avoid"]
}

Video metadata: duration=${metadata.durationMs}ms, ${metadata.scenes.length} scenes detected, resolution=${metadata.video.width}x${metadata.video.height}.
Scene boundaries at: ${metadata.scenes.map(s => s.startMs + 'ms').join(', ')}.

Be specific about timing. Map arc segments and beat sheet entries to actual timestamps based on the frame positions.
Return ONLY valid JSON, no markdown code fences.`;

    const response = await this.client.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Analyze these ${selected.length} frames from a ${(metadata.durationMs / 1000).toFixed(1)}s video. Frames are evenly spaced.` },
            ...imageContent,
          ],
        },
      ],
      max_tokens: 2000,
      temperature: 0.4,
    });

    const text = response.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(cleanJson(text));

    return {
      logline: parsed.logline || 'Video content',
      setting: parsed.setting || 'Unknown',
      characters: parsed.characters || undefined,
      overallMood: parsed.overallMood || 'neutral',
      arc: parsed.arc || [{ startMs: 0, endMs: metadata.durationMs, label: 'main', valence: 0, arousal: 0.5 }],
      beatSheet: parsed.beatSheet || [],
      styleHints: parsed.styleHints || [{ tag: 'cinematic', weight: 0.7 }],
      instrumentationHints: parsed.instrumentationHints || [{ instrument: 'piano', weight: 0.7 }],
      doNotDo: parsed.doNotDo || [],
    };
  }
}

function selectFrames(paths: string[], max: number): string[] {
  if (paths.length <= max) return paths;
  const step = paths.length / max;
  const selected: string[] = [];
  for (let i = 0; i < max; i++) {
    selected.push(paths[Math.min(Math.floor(i * step), paths.length - 1)]);
  }
  return selected;
}

function cleanJson(text: string): string {
  // Remove markdown fences if present
  return text.replace(/^```(?:json)?\s*/m, '').replace(/\s*```$/m, '').trim();
}
