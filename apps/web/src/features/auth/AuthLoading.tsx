import { MartenMascot } from '../../shared/components/marten/MartenMascot';

export function AuthLoading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <div className="grid justify-items-center gap-3 text-center" role="status">
        <MartenMascot size="sm" pose="rest" />
        <p className="m-0 text-xs font-medium text-muted-foreground">Đang mở khoảng riêng của bạn…</p>
      </div>
    </main>
  );
}
