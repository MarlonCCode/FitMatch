import { Link } from 'react-router-dom';
import { useApp } from '../store/appContext';
import { useProgressSummary, useRecommendations } from '../hooks/useRecommendations';
import { getExercise } from '../data/exercises';
import { GOAL_RULES } from '../algorithm/config';
import { Button } from '../components/ui/Button';
import { ExerciseCard } from '../components/ExerciseCard';
import { EmptyState } from '../components/ui/States';
import { ExerciseMedia } from '../components/ExerciseMedia';
import { formatDelta, formatMinutes, formatVolume, greeting } from '../utils/format';
import type { WorkoutSession } from '../types/workout';

/**
 * The dashboard — the app's home screen.
 *
 * Answers, in order: who is training, what for, what's on today, how it's
 * going, and what to look at next.
 */
export default function Dashboard() {
  const { profile, plan, logs, regeneratePlan } = useApp();
  const summary = useProgressSummary();
  const recommendations = useRecommendations({ limit: 8 });

  if (!profile) return null;

  const { primary, secondary, primaryWeight } = profile.goals;

  // "Today's workout" is the next session in the plan that hasn't been logged
  // this week; falling back to the first session keeps the card always useful.
  const todaysSession = pickNextSession(plan?.sessions ?? [], logs.map((l) => l.sessionId));

  return (
    <div className="space-y-8 py-4">
      <header className="animate-[var(--animate-fade-up)]">
        <p className="text-sm text-muted">{greeting()},</p>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{profile.name}</h1>
      </header>

      {/* ── Goal ─────────────────────────────────────────────────── */}
      <section
        className="surface p-5 animate-[var(--animate-fade-up)]"
        style={{ animationDelay: '60ms' }}
        aria-labelledby="goal-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="goal-heading" className="text-[11px] font-bold uppercase tracking-wider text-faint">
            Your goal
          </h2>
          <Link to="/onboarding" className="text-xs font-semibold text-accent hover:underline">
            Edit
          </Link>
        </div>

        <div className="mt-3 space-y-3">
          <GoalRow goal={primary} weight={secondary ? primaryWeight : 100} primary />
          {secondary && <GoalRow goal={secondary} weight={100 - primaryWeight} />}
        </div>
      </section>

      {/* ── Today's workout ──────────────────────────────────────── */}
      <section aria-labelledby="today-heading">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="today-heading" className="text-lg font-black tracking-tight">
            Today's workout
          </h2>
          {plan && (
            <Link to="/plan" className="text-xs font-semibold text-accent hover:underline">
              Full week
            </Link>
          )}
        </div>

        {todaysSession ? (
          <TodayCard session={todaysSession} />
        ) : (
          <EmptyState
            icon="📋"
            title="No plan yet"
            description="Generate a weekly plan built around your goal, equipment and session length."
            action={{ label: 'Build my plan', onClick: () => regeneratePlan() }}
          />
        )}
      </section>

      {/* ── Progress ─────────────────────────────────────────────── */}
      <section aria-labelledby="progress-heading">
        <h2 id="progress-heading" className="mb-3 text-lg font-black tracking-tight">
          Progress
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Total workouts" value={String(summary.totalSessions)} />
          <Stat
            label="This week"
            value={`${summary.sessionsThisWeek} / ${profile.daysPerWeek}`}
            tone={summary.sessionsThisWeek >= profile.daysPerWeek ? 'good' : 'neutral'}
          />
          <Stat label="Total volume" value={formatVolume(summary.totalVolumeKg, profile.units)} />
          <Stat
            label="Volume trend"
            value={
              summary.volumeTrendPercent === null ? '—' : formatDelta(summary.volumeTrendPercent)
            }
            hint={summary.volumeTrendPercent === null ? 'Needs 2 months' : 'vs previous month'}
            tone={
              summary.volumeTrendPercent === null
                ? 'neutral'
                : summary.volumeTrendPercent >= 0
                  ? 'good'
                  : 'warn'
            }
          />
        </div>
      </section>

      {/* ── Recommendations ──────────────────────────────────────── */}
      <section aria-labelledby="recommended-heading">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="recommended-heading" className="text-lg font-black tracking-tight">
            Recommended for you
          </h2>
          <Link to="/discover" className="text-xs font-semibold text-accent hover:underline">
            See all
          </Link>
        </div>

        {recommendations.length === 0 ? (
          <EmptyState
            icon="🎛️"
            title="Nothing matches yet"
            description="Your current filters rule out every exercise in the catalogue. Widening your equipment selection is usually the quickest fix."
            action={{ label: 'Adjust my profile', to: '/onboarding' }}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map((rec, i) => (
              <ExerciseCard key={rec.exercise.id} item={rec} index={i} />
            ))}
          </div>
        )}
      </section>

      {/* ── Upcoming ─────────────────────────────────────────────── */}
      {plan && plan.sessions.length > 1 && (
        <section aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading" className="mb-3 text-lg font-black tracking-tight">
            Upcoming
          </h2>
          <div className="surface divide-y divide-[var(--color-border)]">
            {plan.sessions
              .filter((s) => s.id !== todaysSession?.id)
              .slice(0, 3)
              .map((session) => (
                <Link
                  key={session.id}
                  to="/plan"
                  className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[var(--color-surface-sunken)]"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {session.dayLabel} — {session.title}
                    </p>
                    <p className="text-xs text-muted">
                      {session.exercises.length} exercises ·{' '}
                      {formatMinutes(session.estimatedMinutes)}
                    </p>
                  </div>
                  <span aria-hidden className="text-faint">
                    ›
                  </span>
                </Link>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}

function GoalRow({
  goal,
  weight,
  primary,
}: {
  goal: keyof typeof GOAL_RULES;
  weight: number;
  primary?: boolean;
}) {
  const rule = GOAL_RULES[goal];
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className={primary ? 'text-base font-bold' : 'text-sm font-semibold text-muted'}>
          <span aria-hidden className="mr-1.5">
            {rule.icon}
          </span>
          {rule.label}
        </span>
        <span className="text-sm font-bold tabular-nums">{weight}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--color-surface-sunken)]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${weight}%`,
            background: primary ? 'var(--color-accent)' : 'var(--color-border-strong)',
          }}
        />
      </div>
    </div>
  );
}

function TodayCard({ session }: { session: WorkoutSession }) {
  const preview = session.exercises.slice(0, 4).map((e) => getExercise(e.exerciseId)).filter(Boolean);

  return (
    <div className="surface overflow-hidden animate-[var(--animate-fade-up)]">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="flex -space-x-3">
          {preview.map((ex, i) => (
            <ExerciseMedia
              key={ex!.id}
              exercise={ex!}
              still
              className="h-14 w-14 ring-2 ring-[var(--color-surface)]"
              // Layer the thumbnails so the session reads visually at a glance.
              priority={i === 0}
            />
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
            {session.dayLabel}
          </p>
          <h3 className="text-xl font-black tracking-tight">{session.title}</h3>
          <p className="mt-0.5 text-sm text-muted">
            {session.exercises.length} exercises · estimated{' '}
            {formatMinutes(session.estimatedMinutes)}
            {session.includesWarmup && ' incl. warm-up'}
          </p>
        </div>

        <Button to={`/workout/${session.id}`} size="lg" className="sm:shrink-0">
          Start workout
        </Button>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'neutral' | 'good' | 'warn';
}) {
  return (
    <div className="surface p-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-faint">{label}</p>
      <p
        className="mt-1.5 text-2xl font-black tabular-nums tracking-tight"
        style={{
          color:
            tone === 'good'
              ? 'var(--color-score-excellent)'
              : tone === 'warn'
                ? 'var(--color-score-fair)'
                : undefined,
        }}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-faint">{hint}</p>}
    </div>
  );
}

/**
 * Picks the session to surface as "today". Prefers the first session not yet
 * logged; falls back to the first session so the card is never empty.
 */
function pickNextSession(
  sessions: WorkoutSession[],
  loggedSessionIds: Array<string | undefined>
): WorkoutSession | undefined {
  if (sessions.length === 0) return undefined;
  const logged = new Set(loggedSessionIds.filter(Boolean));
  return sessions.find((s) => !logged.has(s.id)) ?? sessions[0];
}
