from __future__ import annotations

from typing import Iterable

import chess

from .chess_engine import (
    MATE_SCORE,
    PIECE_VALUES,
    MoveEvalResult,
    _is_passed_pawn,
    _non_pawn_material,
    evaluate_move,
    has_forced_mate,
)
from .models import ChessLanguage, MisconceptionTag

MISCONCEPTIONS: tuple[MisconceptionTag, ...] = (
    MisconceptionTag(
        code="CHESS-01",
        skillId="chess_hanging_piece",
        titleVi="Treo quân hoặc bỏ sót quân không bảo vệ",
        titleEn="Hanging or Undefended Piece",
        remediationPromptVi="Trước khi chọn nước đi, hãy kiểm tra nhanh hai điều: quân vừa đi có đứng vào ô bị đối phương ăn mất không, và có quân nào của đối phương đang đứng không người giữ không?",
        remediationPromptEn="Before committing to a move, run a quick safety check: is your moved piece stepping onto an undefended square, or did the opponent leave a piece unguarded?",
        severity="high",
    ),
    MisconceptionTag(
        code="CHESS-02",
        skillId="chess_mate_in_one",
        titleVi="Bỏ lỡ cơ hội chiếu hết trong 1 nước",
        titleEn="Missed Mate in One",
        remediationPromptVi="Vua đối phương đang bị hạn chế ô chạy! Hãy rà lại toàn bộ các nước chiếu hợp lệ và kiểm tra xem đối phương còn ô thoát, quân cản hay quân ăn lại không.",
        remediationPromptEn="The enemy king is running out of squares! Scan every legal check in this position and verify whether the opponent has any escape, block, or capture.",
        severity="high",
    ),
    MisconceptionTag(
        code="CHESS-03",
        skillId="chess_back_rank_mate",
        titleVi="Điểm mù chiếu hết hàng cuối",
        titleEn="Back Rank Vulnerability",
        remediationPromptVi="Hãy nhìn kỹ hàng ngang số 1 và số 8: Vua đang bị giam sau hàng tốt chưa mở cửa sổ thoát — đường Xe hoặc Hậu đánh xuống hàng cuối có gì đáng chú ý?",
        remediationPromptEn="Look closely at the 1st and 8th ranks: a king trapped behind unmoved pawns has no luft — what happens if a rook or queen invades that back rank?",
        severity="high",
    ),
    MisconceptionTag(
        code="CHESS-04",
        skillId="chess_stalemate_trap",
        titleVi="Rơi vào bẫy hòa pat khi đang thắng thế",
        titleEn="Stalemate Trap in a Winning Position",
        remediationPromptVi="Bạn đang chiếm ưu thế lớn, nhưng nếu đối phương không bị chiếu và cũng không còn bất kỳ nước đi hợp lệ nào thì ván cờ sẽ hòa! Hãy kiểm tra ô chạy còn lại của Vua đối phương.",
        remediationPromptEn="You hold a decisive advantage, but if the opponent is not in check and has zero legal moves, the game ends in a draw! Check what legal moves remain for the opponent.",
        severity="high",
    ),
    MisconceptionTag(
        code="CHESS-05",
        skillId="chess_knight_fork",
        titleVi="Bỏ sót đòn chĩa đôi của Mã",
        titleEn="Knight Fork Blindspot",
        remediationPromptVi="Hãy để ý bước nhảy chữ L của quân Mã: có ô nào mà khi Mã nhảy tới sẽ tấn công cùng lúc hai quân giá trị (hoặc chiếu Vua kèm dọa bắt quân) không?",
        remediationPromptEn="Look at the knight's L-shaped jumps: is there an outpost where a knight attacks two high-value pieces (or checks the king while hitting another target) at once?",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-06",
        skillId="chess_queen_double_attack",
        titleVi="Bỏ sót đòn tấn công đôi của Hậu",
        titleEn="Queen Double Attack Miss",
        remediationPromptVi="Hậu có thể vươn theo cả hàng, cột và đường chéo. Hãy tìm một ô đứng giúp Hậu vừa chiếu Vua (hoặc dọa chiếu hết) vừa ngắm thẳng vào quân không có người giữ.",
        remediationPromptEn="The queen radiates along ranks, files, and diagonals. Look for a square where the queen simultaneously gives check (or threatens mate) and targets an undefended piece.",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-07",
        skillId="chess_absolute_pin",
        titleVi="Chưa nhận diện đòn giằng tuyệt đối",
        titleEn="Absolute Pin Oversight",
        remediationPromptVi="Hãy kiểm tra xem có quân nào đang đứng chắn trước Vua trên cùng một đường thẳng hoặc đường chéo không — quân bị giằng không thể rời vị trí để bảo vệ quân khác!",
        remediationPromptEn="Check whether a piece sits directly in front of a king along a file, rank, or diagonal — a pinned piece is frozen and cannot defend another target.",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-08",
        skillId="chess_skewer_discovered",
        titleVi="Bỏ lỡ đòn xiên hoặc tấn công mở",
        titleEn="Skewer or Discovered Attack Miss",
        remediationPromptVi="Quan sát hai quân đứng thẳng hàng trên cùng một cột, hàng hay đường chéo — hoặc xem thử nếu dời một quân chắn đường đi chỗ khác thì quân phía sau sẽ mở tầm đánh tới đâu.",
        remediationPromptEn="Spot pieces lined up along the same file, rank, or diagonal — or check what line opens up for a slider behind your piece if the front piece moves with tempo.",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-09",
        skillId="chess_center_development",
        titleVi="Lơ là kiểm soát trung tâm và phát triển quân",
        titleEn="Opening Center & Development Neglect",
        remediationPromptVi="Trong khai cuộc, ưu tiên đưa Mã và Tượng ra chiến đấu và giành các ô trung tâm trước khi đẩy tốt biên hoặc đi lại cùng một quân nhiều lần.",
        remediationPromptEn="In the opening, prioritize developing your minor pieces and contesting central squares before making flank pawn pushes or moving the same piece twice.",
        severity="low",
    ),
    MisconceptionTag(
        code="CHESS-10",
        skillId="chess_king_safety_castling",
        titleVi="Chậm trễ đưa Vua vào vị trí an toàn",
        titleEn="King Safety & Castling Delay",
        remediationPromptVi="Vua vẫn đang kẹt ở khu vực trung tâm hoặc lớp tốt che chắn phía trước Vua vừa bị hở. Hãy kiểm tra cách đưa Vua sang cánh an toàn trước khi mở cuộc tấn công.",
        remediationPromptEn="The king is still exposed near the center or its protective pawn shelter is compromised. Consider securing king safety before launching side operations.",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-11",
        skillId="chess_remove_defender",
        titleVi="Chưa xử lý quân bảo vệ chốt chặn",
        titleEn="Ignoring the Key Defender",
        remediationPromptVi="Quân mục tiêu bạn muốn tấn công đang có người giữ. Nếu ăn thẳng thì bị lỗ — vậy làm sao để loại bỏ hoặc đuổi quân đang đứng bảo vệ nó trước?",
        remediationPromptEn="Your target square is currently guarded. Capturing directly loses material — how can you eliminate or drive away the piece defending it first?",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-12",
        skillId="chess_deflection_decoy",
        titleVi="Bỏ sót đòn đánh lạc hướng hoặc thu hút quân",
        titleEn="Deflection or Decoy Miss",
        remediationPromptVi="Một quân đối phương đang phải gánh nhiệm vụ phòng thủ rất nặng. Hãy nghĩ xem có nước ép buộc nào kéo quân đó rời khỏi ô trọng yếu hoặc dụ Vua/Hậu vào vị trí bất lợi không?",
        remediationPromptEn="An enemy piece is overloaded with defensive duty. Can you find a forcing move that pulls that defender off its post or lures a key piece onto a vulnerable square?",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-13",
        skillId="chess_passed_pawn_promotion",
        titleVi="Chưa tận dụng tốt thông hoặc quên chặn tốt phong cấp",
        titleEn="Passed Pawn Neglect",
        remediationPromptVi="Trong tàn cuộc, mỗi bước tiến của tốt thông đều cực kỳ giá trị. Hãy kiểm tra xem tốt thông nào không còn tốt đối phương cản đường hoặc cần Vua/Xe yểm trợ ngay.",
        remediationPromptEn="In the endgame, every tempo with a passed pawn is decisive. Check which passed pawn has an open runway to promote or needs immediate support/blockade.",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-14",
        skillId="chess_king_opposition",
        titleVi="Sai lầm về thế đối vua trong tàn cuộc tốt",
        titleEn="King Opposition Error",
        remediationPromptVi="Trong tàn cuộc vua và tốt, Vua phải dẫn đường! Hãy đếm khoảng cách giữa hai Vua và tìm ô then chốt giúp bạn giành quyền đối vua trực tiếp.",
        remediationPromptEn="In king-and-pawn endgames, the king must lead the way! Count the squares between both kings and look for the key square that claims direct opposition.",
        severity="medium",
    ),
    MisconceptionTag(
        code="CHESS-15",
        skillId="chess_mate_in_two",
        titleVi="Tính thiếu biến trả đũa trong thế chiếu hết 2 nước",
        titleEn="Shallow Mate-in-Two Calculation",
        remediationPromptVi="Đừng vội chọn nước chiếu đầu tiên mà không kiểm tra hết mọi ô thoát của Vua đối phương. Hãy tính đủ cả nước đầu lẫn đòn kết liễu ở nước thứ hai cho mọi phương án phòng thủ.",
        remediationPromptEn="Do not rush into the first check without verifying all of the opponent's replies. Calculate both the setup move and the finishing blow against every legal defense.",
        severity="high",
    ),
    MisconceptionTag(
        code="CHESS-16",
        skillId="chess_tactical_sacrifice",
        titleVi="Thí quân thiếu tính toán hoặc bỏ lỡ đòn thí quân mở đường",
        titleEn="Tactical Sacrifice Miscalculation",
        remediationPromptVi="Khi cân nhắc hy sinh quân (hoặc phòng thủ trước đòn thí quân), cần tính chuỗi nước ép buộc ngay sau đó: liệu lớp che chắn Vua có bị phá vỡ để tạo đòn kết liễu không?",
        remediationPromptEn="When evaluating a sacrifice, calculate the forcing follow-up sequence completely: does giving up material truly shatter the king's shelter for a decisive attack?",
        severity="high",
    ),
)

