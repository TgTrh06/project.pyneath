import {
  agentStreamEventSchema,
  type AgentChangeSet,
  type AgentHealth,
  type AgentTraceEvent,
  type RequestAgentPlan,
} from '@pyneath/contracts';
import { expireSession, getCsrfToken } from '../../auth/auth';
import { apiUrl } from '../config';
import { ApiRequestError, mutation, request } from '../transport';

export const getAgentHealth = () => request<AgentHealth>('/me/agent/health');

export const listAgentChangeSets = () =>
  request<{ changesets: AgentChangeSet[] }>('/me/agent/changesets');

export const proposeAgentPlan = (input: RequestAgentPlan) =>
  mutation<{ changeset: AgentChangeSet }>('/me/agent/plan', 'POST', input);

export const approveAgentChangeSet = (id: string) =>
  mutation<{ changeset: AgentChangeSet }>(`/me/agent/changesets/${id}/approve`, 'POST');

export const undoAgentChangeSet = (id: string) =>
  mutation<{ changeset: AgentChangeSet }>(`/me/agent/changesets/${id}/undo`, 'POST');

export async function streamAgentPlan(
  input: RequestAgentPlan,
  options: {
    onTrace?: (event: AgentTraceEvent) => void;
    signal?: AbortSignal;
  } = {},
): Promise<AgentChangeSet> {
  const csrf = await getCsrfToken();
  const response = await fetch(`${apiUrl}/me/agent/plan/stream`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      Accept: 'text/event-stream',
      ...(csrf ? { 'X-XSRF-TOKEN': csrf } : {}),
    },
    body: JSON.stringify(input),
    signal: options.signal,
  });

  if (response.status === 401) {
    expireSession();
    throw new ApiRequestError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 401);
  }
  if (!response.ok) {
    throw new ApiRequestError('Không thể khởi chạy Multi-Agent lúc này.', response.status);
  }
  if (!response.body) {
    throw new ApiRequestError('Luồng phản hồi Agent trống.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalChangeSet: AgentChangeSet | null = null;

  const handleFrame = (rawFrame: string) => {
    const normalized = rawFrame.replace(/\r\n/g, '\n').trim();
    if (!normalized) return;

    const dataLines: string[] = [];
    for (const line of normalized.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;

    const parsed = agentStreamEventSchema.parse(JSON.parse(dataLines.join('\n')));
    if (parsed.type === 'trace') {
      options.onTrace?.(parsed.event);
    } else if (parsed.type === 'changeset') {
      finalChangeSet = parsed.changeset;
    } else if (parsed.type === 'error') {
      throw new ApiRequestError(parsed.message, 503, parsed.code);
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const frame = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + 2);
        handleFrame(frame);
        sepIndex = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode().replace(/\r\n/g, '\n');
    if (buffer.trim()) {
      handleFrame(buffer);
    }
  } finally {
    reader.releaseLock();
  }

  if (!finalChangeSet) {
    throw new ApiRequestError('Luồng thực thi kết thúc trước khi nhận được ChangeSet.');
  }
  return finalChangeSet;
}
