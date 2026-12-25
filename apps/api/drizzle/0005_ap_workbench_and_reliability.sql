-- 0005_ap_workbench_and_reliability.sql
-- Fixes production CHECK constraint crashes (notifications_type_check, mst_watchlist_risk_level_check),
-- adds Postgres FOR UPDATE SKIP LOCKED extraction job leasing, rich Decree 123 invoice metadata,
-- expense lifecycle extensions (cancelled, reopen, proposal notes, comments, sequential counters),
-- organization approval policy, and composite performance indexes.

ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_type_check";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_type_check" CHECK (
  "type" IN (
    'EXPENSE_ASSIGNED',
    'INVOICE_UPLOADED',
    'EXTRACTION_COMPLETED',
    'EXTRACTION_FAILED',
    'EXPENSE_PROPOSED',
    'EXPENSE_DECIDED',
    'REUPLOAD_REQUESTED',
    'EXPENSE_REOPENED',
    'COMMENT_ADDED',
    'PASSWORD_RESET_REQUESTED'
  )
);
--> statement-breakpoint
ALTER TABLE "mst_watchlist" DROP CONSTRAINT IF EXISTS "mst_watchlist_risk_level_check";
--> statement-breakpoint
ALTER TABLE "mst_watchlist" ADD CONSTRAINT "mst_watchlist_risk_level_check" CHECK (
  "risk_level" IN ('medium', 'high', 'critical')
);
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS "expenses_status_check";
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_status_check" CHECK (
  "status" IN ('assigned', 'processing', 'matched', 'mismatch', 'proposed', 'approved', 'rejected', 'failed', 'cancelled')
);
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "vat_rate_pct" integer;
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "proposal_note" text;
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "reopened_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "reopened_reason" text;
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "cancelled_reason" text;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "template_code" text;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "tax_authority_code" text;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "seller_bank_account" text;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "seller_bank_name" text;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "has_digital_signature" boolean;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "signature_valid" boolean;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "signature_details" jsonb;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "line_items" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "field_confidences" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "expense_invoices" ADD COLUMN IF NOT EXISTS "override_history" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "extraction_jobs" ADD COLUMN IF NOT EXISTS "locked_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "extraction_jobs" ADD COLUMN IF NOT EXISTS "locked_by" text;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "approval_policy" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "expense_comments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "expense_id" uuid NOT NULL,
  "author_id" uuid,
  "author_name" text NOT NULL,
  "author_role" text NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "expense_comments" ADD CONSTRAINT "expense_comments_org_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "expense_comments" ADD CONSTRAINT "expense_comments_expense_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "expense_comments" ADD CONSTRAINT "expense_comments_author_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organization_counters" (
  "organization_id" uuid NOT NULL,
  "scope" text NOT NULL,
  "next_value" integer DEFAULT 1 NOT NULL,
  CONSTRAINT "organization_counters_pk" PRIMARY KEY("organization_id", "scope")
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "organization_counters" ADD CONSTRAINT "organization_counters_org_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expense_invoices_org_sha256_idx" ON "expense_invoices" USING btree ("organization_id", "sha256");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expenses_org_status_due_idx" ON "expenses" USING btree ("organization_id", "status", "due_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_recipient_unread_idx" ON "notifications" USING btree ("recipient_user_id", "read_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "extraction_jobs_claim_idx" ON "extraction_jobs" USING btree ("status", "locked_until");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expense_comments_expense_idx" ON "expense_comments" USING btree ("expense_id", "created_at");
