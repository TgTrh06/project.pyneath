const REPLAN_STORAGE_KEY = 'pyneath:replan-request';

export interface ReplanHandoff {
  prompt: string;
  projectId?: string | null;
  autoRun: boolean;
}

export function setReplanHandoff(handoff: ReplanHandoff): void {
  try {
    sessionStorage.setItem(REPLAN_STORAGE_KEY, JSON.stringify(handoff));
  } catch {
    // Non-fatal if sessionStorage is restricted
  }
}

export function consumeReplanHandoff(): ReplanHandoff | null {
  try {
    const raw = sessionStorage.getItem(REPLAN_STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(REPLAN_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<ReplanHandoff>;
    if (typeof parsed.prompt !== 'string' || !parsed.prompt.trim()) return null;
    return {
      prompt: parsed.prompt,
      projectId: parsed.projectId ?? null,
      autoRun: Boolean(parsed.autoRun),
    };
  } catch {
    return null;
  }
}
