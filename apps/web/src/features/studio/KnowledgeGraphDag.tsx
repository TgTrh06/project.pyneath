import { useMemo, useState } from 'react';
import type { KgConceptNode, KgEdge, KgGraph, SocraticLanguage, ZpdStatus } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const ZPD_STYLES: Record<
  ZpdStatus,
  { labelVi: string; labelEn: string; fill: string; stroke: string; badgeClass: string }
> = {
  mastered: {
    labelVi: 'Đã làm chủ',
    labelEn: 'Mastered',
    fill: 'color-mix(in srgb, var(--primary) 16%, var(--card))',
    stroke: 'var(--primary)',
    badgeClass: 'border-primary/50 bg-primary/14 text-primary',
  },
  zpd_ready: {
    labelVi: 'Sẵn sàng ZPD',
    labelEn: 'ZPD Ready',
    fill: 'color-mix(in srgb, var(--chart-3) 14%, var(--card))',
    stroke: 'var(--chart-3)',
    badgeClass: 'border-primary/40 bg-accent text-foreground',
  },
  needs_remediation: {
    labelVi: 'Cần củng cố',
    labelEn: 'Remediation',
    fill: 'color-mix(in srgb, var(--chestnut) 16%, var(--card))',
    stroke: 'var(--chestnut)',
    badgeClass: 'border-chestnut/50 bg-chestnut/14 text-chestnut',
  },
  locked: {
    labelVi: 'Chưa mở khóa',
    labelEn: 'Locked',
    fill: 'var(--muted)',
    stroke: 'var(--border)',
    badgeClass: 'border-border bg-muted text-muted-foreground',
  },
};

interface NodePosition {
  node: KgConceptNode;
  x: number;
  y: number;
}

const NODE_W = 152;
const NODE_H = 54;
const TIER_Y = [46, 152, 258, 364];
const SVG_W = 840;
const SVG_H = 440;

