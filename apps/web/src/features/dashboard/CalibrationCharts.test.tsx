import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PomodoroTelemetry } from '@pyneath/contracts';
import { CalibrationCharts, computeCalibrationSummary } from './CalibrationCharts';

const makeRow = (
  idx: number,
  overrides: Partial<PomodoroTelemetry> = {},
): PomodoroTelemetry => ({
  id: `00000000-0000-4000-8000-0000000001${String(idx).padStart(2, '0')}`,
  sessionId: null,
  taskId: null,
  category: 'coding',
  plannedMinutes: 25,
  actualFocusSeconds: 2400, // 40m = 1.6x planned
  interruptionCount: 1,
  completed: true,
  startedAt: '2026-12-10T09:15:00.000Z',
  handoverNote: null,
  recordedAt: '2026-12-10T09:55:00.000Z',
  ...overrides,
});

describe('CalibrationCharts & Empirical Bayes analytics', () => {
  it('handles cold-start telemetry safely and exposes accessible data tables', () => {
    const cold = computeCalibrationSummary([]);
    expect(cold.rawMape).toBeNull();
    expect(cold.bayesMape).toBeNull();
    expect(cold.avgMultiplier).toBe(1.15);

    const html = renderToStaticMarkup(<CalibrationCharts telemetry={[]} />);
    expect(html).toContain('Cold-start');
    expect(html).toContain('Ước lượng vs Hiệu chỉnh Bayes vs Thực tế');
    expect(html).toContain('Xem bảng số liệu theo nhóm việc');
    expect(html).toContain('Xem bảng hồ sơ năng lượng theo giờ');
  });

  it('reduces MAPE after Empirical Bayes shrinkage on underestimated Pomodoro telemetry', () => {
    const telemetry = Array.from({ length: 8 }, (_, idx) => makeRow(idx, { interruptionCount: 0 }));
    const summary = computeCalibrationSummary(telemetry);

    expect(summary.rawMape).not.toBeNull();
    expect(summary.bayesMape).not.toBeNull();
    expect(summary.bayesMape!).toBeLessThan(summary.rawMape!);
    expect(summary.completionRate).toBe(100);
    expect(summary.peakHour).toBe(9);

    const html = renderToStaticMarkup(<CalibrationCharts telemetry={telemetry} />);
    expect(html).toContain(`${summary.bayesMape}%`);
    expect(html).toContain('09:00');
    expect(html).toContain('<svg');
  });
});
