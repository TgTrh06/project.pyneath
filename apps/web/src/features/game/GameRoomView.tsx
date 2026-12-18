import { useCallback, useEffect, useRef, useState, type FormEventHandler } from 'react';
import type { WerewolfActionType, WerewolfPhase, WerewolfRoomView } from '@pyneath/contracts';
import {
  advanceWerewolfPhase,
  getWerewolfRoom,
  postWerewolfMessage,
  rematchWerewolfRoom,
  runWerewolfAiTurn,
  startWerewolfRoom,
  submitWerewolfAction,
  updateWerewolfRoomConfig,
} from '../../shared/api/clients/werewolf';
import type { AuthSession } from '../../shared/auth/auth';
import { PixelPineLogo } from '../../shared/components/botanical/PineGrassAccents';
import { Badge, Button, ErrorMessage, Input } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { connectWerewolfSocket } from '../../shared/realtime/werewolfSocket';
import { playCue, speakNarration, stopNarration } from '../../shared/audio/soundEngine';
import { updateGamePreferences, useGamePreferences } from '../../shared/theme/gamePreferences';
import { setPhaseThemeOverride } from '../../shared/theme/theme';
import { InspectorView } from '../inspector/public-api';
import { MartenNarratorBanner } from './MartenNarratorBanner';
import { RoleRevealOverlay } from './RoleRevealOverlay';
import type { ActiveSkillVfx, SkillVfxKind } from './TableVfxOverlay';
import { ThreadDisentanglementPanel } from './ThreadDisentanglementPanel';
import { VictoryOverlay } from './VictoryOverlay';
import { VillageTableStage } from './VillageTableStage';
import { WaitingRoomView } from './WaitingRoomView';

const PHASE_DURATION_SECONDS: Partial<Record<WerewolfPhase, number>> = {
  night: 35,
  day_discussion: 60,
  day_vote: 30,
  hunter_shot: 25,
};

const PHASE_HUD_LABEL: Record<WerewolfPhase, string> = {
  lobby: 'Phòng chờ',
  night: 'Màn Đêm',
  day_discussion: 'Thảo luận',
  day_vote: 'Bỏ phiếu',
  hunter_shot: 'Phát súng cuối',
  finished: 'Kết thúc',
};

