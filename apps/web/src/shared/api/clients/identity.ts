import type {
  AdminUserSummary,
  ChangePasswordInput,
  CreateUserInput,
  OrganizationRecord,
  ResetUserPasswordInput,
  UpdateOrganizationInput,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
} from '@verune/contracts';
import { mutation, request } from '../transport';

export const getOrganization = () =>
  request<{ organization: OrganizationRecord }>('/organization');

export const updateOrganization = (input: UpdateOrganizationInput) =>
  mutation<{ organization: OrganizationRecord }>('/organization', 'PATCH', input);

export const changeMyPassword = (input: ChangePasswordInput) =>
  mutation<{ ok: boolean }>('/auth/change-password', 'POST', input);

export const listAdminUsers = () =>
  request<{ users: AdminUserSummary[] }>('/admin/users');

export const createAdminUser = (input: CreateUserInput) =>
  mutation<{ user: AdminUserSummary }>('/admin/users', 'POST', input);

export const updateAdminUserStatus = (userId: string, input: UpdateUserStatusInput) =>
  mutation<{ user: AdminUserSummary }>(`/admin/users/${encodeURIComponent(userId)}`, 'PATCH', input);

export const updateAdminUserRole = (userId: string, input: UpdateUserRoleInput) =>
  mutation<{ user: AdminUserSummary }>(`/admin/users/${encodeURIComponent(userId)}/role`, 'PATCH', input);

export const resetAdminUserPassword = (userId: string, input: ResetUserPasswordInput) =>
  mutation<{ ok: boolean }>(`/admin/users/${encodeURIComponent(userId)}/reset-password`, 'POST', input);
