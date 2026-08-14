/**
 * Recommendation result types.
 *
 * Every recommendation carries the full breakdown that produced it. The UI is
 * therefore never in a position where it can only say "recommended for you" —
 * the reasons are part of the data structure, not an afterthought.
 */

import type { ScoreComponent, ScoreTone } from '../algorithm/config';
import type { EnrichedExercise } from './exercise';

/** A single "why" line shown to the user. */
export interface Reason {
  /** Which scoring component produced this line. */
  component: ScoreComponent | 'variety';
  /** User-facing text, e.g. "Matches your muscle-building goal". */
  text: string;
  /** Positive reasons are ticks; negative ones are shown as caveats. */
  positive: boolean;
}

/** Per-component scores, each 0–100 before weighting. */
export type ScoreComponents = Record<ScoreComponent, number>;

export interface ScoredExercise {
  exercise: EnrichedExercise;
  /** Final 0–100 compatibility score. */
  score: number;
  /** Raw 0–100 score per component, before weights are applied. */
  components: ScoreComponents;
  /** Points each component contributed to the final score. */
  contributions: ScoreComponents;
  reasons: Reason[];
  band: { label: string; tone: ScoreTone };
}

/** A recommendation is a scored exercise after list-level variety shaping. */
export interface Recommendation extends ScoredExercise {
  /** Score before the variety adjustment, kept for transparency. */
  baseScore: number;
  /** Penalty applied so a list can't collapse onto one muscle group. */
  varietyPenalty: number;
}
