export type AssistantIntent = 'chat' | 'plan';

const PLAN_INTENT_PATTERN =
  /(xếp\s+lịch|xếp\s+lại\s+lịch|sắp\s+xếp\s+(?:lại\s+)?(?:lịch|các\s+đầu\s+việc|công\s+việc)|lập\s+lịch|chèn\s+việc\s+gấp|họp\s+kéo\s+dài|trễ\s+\d+\s*(?:p\b|phút|min)|trễ\s+lịch|dời\s+lịch|giảm\s+tải\s+buổi\s+chiều|tối\s+ưu\s+lịch|chia\s+nhỏ.*(?:lập\s+lịch|xếp)|tách\s+bước.*xếp|\breplan\b|\bschedule\b)/i;

/**
 * Classifies whether a natural-language message should stream free conversation (`chat`)
 * or invoke the constraint-verified schedule optimizer (`plan`) inline.
 */
export function detectAssistantIntent(message: string, forcePlanMode = false): AssistantIntent {
  if (forcePlanMode) return 'plan';
  const trimmed = message.trim();
  if (!trimmed) return 'chat';
  return PLAN_INTENT_PATTERN.test(trimmed) ? 'plan' : 'chat';
}
