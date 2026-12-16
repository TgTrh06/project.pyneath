import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, m, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { SOFT_EASE } from '../../shared/lib/motion';
import {
  CpsatScheduleMiniVisual,
  DigitalPineScrollRail,
  FloatingLightMotes,
  LandingAmbientCanvas,
  LandingParallaxForest,
  MartenSanctuaryStage,
  OrbitalHandoverMiniVisual,
  PixelCornerTicks,
  PixelGrassCtaAccent,
  RagDagMiniVisual,
  SectionSkyParallax,
  type MiddleSectionId,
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
  {
    id: 'privacy',
    question: 'Dữ liệu cá nhân và quyền riêng tư với trợ lý AI được bảo vệ thế nào?',
    answer:
      'Mọi tài liệu, lịch trình và thói quen đều được cô lập theo tài khoản cá nhân, không dùng để huấn luyện mô hình chung và tự động lọc thông tin nhạy cảm. Marten luôn minh bạch vai trò trợ lý AI, chỉ đề xuất và chỉ áp dụng khi chính bạn xác nhận.',
  },
] as const;

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const howRef = useRef<HTMLElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const faqRef = useRef<HTMLElement>(null);
  const closingRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const faqGroupId = useId();
  const [openFaqId, setOpenFaqId] = useState<string>('workspace');
  const [railState, setRailState] = useState<{
    visible: boolean;
    activeId: MiddleSectionId | null;
    progress: number;
  }>({ visible: false, activeId: null, progress: 0 });

  useEffect(() => {
    let rafId = 0;
    const updateRail = () => {
      rafId = 0;
      const howEl = howRef.current;
      const expEl = experienceRef.current;
      const faqEl = faqRef.current;
      if (!howEl || !expEl || !faqEl) return;

      const mid = window.innerHeight * 0.5;
      const howRect = howEl.getBoundingClientRect();
      const expRect = expEl.getBoundingClientRect();
      const faqRect = faqEl.getBoundingClientRect();

      let activeId: MiddleSectionId | null = null;
      if (howRect.top <= mid && howRect.bottom > mid) {
        activeId = 'how-it-works';
      } else if (expRect.top <= mid && expRect.bottom > mid) {
        activeId = 'experience';
      } else if (faqRect.top <= mid && faqRect.bottom > mid) {
        activeId = 'before-you-start';
      }

      const visible = activeId !== null;
      const totalSpan = Math.max(1, faqRect.bottom - howRect.top - window.innerHeight * 0.6);
      const rawProgress = (mid - howRect.top) / totalSpan;
      const progress = Math.round(Math.max(0, Math.min(1, rawProgress)) * 100) / 100;

      setRailState(prev =>
        prev.visible === visible && prev.activeId === activeId && prev.progress === progress
          ? prev
          : { visible, activeId, progress },
      );
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(updateRail);
    };

    updateRail();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, []);

  const { scrollYProgress: howProgress } = useScroll({
    target: howRef,
    offset: ['start end', 'end start'],
  });
  const bentoY0 = useTransform(howProgress, [0, 1], [28, -22]);
  const bentoY1 = useTransform(howProgress, [0, 1], [12, -12]);
  const bentoY2 = useTransform(howProgress, [0, 1], [36, -28]);
  const bentoParallax = [bentoY0, bentoY1, bentoY2];

  const { scrollYProgress: expProgress } = useScroll({
    target: experienceRef,
    offset: ['start end', 'end start'],
  });
  const expLeftY = useTransform(expProgress, [0, 1], [24, -20]);
  const expRightY = useTransform(expProgress, [0, 1], [-20, 26]);

  const { scrollYProgress: faqProgress } = useScroll({
    target: faqRef,
    offset: ['start end', 'end start'],
  });
  const faqCardY = useTransform(faqProgress, [0, 1], [26, -22]);

  const rawPointerX = useMotionValue(0);
  const rawPointerY = useMotionValue(0);
  const pointerX = useSpring(rawPointerX, { stiffness: 55, damping: 22, mass: 0.9 });
  const pointerY = useSpring(rawPointerY, { stiffness: 55, damping: 22, mass: 0.9 });

  const handleHeroPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (prefersReduced || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    rawPointerX.set(nx);
    rawPointerY.set(ny);
  };

  const handleHeroPointerLeave = () => {
    rawPointerX.set(0);
    rawPointerY.set(0);
  };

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
      title: 'Gom đầu việc & khóa cứng giờ Thói quen.',
      body: 'Ghi nhanh đầu việc từ tài liệu hoặc dự án theo đúng thứ tự trước sau, đồng thời khóa cố định các khung giờ thói quen cá nhân.',
      visual: <RagDagMiniVisual />,
    },
    {
      num: '02',
      title: 'Marten phân tích & xếp lịch 1 chạm.',
      body: 'Tự động xếp việc nặng vào giờ bạn tỉnh táo nhất. Khi bị trễ hoặc phát sinh việc gấp, xem trước phương án đổi lịch và hoàn tác tức thì.',
      visual: <CpsatScheduleMiniVisual />,
    },
    {
      num: '03',
      title: 'Tập trung sâu & học dần tốc độ thật.',
      body: 'Làm việc theo chặng vừa sức kèm Ghi chú tiếp nối; mỗi phiên xong giúp Pyneath ước lượng sát thời lượng thật hơn để ngày mai đỡ vỡ lịch.',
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
    <div className="public-page relative min-h-dvh overflow-x-clip bg-background text-foreground" id="home">
      <LandingAmbientCanvas />
      <DigitalPineScrollRail
        visible={railState.visible}
        activeId={railState.activeId}
        progress={railState.progress}
      />

      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[2px] focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>

      <SiteHeader signedIn={signedIn} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="relative z-10 focus:outline-none">
        {/* Section 1: Full-Viewport 2-Column Hero with Towering Backdrop Forest & Dreamy 4-Layer Parallax */}
        <section
          ref={heroRef}
          onPointerMove={handleHeroPointerMove}
          onPointerLeave={handleHeroPointerLeave}
          className="ethereal-sky relative flex min-h-dvh w-full flex-col justify-center overflow-hidden border-b border-border/70 pt-20 pb-24 sm:pb-28"
          aria-labelledby="lp-title"
        >
          {/* Ambient Aurora Halo, Dreamy Mist & Glowing Square Pixel Fireflies */}
          <div
            aria-hidden="true"
            className="ethereal-aurora pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[min(780px,95vw)] -translate-x-1/2 rounded-full bg-[var(--canopy-glow)] blur-3xl"
          />
          <FloatingLightMotes pointerX={pointerX} pointerY={pointerY} />

          <div
            data-testid="hero-content"
            className="relative z-10 mx-auto w-full max-w-6xl px-5 py-2 sm:px-8"
          >
            <div
              data-testid="hero-grid"
              className="grid items-center gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:gap-10"
            >
              {/* Left Column: Pain Point, Promise & CTA */}
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.52, ease: SOFT_EASE }}
                className="grid justify-items-center gap-4 text-center lg:justify-items-start lg:text-left"
              >
                <span className="ethereal-glass-pixel relative inline-flex items-center gap-2 rounded-[2px] px-3.5 py-1 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                  <StaticIcon name="sparkle" size={12} />
                  <span>Trợ lý phân tích &amp; điều phối cá nhân</span>
                </span>

                <h1
                  id="lp-title"
                  className="m-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[50px] lg:leading-[1.08]"
                >
                  Lịch ngày linh hoạt.{' '}
                  <span className="block text-primary">Thói quen bất biến.</span>
                </h1>

                <p className="m-0 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                  Chỉ cần nói bằng ngôn ngữ tự nhiên khi kế hoạch biến động — Trợ lý Marten phân tích quỹ giờ thật của bạn, tự chèn hoặc dời lịch trong 1 chạm mà không bao giờ đè lên thói quen cá nhân.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
                  <a
                    className={cn(
                      buttonVariants({ size: 'lg' }),
                      'group relative h-11 overflow-visible rounded-[2px] px-6 shadow-sm',
                    )}
                    href={entryHref}
                  >
                    <PixelGrassCtaAccent />
                    <span className="relative z-10">{cta}</span>
                  </a>
                  <a
                    className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'ethereal-glass-pixel h-11 rounded-[2px] px-5')}
                    href="#how-it-works"
                  >
                    Xem cách hoạt động ↓
                  </a>
                </div>
              </m.div>

              {/* Right Column: Live Natural-Language Marten & Animated Timeline */}
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.56, delay: prefersReduced ? 0 : 0.1, ease: SOFT_EASE }}
                className="w-full min-w-0"
              >
                <TrailPreview />
              </m.div>
            </div>
          </div>

          <LandingParallaxForest
            targetRef={heroRef}
            variant="hero"
            pointerX={pointerX}
            pointerY={pointerY}
            className="absolute inset-x-0 bottom-0 z-0"
          />
        </section>

        {/* Section 2: Full-Screen Bento Pixel-Glass Feature Showcase */}
        <section
          ref={howRef}
          className="relative flex min-h-dvh w-full scroll-mt-24 flex-col justify-center overflow-hidden border-b border-border/70 py-20 lg:py-24"
          id="how-it-works"
          tabIndex={-1}
          aria-labelledby="lp-how-title"
        >
          <SectionSkyParallax targetRef={howRef} variant="bento" />
          <div className="relative z-10 mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8">
            <m.div
              {...revealMotion}
              transition={{ duration: 0.36, ease: SOFT_EASE }}
              className="mx-auto max-w-2xl text-center"
            >
              <p className="m-0 mb-2 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                CÁCH PYNEATH HỖ TRỢ BẠN
              </p>
              <h2 id="lp-how-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Chia nhỏ đầu việc. Xếp lịch vừa sức.{' '}
                <span className="text-muted-foreground">Giữ trọn thói quen &amp; mạch làm việc.</span>
              </h2>
            </m.div>

            <ol className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
              {bentoPillars.map((item, idx) => (
                <m.li
                  key={item.num}
                  {...revealMotion}
                  style={prefersReduced ? undefined : { y: bentoParallax[idx] }}
                  transition={{ duration: 0.38, delay: prefersReduced ? 0 : idx * 0.1, ease: SOFT_EASE }}
                  className="ethereal-glass-pixel relative grid content-start gap-4 rounded-[2px] p-5 will-change-transform transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40"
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

        {/* Section 3: Full-Screen Architecture & Pixel Marten Sanctuary Stage */}
        <section
          ref={experienceRef}
          className="relative flex min-h-dvh w-full scroll-mt-24 flex-col justify-center overflow-hidden border-b border-border/70 bg-muted/20 py-20 lg:py-24"
          id="experience"
          tabIndex={-1}
          aria-labelledby="lp-return-title"
        >
          <SectionSkyParallax targetRef={experienceRef} variant="marten" />
          <div className="relative z-10 mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <m.div
              initial={prefersReduced ? undefined : { opacity: 0, x: -16 }}
              whileInView={prefersReduced ? undefined : { opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              style={prefersReduced ? undefined : { y: expLeftY }}
              transition={{ duration: 0.38, ease: SOFT_EASE }}
              className="grid gap-4 will-change-transform"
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
              <ul className="m-0 grid list-none gap-2.5 p-0 pt-1 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Không tự ý sửa lịch — luôn xem trước mọi thay đổi trước khi áp dụng</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Bảo vệ cứng khung giờ Thói quen &amp; nhịp nghỉ phục hồi</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Tự học nhịp làm việc thật để ước lượng thời gian sát thực tế hơn mỗi tuần</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="shield" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Riêng tư &amp; minh bạch chuẩn quản trị AI — dữ liệu thuộc riêng tài khoản của bạn, tự lọc thông tin cá nhân nhạy cảm và không dùng để huấn luyện mô hình chung</span>
                </li>
              </ul>
              <div className="pt-1">
                <a className={buttonVariants({ variant: 'link', className: 'px-0' })} href={entryHref}>
                  {signedIn ? 'Mở không gian làm việc →' : 'Bắt đầu với không gian cá nhân →'}
                </a>
              </div>
            </m.div>

            <m.div
              initial={prefersReduced ? undefined : { opacity: 0, x: 16 }}
              whileInView={prefersReduced ? undefined : { opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              style={prefersReduced ? undefined : { y: expRightY }}
              transition={{ duration: 0.42, delay: prefersReduced ? 0 : 0.08, ease: SOFT_EASE }}
              className="will-change-transform"
            >
              <MartenSanctuaryStage />
            </m.div>
          </div>
        </section>

        {/* Section 4: Full-Screen Smooth Animated FAQ Accordion */}
        <section
          ref={faqRef}
          className="relative flex min-h-dvh w-full scroll-mt-24 flex-col justify-center overflow-hidden border-b border-border/70 py-20 lg:py-24"
          id="before-you-start"
          tabIndex={-1}
          aria-labelledby="lp-before-title"
        >
          <SectionSkyParallax targetRef={faqRef} variant="faq" />
          <m.div
            {...revealMotion}
            transition={{ duration: 0.36, ease: SOFT_EASE }}
            className="relative z-10 mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr]"
          >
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

            <m.div
              style={prefersReduced ? undefined : { y: faqCardY }}
              className="ethereal-glass-pixel relative grid divide-y divide-border/80 overflow-hidden rounded-[2px] will-change-transform"
            >
              <PixelCornerTicks />
              {FAQ_ITEMS.map(item => {
                const isOpen = openFaqId === item.id;
                const panelId = `${faqGroupId}-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'transition-colors',
                      isOpen && 'border-l-2 border-l-primary bg-primary/[0.04]',
                    )}
                  >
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
            </m.div>
          </m.div>
        </section>

        {/* Section 5: Full-Screen Ethereal Closing Horizon CTA + Footer */}
        <div className="flex min-h-dvh flex-col justify-between">
          <section
            ref={closingRef}
            className="ethereal-sky relative flex min-h-[68dvh] flex-1 flex-col justify-center w-full overflow-hidden pt-24 pb-32 sm:pb-40"
            aria-labelledby="lp-closing-title"
          >
            <FloatingLightMotes />
            <m.div
              {...revealMotion}
              transition={{ duration: 0.4, ease: SOFT_EASE }}
              className="relative z-10 mx-auto grid max-w-6xl justify-items-center gap-3.5 px-5 py-8 text-center sm:px-8"
            >
              <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                SẴN SÀNG LÀM CHỦ QUỸ THỜI GIAN
              </p>
              <h2 id="lp-closing-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Lịch rõ ràng. <span className="text-primary">Hiệu suất bền vững.</span>
              </h2>
              <p className="m-0 max-w-lg text-sm text-muted-foreground sm:text-base">
                Bước vào một không gian yên tĩnh, gọn nhẹ và tôn trọng nhịp tập trung tự nhiên của bạn.
              </p>
              <a
                className={cn(
                  buttonVariants({ size: 'lg' }),
                  'group relative mt-2 h-11 overflow-visible rounded-[2px] px-6 shadow-sm',
                )}
                href={entryHref}
              >
                <PixelGrassCtaAccent />
                <span className="relative z-10">{cta}</span>
              </a>
            </m.div>

            <LandingParallaxForest
              targetRef={closingRef}
              variant="closing"
              className="absolute inset-x-0 bottom-0 z-0 opacity-95"
            />
          </section>

          <SiteFooter />
        </div>
      </main>
    </div>
  );
}
