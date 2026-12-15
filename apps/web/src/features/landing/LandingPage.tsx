import { useEffect } from 'react';
import { MartenMeadowCluster, ForestHorizonBackdrop } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { TrailPreview } from './TrailPreview';
import { useRevealOnce } from './useRevealOnce';

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  const landingRef = useRevealOnce();
  const cta = signedIn ? 'Mở không gian làm việc' : 'Bắt đầu ngay';
  const entryHref = signedIn ? '#return' : '#register';

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Pyneath — Hệ đa tác tử tối ưu hiệu suất cá nhân';
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(location.hash.slice(1) || 'home');
      target?.scrollIntoView({ block: 'start' });
      if (target && target.id !== 'home') target.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      document.title = previousTitle;
    };
  }, []);

  return (
    <div ref={landingRef} className="public-page min-h-dvh bg-background text-foreground" id="home">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>
      <SiteHeader signedIn={signedIn} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="focus:outline-none">
        {/* Hero Architectural Section */}
        <section
          className="botanical-mist relative mx-auto max-w-6xl overflow-hidden border-x border-b border-border/70 px-4 pt-12 pb-16 sm:px-8 lg:pt-16 lg:pb-24"
          aria-labelledby="lp-title"
        >
          <p className="m-0 mb-4 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
            HỆ ĐA TÁC TỬ NEURO-SYMBOLIC CHO CÔNG VIỆC TRI THỨC CÁ NHÂN
          </p>

          <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div className="grid gap-5">
              <h1
                id="lp-title"
                className="m-0 text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.1]"
              >
                Lập kế hoạch chính xác.
                <br />
                <span className="text-primary">Giữ trọn nhịp tập trung.</span>
              </h1>
              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Pyneath kết hợp tri thức dự án (RAG + Task DAG), hiệu chỉnh thời gian cá nhân (Empirical Bayes) và bộ giải tối ưu lịch (OR-Tools CP-SAT) để sắp xếp ngày làm việc không đè thói quen.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a className={buttonVariants({ size: 'lg' })} href={entryHref}>
                  {cta}
                </a>
                <a className={buttonVariants({ variant: 'outline', size: 'lg' })} href="#how-it-works">
                  Xem cách hoạt động ↓
                </a>
              </div>
              <p className="m-0 text-xs text-muted-foreground">
                {signedIn
                  ? 'Mở lại không gian làm việc cá nhân của riêng bạn.'
                  : 'Tạo tài khoản cá nhân để bắt đầu tối ưu quỹ thời gian mỗi ngày.'}
              </p>
            </div>

            <TrailPreview />
          </div>
          <ForestHorizonBackdrop variant="landing" className="pointer-events-none absolute inset-x-0 bottom-0 opacity-65" />
        </section>

        {/* How it Works — 3-Cell Hairline Grid */}
        <section
          className="mx-auto max-w-6xl border-x border-b border-border/70"
          id="how-it-works"
          tabIndex={-1}
          aria-labelledby="lp-how-title"
        >
          <div className="border-b border-border/70 px-4 py-10 sm:px-8">
            <p className="m-0 mb-2 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
              TỪ TÀI LIỆU ĐẾN LỊCH CHẶT CHẼ
            </p>
            <h2 id="lp-how-title" className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Phân rã DAG. Hiệu chỉnh Bayes.{' '}
              <span className="text-muted-foreground">Xếp lịch CP-SAT &amp; Bàn giao ngữ cảnh.</span>
            </h2>
          </div>

          <ol className="m-0 grid list-none divide-y divide-border/70 p-0 md:grid-cols-3 md:divide-x md:divide-y-0">
            <li className="grid content-start gap-2.5 p-6 sm:p-8">
              <span className="font-mono text-xs font-medium text-primary" aria-hidden="true">
                01
              </span>
              <h3 className="m-0 text-sm font-semibold text-foreground">Nạp tài liệu RAG &amp; tách Task DAG.</h3>
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                Đưa đặc tả dự án hoặc đề cương vào kho tri thức; Multi-Agent phân rã thành đồ thị việc có phụ thuộc và tải nhận thức.
              </p>
            </li>
            <li className="grid content-start gap-2.5 p-6 sm:p-8">
              <span className="font-mono text-xs font-medium text-primary" aria-hidden="true">
                02
              </span>
              <h3 className="m-0 text-sm font-semibold text-foreground">Tối ưu Time-block &amp; bảo vệ Thói quen.</h3>
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                OR-Tools CP-SAT tự động xếp khối Deep Work vào đỉnh năng lượng E(h), né cứng khung giờ thói quen và hỗ trợ Re-plan khi trễ.
              </p>
            </li>
            <li className="grid content-start gap-2.5 p-6 sm:p-8">
              <span className="font-mono text-xs font-medium text-primary" aria-hidden="true">
                03
              </span>
              <h3 className="m-0 text-sm font-semibold text-foreground">Pomodoro &amp; Ghi chú Bàn giao Ngữ cảnh.</h3>
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                Thực thi theo chặng, ghi nhận gián đoạn thực tế để cập nhật Empirical Bayes và để lại Context Handover cho phiên kế tiếp.
              </p>
            </li>
          </ol>
        </section>

        {/* Architecture & Marten Showcase */}
        <section
          className="mx-auto max-w-6xl border-x border-b border-border/70 bg-muted/20 px-4 py-12 sm:px-8 lg:py-16"
          id="experience"
          tabIndex={-1}
          aria-labelledby="lp-return-title"
        >
          <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div className="grid gap-3">
              <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                KIẾN TRÚC 6 TRỤ CỘT
              </p>
              <h2 id="lp-return-title" className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Lập lịch chặt chẽ. <span className="text-primary">Kiểm soát toàn quyền.</span>
              </h2>
              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Mọi đề xuất của Trợ lý Marten đều đi qua Plan Diff có bằng chứng thực thi 6 bước, hỗ trợ Áp dụng 1 chạm và Hoàn tác 1 chạm tức thời trong khi dữ liệu luôn riêng tư.
              </p>
              <div className="pt-1">
                <a className={buttonVariants({ variant: 'link', className: 'px-0' })} href={entryHref}>
                  {signedIn ? 'Mở không gian làm việc →' : 'Bắt đầu với không gian cá nhân →'}
                </a>
              </div>
            </div>

            <div className="grid place-items-center gap-3 rounded-lg border border-border bg-background p-6 text-center">
              <div className="flex items-end">
                <MartenMascot size="md" pose="happy" label="Mascot Marten của Pyneath" />
                <MartenMeadowCluster className="-ml-3" />
              </div>
              <p className="m-0 text-xs text-muted-foreground">
                Marten đồng hành trong Trợ lý AI và từng chặng Pomodoro.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ Hairline Split */}
        <section
          className="mx-auto grid max-w-6xl gap-8 border-x border-b border-border/70 px-4 py-12 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:py-16"
          id="before-you-start"
          tabIndex={-1}
          aria-labelledby="lp-before-title"
        >
          <div className="grid content-start gap-2.5">
            <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
              CÂU HỎI THƯỜNG GẶP
            </p>
            <h2 id="lp-before-title" className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Minh bạch cách Pyneath vận hành.
            </h2>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Thiết kế cho người làm việc tri thức cá nhân: nhanh gọn, giải thích được và hoàn tác an toàn.
            </p>
          </div>

          <div className="grid divide-y divide-border rounded-lg border border-border bg-background">
            <details className="p-4">
              <summary className="cursor-pointer text-[13px] font-semibold text-foreground marker:text-primary">
                Không gian làm việc gồm những gì?
              </summary>
              <p className="mt-2 mb-0 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                6 mục gọn nhẹ: <strong className="font-medium text-foreground">Hôm nay</strong> kèm Ghi chú tiếp nối,{' '}
                <strong className="font-medium text-foreground">Sổ dự án</strong> kèm tài liệu đính kèm,{' '}
                <strong className="font-medium text-foreground">Lịch ngày</strong> trục giờ thực,{' '}
                <strong className="font-medium text-foreground">Thói quen</strong> có ma trận 7 ngày &amp; khung giờ bảo vệ,{' '}
                <strong className="font-medium text-foreground">Trợ lý Marten</strong> và{' '}
                <strong className="font-medium text-foreground">Nhìn lại</strong>.
              </p>
            </details>

            <details className="p-4">
              <summary className="cursor-pointer text-[13px] font-semibold text-foreground marker:text-primary">
                AI có tự ý sửa lịch của tôi không?
              </summary>
              <p className="mt-2 mb-0 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                <strong className="font-medium text-foreground">Không.</strong> Marten chỉ tạo đề xuất sau khi kiểm tra không trùng thói quen; lịch thật chỉ thay đổi khi bạn bấm Áp dụng ngay và luôn có nút Hoàn tác.
              </p>
            </details>

            <details className="p-4">
              <summary className="cursor-pointer text-[13px] font-semibold text-foreground marker:text-primary">
                Khi bị trễ lịch giữa ngày thì xử lý thế nào?
              </summary>
              <p className="mt-2 mb-0 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                Bấm nút <strong className="font-medium text-foreground">Sắp xếp lại lịch</strong> ngay trên Lịch ngày hoặc trang Hôm nay để tự động xếp lại các việc dang dở mà không đè lên khung giờ Thói quen.
              </p>
            </details>
          </div>
        </section>

        {/* Closing CTA */}
        <section
          className="botanical-mist relative mx-auto grid max-w-6xl justify-items-center gap-3 overflow-hidden border-x border-b border-border/70 px-4 pt-14 pb-20 text-center sm:px-8"
          aria-labelledby="lp-closing-title"
        >
          <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
            SẴN SÀNG LÀM CHỦ QUỸ THỜI GIAN
          </p>
          <h2 id="lp-closing-title" className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Lịch rõ ràng. <span className="text-primary">Hiệu suất bền vững.</span>
          </h2>
          <a className={cn(buttonVariants({ size: 'lg' }), 'relative z-10 mt-2')} href={entryHref}>
            {cta}
          </a>
          <ForestHorizonBackdrop variant="landing" className="pointer-events-none absolute inset-x-0 bottom-0 opacity-75" />
        </section>
      </main>

      <SiteFooter showTheme={false} />
    </div>
  );
}
