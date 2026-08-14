/**
 * Component scoring — the six factors behind every FitMatch score.
 *
 *   Final = Goal×30 + Equipment×20 + Experience×15
 *         + MuscleRelevance×15 + Accessibility×10 + Preference×10
 *
 * Each scorer returns a 0–100 value plus the reasons that produced it. All
 * weights and constants come from `config.ts`; this module contains no magic
 * numbers. Every function is pure and independently testable.
 *
 * This module has no React dependency and never touches the network.
 */

import type { EnrichedExercise } from '../types/exercise';
import type { Goal, MovementConsideration, UserProfile } from '../types/profile';
import type { Reason, ScoreComponents, ScoredExercise } from '../types/recommendation';
import {
  ACCESSIBILITY,
  EQUIPMENT_SCORING,
  EXPERIENCE_MATRIX,
  GOAL_RULES,
  MUSCLE_RELEVANCE,
  PREFERENCE,
  SCORE_BANDS,
  SCORE_WEIGHTS,
} from './config';
import { DIFFICULTY_LABELS } from './exerciseDifficulty';
import {
  equipmentAvailableAt,
  equipmentLabel,
  equipmentSetup,
  MUSCLE_GROUP_LABELS,
} from './taxonomy';
import { displayName } from '../utils/format';

const clamp100 = (v: number) => Math.min(100, Math.max(0, v));

/* ================================================================== */
/* 1. Goal score                                                      */
/* ================================================================== */

/**
 * Scores how well an exercise serves a single goal, using the trait bonuses
 * declared in `GOAL_RULES`. Deterministic and additive:
 *
 *   score = base + Σ (bonus for each trait the exercise has)
 *                + pattern bonus for its movement pattern
 *
 * These are exercise-selection heuristics. They make no claim about
 * physiological outcomes, and nothing here targets fat loss in a body region.
 */
export function scoreForGoal(ex: EnrichedExercise, goal: Goal): number {
  const rule = GOAL_RULES[goal];
  const b = rule.bonus;
  let score = rule.base;

  if (ex.traits.compound) score += b.compound ?? 0;
  else score += b.isolation ?? 0;

  if (ex.pattern === 'cardio') score += b.cardio ?? 0;
  if (ex.traits.continuous) score += b.continuous ?? 0;
  if (ex.traits.loadable) score += b.loadable ?? 0;
  if (ex.traits.mobility) score += b.mobility ?? 0;
  if (ex.traits.unilateral) score += b.unilateral ?? 0;
  // "Full body" here means the dataset credits the movement with reaching three
  // or more distinct coarse muscle groups.
  if (ex.groups.length >= 3) score += b.fullBody ?? 0;

  score += b.patterns?.[ex.pattern] ?? 0;

  return clamp100(score);
}

/**
 * Blends the primary and secondary goal scores using the user's own weighting.
 * A user who set "Muscle Building 70 / Fat Loss 30" gets exactly that mix.
 */
export function scoreGoal(ex: EnrichedExercise, profile: UserProfile): { score: number; reasons: Reason[] } {
  const { primary, secondary, primaryWeight } = profile.goals;
  const reasons: Reason[] = [];

  const primaryScore = scoreForGoal(ex, primary);
  const wPrimary = secondary ? primaryWeight / 100 : 1;
  const secondaryScore = secondary ? scoreForGoal(ex, secondary) : 0;
  const wSecondary = secondary ? 1 - wPrimary : 0;

  const score = clamp100(primaryScore * wPrimary + secondaryScore * wSecondary);

  const primaryLabel = GOAL_RULES[primary].label.toLowerCase();
  if (primaryScore >= 75) {
    reasons.push({ component: 'goal', positive: true, text: `Strong match for your ${primaryLabel} goal` });
  } else if (primaryScore >= 55) {
    reasons.push({ component: 'goal', positive: true, text: `Supports your ${primaryLabel} goal` });
  } else if (primaryScore < 35) {
    reasons.push({
      component: 'goal',
      positive: false,
      text: `Less directly aligned with ${primaryLabel}`,
    });
  }

  if (secondary && secondaryScore >= 70 && wSecondary > 0) {
    reasons.push({
      component: 'goal',
      positive: true,
      text: `Also serves your secondary ${GOAL_RULES[secondary].label.toLowerCase()} goal`,
    });
  }

  return { score, reasons };
}