MISCONCEPTION_BY_CODE: dict[str, MisconceptionTag] = {m.code: m for m in MISCONCEPTIONS}
MISCONCEPTION_BY_SKILL: dict[str, MisconceptionTag] = {m.skillId: m for m in MISCONCEPTIONS}


def list_misconceptions() -> list[MisconceptionTag]:
    return list(MISCONCEPTIONS)


def get_misconception(code: str) -> MisconceptionTag | None:
    return MISCONCEPTION_BY_CODE.get(code)


def _piece_val(piece: chess.Piece | None) -> int:
    return PIECE_VALUES[piece.piece_type] if piece else 0


def _is_back_rank_mate_move(board: chess.Board, move: chess.Move) -> bool:
    mover = board.piece_at(move.from_square)
    if not mover or mover.piece_type not in (chess.ROOK, chess.QUEEN):
        return False
    opp = not board.turn
    opp_king_sq = board.king(opp)
    if opp_king_sq is None:
        return False
    back_rank = 7 if opp == chess.BLACK else 0
    if chess.square_rank(opp_king_sq) != back_rank or chess.square_rank(move.to_square) != back_rank:
        return False
    tmp = board.copy()
    tmp.push(move)
    return tmp.is_checkmate()


def _detect_missed_mate_in_one(board: chess.Board) -> tuple[bool, bool]:
    """Returns (missed_mate_in_1, is_back_rank)."""
    for m in board.legal_moves:
        tmp = board.copy()
        tmp.push(m)
        if tmp.is_checkmate():
            return True, _is_back_rank_mate_move(board, m)
    return False, False


