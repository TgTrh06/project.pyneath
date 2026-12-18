import { getTotemInfo } from '../../shared/components/botanical/ForestTotemAvatar';
import { cn } from '../../shared/lib/cn';

const SPECIES_HEAD_COLOR: Record<string, { main: string; trim: string; accent: string }> = {
  owl: { main: '#8b6f47', trim: '#e7dcc8', accent: '#f59e0b' },
  wolf: { main: '#64748b', trim: '#e2e8f0', accent: '#334155' },
  deer: { main: '#b47442', trim: '#fde68a', accent: '#5c3b20' },
  fox: { main: '#d96b27', trim: '#fff7ed', accent: '#27272a' },
  bear: { main: '#6b4423', trim: '#d6b48a', accent: '#3f2612' },
  marten: { main: '#79512f', trim: '#fef3c7', accent: '#2a1d12' },
  squirrel: { main: '#b45309', trim: '#fef3c7', accent: '#78350f' },
  raven: { main: '#27272a', trim: '#a1a1aa', accent: '#f59e0b' },
};

const CLOAK_COLORS: readonly string[] = [
  '#1d6b48',
  '#2c5282',
  '#9a4f1b',
  '#7b2053',
  '#0e697d',
  '#4d7c0f',
  '#b45309',
  '#3755db',
];

function SpeciesHead({
  id,
  sleeping,
}: {
  id: string;
  sleeping: boolean;
}) {
  const colors = SPECIES_HEAD_COLOR[id] ?? SPECIES_HEAD_COLOR.owl;
  const eyeFill = sleeping ? '#1e293b' : '#09090b';
  const eyeHighlight = '#ffffff';

  return (
    <g>
      {/* Ears / Antlers / Horns */}
      {id === 'deer' && (
        <>
          <rect x="7" y="4" width="2" height="5" fill={colors.accent} />
          <rect x="9" y="5" width="2" height="2" fill={colors.accent} />
          <rect x="23" y="4" width="2" height="5" fill={colors.accent} />
          <rect x="21" y="5" width="2" height="2" fill={colors.accent} />
        </>
      )}
      {(id === 'wolf' || id === 'fox' || id === 'owl') && (
        <>
          <rect x="8" y="6" width="3" height="4" fill={colors.main} />
          <rect x="21" y="6" width="3" height="4" fill={colors.main} />
        </>
      )}
      {(id === 'bear' || id === 'marten' || id === 'squirrel') && (
        <>
          <rect x="8" y="7" width="4" height="3" fill={colors.main} />
          <rect x="20" y="7" width="4" height="3" fill={colors.main} />
        </>
      )}

      {/* Squirrel bushy tail peeking behind */}
      {id === 'squirrel' && (
        <rect x="23" y="16" width="4" height="10" fill={colors.main} />
      )}

      {/* Head Base with dark outline */}
      <rect x="8" y="9" width="16" height="12" fill="#18181b" />
      <rect x="9" y="10" width="14" height="10" fill={colors.main} />

      {/* Face Patch / Muzle */}
      <rect x="11" y="15" width="10" height="5" fill={colors.trim} />

      {/* Eyes */}
      {sleeping ? (
        <>
          <rect x="11" y="13" width="3" height="1" fill={eyeFill} />
          <rect x="18" y="13" width="3" height="1" fill={eyeFill} />
        </>
      ) : (
        <>
          <rect x="11" y="12" width="3" height="3" fill={eyeFill} />
          <rect x="18" y="12" width="3" height="3" fill={eyeFill} />
          <rect x="12" y="12" width="1" height="1" fill={eyeHighlight} />
          <rect x="19" y="12" width="1" height="1" fill={eyeHighlight} />
        </>
      )}

      {/* Nose / Beak */}
      <rect x="15" y="16" width="2" height="2" fill={colors.accent} />
    </g>
  );
}

