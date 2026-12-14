import { useId } from 'react';
import { AppSelect, Label } from './ui';

export type SelectOption = { value: string; label: string };

export function SelectMenu({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="my-3 grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <AppSelect
        id={id}
        value={value}
        onValueChange={onChange}
        options={options}
        disabled={disabled}
        ariaLabel={label}
      />
    </div>
  );
}
