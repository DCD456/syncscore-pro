// ── Core domain types for SyncScore Pro ──

export interface VideoMeta {
  width: number;
  height: number;
  codec: string;
  avgFps: number;
}

export interface Scene {
  id: string;
  startMs: number;
  endMs: number;
  confidence: number;
  summary?: string;
}

export interface MotionSample {
  tMs: number;
  intensity: number; // 0..1
}

export interface MotionPeak {
  tMs: number;
  intensity: number;
  type: 'impact' | 'ramp';
}

export interface CameraSegment {
  tMs: number;
  mode: 'static' | 'handheld' | 'pan' | 'zoom';
  confidence: number;
}

export interface RhythmAnalysis {
  suggestedBpm: [number, number]; // [min, max]
  bestBpm: number;
  beatGridConfidence: number;
  downbeatCandidates: number[]; // tMs[]
}

export interface NarrativeArcSegment {
  startMs: number;
  endMs: number;
  label: string;
  valence: number; // -1..1
  arousal: number; // 0..1
}

export interface BeatSheetEntry {
  tMs: number;
  label: string;
  whatHappens: string;
  moodShift?: string;
}

export interface StyleHint {
  tag: string;
  weight: number; // 0..1
}

export interface InstrumentationHint {
  instrument: string;
  weight: number; // 0..1
}

export interface NarrativeInsights {
  logline: string;
  setting: string;
  characters?: string[];
  overallMood: string;
  arc: NarrativeArcSegment[];
  beatSheet: BeatSheetEntry[];
  styleHints: StyleHint[];
  instrumentationHints: InstrumentationHint[];
  doNotDo: string[];
}

export interface KeyMoment {
  tMs: number;
  reason: string;
  weight: number; // 0..1
}

export interface Analysis {
  assetId: string;
  durationMs: number;
  fpsUsed: number;
  video: VideoMeta;
  scenes: Scene[];
  motion: MotionSample[];
  motionPeaks: MotionPeak[];
  camera: CameraSegment[];
  rhythm: RhythmAnalysis;
  narrative: NarrativeInsights;
  keyMoments: KeyMoment[];
}

// ── Cue-map types ──

export interface Beat {
  index: number;
  tMs: number;
  isDownbeat: boolean;
}

export interface BeatGrid {
  t0Ms: number;
  bpm: number;
  beats: Beat[];
}

export interface CueSection {
  name: string;
  startMs: number;
  endMs: number;
  energy: number; // 0..1
  texture: string;
  notes: string;
}

export interface CueHit {
  tMs: number;
  type: 'stinger' | 'accent' | 'impact';
  strength: number; // 0..1
  notes: string;
}

export interface CueTransition {
  tMs: number;
  type: 'riser' | 'drop' | 'filterSweep';
  intensity: number; // 0..1
}

export interface ChordProgression {
  startMs: number;
  endMs: number;
  romanNumerals: string[];
}

export interface HarmonyPlan {
  key: string;
  mode: 'major' | 'minor' | 'dorian' | 'mixolydian';
  progressions: ChordProgression[];
}

export interface MotifEntry {
  startMs: number;
  endMs: number;
  motifId: string;
  variation: string;
}

export interface MixAutomationPoint {
  tMs: number;
  param: 'density' | 'brightness' | 'bass' | 'reverb';
  value: number; // 0..1
}

export interface CueMap {
  bpm: number;
  timeSignature: '4/4' | '3/4';
  beatGrid: BeatGrid;
  sections: CueSection[];
  hits: CueHit[];
  transitions: CueTransition[];
  harmonyPlan: HarmonyPlan;
  motifPlan: MotifEntry[];
  mixAutomation: MixAutomationPoint[];
}

// ── Variant & Job types ──

export interface VariantMeta {
  variantId: string;
  label: string;
  style: string;
  tags: string[];
  bpm: number;
  key: string;
  durationMs: number;
  wavPath: string;
  mp3Path: string;
  cueMapPath: string;
}

export type JobStage =
  | 'queued'
  | 'extracting_frames'
  | 'analyzing_motion'
  | 'detecting_scenes'
  | 'estimating_rhythm'
  | 'narrating'
  | 'generating_cuemap'
  | 'generating_music'
  | 'rendering_audio'
  | 'complete'
  | 'failed';

export interface JobStatus {
  jobId: string;
  assetId: string;
  stage: JobStage;
  progress: number; // 0..1
  message: string;
  startedAt: string; // ISO
  updatedAt: string; // ISO
  error?: string;
  variants?: VariantMeta[];
}

// ── API payload types ──

export interface UploadResponse {
  assetId: string;
  durationMs: number;
  video: VideoMeta;
}

export interface AnalyzeRequest {
  moodNote?: string;
  bpmRange?: [number, number];
  intensitySensitivity?: number; // 0..1
  styleTags?: string[];
}

export interface AnalyzeResponse {
  jobId: string;
  assetId: string;
}

export interface GenerateRequest {
  moodNote?: string;
}

export interface GenerateResponse {
  jobId: string;
  assetId: string;
}
