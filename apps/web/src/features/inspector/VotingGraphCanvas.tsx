import type { WerewolfSeatPublic, WerewolfVoteEdge } from '@pyneath/contracts';

export function VotingGraphCanvas({
  seats,
  votes,
  selectedDay,
}: {
  seats: WerewolfSeatPublic[];
  votes: WerewolfVoteEdge[];
  selectedDay: number | 'all';
}) {
  const filteredVotes = votes.filter(v => selectedDay === 'all' || v.dayNumber === selectedDay);
  const cx = 260;
  const cy = 190;
  const radius = 128;
  const count = Math.max(1, seats.length);

  const positions = new Map<string, { x: number; y: number }>();
  seats.forEach((seat, idx) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    positions.set(seat.id, {
      x: Math.round(cx + radius * Math.cos(angle)),
      y: Math.round(cy + radius * Math.sin(angle)),
    });
  });

  const incomingCount = new Map<string, number>();
  for (const v of filteredVotes) {
    if (v.targetSeatId) {
      incomingCount.set(v.targetSeatId, (incomingCount.get(v.targetSeatId) ?? 0) + 1);
    }
  }

  return (
    <div className="grid gap-3 rounded-[2px] border border-border bg-card p-4" data-testid="voting-graph-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-sm font-semibold text-foreground">Đồ thị Bỏ phiếu (Voting Graph)</h2>
        <span className="font-mono text-xs text-muted-foreground">{filteredVotes.length} lượt phiếu</span>
      </div>

      <svg
        viewBox="0 0 520 380"
        className="w-full max-w-[620px] mx-auto rounded-[2px] border border-border/60 bg-background/70"
        role="img"
        aria-label="Đồ thị hướng bỏ phiếu giữa các người chơi"
        data-testid="voting-graph-svg"
      >
        <defs>
          <marker
            id="vote-arrow"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--primary)" />
          </marker>
        </defs>

        {filteredVotes.map(edge => {
          if (!edge.targetSeatId) return null;
          const from = positions.get(edge.voterSeatId);
          const to = positions.get(edge.targetSeatId);
          if (!from || !to) return null;
          return (
            <line
              key={edge.id}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="var(--primary)"
              strokeWidth="2"
              strokeOpacity="0.72"
              markerEnd="url(#vote-arrow)"
              data-testid={`vote-edge-${edge.id}`}
            >
              <title>{edge.reason ?? 'Bỏ phiếu'}</title>
            </line>
          );
        })}

        {seats.map(seat => {
          const pos = positions.get(seat.id);
          if (!pos) return null;
          const hits = incomingCount.get(seat.id) ?? 0;
          return (
            <g key={seat.id} transform={`translate(${pos.x}, ${pos.y})`} data-testid={`vote-node-${seat.seatIndex}`}>
              <circle
                r={24}
                fill={seat.alive ? 'var(--card)' : 'var(--muted)'}
                stroke={hits > 0 ? 'var(--destructive)' : 'var(--primary)'}
                strokeWidth={hits > 0 ? 2.5 : 1.75}
              />
              <text
                textAnchor="middle"
                dy="3"
                fontSize="10"
                fontWeight="600"
                fill="currentColor"
              >
                {seat.displayName.slice(0, 10)}
              </text>
              {hits > 0 && (
                <text textAnchor="middle" dy="-29" fontSize="10" fontWeight="700" fill="var(--destructive)">
                  {hits} phiếu
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
