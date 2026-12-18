from __future__ import annotations

import os
from collections import deque
from dataclasses import dataclass
from typing import Iterable

from .bkt import ZPD_PREREQ_THRESHOLD, classify_zpd_status, validate_bkt_params
from .models import BktParams, KgBackend, KgConceptNode, KgEdge, KgGraph


@dataclass(frozen=True)
class ConceptSpec:
    id: str
    code: str
    tier: int
    title_vi: str
    title_en: str
    description_vi: str
    description_en: str
    bkt_params: BktParams
    prerequisite_ids: tuple[str, ...]


CONCEPT_SPECS: tuple[ConceptSpec, ...] = (
    # Tier 1: Foundations (4 concepts)
    ConceptSpec(
        id="alg_linear_eq",
        code="ALG-01",
        tier=1,
        title_vi="Phương trình bậc nhất",
        title_en="Linear Equations",
        description_vi="Biến đổi tương đương, chuyển vế đổi dấu và giải phương trình bậc nhất một ẩn.",
        description_en="Equivalent transformations, sign transposition, and solving single-variable linear equations.",
        bkt_params=BktParams(pL0=0.45, pT=0.28, pG=0.20, pS=0.12),
        prerequisite_ids=(),
    ),
    ConceptSpec(
        id="alg_quadratics",
        code="ALG-02",
        tier=1,
        title_vi="Phương trình bậc hai & Phân tích nhân tử",
        title_en="Quadratics & Factoring",
        description_vi="Phân tích đa thức bậc hai, hằng đẳng thức, công thức nghiệm và nghiệm ±.",
        description_en="Factoring quadratics, binomial identities, quadratic formula, and ± roots.",
        bkt_params=BktParams(pL0=0.38, pT=0.24, pG=0.18, pS=0.14),
        prerequisite_ids=("alg_linear_eq",),
    ),
    ConceptSpec(
        id="alg_inequalities",
        code="ALG-03",
        tier=1,
        title_vi="Bất phương trình & Giá trị tuyệt đối",
        title_en="Inequalities & Absolute Value",
        description_vi="Đổi chiều bất đẳng thức khi nhân/chia số âm và xử lý dấu giá trị tuyệt đối.",
        description_en="Reversing inequality direction under negative scaling and solving absolute value bounds.",
        bkt_params=BktParams(pL0=0.35, pT=0.22, pG=0.20, pS=0.15),
        prerequisite_ids=("alg_linear_eq",),
    ),
    ConceptSpec(
        id="func_domain_range",
        code="FNC-01",
        tier=1,
        title_vi="Hàm số, Tập xác định & Hàm hợp",
        title_en="Functions, Domain & Composition",
        description_vi="Điều kiện xác định (mẫu khác 0, căn bậc chẵn, logarit) và hợp thành hàm số f(g(x)).",
        description_en="Domain restrictions (nonzero denominators, even roots, logs) and function composition f(g(x)).",
        bkt_params=BktParams(pL0=0.36, pT=0.23, pG=0.18, pS=0.14),
        prerequisite_ids=("alg_quadratics", "alg_inequalities"),
    ),
    # Tier 2: Core Calculus & Linear Algebra (5 concepts)
    ConceptSpec(
        id="calc_limits",
        code="CAL-01",
        tier=2,
        title_vi="Giới hạn & Tính liên tục",
        title_en="Limits & Continuity",
        description_vi="Khử dạng vô định 0/0, giới hạn một bên và điều kiện liên tục tại điểm.",
        description_en="Resolving 0/0 indeterminate forms, one-sided limits, and pointwise continuity.",
        bkt_params=BktParams(pL0=0.30, pT=0.22, pG=0.16, pS=0.15),
        prerequisite_ids=("func_domain_range",),
    ),
    ConceptSpec(
        id="calc_derivatives_basic",
        code="CAL-02",
        tier=2,
        title_vi="Quy tắc Đạo hàm cơ bản",
        title_en="Basic Differentiation Rules",
        description_vi="Đạo hàm lũy thừa, tổng/hiệu, quy tắc tích và thương cho hàm sơ cấp.",
        description_en="Power rule, linearity, product rule, and quotient rule for elementary functions.",
        bkt_params=BktParams(pL0=0.32, pT=0.24, pG=0.15, pS=0.14),
        prerequisite_ids=("calc_limits",),
    ),
    ConceptSpec(
        id="calc_chain_rule",
        code="CAL-03",
        tier=2,
        title_vi="Quy tắc Dây chuyền & Đạo hàm hàm ẩn",
        title_en="Chain & Implicit Differentiation",
        description_vi="Đạo hàm hàm hợp d/dx f(g(x)) = f'(g(x))·g'(x) và lấy vi phân hàm ẩn.",
        description_en="Composite differentiation d/dx f(g(x)) = f'(g(x))·g'(x) and implicit differentiation.",
        bkt_params=BktParams(pL0=0.26, pT=0.20, pG=0.15, pS=0.16),
        prerequisite_ids=("calc_derivatives_basic", "func_domain_range"),
    ),
    ConceptSpec(
        id="linalg_vectors_dot",
        code="LIN-01",
        tier=2,
        title_vi="Vectơ, Chuẩn & Tích vô hướng",
        title_en="Vectors, Norms & Dot Product",
        description_vi="Phép toán vectơ trong R^n, chuẩn Euclid, góc giữa hai vectơ và trực giao.",
        description_en="Vector operations in R^n, Euclidean norms, angles, and orthogonality via dot product.",
        bkt_params=BktParams(pL0=0.34, pT=0.23, pG=0.18, pS=0.13),
        prerequisite_ids=("alg_linear_eq",),
    ),
    ConceptSpec(
        id="prob_counting_bayes",
        code="PRB-01",
        tier=2,
        title_vi="Tổ hợp & Định lý Bayes",
        title_en="Combinatorics & Bayes' Theorem",
        description_vi="Quy tắc đếm, hoán vị/chỉnh hợp/tổ hợp, xác suất có điều kiện và công thức Bayes.",
        description_en="Counting principles, permutations/combinations, conditional probability, and Bayes' rule.",
        bkt_params=BktParams(pL0=0.28, pT=0.21, pG=0.18, pS=0.15),
        prerequisite_ids=("alg_linear_eq",),
    ),
    # Tier 3: Intermediate Analysis & Matrices (5 concepts)
    ConceptSpec(
        id="calc_optimization",
        code="CAL-04",
        tier=3,
        title_vi="Cực trị & Tối ưu hóa",
        title_en="Extrema & Optimization",
        description_vi="Điểm dừng, kiểm tra dấu đạo hàm cấp 1/cấp 2 và bài toán tối ưu có ràng buộc biên.",
        description_en="Critical points, first/second derivative tests, and constrained extremum problems.",
        bkt_params=BktParams(pL0=0.24, pT=0.20, pG=0.15, pS=0.15),
        prerequisite_ids=("calc_chain_rule",),
    ),
    ConceptSpec(
        id="calc_integration_sub",
        code="CAL-05",
        tier=3,
        title_vi="Nguyên hàm & Đổi biến u-Substitution",
        title_en="Antiderivatives & u-Substitution",
        description_vi="Tìm nguyên hàm (+ C), đổi biến u = g(x) kèm hệ số vi phân du.",
        description_en="Indefinite integrals (+ C) and u-substitution including differential Jacobian du.",
        bkt_params=BktParams(pL0=0.25, pT=0.19, pG=0.15, pS=0.16),
        prerequisite_ids=("calc_derivatives_basic", "calc_chain_rule"),
    ),
    ConceptSpec(
        id="calc_integration_parts",
        code="CAL-06",
        tier=3,
        title_vi="Tích phân từng phần",
        title_en="Integration by Parts",
        description_vi="Áp dụng ∫u dv = uv − ∫v du, chọn u theo LIATE và tránh lỗi dấu.",
        description_en="Applying ∫u dv = uv − ∫v du, LIATE heuristic, and careful sign tracking.",
        bkt_params=BktParams(pL0=0.22, pT=0.18, pG=0.14, pS=0.16),
        prerequisite_ids=("calc_integration_sub",),
    ),
    ConceptSpec(
        id="linalg_matrices_det",
        code="LIN-02",
        tier=3,
        title_vi="Ma trận, Định thức & Hạng",
        title_en="Matrices, Determinants & Rank",
        description_vi="Nhân ma trận (không giao hoán), định thức det(A), khử Gauss và hạng ma trận.",
        description_en="Non-commutative matrix multiplication, determinants, Gaussian elimination, and rank.",
        bkt_params=BktParams(pL0=0.28, pT=0.21, pG=0.16, pS=0.14),
        prerequisite_ids=("linalg_vectors_dot",),
    ),
    ConceptSpec(
        id="linalg_eigen",
        code="LIN-03",
        tier=3,
        title_vi="Giá trị riêng & Vectơ riêng",
        title_en="Eigenvalues & Eigenvectors",
        description_vi="Phương trình đặc trưng det(A − λI) = 0, không gian riêng và chéo hóa ma trận.",
        description_en="Characteristic polynomial det(A − λI) = 0, eigenspaces, and diagonalization.",
        bkt_params=BktParams(pL0=0.20, pT=0.18, pG=0.14, pS=0.16),
        prerequisite_ids=("linalg_matrices_det", "alg_quadratics"),
    ),
    # Tier 4: Advanced / Synthesis (4 concepts)
    ConceptSpec(
        id="calc_ode_first_order",
        code="CAL-07",
        tier=4,
        title_vi="Phương trình vi phân cấp 1",
        title_en="First-Order ODEs",
        description_vi="Phương trình tách biến, thừa số tích phân và bài toán giá trị ban đầu (IVP).",
        description_en="Separable equations, integrating factors, and initial value problems (IVP).",
        bkt_params=BktParams(pL0=0.18, pT=0.17, pG=0.12, pS=0.16),
        prerequisite_ids=("calc_integration_sub",),
    ),
    ConceptSpec(
        id="calc_multivar_grad",
        code="CAL-08",
        tier=4,
        title_vi="Đạo hàm riêng & Gradient",
        title_en="Partial Derivatives & Gradients",
        description_vi="Đạo hàm riêng theo từng biến, vectơ gradient ∇f và đạo hàm theo hướng.",
        description_en="Partial differentiation, gradient vector ∇f, and directional derivatives.",
        bkt_params=BktParams(pL0=0.20, pT=0.18, pG=0.13, pS=0.15),
        prerequisite_ids=("calc_chain_rule", "linalg_vectors_dot"),
    ),
    ConceptSpec(
        id="prob_random_vars",
        code="PRB-02",
        tier=4,
        title_vi="Biến ngẫu nhiên, Kỳ vọng & Phương sai",
        title_en="Expectation, Variance & Distributions",
        description_vi="Tính tuyến tính của kỳ vọng E[aX+b] và quy tắc bình phương Var(aX) = a²Var(X).",
        description_en="Linearity of expectation E[aX+b] and quadratic scaling Var(aX) = a²Var(X).",
        bkt_params=BktParams(pL0=0.22, pT=0.19, pG=0.15, pS=0.15),
        prerequisite_ids=("prob_counting_bayes",),
    ),
    ConceptSpec(
        id="proof_induction_logic",
        code="PRF-01",
        tier=4,
        title_vi="Quy nạp toán học & Chứng minh lượng từ",
        title_en="Mathematical Induction & Quantifier Proofs",
        description_vi="Bước cơ sở, giả thiết quy nạp và phủ định mệnh đề chứa ∀, ∃.",
        description_en="Base case, inductive hypothesis step, and negation of quantified statements ∀, ∃.",
        bkt_params=BktParams(pL0=0.20, pT=0.17, pG=0.14, pS=0.15),
        prerequisite_ids=("alg_inequalities", "func_domain_range"),
    ),
)

