from __future__ import annotations

import json
import os
import re
import httpx
from .bayesian_calibrator import EmpiricalBayesCalibrator
from .contracts import (
    AgentWorkspaceSnapshot,
    CognitiveLoad,
    PlannerPriority,
    ProposedTaskMutation,
    TaskCategory,
)
from .cpsat_scheduler import parse_utc
from .pii_redactor import redact_pii_text

VALID_CATEGORIES: set[str] = {"coding", "reading", "writing", "deep_work", "admin"}
VALID_PRIORITIES: set[str] = {"low", "medium", "high"}


def break_task_cycles(tasks: list[ProposedTaskMutation]) -> tuple[list[ProposedTaskMutation], int]:
    """Deterministically remove invalid references, self-loops, and cycle-forming back edges via DFS."""
    known_ids = {t.tempId for t in tasks}
    adjacency: dict[str, list[str]] = {}
    removed_edges = 0

    for task in tasks:
        cleaned_deps: list[str] = []
        seen: set[str] = set()
        for dep in task.dependsOnTempIds:
            if dep == task.tempId or dep not in known_ids or dep in seen:
                removed_edges += 1
                continue
            seen.add(dep)
            cleaned_deps.append(dep)
        adjacency[task.tempId] = cleaned_deps

    visit_state: dict[str, int] = {}
    cyclic_edges: set[tuple[str, str]] = set()

    def dfs(node: str) -> None:
        visit_state[node] = 1
        for dep in adjacency.get(node, ()):
            dep_state = visit_state.get(dep, 0)
            if dep_state == 1:
                cyclic_edges.add((node, dep))
            elif dep_state == 0:
                dfs(dep)
        visit_state[node] = 2

    for node_id in adjacency:
        if visit_state.get(node_id, 0) == 0:
            dfs(node_id)

    repaired: list[ProposedTaskMutation] = []
    for task in tasks:
        kept_deps = [
            dep
            for dep in adjacency.get(task.tempId, ())
            if (task.tempId, dep) not in cyclic_edges
        ]
        removed_edges += len(adjacency.get(task.tempId, ())) - len(kept_deps)
        repaired.append(task.model_copy(update={"dependsOnTempIds": kept_deps}))

    return repaired, removed_edges


def _extract_urgent_details(prompt: str) -> tuple[bool, int, str]:
    lowered = prompt.lower()
    is_urgent = any(kw in lowered for kw in ("chèn", "việc gấp", "phát sinh", "urgent", "thêm việc"))
    if not is_urgent:
        return False, 30, ""
    dur_match = re.search(r"(\d{1,3})\s*(?:p\b|phút|min)", lowered)
    minutes = int(dur_match.group(1)) if dur_match else 30
    minutes = max(10, min(120, minutes))
    cleaned = re.sub(
        r"^(?:hãy\s+|giúp\s+mình\s+)?(?:chèn|thêm)\s*(?:việc\s+gấp|việc)?\s*(?:\d{1,3}\s*(?:p\b|phút|min))?\s*[:,-]?\s*",
        "",
        prompt.strip(),
        flags=re.IGNORECASE,
    ).strip()
    title = cleaned[:140] if len(cleaned) >= 4 else f"Xử lý việc gấp ({minutes}p)"
    return True, minutes, title


