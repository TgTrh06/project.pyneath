import { startTransition, useCallback, useEffect, useId, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { m } from 'motion/react';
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
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  Dialog,
  ErrorMessage,
  Input,
  Label,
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
  const projectSelectId = useId();
  const horizonSelectId = useId();

  const [mode, setMode] = useState<AssistantMode>('studio');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [horizonPreset, setHorizonPreset] = useState<HorizonPreset>('today');
  const [docsDialogOpen, setDocsDialogOpen] = useState(false);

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
      } else {
        const dur = (action.durationMinutes ?? 25) <= 10 ? 10 : (action.durationMinutes ?? 25) <= 25 ? 25 : 50;
        const { session } = await startSolo({ intention: action.title, durationMinutes: dur }, newRequestKey());
        onNotice(`Đang mở phiên tập trung cho "${action.title}".`);
        onSession(session.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực thi thao tác gợi ý.');
    }
  }

  return (
    <section className="grid gap-4" aria-labelledby="assistant-heading">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <h1 id="assistant-heading" className="m-0 text-2xl font-bold tracking-tight">
          Trợ lý Marten
        </h1>

        <div
          className="relative inline-flex gap-1 rounded-xl border border-border bg-secondary p-1"
          role="tablist"
          aria-label="Chế độ Trợ lý"
        >
          {(
            [
              { id: 'studio', label: 'Lập kế hoạch tự động', icon: 'sparkle' as const },
              { id: 'rag_chat', label: 'Hỏi đáp tài liệu', icon: 'assistant' as const },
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
                  'relative z-10 inline-flex min-h-9 items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  selected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {selected && (
                  <m.span
                    layoutId="studio-mode-pill"
                    className="absolute inset-0 -z-10 rounded-lg border border-border bg-background shadow-xs"
                    transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-2">
                  <StaticIcon name={tabItem.icon} size={15} />
                  <span>{tabItem.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-3 border-b border-border pb-3.5">
        <div className="grid min-w-[190px] flex-1 gap-1.5">
          <Label htmlFor={projectSelectId} className="text-xs text-muted-foreground">
            Dự án
          </Label>
          <AppSelect
            id={projectSelectId}
            value={selectedProjectId}
            onValueChange={setSelectedProjectId}
            options={[
              { value: '', label: 'Toàn bộ sổ dự án' },
              ...projects.map(proj => ({ value: proj.id, label: proj.title })),
            ]}
          />
        </div>

        <div className="grid min-w-[190px] flex-1 gap-1.5">
          <Label htmlFor={horizonSelectId} className="text-xs text-muted-foreground">
            Khung thời gian
          </Label>
          <AppSelect
            id={horizonSelectId}
            value={horizonPreset}
            onValueChange={val => setHorizonPreset(val as HorizonPreset)}
            options={[
              { value: 'today', label: 'Hôm nay (08:00–22:00 UTC)' },
              { value: 'tomorrow', label: 'Ngày mai (08:00–22:00 UTC)' },
              { value: '3days', label: '3 ngày tới' },
            ]}
          />
        </div>

        <Button variant="secondary" onClick={() => setDocsDialogOpen(true)}>
          <StaticIcon name="upload" size={16} />
          <span>Tài liệu đính kèm ({documents.length})</span>
        </Button>
      </div>

      <ErrorMessage message={error} retry={loadWorkspace} />

      <div className="grid min-w-0 gap-3.5">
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-center gap-3">
                <MartenMascot size="sm" pose={sending ? 'thinking' : 'idle'} />
                <div>
                  <strong className="text-sm font-bold">Marten · Hỏi đáp tài liệu dự án</strong>
                  <p className="m-0 text-xs text-muted-foreground">
                    {sending ? 'Đang tìm thông tin từ tài liệu của bạn…' : 'Trả lời kèm trích dẫn từ tài liệu đính kèm'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {threads.length > 0 && (
                  <AppSelect
                    ariaLabel="Chọn hội thoại"
                    value={activeThreadId ?? ''}
                    onValueChange={val => val && void selectThread(val)}
                    placeholder="Chọn hội thoại"
                    className="min-w-[180px]"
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
              </div>
            </div>

            <div className="grid max-h-[540px] gap-3.5 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <Card className="flex items-center gap-3.5 p-5">
                  <MartenMascot size="md" pose="happy" />
                  <div>
                    <strong className="text-sm font-semibold">
                      Hỏi Marten bất cứ điều gì về công việc hoặc tài liệu của bạn.
                    </strong>
                    <p className="mt-1 mb-0 text-xs text-muted-foreground">
                      Ví dụ: "Tóm tắt các điểm quan trọng trong tài liệu dự án và đề xuất bước làm tiếp theo."
                    </p>
                  </div>
                </Card>
              ) : (
                messages.map(msg => (
                  <article
                    key={msg.id}
                    className={cn(
                      'grid gap-2.5 rounded-2xl border p-4',
                      msg.role === 'user'
                        ? 'border-input bg-secondary'
                        : 'border-border bg-card',
                    )}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      {msg.role === 'user' ? 'Bạn' : 'Marten'}
                    </span>
                    {msg.role === 'assistant' ? (
                      <MarkdownRenderer content={msg.content} />
                    ) : (
                      <p className="m-0 whitespace-pre-wrap text-sm">{msg.content}</p>
                    )}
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
                                <StaticIcon name="play" size={14} />
                                <span>Bắt đầu: {act.title}</span>
                              </>
                            )}
                          </Button>
                        ))}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>

            <form className="grid gap-2.5 border-t border-border pt-3" onSubmit={handleSend}>
              <Textarea
                rows={3}
                maxLength={4000}
                value={input}
                disabled={sending}
                onChange={e => setInput(e.target.value)}
                placeholder="Nhập câu hỏi hoặc vướng mắc để Marten tra cứu tài liệu và gợi ý cách xử lý..."
              />
              <div className="flex items-center justify-between gap-2.5">
                <span className="text-xs text-muted-foreground tabular-nums">{input.length}/4000</span>
                <Button type="submit" disabled={sending || !input.trim()}>
                  {sending ? 'Đang phân tích…' : 'Gửi câu hỏi'}
                </Button>
              </div>
            </form>
          </>
        )}
      </div>

      {docsDialogOpen && (
        <Dialog title={`Tài liệu đính kèm (${documents.length})`} onClose={() => !busyDoc && setDocsDialogOpen(false)}>
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground shadow-xs hover:bg-secondary">
                <StaticIcon name="upload" size={16} />
                <span>{busyDoc ? 'Đang xử lý tệp…' : 'Tải PDF / DOCX / MD lên'}</span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.doc,.docx"
                  disabled={busyDoc}
                  onChange={e => void handleFileUpload(e)}
                  className="sr-only"
                />
              </label>

              <Button variant="secondary" size="sm" disabled={busyDoc} onClick={() => void handleSyncInternal()}>
                <AnimatedActionIcon name="refresh2" size={15} />
                <span>Đồng bộ ghi chú</span>
              </Button>
            </div>

            <form onSubmit={handleAddNote} className="grid gap-2">
              <Input
                maxLength={160}
                value={noteTitle}
                onChange={e => setNoteTitle(e.target.value)}
                placeholder="Tiêu đề ghi chú ngữ cảnh..."
              />
              <Textarea
                rows={2}
                maxLength={50000}
                value={noteContent}
                onChange={e => setNoteContent(e.target.value)}
                placeholder="Dán nội dung đặc tả, tài liệu hoặc ghi chú..."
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
              <p className="m-0 text-sm text-muted-foreground">Chưa có tài liệu nào được đính kèm.</p>
            ) : (
              <ul className="m-0 grid max-h-64 gap-2 overflow-y-auto list-none p-0">
                {documents.map(doc => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <strong className="block truncate text-sm font-semibold">{doc.title}</strong>
                      <span className="text-muted-foreground">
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
                      <AnimatedActionIcon name="trash2" size={15} />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog>
      )}

      {confirmDeleteDoc && (
        <Dialog title={`Xóa "${confirmDeleteDoc.title}"?`} onClose={() => !busyDoc && setConfirmDeleteDoc(null)}>
          <p className="m-0 text-sm text-muted-foreground">Tài liệu này sẽ bị xóa khỏi kho tri thức của bạn.</p>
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
