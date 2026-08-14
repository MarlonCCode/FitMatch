import clsx from 'clsx';
import type { Reason } from '../types/recommendation';

/**
 * The "why this exercise?" list.
 *
 * Positive reasons render as ticks and negative ones as caveats — both are
 * shown, because a recommendation the user can't interrogate isn't explainable.
 * FitMatch never renders a bare "Recommended for you".
 */
export function ReasonList({
  reasons,
  limit,
  dense,
}: {
  reasons: Reason[];
  limit?: number;
  dense?: boolean;
}) {
  const positives = reasons.filter((r) => r.positive);
  const negatives = reasons.filter((r) => !r.positive);
  // Lead with what matched; caveats fill any remaining room.
  const ordered = [...positives, ...negatives];
  const shown = limit ? ordered.slice(0, limit) : ordered;

  if (shown.length === 0) return null;

  return (
    <ul className={clsx('space-y-1.5', dense && 'space-y-1')}>
      {shown.map((reason, i) => (
        <li
          key={`${reason.component}-${i}`}
          className={clsx(
            'flex gap-2 leading-snug',
            dense ? 'text-[11px]' : 'text-xs',
            reason.positive ? 'text-muted' : 'text-faint'
          )}
        >
          <span
            aria-hidden
            className={clsx(
              'shrink-0 font-bold',
              reason.positive ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-faint)]'
            )}
          >
            {reason.positive ? '✓' : '·'}
          </span>
          <span>{reason.text}</span>
        </li>
      ))}
    </ul>
  );
}
