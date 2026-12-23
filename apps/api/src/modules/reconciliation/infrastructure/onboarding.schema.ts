import { boolean, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organizations, users } from '../../identity/infrastructure/identity.schema';

export const onboardingState = pgTable('onboarding_state', {
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  collapsed: boolean('collapsed').notNull().default(false),
  reviewedPolicyRevision: text('reviewed_policy_revision'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
}, table => [primaryKey({ columns: [table.organizationId, table.userId] })]);
