import type {
  CreateProject,
  CreateScheduleBlock,
  CreateTaskNode,
  HabitSlot,
  PomodoroTelemetry,
  Project,
  RecordPomodoroTelemetry,
  ScheduleBlock,
  TaskNode,
  UpdateProject,
  UpdateTaskNode,
  UpsertHabitSlot,
} from '@pyneath/contracts';
import { mutation, request } from '../transport';

export const listProjects = () => request<{ projects: Project[] }>('/me/projects');

export const createProject = (input: CreateProject) =>
  mutation<{ project: Project }>('/me/projects', 'POST', input);

export const updateProject = (id: string, input: UpdateProject) =>
  mutation<{ project: Project }>(`/me/projects/${id}`, 'PATCH', input);

export const deleteProject = (id: string) =>
  mutation<void>(`/me/projects/${id}`, 'DELETE');

export const listTasks = (projectId?: string) => {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return request<{ tasks: TaskNode[] }>(`/me/tasks${qs}`);
};

export const createTask = (input: CreateTaskNode) =>
  mutation<{ task: TaskNode }>('/me/tasks', 'POST', input);

export const updateTask = (id: string, input: UpdateTaskNode) =>
  mutation<{ task: TaskNode }>(`/me/tasks/${id}`, 'PATCH', input);

export const deleteTask = (id: string) =>
  mutation<void>(`/me/tasks/${id}`, 'DELETE');

export const listScheduleBlocks = (from?: string, to?: string) => {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return request<{ blocks: ScheduleBlock[] }>(`/me/schedule-blocks${qs}`);
};

export const createScheduleBlock = (input: CreateScheduleBlock) =>
  mutation<{ block: ScheduleBlock }>('/me/schedule-blocks', 'POST', input);

export const deleteScheduleBlock = (id: string) =>
  mutation<void>(`/me/schedule-blocks/${id}`, 'DELETE');

export const listHabitSlots = () =>
  request<{ slots: HabitSlot[] }>('/me/habit-slots');

export const upsertHabitSlot = (input: UpsertHabitSlot) =>
  mutation<{ slot: HabitSlot }>('/me/habit-slots', 'PUT', input);

export const listTelemetry = (limit = 100) =>
  request<{ telemetry: PomodoroTelemetry[] }>(`/me/pomodoro-telemetry?limit=${limit}`);

export const recordTelemetry = (input: RecordPomodoroTelemetry) =>
  mutation<{ telemetry: PomodoroTelemetry }>('/me/pomodoro-telemetry', 'POST', input);
