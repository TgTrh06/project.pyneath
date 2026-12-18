from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Literal

import chess

from .models import (
    AttackArrow,
    BoardAnnotations,
    BotElo,
    ChessLanguage,
    MoveQuality,
    PuzzleDifficulty,
)

MATE_SCORE = 100_000

PIECE_VALUES: dict[chess.PieceType, int] = {
    chess.PAWN: 100,
    chess.KNIGHT: 320,
    chess.BISHOP: 330,
    chess.ROOK: 500,
    chess.QUEEN: 900,
    chess.KING: 20_000,
}

# Piece-Square Tables from White's perspective (a8..h8 is index 0..7, a1..h1 is 56..63)
# Note: chess.square_rank(sq) is 0 for rank 1, 7 for rank 8.
# We index PST[7 - rank][file] for White, and PST[rank][file] for Black.
PAWN_PST = (
    (0, 0, 0, 0, 0, 0, 0, 0),
    (50, 50, 50, 50, 50, 50, 50, 50),
    (10, 10, 20, 30, 30, 20, 10, 10),
    (5, 5, 10, 27, 27, 10, 5, 5),
    (0, 0, 0, 24, 24, 0, 0, 0),
    (5, -5, -10, 0, 0, -10, -5, 5),
    (5, 10, 10, -22, -22, 10, 10, 5),
    (0, 0, 0, 0, 0, 0, 0, 0),
)

KNIGHT_PST = (
    (-50, -40, -30, -30, -30, -30, -40, -50),
    (-40, -20, 0, 0, 0, 0, -20, -40),
    (-30, 0, 10, 15, 15, 10, 0, -30),
    (-30, 5, 15, 20, 20, 15, 5, -30),
    (-30, 0, 15, 20, 20, 15, 0, -30),
    (-30, 5, 10, 15, 15, 10, 5, -30),
    (-40, -20, 0, 5, 5, 0, -20, -40),
    (-50, -40, -30, -30, -30, -30, -40, -50),
)

BISHOP_PST = (
    (-20, -10, -10, -10, -10, -10, -10, -20),
    (-10, 0, 0, 0, 0, 0, 0, -10),
    (-10, 0, 8, 12, 12, 8, 0, -10),
    (-10, 6, 6, 12, 12, 6, 6, -10),
    (-10, 0, 10, 12, 12, 10, 0, -10),
    (-10, 10, 10, 10, 10, 10, 10, -10),
    (-10, 6, 0, 0, 0, 0, 6, -10),
    (-20, -10, -10, -10, -10, -10, -10, -20),
)

ROOK_PST = (
    (0, 0, 0, 0, 0, 0, 0, 0),
    (6, 12, 12, 12, 12, 12, 12, 6),
    (-5, 0, 0, 0, 0, 0, 0, -5),
    (-5, 0, 0, 0, 0, 0, 0, -5),
    (-5, 0, 0, 0, 0, 0, 0, -5),
    (-5, 0, 0, 0, 0, 0, 0, -5),
    (-5, 0, 0, 0, 0, 0, 0, -5),
    (0, 0, 0, 6, 6, 0, 0, 0),
)

QUEEN_PST = (
    (-20, -10, -10, -5, -5, -10, -10, -20),
    (-10, 0, 0, 0, 0, 0, 0, -10),
    (-10, 0, 5, 5, 5, 5, 0, -10),
    (-5, 0, 5, 5, 5, 5, 0, -5),
    (0, 0, 5, 5, 5, 5, 0, -5),
    (-10, 5, 5, 5, 5, 5, 0, -10),
    (-10, 0, 5, 0, 0, 0, 0, -10),
    (-20, -10, -10, -5, -5, -10, -10, -20),
)

