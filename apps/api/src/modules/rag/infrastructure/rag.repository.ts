import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { ChatMessage, ChatSuggestedAction, ChatThread, RagCitation, RagDocument, RagSourceType } from '@pyneath/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { RankedChunkCandidate } from '../domain/chunker';
import type { RagInternalSourceSnapshot, RagRepositoryPort } from '../application/rag.service';
import { chatMessages, chatThreads, ragChunks, ragDocuments } from './rag.schema';

function toDocumentDto(row: typeof ragDocuments.$inferSelect): RagDocument {
  return {
    id: row.id,
    projectId: row.projectId ?? null,
    sourceType: row.sourceType as RagSourceType,
    title: row.title,
    mimeType: row.mimeType,
    chunkCount: row.chunkCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toThreadDto(row: typeof chatThreads.$inferSelect): ChatThread {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toMessageDto(row: typeof chatMessages.$inferSelect): ChatMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    role: row.role as 'user' | 'assistant',
    content: row.content,
    citations: Array.isArray(row.citations) ? (row.citations as RagCitation[]) : [],
    suggestedActions: Array.isArray(row.suggestedActions) ? (row.suggestedActions as ChatSuggestedAction[]) : [],
    createdAt: row.createdAt.toISOString(),
  };
}

const RAG_STOPWORDS = new Set([
  'tôi', 'mình', 'bạn', 'anh', 'chị', 'em', 'cần', 'muốn', 'giúp', 'như', 'vào',
  'cho', 'của', 'với', 'này', 'kia', 'hãy', 'làm', 'các', 'một', 'những', 'được',
  'không', 'có', 'là', 'và', 'hay', 'để', 'về', 'trong', 'trên', 'theo', 'từ',
  'khi', 'nếu', 'thì', 'nhé', 'nha', 'ạ', 'ơi', 'gì', 'nào', 'đâu', 'sao',
  'bắt', 'tay', 'the', 'and', 'for', 'with', 'this', 'that',
]);

function buildFlexibleTsQuery(query: string): string | null {
  const words = (query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])
    .filter(w => !RAG_STOPWORDS.has(w));
  const unique = Array.from(new Set(words)).slice(0, 12);
  return unique.length > 0 ? unique.join(' | ') : null;
}

@Injectable()
export class DrizzleRagRepository implements RagRepositoryPort {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async listDocuments(accountId: string, projectId?: string): Promise<RagDocument[]> {
    const conditions = [eq(ragDocuments.accountId, accountId)];
    if (projectId) conditions.push(eq(ragDocuments.projectId, projectId));
    const rows = await this.transactions
      .reader()
      .select()
      .from(ragDocuments)
      .where(and(...conditions))
      .orderBy(desc(ragDocuments.updatedAt));
    return rows.map(toDocumentDto);
  }

