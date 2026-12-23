import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { UploadDraftRecord, UploadObjectRecord, UploadJobRecord, EvidenceOperation } from '../application/smart-upload.types';
export interface SmartUploadRepository {
  listDrafts(org: string, owner: string): Promise<UploadDraftRecord[]>;
  draft(id: string, context?: TransactionContext): Promise<UploadDraftRecord | undefined>;
  saveDraft(value: UploadDraftRecord, context: TransactionContext): Promise<void>;
  objects(draftId: string, context?: TransactionContext): Promise<UploadObjectRecord[]>;
  object(id: string, context?: TransactionContext): Promise<UploadObjectRecord | undefined>;
  saveObject(value: UploadObjectRecord, context: TransactionContext): Promise<void>;
  jobs(draftId: string, context?: TransactionContext): Promise<UploadJobRecord[]>;
  job(id: string, context?: TransactionContext): Promise<UploadJobRecord | undefined>;
  saveJob(value: UploadJobRecord, context: TransactionContext): Promise<void>;
  claim(now: Date, leaseUntil: Date, token: string): Promise<UploadJobRecord | undefined>;
  heartbeat(id: string, token: string, until: Date): Promise<void>;
  cleanupCandidates(now: Date): Promise<UploadObjectRecord[]>;
  referenced(object: UploadObjectRecord, now: Date, context: TransactionContext): Promise<boolean>;
  attachments(threadId: string): Promise<UploadObjectRecord[]>;
  operation(id: string, context: TransactionContext): Promise<EvidenceOperation | undefined>;
  saveOperation(value: EvidenceOperation, context: TransactionContext): Promise<void>;
}
export const SMART_UPLOAD_REPOSITORY = Symbol('SMART_UPLOAD_REPOSITORY');
