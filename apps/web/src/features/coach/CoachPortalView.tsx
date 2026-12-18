import { useCallback, useEffect, useState } from 'react';
import type { CoachOverview, CoachPuzzleView } from '@pyneath/contracts';
import { getCoachOverview, listCoachPuzzles } from '../../shared/api/clients/chess';
import type { AuthSession } from '../../shared/auth/auth';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { CoachBenchmarkTab } from './CoachBenchmarkTab';
import { CoachHitlTab } from './CoachHitlTab';
import { CoachOverviewTab } from './CoachOverviewTab';
import { CoachPuzzleBankTab } from './CoachPuzzleBankTab';

type CoachTab = 'overview' | 'puzzles' | 'hitl' | 'benchmarks';

export function CoachPortalView({
  session,
  onNotice,
  onRedirectLearner,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
  onRedirectLearner?: () => void;
}) {
  const isCoach = session.role === 'instructor' || session.role === 'admin';
  const [tab, setTab] = useState<CoachTab>('overview');
  const [overview, setOverview] = useState<CoachOverview | null>(null);
  const [puzzles, setPuzzles] = useState<CoachPuzzleView[]>([]);
  const [loading, setLoading] = useState(isCoach);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isCoach && onRedirectLearner) {
      onRedirectLearner();
    }
  }, [isCoach, onRedirectLearner]);

  const loadCoachData = useCallback(async () => {
    if (!isCoach) return;
    setLoading(true);
    setError('');
    try {
      const [ov, puz] = await Promise.all([getCoachOverview(), listCoachPuzzles()]);
      setOverview(ov);
      setPuzzles(puz.puzzles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu Huấn luyện viên.');
    } finally {
      setLoading(false);
    }
  }, [isCoach]);

  useEffect(() => {
    void loadCoachData();
  }, [loadCoachData]);

  if (!isCoach) {
    return (
      <section className="flex min-w-0 flex-1 flex-col items-center justify-center p-6 text-center">
        <p className="m-0 text-sm text-muted-foreground">Đang chuyển hướng về trang Hôm nay…</p>
        <Button type="button" size="sm" onClick={onRedirectLearner} className="mt-3">
          Về Hôm nay
        </Button>
      </section>
    );
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="coach-heading">
      <WorkspaceHeader
        icon="shield"
        title="Bảng điều khiển Huấn luyện viên"
        headingId="coach-heading"
        badge={
          <Badge variant="secondary" className="font-mono text-[10px]">
            RBAC · {session.role}
          </Badge>
        }
      />

      <div className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-5">
        {error && (
          <div className="mb-4">
            <ErrorMessage message={error} retry={() => void loadCoachData()} />
          </div>
        )}

        {/* Top KPI Strip */}
        {overview && (
          <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: 'Tổng lượt huấn luyện', value: String(overview.totalTurns) },
              { label: 'Tỉ lệ Zero-Leak', value: `${(overview.zeroLeakRate * 100).toFixed(1)}%` },
              { label: 'Chặn Prompt Injection', value: `${(overview.injectionBlockRate * 100).toFixed(1)}%` },
              { label: 'Học viên theo dõi', value: String(overview.learners.length) },
            ].map(kpi => (
              <div key={kpi.label} className="rounded-[2px] border border-border bg-card px-3.5 py-2.5">
                <span className="block font-mono text-[10px] text-muted-foreground uppercase">{kpi.label}</span>
                <span className="mt-0.5 block font-mono text-lg font-bold text-primary tabular-nums">{kpi.value}</span>
              </div>
            ))}
          </div>
        )}

        {/* 4 Coach Tabs */}
        <div
          className="mb-4 flex flex-wrap gap-1.5 rounded-[2px] border border-border bg-muted/50 p-1"
          role="tablist"
          aria-label="Các mục Huấn luyện viên"
        >
          {(
            [
              { id: 'overview', label: '1. Tổng quan học viên' },
              { id: 'puzzles', label: '2. Kho thế cờ & Lộ trình' },
              { id: 'hitl', label: '3. Phản hồi học viên' },
              { id: 'benchmarks', label: '4. Phòng Kiểm định AI' },
            ] as const
          ).map(item => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`coach-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={cn(
                  'h-8 cursor-pointer rounded-[2px] px-3 text-xs font-semibold transition-colors',
                  active
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {loading && tab !== 'benchmarks' ? (
          <div className="h-[360px] animate-pulse rounded-[2px] border border-border bg-card/60" />
        ) : (
          <div className="min-w-0">
            {tab === 'overview' && overview && <CoachOverviewTab overview={overview} />}
            {tab === 'puzzles' && overview && (
              <CoachPuzzleBankTab
                skills={overview.skills}
                puzzles={puzzles}
                onPuzzlesChanged={async () => {
                  const fresh = await listCoachPuzzles();
                  setPuzzles(fresh.puzzles);
                }}
                onNotice={onNotice}
              />
            )}
            {tab === 'hitl' && overview && <CoachHitlTab audits={overview.recentAudits} onNotice={onNotice} />}
            {tab === 'benchmarks' && <CoachBenchmarkTab onNotice={onNotice} />}
          </div>
        )}
      </div>
    </section>
  );
}
