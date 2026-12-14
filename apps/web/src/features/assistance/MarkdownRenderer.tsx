import type { ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="md-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

/** Safe, dependency-free Markdown renderer for structured analytical chatbot output. */
export function MarkdownRenderer({
  content,
  promoteH3 = false,
}: {
  content: string;
  promoteH3?: boolean;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Markdown table styled cleanly with shadcn hairline framing
    if (line.startsWith('|') && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1].trim())) {
      const headers = line.split('|').slice(1, -1).map(c => c.trim());
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].trim().split('|').slice(1, -1).map(c => c.trim()));
        i += 1;
      }
      blocks.push(
        <div key={blocks.length} className="my-3 w-full overflow-x-auto rounded-xl border border-border bg-background">
          <table className="md-table">
            <thead className="bg-card/85">
              <tr className="border-b border-border">
                {headers.map((h, idx) => (
                  <th key={idx} className="h-9 px-3 text-left text-xs font-semibold text-muted-foreground">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-border last:border-b-0 hover:bg-secondary/50">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-sm text-foreground">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level <= (promoteH3 ? 3 : 2)) {
        blocks.push(
          <h3 key={blocks.length} className="md-h">
            {renderInline(text)}
          </h3>,
        );
      } else {
        blocks.push(
          <h4 key={blocks.length} className="md-h">
            {renderInline(text)}
          </h4>,
        );
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].trimStart().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={blocks.length}
          className="my-2 border-l-3 border-chestnut bg-card/60 px-3.5 py-2 text-sm text-muted-foreground rounded-r-lg"
        >
          {quoteLines.map((q, idx) => (
            <p key={idx} className="m-0 leading-relaxed">
              {renderInline(q)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Lists / Checklists
    if (/^[-*]\s+/.test(line.trimStart())) {
      const items: Array<{ checked: boolean | null; text: string }> = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trimStart())) {
        const raw = lines[i].trimStart().replace(/^[-*]\s+/, '');
        const checkMatch = raw.match(/^\[( |x|X)\]\s+(.+)$/);
        if (checkMatch) {
          items.push({ checked: checkMatch[1].toLowerCase() === 'x', text: checkMatch[2] });
        } else {
          items.push({ checked: null, text: raw });
        }
        i += 1;
      }
      blocks.push(
        <ul key={blocks.length} className="my-2 grid gap-1.5 pl-5 text-sm leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx} className={item.checked !== null ? 'flex list-none items-start gap-2 -ml-5' : undefined}>
              {item.checked !== null && (
                <span className="font-semibold text-primary" aria-hidden="true">
                  {item.checked ? '☑' : '☐'}
                </span>
              )}
              <span>{renderInline(item.text)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={blocks.length} className="my-1.5 text-sm leading-relaxed text-foreground">
        {renderInline(line)}
      </p>,
    );
    i += 1;
  }

  return (
    <div className="grid gap-1 text-sm [&_strong]:font-semibold [&_strong]:text-foreground [&_.md-inline-code]:rounded-md [&_.md-inline-code]:bg-secondary [&_.md-inline-code]:px-1.5 [&_.md-inline-code]:py-0.5 [&_.md-inline-code]:text-[0.85em] [&_.md-table]:w-full [&_.md-table]:border-collapse [&_.md-table]:text-sm [&_h3.md-h]:mt-3 [&_h3.md-h]:mb-1.5 [&_h3.md-h]:text-base [&_h3.md-h]:font-bold [&_h4.md-h]:mt-2.5 [&_h4.md-h]:mb-1 [&_h4.md-h]:text-sm [&_h4.md-h]:font-bold">
      {blocks}
    </div>
  );
}