KING_MID_PST = (
    (-30, -40, -40, -50, -50, -40, -40, -30),
    (-30, -40, -40, -50, -50, -40, -40, -30),
    (-30, -40, -40, -50, -50, -40, -40, -30),
    (-30, -40, -40, -50, -50, -40, -40, -30),
    (-20, -30, -30, -40, -40, -30, -30, -20),
    (-10, -20, -20, -20, -20, -20, -20, -10),
    (20, 20, 0, 0, 0, 0, 20, 20),
    (20, 30, 10, 0, 0, 10, 30, 20),
)

KING_END_PST = (
    (-50, -40, -30, -20, -20, -30, -40, -50),
    (-30, -20, -10, 0, 0, -10, -20, -30),
    (-30, -10, 20, 30, 30, 20, -10, -30),
    (-30, -10, 30, 40, 40, 30, -10, -30),
    (-30, -10, 30, 40, 40, 30, -10, -30),
    (-30, -10, 20, 30, 30, 20, -10, -30),
    (-30, -30, 0, 0, 0, 0, -30, -30),
    (-50, -30, -30, -30, -30, -30, -30, -50),
)


@dataclass(frozen=True)
class EngineMoveResult:
    move_uci: str
    move_san: str
    fen_after: str
    eval_cp: int
    is_checkmate: bool
    is_stalemate: bool
    is_game_over: bool


@dataclass(frozen=True)
class MoveEvalResult:
    move_uci: str
    move_san: str
    fen_after: str
    best_move_uci: str
    best_move_san: str
    best_score_cp: int
    played_score_cp: int
    eval_loss_cp: int
    eval_cp: int
    move_quality: MoveQuality
    is_exact_solution: bool
    is_alternative_mate: bool
    is_puzzle_correct: bool
    is_solved: bool
    refutation_move_uci: str | None
    refutation_san: str | None


@dataclass(frozen=True)
class FenAnalysisResult:
    fen: str
    side_to_move: Literal["w", "b"]
    eval_cp: int
    best_move_uci: str
    best_move_san: str
    skill_id: str
    difficulty: PuzzleDifficulty
    title_vi: str
    title_en: str
    prompt_vi: str
    prompt_en: str
    tactical_motif_notes: str
    board_annotations: BoardAnnotations


def validate_custom_fen(fen: str) -> tuple[bool, str | None]:
    raw = (fen or "").strip()
    if not raw:
        return False, "FEN string is empty."
    try:
        board = chess.Board(raw)
    except Exception as exc:
        return False, f"Invalid FEN syntax: {exc}"
    if board.king(chess.WHITE) is None or board.king(chess.BLACK) is None:
        return False, "FEN must contain both a white king and a black king."
    if not board.is_valid():
        return False, "FEN violates chess board legality rules."
    if board.is_game_over():
        return False, "Position is already game over (checkmate, stalemate, or insufficient material)."
    return True, None


def _non_pawn_material(board: chess.Board) -> int:
    total = 0
    for pt in (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN):
        val = PIECE_VALUES[pt]
        total += val * (len(board.pieces(pt, chess.WHITE)) + len(board.pieces(pt, chess.BLACK)))
    return total


def _is_passed_pawn(board: chess.Board, sq: chess.Square, color: chess.Color) -> bool:
    file_idx = chess.square_file(sq)
    rank_idx = chess.square_rank(sq)
    enemy_pawns = board.pieces(chess.PAWN, not color)
    for ep in enemy_pawns:
        ef = chess.square_file(ep)
        er = chess.square_rank(ep)
        if abs(ef - file_idx) <= 1:
            if color == chess.WHITE and er > rank_idx:
                return False
            if color == chess.BLACK and er < rank_idx:
                return False
    return True


