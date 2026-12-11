import { z } from 'zod';

export const pilotRoleSchema = z.enum(['student', 'developer', 'researcher', 'other']);

export const susAnswersSchema = z.array(z.number().int().min(1).max(5)).length(10);

export const nasaTlxRawSchema = z
  .object({
    mentalDemand: z.number().int().min(0).max(100),
    physicalDemand: z.number().int().min(0).max(100),
    temporalDemand: z.number().int().min(0).max(100),
    performance: z.number().int().min(0).max(100),
    effort: z.number().int().min(0).max(100),
    frustration: z.number().int().min(0).max(100),
  })
  .strict();

export const submitPilotEvaluationSchema = z
  .object({
    role: pilotRoleSchema,
    susAnswers: susAnswersSchema,
    nasaTlx: nasaTlxRawSchema,
    perceivedTimeSavedMinutes: z.number().int().min(0).max(600),
    feedbackNote: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const pilotTelemetrySummarySchema = z.object({
  totalChangeSets: z.number().int().min(0),
  appliedChangeSets: z.number().int().min(0),
  undoneChangeSets: z.number().int().min(0),
  planAcceptanceRatePct: z.number().min(0).max(100),
  undoRatePct: z.number().min(0).max(100),
  completedPomodoros: z.number().int().min(0),
  meanInterruptionCount: z.number().min(0),
});

export const pilotEvaluationSchema = z.object({
  id: z.string().uuid(),
  participantCode: z.string(),
  role: pilotRoleSchema,
  susAnswers: susAnswersSchema,
  susScore: z.number().min(0).max(100),
  nasaTlx: nasaTlxRawSchema,
  tlxWorkloadScore: z.number().min(0).max(100),
  perceivedTimeSavedMinutes: z.number().int().min(0).max(600),
  feedbackNote: z.string().nullable(),
  telemetry: pilotTelemetrySummarySchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const anonymizedPilotExportRowSchema = z.object({
  participantCode: z.string(),
  role: pilotRoleSchema,
  susAnswers: susAnswersSchema,
  susScore: z.number().min(0).max(100),
  nasaTlx: nasaTlxRawSchema,
  tlxWorkloadScore: z.number().min(0).max(100),
  perceivedTimeSavedMinutes: z.number().int().min(0).max(600),
  telemetry: pilotTelemetrySummarySchema,
  submittedAt: z.string().datetime(),
});

export const demoSeedResultSchema = z.object({
  alreadySeeded: z.boolean(),
  projectId: z.string().uuid(),
  projectTitle: z.string(),
  createdTasks: z.number().int().min(0),
  createdRagDocuments: z.number().int().min(0),
  createdHabits: z.number().int().min(0),
  createdTelemetrySessions: z.number().int().min(0),
});

export type PilotRole = z.infer<typeof pilotRoleSchema>;
export type NasaTlxRaw = z.infer<typeof nasaTlxRawSchema>;
export type SubmitPilotEvaluation = z.infer<typeof submitPilotEvaluationSchema>;
export type PilotTelemetrySummary = z.infer<typeof pilotTelemetrySummarySchema>;
export type PilotEvaluation = z.infer<typeof pilotEvaluationSchema>;
export type AnonymizedPilotExportRow = z.infer<typeof anonymizedPilotExportRowSchema>;
export type DemoSeedResult = z.infer<typeof demoSeedResultSchema>;

/** Brooke (1996) SUS scoring on a 0..100 scale rounded to 2 decimal places. */
export function computeSusScore(answers: readonly number[]): number {
  const sum = answers.reduce((acc, value, index) => acc + (index % 2 === 0 ? value - 1 : 5 - value), 0);
  return Math.round(sum * 2.5 * 100) / 100;
}

/** Hart & Staveland Raw NASA-TLX workload index (mean across 6 subscales, 0..100). */
export function computeRawTlxScore(tlx: NasaTlxRaw): number {
  const total =
    tlx.mentalDemand +
    tlx.physicalDemand +
    tlx.temporalDemand +
    tlx.performance +
    tlx.effort +
    tlx.frustration;
  return Math.round((total / 6) * 100) / 100;
}