def _is_knight_fork_move(board: chess.Board, move: chess.Move) -> bool:
    mover = board.piece_at(move.from_square)
    if not mover or mover.piece_type != chess.KNIGHT:
        return False
    tmp = board.copy()
    tmp.push(move)
    opp = not board.turn
    # Ensure knight isn't trivially captured for free if it's not checking, OR check targets
    targets = 0
    has_king_or_queen = False
    for sq in tmp.attacks(move.to_square):
        t = tmp.piece_at(sq)
        if t and t.color == opp and t.piece_type in (chess.KING, chess.QUEEN, chess.ROOK, chess.BISHOP):
            if t.piece_type in (chess.KING, chess.QUEEN):
                has_king_or_queen = True
            targets += 1
    return targets >= 2 and (has_king_or_queen or targets >= 2)


def _is_queen_double_attack_move(board: chess.Board, move: chess.Move) -> bool:
    mover = board.piece_at(move.from_square)
    if not mover or mover.piece_type != chess.QUEEN:
        return False
    tmp = board.copy()
    tmp.push(move)
    opp = not board.turn
    gives_check = tmp.is_check()
    undefended_targets = 0
    high_targets = 0
    for sq in tmp.attacks(move.to_square):
        t = tmp.piece_at(sq)
        if t and t.color == opp and t.piece_type != chess.PAWN:
            high_targets += 1
            if not tmp.is_attacked_by(opp, sq):
                undefended_targets += 1
    return (gives_check and undefended_targets >= 1) or (undefended_targets >= 2) or (gives_check and high_targets >= 2)


