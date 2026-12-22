from __future__ import annotations

import re
import time
import unicodedata
from typing import Any, Iterator, TypedDict

from langgraph.graph import END, StateGraph

from .llm_client import default_llm_client
from .models import (
    BundleRecommendedStatus,
    Discrepancy,
    FraudFlag,
    LineItem,
    MatchOverallStatus,
    PipelineTraceStep,
    PurchaseOrderLineInput,
    ReconcileBundleRequest,
    ReconcileBundleResponse,
    SemanticMatch,
    SeverityLevel,
)
from .reconciliation_engine import (
    classify_bundle_outcome,
    evaluate_fraud_shield,
    evaluate_three_way_match,
    select_primary_invoice_fields,
)

# Bilingual Vietnamese <-> English procurement token canonicalization
BILINGUAL_SYNONYM_GROUPS: list[set[str]] = [
    {"giay", "paper", "a4", "photocopy"},
    {"double", "doublea", "80gsm", "70gsm"},
    {"hop", "muc", "toner", "cartridge", "ink", "laser"},
    {"may", "in", "printer", "laserjet"},
    {"cap", "mang", "cable", "lan", "ethernet", "cat6", "cat5e", "utp"},
    {"man", "hinh", "monitor", "display", "lcd", "led", "24", "27", "inch"},
    {"ban", "phim", "keyboard", "mechanical"},
    {"chuot", "mouse", "wireless", "khong", "day"},
    {"o", "cung", "ssd", "hdd", "nvme", "storage", "drive"},
    {"bo", "dinh", "tuyen", "router", "switch", "wifi", "mang"},
    {"dich", "vu", "service", "bao", "tri", "maintenance", "support"},
    {"van", "chuyen", "shipping", "delivery", "giao", "hang", "freight"},
    {"lap", "dat", "installation", "setup", "cau", "hinh", "config"},
    {"ban", "lam", "viec", "desk", "table"},
    {"ghe", "van", "phong", "chair", "ergonomic"},
    {"thung", "carton", "box", "kien"},
    {"ram", "memory", "ddr4", "ddr5", "bo", "nho"},
    {"may", "tinh", "xach", "tay", "laptop", "notebook"},
    {"thiet", "bi", "device", "hardware", "equipment"},
    {"phan", "mem", "software", "license", "ban", "quyen"},
]

_TOKEN_TO_CANONICAL: dict[str, str] = {}
for idx, group in enumerate(BILINGUAL_SYNONYM_GROUPS):
    canon = f"syn_{idx}"
    for tok in group:
        _TOKEN_TO_CANONICAL[tok] = canon


