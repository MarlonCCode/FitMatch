import { useDeferredValue, useMemo, useState } from 'react';
import { useApp } from '../store/appContext';
import { EXERCISES, FACETS, EXERCISE_COUNT } from '../data/exercises';
import { recommendExercises } from '../algorithm/recommend';
import { DIFFICULTY_LABELS, DIFFICULTY_ORDER } from '../algorithm/exerciseDifficulty';
import { equipmentLabel, MUSCLE_GROUP_LABELS, MUSCLE_GROUP_ORDER } from '../algorithm/taxonomy';
import { ExerciseCard } from '../components/ExerciseCard';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/States';
import { MediaAttribution } from '../components/ExerciseMedia';
import { displayName, titleize } from '../utils/format';
import type { DifficultyLevel } from '../types/exercise';

type SortKey = 'match' | 'name' | 'muscle' | 'difficulty';

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'match', label: 'Best match' },
  { key: 'name', label: 'Name' },
  { key: 'muscle', label: 'Muscle' },
  { key: 'difficulty', label: 'Difficulty' },
];

/**
 * Exercise discovery — the ranked catalogue with search, filtering and sorting.
 *
 * By default it shows only exercises the user can actually perform. The
 * "include unavailable equipment" switch opens the whole catalogue for
 * browsing, with scores still shown so the reasoning stays visible.
 */
export default function Discover() {
  const { profile } = useApp();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('match');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [bodyPart, setBodyPart] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [limit, setLimit] = useState(24);

  // Keeps typing responsive while 1,324 records are filtered and rescored.
  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => {
    if (!profile) return [];
    const q = deferredQuery.trim().toLowerCase();

    const ranked = recommendExercises(profile, EXERCISES, {
      // A large limit so filtering happens over the whole eligible catalogue
      // rather than over a pre-truncated slice.
      limit: EXERCISE_COUNT,
      includeUnavailableEquipment: showAll,
      skipVariety: sort !== 'match',
      filter: (ex) => {
        if (q && !ex.searchText.includes(q)) return false;
        if (muscle && !ex.groups.includes(muscle as never)) return false;
        if (bodyPart && ex.bodyPart !== bodyPart) return false;
        if (equipment && ex.equipmentId !== equipment) return false;
        if (difficulty && ex.difficulty !== difficulty) return false;
        return true;
      },
    });

    switch (sort) {
      case 'name':
        return [...ranked].sort((a, b) => a.exercise.name.localeCompare(b.exercise.name));
      case 'muscle':
        return [...ranked].sort(
          (a, b) =>
            a.exercise.target.localeCompare(b.exercise.target) || b.score - a.score
        );
      case 'difficulty':
        return [...ranked].sort(
          (a, b) => a.exercise.difficultyScore - b.exercise.difficultyScore || b.score - a.score
        );
      default:
        return ranked;
    }
  }, [profile, deferredQuery, muscle, bodyPart, equipment, difficulty, sort, showAll]);

  const visible = results.slice(0, limit);
  const activeFilters = [muscle, bodyPart, equipment, difficulty].filter(Boolean).length;

  const clearFilters = () => {
    setMuscle(null);
    setBodyPart(null);
    setEquipment(null);
    setDifficulty(null);
    setQuery('');
  };

  if (!profile) return null;

  return (
    <div className="space-y-6 py-4">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Discover</h1>
        <p className="mt-1 text-sm text-muted">
          Every exercise scored against your profile, with the reasoning shown.
        </p>
      </header>

      {/* ── Search ───────────────────────────────────────────────── */}
      <div className="sticky top-[var(--app-header-height)] z-20 -mx-4 space-y-3 bg-[var(--color-canvas)]/90 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
          >
            ⌕
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(24);
            }}
            placeholder="Search exercises, muscles or equipment…"
            aria-label="Search exercises"
            className="h-12 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] pl-11 pr-4 text-base transition-colors focus:border-[var(--color-accent)] focus:outline-none"
          />
        </div>

        {/* Filter rails — horizontally scrollable on mobile. */}
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <FilterMenu
            label="Muscle"
            value={muscle}
            display={(v) => MUSCLE_GROUP_LABELS[v as never] ?? v}
            options={MUSCLE_GROUP_ORDER}
            onChange={setMuscle}
          />
          <FilterMenu
            label="Body part"
            value={bodyPart}
            display={titleize}
            options={FACETS.bodyParts}
            onChange={setBodyPart}
          />
          <FilterMenu
            label="Equipment"
            value={equipment}
            display={equipmentLabel}
            options={FACETS.equipmentIds}
            onChange={setEquipment}
          />
          <FilterMenu
            label="Difficulty"
            value={difficulty}
            display={(v) => DIFFICULTY_LABELS[v as DifficultyLevel]}
            options={DIFFICULTY_ORDER}
            onChange={(v) => setDifficulty(v as DifficultyLevel | null)}
          />
          {activeFilters > 0 && (
            <Chip size="sm" onClick={clearFilters}>
              Clear {activeFilters} filter{activeFilters > 1 ? 's' : ''} ×
            </Chip>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-faint">Sort</span>
            {SORTS.map((s) => (
              <Chip key={s.key} size="sm" selected={sort === s.key} onClick={() => setSort(s.key)}>
                {s.label}
              </Chip>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--color-accent)]"
            />
            Include equipment I don't have
          </label>
        </div>
      </div>

      {/* ── Results ──────────────────────────────────────────────── */}
      <p className="text-xs text-faint" role="status" aria-live="polite">
        {results.length.toLocaleString()} exercise{results.length === 1 ? '' : 's'}
        {!showAll && ' available with your equipment'}
      </p>

      {visible.length === 0 ? (
        <EmptyState
          icon="🔍"
          title="No exercises match"
          description={
            query
              ? `Nothing in the catalogue matches "${displayName(query)}" with your current filters. Try a broader search, or clear the filters.`
              : 'Your filters rule out every exercise. Try clearing one, or include equipment you don\'t have to browse the full catalogue.'
          }
          action={{ label: 'Clear filters', onClick: clearFilters }}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((item, i) => (
              <ExerciseCard key={item.exercise.id} item={item} index={i} />
            ))}
          </div>

          {visible.length < results.length && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setLimit((l) => l + 24)}
                className="rounded-full border border-[var(--color-border-strong)] px-6 py-3 text-sm font-semibold transition-colors hover:border-[var(--color-accent)] hover:text-accent"
              >
                Show more ({(results.length - visible.length).toLocaleString()} remaining)
              </button>
            </div>
          )}
        </>
      )}

      <MediaAttribution className="pt-4 text-center" />
    </div>
  );
}

/** A single-select dropdown rendered as a chip. */
function FilterMenu({
  label,
  value,
  options,
  display,
  onChange,
}: {
  label: string;
  value: string | null;
  options: readonly string[];
  display: (value: string) => string;
  onChange: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      <Chip size="sm" selected={value !== null} onClick={() => setOpen((v) => !v)}>
        {value ? display(value) : label} ▾
      </Chip>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div className="surface absolute left-0 z-50 mt-2 max-h-72 w-56 overflow-y-auto p-1.5 shadow-lifted animate-[var(--animate-scale-in)]">
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-[var(--color-surface-sunken)]"
            >
              All {label.toLowerCase()}s
            </button>
            {options.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className={
                  'w-full rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--color-surface-sunken)] ' +
                  (value === option ? 'text-accent font-semibold' : '')
                }
              >
                {display(option)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
