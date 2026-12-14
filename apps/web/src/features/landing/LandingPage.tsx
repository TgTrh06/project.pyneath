import { useEffect } from 'react';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { Badge, Card, CardContent, buttonVariants } from '../../shared/components/ui';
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
    <div
      ref={landingRef}
      className="public-page min-h-screen bg-background bg-paper-grain text-foreground"
      id="home"
    >
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:border focus:border-border focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>
      <SiteHeader signedIn={signedIn} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="focus:outline-none">
        <section className="mx-auto grid max-w-6xl gap-8 px-4 pt-10 pb-14 sm:px-6 lg:pt-14 lg:pb-20" aria-labelledby="lp-title">
          <div className="flex items-center gap-2.5">
            <span className="h-px w-8 bg-primary/60" aria-hidden="true" />
            <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              HỆ ĐA TÁC TỬ NEURO-SYMBOLIC CHO CÔNG VIỆC TRI THỨC CÁ NHÂN
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div className="grid gap-5">
              <h1 id="lp-title" className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]">
                Lập kế hoạch chính xác.
                <br />
                <span className="text-primary">Giữ trọn nhịp tập trung.</span>
              </h1>
              <div className="grid gap-4">
                <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                  Pyneath kết hợp tri thức dự án (RAG + Task DAG), hiệu chỉnh thời gian cá nhân (Empirical Bayes) và bộ giải tối ưu lịch (OR-Tools CP-SAT) để sắp xếp ngày làm việc không đè thói quen.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <a className={buttonVariants({ size: 'lg' })} href={entryHref}>
                    {cta}
                  </a>
                  <span className="text-xs text-muted-foreground">
                    {signedIn
                      ? 'Mở lại không gian 6 trụ cột của riêng bạn.'
                      : 'Tạo tài khoản cá nhân để bắt đầu với lịch tối ưu.'}
                  </span>
                </div>
              </div>
            </div>

            <TrailPreview />
          </div>

          <div className="border-t border-border/60 pt-5">
            <a
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-opacity hover:opacity-80"
              href="#how-it-works"
            >
              Khám phá vòng lặp năng suất <span aria-hidden="true">↓</span>
            </a>
          </div>
        </section>

        <section
          className="mx-auto grid max-w-6xl gap-8 border-t border-border/70 px-4 py-14 sm:px-6 lg:py-20"
          id="how-it-works"
          tabIndex={-1}
          aria-labelledby="lp-how-title"
        >
          <div className="grid gap-2">
            <p className="text-xs font-semibold tracking-widest text-primary uppercase">
              TỪ TÀI LIỆU ĐẾN LỊCH CHẶT CHẼ
            </p>
            <h2 id="lp-how-title" className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              Phân rã DAG. Hiệu chỉnh Bayes.
              <br />
              <span className="text-muted-foreground">Xếp lịch CP-SAT &amp; Bàn giao ngữ cảnh.</span>
            </h2>
          </div>

          <ol className="grid gap-4 md:grid-cols-3">
            <li className="grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
              <Badge variant="outline" className="w-fit font-mono" aria-hidden="true">
                01
              </Badge>
              <div className="grid gap-1.5">
                <h3 className="text-base font-semibold text-foreground">Nạp tài liệu RAG &amp; tách Task DAG.</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Đưa đặc tả dự án hoặc đề cương vào kho tri thức; Multi-Agent phân rã thành đồ thị việc có phụ thuộc và tải nhận thức.
                </p>
              </div>
            </li>
            <li className="grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
              <Badge variant="outline" className="w-fit font-mono" aria-hidden="true">
                02
              </Badge>
              <div className="grid gap-1.5">
                <h3 className="text-base font-semibold text-foreground">Tối ưu Time-block &amp; bảo vệ Thói quen.</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  OR-Tools CP-SAT tự động xếp khối Deep Work vào đỉnh năng lượng E(h), né cứng khung giờ thói quen và hỗ trợ Re-plan khi trễ.
                </p>
              </div>
            </li>
            <li className="grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
              <Badge variant="outline" className="w-fit font-mono" aria-hidden="true">
                03
              </Badge>
              <div className="grid gap-1.5">
                <h3 className="text-base font-semibold text-foreground">Pomodoro &amp; Ghi chú Bàn giao Ngữ cảnh.</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Thực thi theo chặng, ghi nhận gián đoạn thực tế để cập nhật Empirical Bayes và để lại Context Handover cho phiên kế tiếp.
                </p>
              </div>
            </li>
          </ol>

          <div>
            <a className={buttonVariants({ variant: 'link', className: 'px-0' })} href={entryHref}>
              {signedIn ? 'Mở không gian làm việc' : 'Bắt đầu với không gian cá nhân'}
            </a>
          </div>
        </section>

        <section
          className="border-y border-border/70 bg-muted/35 py-14 lg:py-20"
          id="experience"
          tabIndex={-1}
          aria-labelledby="lp-return-title"
        >
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div className="grid gap-4">
              <p className="text-xs font-semibold tracking-widest text-primary uppercase">KIẾN TRÚC TẬP TRUNG 6 TRỤ CỘT</p>
              <h2 id="lp-return-title" className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
                Lập lịch chặt chẽ.
                <br />
                <em className="not-italic text-primary">Kiểm soát toàn quyền.</em>
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Mọi thay đổi của Multi-Agent Studio đều đi qua Plan Diff có bằng chứng thực thi từng bước, hỗ trợ Approve 1 chạm và Undo 1 chạm tức thời mà dữ liệu công việc luôn riêng tư.
              </p>
              <p className="text-sm font-medium text-foreground">Đồng hành cùng Marten: Calm Botanical Precision.</p>
            </div>

            <Card>
              <CardContent className="grid place-items-center gap-4 p-8 text-center">
                <figure className="grid place-items-center gap-3">
                  <MartenMascot size="lg" pose="happy" label="Mascot Marten của Pyneath" />
                  <figcaption className="text-xs text-muted-foreground">
                    Marten theo dõi Trace đa tác tử và nhịp Pomodoro cùng bạn.
                  </figcaption>
                </figure>
              </CardContent>
            </Card>
          </div>
        </section>

        <section
          className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:py-20"
          id="before-you-start"
          tabIndex={-1}
          aria-labelledby="lp-before-title"
        >
          <div className="grid content-start gap-3">
            <p className="text-xs font-semibold tracking-widest text-primary uppercase">CÂU HỎI THƯỜNG GẶP</p>
            <h2 id="lp-before-title" className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              Minh bạch cách
              <br />
              Pyneath vận hành.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Hệ thống được thiết kế cho người làm việc tri thức cá nhân: rõ ràng, giải thích được và hoàn tác an toàn.
            </p>
          </div>

          <div className="grid gap-3">
            <details className="group rounded-xl border border-border bg-card p-4 shadow-xs">
              <summary className="cursor-pointer font-semibold text-foreground marker:text-primary">
                Không gian làm việc gồm những gì?
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                6 mục gọn nhẹ: <strong className="font-semibold text-foreground">Hôm nay</strong> kèm Ghi chú tiếp nối,{' '}
                <strong className="font-semibold text-foreground">Sổ dự án</strong> dạng sổ tay kèm tài liệu đính kèm,{' '}
                <strong className="font-semibold text-foreground">Lịch ngày</strong> tự sắp xếp khi trễ,{' '}
                <strong className="font-semibold text-foreground">Thói quen</strong> có khung giờ bảo vệ cố định,{' '}
                <strong className="font-semibold text-foreground">Trợ lý Marten</strong> và{' '}
                <strong className="font-semibold text-foreground">Nhìn lại</strong>.
              </p>
            </details>

            <details className="group rounded-xl border border-border bg-card p-4 shadow-xs">
              <summary className="cursor-pointer font-semibold text-foreground marker:text-primary">
                AI có tự ý sửa lịch của tôi không?
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                <strong className="font-semibold text-foreground">Không.</strong> Marten chỉ tạo đề xuất sau khi kiểm tra không trùng thói quen; lịch thật chỉ thay đổi khi bạn bấm Áp dụng ngay và luôn có nút Hoàn tác.
              </p>
            </details>

            <details className="group rounded-xl border border-border bg-card p-4 shadow-xs">
              <summary className="cursor-pointer font-semibold text-foreground marker:text-primary">
                Khi bị trễ lịch giữa ngày thì xử lý thế nào?
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                Bấm nút <strong className="font-semibold text-foreground">Sắp xếp lại lịch</strong> ngay trên Lịch ngày hoặc trang Hôm nay để tự động xếp lại các việc dang dở mà không đè lên khung giờ Thói quen.
              </p>
            </details>
          </div>
        </section>

        <section
          className="mx-auto grid max-w-4xl justify-items-center gap-4 border-t border-border/70 px-4 py-16 text-center sm:px-6"
          aria-labelledby="lp-closing-title"
        >
          <p className="text-xs font-semibold tracking-widest text-primary uppercase">
            SẴN SÀNG LÀM CHỦ QUỸ THỜI GIAN
          </p>
          <h2 id="lp-closing-title" className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
            Lịch rõ ràng.
            <br />
            <em className="not-italic text-primary">Hiệu suất bền vững.</em>
          </h2>
          <a className={cn(buttonVariants({ size: 'lg' }), 'mt-2')} href={entryHref}>
            {cta}
          </a>
          <p className="text-xs text-muted-foreground">
            Bắt đầu tổ chức dự án, giữ nhịp thói quen và làm việc tập trung hơn mỗi ngày.
          </p>
        </section>
      </main>

      <SiteFooter showTheme={false} />
    </div>
  );
}
