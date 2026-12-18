import { useRef, type KeyboardEvent } from 'react';
import type { HintLevel, SocraticLanguage } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MathText } from '../../shared/components/math/MathText';
import { Button, Textarea } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const QUICK_MATH_SYMBOLS: ReadonlyArray<{ label: string; snippet: string; title: string }> = [
  { label: 'a/b', snippet: '$\\frac{}{}$', title: 'Phân số \\frac{}{}' },
  { label: '√x', snippet: '$\\sqrt{}$', title: 'Căn bậc hai \\sqrt{}' },
  { label: 'x²', snippet: '$^2$', title: 'Bình phương ^2' },
  { label: '∫', snippet: '$\\int$', title: 'Tích phân \\int' },
  { label: 'lim', snippet: '$\\lim_{x \\to 0}$', title: 'Giới hạn \\lim' },
  { label: 'Σ', snippet: '$\\sum_{i=1}^{n}$', title: 'Tổng \\sum' },
  { label: '±', snippet: '$\\pm$', title: 'Cộng trừ \\pm' },
  { label: '≤', snippet: '$\\le$', title: 'Nhỏ hơn hoặc bằng \\le' },
  { label: '≥', snippet: '$\\ge$', title: 'Lớn hơn hoặc bằng \\ge' },
  { label: 'π', snippet: '$\\pi$', title: 'Số pi \\pi' },
];

export function MathComposer({
  value,
  onChange,
  onSubmit,
  onCancelStream,
  streaming,
  disabled,
  language,
  requestedHintLevel,
  onChangeHintLevel,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onCancelStream?: () => void;
  streaming: boolean;
  disabled?: boolean;
  language: SocraticLanguage;
  requestedHintLevel?: HintLevel;
  onChangeHintLevel: (level: HintLevel | undefined) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const insertSnippet = (rawSnippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(value ? `${value} ${rawSnippet}` : rawSnippet);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    // Check if cursor is already inside an open $...$ span on the same line
    const lineStart = before.lastIndexOf('\n') + 1;
    const linePrefix = before.slice(lineStart);
    const dollarCount = (linePrefix.match(/(?<!\\)\$/g) ?? []).length;
    const insideMath = dollarCount % 2 === 1;
    const snippet = insideMath ? rawSnippet.replace(/^\$|\$$/g, '') : rawSnippet;
    const next = `${before}${snippet}${after}`;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const emptyBraces = snippet.indexOf('{}');
      const caret = emptyBraces !== -1 ? start + emptyBraces + 1 : start + snippet.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!streaming && !disabled && value.trim()) {
        onSubmit();
      }
    }
  };

  const hasPreview = value.trim().length > 0;

  return (
    <div className="grid min-w-0 gap-2.5 rounded-[2px] border border-border bg-card p-3 shadow-2xs">
      {/* Quick Math Symbol Toolbar */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1" role="toolbar" aria-label="Chèn ký hiệu toán học">
          {QUICK_MATH_SYMBOLS.map(item => (
            <button
              key={item.label}
              type="button"
              title={item.title}
              disabled={streaming || disabled}
              onClick={() => insertSnippet(item.snippet)}
              className="inline-flex h-7 min-w-[30px] cursor-pointer items-center justify-center rounded-[2px] border border-border/85 bg-background px-1.5 font-mono text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Optional Hint Level Override */}
        <div className="flex items-center gap-1" role="group" aria-label="Mức độ gợi ý">
          <span className="font-mono text-[10px] text-muted-foreground">Hint:</span>
          {([undefined, 1, 2, 3, 4] as const).map(lvl => {
            const active = requestedHintLevel === lvl;
            return (
              <button
                key={lvl ?? 'auto'}
                type="button"
                aria-pressed={active}
                disabled={streaming}
                onClick={() => onChangeHintLevel(lvl)}
                className={cn(
                  'h-6 cursor-pointer rounded-[2px] border px-1.5 font-mono text-[10px] font-semibold transition-colors',
                  active
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border/80 bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {lvl ? `L${lvl}` : 'Auto'}
              </button>
            );
          })}
        </div>
      </div>

      <Textarea
        ref={textareaRef}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={streaming || disabled}
        rows={3}
        data-testid="studio-composer-input"
        aria-label={language === 'vi' ? 'Nhập bước giải hoặc câu trả lời toán học' : 'Enter your math reasoning step'}
        placeholder={
          language === 'vi'
            ? 'Trình bày bước suy luận của bạn (hỗ trợ $...$ hoặc $$...$$). Nhấn Ctrl+Enter để gửi…'
            : 'Explain your next step (supports $...$ or $$...$$). Press Ctrl+Enter to submit…'
        }
        className="min-h-[76px] resize-y rounded-[2px] font-sans text-sm"
      />

      {/* Live KaTeX Preview Strip */}
      {hasPreview && (
        <div
          data-testid="math-composer-preview"
          className="min-w-0 max-w-full overflow-x-auto rounded-[2px] border border-border/75 bg-secondary/45 px-3 py-2 text-xs"
        >
          <span className="mb-1 block font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            {language === 'vi' ? 'Xem trước KaTeX trực tiếp' : 'Live KaTeX Preview'}
          </span>
          <MathText text={value} className="text-[13px] text-foreground" />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] text-muted-foreground">
          {language === 'vi' ? 'Ctrl+Enter để gửi · Guardrail 0% rò rỉ đáp án' : 'Ctrl+Enter to send · 0%-leak verified'}
        </span>
        <div className="flex items-center gap-2">
          {streaming && onCancelStream && (
            <Button type="button" variant="outline" size="sm" onClick={onCancelStream} className="h-8 rounded-[2px] text-xs">
              Dừng luồng
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            data-testid="studio-send-btn"
            disabled={streaming || disabled || !value.trim()}
            onClick={onSubmit}
            className="h-8 gap-1.5 rounded-[2px] px-3.5 text-xs font-semibold"
          >
            <StaticIcon name="arrowRight" size={13} />
            <span>{streaming ? 'Đang suy luận…' : language === 'vi' ? 'Gửi suy luận' : 'Send Step'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
