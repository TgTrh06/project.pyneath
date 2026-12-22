CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"tax_code" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"is_evaluation" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"csrf_token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"vendor_id" uuid,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL,
	"palette" text DEFAULT 'pine' NOT NULL,
	"ocr_confidence_threshold" integer DEFAULT 85 NOT NULL,
	"locale" text DEFAULT 'vi' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"bundle_id" uuid,
	"actor_id" uuid,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prev_hash" text NOT NULL,
	"event_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_events_org_seq_uidx" UNIQUE("organization_id","seq")
);
--> statement-breakpoint
CREATE TABLE "clarification_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"author_id" uuid,
	"author_role" text NOT NULL,
	"body" text NOT NULL,
	"is_ai_draft" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clarification_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bundle_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"invoice_line_item_id" uuid,
	"subject" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goods_receipt_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"grn_number" text NOT NULL,
	"warehouse" text DEFAULT 'Kho Trung Tâm' NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goods_receipt_notes_org_grn_number_uidx" UNIQUE("organization_id","grn_number")
);
--> statement-breakpoint
CREATE TABLE "grn_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grn_id" uuid NOT NULL,
	"po_line_item_id" uuid,
	"line_no" integer NOT NULL,
	"description" text NOT NULL,
	"received_qty" numeric(14, 4) NOT NULL,
	"unit" text DEFAULT 'cái' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bundle_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"description" text NOT NULL,
	"unit" text DEFAULT 'cái' NOT NULL,
	"quantity" numeric(14, 4) NOT NULL,
	"unit_price_vnd" bigint NOT NULL,
	"vat_rate" numeric(5, 2) DEFAULT '10.00' NOT NULL,
	"vat_amount_vnd" bigint DEFAULT 0 NOT NULL,
	"line_total_vnd" bigint NOT NULL,
	"confidence" numeric(5, 4) DEFAULT '1.0000' NOT NULL,
	"matched_po_line_id" uuid,
	"matched_grn_line_id" uuid,
	"semantic_score" numeric(5, 4),
	"match_explanation" text
);
--> statement-breakpoint
CREATE TABLE "match_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bundle_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"overall_status" text NOT NULL,
	"three_way_summary" jsonb NOT NULL,
	"discrepancies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fraud_findings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"semantic_matches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_triage_summary" text DEFAULT '' NOT NULL,
	"ai_draft_clarification" text DEFAULT '' NOT NULL,
	"pipeline_trace" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_results_bundle_id_unique" UNIQUE("bundle_id")
);
--> statement-breakpoint
CREATE TABLE "mst_watchlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"tax_code" text NOT NULL,
	"company_name" text DEFAULT '' NOT NULL,
	"risk_level" text NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mst_watchlist_org_tax_code_uidx" UNIQUE("organization_id","tax_code")
);
--> statement-breakpoint
CREATE TABLE "po_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"sku" text DEFAULT '' NOT NULL,
	"description" text NOT NULL,
	"unit" text DEFAULT 'cái' NOT NULL,
	"quantity" numeric(14, 4) NOT NULL,
	"unit_price_vnd" bigint NOT NULL,
	"vat_rate" numeric(5, 2) DEFAULT '10.00' NOT NULL,
	"line_total_vnd" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"po_number" text NOT NULL,
	"currency" text DEFAULT 'VND' NOT NULL,
	"subtotal_vnd" bigint NOT NULL,
	"vat_vnd" bigint NOT NULL,
	"total_vnd" bigint NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_orders_org_po_number_uidx" UNIQUE("organization_id","po_number")
);
--> statement-breakpoint
CREATE TABLE "reconciliation_bundles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"purchase_order_id" uuid,
	"grn_id" uuid,
	"bundle_code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"parent_bundle_id" uuid,
	"invoice_number" text,
	"invoice_series" text,
	"vendor_tax_code" text,
	"status" text NOT NULL,
	"risk_level" text DEFAULT 'low' NOT NULL,
	"field_correction_rate" numeric(6, 4) DEFAULT '0' NOT NULL,
	"ocr_edited_fields_count" integer DEFAULT 0 NOT NULL,
	"ocr_total_fields_count" integer DEFAULT 0 NOT NULL,
	"edited_field_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"submitted_by" uuid,
	"proposed_by" uuid,
	"proposed_at" timestamp with time zone,
	"decided_by" uuid,
	"decision_reason" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reconciliation_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"bundle_id" uuid NOT NULL,
	"doc_type" text NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" text NOT NULL,
	"storage_key" text NOT NULL,
	"storage_backend" text NOT NULL,
	"extraction_status" text DEFAULT 'pending' NOT NULL,
	"extraction_provider" text,
	"ocr_payload" jsonb,
	"bounding_boxes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"xml_parsed_fields" jsonb,
	"edited_fields" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "showcase_eval_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"admin_email" text NOT NULL,
	"accountant_email" text NOT NULL,
	"vendor_email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tolerance_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price_tolerance_pct" numeric(6, 3) DEFAULT '2.000' NOT NULL,
	"qty_tolerance_pct" numeric(6, 3) DEFAULT '0.000' NOT NULL,
	"amount_tolerance_vnd" bigint DEFAULT 50000 NOT NULL,
	"auto_approve_max_vnd" bigint DEFAULT 0 NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendor_bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"bank_name" text NOT NULL,
	"account_number" text NOT NULL,
	"account_holder" text NOT NULL,
	"is_verified" boolean DEFAULT true NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"verified_by" uuid,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"tax_code" text NOT NULL,
	"email" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendors_org_tax_code_uidx" UNIQUE("organization_id","tax_code")
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_bundle_id_reconciliation_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."reconciliation_bundles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_messages" ADD CONSTRAINT "clarification_messages_thread_id_clarification_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."clarification_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_messages" ADD CONSTRAINT "clarification_messages_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_messages" ADD CONSTRAINT "clarification_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_threads" ADD CONSTRAINT "clarification_threads_bundle_id_reconciliation_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."reconciliation_bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_threads" ADD CONSTRAINT "clarification_threads_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_threads" ADD CONSTRAINT "clarification_threads_invoice_line_item_id_invoice_line_items_id_fk" FOREIGN KEY ("invoice_line_item_id") REFERENCES "public"."invoice_line_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_threads" ADD CONSTRAINT "clarification_threads_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grn_line_items" ADD CONSTRAINT "grn_line_items_grn_id_goods_receipt_notes_id_fk" FOREIGN KEY ("grn_id") REFERENCES "public"."goods_receipt_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grn_line_items" ADD CONSTRAINT "grn_line_items_po_line_item_id_po_line_items_id_fk" FOREIGN KEY ("po_line_item_id") REFERENCES "public"."po_line_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_bundle_id_reconciliation_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."reconciliation_bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_matched_po_line_id_po_line_items_id_fk" FOREIGN KEY ("matched_po_line_id") REFERENCES "public"."po_line_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_matched_grn_line_id_grn_line_items_id_fk" FOREIGN KEY ("matched_grn_line_id") REFERENCES "public"."grn_line_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_bundle_id_reconciliation_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."reconciliation_bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mst_watchlist" ADD CONSTRAINT "mst_watchlist_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mst_watchlist" ADD CONSTRAINT "mst_watchlist_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "po_line_items" ADD CONSTRAINT "po_line_items_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_grn_id_goods_receipt_notes_id_fk" FOREIGN KEY ("grn_id") REFERENCES "public"."goods_receipt_notes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_parent_bundle_id_reconciliation_bundles_id_fk" FOREIGN KEY ("parent_bundle_id") REFERENCES "public"."reconciliation_bundles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_documents" ADD CONSTRAINT "reconciliation_documents_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_documents" ADD CONSTRAINT "reconciliation_documents_bundle_id_reconciliation_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."reconciliation_bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showcase_eval_sessions" ADD CONSTRAINT "showcase_eval_sessions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolerance_policies" ADD CONSTRAINT "tolerance_policies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_bank_accounts" ADD CONSTRAINT "vendor_bank_accounts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_bank_accounts" ADD CONSTRAINT "vendor_bank_accounts_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_bank_accounts" ADD CONSTRAINT "vendor_bank_accounts_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "users_org_idx" ON "users" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "audit_events_bundle_idx" ON "audit_events" USING btree ("bundle_id");--> statement-breakpoint
CREATE INDEX "clarification_messages_thread_idx" ON "clarification_messages" USING btree ("thread_id");--> statement-breakpoint
CREATE INDEX "clarification_threads_bundle_idx" ON "clarification_threads" USING btree ("bundle_id");--> statement-breakpoint
CREATE INDEX "grn_line_items_grn_idx" ON "grn_line_items" USING btree ("grn_id");--> statement-breakpoint
CREATE INDEX "invoice_line_items_bundle_idx" ON "invoice_line_items" USING btree ("bundle_id");--> statement-breakpoint
CREATE INDEX "po_line_items_po_idx" ON "po_line_items" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE INDEX "reconciliation_bundles_org_status_idx" ON "reconciliation_bundles" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "reconciliation_bundles_vendor_idx" ON "reconciliation_bundles" USING btree ("organization_id","vendor_id");--> statement-breakpoint
CREATE INDEX "reconciliation_documents_bundle_idx" ON "reconciliation_documents" USING btree ("bundle_id");--> statement-breakpoint
CREATE INDEX "reconciliation_documents_org_sha256_idx" ON "reconciliation_documents" USING btree ("organization_id","sha256");--> statement-breakpoint
CREATE INDEX "vendor_bank_accounts_vendor_idx" ON "vendor_bank_accounts" USING btree ("vendor_id");
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_vendor_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('admin','accountant','vendor'));--> statement-breakpoint
ALTER TABLE "mst_watchlist" ADD CONSTRAINT "mst_watchlist_risk_level_check" CHECK ("risk_level" IN ('high','critical'));--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_status_check" CHECK ("status" IN ('uploaded','processing','needs_review','discrepancy','fraud_flagged','proposed_approval','approved','rejected','overridden'));--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD CONSTRAINT "reconciliation_bundles_risk_level_check" CHECK ("risk_level" IN ('low','medium','high','critical'));--> statement-breakpoint
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_overall_status_check" CHECK ("overall_status" IN ('matched','tolerance_pass','mismatch','fraud_blocked'));--> statement-breakpoint
ALTER TABLE "clarification_threads" ADD CONSTRAINT "clarification_threads_status_check" CHECK ("status" IN ('open','vendor_replied','resolved'));--> statement-breakpoint
CREATE UNIQUE INDEX "reconciliation_bundles_root_dedup_uidx" ON "reconciliation_bundles" ("organization_id", "vendor_tax_code", "invoice_series", "invoice_number") WHERE "parent_bundle_id" IS NULL AND "status" NOT IN ('rejected', 'fraud_flagged') AND "vendor_tax_code" IS NOT NULL AND "invoice_series" IS NOT NULL AND "invoice_number" IS NOT NULL;
