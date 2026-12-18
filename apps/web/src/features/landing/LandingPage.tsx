import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, m, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { SOFT_EASE } from '../../shared/lib/motion';
import { ChessHeroPreview } from './ChessHeroPreview';
import {
  ChessPathMiniVisual,
  DigitalPineScrollRail,
  FloatingLightMotes,
  LandingAmbientCanvas,
  LandingParallaxForest,
  MartenSanctuaryStage,
  PixelCornerTicks,
  PixelGrassCtaAccent,
  RefutationPreviewMiniVisual,
  SectionSkyParallax,
  TacticalGuideMiniVisual,
  type MiddleSectionId,
} from './LandingVisuals';

const FAQ_ITEMS = [
  {
    id: 'no-spoiler',
    question: 'Huấn luyện viên giúp tôi tiến bộ bằng cách nào mà không đọc sẵn đáp án?',
    answer:
      'Thay vì chỉ hiện mũi tên nước đi đúng nhất, Pyneath đặt câu hỏi định hướng theo từng cấp độ: từ nhắc vùng nguy hiểm trên bàn cờ đến gợi ý quân cần chú ý, giúp bạn tự tính biến và ghi nhớ sâu hơn.',
  },
  {
    id: 'refutation',
    question: 'Khi tôi đi nhầm nước, bàn cờ sẽ phản hồi ra sao?',
    answer:
      'Khi bạn đi một nước bỏ sót đòn chiến thuật hoặc treo quân, bàn cờ sẽ chiếu nhanh đòn phản công của đối thủ trong khoảng 1 giây rồi tự lùi lại thế cờ trước đó để bạn bình tĩnh tìm phương án tốt hơn.',
  },
  {
    id: 'modes',
    question: 'Tôi có thể vừa giải thế cờ vừa đấu tập với máy hoặc nhập thế cờ riêng không?',
    answer:
      'Có! Ngoài kho thế cờ theo 4 chương lộ trình, bạn có thể chọn chế độ đấu ván thực chiến với 3 mức độ (600, 1000, 1400 Elo) hoặc dán mã FEN bất kỳ để phân tích cùng huấn luyện viên.',
  },
  {
    id: 'who-for',
    question: 'Pyneath phù hợp với người mới bắt đầu hay người đã biết chơi cờ?',
    answer:
      'Bài kiểm tra xếp lớp nhanh ở bước làm quen giúp hệ thống nhận diện trình độ hiện tại của bạn từ Chương 1 (An toàn quân & Chiếu hết) tới Chương 4 (Tàn cuộc & Tính biến sâu).',
  },
] as const;

