import path from 'node:path';
import type { Analysis, VariantMeta } from '@syncscore/shared';
import { storage } from '../services/storage.js';
import {
  probe, probeToVideoMeta, extractFrames,
  detectSceneCuts, computeMotionIntensity,
} from '../services/ffmpeg.js';
import {
  mergeSceneCuts, detectMotionPeaks, classifyCameraMotion,
  estimateRhythm, aggregateKeyMoments,
} from '../services/analyzer.js';
import { generateCueMap } from '../services/cuemap.js';
import { createVisionNarrator, createMusicGenerator } from '../providers/registry.js';
import type { JobQueue } from './queue.js';

export async function handleAnalyzeJob(
  jobId: string,
  assetId: string,
  data: Record<string, unknown>,
  queue: JobQueue,
): Promise<void> {
  const videoPath = storage.filePath(assetId, 'original');
  const assetDir = storage.assetDir(assetId);

  try {
    // Step 1: Probe
    await queue.updateStatus(jobId, { stage: 'extracting_frames', progress: 0.1, message: 'Probing video...' });
    const probeResult = await probe(videoPath);
    const videoMeta = probeToVideoMeta(probeResult);

    // Step 2: Extract frames
    await queue.updateStatus(jobId, { stage: 'extracting_frames', progress: 0.2, message: 'Extracting frames...' });
    const framesDir = path.join(assetDir, 'frames');
    const framePaths = await extractFrames(videoPath, framesDir, 2);

    // Step 3: Scene detection
    await queue.updateStatus(jobId, { stage: 'detecting_scenes', progress: 0.3, message: 'Detecting scene cuts...' });
    const rawCuts = await detectSceneCuts(videoPath);
    const scenes = mergeSceneCuts(rawCuts, probeResult.durationMs);

    // Step 4: Motion analysis
    await queue.updateStatus(jobId, { stage: 'analyzing_motion', progress: 0.4, message: 'Analyzing motion...' });
    const motion = await computeMotionIntensity(videoPath);
    const motionPeaks = detectMotionPeaks(motion);
    const camera = classifyCameraMotion(motion);

    // Step 5: Rhythm estimation
    await queue.updateStatus(jobId, { stage: 'estimating_rhythm', progress: 0.5, message: 'Estimating rhythm...' });
    const rhythm = estimateRhythm(motion, motionPeaks, scenes, probeResult.durationMs);

    // Step 6: Narrative analysis
    await queue.updateStatus(jobId, { stage: 'narrating', progress: 0.6, message: 'Analyzing narrative...' });
    const narrator = createVisionNarrator();
    const narrative = await narrator.analyze(framePaths, {
      durationMs: probeResult.durationMs,
      video: videoMeta,
      scenes,
    });

    // Step 7: Key moments
    const keyMoments = aggregateKeyMoments(scenes, motionPeaks, probeResult.durationMs);

    // Merge narrative beat sheet into key moments
    for (const beat of narrative.beatSheet) {
      if (beat.moodShift) {
        keyMoments.push({ tMs: beat.tMs, reason: `narrative: ${beat.label}`, weight: 0.7 });
      }
    }
    keyMoments.sort((a, b) => a.tMs - b.tMs);

    // Build full analysis
    const analysis: Analysis = {
      assetId,
      durationMs: probeResult.durationMs,
      fpsUsed: 2,
      video: videoMeta,
      scenes,
      motion,
      motionPeaks,
      camera,
      rhythm,
      narrative,
      keyMoments,
    };

    await storage.writeJson(assetId, 'analysis.json', analysis);

    await queue.updateStatus(jobId, {
      stage: 'complete',
      progress: 1,
      message: 'Analysis complete',
    });
  } catch (err: any) {
    console.error(`[job:analyze] ${jobId} failed:`, err);
    await queue.updateStatus(jobId, {
      stage: 'failed',
      progress: 0,
      message: 'Analysis failed',
      error: err.message || String(err),
    });
  }
}

export async function handleGenerateJob(
  jobId: string,
  assetId: string,
  data: Record<string, unknown>,
  queue: JobQueue,
): Promise<void> {
  const assetDir = storage.assetDir(assetId);

  try {
    // Load analysis
    await queue.updateStatus(jobId, { stage: 'generating_cuemap', progress: 0.1, message: 'Loading analysis...' });
    const analysis = await storage.readJson<Analysis>(assetId, 'analysis.json');

    // Generate cue-map
    await queue.updateStatus(jobId, { stage: 'generating_cuemap', progress: 0.2, message: 'Generating cue-map...' });
    const cueMap = generateCueMap(analysis);
    await storage.writeJson(assetId, 'cuemap.json', cueMap);

    // Generate music
    await queue.updateStatus(jobId, { stage: 'generating_music', progress: 0.4, message: 'Generating music variants...' });
    const generator = createMusicGenerator();
    const variants = await generator.generateVariants({
      analysis,
      cueMap,
      moodNote: data.moodNote as string | undefined,
      assetDir,
    });

    // Save variant metadata
    await queue.updateStatus(jobId, { stage: 'rendering_audio', progress: 0.9, message: 'Finalizing...' });
    await storage.writeJson(assetId, 'variants.json', variants);

    await queue.updateStatus(jobId, {
      stage: 'complete',
      progress: 1,
      message: 'Generation complete',
      variants,
    } as any);
  } catch (err: any) {
    console.error(`[job:generate] ${jobId} failed:`, err);
    await queue.updateStatus(jobId, {
      stage: 'failed',
      progress: 0,
      message: 'Generation failed',
      error: err.message || String(err),
    });
  }
}
