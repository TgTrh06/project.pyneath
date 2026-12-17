import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunkText, reciprocalRankFusion } from '../src/modules/rag/domain/chunker';
import { extractActionTagOutput, EnvChatLlmProvider } from '../src/modules/rag/infrastructure/chat-llm.provider';
import { extractDocumentText, UnsupportedRagFileError } from '../src/modules/rag/infrastructure/document-parser';
import { RagNotFoundError, RagService } from '../src/modules/rag/application/rag.service';

test('chunkText splits long text with overlap and preserves short text', () => {
  assert.deepEqual(chunkText('   '), []);
  assert.deepEqual(chunkText('Short note'), ['Short note']);

  const long = Array.from({ length: 40 }, (_, i) => `Sentence ${i} about focus planning and study steps.`).join(' ');
  const chunks = chunkText(long, 300, 50);
  assert.ok(chunks.length > 3);
  assert.ok(chunks.every(c => c.length <= 300));
});

test('reciprocalRankFusion prioritizes chunks appearing in both vector and FTS results', () => {
  const a = { chunkId: 'a', documentId: 'd1', title: 'Doc A', sourceType: 'note', content: 'alpha' };
  const b = { chunkId: 'b', documentId: 'd2', title: 'Doc B', sourceType: 'file', content: 'beta' };
  const c = { chunkId: 'c', documentId: 'd3', title: 'Doc C', sourceType: 'planner', content: 'gamma' };

  const fused = reciprocalRankFusion([a, b], [b, c]);
  assert.equal(fused[0].chunkId, 'b');
  assert.equal(fused.length, 3);
});

