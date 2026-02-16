import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { AnalyzeRequestSchema } from '@syncscore/shared';
import { storage } from '../services/storage.js';
import type { JobQueue } from '../jobs/queue.js';

export async function analyzeRoutes(app: FastifyInstance, queue: JobQueue) {
  app.post<{ Params: { assetId: string } }>('/api/analyze/:assetId', async (request, reply) => {
    const { assetId } = request.params;

    // Validate asset exists
    if (!storage.exists(assetId, 'original')) {
      return reply.status(404).send({ error: 'Asset not found' });
    }

    // Parse and validate body
    const parseResult = AnalyzeRequestSchema.safeParse(request.body || {});
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parseResult.error.issues });
    }

    const jobId = nanoid(12);
    await queue.enqueue(jobId, assetId, 'analyze', parseResult.data);

    return reply.status(202).send({ jobId, assetId });
  });
}
