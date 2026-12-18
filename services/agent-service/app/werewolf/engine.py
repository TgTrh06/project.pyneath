from __future__ import annotations

from datetime import datetime, timezone
import random
import uuid
from .models import (
    ActionType,
    AiPersona,
    Channel,
    DetectiveBluffHighlight,
    DetectiveCalibrationEntry,
    DetectiveKeyCitation,
    DetectiveMvp,
    DetectiveReport,
    DetectiveTurningPoint,
    GameMessage,
    GameState,
    HouseRules,
    Phase,
    Role,
    RoomMode,
    SeatState,
    SeerInspection,
    SuspicionHistorySnapshot,
    VoteRecord,
)

DEFAULT_AI_PERSONAS: tuple[AiPersona, ...] = (
    "analytical",
    "aggressive",
    "cautious",
    "deceptive",
    "empathic",
)


class RuleViolationError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _make_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def default_roles_for_count(count: int) -> list[Role]:
    if count == 5:
        return ["werewolf", "seer", "guard", "villager", "villager"]
    if count == 6:
        return ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    if count == 7:
        return ["werewolf", "werewolf", "seer", "guard", "witch", "hunter", "villager"]
    if count == 8:
        return ["werewolf", "werewolf", "seer", "guard", "witch", "hunter", "villager", "villager"]
    raise RuleViolationError("INVALID_PLAYER_COUNT", f"Player count must be between 5 and 8, got {count}.")


def create_game_state(
    room_id: str,
    code: str,
    title: str,
    host_account_id: str,
    mode: RoomMode = "human_ai_mix",
    max_players: int = 6,
    role_set: list[Role] | None = None,
    seats: list[SeatState] | None = None,
    house_rules: HouseRules | None = None,
) -> GameState:
    now = _now_iso()
    roles = list(role_set) if role_set else default_roles_for_count(max_players)
    if len(roles) != max_players:
        raise RuleViolationError(
            "INVALID_ROLE_SET",
            f"Role set length ({len(roles)}) must equal maxPlayers ({max_players}).",
        )
    return GameState(
        roomId=room_id,
        code=code,
        title=title,
        hostAccountId=host_account_id,
        mode=mode,
        status="lobby",
        phase="lobby",
        dayNumber=0,
        version=1,
        winner=None,
        maxPlayers=max_players,
        roleSet=roles,
        houseRules=house_rules.model_copy(deep=True) if house_rules else HouseRules(),
        seats=seats or [],
        createdAt=now,
        updatedAt=now,
    )


def _find_seat(state: GameState, seat_id: str) -> SeatState:
    for seat in state.seats:
        if seat.id == seat_id:
            return seat
    raise RuleViolationError("SEAT_NOT_FOUND", f"Seat {seat_id} does not exist in this room.")


def _wolf_consensus_target(state: GameState) -> str | None:
    if not state.nightWolfVotes:
        return None
    tally: dict[str, int] = {}
    seat_order = {s.id: s.seatIndex for s in state.seats}
    for voter_id, target_id in state.nightWolfVotes.items():
        voter = _find_seat(state, voter_id)
        if not voter.alive or voter.role != "werewolf":
            continue
        tally[target_id] = tally.get(target_id, 0) + 1
    if not tally:
        return None
    best_target = sorted(
        tally.items(),
        key=lambda item: (-item[1], seat_order.get(item[0], 99)),
    )[0][0]
    return best_target


def _append_message(
    state: GameState,
    channel: Channel,
    sender_seat_id: str | None,
    sender_name: str,
    content: str,
    private_thought: str | None = None,
    suspicion_snapshot: dict[str, float] | None = None,
    cited_message_ids: list[str] | None = None,
    thread_id: str | None = None,
) -> GameMessage:
    msg = GameMessage(
        id=_make_id("msg"),
        roomId=state.roomId,
        dayNumber=state.dayNumber,
        phase=state.phase,
        channel=channel,
        senderSeatId=sender_seat_id,
        senderName=sender_name,
        content=content,
        threadId=thread_id,
        citedMessageIds=cited_message_ids or [],
        privateThought=private_thought,
        suspicionSnapshot=suspicion_snapshot,
        createdAt=_now_iso(),
    )
    state.messages.append(msg)
    return msg


def _record_suspicion_snapshot(s: GameState) -> None:
    matrices = {seat.id: dict(seat.suspicionMatrix) for seat in s.seats if seat.isAi}
    now = _now_iso()
    if s.suspicionHistory:
        tail = s.suspicionHistory[-1]
        if tail.dayNumber == s.dayNumber and tail.phase == s.phase:
            tail.matrices = matrices
            tail.recordedAt = now
            return
    s.suspicionHistory.append(
        SuspicionHistorySnapshot(
            dayNumber=s.dayNumber,
            phase=s.phase,
            matrices=matrices,
            recordedAt=now,
        )
    )


def _detect_claimed_role(text_lower: str) -> Role | None:
    if "tiên tri" in text_lower or "seer" in text_lower:
        return "seer"
    if "bảo vệ" in text_lower or "guard" in text_lower:
        return "guard"
    if "phù thủy" in text_lower or "witch" in text_lower:
        return "witch"
    if "thợ săn" in text_lower or "hunter" in text_lower:
        return "hunter"
    return None


