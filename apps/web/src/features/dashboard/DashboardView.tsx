import { startTransition, useEffect, useState } from 'react';
import { m } from 'motion/react';
import type { PomodoroTelemetry } from '@pyneath/contracts';
import { listTelemetry } from '../../shared/api/clients/projects';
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
    <section className="grid w-full min-w-0 gap-4" aria-labelledby="dashboard-heading">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <h1 id="dashboard-heading" className="m-0 text-2xl font-bold tracking-tight">
            Nhìn lại
          </h1>
          <Badge variant="secondary">{telemetry.length} phiên</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="relative inline-flex flex-wrap gap-1 rounded-xl border border-border bg-secondary p-1"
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
                    'relative z-10 min-h-8 rounded-lg px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    selected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {selected && (
                    <m.span
                      layoutId="dashboard-tab-pill"
                      className="absolute inset-0 -z-10 rounded-lg border border-border bg-background shadow-xs"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tabItem.label}</span>
                </button>
              );
            })}
          </div>
          <Button onClick={onContinue}>Về Hôm nay</Button>
        </div>
      </header>

      {tab === 'insights' ? (
        <CalibrationCharts telemetry={telemetry} />
      ) : (
        <StudyDashboard onContinue={onContinue} onSession={onSession} />
      )}
    </section>
  );
}
