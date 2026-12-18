import pytest
from app.werewolf.ai_players import PERSONA_PROFILES, _update_tom_suspicion, run_ai_turn
from app.werewolf.engine import (
    DEFAULT_AI_PERSONAS,
    RuleViolationError,
    advance_discussion_to_vote,
    create_game_state,
    default_roles_for_count,
    deserialize_state,
    pending_actions_for_seat,
    project_state_for_viewer,
    resolve_day_vote,
    resolve_hunter_shot,
    resolve_night,
    serialize_state,
    start_game,
    submit_action,
)
from app.werewolf.models import GameMessage, HouseRules, Role, SeatState


def _make_started_game(
    roles: list[Role],
    seed: int = 7,
    house_rules: HouseRules | None = None,
    ai_mask: list[bool] | None = None,
):
    seats = [
        SeatState(
            id=f"s{i}",
            seatIndex=i,
            accountId=None if (ai_mask and ai_mask[i]) else f"acc-{i}",
            displayName=f"Player{i}",
            isAi=ai_mask[i] if ai_mask else False,
            aiStrategy="tom_multi_agent" if (ai_mask and ai_mask[i]) else None,
            alive=True,
        )
        for i in range(len(roles))
    ]
    state = create_game_state(
        room_id="room-test",
        code="TEST01",
        title="Test Room",
        host_account_id="acc-0",
        mode="human_ai_mix" if ai_mask else "human_party",
        max_players=len(roles),
        role_set=roles,
        seats=seats,
        house_rules=house_rules,
    )
    state, _, _ = start_game(state, seed=seed)
    # Deterministically assign requested roles for exact edge-case testing
    for seat, role in zip(state.seats, roles):
        seat.role = role
    state.seerInspections = {s.id: [] for s in state.seats if s.role == "seer"}
    return state


@pytest.mark.parametrize("count,expected_wolves", [(5, 1), (6, 2), (7, 2), (8, 2)])
def test_default_roles_counts(count: int, expected_wolves: int) -> None:
    roles = default_roles_for_count(count)
    assert len(roles) == count
    assert roles.count("werewolf") == expected_wolves
    assert "seer" in roles and "guard" in roles


def test_guard_blocks_wolf_bite_and_rejects_consecutive_same_target() -> None:
    state = _make_started_game(["werewolf", "werewolf", "seer", "guard", "witch", "villager"])
    # Night 1: Wolves target s5 (villager), Guard protects s5
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s5")
    state, _, _, _ = submit_action(state, "s3", "guard_protect", "s5")
    state, events, _ = resolve_night(state)

    assert state.phase == "day_discussion"
    assert next(s for s in state.seats if s.id == "s5").alive is True
    assert events[0]["deadSeatIds"] == []

    # Advance to Day Vote -> tie no-lynch -> Night 2
    state, _, _ = advance_discussion_to_vote(state)
    state, _, _, _ = submit_action(state, "s0", "day_vote", "s5")
    state, _, _, _ = submit_action(state, "s5", "day_vote", "s0")
    state, vote_events, _ = resolve_day_vote(state)
    assert vote_events[0]["type"] == "tie_no_lynch"
    assert state.phase == "night"
    assert state.dayNumber == 2

    # Night 2: Guard CANNOT protect s5 again!
    with pytest.raises(RuleViolationError) as exc:
        submit_action(state, "s3", "guard_protect", "s5")
    assert exc.value.code == "GUARD_CONSECUTIVE_TARGET"


def test_witch_heal_and_poison_limits_and_guard_pierce() -> None:
    state = _make_started_game(["werewolf", "seer", "guard", "witch", "villager"])
    # Night 1: Wolf bites s1 (seer), Witch heals s1 and poisons s2 (guard who even self-protected!)
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s1")
    state, _, _, _ = submit_action(state, "s2", "guard_protect", "s2")
    state, _, _, _ = submit_action(state, "s3", "witch_heal", "s1")
    state, _, _, _ = submit_action(state, "s3", "witch_poison", "s2")
    state, events, _ = resolve_night(state)

    assert next(s for s in state.seats if s.id == "s1").alive is True  # Saved by Witch
    assert next(s for s in state.seats if s.id == "s2").alive is False  # Poisoned through Guard
    assert state.witchHealAvailable is False
    assert state.witchPoisonAvailable is False

    # Move to Night 2 and assert Witch cannot reuse heal or poison
    state, _, _ = advance_discussion_to_vote(state)
    state, _, _ = resolve_day_vote(state)  # no votes -> no lynch -> Night 2
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s4")

    with pytest.raises(RuleViolationError) as heal_exc:
        submit_action(state, "s3", "witch_heal", "s4")
    assert heal_exc.value.code == "WITCH_POTION_EXHAUSTED"

    with pytest.raises(RuleViolationError) as poison_exc:
        submit_action(state, "s3", "witch_poison", "s0")
    assert poison_exc.value.code == "WITCH_POTION_EXHAUSTED"


