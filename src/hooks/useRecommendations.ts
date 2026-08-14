/**
 * React bindings for the recommendation engine.
 *
 * These hooks are thin: they memoise calls into `src/algorithm/`, nothing more.
 * All the logic lives in the engine so it can be tested without React.
 */

import { useMemo } from 'react';
import { EXERCISES } from '../data/exercises';
import { recommendExercises, type RecommendOptions } from '../algorithm/recommend';
import { scoreExercise } from '../algorithm/scoring';
import { findAlternatives, findSimilar } from '../algorithm/similarity';
import { summarizeProgress } from '../algorithm/progression';
import { useApp } from '../store/appContext';
import type { EnrichedExercise } from '../types/exercise';
import type { Recommendation, ScoredExercise } from '../types/recommendation';

/** Top recommendations for the active profile. */
export function useRecommendations(options: RecommendOptions = {}): Recommendation[] {
  const { profile } = useApp();
  const { limit, skipVariety, includeUnavailableEquipment } = options;
  const excludeKey = options.exclude ? [...options.exclude].join(',') : '';

  return useMemo(() => {
    if (!profile) return [];
    return recommendExercises(profile, EXERCISES, {
      limit,
      skipVariety,
      includeUnavailableEquipment,
      exclude: excludeKey ? excludeKey.split(',') : undefined,
    });
    // `profile` is replaced wholesale on every change, so it is a sound dep.
  }, [profile, limit, skipVariety, includeUnavailableEquipment, excludeKey]);
}

/** Scores a single exercise against the active profile. */
export function useScore(exercise: EnrichedExercise | undefined): ScoredExercise | null {
  const { profile } = useApp();
  return useMemo(
    () => (profile && exercise ? scoreExercise(exercise, profile) : null),
    [profile, exercise]
  );
}

/** Exercises similar to the given one, by dataset metadata. */
export function useSimilar(exercise: EnrichedExercise | undefined, limit?: number) {
  return useMemo(() => (exercise ? findSimilar(exercise, EXERCISES, limit) : []), [exercise, limit]);
}

/** Alternatives the user can actually perform. */
export function useAlternatives(
  exercise: EnrichedExercise | undefined,
  options: { limit?: number; exclude?: string[] } = {}
) {
  const { profile } = useApp();
  const { limit } = options;
  const excludeKey = options.exclude?.join(',') ?? '';

  return useMemo(() => {
    if (!profile || !exercise) return [];
    return findAlternatives(exercise, profile, EXERCISES, {
      limit,
      exclude: excludeKey ? excludeKey.split(',') : undefined,
    });
  }, [profile, exercise, limit, excludeKey]);
}

/** Aggregated training history for the dashboard and progress page. */
export function useProgressSummary() {
  const { logs } = useApp();
  return useMemo(() => summarizeProgress(logs), [logs]);
}
