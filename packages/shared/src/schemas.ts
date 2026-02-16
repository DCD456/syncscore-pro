import { z } from 'zod';

// ── API Request Schemas ──

export const AnalyzeRequestSchema = z.object({
  moodNote: z.string().max(500).optional(),
  bpmRange: z.tuple([z.number().min(40).max(220), z.number().min(40).max(220)]).optional(),
  intensitySensitivity: z.number().min(0).max(1).optional(),
  styleTags: z.array(z.string().max(50)).max(10).optional(),
});

export const GenerateRequestSchema = z.object({
  moodNote: z.string().max(500).optional(),
});

// ── Analysis Sub-schemas ──

export const VideoMetaSchema = z.object({
  width: z.number(),
  height: z.number(),
  codec: z.string(),
  avgFps: z.number(),
});

export const SceneSchema = z.object({
  id: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  confidence: z.number(),
  summary: z.string().optional(),
});

export const MotionSampleSchema = z.object({
  tMs: z.number(),
  intensity: z.number().min(0).max(1),
});

export const MotionPeakSchema = z.object({
  tMs: z.number(),
  intensity: z.number(),
  type: z.enum(['impact', 'ramp']),
});

export const CameraSegmentSchema = z.object({
  tMs: z.number(),
  mode: z.enum(['static', 'handheld', 'pan', 'zoom']),
  confidence: z.number(),
});

export const RhythmAnalysisSchema = z.object({
  suggestedBpm: z.tuple([z.number(), z.number()]),
  bestBpm: z.number(),
  beatGridConfidence: z.number(),
  downbeatCandidates: z.array(z.number()),
});

export const NarrativeArcSegmentSchema = z.object({
  startMs: z.number(),
  endMs: z.number(),
  label: z.string(),
  valence: z.number(),
  arousal: z.number(),
});

export const BeatSheetEntrySchema = z.object({
  tMs: z.number(),
  label: z.string(),
  whatHappens: z.string(),
  moodShift: z.string().optional(),
});

export const StyleHintSchema = z.object({
  tag: z.string(),
  weight: z.number(),
});

export const InstrumentationHintSchema = z.object({
  instrument: z.string(),
  weight: z.number(),
});

export const NarrativeInsightsSchema = z.object({
  logline: z.string(),
  setting: z.string(),
  characters: z.array(z.string()).optional(),
  overallMood: z.string(),
  arc: z.array(NarrativeArcSegmentSchema),
  beatSheet: z.array(BeatSheetEntrySchema),
  styleHints: z.array(StyleHintSchema),
  instrumentationHints: z.array(InstrumentationHintSchema),
  doNotDo: z.array(z.string()),
});

export const KeyMomentSchema = z.object({
  tMs: z.number(),
  reason: z.string(),
  weight: z.number(),
});

export const AnalysisSchema = z.object({
  assetId: z.string(),
  durationMs: z.number(),
  fpsUsed: z.number(),
  video: VideoMetaSchema,
  scenes: z.array(SceneSchema),
  motion: z.array(MotionSampleSchema),
  motionPeaks: z.array(MotionPeakSchema),
  camera: z.array(CameraSegmentSchema),
  rhythm: RhythmAnalysisSchema,
  narrative: NarrativeInsightsSchema,
  keyMoments: z.array(KeyMomentSchema),
});

// ── CueMap Schemas ──

export const BeatSchema = z.object({
  index: z.number(),
  tMs: z.number(),
  isDownbeat: z.boolean(),
});

export const BeatGridSchema = z.object({
  t0Ms: z.number(),
  bpm: z.number(),
  beats: z.array(BeatSchema),
});

export const CueSectionSchema = z.object({
  name: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  energy: z.number(),
  texture: z.string(),
  notes: z.string(),
});

export const CueHitSchema = z.object({
  tMs: z.number(),
  type: z.enum(['stinger', 'accent', 'impact']),
  strength: z.number(),
  notes: z.string(),
});

export const CueTransitionSchema = z.object({
  tMs: z.number(),
  type: z.enum(['riser', 'drop', 'filterSweep']),
  intensity: z.number(),
});

export const ChordProgressionSchema = z.object({
  startMs: z.number(),
  endMs: z.number(),
  romanNumerals: z.array(z.string()),
});

export const HarmonyPlanSchema = z.object({
  key: z.string(),
  mode: z.enum(['major', 'minor', 'dorian', 'mixolydian']),
  progressions: z.array(ChordProgressionSchema),
});

export const MotifEntrySchema = z.object({
  startMs: z.number(),
  endMs: z.number(),
  motifId: z.string(),
  variation: z.string(),
});

export const MixAutomationPointSchema = z.object({
  tMs: z.number(),
  param: z.enum(['density', 'brightness', 'bass', 'reverb']),
  value: z.number(),
});

export const CueMapSchema = z.object({
  bpm: z.number(),
  timeSignature: z.enum(['4/4', '3/4']),
  beatGrid: BeatGridSchema,
  sections: z.array(CueSectionSchema),
  hits: z.array(CueHitSchema),
  transitions: z.array(CueTransitionSchema),
  harmonyPlan: HarmonyPlanSchema,
  motifPlan: z.array(MotifEntrySchema),
  mixAutomation: z.array(MixAutomationPointSchema),
});

// ── Job Status Schema ──

export const JobStatusSchema = z.object({
  jobId: z.string(),
  assetId: z.string(),
  stage: z.enum([
    'queued',
    'extracting_frames',
    'analyzing_motion',
    'detecting_scenes',
    'estimating_rhythm',
    'narrating',
    'generating_cuemap',
    'generating_music',
    'rendering_audio',
    'complete',
    'failed',
  ]),
  progress: z.number().min(0).max(1),
  message: z.string(),
  startedAt: z.string(),
  updatedAt: z.string(),
  error: z.string().optional(),
});

// ── Variant Meta Schema ──

export const VariantMetaSchema = z.object({
  variantId: z.string(),
  label: z.string(),
  style: z.string(),
  tags: z.array(z.string()),
  bpm: z.number(),
  key: z.string(),
  durationMs: z.number(),
  wavPath: z.string(),
  mp3Path: z.string(),
  cueMapPath: z.string(),
});

// ── Upload Response Schema ──

export const UploadResponseSchema = z.object({
  assetId: z.string(),
  durationMs: z.number(),
  video: VideoMetaSchema,
});
