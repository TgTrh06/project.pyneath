import { pgTable, uuid, text, integer, jsonb, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { organizations, users } from '../../identity/infrastructure/identity.schema';
import type { UploadGroup } from '@verune/contracts';
import type { UploadObjectRecord, UploadJobRecord, EvidenceOperation } from '../application/smart-upload.types';
export const uploadDrafts = pgTable('upload_drafts', {
  id: uuid('id').primaryKey(), organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }), ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }), vendorId: uuid('vendor_id'), mode: text('mode').notNull(), revision: integer('revision').notNull(), groups: jsonb('groups').$type<UploadGroup[]>().notNull(), expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(), previewExpiresAt: timestamp('preview_expires_at', { withTimezone: true }), deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, t => [index('upload_draft_owner_idx').on(t.organizationId, t.ownerId)]);
export const uploadObjects = pgTable('upload_objects', {
  id: uuid('id').primaryKey(), organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }), draftId: uuid('draft_id').references(() => uploadDrafts.id, { onDelete: 'cascade' }), threadId: uuid('thread_id'), state: text('state').notNull(), expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), data: jsonb('data').$type<UploadObjectRecord>().notNull(),
}, t => [index('upload_object_draft_idx').on(t.draftId), index('upload_object_expiry_idx').on(t.state, t.expiresAt)]);
export const uploadJobs = pgTable('upload_jobs', {
  id: uuid('id').primaryKey(), organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }), draftId: uuid('draft_id').notNull().references(() => uploadDrafts.id, { onDelete: 'cascade' }), groupId: uuid('group_id').notNull(), operationId: uuid('operation_id').notNull(), state: text('state').notNull(), leaseUntil: timestamp('lease_until', { withTimezone: true }), data: jsonb('data').$type<UploadJobRecord>().notNull(),
}, t => [uniqueIndex('upload_group_once_idx').on(t.draftId, t.groupId), index('upload_job_claim_idx').on(t.state, t.leaseUntil)]);
export const evidenceOperations = pgTable('evidence_operations', {
  id: uuid('id').primaryKey(), organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }), data: jsonb('data').$type<EvidenceOperation>().notNull(),
});
