import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Chess, type Move, type Square as ChessJsSquare } from 'chess.js';
import { ArrowUpDown, RotateCcw } from 'lucide-react';
import { DEFAULT_STARTING_FEN, type BoardAnnotations, type PlayerColor, type Square } from '@pyneath/contracts';
import { cn } from '../../lib/cn';
import { PIECE_LABELS_VI, PixelChessPiece, pieceFromFenChar, type ChessPieceCode } from './PixelChessPieces';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS_WHITE = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const RANKS_BLACK = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
const FILES_BLACK = ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] as const;

type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface RefutationPreviewRequest {
  /** Key that increments/changes when a new refutation preview should play */
  triggerKey: string | number;
  /** Optional move the student just blundered (from pre-blunder FEN) so refutationMoveUci plays after it */
  blunderMoveUci?: string | null;
  refutationMoveUci: string;
  refutationSan?: string | null;
}

export interface PixelChessBoardProps {
  fen: string;
  orientation?: PlayerColor;
  interactive?: boolean;
  restrictToSideToMove?: boolean;
  annotations?: BoardAnnotations | null;
  lastMove?: { from: string; to: string } | null;
  refutationPreview?: RefutationPreviewRequest | null;
  autoPlayRefutation?: boolean;
  showFlipButton?: boolean;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
  onMove?: (move: { from: Square; to: Square; promotion?: PromotionPiece; uci: string; san: string }) => void;
}

interface ParsedBoardState {
  valid: boolean;
  turn: PlayerColor;
  inCheck: boolean;
  checkKingSquare: Square | null;
  squares: Record<string, ChessPieceCode | null>;
  legalMovesByFrom: Map<string, Move[]>;
}

function safeParseChess(fen: string): ParsedBoardState {
  const emptySquares: Record<string, ChessPieceCode | null> = {};
  for (const r of RANKS_WHITE) {
    for (const f of FILES) {
      emptySquares[`${f}${r}`] = null;
    }
  }

  try {
    const chess = new Chess(fen);
    const board = chess.board();
    const turn = chess.turn() as PlayerColor;
    const inCheck = chess.inCheck();
    let checkKingSquare: Square | null = null;

    for (let rankIdx = 0; rankIdx < 8; rankIdx++) {
      for (let fileIdx = 0; fileIdx < 8; fileIdx++) {
        const cell = board[rankIdx]?.[fileIdx];
        const sq = `${FILES[fileIdx]}${8 - rankIdx}`;
        if (!cell) {
          emptySquares[sq] = null;
        } else {
          const fenChar = cell.color === 'w' ? cell.type.toUpperCase() : cell.type.toLowerCase();
          const code = pieceFromFenChar(fenChar);
          emptySquares[sq] = code;
          if (inCheck && cell.type === 'k' && cell.color === turn) {
            checkKingSquare = sq as Square;
          }
        }
      }
    }

    const legalMovesByFrom = new Map<string, Move[]>();
    const verboseMoves = chess.moves({ verbose: true });
    for (const m of verboseMoves) {
      const list = legalMovesByFrom.get(m.from) ?? [];
      list.push(m);
      legalMovesByFrom.set(m.from, list);
    }

    return {
      valid: true,
      turn,
      inCheck,
      checkKingSquare,
      squares: emptySquares,
      legalMovesByFrom,
    };
  } catch {
    return {
      valid: false,
      turn: 'w',
      inCheck: false,
      checkKingSquare: null,
      squares: emptySquares,
      legalMovesByFrom: new Map(),
    };
  }
}

function squareToSvgCenter(sq: string, orientation: PlayerColor): { x: number; y: number } | null {
  if (!/^[a-h][1-8]$/.test(sq)) return null;
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankNum = Number(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 8 - rankNum : rankNum - 1;
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  };
}

function applyUciSafe(fen: string, uci: string): { fen: string; from: string; to: string } | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2) as ChessJsSquare;
    const to = uci.slice(2, 4) as ChessJsSquare;
    const promotion = (uci[4] as PromotionPiece | undefined) ?? undefined;
    const moved = chess.move({ from, to, promotion });
    if (!moved) return null;
    return { fen: chess.fen(), from, to };
  } catch {
    return null;
  }
}

