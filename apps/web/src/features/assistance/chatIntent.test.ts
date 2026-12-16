import { describe, expect, it } from 'vitest';
import { detectAssistantIntent } from './chatIntent';

describe('detectAssistantIntent', () => {
  it('routes free conversation, knowledge questions, brainstorm, and workload checks to chat', () => {
    expect(detectAssistantIntent('Chào Marten!')).toBe('chat');
    expect(detectAssistantIntent('Giải thích kỹ thuật Pomodoro giúp mình')).toBe('chat');
    expect(detectAssistantIntent('Hôm nay mình có bận không?')).toBe('chat');
    expect(detectAssistantIntent('Brainstorm giúp mình 5 ý tưởng tiêu đề dự án')).toBe('chat');
    expect(detectAssistantIntent('Viết cho mình một đoạn email xin dời deadline')).toBe('chat');
  });

  it('routes scheduling, late-replan, urgent-insert, and offload requests or explicit toggle to plan', () => {
    expect(detectAssistantIntent('Sắp xếp lại lịch các đầu việc hôm nay giúp mình')).toBe('plan');
    expect(detectAssistantIntent('Họp kéo dài, trễ 45 phút rồi')).toBe('plan');
    expect(detectAssistantIntent('Chèn việc gấp 30p trước 17:00')).toBe('plan');
    expect(detectAssistantIntent('Chiều nay hơi đuối sức, giảm tải buổi chiều nhé')).toBe('plan');
    expect(detectAssistantIntent('Chào Marten!', true)).toBe('plan');
  });
});
