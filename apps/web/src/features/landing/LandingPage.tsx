import { useEffect } from 'react';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import './landing-forest.css';
import './landing.css';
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
    <div ref={landingRef} className="landing landing-forest public-page" id="home">
      <a className="skip-link" href="#landing-main">
        Đến nội dung chính
      </a>
      <SiteHeader signedIn={signedIn} showTheme={true} />

      <main id="landing-main" tabIndex={-1}>
        <section className="lp-hero lp-container" aria-labelledby="lp-title">
          <p className="lp-kicker">
            <span className="lp-small-line" /> HỆ ĐA TÁC TỬ NEURO-SYMBOLIC CHO CÔNG VIỆC TRI THỨC CÁ NHÂN
          </p>
          <div className="lp-hero-grid">
            <div className="lp-hero-copy">
              <h1 id="lp-title">
                Lập kế hoạch chính xác.
                <br />
                <span>Giữ trọn nhịp tập trung.</span>
              </h1>
              <div className="lp-hero-aside">
                <p className="lp-intro">
                  Pyneath kết hợp tri thức dự án (RAG + Task DAG), hiệu chỉnh thời gian cá nhân (Empirical Bayes) và bộ giải tối ưu lịch (OR-Tools CP-SAT) để sắp xếp ngày làm việc không đè thói quen.
                </p>
                <a className="lp-button" href={entryHref}>
                  {cta}
                </a>
                <p className="lp-caption">
                  {signedIn ? 'Mở lại không gian 6 trụ cột của riêng bạn.' : 'Tạo tài khoản cá nhân để bắt đầu với lịch tối ưu.'}
                </p>
              </div>
            </div>

            <TrailPreview />
          </div>
          <div className="lp-hero-foot">
            <a href="#how-it-works">
              Khám phá vòng lặp năng suất <span aria-hidden="true">↓</span>
            </a>
          </div>
        </section>

        <section className="lp-how lp-container" id="how-it-works" tabIndex={-1} aria-labelledby="lp-how-title">
          <div className="lp-section-heading">
            <p className="lp-kicker">TỪ TÀI LIỆU ĐẾN LỊCH CHẶT CHẼ</p>
            <h2 id="lp-how-title">
              Phân rã DAG. Hiệu chỉnh Bayes.
              <br />
              <span>Xếp lịch CP-SAT &amp; Bàn giao ngữ cảnh.</span>
            </h2>
          </div>
          <ol className="lp-steps">
            <li>
              <span className="lp-step-number" aria-hidden="true">
                01
              </span>
              <div>
                <h3>Nạp tài liệu RAG &amp; tách Task DAG.</h3>
                <p>Đưa đặc tả dự án hoặc đề cương vào kho tri thức; Multi-Agent phân rã thành đồ thị việc có phụ thuộc và tải nhận thức.</p>
              </div>
            </li>
            <li>
              <span className="lp-step-number" aria-hidden="true">
                02
              </span>
              <div>
                <h3>Tối ưu Time-block &amp; bảo vệ Thói quen.</h3>
                <p>OR-Tools CP-SAT tự động xếp khối Deep Work vào đỉnh năng lượng E(h), né cứng khung giờ thói quen và hỗ trợ Re-plan khi trễ.</p>
              </div>
            </li>
            <li>
              <span className="lp-step-number" aria-hidden="true">
                03
              </span>
              <div>
                <h3>Pomodoro &amp; Ghi chú Bàn giao Ngữ cảnh.</h3>
                <p>Thực thi theo chặng, ghi nhận gián đoạn thực tế để cập nhật Empirical Bayes và để lại Context Handover cho phiên kế tiếp.</p>
              </div>
            </li>
          </ol>
          <a className="lp-text-link" href={entryHref}>
            {signedIn ? 'Mở không gian làm việc' : 'Bắt đầu với không gian cá nhân'}
          </a>
        </section>

        <section className="lp-return" id="experience" tabIndex={-1} aria-labelledby="lp-return-title">
          <div className="lp-container lp-return-inner">
            <div className="lp-return-copy">
              <p className="lp-kicker">KIẾN TRÚC TẬP TRUNG 6 TRỤ CỘT</p>
              <h2 id="lp-return-title">
                Lập lịch chặt chẽ.
                <br />
                <em>Kiểm soát toàn quyền.</em>
              </h2>
              <p>
                Mọi thay đổi của Multi-Agent Studio đều đi qua Plan Diff có bằng chứng thực thi từng bước, hỗ trợ Approve 1 chạm và Undo 1 chạm tức thời mà dữ liệu công việc luôn riêng tư.
              </p>
              <p className="lp-return-signoff">Đồng hành cùng Marten: Calm Botanical Precision.</p>
            </div>
            <figure
              className="lp-rest-preview"
              style={{
                display: 'grid',
                placeItems: 'center',
                padding: '40px',
                background: 'var(--surface)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-panel)',
              }}
            >
              <MartenMascot size="lg" pose="happy" label="Mascot Marten của Pyneath" />
              <figcaption>Marten theo dõi Trace đa tác tử và nhịp Pomodoro cùng bạn.</figcaption>
            </figure>
          </div>
        </section>

        <section className="lp-before lp-container" id="before-you-start" tabIndex={-1} aria-labelledby="lp-before-title">
          <div>
            <p className="lp-kicker">CÂU HỎI THƯỜNG GẶP</p>
            <h2 id="lp-before-title">
              Minh bạch cách
              <br />
              Pyneath vận hành.
            </h2>
            <p>Hệ thống được thiết kế cho người làm việc tri thức cá nhân: rõ ràng, giải thích được và hoàn tác an toàn.</p>
          </div>
          <div className="lp-questions">
            <details>
              <summary>Bộ chức năng MVP cá nhân gồm những gì?</summary>
              <p>
                6 không gian gắn kết: <strong className="lp-highlight">Hôm nay &amp; Pomodoro</strong> kèm Ghi chú Bàn giao Ngữ cảnh,{' '}
                <strong className="lp-highlight">Dự án &amp; Task DAG + RAG</strong>,{' '}
                <strong className="lp-highlight">Lịch Time-block &amp; Dynamic Re-plan</strong>,{' '}
                <strong className="lp-highlight">Thói quen bảo vệ cứng</strong>,{' '}
                <strong className="lp-highlight">Multi-Agent Studio (LangGraph + CP-SAT)</strong> và{' '}
                <strong className="lp-highlight">Phân tích Hiệu chỉnh Empirical Bayes</strong>.
              </p>
            </details>
            <details>
              <summary>AI có tự ý sửa lịch của tôi không?</summary>
              <p>
                <strong className="lp-highlight">Không.</strong> Tác tử chỉ đề xuất gói ChangeSet ở dạng Plan Diff sau khi qua bước Critic kiểm tra vi phạm; dữ liệu thật chỉ cập nhật khi bạn bấm Approve 1 chạm và luôn có Undo.
              </p>
            </details>
            <details>
              <summary>Khi bị trễ lịch giữa ngày thì xử lý thế nào?</summary>
              <p>
                Bấm nút <strong className="lp-highlight">Re-plan khi trễ lịch</strong> ngay trên Lịch Time-block hoặc trang Hôm nay để CP-SAT tự động sắp xếp lại các khối việc dang dở mà không đè lên khung giờ Thói quen.
              </p>
            </details>
          </div>
        </section>

        <section className="lp-closing lp-container" aria-labelledby="lp-closing-title">
          <p className="lp-kicker">SẴN SÀNG LÀM CHỦ QUỸ THỜI GIAN</p>
          <h2 id="lp-closing-title">
            Lịch rõ ràng.
            <br />
            <em>Hiệu suất bền vững.</em>
          </h2>
          <a className="lp-button" href={entryHref}>
            {cta}
          </a>
          <p className="lp-caption">Trải nghiệm ngay với bộ dữ liệu mẫu 1 chạm hoặc dự án thật của bạn.</p>
        </section>
      </main>
      <SiteFooter showTheme={false} />
    </div>
  );
}
