/**
 * Exercise difficulty classification.
 *
 * The upstream dataset has no difficulty field, so FitMatch derives one. This
 * module is the single place that happens, and every rule is documented and
 * returns a human-readable reason string alongside its numeric effect — so the
 * UI can always answer "why is this rated advanced?".
 *
 * ── The rules ──────────────────────────────────────────────────────────
 *
 * Difficulty is a 1–10 score, built additively:
 *
 *   score = equipmentBase(equipment)
 *         + Σ modifiers that apply
 *         + stepCountAdjustment(instruction step count)
 *
 * 1. EQUIPMENT BASE — how much coordination the implement itself demands.
 *    A leverage machine fixes the movement path (2.5); a barbell requires the
 *    lifter to stabilise the bar in every plane (5.5); an olympic barbell
 *    implies loaded technical lifting (6.5). Table: `DIFFICULTY.equipmentBase`.
 *
 * 2. MODIFIERS — characteristics that raise or lower the demand:
 *      +3.5  elite skill      name names a high-skill calisthenic
 *                             (muscle-up, planche, front lever, pistol…)
 *      +2.5  bodyweight str.  the load IS the body (pull-up, dip, pistol) and
 *                             no assistance/machine is involved
 *      +2.0  explosive        olympic/ballistic lift (snatch, clean, jerk, swing)
 *      +1.5  plyometric       a jump and a landing to absorb
 *      +1.0  unilateral       one side loaded at a time — more balance demand
 *      +1.0  unstable surface stability ball, bosu, suspension
 *      +0.5  overhead         load travels above the head
 *      +0.5  compound         multiple joints coordinating
 *      -0.5  isolation        one joint, simpler to learn
 *      -0.5  supported        seated or lying: base of support is provided
 *      -1.0  machine-guided   the path is fixed for you
 *      -1.5  mobility         range-of-motion work, low load
 *
 * 3. STEP COUNT — a dataset-derived complexity hint. Exercises the dataset
 *    describes in ≤4 steps trend simpler (−0.5); those needing ≥7 steps trend
 *    more involved (+0.5). Deliberately a small effect: it is corroborating
 *    evidence, not a verdict.
 *
 * The score is clamped to 1–10, then bucketed:
 *    ≤ 4  beginner      ≤ 7  intermediate      > 7  advanced
 *
 * ── What difficulty is NOT ─────────────────────────────────────────────
 *
 * Difficulty describes the exercise, never the person. It is not derived from
 * and never combined with age, body weight or body-fat percentage. A high
 * difficulty rating lowers an exercise's ranking for a less experienced user;
 * it never marks anyone as unable to perform it.
 */

import type { DifficultyLevel, Exercise, MovementPattern, MovementTraits } from '../types/exercise';
import { DIFFICULTY } from './config';
import { TAXONOMY_KEYWORDS as K, keywordMatch as has } from './taxonomy';

export interface DifficultyResult {
  level: DifficultyLevel;
  /** Continuous 1–10 score behind the tier. */
  score: number;
  /** One entry per rule that fired, in application order. */
  reasons: string[];
}

/** Equipment ids whose movement path is machine-guided. */
const GUIDED_EQUIPMENT = new Set(['machine', 'smith', 'cardio-machine']);

/** Equipment ids that place the user on an unstable base. */
const UNSTABLE_EQUIPMENT = new Set(['stability-ball']);

/**
 * Raw upstream equipment values where the resistance is the user's own body.
 * `assisted` is deliberately absent: assistance is what makes those variants
 * accessible, so they must not receive the bodyweight-strength surcharge.
 */
const BODYWEIGHT_LOAD_EQUIPMENT = new Set(['body weight', 'weighted']);

/**
 * Classifies an exercise. Pure function of the dataset record plus the traits
 * and pattern derived in `taxonomy.ts`.
 */
export function classifyDifficulty(
  ex: Exercise,
  traits: MovementTraits,
  pattern: MovementPattern,
  equipmentId: string
): DifficultyResult {
  const name = ex.name.toLowerCase();
  const reasons: string[] = [];

  // 1. Base from equipment. Recorded as a reason so the rating is explainable
  // from its starting point, not just from the adjustments.
  const known = ex.equipment in DIFFICULTY.equipmentBase;
  const base = known ? DIFFICULTY.equipmentBase[ex.equipment] : DIFFICULTY.defaultBase;
  let score = base;
  reasons.push(
    known
      ? `Starts at ${base}/10 for the coordination ${ex.equipment} demands`
      : `Starts at the default ${base}/10 — "${ex.equipment}" is not in the equipment table`
  );

  // 2. Modifiers.
  const m = DIFFICULTY.modifiers;

  if (has(name, K.eliteSkill)) {
    score += m.eliteSkill;
    reasons.push('High-skill movement requiring significant strength and control');
  }
  if (has(name, K.explosive)) {
    score += m.explosive;
    reasons.push('Explosive or Olympic-style lift with a technical demand');
  }
  // The load here is the body itself, so the equipment base under-states the
  // demand. Assisted and machine variants are excluded — that is the whole
  // point of those variants.
  if (has(name, K.bodyweightStrength) && BODYWEIGHT_LOAD_EQUIPMENT.has(ex.equipment)) {
    score += m.bodyweightStrength;
    reasons.push('Requires supporting or moving your full body weight');
  }
  if (traits.jumping) {
    score += m.plyometric;
    reasons.push('Involves a jump and landing');
  }
  if (traits.unilateral) {
    score += m.unilateral;
    reasons.push('Loads one side at a time, so balance demand is higher');
  }
  if (UNSTABLE_EQUIPMENT.has(equipmentId) || has(name, K.unstable)) {
    score += m.unstableSurface;
    reasons.push('Performed on an unstable surface');
  }
  if (traits.overhead) {
    score += m.overhead;
    reasons.push('Load travels overhead');
  }
  if (GUIDED_EQUIPMENT.has(equipmentId)) {
    score += m.machineGuided;
    reasons.push('Machine-guided path reduces the stabilisation required');
  }
  if (traits.seated || traits.floor) {
    score += m.supported;
    reasons.push('Seated or supported position provides a stable base');
  }
  if (pattern === 'mobility') {
    score += m.mobility;
    reasons.push('Range-of-motion work performed at low load');
  }
  if (traits.compound) {
    score += m.compound;
    reasons.push('Compound movement coordinating multiple joints');
  } else {
    score += m.isolation;
    reasons.push('Single-joint isolation movement');
  }

  // 3. Instruction step count as a corroborating complexity signal.
  const steps = ex.instructions.length;
  if (steps > 0) {
    if (steps <= DIFFICULTY.stepCount.simpleAtOrBelow) {
      score += DIFFICULTY.stepCount.simpleAdjust;
      reasons.push(`Described in ${steps} steps, indicating a simple movement`);
    } else if (steps >= DIFFICULTY.stepCount.complexAtOrAbove) {
      score += DIFFICULTY.stepCount.complexAdjust;
      reasons.push(`Described in ${steps} steps, indicating a more involved movement`);
    }
  }

  score = clamp(score, DIFFICULTY.min, DIFFICULTY.max);
  // Guard against float drift so the value is stable and comparable.
  score = Math.round(score * 100) / 100;

  return { level: toLevel(score), score, reasons };
}

/** Buckets a 1–10 difficulty score into a tier. */
export function toLevel(score: number): DifficultyLevel {
  if (score <= DIFFICULTY.tiers.beginner) return 'beginner';
  if (score <= DIFFICULTY.tiers.intermediate) return 'intermediate';
  return 'advanced';
}

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** Order used by filter controls. */
export const DIFFICULTY_ORDER: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
