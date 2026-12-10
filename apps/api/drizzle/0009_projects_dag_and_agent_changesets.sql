CREATE TABLE "projects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "title" text NOT NULL CHECK (length(trim("title")) BETWEEN 1 AND 160),
  "goal" text CHECK ("goal" IS NULL OR length("goal") <= 1000),
  "deadline" timestamptz,
  "status" text NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'completed', 'archived')),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "projects_account_status_idx" ON "projects" ("account_id", "status");
--> statement-breakpoint
ALTER TABLE "rag_documents" ADD COLUMN IF NOT EXISTS "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rag_documents_account_project_idx" ON "rag_documents" ("account_id", "project_id");
--> statement-breakpoint
CREATE TABLE "tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "title" text NOT NULL CHECK (length(trim("title")) BETWEEN 1 AND 200),
  "description" text CHECK ("description" IS NULL OR length("description") <= 2000),
  "category" text NOT NULL DEFAULT 'deep_work' CHECK ("category" IN ('coding', 'reading', 'writing', 'deep_work', 'admin')),
  "cognitive_load" integer NOT NULL DEFAULT 2 CHECK ("cognitive_load" BETWEEN 1 AND 3),
  "estimated_minutes" integer NOT NULL DEFAULT 25 CHECK ("estimated_minutes" BETWEEN 5 AND 600),
  "calibrated_minutes" integer CHECK ("calibrated_minutes" IS NULL OR "calibrated_minutes" BETWEEN 5 AND 600),
  "priority" text NOT NULL DEFAULT 'medium' CHECK ("priority" IN ('low', 'medium', 'high')),
  "status" text NOT NULL DEFAULT 'todo' CHECK ("status" IN ('todo', 'in_progress', 'blocked', 'done')),
  "deadline" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "tasks_account_project_status_idx" ON "tasks" ("account_id", "project_id", "status");
--> statement-breakpoint
CREATE TABLE "task_dependencies" (
  "task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "depends_on_task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  PRIMARY KEY ("task_id", "depends_on_task_id"),
  CHECK ("task_id" <> "depends_on_task_id")
);
--> statement-breakpoint
CREATE INDEX "task_dependencies_account_task_idx" ON "task_dependencies" ("account_id", "task_id");
--> statement-breakpoint
CREATE TABLE "schedule_blocks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE SET NULL,
  "title" text NOT NULL CHECK (length(trim("title")) BETWEEN 1 AND 200),
  "start_at" timestamptz NOT NULL,
  "end_at" timestamptz NOT NULL,
  "source" text NOT NULL DEFAULT 'manual' CHECK ("source" IN ('manual', 'cpsat')),
  "locked" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CHECK ("end_at" > "start_at")
);
--> statement-breakpoint
CREATE INDEX "schedule_blocks_account_start_idx" ON "schedule_blocks" ("account_id", "start_at");
--> statement-breakpoint
CREATE TABLE "habit_slots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "habit_id" uuid NOT NULL UNIQUE REFERENCES "habits"("id") ON DELETE CASCADE,
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "preferred_start_time" text CHECK ("preferred_start_time" IS NULL OR "preferred_start_time" ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  "duration_minutes" integer NOT NULL DEFAULT 30 CHECK ("duration_minutes" BETWEEN 5 AND 240),
  "rigidity" text NOT NULL DEFAULT 'soft' CHECK ("rigidity" IN ('hard', 'soft')),
  "days_of_week" jsonb NOT NULL DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "habit_slots_account_idx" ON "habit_slots" ("account_id");
--> statement-breakpoint
CREATE TABLE "pomodoro_telemetry" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "session_id" uuid,
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE SET NULL,
  "category" text NOT NULL DEFAULT 'deep_work' CHECK ("category" IN ('coding', 'reading', 'writing', 'deep_work', 'admin')),
  "planned_minutes" integer NOT NULL CHECK ("planned_minutes" BETWEEN 1 AND 180),
  "actual_focus_seconds" integer NOT NULL CHECK ("actual_focus_seconds" BETWEEN 0 AND 21600),
  "interruption_count" integer NOT NULL DEFAULT 0 CHECK ("interruption_count" BETWEEN 0 AND 100),
  "completed" boolean NOT NULL,
  "started_at" timestamptz NOT NULL,
  "handover_note" text CHECK ("handover_note" IS NULL OR length("handover_note") <= 500),
  "recorded_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "pomodoro_telemetry_account_cat_idx" ON "pomodoro_telemetry" ("account_id", "category", "recorded_at");
--> statement-breakpoint
CREATE TABLE "agent_changesets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "user_prompt" text NOT NULL CHECK (length(trim("user_prompt")) BETWEEN 1 AND 4000),
  "before_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "after_plan" jsonb NOT NULL,
  "trace_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'applied', 'undone')),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "agent_changesets_account_created_idx" ON "agent_changesets" ("account_id", "created_at");