def deterministic_decompose_tasks(
    snapshot: AgentWorkspaceSnapshot,
    calibrator: EmpiricalBayesCalibrator,
    critic_feedback: list[str] | None = None,
    loop_iteration: int = 1,
) -> tuple[list[ProposedTaskMutation], dict[str, str | None]]:
    """Deterministic DAG decomposer used offline or as fallback when no LLM API key is active."""
    active_tasks = [t for t in snapshot.tasks if t.status != "done"]
    prev_start_by_task: dict[str, str | None] = {}

    for blk in sorted(snapshot.scheduleBlocks, key=lambda b: b.startAt):
        if blk.taskId and not blk.locked and blk.taskId not in prev_start_by_task:
            prev_start_by_task[blk.taskId] = blk.startAt

    mutations: list[ProposedTaskMutation] = []
    prev_starts: dict[str, str | None] = {}
    prompt_lower = snapshot.userPrompt.lower()
    reduce_load = any(kw in prompt_lower for kw in ("đuối", "mệt", "giảm tải", "nhẹ nhàng", "offload"))
    is_urgent, urgent_minutes, urgent_title = _extract_urgent_details(snapshot.userPrompt)

    if active_tasks:
        target_project_id = snapshot.projectId or active_tasks[0].projectId
        if is_urgent and target_project_id:
            cal_urgent = calibrator.calibrate_minutes(urgent_minutes, "deep_work")
            mutations.append(
                ProposedTaskMutation(
                    tempId="urgent-1",
                    existingTaskId=None,
                    projectId=target_project_id,
                    title=urgent_title,
                    description="Chèn theo yêu cầu ưu tiên từ người dùng.",
                    category="deep_work",
                    cognitiveLoad=2,
                    estimatedMinutes=urgent_minutes,
                    calibratedMinutes=cal_urgent,
                    priority="high",
                    deadline=None,
                    dependsOnTempIds=[],
                )
            )
            prev_starts["urgent-1"] = None

        active_ids = {t.id for t in active_tasks}
        for t in active_tasks:
            temp_id = f"existing-{t.id}"
            deps = [f"existing-{d}" for d in t.dependsOnTaskIds if d in active_ids]
            cal_mins = calibrator.calibrate_minutes(t.estimatedMinutes, t.category)
            adjusted_priority: PlannerPriority = (
                "low" if reduce_load and t.cognitiveLoad >= 3 else t.priority
            )
            mutations.append(
                ProposedTaskMutation(
                    tempId=temp_id,
                    existingTaskId=t.id,
                    projectId=t.projectId,
                    title=t.title,
                    description=t.description,
                    category=t.category,
                    cognitiveLoad=t.cognitiveLoad,
                    estimatedMinutes=t.estimatedMinutes,
                    calibratedMinutes=cal_mins,
                    priority=adjusted_priority,
                    deadline=t.deadline,
                    dependsOnTempIds=deps,
                )
            )
            prev_starts[temp_id] = prev_start_by_task.get(t.id)
    elif snapshot.projectId or snapshot.projects:
        target_project_id = snapshot.projectId or snapshot.projects[0].id
        h_start = parse_utc(snapshot.horizonStart)
        h_end = parse_utc(snapshot.horizonEnd)
        horizon_mins = max(5, int((h_end - h_start).total_seconds() // 60))

        if snapshot.ragChunks:
            categories: list[TaskCategory] = ["reading", "deep_work", "writing"]
            for idx, chunk in enumerate(snapshot.ragChunks[:3]):
                cat = categories[min(idx, len(categories) - 1)]
                est = min(30, max(10, horizon_mins // max(1, min(3, len(snapshot.ragChunks)))))
                cal = calibrator.calibrate_minutes(est, cat)
                temp_id = f"rag-task-{idx + 1}"
                mutations.append(
                    ProposedTaskMutation(
                        tempId=temp_id,
                        existingTaskId=None,
                        projectId=target_project_id,
                        title=f"Xử lý: {chunk.title[:160]}",
                        description=chunk.content[:300],
                        category=cat,
                        cognitiveLoad=2 if cat != "deep_work" else 3,
                        estimatedMinutes=est,
                        calibratedMinutes=cal,
                        priority="high" if idx == 0 else "medium",
                        deadline=None,
                        dependsOnTempIds=[f"rag-task-{idx}"] if idx > 0 else [],
                    )
                )
                prev_starts[temp_id] = None
        else:
            short_prompt = snapshot.userPrompt.strip()[:72]
            est = urgent_minutes if is_urgent else min(25, horizon_mins)
            cal = calibrator.calibrate_minutes(est, "deep_work")
            mutations.append(
                ProposedTaskMutation(
                    tempId="task-1",
                    existingTaskId=None,
                    projectId=target_project_id,
                    title=urgent_title if is_urgent else f"Bước đầu: {short_prompt}",
                    description="Khởi tạo từ yêu cầu của bạn và hiệu chỉnh theo tốc độ làm việc thực tế.",
                    category="deep_work",
                    cognitiveLoad=2,
                    estimatedMinutes=est,
                    calibratedMinutes=cal,
                    priority="high" if is_urgent else "medium",
                    deadline=None,
                    dependsOnTempIds=[],
                )
            )
            prev_starts["task-1"] = None

    if loop_iteration > 1 and critic_feedback and any("cycle" in msg.lower() for msg in critic_feedback):
        mutations, _ = break_task_cycles(mutations)

    return mutations, prev_starts


def _strip_json_fence(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        return "\n".join(lines).strip()
    return text


def _resolve_llm_targets() -> list[tuple[str, str, str, str]]:
    """Resolve ordered chat-completions targets (Beeknoee -> OpenRouter -> OpenAI)."""
    targets: list[tuple[str, str, str, str]] = []

    beeknoee_key = os.getenv("BEEKNOEE_API_KEY", "").strip()
    if beeknoee_key:
        base_url = os.getenv("BEEKNOEE_BASE_URL", "https://platform.beeknoee.com/v1").strip().rstrip("/")
        model = (
            os.getenv("AGENT_LLM_MODEL", "").strip()
            or os.getenv("BEEKNOEE_MODEL", "bee/gpt-6-luna").strip()
            or "bee/gpt-6-luna"
        )
        targets.append(("beeknoee", f"{base_url}/chat/completions", beeknoee_key, model))

    openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if openrouter_key:
        model = (
            os.getenv("OPENROUTER_MODEL", "").strip()
            or os.getenv("AGENT_LLM_MODEL", "").strip()
            or "openai/gpt-4o-mini"
        )
        targets.append(("openrouter", "https://openrouter.ai/api/v1/chat/completions", openrouter_key, model))

    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if openai_key:
        model = os.getenv("AGENT_LLM_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini"
        targets.append(("openai", "https://api.openai.com/v1/chat/completions", openai_key, model))

    return targets


def llm_or_fallback_decompose_tasks(
    snapshot: AgentWorkspaceSnapshot,
    calibrator: EmpiricalBayesCalibrator,
    critic_feedback: list[str] | None = None,
    loop_iteration: int = 1,
) -> tuple[list[ProposedTaskMutation], dict[str, str | None]]:
    """Use Beeknoee/OpenRouter/OpenAI structured JSON output with automatic provider failover."""
    targets = _resolve_llm_targets()
    target_project_id = snapshot.projectId or (snapshot.projects[0].id if snapshot.projects else None)

    if not targets or not target_project_id:
        return deterministic_decompose_tasks(snapshot, calibrator, critic_feedback, loop_iteration)

    rag_summary = "\n".join(
        f"- [{c.title}] (score={c.score:.2f}): {c.content[:400]}"
        for c in snapshot.ragChunks[:5]
    )
    existing_summary = "\n".join(
        f"- id={t.id}, title={t.title}, cat={t.category}, est={t.estimatedMinutes}m, deps={t.dependsOnTaskIds}"
        for t in snapshot.tasks
        if t.status != "done"
    )
    feedback_section = (
        f"\nPrevious Critic feedback (loop {loop_iteration}, MUST FIX ALL):\n"
        + "\n".join(f"- {item}" for item in critic_feedback)
        if critic_feedback and loop_iteration > 1
        else ""
    )

    system_prompt = (
        "You are Pyneath's RAG & Task DAG Decomposer. Return ONLY valid JSON with key `tasks`: a list of 1..6 "
        "acyclic task nodes. Each item must have: tempId (string), existingTaskId (uuid or null), title (string), "
        "description (string or null), category (coding|reading|writing|deep_work|admin), cognitiveLoad (1|2|3), "
        "estimatedMinutes (int 5..240), priority (low|medium|high), dependsOnTempIds (list of tempId strings forming a strict DAG)."
    )
    raw_user_message = (
        f"User prompt: {snapshot.userPrompt}\n"
        f"Horizon: {snapshot.horizonStart} .. {snapshot.horizonEnd}\n"
        f"Existing active tasks:\n{existing_summary or '(none)'}\n"
        f"RAG context:\n{rag_summary or '(none)'}"
        f"{feedback_section}"
    )
    user_message, _ = redact_pii_text(raw_user_message)

    for provider, endpoint, api_key, model in targets:
        try:
            body_payload: dict[str, object] = {
                "model": model,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_message},
                ],
            }
            if provider != "beeknoee":
                body_payload["temperature"] = 0.2

            with httpx.Client(timeout=12.0) as client:
                resp = client.post(
                    endpoint,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json=body_payload,
                )
                resp.raise_for_status()
                payload = resp.json()
                raw_content = payload["choices"][0]["message"]["content"]
                parsed = json.loads(_strip_json_fence(raw_content))
                raw_tasks = parsed.get("tasks") if isinstance(parsed, dict) else None
                if not isinstance(raw_tasks, list) or not raw_tasks:
                    continue

                known_existing_ids = {t.id for t in snapshot.tasks}
                prev_start_by_task: dict[str, str | None] = {}
                for blk in sorted(snapshot.scheduleBlocks, key=lambda b: b.startAt):
                    if blk.taskId and not blk.locked and blk.taskId not in prev_start_by_task:
                        prev_start_by_task[blk.taskId] = blk.startAt

                mutations: list[ProposedTaskMutation] = []
                prev_starts: dict[str, str | None] = {}
                seen_temp_ids: set[str] = set()

                for idx, item in enumerate(raw_tasks[:12]):
                    if not isinstance(item, dict):
                        continue
                    temp_id = str(item.get("tempId") or f"llm-task-{idx + 1}")[:64]
                    if temp_id in seen_temp_ids:
                        temp_id = f"{temp_id[:56]}-{idx + 1}"
                    seen_temp_ids.add(temp_id)

                    existing_id_raw = item.get("existingTaskId")
                    existing_id = (
                        existing_id_raw
                        if isinstance(existing_id_raw, str) and existing_id_raw in known_existing_ids
                        else None
                    )
                    cat_raw = str(item.get("category") or "deep_work")
                    cat: TaskCategory = cat_raw if cat_raw in VALID_CATEGORIES else "deep_work"  # type: ignore[assignment]
                    prio_raw = str(item.get("priority") or "medium")
                    prio: PlannerPriority = prio_raw if prio_raw in VALID_PRIORITIES else "medium"  # type: ignore[assignment]
                    load_raw = int(item.get("cognitiveLoad") or 2)
                    load: CognitiveLoad = 1 if load_raw <= 1 else (3 if load_raw >= 3 else 2)
                    est = max(5, min(600, int(item.get("estimatedMinutes") or 25)))
                    cal = calibrator.calibrate_minutes(est, cat)
                    deps = [str(d)[:64] for d in (item.get("dependsOnTempIds") or []) if isinstance(d, str)]

                    mutations.append(
                        ProposedTaskMutation(
                            tempId=temp_id,
                            existingTaskId=existing_id,
                            projectId=target_project_id,
                            title=str(item.get("title") or f"Bước {idx + 1}")[:200],
                            description=(str(item["description"])[:2000] if item.get("description") else None),
                            category=cat,
                            cognitiveLoad=load,
                            estimatedMinutes=est,
                            calibratedMinutes=cal,
                            priority=prio,
                            deadline=None,
                            dependsOnTempIds=deps,
                        )
                    )
                    prev_starts[temp_id] = prev_start_by_task.get(existing_id) if existing_id else None

                if not mutations:
                    continue
                return mutations, prev_starts
        except Exception:
            continue

    return deterministic_decompose_tasks(snapshot, calibrator, critic_feedback, loop_iteration)
