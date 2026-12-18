ALTER TABLE "identity_accounts" ADD COLUMN IF NOT EXISTS "role" text NOT NULL DEFAULT 'player';

CREATE TABLE IF NOT EXISTS "werewolf_rooms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "host_account_id" uuid NOT NULL REFERENCES "identity_accounts"("id") ON DELETE CASCADE,
  "mode" text NOT NULL DEFAULT 'human_ai_mix',
  "status" text NOT NULL DEFAULT 'lobby',
  "phase" text NOT NULL DEFAULT 'lobby',
  "day_number" integer NOT NULL DEFAULT 0,
  "version" integer NOT NULL DEFAULT 1,
  "winner" text,
  "max_players" integer NOT NULL DEFAULT 6,
  "role_set" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "state_json" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "werewolf_rooms_host_idx" ON "werewolf_rooms" ("host_account_id", "updated_at");

CREATE TABLE IF NOT EXISTS "werewolf_seats" (
  "id" text PRIMARY KEY NOT NULL,
  "room_id" uuid NOT NULL REFERENCES "werewolf_rooms"("id") ON DELETE CASCADE,
  "seat_index" integer NOT NULL,
  "account_id" uuid REFERENCES "identity_accounts"("id") ON DELETE SET NULL,
  "display_name" text NOT NULL,
  "is_ai" boolean NOT NULL DEFAULT false,
  "ai_strategy" text,
  "role" text NOT NULL DEFAULT 'villager',
  "alive" boolean NOT NULL DEFAULT true,
  "revealed_role" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "werewolf_seats_room_idx" ON "werewolf_seats" ("room_id", "seat_index");
CREATE INDEX IF NOT EXISTS "werewolf_seats_account_idx" ON "werewolf_seats" ("account_id");

CREATE TABLE IF NOT EXISTS "werewolf_messages" (
  "id" text PRIMARY KEY NOT NULL,
  "room_id" uuid NOT NULL REFERENCES "werewolf_rooms"("id") ON DELETE CASCADE,
  "day_number" integer NOT NULL DEFAULT 0,
  "phase" text NOT NULL,
  "channel" text NOT NULL,
  "sender_seat_id" text,
  "sender_name" text NOT NULL,
  "content" text NOT NULL,
  "thread_id" text,
  "cited_message_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "private_thought" text,
  "suspicion_snapshot" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "werewolf_messages_room_created_idx" ON "werewolf_messages" ("room_id", "created_at");

CREATE TABLE IF NOT EXISTS "werewolf_votes" (
  "id" text PRIMARY KEY NOT NULL,
  "room_id" uuid NOT NULL REFERENCES "werewolf_rooms"("id") ON DELETE CASCADE,
  "day_number" integer NOT NULL,
  "voter_seat_id" text NOT NULL,
  "target_seat_id" text,
  "reason" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "werewolf_votes_room_day_idx" ON "werewolf_votes" ("room_id", "day_number");

CREATE TABLE IF NOT EXISTS "werewolf_tournaments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "created_by_account_id" uuid REFERENCES "identity_accounts"("id") ON DELETE SET NULL,
  "player_count" integer NOT NULL,
  "total_games" integer NOT NULL,
  "report_json" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
