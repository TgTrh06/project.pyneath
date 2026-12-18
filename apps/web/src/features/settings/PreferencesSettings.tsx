import { useSyncExternalStore } from 'react';
import type { ChessLanguage, HintMode } from '@pyneath/contracts';
import { cn } from '../../shared/lib/cn';

export interface ChessCoachingPreferences {
  preferredLanguage: ChessLanguage;
  defaultHintMode: HintMode;
  autoReplayRefutation: boolean;
}

const STORAGE_KEY = 'pyneath.chessPrefs';

const DEFAULT_PREFS: ChessCoachingPreferences = {
  preferredLanguage: 'vi',
  defaultHintMode: 'adaptive',
  autoReplayRefutation: true,
};

let currentPrefs: ChessCoachingPreferences = DEFAULT_PREFS;
let loaded = false;
const listeners = new Set<() => void>();

function loadPrefs(): ChessCoachingPreferences {
  if (loaded) return currentPrefs;
  loaded = true;
  if (typeof localStorage === 'undefined') return currentPrefs;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChessCoachingPreferences>;
      currentPrefs = {
        preferredLanguage: parsed.preferredLanguage === 'en' ? 'en' : 'vi',
        defaultHintMode:
          parsed.defaultHintMode === 'socratic_strict' || parsed.defaultHintMode === 'guided'
            ? parsed.defaultHintMode
            : 'adaptive',
        autoReplayRefutation:
          typeof parsed.autoReplayRefutation === 'boolean' ? parsed.autoReplayRefutation : true,
      };
    }
  } catch {
    // Storage optional
  }
  return currentPrefs;
}

export function getChessPreferences(): ChessCoachingPreferences {
  return loadPrefs();
}

export function updateChessPreferences(
  patch: Partial<ChessCoachingPreferences>,
): ChessCoachingPreferences {
  currentPrefs = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentPrefs));
  } catch {
    // Storage optional
  }
  listeners.forEach(listener => listener());
  return currentPrefs;
}

export function useChessPreferences(): ChessCoachingPreferences {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => getChessPreferences(),
    () => DEFAULT_PREFS,
  );
}

const HINT_MODE_OPTIONS: Array<{ value: HintMode; label: string; desc: string }> = [
  {
    value: 'adaptive',
    label: 'Tự động theo tiến độ (Khuyên dùng)',
    desc: 'Huấn luyện viên tự điều chỉnh mức gợi ý từ câu hỏi định hướng đến chỉ rõ quân cần chú ý.',
  },
  {
    value: 'socratic_strict',
    label: 'Hỏi gợi mở nhẹ',
    desc: 'Ưu tiên đặt câu hỏi chiến thuật để bạn tự tính biến và tìm nước đi tốt nhất.',
  },
  {
    value: 'guided',
    label: 'Chia từng bước nhỏ',
    desc: 'Tập trung thu hẹp vùng nguy hiểm và quân cờ liên quan nhưng không bao giờ đọc thẳng đáp án.',
  },
];

export function PreferencesSettings({ onNotice }: { onNotice?: (text: string) => void }) {
  const prefs = useChessPreferences();

  return (
    <div className="grid gap-3" data-testid="chess-preferences-panel">
      {/* Preferred Coaching Language */}
      <div className="grid gap-1.5 rounded-[2px] border border-border bg-card/85 px-3.5 py-3">
        <strong className="text-xs font-semibold text-foreground">Ngôn ngữ huấn luyện</strong>
        <span className="text-[11px] text-muted-foreground">
          Áp dụng cho nhận xét trên bàn cờ, gợi ý chiến thuật và tên bài học.
        </span>
        <div className="mt-1 grid grid-cols-2 gap-1.5" role="group" aria-label="Ngôn ngữ huấn luyện">
          {[
            { value: 'vi' as const, label: 'Tiếng Việt (VI)' },
            { value: 'en' as const, label: 'English (EN)' },
          ].map(opt => {
            const active = prefs.preferredLanguage === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  updateChessPreferences({ preferredLanguage: opt.value });
                  onNotice?.(`Đã chuyển ngôn ngữ huấn luyện sang ${opt.label}.`);
                }}
                className={cn(
                  'h-8 cursor-pointer rounded-[2px] border px-2.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary/14 text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hint Mode */}
      <div className="grid gap-1.5 rounded-[2px] border border-border bg-card/85 px-3.5 py-3">
        <strong className="text-xs font-semibold text-foreground">Phong cách gợi ý</strong>
        <div className="mt-1 grid gap-1.5" role="group" aria-label="Phong cách gợi ý">
          {HINT_MODE_OPTIONS.map(opt => {
            const active = prefs.defaultHintMode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  updateChessPreferences({ defaultHintMode: opt.value });
                  onNotice?.(`Đã chọn phong cách: ${opt.label}.`);
                }}
                className={cn(
                  'grid cursor-pointer gap-0.5 rounded-[2px] border px-3 py-2 text-left transition-colors',
                  active
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                <span className="text-[11px] leading-relaxed text-muted-foreground">{opt.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Auto-replay refutation preview */}
      <div className="flex items-center justify-between gap-3 rounded-[2px] border border-border bg-card/85 px-3.5 py-2.5">
        <div className="grid gap-0.5">
          <strong className="text-xs font-semibold text-foreground">
            Tự động phát lại nước phản đòn trên bàn cờ
          </strong>
          <span className="text-[11px] leading-relaxed text-muted-foreground">
            Khi đi nước chưa chuẩn, bàn cờ sẽ chiếu nhanh đòn đáp trả của đối thủ rồi trả lại thế cờ để bạn thử lại.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.autoReplayRefutation}
          aria-label="Tự động phát lại nước phản đòn trên bàn cờ"
          onClick={() => {
            const next = !prefs.autoReplayRefutation;
            updateChessPreferences({ autoReplayRefutation: next });
            onNotice?.(`Tự động phát lại nước phản đòn: ${next ? 'Đã bật' : 'Đã tắt'}.`);
          }}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-[2px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
            prefs.autoReplayRefutation ? 'border-primary bg-primary' : 'border-border bg-muted',
          )}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 rounded-[1px] bg-background shadow-2xs transition-transform',
              prefs.autoReplayRefutation ? 'translate-x-5.5' : 'translate-x-0.5',
            )}
          />
        </button>
      </div>
    </div>
  );
}
