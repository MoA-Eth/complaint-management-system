import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { clamdScan } from './clamav.js';
import {
  cleanFileName,
  detectEvidenceKind,
  FILE_TYPE_EXTENSIONS,
  FILE_TYPE_NAMES,
  type EvidenceKind,
  type FileType,
} from './evidence-files.js';

/** What the upload forms need to know; served to the browser. */
export interface UploadLimits {
  files: number;
  bytes: number;
  extensions: string[];
}

export interface UploadedFile {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export interface CheckedFile {
  originalName: string;
  kind: EvidenceKind;
  bytes: Buffer;
}

/**
 * The rules for files sent by complainants and staff (US-005): how many, how large and which
 * types, all configurable, and a virus scan with ClamAV when CLAMAV_HOST is set. A file is
 * stored only after it passes every check.
 */
@Injectable()
export class EvidencePolicy {
  private readonly logger = new Logger(EvidencePolicy.name);
  readonly limits: UploadLimits;
  private readonly allowed: ReadonlySet<FileType>;
  private readonly scanner: { host: string; port: number } | null;

  constructor(config: ConfigService<Env, true>) {
    const types = config.get('UPLOAD_FILE_TYPES', { infer: true });
    this.allowed = new Set(types);
    this.limits = {
      files: config.get('UPLOAD_MAX_FILES', { infer: true }),
      bytes: config.get('UPLOAD_MAX_FILE_MB', { infer: true }) * 1024 * 1024,
      extensions: types.flatMap((type) => FILE_TYPE_EXTENSIONS[type]),
    };
    const host = config.get('CLAMAV_HOST', { infer: true });
    this.scanner = host ? { host, port: config.get('CLAMAV_PORT', { infer: true }) } : null;
    if (!this.scanner) this.logger.warn('CLAMAV_HOST is not set: uploaded files are not scanned');
  }

  /** Checks the files; returns those that passed and a message for each that did not. */
  async check(files: UploadedFile[]): Promise<{ files: CheckedFile[]; errors: string[] }> {
    if (files.length > this.limits.files) {
      return { files: [], errors: [`Attach up to ${this.limits.files} files`] };
    }
    const typeList = [...this.allowed].map((type) => FILE_TYPE_NAMES[type]).join(', ');
    const megabytes = Math.round(this.limits.bytes / 1024 / 1024);
    const passed: CheckedFile[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const originalName = cleanFileName(file.originalname);
      const kind = file.size > 0 ? detectEvidenceKind(file.buffer, originalName) : null;
      if (file.size > this.limits.bytes) {
        errors.push(`${originalName} is larger than ${megabytes} MB`);
      } else if (!kind || !this.allowed.has(kind.type)) {
        errors.push(`${originalName} is empty or not one of these types: ${typeList}`);
      } else {
        passed.push({ originalName, kind, bytes: file.buffer });
      }
    }
    if (errors.length === 0) {
      for (const file of passed) {
        const found = await this.scan(file.bytes);
        if (found) {
          this.logger.warn(`Refused an upload: ClamAV found ${found}`);
          errors.push(`${file.originalName} was refused because it may contain a virus`);
        }
      }
    }
    return { files: errors.length === 0 ? passed : [], errors };
  }

  private async scan(bytes: Buffer): Promise<string | null> {
    if (!this.scanner) return null;
    try {
      return await clamdScan(this.scanner.host, this.scanner.port, bytes);
    } catch (error) {
      this.logger.error(
        `Virus scan failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        code: 'SCAN_UNAVAILABLE',
        message: 'Files cannot be checked for viruses right now. Try again in a few minutes.',
      });
    }
  }
}