export function PixelVillagerSprite({
  seatIndex,
  alive = true,
  sleeping = false,
  speaking = false,
  thinking = false,
  selected = false,
  isMe = false,
  facingLeft = false,
  size = 64,
  className,
}: {
  seatIndex: number;
  alive?: boolean;
  sleeping?: boolean;
  speaking?: boolean;
  thinking?: boolean;
  selected?: boolean;
  isMe?: boolean;
  facingLeft?: boolean;
  size?: number;
  className?: string;
}) {
  const totem = getTotemInfo(seatIndex);
  const cloak = CLOAK_COLORS[Math.abs(seatIndex) % CLOAK_COLORS.length];

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center select-none',
        className,
      )}
      style={{ width: size, height: Math.round(size * 1.15) }}
      data-totem-id={totem.id}
      aria-hidden="true"
    >
      {/* Rotating/pulsing target reticle below tree stump when selectable */}
      {selected && (
        <span
          className="pixel-stage-reticle pointer-events-none absolute inset-x-1 bottom-0 h-5 rounded-full border-2 border-dashed border-primary bg-primary/20"
        />
      )}

      <svg
        viewBox="0 0 32 38"
        shapeRendering="crispEdges"
        className={cn(
          'h-full w-full overflow-visible',
          facingLeft && '-scale-x-100',
        )}
      >
        {/* Ground shadow + Pixel Wooden Tree Stump */}
        <ellipse cx="16" cy="34" rx="11" ry="3.2" fill="rgba(0,0,0,0.28)" />
        <rect x="8" y="29" width="16" height="6" fill="#4a3222" />
        <rect x="9" y="28" width="14" height="2" fill="#9c6b43" />
        <rect x="11" y="30" width="3" height="4" fill="#3a2517" />
        <rect x="18" y="30" width="2" height="4" fill="#5c3b20" />

        {!alive ? (
          <>
            {/* Mossy Gravestone + Floating Pixel Ghost */}
            <rect x="10" y="20" width="12" height="11" fill="#52525b" />
            <rect x="12" y="18" width="8" height="2" fill="#71717a" />
            <rect x="11" y="21" width="10" height="8" fill="#9ca3af" />
            <rect x="15" y="22" width="2" height="6" fill="#52525b" />
            <rect x="13" y="24" width="6" height="2" fill="#52525b" />
            <rect x="10" y="27" width="4" height="2" fill="#4fa173" />
            <rect x="18" y="28" width="4" height="2" fill="#287a52" />

            <g className="pixel-stage-ghost" opacity="0.86">
              <rect x="11" y="6" width="10" height="10" fill="#e2e8f0" />
              <rect x="13" y="4" width="6" height="2" fill="#f8fafc" />
              <rect x="11" y="16" width="2" height="2" fill="#cbd5e1" />
              <rect x="15" y="16" width="2" height="2" fill="#cbd5e1" />
              <rect x="19" y="16" width="2" height="2" fill="#cbd5e1" />
              <rect x="13" y="9" width="2" height="2" fill="#1e293b" />
              <rect x="17" y="9" width="2" height="2" fill="#1e293b" />
            </g>
          </>
        ) : (
          <g className={cn(speaking ? 'pixel-stage-speak' : 'pixel-stage-bob')}>
            {/* Villager Cloaked Body sitting on Stump */}
            <rect x="8" y="19" width="16" height="11" fill="#18181b" />
            <rect x="9" y="20" width="14" height="9" fill={cloak} />
            <rect x="13" y="20" width="6" height="9" fill={isMe ? '#fef08a' : '#e7e5e4'} opacity="0.24" />
            {/* Little pixel paws */}
            <rect x="7" y="24" width="3" height="3" fill="#e7dcc8" />
            <rect x="22" y="24" width="3" height="3" fill="#e7dcc8" />

            <SpeciesHead id={totem.id} sleeping={sleeping} />
          </g>
        )}
      </svg>

      {/* Sleeping Zzz Overlay */}
      {alive && sleeping && (
        <span
          className="pixel-stage-zzz pointer-events-none absolute -top-1 right-0 font-mono text-[10px] font-bold text-[#9de0a8] drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]"
          data-testid="sprite-zzz"
        >
          Zzz
        </span>
      )}

      {/* AI Thinking Cloud */}
      {alive && thinking && !sleeping && (
        <span className="pointer-events-none absolute -top-2 right-0 rounded-[2px] border border-primary/60 bg-card px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-primary shadow-sm animate-pulse">
          ...
        </span>
      )}
    </span>
  );
}

export function PixelEmptyStump({ seatNumber }: { seatNumber: number }) {
  return (
    <div className="relative inline-flex h-[70px] w-[60px] flex-col items-center justify-end select-none">
      <span className="mb-1 rounded-[2px] border border-dashed border-primary/60 bg-card/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
        #{seatNumber}
      </span>
      <svg viewBox="0 0 32 16" shapeRendering="crispEdges" className="h-7 w-11" aria-hidden="true">
        <ellipse cx="16" cy="12" rx="11" ry="3.2" fill="rgba(0,0,0,0.25)" />
        <rect x="8" y="6" width="16" height="7" fill="#4a3222" />
        <rect x="9" y="5" width="14" height="2" fill="#9c6b43" />
        <rect x="11" y="7" width="3" height="5" fill="#3a2517" />
        <rect x="18" y="8" width="2" height="4" fill="#5c3b20" />
      </svg>
    </div>
  );
}

