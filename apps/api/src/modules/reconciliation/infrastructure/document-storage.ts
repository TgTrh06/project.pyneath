import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Inject, Injectable } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'node:crypto';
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
  private readonly s3Config?: {
    endpoint: string;
    publicEndpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    forcePathStyle: boolean;
  };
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
      this.s3Config = {
        endpoint: config.S3_ENDPOINT.replace(/\/+$/, ''),
        publicEndpoint: (config.S3_PUBLIC_ENDPOINT ?? config.S3_ENDPOINT).replace(/\/+$/, ''),
        region: config.S3_REGION || 'us-east-1',
        accessKeyId: config.S3_ACCESS_KEY_ID,
        secretAccessKey: config.S3_SECRET_ACCESS_KEY,
        forcePathStyle: config.S3_FORCE_PATH_STYLE === 'true',
      };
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

  /**
   * Zero-dependency AWS SigV4 presigned PUT URL generator for MinIO/S3.
   * Rewrites internal endpoint to S3_PUBLIC_ENDPOINT so browsers can upload directly.
   */
  presignPutObject(input: {
    storageKey: string;
    mimeType: string;
    expiresSec?: number;
  }): { uploadUrl: string; storageBackend: 's3' | 'local'; expiresInSec: number; method: 'PUT' } | null {
    if (!this.s3Config || !this.s3Bucket) return null;
    const expiresInSec = Math.max(60, Math.min(3600, Math.floor(input.expiresSec ?? 600)));
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = this.s3Config.region === 'auto' ? 'us-east-1' : this.s3Config.region;
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const baseUrl = new URL(this.s3Config.publicEndpoint);
    const encodedKey = input.storageKey
      .split('/')
      .map(seg => encodeURIComponent(seg))
      .join('/');

    let host = baseUrl.host;
    let canonicalUri = baseUrl.pathname.replace(/\/+$/, '');
    if (this.s3Config.forcePathStyle) {
      canonicalUri = `${canonicalUri}/${encodeURIComponent(this.s3Bucket)}/${encodedKey}`.replace(/\/+/g, '/');
    } else {
      host = `${this.s3Bucket}.${baseUrl.host}`;
      canonicalUri = `${canonicalUri}/${encodedKey}`.replace(/\/+/g, '/');
    }

    const rfc3986 = (s: string) =>
      encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

    const params: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${this.s3Config.accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(expiresInSec)],
      ['X-Amz-SignedHeaders', 'content-type;host'],
    ];
    params.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const canonicalQuery = params.map(([k, v]) => `${rfc3986(k)}=${rfc3986(v)}`).join('&');
    const canonicalHeaders = `content-type:${input.mimeType.trim()}\nhost:${host}\n`;
    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQuery,
      canonicalHeaders,
      'content-type;host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const hmac = (key: Buffer | string, data: string) => createHmac('sha256', key).update(data).digest();
    const kDate = hmac(`AWS4${this.s3Config.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, region);
    const kService = hmac(kRegion, service);
    const kSigning = hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const uploadUrl = `${baseUrl.protocol}//${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
    return { uploadUrl, storageBackend: 's3', expiresInSec, method: 'PUT' };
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
