import type { AuthSession } from '../../shared/auth/auth';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button } from '../../shared/components/ui';
import { useFeatureFlags } from '../../shared/features/useFeatureFlags';
import { ThemeSettingsSection } from '../../shared/theme/ThemeSelect';
import { PreferencesSettings } from './PreferencesSettings';

const FLAG_ITEMS = [
  { key: 'fraudShield', label: 'Fraud Shield (7 luật gian lận)', desc: 'Quét thêm cảnh báo MST, trùng lặp, thiếu chữ ký số ngay trên expense_invoices.' },
  { key: 'auditHashChain', label: 'Nhật ký kiểm toán SHA-256', desc: 'Ghi thêm chuỗi băm kiểm toán cho mọi thao tác Chi phí.' },
  { key: 'threeWayAdvanced', label: 'Đối chiếu 3 chiều PO/GRN (Nâng cao)', desc: 'Hiển thị nhóm menu PO/GRN 3 chiều, P04/P05 và giải trình nâng cao.' },
  { key: 'demoShowcase', label: 'Trang Showcase (/demo)', desc: 'Bật kịch bản đánh giá mẫu 1-Click.' },
] as const;

export function CoreSettingsView({
  session,
  onNotice,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
}) {
  const { mode, flags, update } = useFeatureFlags(session.role === 'admin');
  const toggleFlag = async (key: (typeof FLAG_ITEMS)[number]['key'], next: boolean) => {
    try {
      await update({ [key]: next });
      onNotice(`Đã cập nhật Feature Flag "${key}" → ${next ? 'BẬT' : 'TẮT'}.`);
    } catch (err) {
      onNotice((err as Error).message || 'Không thể cập nhật Feature Flag.');
    }
  };
  const setPreset = async (preset: 'core' | 'full') => {
    const val = preset === 'full';
    try {
      await update({ fraudShield: val, auditHashChain: val, threeWayAdvanced: val, demoShowcase: val });
      onNotice(`Đã chuyển chế độ nền tảng sang ${preset === 'core' ? 'CORE (Thuần OJT)' : 'FULL (Đầy đủ tính năng nâng cao)'}.`);
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đổi chế độ.');
    }
  };
  const roleLabel =
    session.role === 'admin'
      ? 'Quản trị viên (Checker)'
      : session.role === 'accountant'
        ? 'Kế toán viên (Maker)'
        : 'Nhà cung cấp (Vendor)';

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="settings-heading">
      <WorkspaceHeader
        icon="settings"
        title="Cài đặt tài khoản & OCR"
        headingId="settings-heading"
        badge={<Badge variant="secondary">{session.email}</Badge>}
      />

      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <div className="divide-y divide-border">
          <section className="grid gap-4 pb-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-profile">
            <div>
              <h2 id="settings-profile" className="m-0 text-sm font-semibold text-foreground">
                Hồ sơ &amp; Tổ chức
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Thông tin định danh doanh nghiệp và vai trò phân quyền hiện tại.
              </p>
            </div>
            <dl className="m-0 grid gap-3 rounded-lg border border-border bg-card p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[11px] text-muted-foreground">Họ và tên</dt>
                <dd className="m-0 mt-0.5 font-semibold text-foreground">{session.fullName}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Email</dt>
                <dd className="m-0 mt-0.5 font-mono text-foreground">{session.email}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Doanh nghiệp</dt>
                <dd className="m-0 mt-0.5 font-medium text-foreground">{session.organizationName}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Vai trò</dt>
                <dd className="m-0 mt-0.5 font-semibold text-primary">{roleLabel}</dd>
              </div>
            </dl>
          </section>

          <section className="grid gap-4 py-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-theme">
            <div>
              <h2 id="settings-theme" className="m-0 text-sm font-semibold text-foreground">
                Giao diện Sáng / Tối
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Chọn chế độ hiển thị phù hợp môi trường làm việc hoặc tự động theo hệ điều hành.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
              <ThemeSettingsSection />
            </div>
          </section>

          <section className="grid gap-4 pt-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-ocr-prefs">
            <div>
              <h2 id="settings-ocr-prefs" className="m-0 text-sm font-semibold text-foreground">
                Tùy chọn OCR &amp; Ngôn ngữ
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Điều chỉnh ngưỡng tin cậy tô vàng trường OCR cần rà soát thủ công (50%–99%).
              </p>
            </div>
            <PreferencesSettings onNotice={onNotice} />
          </section>

          {session.role === 'admin' && (
            <section className="grid gap-4 pt-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-feature-flags">
              <div>
                <h2 id="settings-feature-flags" className="m-0 text-sm font-semibold text-foreground">
                  Chế độ mô-đun (Feature Flags)
                </h2>
                <p className="mt-1 mb-0 text-xs text-muted-foreground">
                  Bật/tắt lớp nâng cao mà không ảnh hưởng lõi OJT. Env mặc định: <code>{mode}</code>.
                </p>
              </div>
              <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => void setPreset('core')}>
                    Chỉ Lõi OJT (core)
                  </Button>
                  <Button size="sm" onClick={() => void setPreset('full')}>
                    Đầy đủ nâng cao (full)
                  </Button>
                </div>
                <div className="divide-y divide-border">
                  {FLAG_ITEMS.map(item => (
                    <label key={item.key} className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs">
                      <span>
                        <strong className="block text-foreground">{item.label}</strong>
                        <span className="text-muted-foreground">{item.desc}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(flags[item.key])}
                        onChange={e => void toggleFlag(item.key, e.target.checked)}
                        className="size-4 accent-primary"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
