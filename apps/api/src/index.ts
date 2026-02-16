import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { config, useRedis } from './config.js';
import { uploadRoutes } from './routes/upload.js';
import { analyzeRoutes } from './routes/analyze.js';
import { generateRoutes } from './routes/generate.js';
import { statusRoutes } from './routes/status.js';
import { assetRoutes } from './routes/asset.js';
import { audioRoutes } from './routes/audio.js';
import { cuemapRoutes } from './routes/cuemap.js';
import { MemoryQueue } from './jobs/memory-queue.js';
import type { JobQueue } from './jobs/queue.js';

async function main() {
  const app = Fastify({
    logger: true,
    bodyLimit: config.maxUploadBytes,
  });

  // Plugins
  await app.register(cors, { origin: true });
  await app.register(multipart, {
    limits: {
      fileSize: config.maxUploadBytes,
    },
  });

  // Job queue
  let queue: JobQueue;

  if (useRedis()) {
    console.log('[server] Using BullMQ with Redis');
    const { BullMQQueue } = await import('./jobs/bullmq-queue.js');
    queue = new BullMQQueue();
  } else {
    console.log('[server] Using in-memory job queue (set REDIS_URL for BullMQ)');
    queue = new MemoryQueue();
  }

  // Routes
  await uploadRoutes(app);
  await analyzeRoutes(app, queue);
  await generateRoutes(app, queue);
  await statusRoutes(app, queue);
  await assetRoutes(app);
  await audioRoutes(app);
  await cuemapRoutes(app);

  // Health check
  app.get('/api/health', async () => ({ status: 'ok', provider: { vision: config.visionProvider, music: config.musicProvider } }));

  // Graceful shutdown
  const shutdown = async () => {
    console.log('[server] Shutting down...');
    await queue.shutdown();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Start
  await app.listen({ port: config.port, host: config.host });
  console.log(`[server] SyncScore Pro API running on http://${config.host}:${config.port}`);
  console.log(`[server] Vision: ${config.visionProvider}, Music: ${config.musicProvider}`);
}

main().catch((err) => {
  console.error('[server] Fatal error:', err);
  process.exit(1);
});
