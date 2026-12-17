import { useSyncExternalStore } from 'react';
import type {
  AgentChangeSet,
  AgentTraceEvent,
  ChatMessage,
  ChatThread,
  Project,
  RagDocument,
  RequestAgentPlan,
} from '@pyneath/contracts';
import { listAgentChangeSets, streamAgentPlan } from '../../shared/api/clients/agent';
import { listProjects } from '../../shared/api/clients/projects';
import {
  deleteChatThread,
  listChatMessages,
  listChatThreads,
  listRagDocuments,
  recordPlanTurn,
  streamChatMessage,
  type ChatReplyPayload,
} from '../../shared/api/clients/rag';

export interface InlinePlanEntry {
  id: string;
  afterMessageCount: number;
  userPrompt: string;
  changeset: AgentChangeSet;
}

export interface MartenSessionState {
  activeThreadId: string | undefined;
  threads: ChatThread[];
  messages: ChatMessage[];
  projects: Project[];
  documents: RagDocument[];
  selectedProjectId: string;
  changesetsById: Record<string, AgentChangeSet>;
  inlinePlansByThread: Record<string, InlinePlanEntry[]>;
  streamingKind: 'chat' | 'plan' | null;
  streamingThreadKey: string | null;
  optimisticUserText: string;
  streamingText: string;
  liveTrace: AgentTraceEvent[];
  error: string;
  initializedThread: boolean;
}

const DRAFT_THREAD_KEY = '__draft__';

export function threadKeyFor(threadId: string | undefined): string {
  return threadId || DRAFT_THREAD_KEY;
}

const initialState = (): MartenSessionState => ({
  activeThreadId: undefined,
  threads: [],
  messages: [],
  projects: [],
  documents: [],
  selectedProjectId: '',
  changesetsById: {},
  inlinePlansByThread: {},
  streamingKind: null,
  streamingThreadKey: null,
  optimisticUserText: '',
  streamingText: '',
  liveTrace: [],
  error: '',
  initializedThread: false,
});

let state: MartenSessionState = initialState();
let activeAbort: AbortController | null = null;
const listeners = new Set<() => void>();