/* ================================================================== */
/* 2. Equipment score                                                 */
/* ================================================================== */

/**
 * Binary by design — the dataset assigns exactly one required implement per
 * exercise, so partial credit would be fiction. Exercises the user can't equip
 * are excluded upstream in `recommend.ts`; alternatives are offered instead.
 */
export function scoreEquipment(
  ex: EnrichedExercise,
  profile: UserProfile
): { score: number; reasons: Reason[] } {
  const available = profile.equipment.includes(ex.equipmentId);
  const label = equipmentLabel(ex.equipmentId);

  if (available) {
    return {
      score: EQUIPMENT_SCORING.available,
      reasons: [
        {
          component: 'equipment',
          positive: true,
          text:
            ex.equipmentId === 'bodyweight'
              ? 'Needs no equipment at all'
              : `You have the required equipment (${label.toLowerCase()})`,
        },
      ],
    };
  }

  return {
    score: EQUIPMENT_SCORING.unavailable,
    reasons: [
      { component: 'equipment', positive: false, text: `Requires ${label.toLowerCase()}, which you haven't selected` },
    ],
  };
}

/* ================================================================== */
/* 3. Experience score                                                */
/* ================================================================== */

/**
 * Matches the exercise's derived difficulty tier against the user's stated
 * training experience via `EXPERIENCE_MATRIX`.
 *
 * Nothing is ever forbidden: an advanced movement simply ranks lower for a
 * beginner. The wording reflects the demand of the exercise, never a judgement
 * about the person.
 */
export function scoreExperience(
  ex: EnrichedExercise,
  profile: UserProfile
): { score: number; reasons: Reason[] } {
  const score = EXPERIENCE_MATRIX[profile.experience][ex.difficulty];
  const reasons: Reason[] = [];

  if (score >= 85) {
    reasons.push({
      component: 'experience',
      positive: true,
      text: `Suitable for your ${profile.experience} experience level`,
    });
  } else if (score <= 30) {
    reasons.push({
      component: 'experience',
      positive: false,
      text: `Rated ${DIFFICULTY_LABELS[ex.difficulty].toLowerCase()} — a higher movement demand than your current level`,
    });
  } else if (ex.difficulty === 'beginner' && profile.experience === 'advanced') {
    reasons.push({
      component: 'experience',
      positive: false,
      text: 'A foundational movement — useful, but below your current level',
    });
  }

  return { score, reasons };
}

/* ================================================================== */
/* 4. Muscle relevance                                                */
/* ================================================================== */

/**
 * Rewards exercises that reach the muscle groups the user chose to prioritise.
 * With no priorities selected every exercise is neutral, so this component
 * stops influencing the ranking rather than distorting it.
 */
export function scoreMuscleRelevance(
  ex: EnrichedExercise,
  profile: UserProfile
): { score: number; reasons: Reason[] } {
  const priorities = profile.priorityMuscles;
  if (priorities.length === 0) {
    return { score: MUSCLE_RELEVANCE.neutral, reasons: [] };
  }

  const primaryHit = priorities.includes(ex.primaryGroup);
  const secondaryHits = ex.groups.filter((g, i) => i > 0 && priorities.includes(g));

  if (primaryHit) {
    const extra = secondaryHits.length;
    const score = clamp100(MUSCLE_RELEVANCE.primaryHit + extra * MUSCLE_RELEVANCE.multiHitBonus);
    return {
      score,
      reasons: [
        {
          component: 'muscleRelevance',
          positive: true,
          text: `Directly targets ${MUSCLE_GROUP_LABELS[ex.primaryGroup].toLowerCase()}, one of your priorities`,
        },
      ],
    };
  }

  if (secondaryHits.length > 0) {
    const score = clamp100(
      MUSCLE_RELEVANCE.secondaryHit + (secondaryHits.length - 1) * MUSCLE_RELEVANCE.multiHitBonus
    );
    return {
      score,
      reasons: [
        {
          component: 'muscleRelevance',
          positive: true,
          text: `Also works ${secondaryHits.map((g) => MUSCLE_GROUP_LABELS[g].toLowerCase()).join(' and ')}`,
        },
      ],
    };
  }

  return {
    score: MUSCLE_RELEVANCE.miss,
    reasons: [
      {
        component: 'muscleRelevance',
        positive: false,
        text: "Doesn't cover the muscle groups you prioritised",
      },
    ],
  };
}