CONCEPT_MAP: dict[str, ConceptSpec] = {c.id: c for c in CONCEPT_SPECS}


def validate_dag() -> list[str]:
    """Topological sort (Kahn's algorithm) ensuring 0 cycles and valid references."""
    if len(CONCEPT_SPECS) != 18:
        raise ValueError(f"Expected exactly 18 KG concepts, found {len(CONCEPT_SPECS)}")

    in_degree: dict[str, int] = {c.id: 0 for c in CONCEPT_SPECS}
    children: dict[str, list[str]] = {c.id: [] for c in CONCEPT_SPECS}

    for c in CONCEPT_SPECS:
        validate_bkt_params(c.bkt_params)
        for prereq in c.prerequisite_ids:
            if prereq not in CONCEPT_MAP:
                raise ValueError(f"Unknown prerequisite '{prereq}' on concept '{c.id}'")
            children[prereq].append(c.id)
            in_degree[c.id] += 1

    queue: deque[str] = deque(cid for cid, deg in in_degree.items() if deg == 0)
    topo_order: list[str] = []
    while queue:
        curr = queue.popleft()
        topo_order.append(curr)
        for nxt in children[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)

    if len(topo_order) != len(CONCEPT_SPECS):
        raise ValueError("Cycle detected in Knowledge Graph DAG!")
    return topo_order