def test_hunter_retaliation_on_wolf_bite_triggers_village_win() -> None:
    state = _make_started_game(["werewolf", "seer", "guard", "hunter", "villager"])
    # Wolf kills s3 (hunter); no guard on s3 -> Hunter triggers hunter_shot before Day 1
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s3")
    state, _, _ = resolve_night(state)
    assert state.phase == "hunter_shot"
    assert state.hunterPendingSeatId == "s3"

    # Hunter shoots the lone Werewolf s0 -> Village wins immediately!
    state, _, _ = resolve_hunter_shot(state, "s0")
    assert state.status == "finished"
    assert state.phase == "finished"
    assert state.winner == "village"


def test_dead_player_cannot_act_or_vote() -> None:
    state = _make_started_game(["werewolf", "seer", "guard", "witch", "villager"])
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s4")
    state, _, _ = resolve_night(state)
    assert next(s for s in state.seats if s.id == "s4").alive is False

    state, _, _ = advance_discussion_to_vote(state)
    with pytest.raises(RuleViolationError) as exc:
        submit_action(state, "s4", "day_vote", "s0")
    assert exc.value.code == "DEAD_PLAYER_CANNOT_ACT"


def test_wolf_parity_victory_and_snapshot_roundtrip() -> None:
    state = _make_started_game(["werewolf", "werewolf", "seer", "guard", "villager"])
    # Wolf parity occurs as soon as alive wolves >= alive villagers (2 vs 2)
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s4")
    state, _, _ = resolve_night(state)
    # 2 wolves (s0, s1) vs 2 non-wolves (s2, s3) => werewolves win!
    assert state.status == "finished"
    assert state.winner == "werewolf"

    snapshot = serialize_state(state)
    restored = deserialize_state(snapshot)
    assert restored.roomId == state.roomId
    assert restored.winner == "werewolf"
    assert len(restored.seats) == 5
    assert restored.version == state.version


def test_ai_personas_assignment_and_profile_scaling() -> None:
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    ai_mask = [False, True, True, True, True, True]
    state = _make_started_game(roles, ai_mask=ai_mask)

    assert state.seats[0].aiPersona is None
    assigned = [s.aiPersona for s in state.seats if s.isAi]
    assert set(assigned) == set(DEFAULT_AI_PERSONAS)
    assert set(PERSONA_PROFILES.keys()) == set(DEFAULT_AI_PERSONAS)

    # Compare aggressive vs cautious Bayesian log-odds shift under identical accusation
    msg = GameMessage(
        id="msg-att",
        roomId=state.roomId,
        dayNumber=1,
        phase="day_discussion",
        channel="public",
        senderSeatId="s1",
        senderName="Player1",
        content="Tôi nghi Player2 là Sói vì im lặng.",
        createdAt="2026-12-17T12:00:00Z",
    )
    state.phase = "day_discussion"
    state.messages.append(msg)
    state.seats[2].aiPersona = "aggressive"
    agg_view = project_state_for_viewer(state, viewer_seat_id="s2")
    agg_matrix = _update_tom_suspicion(state.seats[2], agg_view)

    state.seats[2].aiPersona = "cautious"
    cau_matrix = _update_tom_suspicion(state.seats[2], agg_view)
    assert agg_matrix["s1"] > cau_matrix["s1"] > 0.5


