import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_STARTING_FEN, type ChessSessionView, type KgGraph, type LearnerDashboard, type StudentPuzzleView } from '@pyneath/contracts';
import { BoardTab, sanitizeStudentMessage } from './BoardTab';
import { PathTab } from './PathTab';
import { ProgressTab } from './ProgressTab';
import { TodayTab } from './TodayTab';

const samplePuzzle: StudentPuzzleView = {
  id: 'puz-back-rank',
  slug: 'back-rank-1',
  skillId: 'chess_back_rank_mate',
  skillTitleVi: 'Chiếu hết hàng cuối',
  skillTitleEn: 'Back Rank Mate',
  chapterNumber: 1,
  difficulty: 'foundational',
  titleVi: 'Chiếu hết hàng cuối với Xe',
  titleEn: 'Back Rank Mate with Rook',
  promptVi: 'Trắng đi trước và chiếu hết trong 1 nước.',
  promptEn: 'White to move and mate in 1.',
  fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
  sideToMove: 'w',
  prerequisiteSkillIds: ['chess_mate_in_one'],
  isCustom: false,
};

const sampleSession: ChessSessionView = {
  id: 'sess-chess-1',
  accountId: '12345678-1234-1234-1234-123456789abc',
  mode: 'puzzle',
  botElo: null,
  playerColor: 'w',
  skillId: 'chess_back_rank_mate',
  puzzle: samplePuzzle,
  currentFen: samplePuzzle.fen,
  moveIndex: 0,
  pgnMoves: [],
  scratchpadText: 'Kiểm tra hàng 8.',
  status: 'active',
  language: 'vi',
  currentHintLevel: 1,
  parentSessionId: null,
  detourSkillId: null,
  turnCount: 1,
  solvedAt: null,
  activeMastery: { chess_back_rank_mate: 0.48 },
  latestAnnotations: null,
  createdAt: '2026-12-18T00:00:00Z',
  updatedAt: '2026-12-18T00:00:00Z',
  turns: [
    {
      id: 't1',
      sessionId: 'sess-chess-1',
      turnIndex: 1,
      role: 'tutor',
      content: 'Hãy quan sát xem Vua Đen có ô nào thoát khỏi hàng 8 không nhé!',
      language: 'vi',
      hintLevel: 1,
      moveUci: null,
      moveSan: null,
      fenAfter: null,
      evalCp: null,
      moveQuality: null,
      misconceptionCode: null,
      misconceptionTitle: 'Bỏ sót đe dọa hàng cuối',
      boardAnnotations: null,
      bktTrace: null,
      guardrailAudit: null,
      agentPipelineTrace: [],
      detourTriggered: false,
      isSolved: false,
      createdAt: '2026-12-18T00:00:00Z',
    },
  ],
};

const sampleGraph: KgGraph = {
  backend: 'memory_fallback',
  edges: [],
  nodes: [
    {
      id: 'chess_hanging_piece',
      code: 'CHESS-SK-01',
      tier: 1,
      chapterNumber: 1,
      chapterTitleVi: 'An toàn quân & Chiếu hết',
      chapterTitleEn: 'Piece Safety & Checkmate',
      titleVi: 'Bắt quân không được bảo vệ & Tránh treo quân',
      titleEn: 'Hanging Pieces',
      descriptionVi: 'Kiểm tra quân đứng không có yểm trợ.',
      descriptionEn: 'Check undefended pieces.',
      bktParams: { pL0: 0.35, pT: 0.25, pG: 0.15, pS: 0.1 },
      targetMastery: 0.85,
      pMastery: 0.86,
      zpdStatus: 'mastered',
      prerequisiteIds: [],
      dependentIds: ['chess_mate_in_one'],
      attemptsCount: 5,
    },
  ],
};

const sampleDashboard: LearnerDashboard = {
  profile: {
    accountId: '12345678-1234-1234-1234-123456789abc',
    onboardingCompleted: true,
    goalTrack: 'tactical_vision',
    dailyGoalPuzzles: 5,
    streak: 3,
    estimatedElo: 950,
    preferredLanguage: 'vi',
    lastActiveDate: '2026-12-18',
  },
  todayTarget: 5,
  todayCompleted: 2,
  dueReviewCount: 1,
  weakestSkill: sampleGraph.nodes[0],
  recommendedPuzzle: samplePuzzle,
  chapterProgress: [
    {
      chapterNumber: 1,
      titleVi: 'An toàn quân & Chiếu hết',
      titleEn: 'Piece Safety & Checkmate',
      masteredCount: 1,
      totalCount: 4,
      avgMastery: 0.62,
    },
  ],
  recentSessions: [sampleSession],
};

describe('LearnerPortalView zero-jargon UI', () => {
  it('sanitizes debug tags and algorithm jargon from student-facing messages', () => {
    expect(sanitizeStudentMessage('[L2] CHESS-03 BKT ZPD Guardrail VIN-02 Hãy kiểm tra hàng 8.')).toBe(
      'Hãy kiểm tra hàng 8.',
    );
  });

  it('renders TodayTab, PathTab, BoardTab, and ProgressTab with zero debug or algorithm jargon', () => {
    const html = renderToStaticMarkup(
      <div>
        <TodayTab
          dashboard={sampleDashboard}
          busyAction={false}
          onStartRecommendedPuzzle={vi.fn()}
          onStartBotGame={vi.fn()}
          onOpenSession={vi.fn()}
          onOpenPath={vi.fn()}
        />
        <PathTab
          graph={sampleGraph}
          puzzles={[samplePuzzle]}
          busyAction={false}
          onPracticeSkill={vi.fn()}
          onStartPuzzle={vi.fn()}
        />
        <BoardTab
          session={sampleSession}
          puzzles={[samplePuzzle]}
          sessions={[sampleSession]}
          language="vi"
          streaming={false}
          streamingStages={{}}
          streamingText=""
          turnError=""
          busyAction={false}
          autoReplayRefutation={true}
          refutationPreview={null}
          detourSuggestedSkillId={null}
          martenPose="guiding"
          onDismissTurnError={vi.fn()}
          onPlayMove={vi.fn()}
          onSendChat={vi.fn(async () => true)}
          onCancelStream={vi.fn()}
          onSaveScratchpad={vi.fn(async () => {})}
          onStartPuzzle={vi.fn()}
          onStartBotGame={vi.fn()}
          onCreateCustomFen={vi.fn(async () => {})}
          onSelectSession={vi.fn()}
          onStartDetour={vi.fn()}
        />
        <ProgressTab dashboard={sampleDashboard} graph={sampleGraph} onPracticeSkill={vi.fn()} />
      </div>,
    );

    expect(html).toContain('data-testid="learner-today-tab"');
    expect(html).toContain('data-testid="learner-path-tab"');
    expect(html).toContain('data-testid="learner-board-tab"');
    expect(html).toContain('data-testid="learner-progress-tab"');
    expect(html).toContain('data-testid="pixel-chess-board"');

    for (const forbidden of ['[L1]', '[L2]', 'CHESS-0', 'CHESS-SK', 'BKT', 'ZPD', 'Guardrail', 'VIN-02', DEFAULT_STARTING_FEN]) {
      expect(html).not.toContain(forbidden);
    }
  });
});