def build_detective_report(state: GameState) -> DetectiveReport:
    seat_by_id = {s.id: s for s in state.seats}
    wolf_ids = {s.id for s in state.seats if s.role == "werewolf"}

    # 1. Per-bot Brier Score calibration (non-werewolf AI bots only)
    calibration: list[DetectiveCalibrationEntry] = []
    brier_by_id: dict[str, float] = {}
    for obs in state.seats:
        if not obs.isAi or obs.role == "werewolf":
            continue
        others = [j for j in state.seats if j.id != obs.id]
        sample_count = len(others)
        sq_err = 0.0
        for j in others:
            y = 1.0 if j.role == "werewolf" else 0.0
            raw_p = obs.suspicionMatrix.get(j.id, 0.5)
            p = max(0.0, min(1.0, float(raw_p)))
            sq_err += (p - y) ** 2
        brier = round(sq_err / max(1, sample_count), 4)
        brier_by_id[obs.id] = brier
        calibration.append(
            DetectiveCalibrationEntry(
                seatId=obs.id,
                displayName=obs.displayName,
                role=obs.role,
                aiStrategy=obs.aiStrategy,
                aiPersona=obs.aiPersona,
                brierScore=brier,
                sampleCount=sample_count,
            )
        )
    calibration.sort(key=lambda e: (e.brierScore, e.seatId))
    overall_brier = (
        round(sum(e.brierScore for e in calibration) / len(calibration), 4)
        if calibration
        else 0.0
    )

    # 2. Wolf Bluffing Highlights
    bluffing_highlights: list[DetectiveBluffHighlight] = []
    bluff_msg_ids: set[str] = set()
    for msg in state.messages:
        if msg.channel != "public" or not msg.senderSeatId:
            continue
        sender = seat_by_id.get(msg.senderSeatId)
        if not sender or sender.role != "werewolf":
            continue
        pt_lower = (msg.privateThought or "").lower()
        pc_lower = msg.content.lower()
        claimed = _detect_claimed_role(pc_lower)
        has_bluff_thought = (
            "[bluff" in pt_lower
            or "giả" in pt_lower
            or "đánh lạc hướng" in pt_lower
            or "che giấu" in pt_lower
        )
        if has_bluff_thought or claimed is not None:
            bluffing_highlights.append(
                DetectiveBluffHighlight(
                    seatId=sender.id,
                    displayName=sender.displayName,
                    role=sender.role,
                    claimedRole=claimed,
                    dayNumber=msg.dayNumber,
                    messageId=msg.id,
                    privateThought=msg.privateThought,
                    publicContent=msg.content,
                )
            )
            bluff_msg_ids.add(msg.id)
    bluffing_highlights = bluffing_highlights[:6]

    # 3. Turning Point
    public_msgs = [m for m in state.messages if m.channel == "public"]
    gm_msgs = [m for m in state.messages if m.channel == "gm_narration"]

    tp_day: int | None = None
    tp_phase: Phase = "day_vote"
    tp_title = ""
    tp_desc = ""

    # Prefer first day a werewolf was lynched
    for gm in gm_msgs:
        if "bị treo cổ" in gm.content:
            for wolf in state.seats:
                if wolf.role == "werewolf" and f"{wolf.displayName} bị treo cổ" in gm.content:
                    tp_day = gm.dayNumber
                    tp_phase = "day_vote"
                    tp_title = f"Bước ngoặt Ngày {tp_day}: Treo cổ Sói {wolf.displayName}"
                    tp_desc = (
                        f"Phe Dân Làng đã dồn phiếu loại bỏ {wolf.displayName} (Ma Sói) tại phiên bỏ phiếu Ngày {tp_day}, "
                        "làm xoay chuyển cục diện ván đấu."
                    )
                    break
            if tp_day is not None:
                break

    # Next prefer Seer reveal day
    if tp_day is None:
        for msg in public_msgs:
            if msg.dayNumber >= 1 and ("tiên tri" in msg.content.lower() or "soi thấy" in msg.content.lower()):
                tp_day = msg.dayNumber
                tp_phase = msg.phase
                tp_title = f"Bước ngoặt Ngày {tp_day}: Lộ diện Tiên tri"
                tp_desc = (
                    f"{msg.senderName} lên tiếng tuyên bố vai trò Tiên tri trong Ngày {tp_day}, "
                    "định hình lại toàn bộ nghi vấn của làng."
                )
                break

    # Next prefer day with highest vote concentration
    if tp_day is None and state.votes:
        day_target_counts: dict[tuple[int, str], int] = {}
        for v in state.votes:
            if v.targetSeatId:
                key = (v.dayNumber, v.targetSeatId)
                day_target_counts[key] = day_target_counts.get(key, 0) + 1
        if day_target_counts:
            (best_day, best_target_id), best_count = max(
                day_target_counts.items(),
                key=lambda item: (item[1], -item[0][0]),
            )
            target_seat = seat_by_id.get(best_target_id)
            tp_day = best_day
            tp_phase = "day_vote"
            target_name = target_seat.displayName if target_seat else best_target_id
            tp_title = f"Bước ngoặt Ngày {tp_day}: Tâm điểm dồn phiếu vào {target_name}"
            tp_desc = f"Cuộc bỏ phiếu Ngày {tp_day} ghi nhận áp lực cao nhất với {best_count} phiếu nhắm vào {target_name}."

    if tp_day is None:
        tp_day = max(1, state.dayNumber)
        tp_phase = state.phase if state.phase != "finished" else "day_discussion"
        tp_title = f"Diễn biến then chốt Ngày {tp_day}"
        tp_desc = f"Cục diện rừng thông được định đoạt trong Ngày {tp_day}."

    day_public = [m for m in public_msgs if m.dayNumber == tp_day]
    if not day_public:
        day_public = public_msgs
    prioritized_tp = [
        m
        for m in day_public
        if _detect_claimed_role(m.content.lower()) is not None
        or any(kw in m.content.lower() for kw in ("nghi", "sói", "treo", "kết tội"))
    ]
    tp_cited_msgs = (prioritized_tp + [m for m in day_public if m not in prioritized_tp])[:3]
    turning_point = DetectiveTurningPoint(
        dayNumber=tp_day,
        phase=tp_phase,
        title=tp_title,
        description=tp_desc,
        citedMessageIds=[m.id for m in tp_cited_msgs],
    )

    # 4. MVP on winning team
    winning_team = state.winner or "village"
    candidates = [
        s
        for s in state.seats
        if (s.role == "werewolf" if winning_team == "werewolf" else s.role != "werewolf")
    ] or list(state.seats)

    mvp: DetectiveMvp | None = None
    if candidates:
        total_wolves = max(1, len(wolf_ids))
        surviving_pack_ratio = sum(1 for s in state.seats if s.role == "werewolf" and s.alive) / total_wolves
        scored_candidates: list[tuple[float, int, SeatState, str]] = []
        for cand in candidates:
            if winning_team == "village":
                cand_votes = [v for v in state.votes if v.voterSeatId == cand.id and v.targetSeatId]
                wolf_votes = sum(1 for v in cand_votes if v.targetSeatId in wolf_ids)
                acc = (wolf_votes / len(cand_votes)) if cand_votes else 0.0
                alive_bonus = 0.25 if cand.alive else 0.0
                cal_bonus = (1.0 - brier_by_id[cand.id]) * 0.35 if cand.id in brier_by_id else 0.15
                score = round(acc * 0.4 + alive_bonus + cal_bonus, 3)
                reason = (
                    f"Bỏ phiếu trúng Sói {wolf_votes}/{len(cand_votes)} lượt"
                    + (", sống sót đến cuối ván" if cand.alive else "")
                    + (f", Brier={brier_by_id[cand.id]:.3f}." if cand.id in brier_by_id else ".")
                )
            else:
                alive_bonus = 0.45 if cand.alive else 0.1
                bluff_count = sum(1 for b in bluffing_highlights if b.seatId == cand.id)
                deflection = min(0.25, bluff_count * 0.12)
                score = round(alive_bonus + surviving_pack_ratio * 0.3 + deflection, 3)
                reason = (
                    ("Sống sót giữ thế áp đảo cho bầy Sói" if cand.alive else "Hy sinh mở đường cho bầy Sói")
                    + (f" với {bluff_count} pha đánh lạc hướng." if bluff_count else ".")
                )
            scored_candidates.append((-score, cand.seatIndex, cand, reason))

        scored_candidates.sort(key=lambda item: (item[0], item[1]))
        neg_score, _, best_seat, best_reason = scored_candidates[0]
        mvp = DetectiveMvp(
            seatId=best_seat.id,
            displayName=best_seat.displayName,
            role=best_seat.role,
            reason=best_reason,
            score=round(-neg_score, 3),
        )

    # 5. Key #msg Citations (up to 5 real public messageIds)
    public_by_id = {m.id: m for m in public_msgs}
    key_citations: list[DetectiveKeyCitation] = []
    seen_cite_ids: set[str] = set()

    def _add_citation(msg: GameMessage, reason: str) -> None:
        if len(key_citations) >= 5 or msg.id in seen_cite_ids:
            return
        seen_cite_ids.add(msg.id)
        sender = seat_by_id.get(msg.senderSeatId) if msg.senderSeatId else None
        key_citations.append(
            DetectiveKeyCitation(
                messageId=msg.id,
                dayNumber=msg.dayNumber,
                senderName=msg.senderName,
                role=sender.role if sender else None,
                reason=reason,
                snippet=msg.content[:140],
            )
        )

    for th in state.threads:
        for mid in th.citedMessageIds:
            if mid in public_by_id:
                _add_citation(public_by_id[mid], f"Tâm điểm chủ đề: {th.topic}")

    for bh in bluffing_highlights:
        if bh.messageId in public_by_id:
            _add_citation(public_by_id[bh.messageId], "Pha tung hỏa mù / giả vai của phe Sói")

    for msg in public_msgs:
        if _detect_claimed_role(msg.content.lower()) is not None:
            _add_citation(msg, "Tuyên bố vai trò công khai")

    for msg in public_msgs:
        if any(kw in msg.content.lower() for kw in ("nghi", "sói", "treo", "kết tội")):
            _add_citation(msg, "Lập luận quy kết trọng tâm")

    for msg in public_msgs:
        _add_citation(msg, "Phát ngôn đáng chú ý trong phiên thảo luận")

    winner_label = "Phe Dân Làng" if winning_team == "village" else "Phe Sói"
    mvp_label = f" MVP: {mvp.displayName} ({mvp.role})." if mvp else ""
    summary = (
        f"{winner_label} giành chiến thắng sau {max(1, state.dayNumber)} ngày. "
        f"Brier Score trung bình của AI phe Dân: {overall_brier:.4f}.{mvp_label}"
    )

    return DetectiveReport(
        turningPoint=turning_point,
        mvp=mvp,
        overallBrierScore=overall_brier,
        calibration=calibration,
        bluffingHighlights=bluffing_highlights,
        keyCitations=key_citations,
        summary=summary,
        generatedAt=_now_iso(),
    )


