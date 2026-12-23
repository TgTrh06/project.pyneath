import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, FileText, ScanLine, ShieldCheck, UploadCloud, MessagesSquare } from 'lucide-react';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
const steps = [
    { title: 'Tiếp nhận', icon: UploadCloud, body: 'Tải XML, PDF, ảnh hoặc ZIP. Kiểm tra từng nhóm, nộp phần đã sẵn sàng và giữ phần còn lại trong nháp.', detail: 'Một lần tải. Chủ động chọn phần muốn nộp.', state: 'Sẵn sàng tiếp nhận' },
    { title: 'Rà soát', icon: ScanLine, body: 'Xem chứng từ bên cạnh dữ liệu, mở đúng vấn đề và xác nhận các trường theo chính sách doanh nghiệp.', detail: 'Tìm sai lệch, xem nguồn, xử lý theo ngữ cảnh.', state: 'Cần rà soát' },
    { title: 'Trao đổi', icon: MessagesSquare, body: 'Yêu cầu giải trình và gửi bằng chứng trong cùng hồ sơ. Nội dung trao đổi được tách khỏi chứng từ nguồn.', detail: 'Biết rõ đang chờ ai và cần bổ sung điều gì.', state: 'Chờ phản hồi' },
    { title: 'Quyết định', icon: ShieldCheck, body: 'Admin xem đủ căn cứ để duyệt, từ chối hoặc xử lý ngoại lệ. Quyết định và phiên chứng từ giữ lịch sử riêng.', detail: 'Quyết định của con người, với căn cứ rõ ràng.', state: 'Sẵn sàng quyết định' },
];
const faqs = [
    ['Verune khác gì so với phần mềm kế toán?', 'Verune tập trung vào đối chiếu hóa đơn và chứng từ trước thanh toán: từ tiếp nhận, rà soát đến trao đổi bằng chứng và quyết định. Trạng thái đã phê duyệt không xác nhận đã thanh toán.'],
    ['Hệ thống bảo vệ dữ liệu giữa các doanh nghiệp và nhà cung cấp như thế nào?', 'Dữ liệu được giới hạn theo doanh nghiệp và vai trò. Nhà cung cấp chỉ truy cập hồ sơ được gắn với mình; nội dung trao đổi chia sẻ được tách khỏi ghi chú nội bộ.'],
    ['Có tự động phê duyệt khi mọi chứng từ đã khớp không?', 'Không. Kết quả máy là khuyến nghị. Kế toán thực hiện rà soát và trình; Admin có toàn quyền phía công ty, gồm trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện.'],
    ['Có thể thử với chứng từ mẫu trước khi đăng ký không?', 'Bạn có thể mở Tài liệu & Bộ chứng từ mẫu ở chân trang, tải sáu kịch bản và tạo tổ chức đánh giá riêng. Dữ liệu và tiến độ demo không được chuyển vào doanh nghiệp thật.'],
];
export function LandingPage({ signedIn = false, defaultSignedInHash = '#admin' }: {
    signedIn?: boolean;
    defaultSignedInHash?: string;
}) {
    const [step, setStep] = useState(0);
    const [faq, setFaq] = useState(-1);
    useEffect(() => { document.title = 'Verune — Invoice & Document Reconciliation'; }, []);
    return <div className="min-h-dvh bg-background text-foreground">
  <a className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3" href="#landing-main" onClick={e => { e.preventDefault(); document.getElementById('landing-main')?.focus(); }}>Đến nội dung chính</a>
  <SiteHeader signedIn={signedIn} signedInHref={defaultSignedInHash}/>
  <main id="landing-main" tabIndex={-1} className="focus:outline-none">
   <section id="home" className="overflow-hidden bg-[#102f28] text-[#f9faf5]">
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.05fr_1fr]">
     <div>
    <p className="text-xs font-medium uppercase tracking-[.18em] text-[#bccfc5]">Invoice &amp; Document Reconciliation · by Pyneath</p>
      <h1 id="lp-title" className="mt-6 font-verune-display text-4xl leading-[1.13] tracking-tight sm:text-6xl">Đối chiếu hóa đơn 3 chiều.<br />
    <span className="text-[#d3b77a]">Cùng một tiếng nói.</span>
    </h1>
      <p className="mt-6 max-w-lg text-base leading-relaxed text-[#d7e2dc]">Từ những chứng từ rời rạc đến một hồ sơ có thể quyết định. Verune giúp doanh nghiệp tìm đúng sai lệch, trao đổi đủ căn cứ và biết việc tiếp theo.</p>
      <div className="mt-8 flex flex-wrap gap-3">
       <a data-testid="hero-register-cta" href={signedIn ? defaultSignedInHash : '#register'} className={cn(buttonVariants(), 'bg-[#eeeae2] text-[#121816] hover:bg-white')}>{signedIn ? 'Vào không gian làm việc' : 'Đăng ký doanh nghiệp'}<ArrowRight className="size-4" aria-hidden="true"/>
    </a>
       <a href="#workflow" className="inline-flex min-h-11 items-center rounded-lg border border-[#7e9488] px-4 text-sm hover:bg-[#1d4238]">Tìm hiểu quy trình</a>
      </div>
      {!signedIn && <a data-testid="hero-login-cta" href="#login" className="mt-5 inline-block rounded text-sm text-[#d7e2dc] underline underline-offset-4">Đã có tài khoản? Đăng nhập</a>}
      <p className="mt-10 font-verune-display text-lg text-[#d7e2dc]">Verune brings every document into agreement.</p>
     </div>
     <div aria-label="Minh họa hồ sơ đối chiếu Verune bằng dữ liệu mẫu" className="rounded-2xl border border-[#526e60] bg-card p-5 text-card-foreground shadow-xl sm:p-7">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
    <span className="font-semibold">Hồ sơ đối chiếu</span>
    <span className="text-[11px] text-muted-foreground">Minh họa dữ liệu mẫu</span>
    </div>
      <div className="mt-5 flex items-start justify-between gap-3">
    <div>
    <p className="text-xs text-muted-foreground">Minh Phát · Hóa đơn 0000128</p>
    <p className="mt-2 text-2xl font-semibold tabular-nums">48.500.000 ₫</p>
    </div>
    <span className="rounded-full bg-pending-soft px-3 py-1 text-xs font-medium text-pending">Cần xác minh</span>
    </div>
      <div className="my-5 grid grid-cols-3 gap-2">{['Hóa đơn', 'Đơn hàng', 'Phiếu nhập'].map(label => <div key={label} className="rounded-lg border border-border p-3">
        <FileText className="mb-3 size-5 text-muted-foreground" aria-hidden="true"/>
        <span className="text-xs">{label}</span>
        </div>)}</div>
      <div className="rounded-lg border border-border bg-muted/40 p-4">
    <p className="text-sm font-semibold">Số lượng chưa đồng nhất</p>
    <div className="mt-3 grid grid-cols-2 gap-4 text-xs">
    <div>
    <span className="text-muted-foreground">Hóa đơn</span>
    <p className="mt-1 font-mono text-base">120</p>
    </div>
    <div>
    <span className="text-muted-foreground">Phiếu nhập</span>
    <p className="mt-1 font-mono text-base">100</p>
    </div>
    </div>
    </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
    <MessagesSquare className="size-4 shrink-0" aria-hidden="true"/>Bằng chứng bổ sung được giữ riêng với nguồn đối chiếu.</p>
     </div>
    </div>
   </section>
   <section id="features" className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-24">
    <p className="text-xs uppercase tracking-widest text-muted-foreground">Năng lực lõi</p>
    <h2 className="mt-3 max-w-2xl font-verune-display text-3xl sm:text-4xl">Chứng từ có thể khác nhau.<br />Căn cứ cần rõ ràng.</h2>
    <div className="mt-9 grid gap-5 md:grid-cols-3">{[
            ['01', 'Thấy đúng vấn đề', 'Đối chiếu hóa đơn, đơn hàng và phiếu nhập. Mở nguồn bên cạnh dữ liệu, ưu tiên trường cần rà soát và cảnh báo theo chính sách.'],
            ['02', 'Giữ đủ ngữ cảnh', 'Trao đổi, bằng chứng và lịch sử theo cùng hồ sơ. Nguồn cũ được giữ khi có phiên mới để nội bộ so sánh.'],
            ['03', 'Biết bước tiếp theo', 'Mỗi vai trò có không gian làm việc riêng. Từ phần nháp chưa nộp đến hồ sơ chờ quyết định, trạng thái dẫn đến hành động cụ thể.'],
        ].map(([n, title, body]) => <article key={n} className="border-t border-border pt-5">
        <span className="font-mono text-xs text-muted-foreground">{n}</span>
        <h3 className="mt-5 text-lg font-semibold">{title}</h3>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{body}</p>
        </article>)}</div>
   </section>
   <section id="workflow" className="border-y border-border bg-card">
    <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6">
    <p className="text-xs uppercase tracking-widest text-muted-foreground">Quy trình</p>
    <h2 className="mt-3 font-verune-display text-3xl sm:text-4xl">Từ lần tải đầu tiên đến quyết định cuối.</h2>
    <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
    <div className="grid gap-2" aria-label="Các bước quy trình">{steps.map((s, i) => {
            const Icon = s.icon;
            return <button key={s.title} type="button" aria-pressed={step === i} onClick={() => setStep(i)} className={cn('flex min-h-14 cursor-pointer items-center gap-4 rounded-lg border p-4 text-left text-sm', step === i ? 'border-input bg-secondary font-semibold' : 'border-transparent hover:bg-muted')}>
            <Icon className="size-5 shrink-0" aria-hidden="true"/>
            <span className="flex-1">{s.title}</span>
            <span className="font-mono text-xs">0{i + 1}</span>
            </button>;
        })}</div>
    <div className="flex flex-col justify-center rounded-xl border border-border bg-background p-6 sm:p-9" aria-live="polite">
    <span className="w-fit rounded-full border border-input px-3 py-1 text-xs">{steps[step].state}</span>
    <h3 className="mt-6 font-verune-display text-2xl">{steps[step].detail}</h3>
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{steps[step].body}</p>
    <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true"/>Giữ nguồn và lịch sử theo từng phiên chứng từ.</p>
    </div>
    </div>
   </div>
    </section>
   <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6">
    <p className="text-xs uppercase tracking-widest text-muted-foreground">Dành cho cả hai phía</p>
    <h2 className="mt-3 font-verune-display text-3xl">Mỗi người rõ phần việc của mình.</h2>
    <div className="mt-8 grid gap-5 md:grid-cols-3">{[['Nhà cung cấp', 'Nộp phần đã sẵn sàng, theo dõi hồ sơ và trả lời yêu cầu kèm bằng chứng.'], ['Kế toán', 'Rà soát nguồn, xử lý sai lệch và trình hồ sơ khi đủ điều kiện.'], ['Admin', 'Thiết lập doanh nghiệp, xác minh căn cứ và quyết định theo quyền đầy đủ.']].map(([title, body]) => <article key={title} className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{body}</p>
        </article>)}</div>
    </section>
   <section id="security-faq" className="mx-auto max-w-4xl px-5 pb-16 sm:px-6">
    <p className="text-xs uppercase tracking-widest text-muted-foreground">Kiểm soát &amp; Hỏi đáp</p>
    <h2 className="mt-3 font-verune-display text-3xl">Hiểu rõ trước khi bắt đầu.</h2>
    <div className="mt-7 divide-y divide-border rounded-xl border border-border bg-card">{faqs.map(([q, a], i) => <div key={q}>
        <button type="button" aria-expanded={faq === i} aria-controls={'faq-' + i} onClick={() => setFaq(faq === i ? -1 : i)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 p-5 text-left text-sm font-semibold">
        <span>{q}</span>
        <ChevronDown className={cn('size-4 shrink-0', faq === i && 'rotate-180')} aria-hidden="true"/>
        </button>{faq === i && <p id={'faq-' + i} className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">{a}</p>}</div>)}</div>
    </section>
   <section className="border-t border-border bg-card px-5 py-14 text-center">
    <h2 className="font-verune-display text-3xl">Bắt đầu với một bộ chứng từ.</h2>
    <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground">Tạo doanh nghiệp, xem chính sách và tiếp nhận hồ sơ đầu tiên theo tiến độ của bạn.</p>
    <a href={signedIn ? defaultSignedInHash : '#register'} className={cn(buttonVariants(), 'mt-6')}>{signedIn ? 'Vào không gian làm việc' : 'Đăng ký doanh nghiệp'}<ArrowRight className="size-4" aria-hidden="true"/>
    </a>
    </section>
  </main>
    <SiteFooter signedIn={signedIn}/>
 </div>;
}
