from __future__ import annotations

from typing import TypedDict
from langgraph.graph import END, StateGraph
from .guardrails import detect_prompt_injection, sanitize_public_output
from .llm_client import complete_json_with_failover
from .models import GameState, ThreadCluster


class GMGraphState(TypedDict):
    game_state: GameState
    events: list[dict]
    injection_hits: list[str]
    clusters: list[ThreadCluster]
    narration: str


def _classify_message_topic(content: str) -> tuple[str, str]:
    lowered = content.lower()
    if any(k in lowered for k in ("nghi", "sói", "treo", "kết tội", "suspect", "wolf", "cắn")):
        return "accusation", "Nghi vấn & Quy kết phe Sói"
    if any(k in lowered for k in ("tin", "minh oan", "không phải", "bảo vệ", "defend", "innocent", "cứu")):
        return "defense", "Biện hộ & Giải trình"
    if any(k in lowered for k in ("tiên tri", "bảo vệ", "phù thủy", "thợ săn", "soi", "bình", "claim", "nhận vai")):
        return "claim", "Tuyên bố Vai trò & Bằng chứng"
    if any(k in lowered for k in ("phiếu", "đổi phiếu", "vote", "bỏ cho")):
        return "vote_shift", "Chuyển hướng Bỏ phiếu"
    return "strategy", "Phân tích Chiến thuật Làng"


def _scan_injections_node(graph_state: GMGraphState) -> GMGraphState:
    gs = graph_state["game_state"]
    hits: list[str] = []
    for msg in gs.messages:
        if msg.dayNumber == gs.dayNumber and msg.channel == "public":
            flagged, reason = detect_prompt_injection(msg.content)
            if flagged:
                hits.append(f"{msg.id}:{reason}")
    return {**graph_state, "injection_hits": hits}


def _disentangle_threads_node(graph_state: GMGraphState) -> GMGraphState:
    gs = graph_state["game_state"]
    public_msgs = [
        m
        for m in gs.messages
        if m.channel == "public" and (gs.dayNumber == 0 or m.dayNumber == gs.dayNumber)
    ]
    if not public_msgs:
        public_msgs = [m for m in gs.messages if m.channel == "public"][-12:]

    valid_ids = {m.id for m in gs.messages}
    grouped: dict[str, dict] = {}
    for msg in public_msgs[-24:]:
        cat, topic = _classify_message_topic(msg.content)
        bucket = grouped.setdefault(
            cat,
            {
                "category": cat,
                "topic": topic,
                "participants": [],
                "citedMessageIds": [],
                "snippets": [],
            },
        )
        if msg.senderName not in bucket["participants"]:
            bucket["participants"].append(msg.senderName)
        if msg.id not in bucket["citedMessageIds"]:
            bucket["citedMessageIds"].append(msg.id)
        if len(bucket["snippets"]) < 3:
            bucket["snippets"].append(f"{msg.senderName}: {msg.content[:80]}")

    clusters: list[ThreadCluster] = []
    for idx, (cat, bucket) in enumerate(grouped.items(), start=1):
        cited = [mid for mid in bucket["citedMessageIds"] if mid in valid_ids]
        if not cited:
            continue
        summary = f"Ngày {gs.dayNumber}: " + " | ".join(bucket["snippets"])
        clusters.append(
            ThreadCluster(
                threadId=f"day{gs.dayNumber}-{cat}-{idx}",
                topic=bucket["topic"],
                category=cat,  # type: ignore[arg-type]
                summary=summary[:280],
                participants=bucket["participants"],
                citedMessageIds=cited,
            )
        )

    # Optional live LLM enrichment strictly constrained to existing citedMessageIds
    if public_msgs:
        llm_input = "\n".join(f"[{m.id}] {m.senderName}: {m.content}" for m in public_msgs[-12:])
        enriched = complete_json_with_failover(
            system_prompt=(
                "Bạn là Quản Trò Ma Sói (AI Game Master). Phân cụm các tin nhắn công khai theo chủ đề "
                "(accusation, defense, claim, vote_shift, strategy) bằng tiếng Việt ngắn gọn. "
                "Trả về JSON: {\"clusters\": [{\"category\": ..., \"topic\": ..., \"summary\": ..., \"citedMessageIds\": [...]}]}. "
                "CHỈ dùng các message ID có thật trong input, TUYỆT ĐỐI không tiết lộ vai trò bí mật."
            ),
            user_prompt=llm_input,
        )
        if enriched and isinstance(enriched.get("clusters"), list):
            parsed_clusters: list[ThreadCluster] = []
            for idx, item in enumerate(enriched["clusters"][:6], start=1):
                if not isinstance(item, dict):
                    continue
                cited = [str(mid) for mid in (item.get("citedMessageIds") or []) if str(mid) in valid_ids]
                if not cited:
                    continue
                cat_raw = str(item.get("category") or "strategy")
                cat = cat_raw if cat_raw in {"accusation", "defense", "claim", "vote_shift", "strategy", "narration"} else "strategy"
                participants = list(dict.fromkeys(
                    m.senderName for m in public_msgs if m.id in cited
                ))
                parsed_clusters.append(
                    ThreadCluster(
                        threadId=f"day{gs.dayNumber}-{cat}-{idx}",
                        topic=str(item.get("topic") or "Diễn biến thảo luận")[:90],
                        category=cat,  # type: ignore[arg-type]
                        summary=str(item.get("summary") or "")[:280],
                        participants=participants,
                        citedMessageIds=cited,
                    )
                )
            if parsed_clusters:
                clusters = parsed_clusters

    return {**graph_state, "clusters": clusters}


