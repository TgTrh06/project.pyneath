import type { AccountRole, WorkGroup, WorkReason } from '@pyneath/contracts';
import type { BundleRecord } from '../domain/reconciliation';
import type { WorkEvidence } from './reconciliation.ports';

export function classifyWork(role: AccountRole, bundle: BundleRecord,
  documents: WorkEvidence['documents'], match: WorkEvidence['matches'][number] | undefined, threads: WorkEvidence['threads']
): { workGroup: WorkGroup; workReasons: WorkReason[] } {
  if (bundle.reviewLedger?.supersededBy || bundle.reviewLedger?.revocation) return { workGroup: 'completed', workReasons: [] };
  if (['approved', 'rejected', 'overridden'].includes(bundle.status)) return { workGroup: 'completed', workReasons: [] };
  const open = threads.some(t => t.status === 'open');
  const replied = threads.some(t => t.status === 'vendor_replied');
  if (role === 'vendor') return open
    ? { workGroup: 'needs_action', workReasons: ['reply_required'] }
    : { workGroup: 'waiting', workReasons: [bundle.status === 'uploaded' || bundle.status === 'processing' ? 'system_processing' : 'awaiting_response'] };
  const reasons: WorkReason[] = [];
  if (documents.some(d => d.extractionStatus === 'failed')) reasons.push('extraction_failed');
  if (bundle.status === 'uploaded' || bundle.status === 'processing') return reasons.length
    ? { workGroup: 'needs_action', workReasons: reasons }
    : { workGroup: 'waiting', workReasons: ['system_processing'] };
  if (!match || bundle.status === 'needs_review' || documents.some(d => d.extractionStatus === 'pending' || d.boundingBoxes.some(b => b.needsReview))) reasons.push('ocr_review');
  if (!documents.some(d => ['invoice_xml', 'invoice_pdf', 'invoice_image'].includes(d.docType)) ||
      (!bundle.purchaseOrderId && !documents.some(d => d.docType === 'po_pdf')) ||
      (!bundle.grnId && !documents.some(d => d.docType === 'grn_pdf'))) reasons.push('missing_documents');
  if (bundle.status === 'discrepancy' || match && (match.overallStatus === 'mismatch' || !match.threeWaySummary.withinTolerance || match.discrepancies.some(d => !d.withinTolerance))) reasons.push('discrepancy');
  if (bundle.status === 'fraud_flagged' || match?.fraudFindings.length) reasons.push('risk_verification');
  if (replied) reasons.push('response_received');
  if (reasons.length) return { workGroup: 'needs_action', workReasons: reasons };
  if (open) return { workGroup: 'waiting', workReasons: ['awaiting_response'] };
  if (bundle.proposedBy && bundle.status === 'proposed_approval') return { workGroup: 'awaiting_approval', workReasons: [] };
  if (match && ['matched', 'tolerance_pass'].includes(match.overallStatus) && match.threeWaySummary.withinTolerance &&
      documents.every(d => d.extractionStatus === 'extracted'))
    return { workGroup: 'needs_action', workReasons: ['ready_to_submit'] };
  return { workGroup: 'needs_action', workReasons: ['ocr_review'] };
}
