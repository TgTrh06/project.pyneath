import { domMax, LazyMotion } from 'motion/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WerewolfRoomView } from '@pyneath/contracts';
import { PixelVillagerSprite } from './PixelVillagerSprite';
import { getSeatCoord } from './roundTableLayout';
import { RoundTableStage } from './RoundTableStage';

function buildFixtureView(phase: 'lobby' | 'night' | 'day_vote', role: 'villager' | 'werewolf'): WerewolfRoomView {
  return {
    room: {
      id: '00000000-0000-0000-0000-000000000002',
      code: 'ROUND1',
      title: 'Bàn Tròn Rừng Thông',
      hostAccountId: 'acc-0',
      mode: 'human_ai_mix',
      status: phase === 'lobby' ? 'lobby' : 'in_progress',
      phase,
      dayNumber: phase === 'lobby' ? 0 : 1,
      version: 1,
      winner: null,
      maxPlayers: 6,
      roleSet: ['werewolf', 'werewolf', 'seer', 'guard', 'witch', 'villager'],
      houseRules: {
        revealRoleOnDeath: true,
        tieBreakRule: 'no_lynch',
        witchCanSelfHeal: true,
      },
      seatCount: 6,
      createdAt: '2026-12-18T00:00:00Z',
      updatedAt: '2026-12-18T00:00:00Z',
    },
    seats: Array.from({ length: 6 }, (_, i) => ({
      id: `s${i}`,
      seatIndex: i,
      accountId: i === 0 ? 'acc-0' : null,
      displayName: i === 0 ? 'Minh' : `Bot ${i}`,
      isAi: i > 0,
      aiStrategy: i > 0 ? 'tom_multi_agent' : null,
      aiPersona: i > 0 ? 'analytical' : null,
      alive: i !== 5,
      revealedRole: i === 5 ? 'villager' : null,
    })),
    myPrivate:
      phase === 'lobby'
        ? null
        : {
            seatId: 's0',
            role,
            teammates: role === 'werewolf' ? ['s1'] : [],
            seerInspections: [],
            guardLastProtectedSeatId: null,
            witchHealAvailable: false,
            witchPoisonAvailable: false,
            witchWolfVictimSeatId: null,
            canActNow: true,
            pendingActionTypes: phase === 'day_vote' ? ['day_vote'] : role === 'werewolf' ? ['wolf_kill'] : [],
          },
    messages: [
      {
        id: 'msg-pub-1',
        roomId: '00000000-0000-0000-0000-000000000002',
        dayNumber: 1,
        phase: 'day_vote',
        channel: 'public',
        senderSeatId: 's1',
        senderName: 'Bot 1',
        content: 'Tôi nghi ngờ Bot 2 đêm qua.',
        threadId: null,
        citedMessageIds: [],
        createdAt: '2026-12-18T00:01:00Z',
      },
      {
        id: 'msg-wolf-secret',
        roomId: '00000000-0000-0000-0000-000000000002',
        dayNumber: 1,
        phase: 'night',
        channel: 'werewolf',
        senderSeatId: 's1',
        senderName: 'Bot 1',
        content: 'Mật Hang Sói: cắn Bot 3!',
        threadId: null,
        citedMessageIds: [],
        createdAt: '2026-12-18T00:00:30Z',
      },
    ],
    threads: [],
    votes:
      phase === 'day_vote'
        ? [{ id: 'v1', dayNumber: 1, voterSeatId: 's1', targetSeatId: 's2', reason: 'Nghi vấn', createdAt: '2026-12-18T00:02:00Z' }]
        : [],
    gmNarration: 'Lửa trại đang cháy sáng.',
    canAccessGodView: false,
  };
}

describe('2D RoundTableStage, PixelVillagerSprite & circular geometry', () => {
  it('computes non-overlapping circular positions for 5 to 8 seats', () => {
    for (const total of [5, 6, 7, 8]) {
      const coords = Array.from({ length: total }, (_, idx) => getSeatCoord(idx, total));
      expect(coords).toHaveLength(total);
      for (let i = 0; i < coords.length; i++) {
        for (let j = i + 1; j < coords.length; j++) {
          const dist = Math.hypot(coords[i].xPct - coords[j].xPct, coords[i].yPct - coords[j].yPct);
          expect(dist).toBeGreaterThan(20);
        }
      }
    }
  });

  it('renders alive, sleeping Zzz, and dead gravestone/ghost sprite states', () => {
    const aliveHtml = renderToStaticMarkup(<PixelVillagerSprite seatIndex={0} alive sleeping />);
    expect(aliveHtml).toContain('data-totem-id="owl"');
    expect(aliveHtml).toContain('data-testid="sprite-zzz"');

    const deadHtml = renderToStaticMarkup(<PixelVillagerSprite seatIndex={1} alive={false} />);
    expect(deadHtml).toContain('pixel-stage-ghost');
    expect(deadHtml).not.toContain('data-testid="sprite-zzz"');
  });

  it('renders 2D clearing canvas, vote arrows, speech bubbles, and strictly isolates Hang Sói speech bubbles', () => {
    const villagerVoteHtml = renderToStaticMarkup(
      <LazyMotion features={domMax}>
        <RoundTableStage
          view={buildFixtureView('day_vote', 'villager')}
          mode="active"
          myAccountId="acc-0"
          onCopyCode={() => {}}
        />
      </LazyMotion>,
    );
    expect(villagerVoteHtml).toContain('data-testid="forest-clearing-canvas"');
    expect(villagerVoteHtml).toContain('data-testid="table-vfx-svg"');
    expect(villagerVoteHtml).toContain('data-testid="vfx-vote-beam-s1"');
    expect(villagerVoteHtml).toContain('data-testid="speech-bubble-1"');
    expect(villagerVoteHtml).not.toContain('Mật Hang Sói');
    expect(villagerVoteHtml).toContain('data-testid="secret-role-card"');

    const wolfHtml = renderToStaticMarkup(
      <LazyMotion features={domMax}>
        <RoundTableStage
          view={buildFixtureView('night', 'werewolf')}
          mode="active"
          myAccountId="acc-0"
          recentVfx={{ key: 'k1', kind: 'wolf_claw', targetSeatId: 's2' }}
        />
      </LazyMotion>,
    );
    expect(wolfHtml).toContain('data-testid="skill-vfx-wolf_claw"');
    expect(wolfHtml).toContain('Bot 1');
    expect(wolfHtml).toContain('Đồng đội Sói');
  });
});

