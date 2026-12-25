import type {
  AccountRole,
  AccountSessionPayload,
  CredentialsInput,
  ForgotPasswordResponsePayload,
} from '@verune/contracts';
import { apiUrl } from '../api/config';
import { biText, getLocale } from '../i18n/i18n';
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

const VALID_ROLES = new Set<string>(['admin', 'accountant', 'vendor']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseAccountSession(raw: unknown): SessionPayload | null {
  if (!isRecord(raw) || typeof raw.authenticated !== 'boolean' || typeof raw.csrfToken !== 'string') {
    return null;
  }
  if (!raw.authenticated) {
    return { authenticated: false, csrfToken: raw.csrfToken, account: null };
  }
  if (!isRecord(raw.account)) return null;
  const acc = raw.account;
  if (
    typeof acc.id !== 'string' ||
    !UUID_RE.test(acc.id) ||
    typeof acc.email !== 'string' ||
    !EMAIL_RE.test(acc.email) ||
    typeof acc.fullName !== 'string' ||
    typeof acc.role !== 'string' ||
    !VALID_ROLES.has(acc.role) ||
    typeof acc.organizationId !== 'string' ||
    !UUID_RE.test(acc.organizationId) ||
    typeof acc.organizationName !== 'string' ||
    (acc.vendorId !== null && acc.vendorId !== undefined && (typeof acc.vendorId !== 'string' || !UUID_RE.test(acc.vendorId)))
  ) {
    return null;
  }
  return {
    authenticated: true,
    csrfToken: raw.csrfToken,
    account: {
      id: acc.id,
      email: acc.email,
      fullName: acc.fullName,
      role: acc.role as AccountRole,
      organizationId: acc.organizationId,
      organizationName: acc.organizationName,
      vendorId: typeof acc.vendorId === 'string' ? acc.vendorId : null,
    },
  };
}

function msg(vi: string, en: string): string {
  return biText(getLocale(), vi, en);
}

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
    throw new Error(
      msg(
        'Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau.',
        'Account service is temporarily unavailable. Please try again shortly.',
      ),
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) csrfToken = null;
    const messages: Record<number, string> = {
      400: msg('Vui lòng kiểm tra lại email và mật khẩu.', 'Please check your email and password.'),
      401: msg('Email hoặc mật khẩu không đúng.', 'Incorrect email or password.'),
      403: msg(
        'Phiên bảo vệ đã hết hạn hoặc tài khoản đã bị khóa. Vui lòng thử lại.',
        'Security session expired or account disabled. Please try again.',
      ),
      429: msg(
        'Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.',
        'Too many attempts. Please wait a minute and try again.',
      ),
      503: msg(
        'Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau.',
        'Account service is temporarily unavailable. Please try again later.',
      ),
    };
    throw new Error(
      messages[response.status] ?? msg('Không thể xác thực lúc này.', 'Unable to authenticate right now.'),
    );
  }

  const parsed = parseAccountSession(payload);
  if (!parsed) {
    throw new Error(
      msg('Không thể xác nhận phiên đăng nhập. Vui lòng thử lại.', 'Unable to verify sign-in session. Please try again.'),
    );
  }
  return readSession(parsed);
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
  if (!session) return msg('Người dùng', 'User');
  if (session.fullName.trim()) return session.fullName.trim();
  return session.email.split('@')[0] || msg('Người dùng', 'User');
}

export async function login(credentials: CredentialsInput): Promise<AuthSession> {
  if (!apiUrl) throw new Error(msg('Đăng nhập chưa được cấu hình.', 'Sign-in is not configured.'));
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify(credentials),
    });
    const session = await parseSessionResponse(response);
    if (!session) throw new Error(msg('Không thể tạo phiên đăng nhập.', 'Unable to create session.'));
    initialization = Promise.resolve(session);
    publishSession(session);
    return session;
  } catch (error) {
    logFrontendError({ event: 'login_failed', area: 'auth' });
    throw error instanceof TypeError
      ? new Error(
          msg(
            'Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.',
            'Unable to connect to the account service. Please try again later.',
          ),
        )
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
  if (!response.ok) throw new Error(msg('Không thể đăng xuất lúc này.', 'Unable to sign out right now.'));
  discardPrivateDrafts();
  csrfToken = null;
  initialization = null;
  publishSession(null);
}

