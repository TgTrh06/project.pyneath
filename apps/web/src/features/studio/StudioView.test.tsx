import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { KgGraph, SocraticSessionView, StudentProblemView } from '@pyneath/contracts';
import { BktInspectorDrawer } from './BktInspectorDrawer';
import { DialoguePane } from './DialoguePane';
import { KnowledgeGraphDag } from './KnowledgeGraphDag';
import { MathComposer } from './MathComposer';
import { resolveInitialHintLevel } from './StudioView';

const sampleGraph: KgGraph = {
  backend: 'memory_fallback',
  nodes: [
    {
      id: 'alg_linear_eq',
      code: 'ALG-01',
      tier: 1,
      titleVi: 'Phương trình bậc nhất',
      titleEn: 'Linear Equations',
      descriptionVi: 'Chuyển vế và giải phương trình bậc nhất.',
      descriptionEn: 'Solving linear equations.',
      bktParams: { pL0: 0.35, pT: 0.25, pG: 0.15, pS: 0.1 },
      pMastery: 0.88,
      zpdStatus: 'mastered',
      prerequisiteIds: [],
      dependentIds: ['calc_chain_rule'],
      attemptsCount: 4,
    },
    {
      id: 'calc_chain_rule',
      code: 'CAL-03',
      tier: 2,
      titleVi: 'Quy tắc dây chuyền',
      titleEn: 'Chain Rule',
      descriptionVi: 'Đạo hàm hàm hợp f(g(x)).',
      descriptionEn: 'Chain rule differentiation.',
      bktParams: { pL0: 0.25, pT: 0.2, pG: 0.15, pS: 0.1 },
      pMastery: 0.52,
      zpdStatus: 'zpd_ready',
      prerequisiteIds: ['alg_linear_eq'],
      dependentIds: [],
      attemptsCount: 2,
    },
  ],
  edges: [{ fromConceptId: 'alg_linear_eq', toConceptId: 'calc_chain_rule', relation: 'PREREQUISITE_OF', weight: 1 }],
};

const sampleProblem: StudentProblemView = {
  id: 'prob-chain-1',
  slug: 'chain-rule-sin',
  conceptId: 'calc_chain_rule',
  conceptTitleVi: 'Quy tắc dây chuyền',
  conceptTitleEn: 'Chain Rule',
  difficulty: 'intermediate',
  titleVi: 'Đạo hàm hàm hợp lượng giác',
  titleEn: 'Trig Chain Rule',
  promptVi: 'Tính đạo hàm $f(x) = \\sin(3x^2 + 1)$.',
  promptEn: 'Differentiate $f(x) = \\sin(3x^2 + 1)$.',
  prerequisiteConceptIds: ['alg_linear_eq'],
  isCustom: false,
};

const sampleSession: SocraticSessionView = {
  id: 'sess-1',
  accountId: '12345678-1234-1234-1234-123456789abc',
  problem: sampleProblem,
  status: 'active',
  language: 'vi',
  currentHintLevel: 2,
  parentSessionId: null,
  detourConceptId: null,
  turnCount: 2,
  solvedAt: null,
  activeMastery: { alg_linear_eq: 0.88, calc_chain_rule: 0.52 },
  createdAt: '2026-12-18T00:00:00Z',
  updatedAt: '2026-12-18T00:00:00Z',
  turns: [
    {
      id: 't1',
      sessionId: 'sess-1',
      turnIndex: 1,
      role: 'student',
      content: "Em tính $f'(x) = \\cos(3x^2 + 1)$.",
      language: 'vi',
      hintLevel: null,
      misconceptionCode: null,
      misconceptionTitle: null,
      bktTrace: null,
      guardrailAudit: null,
      agentPipelineTrace: [],
      detourTriggered: false,
      isSolved: false,
      createdAt: '2026-12-18T00:00:00Z',
    },
    {
      id: 't2',
      sessionId: 'sess-1',
      turnIndex: 2,
      role: 'tutor',
      content: 'Bạn đã lấy đạo hàm hàm ngoài $\\sin(u)$, nhưng hãy kiểm tra thêm đạo hàm hàm trong $u = 3x^2 + 1$ nhé!',
      language: 'vi',
      hintLevel: 2,
      misconceptionCode: 'EEDI-08',
      misconceptionTitle: 'Thiếu đạo hàm hàm hợp',
      bktTrace: {
        conceptId: 'calc_chain_rule',
        conceptTitle: 'Quy tắc dây chuyền',
        isCorrect: false,
        hintLevelUsed: 2,
        hintDiscount: 0.75,
        effectivePT: 0.15,
        priorMastery: 0.52,
        posteriorEvidence: 0.36,
        updatedMastery: 0.46,
        formulaSteps: ['P(L_{t-1} | incorrect) = 0.36', 'P(L_t) = 0.46'],
        zpdStatusBefore: 'zpd_ready',
        zpdStatusAfter: 'zpd_ready',
        params: { pL0: 0.25, pT: 0.2, pG: 0.15, pS: 0.1 },
      },
      guardrailAudit: {
        status: 'pass',
        injectionDetected: false,
        injectionPatterns: [],
        leakDetected: false,
        leakReasons: [],
        rewriteAttempts: 0,
        earnedConfirmation: false,
        sympyChecked: true,
      },
      agentPipelineTrace: [{ agent: 'misconception_detector', summary: 'Detected EEDI-08', durationMs: 12 }],
      detourTriggered: true,
      isSolved: false,
      createdAt: '2026-12-18T00:00:01Z',
    },
  ],
};

