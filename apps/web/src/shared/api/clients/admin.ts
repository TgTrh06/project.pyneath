import type {
  AuditEvent,
  ChainVerifyResult,
  CreateGrnInput,
  CreateMstWatchlistEntryInput,
  CreatePurchaseOrderInput,
  CreateVendorBankAccountInput,
  CreateVendorInput,
  GoodsReceiptNote,
  MstWatchlistEntry,
  PipelineMetrics,
  PurchaseOrder,
  TolerancePolicy,
  UpsertTolerancePolicyInput,
  Vendor,
  VendorBankAccount,
} from '@pyneath/contracts';
import { apiUrl } from '../config';
import { downloadText, mutation, request } from '../transport';

export const createVendor = (input: CreateVendorInput) =>
  mutation<{ vendor: Vendor }>('/reconciliation/vendors', 'POST', input);

export const listVendorBankAccounts = (vendorId: string) =>
  request<{ bankAccounts: VendorBankAccount[] }>(
    `/reconciliation/vendors/${encodeURIComponent(vendorId)}/bank-accounts`,
  );

export const addVendorBankAccount = (vendorId: string, input: CreateVendorBankAccountInput) =>
  mutation<{ bankAccount: VendorBankAccount }>(
    `/reconciliation/vendors/${encodeURIComponent(vendorId)}/bank-accounts`,
    'POST',
    input,
  );

export const listMstWatchlist = () =>
  request<{ entries: MstWatchlistEntry[] }>('/reconciliation/mst-watchlist');

export const addMstWatchlistEntry = (input: CreateMstWatchlistEntryInput) =>
  mutation<{ entry: MstWatchlistEntry }>('/reconciliation/mst-watchlist', 'POST', input);

export const deleteMstWatchlistEntry = (entryId: string) =>
  mutation<void>(`/reconciliation/mst-watchlist/${encodeURIComponent(entryId)}`, 'DELETE');

export const listTolerancePolicies = () =>
  request<{ policies: TolerancePolicy[]; defaultPolicy: TolerancePolicy }>('/reconciliation/tolerance-policies');

export const upsertTolerancePolicy = (input: UpsertTolerancePolicyInput) =>
  mutation<{ policy: TolerancePolicy }>('/reconciliation/tolerance-policies', 'POST', input);

export const createPurchaseOrder = (input: CreatePurchaseOrderInput) =>
  mutation<{ purchaseOrder: PurchaseOrder }>('/reconciliation/purchase-orders', 'POST', input);

export const createGrn = (input: CreateGrnInput) =>
  mutation<{ grn: GoodsReceiptNote }>('/reconciliation/grns', 'POST', input);

export const listAuditEvents = () =>
  request<{ events: AuditEvent[] }>('/reconciliation/audit-events');

export const verifyAuditChain = () =>
  mutation<{ result: ChainVerifyResult }>('/reconciliation/audit-events/verify', 'POST', {});

export const getAuditExportUrl = (format: 'csv' | 'json') =>
  `${apiUrl}/reconciliation/audit-events/export?format=${format}`;

export const downloadAuditExport = (format: 'csv' | 'json') =>
  downloadText(`/reconciliation/audit-events/export?format=${format}`);

export const getPipelineMetrics = () =>
  request<{ metrics: PipelineMetrics }>('/reconciliation/metrics');
