import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WerewolfGodView, WerewolfSeatPublic, WerewolfVoteEdge } from '@pyneath/contracts';
import { GodViewPanel } from './GodViewPanel';
import { ReplayTimelinePanel } from './ReplayTimelinePanel';
import { SuspicionHeatmap } from './SuspicionHeatmap';
import { VotingGraphCanvas } from './VotingGraphCanvas';

function sampleGodView(): WerewolfGodView {
  return {
    roomId: '00000000-0000-0000-0000-000000000001',
    status: 'finished',
    phase: 'finished',
    dayNumber: 2,
    winner: 'village',
    seats: [
      {
        id: 's0',
        seatIndex: 0,
        accountId: null,
        displayName: 'Chồn Sương',
        isAi: true,
        aiStrategy: 'tom_multi_agent',
        aiPersona: 'analytical',
        alive: true,
        revealedRole: 'seer',
        secretRole: 'seer',
        suspicionMatrix: { s1: 0.12, s2: 0.94 },
      },
      {
        id: 's1',
        seatIndex: 1,
        accountId: null,
        displayName: 'Thông Xanh',
        isAi: true,
        aiStrategy: 'tom_multi_agent',
        aiPersona: 'cautious',
        alive: false,
        revealedRole: 'villager',
        secretRole: 'villager',
        suspicionMatrix: { s0: 0.18, s2: 0.72 },
      },
      {
        id: 's2',
        seatIndex: 2,
        accountId: null,
        displayName: 'Cáo Đỏ',
        isAi: true,
        aiStrategy: 'tom_multi_agent',
        aiPersona: 'deceptive',
        alive: false,
        revealedRole: 'werewolf',
        secretRole: 'werewolf',
        suspicionMatrix: { s0: 0.81, s1: 0.45 },
      },
    ],
    messages: [
      {
        id: 'msg-001',
        roomId: '00000000-0000-0000-0000-000000000001',
        dayNumber: 1,
        phase: 'day_discussion',
        channel: 'public',
        senderSeatId: 's2',
        senderName: 'Cáo Đỏ',
        content: 'Tôi chính là Tiên Tri đêm qua đã soi Thông Xanh!',
        threadId: null,
        citedMessageIds: [],
        createdAt: '2026-12-17T00:01:00Z',
        privateThought: '[BLUFF: counter_claim_seer | Persona=deceptive | Role=werewolf]',
        suspicionSnapshot: { s0: 0.81, s1: 0.45 },
      },
      {
        id: 'msg-002',
        roomId: '00000000-0000-0000-0000-000000000001',
        dayNumber: 1,
        phase: 'day_discussion',
        channel: 'public',
        senderSeatId: 's0',
        senderName: 'Chồn Sương',
        content: 'Cáo Đỏ nói dối, tôi mới là Tiên Tri thật và Cáo Đỏ là Ma Sói!',
        threadId: null,
        citedMessageIds: ['msg-001'],
        createdAt: '2026-12-17T00:02:00Z',
        privateThought: 'Soi ra Cáo Đỏ là Ma Sói, cần công khai ngay.',
        suspicionSnapshot: { s1: 0.12, s2: 0.94 },
      },
    ],
    votes: [],
    securityAudit: {
      blockedInjectionCount: 0,
      blockedLeakCount: 0,
    },
    suspicionHistory: [
      {
        dayNumber: 1,
        phase: 'night',
        matrices: {
          s0: { s1: 0.5, s2: 0.5 },
          s1: { s0: 0.5, s2: 0.5 },
          s2: { s0: 0.5, s1: 0.5 },
        },
        recordedAt: '2026-12-17T00:00:00Z',
      },
      {
        dayNumber: 1,
        phase: 'day_vote',
        matrices: {
          s0: { s1: 0.12, s2: 0.94 },
          s1: { s0: 0.18, s2: 0.72 },
          s2: { s0: 0.81, s1: 0.45 },
        },
        recordedAt: '2026-12-17T00:03:00Z',
      },
    ],
    detectiveReport: {
      turningPoint: {
        dayNumber: 1,
        phase: 'day_vote',
        title: 'Phản biện Tiên Tri lật mặt Cáo Đỏ',
        description: 'Chồn Sương công bố kết quả soi và kéo phiếu treo cổ Cáo Đỏ.',
        citedMessageIds: ['msg-002'],
      },
      mvp: {
        seatId: 's0',
        displayName: 'Chồn Sương',
        role: 'seer',
        reason: 'Soi trúng Sói và dẫn dắt bỏ phiếu chính xác.',
        score: 9.5,
      },
      overallBrierScore: 0.042,
      calibration: [
        {
          seatId: 's0',
          displayName: 'Chồn Sương',
          role: 'seer',
          aiStrategy: 'tom_multi_agent',
          aiPersona: 'analytical',
          brierScore: 0.009,
          sampleCount: 2,
        },
        {
          seatId: 's1',
          displayName: 'Thông Xanh',
          role: 'villager',
          aiStrategy: 'tom_multi_agent',
          aiPersona: 'cautious',
          brierScore: 0.075,
          sampleCount: 2,
        },
      ],
      bluffingHighlights: [
        {
          seatId: 's2',
          displayName: 'Cáo Đỏ',
          role: 'werewolf',
          claimedRole: 'seer',
          dayNumber: 1,
          messageId: 'msg-001',
          privateThought: '[BLUFF: counter_claim_seer | Persona=deceptive | Role=werewolf]',
          publicContent: 'Tôi chính là Tiên Tri đêm qua đã soi Thông Xanh!',
        },
      ],
      keyCitations: [
        {
          messageId: 'msg-002',
          dayNumber: 1,
          senderName: 'Chồn Sương',
          role: 'seer',
          reason: 'Phản biện Tiên Tri quyết định',
          snippet: 'Cáo Đỏ nói dối, tôi mới là Tiên Tri thật và Cáo Đỏ là Ma Sói!',
        },
      ],
      summary: 'Phe Dân Làng thắng nhờ Tiên Tri phản biện chính xác ở Ngày 1.',
      generatedAt: '2026-12-17T00:05:00Z',
    },
  };
}

