ALTER TABLE "agent_changesets" ADD COLUMN "applied_receipt" jsonb;
--> statement-breakpoint
ALTER TABLE "agent_changesets" ADD COLUMN "applied_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "agent_changesets" ADD COLUMN "undone_at" timestamptz;
