import type {
  AdminUserSummary,
  CreateUserInput,
  UpdateUserStatusInput,
} from '@pyneath/contracts';
import { mutation, request } from '../transport';

export const listAdminUsers = () =>
  request<{ users: AdminUserSummary[] }>('/admin/users');

export const createAdminUser = (input: CreateUserInput) =>
  mutation<{ user: AdminUserSummary }>('/admin/users', 'POST', input);

export const updateAdminUserStatus = (userId: string, input: UpdateUserStatusInput) =>
  mutation<{ user: AdminUserSummary }>(`/admin/users/${encodeURIComponent(userId)}`, 'PATCH', input);
