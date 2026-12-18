import { stopNarration } from '../../shared/audio/soundEngine';
import { updateGamePreferences, useGamePreferences, type GamePreferences } from '../../shared/theme/gamePreferences';
import { cn } from '../../shared/lib/cn';

const TOGGLES: ReadonlyArray<{
  key: keyof GamePreferences;
  label: string;
  description: string;
}> = [
  {
    key: 'autoPhaseTheme',
    label: 'Tự động đổi giao diện Đêm / Ngày theo pha',
    description: 'Chuyển mượt sang nền tối khi vào Màn Đêm và nền sáng dịu khi bước sang Bình Minh.',
  },
  {
    key: 'cinematicOverlays',
    label: 'Hiệu ứng Lật Thẻ Vai Trò đầu Đêm 1',
    description: 'Hiển thị thẻ công bố vai trò bí mật ngay khi Quản Trò Chồn Thông mở màn ván đấu.',
  },
  {
    key: 'autoFlowDefault',
    label: 'Nhịp ván tự động (Auto-Flow AI & Đếm ngược)',
    description: 'Mặc định bật đồng hồ đếm ngược theo pha và tự gọi AI hành động khi mở pha mới.',
  },
  {
    key: 'sfxEnabled',
    label: 'Âm thanh hiệu ứng (Web Audio SFX)',
    description: 'Phát tiếng chuông mộc nhẹ khi chuyển đêm/ngày, bỏ phiếu và kết thúc ván đấu.',
  },
  {
    key: 'ttsNarratorEnabled',
    label: 'Giọng đọc Quản Trò Chồn Thông (vi-VN TTS)',
    description: 'Đọc lời dẫn chuyển pha của Quản Trò Chồn Thông bằng giọng tiếng Việt trình duyệt.',
  },
];

export function PreferencesSettings({ onNotice }: { onNotice?: (text: string) => void }) {
  const prefs = useGamePreferences();

  const toggle = (key: keyof GamePreferences, label: string) => {
    const next = !prefs[key];
    updateGamePreferences({ [key]: next });
    if (key === 'ttsNarratorEnabled' && !next) {
      stopNarration();
    }
    onNotice?.(`${label}: ${next ? 'Đã bật' : 'Đã tắt'}.`);
  };

  return (
    <div className="grid gap-2.5" data-testid="game-preferences-panel">
      {TOGGLES.map(item => {
        const checked = prefs[item.key];
        return (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 rounded-[2px] border border-border bg-card/85 px-3.5 py-2.5"
          >
            <div className="grid gap-0.5">
              <strong className="text-xs font-semibold text-foreground">{item.label}</strong>
              <span className="text-[11px] leading-relaxed text-muted-foreground">{item.description}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              aria-label={item.label}
              data-testid={`pref-switch-${item.key}`}
              onClick={() => toggle(item.key, item.label)}
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-[2px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                checked ? 'border-primary bg-primary' : 'border-border bg-muted',
              )}
            >
              <span
                className={cn(
                  'inline-block h-4 w-4 rounded-[1px] bg-background shadow-2xs transition-transform',
                  checked ? 'translate-x-5.5' : 'translate-x-0.5',
                )}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}
