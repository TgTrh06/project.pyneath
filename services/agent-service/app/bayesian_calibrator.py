from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timezone
from .contracts import PomodoroAdvice, PomodoroTelemetryDto, TaskCategory

CATEGORIES: tuple[TaskCategory, ...] = ("coding", "reading", "writing", "deep_work", "admin")
PRIOR_MU_0 = 1.15
PRIOR_TAU_0 = 3.0
INTERRUPTION_ALPHA = 0.08
MAX_INTERRUPTION_FACTOR = 1.5
ENERGY_KAPPA_0 = 2.0

DEFAULT_CIRCADIAN_ENERGY: dict[int, float] = {
    **{h: 0.20 for h in range(0, 7)},
    7: 0.50,
    **{h: 0.85 for h in range(8, 12)},
    12: 0.50,
    13: 0.50,
    **{h: 0.78 for h in range(14, 17)},
    17: 0.65,
    18: 0.65,
    **{h: 0.70 for h in range(19, 22)},
    22: 0.50,
    23: 0.20,
}


def _parse_utc(iso: str) -> datetime:
    dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@dataclass(frozen=True)
class CategoryCalibration:
    category: TaskCategory
    sample_count: int
    posterior_multiplier: float
    interruption_factor: float
    effective_multiplier: float


class EmpiricalBayesCalibrator:
    """Empirical Bayes shrinkage calibrator for task duration and hourly circadian energy."""

    def __init__(self, telemetry: list[PomodoroTelemetryDto]) -> None:
        self._telemetry = telemetry
        self.category_stats: dict[TaskCategory, CategoryCalibration] = self._fit_categories(telemetry)
        self.hourly_energy: dict[int, float] = self._fit_hourly_energy(telemetry)

    def _fit_categories(self, telemetry: list[PomodoroTelemetryDto]) -> dict[TaskCategory, CategoryCalibration]:
        ratios: dict[TaskCategory, list[float]] = {cat: [] for cat in CATEGORIES}
        interruptions: dict[TaskCategory, list[int]] = {cat: [] for cat in CATEGORIES}

        for row in telemetry:
            interruptions[row.category].append(row.interruptionCount)
            # Right-censoring guard: ignore incomplete sessions ended before plannedMinutes.
            if row.plannedMinutes >= 1 and (row.completed or row.actualFocusSeconds >= row.plannedMinutes * 60):
                ratio = (row.actualFocusSeconds / 60.0) / float(row.plannedMinutes)
                ratios[row.category].append(min(3.5, max(0.4, ratio)))

        result: dict[TaskCategory, CategoryCalibration] = {}
        for cat in CATEGORIES:
            cat_ratios = ratios[cat]
            n_c = len(cat_ratios)
            mean_r = sum(cat_ratios) / n_c if n_c > 0 else PRIOR_MU_0
            mu_hat = (n_c * mean_r + PRIOR_TAU_0 * PRIOR_MU_0) / (n_c + PRIOR_TAU_0)

            cat_ints = interruptions[cat]
            mean_int = sum(cat_ints) / len(cat_ints) if cat_ints else 0.0
            phi_int = min(MAX_INTERRUPTION_FACTOR, 1.0 + INTERRUPTION_ALPHA * mean_int)

            result[cat] = CategoryCalibration(
                category=cat,
                sample_count=n_c,
                posterior_multiplier=round(mu_hat, 4),
                interruption_factor=round(phi_int, 4),
                effective_multiplier=round(mu_hat * phi_int, 4),
            )
        return result

    def _fit_hourly_energy(self, telemetry: list[PomodoroTelemetryDto]) -> dict[int, float]:
        hourly_scores: dict[int, list[float]] = {h: [] for h in range(24)}
        for row in telemetry:
            hour = _parse_utc(row.startedAt).hour
            score = max(0.4, 1.0 - 0.15 * row.interruptionCount) if row.completed else 0.2
            hourly_scores[hour].append(score)

        energy: dict[int, float] = {}
        for h in range(24):
            scores = hourly_scores[h]
            m_h = len(scores)
            mean_s = sum(scores) / m_h if m_h > 0 else DEFAULT_CIRCADIAN_ENERGY[h]
            posterior = (m_h * mean_s + ENERGY_KAPPA_0 * DEFAULT_CIRCADIAN_ENERGY[h]) / (m_h + ENERGY_KAPPA_0)
            energy[h] = round(min(1.0, max(0.1, posterior)), 4)
        return energy

    def calibrate_minutes(self, estimated_minutes: int, category: TaskCategory) -> int:
        stats = self.category_stats[category]
        calibrated = math.ceil(estimated_minutes * stats.posterior_multiplier * stats.interruption_factor)
        return min(600, max(5, calibrated))

    def recommended_pomodoro(self) -> PomodoroAdvice:
        total = len(self._telemetry)
        if total < 3:
            return PomodoroAdvice(
                recommendedWorkMinutes=25,
                recommendedBreakMinutes=5,
                note=(
                    f"Chế độ chuẩn 25/5 phút (sẽ tự điều chỉnh theo tốc độ thật sau vài phiên tập trung đầu tiên; "
                    f"hiện có {total} phiên)."
                ),
            )

        completion_rate = sum(1 for t in self._telemetry if t.completed) / total
        mean_ints = sum(t.interruptionCount for t in self._telemetry) / total

        if completion_rate < 0.60 or mean_ints >= 2.0:
            return PomodoroAdvice(
                recommendedWorkMinutes=20,
                recommendedBreakMinutes=5,
                note=(
                    f"Phát hiện tỉ lệ hoàn thành {completion_rate:.0%} và trung bình {mean_ints:.1f} gián đoạn/phiên; "
                    "rút ngắn nhịp Pomodoro xuống 20/5 phút để dễ giữ tập trung."
                ),
            )
        if completion_rate >= 0.85 and mean_ints <= 0.5:
            return PomodoroAdvice(
                recommendedWorkMinutes=50,
                recommendedBreakMinutes=10,
                note=(
                    f"Độ ổn định cao ({completion_rate:.0%} hoàn thành, {mean_ints:.1f} gián đoạn/phiên); "
                    "đề xuất khối Deep Work 50/10 phút."
                ),
            )
        return PomodoroAdvice(
            recommendedWorkMinutes=25,
            recommendedBreakMinutes=5,
            note=(
                f"Nhịp ổn định ({completion_rate:.0%} hoàn thành, {mean_ints:.1f} gián đoạn/phiên); "
                "duy trì chu kỳ 25/5 phút."
            ),
        )
