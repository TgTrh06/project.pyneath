import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { PyneathLogo } from '../brand/BrandMark';
import { Button, buttonVariants } from '../ui';
import { cn } from '../../lib/cn';
import { ThemeToggle } from '../../theme/ThemeSelect';

export function SiteHeader({
  signedIn = false,
  signedInHref = '#accountant/queue',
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
  const pendingMenuHref = useRef<string | null>(null);
  const menuRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (href?: string) => {
    pendingMenuHref.current = href ?? null;
    setMenuOpen(false);
  };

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
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card/90 backdrop-blur-md">
        <div
          data-testid="navbar-bar"
          className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr]"
        >
          <a
            className="inline-flex w-fit items-center gap-2.5 justify-self-start rounded-md py-1 text-[16px] font-bold tracking-tight text-foreground"
            href="#home"
            aria-label="Pyneath, trang giới thiệu"
          >
            <PyneathLogo className="h-6 w-6 text-primary" />
            <span>Pyneath</span>
          </a>

          <nav
            className="hidden items-center gap-7 text-sm font-medium text-muted-foreground lg:flex lg:justify-self-center"
            aria-label="Điều hướng giới thiệu"
          >
            <a className="transition-colors hover:text-foreground" href="#features">
              Năng lực lõi
            </a>
            <a className="transition-colors hover:text-foreground" href="#workflow">
              Quy trình 3 chiều
            </a>
            <a className="transition-colors hover:text-foreground" href="#security-faq">
              Bảo mật &amp; Hỏi đáp
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex lg:justify-self-end">
            {showTheme && <ThemeToggle />}
            {actions ?? (
              <>
                {!signedIn && (
                  <a
                    href="#register"
                    data-testid="header-register-btn"
                    className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-9 px-3.5 text-[13px] font-medium')}
                  >
                    Đăng ký doanh nghiệp
                  </a>
                )}
                <a
                  href={targetHref}
                  data-testid="header-login-btn"
                  className={cn(buttonVariants({ size: 'sm' }), 'h-9 px-4 text-[13px] font-semibold')}
                >
                  {signedIn ? 'Vào hệ thống' : 'Đăng nhập'}
                </a>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            {showTheme && <ThemeToggle />}
            <Button
              ref={menuButtonRef}
              type="button"
              variant="outline"
              size="icon"
              aria-label="Mở menu"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      <dialog
        id={menuId}
        ref={menuRef}
        aria-label="Menu điều hướng"
        onCancel={e => {
          e.preventDefault();
          closeMenu();
        }}
        className="m-0 h-dvh w-screen max-w-none bg-background p-0 text-foreground backdrop:bg-black/40"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-6">
            <a
              href="#home"
              onClick={() => closeMenu('#home')}
              className="inline-flex items-center gap-2.5 text-[16px] font-bold text-foreground"
            >
              <PyneathLogo className="h-6 w-6 text-primary" />
              <span>Pyneath</span>
            </a>
            <Button type="button" variant="outline" size="icon" aria-label="Đóng menu" onClick={() => closeMenu()}>
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="grid gap-1 p-4 text-sm font-medium">
            <a
              href="#features"
              onClick={e => {
                e.preventDefault();
                closeMenu('#features');
              }}
              className="rounded-md px-3 py-2.5 text-foreground hover:bg-muted"
            >
              Năng lực lõi
            </a>
            <a
              href="#workflow"
              onClick={e => {
                e.preventDefault();
                closeMenu('#workflow');
              }}
              className="rounded-md px-3 py-2.5 text-foreground hover:bg-muted"
            >
              Quy trình 3 chiều
            </a>
            <a
              href="#security-faq"
              onClick={e => {
                e.preventDefault();
                closeMenu('#security-faq');
              }}
              className="rounded-md px-3 py-2.5 text-foreground hover:bg-muted"
            >
              Bảo mật &amp; Hỏi đáp
            </a>
            <div className="mt-4 grid gap-2 border-t border-border pt-4">
              {!signedIn && (
                <a
                  href="#register"
                  onClick={() => closeMenu()}
                  className={cn(buttonVariants({ variant: 'outline' }), 'w-full justify-center')}
                >
                  Đăng ký doanh nghiệp
                </a>
              )}
              <a
                href={targetHref}
                onClick={() => closeMenu()}
                className={cn(buttonVariants(), 'w-full justify-center')}
              >
                {signedIn ? 'Vào hệ thống' : 'Đăng nhập'}
              </a>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
