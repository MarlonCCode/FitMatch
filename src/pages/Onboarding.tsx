import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../store/appContext';
import { emptyProfile } from '../data/demoProfiles';
import { EQUIPMENT_WITH_COUNTS, EXERCISE_COUNT, EXERCISES } from '../data/exercises';
import { MUSCLE_GROUP_LABELS, MUSCLE_GROUP_ORDER } from '../algorithm/taxonomy';
import { GOAL_ORDER, GOAL_RULES } from '../algorithm/config';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { NumberField, OptionCards, TextField, Field } from '../components/ui/Field';
import { displayName } from '../utils/format';
import type {
  ActivityLevel,
  Goal,
  MovementConsideration,
  SessionDuration,
  TrainingExperience,
  TrainingLocation,
  UserProfile,
} from '../types/profile';

const STEPS = [
  'Profile',
  'Goal',
  'Equipment',
  'Location',
  'Time',
  'Preferences',
  'Movement',
] as const;

/**
 * Onboarding.
 *
 * Seven steps, each one a single decision. Every field maps directly onto a
 * documented input of the recommendation engine — nothing is collected that
 * isn't used, and the copy says how each answer will be applied.
 */
export default function Onboarding() {
  const navigate = useNavigate();
  const { profile: existing, setProfile, regeneratePlan, updateSettings } = useApp();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<UserProfile>(() =>
    existing && !existing.isDemo ? existing : emptyProfile()
  );

  const patch = (p: Partial<UserProfile>) => setDraft((d) => ({ ...d, ...p }));

  const canAdvance = useMemo(() => {
    if (step === 2) return draft.equipment.length > 0;
    return true;
  }, [step, draft.equipment.length]);

  const finish = () => {
    const finalProfile: UserProfile = {
      ...draft,
      name: draft.name.trim() || 'Athlete',
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    setProfile(finalProfile);
    regeneratePlan(finalProfile);
    updateSettings({ onboarded: true });
    navigate('/');
  };

  const next = () => (step === STEPS.length - 1 ? finish() : setStep((s) => s + 1));
  const back = () => (step === 0 ? navigate(-1) : setStep((s) => s - 1));

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <header className="mb-8">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                Step {step + 1} of {STEPS.length}
              </p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                {STEP_TITLES[step]}
              </h1>
            </div>
            <span className="text-xs font-semibold text-faint tabular-nums">
              {Math.round(((step + 1) / STEPS.length) * 100)}%
            </span>
          </div>

          <div
            className="mt-4 flex gap-1"
            role="progressbar"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-label="Onboarding progress"
          >
            {STEPS.map((label, i) => (
              <div
                key={label}
                className={clsx(
                  'h-1.5 flex-1 rounded-full transition-colors duration-500',
                  i <= step ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-border)]'
                )}
              />
            ))}
          </div>

          <p className="mt-4 text-sm text-muted leading-relaxed">{STEP_BLURBS[step]}</p>
        </header>

        <div key={step} className="animate-[var(--animate-fade-up)]">
          {step === 0 && <StepProfile draft={draft} patch={patch} />}
          {step === 1 && <StepGoal draft={draft} patch={patch} />}
          {step === 2 && <StepEquipment draft={draft} patch={patch} />}
          {step === 3 && <StepLocation draft={draft} patch={patch} />}
          {step === 4 && <StepTime draft={draft} patch={patch} />}
          {step === 5 && <StepPreferences draft={draft} patch={patch} />}
          {step === 6 && <StepMovement draft={draft} patch={patch} />}
        </div>

        <div className="sticky bottom-0 mt-10 flex gap-3 bg-gradient-to-t from-[var(--color-canvas)] via-[var(--color-canvas)] to-transparent pb-6 pt-6">
          <Button variant="ghost" onClick={back}>
            Back
          </Button>
          <Button onClick={next} full disabled={!canAdvance}>
            {step === STEPS.length - 1 ? 'See my matches' : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );
}

const STEP_TITLES = [
  'About you',
  'What are you training for?',
  'What can you train with?',
  'Where do you train?',
  'How long are your sessions?',
  'What do you want to focus on?',
  'Movement preferences',
];