def _finalize_game_if_won(s: GameState) -> bool:
    if not _check_winner(s):
        return False
    _record_suspicion_snapshot(s)
    s.detectiveReport = build_detective_report(s)
    return True


def _check_winner(state: GameState) -> bool:
    alive_wolves = sum(1 for s in state.seats if s.alive and s.role == "werewolf")
    alive_villagers = sum(1 for s in state.seats if s.alive and s.role != "werewolf")
    if alive_wolves == 0:
        state.winner = "village"
        state.status = "finished"
        state.phase = "finished"
        for s in state.seats:
            s.revealedRole = s.role
        return True
    if alive_wolves >= alive_villagers:
        state.winner = "werewolf"
        state.status = "finished"
        state.phase = "finished"
        for s in state.seats:
            s.revealedRole = s.role
        return True
    return False


def start_game(state: GameState, seed: int | None = None) -> tuple[GameState, list[dict], list[GameMessage]]:
    s = state.model_copy(deep=True)
    if s.status != "lobby":
        raise RuleViolationError("GAME_ALREADY_STARTED", "Game has already started.")
    if not (5 <= len(s.seats) <= 8):
        raise RuleViolationError("NOT_ENOUGH_PLAYERS", f"Need 5-8 players to start, got {len(s.seats)}.")

    roles = list(s.roleSet) if len(s.roleSet) == len(s.seats) else default_roles_for_count(len(s.seats))
    if "werewolf" not in roles:
        raise RuleViolationError("INVALID_ROLE_SET", "At least one werewolf is required.")

    rng = random.Random(seed)
    rng.shuffle(roles)
    sorted_seats = sorted(s.seats, key=lambda item: item.seatIndex)
    ai_idx = 0
    for seat, role in zip(sorted_seats, roles):
        seat.role = role
        seat.alive = True
        seat.revealedRole = None
        if seat.isAi:
            if seat.aiPersona is None:
                seat.aiPersona = DEFAULT_AI_PERSONAS[ai_idx % len(DEFAULT_AI_PERSONAS)]
            ai_idx += 1
        else:
            seat.aiPersona = None
        seat.suspicionMatrix = {
            other.id: (0.0 if other.id == seat.id else 0.5)
            for other in sorted_seats
        }
    s.seats = sorted_seats
    s.roleSet = roles
    s.status = "in_progress"
    s.phase = "night"
    s.dayNumber = 1
    s.winner = None
    s.suspicionHistory = []
    s.detectiveReport = None
    s.witchHealAvailable = "witch" in roles
    s.witchPoisonAvailable = "witch" in roles
    s.guardLastProtectedSeatId = None
    s.seerInspections = {seat.id: [] for seat in s.seats if seat.role == "seer"}
    s.nightWolfVotes = {}
    s.nightSeerTarget = None
    s.nightGuardTarget = None
    s.nightWitchHealUsed = False
    s.nightWitchPoisonTarget = None
    s.nightWitchDecided = False
    s.dayVoteSubmitted = {}
    s.hunterPendingSeatId = None
    s.pendingPhaseAfterHunter = None
    s.version += 1
    s.updatedAt = _now_iso()
    _record_suspicion_snapshot(s)

    narration = (
        f"Màn sương buông xuống rừng thông Pyneath — Đêm 1 bắt đầu. "
        f"Cả làng ({len(s.seats)} người) nhắm mắt; Sói, Bảo vệ, Tiên tri và Phù thủy âm thầm hành động."
    )
    s.gmNarration = narration
    msg = _append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", narration)
    events = [{"type": "game_started", "dayNumber": 1, "phase": "night"}]
    return s, events, [msg]


