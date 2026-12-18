from __future__ import annotations

import os
from collections import deque
from dataclasses import dataclass

from .bkt import ZPD_MASTERED_THRESHOLD, ZPD_PREREQ_THRESHOLD, classify_zpd_status, validate_bkt_params
from .models import BktParams, KgBackend, KgConceptNode, KgEdge, KgGraph


@dataclass(frozen=True)
class SkillSpec:
    id: str
    code: str
    tier: int
    chapter_number: int
    chapter_title_vi: str
    chapter_title_en: str
    title_vi: str
    title_en: str
    description_vi: str
    description_en: str
    bkt_params: BktParams
    prerequisite_ids: tuple[str, ...]
    target_mastery: float = ZPD_MASTERED_THRESHOLD


CHAPTER_TITLES: dict[int, tuple[str, str]] = {
    1: ("An toàn quân & Chiếu hết", "Piece Safety & Checkmate"),
    2: ("Đòn chiến thuật cơ bản", "Basic Tactical Motifs"),
    3: ("Khai cuộc & Kiểm soát trung tâm", "Opening & Center Control"),
    4: ("Tàn cuộc & Tính biến sâu", "Endgame & Deep Calculation"),
}


SKILL_SPECS: tuple[SkillSpec, ...] = (
    # Chapter 1 (tier 1): An toàn quân & Chiếu hết
    SkillSpec(
        id="chess_hanging_piece",
        code="CHESS-SK-01",
        tier=1,
        chapter_number=1,
        chapter_title_vi=CHAPTER_TITLES[1][0],
        chapter_title_en=CHAPTER_TITLES[1][1],
        title_vi="Bắt quân không được bảo vệ & Tránh treo quân",
        title_en="Capture Undefended Pieces & Avoid Hanging Pieces",
        description_vi="Nhận diện quân đối phương đang bị bỏ ngỏ và kiểm tra các quân nhà bị tấn công trước khi đi.",
        description_en="Spot undefended enemy pieces and verify your own pieces are defended before moving.",
        bkt_params=BktParams(pL0=0.42, pT=0.28, pG=0.18, pS=0.12),
        prerequisite_ids=(),
    ),
    SkillSpec(
        id="chess_mate_in_one",
        code="CHESS-SK-02",
        tier=1,
        chapter_number=1,
        chapter_title_vi=CHAPTER_TITLES[1][0],
        chapter_title_en=CHAPTER_TITLES[1][1],
        title_vi="Chiếu hết trong 1 nước",
        title_en="Mate in One",
        description_vi="Tìm nước chiếu khiến Vua đối phương hết ô chạy và không thể cản phá hay ăn quân chiếu.",
        description_en="Find a forcing check that leaves the enemy king with no legal escape, block, or capture.",
        bkt_params=BktParams(pL0=0.38, pT=0.26, pG=0.16, pS=0.12),
        prerequisite_ids=("chess_hanging_piece",),
    ),
    SkillSpec(
        id="chess_back_rank_mate",
        code="CHESS-SK-03",
        tier=1,
        chapter_number=1,
        chapter_title_vi=CHAPTER_TITLES[1][0],
        chapter_title_en=CHAPTER_TITLES[1][1],
        title_vi="Chiếu hết hàng cuối",
        title_en="Back Rank Checkmate",
        description_vi="Khai thác Vua bị giam sau hàng tốt nhà chưa mở cửa sổ thoát để chiếu hết bằng Xe hoặc Hậu.",
        description_en="Exploit a king trapped behind unmoved pawns on the back rank using a rook or queen.",
        bkt_params=BktParams(pL0=0.34, pT=0.25, pG=0.15, pS=0.13),
        prerequisite_ids=("chess_mate_in_one",),
    ),
    SkillSpec(
        id="chess_stalemate_trap",
        code="CHESS-SK-04",
        tier=1,
        chapter_number=1,
        chapter_title_vi=CHAPTER_TITLES[1][0],
        chapter_title_en=CHAPTER_TITLES[1][1],
        title_vi="Tránh bẫy hòa pat & Nước ép",
        title_en="Avoiding Stalemate Traps & Zugzwang",
        description_vi="Khi ưu thế lớn, luôn chừa ít nhất một nước đi hợp lệ cho đối phương nếu chưa chiếu hết.",
        description_en="When converting a winning advantage, ensure the opponent keeps a legal move unless delivering checkmate.",
        bkt_params=BktParams(pL0=0.30, pT=0.22, pG=0.16, pS=0.14),
        prerequisite_ids=("chess_mate_in_one",),
    ),
    # Chapter 2 (tier 2): Đòn chiến thuật cơ bản
    SkillSpec(
        id="chess_knight_fork",
        code="CHESS-SK-05",
        tier=2,
        chapter_number=2,
        chapter_title_vi=CHAPTER_TITLES[2][0],
        chapter_title_en=CHAPTER_TITLES[2][1],
        title_vi="Đòn chĩa Mã",
        title_en="Knight Fork",
        description_vi="Dùng bước nhảy chữ L của Mã tấn công đồng thời hai quân giá trị cao hoặc chiếu kèm bắt quân.",
        description_en="Use the knight's L-shaped jump to attack two high-value targets simultaneously.",
        bkt_params=BktParams(pL0=0.34, pT=0.24, pG=0.15, pS=0.13),
        prerequisite_ids=("chess_hanging_piece",),
    ),
    SkillSpec(
        id="chess_queen_double_attack",
        code="CHESS-SK-06",
        tier=2,
        chapter_number=2,
        chapter_title_vi=CHAPTER_TITLES[2][0],
        chapter_title_en=CHAPTER_TITLES[2][1],
        title_vi="Đòn tấn công đôi của Hậu",
        title_en="Queen Double Attack",
        description_vi="Phối hợp chiếu hoặc đe dọa chiếu hết cùng lúc với việc tấn công quân không được bảo vệ.",
        description_en="Combine a check or mate threat with a simultaneous attack on an undefended piece.",
        bkt_params=BktParams(pL0=0.32, pT=0.24, pG=0.15, pS=0.13),
        prerequisite_ids=("chess_hanging_piece", "chess_mate_in_one"),
    ),
    SkillSpec(
        id="chess_absolute_pin",
        code="CHESS-SK-07",
        tier=2,
        chapter_number=2,
        chapter_title_vi=CHAPTER_TITLES[2][0],
        chapter_title_en=CHAPTER_TITLES[2][1],
        title_vi="Đòn giằng tuyệt đối",
        title_en="Absolute Pin",
        description_vi="Ghim chặt quân đối phương trước mặt Vua bằng Tượng, Xe hoặc Hậu rồi tăng cường quân vây bắt.",
        description_en="Immobilize an enemy piece in front of its king along a line and pile pressure onto the pinned target.",
        bkt_params=BktParams(pL0=0.30, pT=0.22, pG=0.14, pS=0.14),
        prerequisite_ids=("chess_knight_fork",),
    ),
    SkillSpec(
        id="chess_skewer_discovered",
        code="CHESS-SK-08",
        tier=2,
        chapter_number=2,
        chapter_title_vi=CHAPTER_TITLES[2][0],
        chapter_title_en=CHAPTER_TITLES[2][1],
        title_vi="Đòn xiên & Chiếu mở / Tấn công mở",
        title_en="Skewer & Discovered Attack",
        description_vi="Chiếu xuyên qua quân giá trị đứng trước để ăn quân phía sau, hoặc dời quân mở đường cho quân tầm xa.",
        description_en="Attack a high-value piece to win the one behind it, or uncover a slider's line with tempo.",
        bkt_params=BktParams(pL0=0.27, pT=0.21, pG=0.14, pS=0.15),
        prerequisite_ids=("chess_absolute_pin",),
    ),
    # Chapter 3 (tier 3): Khai cuộc & Kiểm soát trung tâm
    SkillSpec(
        id="chess_center_development",
        code="CHESS-SK-09",
        tier=3,
        chapter_number=3,
        chapter_title_vi=CHAPTER_TITLES[3][0],
        chapter_title_en=CHAPTER_TITLES[3][1],
        title_vi="Kiểm soát trung tâm & Phát triển quân",
        title_en="Center Control & Piece Development",
        description_vi="Chiếm các ô trung tâm d4, d5, e4, e5 và đưa Mã, Tượng vào cuộc sớm thay vì đi tốt biên.",
        description_en="Contest central squares d4, d5, e4, e5 and develop minor pieces swiftly before launching wing moves.",
        bkt_params=BktParams(pL0=0.35, pT=0.23, pG=0.16, pS=0.13),
        prerequisite_ids=("chess_hanging_piece",),
    ),
    SkillSpec(
        id="chess_king_safety_castling",
        code="CHESS-SK-10",
        tier=3,
        chapter_number=3,
        chapter_title_vi=CHAPTER_TITLES[3][0],
        chapter_title_en=CHAPTER_TITLES[3][1],
        title_vi="An toàn Vua & Nhập thành đúng lúc",
        title_en="King Safety & Timely Castling",
        description_vi="Đưa Vua khỏi cột trung tâm bằng nhập thành sớm và giữ nguyên lớp tốt che chắn phía trước Vua.",
        description_en="Tuck the king away from central open files via timely castling and preserve its pawn shelter.",
        bkt_params=BktParams(pL0=0.30, pT=0.22, pG=0.15, pS=0.14),
        prerequisite_ids=("chess_center_development", "chess_back_rank_mate"),
    ),
    SkillSpec(
        id="chess_remove_defender",
        code="CHESS-SK-11",
        tier=3,
        chapter_number=3,
        chapter_title_vi=CHAPTER_TITLES[3][0],
        chapter_title_en=CHAPTER_TITLES[3][1],
        title_vi="Loại bỏ quân bảo vệ",
        title_en="Removing the Defender",
        description_vi="Tiêu diệt hoặc đánh đuổi quân giữ chốt chặn trước khi thu hoạch quân mục tiêu đang được bảo vệ.",
        description_en="Eliminate or chase away the key guarding piece before capturing the protected target.",
        bkt_params=BktParams(pL0=0.26, pT=0.20, pG=0.14, pS=0.15),
        prerequisite_ids=("chess_knight_fork", "chess_absolute_pin"),
    ),
    SkillSpec(
        id="chess_deflection_decoy",
        code="CHESS-SK-12",
        tier=3,
        chapter_number=3,
        chapter_title_vi=CHAPTER_TITLES[3][0],
        chapter_title_en=CHAPTER_TITLES[3][1],
        title_vi="Đánh lạc hướng & Thu hút quân",
        title_en="Deflection & Decoy",
        description_vi="Dùng đòn ép buộc kéo quân quá tải rời nhiệm vụ phòng thủ hoặc dụ Vua/Hậu vào ô xấu.",
        description_en="Force an overloaded defender off its key post or lure the enemy king/queen onto a fatal square.",
        bkt_params=BktParams(pL0=0.24, pT=0.19, pG=0.13, pS=0.15),
        prerequisite_ids=("chess_remove_defender", "chess_skewer_discovered"),
    ),
    # Chapter 4 (tier 4): Tàn cuộc & Tính biến sâu
    SkillSpec(
        id="chess_passed_pawn_promotion",
        code="CHESS-SK-13",
        tier=4,
        chapter_number=4,
        chapter_title_vi=CHAPTER_TITLES[4][0],
        chapter_title_en=CHAPTER_TITLES[4][1],
        title_vi="Tốt thông & Phong cấp",
        title_en="Passed Pawn & Promotion",
        description_vi="Đẩy và yểm trợ tốt thông tiến tới hàng phong cấp, hoặc dùng quy tắc hình vuông chặn tốt đối phương.",
        description_en="Push and escort a passed pawn toward promotion, or apply the rule of the square to stop enemy pawns.",
        bkt_params=BktParams(pL0=0.25, pT=0.20, pG=0.14, pS=0.14),
        prerequisite_ids=("chess_stalemate_trap", "chess_remove_defender"),
    ),
    SkillSpec(
        id="chess_king_opposition",
        code="CHESS-SK-14",
        tier=4,
        chapter_number=4,
        chapter_title_vi=CHAPTER_TITLES[4][0],
        chapter_title_en=CHAPTER_TITLES[4][1],
        title_vi="Đối vua trong tàn cuộc tốt",
        title_en="King Opposition in Pawn Endgames",
        description_vi="Giành các ô then chốt và thế đối vua trực tiếp/từ xa để dọn đường cho tốt phong cấp.",
        description_en="Seize key squares and direct or distant king opposition to shepherd your pawn to promotion.",
        bkt_params=BktParams(pL0=0.22, pT=0.18, pG=0.13, pS=0.15),
        prerequisite_ids=("chess_passed_pawn_promotion",),
    ),
    SkillSpec(
        id="chess_mate_in_two",
        code="CHESS-SK-15",
        tier=4,
        chapter_number=4,
        chapter_title_vi=CHAPTER_TITLES[4][0],
        chapter_title_en=CHAPTER_TITLES[4][1],
        title_vi="Chiếu hết trong 2 nước",
        title_en="Mate in Two",
        description_vi="Tính trọn vẹn nước đầu (nước chiếu ép hoặc nước yên tĩnh siết lưới) và mọi phương án đáp trả trước khi kết liễu.",
        description_en="Calculate both the forcing or quiet first move and every legal king defense before delivering mate.",
        bkt_params=BktParams(pL0=0.20, pT=0.18, pG=0.12, pS=0.15),
        prerequisite_ids=("chess_back_rank_mate", "chess_deflection_decoy"),
    ),
    SkillSpec(
        id="chess_tactical_sacrifice",
        code="CHESS-SK-16",
        tier=4,
        chapter_number=4,
        chapter_title_vi=CHAPTER_TITLES[4][0],
        chapter_title_en=CHAPTER_TITLES[4][1],
        title_vi="Thí quân chiến thuật mở đường",
        title_en="Tactical Sacrifice",
        description_vi="Kiểm tra biến ép buộc khi hy sinh vật chất để phá vỡ lớp che chắn Vua hoặc mở cột chiếu hết.",
        description_en="Calculate forcing lines when sacrificing material to rip open the king's shelter or clear mating lines.",
        bkt_params=BktParams(pL0=0.18, pT=0.17, pG=0.12, pS=0.16),
        prerequisite_ids=("chess_mate_in_two", "chess_king_safety_castling"),
    ),
)