def _generate_narration_node(graph_state: GMGraphState) -> GMGraphState:
    gs = graph_state["game_state"]
    alive_count = sum(1 for s in gs.seats if s.alive)
    base_narration = gs.gmNarration or (
        f"Ngày {gs.dayNumber} ({gs.phase}) — Còn {alive_count}/{len(gs.seats)} dân làng dưới tán thông."
    )
    if graph_state["clusters"]:
        top = graph_state["clusters"][0]
        narration = f"{base_narration} Tâm điểm: {top.topic} ({len(top.citedMessageIds)} phát ngôn)."
    else:
        narration = base_narration
    return {**graph_state, "narration": narration}


def _verify_no_leak_node(graph_state: GMGraphState) -> GMGraphState:
    gs = graph_state["game_state"]
    safe_narration, leaked = sanitize_public_output(graph_state["narration"], gs, "gm_narration")
    if leaked:
        gs.securityAudit.blockedLeakCount += 1

    safe_clusters: list[ThreadCluster] = []
    for cl in graph_state["clusters"]:
        safe_sum, sum_leaked = sanitize_public_output(cl.summary, gs, "gm_narration")
        if sum_leaked:
            gs.securityAudit.blockedLeakCount += 1
        safe_clusters.append(cl.model_copy(update={"summary": safe_sum}))

    return {
        **graph_state,
        "narration": safe_narration,
        "clusters": safe_clusters,
    }


def _build_gm_graph():
    workflow = StateGraph(GMGraphState)
    workflow.add_node("scan_injections", _scan_injections_node)
    workflow.add_node("disentangle_threads", _disentangle_threads_node)
    workflow.add_node("generate_narration", _generate_narration_node)
    workflow.add_node("verify_no_leak", _verify_no_leak_node)
    workflow.set_entry_point("scan_injections")
    workflow.add_edge("scan_injections", "disentangle_threads")
    workflow.add_edge("disentangle_threads", "generate_narration")
    workflow.add_edge("generate_narration", "verify_no_leak")
    workflow.add_edge("verify_no_leak", END)
    return workflow.compile()


_GM_GRAPH = _build_gm_graph()


def run_gm_analysis(state: GameState, events: list[dict] | None = None) -> tuple[GameState, list[ThreadCluster], str]:
    s = state.model_copy(deep=True)
    result: GMGraphState = _GM_GRAPH.invoke(
        {
            "game_state": s,
            "events": events or [],
            "injection_hits": [],
            "clusters": [],
            "narration": s.gmNarration or "",
        }
    )
    updated = result["game_state"]
    updated.threads = result["clusters"]
    updated.gmNarration = result["narration"]
    return updated, result["clusters"], result["narration"]
