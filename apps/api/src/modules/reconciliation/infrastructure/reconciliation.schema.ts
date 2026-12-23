import { sql } from 'drizzle-orm';
import {
  AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  DiscrepancyItem,
  FraudFlag,
  OcrBoundingBox,
  PipelineTraceStep,
  SemanticMatch,
  ThreeWaySummary,
  XmlParsedFields,
} from '@pyneath/contracts';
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

export const vendorBankAccounts = pgTable(
  'vendor_bank_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    bankName: text('bank_name').notNull(),
    accountNumber: text('account_number').notNull(),
    accountHolder: text('account_holder').notNull(),
    isVerified: boolean('is_verified').notNull().default(true),
    isPrimary: boolean('is_primary').notNull().default(false),
    verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('vendor_bank_accounts_vendor_idx').on(table.vendorId)],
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

export const tolerancePolicies = pgTable('tolerance_policies', {
  ocrRequiredThreshold: integer('ocr_required_threshold').notNull().default(85),
  exceptionCodes: jsonb('exception_codes').$type<string[]>().notNull().default([]),
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  priceTolerancePct: numeric('price_tolerance_pct', { precision: 6, scale: 3 }).notNull().default('2.000'),
  qtyTolerancePct: numeric('qty_tolerance_pct', { precision: 6, scale: 3 }).notNull().default('0.000'),
  amountToleranceVnd: bigint('amount_tolerance_vnd', { mode: 'number' }).notNull().default(50000),
  autoApproveMaxVnd: bigint('auto_approve_max_vnd', { mode: 'number' }).notNull().default(0),
  isDefault: boolean('is_default').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [check('ocr_required_threshold_range', sql`${table.ocrRequiredThreshold} BETWEEN 50 AND 99`)]);

export const purchaseOrders = pgTable(
  'purchase_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    poNumber: text('po_number').notNull(),
    currency: text('currency').notNull().default('VND'),
    subtotalVnd: bigint('subtotal_vnd', { mode: 'number' }).notNull(),
    vatVnd: bigint('vat_vnd', { mode: 'number' }).notNull(),
    totalVnd: bigint('total_vnd', { mode: 'number' }).notNull(),
    status: text('status').notNull().default('open'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique('purchase_orders_org_po_number_uidx').on(table.organizationId, table.poNumber)],
);

export const poLineItems = pgTable(
  'po_line_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    purchaseOrderId: uuid('purchase_order_id')
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: 'cascade' }),
    lineNo: integer('line_no').notNull(),
    sku: text('sku').notNull().default(''),
    description: text('description').notNull(),
    unit: text('unit').notNull().default('cái'),
    quantity: numeric('quantity', { precision: 14, scale: 4 }).notNull(),
    unitPriceVnd: bigint('unit_price_vnd', { mode: 'number' }).notNull(),
    vatRate: numeric('vat_rate', { precision: 5, scale: 2 }).notNull().default('10.00'),
    lineTotalVnd: bigint('line_total_vnd', { mode: 'number' }).notNull(),
  },
  table => [index('po_line_items_po_idx').on(table.purchaseOrderId)],
);

export const goodsReceiptNotes = pgTable(
  'goods_receipt_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    purchaseOrderId: uuid('purchase_order_id')
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    grnNumber: text('grn_number').notNull(),
    warehouse: text('warehouse').notNull().default('Kho Trung Tâm'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique('goods_receipt_notes_org_grn_number_uidx').on(table.organizationId, table.grnNumber)],
);

export const grnLineItems = pgTable(
  'grn_line_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    grnId: uuid('grn_id')
      .notNull()
      .references(() => goodsReceiptNotes.id, { onDelete: 'cascade' }),
    poLineItemId: uuid('po_line_item_id').references(() => poLineItems.id, { onDelete: 'set null' }),
    lineNo: integer('line_no').notNull(),
    description: text('description').notNull(),
    receivedQty: numeric('received_qty', { precision: 14, scale: 4 }).notNull(),
    unit: text('unit').notNull().default('cái'),
  },
  table => [index('grn_line_items_grn_idx').on(table.grnId)],
);

