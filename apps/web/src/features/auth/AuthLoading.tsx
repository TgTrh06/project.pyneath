import { VeroMascot } from '../../shared/components/brand/BrandMark';
import { useSlowLoading } from '../../shared/components/ui/loading-feedback';
import { useI18n } from '../../shared/i18n';

export function AuthLoading() {
  const { bi } = useI18n();
  const slow = useSlowLoading(true, 4000);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#061417] p-6 text-[#f4fafb]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(46,196,214,0.16)_0%,rgba(12,43,48,0.42)_38%,rgba(6,20,23,0.96)_76%)]"
      />
      <div
        className="auth-stagger relative z-10 flex w-full max-w-xs flex-col items-center gap-4 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="relative grid size-20 place-items-center rounded-2xl border border-white/14 bg-[#0b2025]/88 shadow-[0_16px_44px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <VeroMascot
            className="size-14 animate-pulse drop-shadow-sm"
            alt={bi('Vero đang kiểm tra phiên', 'Vero checking session')}
          />
        </div>
        <div className="space-y-1.5">
          <p className="m-0 text-[15px] font-semibold tracking-tight text-[#f6fafb]">
            {bi('Đang khởi tạo không gian Verune…', 'Initializing Verune Workspace…')}
          </p>
          <p className="m-0 text-[13px] leading-relaxed text-[#9cbac1]">
            {slow
              ? bi(
                  'Máy chủ đang khởi động hoặc đồng bộ phiên doanh nghiệp, vui lòng đợi thêm giây lát.',
                  'Server is warming up or syncing your enterprise session, please wait a moment.',
                )
              : bi(
                  'Đang kiểm tra trạng thái phiên đăng nhập của bạn.',
                  'Checking your authentication session status.',
                )}
          </p>
        </div>
        <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-white/10">
          <div className="skeleton-shimmer h-full w-full rounded-full bg-[#2ec4d6]/55" />
        </div>
      </div>
    </main>
  );
}
