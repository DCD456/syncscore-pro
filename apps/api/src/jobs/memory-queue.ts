import type { JobStatus } from '@syncscore/shared';
import type { JobQueue } from './queue.js';
import { createJobStatus } from './queue.js';
import { handleAnalyzeJob, handleGenerateJob } from './handlers.js';

/**
 * In-memory job queue — no Redis required.
 * Jobs run as async tasks in the current process.
 */
export class MemoryQueue implements JobQueue {
  private jobs = new Map<string, JobStatus>();
  private running = new Set<string>();

  async enqueue(
    jobId: string,
    assetId: string,
    type: 'analyze' | 'generate',
    data: Record<string, unknown>,
  ): Promise<void> {
    const status = createJobStatus(jobId, assetId);
    this.jobs.set(jobId, status);

    // Run asynchronously (fire and forget)
    this.running.add(jobId);
    setImmediate(async () => {
      try {
        if (type === 'analyze') {
          await handleAnalyzeJob(jobId, assetId, data, this);
        } else {
          await handleGenerateJob(jobId, assetId, data, this);
        }
      } catch (err) {
        console.error(`[memory-queue] Job ${jobId} unhandled error:`, err);
      } finally {
        this.running.delete(jobId);
      }
    });
  }

  async getStatus(jobId: string): Promise<JobStatus | null> {
    return this.jobs.get(jobId) || null;
  }

  async updateStatus(jobId: string, update: Partial<JobStatus>): Promise<void> {
    const existing = this.jobs.get(jobId);
    if (!existing) return;
    Object.assign(existing, update, { updatedAt: new Date().toISOString() });
  }

  async shutdown(): Promise<void> {
    // Nothing to close for in-memory queue
  }
}