def evaluate_board(board: chess.Board) -> int:
    """Static evaluation in centipawns from the side-to-move's perspective."""
    if board.is_checkmate():
        return -MATE_SCORE
    if board.is_stalemate() or board.is_insufficient_material():
        return 0

    non_pawn = _non_pawn_material(board)
    is_endgame = non_pawn <= 2600

    white_score = 0
    black_score = 0

    # Bishop pair
    if len(board.pieces(chess.BISHOP, chess.WHITE)) >= 2:
        white_score += 30
    if len(board.pieces(chess.BISHOP, chess.BLACK)) >= 2:
        black_score += 30

    white_pawns_bb = board.pieces(chess.PAWN, chess.WHITE)
    black_pawns_bb = board.pieces(chess.PAWN, chess.BLACK)

    for sq, piece in board.piece_map().items():
        pt = piece.piece_type
        color = piece.color
        rank = chess.square_rank(sq)
        file_idx = chess.square_file(sq)
        pst_row = (7 - rank) if color == chess.WHITE else rank

        val = PIECE_VALUES[pt]
        pst_val = 0
        if pt == chess.PAWN:
            pst_val = PAWN_PST[pst_row][file_idx]
            if _is_passed_pawn(board, sq, color):
                adv = rank if color == chess.WHITE else (7 - rank)
                pst_val += 12 + adv * 8
        elif pt == chess.KNIGHT:
            pst_val = KNIGHT_PST[pst_row][file_idx]
        elif pt == chess.BISHOP:
            pst_val = BISHOP_PST[pst_row][file_idx]
        elif pt == chess.ROOK:
            pst_val = ROOK_PST[pst_row][file_idx]
            file_mask = chess.BB_FILES[file_idx]
            own_pawns = white_pawns_bb if color == chess.WHITE else black_pawns_bb
            opp_pawns = black_pawns_bb if color == chess.WHITE else white_pawns_bb
            if not (own_pawns & file_mask):
                pst_val += 20 if not (opp_pawns & file_mask) else 10
        elif pt == chess.QUEEN:
            pst_val = QUEEN_PST[pst_row][file_idx]
        elif pt == chess.KING:
            pst_val = (KING_END_PST if is_endgame else KING_MID_PST)[pst_row][file_idx]
            if not is_endgame:
                # Castling shield bonus when away from d/e files
                if file_idx in (0, 1, 2, 6, 7):
                    shield_rank = 1 if color == chess.WHITE else 6
                    if (color == chess.WHITE and rank == 0) or (color == chess.BLACK and rank == 7):
                        own_pawns = white_pawns_bb if color == chess.WHITE else black_pawns_bb
                        shield_count = 0
                        for df in (-1, 0, 1):
                            nf = file_idx + df
                            if 0 <= nf <= 7 and (own_pawns & chess.BB_SQUARES[chess.square(nf, shield_rank)]):
                                shield_count += 1
                        if shield_count >= 2:
                            pst_val += 25

        if color == chess.WHITE:
            white_score += val + pst_val
        else:
            black_score += val + pst_val

    diff = white_score - black_score
    return diff if board.turn == chess.WHITE else -diff


_TT_EXACT = 0
_TT_LOWER = 1
_TT_UPPER = 2


def _score_move_for_ordering(
    board: chess.Board,
    move: chess.Move,
    pv_move: chess.Move | None = None,
) -> int:
    if pv_move is not None and move == pv_move:
        return 100_000
    score = 0
    if board.is_capture(move):
        if board.is_en_passant(move):
            victim_val = PIECE_VALUES[chess.PAWN]
        else:
            victim = board.piece_at(move.to_square)
            victim_val = PIECE_VALUES[victim.piece_type] if victim else 0
        attacker = board.piece_at(move.from_square)
        attacker_val = PIECE_VALUES[attacker.piece_type] if attacker else 100
        score += 10_000 + (victim_val * 10 - attacker_val)
    if move.promotion:
        score += 8_000 + PIECE_VALUES.get(move.promotion, 0)
    if board.gives_check(move):
        score += 5_000
    return score


