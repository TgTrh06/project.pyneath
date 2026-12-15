import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TaskNode } from '@pyneath/contracts';
import { computeTopologicalLayers, TaskDagCanvas } from './TaskDagCanvas';

const makeTask = (id: string, title: string, deps: string[] = []): TaskNode => ({
  id,
  projectId: '00000000-0000-4000-8000-000000000010',
  title,
  description: null,
  category: 'coding',
  cognitiveLoad: 2,
  estimatedMinutes: 25,
  calibratedMinutes: 35,
  priority: 'high',
  status: 'todo',
  deadline: null,
  dependsOnTaskIds: deps,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
});

describe('TaskDagCanvas', () => {
  it('renders an empty-state callout when there are no tasks', () => {
    const html = renderToStaticMarkup(<TaskDagCanvas tasks={[]} />);
    expect(html).toContain('Chưa có công việc nào trong sơ đồ thứ tự');
  });

  it('computes topological layers and renders SVG Bezier edges with Bayesian calibrated durations', () => {
    const t1 = makeTask('00000000-0000-4000-8000-000000000001', 'Đọc tài liệu spec', []);
    const t2 = makeTask('00000000-0000-4000-8000-000000000002', 'Cài đặt DAG Solver', [t1.id]);
    const t3 = makeTask('00000000-0000-4000-8000-000000000003', 'Viết test tích hợp', [t2.id]);

    const layout = computeTopologicalLayers([t1, t2, t3]);
    expect(layout.nodes.find(n => n.task.id === t1.id)?.layer).toBe(0);
    expect(layout.nodes.find(n => n.task.id === t2.id)?.layer).toBe(1);
    expect(layout.nodes.find(n => n.task.id === t3.id)?.layer).toBe(2);

    const html = renderToStaticMarkup(<TaskDagCanvas tasks={[t1, t2, t3]} onToggleDone={() => {}} />);
    expect(html).toContain('Đọc tài liệu spec');
    expect(html).toContain('Cài đặt DAG Solver');
    expect(html).toContain('25p → 35p');
    expect(html).toContain('<marker');
    expect(html).toContain('marker-end="url(#');
  });
});
