import { useEffect, useState } from "react";
import { deleteAccount, exportData } from '../../shared/api/clients/privacy';
import { getProfile, updateProfile } from '../../shared/api/clients/profile';
import { expireSession } from "../../shared/auth/auth";
import { useResource } from "../../shared/api/useResource";
import { Dialog, ErrorMessage } from "../../shared/components/ui";
import { ForestSection } from "../../shared/components/ForestSection";
import { DemoSeedCard } from '../pilot/public-api';
import { PaletteSettingsSection } from "../../shared/theme/ThemeSelect";
import { deviceTimezone, validTimezone } from "../../shared/time";
import { PreferencesSettings } from './PreferencesSettings';

export function CoreSettingsView({ email, onDeleted }: { email: string; onDeleted: () => void; onNotice: (text: string) => void }) {
  const profile = useResource(getProfile);
  const [name,setName] = useState(""); const [timezone,setTimezone] = useState(deviceTimezone);
  const [password,setPassword] = useState(""); const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false); const [error,setError] = useState(""); const [message,setMessage] = useState("");
  useEffect(() => { if (profile.data) { setName(profile.data.profile?.displayName ?? ""); setTimezone(profile.data.profile?.timezone ?? deviceTimezone()); } },[profile.data]);
  const act = async (action:()=>Promise<unknown>) => { if(busy) return; setBusy(true); setError(""); setMessage(""); try { await action(); } catch(e) { setError((e as Error).message); } finally { setBusy(false); } };
  return <div className="narrow-content forest-settings"><section className="page-intro"><p className="eyebrow">CÀI ĐẶT</p><h1>Khoảng riêng của bạn.</h1><p>{email}</p></section><ErrorMessage message={error}/>{message && <p className="notice" role="status">{message}</p>}
    <div className="settings-grid"><ForestSection title="Hồ sơ" open><ErrorMessage message={profile.error} retry={profile.reload}/>{profile.loading ? <p role="status">Đang mở hồ sơ…</p> : profile.data && <form onSubmit={e => { e.preventDefault(); void act(async () => { await updateProfile({ displayName:name.trim() || null,timezone }); setMessage("Đã lưu hồ sơ."); }); }}><label>Tên hiển thị<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label><label>Múi giờ IANA<input value={timezone} required maxLength={64} onChange={e => setTimezone(e.target.value)}/></label><p className="field-hint">Ví dụ: Asia/Ho_Chi_Minh. Tên hiển thị có thể để trống.</p><button className="primary" disabled={busy || !validTimezone(timezone)}>{busy ? "Đang lưu…" : "Lưu hồ sơ"}</button></form>}</ForestSection>
    <ForestSection title="Giao diện & Bảng màu" open><PaletteSettingsSection/></ForestSection>
    <ForestSection title="Trải nghiệm và riêng tư" open><PreferencesSettings/></ForestSection>
    <ForestSection title="Kịch bản mẫu & Đánh giá Khóa luận"><DemoSeedCard onSeeded={res => setMessage(`Đã chuẩn bị dự án "${res.projectTitle}".`)}/></ForestSection>
    <ForestSection title="Dữ liệu của bạn"><p>Tải bản sao hồ sơ, điểm tiếp tục và lịch sử của bạn.</p><button className="secondary" disabled={busy} onClick={() => void act(async () => { const data = await exportData(); const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})); const anchor = document.createElement("a"); anchor.href=url; anchor.download="pyneath-export.json"; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url),1000); setMessage("Đã chuẩn bị bản xuất dữ liệu."); })}>Tải bản JSON</button></ForestSection>
    <ForestSection title="Tài khoản"><p>Toàn bộ dữ liệu cá nhân (hồ sơ, dự án, thói quen, lịch trình và nhật ký phiên) sẽ bị xóa vĩnh viễn. Thao tác không thể hoàn tác.</p><button className="danger" disabled={busy} onClick={() => { setPassword(""); setError(""); setConfirm(true); }}>Yêu cầu xóa tài khoản</button></ForestSection>
    </div>{confirm && <Dialog title="Xóa tài khoản của bạn?" onClose={() => { if (!busy) { setConfirm(false); setPassword(""); } }}><p>Nhập mật khẩu hiện tại để xác nhận. Dữ liệu đã xóa không thể khôi phục.</p><form onSubmit={e => { e.preventDefault(); void act(async () => { await deleteAccount(password); setPassword(""); setConfirm(false); onDeleted(); expireSession(true); }); }}><label>Mật khẩu hiện tại<input type="password" value={password} required minLength={12} maxLength={64} autoComplete="current-password" onChange={e => setPassword(e.target.value)}/></label><ErrorMessage message={error}/><button className="danger" disabled={busy || password.length < 12}>{busy ? "Đang xóa…" : "Xóa tài khoản vĩnh viễn"}</button></form></Dialog>}
  </div>;
}
