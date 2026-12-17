import { useState } from 'react';
import { BookOpen, CalendarClock, Sparkles, Timer } from 'lucide-react';
import { seedDemoWorkspace } from '../../shared/api/clients/pilot';
import { PixelCornerTicks, PixelGrassCtaAccent } from '../../shared/components/botanical/PineGrassAccents';
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';

const QUICKSTART_DISMISSED_KEY = 'pyneath:quickstart-dismissed';

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(QUICKSTART_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function QuickStartCard({
  hasProjects,
  hasTasks,
  hasBlocks,
  onOpenProjects,
  onOpenAssistant,
  onFocusQuickInput,
  onSeeded,
  onNotice,
}: {
  hasProjects: boolean;
  hasTasks: boolean;
  hasBlocks: boolean;
  onOpenProjects: () => void;
  onOpenAssistant: () => void;
  onFocusQuickInput: () => void;
  onSeeded: () => Promise<void>;
  onNotice: (text: string) => void;
}) {
  const [dismissed, setDismissed] = useState(readDismissed);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState('');

  if (dismissed || (hasProjects && hasTasks)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(QUICKSTART_DISMISSED_KEY, '1');
    } catch {
      // Non-fatal in private mode
    }
  };

  const handleCreateSample = async () => {
    setSeeding(true);
    setSeedError('');
    try {
      await seedDemoWorkspace();
      await onSeeded();
      onNotice('Đã tạo sẵn dự án và thói quen mẫu — bạn có thể chỉnh sửa hoặc xóa bất kỳ lúc nào.');
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : 'Chưa thể khởi tạo dữ liệu mẫu. Bạn thử lại nhé.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section
      aria-label="Hướng dẫn bắt đầu nhanh với Pyneath"
      className="relative grid gap-3 rounded-[2px] border border-primary/30 bg-card px-4 py-3.5"
    >
      <PixelCornerTicks />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-primary">
              Bắt đầu nhanh trong 3 bước
            </h2>
            <Badge variant="secondary">Làm quen Pyneath</Badge>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted-foreground">
            Nếu bạn mới dùng lần đầu, có thể bấm tạo nhanh một bộ dự án &amp; thói quen mẫu để trải nghiệm ngay mọi màn hình, hoặc tự bắt đầu theo 3 bước bên dưới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasProjects && (
            <Button
              type="button"
              size="sm"
              disabled={seeding}
              onClick={() => void handleCreateSample()}
              className="group relative overflow-visible"
            >
              <PixelGrassCtaAccent />
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{seeding ? 'Đang khởi tạo…' : 'Tạo dự án & thói quen mẫu để thử ngay'}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className="h-8 px-2.5 text-xs text-muted-foreground"
          >
            Ẩn hướng dẫn
          </Button>
        </div>
      </div>

      <ErrorMessage message={seedError} />

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="grid gap-2 rounded-[2px] border border-border/80 bg-background/75 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>1. Lưu dự án &amp; tài liệu</span>
            </span>
            {hasProjects && <Badge variant="secondary">Đã có</Badge>}
          </div>
          <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
            Tạo dự án, liệt kê đầu việc hoặc tải PDF/DOCX/MD để Marten có ngữ cảnh hỗ trợ bạn.
          </p>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={onOpenProjects}>
              Mở Sổ dự án
            </Button>
          </div>
        </div>

        <div className="grid gap-2 rounded-[2px] border border-border/80 bg-background/75 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <CalendarClock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>2. Hỏi Marten hoặc xếp lịch</span>
            </span>
            {hasBlocks && <Badge variant="secondary">Đã có lịch</Badge>}
          </div>
          <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
            Nhắn tự nhiên để hỏi đáp, tóm tắt tài liệu đã tải hoặc nhờ sắp xếp lịch không đè thói quen.
          </p>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={onOpenAssistant}>
              Mở Trợ lý Marten
            </Button>
          </div>
        </div>

        <div className="grid gap-2 rounded-[2px] border border-border/80 bg-background/75 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Timer className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>3. Bắt đầu 1 phiên tập trung</span>
            </span>
          </div>
          <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
            Gõ một việc muốn làm ở khung bên dưới, chọn 25 phút và bật đồng hồ giữ nhịp.
          </p>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={onFocusQuickInput}>
              Nhập việc ngay
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
