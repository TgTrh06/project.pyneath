import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { StaticIcon } from '../icons/StaticIcons';
import { Button, buttonVariants } from '../ui';
import { cn } from '../../lib/cn';
import { ThemeSelect } from '../../theme/ThemeSelect';

export function SiteHeader({
  signedIn = false,
  signedInHref = '#today',
  showTheme = true,
  actions,
}: {
  signedIn?: boolean;
  signedInHref?: string;
  showTheme?: boolean;
  actions?: ReactNode;
}) {
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);

  const pendingMenuHref = useRef<string | null>(null);
  const closeMenu = (href?: string) => {
    pendingMenuHref.current = href ?? null;
    setMenuClosing(true);
  };

  useEffect(() => {
    if (!menuClosing) return;
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150;
    const timer = window.setTimeout(() => {
      setMenuOpen(false);
      setMenuClosing(false);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [menuClosing]);

  useEffect(() => {
    if (menuOpen || !pendingMenuHref.current) return;
    const href = pendingMenuHref.current;
    pendingMenuHref.current = null;
    const frame = requestAnimationFrame(() => {
      window.location.hash = href;
      const target = document.getElementById(href.slice(1));
      target?.scrollIntoView({ block: 'start' });
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [menuOpen]);

  const menuRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const dialog = menuRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      if (!desktop.matches) menuButtonRef.current?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  const targetHref = signedIn ? signedInHref : '#login';

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 w-full pt-3">
        <div className="mx-auto w-full max-w-6xl px-2 sm:px-3">
          <div
            data-testid="navbar-bar"
            className="ethereal-glass-pixel pointer-events-auto relative flex h-14 items-center justify-between gap-4 rounded-[2px] px-3 sm:px-5 lg:grid lg:grid-cols-[1fr_auto_1fr]"
          >
            <span className="pointer-events-none absolute inset-0 select-none" aria-hidden="true">
              <span className="absolute top-1 left-1 h-[3px] w-[3px] bg-primary/55" />
              <span className="absolute top-1 right-1 h-[3px] w-[3px] bg-primary/55" />
              <span className="absolute bottom-1 left-1 h-[3px] w-[3px] bg-primary/55" />
              <span className="absolute right-1 bottom-1 h-[3px] w-[3px] bg-primary/55" />
            </span>

            <a
              className="flex items-center gap-2 justify-self-start rounded-[2px] py-0.5 text-[15px] font-semibold tracking-tight text-foreground"
              href="#home"
              aria-label="Pyneath, trang giới thiệu"
            >
              <svg className="h-5 w-5 text-primary" viewBox="0 0 24 24" aria-hidden="true" fill="none" shapeRendering="crispEdges">
                <rect x="11" y="18" width="2" height="4" fill="currentColor" />
                <rect x="4" y="14" width="16" height="4" fill="currentColor" />
                <rect x="6" y="10" width="12" height="4" fill="currentColor" />
                <rect x="8" y="6" width="8" height="4" fill="currentColor" />
                <rect x="10" y="3" width="4" height="3" fill="currentColor" />
              </svg>
              <span>
                Pyneath<span className="text-primary">.</span>
              </span>
            </a>

            <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground lg:flex lg:justify-self-center" aria-label="Trang giới thiệu">
              <a className="transition-colors hover:text-foreground" href="#how-it-works">
                Phương pháp
              </a>
              <a className="transition-colors hover:text-foreground" href="#experience">
                Lộ trình
              </a>
              <a className="transition-colors hover:text-foreground" href="#before-you-start">
                Hỏi đáp
              </a>
            </nav>

            <div className="hidden items-center gap-2.5 lg:flex lg:justify-self-end">
              {showTheme && <ThemeSelect variant="window" side="bottom" align="end" />}
              {actions}
              <a
                className={cn(
                  buttonVariants({ variant: signedIn ? 'default' : 'outline', size: 'default' }),
                  'rounded-[2px]',
                  !signedIn && 'border-border/90 bg-background/75',
                )}
                href={targetHref}
              >
                {signedIn ? 'Mở bàn cờ' : 'Đăng nhập'}
              </a>
            </div>

            <Button
              ref={menuButtonRef}
              variant="outline"
              size="sm"
              className="rounded-[2px] lg:hidden"
              type="button"
              aria-label="Mở menu"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
            >
              <span>Menu</span>
              <StaticIcon name="menu" size={14} />
            </Button>
          </div>
        </div>
      </header>

      <dialog
        ref={menuRef}
        id={menuId}
        className={cn(
          'm-auto w-[min(92vw,22rem)] rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-[2px] transition-opacity duration-150',
          menuClosing ? 'opacity-0' : 'opacity-100',
        )}
        aria-label="Menu Pyneath"
        onCancel={event => {
          event.preventDefault();
          closeMenu();
        }}
        onClick={event => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          ) {
            closeMenu();
          }
        }}
      >
        <div className="flex items-center justify-between border-b border-border pb-2.5">
          <span className="text-xs font-semibold text-foreground">Điều hướng</span>
          <Button type="button" variant="ghost" size="icon" aria-label="Đóng menu" onClick={() => closeMenu()}>
            <StaticIcon name="x" size={14} />
          </Button>
        </div>

        <nav className="grid gap-1.5 py-3" aria-label="Menu trang giới thiệu">
          <a
            className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            href="#how-it-works"
            onClick={event => {
              event.preventDefault();
              closeMenu('#how-it-works');
            }}
          >
            Phương pháp
          </a>
          <a
            className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            href="#experience"
            onClick={event => {
              event.preventDefault();
              closeMenu('#experience');
            }}
          >
            Lộ trình
          </a>
          <a
            className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            href="#before-you-start"
            onClick={event => {
              event.preventDefault();
              closeMenu('#before-you-start');
            }}
          >
            Hỏi đáp
          </a>
          <a
            className={cn(
              buttonVariants({ variant: signedIn ? 'default' : 'outline', size: 'default' }),
              'mt-1.5 w-full justify-center rounded-[2px]',
            )}
            href={targetHref}
            onClick={event => {
              event.preventDefault();
              closeMenu(targetHref);
            }}
          >
            {signedIn ? 'Mở bàn cờ' : 'Đăng nhập'}
          </a>
        </nav>

        {showTheme && (
          <div className="border-t border-border pt-2.5">
            <ThemeSelect className="w-full" />
          </div>
        )}
      </dialog>
    </>
  );
}
