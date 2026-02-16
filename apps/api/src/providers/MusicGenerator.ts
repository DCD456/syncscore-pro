import type { Analysis, CueMap, VariantMeta } from '@syncscore/shared';

export interface GenerationContext {
  analysis: Analysis;
  cueMap: CueMap;
  moodNote?: string;
  assetDir: string;
}

export interface MusicGenerator {
  name: string;
  generateVariants(ctx: GenerationContext): Promise<VariantMeta[]>;
}
