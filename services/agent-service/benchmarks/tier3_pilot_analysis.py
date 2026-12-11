from __future__ import annotations

import argparse
import csv
import json
import math
import statistics
from pathlib import Path
from typing import Any

T_CRIT_95: dict[int, float] = {
    1: 12.706,
    2: 4.303,
    3: 3.182,
    4: 2.776,
    5: 2.571,
    6: 2.447,
    7: 2.365,
    8: 2.306,
    9: 2.262,
    10: 2.228,
    11: 2.201,
    12: 2.179,
    13: 2.160,
    14: 2.145,
    15: 2.131,
    16: 2.120,
    17: 2.110,
    18: 2.101,
    19: 2.093,
    20: 2.086,
    21: 2.080,
    22: 2.074,
    23: 2.069,
    24: 2.064,
    25: 2.060,
    26: 2.056,
    27: 2.052,
    28: 2.048,
    29: 2.045,
    30: 2.042,
}

TLX_SUBSCALES: tuple[str, ...] = (
    "mentalDemand",
    "physicalDemand",
    "temporalDemand",
    "performance",
    "effort",
    "frustration",
)


def compute_sus_score(answers: list[int]) -> float:
    total = sum((v - 1) if idx % 2 == 0 else (5 - v) for idx, v in enumerate(answers))
    return round(total * 2.5, 2)


def sus_acceptability_tier(mean_sus: float) -> str:
    if mean_sus >= 80.3:
        return "Excellent"
    if mean_sus >= 68.0:
        return "Good"
    if mean_sus >= 51.0:
        return "OK"
    return "Needs Improvement"