export function KnowledgeGraphDag({
  graph,
  selectedConceptId,
  onSelectConcept,
  language,
}: {
  graph: KgGraph | null;
  selectedConceptId: string | null;
  onSelectConcept: (conceptId: string) => void;
  language: SocraticLanguage;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const layout = useMemo(() => {
    if (!graph) return { positions: new Map<string, NodePosition>(), ordered: [] as NodePosition[] };
    const byTier = new Map<number, KgConceptNode[]>();
    for (const node of graph.nodes) {
      const list = byTier.get(node.tier) ?? [];
      list.push(node);
      byTier.set(node.tier, list);
    }

    const positions = new Map<string, NodePosition>();
    const ordered: NodePosition[] = [];

    for (let tier = 1; tier <= 4; tier++) {
      const nodes = byTier.get(tier) ?? [];
      const count = nodes.length;
      const usableW = SVG_W - 48;
      const spacing = count > 0 ? usableW / count : usableW;
      nodes.forEach((node, idx) => {
        const cx = 24 + spacing * (idx + 0.5);
        const pos = { node, x: cx - NODE_W / 2, y: TIER_Y[tier - 1] };
        positions.set(node.id, pos);
        ordered.push(pos);
      });
    }

    return { positions, ordered };
  }, [graph]);

  const activeFocusId = hoveredId ?? selectedConceptId;

  const highlightedSet = useMemo(() => {
    const ids = new Set<string>();
    if (!activeFocusId || !graph) return ids;
    ids.add(activeFocusId);

    // Traverse upstream prerequisites and direct dependents
    const edgeMap = new Map<string, KgEdge[]>();
    const revMap = new Map<string, KgEdge[]>();
    for (const edge of graph.edges) {
      const fwd = edgeMap.get(edge.fromConceptId) ?? [];
      fwd.push(edge);
      edgeMap.set(edge.fromConceptId, fwd);
      const rev = revMap.get(edge.toConceptId) ?? [];
      rev.push(edge);
      revMap.set(edge.toConceptId, rev);
    }

    const upQueue = [activeFocusId];
    while (upQueue.length > 0) {
      const cur = upQueue.shift()!;
      for (const e of revMap.get(cur) ?? []) {
        if (!ids.has(e.fromConceptId)) {
          ids.add(e.fromConceptId);
          upQueue.push(e.fromConceptId);
        }
      }
    }
    for (const e of edgeMap.get(activeFocusId) ?? []) {
      ids.add(e.toConceptId);
    }
    return ids;
  }, [activeFocusId, graph]);

  if (!graph) {
    return (
      <div className="grid place-items-center rounded-[2px] border border-border bg-card p-8 text-xs text-muted-foreground">
        Đang tải Đồ thị Tri thức 18 khái niệm…
      </div>
    );
  }

  return (
    <div
      data-testid="kg-dag-panel"
      className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4"
    >
      {/* Header & Pan/Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-sm font-semibold text-foreground">
              {language === 'vi' ? 'Đồ thị Tri thức 4 Tầng (18 Khái niệm)' : '4-Tier Knowledge Graph (18 Concepts)'}
            </h2>
            <span className="rounded-[2px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {graph.backend === 'neo4j' ? 'Neo4j Cypher' : 'DAG Memory Fallback'}
            </span>
          </div>
          <p className="m-0 mt-0.5 text-[11px] text-muted-foreground">
            {language === 'vi'
              ? 'Nhấp vào nút khái niệm để xem công thức BKT, đường tiên quyết & luyện tập.'
              : 'Click a node to inspect BKT posterior math, prerequisites & practice.'}
          </p>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Điều khiển phóng to thu nhỏ đồ thị">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Thu nhỏ đồ thị"
            onClick={() => setZoom(z => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
            className="h-7 w-7 rounded-[2px] p-0 font-mono text-xs"
          >
            -
          </Button>
          <span className="min-w-[40px] text-center font-mono text-[10.5px] text-muted-foreground tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Phóng to đồ thị"
            onClick={() => setZoom(z => Math.min(1.6, Math.round((z + 0.15) * 100) / 100))}
            className="h-7 w-7 rounded-[2px] p-0 font-mono text-xs"
          >
            +
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="h-7 rounded-[2px] px-2 font-mono text-[10.5px]"
          >
            Reset
          </Button>
        </div>
      </div>

      {/* ZPD Legend */}
      <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
        {(['mastered', 'zpd_ready', 'needs_remediation', 'locked'] as const).map(status => {
          const style = ZPD_STYLES[status];
          return (
            <span
              key={status}
              className={cn('inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-medium', style.badgeClass)}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: style.stroke }} aria-hidden="true" />
              <span>{language === 'vi' ? style.labelVi : style.labelEn}</span>
            </span>
          );
        })}
      </div>

      {/* Interactive Layered SVG Canvas */}
      <div
        className="relative h-[340px] sm:h-[390px] w-full min-w-0 cursor-grab overflow-hidden rounded-[2px] border border-border/80 bg-secondary/30 active:cursor-grabbing"
        onPointerDown={e => {
          if ((e.target as HTMLElement).closest('[data-kg-node="true"]')) return;
          setDragging({ startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y });
        }}
        onPointerMove={e => {
          if (!dragging) return;
          setPan({
            x: dragging.origX + (e.clientX - dragging.startX),
            y: dragging.origY + (e.clientY - dragging.startY),
          });
        }}
        onPointerUp={() => setDragging(null)}
        onPointerCancel={() => setDragging(null)}
      >
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="block h-full w-full select-none"
          role="group"
          aria-label="Sơ đồ Knowledge Graph 4 tầng"
        >
          <defs>
            <marker id="kg-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="var(--muted-foreground)" opacity="0.65" />
            </marker>
            <marker id="kg-arrow-active" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="var(--primary)" />
            </marker>
          </defs>

          <g
            transform={`translate(${SVG_W / 2 + pan.x} ${SVG_H / 2 + pan.y}) scale(${zoom}) translate(${-SVG_W / 2} ${-SVG_H / 2})`}
          >
            {/* Tier Guide Rows */}
            {[1, 2, 3, 4].map(tier => (
              <g key={tier}>
                <line
                  x1="12"
                  y1={TIER_Y[tier - 1] - 12}
                  x2={SVG_W - 12}
                  y2={TIER_Y[tier - 1] - 12}
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
                <text x="16" y={TIER_Y[tier - 1] + 2} fontSize="10" fontWeight="700" fill="var(--muted-foreground)">
                  TIER {tier}
                </text>
              </g>
            ))}

            {/* Directed Prerequisite Edges */}
            {graph.edges.map(edge => {
              const fromPos = layout.positions.get(edge.fromConceptId);
              const toPos = layout.positions.get(edge.toConceptId);
              if (!fromPos || !toPos) return null;
              const x1 = fromPos.x + NODE_W / 2;
              const y1 = fromPos.y + NODE_H;
              const x2 = toPos.x + NODE_W / 2;
              const y2 = toPos.y;
              const midY = (y1 + y2) / 2;
              const isHighlighted =
                highlightedSet.size > 0 &&
                highlightedSet.has(edge.fromConceptId) &&
                highlightedSet.has(edge.toConceptId);
              const isDimmed = highlightedSet.size > 0 && !isHighlighted;

              return (
                <path
                  key={`${edge.fromConceptId}->${edge.toConceptId}`}
                  d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2 - 4}`}
                  fill="none"
                  stroke={isHighlighted ? 'var(--primary)' : 'var(--muted-foreground)'}
                  strokeWidth={isHighlighted ? 2.4 : 1.3}
                  opacity={isDimmed ? 0.16 : isHighlighted ? 0.95 : 0.48}
                  markerEnd={isHighlighted ? 'url(#kg-arrow-active)' : 'url(#kg-arrow)'}
                />
              );
            })}

            {/* 18 Concept Nodes */}
            {layout.ordered.map(({ node, x, y }) => {
              const style = ZPD_STYLES[node.zpdStatus];
              const isSelected = selectedConceptId === node.id;
              const isHighlighted = highlightedSet.size === 0 || highlightedSet.has(node.id);
              const title = language === 'vi' ? node.titleVi : node.titleEn;
              const shortTitle = title.length > 20 ? `${title.slice(0, 19)}…` : title;
              const pct = Math.round(node.pMastery * 100);

              return (
                <g
                  key={node.id}
                  data-kg-node="true"
                  data-testid={`kg-node-${node.id}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  transform={`translate(${x} ${y})`}
                  opacity={isHighlighted ? 1 : 0.48}
                  className="cursor-pointer focus:outline-none"
                  onClick={() => onSelectConcept(node.id)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectConcept(node.id);
                    }
                  }}
                >
                  <rect
                    x="0"
                    y="0"
                    width={NODE_W}
                    height={NODE_H}
                    rx="3"
                    fill={style.fill}
                    stroke={isSelected ? 'var(--foreground)' : style.stroke}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  <text x="8" y="17" fontSize="9.5" fontWeight="700" fill="var(--muted-foreground)">
                    {node.code}{' '}
                  </text>
                  <rect x={NODE_W - 42} y="6" width="35" height="15" rx="2" fill="var(--background)" stroke={style.stroke} strokeWidth="1" />
                  <text x={NODE_W - 24.5} y="16.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--foreground)">
                    {pct}%{' '}
                  </text>
                  <text x="8" y="36" fontSize="10.5" fontWeight="600" fill="var(--foreground)">
                    {shortTitle}
                  </text>
                  {/* Mini Mastery Bar */}
                  <rect x="8" y="43" width={NODE_W - 16} height="4" rx="1" fill="var(--border)" />
                  <rect x="8" y="43" width={Math.max(4, ((NODE_W - 16) * pct) / 100)} height="4" rx="1" fill={style.stroke} />
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Quick Accessible Concept Pill Strip (wraps cleanly without horizontal truncation) */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <StaticIcon name="layers" size={12} className="shrink-0 text-muted-foreground" />
        {graph.nodes.map(node => {
          const active = selectedConceptId === node.id;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectConcept(node.id)}
              className={cn(
                'min-h-6 shrink-0 cursor-pointer rounded-[2px] border px-2 py-0.5 font-mono text-[10.5px] transition-colors',
                active
                  ? 'border-primary bg-primary/15 font-semibold text-primary'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {node.code} · {Math.round(node.pMastery * 100)}%
            </button>
          );
        })}
      </div>
    </div>
  );
}
