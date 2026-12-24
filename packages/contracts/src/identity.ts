import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';

export const accountRoleSchema = z.enum(['admin', 'accountant', 'vendor']);
export type AccountRole = z.infer<typeof accountRoleSchema>;

const emailInputSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(320)
  .pipe(z.email());

export const taxCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{10}(?:-\d{3})?$/, 'Mã số thuế phải gồm 10 chữ số hoặc 10-3 chữ số');

export const accountSchema = z.object({
  id: idSchema,
  email: z.email(),
  fullName: z.string().trim().min(1).max(160),
  role: accountRoleSchema,
  organizationId: idSchema,
  organizationName: z.string().trim().min(1).max(200),
  vendorId: idSchema.nullable(),
});

export const organizationSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(2).max(200),
  taxCode: taxCodeSchema,
  status: z.enum(['active', 'disabled']).default('active'),
  createdAt: dateTimeSchema,
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    taxCode: taxCodeSchema,
  })
  .strict();

export const credentialsSchema = z
  .object({
    email: emailInputSchema,
    password: z.string().min(8).max(64),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(8).max(64),
    newPassword: z.string().min(12).max(64),
  })
  .strict();

export const resetUserPasswordSchema = z
  .object({
    newPassword: z.string().min(12).max(64),
  })
  .strict();

export const createUserSchema = z
  .object({
    email: emailInputSchema,
    fullName: z.string().trim().min(2).max(160),
    password: z.string().min(12).max(64),
    role: accountRoleSchema,
    vendorId: idSchema.nullable().optional(),
  })
  .strict();

export const updateUserStatusSchema = z
  .object({
    status: z.enum(['active', 'disabled']),
  })
  .strict();

export const updateUserRoleSchema = z
  .object({
    role: z.enum(['admin', 'accountant']),
  })
  .strict();

export const adminUserSummarySchema = accountSchema.extend({
  status: z.enum(['active', 'disabled']),
  createdAt: dateTimeSchema,
});

export const accountSessionSchema = z
  .object({
    authenticated: z.boolean(),
    account: accountSchema.nullable(),
    csrfToken: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine(value => value.authenticated === Boolean(value.account), {
    message: 'Session authentication state mismatch',
  });

export const authLoginResponseSchema = z
  .object({
    authenticated: z.boolean(),
    account: accountSchema.nullable(),
    csrfToken: z.string().regex(/^[a-f0-9]{64}$/),
    bearerToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  })
  .refine(value => value.authenticated === Boolean(value.account), {
    message: 'Session authentication state mismatch',
  });

export type Account = z.infer<typeof accountSchema>;
export type OrganizationRecord = z.infer<typeof organizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type CredentialsInput = z.infer<typeof credentialsSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ResetUserPasswordInput = z.infer<typeof resetUserPasswordSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;
export type AccountSessionPayload = z.infer<typeof accountSessionSchema>;
export type AuthLoginResponsePayload = z.infer<typeof authLoginResponseSchema>;