function emit(updater: (prev: MartenSessionState) => MartenSessionState) {
  state = updater(state);
  listeners.forEach(fn => fn());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MartenSessionState {
  return state;
}

export function useMartenSession(): MartenSessionState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setMartenError(error: string) {
  emit(prev => ({ ...prev, error }));
}

export function setMartenProjectId(projectId: string) {
  emit(prev => ({ ...prev, selectedProjectId: projectId }));
}

export function prependMartenDocument(doc: RagDocument) {
  emit(prev => ({
    ...prev,
    documents: [doc, ...prev.documents.filter(d => d.id !== doc.id)],
  }));
}

export function setMartenDocuments(documents: RagDocument[]) {
  emit(prev => ({ ...prev, documents }));
}

export function upsertMartenChangeset(changeset: AgentChangeSet) {
  emit(prev => {
    const nextInline: Record<string, InlinePlanEntry[]> = {};
    for (const [key, list] of Object.entries(prev.inlinePlansByThread)) {
      nextInline[key] = list.map(item => (item.id === changeset.id ? { ...item, changeset } : item));
    }
    return {
      ...prev,
      changesetsById: {
        ...prev.changesetsById,
        [changeset.id]: changeset,
      },
      inlinePlansByThread: nextInline,
    };
  });
}

export function startNewMartenThread() {
  emit(prev => ({
    ...prev,
    initializedThread: true,
    activeThreadId: undefined,
    messages: [],
    error: '',
  }));
}

export async function selectMartenThread(threadId: string) {
  emit(prev => ({
    ...prev,
    initializedThread: true,
    activeThreadId: threadId,
    error: '',
  }));
  try {
    const res = await listChatMessages(threadId);
    const msgs = Array.isArray(res.messages) ? res.messages : [];
    emit(prev => (prev.activeThreadId === threadId ? { ...prev, messages: msgs } : prev));
  } catch (err) {
    emit(prev => ({
      ...prev,
      error: err instanceof Error ? err.message : 'Không tải được lịch sử trò chuyện.',
    }));
  }
}

export async function deleteMartenThread(threadId: string): Promise<void> {
  emit(prev => ({ ...prev, error: '' }));
  await deleteChatThread(threadId).catch(() => {});
  const remaining = state.threads.filter(t => t.id !== threadId);
  const wasActive = state.activeThreadId === threadId;
  emit(prev => {
    const nextInline = { ...prev.inlinePlansByThread };
    delete nextInline[threadId];
    return {
      ...prev,
      threads: remaining,
      inlinePlansByThread: nextInline,
      ...(wasActive ? { activeThreadId: remaining[0]?.id, messages: remaining[0] ? prev.messages : [] } : {}),
    };
  });
  if (wasActive && remaining[0]) {
    await selectMartenThread(remaining[0].id);
  }
}

export async function syncMartenWorkspace(options?: {
  projectId?: string;
  listPlansFn?: typeof listAgentChangeSets;
}) {
  const projFilter = options?.projectId !== undefined ? options.projectId : state.selectedProjectId || undefined;
  const plansFn = options?.listPlansFn ?? listAgentChangeSets;
  try {
    const [projRes, threadRes, docRes, planRes] = await Promise.all([
      listProjects().catch(() => ({ projects: [] as Project[] })),
      listChatThreads().catch(() => ({ threads: [] as ChatThread[] })),
      listRagDocuments(projFilter).catch(() => ({ documents: [] as RagDocument[] })),
      plansFn().catch(() => ({ changesets: [] as AgentChangeSet[] })),
    ]);

    const projects = Array.isArray(projRes.projects) ? projRes.projects.filter(p => p.status !== 'archived') : [];
    const threads = Array.isArray(threadRes.threads) ? threadRes.threads : [];
    const documents = Array.isArray(docRes.documents) ? docRes.documents : [];
    const changesets = Array.isArray(planRes.changesets) ? planRes.changesets : [];

    emit(prev => {
      const mergedChangesets = { ...prev.changesetsById };
      for (const cs of changesets) {
        mergedChangesets[cs.id] = cs;
      }
      return {
        ...prev,
        projects,
        threads,
        documents,
        changesetsById: mergedChangesets,
      };
    });

    if (!state.initializedThread && !state.streamingKind) {
      if (threads.length > 0) {
        await selectMartenThread(threads[0].id);
      } else {
        emit(prev => ({ ...prev, initializedThread: true }));
      }
    } else if (state.activeThreadId && !state.streamingKind) {
      const res = await listChatMessages(state.activeThreadId).catch(() => null);
      if (res && Array.isArray(res.messages)) {
        const targetId = state.activeThreadId;
        emit(prev => (prev.activeThreadId === targetId && !prev.streamingKind ? { ...prev, messages: res.messages } : prev));
      }
    }
  } catch (err) {
    emit(prev => ({
      ...prev,
      error: err instanceof Error ? err.message : 'Chưa tải được dữ liệu trợ lý.',
    }));
  }
}

export function stopMartenStream() {
  activeAbort?.abort();
  activeAbort = null;
  emit(prev => ({
    ...prev,
    streamingKind: null,
    streamingThreadKey: null,
    optimisticUserText: '',
    streamingText: '',
    liveTrace: [],
  }));
}

export function applyChatReplyToStore(payload: ChatReplyPayload, originThreadKey: string) {
  emit(prev => {
    const isSameView = threadKeyFor(prev.activeThreadId) === originThreadKey;
    const nextThreads = [payload.thread, ...prev.threads.filter(t => t.id !== payload.thread.id)];
    const movedPlans = prev.inlinePlansByThread[originThreadKey];
    const nextInline = { ...prev.inlinePlansByThread };
    if (originThreadKey === DRAFT_THREAD_KEY && movedPlans?.length) {
      nextInline[payload.thread.id] = [...(nextInline[payload.thread.id] ?? []), ...movedPlans];
      delete nextInline[DRAFT_THREAD_KEY];
    }
    return {
      ...prev,
      initializedThread: true,
      threads: nextThreads,
      inlinePlansByThread: nextInline,
      ...(isSameView || originThreadKey === DRAFT_THREAD_KEY
        ? {
            activeThreadId: payload.thread.id,
            messages: [...(isSameView ? prev.messages : []), payload.userMessage, payload.assistantMessage],
          }
        : {}),
    };
  });
}

export async function runMartenChat(params: {
  promptText: string;
  overrideProjectId?: string | null;
  forceNewThread?: boolean;
  streamChatFn?: typeof streamChatMessage;
}): Promise<ChatReplyPayload | null> {
  const cleanPrompt = params.promptText.trim();
  if (!cleanPrompt) return null;

  if (params.forceNewThread) {
    startNewMartenThread();
  }

  activeAbort?.abort();
  const controller = new AbortController();
  activeAbort = controller;

  const targetThreadId = params.forceNewThread ? undefined : state.activeThreadId;
  const originKey = threadKeyFor(targetThreadId);
  const projectId = (params.overrideProjectId !== undefined ? params.overrideProjectId : state.selectedProjectId) || null;
  const streamFn = params.streamChatFn ?? streamChatMessage;

  emit(prev => ({
    ...prev,
    streamingKind: 'chat',
    streamingThreadKey: originKey,
    optimisticUserText: cleanPrompt,
    streamingText: '',
    liveTrace: [],
    error: '',
  }));

  try {
    const result = await streamFn(
      {
        threadId: targetThreadId,
        projectId,
        message: cleanPrompt,
      },
      {
        signal: controller.signal,
        onDelta: delta => {
          emit(prev => ({ ...prev, streamingText: prev.streamingText + delta }));
        },
      },
    );
    applyChatReplyToStore(result, originKey);
    emit(prev => ({
      ...prev,
      streamingKind: null,
      streamingThreadKey: null,
      optimisticUserText: '',
      streamingText: '',
    }));
    return result;
  } catch (err) {
    if (!controller.signal.aborted) {
      emit(prev => ({
        ...prev,
        streamingKind: null,
        streamingThreadKey: null,
        optimisticUserText: '',
        streamingText: '',
        error: err instanceof Error ? err.message : 'Marten chưa thể trả lời lúc này.',
      }));
    }
    return null;
  } finally {
    if (activeAbort === controller) {
      activeAbort = null;
    }
  }
}

export const PLAN_MARKER_PREFIX = '<!-- pyneath:plan:';

export function buildPlanMarkerContent(changeset: AgentChangeSet): string {
  const summary = changeset.plan.summaryMarkdown?.trim() || 'Đã chuẩn bị xong đề xuất lịch mới.';
  return `${PLAN_MARKER_PREFIX}${changeset.id} -->\n${summary}`;
}

export function extractPlanIdFromMessage(content: string): { planId: string | null; cleanMarkdown: string } {
  const match = /^<!--\s*pyneath:plan:([0-9a-f-]+)\s*-->\s*/i.exec(content);
  if (!match) return { planId: null, cleanMarkdown: content };
  return {
    planId: match[1],
    cleanMarkdown: content.slice(match[0].length).trim(),
  };
}

export async function runMartenPlan(params: {
  promptText: string;
  horizonStart: string;
  horizonEnd: string;
  overrideProjectId?: string | null;
  forceNewThread?: boolean;
  streamPlanFn?: typeof streamAgentPlan;
  streamChatFn?: typeof streamChatMessage;
  onNotice?: (text: string) => void;
}): Promise<void> {
  const cleanPrompt = params.promptText.trim();
  if (!cleanPrompt || state.streamingKind) return;

  if (params.forceNewThread) {
    startNewMartenThread();
  }

  activeAbort?.abort();
  const controller = new AbortController();
  activeAbort = controller;

  const targetThreadId = params.forceNewThread ? undefined : state.activeThreadId;
  const originKey = threadKeyFor(targetThreadId);
  const projectId = (params.overrideProjectId !== undefined ? params.overrideProjectId : state.selectedProjectId) || null;
  const planFn = params.streamPlanFn ?? streamAgentPlan;

  emit(prev => ({
    ...prev,
    streamingKind: 'plan',
    streamingThreadKey: originKey,
    optimisticUserText: cleanPrompt,
    streamingText: '',
    liveTrace: [],
    error: '',
  }));

  const payload: RequestAgentPlan = {
    projectId,
    userPrompt: cleanPrompt,
    horizonStart: params.horizonStart,
    horizonEnd: params.horizonEnd,
  };

  try {
    const created = await planFn(payload, {
      signal: controller.signal,
      onTrace: ev => {
        emit(prev => ({ ...prev, liveTrace: [...prev.liveTrace, ev] }));
      },
    });

    upsertMartenChangeset(created);

    const saved = await recordPlanTurn({
      threadId: targetThreadId,
      userPrompt: cleanPrompt,
      assistantContent: buildPlanMarkerContent(created),
    });

    if (saved) {
      applyChatReplyToStore(saved, originKey);
    } else {
      emit(prev => {
        const list = prev.inlinePlansByThread[originKey] ?? [];
        const entry: InlinePlanEntry = {
          id: created.id,
          afterMessageCount: prev.messages.length,
          userPrompt: cleanPrompt,
          changeset: created,
        };
        return {
          ...prev,
          inlinePlansByThread: {
            ...prev.inlinePlansByThread,
            [originKey]: [...list.filter(p => p.id !== created.id), entry],
          },
        };
      });
    }

    emit(prev => ({
      ...prev,
      streamingKind: null,
      streamingThreadKey: null,
      optimisticUserText: '',
      liveTrace: [],
    }));
    params.onNotice?.('Marten đã chuẩn bị xong đề xuất lịch mới ngay trong cuộc trò chuyện.');
  } catch {
    if (!controller.signal.aborted) {
      emit(prev => ({
        ...prev,
        streamingKind: null,
        streamingThreadKey: null,
        optimisticUserText: '',
        liveTrace: [],
      }));
      params.onNotice?.('Bộ xếp lịch tự động đang khởi động, Marten chuyển sang gợi ý trực tiếp qua trò chuyện.');
      await runMartenChat({
        promptText: cleanPrompt,
        overrideProjectId: params.overrideProjectId,
        forceNewThread: false,
        streamChatFn: params.streamChatFn,
      });
    }
  } finally {
    if (activeAbort === controller) {
      activeAbort = null;
    }
  }
}

export function resetMartenSessionStore() {
  activeAbort?.abort();
  activeAbort = null;
  state = initialState();
  listeners.forEach(fn => fn());
}
