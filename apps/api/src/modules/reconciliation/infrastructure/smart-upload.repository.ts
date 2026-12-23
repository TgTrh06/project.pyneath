import { Injectable } from '@nestjs/common';
import { and, eq, lt, inArray, sql, or, gt, isNull, notExists } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { SmartUploadRepository } from '../application/smart-upload.ports';
import type { UploadDraftRecord, UploadObjectRecord, UploadJobRecord, EvidenceOperation } from '../application/smart-upload.types';
import { uploadDrafts, uploadObjects, uploadJobs, evidenceOperations } from './smart-upload.schema';
import { reconciliationDocuments } from './reconciliation.schema';
function object(row: typeof uploadObjects.$inferSelect): UploadObjectRecord {
  return {
    ...row.data, state: row.state as UploadObjectRecord['state'], createdAt: new Date(row.data.createdAt), expiresAt: row.expiresAt
  };
}
function job(row: typeof uploadJobs.$inferSelect): UploadJobRecord {
  return {
    ...row.data, state: row.state as UploadJobRecord['state'], leaseUntil: row.leaseUntil, createdAt: new Date(row.data.createdAt)
  };
}
@Injectable()
export class DrizzleSmartUploadRepository implements SmartUploadRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {
  }
  async listDrafts(org: string, owner: string) {
    return (await this.transactions.reader().select().from(uploadDrafts).where(and(eq(uploadDrafts.organizationId, org), eq(uploadDrafts.ownerId, owner)))).map(d => ({ ...d, mode: d.mode as UploadDraftRecord['mode'] }));
  }
  async draft(id: string, ctx?: TransactionContext) {
    const query = this.transactions.reader(ctx).select().from(uploadDrafts).where(eq(uploadDrafts.id, id));
    const rows = ctx ? await query.for('update') : await query;
    return rows[0] ? { ...rows[0], mode: rows[0].mode as UploadDraftRecord['mode'] } : undefined;
  }
  async saveDraft(value: UploadDraftRecord, ctx: TransactionContext) {
    await this.transactions.reader(ctx).insert(uploadDrafts).values(value).onConflictDoUpdate({ target: uploadDrafts.id, set: value });
  }
  async objects(id: string, ctx?: TransactionContext) {
    return (await this.transactions.reader(ctx).select().from(uploadObjects).where(eq(uploadObjects.draftId, id))).map(object);
  }
  async object(id: string, ctx?: TransactionContext) {
    const q = this.transactions.reader(ctx).select().from(uploadObjects).where(eq(uploadObjects.id, id));
    const rows = ctx ? await q.for('update') : await q;
    return rows[0] ? object(rows[0]) : undefined;
  }
  async saveObject(v: UploadObjectRecord, ctx: TransactionContext) {
    const values = {
      id: v.id, organizationId: v.organizationId, draftId: v.draftId, threadId: v.threadId, state: v.state, expiresAt: v.expiresAt, data: v
    };
    await this.transactions.reader(ctx).insert(uploadObjects).values(values).onConflictDoUpdate({ target: uploadObjects.id, set: values });
  }
  async jobs(id: string, ctx?: TransactionContext) {
    return (await this.transactions.reader(ctx).select().from(uploadJobs).where(eq(uploadJobs.draftId, id))).map(job);
  }
  async job(id: string, ctx?: TransactionContext) {
    const q = this.transactions.reader(ctx).select().from(uploadJobs).where(eq(uploadJobs.id, id));
    const rows = ctx ? await q.for('update') : await q;
    return rows[0] ? job(rows[0]) : undefined;
  }
  async saveJob(v: UploadJobRecord, ctx: TransactionContext) {
    const values = {
      id: v.id, organizationId: v.organizationId, draftId: v.draftId, groupId: v.groupId, operationId: v.operationId, state: v.state, leaseUntil: v.leaseUntil, data: v
    };
    await this.transactions.reader(ctx).insert(uploadJobs).values(values).onConflictDoUpdate({ target: uploadJobs.id, set: values });
  }
  async claim(now: Date, until: Date, token: string) {
    return this.transactions.run(async (ctx) => {
      const rows = await this.transactions.reader(ctx).select().from(uploadJobs).where(or(eq(uploadJobs.state, 'pending'), and(eq(uploadJobs.state, 'processing'), lt(uploadJobs.leaseUntil, now)))).for('update', { skipLocked: true }).limit(1);
      if (!rows[0])
        return;
      const next = {
        ...job(rows[0]), state: 'processing' as const, leaseToken: token, leaseUntil: until, attempts: rows[0].data.attempts + 1
      };
      await this.saveJob(next, ctx);
      return next;
    });
  }
  async heartbeat(id: string, token: string, until: Date) {
    await this.transactions.run(async (ctx) => {
      const v = await this.job(id, ctx);
      if (v?.leaseToken === token && v.state === 'processing')
        await this.saveJob({ ...v, leaseUntil: until }, ctx);
    });
  }
  async cleanupCandidates(now: Date) {
    const db = this.transactions.reader();
    return (await db.select().from(uploadObjects).where(and(inArray(uploadObjects.state, ['writing', 'live', 'deleting']), lt(uploadObjects.expiresAt, now), sql `${uploadObjects.data}->>'messageId' is null`, notExists(db.select({ id: reconciliationDocuments.id }).from(reconciliationDocuments).where(eq(reconciliationDocuments.storageKey, sql `${uploadObjects.data}->'stored'->>'storageKey'`))), notExists(db.select({ id: uploadDrafts.id }).from(uploadDrafts).where(and(eq(uploadDrafts.id, uploadObjects.draftId), isNull(uploadDrafts.deletedAt), gt(uploadDrafts.expiresAt, now)))), notExists(db.select({ id: uploadJobs.id }).from(uploadJobs).where(and(eq(uploadJobs.draftId, uploadObjects.draftId), inArray(uploadJobs.state, ['pending', 'processing'])))))).orderBy(uploadObjects.expiresAt, uploadObjects.id).limit(50)).map(object);
  }
  async referenced(v: UploadObjectRecord, now: Date, ctx: TransactionContext) {
    if (v.messageId)
      return true;
    const docs = await this.transactions.reader(ctx).select({ id: reconciliationDocuments.id }).from(reconciliationDocuments).where(eq(reconciliationDocuments.storageKey, v.stored.storageKey)).limit(1);
    if (docs.length)
      return true;
    if (v.draftId) {
      const d = await this.draft(v.draftId, ctx);
      if (d && !d.deletedAt && d.expiresAt > now)
        return true;
      const jobs = await this.jobs(v.draftId, ctx);
      if (jobs.some(j => ['pending', 'processing'].includes(j.state)))
        return true;
    }
    return false;
  }
  async attachments(id: string) {
    return (await this.transactions.reader().select().from(uploadObjects).where(eq(uploadObjects.threadId, id))).map(object).filter(v => v.state === 'live' && v.messageId);
  }
  async operation(id: string, ctx: TransactionContext) {
    return (await this.transactions.reader(ctx).select().from(evidenceOperations).where(eq(evidenceOperations.id, id)))[0]?.data;
  }
  async saveOperation(v: EvidenceOperation, ctx: TransactionContext) {
    await this.transactions.reader(ctx).insert(evidenceOperations).values({ id: v.id, organizationId: v.organizationId, data: v });
  }
}