def _strip_accents(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def _tokenize_bilingual(text: str) -> tuple[set[str], set[str]]:
    norm = _strip_accents(text.lower())
    raw_tokens = set(re.findall(r"[a-z0-9]+", norm))
    stop = {"va", "and", "the", "of", "for", "cho", "loai", "hang", "hoa", "san", "pham", "mau"}
    raw_tokens = {t for t in raw_tokens if t not in stop and len(t) >= 2}
    canonical_tokens = {_TOKEN_TO_CANONICAL.get(t, t) for t in raw_tokens}
    return raw_tokens, canonical_tokens


def compute_bilingual_similarity(
    inv_line: LineItem,
    po_line: PurchaseOrderLineInput,
) -> tuple[float, str]:
    # Exact SKU match
    if inv_line.sku and po_line.sku and inv_line.sku.strip().lower() == po_line.sku.strip().lower():
        return 0.99, f"Khớp chính xác mã SKU '{inv_line.sku}'."

    inv_raw, inv_canon = _tokenize_bilingual(inv_line.description)
    po_raw, po_canon = _tokenize_bilingual(po_line.description)

    if not inv_canon or not po_canon:
        return 0.0, "Thiếu mô tả hàng hóa để đối chiếu ngữ nghĩa."

    raw_overlap = inv_raw & po_raw
    canon_overlap = inv_canon & po_canon

    union_len = len(inv_canon | po_canon)
    jaccard = len(canon_overlap) / union_len if union_len else 0.0
    containment = len(canon_overlap) / min(len(inv_canon), len(po_canon))

    # Price proximity signal (within 15% gets slight boost, exact price gets higher confidence)
    price_bonus = 0.0
    if po_line.unitPriceVnd > 0 and inv_line.unitPriceVnd > 0:
        diff_ratio = abs(inv_line.unitPriceVnd - po_line.unitPriceVnd) / po_line.unitPriceVnd
        if diff_ratio <= 0.02:
            price_bonus = 0.14
        elif diff_ratio <= 0.15:
            price_bonus = 0.06

    score = min(0.99, round(0.45 * jaccard + 0.45 * containment + price_bonus, 4))

    shared_words = sorted(raw_overlap)
    syn_matches = len(canon_overlap) - len(raw_overlap)
    if shared_words or syn_matches > 0:
        parts = []
        if shared_words:
            parts.append(f"từ khóa chung [{', '.join(shared_words[:4])}]")
        if syn_matches > 0:
            parts.append(f"{syn_matches} cụm đồng nghĩa Việt-Anh")
        if price_bonus > 0:
            parts.append("đơn giá tương đồng")
        reason = f"Đối chiếu ngữ nghĩa ({score * 100:.0f}%): {', '.join(parts)}."
    else:
        reason = f"Độ tương đồng thấp ({score * 100:.0f}%) giữa '{inv_line.description}' và '{po_line.description}'."
    return score, reason


class ReconciliationGraphState(TypedDict, total=False):
    request: ReconcileBundleRequest
    primary_fields: dict[str, Any]
    primary_lines: list[LineItem]
    semantic_matches: list[SemanticMatch]
    discrepancies: list[Discrepancy]
    fraud_findings: list[FraudFlag]
    three_way_summary: dict[str, Any]
    recommended_status: BundleRecommendedStatus
    overall_status: MatchOverallStatus
    risk_level: SeverityLevel
    ai_triage_summary: str
    ai_draft_clarification: str
    pipeline_trace: list[PipelineTraceStep]


def _node_extract_normalize(state: ReconciliationGraphState) -> ReconciliationGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    primary_fields, primary_lines = select_primary_invoice_fields(req.documents)
    dur_ms = max(1, int((time.perf_counter() - t0) * 1000))
    trace = list(state.get("pipeline_trace") or [])
    doc_names = ", ".join(d.filename for d in req.documents) or "không có tệp"
    trace.append(
        PipelineTraceStep(
            stage="extract_normalize",
            status="completed",
            durationMs=dur_ms,
            provider="hybrid_normalizer",
            summaryVi=f"Chuẩn hóa {len(req.documents)} chứng từ ({doc_names}), trích xuất {len(primary_lines)} dòng hàng hóa.",
        )
    )
    return {
        "primary_fields": primary_fields,
        "primary_lines": primary_lines,
        "pipeline_trace": trace,
    }


def _node_semantic_line_matcher(state: ReconciliationGraphState) -> ReconciliationGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    primary_lines = state.get("primary_lines") or []
    po = req.purchaseOrder
    grn = req.grn
    matches: list[SemanticMatch] = []
    provider_used = "bilingual_semantic_matcher"

    if po is None or not po.lineItems:
        dur_ms = max(1, int((time.perf_counter() - t0) * 1000))
        trace = list(state.get("pipeline_trace") or [])
        trace.append(
            PipelineTraceStep(
                stage="semantic_line_matcher",
                status="skipped",
                durationMs=dur_ms,
                provider=provider_used,
                summaryVi="Bỏ qua đối chiếu dòng hàng do bộ chứng từ chưa gắn PO tham chiếu.",
            )
        )
        return {"semantic_matches": matches, "pipeline_trace": trace}

    grn_by_po_id = {g.poLineItemId: g for g in (grn.lineItems if grn else []) if g.poLineItemId}
    grn_by_no = {g.lineNo: g for g in (grn.lineItems if grn else [])}

    used_po_lines: set[int] = set()
    for inv_line in primary_lines:
        scored: list[tuple[float, PurchaseOrderLineInput, str]] = []
        for po_line in po.lineItems:
            score, reason = compute_bilingual_similarity(inv_line, po_line)
            if po_line.lineNo == inv_line.lineNo and score >= 0.45:
                score = min(0.99, round(score + 0.05, 4))
            scored.append((score, po_line, reason))

        scored.sort(key=lambda item: (item[0], item[1].lineNo not in used_po_lines), reverse=True)
        best_score, best_po, best_reason = scored[0]

        # Optional LLM rerank for borderline matches when live LLM is enabled
        if (
            0.30 <= best_score < 0.78
            and req.allowLiveLlm
            and default_llm_client.is_live_configured()
        ):
            po_candidates = [
                {"lineNo": p.lineNo, "description": p.description, "unitPriceVnd": p.unitPriceVnd}
                for p in po.lineItems
            ]
            parsed, llm_prov = default_llm_client.chat_json(
                system_prompt=(
                    "Bạn là chuyên gia đối chiếu hóa đơn Việt-Anh. Chọn dòng PO phù hợp nhất cho dòng hóa đơn. "
                    'Trả về JSON: {"poLineNo": int|null, "score": float, "explanationVi": str}.'
                ),
                user_prompt=f"Hóa đơn: {inv_line.model_dump()}\nỨng viên PO: {po_candidates}",
                allow_live=req.allowLiveLlm,
            )
            if parsed and isinstance(parsed.get("poLineNo"), int):
                candidate = next((p for p in po.lineItems if p.lineNo == parsed["poLineNo"]), None)
                if candidate is not None:
                    best_po = candidate
                    best_score = max(best_score, min(0.98, float(parsed.get("score", 0.82))))
                    best_reason = str(parsed.get("explanationVi") or best_reason)
                    provider_used = f"bilingual_semantic_matcher+{llm_prov}"

        if best_score >= 0.62:
            status = "matched"
            used_po_lines.add(best_po.lineNo)
        elif best_score >= 0.35:
            status = "partial"
            used_po_lines.add(best_po.lineNo)
        else:
            status = "unmatched"

        grn_line = None
        if status != "unmatched":
            if best_po.id and best_po.id in grn_by_po_id:
                grn_line = grn_by_po_id[best_po.id]
            elif best_po.lineNo in grn_by_no:
                grn_line = grn_by_no[best_po.lineNo]

        matches.append(
            SemanticMatch(
                invoiceLineNo=inv_line.lineNo,
                poLineId=best_po.id if status != "unmatched" else None,
                poLineNo=best_po.lineNo if status != "unmatched" else None,
                grnLineId=grn_line.id if grn_line else None,
                similarityScore=best_score,
                status=status,
                explanationVi=best_reason,
            )
        )

    matched_cnt = sum(1 for m in matches if m.status in ("matched", "partial"))
    dur_ms = max(1, int((time.perf_counter() - t0) * 1000))
    trace = list(state.get("pipeline_trace") or [])
    trace.append(
        PipelineTraceStep(
            stage="semantic_line_matcher",
            status="completed",
            durationMs=dur_ms,
            provider=provider_used,
            summaryVi=f"Ghép ngữ nghĩa Việt-Anh thành công {matched_cnt}/{len(primary_lines)} dòng hóa đơn với PO/GRN.",
        )
    )
    return {"semantic_matches": matches, "pipeline_trace": trace}


def _node_three_way_and_fraud_evaluator(state: ReconciliationGraphState) -> ReconciliationGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    primary_fields = state.get("primary_fields") or {}
    primary_lines = state.get("primary_lines") or []
    semantic_matches = state.get("semantic_matches") or []

    fraud_findings = evaluate_fraud_shield(req, primary_fields, primary_lines)
    discrepancies, summary = evaluate_three_way_match(req, primary_fields, primary_lines, semantic_matches)
    recommended_status, overall_status, risk_level = classify_bundle_outcome(
        req.documents, discrepancies, fraud_findings, req.tolerancePolicy.ocrRequiredThreshold / 100.0
    )

    dur_ms = max(1, int((time.perf_counter() - t0) * 1000))
    trace = list(state.get("pipeline_trace") or [])
    trace.append(
        PipelineTraceStep(
            stage="three_way_and_fraud_evaluator",
            status="warning" if (fraud_findings or any(not d.withinTolerance for d in discrepancies)) else "completed",
            durationMs=dur_ms,
            provider="deterministic_3way_fraud_shield",
            summaryVi=(
                f"Đánh giá 3 chiều & Fraud Shield: trạng thái '{overall_status}' (rủi ro '{risk_level}'), "
                f"{len(fraud_findings)} cảnh báo gian lận, {len(discrepancies)} sai lệch."
            ),
        )
    )
    return {
        "fraud_findings": fraud_findings,
        "discrepancies": discrepancies,
        "three_way_summary": summary,
        "recommended_status": recommended_status,
        "overall_status": overall_status,
        "risk_level": risk_level,
        "pipeline_trace": trace,
    }


def _node_triage_and_clarification_drafter(state: ReconciliationGraphState) -> ReconciliationGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    recommended = state["recommended_status"]
    overall = state["overall_status"]
    discrepancies = state.get("discrepancies") or []
    fraud_findings = state.get("fraud_findings") or []
    primary_fields = state.get("primary_fields") or {}
    inv_no = primary_fields.get("invoiceNumber") or req.bundleId

    if fraud_findings:
        top_fraud = "; ".join(f.titleVi for f in fraud_findings[:3])
        summary_vi = (
            f"CẢNH BÁO GIAN LẬN ({overall}): Hồ sơ hóa đơn {inv_no} bị chặn tự động duyệt do phát hiện "
            f"{len(fraud_findings)} dấu hiệu rủi ro nghiêm trọng: {top_fraud}."
        )
        bullet_lines = [f"- [{f.code}] {f.detailVi}" for f in fraud_findings]
        if discrepancies:
            bullet_lines.extend(f"- [{d.code}] {d.messageVi}" for d in discrepancies[:3])
        draft_vi = (
            f"Kính gửi Quý Nhà cung cấp,\n\n"
            f"Bộ phận Kế toán Pyneath tạm dừng xử lý thanh toán cho hóa đơn số {inv_no} do hệ thống kiểm soát rủi ro ghi nhận:\n"
            + "\n".join(bullet_lines)
            + "\n\nVui lòng cung cấp lại bản XML/PDF ký số nguyên gốc và văn bản xác nhận tài khoản thụ hưởng chính thức."
        )
    elif any(not d.withinTolerance for d in discrepancies):
        blocking = [d for d in discrepancies if not d.withinTolerance]
        summary_vi = (
            f"SAI LỆCH ĐỐI CHIẾU 3 CHIỀU: Hóa đơn {inv_no} có {len(blocking)} sai lệch vượt ngưỡng dung sai "
            f"(PO ↔ GRN ↔ Hóa đơn), cần làm rõ với nhà cung cấp trước khi đề xuất duyệt."
        )
        draft_vi = (
            f"Kính gửi Quý Nhà cung cấp,\n\n"
            f"Qua đối chiếu 3 chiều cho hóa đơn số {inv_no} (PO {req.purchaseOrder.poNumber if req.purchaseOrder else 'N/A'}), "
            f"chúng tôi ghi nhận các chênh lệch vượt dung sai:\n"
            + "\n".join(f"- {d.messageVi}" for d in blocking)
            + "\n\nĐề nghị Quý công ty kiểm tra và phát hành hóa đơn điều chỉnh hoặc gửi giải trình kèm chứng từ giao nhận (v2)."
        )
    elif recommended == "needs_review":
        summary_vi = (
            f"CẦN KẾ TOÁN RÀ SOÁT OCR: Hóa đơn {inv_no} có trường dữ liệu độ tin cậy OCR < 85% "
            f"(từ bản scan/ảnh). Vui lòng kiểm tra các ô tô vàng trên ảnh gốc và xác nhận."
        )
        draft_vi = (
            f"Ghi chú nội bộ: Hóa đơn {inv_no} được trích xuất từ ảnh scan có độ tin cậy thấp (< 85%). "
            "Kế toán viên kiểm tra đối chiếu trực tiếp vùng khoanh vàng trước khi đề xuất Admin phê duyệt."
        )
    else:
        summary_vi = (
            f"KHỚP 3 CHIỀU HỢP LỆ ({overall}): Hóa đơn {inv_no} vượt qua toàn bộ kiểm tra chữ ký số, "
            f"công thức VAT, MST, tài khoản ngân hàng và khớp PO/GRN trong dung sai cho phép."
        )
        draft_vi = ""

    provider_used = "deterministic_triage"
    if req.allowLiveLlm and default_llm_client.is_live_configured() and (fraud_findings or discrepancies):
        parsed, llm_prov = default_llm_client.chat_json(
            system_prompt=(
                "Bạn là trợ lý kế toán B2B tiếng Việt. Dựa trên kết quả đối chiếu, hãy viết tóm tắt ngắn gọn và thư giải trình gửi nhà cung cấp. "
                'Trả về JSON: {"aiTriageSummary": str, "aiDraftClarification": str}.'
            ),
            user_prompt=(
                f"Hóa đơn: {inv_no}\nTrạng thái: {overall}\nGian lận: {[f.model_dump() for f in fraud_findings]}\n"
                f"Sai lệch: {[d.model_dump() for d in discrepancies]}"
            ),
            allow_live=req.allowLiveLlm,
        )
        if parsed and isinstance(parsed.get("aiTriageSummary"), str) and parsed["aiTriageSummary"].strip():
            summary_vi = parsed["aiTriageSummary"].strip()
            if isinstance(parsed.get("aiDraftClarification"), str) and parsed["aiDraftClarification"].strip():
                draft_vi = parsed["aiDraftClarification"].strip()
            provider_used = llm_prov

    dur_ms = max(1, int((time.perf_counter() - t0) * 1000))
    trace = list(state.get("pipeline_trace") or [])
    trace.append(
        PipelineTraceStep(
            stage="triage_and_clarification_drafter",
            status="completed",
            durationMs=dur_ms,
            provider=provider_used,
            summaryVi=f"Tổng hợp phân loại '{recommended}' và soạn thảo nội dung giải trình.",
        )
    )
    return {
        "ai_triage_summary": summary_vi,
        "ai_draft_clarification": draft_vi,
        "pipeline_trace": trace,
    }


def _build_graph():
    builder = StateGraph(ReconciliationGraphState)
    builder.add_node("extract_normalize", _node_extract_normalize)
    builder.add_node("semantic_line_matcher", _node_semantic_line_matcher)
    builder.add_node("three_way_and_fraud_evaluator", _node_three_way_and_fraud_evaluator)
    builder.add_node("triage_and_clarification_drafter", _node_triage_and_clarification_drafter)

    builder.set_entry_point("extract_normalize")
    builder.add_edge("extract_normalize", "semantic_line_matcher")
    builder.add_edge("semantic_line_matcher", "three_way_and_fraud_evaluator")
    builder.add_edge("three_way_and_fraud_evaluator", "triage_and_clarification_drafter")
    builder.add_edge("triage_and_clarification_drafter", END)
    return builder.compile()


RECONCILIATION_GRAPH = _build_graph()


def _state_to_response(state: ReconciliationGraphState) -> ReconcileBundleResponse:
    return ReconcileBundleResponse(
        recommendedStatus=state["recommended_status"],
        overallStatus=state["overall_status"],
        riskLevel=state["risk_level"],
        threeWaySummary=state.get("three_way_summary") or {},
        discrepancies=state.get("discrepancies") or [],
        fraudFindings=state.get("fraud_findings") or [],
        semanticMatches=state.get("semantic_matches") or [],
        aiTriageSummary=state.get("ai_triage_summary") or "",
        aiDraftClarification=state.get("ai_draft_clarification") or "",
        pipelineTrace=state.get("pipeline_trace") or [],
    )


def run_reconcile_pipeline(req: ReconcileBundleRequest) -> ReconcileBundleResponse:
    final_state = RECONCILIATION_GRAPH.invoke({"request": req, "pipeline_trace": []})
    return _state_to_response(final_state)


def stream_reconcile_pipeline(req: ReconcileBundleRequest) -> Iterator[tuple[str, dict[str, Any]]]:
    """Yields SSE (event_name, payload_dict) events across the 4 LangGraph reconciliation stages."""
    state: ReconciliationGraphState = {"request": req, "pipeline_trace": []}
    stages = [
        ("extract_normalize", "Trích xuất & chuẩn hóa chứng từ", _node_extract_normalize),
        ("semantic_line_matcher", "Đối chiếu ngữ nghĩa dòng hàng Việt-Anh", _node_semantic_line_matcher),
        ("three_way_and_fraud_evaluator", "Đối chiếu 3 chiều PO-GRN-HĐ & Fraud Shield", _node_three_way_and_fraud_evaluator),
        ("triage_and_clarification_drafter", "Phân loại rủi ro & soạn thảo giải trình", _node_triage_and_clarification_drafter),
    ]

    for stage_key, label, fn in stages:
        yield (
            "stage",
            {
                "type": "stage",
                "stage": stage_key,
                "status": "running",
                "label": label,
            },
        )
        updates = fn(state)
        state.update(updates)
        trace_list = state.get("pipeline_trace") or []
        detail = trace_list[-1].summaryVi if trace_list else ""
        yield (
            "stage",
            {
                "type": "stage",
                "stage": stage_key,
                "status": "completed",
                "label": label,
                "detail": detail,
            },
        )

    response = _state_to_response(state)
    yield (
        "match_completed",
        {
            "type": "match_completed",
            "recommendedStatus": response.recommendedStatus,
            "overallStatus": response.overallStatus,
            "riskLevel": response.riskLevel,
            "discrepanciesCount": len(response.discrepancies),
            "fraudCount": len(response.fraudFindings),
        },
    )
    yield ("done", {"type": "done", "result": response.model_dump()})
