import { MartenMascot } from '../../shared/components/marten/MartenMascot';

export function AuthLoading() {
  return (
    <main className="grid min-h-screen place-items-center bg-pine-frame p-4">
      <div
        className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card px-8 py-7 text-center text-card-foreground shadow-lg"
        role="status"
      >
        <MartenMascot size="md" pose="rest" />
        <p className="text-sm font-medium text-muted-foreground">Đang mở khoảng riêng của bạn…</p>
      </div>
    </main>
  );
}
