import type { AgentWorkspaceSnapshot } from '@pyneath/contracts';

const TOKEN_PATTERN =
  /\b(?:Bearer\s+[A-Za-z0-9._-]{16,}|sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g;

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Avoid matching UUIDs (8-4-4-4-12 hex) or ISO timestamps via negative lookbehind/lookahead on hyphen-hex neighbors
const CARD_PATTERN = /(?<![0-9A-Za-z-])(?:\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}|\d{13,19})(?![0-9A-Za-z-])/g;

const CCCD_PATTERN = /(?<![0-9A-Za-z-])0\d{11}(?![0-9A-Za-z-])/g;

const VN_PHONE_PATTERN =
  /(?<![0-9A-Za-z-])(?:\+84[ .-]?|84[ .-]?|0)(?:3|5|7|8|9)(?:[ .-]?\d){8}(?![0-9A-Za-z-])/g;

function applyRule(
  text: string,
  pattern: RegExp,
  replacement: string,
): { text: string; count: number } {
  let count = 0;
  const next = text.replace(pattern, () => {
    count += 1;
    return replacement;
  });
  return { text: next, count };
}

/**
 * Deterministically scrub sensitive PII (emails, phones, CCCD, payment cards, API keys/JWTs)
 * before sending workspace text to the external Agent or LLM providers.
 */
export function redactPiiText(input: string): { sanitized: string; redactedCount: number } {
  if (!input) return { sanitized: input, redactedCount: 0 };

  let current = input;
  let redactedCount = 0;

  for (const [pattern, replacement] of [
    [TOKEN_PATTERN, '[TOKEN_ẨN]'],
    [EMAIL_PATTERN, '[EMAIL_ẨN]'],
    [CARD_PATTERN, '[THẺ_ẨN]'],
    [CCCD_PATTERN, '[CCCD_ẨN]'],
    [VN_PHONE_PATTERN, '[SĐT_ẨN]'],
  ] as const) {
    const res = applyRule(current, pattern, replacement);
    current = res.text;
    redactedCount += res.count;
  }

  return { sanitized: current, redactedCount };
}

function redactOptional(value: string | null | undefined, acc: { count: number }): string | null | undefined {
  if (typeof value !== 'string') return value;
  const { sanitized, redactedCount } = redactPiiText(value);
  acc.count += redactedCount;
  return sanitized;
}

export function redactSnapshotForAgent(
  snapshot: AgentWorkspaceSnapshot,
): { snapshot: AgentWorkspaceSnapshot; redactedCount: number } {
  const acc = { count: 0 };

  const sanitized: AgentWorkspaceSnapshot = {
    ...snapshot,
    userPrompt: redactOptional(snapshot.userPrompt, acc) ?? snapshot.userPrompt,
    projects: snapshot.projects.map(p => ({
      ...p,
      title: redactOptional(p.title, acc) ?? p.title,
      goal: redactOptional(p.goal, acc) ?? null,
    })),
    tasks: snapshot.tasks.map(t => ({
      ...t,
      title: redactOptional(t.title, acc) ?? t.title,
      description: redactOptional(t.description, acc) ?? null,
    })),
    scheduleBlocks: snapshot.scheduleBlocks.map(b => ({
      ...b,
      title: redactOptional(b.title, acc) ?? b.title,
    })),
    telemetry: snapshot.telemetry.map(tm => ({
      ...tm,
      handoverNote: redactOptional(tm.handoverNote, acc) ?? null,
    })),
    ragChunks: snapshot.ragChunks.map(c => ({
      ...c,
      title: redactOptional(c.title, acc) ?? c.title,
      content: redactOptional(c.content, acc) ?? c.content,
    })),
  };

  return { snapshot: sanitized, redactedCount: acc.count };
}
