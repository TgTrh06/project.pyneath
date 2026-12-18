# 02. Kiến trúc Hệ thống, Knowledge Graph & BKT

## 1. Kiến trúc tổng thể & Hợp đồng Zero-Leak
Luồng xử lý một lượt trả lời của sinh viên đi qua 3 tầng tách biệt:
1. **React Studio (`apps/web`):** Gửi lượt bài làm qua `POST /api/v1/socratic/sessions/:id/turns/stream` (Fetch `ReadableStream` + CSRF `X-XSRF-TOKEN`) và nhận sự kiện SSE (`stage`, `token`, `metadata`, `done`).
2. **Core API (`apps/api`):** Xác thực phiên, kiểm tra quyền sở hữu session, tước bỏ hoàn toàn `canonicalAnswer` và `solutionSteps` bằng `toStudentProblemView`, ủy quyền tính toán sang `agent-service` qua header nội bộ `X-Agent-Internal-Secret`, sau đó lưu bền vững lượt hội thoại, `bkt_trace_json`, `socratic_guardrail_audits` trên PostgreSQL 17 và phát sự kiện Socket.IO `/socratic`.
3. **AI Compute Engine (`services/agent-service`):** Chạy LangGraph 3-Agent + BKT tất định + Dual-Layer Guardrail.

## 2. Knowledge Graph 18 Khái niệm (4 Tầng DAG)
Đồ thị tiên quyết được kiểm tra phi chu trình (DAG) gồm 4 tầng:
- **Tier 1 (Nền tảng):** `alg_linear_eq`, `alg_quadratics`, `alg_inequalities`, `func_domain_range`
- **Tier 2 (Giải tích & Đại số cơ sở):** `calc_limits`, `calc_derivatives_basic`, `calc_chain_rule`, `linalg_vectors_dot`, `prob_counting_bayes`
- **Tier 3 (Giải tích trung cấp & Ma trận):** `calc_optimization`, `calc_integration_sub`, `calc_integration_parts`, `linalg_matrices_det`, `linalg_eigen`
- **Tier 4 (Nâng cao & Tổng hợp):** `calc_ode_first_order`, `calc_multivar_grad`, `prob_random_vars`, `proof_induction_logic`

Hỗ trợ hai backend: **Neo4j 5 Cypher** (khi cấu hình `NEO4J_URI`) và **In-Memory DAG Fallback** tự động.

## 3. Phương trình BKT Corbett–Anderson & ZPD
Mỗi khái niệm có bộ tham số $(P(L_0), P(T), P(G), P(S))$ thỏa $0 < P(G), P(S) < 0.5$ và $P(G) + P(S) < 1$.
Hệ số chiết khấu theo cấp độ gợi ý ZPD (`L1: 1.00`, `L2: 0.75`, `L3: 0.50`, `L4: 0.35`):

$$P(T_{\text{eff}}) = P(T) \cdot \text{discount}(\text{hintLevel})$$

Cập nhật hậu nghiệm từ quan sát $O_t \in \{\text{correct}, \text{incorrect}\}$:
- Nếu đúng: $P(L_{t-1} \mid \text{correct}) = \dfrac{P(L_{t-1})(1 - P(S))}{P(L_{t-1})(1 - P(S)) + (1 - P(L_{t-1}))P(G)}$
- Nếu sai: $P(L_{t-1} \mid \text{incorrect}) = \dfrac{P(L_{t-1})P(S)}{P(L_{t-1})P(S) + (1 - P(L_{t-1}))(1 - P(G))}$
- Chuyển trạng thái: $P(L_t) = \text{clamp}\big(P(L_{t-1} \mid O_t) + (1 - P(L_{t-1} \mid O_t)) P(T_{\text{eff}}),\; 0.01,\; 0.99\big)$

Phân loại trạng thái ZPD:
- `locked`: tồn tại ít nhất một khái niệm tiên quyết có $P(L) < 0.70$.
- `mastered`: các tiên quyết $\ge 0.70$ và $P(L_t) \ge 0.85$.
- `zpd_ready`: các tiên quyết $\ge 0.70$ và $0.35 \le P(L_t) < 0.85$.
- `needs_remediation`: các tiên quyết $\ge 0.70$ và $P(L_t) < 0.35$.

## 4. Pipeline LangGraph 3-Agent & Dual-Layer Guardrail
1. **`misconception_detector`:** Phân tích câu trả lời bằng đối chiếu SymPy + bộ nhận diện song ngữ cho $\ge 18$ mã lỗi `EEDI-*`, đồng thời xác định `student_solved` cho quy tắc *Earned Confirmation*.
2. **`bkt_deterministic_update`:** Thực thi `bkt.py`, sinh `BktMathTrace` và kiểm tra ngưỡng tiên quyết KG để đề xuất `detourSuggestedConceptId`.
3. **`pedagogical_planner` (ReAct 4 công cụ):** `lookup_kg_prerequisites`, `check_sympy_equivalence`, `select_zpd_hint_level`, `get_misconception_remediation`.
4. **`guardrail_verifier`:**
   - **Lớp 1:** Tường lửa Prompt-Injection song ngữ Việt/Anh (`status = "blocked_injection"`).
   - **Lớp 2:** Trích xuất biểu thức trong ngữ cảnh toán học và kiểm chứng SymPy (`simplify(cand - ans) == 0`, sai số số học $< 10^{-6}$, loại trừ chỉ số bước `Bước 2` / `L2`). Nếu phát hiện rò rỉ hoặc xác nhận sớm khi chưa giải đúng, viết lại tối đa 2 lần rồi rơi về mẫu Socratic tất định (`fallback_safe`).