CONCEPT_SPECS = SKILL_SPECS
SKILL_MAP: dict[str, SkillSpec] = {s.id: s for s in SKILL_SPECS}
CONCEPT_MAP = SKILL_MAP


def validate_dag() -> list[str]:
    """Topological sort (Kahn's algorithm) ensuring 0 cycles and valid references across 16 chess skills."""
    if len(SKILL_SPECS) != 16:
        raise ValueError(f"Expected exactly 16 chess KG skills, found {len(SKILL_SPECS)}")

    in_degree: dict[str, int] = {s.id: 0 for s in SKILL_SPECS}
    children: dict[str, list[str]] = {s.id: [] for s in SKILL_SPECS}

    for s in SKILL_SPECS:
        validate_bkt_params(s.bkt_params)
        for prereq in s.prerequisite_ids:
            if prereq not in SKILL_MAP:
                raise ValueError(f"Unknown prerequisite '{prereq}' on skill '{s.id}'")
            children[prereq].append(s.id)
            in_degree[s.id] += 1

    queue: deque[str] = deque(sid for sid, deg in in_degree.items() if deg == 0)
    topo_order: list[str] = []
    while queue:
        curr = queue.popleft()
        topo_order.append(curr)
        for nxt in children[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)

    if len(topo_order) != len(SKILL_SPECS):
        raise ValueError("Cycle detected in Chess Knowledge Graph DAG!")
    return topo_order