def _percentile(sorted_vals: list[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    pos = (len(sorted_vals) - 1) * p
    low = math.floor(pos)
    high = math.ceil(pos)
    if low == high:
        return sorted_vals[low]
    return sorted_vals[low] * (high - pos) + sorted_vals[high] * (pos - low)


def summarize_metric(values: list[float]) -> dict[str, float | int]:
    n = len(values)
    if n == 0:
        return {"n": 0, "mean": 0.0, "sd": 0.0, "median": 0.0, "iqr": 0.0, "ci95_low": 0.0, "ci95_high": 0.0}
    mean_v = statistics.mean(values)
    sd_v = statistics.stdev(values) if n > 1 else 0.0
    sorted_vals = sorted(values)
    med_v = statistics.median(sorted_vals)
    q1 = _percentile(sorted_vals, 0.25)
    q3 = _percentile(sorted_vals, 0.75)
    t_val = T_CRIT_95.get(n - 1, 1.96) if n > 1 else 0.0
    margin = t_val * (sd_v / math.sqrt(n)) if n > 1 else 0.0
    return {
        "n": n,
        "mean": round(mean_v, 2),
        "sd": round(sd_v, 2),
        "median": round(med_v, 2),
        "iqr": round(q3 - q1, 2),
        "ci95_low": round(mean_v - margin, 2),
        "ci95_high": round(mean_v + margin, 2),
    }


def cronbach_alpha_sus(answer_rows: list[list[int]]) -> float | None:
    if len(answer_rows) < 2 or any(len(row) != 10 for row in answer_rows):
        return None
    aligned = [[(row[i] - 1) if i % 2 == 0 else (5 - row[i]) for i in range(10)] for row in answer_rows]
    k = 10
    item_vars = [statistics.variance([row[i] for row in aligned]) for i in range(k)]
    total_scores = [sum(row) for row in aligned]
    total_var = statistics.variance(total_scores)
    if total_var <= 1e-12:
        return 0.0
    alpha = (k / (k - 1)) * (1.0 - sum(item_vars) / total_var)
    return round(max(-1.0, min(1.0, alpha)), 4)


def analyze_pilot_records(rows: list[dict[str, Any]]) -> dict[str, Any]:
    sus_scores: list[float] = []
    sus_item_matrix: list[list[int]] = []
    tlx_scores: list[float] = []
    subscales: dict[str, list[float]] = {key: [] for key in TLX_SUBSCALES}
    accept_rates: list[float] = []
    undo_rates: list[float] = []
    pomodoros: list[float] = []
    time_saved: list[float] = []
    role_counts: dict[str, int] = {}

    for row in rows:
        role = str(row.get("role", "other"))
        role_counts[role] = role_counts.get(role, 0) + 1

        answers = row.get("susAnswers")
        if isinstance(answers, list) and len(answers) == 10:
            int_answers = [int(x) for x in answers]
            sus_item_matrix.append(int_answers)
            sus_scores.append(compute_sus_score(int_answers))
        elif "susScore" in row:
            sus_scores.append(float(row["susScore"]))

        tlx = row.get("nasaTlx")
        if isinstance(tlx, dict):
            sub_vals = [float(tlx.get(key, 0.0)) for key in TLX_SUBSCALES]
            for key, val in zip(TLX_SUBSCALES, sub_vals):
                subscales[key].append(val)
            tlx_scores.append(sum(sub_vals) / 6.0)
        elif "tlxWorkloadScore" in row:
            tlx_scores.append(float(row["tlxWorkloadScore"]))

        telemetry = row.get("telemetry", {})
        if isinstance(telemetry, dict):
            accept_rates.append(float(telemetry.get("planAcceptanceRatePct", 0.0)))
            undo_rates.append(float(telemetry.get("undoRatePct", 0.0)))
            pomodoros.append(float(telemetry.get("completedPomodoros", 0.0)))

        time_saved.append(float(row.get("perceivedTimeSavedMinutes", 0.0)))

    sus_summary = summarize_metric(sus_scores)
    return {
        "participantCount": len(rows),
        "roleBreakdown": role_counts,
        "sus": {
            **sus_summary,
            "acceptability": sus_acceptability_tier(float(sus_summary["mean"])),
            "cronbachAlpha": cronbach_alpha_sus(sus_item_matrix),
        },
        "nasaTlxOverall": summarize_metric(tlx_scores),
        "nasaTlxSubscales": {key: summarize_metric(vals) for key, vals in subscales.items()},
        "behavioral": {
            "planAcceptanceRatePct": summarize_metric(accept_rates),
            "undoRatePct": summarize_metric(undo_rates),
            "completedPomodoros": summarize_metric(pomodoros),
            "perceivedTimeSavedMinutes": summarize_metric(time_saved),
        },
    }


def format_tier3_markdown(summary: dict[str, Any]) -> str:
    sus = summary["sus"]
    tlx = summary["nasaTlxOverall"]
    beh = summary["behavioral"]

    lines = [
        "# Kết quả Thực nghiệm Tầng 3 — Pilot Usability Study",
        "",
        f"- **Số người tham gia:** `n = {summary['participantCount']}` ({summary['roleBreakdown']})",
        f"- **SUS Score:** **{sus['mean']} ± {sus['sd']}** (Median {sus['median']}, IQR {sus['iqr']}, 95% CI [{sus['ci95_low']}, {sus['ci95_high']}], Mức: **{sus['acceptability']}**, Cronbach's α = `{sus['cronbachAlpha']}`)",
        f"- **Raw NASA-TLX Workload:** **{tlx['mean']} ± {tlx['sd']}** (95% CI [{tlx['ci95_low']}, {tlx['ci95_high']}])",
        "",
        "## Chỉ số hành vi & 6 chiều NASA-TLX",
        "",
        "| Chỉ số | Mean ± SD | Median (IQR) | 95% CI |",
        "| --- | ---: | ---: | ---: |",
        f"| Plan Acceptance Rate (%) | {beh['planAcceptanceRatePct']['mean']} ± {beh['planAcceptanceRatePct']['sd']} | {beh['planAcceptanceRatePct']['median']} ({beh['planAcceptanceRatePct']['iqr']}) | [{beh['planAcceptanceRatePct']['ci95_low']}, {beh['planAcceptanceRatePct']['ci95_high']}] |",
        f"| Undo Rate (%) | {beh['undoRatePct']['mean']} ± {beh['undoRatePct']['sd']} | {beh['undoRatePct']['median']} ({beh['undoRatePct']['iqr']}) | [{beh['undoRatePct']['ci95_low']}, {beh['undoRatePct']['ci95_high']}] |",
        f"| Completed Pomodoros | {beh['completedPomodoros']['mean']} ± {beh['completedPomodoros']['sd']} | {beh['completedPomodoros']['median']} ({beh['completedPomodoros']['iqr']}) | [{beh['completedPomodoros']['ci95_low']}, {beh['completedPomodoros']['ci95_high']}] |",
        f"| Time Saved / Week (min) | {beh['perceivedTimeSavedMinutes']['mean']} ± {beh['perceivedTimeSavedMinutes']['sd']} | {beh['perceivedTimeSavedMinutes']['median']} ({beh['perceivedTimeSavedMinutes']['iqr']}) | [{beh['perceivedTimeSavedMinutes']['ci95_low']}, {beh['perceivedTimeSavedMinutes']['ci95_high']}] |",
    ]

    for key, stats in summary["nasaTlxSubscales"].items():
        lines.append(
            f"| NASA-TLX: `{key}` | {stats['mean']} ± {stats['sd']} | {stats['median']} ({stats['iqr']}) | [{stats['ci95_low']}, {stats['ci95_high']}] |"
        )
    lines.append("")
    return "\n".join(lines)


def synthetic_pilot_cohort() -> list[dict[str, Any]]:
    sample_sus = [
        [4, 2, 5, 2, 5, 2, 4, 2, 4, 2],
        [5, 1, 4, 2, 4, 2, 5, 1, 4, 2],
        [4, 2, 4, 2, 4, 1, 4, 2, 4, 3],
        [4, 1, 5, 2, 5, 2, 5, 2, 5, 2],
        [4, 2, 4, 3, 4, 2, 4, 2, 4, 2],
        [5, 2, 5, 1, 5, 2, 4, 1, 5, 2],
        [4, 2, 4, 2, 4, 2, 4, 2, 3, 2],
        [4, 1, 4, 2, 5, 2, 5, 2, 4, 2],
        [5, 2, 4, 2, 4, 2, 4, 2, 4, 1],
        [4, 2, 5, 2, 4, 1, 4, 2, 4, 2],
    ]
    rows: list[dict[str, Any]] = []
    for idx, sus in enumerate(sample_sus):
        rows.append(
            {
                "participantCode": f"P-SYNTH-{idx + 1:02d}",
                "role": "student" if idx < 6 else "developer",
                "susAnswers": sus,
                "susScore": compute_sus_score(sus),
                "nasaTlx": {
                    "mentalDemand": 28 + (idx % 4) * 5,
                    "physicalDemand": 10 + (idx % 2) * 5,
                    "temporalDemand": 25 + (idx % 3) * 5,
                    "performance": 20 + (idx % 3) * 5,
                    "effort": 30 + (idx % 4) * 5,
                    "frustration": 15 + (idx % 3) * 5,
                },
                "perceivedTimeSavedMinutes": 35 + idx * 3,
                "telemetry": {
                    "planAcceptanceRatePct": 78.0 + (idx % 5) * 4.5,
                    "undoRatePct": 5.0 + (idx % 3) * 4.0,
                    "completedPomodoros": 5 + (idx % 4),
                    "meanInterruptionCount": 0.4 + (idx % 3) * 0.3,
                },
            }
        )
    return rows


def load_rows_from_path(input_path: Path) -> list[dict[str, Any]]:
    if input_path.suffix.lower() == ".csv":
        rows: list[dict[str, Any]] = []
        with input_path.open("r", encoding="utf-8", newline="") as fh:
            for item in csv.DictReader(fh):
                rows.append(
                    {
                        "participantCode": item["participantCode"],
                        "role": item["role"],
                        "susScore": float(item["susScore"]),
                        "nasaTlx": {k: int(item[k]) for k in TLX_SUBSCALES},
                        "perceivedTimeSavedMinutes": int(item["perceivedTimeSavedMinutes"]),
                        "telemetry": {
                            "planAcceptanceRatePct": float(item["planAcceptanceRatePct"]),
                            "undoRatePct": float(item["undoRatePct"]),
                            "completedPomodoros": int(item["completedPomodoros"]),
                            "meanInterruptionCount": float(item["meanInterruptionCount"]),
                        },
                    }
                )
        return rows

    payload = json.loads(input_path.read_text(encoding="utf-8"))
    if isinstance(payload, dict) and isinstance(payload.get("rows"), list):
        return payload["rows"]
    if isinstance(payload, list):
        return payload
    raise ValueError("Unsupported JSON structure: expected list or {rows: [...]}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze Pyneath Tier 3 Pilot SUS & NASA-TLX data.")
    parser.add_argument("--input", type=Path, help="Path to exported JSON or CSV from /api/v1/me/pilot/export")
    parser.add_argument("--verify-synthetic", action="store_true", help="Run self-check on a 10-participant synthetic cohort")
    parser.add_argument("--output-md", type=Path, help="Optional output markdown report path")
    parser.add_argument("--output-json", type=Path, help="Optional output JSON summary path")
    args = parser.parse_args()

    if args.verify_synthetic:
        rows = synthetic_pilot_cohort()
    elif args.input:
        rows = load_rows_from_path(args.input)
    else:
        raise SystemExit("Provide either --input <file> or --verify-synthetic.")

    summary = analyze_pilot_records(rows)
    markdown = format_tier3_markdown(summary)

    if args.output_md:
        args.output_md.parent.mkdir(parents=True, exist_ok=True)
        args.output_md.write_text(markdown, encoding="utf-8")
    if args.output_json:
        args.output_json.parent.mkdir(parents=True, exist_ok=True)
        args.output_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    print(markdown)


if __name__ == "__main__":
    main()
