import type { FastifyInstance } from 'fastify';
import type { JobQueue } from '../jobs/queue.js';

export async function statusRoutes(app: FastifyInstance, queue: JobQueue) {
  app.get<{ Params: { jobId: string } }>('/api/status/:jobId', async (request, reply) => {
    const { jobId } = request.params;
    const status = await queue.getStatus(jobId);

    if (!status) {
      return reply.status(404).send({ error: 'Job not found' });
    }

    return reply.send(status);
  });
}
