import { cn } from '../../lib/cn';

export type MartenMascotPose =
  | 'idle'
  | 'focus'
  | 'thinking'
  | 'guiding'
  | 'guardrail'
  | 'happy'
  | 'rest'
  | 'sit'
  | 'stand'
  | 'stretch';
export type MartenMascotSize = 'xs' | 'sm' | 'md' | 'lg';

const sizeClasses: Record<MartenMascotSize, string> = {
  xs: 'h-7 w-8',
  sm: 'h-[46px] w-[52px]',
  md: 'h-16 w-[72px]',
  lg: 'h-[92px] w-[104px]',
};

/** 16-bit Pixel Art SVG pine marten mascot with smooth 60fps CSS animations. */
export function MartenMascot({
  pose = 'idle',
  size = 'md',
  className = '',
  label,
}: {
  pose?: MartenMascotPose;
  size?: MartenMascotSize;
  className?: string;
  label?: string;
}) {
  return (
    <span
      className={cn(
        'marten-mascot inline-flex shrink-0 items-center justify-center leading-none',
        `marten-mascot--${pose}`,
        sizeClasses[size],
        className,
      )}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 96 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
        className="marten-mascot__svg block h-full w-full"
      >
        {/* Fluffy Pixel Tail */}
        <g className="marten-mascot__tail">
          <rect x="64" y="48" width="12" height="12" fill="#2A1D12" />
          <rect x="70" y="38" width="12" height="14" fill="#2A1D12" />
          <rect x="62" y="50" width="10" height="8" fill="#5C3B20" />
          <rect x="68" y="42" width="10" height="10" fill="#79512F" />
          <rect x="74" y="34" width="8" height="8" fill="#2A1D12" />
          <rect x="74" y="36" width="6" height="8" fill="#A47247" />
        </g>

        {/* Body Silhouette Outline & Chestnut Coat */}
        <rect x="26" y="44" width="36" height="24" fill="#2A1D12" />
        <rect x="22" y="48" width="44" height="16" fill="#2A1D12" />
        <rect x="28" y="46" width="32" height="18" fill="#79512F" />
        <rect x="26" y="50" width="36" height="12" fill="#79512F" />

        {/* Warm Cream Throat Bib */}
        <rect x="34" y="46" width="20" height="12" fill="#F4D7A5" />
        <rect x="38" y="56" width="12" height="6" fill="#F4D7A5" />

        {/* Pixel Paws */}
        <rect x="28" y="64" width="12" height="8" fill="#2A1D12" />
        <rect x="30" y="66" width="8" height="4" fill="#3D2918" />
        <rect x="48" y="64" width="12" height="8" fill="#2A1D12" />
        <rect x="50" y="66" width="8" height="4" fill="#3D2918" />

        {/* Head Group */}
        <g className="marten-mascot__head">
          {/* Ears */}
          <rect x="24" y="12" width="12" height="12" fill="#2A1D12" />
          <rect x="26" y="14" width="8" height="8" fill="#79512F" />
          <rect x="28" y="16" width="4" height="4" fill="#E1B77B" />

          <rect x="52" y="12" width="12" height="12" fill="#2A1D12" />
          <rect x="54" y="14" width="8" height="8" fill="#79512F" />
          <rect x="56" y="16" width="4" height="4" fill="#E1B77B" />

          {/* Head Block Outline & Warm Coat */}
          <rect x="24" y="18" width="40" height="26" fill="#2A1D12" />
          <rect x="20" y="22" width="48" height="18" fill="#2A1D12" />
          <rect x="26" y="20" width="36" height="22" fill="#8C5F38" />
          <rect x="24" y="24" width="40" height="14" fill="#8C5F38" />
          {/* Soft crown highlight */}
          <rect x="34" y="20" width="20" height="4" fill="#A47247" />

          {/* Cream Muzzle & Tiny Nose */}
          <rect x="34" y="34" width="20" height="8" fill="#F7F4E9" />
          <rect x="38" y="32" width="12" height="4" fill="#F7F4E9" />
          <rect x="42" y="34" width="4" height="3" fill="#2A1D12" />
          <rect x="40" y="39" width="8" height="2" fill="#2A1D12" />

          {/* Rosy happy blush pixels */}
          {pose === 'happy' && (
            <>
              <rect x="28" y="34" width="4" height="3" fill="#E58B73" />
              <rect x="56" y="34" width="4" height="3" fill="#E58B73" />
            </>
          )}

          {/* Pixel Eyes */}
          {pose === 'rest' ? (
            <>
              <rect x="30" y="29" width="8" height="2" fill="#2A1D12" />
              <rect x="50" y="29" width="8" height="2" fill="#2A1D12" />
            </>
          ) : (
            <g className="marten-mascot__eyes">
              <rect x="32" y="26" width="5" height="6" fill="#1E1710" />
              <rect x="32" y="26" width="2" height="2" fill="#FFFDF7" />
              <rect x="51" y="26" width="5" height="6" fill="#1E1710" />
              <rect x="51" y="26" width="2" height="2" fill="#FFFDF7" />
            </g>
          )}
        </g>

        {/* Square Pixel Thought Cubes */}
        {pose === 'thinking' && (
          <g className="marten-mascot__thought" fill="#E1B77B">
            <rect x="72" y="18" width="4" height="4" />
            <rect x="78" y="12" width="6" height="6" />
            <rect x="86" y="5" width="7" height="7" />
          </g>
        )}

        {/* Warm Guiding Lantern & Pointer Cue */}
        {pose === 'guiding' && (
          <g className="marten-mascot__lantern">
            <rect x="10" y="42" width="12" height="3" fill="#2A1D12" />
            <rect x="12" y="34" width="2" height="8" fill="#5C3B20" />
            <rect x="8" y="22" width="10" height="12" fill="#2A1D12" />
            <rect x="10" y="24" width="6" height="8" fill="#FBBF24" />
            <rect x="11" y="25" width="4" height="4" fill="#FEF3C7" />
            <rect x="10" y="20" width="6" height="2" fill="#5C3B20" />
          </g>
        )}

        {/* Raised Botanical Shield Badge for Guardrail Block/Verify */}
        {pose === 'guardrail' && (
          <g className="marten-mascot__shield">
            <rect x="6" y="30" width="18" height="20" fill="#18573B" />
            <rect x="8" y="32" width="14" height="16" fill="#34D399" />
            <rect x="10" y="34" width="10" height="12" fill="#ECFDF5" />
            <rect x="8" y="50" width="14" height="4" fill="#18573B" />
            <rect x="11" y="54" width="8" height="3" fill="#18573B" />
            <rect x="13" y="38" width="2" height="6" fill="#18573B" />
            <rect x="15" y="40" width="4" height="2" fill="#18573B" />
            <rect x="17" y="36" width="2" height="4" fill="#18573B" />
          </g>
        )}
      </svg>
    </span>
  );
}
