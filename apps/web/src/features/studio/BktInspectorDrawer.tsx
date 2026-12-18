import type { BktMathTrace, KgConceptNode, KgGraph, SocraticLanguage } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MathText } from '../../shared/components/math/MathText';
import { Badge, Button } from '../../shared/components/ui';

export function BktInspectorDrawer({
  concept,
  graph,
  latestTrace,
  language,
  busyPractice,
  onSelectConcept,
  onPracticeConcept,
}: {
  concept: KgConceptNode | null;
  graph: KgGraph | null;
  latestTrace: BktMathTrace | null;
  language: SocraticLanguage;
  busyPractice: boolean;
  onSelectConcept: (id: string) => void;
  onPracticeConcept: (conceptId: string) => void;
}) {
  if (!concept) {
    return (
      <div className="rounded-[2px] border border-border bg-card p-4 text-xs text-muted-foreground">
        Chọn một nút trên Đồ thị Tri thức để kiểm tra tham số BKT và bắt đầu luyện tập.
      </div>
    );
  }

  const title = language === 'vi' ? concept.titleVi : concept.titleEn;
  const description = language === 'vi' ? concept.descriptionVi : concept.descriptionEn;
  const pct = Math.round(concept.pMastery * 100);
  const nodeMap = new Map((graph?.nodes ?? []).map(n => [n.id, n]));

  const activeTrace = latestTrace;

  return (
    <div
      data-testid="bkt-inspector"
      className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 grid gap-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="font-mono text-[10px]">
              {concept.code} · Tier {concept.tier}
            </Badge>
            <Badge
              variant={concept.zpdStatus === 'mastered' ? 'default' : 'outline'}
              className="font-mono text-[10px]"
            >
              {concept.zpdStatus}
            </Badge>
          </div>
          <h3 className="m-0 mt-1 text-sm font-semibold text-foreground">{title}</h3>
          <p className="m-0 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>

        <div className="shrink-0 text-right">
          <span className="block font-mono text-xl font-bold text-primary tabular-nums">{pct}%</span>
          <span className="block font-mono text-[10px] text-muted-foreground">
            {concept.attemptsCount} lượt thử
          </span>
        </div>
      </div>

      {/* BKT 4-Parameter Grid */}
      <div className="grid grid-cols-4 gap-1.5 rounded-[2px] border border-border/80 bg-secondary/45 p-2 text-center font-mono">
        {[
          { k: 'P(L0)', v: concept.bktParams.pL0 },
          { k: 'P(T)', v: concept.bktParams.pT },
          { k: 'P(G)', v: concept.bktParams.pG },
          { k: 'P(S)', v: concept.bktParams.pS },
        ].map(param => (
          <div key={param.k} className="rounded-[2px] bg-background/85 px-1.5 py-1">
            <span className="block text-[9.5px] text-muted-foreground">{param.k}</span>
            <span className="text-xs font-semibold text-foreground tabular-nums">{param.v.toFixed(2)}</span>
          </div>
        ))}
      </div>

      {/* Prerequisites */}
      {concept.prerequisiteIds.length > 0 && (
        <div className="grid gap-1">
          <span className="font-mono text-[10px] font-semibold text-muted-foreground uppercase">
            {language === 'vi' ? 'Kiến thức tiên quyết (ngưỡng ≥ 70%)' : 'Prerequisites (threshold ≥ 70%)'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {concept.prerequisiteIds.map(pid => {
              const pre = nodeMap.get(pid);
              const prePct = pre ? Math.round(pre.pMastery * 100) : 0;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onSelectConcept(pid)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border border-border bg-background px-2 py-0.5 font-mono text-[10.5px] text-foreground hover:border-primary/50"
                >
                  <span>{pre ? (language === 'vi' ? pre.titleVi : pre.titleEn) : pid}</span>
                  <span className={prePct >= 70 ? 'text-primary font-semibold' : 'text-chestnut font-semibold'}>
                    {prePct}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Latest BKT Posterior Calculation */}
      {activeTrace && (
        <div className="grid gap-1.5 rounded-[2px] border border-primary/30 bg-primary/[0.05] p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] font-semibold text-primary">
              BKT Trace · {activeTrace.conceptTitle}
            </span>
            <span className="font-mono text-[10.5px] text-foreground tabular-nums">
              {(activeTrace.priorMastery * 100).toFixed(1)}% → {(activeTrace.updatedMastery * 100).toFixed(1)}% (L
              {activeTrace.hintLevelUsed} · ×{activeTrace.hintDiscount})
            </span>
          </div>
          <ul className="m-0 grid list-none gap-1 p-0 font-mono text-[11px] text-foreground">
            {activeTrace.formulaSteps.map((step, i) => (
              <li key={i} className="min-w-0 rounded-[2px] bg-background/80 px-2 py-1">
                <MathText text={step} preserveWhitespace={false} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 1-Click Practice Concept CTA */}
      <Button
        type="button"
        size="sm"
        data-testid="practice-concept-btn"
        disabled={busyPractice}
        onClick={() => onPracticeConcept(concept.id)}
        className="h-9 w-full justify-center gap-1.5 rounded-[2px] text-xs font-semibold"
      >
        <StaticIcon name="play" size={13} />
        <span>
          {busyPractice
            ? 'Đang tạo phiên luyện tập…'
            : language === 'vi'
              ? `Luyện khái niệm này (${concept.code})`
              : `Practice this concept (${concept.code})`}
        </span>
      </Button>
    </div>
  );
}