function formatClock(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function GameRoomView({
  roomId,
  session,
  initialView,
  onBackLobby,
  onOpenInspector,
  onNotice,
}: {
  roomId: string;
  session: AuthSession;
  initialView?: WerewolfRoomView;
  onBackLobby: () => void;
  onOpenInspector: (id: string) => void;
  onNotice: (text: string) => void;
}) {
  const gamePrefs = useGamePreferences();
  const [view, setView] = useState<WerewolfRoomView | null>(initialView ?? null);
  const [loading, setLoading] = useState(!initialView);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [channelTab, setChannelTab] = useState<'public' | 'werewolf' | 'private'>('public');
  const [mobileTab, setMobileTab] = useState<'table' | 'chat' | 'threads'>('table');
  const [showThreadsDesktop, setShowThreadsDesktop] = useState(true);
  const [chatPanelOpen, setChatPanelOpen] = useState(true);
  const [chatText, setChatText] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);
  const [victoryDismissed, setVictoryDismissed] = useState(false);
  const [roleRevealDismissed, setRoleRevealDismissed] = useState(false);
  const [autoFlowPaused, setAutoFlowPaused] = useState(!gamePrefs.autoFlowDefault);
  const [recentVfx, setRecentVfx] = useState<ActiveSkillVfx | null>(null);
  const [phaseBannerKey, setPhaseBannerKey] = useState<string | null>(null);
  const [phaseClock, setPhaseClock] = useState<{ key: string; secondsLeft: number }>({
    key: '',
    secondsLeft: 35,
  });

  const busyRef = useRef(false);
  const aiTriggeredPhaseRef = useRef<string | null>(null);
  const advanceTriggeredPhaseRef = useRef<string | null>(null);
  const prevPhaseKeyRef = useRef<string | null>(null);
  const prevNarrationRef = useRef<string | null>(null);

  const loadRoom = useCallback(async () => {
    try {
      const next = await getWerewolfRoom(roomId);
      setView(next);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải bàn chơi.');
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (!initialView) void loadRoom();
    const disconnect = connectWerewolfSocket(roomId, {
      onState: next => {
        setView(next);
        setError('');
      },
      onStatusChange: setSocketConnected,
    });
    return () => {
      disconnect();
    };
  }, [roomId, initialView, loadRoom]);

  // Automatic Smooth Day/Night Botanical Theme Transition (respects Game Preferences)
  const currentPhase = view?.room.phase;
  useEffect(() => {
    if (!currentPhase) return;
    if (!gamePrefs.autoPhaseTheme) {
      setPhaseThemeOverride(null);
      return;
    }
    if (currentPhase === 'night') {
      setPhaseThemeOverride('dark');
    } else if (currentPhase === 'day_discussion' || currentPhase === 'day_vote') {
      setPhaseThemeOverride('light');
    } else {
      setPhaseThemeOverride(null);
    }
  }, [currentPhase, gamePrefs.autoPhaseTheme]);

  useEffect(() => {
    return () => {
      setPhaseThemeOverride(null);
      stopNarration();
    };
  }, []);

  useEffect(() => {
    if (!gamePrefs.ttsNarratorEnabled) {
      stopNarration();
    }
  }, [gamePrefs.ttsNarratorEnabled]);

  useEffect(() => {
    prevPhaseKeyRef.current = null;
    prevNarrationRef.current = null;
  }, [roomId]);

  useEffect(() => {
    if (!view) return;
    const nextPhaseKey = `${view.room.dayNumber}:${view.room.phase}`;
    if (prevPhaseKeyRef.current === null) {
      prevPhaseKeyRef.current = nextPhaseKey;
      return;
    }
    if (prevPhaseKeyRef.current !== nextPhaseKey) {
      prevPhaseKeyRef.current = nextPhaseKey;
      if (gamePrefs.cinematicOverlays && view.room.status === 'in_progress') {
        setPhaseBannerKey(nextPhaseKey);
        window.setTimeout(() => {
          setPhaseBannerKey(cur => (cur === nextPhaseKey ? null : cur));
        }, 2300);
      }
      if (view.room.phase === 'night') {
        playCue('night_fall', gamePrefs.sfxEnabled);
      } else if (view.room.phase === 'day_discussion') {
        playCue('dawn_break', gamePrefs.sfxEnabled);
      } else if (view.room.phase === 'finished') {
        playCue('victory', gamePrefs.sfxEnabled);
      }
    }
  }, [view, view?.room.dayNumber, view?.room.phase, view?.room.status, gamePrefs.sfxEnabled, gamePrefs.cinematicOverlays]);

  useEffect(() => {
    if (!view) return;
    const narration = view.gmNarration ?? '';
    if (prevNarrationRef.current === null) {
      prevNarrationRef.current = narration;
      return;
    }
    if (prevNarrationRef.current !== narration) {
      prevNarrationRef.current = narration;
      if (narration) {
        speakNarration(narration, gamePrefs.ttsNarratorEnabled);
      }
    }
  }, [view, view?.gmNarration, gamePrefs.ttsNarratorEnabled]);

  const canUseWolfChannel = view?.myPrivate?.role === 'werewolf' && view.room.status !== 'lobby';
  useEffect(() => {
    if (channelTab === 'werewolf' && !canUseWolfChannel) {
      setChannelTab('public');
    }
  }, [canUseWolfChannel, channelTab]);

  // Phase clock reset on phase change
  const phaseKey = view ? `${view.room.dayNumber}:${view.room.phase}` : '';
  useEffect(() => {
    if (!view || view.room.status !== 'in_progress') {
      setPhaseClock({ key: '', secondsLeft: 35 });
      return;
    }
    setSelectedTargetId(null);
    setPhaseClock({
      key: phaseKey,
      secondsLeft: PHASE_DURATION_SECONDS[view.room.phase] ?? 35,
    });
    if (view.room.phase === 'finished') {
      setVictoryDismissed(false);
    }
  }, [phaseKey, view?.room.status, view?.room.phase]);

  // Countdown tick
  useEffect(() => {
    if (!view || view.room.status !== 'in_progress' || autoFlowPaused) return;
    const timer = window.setInterval(() => {
      setPhaseClock(prev =>
        prev.key === phaseKey && prev.secondsLeft > 0
          ? { key: prev.key, secondsLeft: prev.secondsLeft - 1 }
          : prev,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view?.room.status, autoFlowPaused, phaseKey]);

  const runMutation = useCallback(async (work: () => Promise<WerewolfRoomView>): Promise<WerewolfRoomView | null> => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const next = await work();
      setView(next);
      return next;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực hiện thao tác.');
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const isHostOrAdmin = Boolean(view && (view.room.hostAccountId === session.subject || session.role === 'admin'));

  // Hybrid Auto-Flow: automatically trigger AI turns once per new phase (1200ms debounce so manual E2E clicks never race)
  useEffect(() => {
    if (!view || !isHostOrAdmin || view.room.status !== 'in_progress' || autoFlowPaused) return;
    if (view.room.phase === 'hunter_shot' || view.room.phase === 'lobby' || view.room.phase === 'finished') return;
    if (aiTriggeredPhaseRef.current === phaseKey) return;

    const timer = window.setTimeout(() => {
      if (aiTriggeredPhaseRef.current === phaseKey || busyRef.current) return;
      aiTriggeredPhaseRef.current = phaseKey;
      void runMutation(() => runWerewolfAiTurn(roomId));
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [view, isHostOrAdmin, autoFlowPaused, phaseKey, roomId, runMutation]);

  // Hybrid Auto-Flow: advance automatically when countdown hits 0 for the matching phaseKey
  useEffect(() => {
    if (!view || !isHostOrAdmin || view.room.status !== 'in_progress' || autoFlowPaused) return;
    if (phaseClock.key !== phaseKey || phaseClock.secondsLeft > 0) return;
    if (advanceTriggeredPhaseRef.current === phaseKey || busyRef.current) return;
    advanceTriggeredPhaseRef.current = phaseKey;
    void runMutation(() => advanceWerewolfPhase(roomId));
  }, [view, isHostOrAdmin, autoFlowPaused, phaseClock, phaseKey, roomId, runMutation]);

  const handleSendChat: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (!chatText.trim() || !view) return;
    const targetChannel: 'public' | 'werewolf' =
      channelTab === 'werewolf' && canUseWolfChannel ? 'werewolf' : 'public';
    const textToSend = chatText.trim();
    setChatText('');
    await runMutation(() => postWerewolfMessage(roomId, { channel: targetChannel, content: textToSend }));
  };

  const handleJumpToMessage = (messageId: string) => {
    setChannelTab('public');
    setMobileTab('chat');
    setHighlightedMsgId(messageId);
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-message-id="${messageId}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleCopyInvite = (kind: 'code' | 'link') => {
    if (!view) return;
    if (kind === 'code') {
      Promise.resolve(navigator.clipboard?.writeText(view.room.code)).catch(() => {});
      onNotice(`Đã sao chép mã bàn ${view.room.code}.`);
    } else {
      const link = `${window.location.origin}/#join/${view.room.code}`;
      Promise.resolve(navigator.clipboard?.writeText(link)).catch(() => {});
      onNotice(`Đã sao chép link mời #join/${view.room.code}.`);
    }
  };

  if (loading && !view) {
    return (
      <section className="mx-auto max-w-md p-8 text-center">
        <p role="status" className="text-sm text-muted-foreground">
          Đang khôi phục bàn chơi từ PostgreSQL…
        </p>
      </section>
    );
  }

  if (!view) {
    return (
      <section className="mx-auto grid max-w-md gap-3 p-8">
        <ErrorMessage message={error || 'Không tìm thấy bàn chơi.'} retry={() => void loadRoom()} />
        <Button type="button" variant="outline" size="sm" onClick={onBackLobby}>
          Quay lại Sảnh Làng
        </Button>
      </section>
    );
  }

  // Dedicated Pre-Game Waiting Room when in lobby status
  if (view.room.status === 'lobby') {
    return (
      <WaitingRoomView
        view={view}
        myAccountId={session.subject}
        isHostOrAdmin={isHostOrAdmin}
        socketConnected={socketConnected}
        busy={busy}
        error={error}
        onStartGame={() => void runMutation(() => startWerewolfRoom(roomId))}
        onUpdateConfig={patch => void runMutation(() => updateWerewolfRoomConfig(roomId, patch))}
        onSendLobbyChat={content => void runMutation(() => postWerewolfMessage(roomId, { channel: 'public', content }))}
        onCopyInvite={handleCopyInvite}
        onBackLobby={onBackLobby}
        onRetryLoad={() => void loadRoom()}
      />
    );
  }

  const mySeat = view.seats.find(s => s.id === view.myPrivate?.seatId) ?? null;
  const isDeadInActiveGame = Boolean(view.room.status === 'in_progress' && mySeat && !mySeat.alive);
  const filteredMessages = view.messages.filter(m => {
    if (channelTab === 'werewolf') return m.channel === 'werewolf';
    if (channelTab === 'private') return m.channel === 'seer' || m.channel === 'guard' || m.channel === 'witch';
    return m.channel === 'public' || m.channel === 'gm_narration' || m.channel === 'system';
  });

  // Check once-per-game Role Reveal storage key
  const roleRevealStorageKey = mySeat ? `pyneath:role-revealed:${roomId}:${mySeat.id}` : '';
  const alreadyRevealedInSession =
    roleRevealStorageKey &&
    typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem(roleRevealStorageKey) === '1';
  const showRoleReveal = Boolean(
    gamePrefs.cinematicOverlays &&
      !roleRevealDismissed &&
      !alreadyRevealedInSession &&
      view.room.status === 'in_progress' &&
      view.room.dayNumber === 1 &&
      view.room.phase === 'night' &&
      view.myPrivate &&
      mySeat,
  );

  const dismissRoleReveal = () => {
    setRoleRevealDismissed(true);
    try {
      if (roleRevealStorageKey && typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(roleRevealStorageKey, '1');
      }
    } catch {
      // Storage optional
    }
  };

  const handleRematch = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const nextRoom = await rematchWerewolfRoom(roomId);
      onNotice(`Đã dựng phòng tái đấu ${nextRoom.room.code}.`);
      window.location.hash = `room/${nextRoom.room.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo ván tái đấu.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="flex min-h-dvh flex-1 flex-col bg-background pb-16 lg:pb-0" aria-labelledby="room-heading">
      {/* Compact Minimal Fullscreen Game HUD */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/92 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <PixelPineLogo className="h-5 w-5 shrink-0 text-primary" />
            <h1 id="room-heading" className="m-0 truncate text-sm font-semibold text-foreground">
              {view.room.title}
            </h1>
            <Badge variant="outline" className="hidden font-mono text-[11px] sm:inline-flex">
              {view.room.code}
            </Badge>
          </div>

          {/* Center Phase + Countdown Pill */}
          <div className="flex items-center gap-2">
            <Badge variant={view.room.phase === 'night' ? 'default' : 'secondary'}>
              {PHASE_HUD_LABEL[view.room.phase]} · N{view.room.dayNumber}
            </Badge>
            {view.room.status === 'in_progress' && (
              <span
                className="rounded-[2px] border border-border bg-background px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-foreground"
                title="Thời gian còn lại của pha hiện tại"
              >
                {autoFlowPaused
                  ? 'Tạm dừng'
                  : formatClock(
                      phaseClock.key === phaseKey
                        ? phaseClock.secondsLeft
                        : (PHASE_DURATION_SECONDS[view.room.phase] ?? 35),
                    )}
              </span>
            )}
          </div>

          {/* Right Host Controls + Inspector Drawer + Lobby Back */}
          <div className="flex flex-wrap items-center gap-1.5">
            {view.room.status === 'in_progress' && (
              <>
                {isHostOrAdmin && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="autoflow-toggle-btn"
                    onClick={() => setAutoFlowPaused(prev => !prev)}
                    className="h-8 px-2 text-xs"
                  >
                    {autoFlowPaused ? 'Bật tự chạy' : 'Tạm dừng'}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  data-testid="ai-turn-btn"
                  onClick={() => {
                    aiTriggeredPhaseRef.current = phaseKey;
                    void runMutation(() => runWerewolfAiTurn(roomId));
                  }}
                >
                  Lượt AI
                </Button>
                {isHostOrAdmin && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    data-testid="advance-phase-btn"
                    onClick={() => {
                      advanceTriggeredPhaseRef.current = phaseKey;
                      void runMutation(() => advanceWerewolfPhase(roomId));
                    }}
                  >
                    Chuyển pha
                  </Button>
                )}
              </>
            )}
            <Button
              type="button"
              size="sm"
              variant={gamePrefs.sfxEnabled ? 'secondary' : 'ghost'}
              aria-pressed={gamePrefs.sfxEnabled}
              aria-label={gamePrefs.sfxEnabled ? 'SFX: Bật — Tắt âm thanh hiệu ứng' : 'SFX: Tắt — Bật âm thanh hiệu ứng'}
              data-testid="toggle-sfx-btn"
              className="h-8 px-2 text-xs"
              onClick={() => {
                const next = !gamePrefs.sfxEnabled;
                updateGamePreferences({ sfxEnabled: next });
                if (next) playCue('message_ping', true);
              }}
            >
              {gamePrefs.sfxEnabled ? 'SFX: Bật' : 'SFX: Tắt'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={gamePrefs.ttsNarratorEnabled ? 'secondary' : 'ghost'}
              aria-pressed={gamePrefs.ttsNarratorEnabled}
              aria-label={
                gamePrefs.ttsNarratorEnabled
                  ? 'Giọng đọc: Bật — Tắt giọng đọc Quản Trò'
                  : 'Giọng đọc: Tắt — Bật giọng đọc Quản Trò'
              }
              data-testid="toggle-tts-btn"
              className="h-8 px-2 text-xs"
              onClick={() => {
                const next = !gamePrefs.ttsNarratorEnabled;
                updateGamePreferences({ ttsNarratorEnabled: next });
                if (!next) stopNarration();
              }}
            >
              {gamePrefs.ttsNarratorEnabled ? 'Giọng đọc: Bật' : 'Giọng đọc: Tắt'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="toggle-chat-panel-btn"
              className="hidden lg:inline-flex"
              onClick={() => setChatPanelOpen(prev => !prev)}
            >
              {chatPanelOpen ? 'Ẩn Chat' : 'Hiện Chat'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="open-inspector-btn"
              onClick={() => setInspectorDrawerOpen(true)}
            >
              Voting Graph &amp; God-View
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onBackLobby}>
              Sảnh
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 gap-3 px-3 py-3 sm:px-6">
        <MartenNarratorBanner
          room={view.room}
          narration={view.gmNarration}
          socketConnected={socketConnected}
          onCopyCode={() => handleCopyInvite('code')}
        />

        <ErrorMessage message={error} retry={() => void loadRoom()} />

        {/* Active 2D Full-Bleed Game Stage + Collapsible Side-Panel */}
        <div
          className={cn(
            'grid gap-4',
            chatPanelOpen ? 'lg:grid-cols-[minmax(0,1fr)_350px]' : 'lg:grid-cols-1',
          )}
        >
          {/* Left Stage: 2D Round Table + Sprites + VFX + Secret Role Tarot Card + RPG Action Dock */}
          <div className={cn(mobileTab === 'table' ? 'block' : 'hidden lg:block')}>
            <VillageTableStage
              view={view}
              selectedTargetId={selectedTargetId}
              onSelectTarget={setSelectedTargetId}
              busy={busy}
              aiThinking={busy}
              recentVfx={recentVfx}
              phaseBannerKey={phaseBannerKey}
              onCopyCode={() => handleCopyInvite('code')}
              onSubmitAction={(actionType: WerewolfActionType, targetSeatId: string | null, reason?: string) =>
                void runMutation(async () => {
                  const updated = await submitWerewolfAction(roomId, { actionType, targetSeatId, reason });
                  const vfxMap: Partial<Record<WerewolfActionType, SkillVfxKind>> = {
                    wolf_kill: 'wolf_claw',
                    guard_protect: 'guard_shield',
                    seer_inspect: 'seer_beam',
                    witch_heal: 'witch_heal',
                    witch_poison: 'witch_poison',
                    hunter_shoot: 'hunter_shot',
                  };
                  const vfxKind = vfxMap[actionType];
                  if (vfxKind && targetSeatId) {
                    const key = `${vfxKind}:${Date.now()}`;
                    setRecentVfx({
                      key,
                      kind: vfxKind,
                      fromSeatId: updated.myPrivate?.seatId,
                      targetSeatId,
                    });
                    window.setTimeout(() => {
                      setRecentVfx(cur => (cur?.key === key ? null : cur));
                    }, 1600);
                  }
                  if (actionType === 'day_vote') {
                    playCue('vote_cast', gamePrefs.sfxEnabled);
                  }
                  // In solo human_ai_mix rooms, give AI turns + auto-advance feel snappy once solo player commits Night/Vote action
                  const humanCount = updated.seats.filter(s => !s.isAi && s.alive).length;
                  if (
                    isHostOrAdmin &&
                    !autoFlowPaused &&
                    humanCount <= 1 &&
                    updated.myPrivate &&
                    !updated.myPrivate.canActNow &&
                    (updated.room.phase === 'night' || updated.room.phase === 'day_vote')
                  ) {
                    window.setTimeout(() => {
                      if (!busyRef.current && advanceTriggeredPhaseRef.current !== `${updated.room.dayNumber}:${updated.room.phase}`) {
                        advanceTriggeredPhaseRef.current = `${updated.room.dayNumber}:${updated.room.phase}`;
                        void runMutation(() => advanceWerewolfPhase(roomId));
                      }
                    }, 1800);
                  }
                  return updated;
                })
              }
            />
          </div>

          {/* Right Stage: Collapsible Game Side-Panel (Live Chat + Thread Citations) */}
          <div className={cn('grid content-start gap-3', !chatPanelOpen && mobileTab === 'table' && 'lg:hidden')}>
            <div
              className={cn(
                'flex min-h-[420px] flex-col rounded-[2px] border border-border bg-card',
                mobileTab === 'chat' ? 'flex' : 'hidden lg:flex',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-border px-3 py-2">
                <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Kênh thảo luận">
                  <Button
                    type="button"
                    role="tab"
                    aria-selected={channelTab === 'public'}
                    size="sm"
                    variant={channelTab === 'public' ? 'default' : 'ghost'}
                    onClick={() => setChannelTab('public')}
                    data-testid="tab-public-chat"
                  >
                    Làng (Công khai)
                  </Button>
                  {canUseWolfChannel && (
                    <Button
                      type="button"
                      role="tab"
                      aria-selected={channelTab === 'werewolf'}
                      size="sm"
                      variant={channelTab === 'werewolf' ? 'destructive' : 'ghost'}
                      onClick={() => setChannelTab('werewolf')}
                      data-testid="tab-werewolf-chat"
                    >
                      Hang Sói (Mật)
                    </Button>
                  )}
                  {view.myPrivate && view.myPrivate.role !== 'villager' && view.myPrivate.role !== 'werewolf' && (
                    <Button
                      type="button"
                      role="tab"
                      aria-selected={channelTab === 'private'}
                      size="sm"
                      variant={channelTab === 'private' ? 'secondary' : 'ghost'}
                      onClick={() => setChannelTab('private')}
                    >
                      Kênh Riêng
                    </Button>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="hidden h-7 px-2 font-mono text-[11px] lg:inline-flex"
                  data-testid="toggle-threads-btn"
                  onClick={() => setShowThreadsDesktop(prev => !prev)}
                >
                  Luồng #msg ({view.threads.length})
                </Button>
              </div>

              <div
                className="max-h-[440px] flex-1 space-y-2 overflow-y-auto p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                data-testid="chat-feed"
                tabIndex={0}
                aria-label="Lịch sử thảo luận"
              >
                {filteredMessages.map(msg => {
                  const isHighlighted = highlightedMsgId === msg.id;
                  const isGm = msg.channel === 'gm_narration' || msg.channel === 'system';
                  return (
                    <div
                      key={msg.id}
                      data-message-id={msg.id}
                      className={cn(
                        'grid gap-0.5 rounded-[2px] border px-3 py-2 text-xs transition-all',
                        isGm ? 'border-primary/30 bg-primary/[0.04]' : 'border-border bg-background/80',
                        isHighlighted && 'bg-primary/10 ring-2 ring-primary',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <strong className="text-foreground">{msg.senderName}</strong>
                        <span className="font-mono">
                          N{msg.dayNumber} · {msg.id.slice(-6)}
                        </span>
                      </div>
                      <p className="m-0 leading-relaxed text-foreground">{msg.content}</p>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSendChat} className="flex items-center gap-2 border-t border-border p-3">
                <Input
                  value={chatText}
                  onChange={e => setChatText(e.target.value)}
                  placeholder={
                    isDeadInActiveGame
                      ? 'Bạn đã ngã xuống (chế độ quan sát)…'
                      : channelTab === 'werewolf'
                        ? 'Nhắn mật trong Hang Sói…'
                        : 'Phát biểu suy luận hoặc tranh luận công khai…'
                  }
                  maxLength={800}
                  disabled={busy || channelTab === 'private' || isDeadInActiveGame}
                  data-testid="chat-input"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || !chatText.trim() || channelTab === 'private' || isDeadInActiveGame}
                  data-testid="chat-send-btn"
                >
                  Gửi
                </Button>
              </form>
            </div>

            <div
              className={cn(
                mobileTab === 'threads' ? 'block' : showThreadsDesktop ? 'hidden lg:block' : 'hidden',
              )}
            >
              <ThreadDisentanglementPanel threads={view.threads} onJumpToMessage={handleJumpToMessage} />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom 3-Tab Switcher */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-border bg-card/95 px-2 pt-1 pb-[calc(6px+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
        aria-label="Chuyển vùng bàn chơi"
      >
        <button
          type="button"
          onClick={() => setMobileTab('table')}
          className={cn(
            'h-10 cursor-pointer rounded-[2px] text-xs font-semibold',
            mobileTab === 'table' ? 'bg-primary/14 text-primary' : 'text-muted-foreground',
          )}
        >
          Bàn Làng
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('chat')}
          className={cn(
            'h-10 cursor-pointer rounded-[2px] text-xs font-semibold',
            mobileTab === 'chat' ? 'bg-primary/14 text-primary' : 'text-muted-foreground',
          )}
        >
          Chat ({filteredMessages.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('threads')}
          className={cn(
            'h-10 cursor-pointer rounded-[2px] text-xs font-semibold',
            mobileTab === 'threads' ? 'bg-primary/14 text-primary' : 'text-muted-foreground',
          )}
        >
          Luồng #msg ({view.threads.length})
        </button>
      </nav>

      {/* Once-per-game Secret Role Reveal Overlay */}
      {showRoleReveal && view.myPrivate && mySeat && (
        <RoleRevealOverlay
          role={view.myPrivate.role}
          seatIndex={mySeat.seatIndex}
          teammateNames={view.myPrivate.teammates.map(
            id => view.seats.find(s => s.id === id)?.displayName ?? id,
          )}
          onDismiss={dismissRoleReveal}
        />
      )}

      {/* Post-Game Victory Overlay */}
      {view.room.status === 'finished' && !victoryDismissed && !inspectorDrawerOpen && (
        <VictoryOverlay
          view={view}
          busy={busy}
          onOpenInspector={() => setInspectorDrawerOpen(true)}
          onRematch={() => void handleRematch()}
          onBackLobby={onBackLobby}
          onMinimize={() => setVictoryDismissed(true)}
          onNotice={onNotice}
        />
      )}

      {/* Slide-Over Voting Graph & God-View Inspector Drawer (keeps Socket.IO live) */}
      {inspectorDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Voting Graph và God-View Inspector"
          data-testid="inspector-drawer"
          onClick={event => {
            if (event.target === event.currentTarget) setInspectorDrawerOpen(false);
          }}
        >
          <div className="flex h-dvh w-full max-w-5xl flex-col overflow-y-auto border-l border-border bg-background shadow-2xl">
            <div className="flex items-center justify-end border-b border-border/70 px-4 py-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  setInspectorDrawerOpen(false);
                  onOpenInspector(roomId);
                }}
              >
                Mở toàn trang Inspector →
              </Button>
            </div>
            <InspectorView
              roomId={roomId}
              onBackRoom={() => setInspectorDrawerOpen(false)}
            />
          </div>
        </div>
      )}
    </section>
  );
}
