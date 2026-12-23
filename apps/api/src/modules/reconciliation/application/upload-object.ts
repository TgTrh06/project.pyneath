import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { DocumentStoragePort } from './reconciliation.ports';
import type { SmartUploadRepository } from './smart-upload.ports';
import type { UploadObjectRecord } from './smart-upload.types';
/** Reserve a known key before storage writes, so even an interrupted write remains discoverable for cleanup. */
export async function storeUploadObject(repository: SmartUploadRepository, storage: DocumentStoragePort, transactions: UnitOfWork, record: UploadObjectRecord, input: {
  organizationId: string;
  bundleId: string;
  filename: string;
  mimeType: string;
  content: Buffer;
}) {
  if (storage.planObject) {
    record.stored = storage.planObject(input);
    record.state = 'writing';
    await transactions.run(ctx => repository.saveObject(record, ctx));
    record.stored = await storage.putObject({ ...input, storageKey: record.stored.storageKey });
  }
  else
    record.stored = await storage.putObject(input);
  record.state = 'live';
  await transactions.run(ctx => repository.saveObject(record, ctx));
  return record;
}
