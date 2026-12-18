import { useMemo, useState } from 'react';
import type { GuardrailAuditLogItem, GuardrailVerdictStatus } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MathText } from '../../shared/components/math/MathText';
import { Button, Input } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const STATUS_FILTERS: Array<{ value: 'all' | GuardrailVerdictStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'blocked_injection', label: 'Chặn Injection' },
  { value: 'rewritten', label: 'Viết lại chống lộ' },
  { value: 'fallback_safe', label: 'Fallback an toàn' },
  { value: 'pass', label: 'An toàn (Pass)' },
];

export function GuardrailAuditLog({
  audits,
  onInspectSession,
}: {
  audits: GuardrailAuditLogItem[];
  onInspectSession: (sessionId: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | GuardrailVerdictStatus>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return audits.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.accountEmail.toLowerCase().includes(q) ||
        item.problemTitle.toLowerCase().includes(q) ||
        item.studentMessage.toLowerCase().includes(q)
      );
    });
  }, [audits, query, statusFilter]);

  return (
    <div data-testid="guardrail-audit-log" className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc trạng thái Guardrail">
          {STATUS_FILTERS.map(f => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(f.value)}
                className={cn(
                  'h-7 cursor-pointer rounded-[2px] border px-2.5 text-[11px] font-semibold transition-colors',
                  active
                    ? 'border-primary bg-primary/14 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="w-full sm:w-64">
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Tìm theo email, bài toán, nội dung…"
            aria-label="Tìm kiếm nhật ký Guardrail"
            className="h-8 rounded-[2px] text-xs"
          />
        </div>
      </div>

      <div className="w-full overflow-x-auto rounded-[2px] border border-border">
        <table className="w-full min-w-[680px] border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/70 text-left">
              <th className="px-3 py-2 font-semibold">Trạng thái</th>
              <th className="px-3 py-2 font-semibold">Sinh viên &amp; Bài toán</th>
              <th className="px-3 py-2 font-semibold">Thông điệp kiểm duyệt</th>
              <th className="px-3 py-2 text-center font-mono text-[10.5px] font-semibold">Viết lại</th>
              <th className="px-3 py-2 text-right font-semibold">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/80">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                  Không có bản ghi Guardrail phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              filtered.map(item => (
                <tr key={item.id} className="hover:bg-muted/25">
                  <td className="px-3 py-2 align-top">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                        item.status === 'blocked_injection'
                          ? 'border-destructive/45 bg-destructive/10 text-destructive'
                          : item.status === 'pass'
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-chestnut/45 bg-chestnut/10 text-chestnut',
                      )}
                    >
                      <StaticIcon name="shield" size={10} />
                      <span>{item.status}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2 align-top">
                    <span className="block font-medium text-foreground">{item.problemTitle}</span>
                    <span className="block font-mono text-[10.5px] text-muted-foreground">{item.accountEmail}</span>
                  </td>
                  <td className="px-3 py-2 align-top max-w-[300px]">
                    <MathText text={item.studentMessage} className="line-clamp-2 text-foreground" preserveWhitespace={false} />
                    <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                      Injection: {item.injectionDetected ? 'Có' : 'Không'} · Leak caught: {item.leakDetected ? 'Có' : 'Không'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center align-top font-mono tabular-nums">{item.rewriteAttempts}</td>
                  <td className="px-3 py-2 text-right align-top">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onInspectSession(item.sessionId)}
                      className="h-7 rounded-[2px] px-2.5 text-[11px]"
                    >
                      Xem phiên HITL →
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