def _ordered_moves(
    board: chess.Board,
    captures_only: bool = False,
    pv_move: chess.Move | None = None,
) -> list[chess.Move]:
    if captures_only:
        moves = [m for m in board.legal_moves if board.is_capture(m) or m.promotion]
    else:
        moves = list(board.legal_moves)

    def _fast_key(m: chess.Move) -> int:
        if pv_move is not None and m == pv_move:
            return 100_000
        s = 0
        if board.is_capture(m):
            if board.is_en_passant(m):
                v_val = 100
            else:
                v = board.piece_at(m.to_square)
                v_val = PIECE_VALUES[v.piece_type] if v else 0
            a = board.piece_at(m.from_square)
            a_val = PIECE_VALUES[a.piece_type] if a else 100
            s += 10_000 + (v_val * 10 - a_val)
        if m.promotion:
            s += 8_000 + PIECE_VALUES.get(m.promotion, 0)
        return s

    moves.sort(key=_fast_key, reverse=True)
    return moves


def _quiescence(board: chess.Board, alpha: int, beta: int, ply: int, q_depth: int) -> int:
    if board.is_checkmate():
        return -MATE_SCORE + ply
    if board.is_stalemate() or board.is_insufficient_material():
        return 0

    stand_pat = evaluate_board(board)
    if q_depth <= 0:
        return stand_pat
    if stand_pat >= beta:
        return beta
    if alpha < stand_pat:
        alpha = stand_pat

    candidates = _ordered_moves(board, captures_only=True)
    for move in candidates:
        if not move.promotion:
            victim = board.piece_at(move.to_square)
            victim_val = PIECE_VALUES[victim.piece_type] if victim else PIECE_VALUES[chess.PAWN]
            if stand_pat + victim_val + 150 < alpha:
                continue
        board.push(move)
        score = -_quiescence(board, -beta, -alpha, ply + 1, q_depth - 1)
        board.pop()
        if score >= beta:
            return beta
        if score > alpha:
            alpha = score
    return alpha


def _alphabeta(
    board: chess.Board,
    depth: int,
    alpha: int,
    beta: int,
    ply: int,
    q_depth: int,
    tt: dict[object, tuple[int, int, int, chess.Move | None]],
) -> int:
    if board.is_checkmate():
        return -MATE_SCORE + ply
    if board.is_stalemate() or board.is_insufficient_material():
        return 0
    if depth <= 0:
        if q_depth > 0:
            return _quiescence(board, alpha, beta, ply, q_depth)
        return evaluate_board(board)

    tkey = board._transposition_key()
    tt_entry = tt.get(tkey)
    pv_move: chess.Move | None = None
    if tt_entry is not None:
        tt_depth, tt_score, tt_flag, tt_move = tt_entry
        pv_move = tt_move
        if tt_depth >= depth:
            if tt_flag == _TT_EXACT:
                return tt_score
            if tt_flag == _TT_LOWER and tt_score >= beta:
                return tt_score
            if tt_flag == _TT_UPPER and tt_score <= alpha:
                return tt_score

    moves = _ordered_moves(board, captures_only=False, pv_move=pv_move)
    if not moves:
        return evaluate_board(board)

    orig_alpha = alpha
    best_score = -MATE_SCORE - 10
    best_move: chess.Move | None = moves[0]

    for move in moves:
        board.push(move)
        score = -_alphabeta(board, depth - 1, -beta, -alpha, ply + 1, q_depth, tt)
        board.pop()
        if score > best_score:
            best_score = score
            best_move = move
        if score > alpha:
            alpha = score
        if alpha >= beta:
            break

    if best_score <= orig_alpha:
        flag = _TT_UPPER
    elif best_score >= beta:
        flag = _TT_LOWER
    else:
        flag = _TT_EXACT
    tt[tkey] = (depth, best_score, flag, best_move)
    return best_score


