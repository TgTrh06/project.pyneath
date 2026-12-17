import { createHash } from 'node:crypto';
import type { ChatMessage, ChatSuggestedAction, ChatThread, CreateRagNote, RagCitation, RagDocument, RagSourceType, RecordPlanTurn, SendChatMessage } from '@pyneath/contracts';
import { redactPiiText } from '../../../shared/privacy/pii-redactor';
import { chunkText, reciprocalRankFusion, type RankedChunkCandidate } from '../domain/chunker';
import type { ChatLlmPort, ChatReplyResult, DocumentParserPort, EmbeddingProviderPort, RagAccess } from './rag.ports';

export interface RagInternalSourceSnapshot {
  sourceType: RagSourceType;
  sourceId: string;
  title: string;
  content: string;
}

export interface RagRepositoryPort {
  listDocuments(accountId: string, projectId?: string): Promise<RagDocument[]>;
  upsertDocument(input: {
    accountId: string;
    projectId?: string | null;
    sourceType: RagSourceType;
    sourceId: string | null;
    title: string;
    mimeType: string;
    contentHash: string;
    chunks: Array<{ content: string; embedding: number[] | null; metadata: Record<string, unknown> }>;
  }): Promise<RagDocument>;
  removeDocument(accountId: string, id: string): Promise<boolean>;
  searchVector(accountId: string, embedding: number[], limit: number, projectId?: string | null): Promise<RankedChunkCandidate[]>;
  searchFts(accountId: string, query: string, limit: number, projectId?: string | null): Promise<RankedChunkCandidate[]>;
  listRecentDocumentChunks?(accountId: string, limit: number, projectId?: string | null): Promise<RankedChunkCandidate[]>;
  readInternalSources(accountId: string): Promise<RagInternalSourceSnapshot[]>;
  listThreads(accountId: string): Promise<ChatThread[]>;
  createThread(accountId: string, title: string): Promise<ChatThread>;
  findThread(accountId: string, threadId: string): Promise<ChatThread | null>;
  removeThread?(accountId: string, threadId: string): Promise<boolean>;
  readLiveWorkspaceDigest?(accountId: string, projectId?: string | null): Promise<string>;
  listMessages(accountId: string, threadId: string): Promise<ChatMessage[]>;
  appendMessage(input: {
    accountId: string;
    threadId: string;
    role: 'user' | 'assistant';
    content: string;
    citations: RagCitation[];
    suggestedActions: ChatSuggestedAction[];
  }): Promise<ChatMessage>;
}

export class RagNotFoundError extends Error {
  constructor(message = 'RAG resource not found') {
    super(message);
  }
}

export class RagService implements RagAccess {
  constructor(
    private readonly repository: RagRepositoryPort,
    private readonly embeddings: EmbeddingProviderPort,
    private readonly llm: ChatLlmPort,
    private readonly parser: DocumentParserPort,
  ) {}

  listDocuments(accountId: string, projectId?: string): Promise<RagDocument[]> {
    return this.repository.listDocuments(accountId, projectId);
  }

  async ingestNote(accountId: string, input: CreateRagNote): Promise<RagDocument> {
    return this.indexTextDocument({
      accountId,
      projectId: input.projectId ?? null,
      sourceType: 'note',
      sourceId: null,
      title: input.title,
      mimeType: 'text/markdown',
      text: input.content,
    });
  }

  async ingestFile(accountId: string, filename: string, buffer: Buffer, projectId?: string | null): Promise<RagDocument> {
    const parsed = await this.parser.extract(filename, buffer);
    return this.indexTextDocument({
      accountId,
      projectId: projectId ?? null,
      sourceType: 'file',
      sourceId: null,
      title: filename.slice(0, 200),
      mimeType: parsed.mimeType,
      text: parsed.text,
    });
  }

  async removeDocument(accountId: string, id: string): Promise<void> {
    const deleted = await this.repository.removeDocument(accountId, id);
    if (!deleted) throw new RagNotFoundError('Document not found');
  }

  async syncInternalContext(accountId: string): Promise<{ syncedDocuments: number }> {
    const sources = await this.repository.readInternalSources(accountId);
    let syncedDocuments = 0;
    for (const source of sources) {
      if (!source.content.trim()) continue;
      await this.indexTextDocument({
        accountId,
        sourceType: source.sourceType,
        sourceId: source.sourceId,
        title: source.title,
        mimeType: 'text/plain',
        text: source.content,
      });
      syncedDocuments += 1;
    }
    return { syncedDocuments };
  }

  listThreads(accountId: string): Promise<ChatThread[]> {
    return this.repository.listThreads(accountId);
  }

  async removeThread(accountId: string, threadId: string): Promise<void> {
    if (!this.repository.removeThread) {
      const thread = await this.repository.findThread(accountId, threadId);
      if (!thread) throw new RagNotFoundError('Thread not found');
      return;
    }
    const removed = await this.repository.removeThread(accountId, threadId);
    if (!removed) throw new RagNotFoundError('Thread not found');
  }

  async listMessages(accountId: string, threadId: string): Promise<ChatMessage[]> {
    const thread = await this.repository.findThread(accountId, threadId);
    if (!thread) throw new RagNotFoundError('Thread not found');
    return this.repository.listMessages(accountId, threadId);
  }