export function PixelChessBoard({
  fen,
  orientation: initialOrientation = 'w',
  interactive = true,
  restrictToSideToMove = true,
  annotations,
  lastMove,
  refutationPreview,
  autoPlayRefutation = true,
  showFlipButton = true,
  compact = false,
  ariaLabel = 'Bàn cờ vua 16-bit',
  className,
  onMove,
}: PixelChessBoardProps) {
  const arrowDefsId = useId().replace(/:/g, '');
  const [flipped, setFlipped] = useState(false);
  const effectiveOrientation: PlayerColor = flipped
    ? initialOrientation === 'w'
      ? 'b'
      : 'w'
    : initialOrientation;

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragFromSquare, setDragFromSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: PlayerColor;
  } | null>(null);

  // Refutation Preview (~1100ms animation + soft rewind)
  const [previewState, setPreviewState] = useState<{
    fen: string;
    arrow: { from: string; to: string };
    san?: string | null;
  } | null>(null);
  const previewTimersRef = useRef<number[]>([]);

  const clearPreviewTimers = () => {
    for (const id of previewTimersRef.current) {
      window.clearTimeout(id);
    }
    previewTimersRef.current = [];
  };

  const triggerRefutationAnimation = (req: RefutationPreviewRequest) => {
    clearPreviewTimers();
    let baseFen = fen;
    if (req.blunderMoveUci) {
      const blunderApplied = applyUciSafe(fen, req.blunderMoveUci);
      if (blunderApplied) {
        baseFen = blunderApplied.fen;
        setPreviewState({
          fen: blunderApplied.fen,
          arrow: { from: blunderApplied.from, to: blunderApplied.to },
          san: null,
        });
      }
    }

    const stepDelay = req.blunderMoveUci ? 220 : 0;
    const t1 = window.setTimeout(() => {
      const refApplied = applyUciSafe(baseFen, req.refutationMoveUci);
      const from = req.refutationMoveUci.slice(0, 2);
      const to = req.refutationMoveUci.slice(2, 4);
      setPreviewState({
        fen: refApplied ? refApplied.fen : baseFen,
        arrow: { from, to },
        san: req.refutationSan,
      });

      const t2 = window.setTimeout(() => {
        setPreviewState(null);
      }, 1100);
      previewTimersRef.current.push(t2);
    }, stepDelay);
    previewTimersRef.current.push(t1);
  };

  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
  }, [fen]);

  useEffect(() => {
    if (!refutationPreview || !autoPlayRefutation || !refutationPreview.refutationMoveUci) {
      return;
    }
    triggerRefutationAnimation(refutationPreview);
    return () => clearPreviewTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refutationPreview?.triggerKey, autoPlayRefutation]);

  useEffect(() => () => clearPreviewTimers(), []);

  const displayFen = previewState?.fen ?? (fen || DEFAULT_STARTING_FEN);
  const parsed = useMemo(() => safeParseChess(displayFen), [displayFen]);

  const legalTargetsForSelected = useMemo(() => {
    const map = new Map<string, Move[]>();
    if (!selectedSquare) return map;
    const list = parsed.legalMovesByFrom.get(selectedSquare) ?? [];
    for (const move of list) {
      const existing = map.get(move.to) ?? [];
      existing.push(move);
      map.set(move.to, existing);
    }
    return map;
  }, [parsed.legalMovesByFrom, selectedSquare]);

  const canInteract = interactive && parsed.valid && !previewState;

  const tryExecuteMove = (fromSq: string, toSq: string, promotion?: PromotionPiece) => {
    if (!canInteract || !onMove) return false;
    try {
      const chess = new Chess(fen);
      const candidateMoves = chess.moves({ square: fromSq as ChessJsSquare, verbose: true }).filter(m => m.to === toSq);
      if (candidateMoves.length === 0) return false;

      const needsPromotion = candidateMoves.some(m => m.isPromotion());
      if (needsPromotion && !promotion) {
        setPendingPromotion({
          from: fromSq as Square,
          to: toSq as Square,
          color: parsed.turn,
        });
        return true;
      }

      const moved = chess.move({
        from: fromSq as ChessJsSquare,
        to: toSq as ChessJsSquare,
        promotion: needsPromotion ? (promotion ?? 'q') : undefined,
      });
      if (!moved) return false;

      setSelectedSquare(null);
      setPendingPromotion(null);
      const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
      onMove({
        from: moved.from as Square,
        to: moved.to as Square,
        promotion: moved.promotion as PromotionPiece | undefined,
        uci,
        san: moved.san,
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleSquareClick = (sq: string) => {
    if (!canInteract) return;
    if (pendingPromotion) return;

    const piece = parsed.squares[sq];
    const isOwnPiece = Boolean(piece && (!restrictToSideToMove || piece[0] === parsed.turn));

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargetsForSelected.has(sq)) {
        tryExecuteMove(selectedSquare, sq);
        return;
      }
      if (isOwnPiece) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (isOwnPiece) {
      setSelectedSquare(sq);
    }
  };

  const ranks = effectiveOrientation === 'w' ? RANKS_WHITE : RANKS_BLACK;
  const files = effectiveOrientation === 'w' ? FILES : FILES_BLACK;

  const warningSet = useMemo(() => new Set(annotations?.warningSquares ?? []), [annotations?.warningSquares]);
  const highlightSet = useMemo(() => new Set(annotations?.highlightZones ?? []), [annotations?.highlightZones]);
  const candidateSq = annotations?.candidatePieceSquare ?? null;

  const activeArrows = useMemo(() => {
    const base = (annotations?.attackArrows ?? []).map(a => ({ ...a }));
    if (previewState?.arrow) {
      base.push({
        from: previewState.arrow.from as Square,
        to: previewState.arrow.to as Square,
        tone: 'danger',
      });
    }
    return base;
  }, [annotations?.attackArrows, previewState]);

  const refutationButtonTarget =
    refutationPreview ??
    (annotations?.refutationMoveUci
      ? {
          triggerKey: annotations.refutationMoveUci,
          refutationMoveUci: annotations.refutationMoveUci,
          refutationSan: annotations.refutationSan,
        }
      : null);

  return (
    <div className={cn('grid min-w-0 gap-2', className)} data-testid="pixel-chess-board-wrapper">
      {(showFlipButton || refutationButtonTarget) && !compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-border bg-card px-2 py-1 font-mono text-[11px] font-medium text-foreground">
              <span
                className={cn(
                  'inline-block h-2.5 w-2.5 rounded-[1px] border border-border',
                  parsed.turn === 'w' ? 'bg-[#f7f3e6]' : 'bg-[#2a332e]',
                )}
                aria-hidden="true"
              />
              <span>{parsed.turn === 'w' ? 'Lượt Trắng' : 'Lượt Đen'}</span>
              {parsed.inCheck && <span className="font-bold text-destructive">· Chiếu!</span>}
            </span>

            {previewState && (
              <span
                data-testid="refutation-preview-badge"
                className="inline-flex items-center gap-1 rounded-[2px] border border-destructive/45 bg-destructive/12 px-2 py-1 font-mono text-[11px] font-semibold text-destructive"
              >
                <span>Phản đòn{previewState.san ? `: ${previewState.san}` : '…'}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {refutationButtonTarget && !previewState && (
              <button
                type="button"
                data-testid="replay-refutation-btn"
                onClick={() => triggerRefutationAnimation(refutationButtonTarget)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[2px] border border-border bg-card px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Xem lại phản đòn</span>
              </button>
            )}
            {showFlipButton && (
              <button
                type="button"
                data-testid="flip-board-btn"
                onClick={() => setFlipped(prev => !prev)}
                aria-label="Xoay bàn cờ"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[2px] border border-border bg-card px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
              >
                <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                <span>Xoay bàn cờ</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Strict 1:1 Aspect Square Chessboard */}
      <div
        data-testid="pixel-chess-board"
        role="region"
        aria-label={ariaLabel}
        className="relative aspect-square w-full overflow-hidden rounded-[2px] border-2 border-border bg-card shadow-sm select-none"
      >
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {ranks.map((rank, rowIdx) =>
            files.map((file, colIdx) => {
              const sq = `${file}${rank}` as Square;
              const fileNum = FILES.indexOf(file);
              const rankNum = Number(rank);
              const isLight = (fileNum + rankNum) % 2 === 1;
              const piece = parsed.squares[sq];
              const isSelected = selectedSquare === sq;
              const isLegalTarget = legalTargetsForSelected.has(sq);
              const isCaptureTarget = isLegalTarget && Boolean(piece);
              const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
              const isWarning = warningSet.has(sq);
              const isHighlighted = highlightSet.has(sq);
              const isCandidate = candidateSq === sq;
              const isInCheckKing = parsed.checkKingSquare === sq;

              const pieceDesc = piece ? PIECE_LABELS_VI[piece] : 'trống';
              const squareAria = `${sq}, ${pieceDesc}${isLegalTarget ? ', nước hợp lệ' : ''}`;

              const isDraggable =
                canInteract &&
                Boolean(piece) &&
                (!restrictToSideToMove || piece![0] === parsed.turn);

              const squareClassName = cn(
                'aspect-square relative flex items-center justify-center p-0 border-0',
                interactive &&
                  'focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
                canInteract ? 'cursor-pointer' : 'cursor-default',
              );

              const squareStyle = {
                backgroundColor: isLight
                  ? 'color-mix(in srgb, var(--background) 82%, var(--secondary) 18%)'
                  : 'color-mix(in srgb, var(--pine-mid) 38%, var(--secondary) 62%)',
              };

              const squareChildren = (
                <>
                  {/* Last Move Tint */}
                  {isLastMove && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--chestnut) 22%, transparent)' }}
                    />
                  )}

                  {/* Highlight Zone (Pedagogical Focus) */}
                  {isHighlighted && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 border-2 border-primary/70"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--primary) 20%, transparent)' }}
                    />
                  )}

                  {/* Warning Square (Danger / Exposed) */}
                  {isWarning && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 border-2 border-destructive/80"
                      style={{ backgroundColor: 'rgba(220, 38, 38, 0.22)' }}
                    />
                  )}

                  {/* Check King Highlight */}
                  {isInCheckKing && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(220,38,38,0.58) 0%, rgba(220,38,38,0.18) 68%, transparent 100%)',
                      }}
                    />
                  )}

                  {/* Selected Square Frame */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 border-[3px] border-primary"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--primary) 24%, transparent)' }}
                    />
                  )}

                  {/* Level-3 Candidate Piece Pulse Ring (Source square only) */}
                  {isCandidate && (
                    <span
                      aria-hidden="true"
                      data-testid={`candidate-pulse-${sq}`}
                      className="chess-candidate-pulse pointer-events-none absolute inset-0.5 rounded-[2px]"
                    />
                  )}

                  {/* Piece SVG */}
                  {piece && (
                    <div
                      draggable={isDraggable || undefined}
                      onDragStart={
                        isDraggable
                          ? e => {
                              setDragFromSquare(sq);
                              setSelectedSquare(sq);
                              e.dataTransfer.setData('text/plain', sq);
                              e.dataTransfer.effectAllowed = 'move';
                            }
                          : undefined
                      }
                      onDragEnd={isDraggable ? () => setDragFromSquare(null) : undefined}
                      className="relative z-10 flex h-[82%] w-[82%] items-center justify-center"
                    >
                      <PixelChessPiece piece={piece} className="h-full w-full drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]" />
                    </div>
                  )}

                  {/* Legal Dot (empty square) */}
                  {isLegalTarget && !isCaptureTarget && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none relative z-20 h-[28%] w-[28%] rounded-[1px] bg-primary/70 shadow-xs"
                    />
                  )}

                  {/* Capture Corner Brackets */}
                  {isCaptureTarget && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-1 z-20">
                      <span className="absolute top-0 left-0 h-2 w-2 border-t-[3px] border-l-[3px] border-primary" />
                      <span className="absolute top-0 right-0 h-2 w-2 border-t-[3px] border-r-[3px] border-primary" />
                      <span className="absolute bottom-0 left-0 h-2 w-2 border-b-[3px] border-l-[3px] border-primary" />
                      <span className="absolute right-0 bottom-0 h-2 w-2 border-r-[3px] border-b-[3px] border-primary" />
                    </span>
                  )}
                </>
              );

              if (!interactive) {
                return (
                  <div
                    key={sq}
                    data-testid={`square-${sq}`}
                    data-square={sq}
                    className={squareClassName}
                    style={squareStyle}
                  >
                    {squareChildren}
                  </div>
                );
              }

              return (
                <button
                  key={sq}
                  type="button"
                  data-testid={`square-${sq}`}
                  data-square={sq}
                  data-legal-target={isLegalTarget ? 'true' : undefined}
                  aria-label={squareAria}
                  aria-pressed={isSelected || undefined}
                  onClick={() => handleSquareClick(sq)}
                  onDragOver={e => {
                    if (!canInteract) return;
                    e.preventDefault();
                  }}
                  onDrop={e => {
                    if (!canInteract) return;
                    e.preventDefault();
                    const from = dragFromSquare || e.dataTransfer.getData('text/plain');
                    setDragFromSquare(null);
                    if (from && from !== sq) {
                      tryExecuteMove(from, sq);
                    }
                  }}
                  className={squareClassName}
                  style={squareStyle}
                >
                  {squareChildren}
                </button>
              );
            }),
          )}
        </div>

        {/* Non-interactive Coordinate Labels Overlay (keeps square <button> accessible names pure for WCAG 2.5.3) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 grid grid-cols-8 grid-rows-8 select-none"
        >
          {ranks.map((rank, rowIdx) =>
            files.map((file, colIdx) => {
              const showRank = colIdx === 0;
              const showFile = rowIdx === 7;
              if (!showRank && !showFile) {
                return <div key={`coord-${file}${rank}`} />;
              }
              const fileNum = FILES.indexOf(file);
              const rankNum = Number(rank);
              const isLight = (fileNum + rankNum) % 2 === 1;
              const textTone = isLight ? 'text-foreground/60' : 'text-foreground/80';
              const textSize = compact ? 'text-[8px]' : 'text-[9px] sm:text-[10px]';
              return (
                <div key={`coord-${file}${rank}`} className="relative aspect-square">
                  {showRank && (
                    <span
                      className={cn('absolute top-0.5 left-1 font-mono leading-none font-bold', textSize, textTone)}
                    >
                      {rank}
                    </span>
                  )}
                  {showFile && (
                    <span
                      className={cn('absolute right-1 bottom-0.5 font-mono leading-none font-bold', textSize, textTone)}
                    >
                      {file}
                    </span>
                  )}
                </div>
              );
            }),
          )}
        </div>

        {/* Progressive BoardAnnotations Arrow Overlay */}
        {activeArrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <marker
                id={`${arrowDefsId}-danger`}
                markerWidth="5"
                markerHeight="5"
                refX="3.6"
                refY="2.5"
                orient="auto"
              >
                <polygon points="0 0, 5 2.5, 0 5" fill="#dc2626" />
              </marker>
              <marker
                id={`${arrowDefsId}-focus`}
                markerWidth="5"
                markerHeight="5"
                refX="3.6"
                refY="2.5"
                orient="auto"
              >
                <polygon points="0 0, 5 2.5, 0 5" fill="var(--primary)" />
              </marker>
            </defs>
            {activeArrows.map((arrow, idx) => {
              const p1 = squareToSvgCenter(arrow.from, effectiveOrientation);
              const p2 = squareToSvgCenter(arrow.to, effectiveOrientation);
              if (!p1 || !p2) return null;
              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const len = Math.hypot(dx, dy) || 1;
              const shrink = 18;
              const endX = p2.x - (dx / len) * shrink;
              const endY = p2.y - (dy / len) * shrink;
              const stroke = arrow.tone === 'danger' ? '#dc2626' : 'var(--primary)';
              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={endX}
                  y2={endY}
                  stroke={stroke}
                  strokeWidth="12"
                  strokeOpacity="0.78"
                  strokeLinecap="square"
                  markerEnd={`url(#${arrowDefsId}-${arrow.tone})`}
                />
              );
            })}
          </svg>
        )}

        {/* Pawn Promotion Picker Modal */}
        {pendingPromotion && (
          <div
            data-testid="promotion-picker"
            role="dialog"
            aria-label="Chọn quân phong cấp"
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
          >
            <div className="grid gap-2.5 rounded-[2px] border border-border bg-popover p-3.5 shadow-xl">
              <p className="m-0 text-center text-xs font-semibold text-foreground">Chọn quân phong cấp</p>
              <div className="grid grid-cols-4 gap-2">
                {(['q', 'r', 'b', 'n'] as const).map(p => {
                  const code = `${pendingPromotion.color}${p.toUpperCase()}` as ChessPieceCode;
                  return (
                    <button
                      key={p}
                      type="button"
                      data-testid={`promote-${p}`}
                      aria-label={`Phong cấp ${PIECE_LABELS_VI[code]}`}
                      onClick={() => tryExecuteMove(pendingPromotion.from, pendingPromotion.to, p)}
                      className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-[2px] border border-border bg-card p-1.5 transition-colors hover:border-primary hover:bg-primary/12"
                    >
                      <PixelChessPiece piece={code} className="h-9 w-9" />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingPromotion(null);
                  setSelectedSquare(null);
                }}
                className="cursor-pointer rounded-[2px] border border-border bg-background py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