def search_best_move(
    board: chess.Board,
    depth: int = 3,
    q_depth: int = 4,
    tt: dict[object, tuple[int, int, int, chess.Move | None]] | None = None,
) -> tuple[chess.Move, int]:
    """Finds the deterministic best move and score using iterative-deepening Alpha-Beta + TT."""
    shared_tt = tt if tt is not None else {}
    moves = _ordered_moves(board, captures_only=False)
    best_move = moves[0]
    best_score = 0

    for cur_depth in range(1, depth + 1):
        ordered = _ordered_moves(board, captures_only=False, pv_move=best_move)
        alpha = -MATE_SCORE - 10
        beta = MATE_SCORE + 10
        cur_best_move = ordered[0]
        cur_best_score = -MATE_SCORE - 10

        for move in ordered:
            board.push(move)
            if board.is_checkmate():
                score = MATE_SCORE - 1
            elif board.is_stalemate() or board.is_insufficient_material():
                score = 0
            else:
                score = -_alphabeta(board, cur_depth - 1, -beta, -alpha, 1, q_depth, shared_tt)
            board.pop()
            if score > cur_best_score:
                cur_best_score = score
                cur_best_move = move
            if score > alpha:
                alpha = score

        best_move = cur_best_move
        best_score = cur_best_score
        if best_score >= MATE_SCORE - 5:
            break

    return best_move, best_score


def score_single_move(
    board: chess.Board,
    move: chess.Move,
    depth: int = 3,
    q_depth: int = 4,
    tt: dict[object, tuple[int, int, int, chess.Move | None]] | None = None,
) -> int:
    """Evaluates a single root move at the exact same horizon as search_best_move."""
    shared_tt = tt if tt is not None else {}
    board.push(move)
    if board.is_checkmate():
        score = MATE_SCORE - 1
    elif board.is_stalemate() or board.is_insufficient_material():
        score = 0
    else:
        score = -_alphabeta(board, max(0, depth - 1), -MATE_SCORE - 10, MATE_SCORE + 10, 1, q_depth, shared_tt)
    board.pop()
    return score


def rank_root_moves(
    board: chess.Board,
    depth: int = 2,
    q_depth: int = 2,
) -> list[tuple[chess.Move, int]]:
    """Scores legal moves at shallow depth for bot Elo selection (600/1000) or top-move ranking."""
    moves = _ordered_moves(board, captures_only=False)
    tt: dict[object, tuple[int, int, int, chess.Move | None]] = {}
    scored: list[tuple[chess.Move, int]] = []
    for move in moves:
        board.push(move)
        if board.is_checkmate():
            score = MATE_SCORE - 1
        elif board.is_stalemate() or board.is_insufficient_material():
            score = 0
        else:
            score = -_alphabeta(board, max(0, depth - 1), -MATE_SCORE - 10, MATE_SCORE + 10, 1, q_depth, tt)
        board.pop()
        scored.append((move, score))
    scored.sort(key=lambda item: item[1], reverse=True)
    return scored


def has_forced_mate(board: chess.Board, attacker: chess.Color, max_attacker_moves: int) -> bool:
    """Checks if `attacker` has a forced mate in `max_attacker_moves` moves starting from `board`."""
    if board.is_checkmate():
        return board.turn != attacker
    if max_attacker_moves <= 0 or board.is_game_over():
        return False

    if board.turn == attacker:
        # Attacker only needs ONE move that forces mate (prefer checks first)
        moves = sorted(
            board.legal_moves,
            key=lambda m: (1 if board.gives_check(m) else 0, 1 if board.is_capture(m) else 0),
            reverse=True,
        )
        for m in moves:
            board.push(m)
            if board.is_checkmate():
                board.pop()
                return True
            if max_attacker_moves > 1:
                if has_forced_mate(board, attacker, max_attacker_moves - 1):
                    board.pop()
                    return True
            board.pop()
        return False
    else:
        # Defender must fail on ALL legal responses
        legal = list(board.legal_moves)
        if not legal:
            return False
        for m in legal:
            board.push(m)
            ok = has_forced_mate(board, attacker, max_attacker_moves)
            board.pop()
            if not ok:
                return False
        return True