const STEP_BLURBS = [
  'These details set the context for your recommendations. Nothing here is a health assessment, and none of it ever rules an exercise out.',
  'Your goal carries the most weight in the algorithm — 30% of every score. Add a secondary goal and set the balance between them.',
  `Equipment is a hard filter: FitMatch only recommends what you can actually perform. All ${EQUIPMENT_WITH_COUNTS.length} options come from the dataset itself.`,
  'Training location adjusts how practical each option is, without ruling anything out.',
  'Every generated workout is built to fit inside the time you have.',
  'Prioritised muscle groups get a scoring boost. Anything you dislike is removed entirely.',
  'These are exercise-selection preferences only — not medical advice.',
];

interface StepProps {
  draft: UserProfile;
  patch: (p: Partial<UserProfile>) => void;
}

/* ── Step 1 — profile ─────────────────────────────────────────────── */

const EXPERIENCE_OPTIONS: Array<{ value: TrainingExperience; label: string; description: string }> = [
  { value: 'beginner', label: 'Beginner', description: 'New to structured training, or returning after a long break.' },
  { value: 'novice', label: 'Novice', description: 'Some experience; still building a movement base.' },
  { value: 'intermediate', label: 'Intermediate', description: 'Training consistently for a year or more.' },
  { value: 'advanced', label: 'Advanced', description: 'Several years of consistent, structured training.' },
];

const ACTIVITY_OPTIONS: Array<{ value: ActivityLevel; label: string; description: string }> = [
  { value: 'sedentary', label: 'Mostly sedentary', description: 'Little activity in a typical week.' },
  { value: 'lightly-active', label: 'Lightly active', description: 'Light activity a few times a week.' },
  { value: 'moderately-active', label: 'Moderately active', description: 'Regular activity most weeks.' },
  { value: 'very-active', label: 'Very active', description: 'Training or physical work most days.' },
];

function StepProfile({ draft, patch }: StepProps) {
  const metrics = draft.metrics;
  const setMetric = (key: keyof typeof metrics, value: number | undefined) =>
    patch({ metrics: { ...metrics, [key]: value } });

  return (
    <div className="space-y-7">
      <TextField
        label="What should we call you?"
        value={draft.name}
        onChange={(name) => patch({ name })}
        placeholder="Your name"
        autoComplete="given-name"
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <NumberField
          label="Age"
          unit="years"
          value={metrics.age}
          onChange={(v) => setMetric('age', v)}
          min={13}
          max={100}
          optional
        />
        <NumberField
          label="Height"
          unit="cm"
          value={metrics.heightCm}
          onChange={(v) => setMetric('heightCm', v)}
          min={100}
          max={250}
          optional
        />
        <NumberField
          label="Body weight"
          unit="kg"
          value={metrics.weightKg}
          onChange={(v) => setMetric('weightKg', v)}
          min={30}
          max={300}
          optional
        />
        <NumberField
          label="Body-fat percentage"
          unit="%"
          value={metrics.bodyFatPercent}
          onChange={(v) => setMetric('bodyFatPercent', v)}
          min={3}
          max={70}
          optional
        />
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-sunken)] p-4">
        <p className="text-xs leading-relaxed text-muted">
          <strong className="text-[var(--color-text)]">How these are used.</strong> Body weight and
          body-fat percentage are recorded for your own tracking only. They are not part of any
          scoring calculation and never reduce an exercise's score or exclude it — a property the
          test suite verifies directly. Body-fat percentage is entirely optional and is not
          interpreted as a health or medical indicator.
        </p>
      </div>

      <Field label="Training experience">
        <OptionCards
          value={draft.experience}
          onChange={(experience) => patch({ experience })}
          options={EXPERIENCE_OPTIONS}
        />
      </Field>

      <Field
        label="Current activity level"
        hint="This gently adjusts how demanding your top recommendations are. You can change it any time."
      >
        <OptionCards
          value={draft.activityLevel}
          onChange={(activityLevel) => patch({ activityLevel })}
          options={ACTIVITY_OPTIONS}
        />
      </Field>
    </div>
  );
}

/* ── Step 2 — goals ───────────────────────────────────────────────── */

