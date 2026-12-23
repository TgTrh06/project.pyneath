import type { ReconciliationBundleDetail, ReconciliationBundleSummary } from '@pyneath/contracts';
import type { BundleRecord } from '../domain/reconciliation';
import type { BundleDetailRecord } from './reconciliation.ports';

export function projectBundleSummary(bundle: BundleRecord): ReconciliationBundleSummary {
  return {
    id: bundle.id,
    replacementId: bundle.reviewLedger?.revocation?.replacementId ?? bundle.reviewLedger?.supersededBy,
    organizationId: bundle.organizationId,
    vendorId: bundle.vendorId,
    ...(bundle.vendorName ? { vendorName: bundle.vendorName } : {}),
    purchaseOrderId: bundle.purchaseOrderId,
    grnId: bundle.grnId,
    bundleCode: bundle.bundleCode,
    version: bundle.version,
    parentBundleId: bundle.parentBundleId,
    invoiceNumber: bundle.invoiceNumber,
    invoiceSeries: bundle.invoiceSeries,
    vendorTaxCode: bundle.vendorTaxCode,
    status: bundle.status,
    riskLevel: bundle.riskLevel,
    fieldCorrectionRate: bundle.fieldCorrectionRate,
    ocrEditedFieldsCount: bundle.ocrEditedFieldsCount,
    ocrTotalFieldsCount: bundle.ocrTotalFieldsCount,
    editedFieldKeys: bundle.editedFieldKeys,
    submittedBy: bundle.submittedBy,
    proposedBy: bundle.proposedBy,
    proposedAt: bundle.proposedAt ? bundle.proposedAt.toISOString() : null,
    decidedBy: bundle.decidedBy,
    decisionReason: bundle.decisionReason,
    decidedAt: bundle.decidedAt ? bundle.decidedAt.toISOString() : null,
    createdAt: bundle.createdAt.toISOString(),
    updatedAt: bundle.updatedAt.toISOString(),
  };
}

export function projectBundleDetail(detail: BundleDetailRecord): ReconciliationBundleDetail {
  return {
    ...projectBundleSummary(detail.bundle),
    vendor: detail.vendor
      ? {
          ...detail.vendor,
          createdAt: detail.vendor.createdAt.toISOString(),
        }
      : null,
    purchaseOrder: detail.purchaseOrder
      ? {
          ...detail.purchaseOrder,
          issuedAt: detail.purchaseOrder.issuedAt.toISOString(),
          createdAt: detail.purchaseOrder.createdAt.toISOString(),
        }
      : null,
    grn: detail.grn
      ? {
          ...detail.grn,
          receivedAt: detail.grn.receivedAt.toISOString(),
          createdAt: detail.grn.createdAt.toISOString(),
        }
      : null,
    documents: detail.documents.map(doc => ({
      id: doc.id,
      bundleId: doc.bundleId,
      docType: doc.docType,
      filename: doc.filename,
      mimeType: doc.mimeType,
      byteSize: doc.byteSize,
      sha256: doc.sha256,
      storageBackend: doc.storageBackend,
      extractionStatus: doc.extractionStatus,
      extractionProvider: doc.extractionProvider,
      ocrPayload: doc.ocrPayload,
      boundingBoxes: doc.boundingBoxes,
      xmlParsedFields: doc.xmlParsedFields,
      editedFields: doc.editedFields,
      createdAt: doc.createdAt.toISOString(),
    })),
    lineItems: detail.lineItems,
    matchResult: detail.matchResult
      ? {
          ...detail.matchResult,
          computedAt: detail.matchResult.computedAt.toISOString(),
        }
      : null,
    clarifications: detail.clarifications.map(thread => ({
      ...thread,
      createdAt: thread.createdAt.toISOString(),
      updatedAt: thread.updatedAt.toISOString(),
      messages: thread.messages.map(msg => ({
        ...msg,
        createdAt: msg.createdAt.toISOString(),
      })),
    })),
  };
}
