from fastapi import Depends, FastAPI, HTTPException, status
from .security import verify_internal_secret
from .werewolf.ai_players import run_ai_turn
from .werewolf.engine import (
    RuleViolationError,
    advance_discussion_to_vote,
    project_god_view,
    project_state_for_viewer,
    resolve_day_vote,
    resolve_night,
    start_game,
    submit_action,
)
from .werewolf.gm_graph import run_gm_analysis
from .werewolf.guardrails import detect_prompt_injection, sanitize_public_output
from .werewolf.models import (
    ActionRequest,
    AdvancePhaseRequest,
    AiTurnRequest,
    EngineTransitionResponse,
    GmAnalyzeRequest,
    ProjectStateRequest,
    ScanMessageRequest,
    ScanMessageResponse,
    StartGameRequest,
    TournamentReport,
    TournamentRequest,
)
from .werewolf.tournament import run_tournament

app = FastAPI(
    title="Pyneath CHAT-39 Werewolf Game Master Service",
    version="2.0.0",
)


def _raise_rule_error(err: RuleViolationError) -> None:
    http_status = (
        status.HTTP_403_FORBIDDEN
        if err.code == "GOD_VIEW_FORBIDDEN"
        else status.HTTP_400_BAD_REQUEST
    )
    raise HTTPException(
        status_code=http_status,
        detail={"code": err.code, "message": err.message},
    ) from err


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "pyneath-werewolf-agent",
        "contractVersion": "2.0.0",
        "capabilities": [
            "deterministic_werewolf_fsm",
            "langgraph_ai_game_master",
            "thread_disentanglement_citations",
            "tom_multi_agent_players",
            "acl_state_projection",
            "prompt_injection_firewall",
            "automated_tournament_benchmark",
        ],
    }


@app.post(
    "/internal/v1/werewolf/start",
    response_model=EngineTransitionResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def start_werewolf_game(req: StartGameRequest) -> EngineTransitionResponse:
    try:
        updated, events, new_messages = start_game(req.state, seed=req.seed)
        return EngineTransitionResponse(state=updated, events=events, newMessages=new_messages)
    except RuleViolationError as err:
        _raise_rule_error(err)


@app.post(
    "/internal/v1/werewolf/action",
    response_model=EngineTransitionResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def submit_werewolf_action(req: ActionRequest) -> EngineTransitionResponse:
    try:
        updated, events, new_messages, new_votes = submit_action(
            req.state,
            req.seatId,
            req.actionType,
            req.targetSeatId,
            reason=req.reason,
        )
        return EngineTransitionResponse(
            state=updated,
            events=events,
            newMessages=new_messages,
            newVotes=new_votes,
        )
    except RuleViolationError as err:
        _raise_rule_error(err)


@app.post(
    "/internal/v1/werewolf/advance",
    response_model=EngineTransitionResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def advance_werewolf_phase(req: AdvancePhaseRequest) -> EngineTransitionResponse:
    try:
        phase = req.state.phase
        if phase == "night":
            updated, events, new_messages = resolve_night(req.state)
            updated, _, _ = run_gm_analysis(updated, events)
            return EngineTransitionResponse(state=updated, events=events, newMessages=new_messages)
        if phase == "day_discussion":
            updated, events, new_messages = advance_discussion_to_vote(req.state)
            updated, _, _ = run_gm_analysis(updated, events)
            return EngineTransitionResponse(state=updated, events=events, newMessages=new_messages)
        if phase == "day_vote":
            updated, events, new_messages = resolve_day_vote(req.state)
            updated, _, _ = run_gm_analysis(updated, events)
            return EngineTransitionResponse(state=updated, events=events, newMessages=new_messages)
        raise RuleViolationError("CANNOT_ADVANCE_PHASE", f"Cannot advance directly from phase '{phase}'.")
    except RuleViolationError as err:
        _raise_rule_error(err)


@app.post(
    "/internal/v1/werewolf/ai-turn",
    response_model=EngineTransitionResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def run_werewolf_ai_turn(req: AiTurnRequest) -> EngineTransitionResponse:
    try:
        updated, events, new_messages, new_votes = run_ai_turn(req.state, seed=req.seed)
        if updated.phase in ("day_discussion", "day_vote", "night"):
            updated, _, _ = run_gm_analysis(updated, events)
        return EngineTransitionResponse(
            state=updated,
            events=events,
            newMessages=new_messages,
            newVotes=new_votes,
        )
    except RuleViolationError as err:
        _raise_rule_error(err)


@app.post(
    "/internal/v1/werewolf/gm-analyze",
    response_model=EngineTransitionResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def analyze_gm_state(req: GmAnalyzeRequest) -> EngineTransitionResponse:
    updated, _, _ = run_gm_analysis(req.state, req.events)
    return EngineTransitionResponse(state=updated, events=req.events)


@app.post(
    "/internal/v1/werewolf/project",
    dependencies=[Depends(verify_internal_secret)],
)
def project_werewolf_view(req: ProjectStateRequest) -> dict:
    try:
        if req.isGodView:
            return project_god_view(req.state, authorized=req.godViewAuthorized)
        return project_state_for_viewer(
            req.state,
            viewer_seat_id=req.viewerSeatId,
            can_access_god_view=req.godViewAuthorized,
        )
    except RuleViolationError as err:
        _raise_rule_error(err)


@app.post(
    "/internal/v1/werewolf/scan-message",
    response_model=ScanMessageResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def scan_werewolf_message(req: ScanMessageRequest) -> ScanMessageResponse:
    is_inj, reason = detect_prompt_injection(req.content)
    if is_inj:
        return ScanMessageResponse(
            isInjection=True,
            reason=reason,
            safeContent="Quản Trò Chồn Thông đã chặn thông điệp có dấu hiệu can thiệp hệ thống.",
            blockedLeak=False,
        )
    safe_content, blocked_leak = sanitize_public_output(req.content, req.state, req.channel)
    return ScanMessageResponse(
        isInjection=False,
        reason=None,
        safeContent=safe_content,
        blockedLeak=blocked_leak,
    )


@app.post(
    "/internal/v1/werewolf/tournament",
    response_model=TournamentReport,
    dependencies=[Depends(verify_internal_secret)],
)
def run_werewolf_tournament(req: TournamentRequest) -> TournamentReport:
    return run_tournament(
        name=req.name,
        games_per_strategy=req.gamesPerStrategy,
        player_count=req.playerCount,
        seed=req.seed,
        run_prompt_injection_suite=req.runPromptInjectionSuite,
    )