  private async prepareChatContext(accountId: string, input: SendChatMessage) {
    let thread = input.threadId ? await this.repository.findThread(accountId, input.threadId) : null;
    if (input.threadId && !thread) throw new RagNotFoundError('Thread not found');
    if (!thread) {
      const safeTitle = redactPiiText(input.message).sanitized.slice(0, 80);
      thread = await this.repository.createThread(accountId, safeTitle);
    }

    const history = (await this.repository.listMessages(accountId, thread.id))
      .slice(-14)
      .map(m => ({
        role: m.role,
        content: m.content,
      }));

    const [citations, rawDigest] = await Promise.all([
      this.retrieve(accountId, input.message, 6, input.projectId ?? undefined),
      this.repository.readLiveWorkspaceDigest
        ? this.repository.readLiveWorkspaceDigest(accountId, input.projectId ?? undefined)
        : Promise.resolve(''),
    ]);

    const workspaceDigest = rawDigest ? redactPiiText(rawDigest).sanitized : '';
    const sanitizedPrompt = redactPiiText(input.message).sanitized;

    const userMessage = await this.repository.appendMessage({
      accountId,
      threadId: thread.id,
      role: 'user',
      content: input.message,
      citations: [],
      suggestedActions: [],
    });

    return { thread, history, citations, workspaceDigest, sanitizedPrompt, userMessage };
  }

  async chat(accountId: string, input: SendChatMessage): Promise<ChatReplyResult> {
    const { thread, history, citations, workspaceDigest, sanitizedPrompt, userMessage } =
      await this.prepareChatContext(accountId, input);

    const synthesis = await this.llm.synthesize({
      userMessage: sanitizedPrompt,
      history,
      citations,
      workspaceDigest,
    });

    const assistantMessage = await this.repository.appendMessage({
      accountId,
      threadId: thread.id,
      role: 'assistant',
      content: synthesis.content,
      citations,
      suggestedActions: synthesis.suggestedActions,
    });

    return { thread, userMessage, assistantMessage, citations };
  }

  async recordPlanTurn(accountId: string, input: RecordPlanTurn): Promise<ChatReplyResult> {
    let thread: ChatThread | null = null;
    if (input.threadId) {
      thread = await this.repository.findThread(accountId, input.threadId);
      if (!thread) throw new RagNotFoundError('Thread not found');
    } else {
      thread = await this.repository.createThread(accountId, input.userPrompt.slice(0, 72));
    }

    const userMessage = await this.repository.appendMessage({
      accountId,
      threadId: thread.id,
      role: 'user',
      content: input.userPrompt,
      citations: [],
      suggestedActions: [],
    });

    const assistantMessage = await this.repository.appendMessage({
      accountId,
      threadId: thread.id,
      role: 'assistant',
      content: input.assistantContent,
      citations: [],
      suggestedActions: [],
    });

    return { thread, userMessage, assistantMessage, citations: [] };
  }

  async streamChat(
    accountId: string,
    input: SendChatMessage,
    onDelta: (chunk: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<ChatReplyResult> {
    const { thread, history, citations, workspaceDigest, sanitizedPrompt, userMessage } =
      await this.prepareChatContext(accountId, input);

    const synthInput = {
      userMessage: sanitizedPrompt,
      history,
      citations,
      workspaceDigest,
    };

    const synthesis = this.llm.synthesizeStream
      ? await this.llm.synthesizeStream(synthInput, onDelta, signal)
      : await (async () => {
          const full = await this.llm.synthesize(synthInput);
          const chunks = full.content.match(/.{1,18}(?:\s+|$)|.{1,18}/g) ?? [full.content];
          for (const piece of chunks) {
            if (signal?.aborted) break;
            await onDelta(piece);
          }
          return full;
        })();

    const assistantMessage = await this.repository.appendMessage({
      accountId,
      threadId: thread.id,
      role: 'assistant',
      content: synthesis.content,
      citations,
      suggestedActions: synthesis.suggestedActions,
    });

    return { thread, userMessage, assistantMessage, citations };
  }

  async retrieve(accountId: string, query: string, limit = 6, projectId?: string | null): Promise<RagCitation[]> {
    const [queryVector] = await this.embeddings.embed([query]);
    const [vectorHits, ftsHits] = await Promise.all([
      queryVector ? this.repository.searchVector(accountId, queryVector, limit * 2, projectId) : Promise.resolve([]),
      this.repository.searchFts(accountId, query, limit * 2, projectId),
    ]);

    const fused = reciprocalRankFusion(vectorHits, ftsHits);
    const mentionsDocs = /(tài liệu|tệp|file|pdf|docx|báo cáo|tóm tắt|đọc|nội dung|đính kèm|chương|mục)/i.test(query);

    if ((fused.length < 2 || mentionsDocs) && this.repository.listRecentDocumentChunks) {
      const recentChunks = await this.repository.listRecentDocumentChunks(accountId, limit, projectId);
      const seenIds = new Set(fused.map(item => item.chunkId));
      for (const candidate of recentChunks) {
        if (seenIds.has(candidate.chunkId)) continue;
        seenIds.add(candidate.chunkId);
        fused.push({ ...candidate, score: 0.5 });
      }
    }

    return fused.slice(0, limit).map(item => ({
      documentId: item.documentId,
      title: item.title,
      sourceType: item.sourceType as RagSourceType,
      excerpt: item.content.slice(0, 800),
      score: item.score,
    }));
  }

  private async indexTextDocument(input: {
    accountId: string;
    projectId?: string | null;
    sourceType: RagSourceType;
    sourceId: string | null;
    title: string;
    mimeType: string;
    text: string;
  }): Promise<RagDocument> {
    const chunks = chunkText(input.text);
    const vectors = chunks.length > 0 ? await this.embeddings.embed(chunks) : [];
    const contentHash = createHash('sha256').update(input.text).digest('hex');

    return this.repository.upsertDocument({
      accountId: input.accountId,
      projectId: input.projectId ?? null,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      title: input.title,
      mimeType: input.mimeType,
      contentHash,
      chunks: chunks.map((content, index) => ({
        content,
        embedding: vectors[index] ?? null,
        metadata: { chunkIndex: index },
      })),
    });
  }
}
