import clsx from 'clsx';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 font-semibold rounded-full transition-all ' +
  'duration-200 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[var(--color-accent)] text-[var(--color-accent-contrast)] hover:brightness-110 shadow-[0_4px_16px_-6px_var(--color-accent)]',
  secondary:
    'bg-[var(--color-surface-raised)] text-[var(--color-text)] border border-[var(--color-border-strong)] hover:border-[var(--color-accent)]',
  ghost: 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-sunken)]',
  danger: 'bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500/20',
};

const SIZES: Record<Size, string> = {
  sm: 'text-xs px-3.5 h-8',
  md: 'text-sm px-5 h-11',
  lg: 'text-base px-7 h-14',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Renders as a router link instead of a button. */
  to?: string;
  full?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  to,
  full,
  className,
  children,
  ...rest
}: Props) {
  const classes = clsx(BASE, VARIANTS[variant], SIZES[size], full && 'w-full', className);

  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button className={classes} {...rest}>
      {children}
    </button>
  );
}
