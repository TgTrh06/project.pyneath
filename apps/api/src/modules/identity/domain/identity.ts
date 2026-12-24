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

export const validSessionToken = (token: string | undefined): token is string =>
  Boolean(token && /^[a-f0-9]{64}$/.test(token));

export const sessionLifetime = (authenticated: boolean) => (authenticated ? 7 * 86400000 : 3600000);
