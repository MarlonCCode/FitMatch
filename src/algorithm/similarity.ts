/**
 * Exercise similarity and alternatives.
 *
 * Similarity is computed purely from dataset metadata plus FitMatch's derived
 * pattern and difficulty. Alternatives are always real exercises drawn from the
 * catalogue — FitMatch never invents a movement to fill a gap.
 *
 * Two related but distinct questions:
 *
 *   findSimilar(ex, catalogue)          "what else is like this?"
 *   findAlternatives(ex, profile, cat)  "what can I do instead, with my gear?"
 */

import type { EnrichedExercise } from '../types/exercise';
import type { UserProfile } from '../types/profile';
import { ALTERNATIVE_COUNT, SIMILAR_COUNT, SIMILARITY_WEIGHTS as W } from './config';
import { EQUIPMENT_SUBSTITUTES } from './taxonomy';
import { isEligible } from './recommend';
import { scoreExercise } from './scoring';

/**
 * Scores how similar two exercises are, 0 upward.
 *
 *   + sameTarget              same primary target muscle
 *   + samePattern             same movement pattern
 *   + sameBodyPart            same upstream body part
 *   + sharedSecondaryMuscle   per shared secondary muscle (capped)
 *   + sameEquipment           same implement
 *   + sameDifficulty          same difficulty tier
 *   − difficultyDistance      per point of difficulty-score distance
 */
export function similarityScore(a: EnrichedExercise, b: EnrichedExercise): number {
  if (a.id === b.id) return -Infinity;

  let score = 0;
  if (a.target === b.target) score += W.sameTarget;
  if (a.pattern === b.pattern) score += W.samePattern;
  if (a.bodyPart === b.bodyPart) score += W.sameBodyPart;

  const shared = a.secondaryMuscles.filter((m) => b.secondaryMuscles.includes(m)).length;
  score += Math.min(shared, W.maxSharedSecondary) * W.sharedSecondaryMuscle;

  if (a.equipmentId === b.equipmentId) score += W.sameEquipment;
  if (a.difficulty === b.difficulty) score += W.sameDifficulty;
  score -= Math.abs(a.difficultyScore - b.difficultyScore) * W.difficultyDistance;

  return score;
}

/** The most similar exercises in the catalogue, best first. */
export function findSimilar(
  ex: EnrichedExercise,
  catalogue: EnrichedExercise[],
  limit = SIMILAR_COUNT
): EnrichedExercise[] {
  return catalogue
    .map((candidate) => ({ candidate, score: similarityScore(ex, candidate) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id))
    .slice(0, limit)
    .map((r) => r.candidate);
}

/**
 * Finds exercises the user can actually perform that train the same thing.
 *
 * Used in two places:
 *   - the detail page, when the user lacks the required equipment
 *   - workout mode, when the user asks to replace an exercise
 *
 * Candidates must be eligible for the profile (equipment available, not
 * disliked, not an avoided movement type). They are ranked by a blend of
 * similarity to the original and their own compatibility score, so a
 * replacement is both a like-for-like swap and a good match in its own right.
 */
export function findAlternatives(
  ex: EnrichedExercise,
  profile: UserProfile,
  catalogue: EnrichedExercise[],
  options: { limit?: number; exclude?: string[] } = {}
): Array<{ exercise: EnrichedExercise; score: number; similarity: number }> {
  const limit = options.limit ?? ALTERNATIVE_COUNT;
  const exclude = new Set([ex.id, ...(options.exclude ?? [])]);

  // Prefer equipment that genuinely substitutes for the original, but don't
  // require it — a bodyweight stand-in for a barbell movement is still valid.
  const preferredEquipment = new Set([
    ex.equipmentId,
    ...(EQUIPMENT_SUBSTITUTES[ex.equipmentId] ?? []),
  ]);

  return catalogue
    .filter((c) => !exclude.has(c.id) && isEligible(c, profile))
    .map((candidate) => {
      const similarity = similarityScore(ex, candidate);
      const compatibility = scoreExercise(candidate, profile).score;
      // Equal weighting: the swap must resemble what it replaces AND suit the
      // user. A same-pattern bonus keeps the session's balance intact.
      const equipmentBonus = preferredEquipment.has(candidate.equipmentId) ? W.sameEquipment : 0;
      return {
        exercise: candidate,
        score: compatibility,
        similarity: similarity + equipmentBonus,
      };
    })
    .filter((r) => r.similarity > 0)
    .sort(
      (a, b) =>
        b.similarity + b.score - (a.similarity + a.score) ||
        a.exercise.id.localeCompare(b.exercise.id)
    )
    .slice(0, limit);
}
