import { VeroMascot } from '../../shared/components/brand/BrandMark';
import { useSlowLoading } from '../../shared/components/ui';

export function AuthLoading() {
  const slow = useSlowLoading(true, 4000);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#071511] p-6 text-[#f5faf7]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(137,221,180,0.14)_0%,rgba(16,47,40,0.35)_38%,rgba(7,21,17,0.96)_76%)]"
      />
      <div
        className="auth-stagger relative z-10 flex w-full max-w-xs flex-col items-center gap-4 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="relative grid size-20 place-items-center rounded-2xl border border-white/14 bg-[#0d221c]/85 shadow-[0_16px_44px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <VeroMascot className="size-14 animate-pulse drop-shadow-sm" alt="Vero đang kiểm tra phiên" />
        </div>
        <div className="space-y-1.5">
          <p className="m-0 text-[15px] font-semibold tracking-tight text-[#f8f7f2]">
            Đang khởi tạo không gian Verune…
          </p>
          <p className="m-0 text-[13px] leading-relaxed text-[#a8beb3]">
            {slow
              ? 'Máy chủ đang khởi động hoặc đồng bộ phiên doanh nghiệp, vui lòng đợi thêm giây lát.'
              : 'Đang kiểm tra trạng thái phiên đăng nhập của bạn.'}
          </p>
        </div>
        <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-white/10">
          <div className="skeleton-shimmer h-full w-full rounded-full bg-[#89ddb4]/45" />
        </div>
      </div>
    </main>
  );
}
