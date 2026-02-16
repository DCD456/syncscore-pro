import type { NarrativeInsights, VideoMeta, Scene } from '@syncscore/shared';

export interface NarratorMetadata {
  durationMs: number;
  video: VideoMeta;
  scenes: Scene[];
}

export interface VisionNarrator {
  name: string;
  analyze(framePaths: string[], metadata: NarratorMetadata): Promise<NarrativeInsights>;
}