def submit_action(
    state: GameState,
    seat_id: str,
    action_type: ActionType,
    target_seat_id: str | None = None,
    reason: str | None = None,
) -> tuple[GameState, list[dict], list[GameMessage], list[VoteRecord]]:
    s = state.model_copy(deep=True)
    actor = _find_seat(s, seat_id)
    new_messages: list[GameMessage] = []
    new_votes: list[VoteRecord] = []
    events: list[dict] = []

    if s.status != "in_progress":
        raise RuleViolationError("GAME_NOT_ACTIVE", "Game is not currently active.")

    if action_type == "hunter_shoot":
        if s.phase != "hunter_shot" or s.hunterPendingSeatId != actor.id:
            raise RuleViolationError("INVALID_HUNTER_STATE", "Only the triggered Hunter can shoot right now.")
        if target_seat_id is not None:
            target = _find_seat(s, target_seat_id)
            if not target.alive or target.id == actor.id:
                raise RuleViolationError("INVALID_TARGET", "Hunter must target another living player.")
        return _apply_hunter_shot_internal(s, actor, target_seat_id)

    if not actor.alive:
        raise RuleViolationError("DEAD_PLAYER_CANNOT_ACT", "Eliminated players cannot act.")

    if action_type == "day_vote":
        if s.phase != "day_vote":
            raise RuleViolationError("WRONG_PHASE", "Voting is only allowed during Day Vote.")
        if target_seat_id is not None:
            target = _find_seat(s, target_seat_id)
            if not target.alive or target.id == actor.id:
                raise RuleViolationError("INVALID_VOTE_TARGET", "You can only vote for another living player or abstain.")
        s.dayVoteSubmitted[actor.id] = target_seat_id
        vote_rec = VoteRecord(
            id=_make_id("vote"),
            dayNumber=s.dayNumber,
            voterSeatId=actor.id,
            targetSeatId=target_seat_id,
            reason=reason,
            createdAt=_now_iso(),
        )
        # Replace previous vote by same voter on same day in s.votes for clean graph edges
        s.votes = [v for v in s.votes if not (v.dayNumber == s.dayNumber and v.voterSeatId == actor.id)]
        s.votes.append(vote_rec)
        new_votes.append(vote_rec)
        target_label = _find_seat(s, target_seat_id).displayName if target_seat_id else "Phiếu trắng"
        msg = _append_message(
            s,
            "system",
            None,
            "Hệ Thống Bỏ Phiếu",
            f"{actor.displayName} đã bỏ phiếu cho: {target_label}.",
        )
        new_messages.append(msg)
        events.append({"type": "day_vote_cast", "voterSeatId": actor.id, "targetSeatId": target_seat_id})
        s.version += 1
        s.updatedAt = _now_iso()
        return s, events, new_messages, new_votes

    # Remaining actions are strictly Night phase actions
    if s.phase != "night":
        raise RuleViolationError("WRONG_PHASE", f"Action {action_type} is only allowed at Night.")

    if action_type == "wolf_kill":
        if actor.role != "werewolf":
            raise RuleViolationError("FORBIDDEN_ROLE_ACTION", "Only Werewolves can choose a night victim.")
        if not target_seat_id:
            raise RuleViolationError("TARGET_REQUIRED", "Werewolves must pick a living target.")
        target = _find_seat(s, target_seat_id)
        if not target.alive or target.role == "werewolf":
            raise RuleViolationError("INVALID_WOLF_TARGET", "Werewolves must target a living non-werewolf player.")
        s.nightWolfVotes[actor.id] = target.id
        events.append({"type": "wolf_vote", "voterSeatId": actor.id, "targetSeatId": target.id})
        msg = _append_message(
            s,
            "werewolf",
            actor.id,
            actor.displayName,
            f"[Đêm {s.dayNumber}] Chọn cắn {target.displayName}.",
        )
        new_messages.append(msg)

    elif action_type == "seer_inspect":
        if actor.role != "seer":
            raise RuleViolationError("FORBIDDEN_ROLE_ACTION", "Only the Seer can inspect players.")
        if s.nightSeerTarget is not None:
            raise RuleViolationError("ALREADY_ACTED_TONIGHT", "Seer already inspected someone tonight.")
        if not target_seat_id:
            raise RuleViolationError("TARGET_REQUIRED", "Seer must pick a living target.")
        target = _find_seat(s, target_seat_id)
        if not target.alive or target.id == actor.id:
            raise RuleViolationError("INVALID_SEER_TARGET", "Seer must inspect another living player.")
        s.nightSeerTarget = target.id
        is_wolf = target.role == "werewolf"
        inspection = SeerInspection(
            day=s.dayNumber,
            targetSeatId=target.id,
            targetName=target.displayName,
            isWerewolf=is_wolf,
        )
        s.seerInspections.setdefault(actor.id, []).append(inspection)
        verdict = "LÀ SÓI" if is_wolf else "Phe Dân Làng"
        msg = _append_message(
            s,
            "seer",
            None,
            "Thị Kiến Tiên Tri",
            f"[Mật - Đêm {s.dayNumber}] Soi {target.displayName}: {verdict}.",
        )
        new_messages.append(msg)
        events.append({"type": "seer_inspected", "targetSeatId": target.id, "isWerewolf": is_wolf})

    elif action_type == "guard_protect":
        if actor.role != "guard":
            raise RuleViolationError("FORBIDDEN_ROLE_ACTION", "Only the Guard can protect players.")
        if s.nightGuardTarget is not None:
            raise RuleViolationError("ALREADY_ACTED_TONIGHT", "Guard already chose a protection target tonight.")
        if not target_seat_id:
            raise RuleViolationError("TARGET_REQUIRED", "Guard must pick a living target.")
        target = _find_seat(s, target_seat_id)
        if not target.alive:
            raise RuleViolationError("INVALID_GUARD_TARGET", "Guard cannot protect an eliminated player.")
        if s.guardLastProtectedSeatId == target.id:
            raise RuleViolationError(
                "GUARD_CONSECUTIVE_TARGET",
                "Guard cannot protect the same player on two consecutive nights.",
            )
        s.nightGuardTarget = target.id
        msg = _append_message(
            s,
            "guard",
            None,
            "Lá Chắn Bảo Vệ",
            f"[Mật - Đêm {s.dayNumber}] Đã bảo vệ {target.displayName} đêm nay.",
        )
        new_messages.append(msg)
        events.append({"type": "guard_protected", "targetSeatId": target.id})

    elif action_type == "witch_heal":
        if actor.role != "witch":
            raise RuleViolationError("FORBIDDEN_ROLE_ACTION", "Only the Witch can use healing potion.")
        if not s.witchHealAvailable:
            raise RuleViolationError("WITCH_POTION_EXHAUSTED", "Healing potion has already been used.")
        victim_id = _wolf_consensus_target(s)
        if not victim_id:
            raise RuleViolationError("NO_WOLF_VICTIM_YET", "No werewolf victim to heal yet tonight.")
        if not s.houseRules.witchCanSelfHeal and victim_id == actor.id:
            raise RuleViolationError(
                "WITCH_SELF_HEAL_FORBIDDEN",
                "House rule forbids Witch from healing herself.",
            )
        s.nightWitchHealUsed = True
        s.nightWitchDecided = True
        victim = _find_seat(s, victim_id)
        msg = _append_message(
            s,
            "witch",
            None,
            "Vạc Thuốc Phù Thủy",
            f"[Mật - Đêm {s.dayNumber}] Đã dùng bình cứu cho {victim.displayName}.",
        )
        new_messages.append(msg)
        events.append({"type": "witch_healed", "targetSeatId": victim.id})

    elif action_type == "witch_poison":
        if actor.role != "witch":
            raise RuleViolationError("FORBIDDEN_ROLE_ACTION", "Only the Witch can use poison potion.")
        if not s.witchPoisonAvailable:
            raise RuleViolationError("WITCH_POTION_EXHAUSTED", "Poison potion has already been used.")
        if not target_seat_id:
            raise RuleViolationError("TARGET_REQUIRED", "Witch must pick a living target to poison.")
        target = _find_seat(s, target_seat_id)
        if not target.alive or target.id == actor.id:
            raise RuleViolationError("INVALID_WITCH_TARGET", "Witch cannot poison herself or an eliminated player.")
        s.nightWitchPoisonTarget = target.id
        s.nightWitchDecided = True
        msg = _append_message(
            s,
            "witch",
            None,
            "Vạc Thuốc Phù Thủy",
            f"[Mật - Đêm {s.dayNumber}] Đã ném bình độc vào {target.displayName}.",
        )
        new_messages.append(msg)
        events.append({"type": "witch_poisoned", "targetSeatId": target.id})

    elif action_type == "witch_skip":
        if actor.role != "witch":
            raise RuleViolationError("FORBIDDEN_ROLE_ACTION", "Only the Witch can skip witch actions.")
        s.nightWitchDecided = True
        msg = _append_message(
            s,
            "witch",
            None,
            "Vạc Thuốc Phù Thủy",
            f"[Mật - Đêm {s.dayNumber}] Phù thủy giữ lại bình thuốc.",
        )
        new_messages.append(msg)
        events.append({"type": "witch_skipped"})

    else:
        raise RuleViolationError("UNSUPPORTED_ACTION", f"Unsupported action type: {action_type}")

    s.version += 1
    s.updatedAt = _now_iso()
    return s, events, new_messages, new_votes


