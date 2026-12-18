import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WerewolfRoomView } from '@pyneath/contracts';
import { GameRoomView } from './GameRoomView';
import { MartenNarratorBanner } from './MartenNarratorBanner';
import { ThreadDisentanglementPanel } from './ThreadDisentanglementPanel';
import { VictoryOverlay } from './VictoryOverlay';
import { WaitingRoomView } from './WaitingRoomView';

function sampleRoomView(
  role: 'villager' | 'werewolf',
  phase: 'lobby' | 'night' | 'day_discussion' | 'finished',
): WerewolfRoomView {
  return {
    room: {
      id: '00000000-0000-0000-0000-000000000001',
      code: 'PINE01',
      title: 'Làng Thông Đêm',
      hostAccountId: 'acc-0',
      mode: 'human_ai_mix',
      status: phase === 'lobby' ? 'lobby' : phase === 'finished' ? 'finished' : 'in_progress',
      phase,
      dayNumber: phase === 'lobby' ? 0 : 1,
      version: 2,
      winner: phase === 'finished' ? 'village' : null,
      maxPlayers: 6,
      roleSet: ['werewolf', 'werewolf', 'seer', 'guard', 'witch', 'villager'],
      houseRules: {
        revealRoleOnDeath: true,
        tieBreakRule: 'no_lynch',
        witchCanSelfHeal: true,
      },
      seatCount: 2,
      createdAt: '2026-12-17T00:00:00Z',
      updatedAt: '2026-12-17T00:00:00Z',
    },
    seats: [
      { id: 's0', seatIndex: 0, accountId: 'acc-0', displayName: 'Minh', isAi: false, aiStrategy: null, aiPersona: null, alive: true, revealedRole: role },
      { id: 's1', seatIndex: 1, accountId: null, displayName: 'Thông Xanh (AI)', isAi: true, aiStrategy: 'tom_multi_agent', aiPersona: 'analytical', alive: true, revealedRole: phase === 'finished' ? 'werewolf' : null },
    ],
    myPrivate: {
      seatId: 's0',
      role,
      teammates: role === 'werewolf' ? ['s1'] : [],
      seerInspections: [],
      guardLastProtectedSeatId: null,
      witchHealAvailable: false,
      witchPoisonAvailable: false,
      witchWolfVictimSeatId: null,
      canActNow: phase === 'night' && role === 'werewolf',
      pendingActionTypes: phase === 'night' && role === 'werewolf' ? ['wolf_kill'] : [],
    },
    messages: [
      {
        id: 'msg-123456',
        roomId: '00000000-0000-0000-0000-000000000001',
        dayNumber: 1,
        phase: phase === 'lobby' ? 'lobby' : 'day_discussion',
        channel: 'public',
        senderSeatId: 's1',
        senderName: 'Thông Xanh (AI)',
        content: 'Tôi nghi ngờ Minh đêm qua hơi im lặng.',
        threadId: 'th-1',
        citedMessageIds: [],
        createdAt: '2026-12-17T00:01:00Z',
      },
    ],
    threads: [
      {
        threadId: 'th-1',
        topic: 'Nghi vấn & Quy kết phe Sói',
        category: 'accusation',
        summary: 'Ngày 1: Thông Xanh nghi ngờ Minh.',
        participants: ['Thông Xanh (AI)'],
        citedMessageIds: ['msg-123456'],
      },
    ],
    votes: [],
    gmNarration: 'Màn sương buông xuống.',
    canAccessGodView: phase === 'finished',
  };
}

