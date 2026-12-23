import {
  accountSessionSchema,
  type AccountRole,
  type AccountSessionPayload,
  type CredentialsInput,
  type RegisterOrgAdminInput,
} from '@pyneath/contracts';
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
  isEvaluation?: boolean;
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
      ...(payload.account.isEvaluation !== undefined ? { isEvaluation: payload.account.isEvaluation } : {}),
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
      400: 'Vui lòng kiểm tra lại thông tin doanh nghiệp, email và mật khẩu (12–64 ký tự).',
      401: 'Email hoặc mật khẩu không đúng.',
      403: 'Phiên bảo vệ đã hết hạn hoặc tài khoản đã bị khóa. Vui lòng thử lại.',
      409: 'Email này đã được sử dụng. Hãy đăng nhập hoặc dùng email khác.',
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

export function getAccountDisplayName(session: AuthSession | null): string {
  if (!session) return 'Người dùng';
  if (session.fullName.trim()) return session.fullName.trim();
  return session.email.split('@')[0] || 'Người dùng';
}

export function getDefaultViewForRole(role?: AccountRole): 'vendor' | 'accountant' | 'admin' {
  if (role === 'admin') return 'admin';
  if (role === 'accountant') return 'accountant';
  return 'vendor';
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

export async function register(input: RegisterOrgAdminInput): Promise<AuthSession> {
  if (!apiUrl) throw new Error('Đăng ký chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify(input),
    });
    const session = await parseSessionResponse(response);
    if (!session) throw new Error('Không thể tạo phiên đăng nhập.');
    initialization = Promise.resolve(session);
    publishSession(session);
    return session;
  } catch (error) {
    // The server may have committed while the registration response was lost. Never repeat the create here.
    try {
      const recovered = await loadSession();
      if (recovered && recovered.email === input.email.trim().toLowerCase() && recovered.organizationName === input.organizationName.trim()) {
        initialization = Promise.resolve(recovered);
        publishSession(recovered);
        return recovered;
      }
    } catch { /* Keep the original failure and let the user sign in safely. */ }
    logFrontendError({ event: 'registration_failed', area: 'auth' });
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
