import { Fragment, useMemo } from 'react';
import katex from 'katex';
import { cn } from '../../lib/cn';

type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'inline'; value: string }
  | { type: 'block'; value: string };

/**
 * Tokenizes prose containing $$...$$ (block) and $...$ (inline) LaTeX segments.
 * Plain text segments remain raw strings so React always escapes HTML/XSS payloads.
 */
export function tokenizeMathText(input: string): MathSegment[] {
  if (!input) return [];
  const segments: MathSegment[] = [];
  let textBuffer = '';
  let i = 0;

  const flushText = () => {
    if (textBuffer.length > 0) {
      segments.push({ type: 'text', value: textBuffer });
      textBuffer = '';
    }
  };

  while (i < input.length) {
    // Handle escaped dollar sign \$
    if (input[i] === '\\' && input[i + 1] === '$') {
      textBuffer += '$';
      i += 2;
      continue;
    }

    // Block math: $$...$$
    if (input[i] === '$' && input[i + 1] === '$') {
      const closeIdx = input.indexOf('$$', i + 2);
      if (closeIdx !== -1) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'block', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }
      textBuffer += '$$';
      i += 2;
      continue;
    }

    // Inline math: $...$ (must close on non-empty single-line span without unescaped $)
    if (input[i] === '$') {
      let j = i + 1;
      let foundClose = -1;
      while (j < input.length) {
        if (input[j] === '\\' && input[j + 1] === '$') {
          j += 2;
          continue;
        }
        if (input[j] === '\n') {
          break;
        }
        if (input[j] === '$' && input[j + 1] !== '$') {
          foundClose = j;
          break;
        }
        j += 1;
      }

      if (foundClose !== -1) {
        const expr = input.slice(i + 1, foundClose).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'inline', value: expr });
          i = foundClose + 1;
          continue;
        }
      }

      textBuffer += '$';
      i += 1;
      continue;
    }

    textBuffer += input[i];
    i += 1;
  }

  flushText();
  return segments;
}

function renderKatex(expr: string, displayMode: boolean): string {
  return katex.renderToString(expr, {
    displayMode,
    throwOnError: false,
    strict: false,
    trust: false,
    output: 'htmlAndMathml',
  });
}

function renderPlainProse(text: string, keyPrefix: number) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded-[2px] border border-border/70 bg-muted/65 px-1 py-0.5 font-mono text-[0.88em] text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={`${keyPrefix}-t-${idx}`}>{part}</Fragment>;
  });
}

export function MathText({
  text,
  className,
  preserveWhitespace = true,
}: {
  text: string;
  className?: string;
  preserveWhitespace?: boolean;
}) {
  const rendered = useMemo(() => {
    const segments = tokenizeMathText(text);
    return segments.map((seg, idx) => {
      if (seg.type === 'text') {
        return { key: idx, type: 'text' as const, content: seg.value };
      }
      return {
        key: idx,
        type: seg.type,
        html: renderKatex(seg.value, seg.type === 'block'),
      };
    });
  }, [text]);

  return (
    <div
      className={cn(
        'min-w-0 max-w-full break-words leading-relaxed',
        preserveWhitespace && 'whitespace-pre-wrap',
        className,
      )}
    >
      {rendered.map(item => {
        if (item.type === 'text') {
          return <Fragment key={item.key}>{renderPlainProse(item.content, item.key)}</Fragment>;
        }
        if (item.type === 'block') {
          return (
            <div
              key={item.key}
              className="my-1.5 max-w-full overflow-x-auto py-0.5"
              dangerouslySetInnerHTML={{ __html: item.html }}
            />
          );
        }
        return (
          <span
            key={item.key}
            className="max-w-full"
            dangerouslySetInnerHTML={{ __html: item.html }}
          />
        );
      })}
    </div>
  );
}