def _apply_hunter_shot_internal(
    s: GameState, hunter: SeatState, target_seat_id: str | None
) -> tuple[GameState, list[dict], list[GameMessage], list[VoteRecord]]:
    new_messages: list[GameMessage] = []
    events: list[dict] = []
    if target_seat_id is not None:
        target = _find_seat(s, target_seat_id)
        target.alive = False
        target.revealedRole = target.role if s.houseRules.revealRoleOnDeath else None
        txt = f"Phát súng cuối cùng! Thợ săn {hunter.displayName} đã kéo {target.displayName} ngã xuống cùng mình."
        events.append({"type": "hunter_shot", "hunterSeatId": hunter.id, "targetSeatId": target.id})
    else:
        txt = f"Thợ săn {hunter.displayName} chọn giữ viên đạn cuối cùng."
        events.append({"type": "hunter_skipped", "hunterSeatId": hunter.id})

    s.hunterPendingSeatId = None
    msg = _append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", txt)
    s.gmNarration = txt
    new_messages.append(msg)

    if _finalize_game_if_won(s):
        win_txt = (
            "Phe Dân Làng đã chiến thắng! Bóng tối rút khỏi rừng thông."
            if s.winner == "village"
            else "Bầy Sói đã làm chủ rừng thông! Phe Sói chiến thắng."
        )
        s.gmNarration = win_txt
        new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", win_txt))
        events.append({"type": "game_finished", "winner": s.winner})
    else:
        next_phase = s.pendingPhaseAfterHunter or "day_discussion"
        s.pendingPhaseAfterHunter = None
        if next_phase == "night":
            s.dayNumber += 1
            s.phase = "night"
            _reset_night_buffers(s)
            night_txt = f"Đêm {s.dayNumber} buông xuống rừng thông."
            s.gmNarration = night_txt
            new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", night_txt))
        else:
            s.phase = "day_discussion"
            s.dayVoteSubmitted = {}
            day_txt = f"Bình minh Ngày {s.dayNumber} bắt đầu — Làng mở phiên thảo luận."
            s.gmNarration = day_txt
            new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", day_txt))
        _record_suspicion_snapshot(s)
        events.append({"type": "phase_changed", "phase": s.phase, "dayNumber": s.dayNumber})

    s.version += 1
    s.updatedAt = _now_iso()
    return s, events, new_messages, []


