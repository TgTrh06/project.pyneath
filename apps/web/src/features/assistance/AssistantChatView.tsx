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
import { MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  AppSelect,
  Badge,
  Button,
  Dialog,
  ErrorMessage,
  Input,
  Sheet,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { AgentStudioPanel } from './AgentStudioPanel';
import { MarkdownRenderer } from './MarkdownRenderer';

const todayKey = () => new Date().toISOString().slice(0, 10);

function addDaysIso(dateStr: string, offset: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

type HorizonPreset = 'today' | 'tomorrow' | '3days';
type AssistantMode = 'studio' | 'rag_chat';

export function AssistantChatView({
  onSession,
  onNavigate,
  onNotice,
}: {
  onSession: (id: string) => void;
  onNavigate?: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const [mode, setMode] = useState<AssistantMode>('studio');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [horizonPreset, setHorizonPreset] = useState<HorizonPreset>('today');
  const [docsDrawerOpen, setDocsDrawerOpen] = useState(false);

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [documents, setDocuments] = useState<RagDocument[]>([]);

  const [input, setInput] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<RagDocument | null>(null);

  const [sending, setSending] = useState(false);
  const [busyDoc, setBusyDoc] = useState(false);
  const [error, setError] = useState('');

  const horizon = useMemo(() => {
    const today = todayKey();
    if (horizonPreset === 'tomorrow') {
      const tmr = addDaysIso(today, 1);
      return { start: `${tmr}T08:00:00.000Z`, end: `${tmr}T22:00:00.000Z` };
    }
    if (horizonPreset === '3days') {
      const endDay = addDaysIso(today, 2);
      return { start: `${today}T08:00:00.000Z`, end: `${endDay}T22:00:00.000Z` };
    }
    return { start: `${today}T08:00:00.000Z`, end: `${today}T22:00:00.000Z` };
  }, [horizonPreset]);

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
      if (threadList.length > 0 && !activeThreadId) {
        const firstId = threadList[0].id;
        setActiveThreadId(firstId);
        const msgRes = await listChatMessages(firstId);
        setMessages(Array.isArray(msgRes.messages) ? msgRes.messages : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu trợ lý.');
    }
  }, [activeThreadId, selectedProjectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function selectThread(id: string) {
    setActiveThreadId(id);
    setError('');
    try {
      const res = await listChatMessages(id);
      setMessages(Array.isArray(res.messages) ? res.messages : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được lịch sử trò chuyện.');
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const content = input.trim();
    if (!content || sending) return;
    setSending(true);
    setError('');
    setInput('');
    try {
      const res = await sendChatMessage({
        threadId: activeThreadId ?? undefined,
        message: content,
      });
      setActiveThreadId(res.thread.id);
      setThreads(prev => [res.thread, ...prev.filter(t => t.id !== res.thread.id)]);
      setMessages(prev => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Marten chưa thể trả lời lúc này.');
      setInput(content);
    } finally {
      setSending(false);
    }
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

  async function handleAction(action: ChatSuggestedAction) {
    try {
      if (action.kind === 'add_to_planner') {
        await createPlannerItem({
          title: action.title,
          scheduledDate: todayKey(),
          durationMinutes: action.durationMinutes ?? 25,
          priority: 'high',
        });
        onNotice(`Đã thêm "${action.title}" vào Lịch ngày.`);
        return;
      }
      if (action.kind === 'start_focus') {
        const mins = action.durationMinutes ?? 25;
        const snapped: 5 | 10 | 25 | 50 = mins <= 7 ? 5 : mins <= 17 ? 10 : mins <= 37 ? 25 : 50;
        const { session } = await startSolo(
          { intention: action.title, durationMinutes: snapped },
          newRequestKey(),
        );
        onNotice(`Đã mở phiên tập trung "${action.title}".`);
        onSession(session.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực hiện hành động.');
    }
  }

  const contextChips = (
    <>
      <AppSelect
        ariaLabel="Chọn dự án ngữ cảnh"
        value={selectedProjectId}
        onValueChange={setSelectedProjectId}
        className="h-7 w-auto min-w-[140px] max-w-[200px] border-border/70 bg-muted/40 px-2 text-xs"
        options={[
          { value: '', label: 'Toàn bộ sổ dự án' },
          ...projects.map(proj => ({ value: proj.id, label: proj.title })),
        ]}
      />
      {mode === 'studio' && (
        <AppSelect
          ariaLabel="Chọn khung thời gian lập lịch"
          value={horizonPreset}
          onValueChange={val => setHorizonPreset(val as HorizonPreset)}
          className="h-7 w-auto min-w-[130px] border-border/70 bg-muted/40 px-2 text-xs"
          options={[
            { value: 'today', label: 'Hôm nay' },
            { value: 'tomorrow', label: 'Ngày mai' },
            { value: '3days', label: '3 ngày tới' },
          ]}
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs text-muted-foreground"
        onClick={() => setDocsDrawerOpen(true)}
      >
        <StaticIcon name="upload" size={12} />
        <span>Tài liệu ({documents.length})</span>
      </Button>
    </>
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
        center={
          <div
            className="inline-flex gap-0.5 rounded-md border border-border bg-muted/60 p-0.5"
            role="tablist"
            aria-label="Chế độ Trợ lý"
          >
            {(
              [
                { id: 'studio', label: 'Lập kế hoạch tự động' },
                { id: 'rag_chat', label: 'Hỏi đáp tài liệu' },
              ] as const
            ).map(tabItem => {
              const selected = mode === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => startTransition(() => setMode(tabItem.id))}
                  className={cn(
                    'inline-flex h-7 items-center rounded-[5px] px-2.5 text-xs font-medium transition-colors cursor-pointer',
                    selected
                      ? 'border border-border bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'rag_chat' && (
              <>
                {threads.length > 0 && (
                  <AppSelect
                    ariaLabel="Chọn hội thoại"
                    value={activeThreadId ?? ''}
                    onValueChange={val => val && void selectThread(val)}
                    placeholder="Chọn hội thoại"
                    className="h-8 w-auto min-w-[150px] text-xs"
                    options={threads.map(t => ({ value: t.id, label: t.title }))}
                  />
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setActiveThreadId(undefined);
                    setMessages([]);
                  }}
                >
                  + Cuộc trò chuyện mới
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={() => setDocsDrawerOpen(true)}>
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

      {mode === 'studio' ? (
        <AgentStudioPanel
          projectId={selectedProjectId || null}
          onProjectChange={id => setSelectedProjectId(id)}
          horizonStart={horizon.start}
          horizonEnd={horizon.end}
          onNavigate={onNavigate}
          onNotice={onNotice}
          composerChips={contextChips}
        />
      ) : (
        <div className="flex flex-1 flex-col min-h-0">
          {/* Borderless Chat Stream */}
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <div className="mx-auto grid w-full max-w-3xl gap-5">
              {messages.length === 0 ? (
                <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/20 p-5">
                  <div className="flex shrink-0 flex-col items-center">
                    <MartenMascot size="sm" pose="happy" />
                    <MartenMeadowCluster className="-mt-1.5" />
                  </div>
                  <div className="grid gap-1">
                    <strong className="text-sm font-semibold text-foreground">
                      Hỏi Marten bất cứ điều gì về công việc hoặc tài liệu của bạn.
                    </strong>
                    <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
                      Ví dụ: &ldquo;Tóm tắt các điểm quan trọng trong tài liệu dự án và đề xuất bước làm tiếp theo.&rdquo;
                    </p>
                  </div>
                </div>
              ) : (
                messages.map(msg =>
                  msg.role === 'user' ? (
                    <article key={msg.id} className="ml-auto max-w-[78%] rounded-lg bg-muted px-3.5 py-2 text-[13px] text-foreground">
                      <p className="m-0 whitespace-pre-wrap">{msg.content}</p>
                    </article>
                  ) : (
                    <article key={msg.id} className="flex items-start gap-3">
                      <MartenMascot size="xs" pose="idle" className="mt-0.5 shrink-0" />
                      <div className="grid min-w-0 flex-1 gap-2.5">
                        <MarkdownRenderer content={msg.content} />
                        {msg.citations.length > 0 && (
                          <div className="flex flex-wrap gap-1.5" aria-label="Tài liệu đã tham khảo">
                            {msg.citations.map((c, idx) => (
                              <Badge key={`${c.documentId}-${idx}`} variant="outline">
                                [{idx + 1}] {c.title}
                              </Badge>
                            ))}
                          </div>
                        )}
                        {msg.suggestedActions.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {msg.suggestedActions.map((act, idx) => (
                              <Button
                                key={idx}
                                variant={act.kind === 'start_focus' ? 'default' : 'secondary'}
                                size="sm"
                                onClick={() => void handleAction(act)}
                              >
                                {act.kind === 'add_to_planner' ? (
                                  <span>+ Thêm vào lịch: {act.title}</span>
                                ) : (
                                  <>
                                    <StaticIcon name="play" size={12} />
                                    <span>Bắt đầu: {act.title}</span>
                                  </>
                                )}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ),
                )
              )}
            </div>
          </div>

          {/* Bottom Sticky Composer Dock */}
          <div className="shrink-0 border-t border-border bg-background px-4 py-3 sm:px-6">
            <form
              onSubmit={handleSend}
              className="mx-auto w-full max-w-3xl rounded-lg border border-input bg-background p-2 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15"
            >
              <Textarea
                rows={2}
                maxLength={4000}
                value={input}
                disabled={sending}
                aria-label="Nhập câu hỏi cho Marten"
                onChange={e => setInput(e.target.value)}
                placeholder="Nhập câu hỏi hoặc vướng mắc để Marten tra cứu tài liệu và gợi ý cách xử lý..."
                className="min-h-[56px] resize-none border-0 bg-transparent px-2 py-1 text-[13px] focus-visible:ring-0"
              />
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">{contextChips}</div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {input.length}/4000
                  </span>
                  <Button type="submit" size="sm" disabled={sending || !input.trim()}>
                    {sending ? 'Đang phân tích…' : 'Gửi câu hỏi'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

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