def _creates_absolute_pin(board: chess.Board, move: chess.Move) -> bool:
    mover = board.piece_at(move.from_square)
    if not mover or mover.piece_type not in (chess.BISHOP, chess.ROOK, chess.QUEEN):
        return False
    tmp = board.copy()
    tmp.push(move)
    opp = not board.turn
    for sq, piece in tmp.piece_map().items():
        if piece.color == opp and piece.piece_type != chess.KING:
            if tmp.is_pinned(opp, sq) and not board.is_pinned(opp, sq):
                return True
    return False


def _is_skewer_or_discovered(board: chess.Board, move: chess.Move) -> bool:
    mover = board.piece_at(move.from_square)
    if not mover:
        return False
    tmp = board.copy()
    tmp.push(move)
    opp = not board.turn

    # 1. Skewer: slider attacks enemy King or Queen and another valuable piece lies behind on the same ray
    if mover.piece_type in (chess.BISHOP, chess.ROOK, chess.QUEEN):
        to_sq = move.to_square
        for sq in tmp.attacks(to_sq):
            front = tmp.piece_at(sq)
            if front and front.color == opp and front.piece_type in (chess.KING, chess.QUEEN):
                ray = chess.ray(to_sq, sq)
                f_file, f_rank = chess.square_file(sq), chess.square_rank(sq)
                t_file, t_rank = chess.square_file(to_sq), chess.square_rank(to_sq)
                df = (1 if f_file > t_file else (-1 if f_file < t_file else 0))
                dr = (1 if f_rank > t_rank else (-1 if f_rank < t_rank else 0))
                cf, cr = f_file + df, f_rank + dr
                while 0 <= cf <= 7 and 0 <= cr <= 7:
                    nsq = chess.square(cf, cr)
                    if not (ray & chess.BB_SQUARES[nsq]):
                        break
                    behind = tmp.piece_at(nsq)
                    if behind:
                        if behind.color == opp and behind.piece_type in (chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT):
                            return True
                        break
                    cf += df
                    cr += dr

    # 2. Discovered check or attack: moving piece uncovers a friendly slider onto enemy King/Queen/Rook
    from_sq = move.from_square
    for slider_sq, piece in board.piece_map().items():
        if piece.color == board.turn and slider_sq != from_sq and piece.piece_type in (chess.BISHOP, chess.ROOK, chess.QUEEN):
            if chess.ray(slider_sq, from_sq) & chess.BB_SQUARES[from_sq]:
                before_atk = board.attacks(slider_sq)
                after_atk = tmp.attacks(slider_sq)
                new_atk = after_atk & ~before_atk
                for tsq in chess.SquareSet(new_atk):
                    tp = tmp.piece_at(tsq)
                    if tp and tp.color == opp and tp.piece_type in (chess.KING, chess.QUEEN, chess.ROOK):
                        return True
    return False


