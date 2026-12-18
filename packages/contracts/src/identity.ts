import { z } from "zod";
import { idSchema } from "./shared";

export const accountRoleSchema = z.enum(["player", "admin"]);
export type AccountRole = z.infer<typeof accountRoleSchema>;

export const credentialsSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(320),
    password: z.string().min(12).max(64)
}).strict();

export const registerCredentialsSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(320),
    password: z.string().min(12).max(64),
    role: accountRoleSchema.optional()
}).strict();

export const guestLoginSchema = z.object({
    displayName: z.string().trim().min(2).max(40)
}).strict();

export const accountSchema = z.object({
    id: idSchema,
    email: z.string().email(),
    role: accountRoleSchema.default("player")
});

export const accountSessionSchema = z.object({
    authenticated: z.boolean(),
    account: accountSchema.nullable(),
    csrfToken: z.string().regex(/^[a-f0-9]{64}$/)
}).refine(value => value.authenticated === Boolean(value.account));

export type AccountSessionPayload = z.infer<typeof accountSessionSchema>;
export type Account = z.infer<typeof accountSchema>;
export type RegisterCredentials = z.infer<typeof registerCredentialsSchema>;
export type GuestLoginInput = z.infer<typeof guestLoginSchema>;
