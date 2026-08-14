/**
 * Workout time estimation.
 *
 * Every assumption lives in `TIME_MODEL` in config.ts, so the model can be
 * retuned in one place. The estimate accounts for three things:
 *
 *   working time   sets × average reps × seconds-per-rep
 *                  (or the prescribed duration, for cardio)
 *   rest           (sets − 1) × the rest interval for the training intent
 *   transition     setup and changeover, driven by the equipment's overhead
 *
 * Plus an optional warm-up block for the session as a whole.
 *
 * These are planning estimates for programme construction. Real sessions vary
 * with how the individual trains, and FitMatch presents them as estimates.
 */

import type { EnrichedExercise } from '../types/exercise';
import type { Goal } from '../types/profile';
import type { PlannedExercise } from '../types/workout';
import { ISOLATION_SET_ADJUST, MIN_SETS, PRESCRIPTION, TIME_MODEL } from './config';
import { equipmentSetup } from './taxonomy';

/** Seconds of setup/changeover implied by an exercise's equipment. */
export function transitionSeconds(ex: EnrichedExercise): number {
  return TIME_MODEL.transitionSeconds[equipmentSetup(ex.equipmentId)];
}

/**
 * Builds the set/rep prescription for an exercise under a given goal.
 * Isolation work gets one fewer set than the compound movements it supports.
 */
export function prescribe(
  ex: EnrichedExercise,
  goal: Goal
): { sets: number; repMin: number; repMax: number; restSeconds: number; durationSeconds?: number } {
  const base = PRESCRIPTION[goal];
  const restSeconds = TIME_MODEL.restSeconds[base.rest];

  // Cardio entries are prescribed as time, not reps — the dataset's cardio
  // records are continuous movements rather than countable sets.
  if (ex.pattern === 'cardio') {
    return {
      sets: 1,
      repMin: 0,
      repMax: 0,
      restSeconds: TIME_MODEL.restSeconds.cardio,
      durationSeconds: TIME_MODEL.defaultCardioMinutes * 60,
    };
  }

  const sets = Math.max(MIN_SETS, base.sets + (ex.traits.compound ? 0 : ISOLATION_SET_ADJUST));
  return { sets, repMin: base.repMin, repMax: base.repMax, restSeconds };
}

/** Estimated wall-clock seconds for one prescribed exercise. */
export function estimateExerciseSeconds(
  ex: EnrichedExercise,
  p: { sets: number; repMin: number; repMax: number; restSeconds: number; durationSeconds?: number }
): number {
  const transition = transitionSeconds(ex);

  if (p.durationSeconds) {
    return transition + p.durationSeconds;
  }

  const avgReps = (p.repMin + p.repMax) / 2;
  const working = p.sets * avgReps * TIME_MODEL.secondsPerRep;
  // Rest happens between sets, not after the last one — the transition to the
  // next exercise covers that gap.
  const resting = Math.max(0, p.sets - 1) * p.restSeconds;

  return transition + working + resting;
}

/** Total estimated minutes for a list of planned exercises. */
export function estimateSessionMinutes(planned: PlannedExercise[], includeWarmup: boolean): number {
  const seconds = planned.reduce((sum, p) => sum + p.estimatedSeconds, 0);
  const warmup = includeWarmup ? TIME_MODEL.warmupMinutes * 60 : 0;
  return Math.round((seconds + warmup) / 60);
}

/**
 * The working-time budget available for exercises, in seconds, once the warm-up
 * is set aside and the fill target applied.
 */
export function sessionBudgetSeconds(sessionMinutes: number, includeWarmup: boolean): number {
  const warmup = includeWarmup ? TIME_MODEL.warmupMinutes : 0;
  return Math.max(0, (sessionMinutes - warmup) * 60 * TIME_MODEL.fillTarget);
}