  async upsertDocument(input: {
    accountId: string;
    projectId?: string | null;
    sourceType: RagSourceType;
    sourceId: string | null;
    title: string;
    mimeType: string;
    contentHash: string;
    chunks: Array<{ content: string; embedding: number[] | null; metadata: Record<string, unknown> }>;
  }): Promise<RagDocument> {
    const db = this.transactions.reader();
    const now = new Date();
    let docRow: typeof ragDocuments.$inferSelect | undefined;

    if (input.sourceId) {
      const existing = await db
        .select()
        .from(ragDocuments)
        .where(
          and(
            eq(ragDocuments.accountId, input.accountId),
            eq(ragDocuments.sourceType, input.sourceType),
            eq(ragDocuments.sourceId, input.sourceId),
          ),
        );
      if (existing[0]) {
        if (existing[0].contentHash === input.contentHash) {
          return toDocumentDto(existing[0]);
        }
        const [updated] = await db
          .update(ragDocuments)
          .set({
            title: input.title,
            mimeType: input.mimeType,
            contentHash: input.contentHash,
            chunkCount: input.chunks.length,
            updatedAt: now,
          })
          .where(eq(ragDocuments.id, existing[0].id))
          .returning();
        docRow = updated;
        await db.delete(ragChunks).where(eq(ragChunks.documentId, existing[0].id));
      }
    }

    if (!docRow) {
      const [inserted] = await db
        .insert(ragDocuments)
        .values({
          accountId: input.accountId,
          projectId: input.projectId ?? null,
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          title: input.title,
          mimeType: input.mimeType,
          contentHash: input.contentHash,
          chunkCount: input.chunks.length,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      docRow = inserted;
    }

    if (input.chunks.length > 0) {
      await db.insert(ragChunks).values(
        input.chunks.map((chunk, index) => ({
          documentId: docRow!.id,
          accountId: input.accountId,
          chunkIndex: index,
          content: chunk.content,
          embedding: chunk.embedding,
          metadata: chunk.metadata,
        })),
      );
    }

    return toDocumentDto(docRow);
  }

  async removeDocument(accountId: string, id: string): Promise<boolean> {
    const rows = await this.transactions
      .reader()
      .delete(ragDocuments)
      .where(and(eq(ragDocuments.id, id), eq(ragDocuments.accountId, accountId)))
      .returning({ id: ragDocuments.id });
    return rows.length > 0;
  }

  async searchVector(
    accountId: string,
    embedding: number[],
    limit: number,
    projectId?: string | null,
  ): Promise<RankedChunkCandidate[]> {
    const vectorLiteral = `[${embedding.join(',')}]`;
    const projectFilter = projectId ? sql`AND d.project_id = ${projectId}::uuid` : sql``;
    const result = await this.transactions.reader().execute(sql`
      SELECT c.id AS "chunkId", c.document_id AS "documentId", d.title, d.source_type AS "sourceType", c.content
      FROM rag_chunks c
      JOIN rag_documents d ON d.id = c.document_id
      WHERE c.account_id = ${accountId}::uuid AND c.embedding IS NOT NULL ${projectFilter}
      ORDER BY c.embedding OPERATOR(public.<=>) ${vectorLiteral}::public.vector
      LIMIT ${limit}
    `);
    return (result.rows ?? []) as unknown as RankedChunkCandidate[];
  }

  async searchFts(
    accountId: string,
    query: string,
    limit: number,
    projectId?: string | null,
  ): Promise<RankedChunkCandidate[]> {
    const projectFilter = projectId ? sql`AND d.project_id = ${projectId}::uuid` : sql``;
    const flexible = buildFlexibleTsQuery(query);
    const tsQuerySql = flexible ? sql`to_tsquery('simple', ${flexible})` : sql`plainto_tsquery('simple', ${query})`;
    const result = await this.transactions.reader().execute(sql`
      SELECT c.id AS "chunkId", c.document_id AS "documentId", d.title, d.source_type AS "sourceType", c.content
      FROM rag_chunks c
      JOIN rag_documents d ON d.id = c.document_id
      WHERE c.account_id = ${accountId}::uuid
        ${projectFilter}
        AND c.tsv @@ ${tsQuerySql}
      ORDER BY (
        ts_rank(c.tsv, ${tsQuerySql}) + CASE WHEN d.source_type IN ('file', 'note') THEN 0.25 ELSE 0 END
      ) DESC
      LIMIT ${limit}
    `);
    return (result.rows ?? []) as unknown as RankedChunkCandidate[];
  }

  async listRecentDocumentChunks(
    accountId: string,
    limit: number,
    projectId?: string | null,
  ): Promise<RankedChunkCandidate[]> {
    const projectFilter = projectId ? sql`AND d.project_id = ${projectId}::uuid` : sql``;
    const result = await this.transactions.reader().execute(sql`
      SELECT c.id AS "chunkId", c.document_id AS "documentId", d.title, d.source_type AS "sourceType", c.content
      FROM rag_chunks c
      JOIN rag_documents d ON d.id = c.document_id
      WHERE c.account_id = ${accountId}::uuid
        AND d.source_type IN ('file', 'note')
        ${projectFilter}
      ORDER BY d.updated_at DESC, c.chunk_index ASC
      LIMIT ${limit}
    `);
    return (result.rows ?? []) as unknown as RankedChunkCandidate[];
  }

  async readInternalSources(accountId: string): Promise<RagInternalSourceSnapshot[]> {
    const db = this.transactions.reader();
    const snapshots: RagInternalSourceSnapshot[] = [];

    const seedRes = await db.execute(sql`
      SELECT id, text FROM open_seeds WHERE account_id = ${accountId}::uuid LIMIT 1
    `);
    for (const row of seedRes.rows ?? []) {
      snapshots.push({
        sourceType: 'seed',
        sourceId: String(row.id),
        title: 'Open Seed hiện tại',
        content: String(row.text),
      });
    }

    const plannerRes = await db.execute(sql`
      SELECT id, title, description, scheduled_date, start_time, duration_minutes, priority, status
      FROM planner_items
      WHERE account_id = ${accountId}::uuid
      ORDER BY scheduled_date DESC
      LIMIT 40
    `);
    if ((plannerRes.rows ?? []).length > 0) {
      const lines = (plannerRes.rows ?? []).map(
        r => `- [${r.status}] ${r.scheduled_date} ${r.start_time ?? ''} (${r.duration_minutes}p, ${r.priority}): ${r.title}${r.description ? ` — ${r.description}` : ''}`,
      );
      snapshots.push({
        sourceType: 'planner',
        sourceId: 'planner-summary',
        title: 'Lịch trình Planner gần đây',
        content: lines.join('\n'),
      });
    }

    const habitRes = await db.execute(sql`
      SELECT id, title, description, frequency, target_per_week
      FROM habits
      WHERE account_id = ${accountId}::uuid AND archived = false
      LIMIT 30
    `);
    if ((habitRes.rows ?? []).length > 0) {
      const lines = (habitRes.rows ?? []).map(
        r => `- ${r.title} (${r.frequency}, mục tiêu ${r.target_per_week} ngày/tuần)${r.description ? `: ${r.description}` : ''}`,
      );
      snapshots.push({
        sourceType: 'habit',
        sourceId: 'habits-summary',
        title: 'Thói quen đang theo dõi',
        content: lines.join('\n'),
      });
    }

    const studyRes = await db.execute(sql`
      SELECT session_id, step_text, step_status, note, recorded_at
      FROM study_steps
      WHERE account_id = ${accountId}::uuid
      ORDER BY recorded_at DESC
      LIMIT 25
    `);
    if ((studyRes.rows ?? []).length > 0) {
      const lines = (studyRes.rows ?? []).map(
        r => `- [${r.step_status}] ${r.step_text}${r.note ? ` (Ghi chú: ${r.note})` : ''}`,
      );
      snapshots.push({
        sourceType: 'study_step',
        sourceId: 'study-steps-summary',
        title: 'Các bước học tập gần đây',
        content: lines.join('\n'),
      });
    }

    return snapshots;
  }

  async listThreads(accountId: string): Promise<ChatThread[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chatThreads)
      .where(eq(chatThreads.accountId, accountId))
      .orderBy(desc(chatThreads.updatedAt));
    return rows.map(toThreadDto);
  }

  async createThread(accountId: string, title: string): Promise<ChatThread> {
    const [row] = await this.transactions
      .reader()
      .insert(chatThreads)
      .values({ accountId, title: title.trim() || 'Cuộc trò chuyện mới' })
      .returning();
    return toThreadDto(row);
  }

  async findThread(accountId: string, threadId: string): Promise<ChatThread | null> {
    const [row] = await this.transactions
      .reader()
      .select()
      .from(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.accountId, accountId)));
    return row ? toThreadDto(row) : null;
  }

  async removeThread(accountId: string, threadId: string): Promise<boolean> {
    const rows = await this.transactions
      .reader()
      .delete(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.accountId, accountId)))
      .returning({ id: chatThreads.id });
    return rows.length > 0;
  }

  async readLiveWorkspaceDigest(accountId: string, projectId?: string | null): Promise<string> {
    const db = this.transactions.reader();
    const sections: string[] = [];

    try {
      const projRes = await db.execute(sql`
        SELECT id, title, goal
        FROM projects
        WHERE account_id = ${accountId}::uuid AND status != 'archived'
        ORDER BY updated_at DESC
        LIMIT 8
      `);
      const projRows = projRes.rows ?? [];
      if (projRows.length > 0) {
        const lines = projRows.map(r => {
          const mark = projectId && String(r.id) === projectId ? ' (đang chọn)' : '';
          return `- ${r.title}${mark}${r.goal ? `: ${String(r.goal).slice(0, 90)}` : ''}`;
        });
        sections.push(`Dự án đang mở:\n${lines.join('\n')}`);
      }
    } catch {
      // Non-fatal if projects table unavailable
    }

    try {
      const taskFilter = projectId ? sql`AND t.project_id = ${projectId}::uuid` : sql``;
      const taskRes = await db.execute(sql`
        SELECT t.title, t.priority, COALESCE(t.calibrated_minutes, t.estimated_minutes) AS mins, p.title AS project_title
        FROM tasks t
        LEFT JOIN projects p ON p.id = t.project_id
        WHERE t.account_id = ${accountId}::uuid AND t.status != 'done' ${taskFilter}
        ORDER BY CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, t.updated_at DESC
        LIMIT 10
      `);
      const taskRows = taskRes.rows ?? [];
      if (taskRows.length > 0) {
        const lines = taskRows.map(
          r => `- [${r.priority}] ${r.title} (${r.mins}p${r.project_title ? ` · ${r.project_title}` : ''})`,
        );
        sections.push(`Đầu việc đang mở:\n${lines.join('\n')}`);
      }
    } catch {
      // Non-fatal
    }

    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const dayStart = `${todayIso}T00:00:00.000Z`;
      const dayEnd = `${todayIso}T23:59:59.999Z`;
      const blockRes = await db.execute(sql`
        SELECT title, start_at, end_at, locked
        FROM schedule_blocks
        WHERE account_id = ${accountId}::uuid
          AND start_at >= ${dayStart}::timestamptz
          AND start_at <= ${dayEnd}::timestamptz
        ORDER BY start_at ASC
        LIMIT 10
      `);
      const blockRows = blockRes.rows ?? [];
      if (blockRows.length > 0) {
        const lines = blockRows.map(r => {
          const s = new Date(String(r.start_at)).toISOString().slice(11, 16);
          const e = new Date(String(r.end_at)).toISOString().slice(11, 16);
          return `- ${s}–${e}: ${r.title}${r.locked ? ' (cố định)' : ''}`;
        });
        sections.push(`Lịch hôm nay (${todayIso}):\n${lines.join('\n')}`);
      }
    } catch {
      // Non-fatal
    }

    try {
      const habitRes = await db.execute(sql`
        SELECT h.title, hs.preferred_start_time, hs.duration_minutes, hs.rigidity
        FROM habits h
        LEFT JOIN habit_slots hs ON hs.habit_id = h.id
        WHERE h.account_id = ${accountId}::uuid AND h.archived = false
        ORDER BY h.created_at ASC
        LIMIT 10
      `);
      const habitRows = habitRes.rows ?? [];
      if (habitRows.length > 0) {
        const lines = habitRows.map(r => {
          const slotInfo = r.preferred_start_time
            ? ` (${r.preferred_start_time}, ${r.duration_minutes}p${r.rigidity === 'hard' ? ', bảo vệ cứng' : ''})`
            : '';
          return `- ${r.title}${slotInfo}`;
        });
        sections.push(`Thói quen đang giữ:\n${lines.join('\n')}`);
      }
    } catch {
      // Non-fatal
    }

    try {
      const seedRes = await db.execute(sql`
        SELECT text FROM open_seeds WHERE account_id = ${accountId}::uuid LIMIT 1
      `);
      const seedText = seedRes.rows?.[0]?.text;
      if (typeof seedText === 'string' && seedText.trim()) {
        sections.push(`Ghi chú tiếp nối:\n- ${seedText.trim().slice(0, 240)}`);
      }
    } catch {
      // Non-fatal
    }

    try {
      const docFilter = projectId ? sql`AND project_id = ${projectId}::uuid` : sql``;
      const docRes = await db.execute(sql`
        SELECT title, source_type, chunk_count
        FROM rag_documents
        WHERE account_id = ${accountId}::uuid
          AND source_type IN ('file', 'note')
          ${docFilter}
        ORDER BY updated_at DESC
        LIMIT 6
      `);
      const docRows = docRes.rows ?? [];
      if (docRows.length > 0) {
        const lines = docRows.map(r => `- [${r.source_type === 'file' ? 'Tệp tải lên' : 'Ghi chú'}] ${r.title} (${r.chunk_count} đoạn)`);
        sections.push(`Tài liệu đã đính kèm trong Kho:\n${lines.join('\n')}`);
      }
    } catch {
      // Non-fatal
    }

    return sections.join('\n\n').slice(0, 2600);
  }

  async listMessages(accountId: string, threadId: string): Promise<ChatMessage[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chatMessages)
      .where(and(eq(chatMessages.threadId, threadId), eq(chatMessages.accountId, accountId)))
      .orderBy(asc(chatMessages.createdAt));
    return rows.map(toMessageDto);
  }

  async appendMessage(input: {
    accountId: string;
    threadId: string;
    role: 'user' | 'assistant';
    content: string;
    citations: RagCitation[];
    suggestedActions: ChatSuggestedAction[];
  }): Promise<ChatMessage> {
    const db = this.transactions.reader();
    const [row] = await db
      .insert(chatMessages)
      .values({
        threadId: input.threadId,
        accountId: input.accountId,
        role: input.role,
        content: input.content,
        citations: input.citations,
        suggestedActions: input.suggestedActions,
      })
      .returning();
    await db
      .update(chatThreads)
      .set({ updatedAt: new Date() })
      .where(eq(chatThreads.id, input.threadId));
    return toMessageDto(row);
  }
}
