/**
 * Progression tracking and suggestions.
 *
 * Two responsibilities:
 *   - aggregate logged sets into statistics and personal records
 *   - apply a simple, deterministic double-progression rule
 *
 * ── The progression rule ───────────────────────────────────────────────
 *
 *   If every set in the most recent session reached the TOP of the prescribed
 *   rep range, suggest a small increase in resistance and reset to the bottom
 *   of the range.
 *
 *   If every set fell BELOW the bottom of the range for
 *   `deloadAfterMissedSessions` consecutive sessions, suggest holding the load
 *   steady rather than adding to it.
 *
 *   Otherwise, suggest keeping the current load and working up within the range.
 *
 * Bodyweight movements have no load to add, so they progress by reps instead.
 *
 * This is a conventional training heuristic, chosen because it is transparent
 * and reproducible. FitMatch does not claim it is optimal for any individual,
 * and it is a suggestion the user is free to ignore.
 */

import type { EnrichedExercise } from '../types/exercise';
import type {
  ExerciseLog,
  ExerciseStats,
  ProgressionSuggestion,
  SessionLog,
} from '../types/workout';
import { PROGRESSION } from './config';

/** Muscle groups treated as lower-body for increment sizing. */
const LOWER_BODY = new Set(['quadriceps', 'hamstrings', 'glutes', 'calves']);

/** Volume of one set: weight × reps. Unloaded sets contribute 0 volume. */
export function setVolume(weightKg: number, reps: number): number {
  return weightKg * reps;
}

/** All logs for one exercise, oldest session first. */
function historyFor(
  logs: SessionLog[],
  exerciseId: string
): Array<{ session: SessionLog; log: ExerciseLog }> {
  return logs
    .filter((s) => s.completedAt)
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    .flatMap((session) => {
      const log = session.exercises.find((e) => e.exerciseId === exerciseId && !e.skipped);
      return log && log.sets.length > 0 ? [{ session, log }] : [];
    });
}

/** Aggregates every logged set for one exercise into statistics and records. */
export function computeExerciseStats(logs: SessionLog[], exerciseId: string): ExerciseStats {
  const history = historyFor(logs, exerciseId);

  const stats: ExerciseStats = {
    exerciseId,
    sessions: history.length,
    totalSets: 0,
    totalReps: 0,
    totalVolumeKg: 0,
    bestWeightKg: 0,
    bestReps: 0,
    bestSetVolumeKg: 0,
    volumeSeries: [],
  };

  for (const { session, log } of history) {
    let sessionVolume = 0;
    let topSet = 0;
    let sessionReps = 0;

    for (const set of log.sets) {
      const volume = setVolume(set.weightKg, set.reps);
      stats.totalSets += 1;
      stats.totalReps += set.reps;
      stats.totalVolumeKg += volume;
      stats.bestWeightKg = Math.max(stats.bestWeightKg, set.weightKg);
      stats.bestReps = Math.max(stats.bestReps, set.reps);
      stats.bestSetVolumeKg = Math.max(stats.bestSetVolumeKg, volume);
      sessionVolume += volume;
      sessionReps += set.reps;
      topSet = Math.max(topSet, set.weightKg);
    }

    stats.volumeSeries.push({
      date: session.completedAt ?? session.startedAt,
      volumeKg: sessionVolume,
      topSetKg: topSet,
      totalReps: sessionReps,
    });
  }

  return stats;
}

/**
 * Suggests the next step for one exercise.
 *
 * @param exercise  the exercise, used to decide load increment and whether the
 *                  movement is loadable at all
 * @param logs      the user's full session history
 * @param repRange  the prescribed rep range for the current programme
 */
