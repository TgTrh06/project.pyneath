-- Idempotent patch migration for environments that applied an earlier 0001_verune_init.sql
-- and to enforce ON DELETE CASCADE on smart-upload foreign keys.
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'VND' NOT NULL;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'expenses'
      AND column_name = 'due_date'
      AND data_type <> 'text'
  ) THEN
    ALTER TABLE "expenses"
      ALTER COLUMN "due_date" TYPE text
      USING CASE WHEN "due_date" IS NULL THEN NULL ELSE to_char("due_date" AT TIME ZONE 'UTC', 'YYYY-MM-DD') END;
  END IF;
END $$;
--> statement-breakpoint
UPDATE "expenses" SET "expected_subtotal_vnd" = 0 WHERE "expected_subtotal_vnd" IS NULL;
--> statement-breakpoint
UPDATE "expenses" SET "expected_vat_vnd" = 0 WHERE "expected_vat_vnd" IS NULL;
--> statement-breakpoint
ALTER TABLE "expenses" ALTER COLUMN "expected_subtotal_vnd" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "expenses" ALTER COLUMN "expected_vat_vnd" SET DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "expenses" ALTER COLUMN "expected_vat_vnd" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "evidence_operations" DROP CONSTRAINT IF EXISTS "evidence_operations_organization_id_organizations_id_fk";
--> statement-breakpoint
ALTER TABLE "evidence_operations" ADD CONSTRAINT "evidence_operations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "upload_drafts" DROP CONSTRAINT IF EXISTS "upload_drafts_organization_id_organizations_id_fk";
--> statement-breakpoint
ALTER TABLE "upload_drafts" ADD CONSTRAINT "upload_drafts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "upload_jobs" DROP CONSTRAINT IF EXISTS "upload_jobs_organization_id_organizations_id_fk";
--> statement-breakpoint
ALTER TABLE "upload_jobs" ADD CONSTRAINT "upload_jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "upload_jobs" DROP CONSTRAINT IF EXISTS "upload_jobs_draft_id_upload_drafts_id_fk";
--> statement-breakpoint
ALTER TABLE "upload_jobs" ADD CONSTRAINT "upload_jobs_draft_id_upload_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."upload_drafts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "upload_objects" DROP CONSTRAINT IF EXISTS "upload_objects_organization_id_organizations_id_fk";
--> statement-breakpoint
ALTER TABLE "upload_objects" ADD CONSTRAINT "upload_objects_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "upload_objects" DROP CONSTRAINT IF EXISTS "upload_objects_draft_id_upload_drafts_id_fk";
--> statement-breakpoint
ALTER TABLE "upload_objects" ADD CONSTRAINT "upload_objects_draft_id_upload_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."upload_drafts"("id") ON DELETE cascade ON UPDATE no action;
