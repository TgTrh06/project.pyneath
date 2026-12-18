import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_STARTING_FEN, type BoardAnnotations } from '@pyneath/contracts';
import { PixelChessBoard } from './PixelChessBoard';
import { PIECE_LABELS_VI, PixelChessPiece, pieceFromFenChar } from './PixelChessPieces';

describe('PixelChessPieces & PixelChessBoard', () => {
  it('renders crispEdges 16-bit SVG sprites for all 12 chess piece codes', () => {
    const codes = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'] as const;
    for (const code of codes) {
      const html = renderToStaticMarkup(<PixelChessPiece piece={code} />);
      expect(html).toContain('shape-rendering="crispEdges"');
      expect(html).toContain(`data-piece="${code}"`);
      expect(PIECE_LABELS_VI[code].length).toBeGreaterThan(0);
    }
    expect(pieceFromFenChar('K')).toBe('wK');
    expect(pieceFromFenChar('n')).toBe('bN');
    expect(pieceFromFenChar('x')).toBeNull();
  });

  it('renders 8x8 strict 1:1 grid with all 64 squares, aria-labels, and progressive BoardAnnotations', () => {
    const annotations: BoardAnnotations = {
      warningSquares: ['f7'],
      highlightZones: ['c4', 'f3'],
      attackArrows: [{ from: 'c4', to: 'f7', tone: 'focus' }],
      candidatePieceSquare: 'd1',
      refutationMoveUci: null,
      refutationSan: null,
    };

    const html = renderToStaticMarkup(
      <PixelChessBoard fen={DEFAULT_STARTING_FEN} annotations={annotations} />,
    );

    expect(html).toContain('data-testid="pixel-chess-board"');
    expect(html).toContain('aspect-square');
    expect(html).toContain('grid-cols-8 grid-rows-8');
    expect(html).toContain('data-testid="square-e1"');
    expect(html).toContain('data-testid="square-a8"');
    expect(html).toContain('data-testid="square-h1"');
    expect(html).toContain('e1, Vua Trắng');
    expect(html).toContain('data-testid="candidate-pulse-d1"');
    expect(html).toContain('data-testid="flip-board-btn"');
    expect(html).toContain('<line');
  });

  it('renders safely without throwing on malformed FEN input', () => {
    const html = renderToStaticMarkup(<PixelChessBoard fen="invalid-fen-string" />);
    expect(html).toContain('data-testid="pixel-chess-board"');
    expect(html).toContain('data-testid="square-e4"');
  });

  it('renders non-interactive div squares without button controls when interactive is false', () => {
    const html = renderToStaticMarkup(
      <PixelChessBoard fen={DEFAULT_STARTING_FEN} interactive={false} compact={true} showFlipButton={false} />,
    );
    expect(html).toContain('<div data-testid="square-e1" data-square="e1"');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('type="button"');
    expect(html).not.toContain('aria-pressed');
  });
});
