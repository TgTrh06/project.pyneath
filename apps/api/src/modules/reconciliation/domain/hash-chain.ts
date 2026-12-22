import { createHash } from 'node:crypto';
import type { ChainVerifyResult } from '@pyneath/contracts';
import type { AuditEventRecord } from './reconciliation';

export const GENESIS_PREV_HASH = '0'.repeat(64);

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const val = (value as Record<string, unknown>)[key];
      if (val !== undefined) sorted[key] = sortValue(val);
    }
    return sorted;
  }
  if (value instanceof Date) return value.toISOString();
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

export interface HashChainInput {
  organizationId: string;
  seq: number;
  bundleId: string | null;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  payload: Record<string, unknown>;
  prevHash: string;
  createdAtIso: string;
}

export function computeAuditEventHash(input: HashChainInput): string {
  return createHash('sha256').update(canonicalJson(input), 'utf8').digest('hex');
}

export function verifyAuditEventChain(events: AuditEventRecord[]): ChainVerifyResult {
  let expectedPrev = GENESIS_PREV_HASH;
  let headHash: string | null = null;
  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    const expectedSeq = index + 1;
    if (event.seq !== expectedSeq || event.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: index + 1,
        brokenAtSeq: event.seq,
        headHash,
      };
    }
    const recomputed = computeAuditEventHash({
      organizationId: event.organizationId,
      seq: event.seq,
      bundleId: event.bundleId,
      actorId: event.actorId,
      actorRole: event.actorRole,
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      payload: event.payload ?? {},
      prevHash: event.prevHash,
      createdAtIso: event.createdAt.toISOString(),
    });
    if (recomputed !== event.eventHash) {
      return {
        valid: false,
        checkedCount: index + 1,
        brokenAtSeq: event.seq,
        headHash,
      };
    }
    expectedPrev = event.eventHash;
    headHash = event.eventHash;
  }
  return {
    valid: true,
    checkedCount: events.length,
    brokenAtSeq: null,
    headHash,
  };
}