def choose_bot_move(
    fen: str,
    bot_elo: BotElo = 1000,
    seed_key: str = "",
) -> EngineMoveResult:
    ok, err = validate_custom_fen(fen)
    if not ok:
        raise ValueError(err or "Invalid FEN")

    board = chess.Board(fen)
    if bot_elo == 600:
        ranked = rank_root_moves(board, depth=1, q_depth=0)
        # Take obvious mate-in-1 if present, else deterministic seeded pick from top-4
        if ranked[0][1] >= MATE_SCORE - 5:
            chosen, score = ranked[0]
        else:
            pool = ranked[: min(4, len(ranked))]
            digest = hashlib.sha256(f"{fen}|{bot_elo}|{seed_key}".encode("utf-8")).digest()
            # Weighted slightly away from index 0 at 600 Elo while staying legal
            weights = [3, 4, 3, 2][: len(pool)]
            pick_val = int.from_bytes(digest[:4], "big") % sum(weights)
            acc = 0
            chosen, score = pool[0]
            for item, w in zip(pool, weights):
                acc += w
                if pick_val < acc:
                    chosen, score = item
                    break
    elif bot_elo == 1000:
        ranked = rank_root_moves(board, depth=2, q_depth=2)
        best_score = ranked[0][1]
        pool = [item for item in ranked[:2] if best_score - item[1] <= 60] or [ranked[0]]
        digest = hashlib.sha256(f"{fen}|{bot_elo}|{seed_key}".encode("utf-8")).digest()
        chosen, score = pool[int.from_bytes(digest[:4], "big") % len(pool)]
    else:
        chosen, score = search_best_move(board, depth=3, q_depth=4)

    san = board.san(chosen)
    board.push(chosen)
    return EngineMoveResult(
        move_uci=chosen.uci(),
        move_san=san,
        fen_after=board.fen(),
        eval_cp=score,
        is_checkmate=board.is_checkmate(),
        is_stalemate=board.is_stalemate(),
        is_game_over=board.is_game_over(),
    )


