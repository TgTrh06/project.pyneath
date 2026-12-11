import { useEffect, useId, useRef, useState } from 'react';
import {
  PALETTES,
  resolveTheme,
  setPalette,
  setTheme,
  usePalette,
  useTheme,
  type Theme,
} from './theme';
import './theme-select.css';

function ModeIcon({ resolved }: { resolved: 'light' | 'dark' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {resolved === 'dark' ? (
        <path
          d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.7" />
          <path
            d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12.5 9.5 17 19 7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const MODE_OPTIONS: Array<{ value: Theme; label: string }> = [
  { value: 'system', label: 'Hệ thống' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
];

export function PaletteSettingsSection() {
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);

  return (
    <div style={{ display: 'grid', gap: '14px' }}>
      <div>
        <p className="theme-popover-heading">Chế độ hiển thị</p>
        <div className="theme-mode-segmented" role="group" aria-label="Chế độ hiển thị">
          {MODE_OPTIONS.map(opt => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={theme === opt.value}
              onClick={() => setTheme(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="theme-popover-heading">Bảng màu thiên nhiên</p>
        <div className="palette-card-list" role="group" aria-label="Chọn bảng màu cá nhân">
          {PALETTES.map(item => {
            const active = palette === item.id;
            const accentSwatch = resolved === 'dark' ? item.accentDark : item.accentLight;
            return (
              <button
                key={item.id}
                type="button"
                className="palette-card-btn"
                aria-pressed={active}
                onClick={() => setPalette(item.id)}
              >
                <span className="palette-card-left">
                  <span className="palette-dual-swatch" aria-hidden="true">
                    <span style={{ background: item.outerSwatch }} />
                    <span style={{ background: accentSwatch }} />
                  </span>
                  <span className="palette-card-meta">
                    <strong>{item.name}</strong>
                    <small>{item.tagline}</small>
                  </span>
                </span>
                {active && <CheckIcon />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ThemeSelect() {
  const theme = useTheme();
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);
  const currentPalette = PALETTES.find(item => item.id === palette) ?? PALETTES[0];

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      requestAnimationFrame(() => buttonRef.current?.focus());
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="theme-popover-wrap">
      <button
        ref={buttonRef}
        type="button"
        className="secondary theme-popover-trigger"
        aria-label={`Giao diện và bảng màu: ${currentPalette.name}`}
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen(v => !v)}
      >
        <span className="theme-popover-swatch-dot" aria-hidden="true" />
        <ModeIcon resolved={resolved} />
        <span className="theme-popover-label">{currentPalette.name}</span>
      </button>

      {open && (
        <div id={popoverId} className="theme-popover-panel" role="dialog" aria-label="Tùy chỉnh giao diện và bảng màu">
          <PaletteSettingsSection />
        </div>
      )}
    </div>
  );
}
