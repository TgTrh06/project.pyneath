ALTER TABLE "tolerance_policies" ADD COLUMN "ocr_required_threshold" integer DEFAULT 85 NOT NULL;
--> statement-breakpoint
ALTER TABLE "tolerance_policies" ADD COLUMN "exception_codes" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "tolerance_policies" ADD CONSTRAINT "ocr_required_threshold_range" CHECK ("ocr_required_threshold" BETWEEN 50 AND 99);
--> statement-breakpoint
ALTER TABLE "reconciliation_bundles" ADD COLUMN "review_ledger" jsonb DEFAULT '{}'::jsonb NOT NULL;
