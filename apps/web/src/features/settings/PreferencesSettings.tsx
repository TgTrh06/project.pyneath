import { useSyncExternalStore } from 'react';
import type { HintMode, SocraticLanguage } from '@pyneath/contracts';
import { cn } from '../../shared/lib/cn';

export interface SocraticStudioPreferences {
  preferredLanguage: SocraticLanguage;
  defaultHintMode: HintMode;
  autoExpandBktTrace: boolean;
}

const STORAGE_KEY = 'pyneath.socraticPrefs';

const DEFAULT_PREFS: SocraticStudioPreferences = {
  preferredLanguage: 'vi',
  defaultHintMode: 'adaptive',
  autoExpandBktTrace: false,
};

let currentPrefs: SocraticStudioPreferences = DEFAULT_PREFS;
let loaded = false;
const listeners = new Set<() => void>();

function loadPrefs(): SocraticStudioPreferences {
  if (loaded) return currentPrefs;
  loaded = true;
  if (typeof localStorage === 'undefined') return currentPrefs;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SocraticStudioPreferences>;
      currentPrefs = {
        preferredLanguage: parsed.preferredLanguage === 'en' ? 'en' : 'vi',
        defaultHintMode:
          parsed.defaultHintMode === 'socratic_strict' || parsed.defaultHintMode === 'guided'
            ? parsed.defaultHintMode
            : 'adaptive',
        autoExpandBktTrace: Boolean(parsed.autoExpandBktTrace),
      };
    }
  } catch {
    // Storage optional
  }
  return currentPrefs;
}

export function getSocraticPreferences(): SocraticStudioPreferences {
  return loadPrefs();
}

export function updateSocraticPreferences(patch: Partial<SocraticStudioPreferences>): SocraticStudioPreferences {
  currentPrefs = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentPrefs));
  } catch {
    // Storage optional
  }
  listeners.forEach(listener => listener());
  return currentPrefs;
}

export function useSocraticPreferences(): SocraticStudioPreferences {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => getSocraticPreferences(),
    () => DEFAULT_PREFS,
  );
}

const HINT_MODE_OPTIONS: Array<{ value: HintMode; label: string; desc: string }> = [
  {
    value: 'adaptive',
    label: 'Thích ứng ZPD (Khuyên dùng)',
    desc: 'Tự động nâng dần mức gợi ý L1 → L4 theo xác suất làm chủ BKT và lỗi sai.',
  },
  {
    value: 'socratic_strict',
    label: 'Socratic Thuần (Gợi mở tối đa)',
    desc: 'Ưu tiên câu hỏi phản tư L1–L2, hạn chế gợi ý bước chi tiết.',
  },
  {
    value: 'guided',
    label: 'Hướng dẫn từng bước nhỏ',
    desc: 'Ưu tiên chia nhỏ thành bước vi mô L3–L4 nhưng vẫn giữ 0% rò rỉ đáp án.',
  },
];

export function PreferencesSettings({ onNotice }: { onNotice?: (text: string) => void }) {
  const prefs = useSocraticPreferences();

  return (
    <div className="grid gap-3" data-testid="socratic-preferences-panel">
      {/* Preferred Tutor Language */}
      <div className="grid gap-1.5 rounded-[2px] border border-border bg-card/85 px-3.5 py-3">
        <strong className="text-xs font-semibold text-foreground">Ngôn ngữ gia sư mặc định</strong>
        <span className="text-[11px] text-muted-foreground">
          Áp dụng cho lời gợi ý Socratic, tên khái niệm trên Đồ thị KG và phân tích lỗi Eedi.
        </span>
        <div className="mt-1 grid grid-cols-2 gap-1.5" role="group" aria-label="Ngôn ngữ gia sư mặc định">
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
                  updateSocraticPreferences({ preferredLanguage: opt.value });
                  onNotice?.(`Đã chuyển ngôn ngữ mặc định sang ${opt.label}.`);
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

      {/* Default Hint Mode */}
      <div className="grid gap-1.5 rounded-[2px] border border-border bg-card/85 px-3.5 py-3">
        <strong className="text-xs font-semibold text-foreground">Chế độ dẫn dắt Socratic</strong>
        <div className="mt-1 grid gap-1.5" role="group" aria-label="Chế độ dẫn dắt Socratic">
          {HINT_MODE_OPTIONS.map(opt => {
            const active = prefs.defaultHintMode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  updateSocraticPreferences({ defaultHintMode: opt.value });
                  onNotice?.(`Đã chọn chế độ: ${opt.label}.`);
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

      {/* Auto-expand BKT & Trace drawer */}
      <div className="flex items-center justify-between gap-3 rounded-[2px] border border-border bg-card/85 px-3.5 py-2.5">
        <div className="grid gap-0.5">
          <strong className="text-xs font-semibold text-foreground">
            Tự mở ngăn 3-Agent &amp; BKT Trace sau mỗi lượt
          </strong>
          <span className="text-[11px] leading-relaxed text-muted-foreground">
            Giữ mở chi tiết công thức Corbett-Anderson BKT và kết quả SymPy Guardrail thay vì thu gọn.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.autoExpandBktTrace}
          aria-label="Tự mở ngăn 3-Agent & BKT Trace sau mỗi lượt"
          onClick={() => {
            const next = !prefs.autoExpandBktTrace;
            updateSocraticPreferences({ autoExpandBktTrace: next });
            onNotice?.(`Tự mở ngăn BKT Trace: ${next ? 'Đã bật' : 'Đã tắt'}.`);
          }}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-[2px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
            prefs.autoExpandBktTrace ? 'border-primary bg-primary' : 'border-border bg-muted',
          )}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 rounded-[1px] bg-background shadow-2xs transition-transform',
              prefs.autoExpandBktTrace ? 'translate-x-5.5' : 'translate-x-0.5',
            )}
          />
        </button>
      </div>
    </div>
  );
}
