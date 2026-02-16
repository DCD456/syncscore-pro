import type { FastifyInstance } from 'fastify';
import { storage } from '../services/storage.js';

export async function cuemapRoutes(app: FastifyInstance) {
  app.get<{ Params: { assetId: string; variantId: string } }>(
    '/api/cuemap/:assetId/:variantId',
    async (request, reply) => {
      const { assetId, variantId } = request.params;
      const filename = `audio/${variantId}_cuemap.json`;

      if (!storage.exists(assetId, filename)) {
        // Fall back to main cuemap
        if (storage.exists(assetId, 'cuemap.json')) {
          const data = await storage.readJson(assetId, 'cuemap.json');
          return reply.header('Content-Type', 'application/json').send(data);
        }
        return reply.status(404).send({ error: 'Cue-map not found' });
      }

      const data = await storage.readJson(assetId, filename);
      return reply.header('Content-Type', 'application/json').send(data);
    },
  );
}
