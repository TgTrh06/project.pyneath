CREATE TABLE "onboarding_state" (
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"collapsed" boolean DEFAULT false NOT NULL,
	"reviewed_policy_revision" text,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "onboarding_state_organization_id_user_id_pk" PRIMARY KEY("organization_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "onboarding_state" ADD CONSTRAINT "onboarding_state_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_state" ADD CONSTRAINT "onboarding_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;