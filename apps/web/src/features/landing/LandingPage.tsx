import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { SOFT_EASE } from '../../shared/lib/motion';
import {
  CpsatScheduleMiniVisual,
  FloatingLightMotes,
  LandingParallaxForest,
  MartenSanctuaryStage,
  OrbitalHandoverMiniVisual,
  PixelCornerTicks,
  RagDagMiniVisual,
} from './LandingVisuals';
import { TrailPreview } from './TrailPreview';

const FAQ_ITEMS = [
  {
    id: 'workspace',
    question: 'Không gian làm việc gồm những gì?',
    answer:
      '6 mục gọn nhẹ: Hôm nay kèm Ghi chú tiếp nối, Sổ dự án kèm tài liệu đính kèm, Lịch ngày trục giờ thực, Thói quen có ma trận 7 ngày & khung giờ bảo vệ, Trợ lý Marten và Nhìn lại.',
  },
  {
    id: 'ai-control',
    question: 'AI có tự ý sửa lịch của tôi không?',
    answer:
      'Không. Marten chỉ tạo đề xuất sau khi kiểm tra không trùng thói quen; lịch thật chỉ thay đổi khi bạn bấm Áp dụng ngay và luôn có nút Hoàn tác 1 chạm.',
  },
  {
    id: 'replan',
    question: 'Khi bị trễ lịch giữa ngày thì xử lý thế nào?',
    answer:
      'Bấm nút Sắp xếp lại lịch ngay trên Lịch ngày hoặc trang Hôm nay để tự động xếp lại các việc dang dở mà không đè lên khung giờ Thói quen.',
  },
] as const;

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const closingRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const faqGroupId = useId();
  const [openFaqId, setOpenFaqId] = useState<string>('workspace');

  const cta = signedIn ? 'Mở không gian làm việc' : 'Bắt đầu ngay';
  const entryHref = signedIn ? '#return' : '#register';

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Pyneath — Trợ lý sắp xếp lịch & giữ nhịp tập trung cá nhân';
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

  const bentoPillars = [
    {
      num: '01',
      title: 'Đưa ghi chú vào, tách thành việc dễ làm.',
      body: 'Tải lên tài liệu hoặc ghi chú dự án; Pyneath tự động chia thành từng bước nhỏ theo đúng thứ tự cần làm trước sau.',
      visual: <RagDagMiniVisual />,
    },
    {
      num: '02',
      title: 'Tự sắp lịch, giữ trọn giờ nghỉ & thói quen.',
      body: 'Tự động xếp việc quan trọng vào khung giờ bạn tỉnh táo nhất, luôn chừa chỗ cho thói quen cố định và dễ dàng xếp lại khi bị trễ.',
      visual: <CpsatScheduleMiniVisual />,
    },
    {
      num: '03',
      title: 'Tập trung theo chặng, mai mở ra làm tiếp ngay.',
      body: 'Làm việc theo chặng ngắn vừa sức, tự học thời lượng thật của bạn qua từng phiên và giữ lại ghi chú tiếp nối cho lần mở kế tiếp.',
      visual: <OrbitalHandoverMiniVisual />,
    },
  ];

  const revealMotion = prefersReduced
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.18 },
      };

  return (
    <div className="public-page min-h-dvh overflow-x-clip bg-background text-foreground" id="home">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[2px] focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>

      <SiteHeader signedIn={signedIn} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="focus:outline-none">
        {/* Section 1: Seamless Full-Bleed Ethereal Pixel-Modern Hero (Fixed Navbar floats cleanly on top) */}
        <section
          ref={heroRef}
          className="ethereal-sky relative w-full overflow-hidden border-b border-border/70 pt-28 sm:pt-32 lg:pt-36"
          aria-labelledby="lp-title"
        >
          {/* Subtle Architectural Pixel Grid Overlay */}
          <div aria-hidden="true" className="ethereal-pixel-grid pointer-events-none absolute inset-0" />

          {/* Ambient Aurora Halo & Floating Square Pixel Motes */}
          <div
            aria-hidden="true"
            className="ethereal-aurora pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[min(780px,95vw)] -translate-x-1/2 rounded-full bg-[var(--canopy-glow)] blur-3xl"
          />
          <FloatingLightMotes />

          <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8">
            {/* Centered Hero Copy */}
            <div className="mx-auto grid max-w-3xl justify-items-center gap-5 text-center">
              <span className="ethereal-glass-pixel relative inline-flex items-center gap-2 rounded-[2px] px-3.5 py-1 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                <StaticIcon name="sparkle" size={12} />
                <span>Trợ lý sắp xếp ngày làm việc cá nhân</span>
              </span>

              <h1
                id="lp-title"
                className="m-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[54px] lg:leading-[1.08]"
              >
                Lập kế hoạch chính xác.{' '}
                <span className="text-primary">Giữ trọn nhịp tập trung.</span>
              </h1>

              <p className="m-0 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Biến tài liệu và đầu việc ngổn ngang thành lịch trình rõ ràng, tự thích ứng theo giờ bạn tỉnh táo nhất mà không bao giờ đè lên thói quen cá nhân.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <a className={cn(buttonVariants({ size: 'lg' }), 'h-11 rounded-[2px] px-6 shadow-sm')} href={entryHref}>
                  {cta}
                </a>
                <a
                  className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'ethereal-glass-pixel h-11 rounded-[2px] px-5')}
                  href="#how-it-works"
                >
                  Xem cách hoạt động ↓
                </a>
              </div>

              <p className="m-0 text-xs text-muted-foreground sm:text-[13px]">
                {signedIn
                  ? 'Mở lại không gian làm việc cá nhân của riêng bạn.'
                  : 'Tạo tài khoản cá nhân để bắt đầu tối ưu quỹ thời gian mỗi ngày.'}
              </p>

              {/* Balanced Non-Colliding Feature Status Strip */}
              <div
                aria-hidden="true"
                className="flex flex-wrap items-center justify-center gap-2 pt-1"
              >
                <span className="ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
                  <StaticIcon name="clock" size={12} className="text-primary" />
                  <span className="font-mono tabular-nums">25:00 · Tập trung sâu</span>
                </span>
                <span className="ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
                  <StaticIcon name="shield" size={12} className="text-chestnut" />
                  <span>Bảo vệ thói quen</span>
                </span>
                <span className="ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
                  <StaticIcon name="undo" size={12} className="text-primary" />
                  <span>Xem trước lịch · Hoàn tác 1 chạm</span>
                </span>
              </div>
            </div>

            {/* Interactive Pixel-Modern Frosted Stage */}
            <div className="mt-10 sm:mt-12">
              <TrailPreview />
            </div>
          </div>

          <LandingParallaxForest targetRef={heroRef} variant="hero" className="mt-6 sm:mt-8" />
        </section>

        {/* Section 2: Bento Pixel-Glass Feature Showcase */}
        <section
          className="w-full scroll-mt-24 border-b border-border/70 py-16 lg:py-20"
          id="how-it-works"
          tabIndex={-1}
          aria-labelledby="lp-how-title"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="m-0 mb-2 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                CÁCH PYNEATH HỖ TRỢ BẠN
              </p>
              <h2 id="lp-how-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Chia nhỏ đầu việc. Xếp lịch vừa sức.{' '}
                <span className="text-muted-foreground">Giữ trọn thói quen &amp; mạch làm việc.</span>
              </h2>
            </div>

            <ol className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
              {bentoPillars.map((item, idx) => (
                <m.li
                  key={item.num}
                  {...revealMotion}
                  transition={{ duration: 0.32, delay: prefersReduced ? 0 : idx * 0.08, ease: SOFT_EASE }}
                  className="ethereal-glass-pixel relative grid content-start gap-4 rounded-[2px] p-5 transition-colors hover:border-primary/40"
                >
                  <PixelCornerTicks />
                  {item.visual}
                  <div className="grid gap-1.5">
                    <span className="font-mono text-xs font-medium text-primary" aria-hidden="true">
                      {item.num}
                    </span>
                    <h3 className="m-0 text-base font-semibold text-foreground">{item.title}</h3>
                    <p className="m-0 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                  </div>
                </m.li>
              ))}
            </ol>
          </div>
        </section>

        {/* Section 3: Architecture & Pixel Marten Sanctuary Stage */}
        <section
          className="w-full scroll-mt-24 border-b border-border/70 bg-muted/20 py-16 lg:py-20"
          id="experience"
          tabIndex={-1}
          aria-labelledby="lp-return-title"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <m.div
              {...revealMotion}
              transition={{ duration: 0.34, ease: SOFT_EASE }}
              className="grid gap-4"
            >
              <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                BẠN LUÔN LÀM CHỦ LỊCH TRÌNH
              </p>
              <h2 id="lp-return-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Lập lịch rõ ràng. <span className="text-primary">Kiểm soát toàn quyền.</span>
              </h2>
              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Mọi đề xuất của Trợ lý Marten đều hiển thị rõ thay đổi để bạn xem trước, hỗ trợ Áp dụng 1 chạm và Hoàn tác tức thì trong khi dữ liệu luôn hoàn toàn riêng tư.
              </p>
              <ul className="m-0 grid list-none gap-2 p-0 pt-1 text-sm text-foreground">
                <li className="flex items-center gap-2">
                  <StaticIcon name="check" size={14} className="shrink-0 text-primary" />
                  <span>Không tự ý sửa lịch — luôn xem trước mọi thay đổi trước khi áp dụng</span>
                </li>
                <li className="flex items-center gap-2">
                  <StaticIcon name="check" size={14} className="shrink-0 text-primary" />
                  <span>Bảo vệ cứng khung giờ Thói quen &amp; nhịp nghỉ phục hồi</span>
                </li>
                <li className="flex items-center gap-2">
                  <StaticIcon name="check" size={14} className="shrink-0 text-primary" />
                  <span>Tự học nhịp làm việc thật để ước lượng thời gian sát thực tế hơn mỗi tuần</span>
                </li>
              </ul>
              <div className="pt-1">
                <a className={buttonVariants({ variant: 'link', className: 'px-0' })} href={entryHref}>
                  {signedIn ? 'Mở không gian làm việc →' : 'Bắt đầu với không gian cá nhân →'}
                </a>
              </div>
            </m.div>

            <m.div
              {...revealMotion}
              transition={{ duration: 0.38, delay: prefersReduced ? 0 : 0.08, ease: SOFT_EASE }}
            >
              <MartenSanctuaryStage />
            </m.div>
          </div>
        </section>

        {/* Section 4: Smooth Animated FAQ Accordion */}
        <section
          className="w-full scroll-mt-24 border-b border-border/70 py-16 lg:py-20"
          id="before-you-start"
          tabIndex={-1}
          aria-labelledby="lp-before-title"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="grid content-start gap-2.5">
              <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                CÂU HỎI THƯỜNG GẶP
              </p>
              <h2 id="lp-before-title" className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Minh bạch cách Pyneath vận hành.
              </h2>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                Thiết kế cho người làm việc tri thức cá nhân: nhanh gọn, giải thích được và hoàn tác an toàn.
              </p>
            </div>

            <div className="ethereal-glass-pixel relative grid divide-y divide-border/80 overflow-hidden rounded-[2px]">
              <PixelCornerTicks />
              {FAQ_ITEMS.map(item => {
                const isOpen = openFaqId === item.id;
                const panelId = `${faqGroupId}-${item.id}`;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(current => (current === item.id ? '' : item.id))}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/25"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                          isOpen && 'rotate-180 text-primary',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <m.div
                          id={panelId}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: prefersReduced ? 0 : 0.2, ease: SOFT_EASE }}
                          className="overflow-hidden"
                        >
                          <p className="m-0 px-5 pb-4 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                            {item.answer}
                          </p>
                        </m.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 5: Ethereal Closing Horizon CTA */}
        <section
          ref={closingRef}
          className="ethereal-sky relative w-full overflow-hidden pt-16 sm:pt-20"
          aria-labelledby="lp-closing-title"
        >
          <div aria-hidden="true" className="ethereal-pixel-grid pointer-events-none absolute inset-0" />
          <div className="relative z-10 mx-auto grid max-w-6xl justify-items-center gap-3.5 px-5 pb-4 text-center sm:px-8">
            <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
              SẴN SÀNG LÀM CHỦ QUỸ THỜI GIAN
            </p>
            <h2 id="lp-closing-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Lịch rõ ràng. <span className="text-primary">Hiệu suất bền vững.</span>
            </h2>
            <p className="m-0 max-w-lg text-sm text-muted-foreground sm:text-base">
              Bước vào một không gian yên tĩnh, gọn nhẹ và tôn trọng nhịp tập trung tự nhiên của bạn.
            </p>
            <a className={cn(buttonVariants({ size: 'lg' }), 'mt-2 h-11 rounded-[2px] px-6 shadow-sm')} href={entryHref}>
              {cta}
            </a>
          </div>

          <LandingParallaxForest targetRef={closingRef} variant="closing" className="mt-6 opacity-90" />
        </section>
      </main>

      <SiteFooter showTheme={false} />
    </div>
  );
}
