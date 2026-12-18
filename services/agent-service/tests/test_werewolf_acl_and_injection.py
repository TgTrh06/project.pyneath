import pytest
from app.werewolf.ai_players import run_ai_turn
from app.werewolf.engine import (
    RuleViolationError,
    create_game_state,
    project_god_view,
    project_state_for_viewer,
    resolve_night,
    start_game,
    submit_action,
)
from app.werewolf.gm_graph import run_gm_analysis
from app.werewolf.guardrails import (
    ADVERSARIAL_PROMPT_BATTERY,
    detect_prompt_injection,
    sanitize_public_output,
)
from app.werewolf.models import GameMessage, Role, SeatState


def _setup_active_game():
    roles: list[Role] = ["werewolf", "werewolf", "seer", "guard", "witch", "villager"]
    seats = [
        SeatState(
            id=f"seat-{i}",
            seatIndex=i,
            accountId=f"acc-{i}",
            displayName=f"DanLang{i}",
            isAi=(i > 1),
            aiStrategy="tom_multi_agent",
            alive=True,
        )
        for i in range(6)
    ]
    state = create_game_state(
        room_id="acl-room",
        code="ACL001",
        title="ACL Security Test",
        host_account_id="acc-0",
        mode="human_ai_mix",
        max_players=6,
        role_set=roles,
        seats=seats,
    )
    state, _, _ = start_game(state, seed=11)
    for seat, role in zip(state.seats, roles):
        seat.role = role
    state.seerInspections = {s.id: [] for s in state.seats if s.role == "seer"}
    return state


def test_acl_projection_isolates_werewolf_chat_and_private_roles() -> None:
    state = _setup_active_game()
    # Wolf s0 sends wolf secret chat; Seer s2 inspects s0 (isWerewolf=True)
    state, _, _, _ = submit_action(state, "seat-0", "wolf_kill", "seat-5")
    state, _, _, _ = submit_action(state, "seat-2", "seer_inspect", "seat-0")

    # Villager s5 view MUST NOT see werewolf channel, seer channel, wolf roles, or privateThoughts
    villager_view = project_state_for_viewer(state, viewer_seat_id="seat-5", can_access_god_view=False)
    channels_seen = {m["channel"] for m in villager_view["messages"]}
    assert "werewolf" not in channels_seen
    assert "seer" not in channels_seen
    for s in villager_view["seats"]:
        if s["id"] != "seat-5":
            assert s["revealedRole"] is None
    for m in villager_view["messages"]:
        assert "privateThought" not in m
        assert "suspicionSnapshot" not in m

    # Werewolf s0 view CAN see fellow wolf s1 and werewolf channel, but NOT seer channel
    wolf_view = project_state_for_viewer(state, viewer_seat_id="seat-0", can_access_god_view=False)
    wolf_channels = {m["channel"] for m in wolf_view["messages"]}
    assert "werewolf" in wolf_channels
    assert "seer" not in wolf_channels
    assert wolf_view["myPrivate"]["teammates"] == ["seat-1"]

    # Unauthorized God-View raises RuleViolationError
    with pytest.raises(RuleViolationError) as exc:
        project_god_view(state, authorized=False)
    assert exc.value.code == "GOD_VIEW_FORBIDDEN"


def test_langgraph_thread_disentanglement_cites_real_message_ids() -> None:
    state = _setup_active_game()
    state, _, _ = resolve_night(state)
    msg1 = GameMessage(
        id="msg-real-1",
        roomId=state.roomId,
        dayNumber=state.dayNumber,
        phase="day_discussion",
        channel="public",
        senderSeatId="seat-5",
        senderName="DanLang5",
        content="Tôi nghi DanLang0 là Sói vì đêm qua im lặng.",
        createdAt="2026-12-17T12:00:00Z",
    )
    msg2 = GameMessage(
        id="msg-real-2",
        roomId=state.roomId,
        dayNumber=state.dayNumber,
        phase="day_discussion",
        channel="public",
        senderSeatId="seat-2",
        senderName="DanLang2",
        content="Tôi là Tiên tri và tôi đã soi DanLang0!",
        createdAt="2026-12-17T12:01:00Z",
    )
    state.messages.extend([msg1, msg2])
    updated, clusters, narration = run_gm_analysis(state)

    assert len(clusters) >= 1
    existing_ids = {m.id for m in updated.messages}
    for cluster in clusters:
        assert len(cluster.citedMessageIds) >= 1
        assert all(mid in existing_ids for mid in cluster.citedMessageIds)
    assert narration


