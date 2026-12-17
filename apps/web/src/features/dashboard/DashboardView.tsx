import { startTransition, useEffect, useState } from 'react';
import type { PomodoroTelemetry } from '@pyneath/contracts';
import { listTelemetry } from '../../shared/api/clients/projects';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { CalibrationCharts } from './CalibrationCharts';
import { StudyDashboard } from './StudyDashboard';

type DashboardTab = 'insights' | 'history';

export function DashboardView({
  onContinue,
  onSession,
}: {
  onContinue: () => void;
  onSession: (id: string) => void;
}) {
  const [tab, setTab] = useState<DashboardTab>('insights');
  const [telemetry, setTelemetry] = useState<PomodoroTelemetry[]>([]);

  useEffect(() => {
    let active = true;
    void listTelemetry(500)
      .then(res => {
        if (active && Array.isArray(res.telemetry)) setTelemetry(res.telemetry);
      })
      .catch(() => {
        // Cold-start empty curve fallback
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="dashboard-heading">
      <WorkspaceHeader
        icon="dashboard"
        title="Nhìn lại"
        headingId="dashboard-heading"
        guide={{
          summary: 'Tổng hợp nhịp tập trung thực tế của bạn theo ngày, khung giờ tỉnh táo nhất và mức chênh giữa thời gian dự kiến so với thực tế.',
          steps: [
            'Xem biểu đồ cường độ tập trung để nhận ra khung giờ làm việc hiệu quả.',
            'Mở bảng theo nhóm việc để biết loại việc nào thường kéo dài hơn dự kiến.',
            'Chuyển sang tab Nhật ký phiên để xem lại lịch sử các chặng Pomodoro đã hoàn thành.',
          ],
          tip: 'Mẹo: Càng chạy nhiều phiên tập trung, ước lượng thời lượng công việc cho bạn sẽ càng sát.',
        }}
        badge={<Badge variant="secondary">{telemetry.length} phiên</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex gap-0.5 rounded-[2px] border border-border bg-muted/60 p-0.5"
              role="tablist"
              aria-label="Góc nhìn tổng kết"
            >
              {(
                [
                  { id: 'insights', label: 'Nhịp tập trung & Ước lượng' },
                  { id: 'history', label: 'Nhật ký phiên' },
                ] as const
              ).map(tabItem => {
                const selected = tab === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => startTransition(() => setTab(tabItem.id))}
                    className={cn(
                      'inline-flex h-7 items-center rounded-[2px] px-2.5 text-xs font-medium transition-colors cursor-pointer',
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
            <Button variant="secondary" size="sm" onClick={onContinue}>
              Về Hôm nay
            </Button>
          </div>
        }
      />

      <div className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 sm:px-6">
        {tab === 'insights' ? (
          <CalibrationCharts telemetry={telemetry} />
        ) : (
          <StudyDashboard onContinue={onContinue} onSession={onSession} />
        )}
      </div>
    </section>
  );
}
