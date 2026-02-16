import { config as loadDotenv } from 'dotenv';
import path from 'node:path';

loadDotenv({ path: path.resolve(process.cwd(), '../../.env') });
loadDotenv(); // also load local .env

export const config = {
  port: parseInt(process.env.API_PORT || '3001', 10),
  host: process.env.API_HOST || '0.0.0.0',

  storageRoot: path.resolve(process.env.STORAGE_ROOT || './data'),
  maxDurationSeconds: parseInt(process.env.MAX_DURATION_SECONDS || '60', 10),
  maxUploadBytes: parseInt(process.env.MAX_UPLOAD_BYTES || '262144000', 10),

  redisUrl: process.env.REDIS_URL || '',

  visionProvider: (process.env.VISION_PROVIDER || 'fallback') as 'openai' | 'gemini' | 'replicate' | 'fallback',
  musicProvider: (process.env.MUSIC_PROVIDER || 'fallback') as 'stability' | 'replicate' | 'fallback',

  openaiApiKey: process.env.OPENAI_API_KEY || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  stabilityApiKey: process.env.STABILITY_API_KEY || '',
  replicateApiToken: process.env.REPLICATE_API_TOKEN || '',
} as const;

export function useRedis(): boolean {
  return config.redisUrl.length > 0;
}
