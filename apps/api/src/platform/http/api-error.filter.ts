import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { BusinessError, type BusinessErrorCode } from '../../shared/kernel/business-error';

const businessStatuses: Record<BusinessErrorCode, number> = {
  VALIDATION_FAILED: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403,
  NOT_FOUND: 404, STATE_CONFLICT: 409, RATE_LIMITED: 429,
};

const errors: Record<number, [string, string]> = {
  400: ['VALIDATION_FAILED', 'The request could not be processed.'],
  401: ['UNAUTHENTICATED', 'Authentication is required.'],
  403: ['FORBIDDEN', 'Access is not allowed.'],
  404: ['NOT_FOUND', 'The route was not found.'],
  409: ['STATE_CONFLICT', 'Trạng thái đã thay đổi hoặc thao tác này không còn hợp lệ.'],
  429: ['RATE_LIMITED', 'Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.'],
  413: ['PAYLOAD_TOO_LARGE', 'The request body is too large.'],
  415: ['UNSUPPORTED_MEDIA_TYPE', 'The request encoding is not supported.'],
  503: ['SERVICE_UNAVAILABLE', 'The service is not ready.'],
};

export function safeError(status: number, requestId: unknown) {
  const [code, message] = errors[status] ?? ['INTERNAL_ERROR', 'The request could not be completed.'];
  return { code, message, requestId, details: [] };
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rec = error as { code?: unknown; cause?: { code?: unknown } };
  return rec.code === '23505' || rec.cause?.code === '23505';
}

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = error instanceof BusinessError
      ? businessStatuses[error.code]
      : error instanceof HttpException
        ? error.getStatus()
        : isUniqueViolation(error)
          ? 409
          : 500;
    const requestId = response.getHeader('X-Request-ID');

    if (status >= 500) this.logger.error({ event: 'request_failed', requestId, status });
    response.status(status).json(safeError(status, requestId));
  }
}