# Validate module integrity at import time
TOPO_ORDER = validate_dag()


def get_concept(concept_id: str) -> ConceptSpec:
    if concept_id not in CONCEPT_MAP:
        raise KeyError(f"Unknown KG concept '{concept_id}'")
    return CONCEPT_MAP[concept_id]


def get_prerequisite_ids(concept_id: str) -> list[str]:
    return list(get_concept(concept_id).prerequisite_ids)


def get_dependent_ids(concept_id: str) -> list[str]:
    return [c.id for c in CONCEPT_SPECS if concept_id in c.prerequisite_ids]


def find_weakest_prerequisite(
    concept_id: str,
    active_mastery: dict[str, float],
    threshold: float = ZPD_PREREQ_THRESHOLD,
) -> str | None:
    """Walk upstream prerequisites (nearest first) to suggest a ZPD detour concept if needed."""
    visited: set[str] = set()
    queue: deque[str] = deque(get_prerequisite_ids(concept_id))
    candidates: list[tuple[float, str]] = []

    while queue:
        pid = queue.popleft()
        if pid in visited:
            continue
        visited.add(pid)
        spec = CONCEPT_MAP[pid]
        p_val = active_mastery.get(pid, spec.bkt_params.pL0)
        if p_val < threshold:
            candidates.append((p_val, pid))
        for grand in spec.prerequisite_ids:
            if grand not in visited:
                queue.append(grand)

    if not candidates:
        return None
    # Prefer direct weak prerequisite; tie-break by lowest mastery
    direct = set(get_prerequisite_ids(concept_id))
    candidates.sort(key=lambda item: (0 if item[1] in direct else 1, item[0]))
    return candidates[0][1]


