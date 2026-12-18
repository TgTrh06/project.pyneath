import { useEffect, useId, useState } from 'react';
import { deleteAccount, exportData } from '../../shared/api/clients/privacy';
import { getProfile, updateProfile } from '../../shared/api/clients/profile';
import { useResource } from '../../shared/api/useResource';
import { expireSession } from '../../shared/auth/auth';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, Button, Dialog, ErrorMessage, Input, Label } from '../../shared/components/ui';
import { PaletteSettingsSection } from '../../shared/theme/ThemeSelect';
import { deviceTimezone, validTimezone } from '../../shared/time';
import { PreferencesSettings } from './PreferencesSettings';

export function CoreSettingsView({
  email,
  onDeleted,
  onNotice,
}: {
  email: string;
  onDeleted: () => void;
  onNotice: (text: string) => void;
}) {
  const profile = useResource(getProfile);
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState(deviceTimezone);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const displayNameId = useId();
  const timezoneId = useId();
  const confirmPasswordId = useId();

  useEffect(() => {
    if (profile.data) {
      setName(profile.data.profile?.displayName ?? '');
      setTimezone(profile.data.profile?.timezone ?? deviceTimezone());
    }
  }, [profile.data]);

  const act = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="settings-heading">
      <WorkspaceHeader
        icon="settings"
        title="Cài đặt"
        headingId="settings-heading"
        badge={
          <Badge variant="secondary">
            {email.endsWith('@guest.pyneath.local') ? 'Phiên Học Nhanh (Khách)' : email}
          </Badge>
        }
      />

      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4">
            <ErrorMessage message={error} />
          </div>
        )}

        <div className="divide-y divide-border">
          {/* 1. Profile Row */}
          <section className="grid gap-4 pb-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-profile">
            <div>
              <h2 id="settings-profile" className="m-0 text-[13px] font-semibold text-foreground">
                Hồ sơ học tập
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Tên hiển thị trong Studio và múi giờ chuẩn ghi nhận lịch sử phiên học Socratic.
              </p>
            </div>
            <div>
              <ErrorMessage message={profile.error} retry={profile.reload} />
              {profile.loading ? (
                <p role="status" className="m-0 text-xs text-muted-foreground">
                  Đang mở hồ sơ…
                </p>
              ) : (
                profile.data && (
                  <form
                    className="grid gap-3"
                    onSubmit={e => {
                      e.preventDefault();
                      void act(async () => {
                        await updateProfile({ displayName: name.trim() || null, timezone });
                        onNotice('Đã lưu hồ sơ.');
                      });
                    }}
                  >
                    <div className="grid gap-1.5">
                      <Label htmlFor={displayNameId}>Tên hiển thị</Label>
                      <Input
                        id={displayNameId}
                        value={name}
                        maxLength={80}
                        onChange={e => setName(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={timezoneId}>Múi giờ IANA</Label>
                      <Input
                        id={timezoneId}
                        value={timezone}
                        required
                        maxLength={64}
                        onChange={e => setTimezone(e.target.value)}
                      />
                      <p className="m-0 text-[11px] text-muted-foreground">Ví dụ: Asia/Ho_Chi_Minh.</p>
                    </div>
                    <div>
                      <Button type="submit" size="sm" disabled={busy || !validTimezone(timezone)}>
                        {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
                      </Button>
                    </div>
                  </form>
                )
              )}
            </div>
          </section>

          {/* 2. Appearance & Botanical Palettes */}
          <section className="grid gap-4 py-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-theme">
            <div>
              <h2 id="settings-theme" className="m-0 text-[13px] font-semibold text-foreground">
                Giao diện &amp; 5 Bảng màu Botanical
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Chế độ sáng/tối và bảng màu tự nhiên dễ đọc cho các phiên giải toán dài.
              </p>
            </div>
            <PaletteSettingsSection />
          </section>

          {/* 3. Socratic Tutor Preferences */}
          <section className="grid gap-4 py-6 sm:grid-cols-[220px_minmax(0,1fr)]" aria-labelledby="settings-socratic-prefs">
            <div>
              <h2 id="settings-socratic-prefs" className="m-0 text-[13px] font-semibold text-foreground">
                Tùy chọn Gia sư Socratic
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Ngôn ngữ gợi ý (VI/EN), mức độ dẫn dắt ZPD và hiển thị BKT Trace.
              </p>
            </div>
            <PreferencesSettings onNotice={onNotice} />
          </section>

          {/* 4. Data Export Row */}
          <section className="flex flex-col justify-between gap-3 py-6 sm:flex-row sm:items-center" aria-labelledby="settings-data">
            <div>
              <h2 id="settings-data" className="m-0 text-[13px] font-semibold text-foreground">
                Xuất dữ liệu cá nhân
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Tải bản sao toàn bộ hồ sơ, tùy chọn và các phiên Socratic của bạn dưới dạng JSON.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  const data = await exportData();
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
                  );
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = 'pyneath-socratic-export.json';
                  document.body.append(anchor);
                  anchor.click();
                  anchor.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  onNotice('Đã chuẩn bị bản xuất dữ liệu.');
                })
              }
            >
              Tải bản JSON
            </Button>
          </section>

          {/* 5. Danger Zone Row */}
          <section className="flex flex-col justify-between gap-3 pt-6 sm:flex-row sm:items-center" aria-labelledby="settings-danger">
            <div>
              <h2 id="settings-danger" className="m-0 text-[13px] font-semibold text-destructive">
                Xóa tài khoản
              </h2>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Xóa vĩnh viễn tài khoản và dữ liệu phiên học liên kết. Không thể hoàn tác.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => {
                setPassword('');
                setError('');
                setConfirm(true);
              }}
            >
              Yêu cầu xóa tài khoản
            </Button>
          </section>
        </div>
      </div>

      {confirm && (
        <Dialog
          title="Xóa tài khoản của bạn?"
          description="Nhập mật khẩu hiện tại để xác nhận. Dữ liệu đã xóa không thể khôi phục."
          onClose={() => {
            if (!busy) {
              setConfirm(false);
              setPassword('');
            }
          }}
        >
          <form
            className="grid gap-3"
            onSubmit={e => {
              e.preventDefault();
              void act(async () => {
                await deleteAccount(password);
                setPassword('');
                setConfirm(false);
                onDeleted();
                expireSession(true);
              });
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={confirmPasswordId}>Mật khẩu hiện tại</Label>
              <Input
                id={confirmPasswordId}
                type="password"
                value={password}
                required
                minLength={12}
                maxLength={64}
                autoComplete="current-password"
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            <ErrorMessage message={error} />
            <Button type="submit" variant="destructive" size="sm" disabled={busy || password.length < 12}>
              {busy ? 'Đang xóa…' : 'Xóa tài khoản vĩnh viễn'}
            </Button>
          </form>
        </Dialog>
      )}
    </section>
  );
}
