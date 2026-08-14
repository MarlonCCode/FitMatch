/**
 * Dataset access layer.
 *
 * Loads the normalized bundle produced by `scripts/build-dataset.mjs` and
 * enriches every record with FitMatch-derived metadata (difficulty, movement
 * pattern, muscle groups, traits).
 *
 * Enrichment is pure and deterministic, so the whole catalogue is computed once
 * at module load and shared. Over 1,324 records this takes single-digit
 * milliseconds.
 */

import raw from './exercises.json';
import type { EnrichedExercise, Exercise, MuscleGroup } from '../types/exercise';
import { classifyDifficulty } from '../algorithm/exerciseDifficulty';
import {
  derivePattern,
  deriveGroups,
  deriveTraits,
  toEquipmentId,
  EQUIPMENT_OPTIONS,
} from '../algorithm/taxonomy';

/** Enriches one dataset record. Exported so tests can build fixtures. */
export function enrich(ex: Exercise): EnrichedExercise {
  const { primary, all } = deriveGroups(ex);
  const equipmentId = toEquipmentId(ex.equipment);
  const pattern = derivePattern(ex, primary);
  const traits = deriveTraits(ex, pattern, equipmentId);
  const difficulty = classifyDifficulty(ex, traits, pattern, equipmentId);

  return {
    ...ex,
    difficulty: difficulty.level,
    difficultyScore: difficulty.score,
    difficultyReasons: difficulty.reasons,
    pattern,
    primaryGroup: primary,
    groups: all,
    traits,
    equipmentId,
    searchText: `${ex.name} ${ex.target} ${ex.equipment} ${ex.bodyPart}`.toLowerCase(),
  };
}

/** The full enriched catalogue, computed once. */
export const EXERCISES: EnrichedExercise[] = (raw as Exercise[]).map(enrich);

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id: string): EnrichedExercise | undefined {
  return BY_ID.get(id);
}

export function getExercises(ids: string[]): EnrichedExercise[] {
  return ids.map((id) => BY_ID.get(id)).filter((e): e is EnrichedExercise => Boolean(e));
}

/* ------------------------------------------------------------------ */
/* Facets — derived from the data so filters can never drift from it   */
/* ------------------------------------------------------------------ */

function distinct<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export const FACETS = {
  bodyParts: distinct(EXERCISES.map((e) => e.bodyPart)).sort(),
  targets: distinct(EXERCISES.map((e) => e.target)).sort(),
  equipmentIds: distinct(EXERCISES.map((e) => e.equipmentId)).sort(),
  muscleGroups: distinct(EXERCISES.map((e) => e.primaryGroup)) as MuscleGroup[],
  patterns: distinct(EXERCISES.map((e) => e.pattern)).sort(),
};

/**
 * Equipment options that actually have exercises behind them, with counts.
 * The onboarding equipment step renders this rather than a hardcoded list.
 */
export const EQUIPMENT_WITH_COUNTS = EQUIPMENT_OPTIONS.map((opt) => ({
  ...opt,
  count: EXERCISES.filter((e) => e.equipmentId === opt.id).length,
})).filter((opt) => opt.count > 0);

/** Media attribution carried by the dataset. Surfaced wherever media renders. */
export const MEDIA_ATTRIBUTION =
  EXERCISES.find((e) => e.attribution)?.attribution ?? '© Gym visual — https://gymvisual.com/';

/** Catalogue size, shown in the UI. */
export const EXERCISE_COUNT = EXERCISES.length;