describe('GameRoomView ACL & Thread Disentanglement UI', () => {
  it('hides Hang Sói channel tab for non-werewolves and shows it for werewolves + HUD audio toggles', () => {
    const villagerHtml = renderToStaticMarkup(
      <GameRoomView
        roomId="00000000-0000-0000-0000-000000000001"
        session={{ subject: 'acc-0', email: 'v@pine.test', role: 'player' }}
        initialView={sampleRoomView('villager', 'night')}
        onBackLobby={() => {}}
        onOpenInspector={() => {}}
        onNotice={() => {}}
      />,
    );
    expect(villagerHtml).toContain('Làng (Công khai)');
    expect(villagerHtml).not.toContain('tab-werewolf-chat');
    expect(villagerHtml).toContain('data-testid="toggle-sfx-btn"');
    expect(villagerHtml).toContain('data-testid="toggle-tts-btn"');
    expect(villagerHtml).toContain('aria-pressed="true"');
    expect(villagerHtml).toContain('aria-label="SFX: Bật — Tắt âm thanh hiệu ứng"');
    expect(villagerHtml).toContain('aria-label="Giọng đọc: Tắt — Bật giọng đọc Quản Trò"');
    expect(villagerHtml).toContain('role="tab" aria-selected="true"');
    expect(villagerHtml).toContain('data-testid="chat-feed" tabindex="0"');

    const wolfHtml = renderToStaticMarkup(
      <GameRoomView
        roomId="00000000-0000-0000-0000-000000000001"
        session={{ subject: 'acc-0', email: 'w@pine.test', role: 'player' }}
        initialView={sampleRoomView('werewolf', 'night')}
        onBackLobby={() => {}}
        onOpenInspector={() => {}}
        onNotice={() => {}}
      />,
    );
    expect(wolfHtml).toContain('tab-werewolf-chat');
    expect(wolfHtml).toContain('Hang Sói (Mật)');
    expect(wolfHtml).toContain('data-message-id="msg-123456"');
  });

  it('renders Thread Disentanglement citation jump chips and Marten narrator banner', () => {
    const view = sampleRoomView('villager', 'day_discussion');
    const html = renderToStaticMarkup(
      <div>
        <MartenNarratorBanner room={view.room} narration={view.gmNarration} socketConnected={true} onCopyCode={() => {}} />
        <ThreadDisentanglementPanel threads={view.threads} onJumpToMessage={() => {}} />
      </div>,
    );
    expect(html).toContain('Realtime Live');
    expect(html).toContain('PINE01');
    expect(html).toContain('cite-jump-msg-123456');
  });

  it('renders AI Persona badges and 3 House Rules switches in WaitingRoomView (interactive for host, disabled for guest)', () => {
    const lobbyView = sampleRoomView('villager', 'lobby');
    const hostHtml = renderToStaticMarkup(
      <WaitingRoomView
        view={lobbyView}
        myAccountId="acc-0"
        isHostOrAdmin={true}
        socketConnected={true}
        busy={false}
        error=""
        onStartGame={() => {}}
        onUpdateConfig={() => {}}
        onSendLobbyChat={() => {}}
        onCopyInvite={() => {}}
        onBackLobby={() => {}}
        onRetryLoad={() => {}}
      />,
    );
    expect(hostHtml).toContain('data-testid="seat-persona-1"');
    expect(hostHtml).toContain('Phân tích');
    expect(hostHtml).toContain('data-testid="house-rule-reveal-role"');
    expect(hostHtml).toContain('data-testid="house-rule-tie-break"');
    expect(hostHtml).toContain('data-testid="house-rule-witch-self-heal"');

    const guestHtml = renderToStaticMarkup(
      <WaitingRoomView
        view={lobbyView}
        myAccountId="acc-guest"
        isHostOrAdmin={false}
        socketConnected={true}
        busy={false}
        error=""
        onStartGame={() => {}}
        onUpdateConfig={() => {}}
        onSendLobbyChat={() => {}}
        onCopyInvite={() => {}}
        onBackLobby={() => {}}
        onRetryLoad={() => {}}
      />,
    );
    expect(guestHtml).toContain('data-testid="house-rule-reveal-role" disabled=""');
  });

  it('renders Copy Replay Link CTA inside VictoryOverlay', () => {
    const finishedView = sampleRoomView('villager', 'finished');
    const html = renderToStaticMarkup(
      <VictoryOverlay
        view={finishedView}
        busy={false}
        onOpenInspector={() => {}}
        onRematch={() => {}}
        onBackLobby={() => {}}
        onMinimize={() => {}}
      />,
    );
    expect(html).toContain('data-testid="copy-replay-link-btn"');
    expect(html).toContain('Sao chép link Replay');
  });
});
