-- Idempotent migration to transition Verune to a focused single-enterprise
-- Expense & Invoice OCR + Fraud Shield + Audit Hash Chain platform.
-- Preserves all 11 core tables (organizations, users, sessions, user_preferences,
-- vendors, mst_watchlist, expenses, expense_invoices, extraction_jobs, notifications,
-- audit_events) and drops legacy 3-way PO/GRN/bundles tables.

DROP TABLE IF EXISTS "clarification_messages" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "clarification_threads" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "match_results" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "invoice_line_items" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "reconciliation_documents" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "upload_jobs" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "upload_objects" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "upload_drafts" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "evidence_operations" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "reconciliation_bundles" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "grn_line_items" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "goods_receipt_notes" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "po_line_items" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "purchase_orders" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "vendor_bank_accounts" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "tolerance_policies" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "onboarding_state" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "showcase_eval_sessions" CASCADE;
--> statement-breakpoint
ALTER TABLE "audit_events" DROP COLUMN IF EXISTS "bundle_id";
--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN IF EXISTS "feature_flags";
