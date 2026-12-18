import { useEffect, useState } from 'react';
import type { ChessLanguage, DiagnosticResult, GoalTrack, StudentPuzzleView, UciMove } from '@pyneath/contracts';
import { listChessPuzzles, submitDiagnostic, updateLearnerProfile } from '../../shared/api/clients/chess';
import { PixelChessBoard } from '../../shared/components/chess/PixelChessBoard';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const GOAL_TRACKS: Array<{ id: GoalTrack; title: string; desc: string }> = [
  {
    id: 'beginner_safety',
    title: 'An toàn quân & Không bỏ sót chiếu hết',
    desc: 'Phù hợp nếu bạn mới chơi hoặc hay bị mất quân oan trong trung cuộc.',
  },
  {
    id: 'tactical_vision',
    title: 'Nhìn nhanh đòn chiến thuật (Chĩa, Giằng, Xiên)',
    desc: 'Tăng khả năng phát hiện đòn phối hợp ghi điểm trong 1–2 nước.',
  },
  {
    id: 'opening_principles',
    title: 'Khai cuộc vững & Bảo vệ Vua sớm',
    desc: 'Kiểm soát trung tâm, phát triển quân đều và nhập thành đúng lúc.',
  },
  {
    id: 'endgame_mastery',
    title: 'Tàn cuộc chuẩn & Tính biến sâu',
    desc: 'Chuyển hóa ưu thế tốt thông, đối vua và chiếu hết chính xác.',
  },
];

const DAILY_TARGETS = [3, 5, 10] as const;