def _build_memory_kg(
    active_mastery: dict[str, float] | None = None,
    attempts_by_concept: dict[str, int] | None = None,
    backend: KgBackend = "memory_fallback",
) -> KgGraph:
    mastery_map = active_mastery or {}
    attempts_map = attempts_by_concept or {}

    resolved_mastery: dict[str, float] = {
        c.id: round(float(mastery_map.get(c.id, c.bkt_params.pL0)), 6)
        for c in CONCEPT_SPECS
    }

    nodes: list[KgConceptNode] = []
    edges: list[KgEdge] = []

    for c in CONCEPT_SPECS:
        p_val = resolved_mastery[c.id]
        prereq_vals = [resolved_mastery[pid] for pid in c.prerequisite_ids]
        zpd = classify_zpd_status(p_val, prereq_vals)
        dependents = get_dependent_ids(c.id)

        nodes.append(
            KgConceptNode(
                id=c.id,
                code=c.code,
                tier=c.tier,
                titleVi=c.title_vi,
                titleEn=c.title_en,
                descriptionVi=c.description_vi,
                descriptionEn=c.description_en,
                bktParams=c.bkt_params,
                pMastery=p_val,
                zpdStatus=zpd,
                prerequisiteIds=list(c.prerequisite_ids),
                dependentIds=dependents,
                attemptsCount=int(attempts_map.get(c.id, 0)),
            )
        )
        for pid in c.prerequisite_ids:
            edges.append(
                KgEdge(
                    fromConceptId=pid,
                    toConceptId=c.id,
                    relation="PREREQUISITE_OF",
                    weight=1.0,
                )
            )

    return KgGraph(backend=backend, nodes=nodes, edges=edges)


