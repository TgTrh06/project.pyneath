export type AccountRole = 'admin' | 'accountant' | 'vendor';
export type AccountStatus = 'active' | 'disabled';

export interface AccountIdentity {
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
  organizationId: string;
  organizationName: string;
  vendorId: string | null;
}

export interface OrganizationEntity {
  id: string;
  name: string;
  taxCode: string;
  status: AccountStatus;
  createdAt: Date;
}

export interface AccountRecord extends AccountIdentity {
  passwordHash: string;
  status: AccountStatus;
  createdAt: Date;
}

export interface AdminUserRecord extends AccountIdentity {
  status: AccountStatus;
  createdAt: Date;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string | null;
  csrfToken: string;
  expiresAt: Date;
}

export interface SessionIdentity {
  session: SessionRecord;
  account: AccountIdentity | null;
}

export interface PasswordResetCodeRecord {
  id: string;
  organizationId: string;
  userId: string;
  codeHash: string;
  resetTokenHash: string | null;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
  resetTokenExpiresAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface PasswordResetRequestedEvent {
  organizationId: string;
  userId: string;
  email: string;
  fullName: string;
  role: AccountRole;
  expiresInMinutes: number;
}

export type VerifyPasswordResetCodeResult =
  | { valid: true; resetToken: string; expiresInMinutes: number }
  | { valid: false; reason: 'invalid_code' | 'too_many_attempts'; remainingAttempts?: number };

export const PASSWORD_RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
export const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;
export const PASSWORD_RESET_MAX_ATTEMPTS = 5;

export const validSessionToken = (token: string | undefined): token is string =>
  Boolean(token && /^[a-f0-9]{64}$/.test(token));

export const sessionLifetime = (authenticated: boolean) => (authenticated ? 7 * 86400000 : 3600000);
