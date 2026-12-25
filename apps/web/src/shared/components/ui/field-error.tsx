import { AlertCircle } from 'lucide-react';

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="m-0 mt-1 flex items-center gap-1 text-[11px] font-medium text-rose">
      <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
