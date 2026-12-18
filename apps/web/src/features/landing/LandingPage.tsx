import { useEffect, useId, useRef, useState, type FormEventHandler, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, m, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { Button, buttonVariants, Input } from '../../shared/components/ui';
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
    question: 'Hệ thống hỗ trợ những vai trò và chế độ chơi nào?',
    answer:
      'Đầy đủ 6 vai trò Ma Sói chuẩn (Sói, Tiên tri, Bảo vệ, Dân làng, Phù thủy, Thợ săn) cho phòng 5–8 người với 3 chế độ: Người + AI (demo solo ngay lập tức), Tiệc bạn bè Realtime, và Đấu trường AI vs AI.',
  },
  {
    id: 'ai-control',
    question: 'Làm sao AI Quản trò không gian lận hay tự bịa luật?',
    answer:
      'Toàn bộ luật chuyển pha Đêm/Ngày, điều kiện thắng, giới hạn bình thuốc Phù thủy, quy tắc Bảo vệ không cứu trùng 2 đêm liên tiếp và hòa phiếu đều được điều khiển bởi Rule Engine tất định (0% vi phạm luật).',
  },
  {
    id: 'replan',
    question: 'Làm sao đọc kịp group chat khi mọi người tranh luận dồn dập?',
    answer:
      'LangGraph AI Game Master tự động chạy Thread Disentanglement để gom các luồng Nghi vấn, Biện hộ, Nhận vai, Đổi phiếu và gắn liên kết trích dẫn trực tiếp tới đúng message_id gốc.',
  },
  {
    id: 'privacy',
    question: 'Kênh Hang Sói và vai trò bí mật có bị rò rỉ qua Socket hay Prompt Injection?',
    answer:
      'Socket.IO Gateway phân tách phòng theo từng seat và phe, kết hợp Guardrail chặn >50 mẫu Prompt Injection Việt/Anh (0% rò rỉ). God-View chỉ mở sau khi kết thúc ván hoặc cho Admin giám sát không tham gia ghế chơi.',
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

  const cta = signedIn ? 'Mở Sảnh Làng' : 'Chơi ngay (6 người + AI)';
  const entryHref = '#lobby';
  const [quickCode, setQuickCode] = useState('');

  const handleQuickJoinSubmit: FormEventHandler<HTMLFormElement> = event => {
    event.preventDefault();
    const cleaned = quickCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) return;
    window.location.hash = `join/${cleaned}`;
  };

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Pyneath — Quản trò Ma Sói AI dưới tán thông (CHAT-39)';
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
      title: 'Rule Engine Tất Định 6 Vai Trò.',
      body: 'Xử lý chuẩn xác Sói, Tiên tri, Bảo vệ, Phù thủy, Thợ săn và Dân làng — 0% vi phạm luật chuyển pha, hòa phiếu, hay bình thuốc.',
      visual: <RagDagMiniVisual />,
    },
    {
      num: '02',
      title: 'LangGraph AI Game Master & Thread Citations.',
      body: 'Chồn Thông tóm tắt diễn biến theo từng luồng Nghi vấn, Biện hộ, Đổi phiếu và gắn trích dẫn tới đúng message_id gốc.',
      visual: <CpsatScheduleMiniVisual />,
    },
    {
      num: '03',
      title: 'ToM AI Players & Socket ACL 0% Rò Rỉ.',
      body: 'Bot Ma Sói tách riêng Suy luận nội tâm (cho God-View) và Lời nói công khai; Socket.IO cô lập Hang Sói và chặn 100% Prompt Injection.',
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
                  <span>CHAT-39 · AI Game Master trong Group Chat</span>
                </span>

                <h1
                  id="lp-title"
                  className="m-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[50px] lg:leading-[1.08]"
                >
                  Đêm xuống ẩn danh.{' '}
                  <span className="block text-primary">Ngày lên suy luận.</span>
                </h1>

                <p className="m-0 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                  Chào mừng đến Ngôi làng Rừng Thông Pyneath — nơi AI Game Master điều phối Ma Sói 6 vai trò không sai luật, tự động đổi giao diện Đêm/Ngày và chống rò rỉ vai trò qua Socket.IO ACL.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
                  <a
                    className={cn(
                      buttonVariants({ size: 'lg' }),
                      'group relative h-11 overflow-visible rounded-[2px] px-6 shadow-sm',
                    )}
                    href={entryHref}
                    data-testid="hero-play-cta"
                  >
                    <PixelGrassCtaAccent />
                    <span className="relative z-10">{cta}</span>
                  </a>
                  <a
                    className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'ethereal-glass-pixel h-11 rounded-[2px] px-5')}
                    href={signedIn ? '#tournament' : '#register'}
                  >
                    {signedIn ? 'Đấu trường AI →' : 'Đăng nhập / Tạo tài khoản'}
                  </a>
                </div>

                <form
                  onSubmit={handleQuickJoinSubmit}
                  className="ethereal-glass-pixel flex w-full max-w-sm items-center gap-2 rounded-[2px] p-1.5"
                  aria-label="Vào bàn bằng mã phòng"
                >
                  <Input
                    value={quickCode}
                    onChange={e => setQuickCode(e.target.value.toUpperCase())}
                    placeholder="Nhập mã phòng (VD: PINE01)"
                    maxLength={12}
                    aria-label="Mã phòng mời"
                    data-testid="hero-room-code-input"
                    className="h-9 flex-1 border-0 bg-transparent font-mono text-xs uppercase shadow-none focus-visible:ring-0"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={quickCode.trim().length < 4}
                    data-testid="hero-room-code-submit"
                    className="h-8 shrink-0 rounded-[2px] px-3 text-xs"
                  >
                    Vào bàn
                  </Button>
                </form>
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
                KIẾN TRÚC NEURO-SYMBOLIC CHO GROUP CHAT
              </p>
              <h2 id="lp-how-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Quản trò không sai luật.{' '}
                <span className="text-muted-foreground">Suy luận đa tác tử minh bạch.</span>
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
                BẢO MẬT PHÂN QUYỀN &amp; KIỂM CHỨNG THỰC NGHIỆM
              </p>
              <h2 id="lp-return-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Ẩn danh tuyệt đối khi chơi. <span className="text-primary">Soi xét tường minh sau ván.</span>
              </h2>
              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Mọi kênh đêm, thẻ vai trò và suy luận nội tâm của AI được tách riêng ở tầng State Engine &amp; Socket.IO, sẵn sàng mở khóa Đồ thị Bỏ phiếu và Giải đấu Ablation để đánh giá định lượng.
              </p>
              <ul className="m-0 grid list-none gap-2.5 p-0 pt-1 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Deterministic Rule Engine — 0% vi phạm luật chuyển pha, Bảo vệ, Phù thủy, Thợ săn</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Thread Disentanglement — bấm thẻ trích dẫn để nhảy tới đúng message_id trong chat</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Voting Graph SVG &amp; God-View Inspector — đối chiếu Suy nghĩ nội tâm vs Phát ngôn công khai</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="shield" size={14} className="mt-0.5 shrink-0 text-primary" />
                  <span>Chống Prompt Injection đa ngữ Việt/Anh &amp; Resume tức thì sau F5 qua PostgreSQL 17</span>
                </li>
              </ul>
              <div className="pt-1">
                <a className={buttonVariants({ variant: 'link', className: 'px-0' })} href={entryHref}>
                  {signedIn ? 'Mở Sảnh Làng ngay →' : 'Tạo tài khoản và lập bàn Ma Sói →'}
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
                Mọi luật chơi tất định, cô lập kênh Hang Sói và dữ liệu kiểm chứng được thiết kế minh bạch cho ván đấu trực tuyến.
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
                SẴN SÀNG BƯỚC VÀO RỪNG THÔNG
              </p>
              <h2 id="lp-closing-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Luật chơi thép. <span className="text-primary">Suy luận sắc bén.</span>
              </h2>
              <p className="m-0 max-w-lg text-sm text-muted-foreground sm:text-base">
                Mở bàn Ma Sói 6 người với AI trong 1 chạm hoặc chạy Giải đấu Tournament để kiểm chứng 0% rò rỉ.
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
