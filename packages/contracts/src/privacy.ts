import { z } from "zod";

export const deleteAccountSchema = z.object({
    password: z.string().min(12).max(64)
}).strict();

export const exportSchema = z.object({
    exportedAt: z.string(),
    profile: z.unknown(),
    preferences: z.unknown(),
    openSeed: z.unknown(),
    sessions: z.array(z.unknown()),
    studySteps: z.array(z.unknown()).optional()
});
