import { useState, type FormEventHandler } from 'react';
import type { WerewolfAgentStrategy, WerewolfRoomMode, WerewolfRoomSummary } from '@pyneath/contracts';
import {
  createWerewolfRoom,
  joinWerewolfByCode,
  joinWerewolfById,
  listWerewolfRooms,
} from '../../shared/api/clients/werewolf';
import { useResource } from '../../shared/api/useResource';
import { getStoredPlayerName, isGuestSession, saveStoredPlayerName, type AuthSession } from '../../shared/auth/auth';
import { ForestTotemAvatar } from '../../shared/components/botanical/ForestTotemAvatar';
import { PixelCornerTicks } from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Badge, Button, ErrorMessage, Input, Label } from '../../shared/components/ui';

const PHASE_LABEL: Record<string, string> = {
  lobby: 'Đang chờ trong phòng',
  night: 'Đêm tối',
  day_discussion: 'Ngày · Thảo luận',
  day_vote: 'Ngày · Bỏ phiếu',
  hunter_shot: 'Phát súng Thợ săn',
  finished: 'Đã kết thúc',
};

const MODE_LABEL: Record<WerewolfRoomMode, string> = {
  human_ai_mix: 'Người + AI (Mix)',
  human_party: 'Tiệc Bạn Bè',
  ai_arena: 'AI vs AI Spectator',
};

