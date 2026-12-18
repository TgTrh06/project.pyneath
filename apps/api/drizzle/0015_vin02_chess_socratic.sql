CREATE TABLE IF NOT EXISTS "chess_skills" (
  "id" text PRIMARY KEY NOT NULL,
  "code" text NOT NULL UNIQUE,
  "tier" integer NOT NULL,
  "chapter_number" integer NOT NULL,
  "chapter_title_vi" text NOT NULL,
  "chapter_title_en" text NOT NULL,
  "title_vi" text NOT NULL,
  "title_en" text NOT NULL,
  "description_vi" text NOT NULL,
  "description_en" text NOT NULL,
  "bkt_params_json" jsonb NOT NULL,
  "target_mastery" real NOT NULL DEFAULT 0.85,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "chess_skill_edges" (
  "from_skill_id" text NOT NULL REFERENCES "chess_skills"("id") ON DELETE CASCADE,
  "to_skill_id" text NOT NULL REFERENCES "chess_skills"("id") ON DELETE CASCADE,
  "relation" text NOT NULL DEFAULT 'PREREQUISITE_OF',
  "weight" real NOT NULL DEFAULT 1,
  PRIMARY KEY ("from_skill_id", "to_skill_id")
);

CREATE TABLE IF NOT EXISTS "chess_misconceptions" (
  "code" text PRIMARY KEY NOT NULL,
  "skill_id" text NOT NULL REFERENCES "chess_skills"("id") ON DELETE CASCADE,
  "title_vi" text NOT NULL,
  "title_en" text NOT NULL,
  "remediation_prompt_vi" text NOT NULL,
  "remediation_prompt_en" text NOT NULL,
  "severity" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "chess_puzzles" (
  "id" text PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "skill_id" text NOT NULL REFERENCES "chess_skills"("id") ON DELETE CASCADE,
  "difficulty" text NOT NULL DEFAULT 'intermediate',
  "title_vi" text NOT NULL,
  "title_en" text NOT NULL,
  "prompt_vi" text NOT NULL,
  "prompt_en" text NOT NULL,
  "fen" text NOT NULL,
  "side_to_move" text NOT NULL,
  "solution_moves_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "solution_san_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "tactical_motif_notes" text NOT NULL DEFAULT '',
  "is_custom" boolean NOT NULL DEFAULT false,
  "created_by_account_id" uuid REFERENCES "identity_accounts"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "chess_puzzles_skill_idx" ON "chess_puzzles" ("skill_id");

CREATE TABLE IF NOT EXISTS "chess_learner_profiles" (
  "account_id" uuid PRIMARY KEY NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "onboarding_completed" boolean NOT NULL DEFAULT false,
  "goal_track" text NOT NULL DEFAULT 'tactical_vision',
  "daily_goal_puzzles" integer NOT NULL DEFAULT 5,
  "streak" integer NOT NULL DEFAULT 0,
  "estimated_elo" integer NOT NULL DEFAULT 800,
  "preferred_language" text NOT NULL DEFAULT 'vi',
  "last_active_date" text,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "chess_mastery_states" (
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "skill_id" text NOT NULL REFERENCES "chess_skills"("id") ON DELETE CASCADE,
  "p_mastery" real NOT NULL,
  "attempts_count" integer NOT NULL DEFAULT 0,
  "last_misconception_code" text,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("account_id", "skill_id")
);

CREATE TABLE IF NOT EXISTS "chess_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "mode" text NOT NULL DEFAULT 'puzzle',
  "bot_elo" integer,
  "player_color" text NOT NULL DEFAULT 'w',
  "skill_id" text REFERENCES "chess_skills"("id") ON DELETE SET NULL,
  "puzzle_id" text REFERENCES "chess_puzzles"("id") ON DELETE CASCADE,
  "current_fen" text NOT NULL,
  "move_index" integer NOT NULL DEFAULT 0,
  "pgn_moves_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "scratchpad_text" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'active',
  "language" text NOT NULL DEFAULT 'vi',
  "current_hint_level" integer NOT NULL DEFAULT 1,
  "parent_session_id" uuid,
  "detour_skill_id" text,
  "turn_count" integer NOT NULL DEFAULT 0,
  "latest_annotations_json" jsonb,
  "solved_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "chess_sessions_account_updated_idx" ON "chess_sessions" ("account_id", "updated_at");

CREATE TABLE IF NOT EXISTS "chess_turns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "chess_sessions"("id") ON DELETE CASCADE,
  "turn_index" integer NOT NULL,
  "role" text NOT NULL,
  "content" text NOT NULL,
  "language" text NOT NULL,
  "hint_level" integer,
  "move_uci" text,
  "move_san" text,
  "fen_after" text,
  "eval_cp" integer,
  "move_quality" text,
  "misconception_code" text,
  "board_annotations_json" jsonb,
  "bkt_trace_json" jsonb,
  "guardrail_audit_json" jsonb,
  "agent_trace_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "detour_triggered" boolean NOT NULL DEFAULT false,
  "is_solved" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "chess_turns_session_idx" ON "chess_turns" ("session_id", "turn_index");

CREATE TABLE IF NOT EXISTS "chess_guardrail_audits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "chess_sessions"("id") ON DELETE CASCADE,
  "account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "student_message" text NOT NULL,
  "status" text NOT NULL,
  "injection_detected" boolean NOT NULL DEFAULT false,
  "leak_detected" boolean NOT NULL DEFAULT false,
  "rewrite_attempts" integer NOT NULL DEFAULT 0,
  "details_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "chess_guardrail_audits_created_idx" ON "chess_guardrail_audits" ("created_at");

CREATE TABLE IF NOT EXISTS "chess_hitl_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "chess_sessions"("id") ON DELETE CASCADE,
  "instructor_account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "note" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "chess_hitl_notes_session_idx" ON "chess_hitl_notes" ("session_id", "created_at");

CREATE TABLE IF NOT EXISTS "chess_benchmark_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "created_by_account_id" uuid REFERENCES "identity_accounts"("id") ON DELETE SET NULL,
  "mode" text NOT NULL,
  "report_json" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