TOPO_ORDER = validate_dag()


def get_concept(skill_id: str) -> SkillSpec:
    if skill_id not in SKILL_MAP:
        raise KeyError(f"Unknown chess KG skill '{skill_id}'")
    return SKILL_MAP[skill_id]


get_skill = get_concept


def get_prerequisite_ids(skill_id: str) -> list[str]:
    return list(get_concept(skill_id).prerequisite_ids)


def get_dependent_ids(skill_id: str) -> list[str]:
    return [s.id for s in SKILL_SPECS if skill_id in s.prerequisite_ids]


def find_weakest_prerequisite(
    skill_id: str,
    active_mastery: dict[str, float],
    threshold: float = ZPD_PREREQ_THRESHOLD,
) -> str | None:
    """Walk upstream prerequisites (nearest first) to suggest a ZPD detour skill if needed."""
    visited: set[str] = set()
    queue: deque[str] = deque(get_prerequisite_ids(skill_id))
    candidates: list[tuple[float, str]] = []

    while queue:
        pid = queue.popleft()
        if pid in visited:
            continue
        visited.add(pid)
        spec = SKILL_MAP[pid]
        p_val = active_mastery.get(pid, spec.bkt_params.pL0)
        if p_val < threshold:
            candidates.append((p_val, pid))
        for grand in spec.prerequisite_ids:
            if grand not in visited:
                queue.append(grand)

    if not candidates:
        return None
    direct = set(get_prerequisite_ids(skill_id))
    candidates.sort(key=lambda item: (0 if item[1] in direct else 1, item[0]))
    return candidates[0][1]


