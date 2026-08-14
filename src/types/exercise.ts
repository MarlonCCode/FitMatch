/**
 * Exercise types.
 *
 * `Exercise` mirrors the upstream dataset 1:1 after normalization — every field
 * here traces back to a real column in `data/exercises.schema.json`. Nothing is
 * invented.
 *
 * `EnrichedExercise` adds metadata FitMatch derives from those fields via the
 * documented rules in `src/algorithm/`. Derived data is kept in a separate type
 * so it is always obvious which values came from the dataset and which ones
 * FitMatch computed.
 */

/** A record exactly as it exists in the normalized dataset bundle. */
export interface Exercise {
  /** Zero-padded upstream id, e.g. "0001". */
  id: string;
  name: string;
  /** One of 10 upstream body parts, e.g. "upper legs", "cardio". */
  bodyPart: string;
  /** Primary target muscle, e.g. "quads". One of 19 upstream values. */
  target: string;
  /** Upstream primary synergist group. Free-form-ish; 29 distinct values. */
  muscleGroup: string;
  /** Additional muscles involved; 40 distinct values upstream. May be empty. */
  secondaryMuscles: string[];
  /** Required equipment, e.g. "body weight", "dumbbell". 28 distinct values. */
  equipment: string;
  /** Ordered English instruction steps. May be empty for some records. */
  instructions: string[];
  /** App-relative path to the 180×180 thumbnail, or null if absent upstream. */
  image: string | null;
  /** App-relative path to the 180×180 animation, or null if absent upstream. */
  gif: string | null;
  /** Media copyright notice carried per-record by the upstream dataset. */
  attribution: string | null;
}

/** Difficulty tiers FitMatch assigns. Mirrors the training-experience scale. */
export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

/**
 * Movement patterns used for workout balance. Derived from target muscle,
 * body part and name keywords — see `algorithm/taxonomy.ts`.
 */
export type MovementPattern =
  | 'horizontal-push'
  | 'vertical-push'
  | 'horizontal-pull'
  | 'vertical-pull'
  | 'knee-dominant'
  | 'hip-dominant'
  | 'core'
  | 'cardio'
  | 'mobility'
  | 'isolation-upper'
  | 'isolation-lower'
  | 'carry';

/** Coarse muscle groups presented in the UI. Mapped from upstream muscles. */
export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'glutes'
  | 'quadriceps'
  | 'hamstrings'
  | 'calves'
  | 'cardio';

/**
 * Movement characteristics FitMatch flags so users can express preferences
 * (e.g. "avoid overhead movements") without stating a medical reason.
 */
export interface MovementTraits {
  /** Involves a jump, hop or landing. */
  jumping: boolean;
  /** Involves impact/ballistic loading beyond normal gait. */
  highImpact: boolean;
  /** Arms travel above the head under load. */
  overhead: boolean;
  /** Performed from a seated position. */
  seated: boolean;
  /** Performed from a standing position. */
  standing: boolean;
  /** Performed lying or on the floor. */
  floor: boolean;
  /** Loads one limb/side at a time. */
  unilateral: boolean;
  /** Primarily a stretch or range-of-motion drill. */
  mobility: boolean;
  /** Sustained rhythmic work rather than discrete sets. */
  continuous: boolean;
  /** Trains multiple joints/muscle groups together. */
  compound: boolean;
  /** External resistance can be increased in small steps over time. */
  loadable: boolean;
}

/** An exercise plus everything FitMatch derived from it. */
export interface EnrichedExercise extends Exercise {
  difficulty: DifficultyLevel;
  /** Continuous 1–10 difficulty behind the tier; used for fine-grained scoring. */
  difficultyScore: number;
  /** Human-readable reasons the difficulty came out where it did. */
  difficultyReasons: string[];
  pattern: MovementPattern;
  /** Coarse UI group for the primary target. */
  primaryGroup: MuscleGroup;
  /** All coarse groups this exercise touches, primary first. */
  groups: MuscleGroup[];
  traits: MovementTraits;
  /** Normalized equipment token used by the matching layer. */
  equipmentId: string;
  /** Lowercased name, precomputed for search. */
  searchText: string;
}
