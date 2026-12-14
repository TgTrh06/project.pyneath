import { Button } from '../ui';
import { ThemeSelect } from '../../theme/ThemeSelect';

export function SiteFooter({ showTheme = true }: { showTheme?: boolean }) {
  const scrollToTop = () => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  return (
    <footer className="mx-auto w-full max-w-6xl border-t border-border/80 px-4 py-8 sm:px-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <a className="text-base font-bold tracking-tight text-foreground" href="#home">
            Pyneath<span className="text-primary">.</span>
          </a>
          <p className="text-sm text-muted-foreground">Một khoảng yên. Một bước nhỏ.</p>
        </div>
        <div className="flex items-center gap-2.5">
          {showTheme && <ThemeSelect />}
          <Button variant="outline" size="sm" type="button" onClick={scrollToTop}>
            Về đầu trang
          </Button>
        </div>
      </div>
    </footer>
  );
}
