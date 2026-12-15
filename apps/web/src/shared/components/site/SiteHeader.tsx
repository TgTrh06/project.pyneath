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

  return (
    <>
      <header className="pointer-events-none sticky top-0 z-40 w-full px-3 pt-3 sm:px-6">
        <div className="ethereal-glass pointer-events-auto mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-2xl px-4 sm:px-5">
          <a
            className="flex items-center gap-2 rounded-md px-1 py-0.5 text-[15px] font-semibold tracking-tight text-foreground"
            href="#home"
            aria-label="Pyneath, trang giới thiệu"
          >
            <svg className="h-5 w-5 text-primary" viewBox="0 0 32 36" aria-hidden="true" fill="none">
              <path
                d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
            <span>
              Pyneath<span className="text-primary">.</span>
            </span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground lg:flex" aria-label="Trang giới thiệu">
            <a className="transition-colors hover:text-foreground" href="#how-it-works">
              Cách hoạt động
            </a>
            <a className="transition-colors hover:text-foreground" href="#experience">
              Kiến trúc hệ thống
            </a>
            <a className="transition-colors hover:text-foreground" href="#before-you-start">
              Câu hỏi thường gặp
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            {showTheme && <ThemeSelect />}
            {actions}
            {!signedIn && (
              <a className={buttonVariants({ variant: 'ghost' })} href="#login">
                Đăng nhập
              </a>
            )}
            <a className={buttonVariants({ size: 'default' })} href={signedIn ? '#return' : '#register'}>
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
            <StaticIcon name="menu" size={14} />
          </Button>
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
            Cách hoạt động
          </a>
          <a
            className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            href="#experience"
            onClick={event => {
              event.preventDefault();
              closeMenu('#experience');
            }}
          >
            Kiến trúc hệ thống
          </a>
          <a
            className={cn(buttonVariants({ size: 'default' }), 'mt-1.5 w-full justify-center')}
            href={signedIn ? '#return' : '#register'}
            onClick={event => {
              event.preventDefault();
              closeMenu(signedIn ? '#return' : '#register');
            }}
          >
            {signedIn ? 'Mở không gian làm việc' : 'Bắt đầu ngay'}
          </a>
          {!signedIn && (
            <div className="grid gap-1 pt-2">
              <p className="m-0 text-xs text-muted-foreground">Tạo tài khoản cá nhân để bắt đầu.</p>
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
          <div className="border-t border-border pt-2.5">
            <ThemeSelect />
          </div>
        )}
      </dialog>
    </>
  );
}
