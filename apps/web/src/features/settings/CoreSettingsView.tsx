import { useEffect, useId, useState } from 'react';
import { deleteAccount, exportData } from '../../shared/api/clients/privacy';
import { getProfile, updateProfile } from '../../shared/api/clients/profile';
import { useResource } from '../../shared/api/useResource';
import { expireSession } from '../../shared/auth/auth';
import { ForestSection } from '../../shared/components/ForestSection';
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
    <div className="narrow-content forest-settings mx-auto grid w-full max-w-4xl gap-5">
      <header className="desk-header-bar flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="workspace-compact-title flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Cài đặt</h1>
          <Badge variant="secondary">{email}</Badge>
        </div>
      </header>

      <ErrorMessage message={error} />

      <div className="settings-grid grid gap-4">
        <ForestSection title="Hồ sơ" open>
          <ErrorMessage message={profile.error} retry={profile.reload} />
          {profile.loading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Đang mở hồ sơ…
            </p>
          ) : (
            profile.data && (
              <form
                className="grid gap-3.5"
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
                  <p className="text-xs text-muted-foreground">
                    Ví dụ: Asia/Ho_Chi_Minh. Tên hiển thị có thể để trống.
                  </p>
                </div>
                <div>
                  <Button type="submit" disabled={busy || !validTimezone(timezone)}>
                    {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
                  </Button>
                </div>
              </form>
            )
          )}
        </ForestSection>

        <ForestSection title="Giao diện & Bảng màu" open>
          <PaletteSettingsSection />
        </ForestSection>

        <ForestSection title="Trải nghiệm và riêng tư" open>
          <PreferencesSettings onNotice={onNotice} />
        </ForestSection>

        <ForestSection title="Dữ liệu của bạn">
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">Tải bản sao hồ sơ, điểm tiếp tục và lịch sử của bạn.</p>
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    const data = await exportData();
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
                    );
                    const anchor = document.createElement('a');
                    anchor.href = url;
                    anchor.download = 'pyneath-export.json';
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
            </div>
          </div>
        </ForestSection>

        <ForestSection title="Tài khoản">
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Toàn bộ dữ liệu cá nhân (hồ sơ, dự án, thói quen, lịch trình và nhật ký phiên) sẽ bị xóa vĩnh viễn. Thao tác không thể hoàn tác.
            </p>
            <div>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  setPassword('');
                  setError('');
                  setConfirm(true);
                }}
              >
                Yêu cầu xóa tài khoản
              </Button>
            </div>
          </div>
        </ForestSection>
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
            className="grid gap-3.5"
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
            <Button type="submit" variant="destructive" disabled={busy || password.length < 12}>
              {busy ? 'Đang xóa…' : 'Xóa tài khoản vĩnh viễn'}
            </Button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
