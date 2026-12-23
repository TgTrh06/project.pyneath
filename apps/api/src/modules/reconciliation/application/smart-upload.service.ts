import { storeUploadObject } from './upload-object';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { UploadGroup, UploadDraftView, UploadJobView, UploadFileView, VersionDiff } from '@pyneath/contracts';
import type { AccountIdentity, AccountProvisioning } from '../../identity/public-api';
import type { UnitOfWork, TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { Clock } from '../../../shared/kernel/clock';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { SmartUploadRepository } from './smart-upload.ports';
import type { UploadDraftRecord, UploadObjectRecord, UploadJobRecord } from './smart-upload.types';
import type { ReconciliationRepository, DocumentStoragePort, AgentClientPort, ZipExtractorPort, ExtractDocumentOutput } from './reconciliation.ports';
import { ReconciliationService, type UploadedFileInput } from './reconciliation.service';
import { inferDocType, normalizeBundleStem, MAX_UPLOAD_FILES, MAX_UPLOAD_FILE_BYTES, MAX_ZIP_ENTRIES, MAX_ZIP_UNCOMPRESSED_BYTES } from '../domain/reconciliation';
import { inferMimeTypeFromExtension, isAllowedUploadFilename } from '../domain/zip-rules';
const DAY = 86400000, PREVIEW = 30 * 60000;
export function draftTimes(now: Date, lastEdit: Date) {
  const expiresAt = new Date(lastEdit.getTime() + 7 * DAY);
  return { expiresAt, expired: now >= expiresAt, expiringSoon: now < expiresAt && expiresAt.getTime() - now.getTime() <= 2 * DAY };
}
export function previewValid(d: UploadDraftRecord, now: Date) {
  return !d.deletedAt && d.expiresAt > now && !!d.previewExpiresAt && d.previewExpiresAt > now;
}
const json = (v: unknown) => JSON.stringify(v);
function viewJob(j: UploadJobRecord): UploadJobView {
  return {
    id: j.id, groupId: j.groupId, label: j.group.label, state: j.state, bundleId: j.state === 'accepted' ? j.bundleId : null, error: j.error, operationId: j.operationId
  };
}
export class SmartUploadService {
  constructor(private readonly drafts: SmartUploadRepository, private readonly repository: ReconciliationRepository, private readonly storage: DocumentStoragePort, private readonly agent: AgentClientPort, private readonly zip: ZipExtractorPort, private readonly reconciliation: ReconciliationService, private readonly transactions: UnitOfWork, private readonly accounts: AccountProvisioning, private readonly clock: Clock) {
  }
  private owner(a: AccountIdentity, d: UploadDraftRecord) {
    if (a.organizationId !== d.organizationId || a.id !== d.ownerId || (a.role === 'vendor' && a.vendorId !== d.vendorId))
      throw new BusinessError('FORBIDDEN');
  }
  private live(d: UploadDraftRecord) {
    if (d.deletedAt || d.expiresAt <= this.clock.now())
      throw new BusinessError('STATE_CONFLICT');
  }
  private revision(d: UploadDraftRecord, rev: number) {
    this.live(d);
    if (d.revision !== rev)
      throw new BusinessError('STATE_CONFLICT');
  }
  private changed(d: UploadDraftRecord) {
    d.revision++;
    d.updatedAt = this.clock.now();
    d.expiresAt = new Date(d.updatedAt.getTime() + 7 * DAY);
    d.previewExpiresAt = null;
  }
  private async get(a: AccountIdentity, id: string, ctx?: TransactionContext) {
    const d = await this.drafts.draft(id, ctx);
    if (!d)
      throw new BusinessError('NOT_FOUND');
    this.owner(a, d);
    return d;
  }
  async list(a: AccountIdentity) {
    const rows = await this.drafts.listDrafts(a.organizationId, a.id);
    return rows.filter(d => !d.deletedAt).map(d => ({
      id: d.id, revision: d.revision, mode: d.mode, expiresAt: d.expiresAt.toISOString(), updatedAt: d.updatedAt.toISOString(), expired: d.expiresAt <= this.clock.now(), expiringSoon: d.expiresAt > this.clock.now() && d.expiresAt.getTime() - this.clock.now().getTime() <= 2 * DAY
    }));
  }
  async create(a: AccountIdentity, input: {
    mode: 'automatic' | 'manual';
    parentBundleId?: string;
  }) {
    if (a.role === 'vendor' && !a.vendorId)
      throw new BusinessError('FORBIDDEN');
    if (a.role === 'vendor' && input.mode !== 'automatic')
      throw new BusinessError('FORBIDDEN');
    const now = this.clock.now(), d: UploadDraftRecord = {
      id: randomUUID(), organizationId: a.organizationId, ownerId: a.id, vendorId: a.role === 'vendor' ? a.vendorId : null, mode: input.mode, revision: 1, groups: [], expiresAt: new Date(now.getTime() + 7 * DAY), updatedAt: now, previewExpiresAt: null, deletedAt: null
    };
    let parent: Awaited<ReturnType<ReconciliationService['getBundleDetail']>> | undefined;
    if (input.parentBundleId) {
      parent = await this.reconciliation.getBundleDetail(a, input.parentBundleId);
      if (parent.replacementId)
        throw new BusinessError('STATE_CONFLICT');
      d.groups = [{
          id: randomUUID(), label: `${parent.bundleCode} · v${parent.version + 1}`, fileIds: [], retainedDocumentIds: [], reason: '', vendorId: parent.vendorId, purchaseOrderId: parent.purchaseOrderId, grnId: parent.grnId, parentBundleId: parent.id, parentUpdatedAt: parent.updatedAt
        }];
    }
    await this.transactions.run(ctx => this.drafts.saveDraft(d, ctx));
    return this.detail(a, d.id);
  }
  private fileView(v: UploadObjectRecord): UploadFileView {
    return {
      id: v.id, filename: v.filename, docType: v.docType, byteSize: v.stored.byteSize, error: v.error, invoiceNumber: String(v.extracted?.xmlParsedFields?.invoiceNumber ?? v.extracted?.ocrFields.invoiceNumber ?? '') || null, sourceDocumentId: v.sourceDocumentId
    };
  }
  async detail(a: AccountIdentity, id: string): Promise<UploadDraftView> {
    const d = await this.get(a, id);
    const [files, jobs] = await Promise.all([this.drafts.objects(id), this.drafts.jobs(id)]);
    const live = files.filter(f => f.state === 'live');
    const groups = [];
    for (const group of d.groups)
      groups.push({ ...group, errors: await this.errors(a, group, live), ...(jobs.find(j => j.groupId === group.id) ? { job: viewJob(jobs.find(j => j.groupId === group.id)!) } : {}) });
    return {
      id: d.id, vendorId: d.vendorId, uploadErrors: [], mode: d.mode, revision: d.revision, expiresAt: d.expiresAt.toISOString(), updatedAt: d.updatedAt.toISOString(), previewExpiresAt: d.previewExpiresAt?.toISOString() ?? null, expired: !!d.deletedAt || d.expiresAt <= this.clock.now(), expiringSoon: !d.deletedAt && d.expiresAt > this.clock.now() && d.expiresAt.getTime() - this.clock.now().getTime() <= 2 * DAY, files: live.map(f => this.fileView(f)), groups, unassignedFileIds: live.filter(f => !d.groups.some(g => g.fileIds.includes(f.id))).map(f => f.id), jobs: jobs.map(viewJob)
    };
  }
  private async references(a: AccountIdentity, g: UploadGroup) {
    if (new Set(g.retainedDocumentIds).size !== g.retainedDocumentIds.length)
      throw new BusinessError('VALIDATION_FAILED');
    const vendor = g.vendorId ? await this.repository.findVendorById(g.vendorId) : undefined;
    if (vendor && vendor.organizationId !== a.organizationId)
      throw new BusinessError('FORBIDDEN');
    if (a.role === 'vendor' && g.vendorId !== a.vendorId)
      throw new BusinessError('FORBIDDEN');
    if (g.vendorId && !vendor)
      throw new BusinessError('NOT_FOUND');
    const po = g.purchaseOrderId ? await this.repository.findPurchaseOrderById(g.purchaseOrderId) : undefined, grn = g.grnId ? await this.repository.findGrnById(g.grnId) : undefined;
    if (g.purchaseOrderId && !po || g.grnId && !grn)
      throw new BusinessError('STATE_CONFLICT');
    if (po && (po.organizationId !== a.organizationId || po.vendorId !== g.vendorId) || grn && (grn.organizationId !== a.organizationId || grn.vendorId !== g.vendorId || po && grn.purchaseOrderId !== po.id))
      throw new BusinessError('FORBIDDEN');
    if (g.parentBundleId) {
      const parent = await this.reconciliation.getBundleDetail(a, g.parentBundleId);
      if (parent.vendorId !== g.vendorId || parent.updatedAt !== g.parentUpdatedAt || parent.replacementId)
        throw new BusinessError('STATE_CONFLICT');
      if (g.retainedDocumentIds.some(id => !parent.documents.some(d => d.id === id)))
        throw new BusinessError('FORBIDDEN');
    }
    else if (g.retainedDocumentIds.length)
      throw new BusinessError('VALIDATION_FAILED');
  }
  private async errors(a: AccountIdentity, g: UploadGroup, files: UploadObjectRecord[]) {
    const issues: string[] = [];
    const chosen = files.filter(f => g.fileIds.includes(f.id));
    try {
      await this.references(a, g);
    }
    catch (e) {
      if (e instanceof BusinessError)
        issues.push('Liên kết nhà cung cấp, PO, GRN hoặc phiên nguồn cần được kiểm tra lại.');
      else
        throw e;
    }
    if (!g.vendorId)
      issues.push('Cần xác định nhà cung cấp.');
    if (!chosen.length && !g.retainedDocumentIds.length)
      issues.push('Chưa có chứng từ.');
    if (chosen.some(f => f.error || !f.extracted))
      issues.push('Còn tệp chưa trích xuất thành công.');
    const invoices = chosen.filter(f => f.docType.startsWith('invoice_'));
    let retainedInvoices = 0;
    if (g.parentBundleId) {
      const parent = await this.reconciliation.getBundleDetail(a, g.parentBundleId);
      retainedInvoices = parent.documents.filter(d => g.retainedDocumentIds.includes(d.id) && d.docType.startsWith('invoice_')).length;
      if (['approved', 'overridden', 'rejected'].includes(parent.status))
        issues.push('Admin cần thu hồi quyết định trước khi nộp phiên nguồn mới.');
      const changedInvoice = invoices.length > 0;
      if (changedInvoice && parent.documents.some(d => g.retainedDocumentIds.includes(d.id) && d.docType.startsWith('invoice_')))
        issues.push('Hóa đơn đã đổi. Hãy thay hoặc bỏ các bản hóa đơn cũ không còn tương ứng.');
      if (!g.reason.trim())
        issues.push('Cần nêu lý do thay thế.');
    }
    if (!invoices.length && !retainedInvoices)
      issues.push('Cần ít nhất một chứng từ hóa đơn.');
    if (invoices.filter(f => f.docType === 'invoice_xml').length > 1)
      issues.push('Có nhiều XML trong một bộ. Hãy tách nhóm.');
    const numbers = [...new Set(invoices.map(f => this.fileView(f).invoiceNumber).filter(Boolean))];
    if (numbers.length > 1)
      issues.push('Số hóa đơn trong nhóm không khớp.');
    const taxes = [...new Set(invoices.map(f => String(f.extracted?.xmlParsedFields?.sellerTaxCode ?? f.extracted?.ocrFields.sellerTaxCode ?? '')).filter(Boolean))];
    if (taxes.length > 1)
      issues.push('Chứng từ thuộc nhiều nhà cung cấp.');
    if (g.vendorId && taxes.length) {
      const vendor = await this.repository.findVendorById(g.vendorId);
      if (vendor && !taxes.includes(vendor.taxCode))
        issues.push('Mã số thuế không khớp nhà cung cấp đã chọn.');
    }
    return issues;
  }
  private expand(files: UploadedFileInput[]) {
    if (!files.length || files.length > MAX_UPLOAD_FILES)
      throw new BusinessError('VALIDATION_FAILED');
    const expanded: Array<{
      filename: string;
      mimeType: string;
      content: Buffer;
    }> = [], errors: Array<{
      filename: string;
      error: string;
    }> = [];
    for (const f of files) {
      try {
        if (f.buffer.length > MAX_UPLOAD_FILE_BYTES)
          throw new BusinessError('VALIDATION_FAILED');
        const entries = f.originalname.toLowerCase().endsWith('.zip') ? this.zip.extract(f.buffer) : [{ filename: f.originalname, mimeType: inferMimeTypeFromExtension(f.originalname), content: f.buffer }];
        if (expanded.length + entries.length > MAX_ZIP_ENTRIES || [...expanded, ...entries].reduce((n, f) => n + f.content.length, 0) > MAX_ZIP_UNCOMPRESSED_BYTES || entries.some(f => !isAllowedUploadFilename(f.filename) || f.content.length > MAX_UPLOAD_FILE_BYTES))
          throw new BusinessError('VALIDATION_FAILED');
        expanded.push(...entries);
      }
      catch {
        errors.push({ filename: f.originalname, error: 'Không nhận tệp này. Kiểm tra định dạng, nội dung ZIP và giới hạn dung lượng.' });
      }
    }
    if (!expanded.length)
      throw new BusinessError('VALIDATION_FAILED');
    return { files: expanded, errors };
  }
  async addFiles(a: AccountIdentity, id: string, revision: number, files: UploadedFileInput[]) {
    const initial = await this.get(a, id);
    this.revision(initial, revision);
    const expanded = this.expand(files), incoming = expanded.files, created: UploadObjectRecord[] = [];
    for (const f of incoming) {
      const stored = {
        storageKey: '', storageBackend: 'local' as const, sha256: '', byteSize: f.content.length
      };
      const value: UploadObjectRecord = {
        id: randomUUID(), organizationId: a.organizationId, ownerId: a.id, draftId: null, bundleId: null, threadId: null, messageId: null, filename: f.filename, mimeType: f.mimeType, docType: inferDocType(f.filename, f.mimeType), stored, extracted: null, error: null, sourceDocumentId: null, state: 'live', createdAt: this.clock.now(), expiresAt: new Date(this.clock.now().getTime() + 7 * DAY)
      };
      // Quarantine until the revision-checked adoption transaction. A stale request must not change draft content.
      await storeUploadObject(this.drafts, this.storage, this.transactions, value, {
        organizationId: a.organizationId, bundleId: initial.id, filename: f.filename, mimeType: f.mimeType, content: f.content
      });
      try {
        value.extracted = await this.agent.extractDocument({ ...f, docType: value.docType });
      }
      catch {
        value.error = 'Không trích xuất được tệp. Hãy kiểm tra và thử lại.';
      }
      await this.transactions.run(ctx => this.drafts.saveObject(value, ctx));
      created.push(value);
    }
    const detected = new Map<string, string>();
    if (a.role !== 'vendor')
      for (const f of created) {
        const tax = String(f.extracted?.xmlParsedFields?.sellerTaxCode ?? f.extracted?.ocrFields.sellerTaxCode ?? '');
        if (tax) {
          const vendor = await this.repository.findVendorByTaxCode(a.organizationId, tax);
          if (vendor)
            detected.set(f.id, vendor.id);
        }
      }
    await this.transactions.run(async (ctx) => {
      const d = await this.get(a, id, ctx);
      this.revision(d, revision);
      const existing = await this.drafts.objects(id, ctx);
      const lockedGroups = new Set((await this.drafts.jobs(id, ctx)).filter(j => j.state !== 'failed').map(j => j.groupId));
      if (d.groups.some(g => g.parentBundleId && lockedGroups.has(g.id)))
        throw new BusinessError('STATE_CONFLICT');
      if (existing.length + created.length > MAX_ZIP_ENTRIES || [...existing, ...created].reduce((n, f) => n + f.stored.byteSize, 0) > MAX_ZIP_UNCOMPRESSED_BYTES)
        throw new BusinessError('VALIDATION_FAILED');
      for (const value of created) {
        const current = await this.drafts.object(value.id, ctx);
        if (!current || current.state !== 'live')
          throw new BusinessError('STATE_CONFLICT');
        await this.drafts.saveObject({ ...current, draftId: id }, ctx);
      }
      if (d.mode === 'manual' && d.groups.length) {
        let g = d.groups.find(g => !lockedGroups.has(g.id));
        if (!g) {
          g = {
            ...d.groups[0], id: randomUUID(), fileIds: [], label: `Bộ mới ${d.groups.length + 1}`
          };
          d.groups.push(g);
        }
        g.fileIds.push(...created.map(f => f.id));
      }
      else if (!d.groups.some(g => g.parentBundleId)) {
        for (const f of created.filter(f => f.docType.startsWith('invoice_'))) {
          const number = this.fileView(f).invoiceNumber, key = number ?? normalizeBundleStem(f.filename);
          let g = d.groups.find(g => g.label === key && !lockedGroups.has(g.id));
          if (!g) {
            let vendorId = a.role === 'vendor' ? a.vendorId : null;
            if (!vendorId)
              vendorId = detected.get(f.id) ?? null;
            g = {
              id: randomUUID(), label: key || f.filename, fileIds: [], retainedDocumentIds: [], reason: '', vendorId, purchaseOrderId: null, grnId: null, parentBundleId: null, parentUpdatedAt: null
            };
            d.groups.push(g);
          }
          g.fileIds.push(f.id);
        }
        for (const f of created.filter(f => !f.docType.startsWith('invoice_'))) {
          const stem = normalizeBundleStem(f.filename), candidates = d.groups.filter(g => g.label === stem && !lockedGroups.has(g.id));
          if (candidates.length === 1)
            candidates[0].fileIds.push(f.id);
        }
      }
      else
        d.groups[0].fileIds.push(...created.map(f => f.id));
      this.changed(d);
      await this.drafts.saveDraft(d, ctx);
    });
    return { ...await this.detail(a, id), uploadErrors: expanded.errors };
  }
  async update(a: AccountIdentity, id: string, input: {
    expectedRevision: number;
    groups: UploadGroup[];
  }) {
    const initial = await this.get(a, id);
    this.revision(initial, input.expectedRevision);
    for (const g of input.groups)
      await this.references(a, g);
    await this.transactions.run(async (ctx) => {
      const d = await this.get(a, id, ctx);
      this.revision(d, input.expectedRevision);
      const objects = await this.drafts.objects(id, ctx), jobs = await this.drafts.jobs(id, ctx);
      const allIds = input.groups.flatMap(g => g.fileIds);
      if (new Set(input.groups.map(g => g.id)).size !== input.groups.length || new Set(allIds).size !== allIds.length || allIds.some(id => !objects.some(o => o.id === id && o.state === 'live')))
        throw new BusinessError('VALIDATION_FAILED');
      for (const j of jobs.filter(j => j.state !== 'failed')) {
        if (!isDeepStrictEqual(d.groups.find(g => g.id === j.groupId), input.groups.find(g => g.id === j.groupId)))
          throw new BusinessError('STATE_CONFLICT');
      }
      for (const g of input.groups) {
        if (a.role === 'vendor' && !d.groups.some(old => old.id === g.id && old.purchaseOrderId === g.purchaseOrderId && old.grnId === g.grnId)) {
          if (g.purchaseOrderId || g.grnId)
            throw new BusinessError('FORBIDDEN');
        }
      }
      if (!isDeepStrictEqual(d.groups, input.groups)) {
        d.groups = input.groups;
        this.changed(d);
        await this.drafts.saveDraft(d, ctx);
      }
    });
    return this.detail(a, id);
  }
  async preview(a: AccountIdentity, id: string, revision: number) {
    const d = await this.get(a, id);
    this.revision(d, revision);
    const retries: UploadObjectRecord[] = [];
    for (const original of (await this.drafts.objects(id)).filter(o => o.error && o.state === 'live')) {
      const o = { ...original };
      try {
        const content = await this.storage.getObject(o.stored.storageKey, o.stored.storageBackend);
        o.extracted = await this.agent.extractDocument({
          filename: o.filename, mimeType: o.mimeType, docType: o.docType, content
        });
        o.error = null;
      }
      catch {
        o.error = 'Không trích xuất được tệp. Hãy kiểm tra và thử lại.';
      }
      retries.push(o);
    }
    await this.transactions.run(async (ctx) => {
      const current = await this.get(a, id, ctx);
      this.revision(current, revision);
      for (const o of retries) {
        const stored = await this.drafts.object(o.id, ctx);
        if (!stored || stored.state !== 'live' || stored.draftId !== id)
          throw new BusinessError('STATE_CONFLICT');
        await this.drafts.saveObject({ ...stored, extracted: o.extracted, error: o.error }, ctx);
      }
      current.previewExpiresAt = new Date(this.clock.now().getTime() + PREVIEW);
      await this.drafts.saveDraft(current, ctx);
    });
    return this.detail(a, id);
  }
  async confirm(a: AccountIdentity, id: string, input: {
    expectedRevision: number;
    operationId: string;
    groupIds: string[];
  }) {
    const initial = await this.get(a, id), beforeJobs = await this.drafts.jobs(id);
    const replay = beforeJobs.some(j => j.operationId === input.operationId);
    if (!replay) {
      this.revision(initial, input.expectedRevision);
      const files = await this.drafts.objects(id);
      for (const groupId of input.groupIds) {
        const group = initial.groups.find(g => g.id === groupId);
        if (!group || (await this.errors(a, group, files)).length)
          throw new BusinessError('STATE_CONFLICT');
      }
    }
    await this.transactions.run(async (ctx) => {
      const d = await this.get(a, id, ctx), jobs = await this.drafts.jobs(id, ctx);
      const command = json(input);
      const previous = jobs.filter(j => j.operationId === input.operationId);
      if (previous.length) {
        if (previous.some(j => j.ownerId !== a.id || j.command !== command))
          throw new BusinessError('STATE_CONFLICT');
        return;
      }
      this.revision(d, input.expectedRevision);
      if (!previewValid(d, this.clock.now()) || new Set(input.groupIds).size !== input.groupIds.length)
        throw new BusinessError('STATE_CONFLICT');
      for (const groupId of input.groupIds) {
        const group = d.groups.find(g => g.id === groupId);
        if (!group || jobs.some(j => j.groupId === groupId))
          throw new BusinessError('STATE_CONFLICT');
        await this.drafts.saveJob({
          id: randomUUID(), organizationId: a.organizationId, ownerId: a.id, draftId: id, groupId, operationId: input.operationId, command, state: 'pending', bundleId: randomUUID(), group, fileIds: group.fileIds, attempts: 0, leaseToken: null, leaseUntil: null, error: null, createdAt: this.clock.now()
        }, ctx);
      }
    });
    return this.detail(a, id);
  }
  async remove(a: AccountIdentity, id: string, revision: number) {
    await this.transactions.run(async (ctx) => {
      const d = await this.get(a, id, ctx);
      this.revision(d, revision);
      if ((await this.drafts.jobs(id, ctx)).some(j => ['pending', 'processing'].includes(j.state)))
        throw new BusinessError('STATE_CONFLICT');
      d.deletedAt = this.clock.now();
      d.previewExpiresAt = null;
      await this.drafts.saveDraft(d, ctx);
    });
  }
  async retry(a: AccountIdentity, id: string, jobId: string, revision: number) {
    const initial = await this.get(a, id);
    this.revision(initial, revision);
    const before = await this.drafts.job(jobId);
    if (!before || before.draftId !== id)
      throw new BusinessError('STATE_CONFLICT');
    const currentGroup = initial.groups.find(g => g.id === before.groupId);
    if (!currentGroup || (await this.errors(a, currentGroup, await this.drafts.objects(id))).length)
      throw new BusinessError('STATE_CONFLICT');
    await this.transactions.run(async (ctx) => {
      const d = await this.get(a, id, ctx);
      this.revision(d, revision);
      const j = await this.drafts.job(jobId, ctx);
      if (!j || j.draftId !== id || j.state !== 'failed' || !previewValid(d, this.clock.now()))
        throw new BusinessError('STATE_CONFLICT');
      j.group = currentGroup;
      j.fileIds = currentGroup.fileIds;
      j.state = 'pending';
      j.error = null;
      j.attempts = 0;
      await this.drafts.saveJob(j, ctx);
    });
    return this.detail(a, id);
  }
  async work() {
    const token = randomUUID(), j = await this.drafts.claim(this.clock.now(), new Date(this.clock.now().getTime() + 15 * 60000), token);
    if (!j)
      return false;
    const heartbeat = setInterval(() => {
      void this.drafts.heartbeat(j.id, token, new Date(this.clock.now().getTime() + 15 * 60000)).catch(() => undefined);
    }, 30000);
    try {
      const a = this.accounts.findActiveAccount ? await this.accounts.findActiveAccount(j.ownerId) : undefined;
      if (!a || a.organizationId !== j.organizationId)
        throw new BusinessError('FORBIDDEN');
      const d = await this.get(a, j.draftId);
      if (d.deletedAt)
        throw new BusinessError('STATE_CONFLICT');
      if (await this.repository.findBundleRawById(j.bundleId)) {
        throw new BusinessError('STATE_CONFLICT');
      }
      const objects = await this.drafts.objects(j.draftId);
      const selected = objects.filter(f => j.fileIds.includes(f.id));
      if (selected.length !== j.fileIds.length || selected.some(f => f.state !== 'live' || !f.extracted))
        throw new BusinessError('STATE_CONFLICT');
      if ((await this.errors(a, j.group, objects)).length)
        throw new BusinessError('STATE_CONFLICT');
      const prepared = [];
      for (const f of selected) {
        prepared.push({
          filename: f.filename, mimeType: f.mimeType, docType: f.docType, content: await this.storage.getObject(f.stored.storageKey, f.stored.storageBackend), stored: f.stored, extracted: f.extracted!, sourceDocumentId: f.sourceDocumentId ?? undefined
        });
      }
      if (j.group.parentBundleId) {
        const parent = await this.repository.getBundleDetail(j.group.parentBundleId);
        if (!parent)
          throw new BusinessError('STATE_CONFLICT');
        for (const id of j.group.retainedDocumentIds) {
          const f = parent.documents.find(v => v.id === id);
          if (!f || f.extractionStatus !== 'extracted')
            throw new BusinessError('STATE_CONFLICT');
          const content = await this.storage.getObject(f.storageKey, f.storageBackend);
          // Re-extract retained immutable bytes using the current adapter rather than inheriting edits or review confirmations.
          const extracted = await this.agent.extractDocument({
            filename: f.filename, mimeType: f.mimeType, docType: f.docType, content
          });
          prepared.push({
            filename: f.filename, mimeType: f.mimeType, docType: f.docType, content, stored: {
              storageKey: f.storageKey, storageBackend: f.storageBackend, sha256: f.sha256, byteSize: f.byteSize
            }, extracted, sourceDocumentId: f.id
          });
        }
      }
      await this.reconciliation.createBundles(a, {
        vendorId: j.group.vendorId ?? undefined, purchaseOrderId: j.group.purchaseOrderId ?? undefined, grnId: j.group.grnId ?? undefined, parentBundleId: j.group.parentBundleId ?? undefined, autoBundle: false, files: [], preparedSources: prepared, submission: {
          bundleId: j.bundleId, reason: j.group.reason, retainedDocumentIds: j.group.retainedDocumentIds, draftId: j.draftId, groupId: j.groupId, operationId: j.operationId, expectedParentUpdatedAt: j.group.parentUpdatedAt ?? undefined, commit: async (ctx, bundleId) => {
            const current = await this.drafts.job(j.id, ctx);
            if (current?.leaseToken !== token || current.state !== 'processing')
              throw new BusinessError('STATE_CONFLICT');
            for (const id of j.fileIds) {
              const f = await this.drafts.object(id, ctx);
              if (!f || f.state !== 'live')
                throw new BusinessError('STATE_CONFLICT');
            }
            await this.drafts.saveJob({
              ...current, state: 'accepted', bundleId, leaseUntil: null, error: null
            }, ctx);
          }
        }
      });
    }
    catch {
      await this.transactions.run(async (ctx) => {
        const current = await this.drafts.job(j.id, ctx);
        if (current?.leaseToken === token && current.state === 'processing')
          await this.drafts.saveJob({
            ...current, state: 'failed', leaseUntil: null, error: 'Chưa tiếp nhận nhóm này. Kiểm tra liên kết và chứng từ trước khi thử lại.'
          }, ctx);
      });
    }
    finally {
      clearInterval(heartbeat);
    }
    return true;
  }
  async cleanup() {
    const now = this.clock.now();
    for (const value of await this.drafts.cleanupCandidates(now)) {
      const deleting = await this.transactions.run(async (ctx) => {
        if (value.draftId)
          await this.drafts.draft(value.draftId, ctx);
        const f = await this.drafts.object(value.id, ctx);
        if (!f || f.state === 'deleted' || await this.drafts.referenced(f, now, ctx))
          return;
        f.state = 'deleting';
        await this.drafts.saveObject(f, ctx);
        return f;
      });
      if (!deleting || !this.storage.deleteObject)
        continue;
      try {
        await this.storage.deleteObject(deleting.stored.storageKey, deleting.stored.storageBackend);
        await this.transactions.run(ctx => this.drafts.saveObject({ ...deleting, state: 'deleted' }, ctx));
      }
      catch {
      }
    }
  }
  async activity(a: AccountIdentity, id: string) {
    const d = await this.reconciliation.getBundleDetail(a, id);
    const entries: Array<{
      id: string;
      at: string;
      title: string;
      body: string;
      role: string;
    }> = [{
        id: d.id, at: d.createdAt, title: `Tiếp nhận hồ sơ v${d.version}`, body: d.parentBundleId ? 'Đã nộp phiên chứng từ mới. Phiên trước được giữ trong lịch sử.' : 'Doanh nghiệp đã tiếp nhận chứng từ để đối chiếu.', role: 'system'
      }];
    for (const t of d.clarifications) {
      entries.push({
        id: t.id, at: t.createdAt, title: t.subject, body: 'Yêu cầu làm rõ được chia sẻ trong hồ sơ.', role: 'company'
      });
      for (const m of t.messages)
        entries.push({
          id: m.id, at: m.createdAt, title: m.authorRole === 'vendor' ? 'Nhà cung cấp phản hồi' : 'Doanh nghiệp phản hồi', body: m.body, role: m.authorRole === 'vendor' ? 'vendor' : 'company'
        });
      if (t.status === 'resolved')
        entries.push({
          id: `${t.id}-resolved`, at: t.updatedAt, title: 'Đã đóng yêu cầu làm rõ', body: t.subject, role: 'company'
        });
    }
    if (d.decidedAt)
      entries.push({
        id: `${d.id}-decision`, at: d.decidedAt, title: d.status === 'rejected' ? 'Hồ sơ chưa được chấp nhận' : 'Đã có quyết định phê duyệt', body: d.decisionReason ?? '', role: 'company'
      });
    return { entries: entries.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)), waitingOn: d.replacementId ? 'history' : d.clarifications.some(t => t.status === 'open') ? 'vendor' : ['approved', 'rejected', 'overridden'].includes(d.status) ? 'none' : 'company' };
  }
  async sourceOptions(a: AccountIdentity, bundleId: string) {
    const d = await this.reconciliation.getBundleDetail(a, bundleId);
    return {
      id: d.id, version: d.version, updatedAt: d.updatedAt, vendorId: d.vendorId, purchaseOrderId: d.purchaseOrderId, grnId: d.grnId, replacementId: d.replacementId, final: ['approved', 'overridden', 'rejected'].includes(d.status), documents: d.documents.map(f => ({ id: f.id, filename: f.filename, docType: f.docType }))
    };
  }
  async objectContent(a: AccountIdentity, id: string) {
    const f = await this.drafts.object(id);
    if (!f || f.state !== 'live')
      throw new BusinessError('NOT_FOUND');
    if (f.organizationId !== a.organizationId)
      throw new BusinessError('FORBIDDEN');
    if (f.threadId && f.bundleId) {
      await this.reconciliation.getBundleDetail(a, f.bundleId);
      if(!f.messageId&&(f.ownerId!==a.id||f.expiresAt<=this.clock.now()))throw new BusinessError('FORBIDDEN');
    }
    else if (f.draftId) {
      const d = await this.get(a, f.draftId);
      this.live(d);
    }
    else if (f.ownerId !== a.id || f.expiresAt <= this.clock.now())
      throw new BusinessError('FORBIDDEN');
    return { filename: f.filename, mimeType: f.mimeType, content: await this.storage.getObject(f.stored.storageKey, f.stored.storageBackend) };
  }
  async versionDiff(a: AccountIdentity, id: string): Promise<VersionDiff> {
    if (a.role === 'vendor')
      throw new BusinessError('FORBIDDEN');
    const current = await this.reconciliation.getBundleDetail(a, id);
    if (!current.parentBundleId)
      throw new BusinessError('STATE_CONFLICT');
    const previous = await this.reconciliation.getBundleDetail(a, current.parentBundleId);
    const scalar = (d: typeof current) => ({
      invoiceNumber: d.invoiceNumber, vendorTaxCode: d.vendorTaxCode, invoiceTotalVnd: d.matchResult?.threeWaySummary.invoiceTotalVnd ?? null, documents: d.documents.map(f => ({ filename: f.filename, docType: f.docType }))
    });
    const before = scalar(previous), after = scalar(current);
    const previousLines = [...previous.lineItems], currentLines = [...current.lineItems];
    const key = (l: typeof previousLines[number]) => l.matchedPoLineId ? `${l.matchedPoLineId}|${l.unit}` : null;
    const used = new Set<string>();
    const lines: VersionDiff['lines'] = [];
    for (const line of currentLines) {
      const k = key(line), candidates = k ? previousLines.filter(l => key(l) === k) : [], ambiguous = k && currentLines.filter(l => key(l) === k).length !== 1;
      const old = candidates.length === 1 && !ambiguous ? candidates[0] : null;
      if (old)
        used.add(old.id);
      lines.push({
        previousLineId: old?.id ?? null, currentLineId: line.id, confidence: old ? 'exact' : 'unpaired', before: old, after: line
      });
    }
    for (const line of previousLines.filter(l => !used.has(l.id)))
      lines.push({
        previousLineId: line.id, currentLineId: null, confidence: 'unpaired', before: line, after: null
      });
    const retained = new Set(current.documents.flatMap(d => typeof d.ocrPayload?.sourceDocumentId === 'string' ? [d.ocrPayload.sourceDocumentId] : []));
    const paired = new Set<string>();
    const sources: VersionDiff['sources'] = current.documents.map(d => {
      const origin = typeof d.ocrPayload?.sourceDocumentId === 'string' ? d.ocrPayload.sourceDocumentId : null;
      const candidates = previous.documents.filter(p => p.docType === d.docType && !retained.has(p.id));
      const newOfType = current.documents.filter(n => n.docType === d.docType && !n.ocrPayload?.sourceDocumentId);
      const old = origin ? previous.documents.find(p => p.id === origin) : candidates.length === 1 && newOfType.length === 1 ? candidates[0] : undefined;
      if (old)
        paired.add(old.id);
      return {
        documentId: d.id, filename: d.filename, originDocumentId: origin, previousDocumentId: old?.id ?? null, previousFilename: old?.filename ?? null, change: origin ? 'retained' : old ? 'replaced' : 'added'
      };
    });
    for (const old of previous.documents.filter(d => !paired.has(d.id)))
      sources.push({
        documentId: null, filename: old.filename, originDocumentId: null, previousDocumentId: old.id, previousFilename: old.filename, change: 'removed'
      });
    return {
      previousId: previous.id, currentId: current.id, previousVersion: previous.version, currentVersion: current.version, processing: ['uploaded', 'processing'].includes(current.status), sources, fields: Object.keys(before).filter(k => k !== 'documents').map(k => ({ key: k, before: before[k as keyof typeof before], after: after[k as keyof typeof after] })), lines
    };
  }
}