describe('VotingGraphCanvas SVG directed graph', () => {
  it('renders all seat nodes and directed vote edges cleanly', () => {
    const seats: WerewolfSeatPublic[] = [
      { id: 's0', seatIndex: 0, accountId: null, displayName: 'Chồn Sương', isAi: true, aiStrategy: 'tom_multi_agent', aiPersona: 'analytical', alive: true, revealedRole: null },
      { id: 's1', seatIndex: 1, accountId: null, displayName: 'Thông Xanh', isAi: true, aiStrategy: 'tom_multi_agent', aiPersona: 'cautious', alive: true, revealedRole: null },
      { id: 's2', seatIndex: 2, accountId: null, displayName: 'Cáo Đỏ', isAi: true, aiStrategy: 'tom_multi_agent', aiPersona: 'deceptive', alive: false, revealedRole: 'werewolf' },
    ];
    const votes: WerewolfVoteEdge[] = [
      { id: 'v1', dayNumber: 1, voterSeatId: 's0', targetSeatId: 's2', reason: 'Nghi ngờ cao', createdAt: '2026-12-17T00:00:00Z' },
      { id: 'v2', dayNumber: 1, voterSeatId: 's1', targetSeatId: 's2', reason: 'Đổi phiếu cuối ngày', createdAt: '2026-12-17T00:00:00Z' },
    ];

    const html = renderToStaticMarkup(<VotingGraphCanvas seats={seats} votes={votes} selectedDay={1} />);
    expect(html).toContain('data-testid="voting-graph-svg"');
    expect(html).toContain('vote-node-0');
    expect(html).toContain('vote-node-1');
    expect(html).toContain('vote-node-2');
    expect(html).toContain('vote-edge-v1');
    expect(html).toContain('vote-edge-v2');
    expect(html).toContain('2 phiếu');
  });
});

describe('SuspicionHeatmap, ReplayTimelinePanel & GodViewPanel ACL', () => {
  it('renders N x N suspicion cells and marks eliminated AI seats as Đã ngã', () => {
    const gv = sampleGodView();
    const html = renderToStaticMarkup(
      <SuspicionHeatmap
        seats={gv.seats}
        matrices={gv.suspicionHistory[1].matrices}
        snapshotLabel="Ngày 1 · Bỏ phiếu"
      />,
    );
    expect(html).toContain('data-testid="suspicion-heatmap"');
    expect(html).toContain('94%');
    expect(html).toContain('12%');
    expect(html).toContain('data-testid="heatmap-dead-1"');
    expect(html).toContain('Đã ngã');
    expect(html).toContain('text-foreground');
  });

  it('renders ReplayTimelinePanel scrubber and Detective Report sections', () => {
    const gv = sampleGodView();
    const html = renderToStaticMarkup(<ReplayTimelinePanel godView={gv} />);
    expect(html).toContain('data-testid="replay-timeline-panel"');
    expect(html).toContain('data-testid="replay-step-0"');
    expect(html).toContain('data-testid="replay-step-1"');
    expect(html).toContain('data-testid="detective-report"');
    expect(html).toContain('Phản biện Tiên Tri lật mặt Cáo Đỏ');
    expect(html).toContain('0.009');
    expect(html).toContain('detective-cite-msg-002');
    expect(html).toContain('key-cite-msg-002');
  });

  it('keeps GodViewPanel strictly locked when aclBlocked=true and renders Replay/Heatmap when unlocked', () => {
    const gv = sampleGodView();
    const lockedHtml = renderToStaticMarkup(<GodViewPanel godView={gv} aclBlocked={true} />);
    expect(lockedHtml).toContain('data-testid="god-view-acl-locked"');
    expect(lockedHtml).not.toContain('data-testid="suspicion-heatmap"');
    expect(lockedHtml).not.toContain('data-testid="detective-report"');

    const unlockedHtml = renderToStaticMarkup(<GodViewPanel godView={gv} aclBlocked={false} />);
    expect(unlockedHtml).toContain('data-testid="god-view-unlocked"');
    expect(unlockedHtml).toContain('data-testid="god-seat-persona-0"');
    expect(unlockedHtml).toContain('Phân tích');
    expect(unlockedHtml).toContain('data-god-message-id="msg-001"');
    expect(unlockedHtml).toContain('data-god-message-id="msg-002"');
    expect(unlockedHtml).toContain('data-testid="replay-timeline-panel"');
  });
});