def resolve_hunter_shot(
    state: GameState, target_seat_id: str | None
) -> tuple[GameState, list[dict], list[GameMessage]]:
    if not state.hunterPendingSeatId:
        raise RuleViolationError("INVALID_HUNTER_STATE", "No hunter shot is pending.")
    s, events, msgs, _ = submit_action(state, state.hunterPendingSeatId, "hunter_shoot", target_seat_id)
    return s, events, msgs


def _reset_night_buffers(s: GameState) -> None:
    s.nightWolfVotes = {}
    s.nightSeerTarget = None
    s.nightGuardTarget = None
    s.nightWitchHealUsed = False
    s.nightWitchPoisonTarget = None
    s.nightWitchDecided = False


def resolve_night(state: GameState) -> tuple[GameState, list[dict], list[GameMessage]]:
    s = state.model_copy(deep=True)
    if s.phase != "night" or s.status != "in_progress":
        raise RuleViolationError("WRONG_PHASE", "Can only resolve night during Night phase.")

    wolf_target = _wolf_consensus_target(s)
    guard_target = s.nightGuardTarget
    s.guardLastProtectedSeatId = guard_target

    if s.nightWitchHealUsed:
        s.witchHealAvailable = False
    if s.nightWitchPoisonTarget:
        s.witchPoisonAvailable = False

    deaths: list[tuple[str, str]] = []  # (seatId, cause)
    if wolf_target:
        saved_by_guard = guard_target == wolf_target
        saved_by_witch = s.nightWitchHealUsed
        if not saved_by_guard and not saved_by_witch:
            deaths.append((wolf_target, "wolf_bite"))

    if s.nightWitchPoisonTarget:
        if all(seat_id != s.nightWitchPoisonTarget for seat_id, _ in deaths):
            deaths.append((s.nightWitchPoisonTarget, "witch_poison"))

    hunter_triggered_id: str | None = None
    dead_names: list[str] = []
    for dead_id, cause in deaths:
        seat = _find_seat(s, dead_id)
        if seat.alive:
            seat.alive = False
            seat.revealedRole = seat.role if s.houseRules.revealRoleOnDeath else None
            dead_names.append(seat.displayName)
            if seat.role == "hunter" and cause == "wolf_bite":
                hunter_triggered_id = seat.id

    events: list[dict] = [
        {
            "type": "night_resolved",
            "dayNumber": s.dayNumber,
            "wolfTarget": wolf_target,
            "guardTarget": guard_target,
            "witchHealed": s.nightWitchHealUsed,
            "witchPoisonTarget": s.nightWitchPoisonTarget,
            "deadSeatIds": [d[0] for d in deaths],
        }
    ]
    new_messages: list[GameMessage] = []

    if dead_names:
        summary = f"Bình minh Ngày {s.dayNumber} lên! Đêm qua, {', '.join(dead_names)} đã ngã xuống."
    else:
        summary = f"Bình minh Ngày {s.dayNumber} yên ả! Đêm qua không có ai bị hại."

    s.gmNarration = summary
    new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", summary))

    if _finalize_game_if_won(s):
        win_txt = (
            "Phe Dân Làng đã quét sạch bầy Sói! Chiến thắng thuộc về Làng."
            if s.winner == "village"
            else "Phe Sói đã cân bằng lực lượng và chiếm lấy rừng thông!"
        )
        s.gmNarration = f"{summary} {win_txt}"
        new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", win_txt))
        events.append({"type": "game_finished", "winner": s.winner})
    elif hunter_triggered_id:
        s.phase = "hunter_shot"
        s.hunterPendingSeatId = hunter_triggered_id
        s.pendingPhaseAfterHunter = "day_discussion"
        hunter = _find_seat(s, hunter_triggered_id)
        htxt = f"{hunter.displayName} là Thợ săn! Hãy chọn 1 người để bắn trước khi gục ngã."
        new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", htxt))
        _record_suspicion_snapshot(s)
        events.append({"type": "hunter_triggered", "hunterSeatId": hunter_triggered_id})
    else:
        s.phase = "day_discussion"
        s.dayVoteSubmitted = {}
        _record_suspicion_snapshot(s)
        events.append({"type": "phase_changed", "phase": "day_discussion", "dayNumber": s.dayNumber})

    _reset_night_buffers(s)
    s.version += 1
    s.updatedAt = _now_iso()
    return s, events, new_messages


