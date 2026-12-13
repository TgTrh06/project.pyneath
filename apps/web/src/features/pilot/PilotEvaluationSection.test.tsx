import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { computeRawTlxScore, computeSusScore } from '@pyneath/contracts';
import { DemoSeedCard } from './DemoSeedCard';
import { PilotEvaluationSection } from './PilotEvaluationSection';

describe('Pilot UI & scoring contracts', () => {
  it('computes Brooke SUS and Raw NASA-TLX accurately', () => {
    expect(computeSusScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(computeSusScore([4, 2, 4, 2, 5, 2, 4, 2, 4, 2])).toBe(77.5);
    expect(
      computeRawTlxScore({
        mentalDemand: 30,
        physicalDemand: 10,
        temporalDemand: 25,
        performance: 20,
        effort: 30,
        frustration: 15,
      }),
    ).toBe(21.67);
  });

  it('renders accessible DemoSeedCard and PilotEvaluationSection markup', () => {
    const seedHtml = renderToStaticMarkup(<DemoSeedCard />);
    expect(seedHtml).toContain('Khởi tạo dữ liệu làm việc');

    const evalHtml = renderToStaticMarkup(<PilotEvaluationSection />);
    expect(evalHtml).toContain('Phiếu khảo sát SUS');
    expect(evalHtml).toContain('Thang đo khả dụng hệ thống SUS');
    expect(evalHtml).toContain('Thang đo tải nhận thức Raw NASA-TLX');
    expect(evalHtml).toContain('Xuất JSON nghiên cứu');
    expect(evalHtml).toContain('Xuất CSV nghiên cứu');
  });
});
