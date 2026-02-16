import type { FastifyInstance } from 'fastify';
import { storage } from '../services/storage.js';
import type { VariantMeta } from '@syncscore/shared';

export async function assetRoutes(app: FastifyInstance) {
  // Get asset metadata + analysis + variants info
  app.get<{ Params: { assetId: string } }>('/api/asset/:assetId', async (request, reply) => {
    const { assetId } = request.params;

    if (!storage.exists(assetId, 'meta.json')) {
      return reply.status(404).send({ error: 'Asset not found' });
    }

    const meta = await storage.readJson(assetId, 'meta.json');
    const analysis = storage.exists(assetId, 'analysis.json')
      ? await storage.readJson(assetId, 'analysis.json')
      : null;
    const variants: VariantMeta[] | null = storage.exists(assetId, 'variants.json')
      ? await storage.readJson(assetId, 'variants.json')
      : null;

    return reply.send({ meta, analysis, variants });
  });

  // Serve the original video file for preview
  app.get<{ Params: { assetId: string } }>('/api/asset/:assetId/video', async (request, reply) => {
    const { assetId } = request.params;

    if (!storage.exists(assetId, 'original')) {
      return reply.status(404).send({ error: 'Asset not found' });
    }

    const stat = storage.stat(assetId, 'original');
    const range = request.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunksize = end - start + 1;

      const stream = storage.createReadStream(assetId, 'original', { start, end });
      return reply
        .status(206)
        .header('Content-Range', `bytes ${start}-${end}/${stat.size}`)
        .header('Accept-Ranges', 'bytes')
        .header('Content-Length', chunksize)
        .header('Content-Type', 'video/mp4')
        .send(stream);
    }

    const stream = storage.createReadStream(assetId, 'original');
    return reply
      .header('Content-Length', stat.size)
      .header('Content-Type', 'video/mp4')
      .header('Accept-Ranges', 'bytes')
      .send(stream);
  });
}
