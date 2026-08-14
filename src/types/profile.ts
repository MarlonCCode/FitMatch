/**
 * User profile types.
 *
 * Every value here is something the user explicitly told us. FitMatch never
 * infers health status, and nothing in this file is a medical classification.
 */

export type TrainingExperience = 'beginner' | 'novice' | 'intermediate' | 'advanced';

export type ActivityLevel = 'sedentary' | 'lightly-active' | 'moderately-active' | 'very-active';

export type Goal =
  | 'fat-loss'
  | 'muscle-building'
  | 'strength'
  | 'cardio'
  | 'general-fitness'
  | 'endurance'
  | 'mobility';

export type TrainingLocation = 'home' | 'gym' | 'outdoors' | 'anywhere';

/** Minutes available for a single session. */
export type SessionDuration = 15 | 20 | 30 | 45 | 60;

/**
 * Movement preferences. These are selection filters the user chose — they are
 * never derived from age, body weight or body-fat percentage, and they are not
 * medical advice.
 */
export type MovementConsideration =
  | 'prefer-low-impact'
  | 'prefer-low-complexity'
  | 'avoid-jumping'
  | 'avoid-overhead'
  | 'avoid-high-impact'
  | 'prefer-seated'
  | 'prefer-standing';

export type UnitSystem = 'metric' | 'imperial';

/** Optional body composition inputs. Absent is a fully supported state. */
export interface BodyMetrics {
  /** Years. Used only for conservative defaults, never to exclude exercises. */
  age?: number;
  /** Centimetres. */
  heightCm?: number;
  /** Kilograms. */
  weightKg?: number;
  /**
   * Body-fat percentage. Entirely optional and never used as a hard filter.
   * FitMatch does not interpret this as a health or medical indicator.
   */
  bodyFatPercent?: number;
}

export interface GoalSelection {
  primary: Goal;
  secondary: Goal | null;
  /**
   * Weight of the primary goal, 0–100. The secondary goal receives the
   * remainder. Both feed the goal-scoring stage directly.
   */
  primaryWeight: number;
}

export interface UserProfile {
  id: string;
  name: string;
  metrics: BodyMetrics;
  experience: TrainingExperience;
  activityLevel: ActivityLevel;
  goals: GoalSelection;
  /** Normalized equipment ids the user has access to. */
  equipment: string[];
  location: TrainingLocation;
  sessionMinutes: SessionDuration;
  /** Planned sessions per week, 1–7. */
  daysPerWeek: number;
  /** Coarse muscle groups to emphasise. Empty means "no preference". */
  priorityMuscles: string[];
  /** Exercise ids the user does not want recommended. */
  dislikedExerciseIds: string[];
  considerations: MovementConsideration[];
  units: UnitSystem;
  /** ISO date the profile was created. */
  createdAt: string;
  /** True for the bundled demo personas so the UI can label them. */
  isDemo?: boolean;
}
