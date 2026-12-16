export type RescueTimelineSlot = {
  time: string;
  title: string;
  note: string;
  kind: 'keep' | 'moved' | 'inserted' | 'habit';
};

export type RescueScenario = {
  label: string;
  hint: string;
  diagnosis: string;
  appliedNote: string;
  slots: readonly RescueTimelineSlot[];
};

export const trails: readonly RescueScenario[] = [
  {
    label: 'Họp kéo dài, trễ 45 phút',
    hint: 'Ca sáng bị đẩy lùi',
    diagnosis:
      'Quỹ giờ chiều còn 2 giờ 45 phút — mình lùi phần phân tích sang 14:45 để kịp xong trước khi bạn nghỉ nhé.',
    appliedNote: 'Đã áp dụng lịch mới · Khung Thói quen 17:30 vẫn được khóa nguyên vẹn.',
    slots: [
      { time: '10:30', title: 'Hoàn thiện đề cương', note: 'Giữ nguyên', kind: 'keep' },
      { time: '14:45', title: 'Viết phần phân tích (75p)', note: 'Dời từ 14:00', kind: 'moved' },
      { time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
    ],
  },
  {
    label: 'Phát sinh việc gấp 30 phút',
    hint: 'Cần xử lý trước 17:00',
    diagnosis:
      'Khe 15:45 vẫn trống vừa tròn 30 phút — mình chèn việc gấp vào đây và giữ nguyên toàn bộ việc quan trọng.',
    appliedNote: 'Đã chèn việc gấp vào 15:45 · Không đụng khung Thói quen 17:30.',
    slots: [
      { time: '14:00', title: 'Viết phần phân tích (75p)', note: 'Giữ nguyên', kind: 'keep' },
      { time: '15:45', title: 'Xử lý yêu cầu gấp (30p)', note: 'Mới chèn', kind: 'inserted' },
      { time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
    ],
  },
  {
    label: 'Chiều nay hơi đuối sức',
    hint: 'Giảm tải việc nặng sang sáng mai',
    diagnosis:
      'Chiều nay nhịp tập trung giảm — mình dời việc phân tích sang 09:00 sáng mai lúc bạn tỉnh táo nhất, chiều chỉ giữ 1 việc nhẹ.',
    appliedNote: 'Đã giảm tải buổi chiều · Khung Thói quen 17:30 vẫn nguyên vẹn.',
    slots: [
      { time: '14:00', title: 'Rà soát ghi chú dự án (25p)', note: 'Đổi sang việc nhẹ', kind: 'moved' },
      { time: '09:00 mai', title: 'Viết phần phân tích (75p)', note: 'Chuyển giờ tỉnh táo', kind: 'inserted' },
      { time: '17:30', title: 'Vận động & đọc sách', note: 'Khóa thói quen', kind: 'habit' },
    ],
  },
] as const;

export type PreviewState = { selected: number; applied: boolean };
export type PreviewAction = { type: 'select'; index: number } | { type: 'apply' } | { type: 'undo' };

export const initialPreviewState: PreviewState = { selected: 0, applied: false };

export function previewReducer(state: PreviewState, action: PreviewAction): PreviewState {
  if (action.type === 'select') {
    return action.index >= 0 && action.index < trails.length
      ? { selected: action.index, applied: false }
      : state;
  }
  if (action.type === 'apply') return { ...state, applied: true };
  return { ...state, applied: false };
}
