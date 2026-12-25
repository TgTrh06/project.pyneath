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

export const approvalPolicySchema = z.object({
  tolerancePct: z.number().min(0).max(20).default(2),
  toleranceVnd: z.number().int().min(0).max(10_000_000).default(50000),
  accountantSelfApproveMaxVnd: z.number().int().min(0).default(0),
  enforceSeparationOfDuties: z.boolean().default(false),
});
export type ApprovalPolicy = z.infer<typeof approvalPolicySchema>;

export const organizationSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(2).max(200),
  taxCode: taxCodeSchema,
  status: z.enum(['active', 'disabled']).default('active'),
  approvalPolicy: approvalPolicySchema.optional(),
  createdAt: dateTimeSchema,
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    taxCode: taxCodeSchema,
    approvalPolicy: approvalPolicySchema.partial().optional(),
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

export const forgotPasswordRequestSchema = z
  .object({
    email: emailInputSchema,
  })
  .strict();

export const forgotPasswordResponseSchema = z.object({
  ok: z.literal(true),
  cooldownSeconds: z.number().int().positive(),
  expiresInMinutes: z.number().int().positive(),
});

export const verifyResetCodeSchema = z
  .object({
    email: emailInputSchema,
    code: z.string().trim().regex(/^\d{6}$/, 'Mã xác nhận phải gồm đúng 6 chữ số.'),
  })
  .strict();

export const verifyResetCodeResponseSchema = z.object({
  ok: z.literal(true),
  resetToken: z.string().regex(/^[a-f0-9]{64}$/),
  expiresInMinutes: z.number().int().positive(),
});

export const verifyResetCodeErrorSchema = z.object({
  ok: z.literal(false),
  reason: z.enum(['invalid_code', 'too_many_attempts']),
  remainingAttempts: z.number().int().nonnegative().optional(),
});

export const resetPasswordWithTokenSchema = z
  .object({
    email: emailInputSchema,
    resetToken: z.string().regex(/^[a-f0-9]{64}$/),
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
export type ForgotPasswordRequestInput = z.infer<typeof forgotPasswordRequestSchema>;
export type ForgotPasswordResponsePayload = z.infer<typeof forgotPasswordResponseSchema>;
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;
export type VerifyResetCodeResponsePayload = z.infer<typeof verifyResetCodeResponseSchema>;
export type VerifyResetCodeErrorPayload = z.infer<typeof verifyResetCodeErrorSchema>;
export type ResetPasswordWithTokenInput = z.infer<typeof resetPasswordWithTokenSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;
export type AccountSessionPayload = z.infer<typeof accountSessionSchema>;
export type AuthLoginResponsePayload = z.infer<typeof authLoginResponseSchema>;