/* ================================================================== */
/* 5. Accessibility                                                   */
/* ================================================================== */

/**
 * How readily this exercise fits the user's practical context: where they
 * train, how long they have, and how active they currently are.
 *
 * IMPORTANT: body weight and body-fat percentage are deliberately absent from
 * this calculation and from every other component. No physical measurement the
 * user enters can reduce an exercise's score. See README "Safety and framing".
 */
export function scoreAccessibility(
  ex: EnrichedExercise,
  profile: UserProfile
): { score: number; reasons: Reason[] } {
  let score = ACCESSIBILITY.base;
  const reasons: Reason[] = [];
  const setup = equipmentSetup(ex.equipmentId);

  if (!equipmentAvailableAt(ex.equipmentId, profile.location)) {
    const penalty = ACCESSIBILITY.locationPenalty[profile.location] ?? 0;
    score -= penalty;
    if (penalty > 0) {
      reasons.push({
        component: 'accessibility',
        positive: false,
        text: `Needs equipment that's uncommon when training at ${profile.location}`,
      });
    }
  }

  if (setup === 'none') {
    score += ACCESSIBILITY.noSetupBonus;
    reasons.push({ component: 'accessibility', positive: true, text: 'No setup required — quick to start' });
  }

  if (profile.sessionMinutes <= ACCESSIBILITY.shortSessionMinutes && setup === 'heavy') {
    score -= ACCESSIBILITY.shortSessionSetupPenalty;
    reasons.push({
      component: 'accessibility',
      positive: false,
      text: `Setup time is significant for a ${profile.sessionMinutes}-minute session`,
    });
  }

  // A gentle nudge for someone who described their current routine as mostly
  // sedentary. It reorders suggestions; it never removes anything, and it is
  // not a statement about health.
  if (
    profile.activityLevel === 'sedentary' &&
    ex.difficultyScore >= ACCESSIBILITY.sedentaryDifficultyThreshold
  ) {
    score -= ACCESSIBILITY.sedentaryHighDifficultyPenalty;
    reasons.push({
      component: 'accessibility',
      positive: false,
      text: 'A high movement demand relative to your current training routine',
    });
  }

  return { score: clamp100(score), reasons };
}

/* ================================================================== */
/* 6. Preference                                                      */
/* ================================================================== */

/** Does this exercise contradict the given movement consideration? */
export function contradicts(ex: EnrichedExercise, consideration: MovementConsideration): boolean {
  switch (consideration) {
    case 'avoid-jumping':
      return ex.traits.jumping;
    case 'avoid-high-impact':
    case 'prefer-low-impact':
      return ex.traits.highImpact;
    case 'avoid-overhead':
      return ex.traits.overhead;
    case 'prefer-low-complexity':
      return ex.difficulty === 'advanced';
    case 'prefer-seated':
      return ex.traits.standing && !ex.traits.seated;
    case 'prefer-standing':
      return ex.traits.seated && !ex.traits.standing;
    default:
      return false;
  }
}

/** Does this exercise actively satisfy the given consideration? */
function satisfies(ex: EnrichedExercise, consideration: MovementConsideration): boolean {
  switch (consideration) {
    case 'prefer-low-impact':
      return !ex.traits.highImpact && !ex.traits.jumping;
    case 'prefer-low-complexity':
      return ex.difficulty === 'beginner';
    case 'prefer-seated':
      return ex.traits.seated;
    case 'prefer-standing':
      return ex.traits.standing;
    default:
      return false;
  }
}

