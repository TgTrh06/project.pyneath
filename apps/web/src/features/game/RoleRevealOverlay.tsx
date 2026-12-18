import { useEffect } from 'react';
import type { WerewolfRole } from '@pyneath/contracts';
import { PixelCornerTicks } from '../../shared/components/botanical/PineGrassAccents';
import { Badge, Button } from '../../shared/components/ui';
import { PixelVillagerSprite } from './PixelVillagerSprite';

const ROLE_INFO: Record<WerewolfRole, { name: string; team: string; isWolf: boolean; power: string }> = {
  werewolf: {
    name: 'Ma Sói',
    team: 'Phe Sói (Ẩn danh)',
    isWolf: true,
    power: 'Mỗi đêm họp kín trong Hang Sói để chọn 1 nạn nhân. Ban ngày hãy hòa mình vào Dân Làng.',
  },
  seer: {
    name: 'Tiên Tri',
    team: 'Phe Dân Làng',
    isWolf: false,
    power: 'Mỗi đêm soi 1 người để biết người đó là Ma Sói hay Dân Làng. Dẫn dắt suy luận ban ngày khéo léo.',
  },
  guard: {
    name: 'Bảo Vệ',
    team: 'Phe Dân Làng',
    isWolf: false,
    power: 'Che chắn 1 người thoát khỏi cú cắn đêm. Không được bảo vệ cùng một người 2 đêm liên tiếp.',
  },
  witch: {
    name: 'Phù Thủy',
    team: 'Phe Dân Làng',
    isWolf: false,
    power: 'Sở hữu 1 bình Cứu và 1 bình Độc trong suốt ván đấu. Biết nạn nhân vừa bị Sói chọn mỗi đêm.',
  },
  hunter: {
    name: 'Thợ Săn',
    team: 'Phe Dân Làng',
    isWolf: false,
    power: 'Khi ngã xuống dù bị Sói cắn hay bị treo cổ, bạn có quyền nổ phát súng cuối kéo theo 1 người.',
  },
  villager: {
    name: 'Dân Làng',
    team: 'Phe Dân Làng',
    isWolf: false,
    power: 'Không có năng lực đêm nhưng lá phiếu ban ngày và tư duy đọc luồng #msg của bạn quyết định thắng bại.',
  },
};

export function RoleRevealOverlay({
  role,
  seatIndex,
  teammateNames,
  onDismiss,
}: {
  role: WerewolfRole;
  seatIndex: number;
  teammateNames: string[];
  onDismiss: () => void;
}) {
  const info = ROLE_INFO[role];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-reveal-heading"
      data-testid="role-reveal-overlay"
      onClick={event => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <div className="pixel-card-flip ethereal-glass-pixel relative grid w-full max-w-md justify-items-center gap-4 rounded-[2px] border border-primary/55 bg-card p-6 text-center shadow-2xl">
        <PixelCornerTicks />

        <span className="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
          Lá bài bí mật · Đêm 1 bắt đầu
        </span>

        <PixelVillagerSprite seatIndex={seatIndex} alive={true} size={76} />

        <div className="grid gap-1.5">
          <div className="flex items-center justify-center gap-2">
            <h2 id="role-reveal-heading" className="m-0 text-2xl font-bold tracking-tight text-foreground">
              {info.name}
            </h2>
            <Badge variant={info.isWolf ? 'destructive' : 'default'}>{info.team}</Badge>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted-foreground sm:text-sm">{info.power}</p>
        </div>

        {teammateNames.length > 0 && (
          <div className="w-full rounded-[2px] border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-foreground">
            Đồng đội Hang Sói: <strong>{teammateNames.join(', ')}</strong>
          </div>
        )}

        <Button
          type="button"
          size="default"
          className="w-full"
          data-testid="dismiss-role-reveal-btn"
          onClick={onDismiss}
        >
          Nhận vai &amp; Bước vào Đêm 1
        </Button>
      </div>
    </div>
  );
}