def _build_memory_kg(
    active_mastery: dict[str, float] | None = None,
    attempts_by_skill: dict[str, int] | None = None,
    backend: KgBackend = "memory_fallback",
) -> KgGraph:
    mastery_map = active_mastery or {}
    attempts_map = attempts_by_skill or {}

    resolved_mastery: dict[str, float] = {
        s.id: round(float(mastery_map.get(s.id, s.bkt_params.pL0)), 6)
        for s in SKILL_SPECS
    }

    nodes: list[KgConceptNode] = []
    edges: list[KgEdge] = []

    for s in SKILL_SPECS:
        p_val = resolved_mastery[s.id]
        prereq_vals = [resolved_mastery[pid] for pid in s.prerequisite_ids]
        zpd = classify_zpd_status(p_val, prereq_vals)
        dependents = get_dependent_ids(s.id)

        nodes.append(
            KgConceptNode(
                id=s.id,
                code=s.code,
                tier=s.tier,
                chapterNumber=s.chapter_number,
                chapterTitleVi=s.chapter_title_vi,
                chapterTitleEn=s.chapter_title_en,
                titleVi=s.title_vi,
                titleEn=s.title_en,
                descriptionVi=s.description_vi,
                descriptionEn=s.description_en,
                bktParams=s.bkt_params,
                targetMastery=s.target_mastery,
                pMastery=p_val,
                zpdStatus=zpd,
                prerequisiteIds=list(s.prerequisite_ids),
                dependentIds=dependents,
                attemptsCount=int(attempts_map.get(s.id, 0)),
            )
        )
        for pid in s.prerequisite_ids:
            edges.append(
                KgEdge(
                    fromSkillId=pid,
                    toSkillId=s.id,
                    relation="PREREQUISITE_OF",
                    weight=1.0,
                )
            )

    return KgGraph(backend=backend, nodes=nodes, edges=edges)


