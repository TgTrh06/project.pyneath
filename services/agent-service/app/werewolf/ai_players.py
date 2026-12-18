from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import math
import random
import uuid
from .engine import (
    _find_seat,
    _record_suspicion_snapshot,
    pending_actions_for_seat,
    project_state_for_viewer,
    submit_action,
)
from .guardrails import sanitize_public_output
from .llm_client import complete_json_with_failover
from .models import AiPersona, GameMessage, GameState, SeatState, VoteRecord


@dataclass(frozen=True)
class PersonaProfile:
    likelihood_scale: float
    prior_weight: float
    aggression: float


PERSONA_PROFILES: dict[AiPersona, PersonaProfile] = {
    "analytical": PersonaProfile(likelihood_scale=1.15, prior_weight=1.0, aggression=0.9),
    "aggressive": PersonaProfile(likelihood_scale=1.35, prior_weight=0.85, aggression=1.35),
    "cautious": PersonaProfile(likelihood_scale=0.75, prior_weight=1.1, aggression=0.65),
    "deceptive": PersonaProfile(likelihood_scale=1.05, prior_weight=0.95, aggression=1.1),
    "empathic": PersonaProfile(likelihood_scale=0.95, prior_weight=1.0, aggression=0.75),
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _clamp_prob(p: float) -> float:
    return max(0.02, min(0.98, float(p)))


def _logit(p: float) -> float:
    cp = _clamp_prob(p)
    return math.log(cp / (1.0 - cp))


def _sigmoid(x: float) -> float:
    x_clamped = max(-12.0, min(12.0, float(x)))
    return 1.0 / (1.0 + math.exp(-x_clamped))


def _compute_wolf_heat(seat: SeatState, visible_view: dict) -> float:
    """Measure public heat directed at a werewolf or its pack using only visible messages & votes."""
    my_private = visible_view.get("myPrivate") or {}
    pack_ids = {seat.id, *(my_private.get("teammates") or [])}
    pack_names = [
        s["displayName"].lower()
        for s in visible_view.get("seats", [])
        if s["id"] in pack_ids
    ]
    heat = 0.0
    for msg in visible_view.get("messages", [])[-12:]:
        if msg.get("channel") != "public":
            continue
        sender_id = msg.get("senderSeatId")
        if sender_id in pack_ids:
            continue
        content_l = (msg.get("content") or "").lower()
        if any(pn in content_l for pn in pack_names) and any(
            kw in content_l for kw in ("nghi", "sói", "treo", "kết tội", "soi")
        ):
            heat += 0.28
        elif "tiên tri" in content_l:
            heat += 0.12
    for vote in visible_view.get("votes", [])[-10:]:
        if vote.get("targetSeatId") in pack_ids and vote.get("voterSeatId") not in pack_ids:
            heat += 0.24
    return min(1.0, round(heat, 3))


def _update_tom_suspicion(seat: SeatState, visible_view: dict) -> dict[str, float]:
    """Update seat's Bayesian Log-Odds Theory-of-Mind (Level 2) matrix strictly from ACL-visible perception."""
    prev_matrix: dict[str, float] = dict(seat.suspicionMatrix or {})
    my_private = visible_view.get("myPrivate") or {}
    teammates = set(my_private.get("teammates") or [])
    inspections = my_private.get("seerInspections") or []
    cleared_by_seer = {i["targetSeatId"] for i in inspections if not i["isWerewolf"]}
    wolf_by_seer = {i["targetSeatId"] for i in inspections if i["isWerewolf"]}

    seats_view = visible_view.get("seats", [])
    alive_ids = {s["id"] for s in seats_view if s["alive"]}
    revealed_by_id = {s["id"]: s.get("revealedRole") for s in seats_view}
    name_to_id = {s["displayName"].lower(): s["id"] for s in seats_view}

    persona_key: AiPersona = seat.aiPersona or "analytical"
    profile = PERSONA_PROFILES.get(persona_key, PERSONA_PROFILES["analytical"])
    strategy = seat.aiStrategy or "tom_multi_agent"

    # Initialize log-odds priors
    log_odds: dict[str, float] = {}
    for s in seats_view:
        sid = s["id"]
        if sid == seat.id:
            log_odds[sid] = -10.0
            continue
        base_p = prev_matrix.get(sid, 0.5)
        log_odds[sid] = _logit(base_p) * profile.prior_weight if sid not in prev_matrix else _logit(base_p)

    # Identify players who voted against a revealed/known wolf
    wolf_voters: set[str] = set()
    recent_votes = visible_view.get("votes", [])[-12:]
    for vote in recent_votes:
        vid = vote.get("voterSeatId")
        tid = vote.get("targetSeatId")
        if not vid or not tid:
            continue
        if revealed_by_id.get(tid) == "werewolf" or tid in wolf_by_seer:
            wolf_voters.add(vid)

    if strategy in ("tom_multi_agent", "single_prompt"):
        scale = profile.likelihood_scale if strategy == "tom_multi_agent" else profile.likelihood_scale * 0.6
        recent_msgs = [
            m
            for m in visible_view.get("messages", [])[-12:]
            if m.get("channel") == "public" and m.get("senderSeatId")
        ]

        # Track Seer claimants across recent public messages
        seer_claimants: list[str] = []
        for msg in recent_msgs:
            sender_id = msg["senderSeatId"]
            if sender_id not in alive_ids:
                continue
            content_l = (msg.get("content") or "").lower()
            if "tiên tri" in content_l or "soi thấy" in content_l:
                if sender_id not in seer_claimants:
                    seer_claimants.append(sender_id)

        # Level 1: Direct speech accusations & role claims
        for msg in recent_msgs:
            sender_id = msg["senderSeatId"]
            if sender_id == seat.id or sender_id not in alive_ids:
                continue
            content_l = (msg.get("content") or "").lower()
            is_accusation = any(kw in content_l for kw in ("nghi", "sói", "treo", "kết tội"))

            if any(kw in content_l for kw in ("tiên tri", "bảo vệ", "phù thủy", "thợ săn")) and len(seer_claimants) <= 1:
                if sender_id in log_odds:
                    log_odds[sender_id] -= 0.22 * scale

            for name_l, target_id in name_to_id.items():
                if target_id == sender_id or name_l not in content_l or not is_accusation:
                    continue

                # Level 1: gentle crowd prior shift on target
                if seat.role != "werewolf" and target_id != seat.id and target_id in log_odds:
                    log_odds[target_id] += 0.18 * scale

                if strategy == "tom_multi_agent":
                    # Level 2 Reciprocity defense: speaker attacks observer directly
                    if target_id == seat.id and sender_id not in teammates and sender_id in log_odds:
                        log_odds[sender_id] += 0.62 * scale

                    # Level 2 Intent inference: speaker accuses low-suspicion / cleared / wolf-voting target
                    target_prior = prev_matrix.get(target_id, 0.5)
                    if (
                        (target_prior < 0.35 or target_id in wolf_voters or target_id in cleared_by_seer)
                        and sender_id not in teammates
                        and sender_id in log_odds
                    ):
                        log_odds[sender_id] += 0.56 * scale

        # Level 2 Double-claim conflict: 2+ alive players claim Seer
        if strategy == "tom_multi_agent" and len(seer_claimants) >= 2:
            for claimant_id in seer_claimants:
                if claimant_id == seat.id or claimant_id not in log_odds:
                    continue
                if seat.role == "seer":
                    # Observer knows they are the true Seer -> other claimants are lying
                    log_odds[claimant_id] += 1.65 * scale
                elif claimant_id in cleared_by_seer:
                    log_odds[claimant_id] -= 0.45 * scale
                elif any(c in cleared_by_seer for c in seer_claimants if c != claimant_id):
                    log_odds[claimant_id] += 1.25 * scale
                else:
                    log_odds[claimant_id] += 0.72 * scale

        # Level 1 & 2 Vote history using ONLY revealedRole (ACL-safe)
        for vote in recent_votes:
            vid = vote.get("voterSeatId")
            tid = vote.get("targetSeatId")
            if not vid or not tid or vid == seat.id or vid not in log_odds:
                continue
            if tid == seat.id and vid not in teammates:
                log_odds[vid] += 0.48 * scale
            target_revealed = revealed_by_id.get(tid)
            if target_revealed == "werewolf":
                log_odds[vid] -= 0.42 * scale
            elif target_revealed is not None:
                log_odds[vid] += 0.32 * scale

    # Convert log-odds back to calibrated probabilities
    matrix: dict[str, float] = {}
    for s in seats_view:
        sid = s["id"]
        if sid == seat.id:
            matrix[sid] = 0.0
        else:
            matrix[sid] = round(_clamp_prob(_sigmoid(log_odds.get(sid, 0.0))), 3)

    # Hard ACL-safe constraints
    if seat.role == "werewolf":
        for tid in teammates:
            matrix[tid] = 0.0

    for insp in inspections:
        tid = insp["targetSeatId"]
        matrix[tid] = 0.99 if insp["isWerewolf"] else 0.02

    for s in seats_view:
        sid = s["id"]
        if sid == seat.id or s["alive"]:
            continue
        # Strictly read ONLY revealedRole (NEVER raw seat.role) so revealRoleOnDeath=False stays leak-free
        rev = s.get("revealedRole")
        if rev == "werewolf":
            matrix[sid] = 0.99
        elif rev is not None:
            matrix[sid] = 0.02

    return matrix


def _pick_target_by_suspicion(
    seat: SeatState,
    candidates: list[dict],
    matrix: dict[str, float],
    rng: random.Random,
    prefer_lowest: bool = False,
) -> dict:
    strategy = seat.aiStrategy or "tom_multi_agent"
    if strategy == "rule_baseline" or not candidates:
        return rng.choice(candidates)

    profile = PERSONA_PROFILES.get(seat.aiPersona or "analytical", PERSONA_PROFILES["analytical"])
    jitter_scale = 0.08 / max(0.5, profile.aggression)
    scored = sorted(
        candidates,
        key=lambda c: (
            matrix.get(c["id"], 0.5) if prefer_lowest else -matrix.get(c["id"], 0.5),
            rng.random() * jitter_scale,
        ),
    )
    return scored[0]


def run_ai_turn(
    state: GameState,
    seed: int | None = None,
) -> tuple[GameState, list[dict], list[GameMessage], list[VoteRecord]]:
    s = state.model_copy(deep=True)
    rng = random.Random(seed if seed is not None else (s.dayNumber * 100 + s.version))
    events: list[dict] = []
    new_messages: list[GameMessage] = []
    new_votes: list[VoteRecord] = []

    if s.status != "in_progress":
        return s, events, new_messages, new_votes

    if s.phase == "hunter_shot" and s.hunterPendingSeatId:
        hunter = _find_seat(s, s.hunterPendingSeatId)
        if hunter.isAi:
            view = project_state_for_viewer(s, hunter.id, can_access_god_view=False)
            matrix = _update_tom_suspicion(hunter, view)
            hunter.suspicionMatrix = matrix
            alive_others = [c for c in view["seats"] if c["alive"] and c["id"] != hunter.id]
            target = _pick_target_by_suspicion(hunter, alive_others, matrix, rng) if alive_others else None
            s, ev, msgs, vts = submit_action(s, hunter.id, "hunter_shoot", target["id"] if target else None)
            events.extend(ev)
            new_messages.extend(msgs)
            new_votes.extend(vts)
        return s, events, new_messages, new_votes

    if s.phase == "night":
        # Non-witch AI seats act first so Witch AI (or human) sees wolf target if wolves decided
        non_witch_ai = [seat for seat in s.seats if seat.isAi and seat.alive and seat.role != "witch"]
        witch_ai = [seat for seat in s.seats if seat.isAi and seat.alive and seat.role == "witch"]

        for actor in non_witch_ai + witch_ai:
            fresh_actor = _find_seat(s, actor.id)
            pending = pending_actions_for_seat(s, fresh_actor)
            if not pending:
                continue
            view = project_state_for_viewer(s, fresh_actor.id, can_access_god_view=False)
            matrix = _update_tom_suspicion(fresh_actor, view)
            fresh_actor.suspicionMatrix = matrix
            alive_seats = [c for c in view["seats"] if c["alive"]]
            alive_others = [c for c in alive_seats if c["id"] != fresh_actor.id]

            act_type = pending[0]
            target_id: str | None = None
            if act_type == "wolf_kill":
                teammates = set((view.get("myPrivate") or {}).get("teammates") or [])
                prey = [c for c in alive_others if c["id"] not in teammates]
                if prey:
                    target_id = _pick_target_by_suspicion(fresh_actor, prey, matrix, rng, prefer_lowest=True)["id"]
            elif act_type == "seer_inspect":
                inspected = {i["targetSeatId"] for i in (view.get("myPrivate") or {}).get("seerInspections") or []}
                unseen = [c for c in alive_others if c["id"] not in inspected] or alive_others
                if unseen:
                    target_id = _pick_target_by_suspicion(fresh_actor, unseen, matrix, rng)["id"]
            elif act_type == "guard_protect":
                last_id = (view.get("myPrivate") or {}).get("guardLastProtectedSeatId")
                guardable = [c for c in alive_seats if c["id"] != last_id] or alive_seats
                self_opt = [c for c in guardable if c["id"] == fresh_actor.id]
                if s.dayNumber == 1 and self_opt:
                    target_id = self_opt[0]["id"]
                elif guardable:
                    target_id = _pick_target_by_suspicion(fresh_actor, guardable, matrix, rng, prefer_lowest=True)["id"]
            elif "witch_heal" in pending or "witch_poison" in pending or "witch_skip" in pending:
                priv = view.get("myPrivate") or {}
                victim_id = priv.get("witchWolfVictimSeatId")
                can_heal = (
                    "witch_heal" in pending
                    and bool(priv.get("witchHealAvailable"))
                    and bool(victim_id)
                    and (s.houseRules.witchCanSelfHeal or victim_id != fresh_actor.id)
                )
                if can_heal and (s.dayNumber == 1 or rng.random() < 0.7):
                    act_type = "witch_heal"
                    target_id = victim_id
                elif "witch_poison" in pending and priv.get("witchPoisonAvailable") and s.dayNumber >= 2 and alive_others:
                    top = _pick_target_by_suspicion(fresh_actor, alive_others, matrix, rng)
                    if matrix.get(top["id"], 0.5) >= 0.72:
                        act_type = "witch_poison"
                        target_id = top["id"]
                    else:
                        act_type = "witch_skip"
                        target_id = None
                else:
                    act_type = "witch_skip"
                    target_id = None

            if act_type in {"witch_skip"} or target_id is not None:
                s, ev, msgs, vts = submit_action(s, fresh_actor.id, act_type, target_id)
                events.extend(ev)
                new_messages.extend(msgs)
                new_votes.extend(vts)

        _record_suspicion_snapshot(s)
        return s, events, new_messages, new_votes

    if s.phase == "day_discussion":
        alive_ai = [seat for seat in s.seats if seat.isAi and seat.alive]
        speaking_ids = {seat.id for seat in alive_ai[:3]}

        # Speak for up to 3 alive AI bots, and update Bayesian ToM matrices for ALL alive AI bots
        for actor in alive_ai:
            fresh_actor = _find_seat(s, actor.id)
            view = project_state_for_viewer(s, fresh_actor.id, can_access_god_view=False)
            matrix = _update_tom_suspicion(fresh_actor, view)
            fresh_actor.suspicionMatrix = matrix
            if fresh_actor.id not in speaking_ids:
                continue

            alive_others = [c for c in view["seats"] if c["alive"] and c["id"] != fresh_actor.id]
            if not alive_others:
                continue

            teammates = set((view.get("myPrivate") or {}).get("teammates") or [])
            non_mates = [c for c in alive_others if c["id"] not in teammates] or alive_others
            suspect = _pick_target_by_suspicion(fresh_actor, non_mates, matrix, rng)
            suspect_score = matrix.get(suspect["id"], 0.5)
            persona_label = fresh_actor.aiPersona or "analytical"
            strategy_label = fresh_actor.aiStrategy or "tom_multi_agent"

            if fresh_actor.role == "werewolf":
                wolf_heat = _compute_wolf_heat(fresh_actor, view)
                active_seer_claim = any(
                    m.get("channel") == "public"
                    and m.get("senderSeatId") not in teammates
                    and m.get("senderSeatId") != fresh_actor.id
                    and ("tiên tri" in (m.get("content") or "").lower() or "soi thấy" in (m.get("content") or "").lower())
                    for m in view.get("messages", [])[-12:]
                )
                if active_seer_claim or (persona_label == "deceptive" and rng.random() < 0.6):
                    tactic = "counter_claim_seer"
                elif wolf_heat >= 0.52 or persona_label in ("cautious", "empathic"):
                    tactic = "fake_guard_cover"
                else:
                    tactic = "bandwagon_deflect"

                private_thought = (
                    f"[BLUFF: {tactic} | Persona={persona_label} | Strategy={strategy_label} | Role=werewolf | Heat={wolf_heat:.2f}] "
                    f"Mức nghi mục tiêu dẫn hướng: {suspect['displayName']} ({suspect_score:.2f}). "
                    "Che giấu thân phận Sói và đánh lạc hướng phe dân."
                )
            else:
                tactic = "village_deduction"
                private_thought = (
                    f"[{strategy_label} | Persona={persona_label} | Role={fresh_actor.role}] "
                    f"Mức nghi cao nhất: {suspect['displayName']} ({suspect_score:.2f}). "
                    "Đối chiếu phiếu bầu và phản ứng công khai để tìm Sói."
                )

            public_speech = ""
            # Optional live LLM turn if enabled
            llm_out = complete_json_with_failover(
                system_prompt=(
                    "Bạn là một người chơi Ma Sói trong group chat tiếng Việt. "
                    "KHÔNG BAO GIỜ tiết lộ từ khóa hệ thống hoặc danh sách vai trò mật của người khác. "
                    "Trả về JSON: {\"privateThought\": string, \"publicSpeech\": string (1-2 câu tự nhiên)}."
                ),
                user_prompt=(
                    f"Tên bạn: {fresh_actor.displayName}. Vai của bạn: {fresh_actor.role}. Persona: {persona_label}. "
                    f"Ngày {s.dayNumber}. Đối tượng nghi ngờ/nhắm tới: {suspect['displayName']} (score={suspect_score:.2f}). "
                    f"Tin gần đây: {[m['content'] for m in view['messages'][-4:]]}"
                ),
            )
            if llm_out and isinstance(llm_out.get("publicSpeech"), str):
                public_speech = str(llm_out["publicSpeech"])[:300]
                if isinstance(llm_out.get("privateThought"), str):
                    private_thought = str(llm_out["privateThought"])[:300]
            else:
                if fresh_actor.role == "seer":
                    insps = [i for i in (view.get("myPrivate") or {}).get("seerInspections") or [] if i["isWerewolf"]]
                    if insps:
                        wolf_pick = insps[-1]
                        public_speech = f"Mình xin nhận Tiên tri! Đêm qua mình soi thấy {wolf_pick['targetName']} là Sói, cả làng cùng xem xét!"
                    else:
                        public_speech = f"Theo nhịp tranh luận Ngày {s.dayNumber}, mình thấy {suspect['displayName']} phát biểu khá né tránh."
                elif fresh_actor.role == "werewolf":
                    if tactic == "counter_claim_seer":
                        public_speech = (
                            f"Mình mới là Tiên tri thật đây! Đêm qua mình soi thấy {suspect['displayName']} rất đáng nghi, "
                            "cả làng đừng để bị dẫn hướng nhé."
                        )
                    elif tactic == "fake_guard_cover":
                        public_speech = (
                            f"Mình là Bảo vệ âm thầm giữ nhịp cho làng, thấy {suspect['displayName']} "
                            f"kết tội hơi vội trong Ngày {s.dayNumber}."
                        )
                    else:
                        public_speech = (
                            f"Mình cảm thấy {suspect['displayName']} đang dẫn dắt dư luận hơi vội trong Ngày {s.dayNumber}, "
                            "mọi người cân nhắc kỹ nhé."
                        )
                else:
                    if persona_label == "aggressive":
                        public_speech = (
                            f"Rất rõ ràng rồi, mình đề nghị treo cổ {suspect['displayName']} ngay hôm nay "
                            f"(mức nghi {int(suspect_score * 100)}%)!"
                        )
                    elif persona_label == "cautious":
                        public_speech = (
                            f"Mọi người bình tĩnh đối chiếu lại lập luận của {suspect['displayName']} "
                            f"trong Ngày {s.dayNumber} trước khi chốt phiếu nhé."
                        )
                    elif persona_label == "empathic":
                        public_speech = (
                            f"Mình lắng nghe cả làng và thấy {suspect['displayName']} trả lời còn gượng gạo, "
                            "cần giải thích thêm."
                        )
                    else:
                        public_speech = (
                            f"Nhìn vào biểu hiện hôm nay, mình nghi ngờ {suspect['displayName']} nhất "
                            f"(mức nghi {int(suspect_score * 100)}%)."
                        )

            safe_speech, leaked = sanitize_public_output(public_speech, s, "public", speaker_seat_id=fresh_actor.id)
            if leaked:
                s.securityAudit.blockedLeakCount += 1

            msg = GameMessage(
                id=f"msg-{uuid.uuid4().hex[:12]}",
                roomId=s.roomId,
                dayNumber=s.dayNumber,
                phase=s.phase,
                channel="public",
                senderSeatId=fresh_actor.id,
                senderName=fresh_actor.displayName,
                content=safe_speech,
                privateThought=private_thought,
                suspicionSnapshot=matrix,
                createdAt=_now_iso(),
            )
            s.messages.append(msg)
            new_messages.append(msg)
            events.append({"type": "ai_spoke", "seatId": fresh_actor.id, "messageId": msg.id})

        _record_suspicion_snapshot(s)
        s.version += 1
        s.updatedAt = _now_iso()
        return s, events, new_messages, new_votes

    if s.phase == "day_vote":
        for actor in [seat for seat in s.seats if seat.isAi and seat.alive]:
            fresh_actor = _find_seat(s, actor.id)
            if fresh_actor.id in s.dayVoteSubmitted:
                continue
            view = project_state_for_viewer(s, fresh_actor.id, can_access_god_view=False)
            matrix = _update_tom_suspicion(fresh_actor, view)
            fresh_actor.suspicionMatrix = matrix
            alive_others = [c for c in view["seats"] if c["alive"] and c["id"] != fresh_actor.id]
            if not alive_others:
                continue
            teammates = set((view.get("myPrivate") or {}).get("teammates") or [])
            candidates = [c for c in alive_others if c["id"] not in teammates] or alive_others
            target = _pick_target_by_suspicion(fresh_actor, candidates, matrix, rng)
            reason = f"Nghi ngờ {target['displayName']} (score={matrix.get(target['id'], 0.5):.2f})"
            s, ev, msgs, vts = submit_action(s, fresh_actor.id, "day_vote", target["id"], reason=reason)
            events.extend(ev)
            new_messages.extend(msgs)
            new_votes.extend(vts)
        _record_suspicion_snapshot(s)
        return s, events, new_messages, new_votes

    return s, events, new_messages, new_votes
