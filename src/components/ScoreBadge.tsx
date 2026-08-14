import clsx from 'clsx';
import type { ScoreTone } from '../algorithm/config';
import { COMPONENT_LABELS, SCORE_WEIGHTS, type ScoreComponent } from '../algorithm/config';
import type { ScoreComponents } from '../types/recommendation';

const TONE_COLOR: Record<ScoreTone, string> = {
  excellent: 'var(--color-score-excellent)',
  strong: 'var(--color-score-strong)',
  good: 'var(--color-score-good)',
  fair: 'var(--color-score-fair)',
  low: 'var(--color-score-low)',
};

const TONE_DOT: Record<ScoreTone, string> = {
  excellent: '🟢',
  strong: '🟢',
  good: '🟡',
  fair: '🟠',
  low: '⚪',
};

/**
 * The compatibility score, rendered as a progress ring.
 *
 * The number is always paired with its band label rather than shown alone —
 * "93" means little without "Excellent match" beside it, and the label is what
 * screen-reader users receive.
 */
export function ScoreRing({
  score,
  tone,
  label,
  size = 56,
}: {
  score: number;
  tone: ScoreTone;
  label: string;
  size?: number;
}) {
  const stroke = size >= 72 ? 5 : 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (score / 100) * circumference;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Compatibility score ${score} out of 100 — ${label}`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={TONE_COLOR[tone]}
          strokeWidth={stroke}
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="round"
          className="transition-[stroke-dasharray] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center" aria-hidden>
        <span
          className="font-bold tabular-nums leading-none"
          style={{ fontSize: size * 0.32, color: TONE_COLOR[tone] }}
        >
          {score}
        </span>
      </div>
    </div>
  );
}

/** Compact inline score pill, used on dense list rows. */
export function ScorePill({ score, tone, label }: { score: number; tone: ScoreTone; label: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums"
      style={{ background: `${TONE_COLOR[tone]}1f`, color: TONE_COLOR[tone] }}
      title={label}
    >
      {score}
      <span className="font-medium opacity-80">/ 100</span>
    </span>
  );
}

export function ScoreBandLabel({ tone, label }: { tone: ScoreTone; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: TONE_COLOR[tone] }}>
      <span aria-hidden>{TONE_DOT[tone]}</span>
      {label}
    </span>
  );
}

/**
 * The full score breakdown — every component, its raw score, and the points it
 * contributed after weighting.
 *
 * This exists so the product principle holds literally: a user can always see
 * the arithmetic behind a recommendation, not just a claim about it.
 */
export function ScoreBreakdown({
  components,
  contributions,
  total,
}: {
  components: ScoreComponents;
  contributions: ScoreComponents;
  total: number;
}) {
  const keys = Object.keys(SCORE_WEIGHTS) as ScoreComponent[];

  return (
    <div className="space-y-3">
      {keys.map((key) => {
        const raw = components[key];
        return (
          <div key={key}>
            <div className="flex items-baseline justify-between gap-3 text-xs mb-1.5">
              <span className="font-medium">
                {COMPONENT_LABELS[key]}
                <span className="text-faint ml-1.5">× {Math.round(SCORE_WEIGHTS[key] * 100)}%</span>
              </span>
              <span className="tabular-nums text-muted">
                {Math.round(raw)}
                <span className="text-faint"> → {contributions[key].toFixed(1)} pts</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden">
              <div
                className={clsx('h-full rounded-full transition-[width] duration-700 ease-out')}
                style={{
                  width: `${raw}%`,
                  background: raw >= 70 ? 'var(--color-accent)' : 'var(--color-border-strong)',
                }}
              />
            </div>
          </div>
        );
      })}

      <div className="flex items-baseline justify-between border-t border-[var(--color-border)] pt-3 text-sm font-bold">
        <span>Compatibility score</span>
        <span className="tabular-nums">{total} / 100</span>
      </div>
    </div>
  );
}
