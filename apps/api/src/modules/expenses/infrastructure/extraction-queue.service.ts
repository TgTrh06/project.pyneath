import { Inject, Injectable, Logger, OnApplicationShutdown, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import {
  EXPENSES_REPOSITORY,
  type ExpensesRepository,
  type ExtractionQueuePort,
} from '../application/expenses.ports';

export interface ExtractionQueuePayload {
  organizationId: string;
  expenseId: string;
  invoiceId: string;
  jobId: string;
}

export type ParsedRespFrame =
  | { kind: 'ok'; value: string | null; bytesConsumed: number }
  | { kind: 'error'; message: string; bytesConsumed: number };

const CRLF = Buffer.from('\r\n');
const WORKER_CONCURRENCY = 2;
const LEASE_MS = 90_000;
const SWEEP_INTERVAL_MS = 5_000;

/**
 * Pure RESP2 single-frame parser retained as a tested utility.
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

  return {
    kind: 'error',
    message: `Unsupported RESP prefix: ${String.fromCharCode(prefix)}`,
    bytesConsumed: nextOffset,
  };
}

/**
 * Durable PostgreSQL `FOR UPDATE SKIP LOCKED` extraction job worker pool.
 *
 * Replaces raw per-second TCP/TLS Redis polling with transactional row leasing:
 * - Zero socket churn when idle (5s lightweight DB sweep)
 * - Visibility timeout (90s) auto-reclaims stalled `processing` jobs after worker crash/restart
 * - Bounded concurrency (2 parallel extractions per instance)
 * - Transparent in-memory dispatch fallback when no Postgres repository is connected (unit tests)
 */
@Injectable()
export class ExtractionQueueService implements ExtractionQueuePort, OnApplicationShutdown {
  private readonly logger = new Logger(ExtractionQueueService.name);
  private readonly workerId = `worker_${process.pid}_${randomUUID().slice(0, 8)}`;
  private processor?: (payload: ExtractionQueuePayload) => Promise<void>;
  private readonly timers = new Set<NodeJS.Timeout>();
  private sweepTimer?: NodeJS.Timeout;
  private activeCount = 0;
  private sweeping = false;
  private stopped = false;

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Optional() @Inject(EXPENSES_REPOSITORY) private readonly repo?: ExpensesRepository,
  ) {}

  registerProcessor(handler: (payload: ExtractionQueuePayload) => Promise<void>): void {
    this.processor = handler;
    if (
      this.config.API_DATABASE_URL &&
      this.repo?.claimPendingExtractionJobs &&
      !this.sweepTimer &&
      process.env.NODE_ENV !== 'test'
    ) {
      this.sweepTimer = setInterval(() => {
        void this.drainPostgresQueue();
      }, SWEEP_INTERVAL_MS);
      this.sweepTimer.unref?.();
      // Initial startup sweep to recover any jobs orphaned before a deploy/restart.
      const bootTimer = setTimeout(() => {
        this.timers.delete(bootTimer);
        void this.drainPostgresQueue();
      }, 1000);
      bootTimer.unref?.();
      this.timers.add(bootTimer);
    }
  }

  private async drainPostgresQueue(): Promise<void> {
    if (
      this.stopped ||
      this.sweeping ||
      !this.processor ||
      !this.repo?.claimPendingExtractionJobs ||
      !this.config.API_DATABASE_URL
    ) {
      return;
    }
    const available = WORKER_CONCURRENCY - this.activeCount;
    if (available <= 0) return;

    this.sweeping = true;
    try {
      const claimed = await this.repo.claimPendingExtractionJobs(this.workerId, available, LEASE_MS);
      for (const job of claimed) {
        this.activeCount += 1;
        const payload: ExtractionQueuePayload = {
          organizationId: job.organizationId,
          expenseId: job.expenseId,
          invoiceId: job.invoiceId,
          jobId: job.id,
        };
        void this.processor(payload)
          .catch(err => {
            this.logger.error({
              event: 'pg_queue_job_error',
              jobId: job.id,
              error: err instanceof Error ? err.message : String(err),
            });
          })
          .finally(() => {
            this.activeCount = Math.max(0, this.activeCount - 1);
            if (!this.stopped) {
              const nextTimer = setTimeout(() => {
                this.timers.delete(nextTimer);
                void this.drainPostgresQueue();
              }, 20);
              nextTimer.unref?.();
              this.timers.add(nextTimer);
            }
          });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|does not exist/i.test(message)) {
        this.logger.warn({ event: 'pg_queue_sweep_error', reason: message });
      }
    } finally {
      this.sweeping = false;
    }
  }

  async enqueue(payload: ExtractionQueuePayload): Promise<string> {
    const queueJobId = `job_${randomUUID().slice(0, 12)}`;

    if (this.config.API_DATABASE_URL && this.repo?.claimPendingExtractionJobs && process.env.NODE_ENV !== 'test') {
      // Job row is already persisted as `queued` in Postgres; kick an immediate non-blocking drain.
      const kick = setTimeout(() => {
        this.timers.delete(kick);
        void this.drainPostgresQueue();
      }, 15);
      kick.unref?.();
      this.timers.add(kick);
      return `pg:${queueJobId}`;
    }

    // In-process async dispatch for unit tests / ephemeral mode without Postgres.
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (this.stopped || !this.processor) return;
      void this.processor(payload).catch(err => {
        this.logger.error({
          event: 'in_process_job_error',
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, 10);
    t.unref?.();
    this.timers.add(t);
    return `local:${queueJobId}`;
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
}
