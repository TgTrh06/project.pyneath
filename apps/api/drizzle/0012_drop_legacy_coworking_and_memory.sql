ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "camp_id" CASCADE;
ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "pact_id" CASCADE;

ALTER TABLE "account_preferences" DROP CONSTRAINT IF EXISTS "account_preferences_forest_layout_check";
ALTER TABLE "account_preferences" DROP CONSTRAINT IF EXISTS "account_preferences_forest_hidden_check";
ALTER TABLE "account_preferences" DROP CONSTRAINT IF EXISTS "account_preferences_forest_version_check";

ALTER TABLE "account_preferences"
  DROP COLUMN IF EXISTS "share_presence",
  DROP COLUMN IF EXISTS "remind_accepted_pacts",
  DROP COLUMN IF EXISTS "forest_layout",
  DROP COLUMN IF EXISTS "forest_hidden",
  DROP COLUMN IF EXISTS "forest_version";

DROP TABLE IF EXISTS
  "camp_invite_declines",
  "camp_invites",
  "camp_memberships",
  "pact_reminder_receipts",
  "focus_pact_participants",
  "focus_pacts",
  "camp_milestones",
  "personal_milestones",
  "camps"
  CASCADE;

DROP TYPE IF EXISTS
  "camp_status",
  "camp_role",
  "membership_status",
  "camp_invite_status",
  "pact_status",
  "pact_response",
  "camp_milestone_type"
  CASCADE;
