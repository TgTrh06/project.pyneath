import { useEffect, useState } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n';
import { Button } from './button';

export function useSlowLoading(loading: boolean, thresholdMs = 4000): boolean {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), thresholdMs);
    return () => clearTimeout(timer);
  }, [loading, thresholdMs]);

  return slow;
}

export function SlowLoadingNotice({
  visible,
  onRetry,
  message,
}: {
  visible: boolean;
  onRetry?: () => void;
  message?: string;
}) {
  const { bi } = useI18n();
  if (!visible) return null;
  const text =
    message ??
    bi(
      'Hệ thống đang khởi động hoặc truy vấn dữ liệu từ máy chủ, vui lòng chờ thêm giây lát…',
      'Waking up or querying data from the server, please wait a moment…',
    );
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="slow-loading-notice"
      className="page-enter flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/30 bg-amber-soft/75 px-4 py-3 text-xs text-foreground"
    >
      <div className="flex items-center gap-2.5">
        <Clock className="size-4 shrink-0 text-amber" aria-hidden="true" />
        <span>{text}</span>
      </div>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          <span>{bi('Thử lại', 'Retry')}</span>
        </Button>
      )}
    </div>
  );
}
