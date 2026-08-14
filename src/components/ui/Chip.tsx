import clsx from 'clsx';
import type { ReactNode } from 'react';

/**
 * A selectable pill used throughout onboarding and the filter rails.
 *
 * Rendered as a real <button> with `aria-pressed` so the selection state is
 * exposed to assistive technology rather than being colour-only.
 */
export function Chip({
  selected,
  onClick,
  children,
  size = 'md',
  disabled,
  title,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  size?: 'sm' | 'md';
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={selected}
      className={clsx(
        'rounded-full border font-medium transition-all duration-200 active:scale-[0.97] whitespace-nowrap',
        size === 'sm' ? 'text-xs px-3 py-1.5' : 'text-sm px-4 py-2',
        disabled && 'opacity-40 pointer-events-none',
        selected
          ? 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)] border-[var(--color-accent)] shadow-[0_2px_12px_-4px_var(--color-accent)]'
          : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]'
      )}
    >
      {children}
    </button>
  );
}

/** A non-interactive label, e.g. the equipment tag on an exercise card. */
export function Tag({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'warn';
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tracking-wide',
        tone === 'neutral' && 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)]',
        tone === 'accent' && 'bg-[var(--color-accent)]/12 text-[var(--color-accent)]',
        tone === 'warn' && 'bg-amber-500/12 text-amber-500'
      )}
    >
      {children}
    </span>
  );
}
