import type { SVGProps } from 'react';

export type ChessPieceCode =
  | 'wK'
  | 'wQ'
  | 'wR'
  | 'wB'
  | 'wN'
  | 'wP'
  | 'bK'
  | 'bQ'
  | 'bR'
  | 'bB'
  | 'bN'
  | 'bP';

export const PIECE_LABELS_VI: Record<ChessPieceCode, string> = {
  wK: 'Vua Trắng',
  wQ: 'Hậu Trắng',
  wR: 'Xe Trắng',
  wB: 'Tượng Trắng',
  wN: 'Mã Trắng',
  wP: 'Tốt Trắng',
  bK: 'Vua Đen',
  bQ: 'Hậu Đen',
  bR: 'Xe Đen',
  bB: 'Tượng Đen',
  bN: 'Mã Đen',
  bP: 'Tốt Đen',
};

export function pieceFromFenChar(char: string): ChessPieceCode | null {
  switch (char) {
    case 'K':
      return 'wK';
    case 'Q':
      return 'wQ';
    case 'R':
      return 'wR';
    case 'B':
      return 'wB';
    case 'N':
      return 'wN';
    case 'P':
      return 'wP';
    case 'k':
      return 'bK';
    case 'q':
      return 'bQ';
    case 'r':
      return 'bR';
    case 'b':
      return 'bB';
    case 'n':
      return 'bN';
    case 'p':
      return 'bP';
    default:
      return null;
  }
}

interface Palette {
  outline: string;
  body: string;
  shade: string;
  highlight: string;
  accent: string;
}

const WHITE_PALETTE: Palette = {
  outline: '#161b18',
  body: '#f7f3e6',
  shade: '#d4ccb8',
  highlight: '#ffffff',
  accent: '#d99b26',
};

const BLACK_PALETTE: Palette = {
  outline: '#0d110f',
  body: '#2a332e',
  shade: '#1a201d',
  highlight: '#7d8c83',
  accent: '#e0a938',
};

type PixelRect = { x: number; y: number; w: number; h: number; fill: keyof Palette };

/**
 * 16x16 pixel grid art sprites for each piece type (King, Queen, Rook, Bishop, Knight, Pawn).
 * Crisp integer coordinates so shapeRendering="crispEdges" stays razor-sharp at any scale.
 */
