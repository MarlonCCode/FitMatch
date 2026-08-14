import clsx from 'clsx';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

/** A labelled form control. The label is always associated, never a placeholder. */
export function Field({
  label,
  hint,
  optional,
  children,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="flex items-baseline gap-2 text-sm font-semibold">
        {label}
        {optional && <span className="text-xs font-normal text-faint">Optional</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-faint leading-relaxed">{hint}</p>}
    </div>
  );
}

interface NumberFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  unit?: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}

/** Numeric input that models "empty" as `undefined` rather than 0. */
export function NumberField({
  label,
  hint,
  optional,
  unit,
  value,
  onChange,
  className,
  ...rest
}: NumberFieldProps) {
  const id = useId();
  return (
    <Field label={label} hint={hint} optional={optional} htmlFor={id}>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={value ?? ''}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(raw === '' ? undefined : Number(raw));
          }}
          className={clsx(
            'w-full h-12 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-4',
            'text-base font-medium transition-colors',
            'focus:border-[var(--color-accent)] focus:outline-none',
            '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
            unit && 'pr-14',
            className
          )}
          {...rest}
        />
        {unit && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-faint pointer-events-none">
            {unit}
          </span>
        )}
      </div>
    </Field>
  );
}

/** Text input with an associated label. */
export function TextField({
  label,
  hint,
  value,
  onChange,
  ...rest
}: {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-12 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-4 text-base font-medium transition-colors focus:border-[var(--color-accent)] focus:outline-none"
        {...rest}
      />
    </Field>
  );
}

/**
 * A card-style radio group. Used for experience level, activity level and
 * anything else where the options need a description alongside the label.
 */
export function OptionCards<T extends string>({
  value,
  onChange,
  options,
  columns = 2,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; description?: string; icon?: string }>;
  columns?: 1 | 2;
}) {
  return (
    <div className={clsx('grid gap-2.5', columns === 2 ? 'sm:grid-cols-2' : 'grid-cols-1')}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={selected}
            className={clsx(
              'text-left rounded-xl border p-4 transition-all duration-200 active:scale-[0.99]',
              selected
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8 ring-1 ring-[var(--color-accent)]'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
            )}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {opt.icon && <span aria-hidden>{opt.icon}</span>}
              {opt.label}
            </div>
            {opt.description && (
              <p className="mt-1 text-xs text-muted leading-relaxed">{opt.description}</p>
            )}
          </button>
        );
      })}
    </div>
  );
}
