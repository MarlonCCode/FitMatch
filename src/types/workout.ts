/**
 * Workout, session-log and progression types.
 *
 * A `WorkoutPlan` is the generated programme. A `SessionLog` is what the user
 * actually did. Keeping them separate means the plan can be regenerated without
 * touching training history.
 */

import type { Reason } from './recommendation';

/** The focus of a single training day within a split. */
export type SessionFocus = 'full-body' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'mobility';

/** One prescribed exercise inside a generated session. */
export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  /** Target rep range. Both are 0 for time-based cardio entries. */
  repMin: number;
  repMax: number;
  restSeconds: number;
  /** Prescribed working time for cardio entries, in seconds. */
  durationSeconds?: number;
  /** Estimated wall-clock cost of this entry, including rest and setup. */
  estimatedSeconds: number;
  /** Compatibility score at the time the plan was generated. */
  score: number;
  /** Why this exercise was chosen — carried through from the engine. */
  reasons: Reason[];
  /** Set when the user swapped this in for another exercise. */
  replacedExerciseId?: string;
}

export interface WorkoutSession {
  id: string;
  /** Day index within the week, 0-based. */
  dayIndex: number;
  /** Human-readable day label, e.g. "Monday". */
  dayLabel: string;
  focus: SessionFocus;
  /** Display title, e.g. "Upper Body". */
  title: string;
  exercises: PlannedExercise[];
  /** Estimated total including warm-up, in minutes. */
  estimatedMinutes: number;
  includesWarmup: boolean;
  /** Coverage and balance notes produced by the generator. */
  balanceNotes: string[];
}

export interface WorkoutPlan {
  id: string;
  profileId: string;
  /** Name of the split used, e.g. "Upper / Lower ×2". */
  splitName: string;
  daysPerWeek: number;
  sessions: WorkoutSession[];
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Logging                                                            */
/* ------------------------------------------------------------------ */

/** One completed set. */
export interface SetLog {
  /** Resistance used, in kilograms. 0 for unloaded bodyweight work. */
  weightKg: number;
  reps: number;
  /** Seconds worked, for time-based entries. */
  seconds?: number;
  completedAt: string;
}

/** All sets performed for one exercise within one session. */
export interface ExerciseLog {
  exerciseId: string;
  sets: SetLog[];
  /** Set when the user replaced the planned exercise during the session. */
  replacedFrom?: string;
  skipped?: boolean;
}

/** A completed (or partially completed) training session. */
export interface SessionLog {
  id: string;
  profileId: string;
  planId?: string;
  sessionId?: string;
  title: string;
  /** ISO timestamp of when the session started. */
  startedAt: string;
  completedAt?: string;
  exercises: ExerciseLog[];
  /** Actual elapsed minutes, measured rather than estimated. */
  durationMinutes?: number;
}

/* ------------------------------------------------------------------ */
/* Progression                                                        */
/* ------------------------------------------------------------------ */

export type ProgressionAction = 'increase-load' | 'increase-reps' | 'hold' | 'insufficient-data';

/** A deterministic progression suggestion for one exercise. */
export interface ProgressionSuggestion {
  exerciseId: string;
  action: ProgressionAction;
  /** Suggested next working weight, kg. Absent for rep-based progression. */
  suggestedWeightKg?: number;
  /** Suggested next rep target, for bodyweight progression. */
  suggestedReps?: number;
  /** Plain-language explanation of the rule that fired. */
  rationale: string;
}

/** Aggregated statistics for one exercise across its history. */
export interface ExerciseStats {
  exerciseId: string;
  sessions: number;
  totalSets: number;
  totalReps: number;
  /** Σ weight × reps across all logged sets, kg. */
  totalVolumeKg: number;
  /** Heaviest single set. */
  bestWeightKg: number;
  /** Most reps in a single set. */
  bestReps: number;
  /** Highest single-set volume (weight × reps). */
  bestSetVolumeKg: number;
  /** Per-session volume, oldest first — the progress chart series. */
  volumeSeries: Array<{ date: string; volumeKg: number; topSetKg: number; totalReps: number }>;
}
