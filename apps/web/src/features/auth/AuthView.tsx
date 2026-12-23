import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { registerOrgAdminSchema, credentialsSchema } from '@pyneath/contracts';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { login, register } from '../../shared/auth/auth';
import { VeruneWordmark } from '../../shared/components/brand/BrandMark';
import { Button, Input, Label } from '../../shared/components/ui';
import { ThemeToggle } from '../../shared/theme/ThemeSelect';
import { cn } from '../../shared/lib/cn';
const empty = { organizationName: '', taxCode: '', fullName: '', email: '', password: '', confirm: '' };
type Field = keyof typeof empty;
export function AuthView({ mode, connectionError, onRetry, onSuccess }: {
    mode: 'login' | 'register';
    connectionError: string;
    onRetry: () => void;
    onSuccess: () => void;
}) {
    const [activeTab, setActiveTab] = useState(mode);
    const [step, setStep] = useState(1);
    const [values, setValues] = useState(empty);
    const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const form = useRef<HTMLFormElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const generation = useRef(0);
    const sending = useRef(false);
    const prefix = useId();
    const creating = activeTab === 'register';
    useEffect(() => setActiveTab(mode), [mode]);
    useEffect(() => { generation.current++; sending.current = false; setBusy(false); setStep(1); setValues(empty); setErrors({}); setMessage(''); setShowPassword(false); document.title = (creating ? 'Đăng ký doanh nghiệp' : 'Đăng nhập') + ' — Verune'; heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [activeTab, creating]);
    useEffect(() => () => { generation.current++; }, []);
    const focusError = (next: Partial<Record<Field, string>>) => { setErrors(next); requestAnimationFrame(() => { const first = Object.keys(next)[0]; (form.current?.elements.namedItem(first) as HTMLInputElement | null)?.focus(); }); };
    const submit: SubmitEventHandler<HTMLFormElement> = async (event) => {
        event.preventDefault();
        if (sending.current)
            return;
        setMessage('');
        if (creating && step === 1) {
            const parsed = registerOrgAdminSchema.pick({ organizationName: true, taxCode: true }).safeParse({ organizationName: values.organizationName, taxCode: values.taxCode });
            if (!parsed.success) {
                const next: Partial<Record<Field, string>> = {};
                for (const issue of parsed.error.issues) {
                    const key = issue.path[0] as Field;
                    next[key] = key === 'taxCode' ? 'Mã số thuế phải gồm 10 chữ số hoặc dạng 10-3 chữ số.' : 'Tên doanh nghiệp cần từ 2 đến 200 ký tự.';
                }
                focusError(next);
                return;
            }
            setErrors({});
            setStep(2);
            requestAnimationFrame(() => { (form.current?.elements.namedItem('fullName') as HTMLInputElement | null)?.focus(); });
            return;
        }
        const input = { organizationName: values.organizationName, taxCode: values.taxCode, fullName: values.fullName, email: values.email, password: values.password };
        const parsed = creating ? registerOrgAdminSchema.safeParse(input) : credentialsSchema.safeParse({ email: values.email, password: values.password });
        const next: Partial<Record<Field, string>> = {};
        if (!parsed.success)
            for (const issue of parsed.error.issues) {
                const key = issue.path[0] as Field;
                next[key] = key === 'email' ? 'Nhập địa chỉ email hợp lệ.' : key === 'password' ? 'Mật khẩu cần từ 12 đến 64 ký tự.' : 'Họ tên cần từ 2 đến 160 ký tự.';
            }
        if (creating && values.password !== values.confirm)
            next.confirm = 'Mật khẩu xác nhận chưa khớp.';
        if (Object.keys(next).length) {
            focusError(next);
            return;
        }
        setErrors({});
        sending.current = true;
        setBusy(true);
        const current = generation.current;
        try {
            if (creating)
                await register(input);
            else
                await login({ email: values.email, password: values.password });
            if (current === generation.current) {
                setValues(empty);
                onSuccess();
            }
        }
        catch (error) {
            if (current === generation.current)
                setMessage(error instanceof Error ? error.message : 'Chưa thể kết nối. Vui lòng thử lại.');
        }
        finally {
            if (current === generation.current) {
                sending.current = false;
                setBusy(false);
            }
        }
    };
    const field = (name: Field, label: string, type = 'text', autoComplete?: string) => {
        const error = errors[name];
        const id = prefix + '-' + name;
        return <div className="grid gap-1.5" key={name}>
        <Label htmlFor={id}>{label}</Label>
        <div className="relative">
        <Input id={id} name={name} type={(name === 'password' || name === 'confirm') && showPassword ? 'text' : type} autoComplete={autoComplete} value={values[name]} onChange={event => { setValues(v => ({ ...v, [name]: event.target.value })); setErrors(e => ({ ...e, [name]: undefined })); }} aria-invalid={!!error} aria-describedby={error ? id + '-error' : name === 'password' ? id + '-hint' : undefined} maxLength={name === 'password' || name === 'confirm' ? 64 : name === 'organizationName' ? 200 : name === 'fullName' ? 160 : 320} className={name === 'password' ? 'pr-11' : ''} disabled={busy}/>{name === 'password' && <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute right-1 top-0 grid size-10 cursor-pointer place-items-center rounded text-muted-foreground">{showPassword ? <EyeOff className="size-4" aria-hidden="true"/> : <Eye className="size-4" aria-hidden="true"/>}</button>}</div>{name === 'password' && !error && <p id={id + '-hint'} className="text-xs text-muted-foreground">Từ 12 đến 64 ký tự.</p>}{error && <p id={id + '-error'} className="text-xs text-destructive">{error}</p>}</div>;
    };
    return <div className="flex min-h-dvh flex-col bg-background text-foreground">
    <a href="#auth-main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3" onClick={e => { e.preventDefault(); document.getElementById('auth-main')?.focus(); }}>Đến nội dung chính</a>
  <header className="border-b border-border bg-card">
    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
    <a href="#home" aria-label="Verune, về trang chủ">
    <VeruneWordmark className="h-auto w-28"/>
    </a>
    <div className="flex items-center gap-3">
    <a href="#home" className="rounded text-xs underline underline-offset-4">Trang chủ</a>
    <ThemeToggle />
    </div>
    </div>
    </header>
  <main id="auth-main" tabIndex={-1} className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 py-10 focus:outline-none sm:px-6 lg:grid-cols-2 lg:py-16">
   <aside className="hidden self-stretch rounded-2xl bg-[#102f28] p-12 text-[#f9faf5] lg:flex lg:flex-col lg:justify-between">
    <div>
    <VeruneWordmark className="h-auto w-56"/>
    <p className="mt-5 text-xs tracking-wide text-[#d7e2dc]">Invoice &amp; Document Reconciliation</p>
    <p className="mt-2 text-xs text-[#bccfc5]">by Pyneath</p>
    </div>
    <div className="py-12">
    <p className="font-verune-display text-4xl leading-snug">Every document.<br />Into agreement.</p>
    <p className="mt-6 text-sm leading-relaxed text-[#d7e2dc]">Cùng một hồ sơ để rà soát, trao đổi bằng chứng và quyết định. Bắt đầu từng bước, theo tiến độ của doanh nghiệp.</p>
    </div>
    <p className="text-xs text-[#bccfc5]">Tiếp nhận · Rà soát · Trao đổi · Quyết định</p>
    </aside>
   <section className="mx-auto w-full max-w-md">
    <div role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký" className="mb-8 flex gap-5 border-b border-border">{(['login', 'register'] as const).map(tab => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => { setActiveTab(tab); window.location.hash = tab; }} className={cn('min-h-11 cursor-pointer border-b-2 px-1 text-sm', activeTab === tab ? 'border-foreground font-semibold' : 'border-transparent text-muted-foreground')}>{tab === 'login' ? 'Đăng nhập' : 'Đăng ký doanh nghiệp'}</button>)}</div>
    <h1 ref={heading} tabIndex={-1} className="font-verune-display text-3xl focus:outline-none">{creating ? 'Đăng ký doanh nghiệp' : 'Đăng nhập Verune'}</h1>
    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{creating ? 'Tạo doanh nghiệp và tài khoản Admin. Các bước thiết lập còn lại có thể hoàn tất sau.' : 'Tiếp tục công việc của bạn trong không gian doanh nghiệp.'}</p>
    {creating && <ol aria-label="Tiến độ đăng ký" className="my-6 grid grid-cols-2 gap-4 text-xs">
        <li aria-current={step === 1 ? 'step' : undefined} className={step === 1 ? 'font-semibold' : 'text-muted-foreground'}>01 · Doanh nghiệp</li>
        <li aria-current={step === 2 ? 'step' : undefined} className={step === 2 ? 'font-semibold' : 'text-muted-foreground'}>02 · Người quản trị</li>
        </ol>}
    {connectionError && <div role="alert" className="my-4 rounded-lg border border-destructive p-3 text-sm">
        <p>{connectionError}</p>
        <Button type="button" size="sm" variant="outline" onClick={onRetry} className="mt-2">Thử lại</Button>
        </div>}
    {message && <div role="alert" className="my-4 rounded-lg border border-destructive p-3 text-sm text-destructive">{message}{creating && <p className="mt-2 text-xs">Nếu đã hoàn tất trước khi mất kết nối, hãy đăng nhập bằng tài khoản vừa tạo.</p>}</div>}
    <form ref={form} onSubmit={submit} noValidate className="mt-6 grid gap-4" aria-busy={busy}>
     {creating && step === 1 ? <>{field('organizationName', 'Tên doanh nghiệp', 'text', 'organization')}{field('taxCode', 'Mã số thuế (10 hoặc 10-3 số)')}</> : <>{creating && field('fullName', 'Họ và tên Quản trị viên', 'text', 'name')}{field('email', 'Email công việc', 'email', 'email')}{field('password', 'Mật khẩu', 'password', creating ? 'new-password' : 'current-password')}{creating && field('confirm', 'Xác nhận mật khẩu', 'password', 'new-password')}</>}
     {creating && step === 2 && <Button type="button" variant="outline" disabled={busy} onClick={() => { setStep(1); setErrors({}); setMessage(''); requestAnimationFrame(() => { (form.current?.elements.namedItem('organizationName') as HTMLInputElement | null)?.focus(); }); }}>
        <ArrowLeft className="size-4" aria-hidden="true"/>Quay lại thông tin doanh nghiệp</Button>}
     <Button type="submit" disabled={busy} data-testid="auth-submit-btn" className="mt-2 min-h-11">{busy ? 'Đang xử lý…' : creating ? step === 1 ? 'Tiếp tục' : 'Tạo không gian doanh nghiệp' : 'Đăng nhập'}<ArrowRight className="size-4" aria-hidden="true"/>
    </Button>
    </form>
    <p className="mt-7 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">{creating ? 'Bạn sẽ vào không gian doanh nghiệp thật. Dữ liệu đánh giá không được sao chép sang đây.' : 'Dùng tài khoản được doanh nghiệp cấp cho Admin, kế toán hoặc nhà cung cấp.'}</p>
   </section>
  </main>
    <footer className="px-5 py-5 text-center text-xs text-muted-foreground">Verune · by Pyneath</footer>
 </div>;
}
