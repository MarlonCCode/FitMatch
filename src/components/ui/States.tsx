import type { ReactNode } from 'react';
import { Button } from './Button';

/** Empty state — always says what to do next, never just "nothing here". */
export function EmptyState({
  icon = '🔍',
  title,
  description,
  action,
}: {
  icon?: string;
  title: string;
  description: ReactNode;
  action?: { label: string; to?: string; onClick?: () => void };
}) {
  return (
    <div className="surface p-10 text-center animate-[var(--animate-fade-in)]">
      <div className="text-4xl mb-4" aria-hidden>
        {icon}
      </div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-2 text-sm text-muted max-w-md mx-auto leading-relaxed">{description}</p>
      {action && (
        <div className="mt-6">
          <Button to={action.to} onClick={action.onClick} variant="secondary">
            {action.label}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Error state with a recovery path. */
export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
}: {
  title?: string;
  description: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="surface p-10 text-center border-red-500/30 animate-[var(--animate-fade-in)]"
    >
      <div className="text-4xl mb-4" aria-hidden>
        ⚠️
      </div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-2 text-sm text-muted max-w-md mx-auto leading-relaxed">{description}</p>
      {onRetry && (
        <div className="mt-6">
          <Button onClick={onRetry} variant="secondary">
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

/** Card-shaped loading placeholder matching the exercise card's dimensions. */
export function CardSkeleton() {
  return (
    <div className="surface overflow-hidden" aria-hidden>
      <div className="skeleton aspect-square w-full" />
      <div className="p-4 space-y-3">
        <div className="skeleton h-4 w-3/4 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
        <div className="skeleton h-3 w-2/3 rounded" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div
      className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      role="status"
      aria-label="Loading exercises"
    >
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Full-page loading state used while IndexedDB hydrates. */
export function PageLoader({ label = 'Loading FitMatch' }: { label?: string }) {
  return (
    <div className="min-h-dvh grid place-items-center bg-canvas" role="status" aria-live="polite">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)] animate-spin" />
        <p className="mt-4 text-sm text-muted">{label}</p>
      </div>
    </div>
  );
}
