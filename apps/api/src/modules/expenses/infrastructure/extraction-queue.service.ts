import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createConnection } from 'node:net';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import type { ExtractionQueuePort } from '../application/expenses.ports';

export interface ExtractionQueuePayload {
  organizationId: string;
  expenseId: string;
  invoiceId: string;
  jobId: string;
}

const REDIS_QUEUE_KEY = 'verune:expense:extraction_jobs';

function sendRespCommand(redisUrl: string, args: string[], timeoutMs = 2000): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const url = new URL(redisUrl);
    const host = url.hostname || '127.0.0.1';
    const port = Number(url.port || 6379);
    const socket = createConnection({ host, port });
    let settled = false;
    let buf = '';

    const finish = (err?: Error, value: string | null = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(value);
    };

    const timer = setTimeout(() => finish(new Error('Redis RESP timeout')), timeoutMs);
    const encodeArg = (arg: string) => `$${Buffer.byteLength(arg, 'utf8')}\r\n${arg}\r\n`;
    const encodeCmd = (cmd: string[]) => `*${cmd.length}\r\n${cmd.map(encodeArg).join('')}`;

    socket.on('error', err => finish(err));
    socket.on('connect', () => {
      if (url.password) {
        socket.write(encodeCmd(['AUTH', decodeURIComponent(url.password)]));
      }
      socket.write(encodeCmd(args));
    });
    socket.on('data', chunk => {
      buf += chunk.toString('utf8');
      const lines = buf.split('\r\n');
      for (const line of lines) {
        if (!line) continue;
        if (line.startsWith('-')) {
          finish(new Error(line.slice(1)));
          return;
        }
        if (url.password && line === '+OK') continue;
        if (line.startsWith(':')) {
          finish(undefined, line.slice(1));
          return;
        }
        if (line === '$-1') {
          finish(undefined, null);
          return;
        }
        if (line.startsWith('$') && lines.length >= 3) {
          finish(undefined, lines[lines.indexOf(line) + 1] ?? null);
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
    if (this.stopped || !this.config.REDIS_URL || !this.processor) return;
    try {
      const raw = await sendRespCommand(this.config.REDIS_URL, ['RPOP', REDIS_QUEUE_KEY], 1500);
      if (!raw) return;
      const payload = JSON.parse(raw) as ExtractionQueuePayload;
      await this.processor(payload);
    } catch {
      // Redis offline or empty; ignore quietly.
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
