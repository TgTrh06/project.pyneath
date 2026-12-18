import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, m, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { demoLogin } from '../../shared/auth/auth';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { Button, buttonVariants } from '../../shared/components/ui';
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
import { SocraticPreview } from './SocraticPreview';

const FAQ_ITEMS = [
  {
    id: 'zero-leak',
    question: 'Làm sao Pyneath đảm bảo gia sư AI không bao giờ tiết lộ đáp án cuối?',
    answer:
      'Mọi Student DTO đều loại bỏ canonicalAnswer & solutionSteps ngay ở tầng NestJS API. Đồng thời, Guardrail Verifier trong Python sử dụng SymPy kiểm tra tương đương đại số/số học và quy tắc Earned Confirmation trước khi gửi bất kỳ gợi ý nào.',
  },
  {
    id: 'bkt-kg',
    question: 'BKT và Đồ thị tri thức 18 nút hoạt động như thế nào?',
    answer:
      'Mô hình Corbett-Anderson 4 tham số (pL0, pT, pG, pS) chạy hoàn toàn tất định bằng Python với hệ số chiết khấu gợi ý (L1=1.0, L2=0.75, L3=0.50, L4=0.35), đồng bộ trạng thái ZPD trên đồ thị tiên quyết 4 tầng (Neo4j hoặc fallback in-memory).',
  },
  {
    id: 'eedi',
    question: 'Hệ thống nhận diện lỗi sai toán học (Misconception) dựa trên gì?',
    answer:
      'Misconception Detector kết hợp đối sánh biểu thức SymPy và bộ quy tắc song ngữ Việt/Anh cho hơn 18 dạng ngộ nhận phổ biến theo chuẩn Eedi (như lỗi dấu chuyển vế, Freshman’s Dream, thiếu đạo hàm hàm hợp Chain Rule, quên +C).',
  },
  {
    id: 'instructor-hitl',
    question: 'Giảng viên và nhà nghiên cứu có thể kiểm chứng những gì?',
    answer:
      'Bảng điều khiển Giảng viên (RBAC) hiển thị Heatmap làm chủ cả lớp, thống kê Eedi Misconception, nhật ký Guardrail Audit, CRUD đề bài và ghi chú HITL. Benchmark Lab chạy bộ kiểm thử Eedi, Adversarial & BKT và xuất báo cáo JSON/Markdown.',
  },
] as const;