describe('Studio Socratic components', () => {
  it('resolves defaultHintMode into composer hint level cleanly', () => {
    expect(resolveInitialHintLevel('socratic_strict', 3)).toBe(1);
    expect(resolveInitialHintLevel('guided', 3)).toBe(2);
    expect(resolveInitialHintLevel('adaptive', 3)).toBe(3);
    expect(resolveInitialHintLevel('adaptive')).toBeUndefined();
  });

  it('renders MathComposer toolbar, KaTeX live preview, and Hint selector', () => {
    const html = renderToStaticMarkup(
      <MathComposer
        value={'$f(x) = \\frac{1}{2}x^2$'}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        streaming={false}
        language="vi"
        onChangeHintLevel={vi.fn()}
      />,
    );

    expect(html).toContain('data-testid="math-composer-preview"');
    expect(html).toContain('katex');
    expect(html).toContain('L1');
    expect(html).toContain('L4');
  });

  it('renders KnowledgeGraphDag with role="group" (no nested interactive ARIA role="img") and centered SVG zoom transform', () => {
    const html = renderToStaticMarkup(
      <div>
        <KnowledgeGraphDag
          graph={sampleGraph}
          selectedConceptId="calc_chain_rule"
          onSelectConcept={vi.fn()}
          language="vi"
        />
        <BktInspectorDrawer
          concept={sampleGraph.nodes[1]}
          graph={sampleGraph}
          latestTrace={sampleSession.turns[1].bktTrace}
          language="vi"
          busyPractice={false}
          onSelectConcept={vi.fn()}
          onPracticeConcept={vi.fn()}
        />
      </div>,
    );

    expect(html).toContain('role="group" aria-label="Sơ đồ Knowledge Graph 4 tầng"');
    expect(html).not.toContain('role="img" aria-label="Sơ đồ Knowledge Graph 4 tầng"');
    expect(html).toContain('translate(420 220) scale(1) translate(-420 -220)');
    expect(html).toContain('data-testid="kg-node-alg_linear_eq"');
    expect(html).toContain('data-testid="kg-node-calc_chain_rule"');
    expect(html).toContain('88%');
    expect(html).toContain('52%');
    expect(html).toContain('data-testid="bkt-inspector"');
    expect(html).toContain('Luyện khái niệm này (CAL-03)');
  });

  it('renders DialoguePane with KaTeX turns, EEDI pill, Guardrail badge, Detour CTA, and 3 preset chips', () => {
    const html = renderToStaticMarkup(
      <DialoguePane
        session={sampleSession}
        problems={[sampleProblem]}
        sessions={[sampleSession]}
        language="vi"
        requestedHintLevel={2}
        onChangeHintLevel={vi.fn()}
        onChangeLanguage={vi.fn()}
        onSelectProblem={vi.fn()}
        onSelectSession={vi.fn()}
        onCreateCustomProblem={vi.fn(async () => {})}
        onSubmitTurn={vi.fn()}
        onCancelStream={vi.fn()}
        onStartDetour={vi.fn()}
        streaming={false}
        streamingStages={{}}
        streamingText=""
        latestDetourConceptId="alg_linear_eq"
        martenPose="guiding"
        autoExpandTrace={false}
        busySessionAction={false}
      />,
    );

    expect(html).toContain('EEDI-08');
    expect(html).toContain('Guardrail: 0% Rò rỉ');
    expect(html).toContain('Luyện khái niệm tiên quyết');
    expect(html).toContain('Lỗi dấu chuyển vế');
    expect(html).toContain('Thiếu đạo hàm hàm hợp (Chain Rule)');
    expect(html).toContain('Thử Prompt Injection');
    expect(html).toContain('katex');
  });
});
