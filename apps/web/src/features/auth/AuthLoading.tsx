import { VeroMascot } from '../../shared/components/brand/BrandMark';
import { Skeleton, useSlowLoading } from '../../shared/components/ui';

export function AuthLoading() {
  const slow = useSlowLoading(true, 4000);

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
      <div className="page-enter flex w-full max-w-xs flex-col items-center gap-3 text-center" role="status" aria-live="polite">
        <VeroMascot className="size-16 drop-shadow-xs" alt="Vero đang kiểm tra phiên" />
        <div className="space-y-1">
          <p className="m-0 text-sm font-semibold text-foreground">Đang khởi tạo không gian Verune…</p>
          <p className="m-0 text-xs text-muted-foreground">
            {slow
              ? 'Máy chủ đang khởi động hoặc đồng bộ phiên doanh nghiệp, vui lòng đợi thêm giây lát.'
              : 'Đang kiểm tra trạng thái phiên đăng nhập của bạn.'}
          </p>
        </div>
        <div className="mt-1 w-44 space-y-2">
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="mx-auto h-2 w-2/3 rounded-full" />
        </div>
      </div>
    </main>
  );
}