export async function requestPasswordReset(email: string): Promise<ForgotPasswordResponsePayload> {
  if (!apiUrl) throw new Error(msg('Dịch vụ tài khoản chưa được cấu hình.', 'Account service is not configured.'));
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
      throw new Error(
        msg(
          'Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau một phút.',
          'Too many requests. Please wait a minute and try again.',
        ),
      );
    }
    if (!response.ok) {
      throw new Error(
        msg(
          'Không thể gửi mã xác nhận lúc này. Vui lòng kiểm tra lại email.',
          'Unable to send verification code. Please check your email address.',
        ),
      );
    }
    const raw = (await response.json()) as unknown;
    if (
      isRecord(raw) &&
      raw.ok === true &&
      typeof raw.cooldownSeconds === 'number' &&
      typeof raw.expiresInMinutes === 'number'
    ) {
      return {
        ok: true,
        cooldownSeconds: raw.cooldownSeconds,
        expiresInMinutes: raw.expiresInMinutes,
      };
    }
    return { ok: true, cooldownSeconds: 60, expiresInMinutes: 15 };
  } catch (error) {
    throw error instanceof TypeError
      ? new Error(
          msg(
            'Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.',
            'Unable to connect to the account service. Please try again later.',
          ),
        )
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
  if (!apiUrl) throw new Error(msg('Dịch vụ tài khoản chưa được cấu hình.', 'Account service is not configured.'));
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
      throw new Error(msg('Phiên bảo vệ đã hết hạn. Vui lòng thử lại.', 'Security session expired. Please retry.'));
    }
    if (response.status === 429) {
      throw new Error(
        msg(
          'Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.',
          'Too many attempts. Please try again in a minute.',
        ),
      );
    }
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (response.ok) {
      if (
        isRecord(body) &&
        body.ok === true &&
        typeof body.resetToken === 'string' &&
        typeof body.expiresInMinutes === 'number'
      ) {
        return { ok: true, resetToken: body.resetToken, expiresInMinutes: body.expiresInMinutes };
      }
      throw new Error(msg('Phản hồi xác thực không hợp lệ.', 'Invalid verification response.'));
    }
    if (
      isRecord(body) &&
      (body.reason === 'invalid_code' || body.reason === 'too_many_attempts')
    ) {
      const reason = body.reason;
      const remainingAttempts =
        typeof body.remainingAttempts === 'number' ? body.remainingAttempts : undefined;
      const message =
        reason === 'too_many_attempts'
          ? msg(
              'Mã xác nhận đã hết lượt thử. Vui lòng gửi mã mới.',
              'Verification code has no attempts left. Please request a new code.',
            )
          : typeof remainingAttempts === 'number'
            ? msg(
                `Mã xác nhận chưa đúng. Còn ${remainingAttempts} lượt thử.`,
                `Incorrect code. ${remainingAttempts} attempts remaining.`,
              )
            : msg(
                'Mã xác nhận không đúng hoặc đã hết hạn.',
                'Verification code is invalid or has expired.',
              );
      return { ok: false, reason, remainingAttempts, message };
    }
    return {
      ok: false,
      reason: 'invalid_code',
      message: msg(
        'Mã xác nhận không đúng hoặc đã hết hạn.',
        'Verification code is invalid or has expired.',
      ),
    };
  } catch (error) {
    throw error instanceof TypeError
      ? new Error(
          msg(
            'Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.',
            'Unable to connect to the account service. Please try again later.',
          ),
        )
      : error;
  }
}

export async function resetPasswordWithToken(input: {
  email: string;
  resetToken: string;
  newPassword: string;
}): Promise<void> {
  if (!apiUrl) throw new Error(msg('Dịch vụ tài khoản chưa được cấu hình.', 'Account service is not configured.'));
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
      throw new Error(
        msg(
          'Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.',
          'Too many attempts. Please try again in a minute.',
        ),
      );
    }
    if (!response.ok) {
      throw new Error(
        msg(
          'Phiên đặt lại mật khẩu đã hết hạn hoặc mật khẩu mới chưa đạt tối thiểu 12 ký tự.',
          'Password reset token expired or password is shorter than 12 characters.',
        ),
      );
    }
  } catch (error) {
    throw error instanceof TypeError
      ? new Error(
          msg(
            'Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.',
            'Unable to connect to the account service. Please try again later.',
          ),
        )
      : error;
  }
}

export function clearCsrfToken(): void {
  csrfToken = null;
}

export async function getCsrfToken(): Promise<string> {
  if (!csrfToken) await loadSession().then(publishSession);
  if (!csrfToken) throw new Error(msg('Không thể tạo mã bảo vệ yêu cầu.', 'Unable to initialize CSRF token.'));
  return csrfToken;
}

export function expireSession(discardDrafts = false): void {
  if (discardDrafts) discardPrivateDrafts();
  csrfToken = null;
  initialization = null;
  publishSession(null);
}
