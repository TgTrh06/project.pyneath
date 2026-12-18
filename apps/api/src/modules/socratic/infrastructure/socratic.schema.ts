import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  AgentPipelineTraceStep,
  BenchmarkReport,
  BktMathTrace,
  BktParams,
  GuardrailAudit,
} from '@pyneath/contracts';
import { accounts } from '../../identity/infrastructure/identity.schema';

export const socraticConcepts = pgTable('socratic_concepts', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  tier: integer('tier').notNull(),
  titleVi: text('title_vi').notNull(),
  titleEn: text('title_en').notNull(),
  descriptionVi: text('description_vi').notNull(),
  descriptionEn: text('description_en').notNull(),
  bktParamsJson: jsonb('bkt_params_json').$type<BktParams>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const socraticConceptEdges = pgTable(
  'socratic_concept_edges',
  {
    fromConceptId: text('from_concept_id')
      .notNull()
      .references(() => socraticConcepts.id, { onDelete: 'cascade' }),
    toConceptId: text('to_concept_id')
      .notNull()
      .references(() => socraticConcepts.id, { onDelete: 'cascade' }),
    relation: text('relation').notNull().default('PREREQUISITE_OF'),
    weight: real('weight').notNull().default(1),
  },
  table => [primaryKey({ columns: [table.fromConceptId, table.toConceptId] })],
);

export const socraticMisconceptions = pgTable('socratic_misconceptions', {
  code: text('code').primaryKey(),
  domain: text('domain').notNull(),
  titleVi: text('title_vi').notNull(),
  titleEn: text('title_en').notNull(),
  remediationPromptVi: text('remediation_prompt_vi').notNull(),
  remediationPromptEn: text('remediation_prompt_en').notNull(),
  severity: text('severity').notNull(),
});

export const socraticProblems = pgTable(
  'socratic_problems',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    conceptId: text('concept_id')
      .notNull()
      .references(() => socraticConcepts.id, { onDelete: 'cascade' }),
    difficulty: text('difficulty').notNull().default('intermediate'),
    titleVi: text('title_vi').notNull(),
    titleEn: text('title_en').notNull(),
    promptVi: text('prompt_vi').notNull(),
    promptEn: text('prompt_en').notNull(),
    canonicalAnswer: text('canonical_answer').notNull(),
    solutionStepsJson: jsonb('solution_steps_json').$type<string[]>().notNull().default([]),
    isCustom: boolean('is_custom').notNull().default(false),
    createdByAccountId: uuid('created_by_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('socratic_problems_concept_idx').on(table.conceptId)],
);

export const socraticMasteryStates = pgTable(
  'socratic_mastery_states',
  {
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    conceptId: text('concept_id')
      .notNull()
      .references(() => socraticConcepts.id, { onDelete: 'cascade' }),
    pMastery: real('p_mastery').notNull(),
    attemptsCount: integer('attempts_count').notNull().default(0),
    lastMisconceptionCode: text('last_misconception_code'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [primaryKey({ columns: [table.accountId, table.conceptId] })],
);

export const socraticSessions = pgTable(
  'socratic_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    problemId: text('problem_id')
      .notNull()
      .references(() => socraticProblems.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('active'),
    language: text('language').notNull().default('vi'),
    currentHintLevel: integer('current_hint_level').notNull().default(1),
    parentSessionId: uuid('parent_session_id'),
    detourConceptId: text('detour_concept_id'),
    turnCount: integer('turn_count').notNull().default(0),
    solvedAt: timestamp('solved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('socratic_sessions_account_updated_idx').on(table.accountId, table.updatedAt)],
);

export const socraticTurns = pgTable(
  'socratic_turns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => socraticSessions.id, { onDelete: 'cascade' }),
    turnIndex: integer('turn_index').notNull(),
    role: text('role').notNull(),
    content: text('content').notNull(),
    language: text('language').notNull(),
    hintLevel: integer('hint_level'),
    misconceptionCode: text('misconception_code'),
    bktTraceJson: jsonb('bkt_trace_json').$type<BktMathTrace | null>(),
    guardrailAuditJson: jsonb('guardrail_audit_json').$type<GuardrailAudit | null>(),
    agentTraceJson: jsonb('agent_trace_json').$type<AgentPipelineTraceStep[]>().notNull().default([]),
    detourTriggered: boolean('detour_triggered').notNull().default(false),
    isSolved: boolean('is_solved').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('socratic_turns_session_idx').on(table.sessionId, table.turnIndex)],
);

export const socraticGuardrailAudits = pgTable(
  'socratic_guardrail_audits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => socraticSessions.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    studentMessage: text('student_message').notNull(),
    status: text('status').notNull(),
    injectionDetected: boolean('injection_detected').notNull().default(false),
    leakDetected: boolean('leak_detected').notNull().default(false),
    rewriteAttempts: integer('rewrite_attempts').notNull().default(0),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('socratic_guardrail_audits_created_idx').on(table.createdAt)],
);

export const socraticHitlNotes = pgTable(
  'socratic_hitl_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => socraticSessions.id, { onDelete: 'cascade' }),
    instructorAccountId: uuid('instructor_account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('socratic_hitl_notes_session_idx').on(table.sessionId, table.createdAt)],
);

export const socraticBenchmarkRuns = pgTable('socratic_benchmark_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  createdByAccountId: uuid('created_by_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  mode: text('mode').notNull(),
  reportJson: jsonb('report_json').$type<BenchmarkReport>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