def advance_discussion_to_vote(state: GameState) -> tuple[GameState, list[dict], list[GameMessage]]:
    s = state.model_copy(deep=True)
    if s.phase != "day_discussion" or s.status != "in_progress":
        raise RuleViolationError("WRONG_PHASE", "Can only open voting from Day Discussion.")
    s.phase = "day_vote"
    s.dayVoteSubmitted = {}
    txt = f"Hết giờ tranh luận Ngày {s.dayNumber}! Làng chuyển sang bỏ phiếu treo cổ."
    s.gmNarration = txt
    msg = _append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", txt)
    _record_suspicion_snapshot(s)
    s.version += 1
    s.updatedAt = _now_iso()
    return s, [{"type": "phase_changed", "phase": "day_vote", "dayNumber": s.dayNumber}], [msg]


def resolve_day_vote(state: GameState) -> tuple[GameState, list[dict], list[GameMessage]]:
    s = state.model_copy(deep=True)
    if s.phase != "day_vote" or s.status != "in_progress":
        raise RuleViolationError("WRONG_PHASE", "Can only resolve votes during Day Vote.")

    tally: dict[str, int] = {}
    for voter_id, target_id in s.dayVoteSubmitted.items():
        voter = _find_seat(s, voter_id)
        if voter.alive and target_id is not None:
            tally[target_id] = tally.get(target_id, 0) + 1

    events: list[dict] = []
    new_messages: list[GameMessage] = []
    lynched_seat: SeatState | None = None

    if tally:
        max_votes = max(tally.values())
        top_targets = [tid for tid, count in tally.items() if count == max_votes]
        if len(top_targets) == 1:
            lynched_seat = _find_seat(s, top_targets[0])
            lynched_seat.alive = False
            lynched_seat.revealedRole = lynched_seat.role if s.houseRules.revealRoleOnDeath else None
            txt = f"Kết quả bỏ phiếu Ngày {s.dayNumber}: {lynched_seat.displayName} bị treo cổ với {max_votes} phiếu."
            events.append({"type": "player_lynched", "seatId": lynched_seat.id, "votes": max_votes})
        elif s.houseRules.tieBreakRule == "random_among_tied":
            sorted_tied = sorted(top_targets)
            tie_rng = random.Random(f"{s.roomId}:{s.dayNumber}:{s.version}:{','.join(sorted_tied)}")
            chosen_id = tie_rng.choice(sorted_tied)
            lynched_seat = _find_seat(s, chosen_id)
            lynched_seat.alive = False
            lynched_seat.revealedRole = lynched_seat.role if s.houseRules.revealRoleOnDeath else None
            txt = (
                f"Phiếu bầu Ngày {s.dayNumber} hòa ({', '.join(_find_seat(s, tid).displayName for tid in sorted_tied)}) "
                f"— theo luật bốc thăm, {lynched_seat.displayName} bị treo cổ với {max_votes} phiếu."
            )
            events.append(
                {
                    "type": "player_lynched",
                    "seatId": lynched_seat.id,
                    "votes": max_votes,
                    "tieBreak": "random_among_tied",
                    "tiedSeatIds": sorted_tied,
                }
            )
        else:
            txt = f"Phiếu bầu Ngày {s.dayNumber} hòa giữa nhiều người — không ai bị treo cổ hôm nay."
            events.append({"type": "tie_no_lynch", "dayNumber": s.dayNumber, "tiedSeatIds": top_targets})
    else:
        txt = f"Ngày {s.dayNumber} không đủ phiếu kết tội — không ai bị treo cổ."
        events.append({"type": "no_votes_no_lynch", "dayNumber": s.dayNumber})

    s.gmNarration = txt
    new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", txt))
    s.dayVoteSubmitted = {}

    if _finalize_game_if_won(s):
        win_txt = (
            "Phe Dân Làng đã chiến thắng! Ngôi làng bình yên trở lại."
            if s.winner == "village"
            else "Phe Sói đã đạt thế áp đảo! Bầy Sói chiến thắng."
        )
        s.gmNarration = f"{txt} {win_txt}"
        new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", win_txt))
        events.append({"type": "game_finished", "winner": s.winner})
    elif lynched_seat and lynched_seat.role == "hunter":
        s.phase = "hunter_shot"
        s.hunterPendingSeatId = lynched_seat.id
        s.pendingPhaseAfterHunter = "night"
        htxt = f"{lynched_seat.displayName} là Thợ săn! Hãy bắn phát súng cuối cùng trước khi Đêm xuống."
        new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", htxt))
        _record_suspicion_snapshot(s)
        events.append({"type": "hunter_triggered", "hunterSeatId": lynched_seat.id})
    else:
        s.dayNumber += 1
        s.phase = "night"
        _reset_night_buffers(s)
        ntxt = f"Màn đêm thứ {s.dayNumber} lại bao phủ rừng thông."
        s.gmNarration = f"{txt} {ntxt}"
        new_messages.append(_append_message(s, "gm_narration", None, "Quản Trò Chồn Thông", ntxt))
        _record_suspicion_snapshot(s)
        events.append({"type": "phase_changed", "phase": "night", "dayNumber": s.dayNumber})

    s.version += 1
    s.updatedAt = _now_iso()
    return s, events, new_messages


def pending_actions_for_seat(state: GameState, seat: SeatState) -> list[ActionType]:
    if state.status != "in_progress":
        return []
    if state.phase == "hunter_shot":
        return ["hunter_shoot"] if state.hunterPendingSeatId == seat.id else []
    if not seat.alive:
        return []
    if state.phase == "day_vote":
        return [] if seat.id in state.dayVoteSubmitted else ["day_vote"]
    if state.phase != "night":
        return []
    if seat.role == "werewolf" and seat.id not in state.nightWolfVotes:
        return ["wolf_kill"]
    if seat.role == "seer" and state.nightSeerTarget is None:
        return ["seer_inspect"]
    if seat.role == "guard" and state.nightGuardTarget is None:
        return ["guard_protect"]
    if seat.role == "witch" and not state.nightWitchDecided:
        actions: list[ActionType] = ["witch_skip"]
        wolf_target = _wolf_consensus_target(state)
        if (
            state.witchHealAvailable
            and wolf_target is not None
            and (state.houseRules.witchCanSelfHeal or wolf_target != seat.id)
        ):
            actions.append("witch_heal")
        if state.witchPoisonAvailable:
            actions.append("witch_poison")
        return actions
    return []