_NEO4J_SEEDED_KEYS: set[tuple[str, str]] = set()


def _neo4j_seed_and_query(
    concept_id: str | None = None,
) -> tuple[bool, list[str]]:
    """
    Attempts to connect to Neo4j when NEO4J_URI is configured, idempotently MERGEs
    the 18-node DAG once per URI/username, and executes read-only Cypher queries
    for health or full transitive prerequisite paths.
    Returns (connected_ok, upstream_ids).
    """
    uri = os.getenv("NEO4J_URI", "").strip()
    if not uri:
        return False, []

    username = os.getenv("NEO4J_USERNAME", "neo4j").strip() or "neo4j"
    password = os.getenv("NEO4J_PASSWORD", "pyneath_neo4j_local").strip()
    cache_key = (uri, username)

    try:
        from neo4j import GraphDatabase  # type: ignore

        driver = GraphDatabase.driver(uri, auth=(username, password), connection_timeout=2.5)
        try:
            with driver.session() as session:
                if cache_key not in _NEO4J_SEEDED_KEYS:
                    concept_rows = [
                        {
                            "id": c.id,
                            "code": c.code,
                            "tier": c.tier,
                            "titleVi": c.title_vi,
                            "titleEn": c.title_en,
                        }
                        for c in CONCEPT_SPECS
                    ]
                    edge_rows = [
                        {"fromId": pid, "toId": c.id}
                        for c in CONCEPT_SPECS
                        for pid in c.prerequisite_ids
                    ]
                    session.run(
                        """
                        UNWIND $concepts AS c
                        MERGE (n:Concept {id: c.id})
                        SET n.code = c.code, n.tier = c.tier, n.titleVi = c.titleVi, n.titleEn = c.titleEn
                        """,
                        concepts=concept_rows,
                    )
                    session.run(
                        """
                        UNWIND $edges AS e
                        MATCH (a:Concept {id: e.fromId}), (b:Concept {id: e.toId})
                        MERGE (a)-[r:PREREQUISITE_OF]->(b)
                        SET r.weight = 1.0
                        """,
                        edges=edge_rows,
                    )
                    _NEO4J_SEEDED_KEYS.add(cache_key)
                elif not concept_id:
                    session.run("RETURN 1 AS ok").consume()

                upstream: list[str] = []
                if concept_id:
                    res = session.run(
                        """
                        MATCH path = (prereq:Concept)-[:PREREQUISITE_OF*1..]->(target:Concept {id: $id})
                        RETURN DISTINCT prereq.id AS pid
                        """,
                        id=concept_id,
                    )
                    upstream = [str(rec["pid"]) for rec in res if rec.get("pid")]
                return True, upstream
        finally:
            driver.close()
    except Exception:
        return False, []


def get_kg_backend_status() -> KgBackend:
    ok, _ = _neo4j_seed_and_query()
    return "neo4j" if ok else "memory_fallback"


