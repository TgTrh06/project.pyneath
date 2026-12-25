import {
  accountSessionSchema,
  forgotPasswordResponseSchema,
  verifyResetCodeErrorSchema,
  verifyResetCodeResponseSchema,
  type AccountRole,
  type AccountSessionPayload,
  type CredentialsInput,
  type ForgotPasswordResponsePayload,
} from '@verune/contracts';
import { apiUrl } from '../api/config';
import { logFrontendError } from '../logging/logger';
import { discardPrivateDrafts, setDraftOwner } from './privateDrafts';

export const isAuthConfigured = Boolean(apiUrl);

export type AuthSession = Readonly<{
  subject: string;
  email: string;
  fullName: string;
  role: AccountRole;
  organizationId: string;
  organizationName: string;
  vendorId: string | null;
}>;

type SessionPayload = AccountSessionPayload;
type SessionListener = (session: AuthSession | null) => void;

const listeners = new Set<SessionListener>();
let initialization: Promise<AuthSession | null> | null = null;
let csrfToken: string | null = null;

function publishSession(session: AuthSession | null): AuthSession | null {
  listeners.forEach(listener => listener(session));
  return session;
}

function readSession(payload: SessionPayload): AuthSession | null {
  csrfToken = payload.csrfToken;
  if (payload.authenticated && payload.account) {
    setDraftOwner(payload.account.id);
    return {
      subject: payload.account.id,
      email: payload.account.email,
      fullName: payload.account.fullName,
      role: payload.account.role,
      organizationId: payload.account.organizationId,
      organizationName: payload.account.organizationName,
      vendorId: payload.account.vendorId,
    };
  }
  return null;
}

async function parseSessionResponse(response: Response): Promise<AuthSession | null> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error('Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau.');
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) csrfToken = null;
    const messages: Record<number, string> = {
      400: 'Vui lòng kiểm tra lại email và mật khẩu.',
      401: 'Email hoặc mật khẩu không đúng.',
      403: 'Phiên bảo vệ đã hết hạn hoặc tài khoản đã bị khóa. Vui lòng thử lại.',
      429: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.',
      503: 'Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau.',
    };
    throw new Error(messages[response.status] ?? 'Không thể xác thực lúc này.');
  }

  const result = accountSessionSchema.safeParse(payload);
  if (!result.success) {
    throw new Error('Không thể xác nhận phiên đăng nhập. Vui lòng thử lại.');
  }
  return readSession(result.data);
}

async function loadSession(): Promise<AuthSession | null> {
  if (!apiUrl) return null;
  const response = await fetch(`${apiUrl}/auth/session`, { credentials: 'include' });
  return parseSessionResponse(response);
}

export function subscribeToAuth(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function initializeAuth(): Promise<AuthSession | null> {
  if (!isAuthConfigured) return Promise.resolve(null);
  if (!initialization) {
    initialization = loadSession()
      .then(publishSession)
      .catch((error: unknown) => {
        initialization = null;
        logFrontendError({ event: 'auth_initialization_failed', area: 'auth' });
        throw error;
      });
  }
  return initialization;
}

export function refreshSession(): Promise<AuthSession | null> {
  if (!isAuthConfigured) return Promise.resolve(null);
  initialization = loadSession().then(publishSession);
  return initialization;
}

export function getAccountDisplayName(session: AuthSession | null): string {
  if (!session) return 'Người dùng';
  if (session.fullName.trim()) return session.fullName.trim();
  return session.email.split('@')[0] || 'Người dùng';
}

export async function login(credentials: CredentialsInput): Promise<AuthSession> {
  if (!apiUrl) throw new Error('Đăng nhập chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify(credentials),
    });
    const session = await parseSessionResponse(response);
    if (!session) throw new Error('Không thể tạo phiên đăng nhập.');
    initialization = Promise.resolve(session);
    publishSession(session);
    return session;
  } catch (error) {
    logFrontendError({ event: 'login_failed', area: 'auth' });
    throw error instanceof TypeError
      ? new Error('Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.')
      : error;
  }
}

