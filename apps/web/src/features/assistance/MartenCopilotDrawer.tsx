import { useEffect } from 'react';
import { Maximize2 } from 'lucide-react';
import { Button, Sheet } from '../../shared/components/ui';
import { MartenChatThread } from './MartenChatThread';
import {
  setMartenProjectId,
  startNewMartenThread,
  syncMartenWorkspace,
  useMartenSession,
} from './martenSessionStore';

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
  const session = useMartenSession();

  useEffect(() => {
    if (!open) return;
    void syncMartenWorkspace();
  }, [open, session.selectedProjectId]);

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
            onClick={() => startNewMartenThread()}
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
          threadId={session.activeThreadId}
          messages={session.messages}
          projects={session.projects}
          selectedProjectId={session.selectedProjectId}
          onProjectChange={setMartenProjectId}
          documents={session.documents}
          documentCount={session.documents.length}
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