export function LandingPage({
  signedIn = false,
  defaultSignedInHash = '#today',
}: {
  signedIn?: boolean;
  defaultSignedInHash?: string;
}) {
  const heroRef = useRef<HTMLElement>(null);
  const howRef = useRef<HTMLElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const faqRef = useRef<HTMLElement>(null);
  const closingRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const faqGroupId = useId();
  const [openFaqId, setOpenFaqId] = useState<string>('no-spoiler');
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

  const { scrollYProgress: howProgress } = useScroll({ target: howRef, offset: ['start end', 'end start'] });
  const bentoY0 = useTransform(howProgress, [0, 1], [24, -18]);
  const bentoY1 = useTransform(howProgress, [0, 1], [10, -10]);
  const bentoY2 = useTransform(howProgress, [0, 1], [30, -24]);
  const bentoParallax = [bentoY0, bentoY1, bentoY2];

  const { scrollYProgress: expProgress } = useScroll({ target: experienceRef, offset: ['start end', 'end start'] });
  const expLeftY = useTransform(expProgress, [0, 1], [20, -18]);
  const expRightY = useTransform(expProgress, [0, 1], [-18, 22]);

  const { scrollYProgress: faqProgress } = useScroll({ target: faqRef, offset: ['start end', 'end start'] });
  const faqCardY = useTransform(faqProgress, [0, 1], [22, -18]);

  const rawPointerX = useMotionValue(0);
  const rawPointerY = useMotionValue(0);
  const pointerX = useSpring(rawPointerX, { stiffness: 55, damping: 22, mass: 0.9 });
  const pointerY = useSpring(rawPointerY, { stiffness: 55, damping: 22, mass: 0.9 });

  const handleHeroPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (prefersReduced || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    rawPointerX.set(Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1)));
    rawPointerY.set(Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1)));
  };

  const handleHeroPointerLeave = () => {
    rawPointerX.set(0);
    rawPointerY.set(0);
  };

  const bentoPillars = [
    {
      num: '01',
      title: 'Gợi mở chiến thuật từng bước.',
      body: 'Huấn luyện viên phân tích nước đi của bạn theo thế cờ thực tế và đặt câu hỏi định hướng thay vì tiết lộ đáp án.',
      visual: <TacticalGuideMiniVisual />,
    },
    {
      num: '02',
      title: 'Lộ trình 4 chương & Đấu máy.',
      body: 'Đi từ an toàn quân và chiếu hết cơ bản tới đòn chiến thuật, khai cuộc, tàn cuộc và đấu tập cùng máy.',
      visual: <ChessPathMiniVisual />,
    },
    {
      num: '03',
      title: 'Xem phản đòn trực quan.',
      body: 'Khi mắc sai lầm, bàn cờ chiếu nhanh đòn đáp trả của đối thủ rồi tự lùi lại thế cờ để bạn thử lại ngay.',
      visual: <RefutationPreviewMiniVisual />,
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
      <DigitalPineScrollRail visible={railState.visible} activeId={railState.activeId} progress={railState.progress} />

      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[2px] focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>

      <SiteHeader signedIn={signedIn} signedInHref={defaultSignedInHash} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="relative z-10 focus:outline-none">
        {/* Section 1: Hero + Interactive 16-bit Chess Preview */}
        <section
          ref={heroRef}
          onPointerMove={handleHeroPointerMove}
          onPointerLeave={handleHeroPointerLeave}
          className="ethereal-sky relative flex min-h-dvh w-full flex-col justify-center overflow-hidden border-b border-border/70 pt-24 pb-24 sm:pb-28"
          aria-labelledby="lp-title"
        >
          <div
            aria-hidden="true"
            className="ethereal-aurora pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[min(780px,95vw)] -translate-x-1/2 rounded-full bg-[var(--canopy-glow)] blur-3xl"
          />
          <FloatingLightMotes pointerX={pointerX} pointerY={pointerY} />

          <div data-testid="hero-content" className="relative z-10 mx-auto w-full max-w-6xl px-5 py-2 sm:px-8">
            <div data-testid="hero-grid" className="grid items-center gap-8 lg:grid-cols-[0.86fr_1.14fr] lg:gap-10">
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.52, ease: SOFT_EASE }}
                className="grid min-w-0 justify-items-center gap-4 text-center lg:justify-items-start lg:text-left"
              >
                <span className="ethereal-glass-pixel relative inline-flex items-center gap-2 rounded-[2px] px-3.5 py-1 text-[11px] font-semibold tracking-wide text-primary">
                  <StaticIcon name="sparkle" size={12} />
                  <span>Pyneath · Huấn luyện viên Cờ Vua Chiến thuật</span>
                </span>

                <h1
                  id="lp-title"
                  className="m-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[48px] lg:leading-[1.09]"
                >
                  Đọc vị bàn cờ.{' '}
                  <span className="block text-primary">Tự tìm nước đi hay.</span>
                </h1>

                <p className="m-0 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                  Luyện tư duy cờ vua chiến thuật trên bàn cờ pixel 16-bit: nhận cảnh báo khi mắc sai lầm, xem trước đòn phản công và được gợi mở từng bước mà không bị đọc sẵn đáp án.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
                  <a
                    href={signedIn ? defaultSignedInHash : '#register'}
                    data-testid="hero-cta-register"
                    className={cn(
                      buttonVariants({ size: 'lg' }),
                      'group relative h-11 overflow-visible rounded-[2px] px-5 shadow-sm',
                    )}
                  >
                    <PixelGrassCtaAccent />
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <StaticIcon name="play" size={15} />
                      <span>{signedIn ? 'Tiếp tục luyện tập' : 'Bắt đầu học miễn phí'}</span>
                    </span>
                  </a>

                  <a
                    href={signedIn ? defaultSignedInHash : '#login'}
                    data-testid="hero-cta-login"
                    className={cn(
                      buttonVariants({ variant: 'outline', size: 'lg' }),
                      'ethereal-glass-pixel h-11 rounded-[2px] px-5',
                    )}
                  >
                    <span>{signedIn ? 'Mở không gian học' : 'Đăng nhập'}</span>
                  </a>
                </div>
              </m.div>

              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.56, delay: prefersReduced ? 0 : 0.1, ease: SOFT_EASE }}
                className="w-full min-w-0"
              >
                <ChessHeroPreview />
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

        {/* Section 2: 3 Coaching Pillars */}
        <section
          ref={howRef}
          className="relative flex min-h-dvh w-full scroll-mt-24 flex-col justify-center overflow-hidden border-b border-border/70 py-20 lg:py-24"
          id="how-it-works"
          tabIndex={-1}
          aria-labelledby="lp-how-title"
        >
          <SectionSkyParallax targetRef={howRef} variant="bento" />
          <div className="relative z-10 mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8">
            <m.div {...revealMotion} transition={{ duration: 0.36, ease: SOFT_EASE }} className="mx-auto max-w-2xl text-center">
              <p className="m-0 mb-2 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                PHƯƠNG PHÁP HUẤN LUYỆN
              </p>
              <h2 id="lp-how-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Hiểu rõ bản chất từng thế cờ.{' '}
                <span className="text-muted-foreground">Không học vẹt đáp án.</span>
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

        {/* Section 3: 4-Chapter Chess Trail & Marten Stage */}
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
                LỘ TRÌNH CHIẾN THUẬT CÁ NHÂN HÓA
              </p>
              <h2 id="lp-return-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Từ an toàn quân đến tàn cuộc. <span className="text-primary">Từng bước vững vàng.</span>
              </h2>
              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Theo dõi chuỗi luyện tập mỗi ngày, nhận diện những đòn chiến thuật bạn hay bỏ sót và ôn tập kỹ năng nền tảng ngay khi cần.
              </p>
              <ul className="m-0 grid list-none gap-2.5 p-0 pt-1 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Gợi ý nhiều cấp độ giúp bạn tự tính biến và chốt nước đi chuẩn</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Chế độ đấu tập với máy 600, 1000, 1400 Elo kèm nhận xét sau mỗi nước</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Nháp tính biến ngay cạnh bàn cờ và phân tích thế cờ tự nhập (FEN)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Thống kê điểm mạnh, điểm cần ôn lại và ước lượng Elo theo quá trình học</span>
                </li>
              </ul>
              <div className="pt-1">
                <a className="text-sm font-semibold text-primary hover:underline" href={signedIn ? defaultSignedInHash : '#register'}>
                  {signedIn ? 'Mở không gian luyện tập →' : 'Bắt đầu học miễn phí →'}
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

        {/* Section 4: FAQ */}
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
                Giải đáp trước khi vào bàn cờ.
              </h2>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                Tìm hiểu cách Pyneath hướng dẫn chiến thuật, cảnh báo sai lầm và đồng hành cùng bạn ở mọi trình độ.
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
                    className={cn('transition-colors', isOpen && 'border-l-2 border-l-primary bg-primary/[0.04]')}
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
                        className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200', isOpen && 'rotate-180 text-primary')}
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

        {/* Section 5: Closing Horizon CTA + Footer */}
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
                SẴN SÀNG VÀO VÁN ĐẦU TIÊN
              </p>
              <h2 id="lp-closing-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Tư duy sắc bén. <span className="text-primary">Từng nước đi chắc tay.</span>
              </h2>
              <p className="m-0 max-w-lg text-sm text-muted-foreground sm:text-base">
                Tạo tài khoản miễn phí để lưu lộ trình chiến thuật và bắt đầu giải những thế cờ đầu tiên cùng Pyneath.
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={signedIn ? defaultSignedInHash : '#register'}
                  className={cn(
                    buttonVariants({ size: 'lg' }),
                    'group relative h-11 overflow-visible rounded-[2px] px-6 shadow-sm',
                  )}
                >
                  <PixelGrassCtaAccent />
                  <span className="relative z-10">{signedIn ? 'Tiếp tục luyện tập' : 'Bắt đầu học miễn phí'}</span>
                </a>
                <a
                  className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'ethereal-glass-pixel h-11 rounded-[2px] px-5')}
                  href={signedIn ? defaultSignedInHash : '#login'}
                >
                  {signedIn ? 'Mở bàn cờ' : 'Đăng nhập'}
                </a>
              </div>
            </m.div>

            <LandingParallaxForest targetRef={closingRef} variant="closing" className="absolute inset-x-0 bottom-0 z-0 opacity-95" />
          </section>

          <SiteFooter />
        </div>
      </main>
    </div>
  );
}
