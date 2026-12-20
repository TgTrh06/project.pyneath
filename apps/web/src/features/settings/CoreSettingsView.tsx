import type { AuthSession } from '../../shared/auth/auth';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge } from '../../shared/components/ui';
import { ThemeSettingsSection } from '../../shared/theme/ThemeSelect';
import { PreferencesSettings } from './PreferencesSettings';

export function CoreSettingsView({
  session,
  onNotice,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
}) {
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
        </div>
      </div>
    </section>
  );
}
