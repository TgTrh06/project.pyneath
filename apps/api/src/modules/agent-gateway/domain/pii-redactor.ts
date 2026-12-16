import type { AgentWorkspaceSnapshot } from '@pyneath/contracts';
import { redactPiiText } from '../../../shared/privacy/pii-redactor';

export { redactPiiText };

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
