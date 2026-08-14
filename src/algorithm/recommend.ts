/**
 * The recommendation engine.
 *
 * Entry point:  recommendExercises(profile, exercises, options) → Recommendation[]
 *
 * Completely independent of React — it takes plain data and returns plain data,
 * so it is unit-tested without rendering anything. It is also fully
 * deterministic: the same profile and the same catalogue always produce the
 * same ordered list. No model, no randomness, no network.
 *
 * Three stages:
 *
 *   1. ELIGIBILITY — remove exercises the user has ruled out. This is the only
 *      place anything is filtered rather than ranked, and every filter traces
 *      back to an explicit user choice (equipment they don't have, exercises
 *      they disliked, movements they asked to avoid).
 *
 *   2. SCORING — every eligible exercise gets a 0–100 score from the six
 *      weighted components in `scoring.ts`.
 *
 *   3. VARIETY SHAPING — the list is assembled greedily, applying a diminishing
 *      penalty to muscle groups and equipment already well represented, so the
 *      top of the list can't collapse into ten variations of one movement.
 */

import type { EnrichedExercise } from '../types/exercise';
import type { UserProfile } from '../types/profile';
import type { Recommendation, ScoredExercise } from '../types/recommendation';
import { PREFERENCE, VARIETY } from './config';
import { EQUIPMENT_SCORING } from './config';
import { bandFor, contradicts, scoreExercise } from './scoring';

export interface RecommendOptions {
  /** How many recommendations to return. */
  limit?: number;
  /**
   * Skip the variety pass. Used when ranking a pre-filtered candidate pool
   * (e.g. picking the single best replacement for one exercise).
   */
  skipVariety?: boolean;
  /** Exercise ids to leave out — already-selected movements, for instance. */
  exclude?: Set<string> | string[];
  /** Restrict to a candidate subset before scoring. */
  filter?: (ex: EnrichedExercise) => boolean;
  /**
   * Include exercises the user lacks equipment for. Off for recommendations;
   * on when browsing the full catalogue, where scores are informational.
   */
  includeUnavailableEquipment?: boolean;
}

/** Why an exercise was left out. Surfaced in the UI's empty states. */
export type IneligibilityReason =
  | 'disliked'
  | 'equipment'
  | 'avoided-movement'
  | 'excluded'
  | 'filtered';

/**
 * Stage 1 — eligibility. Returns null when the exercise is eligible, otherwise
 * the reason it was removed.
 *
 * Note what is NOT here: nothing about age, body weight or body-fat percentage
 * ever removes an exercise. Those values are not consulted by any filter.
 */
export function ineligibility(
  ex: EnrichedExercise,
  profile: UserProfile,
  options: RecommendOptions = {}
): IneligibilityReason | null {
  const exclude = options.exclude instanceof Set ? options.exclude : new Set(options.exclude ?? []);

  if (exclude.has(ex.id)) return 'excluded';
  if (profile.dislikedExerciseIds.includes(ex.id)) return 'disliked';
  if (options.filter && !options.filter(ex)) return 'filtered';

  if (!options.includeUnavailableEquipment) {
    const hasEquipment = profile.equipment.includes(ex.equipmentId);
    if (!hasEquipment && EQUIPMENT_SCORING.unavailable <= EQUIPMENT_SCORING.hardFloor) {
      return 'equipment';
    }
  }

  // "Avoid …" considerations are explicit opt-outs, so they exclude rather
  // than merely down-rank. "Prefer …" considerations only affect ranking.
  for (const c of profile.considerations) {
    if (PREFERENCE.hardExclusions.includes(c) && contradicts(ex, c)) {
      return 'avoided-movement';
    }
  }

  return null;
}

/** Convenience predicate over `ineligibility`. */
export function isEligible(
  ex: EnrichedExercise,
  profile: UserProfile,
  options?: RecommendOptions
): boolean {
  return ineligibility(ex, profile, options) === null;
}

/**
 * Stage 3 — variety shaping.
 *
 * Walks the score-ordered candidates and repeatedly takes the best remaining
 * one after applying a penalty for how often its muscle group and equipment
 * have already been picked. Penalties are capped so a genuinely strong match is
 * never buried; this diversifies the list, it doesn't randomise it.
 */
function applyVariety(scored: ScoredExercise[], limit: number): Recommendation[] {
  const remaining = [...scored];
  const picked: Recommendation[] = [];
  const groupCount = new Map<string, number>();
  const equipmentCount = new Map<string, number>();

  while (picked.length < limit && remaining.length > 0) {
    let bestIndex = 0;
    let bestAdjusted = -Infinity;
    let bestPenalty = 0;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const groupPenalty = Math.min(
        VARIETY.maxPenalty,
        (groupCount.get(candidate.exercise.primaryGroup) ?? 0) * VARIETY.perRepeat
      );
      const equipPenalty = Math.min(
        VARIETY.maxEquipmentPenalty,
        (equipmentCount.get(candidate.exercise.equipmentId) ?? 0) * VARIETY.perEquipmentRepeat
      );
      const penalty = groupPenalty + equipPenalty;
      const adjusted = candidate.score - penalty;

      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIndex = i;
        bestPenalty = penalty;
      }
    }

    const [chosen] = remaining.splice(bestIndex, 1);
    const finalScore = Math.max(0, Math.round(chosen.score - bestPenalty));

    picked.push({
      ...chosen,
      baseScore: chosen.score,
      varietyPenalty: bestPenalty,
      score: finalScore,
      band: bandFor(finalScore),
      reasons:
        bestPenalty > 0
          ? [
              ...chosen.reasons,
              {
                component: 'variety' as const,
                positive: false,
                text: 'Adjusted for variety — similar movements already appear above',
              },
            ]
          : chosen.reasons,
    });

    groupCount.set(
      chosen.exercise.primaryGroup,
      (groupCount.get(chosen.exercise.primaryGroup) ?? 0) + 1
    );
    equipmentCount.set(
      chosen.exercise.equipmentId,
      (equipmentCount.get(chosen.exercise.equipmentId) ?? 0) + 1
    );
  }

  return picked;
}

/**
 * Ranks a catalogue for a profile.
 *
 * @param profile   the user's stated preferences and context
 * @param exercises the catalogue to rank
 * @param options   limits, exclusions and candidate filtering
 */
export function recommendExercises(
  profile: UserProfile,
  exercises: EnrichedExercise[],
  options: RecommendOptions = {}
): Recommendation[] {
  const limit = options.limit ?? 24;

  const eligible = exercises.filter((ex) => ineligibility(ex, profile, options) === null);

  const scored = eligible
    .map((ex) => scoreExercise(ex, profile))
    // Ties are broken by id so the order is stable across runs and machines.
    .sort((a, b) => b.score - a.score || a.exercise.id.localeCompare(b.exercise.id));

  if (options.skipVariety) {
    return scored.slice(0, limit).map((s) => ({ ...s, baseScore: s.score, varietyPenalty: 0 }));
  }

  // Variety shaping only needs to consider a candidate pool a few times the
  // requested size; anything beyond that could never be promoted into the list.
  const pool = scored.slice(0, Math.max(limit * 4, 60));
  return applyVariety(pool, limit);
}

/**
 * Scores a catalogue without filtering on equipment — used by the browse and
 * search views, where the user is exploring rather than being prescribed to.
 */
export function scoreCatalogue(
  profile: UserProfile,
  exercises: EnrichedExercise[]
): ScoredExercise[] {
  return exercises.map((ex) => scoreExercise(ex, profile));
}
