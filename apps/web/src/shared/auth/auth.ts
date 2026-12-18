import { logFrontendError } from "../logging/logger";
import { accountSessionSchema, type AccountRole, type AccountSessionPayload } from "@pyneath/contracts";
import { discardPrivateDrafts, setDraftOwner } from "./privateDrafts";

import { apiUrl } from '../api/config';
export const isAuthConfigured = Boolean(apiUrl);

export type AuthSession = Readonly<{ subject: string; email: string; role: AccountRole }>;
export type AuthCredentials = Readonly<{ email: string; password: string; role?: AccountRole }>;

type SessionPayload = AccountSessionPayload;
type SessionListener = (session: AuthSession | null) => void;

const listeners = new Set<SessionListener>();
let initialization: Promise<AuthSession | null> | null = null;
let csrfToken: string | null = null;

function publishSession(session: AuthSession | null): AuthSession | null {
  listeners.forEach((listener) => listener(session));
  return session;
}

function readSession(payload: SessionPayload): AuthSession | null {
  csrfToken = payload.csrfToken;
  if (payload.authenticated && payload.account) setDraftOwner(payload.account.id);
  return payload.authenticated && payload.account
    ? { subject: payload.account.id, email: payload.account.email, role: payload.account.role }
    : null;
}

async function parseSessionResponse(response: Response): Promise<AuthSession | null> {
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new Error("Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau."); }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) csrfToken = null;
    const messages: Record<number, string> = { 400: "Kiểm tra email và mật khẩu (12–64 ký tự).", 401: "Email hoặc mật khẩu không đúng.", 403: "Phiên bảo vệ đã hết hạn. Vui lòng gửi lại.", 409: "Không thể tạo tài khoản với email này. Hãy đăng nhập hoặc dùng email khác.", 429: "Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.", 503: "Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau." };
    throw new Error(messages[response.status] ?? "Không thể xác thực lúc này.");
  }
  const result = accountSessionSchema.safeParse(payload);
  if (!result.success) throw new Error("Không thể xác nhận phiên đăng nhập. Vui lòng thử lại.");
  return readSession(result.data);
}

async function loadSession(): Promise<AuthSession | null> {
  if (!apiUrl) return null;
  const response = await fetch(`${apiUrl}/auth/session`, { credentials: "include" });
  return parseSessionResponse(response);
}

async function submitCredentials(path: "login" | "register", credentials: AuthCredentials): Promise<AuthSession> {
  if (!apiUrl) throw new Error("Đăng nhập chưa được cấu hình.");
  const token = await getCsrfToken();
  const response = await fetch(`${apiUrl}/auth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json", "X-XSRF-TOKEN": token },
    body: JSON.stringify(credentials),
  });
  const session = await parseSessionResponse(response);
  if (!session) throw new Error("Không thể tạo phiên đăng nhập.");
  initialization = Promise.resolve(session);
  publishSession(session);
  return session;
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
        logFrontendError({ event: "auth_initialization_failed", area: "auth" });
        throw error;
      });
  }
  return initialization;
}

const PLAYER_NAME_KEY = 'pyneath:player-name';

export function isGuestSession(session: AuthSession | null): boolean {
  return Boolean(session?.email.endsWith('@guest.pyneath.local'));
}

export function saveStoredPlayerName(subject: string, name: string): void {
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  try {
    localStorage.setItem(`${PLAYER_NAME_KEY}:${subject}`, clean);
  } catch {
    // Storage optional
  }
}

export function getStoredPlayerName(session: AuthSession | null): string {
  if (!session) return 'Sinh viên';
  try {
    const saved = localStorage.getItem(`${PLAYER_NAME_KEY}:${session.subject}`);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // Storage optional
  }
  const prefix = session.email.split('@')[0] || 'Sinh viên';
  if (isGuestSession(session)) {
    return prefix.replace(/^guest-/, '').replace(/-[a-f0-9]+$/, '') || 'Khách Rừng Thông';
  }
  if (session.email === 'student@pyneath.edu') return 'Demo Sinh viên';
  if (session.email === 'instructor@pyneath.edu') return 'Demo Giảng viên';
  return prefix;
}

export async function demoLogin(role: 'student' | 'instructor'): Promise<AuthSession> {
  if (!apiUrl) throw new Error('Đăng nhập chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/demo-login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify({ role }),
    });
    const session = await parseSessionResponse(response);
    if (!session) throw new Error('Không thể khởi tạo phiên Demo.');
    initialization = Promise.resolve(session);
    publishSession(session);
    return session;
  } catch (error) {
    logFrontendError({ event: 'demo_login_failed', area: 'auth' });
    throw error instanceof TypeError
      ? new Error('Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.')
      : error;
  }
}

export async function guestLogin(displayName: string): Promise<AuthSession> {
  if (!apiUrl) throw new Error('Đăng nhập chưa được cấu hình.');
  try {
    const token = await getCsrfToken();
    const response = await fetch(`${apiUrl}/auth/guest`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify({ displayName: displayName.trim() }),
    });
    const session = await parseSessionResponse(response);
    if (!session) throw new Error('Không thể tạo phiên chơi nhanh.');
    saveStoredPlayerName(session.subject, displayName);
    initialization = Promise.resolve(session);
    publishSession(session);
    return session;
  } catch (error) {
    logFrontendError({ event: 'guest_login_failed', area: 'auth' });
    throw error instanceof TypeError
      ? new Error('Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.')
      : error;
  }
}

export async function login(credentials: AuthCredentials): Promise<AuthSession> {
  try {
    return await submitCredentials("login", credentials);
  } catch (error) {
    logFrontendError({ event: "login_failed", area: "auth" });
    throw error instanceof TypeError ? new Error("Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.") : error;
  }
}

export async function register(credentials: AuthCredentials): Promise<AuthSession> {
  try {
    return await submitCredentials("register", credentials);
  } catch (error) {
    logFrontendError({ event: "registration_failed", area: "auth" });
    throw error instanceof TypeError ? new Error("Chưa thể kết nối dịch vụ tài khoản. Vui lòng thử lại sau.") : error;
  }
}

export async function logout(): Promise<void> {
  if (!apiUrl) return;
  const token = await getCsrfToken();
  const response = await fetch(`${apiUrl}/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: { "X-XSRF-TOKEN": token },
  });
  if (!response.ok) throw new Error("Không thể đăng xuất lúc này.");
  discardPrivateDrafts();
  csrfToken = null;
  initialization = null;
  publishSession(null);
}

export async function getCsrfToken(): Promise<string> {
  if (!csrfToken) await loadSession().then(publishSession);
  if (!csrfToken) throw new Error("Không thể tạo mã bảo vệ yêu cầu.");
  return csrfToken;
}

export function expireSession(discardDrafts = false): void {
  if (discardDrafts) discardPrivateDrafts();
  csrfToken = null;
  initialization = null;
  publishSession(null);
}
