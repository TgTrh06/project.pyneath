UPDATE "identity_accounts" SET "role" = 'student' WHERE "role" = 'player';
ALTER TABLE "identity_accounts" ALTER COLUMN "role" SET DEFAULT 'student';

DROP TABLE IF EXISTS "werewolf_votes", "werewolf_messages", "werewolf_seats", "werewolf_rooms", "werewolf_tournaments" CASCADE;

CREATE TABLE IF NOT EXISTS "socratic_concepts" (
  "id" text PRIMARY KEY NOT NULL,
  "code" text NOT NULL UNIQUE,
  "tier" integer NOT NULL,
  "title_vi" text NOT NULL,
  "title_en" text NOT NULL,
  "description_vi" text NOT NULL,
  "description_en" text NOT NULL,
  "bkt_params_json" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "socratic_concept_edges" (
  "from_concept_id" text NOT NULL REFERENCES "socratic_concepts"("id") ON DELETE CASCADE,
  "to_concept_id" text NOT NULL REFERENCES "socratic_concepts"("id") ON DELETE CASCADE,
  "relation" text NOT NULL DEFAULT 'PREREQUISITE_OF',
  "weight" real NOT NULL DEFAULT 1,
  PRIMARY KEY ("from_concept_id", "to_concept_id")
);

CREATE TABLE IF NOT EXISTS "socratic_misconceptions" (
  "code" text PRIMARY KEY NOT NULL,
  "domain" text NOT NULL,
  "title_vi" text NOT NULL,
  "title_en" text NOT NULL,
  "remediation_prompt_vi" text NOT NULL,
  "remediation_prompt_en" text NOT NULL,
  "severity" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "socratic_problems" (
  "id" text PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "concept_id" text NOT NULL REFERENCES "socratic_concepts"("id") ON DELETE CASCADE,
  "difficulty" text NOT NULL DEFAULT 'intermediate',
  "title_vi" text NOT NULL,
  "title_en" text NOT NULL,
  "prompt_vi" text NOT NULL,
  "prompt_en" text NOT NULL,
  "canonical_answer" text NOT NULL,
  "solution_steps_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "is_custom" boolean NOT NULL DEFAULT false,
  "created_by_account_id" uuid REFERENCES "identity_accounts"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "socratic_problems_concept_idx" ON "socratic_problems" ("concept_id");

CREATE TABLE IF NOT EXISTS "socratic_mastery_states" (
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "concept_id" text NOT NULL REFERENCES "socratic_concepts"("id") ON DELETE CASCADE,
  "p_mastery" real NOT NULL,
  "attempts_count" integer NOT NULL DEFAULT 0,
  "last_misconception_code" text,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("account_id", "concept_id")
);

CREATE TABLE IF NOT EXISTS "socratic_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "problem_id" text NOT NULL REFERENCES "socratic_problems"("id") ON DELETE CASCADE,
  "status" text NOT NULL DEFAULT 'active',
  "language" text NOT NULL DEFAULT 'vi',
  "current_hint_level" integer NOT NULL DEFAULT 1,
  "parent_session_id" uuid,
  "detour_concept_id" text,
  "turn_count" integer NOT NULL DEFAULT 0,
  "solved_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "socratic_sessions_account_updated_idx" ON "socratic_sessions" ("account_id", "updated_at");

CREATE TABLE IF NOT EXISTS "socratic_turns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "socratic_sessions"("id") ON DELETE CASCADE,
  "turn_index" integer NOT NULL,
  "role" text NOT NULL,
  "content" text NOT NULL,
  "language" text NOT NULL,
  "hint_level" integer,
  "misconception_code" text,
  "bkt_trace_json" jsonb,
  "guardrail_audit_json" jsonb,
  "agent_trace_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "detour_triggered" boolean NOT NULL DEFAULT false,
  "is_solved" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "socratic_turns_session_idx" ON "socratic_turns" ("session_id", "turn_index");

CREATE TABLE IF NOT EXISTS "socratic_guardrail_audits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "socratic_sessions"("id") ON DELETE CASCADE,
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "student_message" text NOT NULL,
  "status" text NOT NULL,
  "injection_detected" boolean NOT NULL DEFAULT false,
  "leak_detected" boolean NOT NULL DEFAULT false,
  "rewrite_attempts" integer NOT NULL DEFAULT 0,
  "details_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "socratic_guardrail_audits_created_idx" ON "socratic_guardrail_audits" ("created_at");

CREATE TABLE IF NOT EXISTS "socratic_hitl_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "socratic_sessions"("id") ON DELETE CASCADE,
  "instructor_account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "note" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "socratic_hitl_notes_session_idx" ON "socratic_hitl_notes" ("session_id", "created_at");

CREATE TABLE IF NOT EXISTS "socratic_benchmark_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "created_by_account_id" uuid REFERENCES "identity_accounts"("id") ON DELETE SET NULL,
  "mode" text NOT NULL,
  "report_json" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
