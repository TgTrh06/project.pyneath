import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildHeatmapGrid,
  CalendarHeatmap,
  defaultLevelForValue,
  formatDateVn,
  type HeatmapDatum,
} from './CalendarHeatmap';

describe('CalendarHeatmap & grid builder', () => {
  it('builds 12, 16, and 26 week grids ending on today and marks future dates cleanly', () => {
    const data = new Map<string, HeatmapDatum>([
      ['2026-12-10', { date: '2026-12-10', value: 4, detail: '60 phút tập trung' }],
      ['2026-12-14', { date: '2026-12-14', value: 2, detail: '25 phút tập trung' }],
    ]);

    // 2026-12-14 is Monday -> column 0 is Mon..Sun, so Tuesday..Sunday (6 cells) are future
    const grid16 = buildHeatmapGrid('2026-12-14', 16, data, () => 'Chưa có phiên', undefined, 4);
    expect(grid16.columns).toHaveLength(16);
    expect(grid16.columns[0]).toHaveLength(7);
    const lastCol = grid16.columns[15];
    expect(lastCol[0].date).toBe('2026-12-14');
    expect(lastCol[0].isToday).toBe(true);
    expect(lastCol[0].isFuture).toBe(false);
    expect(lastCol[0].level).toBe(2);
    expect(lastCol[1].isFuture).toBe(true);

    const grid12 = buildHeatmapGrid('2026-12-14', 12, data, () => 'Chưa có phiên');
    expect(grid12.columns).toHaveLength(12);

    const grid26 = buildHeatmapGrid('2026-12-14', 26, data, () => 'Chưa có phiên');
    expect(grid26.columns).toHaveLength(26);
    expect(grid26.monthLabels.length).toBeGreaterThanOrEqual(4);
  });

  it('maps values across levels 0..4 and formats Vietnamese dates cleanly', () => {
    expect(defaultLevelForValue(0, 4)).toBe(0);
    expect(defaultLevelForValue(1, 4)).toBe(1);
    expect(defaultLevelForValue(2, 4)).toBe(2);
    expect(defaultLevelForValue(3, 4)).toBe(3);
    expect(defaultLevelForValue(4, 4)).toBe(4);
    expect(formatDateVn('2026-12-14')).toBe('14/12/2026');
  });

  it('renders accessible CalendarHeatmap markup with range tabs, detail status bar, and legend', () => {
    const html = renderToStaticMarkup(
      <CalendarHeatmap
        title="Nhịp duy trì thói quen"
        todayKey="2026-12-14"
        data={[{ date: '2026-12-14', value: 2, detail: 'Hoàn thành 2/2 thói quen' }]}
        emptyDetailForDate={() => 'Hoàn thành 0/2 thói quen'}
      />,
    );

    expect(html).toContain('Nhịp duy trì thói quen');
    expect(html).toContain('12 tuần');
    expect(html).toContain('16 tuần');
    expect(html).toContain('6 tháng');
    expect(html).toContain('14/12/2026');
    expect(html).toContain('Hoàn thành 2/2 thói quen');
    expect(html).toContain('data-level="2"');
    expect(html).toContain('heatmap-cell-anchor');
    expect(html).toContain('aria-label="14/12/2026: Hoàn thành 2/2 thói quen"');
  });
});