def build_knowledge_graph(
    active_mastery: dict[str, float] | None = None,
    attempts_by_concept: dict[str, int] | None = None,
    prefer_neo4j: bool = True,
) -> KgGraph:
    backend: KgBackend = "memory_fallback"
    if prefer_neo4j and os.getenv("NEO4J_URI", "").strip():
        ok, _ = _neo4j_seed_and_query()
        if ok:
            backend = "neo4j"
    return _build_memory_kg(
        active_mastery=active_mastery,
        attempts_by_concept=attempts_by_concept,
        backend=backend,
    )


def query_prerequisite_chain(concept_id: str) -> tuple[list[str], KgBackend]:
    """Returns upstream prerequisite IDs using Neo4j Cypher if available, else topological walk."""
    if os.getenv("NEO4J_URI", "").strip():
        ok, upstream = _neo4j_seed_and_query(concept_id=concept_id)
        if ok:
            return upstream, "neo4j"

    visited: set[str] = set()
    order: list[str] = []

    def dfs(cid: str) -> None:
        for pid in get_prerequisite_ids(cid):
            if pid not in visited:
                visited.add(pid)
                order.append(pid)
                dfs(pid)

    dfs(concept_id)
    return order, "memory_fallback"


def classify_prompt_concept(prompt: str) -> str:
    """Lightweight deterministic classifier mapping a math prompt to one of the 18 KG concepts."""
    text = prompt.lower()
    rules: list[tuple[tuple[str, ...], str]] = [
        (("eigen", "trị riêng", "vectơ riêng", "characteristic polynomial", "det(a"), "linalg_eigen"),
        (("determinant", "định thức", "matrix", "ma trận", "rank", "hạng"), "linalg_matrices_det"),
        (("dot product", "tích vô hướng", "orthogonal", "trực giao", "norm", "chuẩn", "vectơ", "vector"), "linalg_vectors_dot"),
        (("ode", "vi phân cấp 1", "dy/dx", "y'", "separable", "integrating factor", "initial value"), "calc_ode_first_order"),
        (("gradient", "∇", "partial derivative", "đạo hàm riêng", "∂", "directional"), "calc_multivar_grad"),
        (("by parts", "từng phần", "u dv", "liate"), "calc_integration_parts"),
        (("u-sub", "substitution", "đổi biến", "nguyên hàm", "antiderivative", "∫", "integral", "tích phân"), "calc_integration_sub"),
        (("extrema", "cực trị", "maximize", "minimize", "tối ưu", "critical point", "điểm dừng"), "calc_optimization"),
        (("chain rule", "dây chuyền", "hàm hợp", "implicit", "hàm ẩn"), "calc_chain_rule"),
        (("derivative", "đạo hàm", "differentiate", "d/dx", "power rule", "product rule"), "calc_derivatives_basic"),
        (("limit", "giới hạn", "lim", "continuous", "liên tục", "0/0"), "calc_limits"),
        (("variance", "phương sai", "expectation", "kỳ vọng", "e[", "var(", "random variable", "biến ngẫu nhiên"), "prob_random_vars"),
        (("bayes", "conditional", "xác suất", "probability", "permutation", "combination", "tổ hợp", "chỉnh hợp"), "prob_counting_bayes"),
        (("induction", "quy nạp", "quantifier", "lượng từ", "∀", "∃", "prove that", "chứng minh"), "proof_induction_logic"),
        (("domain", "tập xác định", "composition", "hàm số", "f(g("), "func_domain_range"),
        (("inequality", "bất phương trình", "bất đẳng thức", "|x", "abs", "giá trị tuyệt đối", "<", ">", "<=", ">="), "alg_inequalities"),
        (("quadratic", "bậc hai", "x^2", "x²", "factor", "phân tích nhân tử", "discriminant", "delta"), "alg_quadratics"),
    ]
    for keywords, concept_id in rules:
        if any(kw in text for kw in keywords):
            return concept_id
    return "alg_linear_eq"
