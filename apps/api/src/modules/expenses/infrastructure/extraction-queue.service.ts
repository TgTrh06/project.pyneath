import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createConnection, type Socket } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import type { ExtractionQueuePort } from '../application/expenses.ports';

export interface ExtractionQueuePayload {
  organizationId: string;
  expenseId: string;
  invoiceId: string;
  jobId: string;
}

const REDIS_QUEUE_KEY = 'verune:expense:extraction_jobs';

export type ParsedRespFrame =
  | { kind: 'ok'; value: string | null; bytesConsumed: number }
  | { kind: 'error'; message: string; bytesConsumed: number };

const CRLF = Buffer.from('\r\n');

/**
 * Byte-accurate RESP2 single-frame parser. Returns `null` when the buffer does
 * not yet contain a complete frame (e.g. fragmented TCP chunks).
 */
export function parseRespResponse(buf: Buffer): ParsedRespFrame | null {
  if (buf.length < 3) return null;
  const lineEnd = buf.indexOf(CRLF);
  if (lineEnd === -1) return null;

  const prefix = buf[0];
  const header = buf.subarray(1, lineEnd).toString('utf8');
  const nextOffset = lineEnd + 2;

  if (prefix === 0x2b /* '+' */) {
    return { kind: 'ok', value: header, bytesConsumed: nextOffset };
  }
  if (prefix === 0x2d /* '-' */) {
    return { kind: 'error', message: header, bytesConsumed: nextOffset };
  }
  if (prefix === 0x3a /* ':' */) {
    return { kind: 'ok', value: header, bytesConsumed: nextOffset };
  }
  if (prefix === 0x24 /* '$' */) {
    const len = Number.parseInt(header, 10);
    if (!Number.isFinite(len) || String(len) !== header) {
      return { kind: 'error', message: `Malformed RESP bulk length: ${header}`, bytesConsumed: nextOffset };
    }
    if (len < 0) {
      return { kind: 'ok', value: null, bytesConsumed: nextOffset };
    }
    const payloadEnd = nextOffset + len;
    if (buf.length < payloadEnd + 2) return null;
    if (buf[payloadEnd] !== 0x0d || buf[payloadEnd + 1] !== 0x0a) {
      return { kind: 'error', message: 'Malformed RESP bulk terminator', bytesConsumed: payloadEnd + 2 };
    }
    return {
      kind: 'ok',
      value: buf.subarray(nextOffset, payloadEnd).toString('utf8'),
      bytesConsumed: payloadEnd + 2,
    };
  }

  return { kind: 'error', message: `Unsupported RESP prefix: ${String.fromCharCode(prefix)}`, bytesConsumed: nextOffset };
}

function encodeRespCommand(cmd: string[]): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${cmd.length}\r\n`, 'utf8')];
  for (const arg of cmd) {
    const argBuf = Buffer.from(arg, 'utf8');
    parts.push(Buffer.from(`$${argBuf.length}\r\n`, 'utf8'), argBuf, CRLF);
  }
  return Buffer.concat(parts);
}

function sendRespCommand(redisUrl: string, args: string[], timeoutMs = 2000): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const url = new URL(redisUrl);
    const isTls = url.protocol === 'rediss:';
    const host = url.hostname || '127.0.0.1';
    const port = Number(url.port || (isTls ? 6380 : 6379));
    const socket: Socket = isTls
      ? tlsConnect({ host, port, servername: host })
      : createConnection({ host, port });

    const hasAuth = Boolean(url.password);
    const authArgs = hasAuth
      ? url.username
        ? ['AUTH', decodeURIComponent(url.username), decodeURIComponent(url.password)]
        : ['AUTH', decodeURIComponent(url.password)]
      : null;

    let remainingReplies = authArgs ? 2 : 1;
    let settled = false;
    let buf = Buffer.alloc(0);

    const finish = (err?: Error, value: string | null = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(value);
    };

    const timer = setTimeout(() => finish(new Error('Redis RESP timeout')), timeoutMs);

    socket.on('error', err => finish(err));
    const onConnected = () => {
      if (authArgs) socket.write(encodeRespCommand(authArgs));
      socket.write(encodeRespCommand(args));
    };
    socket.on(isTls ? 'secureConnect' : 'connect', onConnected);

    socket.on('data', (chunk: Buffer) => {
      buf = buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([buf, chunk]);
      while (remainingReplies > 0) {
        const frame = parseRespResponse(buf);
        if (!frame) return;
        buf = buf.subarray(frame.bytesConsumed);
        if (frame.kind === 'error') {
          finish(new Error(frame.message));
          return;
        }
        remainingReplies -= 1;
        if (remainingReplies === 0) {
          finish(undefined, frame.value);
          return;
        }
      }
    });
  });
}

@Injectable()
export class ExtractionQueueService implements ExtractionQueuePort, OnApplicationShutdown {
  private readonly logger = new Logger(ExtractionQueueService.name);
  private processor?: (payload: ExtractionQueuePayload) => Promise<void>;
  private readonly timers = new Set<NodeJS.Timeout>();
  private redisPollTimer?: NodeJS.Timeout;
  private polling = false;
  private stopped = false;

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  registerProcessor(handler: (payload: ExtractionQueuePayload) => Promise<void>): void {
    this.processor = handler;
    if (this.config.REDIS_URL && !this.redisPollTimer && process.env.NODE_ENV !== 'test') {
      this.redisPollTimer = setInterval(() => {
        void this.pollRedisOnce();
      }, 500);
      this.redisPollTimer.unref?.();
    }
  }

  private async pollRedisOnce(): Promise<void> {
    if (this.stopped || this.polling || !this.config.REDIS_URL || !this.processor) return;
    this.polling = true;
    try {
      const raw = await sendRespCommand(this.config.REDIS_URL, ['RPOP', REDIS_QUEUE_KEY], 1500);
      if (!raw) return;
      const payload = JSON.parse(raw) as ExtractionQueuePayload;
      await this.processor(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout/i.test(message)) {
        this.logger.warn({ event: 'redis_queue_poll_error', reason: message });
      }
    } finally {
      this.polling = false;
    }
  }

  async enqueue(payload: ExtractionQueuePayload): Promise<string> {
    const queueJobId = `job_${randomUUID().slice(0, 12)}`;
    if (this.config.REDIS_URL) {
      try {
        await sendRespCommand(this.config.REDIS_URL, ['LPUSH', REDIS_QUEUE_KEY, JSON.stringify(payload)], 1500);
        // Trigger immediate drain attempt so latency stays sub-second when Redis is healthy.
        const drainTimer = setTimeout(() => {
          this.timers.delete(drainTimer);
          void this.pollRedisOnce();
        }, 25);
        drainTimer.unref?.();
        this.timers.add(drainTimer);
        return `redis:${queueJobId}`;
      } catch (err) {
        this.logger.warn({ event: 'redis_queue_fallback', reason: (err as Error).message });
      }
    }

    // In-process async fallback when REDIS_URL is absent or unreachable.
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (this.stopped || !this.processor) return;
      void this.processor(payload).catch(err => {
        this.logger.error({ event: 'in_process_job_error', error: (err as Error).message });
      });
    }, 10);
    t.unref?.();
    this.timers.add(t);
    return `local:${queueJobId}`;
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.redisPollTimer) clearInterval(this.redisPollTimer);
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
}
