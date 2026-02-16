import { config } from '../config.js';
import type { VisionNarrator } from './VisionNarrator.js';
import type { MusicGenerator } from './MusicGenerator.js';
import { OpenAIVisionNarrator } from './OpenAIVisionNarrator.js';
import { FallbackNarrator } from './FallbackNarrator.js';
import { StabilityAudioGenerator } from './StabilityAudioGenerator.js';
import { FallbackProceduralGenerator } from './FallbackProceduralGenerator.js';

export function createVisionNarrator(): VisionNarrator {
  const provider = config.visionProvider;

  if (provider === 'openai' && config.openaiApiKey) {
    console.log('[providers] Using OpenAI Vision narrator');
    return new OpenAIVisionNarrator(config.openaiApiKey);
  }

  if (provider === 'openai' && !config.openaiApiKey) {
    console.warn('[providers] OPENAI_API_KEY not set, falling back to deterministic narrator');
  }

  console.log('[providers] Using fallback narrator');
  return new FallbackNarrator();
}

export function createMusicGenerator(): MusicGenerator {
  const provider = config.musicProvider;

  if (provider === 'stability' && config.stabilityApiKey) {
    console.log('[providers] Using Stability Audio generator');
    return new StabilityAudioGenerator(config.stabilityApiKey);
  }

  if (provider === 'stability' && !config.stabilityApiKey) {
    console.warn('[providers] STABILITY_API_KEY not set, falling back to procedural generator');
  }

  console.log('[providers] Using fallback procedural generator');
  return new FallbackProceduralGenerator();
}
