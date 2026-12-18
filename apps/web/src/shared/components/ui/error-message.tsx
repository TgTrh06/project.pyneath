import { Button } from './button';

export function ErrorMessage({
  message,
  retry,
}: {
  message?: string | null;
  retry?: () => void;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-destructive/35 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive"
    >
      <span>{message}</span>
      {retry && (
        <Button type="button" variant="outline" size="sm" onClick={retry} className="h-7 rounded-[2px] px-2.5 text-[11px]">
          Thử lại
        </Button>
      )}
    </div>
  );
}
