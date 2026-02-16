import type { JobStatus, JobStage } from '@syncscore/shared';

export interface JobQueue {
  enqueue(jobId: string, assetId: string, type: 'analyze' | 'generate', data: Record<string, unknown>): Promise<void>;
  getStatus(jobId: string): Promise<JobStatus | null>;
  updateStatus(jobId: string, update: Partial<JobStatus>): Promise<void>;
  shutdown(): Promise<void>;
}

export function createJobStatus(jobId: string, assetId: string): JobStatus {
  const now = new Date().toISOString();
  return {
    jobId,
    assetId,
    stage: 'queued',
    progress: 0,
    message: 'Queued',
    startedAt: now,
    updatedAt: now,
  };
}
