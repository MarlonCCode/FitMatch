import { useMemo, useState } from 'react';
import { useApp } from '../store/appContext';
import { getExercise } from '../data/exercises';
import {
  computeExerciseStats,
  personalRecords,
  summarizeProgress,
  suggestProgression,
} from '../algorithm/progression';
import { PRESCRIPTION } from '../algorithm/config';
import { EmptyState } from '../components/ui/States';
import { ExerciseMedia } from '../components/ExerciseMedia';
import { displayName, formatDelta, formatVolume, formatWeight } from '../utils/format';
import type { ExerciseStats } from '../types/workout';

/**
 * Progress tracking — logged volume, personal records, per-exercise history and
 * the deterministic progression suggestion for each movement.
 */
export default function Progress() {
  const { profile, logs } = useApp();
  const [selected, setSelected] = useState<string | null>(null);

  const summary = useMemo(() => summarizeProgress(logs), [logs]);
  const records = useMemo(() => personalRecords(logs), [logs]);

  /** Every exercise with at least one logged set, most-trained first. */
  const trained = useMemo(() => {
    const ids = new Set(
      logs.flatMap((l) => l.exercises.filter((e) => !e.skipped && e.sets.length > 0).map((e) => e.exerciseId))
    );
    return [...ids]
      .map((id) => computeExerciseStats(logs, id))
      .sort((a, b) => b.sessions - a.sessions || b.totalVolumeKg - a.totalVolumeKg);
  }, [logs]);

  if (!profile) return null;

  if (summary.totalSessions === 0) {
    return (
      <div className="py-12">
        <EmptyState
          icon="📈"
          title="No sessions logged yet"
          description="Complete a workout and FitMatch will start tracking your volume, repetitions, personal records and progression from your own logged sets."
          action={{ label: 'Start a workout', to: '/plan' }}
        />
      </div>
    );
  }

  const active = selected ? trained.find((t) => t.exerciseId === selected) : null;

  return (
    <div className="space-y-8 py-4">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Progress</h1>
        <p className="mt-1 text-sm text-muted">
          Everything below is computed from sets you logged, on this device.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Workouts" value={String(summary.totalSessions)} />
        <Stat label="This week" value={`${summary.sessionsThisWeek} / ${profile.daysPerWeek}`} />
        <Stat label="Week streak" value={String(summary.streakWeeks)} />
        <Stat label="Volume" value={formatVolume(summary.totalVolumeKg, profile.units)} />
        <Stat
          label="Trend"
          value={summary.volumeTrendPercent === null ? '—' : formatDelta(summary.volumeTrendPercent)}
          hint="vs previous month"
        />
      </div>

      {/* ── Personal records ─────────────────────────────────────── */}
      {records.length > 0 && (
        <section aria-labelledby="pr-heading">
          <h2 id="pr-heading" className="mb-3 text-lg font-black tracking-tight">
            Personal records
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {records.slice(0, 6).map((pr) => {
              const ex = getExercise(pr.exerciseId);
              if (!ex) return null;
              return (
                <div key={pr.exerciseId} className="surface flex items-center gap-3 p-3">
                  <ExerciseMedia exercise={ex} className="h-12 w-12 shrink-0" still />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{displayName(ex.name)}</p>
                    <p className="text-xs text-muted tabular-nums">
                      {pr.weightKg > 0 ? `${formatWeight(pr.weightKg, profile.units)} × ` : ''}
                      {pr.reps} reps
                    </p>
                  </div>
                  <span aria-hidden className="text-lg">
                    🏆
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Per-exercise ─────────────────────────────────────────── */}
      <section aria-labelledby="exercises-heading">
        <h2 id="exercises-heading" className="mb-3 text-lg font-black tracking-tight">
          Exercise history
        </h2>
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <ul className="space-y-2">
            {trained.map((stats) => {
              const ex = getExercise(stats.exerciseId);
              if (!ex) return null;
              const isActive = selected === stats.exerciseId;
              return (
                <li key={stats.exerciseId}>
                  <button
                    type="button"
                    onClick={() => setSelected(isActive ? null : stats.exerciseId)}
                    aria-pressed={isActive}
                    className={
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ' +
                      (isActive
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]')
                    }
                  >
                    <ExerciseMedia exercise={ex} className="h-12 w-12 shrink-0" still />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {displayName(ex.name)}
                      </span>
                      <span className="block text-xs text-muted tabular-nums">
                        {stats.sessions} session{stats.sessions > 1 ? 's' : ''} ·{' '}
                        {formatVolume(stats.totalVolumeKg, profile.units)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {active ? (
            <ExerciseProgress stats={active} />
          ) : (
            <div className="surface grid place-items-center p-10 text-center">
              <p className="text-sm text-muted">
                Select an exercise to see its volume history and progression suggestion.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ExerciseProgress({ stats }: { stats: ExerciseStats }) {
  const { logs, profile } = useApp();
  const exercise = getExercise(stats.exerciseId);

  const suggestion = useMemo(() => {
    if (!exercise || !profile) return null;
    const range = PRESCRIPTION[profile.goals.primary];
    return suggestProgression(exercise, logs, { repMin: range.repMin, repMax: range.repMax });
  }, [exercise, logs, profile]);

  if (!exercise || !profile) return null;

  const max = Math.max(...stats.volumeSeries.map((p) => p.volumeKg), 1);

  return (
    <div className="surface space-y-5 p-5 animate-[var(--animate-fade-in)]">
      <div>
        <h3 className="text-lg font-black tracking-tight">{displayName(exercise.name)}</h3>
        <p className="text-xs text-muted">
          {stats.sessions} sessions · {stats.totalSets} sets · {stats.totalReps} reps
        </p>
      </div>

      {/* Volume-per-session bar chart. Rendered as bars rather than a line so a
          two-point history still reads correctly. */}
      <div>
        <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-faint">
          Volume per session
        </p>
        {/* `max-w` keeps a one- or two-session history from rendering as a
            full-width slab; bars stay bar-shaped until there are enough to fill
            the row. */}
        <div className="flex h-32 items-end gap-1.5" role="img" aria-label="Volume per session">
          {stats.volumeSeries.map((point, i) => (
            <div key={i} className="group relative max-w-14 flex-1">
              <div
                className="w-full rounded-t bg-[var(--color-accent)] transition-all duration-500 hover:brightness-110"
                style={{ height: `${Math.max(4, (point.volumeKg / max) * 128)}px` }}
                title={`${new Date(point.date).toLocaleDateString()} — ${formatVolume(point.volumeKg, profile.units)}`}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-faint">
          <span>{new Date(stats.volumeSeries[0].date).toLocaleDateString()}</span>
          <span>
            {new Date(stats.volumeSeries[stats.volumeSeries.length - 1].date).toLocaleDateString()}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 border-y border-[var(--color-border)] py-4">
        <MiniStat label="Best weight" value={formatWeight(stats.bestWeightKg, profile.units)} />
        <MiniStat label="Best reps" value={String(stats.bestReps)} />
        <MiniStat label="Best set" value={formatVolume(stats.bestSetVolumeKg, profile.units)} />
      </div>

      {suggestion && (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-faint">
            Next session
          </p>
          <div className="rounded-xl bg-[var(--color-accent)]/10 p-4">
            <p className="text-sm leading-relaxed text-accent">{suggestion.rationale}</p>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-faint">
            A simple double-progression rule applied to your logged sets. It is not a claim about
            what is optimal for you.
          </p>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="surface p-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-faint">{label}</p>
      <p className="mt-1.5 text-2xl font-black tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-faint">{hint}</p>}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-faint">{label}</p>
      <p className="mt-0.5 text-base font-black tabular-nums">{value}</p>
    </div>
  );
}
