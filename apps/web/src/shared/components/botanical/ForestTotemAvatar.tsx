import { cn } from '../../lib/cn';

export interface ForestTotemInfo {
  id: 'owl' | 'wolf' | 'deer' | 'fox' | 'bear' | 'marten' | 'squirrel' | 'raven';
  label: string;
}

export const FOREST_TOTEMS: readonly ForestTotemInfo[] = [
  { id: 'owl', label: 'Cú Đêm' },
  { id: 'wolf', label: 'Sói Xám' },
  { id: 'deer', label: 'Hươu Sao' },
  { id: 'fox', label: 'Cáo Đỏ' },
  { id: 'bear', label: 'Gấu Thông' },
  { id: 'marten', label: 'Chồn Sương' },
  { id: 'squirrel', label: 'Sóc Nâu' },
  { id: 'raven', label: 'Quạ Rừng' },
] as const;

export function getTotemInfo(seatIndex: number): ForestTotemInfo {
  const safeIdx = Math.abs(Math.floor(seatIndex)) % FOREST_TOTEMS.length;
  return FOREST_TOTEMS[safeIdx];
}

export function getTotemLabel(seatIndex: number): string {
  return getTotemInfo(seatIndex).label;
}

function TotemPixels({ id }: { id: ForestTotemInfo['id'] }) {
  switch (id) {
    case 'owl':
      return (
        <>
          <rect x="3" y="2" width="2" height="2" fill="var(--pine-deep)" />
          <rect x="11" y="2" width="2" height="2" fill="var(--pine-deep)" />
          <rect x="3" y="4" width="10" height="8" fill="var(--primary)" />
          <rect x="4" y="5" width="3" height="3" fill="var(--background)" />
          <rect x="9" y="5" width="3" height="3" fill="var(--background)" />
          <rect x="5" y="6" width="1" height="1" fill="var(--foreground)" />
          <rect x="10" y="6" width="1" height="1" fill="var(--foreground)" />
          <rect x="7" y="8" width="2" height="2" fill="var(--grass-mid)" />
          <rect x="4" y="12" width="8" height="2" fill="var(--pine-deep)" />
        </>
      );
    case 'wolf':
      return (
        <>
          <rect x="3" y="2" width="2" height="3" fill="var(--pine-deep)" />
          <rect x="11" y="2" width="2" height="3" fill="var(--pine-deep)" />
          <rect x="3" y="5" width="10" height="7" fill="var(--muted-foreground)" />
          <rect x="5" y="7" width="2" height="2" fill="var(--background)" />
          <rect x="9" y="7" width="2" height="2" fill="var(--background)" />
          <rect x="6" y="10" width="4" height="3" fill="var(--foreground)" />
          <rect x="7" y="11" width="2" height="1" fill="var(--background)" />
        </>
      );
    case 'deer':
      return (
        <>
          <rect x="2" y="1" width="2" height="3" fill="var(--pine-deep)" />
          <rect x="4" y="2" width="1" height="2" fill="var(--pine-deep)" />
          <rect x="12" y="1" width="2" height="3" fill="var(--pine-deep)" />
          <rect x="11" y="2" width="1" height="2" fill="var(--pine-deep)" />
          <rect x="4" y="5" width="8" height="7" fill="var(--grass-mid)" />
          <rect x="5" y="7" width="2" height="2" fill="var(--foreground)" />
          <rect x="9" y="7" width="2" height="2" fill="var(--foreground)" />
          <rect x="6" y="10" width="4" height="3" fill="var(--background)" />
          <rect x="7" y="11" width="2" height="1" fill="var(--pine-deep)" />
        </>
      );
    case 'fox':
      return (
        <>
          <rect x="3" y="2" width="3" height="3" fill="var(--primary)" />
          <rect x="10" y="2" width="3" height="3" fill="var(--primary)" />
          <rect x="3" y="5" width="10" height="6" fill="var(--primary)" />
          <rect x="4" y="9" width="8" height="3" fill="var(--background)" />
          <rect x="5" y="7" width="2" height="2" fill="var(--foreground)" />
          <rect x="9" y="7" width="2" height="2" fill="var(--foreground)" />
          <rect x="7" y="11" width="2" height="2" fill="var(--pine-deep)" />
        </>
      );
    case 'bear':
      return (
        <>
          <rect x="2" y="3" width="3" height="3" fill="var(--pine-deep)" />
          <rect x="11" y="3" width="3" height="3" fill="var(--pine-deep)" />
          <rect x="3" y="5" width="10" height="8" fill="var(--pine-deep)" />
          <rect x="5" y="7" width="2" height="2" fill="var(--background)" />
          <rect x="9" y="7" width="2" height="2" fill="var(--background)" />
          <rect x="5" y="9" width="6" height="3" fill="var(--grass-mid)" />
          <rect x="7" y="10" width="2" height="1" fill="var(--foreground)" />
        </>
      );
    case 'marten':
      return (
        <>
          <rect x="3" y="3" width="2" height="2" fill="var(--pine-deep)" />
          <rect x="11" y="3" width="2" height="2" fill="var(--pine-deep)" />
          <rect x="3" y="5" width="10" height="7" fill="var(--primary)" />
          <rect x="4" y="6" width="8" height="3" fill="var(--pine-deep)" />
          <rect x="5" y="7" width="2" height="2" fill="var(--background)" />
          <rect x="9" y="7" width="2" height="2" fill="var(--background)" />
          <rect x="5" y="10" width="6" height="3" fill="var(--grass-mid)" />
          <rect x="7" y="10" width="2" height="1" fill="var(--foreground)" />
        </>
      );
    case 'squirrel':
      return (
        <>
          <rect x="4" y="2" width="2" height="3" fill="var(--grass-mid)" />
          <rect x="10" y="2" width="2" height="3" fill="var(--grass-mid)" />
          <rect x="3" y="5" width="10" height="7" fill="var(--grass-mid)" />
          <rect x="5" y="7" width="2" height="2" fill="var(--foreground)" />
          <rect x="9" y="7" width="2" height="2" fill="var(--foreground)" />
          <rect x="6" y="10" width="4" height="3" fill="var(--background)" />
          <rect x="12" y="8" width="2" height="5" fill="var(--pine-deep)" />
        </>
      );
    case 'raven':
    default:
      return (
        <>
          <rect x="4" y="3" width="8" height="9" fill="var(--foreground)" />
          <rect x="5" y="5" width="2" height="2" fill="var(--background)" />
          <rect x="9" y="5" width="2" height="2" fill="var(--background)" />
          <rect x="6" y="8" width="4" height="3" fill="var(--primary)" />
          <rect x="7" y="10" width="2" height="2" fill="var(--pine-deep)" />
        </>
      );
  }
}

export function ForestTotemAvatar({
  seatIndex,
  size = 32,
  dead = false,
  className,
}: {
  seatIndex: number;
  size?: number;
  dead?: boolean;
  className?: string;
}) {
  const totem = getTotemInfo(seatIndex);
  return (
    <span
      role="img"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-[2px] border border-border bg-muted/70',
        dead && 'opacity-50 grayscale',
        className,
      )}
      style={{ width: size, height: size }}
      title={totem.label}
      aria-label={`Linh vật ${totem.label}`}
      data-totem-id={totem.id}
    >
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
        className="h-[78%] w-[78%]"
      >
        <TotemPixels id={totem.id} />
      </svg>
    </span>
  );
}