export function OnboardingView({
  onCompleted,
  onNotice,
}: {
  onCompleted: () => void;
  onNotice: (text: string) => void;
}) {
  const [goalTrack, setGoalTrack] = useState<GoalTrack>('tactical_vision');
  const [dailyGoalPuzzles, setDailyGoalPuzzles] = useState<number>(5);
  const [preferredLanguage, setPreferredLanguage] = useState<ChessLanguage>('vi');
  const [step, setStep] = useState<'preferences' | 'placement' | 'result'>('preferences');

  const [placementPuzzles, setPlacementPuzzles] = useState<StudentPuzzleView[]>([]);
  const [placementIdx, setPlacementIdx] = useState(0);
  const [answers, setAnswers] = useState<Array<{ puzzleId: string; moveUci: UciMove }>>([]);
  const [diagnosticResult, setDiagnosticResult] = useState<DiagnosticResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void listChessPuzzles()
      .then(res => {
        const picked: StudentPuzzleView[] = [];
        const foundational = res.puzzles.find(p => p.difficulty === 'foundational');
        const intermediate = res.puzzles.find(p => p.difficulty === 'intermediate');
        const advanced = res.puzzles.find(p => p.difficulty === 'advanced');
        if (foundational) picked.push(foundational);
        if (intermediate && intermediate.id !== foundational?.id) picked.push(intermediate);
        if (advanced && advanced.id !== intermediate?.id) picked.push(advanced);
        for (const p of res.puzzles) {
          if (picked.length >= 3) break;
          if (!picked.some(x => x.id === p.id)) picked.push(p);
        }
        setPlacementPuzzles(picked.slice(0, 3));
      })
      .catch(() => {
        // Placement puzzles optional if offline
      });
  }, []);

  const saveProfileAndFinish = async (withDiagnosticAnswers?: Array<{ puzzleId: string; moveUci: UciMove }>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await updateLearnerProfile({
        onboardingCompleted: true,
        goalTrack,
        dailyGoalPuzzles,
        preferredLanguage,
      });

      if (withDiagnosticAnswers && withDiagnosticAnswers.length > 0) {
        const diag = await submitDiagnostic({ answers: withDiagnosticAnswers });
        setDiagnosticResult(diag);
        setStep('result');
        onNotice('Đã hoàn tất bài kiểm tra xếp lớp!');
      } else {
        onNotice('Đã thiết lập lộ trình luyện cờ của bạn.');
        onCompleted();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể lưu thiết lập làm quen.');
    } finally {
      setBusy(false);
    }
  };

  const currentPuzzle = placementPuzzles[placementIdx];

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="onboarding-heading">
      <WorkspaceHeader
        icon="sparkle"
        title="Làm quen lộ trình Cờ Vua"
        headingId="onboarding-heading"
        badge={<Badge variant="secondary">Thiết lập 1 phút</Badge>}
      />

      <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4">
            <ErrorMessage message={error} />
          </div>
        )}

        {step === 'preferences' && (
          <div className="grid gap-6 rounded-[2px] border border-border bg-card p-5 sm:p-6" data-testid="onboarding-step-prefs">
            <div className="flex items-start gap-3">
              <MartenMascot size="sm" pose="guiding" className="shrink-0" />
              <div className="grid gap-1">
                <h2 className="m-0 text-lg font-semibold text-foreground">
                  Chào mừng bạn đến với Pyneath!
                </h2>
                <p className="m-0 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Chọn mục tiêu và nhịp độ luyện tập mỗi ngày để huấn luyện viên gợi ý thế cờ phù hợp nhất với bạn.
                </p>
              </div>
            </div>

            <div className="grid gap-2">
              <strong className="text-xs font-semibold text-foreground">1. Mục tiêu ưu tiên hiện tại</strong>
              <div className="grid gap-2 sm:grid-cols-2">
                {GOAL_TRACKS.map(track => {
                  const active = goalTrack === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGoalTrack(track.id)}
                      className={cn(
                        'grid cursor-pointer gap-1 rounded-[2px] border p-3 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span className="text-xs font-semibold text-foreground">{track.title}</span>
                      <span className="text-[11px] leading-relaxed text-muted-foreground">{track.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <strong className="text-xs font-semibold text-foreground">2. Mục tiêu mỗi ngày</strong>
                <div className="grid grid-cols-3 gap-2">
                  {DAILY_TARGETS.map(target => {
                    const active = dailyGoalPuzzles === target;
                    return (
                      <button
                        key={target}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDailyGoalPuzzles(target)}
                        className={cn(
                          'h-9 cursor-pointer rounded-[2px] border text-xs font-semibold transition-colors',
                          active
                            ? 'border-primary bg-primary/14 text-primary'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {target} thế cờ
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2">
                <strong className="text-xs font-semibold text-foreground">3. Ngôn ngữ nhận xét</strong>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'vi' as const, label: 'Tiếng Việt' },
                    { id: 'en' as const, label: 'English' },
                  ].map(lang => {
                    const active = preferredLanguage === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPreferredLanguage(lang.id)}
                        className={cn(
                          'h-9 cursor-pointer rounded-[2px] border text-xs font-semibold transition-colors',
                          active
                            ? 'border-primary bg-primary/14 text-primary'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                data-testid="onboarding-skip-btn"
                onClick={() => void saveProfileAndFinish()}
                className="h-9 rounded-[2px] text-xs"
              >
                Bỏ qua kiểm tra, vào học ngay
              </Button>

              <Button
                type="button"
                size="sm"
                disabled={busy}
                data-testid="onboarding-start-placement-btn"
                onClick={() => {
                  if (placementPuzzles.length > 0) {
                    setPlacementIdx(0);
                    setAnswers([]);
                    setStep('placement');
                  } else {
                    void saveProfileAndFinish();
                  }
                }}
                className="h-9 gap-1.5 rounded-[2px] px-4 text-xs font-semibold"
              >
                <StaticIcon name="play" size={13} />
                <span>Thử 3 thế cờ xếp lớp (tùy chọn)</span>
              </Button>
            </div>
          </div>
        )}

        {step === 'placement' && currentPuzzle && (
          <div className="grid gap-5 rounded-[2px] border border-border bg-card p-5 sm:p-6" data-testid="onboarding-step-placement">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] font-semibold text-primary">
                  Thế cờ {placementIdx + 1} / {placementPuzzles.length}
                </span>
                <h2 className="m-0 text-base font-semibold text-foreground">{currentPuzzle.titleVi}</h2>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void saveProfileAndFinish(answers)}
                className="h-8 rounded-[2px] text-xs"
              >
                Hoàn tất ngay
              </Button>
            </div>

            <div className="grid items-start gap-6 md:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
              <PixelChessBoard
                fen={currentPuzzle.fen}
                orientation={currentPuzzle.sideToMove}
                onMove={move => {
                  const nextAnswers = [...answers, { puzzleId: currentPuzzle.id, moveUci: move.uci as UciMove }];
                  setAnswers(nextAnswers);
                  if (placementIdx + 1 < placementPuzzles.length) {
                    setPlacementIdx(placementIdx + 1);
                  } else {
                    void saveProfileAndFinish(nextAnswers);
                  }
                }}
              />

              <div className="grid gap-3">
                <div className="rounded-[2px] border border-border bg-secondary/45 p-3.5 text-xs">
                  <strong className="block text-foreground">Đề bài</strong>
                  <p className="m-0 mt-1 leading-relaxed text-muted-foreground">{currentPuzzle.promptVi}</p>
                </div>
                <p className="m-0 text-xs text-muted-foreground">
                  Hãy chọn nước đi tốt nhất trên bàn cờ cho bên {currentPuzzle.sideToMove === 'w' ? 'Trắng' : 'Đen'}. Đây chỉ là bước làm quen để gợi ý bài học phù hợp.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 'result' && diagnosticResult && (
          <div className="grid justify-items-center gap-4 rounded-[2px] border border-border bg-card p-6 text-center" data-testid="onboarding-step-result">
            <MartenMascot size="md" pose="happy" />
            <div className="grid gap-1">
              <Badge variant="secondary" className="mx-auto">
                Sẵn sàng luyện tập
              </Badge>
              <h2 className="m-0 text-xl font-semibold text-foreground">
                Ước lượng khởi điểm: {diagnosticResult.estimatedElo} Elo
              </h2>
              <p className="m-0 text-xs text-muted-foreground">
                Bạn đã hoàn thành {diagnosticResult.correctCount}/{diagnosticResult.submittedCount} thế cờ xếp lớp. Lộ trình gợi ý bắt đầu từ Chương {diagnosticResult.recommendedChapter}.
              </p>
            </div>
            <Button type="button" size="sm" onClick={onCompleted} className="h-9 rounded-[2px] px-5 text-xs font-semibold">
              Vào trang Hôm nay →
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
