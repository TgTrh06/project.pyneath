import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';
import type { ReconciliationBundleDetail } from './reconciliation';

export const contextualCommandSchema = z.object({
  operationId: z.uuid(), expectedUpdatedAt: dateTimeSchema, expectedPolicyRevision: dateTimeSchema,
  action: z.enum(['return', 'resolve_return', 'request_risk', 'conclude_risk']),
  reason: z.string().trim().min(5).max(2000),
  findingKey: z.string().max(20000).optional(),
  conclusion: z.enum(['cleared', 'needs_evidence', 'confirmed']).optional(),
  documentIds: z.array(idSchema).max(30).default([]),
  messageIds: z.array(idSchema).max(30).optional(),
}).strict().superRefine((v, ctx) => {
  if (v.action === 'conclude_risk' && (!v.findingKey || !v.conclusion || !(v.documentIds.length+(v.messageIds?.length??0))))
    ctx.addIssue({ code: 'custom', message: 'Cần chọn cảnh báo, căn cứ và kết luận.', path: ['conclusion'] });
});
export type ContextualCommand = z.infer<typeof contextualCommandSchema>;
export const contextualStateSchema = z.object({
  returned: z.object({ reason: z.string(), actorId: idSchema, at: dateTimeSchema }).nullable(),
  verifications: z.array(z.object({ findingKey: z.string(), fingerprint: z.string(), conclusion: z.enum(['cleared','needs_evidence','confirmed']),
    reason: z.string(), documentIds: z.array(idSchema), messageIds: z.array(idSchema).optional(), actorId: idSchema, at: dateTimeSchema })),
  requests: z.array(z.object({ reason: z.string(), actorId: idSchema, at: dateTimeSchema })),
});
export type ContextualState = z.infer<typeof contextualStateSchema>;
export function findingKey(finding: NonNullable<ReconciliationBundleDetail['matchResult']>['fraudFindings'][number]): string {
  return JSON.stringify(finding);
}
/** Bind every conclusion to current evidence and policy, independent of review timestamp. */
export function riskFingerprint(bundle: ReconciliationBundleDetail, policyRevision: string, messageIds: string[] = []): string {
  const baseline:unknown[]=[bundle.id,bundle.version,policyRevision,bundle.purchaseOrder,bundle.grn,
    [...bundle.documents].sort((a,b)=>a.id.localeCompare(b.id)).map(d=>[d.id,d.sha256,d.editedFields??{},d.xmlParsedFields,d.ocrPayload]),bundle.matchResult?.fraudFindings];
  // Preserve fingerprints written before shared message evidence was supported.
  if(messageIds.length)baseline.push([...new Set(messageIds)].sort().map(id=>{const thread=bundle.clarifications.find(t=>t.messages.some(m=>m.id===id));const message=thread?.messages.find(m=>m.id===id);return [id,thread?.status??null,message?.body??null];}));
  return JSON.stringify(baseline);
}

export const revokeDecisionSchema = z.object({ operationId: z.uuid(), expectedUpdatedAt: dateTimeSchema,
  reason: z.string().trim().min(5).max(2000) }).strict();
export type RevokeDecision = z.infer<typeof revokeDecisionSchema>;
