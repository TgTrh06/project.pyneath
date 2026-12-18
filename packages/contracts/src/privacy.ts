import { z } from "zod";

export const deleteAccountSchema = z.object({
    password: z.string().min(12).max(64)
}).strict();

export const exportSchema = z.object({
    exportedAt: z.string(),
    profile: z.unknown(),
    preferences: z.unknown(),
    socraticSessions: z.array(z.unknown()).default([])
});