const CONSIDERATION_TEXT: Record<MovementConsideration, string> = {
  'prefer-low-impact': 'lower-impact',
  'prefer-low-complexity': 'lower-complexity',
  'avoid-jumping': 'jumping-free',
  'avoid-overhead': 'overhead-free',
  'avoid-high-impact': 'low-impact',
  'prefer-seated': 'seated',
  'prefer-standing': 'standing',
};

/**
 * Scores the exercise against the user's stated movement preferences and
 * dislikes. "Avoid" considerations are handled as hard exclusions in
 * `recommend.ts`; the penalties here shape the ranking of everything that
 * survives that filter.
 */
export function scorePreference(
  ex: EnrichedExercise,
  profile: UserProfile
): { score: number; reasons: Reason[] } {
  let score = PREFERENCE.base;
  const reasons: Reason[] = [];

  for (const c of profile.considerations) {
    if (contradicts(ex, c)) {
      score -= PREFERENCE.considerationPenalty[c];
      reasons.push({
        component: 'preference',
        positive: false,
        text: `You preferred ${CONSIDERATION_TEXT[c]} movements`,
      });
    } else if (satisfies(ex, c)) {
      score += PREFERENCE.considerationBonus[c];
      const bonus = PREFERENCE.considerationBonus[c];
      if (bonus > 0) {
        reasons.push({
          component: 'preference',
          positive: true,
          text: `Matches your preference for ${CONSIDERATION_TEXT[c]} movements`,
        });
      }
    }
  }

  return { score: clamp100(score), reasons };
}

/* ================================================================== */
/* Composition                                                        */
/* ================================================================== */

export function bandFor(score: number) {
  const band = SCORE_BANDS.find((b) => score >= b.min) ?? SCORE_BANDS[SCORE_BANDS.length - 1];
  return { label: band.label, tone: band.tone };
}

/**
 * Scores one exercise against one profile. This is the function every other
 * part of FitMatch ultimately calls — recommendations, workout generation and
 * exercise replacement all rank with exactly the same logic.
 */
export function scoreExercise(ex: EnrichedExercise, profile: UserProfile): ScoredExercise {
  const goal = scoreGoal(ex, profile);
  const equipment = scoreEquipment(ex, profile);
  const experience = scoreExperience(ex, profile);
  const muscle = scoreMuscleRelevance(ex, profile);
  const accessibility = scoreAccessibility(ex, profile);
  const preference = scorePreference(ex, profile);

  const components: ScoreComponents = {
    goal: goal.score,
    equipment: equipment.score,
    experience: experience.score,
    muscleRelevance: muscle.score,
    accessibility: accessibility.score,
    preference: preference.score,
  };

  const contributions = {} as ScoreComponents;
  let total = 0;
  for (const key of Object.keys(components) as (keyof ScoreComponents)[]) {
    const contribution = components[key] * SCORE_WEIGHTS[key];
    contributions[key] = Math.round(contribution * 10) / 10;
    total += contribution;
  }

  const score = Math.round(clamp100(total));

  // Positive reasons first so the card's "why" list leads with what matched.
  const reasons = [
    ...goal.reasons,
    ...equipment.reasons,
    ...experience.reasons,
    ...muscle.reasons,
    ...accessibility.reasons,
    ...preference.reasons,
  ].sort((a, b) => Number(b.positive) - Number(a.positive));

  return { exercise: ex, score, components, contributions, reasons, band: bandFor(score) };
}

/** Convenience for tests and debugging: a one-line explanation of a score. */
export function explain(scored: ScoredExercise): string {
  const parts = (Object.keys(scored.components) as (keyof ScoreComponents)[])
    .map((k) => `${k}=${scored.components[k]}`)
    .join(' ');
  return `${displayName(scored.exercise.name)} → ${scored.score} (${parts})`;
}
