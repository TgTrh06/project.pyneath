import { useId } from 'react';
import type { TaskNode } from '@pyneath/contracts';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';

const NODE_W = 224;
const NODE_H = 104;
const COL_GAP = 64;
const ROW_GAP = 18;
const PAD = 16;

interface PositionedNode {
  task: TaskNode;
  layer: number;
  row: number;
  x: number;
  y: number;
}

export function computeTopologicalLayers(tasks: TaskNode[]): {
  nodes: PositionedNode[];
  width: number;
  height: number;
} {
  if (tasks.length === 0) {
    return { nodes: [], width: 400, height: 180 };
  }

  const byId = new Map(tasks.map(t => [t.id, t]));
  const layerById = new Map<string, number>();

  const visiting = new Set<string>();
  const resolveLayer = (id: string): number => {
    const cached = layerById.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const task = byId.get(id);
    let maxParent = -1;
    for (const depId of task?.dependsOnTaskIds ?? []) {
      if (byId.has(depId)) {
        maxParent = Math.max(maxParent, resolveLayer(depId));
      }
    }
    visiting.delete(id);
    const layer = maxParent + 1;
    layerById.set(id, layer);
    return layer;
  };

  for (const t of tasks) {
    resolveLayer(t.id);
  }

  const buckets = new Map<number, TaskNode[]>();
  for (const t of tasks) {
    const layer = layerById.get(t.id) ?? 0;
    const arr = buckets.get(layer) ?? [];
    arr.push(t);
    buckets.set(layer, arr);
  }

  const layers = Array.from(buckets.keys()).sort((a, b) => a - b);
  let maxRows = 1;
  const positioned: PositionedNode[] = [];

  for (const layer of layers) {
    const colTasks = buckets.get(layer) ?? [];
    maxRows = Math.max(maxRows, colTasks.length);
    colTasks.forEach((task, rowIdx) => {
      positioned.push({
        task,
        layer,
        row: rowIdx,
        x: PAD + layer * (NODE_W + COL_GAP),
        y: PAD + rowIdx * (NODE_H + ROW_GAP),
      });
    });
  }

  const totalCols = Math.max(1, (layers[layers.length - 1] ?? 0) + 1);
  const width = PAD * 2 + totalCols * NODE_W + Math.max(0, totalCols - 1) * COL_GAP;
  const height = PAD * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP;

  return { nodes: positioned, width, height };
}

const statusLabel: Record<TaskNode['status'], string> = {
  todo: 'Cần làm',
  in_progress: 'Đang làm',
  blocked: 'Bị chặn',
  done: 'Hoàn thành',
};

export function TaskDagCanvas({
  tasks,
  onToggleDone,
}: {
  tasks: TaskNode[];
  onToggleDone?: (task: TaskNode) => void;
}) {
  const arrowId = useId();

  if (tasks.length === 0) {
    return (
      <div className="planner-empty">
        <MartenMascot size="sm" pose="idle" />
        <div>
          <strong>Chưa có công việc nào trong đồ thị DAG của dự án này.</strong>
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            Tạo đầu việc bên dưới hoặc tải tài liệu lên kho RAG rồi sang Multi-Agent Studio để tự động phân rã.
          </p>
        </div>
      </div>
    );
  }

  const { nodes, width, height } = computeTopologicalLayers(tasks);
  const posById = new Map(nodes.map(n => [n.task.id, n]));
  const edges: Array<{ key: string; from: PositionedNode; to: PositionedNode }> = [];

  for (const node of nodes) {
    for (const depId of node.task.dependsOnTaskIds) {
      const from = posById.get(depId);
      if (from) {
        edges.push({ key: `${depId}->${node.task.id}`, from, to: node });
      }
    }
  }

  return (
    <div className="dag-canvas-scroll" role="region" aria-label="Sơ đồ phụ thuộc công việc Task DAG">
      <div className="dag-canvas-stage" style={{ width: `${width}px`, height: `${height}px` }}>
        <svg className="dag-edges-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
            </marker>
          </defs>
          {edges.map(edge => {
            const x1 = edge.from.x + NODE_W;
            const y1 = edge.from.y + NODE_H / 2;
            const x2 = edge.to.x;
            const y2 = edge.to.y + NODE_H / 2;
            const cx = (x1 + x2) / 2;
            const d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
            return (
              <path
                key={edge.key}
                d={d}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeOpacity="0.68"
                markerEnd={`url(#${arrowId})`}
              />
            );
          })}
        </svg>

        {nodes.map(({ task, x, y }) => {
          const isDone = task.status === 'done';
          return (
            <article
              key={task.id}
              className="dag-node-card"
              data-status={task.status}
              style={{ left: `${x}px`, top: `${y}px`, width: `${NODE_W}px`, height: `${NODE_H}px` }}
            >
              <div className="dag-node-card-head">
                <span className="dag-node-title" title={task.title}>
                  {task.title}
                </span>
                {onToggleDone && (
                  <button
                    type="button"
                    className="task-toggle-btn"
                    style={{ width: '30px', height: '30px' }}
                    aria-label={isDone ? `Mở lại ${task.title}` : `Đánh dấu xong ${task.title}`}
                    aria-pressed={isDone}
                    onClick={() => onToggleDone(task)}
                  >
                    <AnimatedActionIcon name="checkBox" size={18} active={isDone} />
                  </button>
                )}
              </div>
              <div className="dag-node-meta">
                <span>
                  {task.estimatedMinutes}p
                  {task.calibratedMinutes !== null && task.calibratedMinutes !== task.estimatedMinutes
                    ? ` → ${task.calibratedMinutes}p`
                    : ''}
                </span>
                <span>Cog {task.cognitiveLoad} · {statusLabel[task.status]}</span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
