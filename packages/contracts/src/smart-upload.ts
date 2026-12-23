import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';
export const uploadGroupSchema = z.object({
  id: idSchema, label: z.string().trim().min(1).max(200), fileIds: z.array(idSchema).max(50),
  vendorId: idSchema.nullable().default(null), purchaseOrderId: idSchema.nullable().default(null), grnId: idSchema.nullable().default(null),
  parentBundleId: idSchema.nullable().default(null), parentUpdatedAt: dateTimeSchema.nullable().default(null),
  retainedDocumentIds: z.array(idSchema).max(50).default([]), reason: z.string().max(2000).default(''),
}).strict();
export type UploadGroup = z.infer<typeof uploadGroupSchema>;
export const createUploadDraftSchema = z.object({ mode: z.enum(['automatic', 'manual']).default('automatic'), parentBundleId: idSchema.optional() }).strict();
export const updateUploadDraftSchema = z.object({ expectedRevision: z.number().int().min(1), groups: z.array(uploadGroupSchema).max(50) }).strict();
export const confirmUploadSchema = z.object({ expectedRevision: z.number().int().min(1), operationId: z.uuid(), groupIds: z.array(idSchema).min(1).max(50) }).strict();
export const revisionCommandSchema = z.object({ expectedRevision: z.number().int().min(1) }).strict();
export const sourceFileSchema = z.object({
  id: idSchema, filename: z.string(), docType: z.string(), byteSize: z.number(), error: z.string().nullable(), invoiceNumber: z.string().nullable(), sourceDocumentId: idSchema.nullable()
});
export type UploadFileView = z.infer<typeof sourceFileSchema>;
export const uploadJobViewSchema = z.object({
  id: idSchema, groupId: idSchema, label: z.string(), state: z.enum(['pending', 'processing', 'accepted', 'failed']), bundleId: idSchema.nullable(), error: z.string().nullable(), operationId: idSchema
});
export type UploadJobView = z.infer<typeof uploadJobViewSchema>;
export const uploadDraftViewSchema = z.object({
  id: idSchema, vendorId: idSchema.nullable(), mode: z.enum(['automatic', 'manual']), revision: z.number(), expiresAt: dateTimeSchema, updatedAt: dateTimeSchema, previewExpiresAt: dateTimeSchema.nullable(), expired: z.boolean(), expiringSoon: z.boolean(),
  uploadErrors: z.array(z.object({ filename: z.string(), error: z.string() })).default([]), files: z.array(sourceFileSchema), groups: z.array(uploadGroupSchema.extend({ errors: z.array(z.string()), job: uploadJobViewSchema.optional() })), unassignedFileIds: z.array(idSchema), jobs: z.array(uploadJobViewSchema)
});
export type UploadDraftView = z.infer<typeof uploadDraftViewSchema>;
export const clarificationAttachmentSchema = z.object({
  id: idSchema, filename: z.string(), mimeType: z.string(), byteSize: z.number(), createdAt: dateTimeSchema
});
export type ClarificationAttachment = z.infer<typeof clarificationAttachmentSchema>;
export const evidenceMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000), attachmentIds: z.array(idSchema).max(10), operationId: z.uuid(), resolve: z.boolean().default(false)
}).strict();
export const versionDiffSchema = z.object({
  previousId: idSchema, currentId: idSchema, previousVersion: z.number(), currentVersion: z.number(), processing: z.boolean(), sources: z.array(z.object({
    documentId: idSchema.nullable(), filename: z.string(), originDocumentId: idSchema.nullable(), previousDocumentId: idSchema.nullable(), previousFilename: z.string().nullable(), change: z.enum(['retained', 'replaced', 'added', 'removed'])
  })), fields: z.array(z.object({ key: z.string(), before: z.unknown(), after: z.unknown() })), lines: z.array(z.object({
    previousLineId: idSchema.nullable(), currentLineId: idSchema.nullable(), confidence: z.enum(['exact', 'unpaired']), before: z.unknown(), after: z.unknown()
  }))
});
export type VersionDiff = z.infer<typeof versionDiffSchema>;