export const reconciliationBundles = pgTable(
  'reconciliation_bundles',
  {
    reviewLedger: jsonb('review_ledger').$type<import('@pyneath/contracts').ReviewLedger>().notNull().default({}),
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    purchaseOrderId: uuid('purchase_order_id').references(() => purchaseOrders.id, { onDelete: 'set null' }),
    grnId: uuid('grn_id').references(() => goodsReceiptNotes.id, { onDelete: 'set null' }),
    bundleCode: text('bundle_code').notNull(),
    version: integer('version').notNull().default(1),
    parentBundleId: uuid('parent_bundle_id').references((): AnyPgColumn => reconciliationBundles.id, {
      onDelete: 'set null',
    }),
    invoiceNumber: text('invoice_number'),
    invoiceSeries: text('invoice_series'),
    vendorTaxCode: text('vendor_tax_code'),
    status: text('status').notNull(),
    riskLevel: text('risk_level').notNull().default('low'),
    fieldCorrectionRate: numeric('field_correction_rate', { precision: 6, scale: 4 }).notNull().default('0'),
    ocrEditedFieldsCount: integer('ocr_edited_fields_count').notNull().default(0),
    ocrTotalFieldsCount: integer('ocr_total_fields_count').notNull().default(0),
    editedFieldKeys: jsonb('edited_field_keys').$type<string[]>().notNull().default([]),
    submittedBy: uuid('submitted_by').references(() => users.id, { onDelete: 'set null' }),
    proposedBy: uuid('proposed_by').references(() => users.id, { onDelete: 'set null' }),
    proposedAt: timestamp('proposed_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decisionReason: text('decision_reason'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    check('review_ledger_object', sql`jsonb_typeof(${table.reviewLedger}) = 'object'`),
    uniqueIndex('reconciliation_bundle_one_successor').on(table.parentBundleId).where(sql`${table.parentBundleId} IS NOT NULL`),
    index('reconciliation_bundles_org_status_idx').on(table.organizationId, table.status),
    index('reconciliation_bundles_vendor_idx').on(table.organizationId, table.vendorId),
  ],
);

export const reconciliationDocuments = pgTable(
  'reconciliation_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    bundleId: uuid('bundle_id')
      .notNull()
      .references(() => reconciliationBundles.id, { onDelete: 'cascade' }),
    docType: text('doc_type').notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    storageKey: text('storage_key').notNull(),
    storageBackend: text('storage_backend').notNull(),
    extractionStatus: text('extraction_status').notNull().default('pending'),
    extractionProvider: text('extraction_provider'),
    ocrPayload: jsonb('ocr_payload').$type<Record<string, unknown> | null>(),
    boundingBoxes: jsonb('bounding_boxes').$type<OcrBoundingBox[]>().notNull().default([]),
    xmlParsedFields: jsonb('xml_parsed_fields').$type<XmlParsedFields | null>(),
    editedFields: jsonb('edited_fields').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index('reconciliation_documents_bundle_idx').on(table.bundleId),
    index('reconciliation_documents_org_sha256_idx').on(table.organizationId, table.sha256),
  ],
);

export const invoiceLineItems = pgTable(
  'invoice_line_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bundleId: uuid('bundle_id')
      .notNull()
      .references(() => reconciliationBundles.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    lineNo: integer('line_no').notNull(),
    description: text('description').notNull(),
    unit: text('unit').notNull().default('cái'),
    quantity: numeric('quantity', { precision: 14, scale: 4 }).notNull(),
    unitPriceVnd: bigint('unit_price_vnd', { mode: 'number' }).notNull(),
    vatRate: numeric('vat_rate', { precision: 5, scale: 2 }).notNull().default('10.00'),
    vatAmountVnd: bigint('vat_amount_vnd', { mode: 'number' }).notNull().default(0),
    lineTotalVnd: bigint('line_total_vnd', { mode: 'number' }).notNull(),
    confidence: numeric('confidence', { precision: 5, scale: 4 }).notNull().default('1.0000'),
    matchedPoLineId: uuid('matched_po_line_id').references(() => poLineItems.id, { onDelete: 'set null' }),
    matchedGrnLineId: uuid('matched_grn_line_id').references(() => grnLineItems.id, { onDelete: 'set null' }),
    semanticScore: numeric('semantic_score', { precision: 5, scale: 4 }),
    matchExplanation: text('match_explanation'),
  },
  table => [index('invoice_line_items_bundle_idx').on(table.bundleId)],
);

export const matchResults = pgTable('match_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  bundleId: uuid('bundle_id')
    .notNull()
    .unique()
    .references(() => reconciliationBundles.id, { onDelete: 'cascade' }),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  overallStatus: text('overall_status').notNull(),
  threeWaySummary: jsonb('three_way_summary').$type<ThreeWaySummary>().notNull(),
  discrepancies: jsonb('discrepancies').$type<DiscrepancyItem[]>().notNull().default([]),
  fraudFindings: jsonb('fraud_findings').$type<FraudFlag[]>().notNull().default([]),
  semanticMatches: jsonb('semantic_matches').$type<SemanticMatch[]>().notNull().default([]),
  aiTriageSummary: text('ai_triage_summary').notNull().default(''),
  aiDraftClarification: text('ai_draft_clarification').notNull().default(''),
  pipelineTrace: jsonb('pipeline_trace').$type<PipelineTraceStep[]>().notNull().default([]),
  computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const clarificationThreads = pgTable(
  'clarification_threads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bundleId: uuid('bundle_id')
      .notNull()
      .references(() => reconciliationBundles.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    invoiceLineItemId: uuid('invoice_line_item_id').references(() => invoiceLineItems.id, {
      onDelete: 'set null',
    }),
    subject: text('subject').notNull(),
    status: text('status').notNull().default('open'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('clarification_threads_bundle_idx').on(table.bundleId)],
);

export const clarificationMessages = pgTable(
  'clarification_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    threadId: uuid('thread_id')
      .notNull()
      .references(() => clarificationThreads.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    authorRole: text('author_role').notNull(),
    body: text('body').notNull(),
    isAiDraft: boolean('is_ai_draft').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('clarification_messages_thread_idx').on(table.threadId)],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    bundleId: uuid('bundle_id').references(() => reconciliationBundles.id, { onDelete: 'set null' }),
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
  table => [
    unique('audit_events_org_seq_uidx').on(table.organizationId, table.seq),
    index('audit_events_bundle_idx').on(table.bundleId),
  ],
);

export const showcaseEvalSessions = pgTable('showcase_eval_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  adminEmail: text('admin_email').notNull(),
  accountantEmail: text('accountant_email').notNull(),
  vendorEmail: text('vendor_email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
