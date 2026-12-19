import { PixelPineLogo } from '../../shared/components/botanical/PineGrassAccents';

export function AuthLoading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <div className="grid justify-items-center gap-3 text-center" role="status">
        <PixelPineLogo className="h-8 w-8 animate-pulse text-primary" />
        <p className="m-0 text-xs font-medium text-muted-foreground">
          Đang kiểm tra phiên doanh nghiệp…
        </p>
      </div>
    </main>
  );
}
