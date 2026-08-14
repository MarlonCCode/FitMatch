import clsx from 'clsx';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../store/appContext';
import { EXERCISES, getExercise } from '../data/exercises';
import { findAlternatives } from '../algorithm/similarity';
import { prescribe, estimateExerciseSeconds } from '../algorithm/duration';
import { computeExerciseStats, suggestProgression } from '../algorithm/progression';
import { playRestComplete, useRestTimer } from '../hooks/useRestTimer';
import { ExerciseMedia } from '../components/ExerciseMedia';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/States';
import { displayName, formatClock, formatWeight, titleize } from '../utils/format';
import { equipmentLabel } from '../algorithm/taxonomy';
import type { ExerciseLog, PlannedExercise, SessionLog, SetLog } from '../types/workout';

/**
 * Workout mode — a distraction-free, full-screen training surface.
 *
 * The app shell is hidden here. One exercise, one set, one decision at a time:
 * log the set, skip it, or swap the exercise for another the engine picks with
 * exactly the same scoring logic.
 */
export default function WorkoutMode() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { profile, plan, logs, addLog, settings } = useApp();

  const session = plan?.sessions.find((s) => s.id === sessionId);

  // Live, mutable copy of the plan — replacing an exercise edits this, not the
  // stored plan, so the week's programme survives an in-session swap.
  const [queue, setQueue] = useState<PlannedExercise[]>(() => session?.exercises ?? []);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState<ExerciseLog[]>([]);
  const [currentSets, setCurrentSets] = useState<SetLog[]>([]);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [startedAt] = useState(() => new Date().toISOString());
  const [finished, setFinished] = useState(false);

  const timer = useRestTimer(
    useCallback(() => {
      if (settings.restTimerSound) playRestComplete();
    }, [settings.restTimerSound])
  );

  const planned = queue[index];
  const exercise = planned ? getExercise(planned.exerciseId) : undefined;

  // Last session's numbers, so the user isn't retyping what they already lifted.
  const suggestion = useMemo(() => {
    if (!exercise) return null;
    const stats = computeExerciseStats(logs, exercise.id);
    if (stats.sessions === 0) return null;
    return suggestProgression(exercise, logs, {
      repMin: planned.repMin,
      repMax: planned.repMax,
    });
  }, [exercise, logs, planned]);

  const alternatives = useMemo(() => {
    if (!exercise || !profile) return [];
    return findAlternatives(exercise, profile, EXERCISES, {
      limit: 6,
      exclude: queue.map((q) => q.exerciseId),
    });
  }, [exercise, profile, queue]);

  if (!profile) return null;

  if (!session || !plan) {
    return (
      <div className="min-h-dvh grid place-items-center bg-canvas p-6">
        <EmptyState
          icon="🏋️"
          title="Session not found"
          description="This workout isn't in your current plan. It may have been regenerated since you opened this link."
          action={{ label: 'Back to plan', to: '/plan' }}
        />
      </div>
    );
  }

  const totalSets = planned?.durationSeconds ? 1 : (planned?.sets ?? 0);
  const setNumber = currentSets.length + 1;
  const isLastExercise = index >= queue.length - 1;

  /** Records the current set and starts the rest timer. */
  const completeSet = () => {
    if (!planned) return;

    const entry: SetLog = {
      weightKg: Number(weight) || 0,
      reps: Number(reps) || planned.repMin,
      seconds: planned.durationSeconds,
      completedAt: new Date().toISOString(),
    };
    const nextSets = [...currentSets, entry];
    setCurrentSets(nextSets);

    if (nextSets.length >= totalSets) {
      advance(nextSets);
    } else {
      timer.start(planned.restSeconds);
    }
  };

  /** Moves to the next exercise, banking whatever sets were logged. */
  const advance = (sets: SetLog[], skipped = false) => {
    if (!planned) return;
    timer.stop();

    setCompleted((prev) => [
      ...prev,
      {
        exerciseId: planned.exerciseId,
        sets,
        skipped: skipped || sets.length === 0,
        replacedFrom: planned.replacedExerciseId,
      },
    ]);
    setCurrentSets([]);
    setWeight('');
    setReps('');

    if (isLastExercise) finishSession([...completed, { exerciseId: planned.exerciseId, sets, skipped }]);
    else setIndex((i) => i + 1);
  };

  const finishSession = (entries: ExerciseLog[]) => {
    const log: SessionLog = {
      id: `log-${startedAt}`,
      profileId: profile.id,
      planId: plan.id,
      sessionId: session.id,
      title: session.title,
      startedAt,
      completedAt: new Date().toISOString(),
      exercises: entries,
      durationMinutes: Math.max(
        1,
        Math.round((Date.now() - new Date(startedAt).getTime()) / 60000)
      ),
    };
    addLog(log);
    setFinished(true);
  };

  /** Swaps the current exercise, re-prescribing sets and time for the new one. */
  const replaceWith = (replacementId: string) => {
    const replacement = getExercise(replacementId);
    if (!replacement || !planned) return;

    const p = prescribe(replacement, profile.goals.primary);
    const next: PlannedExercise = {
      exerciseId: replacement.id,
      sets: p.sets,
      repMin: p.repMin,
      repMax: p.repMax,
      restSeconds: p.restSeconds,
      durationSeconds: p.durationSeconds,
      estimatedSeconds: estimateExerciseSeconds(replacement, p),
      score: planned.score,
      reasons: planned.reasons,
      replacedExerciseId: planned.exerciseId,
    };

    setQueue((q) => q.map((item, i) => (i === index ? next : item)));
    setCurrentSets([]);
    setShowReplace(false);
    timer.stop();
  };

  if (finished) {
    return <SessionComplete session={session.title} onDone={() => navigate('/progress')} />;
  }

  if (!planned || !exercise) {
    return (
      <div className="min-h-dvh grid place-items-center bg-canvas p-6">
        <EmptyState
          icon="✅"
          title="Nothing left to do"
          description="This session has no exercises remaining."
          action={{ label: 'Back to plan', to: '/plan' }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      {/* ── Header ───────────────────────────────────────────────── */}
      <header className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3">
        <button
          type="button"
          onClick={() => navigate('/plan')}
          className="text-sm font-semibold text-muted transition-colors hover:text-[var(--color-text)]"
        >
          ✕ End
        </button>
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-faint">
            {session.title}
          </p>
          <p className="text-xs font-semibold tabular-nums">
            Exercise {index + 1} of {queue.length}
          </p>
        </div>
        <span className="w-12" aria-hidden />
      </header>

      <div
        className="h-1 bg-[var(--color-border)]"
        role="progressbar"
        aria-valuenow={index + 1}
        aria-valuemin={1}
        aria-valuemax={queue.length}
        aria-label="Session progress"
      >
        <div
          className="h-full bg-[var(--color-accent)] transition-[width] duration-500"
          style={{ width: `${((index + (currentSets.length / totalSets)) / queue.length) * 100}%` }}
        />
      </div>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-6">
        {/* ── Exercise ───────────────────────────────────────────── */}
        <div className="text-center">
          <ExerciseMedia
            exercise={exercise}
            className="mx-auto aspect-square w-full max-w-xs"
            priority
          />
          <h1 className="mt-4 text-2xl font-black leading-tight tracking-tight">
            {displayName(exercise.name)}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {titleize(exercise.target)} · {equipmentLabel(exercise.equipmentId)}
          </p>
          {planned.replacedExerciseId && (
            <p className="mt-1 text-xs text-accent">
              Swapped in for {displayName(getExercise(planned.replacedExerciseId)?.name ?? '')}
            </p>
          )}
        </div>

        {/* ── Rest timer, or the set logger ──────────────────────── */}
        {timer.running ? (
          <RestPanel timer={timer} nextSet={setNumber} totalSets={totalSets} />
        ) : (
          <>
            <div className="surface p-5">
              <div className="mb-4 flex items-baseline justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-faint">
                  Set {setNumber} of {totalSets}
                </span>
                <span className="text-sm font-bold">
                  {planned.durationSeconds
                    ? `${Math.round(planned.durationSeconds / 60)} min continuous`
                    : `Target ${planned.repMin}–${planned.repMax} reps`}
                </span>
              </div>

              {suggestion && suggestion.action !== 'insufficient-data' && (
                <div className="mb-4 rounded-lg bg-[var(--color-accent)]/10 p-3 text-xs leading-relaxed text-accent">
                  <strong>Suggestion:</strong> {suggestion.rationale}
                </div>
              )}

              {!planned.durationSeconds && (
                <div className="grid grid-cols-2 gap-3">
                  <LogInput
                    label={`Weight (${profile.units === 'metric' ? 'kg' : 'lb'})`}
                    value={weight}
                    onChange={setWeight}
                    placeholder="0"
                  />
                  <LogInput
                    label="Reps completed"
                    value={reps}
                    onChange={setReps}
                    placeholder={String(planned.repMax)}
                  />
                </div>
              )}

              {currentSets.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {currentSets.map((s, i) => (
                    <span
                      key={i}
                      className="rounded-md bg-[var(--color-surface-sunken)] px-2 py-1 text-[11px] font-medium tabular-nums text-muted"
                    >
                      {s.weightKg > 0 ? `${formatWeight(s.weightKg, profile.units)} × ` : ''}
                      {s.reps}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <Button size="lg" full onClick={completeSet}>
              Complete set
            </Button>
          </>
        )}

        {/* ── Secondary actions ──────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => advance(currentSets, true)}>
            Skip exercise
          </Button>
          <Button variant="secondary" onClick={() => setShowReplace(true)}>
            Replace exercise
          </Button>
        </div>

        {index === queue.length - 1 && currentSets.length === 0 && (
          <button
            type="button"
            onClick={() => finishSession(completed)}
            className="text-center text-xs font-semibold text-faint transition-colors hover:text-[var(--color-text-muted)]"
          >
            Finish session now
          </button>
        )}
      </main>

      {showReplace && (
        <ReplaceSheet
          alternatives={alternatives}
          onSelect={replaceWith}
          onClose={() => setShowReplace(false)}
        />
      )}
    </div>
  );
}

function LogInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-faint">
        {label}
      </span>
      <input
        type="number"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-14 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-sunken)] px-4 text-center text-2xl font-black tabular-nums transition-colors focus:border-[var(--color-accent)] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </label>
  );
}

function RestPanel({
  timer,
  nextSet,
  totalSets,
}: {
  timer: ReturnType<typeof useRestTimer>;
  nextSet: number;
  totalSets: number;
}) {
  const progress = timer.target > 0 ? 1 - timer.remaining / timer.target : 0;

  return (
    <div className="surface p-8 text-center animate-[var(--animate-scale-in)]">
      <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Rest</p>

      <div className="relative mx-auto mt-4 h-40 w-40">
        <svg viewBox="0 0 100 100" className="-rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="45" fill="none" stroke="var(--color-border)" strokeWidth="6" />
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${progress * 283} 283`}
            className="transition-[stroke-dasharray] duration-300 ease-linear"
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="text-4xl font-black tabular-nums" aria-live="polite">
            {formatClock(timer.remaining)}
          </span>
        </div>
      </div>

      <p className="mt-4 text-sm text-muted">
        Next: set {nextSet} of {totalSets}
      </p>

      <div className="mt-5 flex justify-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => timer.adjust(-15)}>
          −15s
        </Button>
        <Button variant="secondary" size="sm" onClick={timer.stop}>
          Skip rest
        </Button>
        <Button variant="ghost" size="sm" onClick={() => timer.adjust(15)}>
          +15s
        </Button>
      </div>
    </div>
  );
}

function ReplaceSheet({
  alternatives,
  onSelect,
  onClose,
}: {
  alternatives: Array<{ exercise: { id: string; name: string; target: string; equipmentId: string }; score: number }>;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Replace exercise"
        className="relative w-full max-w-lg rounded-t-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lifted sm:rounded-3xl animate-[var(--animate-fade-up)]"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-black tracking-tight">Replace exercise</h2>
            <p className="mt-0.5 text-xs text-muted">
              Ranked by the same algorithm — similar movement, equipment you have.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-sm text-faint hover:text-[var(--color-text)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {alternatives.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            No alternatives available with your current equipment and preferences.
          </p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {alternatives.map((alt) => (
              <li key={alt.exercise.id}>
                <button
                  type="button"
                  onClick={() => onSelect(alt.exercise.id)}
                  className={clsx(
                    'flex w-full items-center gap-3 rounded-xl border border-[var(--color-border)] p-3 text-left',
                    'transition-colors hover:border-[var(--color-accent)]'
                  )}
                >
                  <ExerciseMedia
                    exercise={getExercise(alt.exercise.id)!}
                    className="h-12 w-12 shrink-0"
                    still
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {displayName(alt.exercise.name)}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {titleize(alt.exercise.target)} · {equipmentLabel(alt.exercise.equipmentId)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-accent">
                    {alt.score}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function SessionComplete({ session, onDone }: { session: string; onDone: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas p-6">
      <div className="max-w-sm text-center animate-[var(--animate-scale-in)]">
        <div className="text-6xl" aria-hidden>
          ✅
        </div>
        <h1 className="mt-5 text-3xl font-black tracking-tight">Session logged</h1>
        <p className="mt-2 text-sm text-muted">
          {session} is recorded. Your volume, records and progression suggestions are updated.
        </p>
        <div className="mt-7 flex flex-col gap-2">
          <Button onClick={onDone} size="lg" full>
            See my progress
          </Button>
          <Button to="/" variant="ghost" full>
            Back to home
          </Button>
        </div>
      </div>
    </div>
  );
}