_NEO4J_SEEDED_KEYS: set[tuple[str, str]] = set()


def _neo4j_seed_and_query(
    skill_id: str | None = None,
) -> tuple[bool, list[str]]:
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
                    skill_rows = [
                        {
                            "id": s.id,
                            "code": s.code,
                            "tier": s.tier,
                            "chapterNumber": s.chapter_number,
                            "titleVi": s.title_vi,
                            "titleEn": s.title_en,
                        }
                        for s in SKILL_SPECS
                    ]
                    edge_rows = [
                        {"fromId": pid, "toId": s.id}
                        for s in SKILL_SPECS
                        for pid in s.prerequisite_ids
                    ]
                    session.run(
                        """
                        UNWIND $skills AS s
                        MERGE (n:Skill {id: s.id})
                        SET n.code = s.code, n.tier = s.tier, n.chapterNumber = s.chapterNumber,
                            n.titleVi = s.titleVi, n.titleEn = s.titleEn
                        """,
                        skills=skill_rows,
                    )
                    session.run(
                        """
                        UNWIND $edges AS e
                        MATCH (a:Skill {id: e.fromId}), (b:Skill {id: e.toId})
                        MERGE (a)-[r:PREREQUISITE_OF]->(b)
                        SET r.weight = 1.0
                        """,
                        edges=edge_rows,
                    )
                    _NEO4J_SEEDED_KEYS.add(cache_key)
                elif not skill_id:
                    session.run("RETURN 1 AS ok").consume()

                upstream: list[str] = []
                if skill_id:
                    res = session.run(
                        """
                        MATCH (prereq:Skill)-[:PREREQUISITE_OF*1..]->(target:Skill {id: $id})
                        RETURN DISTINCT prereq.id AS pid
                        """,
                        id=skill_id,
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
    attempts_by_skill: dict[str, int] | None = None,
    prefer_neo4j: bool = True,
) -> KgGraph:
    backend: KgBackend = "memory_fallback"
    if prefer_neo4j and os.getenv("NEO4J_URI", "").strip():
        ok, _ = _neo4j_seed_and_query()
        if ok:
            backend = "neo4j"
    return _build_memory_kg(
        active_mastery=active_mastery,
        attempts_by_skill=attempts_by_skill,
        backend=backend,
    )


def query_prerequisite_chain(skill_id: str) -> tuple[list[str], KgBackend]:
    if os.getenv("NEO4J_URI", "").strip():
        ok, upstream = _neo4j_seed_and_query(skill_id=skill_id)
        if ok:
            return upstream, "neo4j"

    visited: set[str] = set()
    order: list[str] = []

    def dfs(sid: str) -> None:
        for pid in get_prerequisite_ids(sid):
            if pid not in visited:
                visited.add(pid)
                order.append(pid)
                dfs(pid)

    dfs(skill_id)
    return order, "memory_fallback"
