import { cn } from '../../lib/cn';
import {
  VERUNE_GLYPHS,
  VERUNE_WORDMARK_STROKE_WIDTH,
  VERUNE_WORDMARK_VIEW_BOX,
} from './lettering';

export function VeruneWordmark({ className = 'h-[17px] w-auto' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={VERUNE_WORDMARK_VIEW_BOX}
      fill="none"
      stroke="currentColor"
      strokeWidth={VERUNE_WORDMARK_STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      aria-hidden="true"
      data-brand="wordmark"
    >
      {VERUNE_GLYPHS.map((glyph, index) => (
        <path key={index} data-letter={glyph.letter} d={glyph.path} />
      ))}
    </svg>
  );
}

export function VeroIcon({
  className = 'size-6 rounded-md',
  alt = '',
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <picture className="inline-flex shrink-0">
      <source srcSet="/vero-icon.webp" type="image/webp" />
      <img
        src="/vero-icon-64.png"
        alt={alt}
        width={64}
        height={64}
        decoding="async"
        aria-hidden={alt === '' ? true : undefined}
        data-brand="vero-icon"
        className={cn('object-cover select-none', className)}
      />
    </picture>
  );
}

export function VeroMascot({
  className = 'size-16',
  alt = 'Linh vật Vero',
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <picture className="inline-flex shrink-0">
      <source srcSet="/vero-mascot.webp" type="image/webp" />
      <img
        src="/vero-mascot.png"
        alt={alt}
        width={256}
        height={256}
        decoding="async"
        data-brand="vero-mascot"
        className={cn('object-contain select-none', className)}
      />
    </picture>
  );
}

export function VeruneLogo({
  iconClassName = 'size-6 rounded-md',
  wordmarkClassName = 'h-[17px] w-auto',
  className,
}: {
  iconClassName?: string;
  wordmarkClassName?: string;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)} data-brand="logo-lockup">
      <VeroIcon className={iconClassName} />
      <VeruneWordmark className={wordmarkClassName} />
    </span>
  );
}

/** Compact icon emblem (used in collapsed rail and compact branding slots). */
export function VeruneInitial({ className = 'size-7 rounded-lg' }: { className?: string }) {
  return <VeroIcon className={className} />;
}
