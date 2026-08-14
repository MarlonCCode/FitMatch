import clsx from 'clsx';
import { Link } from 'react-router-dom';
import type { Recommendation, ScoredExercise } from '../types/recommendation';
import { ExerciseMedia } from './ExerciseMedia';
import { ScoreBandLabel, ScoreRing } from './ScoreBadge';
import { ReasonList } from './ReasonList';
import { Tag } from './ui/Chip';
import { DIFFICULTY_LABELS } from '../algorithm/exerciseDifficulty';
import { equipmentLabel } from '../algorithm/taxonomy';
import { displayName, muscleList, titleize } from '../utils/format';
import { useApp } from '../store/appContext';

/**
 * The primary exercise card.
 *
 * Everything the spec asks a card to answer is on it: the animation, the name,
 * the compatibility score and band, target and secondary muscles, equipment,
 * difficulty, and why it was recommended.
 */
export function ExerciseCard({
  item,
  index = 0,
  showReasons = true,
}: {
  item: ScoredExercise | Recommendation;
  index?: number;
  showReasons?: boolean;
}) {
  const { exercise, score, band, reasons } = item;
  const { isFavorite, toggleFavorite } = useApp();
  const favorite = isFavorite(exercise.id);

  return (
    <article
      className="surface group overflow-hidden flex flex-col transition-all duration-300 hover:shadow-lifted hover:-translate-y-0.5 animate-[var(--animate-fade-up)]"
      // Staggered entrance, capped so a long list doesn't crawl in.
      style={{ animationDelay: `${Math.min(index, 11) * 40}ms` }}
    >
      <div className="relative">
        <Link to={`/exercise/${exercise.id}`} className="block">
          <ExerciseMedia
            exercise={exercise}
            className="aspect-square w-full"
            rounded={false}
            priority={index < 4}
          />
        </Link>

        {/* Score sits over the media — it is the card's headline fact. */}
        <div className="absolute top-3 right-3 rounded-full bg-black/55 backdrop-blur-md p-1">
          <ScoreRing score={score} tone={band.tone} label={band.label} size={52} />
        </div>

        <button
          type="button"
          onClick={() => toggleFavorite(exercise.id)}
          aria-label={favorite ? `Remove ${displayName(exercise.name)} from favourites` : `Save ${displayName(exercise.name)} to favourites`}
          aria-pressed={favorite}
          className={clsx(
            'absolute top-3 left-3 h-9 w-9 grid place-items-center rounded-full backdrop-blur-md transition-all active:scale-90',
            favorite ? 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)]' : 'bg-black/45 text-white/85 hover:bg-black/65'
          )}
        >
          <span aria-hidden className="text-sm">
            {favorite ? '★' : '☆'}
          </span>
        </button>

        {/* Sits on a scrim so the label stays legible over any illustration. */}
        <div className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2.5 py-1 backdrop-blur-md">
          <ScoreBandLabel tone={band.tone} label={band.label} />
        </div>
      </div>

      <div className="flex flex-col flex-1 p-4 gap-3">
        <div>
          <h3 className="font-bold leading-tight tracking-tight">
            <Link to={`/exercise/${exercise.id}`} className="hover:text-accent transition-colors">
              {displayName(exercise.name)}
            </Link>
          </h3>
          <p className="mt-1 text-xs text-muted">
            <span className="font-medium text-[var(--color-text)]">{titleize(exercise.target)}</span>
            {exercise.secondaryMuscles.length > 0 && (
              <> · {muscleList(exercise.secondaryMuscles, 2)}</>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Tag tone="accent">{equipmentLabel(exercise.equipmentId)}</Tag>
          <Tag>{DIFFICULTY_LABELS[exercise.difficulty]}</Tag>
          <Tag>{titleize(exercise.bodyPart)}</Tag>
        </div>

        {showReasons && reasons.length > 0 && (
          <div className="mt-auto pt-3 border-t border-[var(--color-border)]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint mb-2">
              Why this exercise
            </p>
            <ReasonList reasons={reasons} limit={3} dense />
          </div>
        )}

        <Link
          to={`/exercise/${exercise.id}`}
          className="mt-auto text-center text-xs font-semibold rounded-full border border-[var(--color-border-strong)] py-2.5 transition-colors hover:border-[var(--color-accent)] hover:text-accent"
        >
          View exercise
        </Link>
      </div>
    </article>
  );
}

/** Compact horizontal row, used in the workout plan and search results. */
export function ExerciseRow({
  item,
  right,
  to,
}: {
  item: ScoredExercise;
  right?: React.ReactNode;
  to?: string;
}) {
  const { exercise, score, band } = item;
  const content = (
    <>
      <ExerciseMedia exercise={exercise} className="h-16 w-16 shrink-0" still />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm truncate">{displayName(exercise.name)}</p>
        <p className="text-xs text-muted truncate">
          {titleize(exercise.target)} · {equipmentLabel(exercise.equipmentId)} ·{' '}
          {DIFFICULTY_LABELS[exercise.difficulty]}
        </p>
      </div>
      {right ?? <ScoreRing score={score} tone={band.tone} label={band.label} size={44} />}
    </>
  );

  const className =
    'flex items-center gap-3 p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] transition-all hover:border-[var(--color-border-strong)]';

  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
