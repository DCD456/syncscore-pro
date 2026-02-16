import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import type { JobStatus } from '@syncscore/shared';
import type { JobQueue } from './queue.js';
import { createJobStatus } from './queue.js';
import { handleAnalyzeJob, handleGenerateJob } from './handlers.js';
import { config } from '../config.js';

/**
 * BullMQ-backed job queue with Redis persistence.
 */
export class BullMQQueue implements JobQueue {
  private queue: Queue;
  private worker: Worker;
  private connection: IORedis;
  private statuses = new Map<string, JobStatus>();

  constructor() {
    this.connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

    this.queue = new Queue('syncscore', { connection: this.connection });

    this.worker = new Worker('syncscore', async (job: Job) => {
      const { jobId, assetId, type, data } = job.data;
      if (type === 'analyze') {
        await handleAnalyzeJob(jobId, assetId, data, this);
      } else {
        await handleGenerateJob(jobId, assetId, data, this);
      }
    }, {
      connection: this.connection,
      concurrency: 2,
    });

    this.worker.on('failed', (job, err) => {
      console.error(`[bullmq] Job ${job?.id} failed:`, err);
    });
  }

  async enqueue(
    jobId: string,
    assetId: string,
    type: 'analyze' | 'generate',
    data: Record<string, unknown>,
  ): Promise<void> {
    const status = createJobStatus(jobId, assetId);
    this.statuses.set(jobId, status);

    await this.queue.add('process', {
      jobId,
      assetId,
      type,
      data,
    }, {
      jobId,
      removeOnComplete: 100,
      removeOnFail: 50,
    });
  }

  async getStatus(jobId: string): Promise<JobStatus | null> {
    return this.statuses.get(jobId) || null;
  }

  async updateStatus(jobId: string, update: Partial<JobStatus>): Promise<void> {
    const existing = this.statuses.get(jobId);
    if (!existing) return;
    Object.assign(existing, update, { updatedAt: new Date().toISOString() });
  }

  async shutdown(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
    await this.connection.quit();
  }
}
