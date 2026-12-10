import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { accounts } from '../../identity/infrastructure/identity.schema';
import { habits } from '../../habits/infrastructure/habits.schema';

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  goal: text('goal'),
  deadline: timestamp('deadline', { withTimezone: true }),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  category: text('category').notNull().default('deep_work'),
  cognitiveLoad: integer('cognitive_load').notNull().default(2),
  estimatedMinutes: integer('estimated_minutes').notNull().default(25),
  calibratedMinutes: integer('calibrated_minutes'),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('todo'),
  deadline: timestamp('deadline', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const taskDependencies = pgTable(
  'task_dependencies',
  {
    taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
    dependsOnTaskId: uuid('depends_on_task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  },
  table => [primaryKey({ columns: [table.taskId, table.dependsOnTaskId] })],
);

export const scheduleBlocks = pgTable('schedule_blocks', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  startAt: timestamp('start_at', { withTimezone: true }).notNull(),
  endAt: timestamp('end_at', { withTimezone: true }).notNull(),
  source: text('source').notNull().default('manual'),
  locked: boolean('locked').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const habitSlots = pgTable('habit_slots', {
  id: uuid('id').primaryKey().defaultRandom(),
  habitId: uuid('habit_id').notNull().unique().references(() => habits.id, { onDelete: 'cascade' }),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  preferredStartTime: text('preferred_start_time'),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  rigidity: text('rigidity').notNull().default('soft'),
  daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pomodoroTelemetry = pgTable('pomodoro_telemetry', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  sessionId: uuid('session_id'),
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  category: text('category').notNull().default('deep_work'),
  plannedMinutes: integer('planned_minutes').notNull(),
  actualFocusSeconds: integer('actual_focus_seconds').notNull(),
  interruptionCount: integer('interruption_count').notNull().default(0),
  completed: boolean('completed').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  handoverNote: text('handover_note'),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});