def _moves_into_undefended_capture(board_after: chess.Board, move: chess.Move, mover_color: chess.Color) -> bool:
    opp = not mover_color
    to_sq = move.to_square
    moved_piece = board_after.piece_at(to_sq)
    if not moved_piece or moved_piece.piece_type == chess.KING:
        return False
    if not board_after.is_attacked_by(opp, to_sq):
        return False
    attackers = board_after.attackers(opp, to_sq)
    defenders = board_after.attackers(mover_color, to_sq)
    min_atk_val = min(_piece_val(board_after.piece_at(sq)) for sq in attackers)
    if len(defenders) == 0 or min_atk_val < _piece_val(moved_piece):
        return True
    return False


def detect_chess_misconception(
    *,
    fen: str,
    move_uci: str,
    skill_id: str | None = None,
    solution_moves_uci: list[str] | None = None,
    move_index: int = 0,
    eval_result: MoveEvalResult | None = None,
    language: ChessLanguage = "vi",
) -> tuple[bool, MisconceptionTag | None, str]:
    """
    Structural tactical blunder & misconception detector (`CHESS-01..16`).
    Returns (is_accurate_or_solved, misconception_tag_or_None, diagnostic_note).
    """
    ev = eval_result or evaluate_move(fen, move_uci, solution_moves_uci, move_index)
    if ev.is_puzzle_correct:
        return True, None, f"Sound move ({ev.move_san}, quality={ev.move_quality})"

    board = chess.Board(fen)
    move = chess.Move.from_uci(move_uci)
    best_move = chess.Move.from_uci(ev.best_move_uci)
    board_after = board.copy()
    board_after.push(move)

    mover_color = board.turn
    opp = not mover_color
    mover_piece = board.piece_at(move.from_square)
    best_piece = board.piece_at(best_move.from_square)

    candidates: list[str] = []

    # 1. Stalemate trap (CHESS-04)
    if board_after.is_stalemate() and ev.best_score_cp >= 250:
        return False, MISCONCEPTION_BY_CODE["CHESS-04"], "Played into stalemate in a winning position"
    if ev.best_score_cp >= 250 and ev.played_score_cp == 0 and board_after.can_claim_threefold_repetition():
        candidates.append("CHESS-04")

    # 2. Missed Mate-in-1 / Back Rank Mate (CHESS-02 / CHESS-03)
    missed_m1, m1_back_rank = _detect_missed_mate_in_one(board)
    if missed_m1:
        if m1_back_rank and skill_id != "chess_mate_in_one":
            return False, MISCONCEPTION_BY_CODE["CHESS-03"], "Missed back rank checkmate in one"
        if skill_id == "chess_back_rank_mate":
            return False, MISCONCEPTION_BY_CODE["CHESS-03"], "Missed back rank checkmate in one"
        return False, MISCONCEPTION_BY_CODE["CHESS-02"], "Missed immediate checkmate in one"

    # Opponent refutation delivers back-rank mate/check
    if ev.refutation_move_uci:
        ref_move = chess.Move.from_uci(ev.refutation_move_uci)
        ref_piece = board_after.piece_at(ref_move.from_square)
        my_king_sq = board_after.king(mover_color)
        back_rank = 0 if mover_color == chess.WHITE else 7
        if (
            ref_piece
            and ref_piece.piece_type in (chess.ROOK, chess.QUEEN)
            and my_king_sq is not None
            and chess.square_rank(my_king_sq) == back_rank
            and chess.square_rank(ref_move.to_square) == back_rank
            and board_after.gives_check(ref_move)
        ):
            candidates.append("CHESS-03")

    # 3. Missed Mate-in-2 (CHESS-15)
    if ev.best_score_cp >= MATE_SCORE - 5 and not missed_m1:
        if has_forced_mate(board, mover_color, 2) and not has_forced_mate(board_after, mover_color, 1):
            candidates.append("CHESS-15")

    # 4. Missed Knight Fork or walked into Knight Fork (CHESS-05)
    if _is_knight_fork_move(board, best_move):
        candidates.append("CHESS-05")
    elif ev.refutation_move_uci and _is_knight_fork_move(board_after, chess.Move.from_uci(ev.refutation_move_uci)):
        candidates.append("CHESS-05")

    # 5. Missed Queen Double Attack or walked into one (CHESS-06)
    if _is_queen_double_attack_move(board, best_move):
        candidates.append("CHESS-06")
    elif ev.refutation_move_uci and _is_queen_double_attack_move(board_after, chess.Move.from_uci(ev.refutation_move_uci)):
        candidates.append("CHESS-06")

    # 6. Absolute Pin (CHESS-07)
    if _creates_absolute_pin(board, best_move):
        candidates.append("CHESS-07")
    elif ev.refutation_move_uci and _creates_absolute_pin(board_after, chess.Move.from_uci(ev.refutation_move_uci)):
        candidates.append("CHESS-07")
    else:
        # Check if any legal move creates an absolute pin on enemy piece (even if engine prefers another move)
        for lm in board.legal_moves:
            if _creates_absolute_pin(board, lm):
                candidates.append("CHESS-07")
                break

    # 7. Skewer / Discovered Attack (CHESS-08)
    if _is_skewer_or_discovered(board, best_move):
        candidates.append("CHESS-08")
    else:
        for lm in board.legal_moves:
            if _is_skewer_or_discovered(board, lm):
                candidates.append("CHESS-08")
                break

    # 8. Tactical Sacrifice / Unsound Sacrifice (CHESS-16)
    if board_after.is_attacked_by(opp, move.to_square) and ev.eval_loss_cp >= 200:
        captured_val = _piece_val(board.piece_at(move.to_square))
        if _piece_val(mover_piece) - captured_val >= 180:
            if skill_id == "chess_hanging_piece":
                candidates.append("CHESS-01")
            elif skill_id == "chess_tactical_sacrifice" or ev.eval_loss_cp >= 250:
                candidates.append("CHESS-16")
    if best_piece and board.is_attacked_by(opp, best_move.to_square):
        best_cap_val = _piece_val(board.piece_at(best_move.to_square))
        if _piece_val(best_piece) > best_cap_val + 100 and ev.best_score_cp >= 150:
            candidates.append("CHESS-16")
    if skill_id == "chess_tactical_sacrifice" and ev.eval_loss_cp >= 25:
        candidates.append("CHESS-16")

    # 9. Remove Defender / Deflection / Decoy (CHESS-11 / CHESS-12)
    if board.is_capture(best_move) and best_piece:
        for sq, p in board.piece_map().items():
            if p.color == opp and sq != best_move.to_square:
                if best_move.to_square in board.attackers(opp, sq):
                    candidates.append("CHESS-11")
                    break
    if board.is_capture(move) and board_after.is_attacked_by(opp, move.to_square):
        if _piece_val(mover_piece) > _piece_val(board.piece_at(move.to_square)):
            candidates.append("CHESS-11")

    if (board.gives_check(best_move) or board.is_capture(best_move)) and board.is_attacked_by(opp, best_move.to_square):
        if ev.eval_loss_cp >= 80:
            candidates.append("CHESS-12")

    # 10. Passed Pawn / King Opposition (CHESS-13 / CHESS-14)
    non_pawn = _non_pawn_material(board)
    if non_pawn <= 2200:
        has_passed = any(
            p.color == mover_color and p.piece_type == chess.PAWN and _is_passed_pawn(board, sq, mover_color)
            for sq, p in board.piece_map().items()
        )
        if has_passed and (not move.promotion) and (not mover_piece or mover_piece.piece_type != chess.PAWN):
            candidates.append("CHESS-13")
        if non_pawn <= 1000 and ((best_piece and best_piece.piece_type == chess.KING) or (mover_piece and mover_piece.piece_type == chess.KING)):
            candidates.append("CHESS-14")

    # 11. Opening Center & Castling (CHESS-09 / CHESS-10)
    if board.fullmove_number <= 14:
        if board.is_castling(best_move) or (mover_piece and mover_piece.piece_type == chess.PAWN and chess.square_file(move.from_square) in (5, 6, 7) and board.has_castling_rights(mover_color)):
            candidates.append("CHESS-10")
        if mover_piece and mover_piece.piece_type == chess.PAWN and chess.square_file(move.from_square) in (0, 7):
            candidates.append("CHESS-09")
        if best_piece and best_piece.piece_type in (chess.KNIGHT, chess.BISHOP, chess.PAWN):
            to_name = chess.square_name(best_move.to_square)
            if to_name in ("c3", "c4", "c5", "c6", "d4", "d5", "e4", "e5", "f3", "f6"):
                candidates.append("CHESS-09")

    # 12. Hanging piece (CHESS-01)
    if _moves_into_undefended_capture(board_after, move, mover_color):
        candidates.append("CHESS-01")
    elif board.is_capture(best_move) and not board.is_attacked_by(opp, best_move.to_square):
        candidates.append("CHESS-01")
    else:
        # Check if mover left an already-attacked undefended friendly piece hanging
        for sq, p in board_after.piece_map().items():
            if p.color == mover_color and p.piece_type != chess.KING:
                if board_after.is_attacked_by(opp, sq) and not board_after.is_attacked_by(mover_color, sq):
                    candidates.append("CHESS-01")
                    break

    if not solution_moves_uci and ev.move_quality in ("best", "good") and not candidates:
        return True, None, f"Sound move ({ev.move_san}, quality={ev.move_quality})"

    # If skill_id is provided and its mapped code is in candidates, prioritize it
    if skill_id and skill_id in MISCONCEPTION_BY_SKILL:
        skill_code = MISCONCEPTION_BY_SKILL[skill_id].code
        if skill_code in candidates:
            tag = MISCONCEPTION_BY_CODE[skill_code]
            return False, tag, f"Structural detector matched {tag.code} ({ev.move_san}, loss={ev.eval_loss_cp}cp)"

    # Otherwise pick the highest-priority structural candidate found
    if candidates and (ev.eval_loss_cp >= 35 or solution_moves_uci):
        chosen = candidates[0]
        tag = MISCONCEPTION_BY_CODE[chosen]
        return False, tag, f"Structural detector matched {tag.code} ({ev.move_san}, loss={ev.eval_loss_cp}cp)"

    # Fallback: if skill_id maps to a known chess skill and move is clearly suboptimal/incorrect
    if skill_id and skill_id in MISCONCEPTION_BY_SKILL and (ev.eval_loss_cp >= 80 or (solution_moves_uci and not ev.is_puzzle_correct)):
        tag = MISCONCEPTION_BY_SKILL[skill_id]
        return False, tag, f"Contextual skill blunder {tag.code} ({ev.move_san}, loss={ev.eval_loss_cp}cp)"

    # Generic fallback to CHESS-01 if blunder without specific tag
    if ev.move_quality == "blunder":
        tag = MISCONCEPTION_BY_CODE["CHESS-01"]
        return False, tag, f"Blunder detected ({ev.move_san}, loss={ev.eval_loss_cp}cp)"

    if not solution_moves_uci and ev.move_quality in ("best", "good"):
        return True, None, f"Sound move ({ev.move_san}, quality={ev.move_quality})"

    return False, None, f"Suboptimal move ({ev.move_san}, quality={ev.move_quality}, loss={ev.eval_loss_cp}cp)"
