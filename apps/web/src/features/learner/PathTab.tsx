import type { KgConceptNode, KgGraph, StudentPuzzleView } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const CHAPTER_METADATA: Record<number, { title: string; subtitle: string }> = {
  1: {
    title: 'Chương 1 · An toàn quân & Chiếu hết',
    subtitle: 'Giữ quân an toàn, phát hiện quân treo và chốt hạ Vua đối phương trong 1 nước.',
  },
  2: {
    title: 'Chương 2 · Đòn chiến thuật cơ bản',
    subtitle: 'Làm chủ đòn chĩa Mã, tấn công đôi của Hậu, đòn giằng và đòn xiên.',
  },
  3: {
    title: 'Chương 3 · Khai cuộc & Kiểm soát trung tâm',
    subtitle: 'Phát triển quân nhanh, nhập thành an toàn và loại bỏ quân bảo vệ.',
  },
  4: {
    title: 'Chương 4 · Tàn cuộc & Tính biến sâu',
    subtitle: 'Phong cấp tốt thông, đối vua tàn cuộc, chiếu hết 2 nước và thí quân mở đường.',
  },
};

function naturalMasteryLabel(node: KgConceptNode): { label: string; tone: string } {
  if (node.zpdStatus === 'mastered' || node.pMastery >= 0.85) {
    return { label: 'Thành thạo', tone: 'border-primary/45 bg-primary/14 text-primary' };
  }
  if (node.zpdStatus === 'zpd_ready') {
    return { label: 'Sẵn sàng luyện', tone: 'border-primary/30 bg-primary/8 text-foreground' };
  }
  if (node.zpdStatus === 'needs_remediation') {
    return { label: 'Cần củng cố', tone: 'border-chestnut/40 bg-chestnut/12 text-chestnut' };
  }
  return { label: 'Khám phá dần', tone: 'border-border bg-muted text-muted-foreground' };
}

export function PathTab({
  graph,
  puzzles,
  busyAction,
  onPracticeSkill,
  onStartPuzzle,
}: {
  graph: KgGraph | null;
  puzzles: StudentPuzzleView[];
  busyAction: boolean;
  onPracticeSkill: (skillId: string) => void;
  onStartPuzzle: (puzzleId: string) => void;
}) {
  if (!graph) {
    return (
      <div className="rounded-[2px] border border-border bg-card p-6 text-center text-xs text-muted-foreground">
        Đang tải lộ trình kỹ năng cờ vua…
      </div>
    );
  }

  const chapters = [1, 2, 3, 4] as const;

  return (
    <div data-testid="learner-path-tab" className="grid min-w-0 gap-5">
      {chapters.map(chNum => {
        const meta = CHAPTER_METADATA[chNum];
        const skills = graph.nodes.filter(n => n.chapterNumber === chNum);
        const chapterPuzzles = puzzles.filter(p => p.chapterNumber === chNum);
        const masteredCount = skills.filter(s => s.pMastery >= 0.85 || s.zpdStatus === 'mastered').length;

        return (
          <section
            key={chNum}
            aria-labelledby={`chapter-title-${chNum}`}
            className="grid gap-3 rounded-[2px] border border-border bg-card p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-3">
              <div>
                <h2 id={`chapter-title-${chNum}`} className="m-0 text-base font-semibold text-foreground">
                  {meta.title}
                </h2>
                <p className="m-0 mt-0.5 text-xs text-muted-foreground">{meta.subtitle}</p>
              </div>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {masteredCount} / {skills.length} kỹ năng vững
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {skills.map(skill => {
                const status = naturalMasteryLabel(skill);
                const pct = Math.round(skill.pMastery * 100);
                const skillPuzzle = chapterPuzzles.find(p => p.skillId === skill.id);

                return (
                  <div
                    key={skill.id}
                    data-testid={`path-skill-${skill.id}`}
                    className="grid content-between gap-2.5 rounded-[2px] border border-border/85 bg-background/85 p-3.5"
                  >
                    <div className="grid gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <strong className="text-xs font-semibold text-foreground sm:text-[13px]">
                          {skill.titleVi}
                        </strong>
                        <span
                          className={cn(
                            'shrink-0 rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold',
                            status.tone,
                          )}
                        >
                          {status.label}
                        </span>
                      </div>
                      <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">
                        {skill.descriptionVi}
                      </p>
                    </div>

                    <div className="grid gap-2 pt-1">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>Độ thuần thục</span>
                        <span className="font-mono font-semibold text-foreground">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-muted">
                        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyAction}
                          onClick={() =>
                            skillPuzzle ? onStartPuzzle(skillPuzzle.id) : onPracticeSkill(skill.id)
                          }
                          className="h-7 gap-1 rounded-[2px] px-3 text-[11px] font-semibold"
                        >
                          <StaticIcon name="play" size={11} />
                          <span>Luyện tập</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
