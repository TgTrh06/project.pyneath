import { useCallback, useEffect, useState } from 'react';
import type { InstructorOverview, InstructorProblemView } from '@pyneath/contracts';
import { getInstructorOverview, listInstructorProblems } from '../../shared/api/clients/socratic';
import { demoLogin, type AuthSession } from '../../shared/auth/auth';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { GuardrailAuditLog } from './GuardrailAuditLog';
import { MasteryHeatmap } from './MasteryHeatmap';
import { MisconceptionAnalytics } from './MisconceptionAnalytics';
import { ProblemCrudHitl } from './ProblemCrudHitl';

type InstructorTab = 'heatmap' | 'misconceptions' | 'audits' | 'crud';

export function InstructorView({
  session,
  onNotice,
  onNavigateStudio,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
  onNavigateStudio: (sessionId?: string) => void;
}) {
  const isInstructor = session.role === 'instructor' || session.role === 'admin';
  const [tab, setTab] = useState<InstructorTab>('heatmap');
  const [overview, setOverview] = useState<InstructorOverview | null>(null);
  const [problems, setProblems] = useState<InstructorProblemView[]>([]);
  const [loading, setLoading] = useState(isInstructor);
  const [error, setError] = useState('');
  const [switchingDemo, setSwitchingDemo] = useState(false);
  const [inspectSessionId, setInspectSessionId] = useState<string | null>(null);

  const loadInstructorData = useCallback(async () => {
    if (!isInstructor) return;
    setLoading(true);
    setError('');
    try {
      const [ov, probs] = await Promise.all([getInstructorOverview(), listInstructorProblems()]);
      setOverview(ov);
      setProblems(probs.problems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu Giảng viên.');
    } finally {
      setLoading(false);
    }
  }, [isInstructor]);

  useEffect(() => {
    void loadInstructorData();
  }, [loadInstructorData]);

  const handleSwitchDemoInstructor = async () => {
    if (switchingDemo) return;
    setSwitchingDemo(true);
    try {
      await demoLogin('instructor');
      onNotice('Đã chuyển sang tài khoản Demo Giảng Viên.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể chuyển sang Demo Giảng Viên.');
    } finally {
      setSwitchingDemo(false);
    }
  };

  if (!isInstructor) {
    return (
      <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="instructor-rbac-heading">
        <WorkspaceHeader icon="shield" title="Bảng điều khiển Giảng viên" headingId="instructor-rbac-heading" />
        <div className="mx-auto my-auto grid max-w-lg justify-items-center gap-4 px-4 py-12 text-center">
          <MartenMascot size="md" pose="guardrail" />
          <div className="grid gap-1.5">
            <Badge variant="secondary" className="mx-auto font-mono text-[10px]">
              RBAC Protected · Yêu cầu vai trò Giảng viên
            </Badge>
            <h2 className="m-0 text-lg font-semibold text-foreground">
              Khu vực dành riêng cho Giảng viên &amp; Giám sát học thuật
            </h2>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground">
              Tài khoản hiện tại (<strong className="font-mono text-foreground">{session.email}</strong>) đang mang quyền Sinh viên nên bị chặn xem đáp án chuẩn và dữ liệu toàn lớp (Zero-Leak RBAC).
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button
              type="button"
              size="sm"
              data-testid="switch-demo-instructor-btn"
              disabled={switchingDemo}
              onClick={() => void handleSwitchDemoInstructor()}
              className="h-9 gap-1.5 rounded-[2px] px-4 text-xs font-semibold"
            >
              <StaticIcon name="shield" size={14} />
              <span>{switchingDemo ? 'Đang chuyển…' : 'Chuyển sang Demo Giảng Viên'}</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onNavigateStudio()} className="h-9 rounded-[2px] text-xs">
              Quay lại Studio Học Tập
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="instructor-heading">
      <WorkspaceHeader
        icon="shield"
        title="Bảng điều khiển Giảng viên"
        headingId="instructor-heading"
        badge={
          <Badge variant="secondary" className="font-mono text-[10px]">
            RBAC · {session.role}
          </Badge>
        }
      />

      <div className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-5">
        {error && (
          <div className="mb-4">
            <ErrorMessage message={error} retry={() => void loadInstructorData()} />
          </div>
        )}

        {/* Top KPI Strip */}
        {overview && (
          <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: 'Tổng lượt Socratic', value: String(overview.totalTurns) },
              { label: 'Tỉ lệ Zero-Leak', value: `${(overview.zeroLeakRate * 100).toFixed(1)}%` },
              { label: 'Chặn Prompt Injection', value: `${(overview.injectionBlockRate * 100).toFixed(1)}%` },
              { label: 'Sinh viên theo dõi', value: String(overview.learners.length) },
            ].map(kpi => (
              <div key={kpi.label} className="rounded-[2px] border border-border bg-card px-3.5 py-2.5">
                <span className="block font-mono text-[10px] text-muted-foreground uppercase">{kpi.label}</span>
                <span className="mt-0.5 block font-mono text-lg font-bold text-primary tabular-nums">{kpi.value}</span>
              </div>
            ))}
          </div>
        )}

        {/* 4 Crisp Tabs */}
        <div
          className="mb-4 flex flex-wrap gap-1.5 rounded-[2px] border border-border bg-muted/50 p-1"
          role="tablist"
          aria-label="Các mục phân tích Giảng viên"
        >
          {(
            [
              { id: 'heatmap', label: '1. Class Mastery Heatmap' },
              { id: 'misconceptions', label: '2. Misconception Analytics' },
              { id: 'audits', label: '3. Guardrail Audit Log' },
              { id: 'crud', label: '4. Problem CRUD & HITL' },
            ] as const
          ).map(item => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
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

        {loading ? (
          <div className="h-[360px] animate-pulse rounded-[2px] border border-border bg-card/60" />
        ) : overview ? (
          <div className="min-w-0">
            {tab === 'heatmap' && <MasteryHeatmap concepts={overview.concepts} learners={overview.learners} />}
            {tab === 'misconceptions' && <MisconceptionAnalytics stats={overview.misconceptionStats} />}
            {tab === 'audits' && (
              <GuardrailAuditLog
                audits={overview.recentAudits}
                onInspectSession={sid => {
                  setInspectSessionId(sid);
                  setTab('crud');
                }}
              />
            )}
            {tab === 'crud' && (
              <ProblemCrudHitl
                concepts={overview.concepts}
                problems={problems}
                initialSessionId={inspectSessionId}
                onProblemsChanged={async () => {
                  const fresh = await listInstructorProblems();
                  setProblems(fresh.problems);
                }}
                onNotice={onNotice}
              />
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
