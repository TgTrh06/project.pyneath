import { startTransition, useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { ChatMessage, ChatSuggestedAction, ChatThread, Project, RagDocument } from '@pyneath/contracts';
import {
  createRagNote,
  deleteRagDocument,
  listChatMessages,
  listChatThreads,
  listRagDocuments,
  sendChatMessage,
  syncRagInternal,
  uploadRagFile,
} from '../../shared/api/clients/rag';
import { listProjects } from '../../shared/api/clients/projects';
import { createPlannerItem } from '../../shared/api/clients/planner';
import { startSolo } from '../../shared/api/clients/focus';
import { newRequestKey } from '../../shared/api/requestKey';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Dialog, ErrorMessage } from '../../shared/components/ui';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { AgentStudioPanel } from './AgentStudioPanel';
import { MarkdownRenderer } from './MarkdownRenderer';
import './assistant-chat.css';

const todayKey = () => new Date().toISOString().slice(0, 10);

type HorizonPreset = 'today' | 'tomorrow' | '3days';

function computeHorizon(preset: HorizonPreset): { start: string; end: string } {
  const now = new Date();
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  if (preset === 'tomorrow') {
    base.setUTCDate(base.getUTCDate() + 1);
    const start = new Date(base.getTime() + 8 * 3600000).toISOString();
    const end = new Date(base.getTime() + 22 * 3600000).toISOString();
    return { start, end };
  }
  if (preset === '3days') {
    const start = new Date(base.getTime() + 8 * 3600000).toISOString();
    const end = new Date(base.getTime() + 3 * 24 * 3600000).toISOString();
    return { start, end };
  }
  const start = new Date(base.getTime() + 8 * 3600000).toISOString();
  const end = new Date(base.getTime() + 22 * 3600000).toISOString();
  return { start, end };
}

