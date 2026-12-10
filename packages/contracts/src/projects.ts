import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';
import { plannerPrioritySchema, timeOfDaySchema } from './planner';

export const taskCategorySchema = z.enum(['coding', 'reading', 'writing', 'deep_work', 'admin']);
export type TaskCategory = z.infer<typeof taskCategorySchema>;

export const cognitiveLoadSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type CognitiveLoad = z.infer<typeof cognitiveLoadSchema>;

export const projectStatusSchema = z.enum(['active', 'completed', 'archived']);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const taskDagStatusSchema = z.enum(['todo', 'in_progress', 'blocked', 'done']);
export type TaskDagStatus = z.infer<typeof taskDagStatusSchema>;

export const habitRigiditySchema = z.enum(['hard', 'soft']);
export type HabitRigidity = z.infer<typeof habitRigiditySchema>;

export const scheduleBlockSourceSchema = z.enum(['manual', 'cpsat']);
export type ScheduleBlockSource = z.infer<typeof scheduleBlockSourceSchema>;

export const createProjectSchema = z.object({
  title: z.string().trim().min(1).max(160),
  goal: z.string().trim().max(1000).nullable().optional(),
  deadline: dateTimeSchema.nullable().optional(),
}).strict();
export type CreateProject = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  goal: z.string().trim().max(1000).nullable().optional(),
  deadline: dateTimeSchema.nullable().optional(),
  status: projectStatusSchema.optional(),
}).strict();
export type UpdateProject = z.infer<typeof updateProjectSchema>;

export const projectSchema = z.object({
  id: idSchema,
  title: z.string(),
  goal: z.string().nullable(),
  deadline: dateTimeSchema.nullable(),
  status: projectStatusSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
}).strict();
export type Project = z.infer<typeof projectSchema>;

export const createTaskNodeSchema = z.object({
  projectId: idSchema,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  category: taskCategorySchema.default('deep_work'),
  cognitiveLoad: cognitiveLoadSchema.default(2),
  estimatedMinutes: z.number().int().min(5).max(600).default(25),
  priority: plannerPrioritySchema.default('medium'),
  deadline: dateTimeSchema.nullable().optional(),
  dependsOnTaskIds: z.array(idSchema).max(20).default([]),
}).strict();
export type CreateTaskNode = z.infer<typeof createTaskNodeSchema>;

export const updateTaskNodeSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  category: taskCategorySchema.optional(),
  cognitiveLoad: cognitiveLoadSchema.optional(),
  estimatedMinutes: z.number().int().min(5).max(600).optional(),
  calibratedMinutes: z.number().int().min(5).max(600).nullable().optional(),
  priority: plannerPrioritySchema.optional(),
  status: taskDagStatusSchema.optional(),
  deadline: dateTimeSchema.nullable().optional(),
  dependsOnTaskIds: z.array(idSchema).max(20).optional(),
}).strict();
export type UpdateTaskNode = z.infer<typeof updateTaskNodeSchema>;

export const taskNodeSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  title: z.string(),
  description: z.string().nullable(),
  category: taskCategorySchema,
  cognitiveLoad: cognitiveLoadSchema,
  estimatedMinutes: z.number().int(),
  calibratedMinutes: z.number().int().nullable(),
  priority: plannerPrioritySchema,
  status: taskDagStatusSchema,
  deadline: dateTimeSchema.nullable(),
  dependsOnTaskIds: z.array(idSchema),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
}).strict();
export type TaskNode = z.infer<typeof taskNodeSchema>;

export const createScheduleBlockSchema = z.object({
  taskId: idSchema.nullable().optional(),
  title: z.string().trim().min(1).max(200),
  startAt: dateTimeSchema,
  endAt: dateTimeSchema,
  source: scheduleBlockSourceSchema.default('manual'),
  locked: z.boolean().default(false),
}).strict().refine(v => Date.parse(v.endAt) > Date.parse(v.startAt), {
  message: 'endAt must be after startAt',
  path: ['endAt'],
});
export type CreateScheduleBlock = z.infer<typeof createScheduleBlockSchema>;

export const scheduleBlockSchema = z.object({
  id: idSchema,
  taskId: idSchema.nullable(),
  title: z.string(),
  startAt: dateTimeSchema,
  endAt: dateTimeSchema,
  source: scheduleBlockSourceSchema,
  locked: z.boolean(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
}).strict();
export type ScheduleBlock = z.infer<typeof scheduleBlockSchema>;

export const upsertHabitSlotSchema = z.object({
  habitId: idSchema,
  preferredStartTime: timeOfDaySchema.nullable().optional(),
  durationMinutes: z.number().int().min(5).max(240).default(30),
  rigidity: habitRigiditySchema.default('soft'),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
}).strict();
export type UpsertHabitSlot = z.infer<typeof upsertHabitSlotSchema>;

export const habitSlotSchema = z.object({
  id: idSchema,
  habitId: idSchema,
  preferredStartTime: timeOfDaySchema.nullable(),
  durationMinutes: z.number().int(),
  rigidity: habitRigiditySchema,
  daysOfWeek: z.array(z.number().int().min(0).max(6)),
  updatedAt: dateTimeSchema,
}).strict();
export type HabitSlot = z.infer<typeof habitSlotSchema>;

export const recordPomodoroTelemetrySchema = z.object({
  sessionId: idSchema.nullable().optional(),
  taskId: idSchema.nullable().optional(),
  category: taskCategorySchema.default('deep_work'),
  plannedMinutes: z.number().int().min(1).max(180),
  actualFocusSeconds: z.number().int().min(0).max(21600),
  interruptionCount: z.number().int().min(0).max(100).default(0),
  completed: z.boolean(),
  startedAt: dateTimeSchema,
  handoverNote: z.string().trim().max(500).nullable().optional(),
}).strict();
export type RecordPomodoroTelemetry = z.infer<typeof recordPomodoroTelemetrySchema>;

export const pomodoroTelemetrySchema = z.object({
  id: idSchema,
  sessionId: idSchema.nullable(),
  taskId: idSchema.nullable(),
  category: taskCategorySchema,
  plannedMinutes: z.number().int(),
  actualFocusSeconds: z.number().int(),
  interruptionCount: z.number().int(),
  completed: z.boolean(),
  startedAt: dateTimeSchema,
  handoverNote: z.string().nullable(),
  recordedAt: dateTimeSchema,
}).strict();
export type PomodoroTelemetry = z.infer<typeof pomodoroTelemetrySchema>;
