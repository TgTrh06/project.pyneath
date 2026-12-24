import { Inject, Injectable } from '@nestjs/common';
import { createHash, createHmac } from 'node:crypto';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import type { ExpensePresignPort, PresignPutResult } from '../application/expenses.ports';

@Injectable()
export class S3PresignAdapter implements ExpensePresignPort {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  presignPut(input: { storageKey: string; mimeType: string; expiresSec?: number }): PresignPutResult | null {
    if (
      !this.config.S3_ENDPOINT ||
      !this.config.S3_BUCKET ||
      !this.config.S3_ACCESS_KEY_ID ||
      !this.config.S3_SECRET_ACCESS_KEY
    ) {
      return null;
    }

    const expiresInSec = Math.max(60, Math.min(3600, Math.floor(input.expiresSec ?? 600)));
    const publicEndpoint = (this.config.S3_PUBLIC_ENDPOINT ?? this.config.S3_ENDPOINT).replace(/\/+$/, '');
    const forcePathStyle = this.config.S3_FORCE_PATH_STYLE === 'true';
    const region = this.config.S3_REGION === 'auto' ? 'us-east-1' : this.config.S3_REGION || 'us-east-1';
    const service = 's3';
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const baseUrl = new URL(publicEndpoint);
    const encodedKey = input.storageKey
      .split('/')
      .map(seg => encodeURIComponent(seg))
      .join('/');

    let host = baseUrl.host;
    let canonicalUri = baseUrl.pathname.replace(/\/+$/, '');
    if (forcePathStyle) {
      canonicalUri = `${canonicalUri}/${encodeURIComponent(this.config.S3_BUCKET)}/${encodedKey}`.replace(/\/+/g, '/');
    } else {
      host = `${this.config.S3_BUCKET}.${baseUrl.host}`;
      canonicalUri = `${canonicalUri}/${encodedKey}`.replace(/\/+/g, '/');
    }

    const rfc3986 = (s: string) =>
      encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

    const params: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${this.config.S3_ACCESS_KEY_ID}/${credentialScope}`],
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
    const kDate = hmac(`AWS4${this.config.S3_SECRET_ACCESS_KEY}`, dateStamp);
    const kRegion = hmac(kDate, region);
    const kService = hmac(kRegion, service);
    const kSigning = hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const uploadUrl = `${baseUrl.protocol}//${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
    return { uploadUrl, storageBackend: 's3', expiresInSec, method: 'PUT' };
  }
}
