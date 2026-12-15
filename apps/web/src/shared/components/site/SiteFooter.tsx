import { Button } from '../ui';
import { ThemeSelect } from '../../theme/ThemeSelect';

export function SiteFooter({ showTheme = true }: { showTheme?: boolean }) {
  const scrollToTop = () => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  return (
    <footer className="w-full border-t border-border/80 bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-5 py-8 sm:flex-row sm:items-center sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <a className="text-base font-bold tracking-tight text-foreground" href="#home">
            Pyneath<span className="text-primary">.</span>
          </a>
          <p className="text-sm text-muted-foreground">Một khoảng yên. Một bước nhỏ.</p>
        </div>
        <div className="flex items-center gap-2.5">
          {showTheme && <ThemeSelect />}
          <Button variant="outline" size="sm" className="rounded-[2px]" type="button" onClick={scrollToTop}>
            Về đầu trang
          </Button>
        </div>
      </div>
    </footer>
  );
}