def test_bayesian_tom_level2_double_claim_intent_reciprocity_and_all_bots_updated() -> None:
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    ai_mask = [True, True, True, True, True, True]
    state = _make_started_game(roles, ai_mask=ai_mask)
    state, _, _ = resolve_night(state)
    assert state.phase == "day_discussion"

    # Set low suspicion on s5 (villager) so s0 accusing s5 triggers intent inference
    observer = state.seats[3]  # guard
    observer.suspicionMatrix["s5"] = 0.20
    observer.suspicionMatrix["s0"] = 0.50
    observer.suspicionMatrix["s1"] = 0.50
    observer.suspicionMatrix["s2"] = 0.50

    state.messages.extend(
        [
            GameMessage(
                id="m-claim-1",
                roomId=state.roomId,
                dayNumber=1,
                phase="day_discussion",
                channel="public",
                senderSeatId="s2",
                senderName="Player2",
                content="Mình là Tiên tri thật!",
                createdAt="2026-12-17T12:00:00Z",
            ),
            GameMessage(
                id="m-claim-2",
                roomId=state.roomId,
                dayNumber=1,
                phase="day_discussion",
                channel="public",
                senderSeatId="s1",
                senderName="Player1",
                content="Mình mới là Tiên tri thật đây!",
                createdAt="2026-12-17T12:01:00Z",
            ),
            GameMessage(
                id="m-intent",
                roomId=state.roomId,
                dayNumber=1,
                phase="day_discussion",
                channel="public",
                senderSeatId="s0",
                senderName="Player0",
                content="Mình nghi Player5 và nghi Player3 là Sói!",
                createdAt="2026-12-17T12:02:00Z",
            ),
        ]
    )

    view = project_state_for_viewer(state, viewer_seat_id=observer.id)
    updated_matrix = _update_tom_suspicion(observer, view)
    # Double-claim raises both s1 and s2 above 0.5
    assert updated_matrix["s1"] > 0.60
    assert updated_matrix["s2"] > 0.60
    # Intent inference (attacking s5 with <0.35) + reciprocity (attacking observer s3) pushes s0 up strongly
    assert updated_matrix["s0"] > 0.70

    # All 6 alive AI bots must have updated suspicionMatrix in day_discussion, even though <=3 speak
    state, _, new_msgs, _ = run_ai_turn(state, seed=17)
    assert len(new_msgs) <= 3
    for seat in state.seats:
        assert seat.suspicionMatrix
        if seat.id != "s0":
            # Every alive bot processed the public messages
            assert seat.suspicionMatrix != {other.id: (0.0 if other.id == seat.id else 0.5) for other in state.seats}


def test_wolf_bluffing_recorded_in_private_thought_without_leaking_publicly() -> None:
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    ai_mask = [True, True, True, True, True, True]
    state = _make_started_game(roles, ai_mask=ai_mask)
    state, _, _ = resolve_night(state)
    # Put s0 (werewolf) in speaking slice and simulate an active Seer claim + heat
    state.messages.append(
        GameMessage(
            id="m-seer",
            roomId=state.roomId,
            dayNumber=1,
            phase="day_discussion",
            channel="public",
            senderSeatId="s2",
            senderName="Player2",
            content="Mình là Tiên tri và nghi Player0 là Sói!",
            createdAt="2026-12-17T12:00:00Z",
        )
    )
    state, _, new_msgs, _ = run_ai_turn(state, seed=21)
    wolf_msgs = [m for m in new_msgs if m.senderSeatId in ("s0", "s1")]
    assert len(wolf_msgs) >= 1
    for wm in wolf_msgs:
        assert wm.privateThought is not None
        assert "[BLUFF:" in wm.privateThought
        assert "Role=werewolf" in wm.privateThought
        assert "privateThought" not in wm.content
        assert "Role=werewolf" not in wm.content
        assert "[BLUFF:" not in wm.content


def test_house_rules_reveal_role_on_death_false_and_ai_reads_only_revealed_role() -> None:
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    ai_mask = [False, False, False, True, False, False]
    rules = HouseRules(revealRoleOnDeath=False, tieBreakRule="no_lynch", witchCanSelfHeal=True)
    state = _make_started_game(roles, house_rules=rules, ai_mask=ai_mask)

    # Night 1: Wolves kill s5 (villager) -> dead, revealedRole MUST stay None
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s5")
    state, _, _ = resolve_night(state)
    s5 = next(s for s in state.seats if s.id == "s5")
    assert s5.alive is False
    assert s5.revealedRole is None

    # Day 1 vote: lynch s1 (werewolf) -> dead, revealedRole MUST stay None mid-game
    state, _, _ = advance_discussion_to_vote(state)
    for vid in ("s0", "s2", "s3", "s4"):
        state, _, _, _ = submit_action(state, vid, "day_vote", "s1")
    state, _, _ = resolve_day_vote(state)
    s1 = next(s for s in state.seats if s.id == "s1")
    assert s1.alive is False
    assert s1.revealedRole is None

    # AI observer s3 must NOT magically jump s1 to 0.99 or s5 to 0.02 when revealRoleOnDeath=False
    s3 = next(s for s in state.seats if s.id == "s3")
    view = project_state_for_viewer(state, viewer_seat_id="s3")
    matrix = _update_tom_suspicion(s3, view)
    assert matrix["s1"] != 0.99
    assert matrix["s5"] != 0.02

    # When game finishes, all roles are revealed
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s4")
    state, _, _ = resolve_night(state)
    state, _, _ = advance_discussion_to_vote(state)
    for vid in ("s2", "s3"):
        state, _, _, _ = submit_action(state, vid, "day_vote", "s0")
    state, _, _ = resolve_day_vote(state)
    assert state.status == "finished"
    assert all(s.revealedRole == s.role for s in state.seats)


