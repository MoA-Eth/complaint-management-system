import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

/** Storage keys are generated here, so anything else is refused (no path tricks). */
const KEY = /^evidence\/\d{4}\/[0-9a-f-]{36}$/;

export interface StoredFile {
  storageKey: string;
  sha256: string;
}

/**
 * Evidence files on disk, under UPLOAD_DIR (a private Docker volume). Files are stored under
 * random names with no extension and are never served directly: staff download them through the
 * API, which checks access and writes the audit log.
 */
@Injectable()
export class EvidenceStore implements OnModuleInit {
  private readonly root: string;

  constructor(config: ConfigService<Env, true>) {
    this.root = resolve(config.get('UPLOAD_DIR', { infer: true }));
  }

  async onModuleInit(): Promise<void> {
    await mkdir(join(this.root, 'evidence'), { recursive: true, mode: 0o700 });
  }

  async save(bytes: Buffer, now = new Date()): Promise<StoredFile> {
    const storageKey = `evidence/${now.getUTCFullYear()}/${randomUUID()}`;
    const path = this.pathOf(storageKey);
    await mkdir(join(path, '..'), { recursive: true, mode: 0o700 });
    // "wx": never overwrite an existing file.
    await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
    return { storageKey, sha256: createHash('sha256').update(bytes).digest('hex') };
  }

  open(storageKey: string): ReadStream {
    return createReadStream(this.pathOf(storageKey));
  }

  /** Best effort: used to clean up after a submission that did not go through. */
  async remove(storageKey: string): Promise<void> {
    await rm(this.pathOf(storageKey), { force: true });
  }

  private pathOf(storageKey: string): string {
    if (!KEY.test(storageKey)) throw new Error(`Invalid storage key: ${storageKey}`);
    return join(this.root, storageKey);
  }
}
