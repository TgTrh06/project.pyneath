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
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose/35 bg-rose-soft px-3 py-2.5 text-[13px] font-medium text-rose"
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
      {retry && (
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          Thử lại
        </Button>
      )}
    </div>
  );
}
