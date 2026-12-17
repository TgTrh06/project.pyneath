import {
  chatStreamEventSchema,
  type ChatMessage,
  type ChatThread,
  type CreateRagNote,
  type RagCitation,
  type RagDocument,
  type RecordPlanTurn,
  type SendChatMessage,
} from '@pyneath/contracts';
import { expireSession, getCsrfToken } from '../../auth/auth';
import { apiUrl } from '../config';
import { ApiRequestError, mutation, request } from '../transport';

export interface ChatReplyPayload {
  thread: ChatThread;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  citations: RagCitation[];
}

export const listRagDocuments = (projectId?: string) => {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return request<{ documents: RagDocument[] }>(`/me/rag/documents${qs}`);
};

export const createRagNote = (input: CreateRagNote) =>
  mutation<{ document: RagDocument }>('/me/rag/notes', 'POST', input);

export const deleteRagDocument = (id: string) =>
  mutation<void>(`/me/rag/documents/${id}`, 'DELETE');

export const syncRagInternal = () =>
  mutation<{ syncedDocuments: number }>('/me/rag/sync', 'POST');

export const listChatThreads = () =>
  request<{ threads: ChatThread[] }>('/me/rag/threads');

export const deleteChatThread = (threadId: string) =>
  mutation<void>(`/me/rag/threads/${encodeURIComponent(threadId)}`, 'DELETE');

export const listChatMessages = (threadId: string) =>
  request<{ messages: ChatMessage[] }>(`/me/rag/threads/${threadId}/messages`);

export const sendChatMessage = (input: SendChatMessage) =>
  mutation<ChatReplyPayload>('/me/rag/chat', 'POST', input);

export async function recordPlanTurn(input: RecordPlanTurn): Promise<ChatReplyPayload | null> {
  try {
    const res = await mutation<Partial<ChatReplyPayload>>('/me/rag/threads/record-plan', 'POST', {
      userPrompt: input.userPrompt,
      assistantContent: input.assistantContent,
      ...(input.threadId ? { threadId: input.threadId } : {}),
    });
    if (!res || !res.thread?.id || !res.userMessage?.id || !res.assistantMessage?.id) {
      return null;
    }
    return res as ChatReplyPayload;
  } catch {
    // Gracefully skip if mock/older endpoint has not rolled out record-plan yet
    return null;
  }
}

export async function streamChatMessage(
  input: SendChatMessage,
  options: {
    signal?: AbortSignal;
    onDelta?: (text: string) => void;
  } = {},
): Promise<ChatReplyPayload> {
  const csrf = await getCsrfToken();
  const bodyPayload: SendChatMessage = {
    message: input.message,
    ...(input.threadId ? { threadId: input.threadId } : {}),
    ...(input.projectId ? { projectId: input.projectId } : {}),
  };
  const response = await fetch(`${apiUrl}/me/rag/chat/stream`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      Accept: 'text/event-stream',
      ...(csrf ? { 'X-XSRF-TOKEN': csrf } : {}),
    },
    body: JSON.stringify(bodyPayload),
    signal: options.signal,
  });

  // Backwards-compatible fallback if live API has not rolled out /me/rag/chat/stream yet
  if (response.status === 404 || response.status === 405) {
    const legacyPayload: SendChatMessage = {
      message: input.message,
      ...(input.threadId ? { threadId: input.threadId } : {}),
    };
    const res = await sendChatMessage(legacyPayload);
    options.onDelta?.(res.assistantMessage.content);
    return res;
  }

  if (response.status === 401) {
    expireSession();
    throw new ApiRequestError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 401);
  }
  if (!response.ok) {
    throw new ApiRequestError('Marten chưa thể trả lời lúc này.', response.status);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const payload = (await response.json()) as ChatReplyPayload;
    options.onDelta?.(payload.assistantMessage.content);
    return payload;
  }

  if (!response.body) {
    throw new ApiRequestError('Luồng trò chuyện trống.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completedPayload: ChatReplyPayload | null = null;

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

    const parsed = chatStreamEventSchema.parse(JSON.parse(dataLines.join('\n')));
    if (parsed.type === 'delta') {
      options.onDelta?.(parsed.text);
    } else if (parsed.type === 'done') {
      completedPayload = {
        thread: parsed.thread,
        userMessage: parsed.userMessage,
        assistantMessage: parsed.assistantMessage,
        citations: parsed.citations,
      };
    } else if (parsed.type === 'error') {
      throw new ApiRequestError(parsed.message, 502, parsed.code);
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

  if (!completedPayload) {
    throw new ApiRequestError('Luồng trò chuyện kết thúc trước khi hoàn tất phản hồi.');
  }
  return completedPayload;
}

export async function uploadRagFile(file: File, projectId?: string | null): Promise<{ document: RagDocument }> {
  const csrf = await getCsrfToken();
  const form = new FormData();
  form.append('file', file);
  if (projectId) {
    form.append('projectId', projectId);
  }
  const response = await fetch(`${apiUrl}/me/rag/files`, {
    method: 'POST',
    credentials: 'include',
    headers: csrf ? { 'X-XSRF-TOKEN': csrf } : undefined,
    body: form,
  });
  const payload = (await response.json()) as { document?: RagDocument; message?: string; code?: string };
  if (!response.ok || !payload.document) {
    throw new ApiRequestError(payload.message ?? 'Không thể tải tệp lên.', response.status, payload.code);
  }
  return { document: payload.document };
}
