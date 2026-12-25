import { clearCsrfToken, expireSession, getCsrfToken } from '../auth/auth';
import { biText, getLocale } from '../i18n/i18n';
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

function t(vi: string, en: string): string {
  return biText(getLocale(), vi, en);
}

function mapStatusMessage(status: number, serverMessage?: string): string {
  if (
    (status === 400 || status === 403 || status === 409) &&
    serverMessage &&
    !/^(The request|Access is not allowed)/i.test(serverMessage)
  ) {
    return serverMessage;
  }
  const messages: Record<number, string> = {
    400: t('Kiểm tra lại thông tin bạn vừa nhập.', 'Please check the information you entered.'),
    401: t('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'Session expired. Please sign in again.'),
    403: t('Bạn không có quyền thực hiện thao tác này.', 'You do not have permission to perform this action.'),
    404: t('Không tìm thấy nội dung hoặc bạn không có quyền truy cập.', 'Resource not found or access denied.'),
    409: t(
      'Trạng thái đã thay đổi hoặc dữ liệu bị trùng. Hãy tải lại để kiểm tra.',
      'State has changed or data conflicts. Refresh to inspect the latest status.',
    ),
    413: t(
      'Tệp hoặc dữ liệu gửi lên vượt quá giới hạn cho phép (tối đa 25 MB).',
      'Uploaded file or payload exceeds the maximum allowed size (25 MB).',
    ),
    429: t('Bạn thao tác hơi nhanh. Vui lòng thử lại sau.', 'Too many requests. Please try again shortly.'),
    502: t(
      'Máy chủ API đang khởi động lại hoặc tạm gián đoạn. Vui lòng thử lại sau vài giây.',
      'API server is restarting or temporarily unavailable. Please retry in a few seconds.',
    ),
    503: t(
      'Máy chủ API tạm thời quá tải hoặc đang bảo trì. Vui lòng thử lại sau vài giây.',
      'API service is temporarily unavailable. Please retry in a few seconds.',
    ),
    504: t(
      'Máy chủ phản hồi quá lâu (Gateway Timeout). Vui lòng thử lại.',
      'Server took too long to respond (Gateway Timeout). Please retry.',
    ),
  };
  return (
    messages[status] ??
    t('Chưa thể hoàn thành yêu cầu. Vui lòng thử lại.', 'Unable to complete the request. Please try again.')
  );
}

function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: unknown }).name;
  return name === 'TimeoutError' || name === 'AbortError';
}

function isLikelyCsrfRejection(status: number, code?: string, serverMessage?: string): boolean {
  if (status !== 403) return false;
  if (code && code !== 'FORBIDDEN') return false;
  if (!serverMessage) return true;
  return /^Access is not allowed\.?$/i.test(serverMessage.trim()) || /csrf|xsrf/i.test(serverMessage);
}

async function readJsonSafe<T>(response: Response): Promise<{ ok: true; data: T } | { ok: false }> {
  try {
    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}

async function executeRequest<T>(
  path: string,
  options: RequestInit,
  allowCsrfRetry: boolean,
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const csrf = isMutation ? await getCsrfToken() : null;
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

  const timeoutMs = isFormData ? 45000 : 20000;
  const timeoutSignal =
    !options.signal && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : options.signal;

  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    method,
    signal: timeoutSignal,
    credentials: 'include',
    headers,
  });

  if (response.status === 401) expireSession();
  if (response.status === 204) return undefined as T;

  const parsed = await readJsonSafe<T & { message?: string; code?: string }>(response);

  if (!response.ok) {
    const serverMessage = parsed.ok ? parsed.data?.message : undefined;
    const serverCode = parsed.ok ? parsed.data?.code : undefined;

    // Automatically recover once from a rotated/stale CSRF token on mutating requests
    if (
      allowCsrfRetry &&
      isMutation &&
      isLikelyCsrfRejection(response.status, serverCode, serverMessage)
    ) {
      if (typeof clearCsrfToken === 'function') clearCsrfToken();
      return executeRequest<T>(path, options, false);
    }

    throw new ApiRequestError(
      mapStatusMessage(response.status, serverMessage),
      response.status,
      serverCode,
    );
  }

  if (!parsed.ok) {
    throw new ApiRequestError(
      t(
        'Phản hồi từ máy chủ không hợp lệ. Vui lòng thử lại.',
        'Received an invalid response from the server. Please try again.',
      ),
      response.status,
    );
  }

  return parsed.data;
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = options.method ?? 'GET';
  try {
    return await executeRequest<T>(path, options, true);
  } catch (error) {
    let failure: ApiRequestError;
    if (error instanceof ApiRequestError) {
      failure = error;
    } else if (isTimeoutError(error)) {
      failure = new ApiRequestError(
        t(
          'Yêu cầu quá thời gian phản hồi. Máy chủ có thể đang xử lý hoặc khởi động lại — vui lòng thử lại.',
          'Request timed out. The server may be busy or waking up — please retry.',
        ),
        408,
        'REQUEST_TIMEOUT',
      );
    } else {
      failure = new ApiRequestError(
        t(
          'Không thể kết nối tới máy chủ API. Kiểm tra mạng hoặc thử lại sau giây lát.',
          'Unable to reach the API server. Check your connection or retry shortly.',
        ),
      );
    }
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
    const failure =
      error instanceof ApiRequestError
        ? error
        : new ApiRequestError(t('Không thể tải tệp xuất dữ liệu.', 'Unable to download exported file.'));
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
    const failure =
      error instanceof ApiRequestError
        ? error
        : new ApiRequestError(t('Không thể tải tệp chứng từ.', 'Unable to download document file.'));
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
