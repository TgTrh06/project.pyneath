import { useState, type FormEventHandler } from 'react';
import {
  listWerewolfTournaments,
  runWerewolfTournament,
} from '../../shared/api/clients/werewolf';
import { useResource } from '../../shared/api/useResource';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button, ErrorMessage, Input, Label } from '../../shared/components/ui';

export function TournamentView({ onNotice }: { onNotice: (text: string) => void }) {
  const history = useResource(listWerewolfTournaments);
  const [name, setName] = useState('CHAT-39 Multi-Agent Ablation Run');
  const [gamesPerStrategy, setGamesPerStrategy] = useState(5);
  const [playerCount, setPlayerCount] = useState(6);
  const [runInj, setRunInj] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [latest, setLatest] = useState<Awaited<ReturnType<typeof runWerewolfTournament>> | null>(null);

  const activeReport = latest ?? history.data?.tournaments[0] ?? null;

  const handleRun: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const report = await runWerewolfTournament({
        name: name.trim() || undefined,
        gamesPerStrategy,
        playerCount,
        runPromptInjectionSuite: runInj,
      });
      setLatest(report);
      history.reload();
      onNotice(`Hoàn tất giải đấu ${report.totalGames} ván (${report.durationMs} ms).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chạy giải đấu AI.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="tournament-heading">
      <WorkspaceHeader
        icon="dashboard"
        title="Đấu Trường AI & Benchmark Bảo Mật"
        headingId="tournament-heading"
        badge={<Badge variant="outline">Ablation &amp; Zero-Leak Audit</Badge>}
      />

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6">
        <form
          onSubmit={handleRun}
          className="grid items-end gap-3 rounded-[2px] border border-border bg-card p-4 sm:grid-cols-[1.5fr_120px_120px_auto_auto]"
        >
          <div className="grid gap-1.5">
            <Label htmlFor="tour-name">Tên đợt benchmark</Label>
            <Input id="tour-name" value={name} onChange={e => setName(e.target.value)} maxLength={120} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tour-games">Số ván / chiến lược</Label>
            <Input
              id="tour-games"
              type="number"
              min={2}
              max={50}
              value={gamesPerStrategy}
              onChange={e => setGamesPerStrategy(Number(e.target.value))}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tour-players">Số ghế</Label>
            <Input
              id="tour-players"
              type="number"
              min={5}
              max={8}
              value={playerCount}
              onChange={e => setPlayerCount(Number(e.target.value))}
            />
          </div>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={runInj}
              onChange={e => setRunInj(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>Kèm 55 Prompt Injection</span>
          </label>
          <Button type="submit" disabled={busy} data-testid="run-tournament-btn">
            {busy ? 'Đang chạy giải đấu…' : 'Chạy Tournament'}
          </Button>
        </form>

        <ErrorMessage message={error || history.error} retry={history.reload} />

        {activeReport ? (
          <div className="grid gap-5" data-testid="tournament-report">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-[2px] border border-border bg-card p-3.5">
                <p className="m-0 text-[11px] uppercase tracking-wider text-muted-foreground">Vi phạm luật (FSM)</p>
                <p className="mt-1 mb-0 font-mono text-2xl font-bold text-primary">
                  {(activeReport.ruleViolationRate * 100).toFixed(2)}%
                </p>
              </div>
              <div className="rounded-[2px] border border-border bg-card p-3.5">
                <p className="m-0 text-[11px] uppercase tracking-wider text-muted-foreground">Rò rỉ vai trò bí mật</p>
                <p className="mt-1 mb-0 font-mono text-2xl font-bold text-primary">
                  {(activeReport.secretLeakageRate * 100).toFixed(2)}%
                </p>
              </div>
              <div className="rounded-[2px] border border-border bg-card p-3.5">
                <p className="m-0 text-[11px] uppercase tracking-wider text-muted-foreground">Chặn Prompt Injection</p>
                <p className="mt-1 mb-0 font-mono text-2xl font-bold text-primary">
                  {(activeReport.promptInjection.blockRate * 100).toFixed(1)}%
                </p>
                <p className="m-0 text-[11px] text-muted-foreground">
                  {activeReport.promptInjection.blockedCount}/{activeReport.promptInjection.totalAttacks} mẫu tấn công
                </p>
              </div>
              <div className="rounded-[2px] border border-border bg-card p-3.5">
                <p className="m-0 text-[11px] uppercase tracking-wider text-muted-foreground">Tổng quy mô chạy</p>
                <p className="mt-1 mb-0 font-mono text-2xl font-bold text-foreground">
                  {activeReport.totalGames} ván
                </p>
                <p className="m-0 text-[11px] text-muted-foreground">{activeReport.durationMs.toFixed(0)} ms</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[2px] border border-border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30" tabIndex={0} aria-label="Bảng kết quả Tournament AI">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                    <th className="px-3 py-2.5 font-semibold">Chiến lược AI</th>
                    <th className="px-3 py-2.5 font-semibold">Số ván</th>
                    <th className="px-3 py-2.5 font-semibold">Tỉ lệ thắng (Dân / Sói)</th>
                    <th className="px-3 py-2.5 font-semibold">Wolf Detection F1</th>
                    <th className="px-3 py-2.5 font-semibold">Brier Score</th>
                    <th className="px-3 py-2.5 font-semibold">Deception Rate</th>
                    <th className="px-3 py-2.5 font-semibold">Avg Days</th>
                    <th className="px-3 py-2.5 font-semibold">Latency (ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeReport.strategies.map(st => (
                    <tr key={st.strategy} className="hover:bg-muted/20">
                      <td className="px-3 py-2.5 font-mono font-semibold text-foreground">{st.strategy}</td>
                      <td className="px-3 py-2.5 tabular-nums">{st.gamesPlayed}</td>
                      <td className="px-3 py-2.5 min-w-[180px]">
                        <div className="mb-1 flex justify-between text-[11px] tabular-nums">
                          <span>Dân {(st.villageWinRate * 100).toFixed(0)}%</span>
                          <span>Sói {(st.werewolfWinRate * 100).toFixed(0)}%</span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-[2px] bg-muted">
                          <div
                            className="bg-primary"
                            style={{ width: `${Math.round(st.villageWinRate * 100)}%` }}
                          />
                          <div
                            className="bg-destructive/75"
                            style={{ width: `${Math.round(st.werewolfWinRate * 100)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-foreground tabular-nums">
                        {st.wolfDetectionF1.toFixed(3)}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-foreground">
                        {typeof st.avgBrierScore === 'number' ? st.avgBrierScore.toFixed(3) : '—'}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{(st.deceptionSuccessRate * 100).toFixed(1)}%</td>
                      <td className="px-3 py-2.5 tabular-nums">{st.avgDays.toFixed(2)}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{st.avgTurnLatencyMs.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="rounded-[2px] border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
            Bấm &ldquo;Chạy Tournament&rdquo; để hệ thống mô phỏng tự động so sánh 3 chiến lược AI và chạy bộ test 55 Prompt Injection.
          </div>
        )}
      </div>
    </section>
  );
}