function StepGoal({ draft, patch }: StepProps) {
  const { primary, secondary, primaryWeight } = draft.goals;

  const setPrimary = (goal: Goal) =>
    patch({
      goals: {
        primary: goal,
        // Clear a secondary that would now duplicate the primary.
        secondary: secondary === goal ? null : secondary,
        primaryWeight,
      },
    });

  const setSecondary = (goal: Goal | null) =>
    patch({
      goals: { primary, secondary: goal, primaryWeight: goal ? Math.min(primaryWeight, 90) : 100 },
    });

  return (
    <div className="space-y-8">
      <Field label="Primary goal">
        <div className="grid gap-2.5 sm:grid-cols-2">
          {GOAL_ORDER.map((goal) => (
            <GoalCard
              key={goal}
              goal={goal}
              selected={primary === goal}
              onClick={() => setPrimary(goal)}
            />
          ))}
        </div>
      </Field>

      <Field label="Secondary goal" optional>
        <div className="flex flex-wrap gap-2">
          <Chip selected={secondary === null} onClick={() => setSecondary(null)}>
            None
          </Chip>
          {GOAL_ORDER.filter((g) => g !== primary).map((goal) => (
            <Chip key={goal} selected={secondary === goal} onClick={() => setSecondary(goal)}>
              {GOAL_RULES[goal].icon} {GOAL_RULES[goal].label}
            </Chip>
          ))}
        </div>
      </Field>

      {secondary && (
        <Field
          label="Balance between your goals"
          hint="The engine blends both goal scores in exactly this proportion."
        >
          <div className="surface p-5 animate-[var(--animate-fade-in)]">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <span className="text-sm font-bold">
                {GOAL_RULES[primary].icon} {GOAL_RULES[primary].label}
                <span className="ml-2 text-accent tabular-nums">{primaryWeight}%</span>
              </span>
              <span className="text-sm font-bold text-muted">
                <span className="mr-2 tabular-nums">{100 - primaryWeight}%</span>
                {GOAL_RULES[secondary].label} {GOAL_RULES[secondary].icon}
              </span>
            </div>

            <input
              type="range"
              min={10}
              max={90}
              step={5}
              value={primaryWeight}
              onChange={(e) =>
                patch({ goals: { primary, secondary, primaryWeight: Number(e.target.value) } })
              }
              aria-label={`Weighting for ${GOAL_RULES[primary].label}`}
              className="w-full accent-[var(--color-accent)]"
            />

            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full">
              <div
                className="bg-[var(--color-accent)] transition-[width] duration-300"
                style={{ width: `${primaryWeight}%` }}
              />
              <div
                className="bg-[var(--color-border-strong)] transition-[width] duration-300"
                style={{ width: `${100 - primaryWeight}%` }}
              />
            </div>
          </div>
        </Field>
      )}
    </div>
  );
}

function GoalCard({
  goal,
  selected,
  onClick,
}: {
  goal: Goal;
  selected: boolean;
  onClick: () => void;
}) {
  const rule = GOAL_RULES[goal];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={clsx(
        'rounded-xl border p-4 text-left transition-all duration-200 active:scale-[0.99]',
        selected
          ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8 ring-1 ring-[var(--color-accent)]'
          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
      )}
    >
      <div className="flex items-center gap-2">
        <span className="text-xl" aria-hidden>
          {rule.icon}
        </span>
        <span className="font-bold text-sm">{rule.label}</span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{rule.blurb}</p>
    </button>
  );
}

/* ── Step 3 — equipment ───────────────────────────────────────────── */