const PIECE_SPRITES: Record<'K' | 'Q' | 'R' | 'B' | 'N' | 'P', PixelRect[]> = {
  P: [
    // Outline
    { x: 6, y: 3, w: 4, h: 1, fill: 'outline' },
    { x: 5, y: 4, w: 6, h: 4, fill: 'outline' },
    { x: 6, y: 8, w: 4, h: 3, fill: 'outline' },
    { x: 4, y: 11, w: 8, h: 2, fill: 'outline' },
    { x: 3, y: 13, w: 10, h: 2, fill: 'outline' },
    // Body
    { x: 6, y: 4, w: 4, h: 3, fill: 'body' },
    { x: 7, y: 7, w: 2, h: 4, fill: 'body' },
    { x: 5, y: 11, w: 6, h: 1, fill: 'body' },
    { x: 4, y: 13, w: 8, h: 1, fill: 'body' },
    // Highlights & Shading
    { x: 6, y: 4, w: 2, h: 1, fill: 'highlight' },
    { x: 6, y: 5, w: 1, h: 2, fill: 'highlight' },
    { x: 9, y: 5, w: 1, h: 2, fill: 'shade' },
    { x: 8, y: 8, w: 1, h: 3, fill: 'shade' },
    { x: 9, y: 13, w: 3, h: 1, fill: 'shade' },
    { x: 4, y: 13, w: 2, h: 1, fill: 'highlight' },
  ],
  R: [
    // Outline battlements
    { x: 3, y: 2, w: 3, h: 2, fill: 'outline' },
    { x: 7, y: 2, w: 2, h: 2, fill: 'outline' },
    { x: 10, y: 2, w: 3, h: 2, fill: 'outline' },
    { x: 3, y: 4, w: 10, h: 2, fill: 'outline' },
    { x: 4, y: 6, w: 8, h: 6, fill: 'outline' },
    { x: 3, y: 12, w: 10, h: 3, fill: 'outline' },
    // Body
    { x: 4, y: 3, w: 1, h: 2, fill: 'body' },
    { x: 7, y: 3, w: 2, h: 2, fill: 'body' },
    { x: 11, y: 3, w: 1, h: 2, fill: 'body' },
    { x: 4, y: 4, w: 8, h: 1, fill: 'body' },
    { x: 5, y: 6, w: 6, h: 6, fill: 'body' },
    { x: 4, y: 13, w: 8, h: 1, fill: 'body' },
    // Highlights & Shading
    { x: 4, y: 4, w: 3, h: 1, fill: 'highlight' },
    { x: 5, y: 6, w: 2, h: 5, fill: 'highlight' },
    { x: 9, y: 6, w: 2, h: 6, fill: 'shade' },
    { x: 9, y: 13, w: 3, h: 1, fill: 'shade' },
    { x: 5, y: 11, w: 6, h: 1, fill: 'shade' },
  ],
  N: [
    // Outline horse silhouette
    { x: 6, y: 2, w: 5, h: 2, fill: 'outline' },
    { x: 4, y: 3, w: 8, h: 3, fill: 'outline' },
    { x: 3, y: 5, w: 9, h: 3, fill: 'outline' },
    { x: 5, y: 8, w: 7, h: 4, fill: 'outline' },
    { x: 3, y: 12, w: 10, h: 3, fill: 'outline' },
    // Body
    { x: 7, y: 3, w: 3, h: 1, fill: 'body' },
    { x: 5, y: 4, w: 6, h: 2, fill: 'body' },
    { x: 4, y: 6, w: 4, h: 1, fill: 'body' },
    { x: 7, y: 7, w: 4, h: 5, fill: 'body' },
    { x: 6, y: 10, w: 5, h: 2, fill: 'body' },
    { x: 4, y: 13, w: 8, h: 1, fill: 'body' },
    // Eye & Mane detail
    { x: 6, y: 5, w: 1, h: 1, fill: 'outline' },
    { x: 7, y: 3, w: 2, h: 1, fill: 'highlight' },
    { x: 5, y: 4, w: 1, h: 2, fill: 'highlight' },
    { x: 10, y: 5, w: 1, h: 6, fill: 'shade' },
    { x: 9, y: 13, w: 3, h: 1, fill: 'shade' },
  ],
  B: [
    // Outline mitre
    { x: 7, y: 1, w: 2, h: 2, fill: 'outline' },
    { x: 5, y: 3, w: 6, h: 3, fill: 'outline' },
    { x: 4, y: 5, w: 8, h: 5, fill: 'outline' },
    { x: 5, y: 10, w: 6, h: 2, fill: 'outline' },
    { x: 3, y: 12, w: 10, h: 3, fill: 'outline' },
    // Body
    { x: 6, y: 4, w: 4, h: 2, fill: 'body' },
    { x: 5, y: 6, w: 6, h: 4, fill: 'body' },
    { x: 6, y: 10, w: 4, h: 1, fill: 'body' },
    { x: 4, y: 13, w: 8, h: 1, fill: 'body' },
    // Slit & accents
    { x: 7, y: 2, w: 2, h: 1, fill: 'accent' },
    { x: 6, y: 6, w: 1, h: 1, fill: 'highlight' },
    { x: 5, y: 7, w: 1, h: 2, fill: 'highlight' },
    { x: 7, y: 5, w: 1, h: 1, fill: 'outline' },
    { x: 8, y: 6, w: 1, h: 1, fill: 'outline' },
    { x: 9, y: 7, w: 2, h: 3, fill: 'shade' },
    { x: 9, y: 13, w: 3, h: 1, fill: 'shade' },
  ],
  Q: [
    // Crown points
    { x: 2, y: 3, w: 2, h: 2, fill: 'outline' },
    { x: 5, y: 2, w: 2, h: 2, fill: 'outline' },
    { x: 9, y: 2, w: 2, h: 2, fill: 'outline' },
    { x: 12, y: 3, w: 2, h: 2, fill: 'outline' },
    // Outline body
    { x: 3, y: 5, w: 10, h: 4, fill: 'outline' },
    { x: 4, y: 9, w: 8, h: 3, fill: 'outline' },
    { x: 3, y: 12, w: 10, h: 3, fill: 'outline' },
    // Body
    { x: 4, y: 6, w: 8, h: 3, fill: 'body' },
    { x: 5, y: 9, w: 6, h: 2, fill: 'body' },
    { x: 4, y: 13, w: 8, h: 1, fill: 'body' },
    // Crown jewels & highlights
    { x: 3, y: 4, w: 1, h: 2, fill: 'accent' },
    { x: 6, y: 3, w: 1, h: 3, fill: 'accent' },
    { x: 9, y: 3, w: 1, h: 3, fill: 'accent' },
    { x: 12, y: 4, w: 1, h: 2, fill: 'accent' },
    { x: 4, y: 6, w: 2, h: 3, fill: 'highlight' },
    { x: 10, y: 6, w: 2, h: 3, fill: 'shade' },
    { x: 9, y: 13, w: 3, h: 1, fill: 'shade' },
  ],
  K: [
    // Cross
    { x: 7, y: 1, w: 2, h: 4, fill: 'outline' },
    { x: 6, y: 2, w: 4, h: 2, fill: 'outline' },
    // Crown & body outline
    { x: 4, y: 4, w: 8, h: 2, fill: 'outline' },
    { x: 3, y: 6, w: 10, h: 5, fill: 'outline' },
    { x: 4, y: 11, w: 8, h: 1, fill: 'outline' },
    { x: 3, y: 12, w: 10, h: 3, fill: 'outline' },
    // Cross gold
    { x: 7, y: 2, w: 2, h: 2, fill: 'accent' },
    // Body
    { x: 5, y: 5, w: 6, h: 1, fill: 'body' },
    { x: 4, y: 6, w: 8, h: 4, fill: 'body' },
    { x: 5, y: 10, w: 6, h: 1, fill: 'body' },
    { x: 4, y: 13, w: 8, h: 1, fill: 'body' },
    // Highlights & Shading
    { x: 4, y: 6, w: 2, h: 4, fill: 'highlight' },
    { x: 7, y: 6, w: 2, h: 4, fill: 'accent' },
    { x: 10, y: 6, w: 2, h: 4, fill: 'shade' },
    { x: 9, y: 13, w: 3, h: 1, fill: 'shade' },
  ],
};

export function PixelChessPiece({
  piece,
  className,
  ...rest
}: {
  piece: ChessPieceCode;
  className?: string;
} & Omit<SVGProps<SVGSVGElement>, 'viewBox'>) {
  const isWhite = piece[0] === 'w';
  const kind = piece[1] as 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
  const palette = isWhite ? WHITE_PALETTE : BLACK_PALETTE;
  const rects = PIECE_SPRITES[kind];

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      data-piece={piece}
      {...rest}
    >
      {rects.map((rect, idx) => (
        <rect
          key={idx}
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          fill={palette[rect.fill]}
        />
      ))}
    </svg>
  );
}
