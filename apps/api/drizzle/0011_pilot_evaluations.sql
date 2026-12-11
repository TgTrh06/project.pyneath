CREATE TABLE IF NOT EXISTS "pilot_evaluations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL UNIQUE REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "participant_code" text NOT NULL,
  "role" text NOT NULL,
  "sus_answers" jsonb NOT NULL,
  "sus_score" double precision NOT NULL,
  "nasa_tlx" jsonb NOT NULL,
  "tlx_workload_score" double precision NOT NULL,
  "perceived_time_saved_minutes" integer DEFAULT 0 NOT NULL,
  "feedback_note" text,
  "telemetry_snapshot" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pilot_evaluations_updated_idx" ON "pilot_evaluations" ("updated_at");
