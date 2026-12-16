export type ScheduleSlot = {
  id: string;
  time: string;
  previousTime?: string;
  title: string;
  note: string;
  kind: 'keep' | 'moved' | 'inserted' | 'habit';
};

export const baselineSlots: readonly ScheduleSlot[] = [
  { id: 'outline', time: '10:30', title: 'Hoàn thiện đề cương', note: 'Giữ nguyên', kind: 'keep' },
  { id: 'analysis', time: '14:00', title: 'Viết phần phân tích (75p)', note: 'Tập trung sâu', kind: 'keep' },
  { id: 'habit', time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
] as const;

export type RescueScenario = {
  shortLabel: string;
  prompt: string;
  reply: string;
  appliedNote: string;
  slots: readonly ScheduleSlot[];
};

export const trails: readonly RescueScenario[] = [
  {
    shortLabel: 'Chèn việc gấp 30p trước 17h',
    prompt: 'Marten ơi, chèn giúp việc gấp 30p trước 17h nhé',
    reply:
      'Khe 15:45 đang trống vừa tròn 30 phút — mình chèn việc gấp vào đây, khung 17:30 mình khóa nguyên nhé!',
    appliedNote: 'Đã áp dụng · Việc gấp đã vào khe 15:45, Thói quen 17:30 an toàn.',
    slots: [
      { id: 'outline', time: '10:30', title: 'Hoàn thiện đề cương', note: 'Giữ nguyên', kind: 'keep' },
      { id: 'analysis', time: '14:00', title: 'Viết phần phân tích (75p)', note: 'Giữ nguyên', kind: 'keep' },
      { id: 'urgent', time: '15:45', title: 'Xử lý yêu cầu gấp (30p)', note: '+ Mới chèn', kind: 'inserted' },
      { id: 'habit', time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
    ],
  },
  {
    shortLabel: 'Họp kéo dài, trễ 45 phút',
    prompt: 'Họp sáng kéo dài trễ 45 phút rồi, xếp lại chiều giúp mình',
    reply:
      'Chiều còn 2 giờ 45 phút — mình dời bài phân tích sang 14:45 để kịp trước giờ nghỉ 17:30.',
    appliedNote: 'Đã áp dụng · Bài phân tích dời sang 14:45, Thói quen 17:30 nguyên vẹn.',
    slots: [
      { id: 'outline', time: '10:30', previousTime: '09:45', title: 'Hoàn thiện đề cương', note: 'Trễ +45p', kind: 'moved' },
      { id: 'analysis', time: '14:45', previousTime: '14:00', title: 'Viết phần phân tích (75p)', note: 'Dời từ 14:00', kind: 'moved' },
      { id: 'habit', time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
    ],
  },
  {
    shortLabel: 'Chiều nay đuối sức, giảm tải',
    prompt: 'Chiều nay hơi đuối sức, giảm tải việc nặng sang sáng mai nhé',
    reply:
      'Mình giữ 1 việc rà soát nhẹ 25p cho chiều nay và dời bài phân tích sang 09:00 sáng mai lúc bạn tỉnh táo nhất.',
    appliedNote: 'Đã giảm tải buổi chiều · Khung Thói quen 17:30 vẫn nguyên vẹn.',
    slots: [
      { id: 'light-review', time: '14:00', title: 'Rà soát ghi chú dự án (25p)', note: '+ Việc nhẹ', kind: 'inserted' },
      { id: 'analysis', time: '09:00 mai', previousTime: '14:00', title: 'Viết phần phân tích (75p)', note: 'Dời sáng mai', kind: 'moved' },
      { id: 'habit', time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
    ],
  },
] as const;

export type PreviewPhase = 'idle' | 'analyzing' | 'preview' | 'applied';
export type PreviewState = { selected: number | null; phase: PreviewPhase };
export type PreviewAction =
  | { type: 'start'; index: number }
  | { type: 'ready' }
  | { type: 'apply' }
  | { type: 'undo' };

export const initialPreviewState: PreviewState = { selected: null, phase: 'idle' };

export function previewReducer(state: PreviewState, action: PreviewAction): PreviewState {
  if (action.type === 'start') {
    return action.index >= 0 && action.index < trails.length
      ? { selected: action.index, phase: 'analyzing' }
      : state;
  }
  if (action.type === 'ready') {
    return state.phase === 'analyzing' && state.selected !== null
      ? { ...state, phase: 'preview' }
      : state;
  }
  if (action.type === 'apply') {
    return state.phase === 'preview' && state.selected !== null
      ? { ...state, phase: 'applied' }
      : state;
  }
  return { selected: null, phase: 'idle' };
}

export function getVisibleSlots(state: PreviewState): readonly ScheduleSlot[] {
  if (state.selected === null || state.phase === 'idle' || state.phase === 'analyzing') {
    return baselineSlots;
  }
  return trails[state.selected]?.slots ?? baselineSlots;
}
