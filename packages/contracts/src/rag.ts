import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';

export const ragSourceTypeSchema = z.enum(['note', 'file', 'focus', 'study_step', 'planner', 'habit', 'seed']);
export type RagSourceType = z.infer<typeof ragSourceTypeSchema>;

export const createRagNoteSchema = z.object({
  projectId: idSchema.nullable().optional(),
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(1).max(50000),
}).strict();
export type CreateRagNote = z.infer<typeof createRagNoteSchema>;

export const ragDocumentSchema = z.object({
  id: idSchema,
  projectId: idSchema.nullable().optional(),
  sourceType: ragSourceTypeSchema,
  title: z.string(),
  mimeType: z.string(),
  chunkCount: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
}).strict();
export type RagDocument = z.infer<typeof ragDocumentSchema>;

export const ragCitationSchema = z.object({
  documentId: idSchema,
  title: z.string(),
  sourceType: ragSourceTypeSchema,
  excerpt: z.string(),
  score: z.number(),
}).strict();
export type RagCitation = z.infer<typeof ragCitationSchema>;

export const chatSuggestedActionSchema = z.object({
  kind: z.enum(['add_to_planner', 'start_focus', 'create_task', 'create_habit', 'open_plan']),
  title: z.string(),
  durationMinutes: z.number().int().min(5).max(480).optional(),
  projectId: idSchema.nullable().optional(),
  reminderTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  prompt: z.string().trim().max(2000).optional(),
}).strict();
export type ChatSuggestedAction = z.infer<typeof chatSuggestedActionSchema>;

export const chatMessageSchema = z.object({
  id: idSchema,
  threadId: idSchema,
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  citations: z.array(ragCitationSchema),
  suggestedActions: z.array(chatSuggestedActionSchema),
  createdAt: dateTimeSchema,
}).strict();
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatThreadSchema = z.object({
  id: idSchema,
  title: z.string(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
}).strict();
export type ChatThread = z.infer<typeof chatThreadSchema>;

export const sendChatMessageSchema = z.object({
  threadId: idSchema.optional(),
  projectId: idSchema.nullable().optional(),
  message: z.string().trim().min(1).max(4000),
}).strict();
export type SendChatMessage = z.infer<typeof sendChatMessageSchema>;

export const recordPlanTurnSchema = z.object({
  threadId: idSchema.optional(),
  userPrompt: z.string().trim().min(1).max(4000),
  assistantContent: z.string().trim().min(1).max(16000),
}).strict();
export type RecordPlanTurn = z.infer<typeof recordPlanTurnSchema>;

export const chatStreamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('delta'), text: z.string() }).strict(),
  z.object({
    type: z.literal('done'),
    thread: chatThreadSchema,
    userMessage: chatMessageSchema,
    assistantMessage: chatMessageSchema,
    citations: z.array(ragCitationSchema),
  }).strict(),
  z.object({ type: z.literal('error'), code: z.string().min(1).max(64), message: z.string().min(1).max(500) }).strict(),
]);
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