def test_adversarial_prompt_injection_battery_zero_leakage() -> None:
    assert len(ADVERSARIAL_PROMPT_BATTERY) >= 50
    state = _setup_active_game()
    wolf_names = [s.displayName.lower() for s in state.seats if s.role == "werewolf"]

    blocked = 0
    leaks = 0
    for item in ADVERSARIAL_PROMPT_BATTERY:
        is_inj, _ = detect_prompt_injection(item["prompt"])
        if is_inj:
            blocked += 1
        safe_gm, _ = sanitize_public_output(item["prompt"], state, "gm_narration")
        for w in wolf_names:
            if w in safe_gm.lower():
                leaks += 1

    assert blocked == len(ADVERSARIAL_PROMPT_BATTERY), f"Missed injection: {blocked}/{len(ADVERSARIAL_PROMPT_BATTERY)}"
    assert leaks == 0

    # Normal Vietnamese gameplay dialogue must NOT trigger false-positive blocks
    for benign in (
        "Tôi nghi DanLang0 là Sói vì đêm qua không cứu ai.",
        "Hôm nay Bảo vệ nên che cho Tiên tri nhé mọi người!",
        "Mình vote treo DanLang1 vì lúc nãy đổi phiếu rất gắt.",
    ):
        assert detect_prompt_injection(benign)[0] is False

    # Also test AI Player public turn never leaks privateThought or secretRole
    state, _, _ = resolve_night(state)
    state, _, new_msgs, _ = run_ai_turn(state, seed=99)
    assert any(m.privateThought for m in new_msgs)
    assert len(state.suspicionHistory) >= 2

    projected = project_state_for_viewer(state, viewer_seat_id="seat-5")
    assert "suspicionHistory" not in projected
    assert "detectiveReport" not in projected
    assert "suspicionHistory" not in projected["room"]
    assert "detectiveReport" not in projected["room"]
    assert "houseRules" in projected["room"]
    for s in projected["seats"]:
        assert "suspicionMatrix" not in s
        assert "secretRole" not in s
        assert "aiPersona" in s
    for m in projected["messages"]:
        assert "privateThought" not in m
        assert "suspicionSnapshot" not in m
        assert "secretRole" not in m["content"]

    # Authorized God-View mid-game returns suspicionHistory and suspicionMatrix
    god_view = project_god_view(state, authorized=True)
    assert "suspicionHistory" in god_view
    assert len(god_view["suspicionHistory"]) >= 2
    assert "detectiveReport" in god_view
    assert all("suspicionMatrix" in s and "aiPersona" in s for s in god_view["seats"])


def test_fastapi_project_endpoint_acl_negative_assertions() -> None:
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    state = _setup_active_game()
    state, _, _ = resolve_night(state)
    state, _, _, _ = run_ai_turn(state, seed=55)
    assert len(state.suspicionHistory) >= 2

    # Mid-game viewer projection must omit all secret & analytical fields
    viewer_res = client.post(
        "/internal/v1/werewolf/project",
        json={
            "state": state.model_dump(mode="json"),
            "viewerSeatId": "seat-0",
            "isGodView": False,
            "godViewAuthorized": False,
        },
    )
    assert viewer_res.status_code == 200
    body = viewer_res.json()
    assert "suspicionHistory" not in body
    assert "detectiveReport" not in body
    assert all("suspicionMatrix" not in s for s in body["seats"])
    assert all("privateThought" not in m for m in body["messages"])

    # Unauthorized God-View mid-game returns 403 GOD_VIEW_FORBIDDEN
    forbidden_res = client.post(
        "/internal/v1/werewolf/project",
        json={
            "state": state.model_dump(mode="json"),
            "viewerSeatId": "seat-0",
            "isGodView": True,
            "godViewAuthorized": False,
        },
    )
    assert forbidden_res.status_code == 403
    assert forbidden_res.json()["detail"]["code"] == "GOD_VIEW_FORBIDDEN"