export function suggestProgression(
  exercise: EnrichedExercise,
  logs: SessionLog[],
  repRange: { repMin: number; repMax: number }
): ProgressionSuggestion {
  const history = historyFor(logs, exercise.id);

  if (history.length < PROGRESSION.minSessionsForSuggestion) {
    return {
      exerciseId: exercise.id,
      action: 'insufficient-data',
      rationale: 'Log a session with this exercise to start tracking progression.',
    };
  }

  const last = history[history.length - 1].log;
  const lastWeight = Math.max(...last.sets.map((s) => s.weightKg));
  const allAtTop = last.sets.every((s) => s.reps >= repRange.repMax);

  // Bodyweight movements progress by adding reps rather than resistance.
  const isLoadable = exercise.traits.loadable && lastWeight > 0;

  if (PROGRESSION.increaseWhenAllSetsAtTopOfRange && allAtTop) {
    if (!isLoadable) {
      const suggestedReps = repRange.repMax + PROGRESSION.bodyweightRepIncrement;
      return {
        exerciseId: exercise.id,
        action: 'increase-reps',
        suggestedReps,
        rationale: `Every set reached ${repRange.repMax} reps last session. There's no load to add here, so the next step is ${suggestedReps} reps per set.`,
      };
    }

    const increment = LOWER_BODY.has(exercise.primaryGroup)
      ? PROGRESSION.lowerBodyIncrementKg
      : PROGRESSION.upperBodyIncrementKg;
    const suggestedWeightKg = Math.round((lastWeight + increment) * 100) / 100;

    return {
      exerciseId: exercise.id,
      action: 'increase-load',
      suggestedWeightKg,
      rationale: `Every set reached the top of the ${repRange.repMin}–${repRange.repMax} range last session. Try ${suggestedWeightKg} kg and work back up from ${repRange.repMin} reps.`,
    };
  }

  // Check for a run of sessions that fell short of the range.
  const recent = history.slice(-PROGRESSION.deloadAfterMissedSessions);
  const missedRun =
    recent.length === PROGRESSION.deloadAfterMissedSessions &&
    recent.every(({ log }) => log.sets.every((s) => s.reps < repRange.repMin));

  if (missedRun) {
    return {
      exerciseId: exercise.id,
      action: 'hold',
      suggestedWeightKg: isLoadable ? lastWeight : undefined,
      rationale: `The last ${PROGRESSION.deloadAfterMissedSessions} sessions came in under ${repRange.repMin} reps. Holding this load until the range is comfortable is a reasonable next step.`,
    };
  }

  return {
    exerciseId: exercise.id,
    action: 'hold',
    suggestedWeightKg: isLoadable ? lastWeight : undefined,
    rationale: `Keep working within ${repRange.repMin}–${repRange.repMax} reps. Once every set reaches ${repRange.repMax}, it's time to add resistance.`,
  };
}

/* ------------------------------------------------------------------ */
/* Cross-exercise summaries for the dashboard                          */
/* ------------------------------------------------------------------ */

export interface ProgressSummary {
  totalSessions: number;
  sessionsThisWeek: number;
  totalVolumeKg: number;
  /** Percentage change in volume, this 30-day window vs the previous one. */
  volumeTrendPercent: number | null;
  /** Distinct exercises logged at least once. */
  exercisesTrained: number;
  /** Consecutive weeks with at least one completed session. */
  streakWeeks: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Aggregates the whole history for the dashboard readouts. */
export function summarizeProgress(logs: SessionLog[], now = new Date()): ProgressSummary {
  const completed = logs.filter((s) => s.completedAt);
  const startOfWeek = startOfIsoWeek(now);

  let totalVolume = 0;
  let currentWindow = 0;
  let previousWindow = 0;
  const exercises = new Set<string>();

  for (const session of completed) {
    const when = new Date(session.completedAt!);
    const age = now.getTime() - when.getTime();
    let sessionVolume = 0;

    for (const log of session.exercises) {
      if (log.skipped) continue;
      exercises.add(log.exerciseId);
      for (const set of log.sets) sessionVolume += setVolume(set.weightKg, set.reps);
    }

    totalVolume += sessionVolume;
    if (age <= 30 * DAY_MS) currentWindow += sessionVolume;
    else if (age <= 60 * DAY_MS) previousWindow += sessionVolume;
  }

  const volumeTrendPercent =
    previousWindow > 0 ? ((currentWindow - previousWindow) / previousWindow) * 100 : null;

  return {
    totalSessions: completed.length,
    sessionsThisWeek: completed.filter((s) => new Date(s.completedAt!) >= startOfWeek).length,
    totalVolumeKg: totalVolume,
    volumeTrendPercent,
    exercisesTrained: exercises.size,
    streakWeeks: computeStreakWeeks(completed, now),
  };
}

/** Monday 00:00 of the week containing `date`. */
export function startOfIsoWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  // getDay(): 0 = Sunday. Shift so Monday is the first day.
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

/** Consecutive weeks, counting back from this one, with a completed session. */
function computeStreakWeeks(completed: SessionLog[], now: Date): number {
  if (completed.length === 0) return 0;
  const weeks = new Set(
    completed.map((s) => startOfIsoWeek(new Date(s.completedAt!)).getTime())
  );

  let streak = 0;
  const cursor = startOfIsoWeek(now);
  // Allow the streak to start last week if this week has no session yet.
  if (!weeks.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);

  while (weeks.has(cursor.getTime())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
}

/** Personal records across the whole history, best first. */
export function personalRecords(
  logs: SessionLog[]
): Array<{ exerciseId: string; weightKg: number; reps: number; date: string }> {
  const best = new Map<string, { exerciseId: string; weightKg: number; reps: number; date: string }>();

  for (const session of logs) {
    if (!session.completedAt) continue;
    for (const log of session.exercises) {
      if (log.skipped) continue;
      for (const set of log.sets) {
        const current = best.get(log.exerciseId);
        const volume = setVolume(set.weightKg, set.reps);
        const currentVolume = current ? setVolume(current.weightKg, current.reps) : -1;
        if (volume > currentVolume) {
          best.set(log.exerciseId, {
            exerciseId: log.exerciseId,
            weightKg: set.weightKg,
            reps: set.reps,
            date: session.completedAt,
          });
        }
      }
    }
  }

  return [...best.values()].sort(
    (a, b) => setVolume(b.weightKg, b.reps) - setVolume(a.weightKg, a.reps)
  );
}