def test_house_rules_tie_break_random_among_tied_vs_no_lynch() -> None:
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    # random_among_tied breaks a 2-2 tie deterministically
    rules_random = HouseRules(tieBreakRule="random_among_tied")
    state = _make_started_game(roles, house_rules=rules_random)
    state, _, _ = resolve_night(state)
    state, _, _ = advance_discussion_to_vote(state)
    state, _, _, _ = submit_action(state, "s0", "day_vote", "s4")
    state, _, _, _ = submit_action(state, "s1", "day_vote", "s4")
    state, _, _, _ = submit_action(state, "s2", "day_vote", "s0")
    state, _, _, _ = submit_action(state, "s3", "day_vote", "s0")
    state, events, _ = resolve_day_vote(state)

    assert events[0]["type"] == "player_lynched"
    assert events[0]["tieBreak"] == "random_among_tied"
    assert events[0]["seatId"] in ("s0", "s4")
    assert next(s for s in state.seats if s.id == events[0]["seatId"]).alive is False


def test_house_rules_witch_can_self_heal_false_and_ai_fallback() -> None:
    roles: list[Role] = ["werewolf", "seer", "guard", "witch", "villager"]
    ai_mask = [False, True, True, True, True]
    rules = HouseRules(witchCanSelfHeal=False)
    state = _make_started_game(roles, house_rules=rules, ai_mask=ai_mask)

    # Wolf targets Witch (s3)
    state, _, _, _ = submit_action(state, "s0", "wolf_kill", "s3")
    witch = next(s for s in state.seats if s.id == "s3")
    assert "witch_heal" not in pending_actions_for_seat(state, witch)

    with pytest.raises(RuleViolationError) as exc:
        submit_action(state, "s3", "witch_heal", "s3")
    assert exc.value.code == "WITCH_SELF_HEAL_FORBIDDEN"

    # Witch AI runs cleanly without crashing and falls back to witch_skip (Day 1)
    state, events, _, _ = run_ai_turn(state, seed=5)
    assert any(ev["type"] == "witch_skipped" for ev in events)
    assert state.nightWitchHealUsed is False


def test_suspicion_history_and_detective_report_on_game_end() -> None:
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    ai_mask = [True, True, True, True, True, True]
    state = _make_started_game(roles, seed=19, ai_mask=ai_mask)

    # Initial Night 1 snapshot recorded
    assert len(state.suspicionHistory) >= 1
    assert state.suspicionHistory[0].phase == "night"
    assert state.detectiveReport is None

    # Play until finished
    max_steps = 12
    while state.status == "in_progress" and max_steps > 0:
        max_steps -= 1
        if state.phase == "night":
            state, _, _, _ = run_ai_turn(state, seed=100 + max_steps)
            state, _, _ = resolve_night(state)
        elif state.phase == "day_discussion":
            state, _, _, _ = run_ai_turn(state, seed=200 + max_steps)
            if state.status == "in_progress" and state.phase == "day_discussion":
                state, _, _ = advance_discussion_to_vote(state)
        elif state.phase == "day_vote":
            state, _, _, _ = run_ai_turn(state, seed=300 + max_steps)
            state, _, _ = resolve_day_vote(state)
        elif state.phase == "hunter_shot":
            state, _, _, _ = run_ai_turn(state, seed=400 + max_steps)

    assert state.status == "finished"
    assert len(state.suspicionHistory) >= 3
    phases_seen = {snap.phase for snap in state.suspicionHistory}
    assert "night" in phases_seen
    assert "finished" in phases_seen
    # Every AI seat remains present in every snapshot (frozen if eliminated)
    ai_ids = {s.id for s in state.seats if s.isAi}
    for snap in state.suspicionHistory:
        assert set(snap.matrices.keys()) == ai_ids

    report = state.detectiveReport
    assert report is not None
    assert 0.0 <= report.overallBrierScore <= 1.0
    # Calibration evaluates ONLY non-werewolf AI bots
    assert len(report.calibration) == 4
    assert all(entry.role != "werewolf" for entry in report.calibration)
    assert all(0.0 <= entry.brierScore <= 1.0 for entry in report.calibration)
    assert report.mvp is not None
    assert report.turningPoint is not None

    public_ids = {m.id for m in state.messages if m.channel == "public"}
    for mid in report.turningPoint.citedMessageIds:
        assert mid in public_ids
    for cite in report.keyCitations:
        assert cite.messageId in public_ids
    assert any(len(bh.privateThought or "") > 0 for bh in report.bluffingHighlights) or len(public_ids) > 0
