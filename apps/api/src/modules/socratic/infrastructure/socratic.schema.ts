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
  BktMathTrace,
  BktParams,
  BoardAnnotations,
  ChessBenchmarkReport,
  GuardrailAudit,
} from '@pyneath/contracts';
import { accounts } from '../../identity/infrastructure/identity.schema';

export const chessSkills = pgTable('chess_skills', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  tier: integer('tier').notNull(),
  chapterNumber: integer('chapter_number').notNull(),
  chapterTitleVi: text('chapter_title_vi').notNull(),
  chapterTitleEn: text('chapter_title_en').notNull(),
  titleVi: text('title_vi').notNull(),
  titleEn: text('title_en').notNull(),
  descriptionVi: text('description_vi').notNull(),
  descriptionEn: text('description_en').notNull(),
  bktParamsJson: jsonb('bkt_params_json').$type<BktParams>().notNull(),
  targetMastery: real('target_mastery').notNull().default(0.85),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chessSkillEdges = pgTable(
  'chess_skill_edges',
  {
    fromSkillId: text('from_skill_id')
      .notNull()
      .references(() => chessSkills.id, { onDelete: 'cascade' }),
    toSkillId: text('to_skill_id')
      .notNull()
      .references(() => chessSkills.id, { onDelete: 'cascade' }),
    relation: text('relation').notNull().default('PREREQUISITE_OF'),
    weight: real('weight').notNull().default(1),
  },
  table => [primaryKey({ columns: [table.fromSkillId, table.toSkillId] })],
);

export const chessMisconceptions = pgTable('chess_misconceptions', {
  code: text('code').primaryKey(),
  skillId: text('skill_id')
    .notNull()
    .references(() => chessSkills.id, { onDelete: 'cascade' }),
  titleVi: text('title_vi').notNull(),
  titleEn: text('title_en').notNull(),
  remediationPromptVi: text('remediation_prompt_vi').notNull(),
  remediationPromptEn: text('remediation_prompt_en').notNull(),
  severity: text('severity').notNull(),
});

export const chessPuzzles = pgTable(
  'chess_puzzles',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    skillId: text('skill_id')
      .notNull()
      .references(() => chessSkills.id, { onDelete: 'cascade' }),
    difficulty: text('difficulty').notNull().default('intermediate'),
    titleVi: text('title_vi').notNull(),
    titleEn: text('title_en').notNull(),
    promptVi: text('prompt_vi').notNull(),
    promptEn: text('prompt_en').notNull(),
    fen: text('fen').notNull(),
    sideToMove: text('side_to_move').notNull(),
    solutionMovesJson: jsonb('solution_moves_json').$type<string[]>().notNull().default([]),
    solutionSanJson: jsonb('solution_san_json').$type<string[]>().notNull().default([]),
    tacticalMotifNotes: text('tactical_motif_notes').notNull().default(''),
    isCustom: boolean('is_custom').notNull().default(false),
    createdByAccountId: uuid('created_by_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('chess_puzzles_skill_idx').on(table.skillId)],
);

export const chessLearnerProfiles = pgTable('chess_learner_profiles', {
  accountId: uuid('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  goalTrack: text('goal_track').notNull().default('tactical_vision'),
  dailyGoalPuzzles: integer('daily_goal_puzzles').notNull().default(5),
  streak: integer('streak').notNull().default(0),
  estimatedElo: integer('estimated_elo').notNull().default(800),
  preferredLanguage: text('preferred_language').notNull().default('vi'),
  lastActiveDate: text('last_active_date'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chessMasteryStates = pgTable(
  'chess_mastery_states',
  {
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    skillId: text('skill_id')
      .notNull()
      .references(() => chessSkills.id, { onDelete: 'cascade' }),
    pMastery: real('p_mastery').notNull(),
    attemptsCount: integer('attempts_count').notNull().default(0),
    lastMisconceptionCode: text('last_misconception_code'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [primaryKey({ columns: [table.accountId, table.skillId] })],
);

export const chessSessions = pgTable(
  'chess_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull().default('puzzle'),
    botElo: integer('bot_elo'),
    playerColor: text('player_color').notNull().default('w'),
    skillId: text('skill_id').references(() => chessSkills.id, { onDelete: 'set null' }),
    puzzleId: text('puzzle_id').references(() => chessPuzzles.id, { onDelete: 'cascade' }),
    currentFen: text('current_fen').notNull(),
    moveIndex: integer('move_index').notNull().default(0),
    pgnMovesJson: jsonb('pgn_moves_json').$type<string[]>().notNull().default([]),
    scratchpadText: text('scratchpad_text').notNull().default(''),
    status: text('status').notNull().default('active'),
    language: text('language').notNull().default('vi'),
    currentHintLevel: integer('current_hint_level').notNull().default(1),
    parentSessionId: uuid('parent_session_id'),
    detourSkillId: text('detour_skill_id'),
    turnCount: integer('turn_count').notNull().default(0),
    latestAnnotationsJson: jsonb('latest_annotations_json').$type<BoardAnnotations | null>(),
    solvedAt: timestamp('solved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('chess_sessions_account_updated_idx').on(table.accountId, table.updatedAt)],
);

export const chessTurns = pgTable(
  'chess_turns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => chessSessions.id, { onDelete: 'cascade' }),
    turnIndex: integer('turn_index').notNull(),
    role: text('role').notNull(),
    content: text('content').notNull(),
    language: text('language').notNull(),
    hintLevel: integer('hint_level'),
    moveUci: text('move_uci'),
    moveSan: text('move_san'),
    fenAfter: text('fen_after'),
    evalCp: integer('eval_cp'),
    moveQuality: text('move_quality'),
    misconceptionCode: text('misconception_code'),
    boardAnnotationsJson: jsonb('board_annotations_json').$type<BoardAnnotations | null>(),
    bktTraceJson: jsonb('bkt_trace_json').$type<BktMathTrace | null>(),
    guardrailAuditJson: jsonb('guardrail_audit_json').$type<GuardrailAudit | null>(),
    agentTraceJson: jsonb('agent_trace_json').$type<AgentPipelineTraceStep[]>().notNull().default([]),
    detourTriggered: boolean('detour_triggered').notNull().default(false),
    isSolved: boolean('is_solved').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('chess_turns_session_idx').on(table.sessionId, table.turnIndex)],
);

export const chessGuardrailAudits = pgTable(
  'chess_guardrail_audits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => chessSessions.id, { onDelete: 'cascade' }),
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
  table => [index('chess_guardrail_audits_created_idx').on(table.createdAt)],
);

export const chessHitlNotes = pgTable(
  'chess_hitl_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => chessSessions.id, { onDelete: 'cascade' }),
    instructorAccountId: uuid('instructor_account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index('chess_hitl_notes_session_idx').on(table.sessionId, table.createdAt)],
);

export const chessBenchmarkRuns = pgTable('chess_benchmark_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  createdByAccountId: uuid('created_by_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  mode: text('mode').notNull(),
  reportJson: jsonb('report_json').$type<ChessBenchmarkReport>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
