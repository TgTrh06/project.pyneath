import { expireSession, getCsrfToken } from '../auth/auth';
import { logFrontendError } from '../logging/logger';
import { apiUrl } from './config';

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

function mapStatusMessage(status: number, serverMessage?: string): string {
  if ((status === 400 || status === 403 || status === 409) && serverMessage && !/^(The request|Access is not allowed)/i.test(serverMessage)) {
    return serverMessage;
  }
  const messages: Record<number, string> = {
    400: 'Kiểm tra lại thông tin bạn vừa nhập.',
    401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    403: 'Bạn không có quyền thực hiện thao tác này.',
    404: 'Không tìm thấy nội dung hoặc bạn không có quyền truy cập.',
    409: 'Trạng thái đã thay đổi hoặc dữ liệu bị trùng. Hãy tải lại để kiểm tra.',
    429: 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau.',
  };
  return messages[status] ?? 'Chưa thể hoàn thành yêu cầu. Vui lòng thử lại.';
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  try {
    const csrf = !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) ? await getCsrfToken() : null;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'content-type': 'application/json' }),
      ...(csrf ? { 'X-XSRF-TOKEN': csrf } : {}),
    };

    if (options.headers) {
      if (options.headers instanceof Headers) {
        options.headers.forEach((value, key) => {
          if (isFormData && key.toLowerCase() === 'content-type') return;
          headers[key] = value;
        });
      } else if (Array.isArray(options.headers)) {
        for (const [key, value] of options.headers) {
          if (isFormData && key.toLowerCase() === 'content-type') continue;
          headers[key] = value;
        }
      } else {
        for (const [key, value] of Object.entries(options.headers)) {
          if (value === undefined) continue;
          if (isFormData && key.toLowerCase() === 'content-type') continue;
          headers[key] = value;
        }
      }
    }

    const timeoutSignal =
      !options.signal && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(15000)
        : options.signal;

    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      signal: timeoutSignal,
      credentials: 'include',
      headers,
    });

    if (response.status === 401) expireSession();
    if (response.status === 204) return undefined as T;

    const result = (await response.json()) as T & { message?: string; code?: string };
    if (!response.ok) {
      throw new ApiRequestError(mapStatusMessage(response.status, result?.message), response.status, result?.code);
    }
    return result;
  } catch (error) {
    const failure = error instanceof ApiRequestError ? error : new ApiRequestError('Không thể kết nối API.');
    logFrontendError({
      event: 'api_request_failed',
      area: 'api',
      method,
      path,
      status: failure.status,
      code: failure.code,
    });
    throw failure;
  }
}

export const mutation = <T>(path: string, method: string, value?: unknown, key?: string) =>
  request<T>(path, {
    method,
    body: value === undefined ? undefined : JSON.stringify(value),
    headers: key ? { 'Idempotency-Key': key } : undefined,
  });

export const uploadFormData = <T>(path: string, formData: FormData, key?: string) =>
  request<T>(path, {
    method: 'POST',
    body: formData,
    headers: key ? { 'Idempotency-Key': key } : undefined,
  });

export async function downloadText(path: string): Promise<string> {
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (response.status === 401) expireSession();
    if (!response.ok) {
      throw new ApiRequestError(mapStatusMessage(response.status), response.status);
    }
    return await response.text();
  } catch (error) {
    const failure = error instanceof ApiRequestError ? error : new ApiRequestError('Không thể tải tệp xuất dữ liệu.');
    logFrontendError({
      event: 'api_download_failed',
      area: 'api',
      method: 'GET',
      path,
      status: failure.status,
      code: failure.code,
    });
    throw failure;
  }
}

export async function downloadArrayBuffer(path: string): Promise<ArrayBuffer> {
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (response.status === 401) expireSession();
    if (!response.ok) {
      throw new ApiRequestError(mapStatusMessage(response.status), response.status);
    }
    return await response.arrayBuffer();
  } catch (error) {
    const failure = error instanceof ApiRequestError ? error : new ApiRequestError('Không thể tải tệp chứng từ.');
    logFrontendError({
      event: 'api_download_failed',
      area: 'api',
      method: 'GET',
      path,
      status: failure.status,
      code: failure.code,
    });
    throw failure;
  }
}
