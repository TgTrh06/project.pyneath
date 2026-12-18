from __future__ import annotations

import chess
import pytest

from app.socratic.chess_engine import (
    analyze_fen_position,
    choose_bot_move,
    evaluate_move,
    validate_custom_fen,
)


def test_validate_custom_fen() -> None:
    ok, err = validate_custom_fen(chess.STARTING_FEN)
    assert ok is True and err is None

    ok_bad, err_bad = validate_custom_fen("invalid fen string")
    assert ok_bad is False and err_bad is not None

    # Checkmate position -> rejected as already game over (Rd8#)
    ok_mate, err_mate = validate_custom_fen("3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1")
    assert ok_mate is False and err_mate is not None


def test_choose_bot_move_for_all_elos_and_determinism() -> None:
    for elo in (600, 1000, 1400):
        res1 = choose_bot_move(chess.STARTING_FEN, bot_elo=elo, seed_key="seed-42")  # type: ignore[arg-type]
        res2 = choose_bot_move(chess.STARTING_FEN, bot_elo=elo, seed_key="seed-42")  # type: ignore[arg-type]
        assert res1.move_uci == res2.move_uci
        board = chess.Board(chess.STARTING_FEN)
        mv = chess.Move.from_uci(res1.move_uci)
        assert mv in board.legal_moves
        assert res1.move_san == board.san(mv)


def test_evaluate_move_puzzle_solution_alternative_mate_and_blunder_refutation() -> None:
    # 1. Exact Scholar's mate solution
    fen_m1 = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"
    ev_win = evaluate_move(fen_m1, "h5f7", solution_moves_uci=["h5f7"], move_index=0)
    assert ev_win.is_exact_solution is True
    assert ev_win.is_puzzle_correct is True
    assert ev_win.is_solved is True
    assert ev_win.move_quality == "best"

    # 2. Alternative forced mate in 1 when position has two different mates (Ra8# vs Qb7#)
    fen_alt = "6k1/8/6K1/8/8/8/1Q6/R7 w - - 0 1"
    ev_alt = evaluate_move(fen_alt, "a1a8", solution_moves_uci=["b2b8"], move_index=0)
    assert ev_alt.is_exact_solution is False
    assert ev_alt.is_alternative_mate is True
    assert ev_alt.is_puzzle_correct is True
    assert ev_alt.is_solved is True

    # 3. Blunder with refutation move
    fen_hang = "4k3/8/8/3b4/8/3Q4/8/4K3 w - - 0 1"
    ev_blunder = evaluate_move(fen_hang, "d3e4", solution_moves_uci=["d3d5"], move_index=0)
    assert ev_blunder.is_puzzle_correct is False
    assert ev_blunder.move_quality == "blunder"
    assert ev_blunder.refutation_move_uci == "d5e4"
    assert ev_blunder.refutation_san is not None


def test_analyze_fen_position_returns_sanitized_annotations() -> None:
    fen = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"
    res = analyze_fen_position(fen, language="vi")
    assert res.side_to_move == "w"
    assert res.best_move_uci == "h5f7"
    assert res.skill_id == "chess_mate_in_one"
    for arrow in res.board_annotations.attackArrows:
        assert arrow.from_square + arrow.to != res.best_move_uci[:4]
