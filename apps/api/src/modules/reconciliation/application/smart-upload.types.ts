import type { UploadGroup } from '@pyneath/contracts';
import type { ExtractDocumentOutput, StoredObject } from './reconciliation.ports';
export interface UploadDraftRecord {
  id: string;
  organizationId: string;
  ownerId: string | null;
  vendorId: string | null;
  mode: 'automatic' | 'manual';
  revision: number;
  groups: UploadGroup[];
  expiresAt: Date;
  updatedAt: Date;
  previewExpiresAt: Date | null;
  deletedAt: Date | null;
}
export interface UploadObjectRecord {
  id: string;
  organizationId: string;
  ownerId: string;
  draftId: string | null;
  bundleId: string | null;
  threadId: string | null;
  messageId: string | null;
  filename: string;
  mimeType: string;
  docType: import('@pyneath/contracts').DocType;
  stored: StoredObject;
  extracted: ExtractDocumentOutput | null;
  error: string | null;
  sourceDocumentId: string | null;
  state: 'writing' | 'live' | 'deleting' | 'deleted';
  createdAt: Date;
  expiresAt: Date;
}
export interface UploadJobRecord {
  id: string;
  organizationId: string;
  ownerId: string;
  draftId: string;
  groupId: string;
  operationId: string;
  command: string;
  state: 'pending' | 'processing' | 'accepted' | 'failed';
  bundleId: string;
  group: UploadGroup;
  fileIds: string[];
  attempts: number;
  leaseToken: string | null;
  leaseUntil: Date | null;
  error: string | null;
  createdAt: Date;
}
export interface EvidenceOperation {
  id: string;
  organizationId: string;
  actorId: string;
  threadId: string;
  command: string;
  messageId: string;
}