def evaluate_move(
    fen: str,
    move_uci: str,
    solution_moves_uci: list[str] | None = None,
    move_index: int = 0,
) -> MoveEvalResult:
    ok, err = validate_custom_fen(fen)
    if not ok:
        raise ValueError(err or "Invalid FEN")

    board = chess.Board(fen)
    try:
        played_move = chess.Move.from_uci(move_uci)
    except Exception as exc:
        raise ValueError(f"Malformed UCI move '{move_uci}': {exc}") from exc

    if played_move not in board.legal_moves:
        raise ValueError(f"Illegal move '{move_uci}' for FEN '{fen}'")

    sols = solution_moves_uci or []
    shared_tt: dict[object, tuple[int, int, int, chess.Move | None]] = {}
    best_move, best_score = search_best_move(board, depth=3, q_depth=2, tt=shared_tt)
    best_san = board.san(best_move)

    if played_move == best_move:
        played_score = best_score
    else:
        played_score = score_single_move(board, played_move, depth=3, q_depth=2, tt=shared_tt)

    played_san = board.san(played_move)
    board_after = board.copy()
    board_after.push(played_move)

    is_exact = move_index < len(sols) and move_uci == sols[move_index]

    is_alt_mate = False
    if board_after.is_checkmate():
        is_alt_mate = True
    elif sols and move_index < len(sols):
        remaining_plies = len(sols) - move_index
        remaining_player_moves = max(1, (remaining_plies + 1) // 2)
        if remaining_player_moves <= 2:
            # Check if the official solution itself delivers mate in remaining_player_moves
            sol_board = board.copy()
            sol_valid = True
            for sm in sols[move_index:]:
                try:
                    mv = chess.Move.from_uci(sm)
                    if mv not in sol_board.legal_moves:
                        sol_valid = False
                        break
                    sol_board.push(mv)
                except Exception:
                    sol_valid = False
                    break
            if sol_valid and sol_board.is_checkmate():
                is_alt_mate = has_forced_mate(board_after, board.turn, remaining_player_moves - 1)

    is_puzzle_correct = is_exact or is_alt_mate
    if sols:
        is_solved = is_puzzle_correct and (board_after.is_checkmate() or move_index >= len(sols) - 1)
    else:
        is_solved = board_after.is_checkmate()

    eval_loss = max(0, best_score - played_score)
    opp_has_mate = played_score <= -(MATE_SCORE - 10)

    if is_puzzle_correct or eval_loss <= 25:
        quality: MoveQuality = "best"
    elif eval_loss <= 70:
        quality = "good"
    elif eval_loss <= 150 and not opp_has_mate:
        quality = "inaccuracy"
    elif eval_loss <= 280 and not opp_has_mate:
        quality = "mistake"
    else:
        quality = "blunder"

    refutation_uci: str | None = None
    refutation_san: str | None = None
    if quality in ("inaccuracy", "mistake", "blunder") and not board_after.is_game_over():
        ref_move, _ = search_best_move(board_after, depth=2, q_depth=2)
        refutation_uci = ref_move.uci()
        refutation_san = board_after.san(ref_move)

    return MoveEvalResult(
        move_uci=move_uci,
        move_san=played_san,
        fen_after=board_after.fen(),
        best_move_uci=best_move.uci(),
        best_move_san=best_san,
        best_score_cp=best_score,
        played_score_cp=played_score,
        eval_loss_cp=eval_loss,
        eval_cp=played_score,
        move_quality=quality,
        is_exact_solution=is_exact,
        is_alternative_mate=is_alt_mate,
        is_puzzle_correct=is_puzzle_correct,
        is_solved=is_solved,
        refutation_move_uci=refutation_uci,
        refutation_san=refutation_san,
    )


def _classify_position_skill(board: chess.Board, best_move: chess.Move, best_score: int) -> tuple[str, PuzzleDifficulty, str]:
    """Determines the closest chess skill ID, difficulty, and coach-only tactical motif note."""
    after = board.copy()
    after.push(best_move)

    if after.is_checkmate():
        enemy_king_sq = board.king(not board.turn)
        if enemy_king_sq is not None and chess.square_rank(enemy_king_sq) in (0, 7):
            mover = board.piece_at(best_move.from_square)
            if mover and mover.piece_type in (chess.ROOK, chess.QUEEN) and chess.square_rank(best_move.to_square) in (0, 7):
                return "chess_back_rank_mate", "foundational", "Back rank checkmate against trapped king"
        return "chess_mate_in_one", "foundational", "Immediate checkmate in one move"

    if best_score >= MATE_SCORE - 5:
        return "chess_mate_in_two", "advanced", "Forced checkmate sequence in two moves"

    mover = board.piece_at(best_move.from_square)
    if mover and mover.piece_type == chess.KNIGHT:
        attacked_high = 0
        for sq in after.attacks(best_move.to_square):
            t = after.piece_at(sq)
            if t and t.color != board.turn and t.piece_type in (chess.KING, chess.QUEEN, chess.ROOK):
                attacked_high += 1
        if attacked_high >= 2:
            return "chess_knight_fork", "intermediate", "Knight fork attacking multiple high-value targets"

    if mover and mover.piece_type == chess.QUEEN:
        attacked_targets = 0
        for sq in after.attacks(best_move.to_square):
            t = after.piece_at(sq)
            if t and t.color != board.turn and (t.piece_type == chess.KING or not after.is_attacked_by(not board.turn, sq)):
                attacked_targets += 1
        if attacked_targets >= 2:
            return "chess_queen_double_attack", "intermediate", "Queen double attack targeting king and undefended piece"

    if board.is_capture(best_move):
        victim = board.piece_at(best_move.to_square)
        if victim and not board.is_attacked_by(not board.turn, best_move.to_square):
            return "chess_hanging_piece", "foundational", "Capturing an undefended opponent piece"

    if mover and mover.piece_type == chess.PAWN and _is_passed_pawn(after, best_move.to_square, board.turn):
        return "chess_passed_pawn_promotion", "intermediate", "Advancing a passed pawn toward promotion"

    if _non_pawn_material(board) <= 1400:
        return "chess_king_opposition", "advanced", "Endgame king activity and opposition"

    if board.fullmove_number <= 10:
        if mover and mover.piece_type == chess.KING and board.is_castling(best_move):
            return "chess_king_safety_castling", "foundational", "Castling to secure king safety"
        return "chess_center_development", "foundational", "Developing pieces and contesting the center"

    return "chess_remove_defender", "intermediate", "Tactical initiative and piece coordination"


def analyze_fen_position(fen: str, language: ChessLanguage = "vi") -> FenAnalysisResult:
    ok, err = validate_custom_fen(fen)
    if not ok:
        raise ValueError(err or "Invalid FEN")

    board = chess.Board(fen)
    best_move, best_score = search_best_move(board, depth=3, q_depth=4)
    best_uci = best_move.uci()
    best_san = board.san(best_move)

    skill_id, difficulty, motif_notes = _classify_position_skill(board, best_move, best_score)
    side: Literal["w", "b"] = "w" if board.turn == chess.WHITE else "b"
    side_vi = "Trắng" if side == "w" else "Đen"
    side_en = "White" if side == "w" else "Black"

    title_vi = f"Thế cờ tự chọn ({side_vi} đi)"
    title_en = f"Custom Position ({side_en} to Move)"
    prompt_vi = f"Đến lượt {side_vi} đi. Hãy quan sát các quân không được bảo vệ, tầm chiếu và tìm nước đi mạnh nhất."
    prompt_en = f"{side_en} to move. Scan for undefended pieces, checks, and the strongest tactical continuation."

    # Sanitized annotations: NEVER include an arrow matching (best_uci[:2], best_uci[2:4])
    warning_squares: list[str] = []
    highlight_zones: list[str] = []
    attack_arrows: list[AttackArrow] = []

    opp = not board.turn
    for sq, piece in board.piece_map().items():
        if piece.color == board.turn and piece.piece_type != chess.KING:
            if board.is_attacked_by(opp, sq) and not board.is_attacked_by(board.turn, sq):
                warning_squares.append(chess.square_name(sq))

    king_sq = board.king(opp)
    if king_sq is not None:
        highlight_zones.append(chess.square_name(king_sq))

    # Show opponent threat arrows (not best_move!)
    for sq_name in warning_squares[:2]:
        sq = chess.parse_square(sq_name)
        for atk_sq in board.attackers(opp, sq):
            from_sq = chess.square_name(atk_sq)
            if from_sq + sq_name != best_uci[:4]:
                attack_arrows.append(AttackArrow(from_square=from_sq, to=sq_name, tone="danger"))
                break

    annotations = BoardAnnotations(
        warningSquares=warning_squares[:4],
        highlightZones=highlight_zones[:4],
        attackArrows=attack_arrows[:3],
        candidatePieceSquare=None,
        refutationMoveUci=None,
        refutationSan=None,
    )

    return FenAnalysisResult(
        fen=board.fen(),
        side_to_move=side,
        eval_cp=best_score,
        best_move_uci=best_uci,
        best_move_san=best_san,
        skill_id=skill_id,
        difficulty=difficulty,
        title_vi=title_vi,
        title_en=title_en,
        prompt_vi=prompt_vi,
        prompt_en=prompt_en,
        tactical_motif_notes=motif_notes,
        board_annotations=annotations,
    )
