import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../store/appContext';
import { getExercise } from '../data/exercises';
import { useAlternatives, useScore, useSimilar } from '../hooks/useRecommendations';
import { computeExerciseStats } from '../algorithm/progression';
import { DIFFICULTY_LABELS } from '../algorithm/exerciseDifficulty';
import { equipmentLabel, MUSCLE_GROUP_LABELS, PATTERN_LABELS } from '../algorithm/taxonomy';
import { ExerciseMedia, MediaAttribution } from '../components/ExerciseMedia';
import { ScoreBandLabel, ScoreBreakdown, ScoreRing } from '../components/ScoreBadge';
import { ReasonList } from '../components/ReasonList';
import { ExerciseRow } from '../components/ExerciseCard';
import { Button } from '../components/ui/Button';
import { Tag } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/States';
import { displayName, formatVolume, titleize } from '../utils/format';
import { useMemo } from 'react';
import { scoreExercise } from '../algorithm/scoring';

/**
 * Exercise detail — the full record plus everything FitMatch derived from it,
 * and the complete arithmetic behind the compatibility score.
 */
export default function ExerciseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, logs, isFavorite, toggleFavorite, isDisliked, toggleDislike } = useApp();

  const exercise = id ? getExercise(id) : undefined;
  const scored = useScore(exercise);
  const similar = useSimilar(exercise);
  const alternatives = useAlternatives(exercise);

  const stats = useMemo(
    () => (exercise ? computeExerciseStats(logs, exercise.id) : null),
    [logs, exercise]
  );

  const similarScored = useMemo(
    () => (profile ? similar.map((ex) => scoreExercise(ex, profile)) : []),
    [similar, profile]
  );

  if (!exercise) {
    return (
      <div className="py-12">
        <EmptyState
          icon="🤷"
          title="Exercise not found"
          description="That exercise isn't in the catalogue. It may have been removed from the dataset."
          action={{ label: 'Back to Discover', to: '/discover' }}
        />
      </div>
    );
  }

  if (!profile || !scored) return null;

  const hasEquipment = profile.equipment.includes(exercise.equipmentId);
  const favorite = isFavorite(exercise.id);
  const disliked = isDisliked(exercise.id);

  return (
    <div className="space-y-8 py-4">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="text-sm font-semibold text-muted transition-colors hover:text-[var(--color-text)]"
      >
        ← Back
      </button>

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="animate-[var(--animate-scale-in)]">
          <ExerciseMedia exercise={exercise} className="aspect-square w-full" priority />
          <MediaAttribution className="mt-2 text-center" />
        </div>

        <div className="space-y-5 animate-[var(--animate-fade-up)]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
              {PATTERN_LABELS[exercise.pattern]}
            </p>
            <h1 className="mt-1 text-3xl font-black leading-tight tracking-tight sm:text-4xl">
              {displayName(exercise.name)}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <ScoreRing score={scored.score} tone={scored.band.tone} label={scored.band.label} size={72} />
            <div>
              <ScoreBandLabel tone={scored.band.tone} label={scored.band.label} />
              <p className="mt-1 text-xs text-muted">
                Compatibility with {profile.name}'s profile
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-4 border-y border-[var(--color-border)] py-4 text-sm">
            <Detail label="Target" value={titleize(exercise.target)} />
            <Detail
              label="Secondary"
              value={
                exercise.secondaryMuscles.length > 0
                  ? exercise.secondaryMuscles.map(titleize).join(', ')
                  : 'None listed'
              }
            />
            <Detail label="Equipment" value={equipmentLabel(exercise.equipmentId)} />
            <Detail
              label="Difficulty"
              value={`${DIFFICULTY_LABELS[exercise.difficulty]} (${exercise.difficultyScore}/10)`}
            />
            <Detail label="Body part" value={titleize(exercise.bodyPart)} />
            <Detail
              label="Muscle groups"
              value={exercise.groups.map((g) => MUSCLE_GROUP_LABELS[g]).join(', ')}
            />
          </dl>

          {!hasEquipment && (
            <div
              className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4 text-xs leading-relaxed text-amber-700 dark:text-amber-300"
              role="note"
            >
              <strong>You haven't selected this equipment.</strong> This exercise won't appear in
              your recommendations or generated workouts. Alternatives you can perform are listed
              below.
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              variant={favorite ? 'primary' : 'secondary'}
              onClick={() => toggleFavorite(exercise.id)}
            >
              {favorite ? '★ Saved' : '☆ Save'}
            </Button>
            <Button
              variant={disliked ? 'danger' : 'secondary'}
              onClick={() => toggleDislike(exercise.id)}
            >
              {disliked ? 'Excluded — undo' : 'Not for me'}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Why recommended ──────────────────────────────────────── */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface p-5" aria-labelledby="why-heading">
          <h2 id="why-heading" className="text-lg font-black tracking-tight">
            Why this exercise?
          </h2>
          <p className="mt-1 mb-4 text-xs text-muted">
            Every recommendation is explained. Nothing here is a black box.
          </p>
          <ReasonList reasons={scored.reasons} />
        </section>

        <section className="surface p-5" aria-labelledby="score-heading">
          <h2 id="score-heading" className="text-lg font-black tracking-tight">
            Score breakdown
          </h2>
          <p className="mt-1 mb-4 text-xs text-muted">
            Each factor is scored 0–100, then weighted and summed.
          </p>
          <ScoreBreakdown
            components={scored.components}
            contributions={scored.contributions}
            total={scored.score}
          />
        </section>
      </div>

      {/* ── Difficulty rationale ─────────────────────────────────── */}
      <section className="surface p-5" aria-labelledby="difficulty-heading">
        <h2 id="difficulty-heading" className="text-lg font-black tracking-tight">
          Why it's rated {DIFFICULTY_LABELS[exercise.difficulty].toLowerCase()}
        </h2>
        <p className="mt-1 mb-4 text-xs text-muted">
          The dataset has no difficulty field, so FitMatch derives one from equipment, movement
          characteristics and instruction complexity. These are the rules that applied.
        </p>
        <ul className="space-y-1.5">
          {exercise.difficultyReasons.map((reason, i) => (
            <li key={i} className="flex gap-2 text-xs leading-snug text-muted">
              <span aria-hidden className="text-faint">
                ·
              </span>
              {reason}
            </li>
          ))}
        </ul>
      </section>

      {/* ── Instructions ─────────────────────────────────────────── */}
      <section className="surface p-5" aria-labelledby="instructions-heading">
        <h2 id="instructions-heading" className="mb-4 text-lg font-black tracking-tight">
          Instructions
        </h2>
        {exercise.instructions.length > 0 ? (
          <ol className="space-y-3">
            {exercise.instructions.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed">
                <span
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-accent)]/12 text-xs font-bold text-accent"
                  aria-hidden
                >
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        ) : (
          // The dataset carries instructions for every current record, but we
          // never fabricate them if a future update drops some.
          <p className="text-sm text-muted">
            The dataset doesn't include instructions for this exercise.
          </p>
        )}
      </section>

      {/* ── Your history ─────────────────────────────────────────── */}
      {stats && stats.sessions > 0 && (
        <section className="surface p-5" aria-labelledby="history-heading">
          <h2 id="history-heading" className="mb-4 text-lg font-black tracking-tight">
            Your history
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <MiniStat label="Sessions" value={String(stats.sessions)} />
            <MiniStat label="Total sets" value={String(stats.totalSets)} />
            <MiniStat label="Best set" value={`${stats.bestWeightKg} kg × ${stats.bestReps}`} />
            <MiniStat label="Volume" value={formatVolume(stats.totalVolumeKg, profile.units)} />
          </div>
        </section>
      )}

      {/* ── Alternatives ─────────────────────────────────────────── */}
      {/* Only shown when the user can't perform this exercise. With the right
          equipment in hand, "alternatives" and "similar" resolve to nearly the
          same list, so showing both would just be duplication. */}
      {!hasEquipment && alternatives.length > 0 && (
        <section aria-labelledby="alternatives-heading">
          <h2 id="alternatives-heading" className="text-lg font-black tracking-tight">
            Alternatives you can do
          </h2>
          <p className="mt-1 mb-4 text-xs text-muted">
            Real exercises from the catalogue that train the same thing with equipment you have.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {alternatives.map((alt) => (
              <ExerciseRow
                key={alt.exercise.id}
                item={scoreExercise(alt.exercise, profile)}
                to={`/exercise/${alt.exercise.id}`}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── Similar ──────────────────────────────────────────────── */}
      {similarScored.length > 0 && (
        <section aria-labelledby="similar-heading">
          <h2 id="similar-heading" className="text-lg font-black tracking-tight">
            Similar exercises
          </h2>
          <p className="mt-1 mb-4 text-xs text-muted">
            Ranked by shared target muscle, movement pattern, body part, secondary muscles,
            equipment and difficulty.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {similarScored.map((item) => (
              <ExerciseRow
                key={item.exercise.id}
                item={item}
                to={`/exercise/${item.exercise.id}`}
              />
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <Tag>ID {exercise.id}</Tag>
        <Tag>Upstream equipment: {exercise.equipment}</Tag>
        <Tag>Upstream group: {exercise.muscleGroup}</Tag>
      </div>

      <p className="text-center text-xs text-faint">
        Not sure this is right for you?{' '}
        <Link to="/discover" className="underline hover:text-[var(--color-text-muted)]">
          Browse more matches
        </Link>
      </p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-bold uppercase tracking-wider text-faint">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-faint">{label}</p>
      <p className="mt-0.5 text-lg font-black tabular-nums">{value}</p>
    </div>
  );
}
