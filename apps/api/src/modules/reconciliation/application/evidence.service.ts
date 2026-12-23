import { storeUploadObject } from './upload-object';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { AccountIdentity } from '../../identity/public-api';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { Clock } from '../../../shared/kernel/clock';
import type { DocumentStoragePort, ReconciliationRepository } from './reconciliation.ports';
import type { SmartUploadRepository } from './smart-upload.ports';
import type { UploadedFileInput } from './reconciliation.service';
import { ReconciliationService } from './reconciliation.service';
import { randomUUID } from 'node:crypto';
import { inferDocType, MAX_UPLOAD_FILE_BYTES, MAX_UPLOAD_FILES, MAX_ZIP_UNCOMPRESSED_BYTES } from '../domain/reconciliation';
import { isAllowedUploadFilename, inferMimeTypeFromExtension } from '../domain/zip-rules';
export class EvidenceService {
  constructor(private readonly objects: SmartUploadRepository, private readonly repository: ReconciliationRepository, private readonly storage: DocumentStoragePort, private readonly reconciliation: ReconciliationService, private readonly transactions: UnitOfWork, private readonly clock: Clock) {
  }
  private async scope(a: AccountIdentity, id: string) {
    const found = await this.repository.findClarificationThreadById(id);
    if (!found)
      throw new BusinessError('NOT_FOUND');
    await this.reconciliation.getBundleDetail(a, found.bundle.id);
    return found;
  }
  async upload(a: AccountIdentity, threadId: string, files: UploadedFileInput[]) {
    const found = await this.scope(a, threadId);
    if (!files.length || files.length > MAX_UPLOAD_FILES || files.reduce((n, f) => n + f.buffer.length, 0) > MAX_ZIP_UNCOMPRESSED_BYTES || files.some(f => f.buffer.length > MAX_UPLOAD_FILE_BYTES || !isAllowedUploadFilename(f.originalname)))
      throw new BusinessError('VALIDATION_FAILED');
    const results = [];
    for (const f of files) {
      const mimeType = inferMimeTypeFromExtension(f.originalname), stored = {
        storageKey: '', storageBackend: 'local' as const, sha256: '', byteSize: f.buffer.length
      };
      const now = this.clock.now();
      const v = {
        id: randomUUID(), organizationId: a.organizationId, ownerId: a.id, draftId: null, bundleId: found.bundle.id, threadId, messageId: null, filename: f.originalname, mimeType, docType: inferDocType(f.originalname, mimeType), stored, extracted: null, error: null, sourceDocumentId: null, state: 'live' as const, createdAt: now, expiresAt: new Date(now.getTime() + 7 * 86400000)
      };
      await storeUploadObject(this.objects, this.storage, this.transactions, v, {
        organizationId: a.organizationId, bundleId: found.bundle.id, filename: f.originalname, mimeType, content: f.buffer
      });
      results.push({
        id: v.id, filename: v.filename, mimeType, byteSize: stored.byteSize, createdAt: now.toISOString()
      });
    }
    return { attachments: results };
  }
  async list(a: AccountIdentity, threadId: string) {
    await this.scope(a, threadId);
    return { attachments: (await this.objects.attachments(threadId)).map(f => ({
        id: f.id, messageId: f.messageId, filename: f.filename, mimeType: f.mimeType, byteSize: f.stored.byteSize, createdAt: f.createdAt.toISOString()
      })) };
  }
  async send(a: AccountIdentity, threadId: string, input: {
    body: string;
    attachmentIds: string[];
    operationId: string;
    resolve: boolean;
  }) {
    const found = await this.scope(a, threadId);
    const command = JSON.stringify(input);
    await this.transactions.run(async (ctx) => {
      const bundle = await this.repository.findBundleRawById(found.bundle.id, ctx);
      if (!bundle)
        throw new BusinessError('NOT_FOUND');
      const previous = await this.objects.operation(input.operationId, ctx);
      if (previous) {
        if (previous.actorId !== a.id || previous.organizationId !== a.organizationId || previous.threadId !== threadId || previous.command !== command)
          throw new BusinessError('STATE_CONFLICT');
        return;
      }
      if (input.resolve && a.role === 'vendor')
        throw new BusinessError('FORBIDDEN');
      if (bundle.reviewLedger?.supersededBy || bundle.reviewLedger?.revocation)
        throw new BusinessError('STATE_CONFLICT');
      if (new Set(input.attachmentIds).size !== input.attachmentIds.length)
        throw new BusinessError('VALIDATION_FAILED');
      const attachments = [];
      for (const id of input.attachmentIds) {
        const f = await this.objects.object(id, ctx);
        if (!f || f.organizationId !== a.organizationId || f.ownerId !== a.id || f.threadId !== threadId || f.messageId || f.state !== 'live' || f.expiresAt <= this.clock.now())
          throw new BusinessError('FORBIDDEN');
        attachments.push(f);
      }
      const now = new Date(Math.max(this.clock.now().getTime(), bundle.updatedAt.getTime() + 1));
      const { message } = await this.repository.addClarificationMessage({
        threadId, organizationId: a.organizationId, authorId: a.id, authorRole: a.role, body: input.body, nextThreadStatus: a.role === 'vendor' ? 'vendor_replied' : input.resolve ? 'resolved' : 'open', now
      }, ctx);
      for (const f of attachments)
        await this.objects.saveObject({ ...f, messageId: message.id }, ctx);
      await this.objects.saveOperation({
        id: input.operationId, organizationId: a.organizationId, actorId: a.id, threadId, command, messageId: message.id
      }, ctx);
      if (!['approved', 'rejected', 'overridden'].includes(bundle.status)) {
        const ledger = { ...bundle.reviewLedger };
        delete ledger.exception;
        delete ledger.proposalKind;
        await this.repository.saveReviewLedger(bundle.id, ledger, now, ctx, true);
      }
      await this.repository.appendAuditEvent({
        organizationId: a.organizationId, bundleId: bundle.id, actorId: a.id, actorRole: a.role, action: 'CLARIFICATION_EVIDENCE_SENT', targetType: 'clarification_thread', targetId: threadId, payload: { messageId: message.id, attachmentIds: input.attachmentIds, shared: true }, createdAt: now
      }, ctx);
    });
    return this.list(a, threadId);
  }
}