export function LandingPage({
  signedIn = false,
  onDemoSignedIn,
  onNotice,
}: {
  signedIn?: boolean;
  onDemoSignedIn?: (role: 'student' | 'instructor') => void;
  onNotice?: (text: string) => void;
}) {
  const heroRef = useRef<HTMLElement>(null);
  const howRef = useRef<HTMLElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const faqRef = useRef<HTMLElement>(null);
  const closingRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const faqGroupId = useId();
  const [openFaqId, setOpenFaqId] = useState<string>('zero-leak');
  const [demoBusy, setDemoBusy] = useState<'student' | 'instructor' | null>(null);
  const [railState, setRailState] = useState<{
    visible: boolean;
    activeId: MiddleSectionId | null;
    progress: number;
  }>({ visible: false, activeId: null, progress: 0 });

  const handleQuickDemo = async (role: 'student' | 'instructor') => {
    if (demoBusy) return;
    setDemoBusy(role);
    try {
      await demoLogin(role);
      if (onDemoSignedIn) {
        onDemoSignedIn(role);
      } else {
        window.location.hash = role === 'instructor' ? 'instructor' : 'studio';
      }
    } catch (error) {
      onNotice?.(error instanceof Error ? error.message : 'Chưa thể khởi tạo phiên Demo.');
    } finally {
      setDemoBusy(null);
    }
  };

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
      title: 'LangGraph 3-Agent + SymPy ReAct.',
      body: 'Phát hiện lỗi ngộ nhận Eedi bằng SymPy diff, lập kế hoạch gợi ý ZPD qua 4 công cụ ReAct và streaming 4 giai đoạn theo thời gian thực.',
      visual: <RagDagMiniVisual />,
    },
    {
      num: '02',
      title: 'Corbett-Anderson BKT + 18-Node KG DAG.',
      body: 'Tính toán xác suất làm chủ tất định theo mức độ gợi ý (L1–L4) và tự động đề xuất rẽ nhánh ôn tập kiến thức tiên quyết trên đồ thị 4 tầng.',
      visual: <CpsatScheduleMiniVisual />,
    },
    {
      num: '03',
      title: 'Dual-Layer 0%-Leak Guardrail.',
      body: 'Tường lửa song ngữ Việt/Anh chặn Prompt Injection kết hợp kiểm định tương đương SymPy & quy tắc Earned Confirmation, bảo toàn 0% rò rỉ đáp án.',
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
      <DigitalPineScrollRail visible={railState.visible} activeId={railState.activeId} progress={railState.progress} />

      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[2px] focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>

      <SiteHeader signedIn={signedIn} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="relative z-10 focus:outline-none">
        {/* Section 1: Hero + Interactive SocraticPreview */}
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
            <div data-testid="hero-grid" className="grid items-center gap-8 lg:grid-cols-[0.88fr_1.12fr] lg:gap-10">
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.52, ease: SOFT_EASE }}
                className="grid min-w-0 justify-items-center gap-4 text-center lg:justify-items-start lg:text-left"
              >
                <span className="ethereal-glass-pixel relative inline-flex items-center gap-2 rounded-[2px] px-3.5 py-1 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                  <StaticIcon name="sparkle" size={12} />
                  <span>VIN-02 · Pyneath Socratic Studio</span>
                </span>

                <h1
                  id="lp-title"
                  className="m-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[48px] lg:leading-[1.09]"
                >
                  Gợi mở từng bước.{' '}
                  <span className="block text-primary">Không rò rỉ đáp án.</span>
                </h1>

                <p className="m-0 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                  Gia sư Toán học &amp; Suy luận Socratic Neuro-Symbolic: phát hiện lỗi sai Eedi, cập nhật Bayesian Knowledge Tracing tất định trên Knowledge Graph 18 khái niệm và kiểm duyệt SymPy 0% lộ đáp án.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
                  <Button
                    type="button"
                    size="lg"
                    data-testid="hero-demo-student"
                    disabled={demoBusy !== null}
                    onClick={() => void handleQuickDemo('student')}
                    className="group relative h-11 overflow-visible rounded-[2px] px-5 shadow-sm"
                  >
                    <PixelGrassCtaAccent />
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <StaticIcon name="dag" size={15} />
                      <span>{demoBusy === 'student' ? 'Đang vào Studio…' : 'Demo Sinh viên'}</span>
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    data-testid="hero-demo-instructor"
                    disabled={demoBusy !== null}
                    onClick={() => void handleQuickDemo('instructor')}
                    className="ethereal-glass-pixel h-11 rounded-[2px] px-5"
                  >
                    <span className="inline-flex items-center gap-2">
                      <StaticIcon name="shield" size={15} className="text-primary" />
                      <span>{demoBusy === 'instructor' ? 'Đang mở Bảng GV…' : 'Demo Giảng viên'}</span>
                    </span>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground lg:justify-start">
                  <a className="font-medium text-primary hover:underline" href={signedIn ? '#studio' : '#login'}>
                    {signedIn ? 'Tiếp tục phiên Studio hiện tại →' : 'Đăng nhập / Tạo tài khoản →'}
                  </a>
                  <a className="font-medium text-foreground/80 hover:text-foreground hover:underline" href="#benchmarks">
                    Xem Benchmark Lab
                  </a>
                </div>
              </m.div>

              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.56, delay: prefersReduced ? 0 : 0.1, ease: SOFT_EASE }}
                className="w-full min-w-0"
              >
                <SocraticPreview />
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

        {/* Section 2: 3 Technical Pillars */}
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
                KIẾN TRÚC GIA SƯ NEURO-SYMBOLIC
              </p>
              <h2 id="lp-how-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Sư phạm Socratic có kiểm chứng.{' '}
                <span className="text-muted-foreground">Toán học tất định từng bước.</span>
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

        {/* Section 3: KG & BKT Sanctuary Stage */}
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
                ĐỒ THỊ TRI THỨC &amp; PHÂN TÍCH GIẢNG VIÊN
              </p>
              <h2 id="lp-return-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Lộ trình ZPD trực quan. <span className="text-primary">Kiểm chứng định lượng minh bạch.</span>
              </h2>
              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Theo dõi trạng thái làm chủ của từng sinh viên qua 18 nút kiến thức toán đại học, kích hoạt phiên ôn tập tiên quyết khi hổng nền tảng và xuất báo cáo chuẩn thực nghiệm.
              </p>
              <ul className="m-0 grid list-none gap-2.5 p-0 pt-1 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Corbett-Anderson BKT Inspector — giải thích tường minh từng bước hậu nghiệm &amp; hint discount</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Rẽ nhánh tiên quyết 1 chạm (Prerequisite Detour) khi phát hiện lỗ hổng tầng dưới</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Instructor Heatmap, Eedi Analytics, Guardrail Audit Log &amp; HITL Transcript Review</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="shield" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Benchmark Lab (Eedi, GSM8K Adversarial, BKT Sequences) kèm xuất JSON / Markdown</span>
                </li>
              </ul>
              <div className="pt-1">
                <Button type="button" variant="link" className="px-0" onClick={() => void handleQuickDemo('student')}>
                  Mở Studio Học Tập với Demo Sinh viên →
                </Button>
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
                Minh bạch cách Pyneath vận hành.
              </h2>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                Mọi suy luận sư phạm, phép tính BKT và màng chắn chống rò rỉ đáp án đều có thể kiểm tra trực tiếp trong Studio và Benchmark Lab.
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
                SẴN SÀNG TRẢI NGHIỆM VIN-02
              </p>
              <h2 id="lp-closing-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Tư duy Socratic. <span className="text-primary">Chính xác SymPy.</span>
              </h2>
              <p className="m-0 max-w-lg text-sm text-muted-foreground sm:text-base">
                Khởi chạy phiên Demo Sinh viên hoặc Demo Giảng viên chỉ với 1 chạm, hoặc mở thẳng Studio Học Tập.
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={demoBusy !== null}
                  onClick={() => void handleQuickDemo('student')}
                  className="group relative h-11 overflow-visible rounded-[2px] px-6 shadow-sm"
                >
                  <PixelGrassCtaAccent />
                  <span className="relative z-10">Demo Sinh viên</span>
                </Button>
                <a
                  className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'ethereal-glass-pixel h-11 rounded-[2px] px-5')}
                  href="#studio"
                >
                  Mở Studio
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
