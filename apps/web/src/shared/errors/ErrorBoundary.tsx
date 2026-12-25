import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { VeroMascot } from '../components/brand/BrandMark';
import { biText, getLocale } from '../i18n';
import { logFrontendError } from '../logging/logger';

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };
  static getDerivedStateFromError(): State {
    return { hasError: true };
  }
  componentDidCatch(): void {
    logFrontendError({ event: 'react_render_error', area: 'react' });
  }
  render(): ReactNode {
    if (this.state.hasError) {
      const locale = getLocale();
      return (
        <main className="flex min-h-dvh w-full items-center justify-center bg-background p-6 text-foreground">
          <section
            role="alert"
            className="flex w-full max-w-md flex-col items-center rounded-2xl border border-border bg-card p-7 text-center shadow-panel"
          >
            <VeroMascot className="size-16" />
            <p className="m-0 mt-3 font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
              {biText(locale, 'ĐÃ CÓ SỰ CỐ HIỂN THỊ', 'DISPLAY ERROR')}
            </p>
            <h1 className="m-0 mt-1.5 text-lg font-semibold tracking-tight text-foreground">
              {biText(locale, 'Trang này cần được tải lại.', 'This page needs to be reloaded.')}
            </h1>
            <p className="m-0 mt-2 text-sm leading-relaxed text-muted-foreground">
              {biText(
                locale,
                'Không có nội dung hóa đơn hay dữ liệu riêng tư nào được đưa vào nhật ký lỗi.',
                'No invoice contents or private workspace data were included in the error log.',
              )}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{biText(locale, 'Tải lại trang', 'Reload page')}</span>
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
