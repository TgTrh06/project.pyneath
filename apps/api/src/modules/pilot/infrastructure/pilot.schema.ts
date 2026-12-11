import { doublePrecision, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { NasaTlxRaw, PilotTelemetrySummary } from '@pyneath/contracts';
import { accounts } from '../../identity/infrastructure/identity.schema';

export const pilotEvaluations = pgTable('pilot_evaluations', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().unique().references(() => accounts.id, { onDelete: 'cascade' }),
  participantCode: text('participant_code').notNull(),
  role: text('role').notNull(),
  susAnswers: jsonb('sus_answers').$type<number[]>().notNull(),
  susScore: doublePrecision('sus_score').notNull(),
  nasaTlx: jsonb('nasa_tlx').$type<NasaTlxRaw>().notNull(),
  tlxWorkloadScore: doublePrecision('tlx_workload_score').notNull(),
  perceivedTimeSavedMinutes: integer('perceived_time_saved_minutes').notNull().default(0),
  feedbackNote: text('feedback_note'),
  telemetrySnapshot: jsonb('telemetry_snapshot').$type<PilotTelemetrySummary>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