export function AssistantChatView({
  onSession,
  onNavigate,
  onNotice,
}: {
  onSession: (id: string) => void;
  onNavigate: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const [mode, setMode] = useState<'studio' | 'rag_chat'>('studio');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [horizonPreset, setHorizonPreset] = useState<HorizonPreset>('today');

  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [sending, setSending] = useState(false);
  const [busyDoc, setBusyDoc] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<RagDocument | null>(null);
  const [error, setError] = useState('');

  const horizon = useMemo(() => computeHorizon(horizonPreset), [horizonPreset]);

  const loadWorkspace = useCallback(async () => {
    setError('');
    try {
      const [docsRes, threadsRes, projRes] = await Promise.all([
        listRagDocuments(selectedProjectId || undefined),
        listChatThreads(),
        listProjects(),
      ]);
      setDocuments(docsRes.documents);
      setThreads(threadsRes.threads);
      setProjects(projRes.projects);
      if (threadsRes.threads[0] && !activeThreadId) {
        const firstId = threadsRes.threads[0].id;
        setActiveThreadId(firstId);
        const msgRes = await listChatMessages(firstId);
        setMessages(msgRes.messages);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu Multi-Agent Studio.');
    }
  }, [activeThreadId, selectedProjectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function selectThread(threadId: string) {
    setActiveThreadId(threadId);
    try {
      const res = await listChatMessages(threadId);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được lịch sử hội thoại.');
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);
    setError('');
    try {
      const res = await sendChatMessage({ threadId: activeThreadId, message: text });
      setActiveThreadId(res.thread.id);
      setThreads(prev => [res.thread, ...prev.filter(t => t.id !== res.thread.id)]);
      setMessages(prev => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err) {
      setInput(text);
      setError(err instanceof Error ? err.message : 'Chưa thể phân tích câu hỏi lúc này.');
    } finally {
      setSending(false);
    }
  }

  async function handleSyncInternal() {
    setBusyDoc(true);
    setError('');
    try {
      const res = await syncRagInternal();
      const docs = await listRagDocuments(selectedProjectId || undefined);
      setDocuments(docs.documents);
      onNotice(`Đã đồng bộ ${res.syncedDocuments} nguồn dữ liệu Pyneath vào kho RAG.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đồng bộ dữ liệu nội bộ thất bại.');
    } finally {
      setBusyDoc(false);
    }
  }

  async function handleAddNote(event: FormEvent) {
    event.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || busyDoc) return;
    setBusyDoc(true);
    setError('');
    try {
      const { document } = await createRagNote({
        projectId: selectedProjectId || null,
        title: noteTitle.trim(),
        content: noteContent.trim(),
      });
      setDocuments(prev => [document, ...prev]);
      setNoteTitle('');
      setNoteContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu ghi chú ngữ cảnh.');
    } finally {
      setBusyDoc(false);
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusyDoc(true);
    setError('');
    try {
      const { document } = await uploadRagFile(file, selectedProjectId || null);
      setDocuments(prev => [document, ...prev]);
      onNotice(`Đã phân tích và lưu "${document.title}" (${document.chunkCount} đoạn).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp tải lên.');
    } finally {
      setBusyDoc(false);
    }
  }

  async function handleAction(action: ChatSuggestedAction) {
    try {
      if (action.kind === 'add_to_planner') {
        await createPlannerItem({
          title: action.title,
          scheduledDate: todayKey(),
          durationMinutes: action.durationMinutes ?? 25,
          priority: 'medium',
        });
        onNotice(`Đã thêm "${action.title}" vào Planner hôm nay.`);
        onNavigate('planner');
      } else {
        const mins = action.durationMinutes && action.durationMinutes <= 10 ? 10 : 25;
        const { session } = await startSolo({ intention: action.title, durationMinutes: mins }, newRequestKey());
        onSession(session.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực hiện hành động gợi ý.');
    }
  }

  return (
    <section className="assistant-page" aria-labelledby="assistant-heading">
      <div className="studio-header-row">
        <div>
          <p className="eyebrow">NEURO-SYMBOLIC MULTI-AGENT WORKSPACE</p>
          <h1 id="assistant-heading">Multi-Agent Studio</h1>
          <p className="field-hint">
            Điều phối LangGraph 6 tác tử kèm luồng Execution Trace SSE, bộ giải OR-Tools CP-SAT, Approve/Undo 1 chạm và Hỏi đáp Hybrid RAG.
          </p>
        </div>

        <div className="studio-mode-tabs" role="tablist" aria-label="Chế độ Studio">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'studio'}
            onClick={() => startTransition(() => setMode('studio'))}
          >
            <StaticIcon name="sparkle" size={16} />
            <span>Lập kế hoạch &amp; Tối ưu CP-SAT</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'rag_chat'}
            onClick={() => startTransition(() => setMode('rag_chat'))}
          >
            <StaticIcon name="assistant" size={16} />
            <span>Hỏi đáp RAG phân tích</span>
          </button>
        </div>
      </div>

      <ErrorMessage message={error} retry={loadWorkspace} />

      <div className="assistant-layout">
        <div className="assistant-card">
          {mode === 'studio' ? (
            <AgentStudioPanel
              projectId={selectedProjectId || null}
              horizonStart={horizon.start}
              horizonEnd={horizon.end}
              onNavigate={onNavigate}
              onNotice={onNotice}
            />
          ) : (
            <>
              <div className="assistant-chat-header">
                <div className="assistant-chat-brand">
                  <MartenMascot size="sm" pose={sending ? 'thinking' : 'idle'} />
                  <div>
                    <strong>Marten Hybrid RAG Analyst</strong>
                    <p className="field-hint" style={{ margin: 0 }}>
                      {sending ? 'Đang truy xuất RAG & tổng hợp…' : 'Sẵn sàng phân tích tài liệu & dữ liệu Pyneath'}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {threads.length > 0 && (
                    <select
                      aria-label="Chọn hội thoại"
                      value={activeThreadId ?? ''}
                      onChange={e => e.target.value && void selectThread(e.target.value)}
                    >
                      {threads.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setActiveThreadId(undefined);
                      setMessages([]);
                    }}
                  >
                    + Luồng mới
                  </button>
                </div>
              </div>

              <div className="assistant-messages">
                {messages.length === 0 ? (
                  <div className="planner-empty">
                    <MartenMascot size="md" pose="happy" />
                    <div>
                      <strong>Hãy kể cho Marten biết bạn đang vướng mắc ở đâu.</strong>
                      <p className="field-hint" style={{ margin: '4px 0 0' }}>
                        Ví dụ: "Mình bị quá tải môn Hệ điều hành tuần này, hãy xem tài liệu và đề xuất bước làm."
                      </p>
                    </div>
                  </div>
                ) : (
                  messages.map(msg => (
                    <article key={msg.id} className={`chat-bubble chat-bubble--${msg.role}`}>
                      <span className="chat-bubble__role">{msg.role === 'user' ? 'Bạn' : 'Marten'}</span>
                      {msg.role === 'assistant' ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : (
                        <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{msg.content}</p>
                      )}
                      {msg.citations.length > 0 && (
                        <div className="chat-citations" aria-label="Nguồn ngữ cảnh đã dùng">
                          {msg.citations.map((c, idx) => (
                            <span key={`${c.documentId}-${idx}`} className="chat-citation-pill">
                              [{idx + 1}] {c.title}
                            </span>
                          ))}
                        </div>
                      )}
                      {msg.suggestedActions.length > 0 && (
                        <div className="chat-actions">
                          {msg.suggestedActions.map((act, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className={act.kind === 'start_focus' ? 'primary' : 'secondary'}
                              onClick={() => void handleAction(act)}
                            >
                              {act.kind === 'add_to_planner' ? (
                                <span>+ Planner: {act.title}</span>
                              ) : (
                                <>
                                  <StaticIcon name="play" size={14} />
                                  <span>Focus: {act.title}</span>
                                </>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>

              <form className="assistant-composer" onSubmit={handleSend}>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={input}
                  disabled={sending}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Mô tả công việc bạn đang vướng mắc để phân tích với RAG..."
                />
                <div className="assistant-composer-bar">
                  <span className="field-hint">{input.length}/4000</span>
                  <button type="submit" className="primary" disabled={sending || !input.trim()}>
                    {sending ? 'Đang phân tích…' : 'Gửi phân tích'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        <aside className="assistant-card" aria-label="Ngữ cảnh Dự án & Kho RAG">
          <h2 style={{ margin: 0 }}>Phạm vi &amp; Kho RAG</h2>

          <label>
            Dự án liên kết
            <select value={selectedProjectId} onChange={e => setSelectedProjectId(e.target.value)}>
              <option value="">Toàn bộ workspace (Không lọc dự án)</option>
              {projects.map(proj => (
                <option key={proj.id} value={proj.id}>
                  {proj.title}
                </option>
              ))}
            </select>
          </label>

          <label>
            Khung thời gian xếp lịch (Horizon)
            <select value={horizonPreset} onChange={e => setHorizonPreset(e.target.value as HorizonPreset)}>
              <option value="today">Hôm nay (08:00–22:00 UTC)</option>
              <option value="tomorrow">Ngày mai (08:00–22:00 UTC)</option>
              <option value="3days">3 ngày tới</option>
            </select>
          </label>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '.95rem' }}>Tài liệu RAG ({documents.length})</h3>
            <button type="button" className="secondary" disabled={busyDoc} onClick={() => void handleSyncInternal()}>
              <AnimatedActionIcon name="refresh2" size={16} />
              <span>Đồng bộ</span>
            </button>
          </div>

          <label
            className="secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '10px',
              borderRadius: 'var(--radius-control)',
              cursor: 'pointer',
            }}
          >
            <StaticIcon name="upload" size={16} />
            <span>{busyDoc ? 'Đang xử lý tệp…' : 'Tải PDF / DOCX / MD lên'}</span>
            <input
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              disabled={busyDoc}
              onChange={e => void handleFileUpload(e)}
              style={{ display: 'none' }}
            />
          </label>

          <form onSubmit={handleAddNote} style={{ display: 'grid', gap: '8px' }}>
            <input
              maxLength={160}
              value={noteTitle}
              onChange={e => setNoteTitle(e.target.value)}
              placeholder="Tiêu đề ghi chú ngữ cảnh..."
            />
            <textarea
              rows={2}
              maxLength={50000}
              value={noteContent}
              onChange={e => setNoteContent(e.target.value)}
              placeholder="Dán nội dung bài tập, đề bài hoặc ghi chú..."
            />
            <button
              type="submit"
              className="secondary"
              disabled={busyDoc || !noteTitle.trim() || !noteContent.trim()}
            >
              Lưu ghi chú vào RAG
            </button>
          </form>

          <ul className="rag-doc-list">
            {documents.map(doc => (
              <li key={doc.id} className="rag-doc-item">
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {doc.title}
                  </strong>
                  <span className="field-hint">
                    {doc.sourceType} · {doc.chunkCount} đoạn
                  </span>
                </div>
                <button
                  type="button"
                  className="text-action"
                  aria-label={`Xóa tài liệu ${doc.title}`}
                  disabled={busyDoc}
                  onClick={() => setConfirmDeleteDoc(doc)}
                >
                  <AnimatedActionIcon name="trash2" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busyDoc && setConfirmDeleteDoc(null)}>
          <p>Tài liệu và các đoạn chỉ mục RAG sẽ bị xóa vĩnh viễn.</p>
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              type="button"
              className="danger"
              disabled={busyDoc}
              onClick={() => {
                void (async () => {
                  setBusyDoc(true);
                  try {
                    await deleteRagDocument(confirmDeleteDoc.id);
                    setDocuments(prev => prev.filter(d => d.id !== confirmDeleteDoc.id));
                    setConfirmDeleteDoc(null);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Không thể xóa tài liệu.');
                  } finally {
                    setBusyDoc(false);
                  }
                })();
              }}
            >
              Xóa tài liệu
            </button>
            <button type="button" className="secondary" disabled={busyDoc} onClick={() => setConfirmDeleteDoc(null)}>
              Giữ lại
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
