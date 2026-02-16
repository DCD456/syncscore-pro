import type { FastifyInstance } from 'fastify';
import { storage } from '../services/storage.js';
import mime from 'mime-types';

export async function audioRoutes(app: FastifyInstance) {
  // Stream audio with Range request support
  app.get<{ Params: { assetId: string; variantId: string }; Querystring: { format?: string } }>(
    '/api/audio/:assetId/:variantId',
    async (request, reply) => {
      const { assetId, variantId } = request.params;
      const format = request.query.format || 'mp3';

      const filename = `audio/${variantId}.${format}`;

      if (!storage.exists(assetId, filename)) {
        return reply.status(404).send({ error: 'Audio file not found' });
      }

      const stat = storage.stat(assetId, filename);
      const contentType = format === 'wav' ? 'audio/wav' : 'audio/mpeg';
      const range = request.headers.range;

      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
        const chunksize = end - start + 1;

        const stream = storage.createReadStream(assetId, filename, { start, end });
        return reply
          .status(206)
          .header('Content-Range', `bytes ${start}-${end}/${stat.size}`)
          .header('Accept-Ranges', 'bytes')
          .header('Content-Length', chunksize)
          .header('Content-Type', contentType)
          .send(stream);
      }

      const stream = storage.createReadStream(assetId, filename);
      return reply
        .header('Content-Length', stat.size)
        .header('Content-Type', contentType)
        .header('Accept-Ranges', 'bytes')
        .send(stream);
    },
  );
}