def project_state_for_viewer(
    state: GameState,
    viewer_seat_id: str | None = None,
    can_access_god_view: bool = False,
) -> dict:
    viewer_seat = next((s for s in state.seats if s.id == viewer_seat_id), None) if viewer_seat_id else None
    viewer_role: Role | None = viewer_seat.role if viewer_seat and state.status != "lobby" else None

    public_seats: list[dict] = []
    for seat in state.seats:
        revealed: Role | None = None
        if state.status == "finished":
            revealed = seat.role
        elif not seat.alive and seat.revealedRole is not None:
            revealed = seat.revealedRole
        elif viewer_seat and seat.id == viewer_seat.id and state.status != "lobby":
            revealed = seat.role
        elif viewer_role == "werewolf" and seat.role == "werewolf" and state.status != "lobby":
            revealed = "werewolf"

        public_seats.append(
            {
                "id": seat.id,
                "seatIndex": seat.seatIndex,
                "accountId": seat.accountId,
                "displayName": seat.displayName,
                "isAi": seat.isAi,
                "aiStrategy": seat.aiStrategy,
                "aiPersona": seat.aiPersona,
                "alive": seat.alive,
                "revealedRole": revealed,
            }
        )

    my_private: dict | None = None
    if viewer_seat and state.status != "lobby":
        teammates = (
            [s.id for s in state.seats if s.role == "werewolf" and s.id != viewer_seat.id]
            if viewer_seat.role == "werewolf"
            else []
        )
        wolf_victim_preview = _wolf_consensus_target(state) if viewer_seat.role == "witch" else None
        pending = pending_actions_for_seat(state, viewer_seat)
        my_private = {
            "seatId": viewer_seat.id,
            "role": viewer_seat.role,
            "teammates": teammates,
            "seerInspections": (
                [item.model_dump() for item in state.seerInspections.get(viewer_seat.id, [])]
                if viewer_seat.role == "seer"
                else []
            ),
            "guardLastProtectedSeatId": state.guardLastProtectedSeatId if viewer_seat.role == "guard" else None,
            "witchHealAvailable": state.witchHealAvailable if viewer_seat.role == "witch" else False,
            "witchPoisonAvailable": state.witchPoisonAvailable if viewer_seat.role == "witch" else False,
            "witchWolfVictimSeatId": wolf_victim_preview,
            "canActNow": len(pending) > 0,
            "pendingActionTypes": pending,
        }

    allowed_channels: set[Channel] = {"public", "gm_narration", "system"}
    if viewer_role == "werewolf":
        allowed_channels.add("werewolf")
    elif viewer_role == "seer":
        allowed_channels.add("seer")
    elif viewer_role == "guard":
        allowed_channels.add("guard")
    elif viewer_role == "witch":
        allowed_channels.add("witch")

    visible_messages = [
        {
            "id": m.id,
            "roomId": m.roomId,
            "dayNumber": m.dayNumber,
            "phase": m.phase,
            "channel": m.channel,
            "senderSeatId": m.senderSeatId,
            "senderName": m.senderName,
            "content": m.content,
            "threadId": m.threadId,
            "citedMessageIds": m.citedMessageIds,
            "createdAt": m.createdAt,
        }
        for m in state.messages
        if state.status == "finished" or m.channel in allowed_channels
    ]

    return {
        "room": {
            "id": state.roomId,
            "code": state.code,
            "title": state.title,
            "hostAccountId": state.hostAccountId,
            "mode": state.mode,
            "status": state.status,
            "phase": state.phase,
            "dayNumber": state.dayNumber,
            "version": state.version,
            "winner": state.winner,
            "maxPlayers": state.maxPlayers,
            "roleSet": state.roleSet,
            "houseRules": state.houseRules.model_dump(),
            "seatCount": len(state.seats),
            "createdAt": state.createdAt,
            "updatedAt": state.updatedAt,
        },
        "seats": public_seats,
        "myPrivate": my_private,
        "messages": visible_messages,
        "threads": [t.model_dump() for t in state.threads],
        "votes": [v.model_dump() for v in state.votes],
        "gmNarration": state.gmNarration,
        "canAccessGodView": can_access_god_view or state.status == "finished",
    }


def project_god_view(state: GameState, authorized: bool) -> dict:
    if not authorized and state.status != "finished":
        raise RuleViolationError(
            "GOD_VIEW_FORBIDDEN",
            "God-View is locked while playing. Available post-game or for non-playing admin spectators.",
        )
    return {
        "roomId": state.roomId,
        "status": state.status,
        "phase": state.phase,
        "dayNumber": state.dayNumber,
        "winner": state.winner,
        "seats": [
            {
                "id": s.id,
                "seatIndex": s.seatIndex,
                "accountId": s.accountId,
                "displayName": s.displayName,
                "isAi": s.isAi,
                "aiStrategy": s.aiStrategy,
                "aiPersona": s.aiPersona,
                "alive": s.alive,
                "revealedRole": s.revealedRole,
                "secretRole": s.role if state.status != "lobby" else None,
                "suspicionMatrix": s.suspicionMatrix,
            }
            for s in state.seats
        ],
        "messages": [m.model_dump() for m in state.messages],
        "votes": [v.model_dump() for v in state.votes],
        "securityAudit": state.securityAudit.model_dump(),
        "suspicionHistory": [h.model_dump() for h in state.suspicionHistory],
        "detectiveReport": state.detectiveReport.model_dump() if state.detectiveReport else None,
    }


def serialize_state(state: GameState) -> dict:
    return state.model_dump(mode="json")


def deserialize_state(payload: dict) -> GameState:
    return GameState.model_validate(payload)
