import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { ZodError, ZodType } from 'zod';
import { idempotencyKeySchema, type AccountRole } from '@verune/contracts';
import type { ErrorDetail } from '../../shared/kernel/business-error';

export type Principal = {
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
  organizationId: string;
  organizationName: string;
  vendorId: string | null;
};

export function principal(request: Request): Principal {
  const value = (request as Request & { principal?: Principal }).principal;
  if (!value) throw new UnauthorizedException();
  return value;
}

export function formatZodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.slice(0, 12).map(issue => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
  }));
}

export function body<T>(schema: ZodType<T>, request: Request): T {
  const result = schema.safeParse(request.body);
  if (!result.success) {
    throw new BadRequestException({ details: formatZodDetails(result.error) });
  }
  return result.data;
}

export function idempotencyKey(request: Request): string {
  const result = idempotencyKeySchema.safeParse(request.get('Idempotency-Key'));
  if (!result.success) {
    throw new BadRequestException({ details: formatZodDetails(result.error) });
  }
  return result.data;
}

export function validTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
