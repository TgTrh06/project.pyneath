import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  ExpenseMismatchReason,
  FraudFlag,
  InvoiceExtractedFields,
  InvoiceLineItem,
  InvoiceOverrideRecord,
  InvoiceSignatureDetails,
} from '@verune/contracts';
import { organizations, users } from '../../identity/infrastructure/identity.schema';

export const vendors = pgTable(
  'vendors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    taxCode: text('tax_code').notNull(),
    email: text('email').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique('vendors_org_tax_code_uidx').on(table.organizationId, table.taxCode)],
);

export const mstWatchlist = pgTable(
  'mst_watchlist',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    taxCode: text('tax_code').notNull(),
    companyName: text('company_name').notNull().default(''),
    riskLevel: text('risk_level').notNull(),
    reason: text('reason').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique('mst_watchlist_org_tax_code_uidx').on(table.organizationId, table.taxCode)],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    prevHash: text('prev_hash').notNull(),
    eventHash: text('event_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique('audit_events_org_seq_uidx').on(table.organizationId, table.seq)],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    currency: text('currency').notNull().default('VND'),
    expectedSubtotalVnd: bigint('expected_subtotal_vnd', { mode: 'number' }).notNull(),
    expectedVatVnd: bigint('expected_vat_vnd', { mode: 'number' }).notNull().default(0),
    expectedTotalVnd: bigint('expected_total_vnd', { mode: 'number' }).notNull(),
    vatRatePct: integer('vat_rate_pct'),
    dueDate: text('due_date'),
    status: text('status').notNull().default('assigned'),
    activeInvoiceId: uuid('active_invoice_id'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    proposedBy: uuid('proposed_by').references(() => users.id, { onDelete: 'set null' }),
    proposedAt: timestamp('proposed_at', { withTimezone: true }),
    proposalNote: text('proposal_note'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decisionReason: text('decision_reason'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    reopenedAt: timestamp('reopened_at', { withTimezone: true }),
    reopenedReason: text('reopened_reason'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledReason: text('cancelled_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    unique('expenses_org_code_uidx').on(table.organizationId, table.code),
    index('expenses_org_status_idx').on(table.organizationId, table.status),
    index('expenses_org_vendor_idx').on(table.organizationId, table.vendorId),
    index('expenses_org_status_due_idx').on(table.organizationId, table.status, table.dueDate),
  ],
);

export const expenseInvoices = pgTable(
  'expense_invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    version: integer('version').notNull().default(1),
    isActive: boolean('is_active').notNull().default(true),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    storageKey: text('storage_key').notNull(),
    storageBackend: text('storage_backend').notNull(),
    extractedFields: jsonb('extracted_fields').$type<InvoiceExtractedFields | null>(),
    editedFields: jsonb('edited_fields').$type<Partial<InvoiceExtractedFields> | null>(),
    templateCode: text('template_code'),
    taxAuthorityCode: text('tax_authority_code'),
    sellerBankAccount: text('seller_bank_account'),
    sellerBankName: text('seller_bank_name'),
    hasDigitalSignature: boolean('has_digital_signature'),
    signatureValid: boolean('signature_valid'),
    signatureDetails: jsonb('signature_details').$type<InvoiceSignatureDetails | null>(),
    lineItems: jsonb('line_items').$type<InvoiceLineItem[]>().notNull().default([]),
    fieldConfidences: jsonb('field_confidences').$type<Record<string, number>>().notNull().default({}),
    overrideHistory: jsonb('override_history').$type<InvoiceOverrideRecord[]>().notNull().default([]),
    matchStatus: text('match_status').notNull().default('pending'),
    mismatchReasons: jsonb('mismatch_reasons').$type<ExpenseMismatchReason[]>().notNull().default([]),
    fraudFindings: jsonb('fraud_findings').$type<FraudFlag[]>().notNull().default([]),
    extractionProvider: text('extraction_provider'),
    submittedBy: uuid('submitted_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    unique('expense_invoices_expense_version_uidx').on(table.expenseId, table.version),
    index('expense_invoices_expense_idx').on(table.expenseId),
    index('expense_invoices_org_sha256_idx').on(table.organizationId, table.sha256),
  ],
);

export const extractionJobs = pgTable(
  'extraction_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => expenseInvoices.id, { onDelete: 'cascade' }),
    queueJobId: text('queue_job_id'),
    status: text('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    lastError: text('last_error'),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lockedBy: text('locked_by'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index('extraction_jobs_invoice_idx').on(table.invoiceId),
    index('extraction_jobs_status_idx').on(table.status),
    index('extraction_jobs_claim_idx').on(table.status, table.lockedUntil),
  ],
);

export const expenseComments = pgTable(
  'expense_comments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull(),
    authorRole: text('author_role').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('expense_comments_expense_idx').on(table.expenseId, table.createdAt)],
);

export const organizationCounters = pgTable(
  'organization_counters',
  {
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull(),
    nextValue: integer('next_value').notNull().default(1),
  },
  table => [primaryKey({ name: 'organization_counters_pk', columns: [table.organizationId, table.scope] })],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    linkPath: text('link_path').notNull().default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    readAt: timestamp('read_at', { withTimezone: true }),
    emailStatus: text('email_status').notNull().default('pending'),
    emailError: text('email_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index('notifications_recipient_idx').on(table.recipientUserId, table.createdAt),
    index('notifications_recipient_unread_idx').on(table.recipientUserId, table.readAt),
  ],
);