export async function logout(): Promise<void> {
  if (!apiUrl) return;
  const token = await getCsrfToken();
  const response = await fetch(`${apiUrl}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-XSRF-TOKEN': token },
  });
  if (!response.ok) throw new Error('Không thể đăng xuất lúc này.');
  discardPrivateDrafts();
  csrfToken = null;
  initialization = null;
  publishSession(null);
}

export async function requestPasswordReset(email: string): Promise<ForgotPasswordResponsePayload> {
  if (!apiUrl) throw new Error('Dịch vụ tài khoản chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/forgot-password`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    if (response.status === 403) csrfToken = null;
    if (response.status === 429) {
      throw new Error('Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau một phút.');
    }
    if (!response.ok) {
      throw new Error('Không thể gửi mã xác nhận lúc này. Vui lòng kiểm tra lại email.');
    }
    const parsed = forgotPasswordResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      return { ok: true, cooldownSeconds: 60, expiresInMinutes: 15 };
    }
    return parsed.data;
  } catch (error) {
    throw error instanceof TypeError
      ? new Error('Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.')
      : error;
  }
}

export type VerifyResetCodeClientResult =
  | { ok: true; resetToken: string; expiresInMinutes: number }
  | { ok: false; reason: 'invalid_code' | 'too_many_attempts'; remainingAttempts?: number; message: string };

export async function verifyPasswordResetCode(
  email: string,
  code: string,
): Promise<VerifyResetCodeClientResult> {
  if (!apiUrl) throw new Error('Dịch vụ tài khoản chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/verify-reset-code`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
    });
    if (response.status === 403) {
      csrfToken = null;
      throw new Error('Phiên bảo vệ đã hết hạn. Vui lòng thử lại.');
    }
    if (response.status === 429) {
      throw new Error('Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.');
    }
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (response.ok) {
      const okParsed = verifyResetCodeResponseSchema.safeParse(body);
      if (okParsed.success) return okParsed.data;
      throw new Error('Phản hồi xác thực không hợp lệ.');
    }
    const errParsed = verifyResetCodeErrorSchema.safeParse(body);
    if (errParsed.success) {
      const { reason, remainingAttempts } = errParsed.data;
      const message =
        reason === 'too_many_attempts'
          ? 'Mã xác nhận đã hết lượt thử. Vui lòng gửi mã mới.'
          : typeof remainingAttempts === 'number'
            ? `Mã xác nhận chưa đúng. Còn ${remainingAttempts} lượt thử.`
            : 'Mã xác nhận không đúng hoặc đã hết hạn.';
      return { ok: false, reason, remainingAttempts, message };
    }
    return {
      ok: false,
      reason: 'invalid_code',
      message: 'Mã xác nhận không đúng hoặc đã hết hạn.',
    };
  } catch (error) {
    throw error instanceof TypeError
      ? new Error('Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.')
      : error;
  }
}

export async function resetPasswordWithToken(input: {
  email: string;
  resetToken: string;
  newPassword: string;
}): Promise<void> {
  if (!apiUrl) throw new Error('Dịch vụ tài khoản chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/reset-password`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        resetToken: input.resetToken,
        newPassword: input.newPassword,
      }),
    });
    if (response.status === 403) csrfToken = null;
    if (response.status === 429) {
      throw new Error('Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.');
    }
    if (!response.ok) {
      throw new Error('Phiên đặt lại mật khẩu đã hết hạn hoặc mật khẩu mới chưa đạt tối thiểu 12 ký tự.');
    }
  } catch (error) {
    throw error instanceof TypeError
      ? new Error('Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.')
      : error;
  }
}

export async function getCsrfToken(): Promise<string> {
  if (!csrfToken) await loadSession().then(publishSession);
  if (!csrfToken) throw new Error('Không thể tạo mã bảo vệ yêu cầu.');
  return csrfToken;
}

export function expireSession(discardDrafts = false): void {
  if (discardDrafts) discardPrivateDrafts();
  csrfToken = null;
  initialization = null;
  publishSession(null);
}
