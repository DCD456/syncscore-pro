import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { GenerateRequestSchema } from '@syncscore/shared';
import { storage } from '../services/storage.js';
import type { JobQueue } from '../jobs/queue.js';

export async function generateRoutes(app: FastifyInstance, queue: JobQueue) {
  app.post<{ Params: { assetId: string } }>('/api/generate/:assetId', async (request, reply) => {
    const { assetId } = request.params;

    // Validate asset and analysis exist
    if (!storage.exists(assetId, 'original')) {
      return reply.status(404).send({ error: 'Asset not found' });
    }
    if (!storage.exists(assetId, 'analysis.json')) {
      return reply.status(400).send({ error: 'Analysis not complete. Run /api/analyze first.' });
    }

    const parseResult = GenerateRequestSchema.safeParse(request.body || {});
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parseResult.error.issues });
    }

    const jobId = nanoid(12);
    await queue.enqueue(jobId, assetId, 'generate', parseResult.data);

    return reply.status(202).send({ jobId, assetId });
  });
}
