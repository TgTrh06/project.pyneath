import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';
import { plannerPrioritySchema } from './planner';
import {
  cognitiveLoadSchema,
  habitSlotSchema,
  pomodoroTelemetrySchema,
  projectSchema,
  scheduleBlockSchema,
  taskCategorySchema,
  taskNodeSchema,
} from './projects';

export const agentNodeNameSchema = z.enum([
  'supervisor',
  'rag_decomposer',
  'bayesian_calibrator',
  'cpsat_optimizer',
  'habit_focus_coach',
  'critic_verifier',
]);
export type AgentNodeName = z.infer<typeof agentNodeNameSchema>;

export const agentTraceEventSchema = z.object({
  node: agentNodeNameSchema,
  status: z.enum(['started', 'completed', 'retry', 'failed']),
  summary: z.string().max(500),
  loopIteration: z.number().int().min(1).max(10),
  durationMs: z.number().int().min(0),
  timestamp: dateTimeSchema,
}).strict();
export type AgentTraceEvent = z.infer<typeof agentTraceEventSchema>;

export const proposedTaskMutationSchema = z.object({
  tempId: z.string().min(1).max(64),
  existingTaskId: idSchema.nullable().optional(),
  projectId: idSchema,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  category: taskCategorySchema,
  cognitiveLoad: cognitiveLoadSchema,
  estimatedMinutes: z.number().int().min(5).max(600),
  calibratedMinutes: z.number().int().min(5).max(600),
  priority: plannerPrioritySchema,
  deadline: dateTimeSchema.nullable().optional(),
  dependsOnTempIds: z.array(z.string().min(1).max(64)).max(20),
}).strict();
export type ProposedTaskMutation = z.infer<typeof proposedTaskMutationSchema>;

export const proposedScheduleBlockSchema = z.object({
  taskTempId: z.string().min(1).max(64),
  existingTaskId: idSchema.nullable().optional(),
  title: z.string().trim().min(1).max(200),
  startAt: dateTimeSchema,
  endAt: dateTimeSchema,
  rationale: z.string().trim().max(400),
}).strict().refine(v => Date.parse(v.endAt) > Date.parse(v.startAt), {
  message: 'endAt must be after startAt',
  path: ['endAt'],
});
export type ProposedScheduleBlock = z.infer<typeof proposedScheduleBlockSchema>;

export const pomodoroAdviceSchema = z.object({
  recommendedWorkMinutes: z.number().int().min(5).max(90),
  recommendedBreakMinutes: z.number().int().min(3).max(30),
  note: z.string().trim().max(500),
}).strict();
export type PomodoroAdvice = z.infer<typeof pomodoroAdviceSchema>;

export const verifiedAgentPlanSchema = z.object({
  summaryMarkdown: z.string().min(1).max(12000),
  tasksToUpsert: z.array(proposedTaskMutationSchema).max(50),
  scheduleBlocksToReplace: z.array(proposedScheduleBlockSchema).max(100),
  pomodoroAdvice: pomodoroAdviceSchema,
  criticPassed: z.boolean(),
  criticViolationsFixed: z.number().int().min(0),
}).strict();
export type VerifiedAgentPlan = z.infer<typeof verifiedAgentPlanSchema>;

export const agentRagChunkInputSchema = z.object({
  documentId: idSchema,
  title: z.string().max(200),
  content: z.string().max(4000),
  score: z.number(),
}).strict();
export type AgentRagChunkInput = z.infer<typeof agentRagChunkInputSchema>;

export const agentWorkspaceSnapshotSchema = z.object({
  accountId: idSchema,
  projectId: idSchema.nullable(),
  userPrompt: z.string().trim().min(1).max(4000),
  horizonStart: dateTimeSchema,
  horizonEnd: dateTimeSchema,
  projects: z.array(projectSchema),
  tasks: z.array(taskNodeSchema),
  scheduleBlocks: z.array(scheduleBlockSchema),
  habitSlots: z.array(habitSlotSchema),
  telemetry: z.array(pomodoroTelemetrySchema),
  ragChunks: z.array(agentRagChunkInputSchema),
}).strict().refine(v => Date.parse(v.horizonEnd) > Date.parse(v.horizonStart), {
  message: 'horizonEnd must be after horizonStart',
  path: ['horizonEnd'],
});
export type AgentWorkspaceSnapshot = z.infer<typeof agentWorkspaceSnapshotSchema>;

export const requestAgentPlanSchema = z.object({
  projectId: idSchema.nullable().optional(),
  userPrompt: z.string().trim().min(1).max(4000),
  horizonStart: dateTimeSchema,
  horizonEnd: dateTimeSchema,
}).strict().refine(v => Date.parse(v.horizonEnd) > Date.parse(v.horizonStart), {
  message: 'horizonEnd must be after horizonStart',
  path: ['horizonEnd'],
});
export type RequestAgentPlan = z.infer<typeof requestAgentPlanSchema>;

export const agentPlanResponseSchema = z.object({
  plan: verifiedAgentPlanSchema,
  trace: z.array(agentTraceEventSchema),
}).strict();
export type AgentPlanResponse = z.infer<typeof agentPlanResponseSchema>;

export const agentChangeSetStatusSchema = z.enum(['pending', 'applied', 'undone']);
export type AgentChangeSetStatus = z.infer<typeof agentChangeSetStatusSchema>;

export const agentAppliedTaskSnapshotSchema = z.object({
  id: idSchema,
  calibratedMinutes: z.number().int().min(5).max(600).nullable(),
  priority: plannerPrioritySchema,
  deadline: dateTimeSchema.nullable(),
  dependsOnTaskIds: z.array(idSchema),
}).strict();
export type AgentAppliedTaskSnapshot = z.infer<typeof agentAppliedTaskSnapshotSchema>;

export const agentAppliedReceiptSchema = z.object({
  createdTaskIds: z.array(idSchema),
  updatedTasksBefore: z.array(agentAppliedTaskSnapshotSchema),
  deletedScheduleBlocks: z.array(scheduleBlockSchema),
  createdScheduleBlockIds: z.array(idSchema),
}).strict();
export type AgentAppliedReceipt = z.infer<typeof agentAppliedReceiptSchema>;

export const agentChangeSetSchema = z.object({
  id: idSchema,
  projectId: idSchema.nullable(),
  userPrompt: z.string(),
  status: agentChangeSetStatusSchema,
  plan: verifiedAgentPlanSchema,
  trace: z.array(agentTraceEventSchema),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
}).strict();
export type AgentChangeSet = z.infer<typeof agentChangeSetSchema>;

export const agentStreamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('trace'), event: agentTraceEventSchema }).strict(),
  z.object({ type: z.literal('changeset'), changeset: agentChangeSetSchema }).strict(),
  z.object({ type: z.literal('error'), code: z.string().min(1).max(64), message: z.string().min(1).max(500) }).strict(),
]);
export type AgentStreamEvent = z.infer<typeof agentStreamEventSchema>;

export const agentHealthSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('pyneath-agent-service'),
  contractVersion: z.literal('1.0.0'),
  capabilities: z.array(z.string()),
}).strict();
export type AgentHealth = z.infer<typeof agentHealthSchema>;