export function LobbyView({
  session,
  onEnterRoom,
  onOpenInspector,
  onOpenTournament,
  onNotice,
}: {
  session: AuthSession;
  onEnterRoom: (roomId: string) => void;
  onOpenInspector: (roomId: string) => void;
  onOpenTournament?: () => void;
  onNotice: (text: string) => void;
}) {
  const rooms = useResource(listWerewolfRooms);
  const [title, setTitle] = useState('Bàn Ma Sói Rừng Thông');
  const [mode, setMode] = useState<WerewolfRoomMode>('human_ai_mix');
  const [maxPlayers, setMaxPlayers] = useState<number>(6);
  const [strategy, setStrategy] = useState<WerewolfAgentStrategy>('tom_multi_agent');
  const [displayName, setDisplayName] = useState(() => getStoredPlayerName(session));
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const effectiveName = displayName.trim() || getStoredPlayerName(session);

  const persistName = () => {
    if (displayName.trim()) saveStoredPlayerName(session.subject, displayName.trim());
  };

  const handleQuickDemo = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    persistName();
    try {
      const created = await createWerewolfRoom({
        title: 'Bàn Rừng Thông (6 người)',
        mode: 'human_ai_mix',
        maxPlayers: 6,
        aiStrategy: 'tom_multi_agent',
        displayName: effectiveName,
      });
      onNotice(`Đã lập phòng chờ ${created.room.code}.`);
      onEnterRoom(created.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo bàn nhanh.');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchSpectatorArena = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const created = await createWerewolfRoom({
        title: 'Đấu Trường 6 Bot AI',
        mode: 'ai_arena',
        maxPlayers: 6,
        aiStrategy: 'tom_multi_agent',
      });
      onNotice(`Đã dựng đấu trường AI ${created.room.code}.`);
      onEnterRoom(created.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mở đấu trường AI.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    persistName();
    try {
      const created = await createWerewolfRoom({
        title: title.trim() || 'Bàn Ma Sói Rừng Thông',
        mode,
        maxPlayers,
        aiStrategy: strategy,
        displayName: mode === 'ai_arena' ? undefined : effectiveName,
      });
      onNotice(`Đã tạo phòng "${created.room.title}" (${created.room.code}).`);
      onEnterRoom(created.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo bàn mới.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy || !joinCode.trim()) return;
    setBusy(true);
    setError('');
    persistName();
    try {
      const joined = await joinWerewolfByCode({
        code: joinCode.trim().toUpperCase(),
        displayName: effectiveName,
      });
      onNotice(`Đã vào phòng ${joined.room.code}.`);
      onEnterRoom(joined.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tìm thấy mã bàn hoặc bàn đã bắt đầu.');
    } finally {
      setBusy(false);
    }
  };

  const handleResumeOrJoin = async (room: WerewolfRoomSummary) => {
    if (busy) return;
    setBusy(true);
    setError('');
    persistName();
    try {
      if (room.mode !== 'ai_arena' && room.status === 'lobby') {
        await joinWerewolfById(room.id, { displayName: effectiveName });
      }
      onEnterRoom(room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mở lại bàn chơi.');
    } finally {
      setBusy(false);
    }
  };

  const allRooms = rooms.data?.rooms ?? [];
  const activeOrResumeRooms = allRooms.filter(r => r.status === 'in_progress' || r.hostAccountId === session.subject);
  const openLobbyRooms = allRooms.filter(r => r.status === 'lobby' && r.hostAccountId !== session.subject);
  const finishedRooms = allRooms.filter(r => r.status === 'finished' && r.hostAccountId !== session.subject);

  const renderRoomCard = (room: WerewolfRoomSummary) => (
    <article
      key={room.id}
      className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-border bg-card/90 p-3.5 transition-colors hover:border-primary/40"
      data-testid={`room-card-${room.code}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <ForestTotemAvatar seatIndex={room.maxPlayers} size={36} />
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="truncate text-sm font-semibold text-foreground">{room.title}</strong>
            <Badge variant="outline" className="font-mono text-[11px]">
              {room.code}
            </Badge>
            <Badge variant={room.status === 'finished' ? 'secondary' : 'default'}>
              {PHASE_LABEL[room.phase] ?? room.phase}
            </Badge>
          </div>
          <p className="m-0 text-xs text-muted-foreground">
            {MODE_LABEL[room.mode]} · {room.seatCount}/{room.maxPlayers} ghế · Ngày {room.dayNumber}
            {room.winner ? ` · Thắng: ${room.winner === 'village' ? 'Dân làng' : 'Phe Sói'}` : ''}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={() => void handleResumeOrJoin(room)}>
          {room.status === 'finished' ? 'Xem lại bàn' : room.status === 'in_progress' ? 'Tiếp tục' : 'Vào phòng chờ'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onOpenInspector(room.id)}
        >
          Đồ thị &amp; God-View
        </Button>
      </div>
    </article>
  );

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6" aria-labelledby="lobby-heading">
      {/* 1. 2D Pixel Game Campfire Banner + Join by Code Strip */}
      <div className="ethereal-glass-pixel ethereal-sky relative grid items-center gap-4 overflow-hidden rounded-[2px] border border-primary/40 p-4 sm:p-5 lg:grid-cols-[auto_1fr_auto]">
        <PixelCornerTicks />
        <div className="relative z-10 flex items-center gap-3.5">
          <div className="flex flex-col items-center rounded-[2px] border border-primary/35 bg-[#111e18]/90 px-2.5 py-1.5 shadow-sm">
            <MartenMascot size="sm" pose="idle" />
            <span className="mt-0.5 font-mono text-[9.5px] font-semibold text-[#9de0a8]">Lửa Trại 2D</span>
          </div>
          <div className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="lobby-heading" className="m-0 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                Sảnh Làng Rừng Thông
              </h1>
              <Badge variant={session.role === 'admin' ? 'default' : 'secondary'}>
                {session.role === 'admin' ? 'Admin / Quản trò' : isGuestSession(session) ? 'Chơi nhanh' : 'Người chơi'}
              </Badge>
            </div>
            <p className="m-0 text-xs text-muted-foreground">
              Bước vào Bàn Tròn 2D Dưới Tán Thông: chọn chế độ chơi, nhập mã bàn mời hoặc tiếp tục ván đang chạy sau F5.
            </p>
          </div>
        </div>

        <div className="relative z-10 hidden lg:block" />

        <form onSubmit={handleJoinByCode} className="relative z-10 flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor="room-display-name" className="text-[11px]">
              Biệt danh
            </Label>
            <Input
              id="room-display-name"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              maxLength={60}
              className="h-9 w-36 text-xs"
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="join-room-code" className="text-[11px]">
              Mã phòng mời
            </Label>
            <Input
              id="join-room-code"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              placeholder="VD: PINE01"
              maxLength={12}
              className="h-9 w-32 font-mono uppercase"
            />
          </div>
          <Button type="submit" variant="outline" size="sm" className="h-9" disabled={busy || !joinCode.trim()}>
            Vào bàn
          </Button>
        </form>
      </div>

      <ErrorMessage message={error || rooms.error} retry={rooms.reload} />

      {/* 2. 3 Game Mode Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Card 1: Instant 6-Player Demo */}
        <article className="ethereal-glass-pixel relative flex flex-col justify-between gap-4 rounded-[2px] p-4 sm:p-5">
          <PixelCornerTicks />
          <div className="relative z-10 grid gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-semibold tracking-wider text-primary uppercase">
                01 · BẮT ĐẦU TRONG 1 CHẠM
              </span>
              <Badge variant="default">Phổ biến nhất</Badge>
            </div>
            <h2 className="m-0 text-base font-semibold text-foreground">Chơi nhanh 6 người + AI</h2>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground">
              Lập ngay bàn 6 ghế (bạn + 5 AI ToM Multi-Agent), đủ 2 Sói, Tiên Tri, Bảo Vệ, Phù Thủy và Dân Làng. Phù hợp để trải nghiệm hoặc demo ngay.
            </p>
          </div>
          <div className="relative z-10 grid gap-2">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map(idx => (
                <ForestTotemAvatar key={idx} seatIndex={idx} size={24} />
              ))}
            </div>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickDemo()}
              data-testid="quick-demo-btn"
              className="w-full"
            >
              Tạo bàn Demo 6 người ngay
            </Button>
          </div>
        </article>

        {/* Card 2: Custom Friends / Mix / Arena Room */}
        <form
          onSubmit={handleCreate}
          className="ethereal-glass-pixel relative flex flex-col justify-between gap-3 rounded-[2px] p-4 sm:p-5"
          aria-label="Tạo phòng Ma Sói tùy chỉnh"
        >
          <PixelCornerTicks />
          <div className="relative z-10 grid gap-2.5">
            <span className="font-mono text-[10.5px] font-semibold tracking-wider text-primary uppercase">
              02 · TÙY CHỈNH PHÒNG CHỜ
            </span>
            <h2 className="m-0 text-base font-semibold text-foreground">Tạo phòng bạn bè / Tùy chọn</h2>

            <div className="grid gap-1">
              <Label htmlFor="room-title" className="text-[11px]">
                Tên bàn chơi
              </Label>
              <Input
                id="room-title"
                value={title}
                onChange={e => setTitle(e.target.value)}
                minLength={2}
                maxLength={120}
                required
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Label htmlFor="room-mode" className="text-[11px]">
                  Chế độ
                </Label>
                <select
                  id="room-mode"
                  value={mode}
                  onChange={e => setMode(e.target.value as WerewolfRoomMode)}
                  className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs text-foreground"
                >
                  <option value="human_ai_mix">Người + AI (Mix)</option>
                  <option value="human_party">Tiệc Bạn Bè</option>
                  <option value="ai_arena">AI vs AI Spectator</option>
                </select>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="room-max-players" className="text-[11px]">
                  Số ghế (5–8)
                </Label>
                <select
                  id="room-max-players"
                  value={maxPlayers}
                  onChange={e => setMaxPlayers(Number(e.target.value))}
                  className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs text-foreground"
                >
                  <option value={5}>5 người (1 Sói)</option>
                  <option value={6}>6 người (2 Sói)</option>
                  <option value={7}>7 người (+ Thợ săn)</option>
                  <option value={8}>8 người (Đủ bộ)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-1">
              <Label htmlFor="room-strategy" className="text-[11px]">
                Chiến lược AI Players
              </Label>
              <select
                id="room-strategy"
                value={strategy}
                onChange={e => setStrategy(e.target.value as WerewolfAgentStrategy)}
                className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs text-foreground"
              >
                <option value="tom_multi_agent">ToM Multi-Agent (Ma trận nghi ngờ)</option>
                <option value="single_prompt">Single Prompt Baseline</option>
                <option value="rule_baseline">Rule Baseline</option>
              </select>
            </div>
          </div>

          <Button type="submit" variant="secondary" disabled={busy} data-testid="create-room-btn" className="relative z-10 w-full">
            {busy ? 'Đang dựng phòng…' : 'Lập phòng chờ →'}
          </Button>
        </form>

        {/* Card 3: AI Arena & Tournament Benchmark */}
        <article className="ethereal-glass-pixel relative flex flex-col justify-between gap-4 rounded-[2px] p-4 sm:p-5">
          <PixelCornerTicks />
          <div className="relative z-10 grid gap-2">
            <span className="font-mono text-[10.5px] font-semibold tracking-wider text-primary uppercase">
              03 · GIÁM SÁT &amp; THỰC NGHIỆM
            </span>
            <h2 className="m-0 text-base font-semibold text-foreground">Đấu Trường AI Spectator</h2>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground">
              Xem 6 tác tử AI tự đấu Ma Sói với góc nhìn God-View hoặc chạy Giải đấu Ablation + 55 mẫu tấn công Prompt Injection.
            </p>
          </div>
          <div className="relative z-10 grid gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void handleLaunchSpectatorArena()}
              className="w-full"
            >
              Xem 6 Bot AI Tự Đấu Ngay
            </Button>
            {onOpenTournament && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onOpenTournament}
                className="w-full text-xs"
              >
                <StaticIcon name="dashboard" size={13} />
                <span>Mở Giải Đấu Ablation (Benchmark)</span>
              </Button>
            )}
          </div>
        </article>
      </div>

      {/* 3. Active Rooms & F5 Resume Strip */}
      <div className="grid gap-4">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <h2 className="m-0 text-sm font-semibold text-foreground">
            Ván đang tham gia (Resume sau F5) &amp; Phòng đang mở
          </h2>
          <Button type="button" variant="outline" size="sm" onClick={() => rooms.reload()}>
            Làm mới
          </Button>
        </div>

        {rooms.loading ? (
          <p role="status" className="m-0 text-xs text-muted-foreground">
            Đang đồng bộ danh sách phòng từ PostgreSQL…
          </p>
        ) : allRooms.length === 0 ? (
          <div className="rounded-[2px] border border-dashed border-border bg-card/40 p-6 text-center text-xs text-muted-foreground">
            Chưa có bàn nào đang mở. Bấm <strong>&ldquo;Tạo bàn Demo 6 người ngay&rdquo;</strong> để bước vào phòng chờ đầu tiên.
          </div>
        ) : (
          <div className="grid gap-4">
            {activeOrResumeRooms.length > 0 && (
              <div className="grid gap-2">
                <span className="font-mono text-[10.5px] font-medium tracking-wider text-primary uppercase">
                  Phòng của bạn &amp; Đang diễn ra
                </span>
                <div className="grid gap-2.5">{activeOrResumeRooms.map(renderRoomCard)}</div>
              </div>
            )}

            {openLobbyRooms.length > 0 && (
              <div className="grid gap-2">
                <span className="font-mono text-[10.5px] font-medium tracking-wider text-muted-foreground uppercase">
                  Phòng đang chờ bạn bè vào thêm
                </span>
                <div className="grid gap-2.5">{openLobbyRooms.map(renderRoomCard)}</div>
              </div>
            )}

            {finishedRooms.length > 0 && (
              <div className="grid gap-2">
                <span className="font-mono text-[10.5px] font-medium tracking-wider text-muted-foreground uppercase">
                  Lịch sử ván đã xong
                </span>
                <div className="grid gap-2.5">{finishedRooms.slice(0, 6).map(renderRoomCard)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
