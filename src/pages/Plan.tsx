import { useState } from 'react';
import { useApp } from '../store/appContext';
import { getExercise } from '../data/exercises';
import { SPLITS } from '../algorithm/config';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/States';
import { ExerciseMedia } from '../components/ExerciseMedia';
import { ReasonList } from '../components/ReasonList';
import { ScorePill } from '../components/ScoreBadge';
import { displayName, formatMinutes, titleize } from '../utils/format';
import { equipmentLabel } from '../algorithm/taxonomy';
import type { SessionDuration } from '../types/profile';
import type { WorkoutSession } from '../types/workout';

/**
 * The workout generator and weekly plan.
 *
 * Every session shown here was built by `algorithm/workoutGenerator.ts` under
 * the documented balance rules, and every exercise carries the reasons the
 * engine selected it.
 */
export default function Plan() {
  const { profile, plan, regeneratePlan, updateProfile } = useApp();
  const [activeDay, setActiveDay] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);

  if (!profile) return null;

  if (!plan || plan.sessions.length === 0) {
    return (
      <div className="py-12">
        <EmptyState
          icon="📋"
          title="Build your workout"
          description="FitMatch will assemble a balanced week from your goal, equipment, experience and session length — respecting every constraint you set."
          action={{ label: 'Build my workout', onClick: () => regeneratePlan() }}
        />
      </div>
    );
  }

  const session = plan.sessions[Math.min(activeDay, plan.sessions.length - 1)];

  return (
    <div className="space-y-6 py-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Your plan</h1>
          <p className="mt-1 text-sm text-muted">
            {plan.splitName} · {plan.daysPerWeek} session{plan.daysPerWeek > 1 ? 's' : ''} per week
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => regeneratePlan()}>
          ↻ Regenerate
        </Button>
      </header>

      {/* ── Quick controls that re-drive generation ──────────────── */}
      <div className="surface space-y-4 p-5">
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-faint">
            Session length
          </p>
          <div className="flex flex-wrap gap-2">
            {([15, 20, 30, 45, 60] as SessionDuration[]).map((minutes) => (
              <Chip
                key={minutes}
                size="sm"
                selected={profile.sessionMinutes === minutes}
                onClick={() => {
                  const next = { ...profile, sessionMinutes: minutes };
                  updateProfile({ sessionMinutes: minutes });
                  regeneratePlan(next);
                }}
              >
                {minutes} min
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-faint">
            Days per week
          </p>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 7].map((days) => (
              <Chip
                key={days}
                size="sm"
                selected={profile.daysPerWeek === days}
                onClick={() => {
                  const next = { ...profile, daysPerWeek: days };
                  updateProfile({ daysPerWeek: days });
                  regeneratePlan(next);
                  setActiveDay(0);
                }}
                title={SPLITS[days]?.name}
              >
                {days}
              </Chip>
            ))}
          </div>
        </div>
      </div>

      {/* ── Day tabs ─────────────────────────────────────────────── */}
      <div
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        role="tablist"
        aria-label="Training days"
      >
        {plan.sessions.map((s, i) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={i === activeDay}
            onClick={() => setActiveDay(i)}
            className={
              'shrink-0 rounded-xl border px-4 py-3 text-left transition-all ' +
              (i === activeDay
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]')
            }
          >
            <span className="block text-[11px] font-bold uppercase tracking-wider text-faint">
              {s.dayLabel.slice(0, 3)}
            </span>
            <span
              className={'block text-sm font-bold ' + (i === activeDay ? 'text-accent' : '')}
            >
              {s.title}
            </span>
          </button>
        ))}
      </div>

      <SessionDetail
        session={session}
        expanded={expanded}
        onToggleExpanded={(id) => setExpanded((cur) => (cur === id ? null : id))}
      />
    </div>
  );
}

function SessionDetail({
  session,
  expanded,
  onToggleExpanded,
}: {
  session: WorkoutSession;
  expanded: string | null;
  onToggleExpanded: (id: string) => void;
}) {
  return (
    <div className="space-y-4 animate-[var(--animate-fade-up)]">
      <div className="surface flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-xl font-black tracking-tight">
            {session.dayLabel} — {session.title}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {session.exercises.length} exercises · estimated{' '}
            {formatMinutes(session.estimatedMinutes)}
            {session.includesWarmup && ` (incl. ${'8'} min warm-up)`}
          </p>
        </div>
        <Button to={`/workout/${session.id}`}>Start workout</Button>
      </div>

      {session.balanceNotes.length > 0 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-sunken)] p-4">
          {session.balanceNotes.map((note, i) => (
            <p key={i} className="text-xs leading-relaxed text-muted">
              {note}
            </p>
          ))}
        </div>
      )}

      <ol className="space-y-2">
        {session.exercises.map((planned, index) => {
          const exercise = getExercise(planned.exerciseId);
          if (!exercise) return null;
          const isOpen = expanded === planned.exerciseId;

          return (
            <li key={planned.exerciseId} className="surface overflow-hidden">
              <div className="flex items-center gap-3 p-3">
                <span
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--color-surface-sunken)] text-xs font-bold tabular-nums"
                  aria-hidden
                >
                  {index + 1}
                </span>

                <ExerciseMedia exercise={exercise} className="h-16 w-16 shrink-0" still />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-sm">{displayName(exercise.name)}</p>
                  <p className="text-xs text-muted">
                    {planned.durationSeconds
                      ? `${Math.round(planned.durationSeconds / 60)} min continuous`
                      : `${planned.sets} × ${planned.repMin}–${planned.repMax}`}
                    <span className="text-faint">
                      {' '}
                      · {titleize(exercise.target)} · {equipmentLabel(exercise.equipmentId)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleExpanded(planned.exerciseId)}
                  aria-expanded={isOpen}
                  className="shrink-0 rounded-full p-2 text-xs text-faint transition-colors hover:text-[var(--color-text)]"
                >
                  {isOpen ? '▲' : '▼'}
                  <span className="sr-only">Why this exercise</span>
                </button>
              </div>

              {isOpen && (
                <div className="space-y-3 border-t border-[var(--color-border)] bg-[var(--color-surface-sunken)] p-4 animate-[var(--animate-fade-in)]">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-faint">
                      Why this exercise
                    </p>
                    <ScorePill
                      score={planned.score}
                      tone={planned.score >= 70 ? 'strong' : 'good'}
                      label="Compatibility"
                    />
                  </div>
                  <ReasonList reasons={planned.reasons} dense />
                  <p className="text-[11px] text-faint">
                    Estimated {formatMinutes(planned.estimatedSeconds / 60)} including{' '}
                    {planned.restSeconds}s rest between sets.
                  </p>
                  <Button to={`/exercise/${exercise.id}`} variant="secondary" size="sm">
                    View exercise
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
