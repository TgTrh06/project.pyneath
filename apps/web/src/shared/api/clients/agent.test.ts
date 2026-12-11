import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentChangeSet, AgentTraceEvent } from '@pyneath/contracts';

const auth = vi.hoisted(() => ({ getCsrfToken: vi.fn(), expireSession: vi.fn() }));
vi.mock('../../auth/auth', () => auth);

const encoder = new TextEncoder();

beforeEach(() => {
  vi.clearAllMocks();
  auth.getCsrfToken.mockResolvedValue('test-csrf-token');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('streamAgentPlan SSE client', () => {
  it('parses chunked SSE trace and changeset frames while forwarding X-XSRF-TOKEN', async () => {
    const trace1: AgentTraceEvent = {
      node: 'supervisor',
      status: 'completed',
      summary: 'Phân tuyến test',
      loopIteration: 1,
      durationMs: 2,
      timestamp: '2026-12-10T08:00:00.000Z',
    };
    const trace2: AgentTraceEvent = {
      node: 'critic_verifier',
      status: 'completed',
      summary: 'Kiểm chứng hợp lệ',
      loopIteration: 1,
      durationMs: 3,
      timestamp: '2026-12-10T08:00:01.000Z',
    };
    const changeset: AgentChangeSet = {
      id: '00000000-0000-4000-8000-000000000901',
      projectId: null,
      userPrompt: 'Xếp lịch test',
      status: 'pending',
      plan: {
        summaryMarkdown: '### Kế hoạch SSE\n- Hoàn thành test.',
        tasksToUpsert: [],
        scheduleBlocksToReplace: [],
        pomodoroAdvice: { recommendedWorkMinutes: 25, recommendedBreakMinutes: 5, note: 'Tốt' },
        criticPassed: true,
        criticViolationsFixed: 0,
      },
      trace: [trace1, trace2],
      createdAt: '2026-12-10T08:00:01.000Z',
      updatedAt: '2026-12-10T08:00:01.000Z',
    };

    const ssePayload =
      `event: trace\ndata: ${JSON.stringify({ type: 'trace', event: trace1 })}\n\n` +
      `event: trace\ndata: ${JSON.stringify({ type: 'trace', event: trace2 })}\n\n` +
      `event: changeset\ndata: ${JSON.stringify({ type: 'changeset', changeset })}\n\n`;

    // Split across an arbitrary boundary mid-JSON to test incremental stream buffering
    const partA = ssePayload.slice(0, 75);
    const partB = ssePayload.slice(75);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(partA));
        controller.enqueue(encoder.encode(partB));
        controller.close();
      },
    });

    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { streamAgentPlan } = await import('./agent');
    const seen: AgentTraceEvent[] = [];
    const result = await streamAgentPlan(
      {
        projectId: null,
        userPrompt: 'Xếp lịch test',
        horizonStart: '2026-12-10T08:00:00.000Z',
        horizonEnd: '2026-12-10T12:00:00.000Z',
      },
      { onTrace: ev => seen.push(ev) },
    );

    expect(seen.map(s => s.node)).toEqual(['supervisor', 'critic_verifier']);
    expect(result.id).toBe(changeset.id);
    expect(auth.getCsrfToken).toHaveBeenCalledTimes(1);
    const streamCall = fetchMock.mock.calls.find(c => String(c[0]).endsWith('/me/agent/plan/stream'));
    expect(streamCall).toBeDefined();
    expect((streamCall?.[1]?.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('test-csrf-token');
  });
});
