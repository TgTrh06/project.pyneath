import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { accounts } from '../../identity/infrastructure/identity.schema';
import { projects } from '../../projects/infrastructure/projects.schema';

export const agentChangesets = pgTable('agent_changesets', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
  userPrompt: text('user_prompt').notNull(),
  beforeSnapshot: jsonb('before_snapshot').$type<Record<string, unknown>>().notNull().default({}),
  afterPlan: jsonb('after_plan').$type<Record<string, unknown>>().notNull(),
  traceJson: jsonb('trace_json').$type<unknown[]>().notNull().default([]),
  status: text('status').notNull().default('pending'),
  appliedReceipt: jsonb('applied_receipt').$type<Record<string, unknown> | null>(),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
  undoneAt: timestamp('undone_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
