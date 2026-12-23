import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { basename, dirname, resolve, sep } from 'node:path';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { DocumentStoragePort, StoredObject } from '../application/reconciliation.ports';

function sanitizeFilename(filename: string): string {
  const clean = basename(filename).replace(/[^A-Za-z0-9._-]/g, '_');
  return clean || 'document.bin';
}

@Injectable()
export class HybridDocumentStorage implements DocumentStoragePort {
  private readonly s3Client?: S3Client;
  private readonly s3Bucket?: string;
  private readonly localRoot: string;

  constructor(@Inject(API_CONFIG) config: ApiConfig) {
    this.localRoot = resolve(config.LOCAL_STORAGE_DIR);
    if (
      config.S3_ENDPOINT &&
      config.S3_BUCKET &&
      config.S3_ACCESS_KEY_ID &&
      config.S3_SECRET_ACCESS_KEY
    ) {
      this.s3Bucket = config.S3_BUCKET;
      this.s3Client = new S3Client({
        endpoint: config.S3_ENDPOINT,
        region: config.S3_REGION || 'auto',
        forcePathStyle: config.S3_FORCE_PATH_STYLE === 'true',
        credentials: {
          accessKeyId: config.S3_ACCESS_KEY_ID,
          secretAccessKey: config.S3_SECRET_ACCESS_KEY,
        },
      });
    }
  }

  isS3Enabled(): boolean {
    return Boolean(this.s3Client && this.s3Bucket);
  }

  private resolveLocalPath(storageKey: string): string {
    const normalized = storageKey.replace(/^\/+/, '');
    const target = resolve(this.localRoot, normalized);
    if (!target.startsWith(this.localRoot + sep) && target !== this.localRoot) {
      throw new BusinessError('FORBIDDEN');
    }
    return target;
  }

  planObject(input:{organizationId:string;bundleId:string;filename:string;content:Buffer}):StoredObject{
    return {sha256:createHash('sha256').update(input.content).digest('hex'),storageKey:`${input.organizationId}/${input.bundleId}/${randomUUID()}-${sanitizeFilename(input.filename)}`,storageBackend:this.s3Client&&this.s3Bucket?'s3':'local',byteSize:input.content.byteLength};
  }

  async putObject(input: {
    organizationId: string;
    bundleId: string;
    filename: string;
    mimeType: string;
    content: Buffer;
    storageKey?: string;
  }): Promise<StoredObject> {
    const planned=this.planObject(input),sha256=planned.sha256,storageKey=input.storageKey??planned.storageKey;
    if(!storageKey.startsWith(`${input.organizationId}/${input.bundleId}/`))throw new BusinessError('FORBIDDEN');

    if (this.s3Client && this.s3Bucket) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Bucket,
          Key: storageKey,
          Body: input.content,
          ContentType: input.mimeType,
          Metadata: { sha256 },
        }),
      );
      return {
        storageKey,
        storageBackend: 's3',
        sha256,
        byteSize: input.content.byteLength,
      };
    }

    const filePath = this.resolveLocalPath(storageKey);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, input.content);
    return {
      storageKey,
      storageBackend: 'local',
      sha256,
      byteSize: input.content.byteLength,
    };
  }

  async deleteObject(storageKey:string,storageBackend:'s3'|'local'):Promise<void> {
    if(storageBackend==='s3') {
      if(!this.s3Client||!this.s3Bucket)throw new BusinessError('NOT_FOUND');
      await this.s3Client.send(new DeleteObjectCommand({Bucket:this.s3Bucket,Key:storageKey}));
    } else await rm(this.resolveLocalPath(storageKey),{force:true});
  }

  async getObject(storageKey: string, storageBackend: 's3' | 'local'): Promise<Buffer> {
    if (storageBackend === 's3') {
      if (!this.s3Client || !this.s3Bucket) throw new BusinessError('NOT_FOUND');
      const output = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.s3Bucket,
          Key: storageKey,
        }),
      );
      if (!output.Body) throw new BusinessError('NOT_FOUND');
      const bytes = await output.Body.transformToByteArray();
      return Buffer.from(bytes);
    }

    const filePath = this.resolveLocalPath(storageKey);
    try {
      return await readFile(filePath);
    } catch {
      throw new BusinessError('NOT_FOUND');
    }
  }
}
