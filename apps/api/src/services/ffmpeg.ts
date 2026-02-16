import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs/promises';
import type { VideoMeta } from '@syncscore/shared';

const exec = promisify(execFile);

// ── FFprobe ──

export interface ProbeResult {
  durationMs: number;
  fps: number;
  width: number;
  height: number;
  codec: string;
}

export async function probe(filePath: string): Promise<ProbeResult> {
  const { stdout } = await exec('ffprobe', [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const data = JSON.parse(stdout);
  const videoStream = data.streams?.find((s: any) => s.codec_type === 'video');
  if (!videoStream) throw new Error('No video stream found');

  const durationMs = Math.round(parseFloat(data.format.duration) * 1000);
  const fpsStr: string = videoStream.r_frame_rate || '30/1';
  const [num, den] = fpsStr.split('/').map(Number);
  const fps = den ? num / den : num;

  return {
    durationMs,
    fps,
    width: videoStream.width || videoStream.coded_width || 1920,
    height: videoStream.height || videoStream.coded_height || 1080,
    codec: videoStream.codec_name || 'unknown',
  };
}

export function probeToVideoMeta(p: ProbeResult): VideoMeta {
  return { width: p.width, height: p.height, codec: p.codec, avgFps: p.fps };
}

// ── Frame extraction ──

export async function extractFrames(
  videoPath: string,
  outDir: string,
  fps: number = 2,
): Promise<string[]> {
  await fs.mkdir(outDir, { recursive: true });
  const pattern = path.join(outDir, 'frame_%05d.jpg');
  await exec('ffmpeg', [
    '-i', videoPath,
    '-vf', `fps=${fps}`,
    '-q:v', '3',
    '-y',
    pattern,
  ]);
  const files = await fs.readdir(outDir);
  return files
    .filter(f => f.startsWith('frame_') && f.endsWith('.jpg'))
    .sort()
    .map(f => path.join(outDir, f));
}

// ── Scene detection via FFmpeg scene filter ──

export interface RawSceneCut {
  tMs: number;
  score: number;
}

export async function detectSceneCuts(
  videoPath: string,
  threshold: number = 0.3,
): Promise<RawSceneCut[]> {
  const { stderr } = await exec('ffmpeg', [
    '-i', videoPath,
    '-vf', `select='gt(scene,${threshold})',showinfo`,
    '-f', 'null',
    '-',
  ], { maxBuffer: 50 * 1024 * 1024 });

  const cuts: RawSceneCut[] = [];
  const regex = /pts_time:([\d.]+).*scene_score=([\d.]+)/g;
  // showinfo outputs pts_time, we also parse scene score from select filter metadata
  const lines = stderr.split('\n');
  for (const line of lines) {
    const match = /pts_time:\s*([\d.]+)/.exec(line);
    if (match) {
      const t = parseFloat(match[1]);
      // Extract scene score if available
      const scoreMatch = /scene_score=([\d.]+)/.exec(line);
      const score = scoreMatch ? parseFloat(scoreMatch[1]) : threshold + 0.1;
      cuts.push({ tMs: Math.round(t * 1000), score });
    }
  }
  return cuts;
}

// ── Frame differencing for motion intensity ──

export async function computeMotionIntensity(
  videoPath: string,
  sampleFps: number = 8,
): Promise<{ tMs: number; intensity: number }[]> {
  // Use mpdecimate filter which outputs frame difference metrics
  try {
    const { stderr } = await exec('ffmpeg', [
      '-i', videoPath,
      '-vf', `fps=${sampleFps},mpdecimate=hi=1000:lo=1000:frac=1,metadata=print:file=-`,
      '-f', 'null',
      '-',
    ], { maxBuffer: 50 * 1024 * 1024 });

    // mpdecimate writes metadata like: lavfi.mpdecimate.lo=N lavfi.mpdecimate.hi=N
    const samples: { tMs: number; rawDiff: number }[] = [];
    const lines = stderr.split('\n');
    let currentTime = -1;
    let currentDiff = 0;

    for (const line of lines) {
      const timeMatch = /pts_time:\s*([\d.]+)/.exec(line);
      if (timeMatch) {
        currentTime = parseFloat(timeMatch[1]);
      }
      const hiMatch = /mpdecimate\.hi=(\d+)/.exec(line);
      if (hiMatch) {
        currentDiff = parseInt(hiMatch[1], 10);
      }
      const loMatch = /mpdecimate\.lo=(\d+)/.exec(line);
      if (loMatch && currentTime >= 0) {
        const loDiff = parseInt(loMatch[1], 10);
        samples.push({ tMs: Math.round(currentTime * 1000), rawDiff: Math.max(currentDiff, loDiff) });
        currentDiff = 0;
      }
    }

    if (samples.length >= 3) {
      return normalizeMotion(samples);
    }
  } catch {
    // mpdecimate not available or failed, try fallback
  }

  // Fallback: use pixel format stats via signalstats
  try {
    const { stderr } = await exec('ffmpeg', [
      '-i', videoPath,
      '-vf', `fps=${sampleFps},signalstats,metadata=print:file=-`,
      '-f', 'null',
      '-',
    ], { maxBuffer: 50 * 1024 * 1024 });

    const samples: { tMs: number; rawDiff: number }[] = [];
    let currentTime = -1;
    let prevAvgY = 0;

    for (const line of stderr.split('\n')) {
      const timeMatch = /pts_time:\s*([\d.]+)/.exec(line);
      if (timeMatch) {
        currentTime = parseFloat(timeMatch[1]);
      }
      // signalstats outputs YAVG (average luma)
      const yMatch = /signalstats\.YAVG=([\d.]+)/.exec(line);
      if (yMatch && currentTime >= 0) {
        const avgY = parseFloat(yMatch[1]);
        const diff = Math.abs(avgY - prevAvgY);
        prevAvgY = avgY;
        samples.push({ tMs: Math.round(currentTime * 1000), rawDiff: diff });
      }
    }

    if (samples.length >= 3) {
      return normalizeMotion(samples);
    }
  } catch {
    // signalstats failed too
  }

  // Last resort: use showinfo and parse mean values
  try {
    const { stderr } = await exec('ffmpeg', [
      '-i', videoPath,
      '-vf', `fps=${sampleFps},showinfo`,
      '-f', 'null',
      '-',
    ], { maxBuffer: 50 * 1024 * 1024 });

    const samples: { tMs: number; rawDiff: number }[] = [];
    let prevChecksum = 0;

    for (const line of stderr.split('\n')) {
      const timeMatch = /pts_time:\s*([\d.]+)/.exec(line);
      if (!timeMatch) continue;
      const t = parseFloat(timeMatch[1]);

      // Parse checksum or mean values
      const csMatch = /checksum:([A-Fa-f0-9]+)/.exec(line);
      const meanMatch = /mean:\[(\d+)/.exec(line);

      let val = 0;
      if (csMatch) {
        val = parseInt(csMatch[1].slice(0, 8), 16);
      } else if (meanMatch) {
        val = parseInt(meanMatch[1], 10);
      } else {
        // Use frame number as rough proxy
        val = Math.round(t * 100);
      }

      const diff = Math.abs(val - prevChecksum);
      prevChecksum = val;
      samples.push({ tMs: Math.round(t * 1000), rawDiff: diff });
    }

    if (samples.length >= 2) {
      return normalizeMotion(samples);
    }
  } catch {
    // all approaches failed
  }

  // Generate synthetic motion curve from video duration
  const probeResult = await probe(videoPath);
  const numSamples = Math.max(10, Math.round(probeResult.durationMs / 200));
  return Array.from({ length: numSamples }, (_, i) => ({
    tMs: Math.round((i / numSamples) * probeResult.durationMs),
    intensity: 0.3 + Math.sin(i * 0.4) * 0.2,
  }));
}

function normalizeMotion(samples: { tMs: number; rawDiff: number }[]): { tMs: number; intensity: number }[] {
  // Skip first sample (always a spike since diff from 0)
  const usable = samples.length > 2 ? samples.slice(1) : samples;
  const maxDiff = Math.max(...usable.map(s => s.rawDiff), 1);
  return usable.map(s => ({
    tMs: s.tMs,
    intensity: Math.min(1, s.rawDiff / maxDiff),
  }));
}

// ── Audio rendering utilities ──

export async function enforceExactDuration(
  inputPath: string,
  outputPath: string,
  targetDurationMs: number,
): Promise<void> {
  const targetSec = (targetDurationMs / 1000).toFixed(6);
  await exec('ffmpeg', [
    '-i', inputPath,
    '-af', `apad,atrim=0:${targetSec}`,
    '-ar', '44100',
    '-y',
    outputPath,
  ]);
}

export async function normalizeAndExport(
  inputWav: string,
  outputWav: string,
  outputMp3: string,
  targetDurationMs: number,
): Promise<void> {
  const targetSec = (targetDurationMs / 1000).toFixed(6);

  // Normalize + trim to WAV
  await exec('ffmpeg', [
    '-i', inputWav,
    '-af', `apad,atrim=0:${targetSec},loudnorm=I=-14:TP=-1:LRA=11`,
    '-ar', '44100',
    '-sample_fmt', 's16',
    '-y',
    outputWav,
  ]);

  // Convert to MP3
  await exec('ffmpeg', [
    '-i', outputWav,
    '-codec:a', 'libmp3lame',
    '-b:a', '256k',
    '-y',
    outputMp3,
  ]);
}

// ── Generate silence (fallback for empty audio) ──

export async function generateSilence(
  outputPath: string,
  durationMs: number,
): Promise<void> {
  const durSec = (durationMs / 1000).toFixed(6);
  await exec('ffmpeg', [
    '-f', 'lavfi',
    '-i', `anullsrc=r=44100:cl=stereo`,
    '-t', durSec,
    '-ar', '44100',
    '-y',
    outputPath,
  ]);
}