function StepEquipment({ draft, patch }: StepProps) {
  const toggle = (id: string) =>
    patch({
      equipment: draft.equipment.includes(id)
        ? draft.equipment.filter((e) => e !== id)
        : [...draft.equipment, id],
    });

  const available = useMemo(
    () => EXERCISES.filter((e) => draft.equipment.includes(e.equipmentId)).length,
    [draft.equipment]
  );

  const presets: Array<{ label: string; ids: string[] }> = [
    { label: 'Bodyweight only', ids: ['bodyweight'] },
    { label: 'Home gym', ids: ['bodyweight', 'dumbbell', 'bands', 'kettlebell'] },
    {
      label: 'Full gym',
      ids: EQUIPMENT_WITH_COUNTS.map((e) => e.id),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <Chip key={preset.label} size="sm" onClick={() => patch({ equipment: preset.ids })}>
            {preset.label}
          </Chip>
        ))}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {EQUIPMENT_WITH_COUNTS.map((option) => {
          const selected = draft.equipment.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
              aria-pressed={selected}
              className={clsx(
                'flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all active:scale-[0.99]',
                selected
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
              )}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">{option.label}</p>
                <p className="text-xs text-faint">{option.count} exercises</p>
              </div>
              <span
                className={clsx(
                  'grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] font-bold transition-colors',
                  selected
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-contrast)]'
                    : 'border-[var(--color-border-strong)]'
                )}
                aria-hidden
              >
                {selected ? '✓' : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className={clsx(
          'rounded-xl border p-4 text-sm transition-colors',
          draft.equipment.length === 0
            ? 'border-amber-500/40 bg-amber-500/8 text-amber-600 dark:text-amber-400'
            : 'border-[var(--color-border)] bg-[var(--color-surface-sunken)] text-muted'
        )}
        role="status"
      >
        {draft.equipment.length === 0 ? (
          'Select at least one option to continue.'
        ) : (
          <>
            <strong className="text-[var(--color-text)]">
              {available.toLocaleString()} of {EXERCISE_COUNT.toLocaleString()}
            </strong>{' '}
            exercises are available with this selection. Everything else is excluded from your
            recommendations entirely.
          </>
        )}
      </div>
    </div>
  );
}

/* ── Step 4 — location ────────────────────────────────────────────── */

const LOCATION_OPTIONS: Array<{ value: TrainingLocation; label: string; description: string; icon: string }> = [
  { value: 'home', label: 'Home', description: 'Limited space and equipment.', icon: '🏠' },
  { value: 'gym', label: 'Gym', description: 'Full equipment access.', icon: '🏋️' },
  { value: 'outdoors', label: 'Outdoors', description: 'Portable equipment only.', icon: '🌳' },
  { value: 'anywhere', label: 'Anywhere', description: 'No location constraint.', icon: '🌍' },
];

function StepLocation({ draft, patch }: StepProps) {
  return (
    <OptionCards
      value={draft.location}
      onChange={(location) => patch({ location })}
      options={LOCATION_OPTIONS}
    />
  );
}

/* ── Step 5 — time ────────────────────────────────────────────────── */

const DURATIONS: SessionDuration[] = [15, 20, 30, 45, 60];

function StepTime({ draft, patch }: StepProps) {
  return (
    <div className="space-y-8">
      <Field label="Session length">
        <div className="grid grid-cols-3 gap-2.5">
          {DURATIONS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => patch({ sessionMinutes: minutes })}
              aria-pressed={draft.sessionMinutes === minutes}
              className={clsx(
                'rounded-xl border py-5 text-center transition-all active:scale-[0.98]',
                draft.sessionMinutes === minutes
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8 ring-1 ring-[var(--color-accent)]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
              )}
            >
              <span className="block text-2xl font-black tabular-nums">{minutes}</span>
              <span className="text-[11px] text-faint">minutes</span>
            </button>
          ))}
        </div>
      </Field>

      <Field
        label="Sessions per week"
        hint="This decides your training split — from a single full-body session to a six-day push/pull/legs rotation."
      >
        <div className="grid grid-cols-7 gap-2">
          {[1, 2, 3, 4, 5, 6, 7].map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => patch({ daysPerWeek: days })}
              aria-pressed={draft.daysPerWeek === days}
              className={clsx(
                'rounded-xl border py-4 text-center font-bold tabular-nums transition-all active:scale-[0.98]',
                draft.daysPerWeek === days
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8 text-accent'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
              )}
            >
              {days}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}

/* ── Step 6 — preferences ─────────────────────────────────────────── */

