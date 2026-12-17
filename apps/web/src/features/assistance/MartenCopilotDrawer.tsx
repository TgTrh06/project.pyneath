import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { ChatMessage, Project } from '@pyneath/contracts';
import { listProjects } from '../../shared/api/clients/projects';
import { listChatMessages, listChatThreads, listRagDocuments, type ChatReplyPayload } from '../../shared/api/clients/rag';
import { Button, Sheet } from '../../shared/components/ui';
import { MartenChatThread } from './MartenChatThread';

export function MartenCopilotDrawer({
  open,
  onClose,
  onExpandFull,
  onNavigate,
  onSession,
  onNotice,
}: {
  open: boolean;
  onClose: () => void;
  onExpandFull: () => void;
  onNavigate: (view: string) => void;
  onSession: (id: string) => void;
  onNotice: (text: string) => void;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [threadId, setThreadId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [docCount, setDocCount] = useState(0);
  const initializedThreadRef = useRef(false);

  const loadContext = useCallback(async () => {
    try {
      const [projRes, threadRes, docRes] = await Promise.all([
        listProjects().catch(() => ({ projects: [] as Project[] })),
        listChatThreads().catch(() => ({ threads: [] })),
        listRagDocuments().catch(() => ({ documents: [] })),
      ]);
      setProjects(Array.isArray(projRes.projects) ? projRes.projects.filter(p => p.status !== 'archived') : []);
      setDocCount(Array.isArray(docRes.documents) ? docRes.documents.length : 0);
      const firstThread = Array.isArray(threadRes.threads) ? threadRes.threads[0] : undefined;
      if (!initializedThreadRef.current) {
        initializedThreadRef.current = true;
        if (firstThread) {
          setThreadId(firstThread.id);
          const msgRes = await listChatMessages(firstThread.id).catch(() => ({ messages: [] as ChatMessage[] }));
          setMessages(Array.isArray(msgRes.messages) ? msgRes.messages : []);
        }
      }
    } catch {
      // Non-fatal in quick copilot mode
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadContext();
  }, [open, loadContext]);

  const handleMessagesUpdated = (payload: ChatReplyPayload) => {
    setThreadId(payload.thread.id);
    setMessages(prev => [...prev, payload.userMessage, payload.assistantMessage]);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Hỏi Marten"
      description="Trò chuyện nhanh hoặc nhờ sắp xếp lịch ngay cạnh không gian làm việc"
    >
      <div className="flex h-[calc(100dvh-132px)] min-h-[420px] flex-col gap-2">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
          <button
            type="button"
            onClick={() => {
              initializedThreadRef.current = true;
              setThreadId(undefined);
              setMessages([]);
            }}
            className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            + Cuộc trò chuyện mới
          </button>
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onExpandFull}>
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mở toàn màn hình</span>
          </Button>
        </div>

        <MartenChatThread
          compact
          threadId={threadId}
          messages={messages}
          onMessagesUpdated={handleMessagesUpdated}
          projects={projects}
          selectedProjectId={selectedProjectId}
          onProjectChange={setSelectedProjectId}
          documentCount={docCount}
          onOpenDocs={onExpandFull}
          onNavigate={v => {
            onClose();
            onNavigate(v);
          }}
          onSession={id => {
            onClose();
            onSession(id);
          }}
          onNotice={onNotice}
        />
      </div>
    </Sheet>
  );
}
