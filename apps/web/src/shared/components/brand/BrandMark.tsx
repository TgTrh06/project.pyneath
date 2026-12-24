import { VERUNE_GLYPHS, VERUNE_INITIAL_PATH, VERUNE_INITIAL_VIEW_BOX, VERUNE_WORDMARK_VIEW_BOX } from './lettering';

export function VeruneWordmark({ className = 'h-auto w-32' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={VERUNE_WORDMARK_VIEW_BOX} fill="currentColor" fillRule="evenodd" className={className} aria-hidden="true" data-brand="wordmark">
      {VERUNE_GLYPHS.map((glyph, index) => <path key={index} data-letter={glyph.letter} transform={`translate(${glyph.x} 0)`} d={glyph.path} />)}
    </svg>
  );
}

export function VeruneInitial({ className = 'size-7' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={VERUNE_INITIAL_VIEW_BOX} fill="currentColor" fillRule="evenodd" className={className} aria-hidden="true" data-brand="initial">
      <path data-letter="V" d={VERUNE_INITIAL_PATH} />
    </svg>
  );
}
