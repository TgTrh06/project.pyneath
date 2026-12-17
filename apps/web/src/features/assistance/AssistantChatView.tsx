import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Trash2 } from 'lucide-react';
import type { ChatMessage, ChatThread, Project, RagDocument } from '@pyneath/contracts';
import { listProjects } from '../../shared/api/clients/projects';
import {
  createRagNote,
  deleteChatThread,
  deleteRagDocument,
  listChatMessages,
  listChatThreads,
  listRagDocuments,
  syncRagInternal,
  uploadRagFile,
  type ChatReplyPayload,
} from '../../shared/api/clients/rag';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Button, Dialog, ErrorMessage, Input, Sheet, Textarea } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { MartenChatThread } from './MartenChatThread';

export function AssistantChatView({
  onSession,
  onNavigate,
  onNotice,
}: {
  onSession: (id: string) => void;
  onNavigate?: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [historyOpen, setHistoryOpen] = useState(true);
  const [mobileThreadsOpen, setMobileThreadsOpen] = useState(false);
  const [docsDrawerOpen, setDocsDrawerOpen] = useState(false);

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [documents, setDocuments] = useState<RagDocument[]>([]);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<RagDocument | null>(null);

  const [busyDoc, setBusyDoc] = useState(false);
  const [error, setError] = useState('');
  const initializedThreadRef = useRef(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [projRes, threadRes, docRes] = await Promise.all([
        listProjects(),
        listChatThreads(),
        listRagDocuments(selectedProjectId || undefined),
      ]);
      setProjects(Array.isArray(projRes.projects) ? projRes.projects.filter(p => p.status !== 'archived') : []);
      const threadList = Array.isArray(threadRes.threads) ? threadRes.threads : [];
      setThreads(threadList);
      setDocuments(Array.isArray(docRes.documents) ? docRes.documents : []);
      if (!initializedThreadRef.current) {
        initializedThreadRef.current = true;
        if (threadList.length > 0) {
          const firstId = threadList[0].id;
          setActiveThreadId(firstId);
          const msgRes = await listChatMessages(firstId);
          setMessages(Array.isArray(msgRes.messages) ? msgRes.messages : []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu trợ lý.');
    }
  }, [selectedProjectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function selectThread(id: string) {
    setActiveThreadId(id);
    setMobileThreadsOpen(false);
    setError('');
    try {
      const res = await listChatMessages(id);
      setMessages(Array.isArray(res.messages) ? res.messages : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được lịch sử trò chuyện.');
    }
  }

  async function handleDeleteThread(threadId: string) {
    setError('');
    try {
      await deleteChatThread(threadId).catch(() => {});
      const remaining = threads.filter(t => t.id !== threadId);
      setThreads(remaining);
      if (activeThreadId === threadId) {
        if (remaining[0]) {
          await selectThread(remaining[0].id);
        } else {
          setActiveThreadId(undefined);
          setMessages([]);
        }
      }
      onNotice('Đã xóa cuộc trò chuyện.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa cuộc trò chuyện.');
    }
  }

  function handleNewChat() {
    initializedThreadRef.current = true;
    setActiveThreadId(undefined);
    setMessages([]);
    setMobileThreadsOpen(false);
    setError('');
  }

  async function handleQuickUploadFile(file: File) {
    setBusyDoc(true);
    setError('');
    try {
      const { document } = await uploadRagFile(file, selectedProjectId || undefined);
      setDocuments(prev => [document, ...prev]);
      onNotice(`Đã đính kèm "${document.title}" (${document.chunkCount} đoạn).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp tải lên.');
    } finally {
      setBusyDoc(false);
    }
  }

  function handleMessagesUpdated(payload: ChatReplyPayload) {
    setActiveThreadId(payload.thread.id);
    setThreads(prev => [payload.thread, ...prev.filter(t => t.id !== payload.thread.id)]);
    setMessages(prev => [...prev, payload.userMessage, payload.assistantMessage]);
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusyDoc(true);
    setError('');
    try {
      const { document } = await uploadRagFile(file, selectedProjectId || undefined);
      setDocuments(prev => [document, ...prev]);
      onNotice(`Đã nạp tài liệu "${document.title}" (${document.chunkCount} đoạn).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp tải lên.');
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
        projectId: selectedProjectId || undefined,
        title: noteTitle.trim(),
        content: noteContent.trim(),
      });
      setDocuments(prev => [document, ...prev]);
      setNoteTitle('');
      setNoteContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    } finally {
      setBusyDoc(false);
    }
  }

  async function handleSyncInternal() {
    setBusyDoc(true);
    setError('');
    try {
      const res = await syncRagInternal();
      onNotice(`Đã đồng bộ ${res.syncedDocuments} ghi chú nội bộ.`);
      const docRes = await listRagDocuments(selectedProjectId || undefined);
      setDocuments(Array.isArray(docRes.documents) ? docRes.documents : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể đồng bộ ghi chú.');
    } finally {
      setBusyDoc(false);
    }
  }

  const renderThreadList = () => (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="flex items-center justify-between px-1.5 pt-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Hội thoại ({threads.length})
        </span>
      </div>

      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        {threads.length === 0 ? (
          <p className="m-0 px-2 py-3 text-xs text-muted-foreground">
            Chưa có lịch sử trò chuyện. Hãy nhắn bất cứ điều gì với Marten!
          </p>
        ) : (
          <ul className="m-0 flex min-w-0 flex-col gap-1 list-none p-0" aria-label="Danh sách cuộc trò chuyện">
            {threads.map(thread => {
              const active = thread.id === activeThreadId;
              return (
                <li
                  key={thread.id}
                  className={cn(
                    'group flex w-full min-w-0 items-center gap-1 overflow-hidden rounded-[2px] px-2 py-1.5 text-xs transition-colors',
                    active ? 'bg-primary/12 text-foreground font-medium' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => void selectThread(thread.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 overflow-hidden text-left focus-visible:outline-none"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{thread.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteThread(thread.id)}
                    aria-label={`Xóa hội thoại ${thread.title}`}
                    title="Xóa hội thoại"
                    className="shrink-0 cursor-pointer rounded-[2px] p-1 text-muted-foreground opacity-60 transition-opacity hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <section
      className="flex h-[calc(100dvh-64px)] min-h-[540px] flex-col min-w-0 lg:h-[calc(100dvh-16px)]"
      aria-labelledby="assistant-heading"
    >
      <WorkspaceHeader
        icon="assistant"
        title="Trợ lý Marten"
        headingId="assistant-heading"
        guide={{
          summary: 'Trợ lý AI vừa trò chuyện tự do, vừa đọc tài liệu bạn tải lên để tóm tắt, chia việc và sắp lịch cho bạn.',
          steps: [
            'Nhắn câu hỏi bất kỳ hoặc bấm nút Tài liệu ở thanh nhập để tải lên PDF / DOCX / MD.',
            'Khi muốn sắp xếp lại lịch trong ngày, gõ yêu cầu hoặc bật nút Lập lịch ngay dưới ô nhập.',
            'Nếu Marten gợi ý thêm việc hay thói quen, bạn luôn có nút Xem trước / Áp dụng 1 chạm.',
          ],
          tip: 'Mẹo: Nếu đã tải tài liệu lên, hãy nhắc "dựa theo tài liệu..." để Marten trích đúng nội dung file của bạn.',
        }}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="hidden lg:inline-flex"
              aria-pressed={historyOpen}
              onClick={() => setHistoryOpen(v => !v)}
            >
              {historyOpen ? (
                <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Lịch sử chat</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileThreadsOpen(true)}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hội thoại ({threads.length})</span>
            </Button>

            <Button type="button" variant="secondary" size="sm" onClick={handleNewChat}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chat mới</span>
            </Button>

            <Button type="button" variant="outline" size="sm" onClick={() => setDocsDrawerOpen(true)}>
              <StaticIcon name="upload" size={13} />
              <span>Kho tài liệu ({documents.length})</span>
            </Button>
          </div>
        }
      />

      {error && (
        <div className="border-b border-border px-5 py-2">
          <ErrorMessage message={error} retry={loadWorkspace} />
        </div>
      )}

      {/* Unified ChatGPT/Gemini Split Workspace: Collapsible Left Thread Sidebar + Main Stream */}
      <div className="flex min-h-0 flex-1">
        {historyOpen && (
          <aside
            aria-label="Lịch sử trò chuyện với Marten"
            className="hidden w-64 shrink-0 overflow-hidden flex-col border-r border-border bg-muted/20 p-3 lg:flex"
          >
            {renderThreadList()}
          </aside>
        )}

        <MartenChatThread
          threadId={activeThreadId}
          messages={messages}
          onMessagesUpdated={handleMessagesUpdated}
          projects={projects}
          selectedProjectId={selectedProjectId}
          onProjectChange={setSelectedProjectId}
          documents={documents}
          documentCount={documents.length}
          onOpenDocs={() => setDocsDrawerOpen(true)}
          onUploadFile={handleQuickUploadFile}
          onNavigate={onNavigate}
          onSession={onSession}
          onNotice={onNotice}
        />
      </div>

      {/* Mobile Thread History Sheet */}
      <Sheet
        open={mobileThreadsOpen}
        onClose={() => setMobileThreadsOpen(false)}
        title={`Lịch sử trò chuyện (${threads.length})`}
        description="Chọn lại cuộc trò chuyện cũ hoặc bắt đầu mạch mới với Marten"
      >
        <div className="flex h-[70dvh] flex-col">{renderThreadList()}</div>
      </Sheet>

      {/* Right Side-Drawer: RAG Knowledge Base */}
      <Sheet
        open={docsDrawerOpen}
        onClose={() => !busyDoc && setDocsDrawerOpen(false)}
        title={`Kho tài liệu ngữ cảnh (${documents.length})`}
        description="Quản lý tệp PDF/DOCX/MD và ghi chú nội bộ cho Trợ lý Marten"
      >
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/70">
              <StaticIcon name="upload" size={13} />
              <span>{busyDoc ? 'Đang xử lý…' : 'Tải PDF / DOCX / MD'}</span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.doc,.docx"
                disabled={busyDoc}
                onChange={e => void handleFileUpload(e)}
                className="sr-only"
              />
            </label>

            <Button variant="secondary" size="sm" disabled={busyDoc} onClick={() => void handleSyncInternal()}>
              <AnimatedActionIcon name="refresh2" size={13} />
              <span>Đồng bộ ghi chú</span>
            </Button>
          </div>

          <form onSubmit={handleAddNote} className="grid gap-2 rounded-lg border border-border bg-muted/20 p-3">
            <Input
              maxLength={160}
              value={noteTitle}
              onChange={e => setNoteTitle(e.target.value)}
              placeholder="Tiêu đề ghi chú ngữ cảnh..."
              aria-label="Tiêu đề ghi chú"
            />
            <Textarea
              rows={3}
              maxLength={50000}
              value={noteContent}
              onChange={e => setNoteContent(e.target.value)}
              placeholder="Dán nội dung đặc tả, tài liệu hoặc ghi chú..."
              aria-label="Nội dung ghi chú"
            />
            <div>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={busyDoc || !noteTitle.trim() || !noteContent.trim()}
              >
                Lưu ghi chú
              </Button>
            </div>
          </form>

          {documents.length === 0 ? (
            <p className="m-0 text-xs text-muted-foreground">Chưa có tài liệu nào được đính kèm.</p>
          ) : (
            <ul className="m-0 list-none divide-y divide-border/60 rounded-lg border border-border p-0">
              {documents.map(doc => (
                <li key={doc.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <strong className="block truncate font-medium text-foreground">{doc.title}</strong>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {doc.sourceType} · {doc.chunkCount} đoạn
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Xóa tài liệu ${doc.title}`}
                    disabled={busyDoc}
                    onClick={() => setConfirmDeleteDoc(doc)}
                  >
                    <AnimatedActionIcon name="trash2" size={14} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busyDoc && setConfirmDeleteDoc(null)}>
          <p className="m-0 text-xs text-muted-foreground">Tài liệu này sẽ bị xóa khỏi kho tri thức của bạn.</p>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" disabled={busyDoc} onClick={() => setConfirmDeleteDoc(null)}>
              Giữ lại
            </Button>
            <Button
              variant="destructive"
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
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
