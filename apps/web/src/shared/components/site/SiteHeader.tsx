import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { StaticIcon } from '../icons/StaticIcons';
import { Button, buttonVariants } from '../ui';
import { cn } from '../../lib/cn';
import { ThemeSelect } from '../../theme/ThemeSelect';

export function SiteHeader({
  signedIn = false,
  showTheme = true,
  actions,
}: {
  signedIn?: boolean;
  showTheme?: boolean;
  actions?: ReactNode;
}) {
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [headerState, setHeaderState] = useState<'top' | 'hidden' | 'visible'>('top');

  useEffect(() => {
    let previousY = Math.max(0, window.scrollY);
    let distance = 0;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
      const delta = y - previousY;
      previousY = y;
      if (y <= 84) {
        distance = 0;
        setHeaderState('top');
        return;
      }
      if (Math.sign(delta) !== Math.sign(distance)) distance = 0;
      distance += delta;
      if (Math.abs(distance) >= 12) {
        setHeaderState(distance > 0 ? 'hidden' : 'visible');
        distance = 0;
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const pendingMenuHref = useRef<string | null>(null);
  const closeMenu = (href?: string) => {
    pendingMenuHref.current = href ?? null;
    setMenuClosing(true);
  };

  useEffect(() => {
    if (!menuClosing) return;
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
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

  const effectiveState = menuOpen ? 'visible' : headerState;

  return (
    <>
      <div className="sticky top-0 z-40 w-full px-3 pt-3 sm:px-6 sm:pt-4">
        <header
          className={cn(
            'mx-auto max-w-6xl rounded-2xl border border-border/80 bg-card/85 px-4 py-3 shadow-sm backdrop-blur-md transition-transform duration-200 sm:px-6',
            effectiveState === 'hidden' && '-translate-y-[120%]',
          )}
        >
          <div className="flex items-center justify-between gap-4">
            <a
              className="flex items-center gap-2 rounded-lg px-1 py-0.5 text-lg font-bold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              href="#home"
              aria-label="Pyneath, trang giới thiệu"
            >
              <svg className="h-7 w-7 text-primary" viewBox="0 0 32 36" aria-hidden="true" fill="none">
                <path
                  d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
              <span>
                Pyneath<span className="text-primary">.</span>
              </span>
            </a>

            <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground lg:flex" aria-label="Trang giới thiệu">
              <a className="transition-colors hover:text-foreground" href="#how-it-works">
                Cách hoạt động
              </a>
              <a className="transition-colors hover:text-foreground" href="#experience">
                Tinh thần của Pyneath
              </a>
            </nav>

            <div className="hidden items-center gap-2.5 lg:flex">
              {showTheme && <ThemeSelect />}
              {actions}
              <a className={buttonVariants({ size: 'sm' })} href={signedIn ? '#return' : '#register'}>
                {signedIn ? 'Mở không gian làm việc' : 'Bắt đầu ngay'}
              </a>
            </div>

            <Button
              ref={menuButtonRef}
              variant="outline"
              size="sm"
              className="lg:hidden"
              type="button"
              aria-label="Mở menu"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
            >
              <span>Menu</span>
              <StaticIcon name="menu" size={16} />
            </Button>
          </div>
        </header>
      </div>

      <dialog
        ref={menuRef}
        id={menuId}
        className={cn(
          'm-auto w-[min(92vw,24rem)] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs transition-opacity duration-150',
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
        <div className="flex items-center justify-between border-b border-border pb-3">
          <span className="text-sm font-semibold text-foreground">Điều hướng</span>
          <Button type="button" variant="outline" size="icon" aria-label="Đóng menu" onClick={() => closeMenu()}>
            <StaticIcon name="x" size={15} />
          </Button>
        </div>

        <nav className="grid gap-2.5 py-4" aria-label="Menu trang giới thiệu">
          <a
            className="rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            href="#how-it-works"
            onClick={event => {
              event.preventDefault();
              closeMenu('#how-it-works');
            }}
          >
            Cách hoạt động
          </a>
          <a
            className="rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            href="#experience"
            onClick={event => {
              event.preventDefault();
              closeMenu('#experience');
            }}
          >
            Tinh thần của Pyneath
          </a>
          <a
            className={cn(buttonVariants({ size: 'default' }), 'mt-1 w-full justify-center')}
            href={signedIn ? '#return' : '#register'}
            onClick={event => {
              event.preventDefault();
              closeMenu(signedIn ? '#return' : '#register');
            }}
          >
            {signedIn ? 'Mở không gian làm việc' : 'Bắt đầu ngay'}
          </a>
          {!signedIn && (
            <div className="grid gap-1.5 pt-2">
              <p className="text-xs text-muted-foreground">Tạo tài khoản cá nhân để bắt đầu.</p>
              <a
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full justify-center')}
                href="#login"
                onClick={event => {
                  event.preventDefault();
                  closeMenu('#login');
                }}
              >
                Đăng nhập
              </a>
            </div>
          )}
        </nav>

        {showTheme && (
          <div className="border-t border-border pt-3">
            <ThemeSelect />
          </div>
        )}
      </dialog>
    </>
  );
}
