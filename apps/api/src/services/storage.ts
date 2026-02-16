import fs from 'node:fs/promises';
import { existsSync, createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

/** Storage abstraction — filesystem for MVP, swap to S3 later. */
export class Storage {
  private root: string;

  constructor(root?: string) {
    this.root = root || config.storageRoot;
  }

  assetDir(assetId: string): string {
    return path.join(this.root, 'assets', assetId);
  }

  async ensureAssetDir(assetId: string): Promise<string> {
    const dir = this.assetDir(assetId);
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }

  async writeFile(assetId: string, filename: string, data: Buffer | string): Promise<string> {
    const dir = await this.ensureAssetDir(assetId);
    const filePath = path.join(dir, filename);
    await fs.writeFile(filePath, data);
    return filePath;
  }

  async readFile(assetId: string, filename: string): Promise<Buffer> {
    const filePath = path.join(this.assetDir(assetId), filename);
    return fs.readFile(filePath);
  }

  async readJson<T>(assetId: string, filename: string): Promise<T> {
    const data = await this.readFile(assetId, filename);
    return JSON.parse(data.toString('utf-8'));
  }

  async writeJson(assetId: string, filename: string, obj: unknown): Promise<string> {
    return this.writeFile(assetId, filename, JSON.stringify(obj, null, 2));
  }

  filePath(assetId: string, filename: string): string {
    return path.join(this.assetDir(assetId), filename);
  }

  exists(assetId: string, filename: string): boolean {
    return existsSync(this.filePath(assetId, filename));
  }

  stat(assetId: string, filename: string) {
    return statSync(this.filePath(assetId, filename));
  }

  createReadStream(assetId: string, filename: string, opts?: { start?: number; end?: number }) {
    return createReadStream(this.filePath(assetId, filename), opts);
  }

  async listDir(assetId: string, subdir?: string): Promise<string[]> {
    const dir = subdir ? path.join(this.assetDir(assetId), subdir) : this.assetDir(assetId);
    if (!existsSync(dir)) return [];
    return fs.readdir(dir);
  }

  async ensureSubDir(assetId: string, subdir: string): Promise<string> {
    const dir = path.join(this.assetDir(assetId), subdir);
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }
}

export const storage = new Storage();