function StepPreferences({ draft, patch }: StepProps) {
  const [query, setQuery] = useState('');

  const toggleMuscle = (group: string) =>
    patch({
      priorityMuscles: draft.priorityMuscles.includes(group)
        ? draft.priorityMuscles.filter((m) => m !== group)
        : [...draft.priorityMuscles, group],
    });

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return EXERCISES.filter((e) => e.searchText.includes(q)).slice(0, 6);
  }, [query]);

  const disliked = draft.dislikedExerciseIds;

  return (
    <div className="space-y-8">
      <Field
        label="Muscle groups to prioritise"
        optional
        hint="Prioritised groups score higher. Leave this empty to weight every group equally."
      >
        <div className="flex flex-wrap gap-2">
          {MUSCLE_GROUP_ORDER.filter((g) => g !== 'cardio').map((group) => (
            <Chip
              key={group}
              selected={draft.priorityMuscles.includes(group)}
              onClick={() => toggleMuscle(group)}
            >
              {MUSCLE_GROUP_LABELS[group]}
            </Chip>
          ))}
        </div>
      </Field>

      <Field
        label="Exercises you'd rather not do"
        optional
        hint="Anything you add here is removed from recommendations and never appears in a generated workout."
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search the catalogue…"
          className="w-full h-12 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-base transition-colors focus:border-[var(--color-accent)] focus:outline-none"
        />

        {matches.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {matches.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  if (!disliked.includes(ex.id)) {
                    patch({ dislikedExerciseIds: [...disliked, ex.id] });
                  }
                  setQuery('');
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2.5 text-left text-sm transition-colors hover:border-[var(--color-accent)]"
              >
                <span className="truncate">{displayName(ex.name)}</span>
                <span className="shrink-0 text-xs text-faint">Exclude</span>
              </button>
            ))}
          </div>
        )}

        {disliked.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {disliked.map((id) => {
              const ex = EXERCISES.find((e) => e.id === id);
              if (!ex) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    patch({ dislikedExerciseIds: disliked.filter((d) => d !== id) })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-500 transition-colors hover:bg-red-500/20"
                >
                  {displayName(ex.name)}
                  <span aria-hidden>×</span>
                  <span className="sr-only">Remove exclusion</span>
                </button>
              );
            })}
          </div>
        )}
      </Field>
    </div>
  );
}

/* ── Step 7 — movement considerations ─────────────────────────────── */

const CONSIDERATIONS: Array<{
  value: MovementConsideration;
  label: string;
  description: string;
  hard: boolean;
}> = [
  {
    value: 'prefer-low-impact',
    label: 'Prefer lower-impact movements',
    description: 'Ranks high-impact work lower without removing it.',
    hard: false,
  },
  {
    value: 'prefer-low-complexity',
    label: 'Prefer low-complexity movements',
    description: 'Favours simpler patterns over technically demanding ones.',
    hard: false,
  },
  {
    value: 'avoid-jumping',
    label: 'Avoid jumping movements',
    description: 'Removes exercises involving a jump or landing.',
    hard: true,
  },
  {
    value: 'avoid-overhead',
    label: 'Avoid overhead movements',
    description: 'Removes exercises where load travels above the head.',
    hard: true,
  },
  {
    value: 'avoid-high-impact',
    label: 'Avoid high-impact movements',
    description: 'Removes ballistic and impact-heavy exercises.',
    hard: true,
  },
  {
    value: 'prefer-seated',
    label: 'Prefer seated exercises',
    description: 'Ranks seated and supported positions higher.',
    hard: false,
  },
  {
    value: 'prefer-standing',
    label: 'Prefer standing exercises',
    description: 'Ranks standing positions higher.',
    hard: false,
  },
];

function StepMovement({ draft, patch }: StepProps) {
  const toggle = (value: MovementConsideration) =>
    patch({
      considerations: draft.considerations.includes(value)
        ? draft.considerations.filter((c) => c !== value)
        : [...draft.considerations, value],
    });

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        {CONSIDERATIONS.map((option) => {
          const selected = draft.considerations.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => toggle(option.value)}
              aria-pressed={selected}
              className={clsx(
                'flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-all active:scale-[0.99]',
                selected
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/8'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
              )}
            >
              <span
                className={clsx(
                  'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] font-bold transition-colors',
                  selected
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-contrast)]'
                    : 'border-[var(--color-border-strong)]'
                )}
                aria-hidden
              >
                {selected ? '✓' : ''}
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {option.label}
                  <span
                    className={clsx(
                      'rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                      option.hard
                        ? 'bg-red-500/12 text-red-500'
                        : 'bg-[var(--color-surface-sunken)] text-faint'
                    )}
                  >
                    {option.hard ? 'Excludes' : 'Ranks lower'}
                  </span>
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">
                  {option.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4">
        <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300">
          <strong>Please note.</strong> These preferences are for exercise selection only and are
          not medical advice. If you have pain, injury, or a medical condition, consult an
          appropriate healthcare professional.
        </p>
      </div>
    </div>
  );
}
