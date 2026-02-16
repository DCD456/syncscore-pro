import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { config } from '../config.js';
import { storage } from '../services/storage.js';
import { probe, probeToVideoMeta } from '../services/ffmpeg.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

const SUPPORTED_TYPES = new Set([
  'video/mp4', 'video/quicktime', 'video/webm',
  'video/x-msvideo', 'video/x-matroska',
]);

const SUPPORTED_EXTENSIONS = new Set([
  '.mp4', '.mov', '.webm', '.avi', '.mkv',
]);

export async function uploadRoutes(app: FastifyInstance) {
  app.post('/api/upload', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: 'No file uploaded' });
    }

    // Validate file type
    const ext = path.extname(data.filename || '').toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext) && !SUPPORTED_TYPES.has(data.mimetype)) {
      return reply.status(400).send({
        error: `Unsupported file type. Accepted: ${[...SUPPORTED_EXTENSIONS].join(', ')}`,
      });
    }

    const assetId = nanoid(12);
    const assetDir = await storage.ensureAssetDir(assetId);

    // Determine extension from original filename
    const storedName = 'original' + (ext || '.mp4');
    const filePath = path.join(assetDir, 'original');

    // Stream file to disk
    const writeStream = createWriteStream(filePath);
    await pipeline(data.file, writeStream);

    // Check file size
    const stat = await fs.stat(filePath);
    if (stat.size > config.maxUploadBytes) {
      await fs.rm(assetDir, { recursive: true });
      return reply.status(413).send({
        error: `File too large. Maximum: ${Math.round(config.maxUploadBytes / 1024 / 1024)}MB`,
      });
    }

    // Probe video
    let probeResult;
    try {
      probeResult = await probe(filePath);
    } catch (err) {
      await fs.rm(assetDir, { recursive: true });
      return reply.status(400).send({ error: 'Could not read video file. Ensure it is a valid video.' });
    }

    // Enforce duration limit
    const maxMs = config.maxDurationSeconds * 1000;
    if (probeResult.durationMs > maxMs) {
      await fs.rm(assetDir, { recursive: true });
      return reply.status(400).send({
        error: `Video too long (${(probeResult.durationMs / 1000).toFixed(1)}s). Maximum: ${config.maxDurationSeconds}s`,
      });
    }

    // Save metadata
    const meta = {
      assetId,
      durationMs: probeResult.durationMs,
      video: probeToVideoMeta(probeResult),
      originalFilename: data.filename,
      uploadedAt: new Date().toISOString(),
    };
    await storage.writeJson(assetId, 'meta.json', meta);

    return reply.status(201).send({
      assetId,
      durationMs: probeResult.durationMs,
      video: meta.video,
    });
  });
}