test('extractDocumentText validates formats and extracts md/txt safely', async () => {
  await assert.rejects(() => extractDocumentText('empty.txt', Buffer.alloc(0)), UnsupportedRagFileError);
  await assert.rejects(() => extractDocumentText('evil.exe', Buffer.from('123')), UnsupportedRagFileError);

  const md = await extractDocumentText('notes.md', Buffer.from('# Plan\n- Step 1', 'utf8'));
  assert.equal(md.mimeType, 'text/markdown');
  assert.match(md.text, /# Plan/);
});

test('RagService indexes notes, syncs internal context, and produces formatted chat replies', async () => {
  const docs: Array<{ id: string; title: string }> = [];
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  const service = new RagService(
    {
      listDocuments: async () => [],
      upsertDocument: async input => {
        const doc = {
          id: '00000000-0000-4000-8000-000000000101',
          sourceType: input.sourceType,
          title: input.title,
          mimeType: input.mimeType,
          chunkCount: input.chunks.length,
          createdAt: '2026-11-27T00:00:00.000Z',
          updatedAt: '2026-11-27T00:00:00.000Z',
        };
        docs.push({ id: doc.id, title: doc.title });
        return doc;
      },
      removeDocument: async () => true,
      searchVector: async () => [],
      searchFts: async () => [
        { chunkId: 'c1', documentId: '00000000-0000-4000-8000-000000000101', title: 'Lịch trình Planner', sourceType: 'planner', content: 'Ôn thi hệ điều hành chương 3' },
      ],
      readInternalSources: async () => [
        { sourceType: 'planner', sourceId: 'planner-summary', title: 'Lịch trình Planner', content: 'Ôn thi hệ điều hành chương 3' },
      ],
      listThreads: async () => [],
      createThread: async (_acc, title) => ({
        id: '00000000-0000-4000-8000-000000000201',
        title,
        createdAt: '2026-11-27T00:00:00.000Z',
        updatedAt: '2026-11-27T00:00:00.000Z',
      }),
      findThread: async () => null,
      listMessages: async () => [],
      appendMessage: async input => {
        messages.push({ role: input.role, content: input.content });
        return {
          id: '00000000-0000-4000-8000-000000000301',
          threadId: input.threadId,
          role: input.role,
          content: input.content,
          citations: input.citations,
          suggestedActions: input.suggestedActions,
          createdAt: '2026-11-27T00:00:00.000Z',
        };
      },
    },
    { embed: async texts => texts.map(() => null) },
    {
      synthesize: async input => ({
        content: `### Phân tích\nĐã tham chiếu ${input.citations.length} nguồn.`,
        suggestedActions: [{ kind: 'start_focus', title: 'Ôn chương 3', durationMinutes: 25 }],
      }),
    },
    { extract: async (filename, buffer) => ({ text: buffer.toString('utf8'), mimeType: filename.endsWith('.md') ? 'text/markdown' : 'text/plain' }) },
  );

  const synced = await service.syncInternalContext('owner');
  assert.equal(synced.syncedDocuments, 1);

  const reply = await service.chat('owner', { message: 'Mình bị kẹt ở chương 3 hệ điều hành' });
  assert.equal(reply.citations.length, 1);
  assert.match(reply.assistantMessage.content, /### Phân tích/);
  assert.equal(reply.assistantMessage.suggestedActions[0]?.kind, 'start_focus');
  assert.equal(messages.length, 2);
});

test('RagService.streamChat scrubs PII, forwards live workspaceDigest, streams deltas, and removeThread enforces existence', async () => {
  let receivedDigest = '';
  let receivedUserMsg = '';
  const removedIds: string[] = [];

  const service = new RagService(
    {
      listDocuments: async () => [],
      upsertDocument: async () => {
        throw new Error('unused');
      },
      removeDocument: async () => true,
      searchVector: async () => [],
      searchFts: async () => [],
      readInternalSources: async () => [],
      listThreads: async () => [],
      createThread: async (_acc, title) => ({
        id: '00000000-0000-4000-8000-000000000202',
        title,
        createdAt: '2026-12-17T00:00:00.000Z',
        updatedAt: '2026-12-17T00:00:00.000Z',
      }),
      findThread: async () => null,
      removeThread: async (_acc, id) => {
        if (id === '00000000-0000-4000-8000-000000000202') {
          removedIds.push(id);
          return true;
        }
        return false;
      },
      readLiveWorkspaceDigest: async () =>
        'Đầu việc đang mở:\n- [high] Gọi 0912345678 trước 10:00\nLịch hôm nay:\n- 09:00–10:00: Tập trung sâu',
      listMessages: async () => [],
      appendMessage: async input => ({
        id: '00000000-0000-4000-8000-000000000302',
        threadId: input.threadId,
        role: input.role,
        content: input.content,
        citations: input.citations,
        suggestedActions: input.suggestedActions,
        createdAt: '2026-12-17T00:00:00.000Z',
      }),
    },
    { embed: async texts => texts.map(() => null) },
    {
      synthesize: async () => {
        throw new Error('unused');
      },
      synthesizeStream: async (input, onDelta) => {
        receivedUserMsg = input.userMessage;
        receivedDigest = input.workspaceDigest ?? '';
        await onDelta('Chào bạn! ');
        await onDelta('Mình đã xem lịch hôm nay giúp bạn.');
        return {
          content: 'Chào bạn! Mình đã xem lịch hôm nay giúp bạn.',
          suggestedActions: [{ kind: 'create_habit', title: 'Đọc sách buổi tối', reminderTime: '21:30' }],
        };
      },
    },
    { extract: async (_f, b) => ({ text: b.toString('utf8'), mimeType: 'text/plain' }) },
  );

  const deltas: string[] = [];
  const res = await service.streamChat(
    'owner',
    { message: 'Hôm nay mình có việc gì? Nhắn về a@b.com nhé' },
    chunk => {
      deltas.push(chunk);
    },
  );

  assert.equal(deltas.join(''), 'Chào bạn! Mình đã xem lịch hôm nay giúp bạn.');
  assert.ok(!receivedUserMsg.includes('a@b.com'));
  assert.ok(receivedUserMsg.includes('[EMAIL_ẨN]'));
  assert.ok(!receivedDigest.includes('0912345678'));
  assert.ok(receivedDigest.includes('[SĐT_ẨN]'));
  assert.equal(res.assistantMessage.suggestedActions[0]?.kind, 'create_habit');

  await service.removeThread('owner', '00000000-0000-4000-8000-000000000202');
  assert.deepEqual(removedIds, ['00000000-0000-4000-8000-000000000202']);
  await assert.rejects(
    () => service.removeThread('owner', '00000000-0000-4000-8000-000000000999'),
    RagNotFoundError,
  );
});

test('EnvChatLlmProvider replies naturally without rigid 3-section boilerplate and parses <marten_actions>', async () => {
  const extracted = extractActionTagOutput(
    'Mình đã thêm ghi chú gợi ý cho bạn.\n\n<marten_actions>[{"kind":"create_task","title":"Viết phần mở đầu","durationMinutes":30}]</marten_actions>',
  );
  assert.equal(extracted.content, 'Mình đã thêm ghi chú gợi ý cho bạn.');
  assert.equal(extracted.suggestedActions.length, 1);
  assert.equal(extracted.suggestedActions[0]?.kind, 'create_task');

  const offlineProvider = new EnvChatLlmProvider({});
  const casualReply = await offlineProvider.synthesize({
    userMessage: 'Chào Marten!',
    history: [],
    citations: [],
  });
  assert.ok(!casualReply.content.includes('Tóm tắt vấn đề'));
  assert.equal(casualReply.suggestedActions.length, 0);

  const scheduleReply = await offlineProvider.synthesize({
    userMessage: 'Hôm nay mình có bận không?',
    history: [],
    citations: [],
    workspaceDigest: 'Lịch hôm nay:\n- 09:00–10:30: Hoàn thành báo cáo',
  });
  assert.match(scheduleReply.content, /Hoàn thành báo cáo/);
  assert.equal(scheduleReply.suggestedActions[0]?.kind, 'open_plan');
});

test('EnvChatLlmProvider fails over from HTTP 401 Beeknoee to OpenRouter and RagService includes recent uploaded files', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calledUrls.push(url);
    if (url.includes('beeknoee.com')) {
      return new Response('Unauthorized', { status: 401 });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Đã đọc xong tài liệu báo cáo bạn tải lên.' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const failoverProvider = new EnvChatLlmProvider({
      BEEKNOEE_API_KEY: 'sk-bee-expired',
      BEEKNOEE_BASE_URL: 'https://platform.beeknoee.com/v1',
      BEEKNOEE_MODEL: 'bee/gpt-6-luna',
      OPENROUTER_API_KEY: 'sk-or-backup',
      OPENROUTER_MODEL: 'deepseek/deepseek-v4-flash-0731',
    });

    const deltas: string[] = [];
    const streamed = await failoverProvider.synthesizeStream(
      { userMessage: 'Tóm tắt báo cáo giúp mình', history: [], citations: [] },
      chunk => {
        deltas.push(chunk);
      },
    );
    assert.equal(streamed.content, 'Đã đọc xong tài liệu báo cáo bạn tải lên.');
    assert.equal(deltas.join(''), 'Đã đọc xong tài liệu báo cáo bạn tải lên.');
    assert.deepEqual(calledUrls, [
      'https://platform.beeknoee.com/v1/chat/completions',
      'https://openrouter.ai/api/v1/chat/completions',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const service = new RagService(
    {
      listDocuments: async () => [],
      upsertDocument: async input => ({
        id: '00000000-0000-4000-8000-000000000109',
        sourceType: input.sourceType,
        title: input.title,
        mimeType: input.mimeType,
        chunkCount: 1,
        createdAt: '2026-12-17T00:00:00.000Z',
        updatedAt: '2026-12-17T00:00:00.000Z',
      }),
      removeDocument: async () => true,
      searchVector: async () => [],
      searchFts: async () => [],
      listRecentDocumentChunks: async () => [
        {
          chunkId: 'file-chunk-1',
          documentId: '00000000-0000-4000-8000-000000000199',
          title: 'Ke-hoach-bao-cao.docx',
          sourceType: 'file',
          content: 'Mục 1: Tổng quan tiến độ tuần này và danh sách đầu việc cần hoàn thành.',
        },
      ],
      readInternalSources: async () => [],
      listThreads: async () => [],
      createThread: async (_acc, title) => ({
        id: '00000000-0000-4000-8000-000000000299',
        title,
        createdAt: '2026-12-17T00:00:00.000Z',
        updatedAt: '2026-12-17T00:00:00.000Z',
      }),
      findThread: async () => null,
      listMessages: async () => [],
      appendMessage: async input => ({
        id: '00000000-0000-4000-8000-000000000399',
        threadId: input.threadId,
        role: input.role,
        content: input.content,
        citations: input.citations,
        suggestedActions: input.suggestedActions,
        createdAt: '2026-12-17T00:00:00.000Z',
      }),
    },
    { embed: async texts => texts.map(() => null) },
    { synthesize: async input => ({ content: input.citations.map(c => c.title).join(', '), suggestedActions: [] }) },
    { extract: async (_f, b) => ({ text: b.toString('utf8'), mimeType: 'text/plain' }) },
  );

  const citations = await service.retrieve('owner', 'Tôi cần bắt tay vào làm báo cáo như tài liệu');
  assert.equal(citations.length, 1);
  assert.equal(citations[0]?.title, 'Ke-hoach-bao-cao.docx');

  const recorded = await service.recordPlanTurn('owner', {
    userPrompt: 'Xếp lại lịch hôm nay giúp mình',
    assistantContent: '<!-- pyneath:plan:00000000-0000-4000-8000-000000000701 -->\nĐã sắp xếp gọn 2 khung giờ.',
  });
  assert.equal(recorded.thread.title, 'Xếp lại lịch hôm nay giúp mình');
  assert.equal(recorded.userMessage.role, 'user');
  assert.equal(recorded.assistantMessage.role, 'assistant');
  assert.match(recorded.assistantMessage.content, /pyneath:plan:/);
});
