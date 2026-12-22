import {
  reconciliationSseEventSchema,
  type BundleStatus,
  type CheckerDecisionInput,
  type ClarificationMessage,
  type ClarificationThread,
  type CreateClarificationMessageInput,
  type CreateClarificationThreadInput,
  type GoodsReceiptNote,
  type MakerProposeInput,
  type OcrFieldEditInput,
  type PurchaseOrder,
  type ReconciliationBundleDetail,
  type ReconciliationBundleSummary,
  type ReconciliationSseEvent,
  type Vendor,
} from '@pyneath/contracts';
import { apiUrl } from '../config';
import { mutation, request, uploadFormData } from '../transport';

export const listBundles = (status?: BundleStatus | 'all') => {
  const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return request<{ bundles: ReconciliationBundleSummary[] }>(`/reconciliation/bundles${query}`);
};

export const getBundle = (bundleId: string) =>
  request<{ bundle: ReconciliationBundleDetail }>(`/reconciliation/bundles/${encodeURIComponent(bundleId)}`);

export const uploadBundles = (formData: FormData, idempotencyKey?: string) =>
  uploadFormData<{ bundles: ReconciliationBundleDetail[] }>('/reconciliation/bundles', formData, idempotencyKey);

export const editOcrFields = (bundleId: string, input: OcrFieldEditInput) =>
  mutation<{ bundle: ReconciliationBundleDetail }>(
    `/reconciliation/bundles/${encodeURIComponent(bundleId)}/ocr-fields`,
    'PATCH',
    input,
  );

export const createClarificationThread = (bundleId: string, input: CreateClarificationThreadInput) =>
  mutation<{ thread: ClarificationThread }>(
    `/reconciliation/bundles/${encodeURIComponent(bundleId)}/clarifications`,
    'POST',
    input,
  );

export const postClarificationMessage = (threadId: string, input: CreateClarificationMessageInput) =>
  mutation<{ message: ClarificationMessage; thread?: ClarificationThread }>(
    `/reconciliation/clarifications/${encodeURIComponent(threadId)}/messages`,
    'POST',
    input,
  );

export const proposeApproval = (bundleId: string, input: MakerProposeInput = {}) =>
  mutation<{ bundle: ReconciliationBundleDetail }>(
    `/reconciliation/bundles/${encodeURIComponent(bundleId)}/propose-approval`,
    'POST',
    input,
  );

export const submitCheckerDecision = (bundleId: string, input: CheckerDecisionInput) =>
  mutation<{ bundle: ReconciliationBundleDetail }>(
    `/reconciliation/bundles/${encodeURIComponent(bundleId)}/decision`,
    'POST',
    input,
  );

export const getDocumentContentUrl = (docId: string) =>
  `${apiUrl}/reconciliation/documents/${encodeURIComponent(docId)}/content`;

export const listVendors = () =>
  request<{ vendors: Vendor[] }>('/reconciliation/vendors');

export const listPurchaseOrders = () =>
  request<{ purchaseOrders: PurchaseOrder[] }>('/reconciliation/purchase-orders');

export const listGrns = () =>
  request<{ grns: GoodsReceiptNote[] }>('/reconciliation/grns');

export function subscribeBundleStream(
  bundleId: string,
  onEvent: (event: ReconciliationSseEvent) => void,
  onError?: () => void,
): () => void {
  if (typeof EventSource === 'undefined') {
    return () => {};
  }
  const source = new EventSource(
    `${apiUrl}/reconciliation/bundles/${encodeURIComponent(bundleId)}/stream`,
    { withCredentials: true },
  );

  const handlePayload = (raw: string) => {
    try {
      const parsed = reconciliationSseEventSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        onEvent(parsed.data);
        if (parsed.data.type === 'done' || parsed.data.type === 'error') {
          source.close();
        }
      }
    } catch {
      // Ignore malformed SSE frame
    }
  };

  source.onmessage = evt => handlePayload(evt.data);
  for (const eventName of ['stage', 'ocr_progress', 'match_completed', 'done', 'error']) {
    source.addEventListener(eventName, evt => {
      handlePayload((evt as MessageEvent<string>).data);
    });
  }
  source.onerror = () => {
    onError?.();
  };

  return () => {
    source.close();
  };
}

export const reviewOcrFields = (bundleId: string, input: import('@pyneath/contracts').ReviewCommand) =>
  mutation<{ bundle: ReconciliationBundleDetail }>(`/reconciliation/bundles/${encodeURIComponent(bundleId)}/ocr-review`, 'POST', input);
export const verifyExceptionEvidence = (bundleId: string, input: import('@pyneath/contracts').ExceptionEvidence) =>
  mutation<{ bundle: ReconciliationBundleDetail }>(`/reconciliation/bundles/${encodeURIComponent(bundleId)}/exception-evidence`, 'POST', input);
