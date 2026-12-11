from __future__ import annotations

import json
import math
import re
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable

from app.contracts import AgentRagChunkInput, AgentWorkspaceSnapshot, ProjectDto
from app.langgraph_workflow import execute_agent_graph


DATASET_PATH = Path(__file__).resolve().parent / "datasets" / "vn_academic_specs.json"
TOKEN_RE = re.compile(r"[0-9a-zA-ZÀ-ỹ_]+", re.UNICODE)


def tokenize(text: str) -> list[str]:
    return [t.lower() for t in TOKEN_RE.findall(text)]


def char_ngram_vec(text: str, n: int = 4) -> dict[str, float]:
    """Subword character n-gram embedding proxy capturing morphological/phrase similarity without TF word boosts."""
    norm = re.sub(r"\s+", " ", text.lower().strip())
    if len(norm) < n:
        return {norm: 1.0} if norm else {}
    counts: dict[str, float] = {}
    for i in range(len(norm) - n + 1):
        gram = norm[i : i + n]
        counts[gram] = counts.get(gram, 0.0) + 1.0
    return counts


def cosine_sim(a: dict[str, float], b: dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    dot = sum(val * b.get(k, 0.0) for k, val in a.items())
    if dot <= 0.0:
        return 0.0
    na = math.sqrt(sum(v * v for v in a.values()))
    nb = math.sqrt(sum(v * v for v in b.values()))
    return dot / (na * nb) if na > 0 and nb > 0 else 0.0


def rank_bm25(query: str, docs: list[str], k1: float = 1.5, b: float = 0.75) -> list[int]:
    q_tokens = tokenize(query)
    doc_tokens = [tokenize(d) for d in docs]
    n_docs = len(docs)
    avgdl = sum(len(dt) for dt in doc_tokens) / max(1, n_docs)

    df: dict[str, int] = {}
    for dt in doc_tokens:
        for tok in set(dt):
            df[tok] = df.get(tok, 0) + 1

    scores: list[tuple[float, int]] = []
    for idx, dt in enumerate(doc_tokens):
        dl = len(dt)
        tf: dict[str, int] = {}
        for tok in dt:
            tf[tok] = tf.get(tok, 0) + 1
        score = 0.0
        for q in q_tokens:
            if q not in tf:
                continue
            n_q = df.get(q, 0)
            idf = math.log((n_docs - n_q + 0.5) / (n_q + 0.5) + 1.0)
            freq = tf[q]
            denom = freq + k1 * (1.0 - b + b * (dl / max(1.0, avgdl)))
            score += idf * ((freq * (k1 + 1.0)) / max(1e-9, denom))
        scores.append((score, idx))

    scores.sort(key=lambda item: (-item[0], item[1]))
    return [idx for _, idx in scores]


def rank_dense(query: str, docs: list[str]) -> list[int]:
    qv = char_ngram_vec(query)
    scored = [(cosine_sim(qv, char_ngram_vec(doc)), idx) for idx, doc in enumerate(docs)]
    scored.sort(key=lambda item: (-item[0], item[1]))
    return [idx for _, idx in scored]


def rank_hybrid_rrf(dense_order: list[int], sparse_order: list[int], k: int = 60) -> list[int]:
    rrf: dict[int, float] = {}
    for rank, doc_idx in enumerate(dense_order):
        rrf[doc_idx] = rrf.get(doc_idx, 0.0) + 1.0 / (k + rank + 1)
    for rank, doc_idx in enumerate(sparse_order):
        rrf[doc_idx] = rrf.get(doc_idx, 0.0) + 1.0 / (k + rank + 1)
    return [idx for idx, _ in sorted(rrf.items(), key=lambda item: (-item[1], item[0]))]


def _recall_at_k(ranked: Iterable[int], relevant: set[int], k: int = 5) -> float:
    if not relevant:
        return 0.0
    hits = len(set(list(ranked)[:k]) & relevant)
    return hits / len(relevant)


def _mrr(ranked: Iterable[int], relevant: set[int]) -> float:
    for rank, idx in enumerate(ranked, start=1):
        if idx in relevant:
            return 1.0 / rank
    return 0.0


@dataclass(frozen=True)
class RetrievalMethodMetrics:
    method: str
    recall_at_5: float
    mrr: float
    mean_query_ms: float


@dataclass(frozen=True)
class RagDagBenchmarkReport:
    document_count: int
    total_chunks: int
    query_count: int
    retrieval: list[RetrievalMethodMetrics]
    dag_validity_rate: float
    requirement_coverage: float


def run_rag_dag_benchmark(dataset_path: Path = DATASET_PATH) -> RagDagBenchmarkReport:
    specs = json.loads(dataset_path.read_text(encoding="utf-8"))

    dense_recalls: list[float] = []
    dense_mrrs: list[float] = []
    dense_ms: list[float] = []

    sparse_recalls: list[float] = []
    sparse_mrrs: list[float] = []
    sparse_ms: list[float] = []

    hybrid_recalls: list[float] = []
    hybrid_mrrs: list[float] = []
    hybrid_ms: list[float] = []

    dag_valid_count = 0
    coverages: list[float] = []
    total_chunks = 0
    total_queries = 0

    for doc_idx, spec in enumerate(specs):
        chunks: list[str] = spec["chunks"]
        total_chunks += len(chunks)

        for q in spec["queries"]:
            total_queries += 1
            relevant = set(q["relevant_chunk_indices"])

            t0 = time.perf_counter()
            d_rank = rank_dense(q["text"], chunks)
            dense_ms.append((time.perf_counter() - t0) * 1000)

            t1 = time.perf_counter()
            s_rank = rank_bm25(q["text"], chunks)
            sparse_ms.append((time.perf_counter() - t1) * 1000)

            t2 = time.perf_counter()
            h_rank = rank_hybrid_rrf(rank_dense(q["text"], chunks), rank_bm25(q["text"], chunks), k=60)
            hybrid_ms.append((time.perf_counter() - t2) * 1000)

            dense_recalls.append(_recall_at_k(d_rank, relevant, k=5))
            dense_mrrs.append(_mrr(d_rank, relevant))

            sparse_recalls.append(_recall_at_k(s_rank, relevant, k=5))
            sparse_mrrs.append(_mrr(s_rank, relevant))

            hybrid_recalls.append(_recall_at_k(h_rank, relevant, k=5))
            hybrid_mrrs.append(_mrr(h_rank, relevant))

        # Run LangGraph DAG decomposition on top-3 fused chunks of the primary query
        primary_query = spec["queries"][0]["text"]
        top_indices = rank_hybrid_rrf(
            rank_dense(primary_query, chunks),
            rank_bm25(primary_query, chunks),
            k=60,
        )[:3]
        rag_inputs = [
            AgentRagChunkInput(
                documentId=f"00000000-0000-4000-8000-{doc_idx + 1:012d}",
                title=f"{spec['title']} (Đoạn {c_idx + 1})",
                content=chunks[c_idx],
                score=1.0 / (rank_pos + 1),
            )
            for rank_pos, c_idx in enumerate(top_indices)
        ]

        proj_id = f"00000000-0000-4000-9000-{doc_idx + 1:012d}"
        snapshot = AgentWorkspaceSnapshot(
            accountId="00000000-0000-4000-8000-000000000001",
            projectId=proj_id,
            userPrompt=f"Phân rã tài liệu {spec['title']} thành Task DAG khả thi",
            horizonStart="2026-12-10T08:00:00Z",
            horizonEnd="2026-12-10T18:00:00Z",
            projects=[
                ProjectDto(
                    id=proj_id,
                    title=spec["title"],
                    goal=spec["domain"],
                    deadline=None,
                    status="active",
                    createdAt="2026-12-10T00:00:00Z",
                    updatedAt="2026-12-10T00:00:00Z",
                )
            ],
            tasks=[],
            scheduleBlocks=[],
            habitSlots=[],
            telemetry=[],
            ragChunks=rag_inputs,
        )

        resp = execute_agent_graph(snapshot)
        if resp.plan.criticPassed and len(resp.plan.tasksToUpsert) > 0:
            dag_valid_count += 1

        combined_plan_text = (
            resp.plan.summaryMarkdown
            + " "
            + " ".join(f"{t.title} {t.description or ''}" for t in resp.plan.tasksToUpsert)
        ).lower()
        deliverables: list[str] = spec["expected_deliverables"]
        matched = sum(1 for kw in deliverables if kw.lower() in combined_plan_text)
        coverages.append(matched / max(1, len(deliverables)))

    retrieval = [
        RetrievalMethodMetrics(
            method="Sparse-only (BM25 / FTS)",
            recall_at_5=round(sum(sparse_recalls) / len(sparse_recalls) * 100, 2),
            mrr=round(sum(sparse_mrrs) / len(sparse_mrrs), 4),
            mean_query_ms=round(sum(sparse_ms) / len(sparse_ms), 3),
        ),
        RetrievalMethodMetrics(
            method="Dense-only (Cosine Vector)",
            recall_at_5=round(sum(dense_recalls) / len(dense_recalls) * 100, 2),
            mrr=round(sum(dense_mrrs) / len(dense_mrrs), 4),
            mean_query_ms=round(sum(dense_ms) / len(dense_ms), 3),
        ),
        RetrievalMethodMetrics(
            method="Hybrid RRF (k=60)",
            recall_at_5=round(sum(hybrid_recalls) / len(hybrid_recalls) * 100, 2),
            mrr=round(sum(hybrid_mrrs) / len(hybrid_mrrs), 4),
            mean_query_ms=round(sum(hybrid_ms) / len(hybrid_ms), 3),
        ),
    ]

    return RagDagBenchmarkReport(
        document_count=len(specs),
        total_chunks=total_chunks,
        query_count=total_queries,
        retrieval=retrieval,
        dag_validity_rate=round((dag_valid_count / len(specs)) * 100, 2),
        requirement_coverage=round((sum(coverages) / len(coverages)) * 100, 2),
    )


if __name__ == "__main__":
    report = run_rag_dag_benchmark()
    print(json.dumps(asdict(report), ensure_ascii=False, indent=2))
