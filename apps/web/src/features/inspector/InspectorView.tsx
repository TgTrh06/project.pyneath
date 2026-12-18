import { useEffect, useState } from 'react';
import type { WerewolfGodView, WerewolfRoomView } from '@pyneath/contracts';
import { ApiRequestError } from '../../shared/api/transport';
import { getWerewolfGodView, getWerewolfRoom } from '../../shared/api/clients/werewolf';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { GodViewPanel } from './GodViewPanel';
import { VotingGraphCanvas } from './VotingGraphCanvas';

export function InspectorView({
  roomId,
  onBackRoom,
}: {
  roomId: string;
  onBackRoom: (id: string) => void;
}) {
  const [roomView, setRoomView] = useState<WerewolfRoomView | null>(null);
  const [godView, setGodView] = useState<WerewolfGodView | null>(null);
  const [aclBlocked, setAclBlocked] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const rv = await getWerewolfRoom(roomId);
      setRoomView(rv);
      if (!rv.canAccessGodView) {
        setGodView(null);
        setAclBlocked(true);
      } else {
        try {
          const gv = await getWerewolfGodView(roomId);
          setGodView(gv);
          setAclBlocked(false);
        } catch (err) {
          if (err instanceof ApiRequestError && err.status === 403) {
            setGodView(null);
            setAclBlocked(true);
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu phân tích.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [roomId]);

  const days = roomView
    ? Array.from(new Set(roomView.votes.map(v => v.dayNumber))).sort((a, b) => a - b)
    : [];

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="inspector-heading">
      <WorkspaceHeader
        icon="dag"
        title="Voting Graph & God-View Inspector"
        headingId="inspector-heading"
        badge={roomView ? <Badge variant="outline">{roomView.room.code}</Badge> : undefined}
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => onBackRoom(roomId)}>
            Quay lại bàn chơi
          </Button>
        }
      />

      <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-5 sm:px-6">
        <ErrorMessage message={error} retry={() => void loadAll()} />

        {loading && !roomView ? (
          <p role="status" className="text-xs text-muted-foreground">
            Đang tải đồ thị bỏ phiếu và nhật ký suy luận…
          </p>
        ) : (
          roomView && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Lọc theo ngày:</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedDay === 'all' ? 'default' : 'outline'}
                    onClick={() => setSelectedDay('all')}
                  >
                    Tất cả
                  </Button>
                  {days.map(day => (
                    <Button
                      key={day}
                      type="button"
                      size="sm"
                      variant={selectedDay === day ? 'default' : 'outline'}
                      onClick={() => setSelectedDay(day)}
                    >
                      Ngày {day}
                    </Button>
                  ))}
                </div>
                {roomView.room.houseRules && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="inspector-house-rules">
                    <Badge variant="outline" className="text-[10.5px]">
                      {roomView.room.houseRules.revealRoleOnDeath ? 'Lật vai khi loại' : 'Ẩn vai khi loại'}
                    </Badge>
                    <Badge variant="outline" className="text-[10.5px]">
                      {roomView.room.houseRules.tieBreakRule === 'random_among_tied' ? 'Hòa: Ngẫu nhiên' : 'Hòa: Không treo'}
                    </Badge>
                    <Badge variant="outline" className="text-[10.5px]">
                      {roomView.room.houseRules.witchCanSelfHeal ? 'Phù Thủy tự cứu: Có' : 'Phù Thủy tự cứu: Không'}
                    </Badge>
                  </div>
                )}
              </div>

              <VotingGraphCanvas
                seats={roomView.seats}
                votes={roomView.votes}
                selectedDay={selectedDay}
              />

              <GodViewPanel godView={godView} aclBlocked={aclBlocked} />
            </>
          )
        )}
      </div>
    </section>
  );
}
