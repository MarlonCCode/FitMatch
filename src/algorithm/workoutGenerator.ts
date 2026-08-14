/**
 * Workout generation.
 *
 * Builds a weekly plan, and each session within it, from the same scoring
 * engine that powers recommendations — so a workout is never a different
 * opinion from the recommendations list, just a time-boxed and balanced
 * selection from it.
 *
 * ── Balance rules (all configurable in BALANCE) ────────────────────────
 *
 * A session is assembled under constraints that prevent the classic failure
 * modes of naive "top N by score" generation:
 *
 *  R1 COVERAGE FIRST   Each focus declares an ordered list of movement
 *                      patterns it should cover. The generator fills those
 *                      slots before adding anything else, so a full-body
 *                      session gets a push, a pull, a knee-dominant, a
 *                      hip-dominant and a core movement before it considers a
 *                      second bicep exercise.
 *
 *  R2 MUSCLE CAP       At most `maxPerMuscleGroup` exercises may share one
 *                      primary muscle group. This is what stops "6 chest
 *                      exercises and no back".
 *
 *  R3 PATTERN CAP      At most `maxPerPattern` exercises may share one
 *                      movement pattern, so a session can't be three near
 *                      identical presses.
 *
 *  R4 PUSH/PULL GUARD  Once a session holds `pushPullMinimum` push movements
 *                      it must include a pull before adding another push, and
 *                      vice versa.
 *
 *  R5 NO DUPLICATES    An exercise appears at most once per session, and the
 *                      generator avoids repeating exercises across the week
 *                      where the catalogue allows.
 *
 *  R6 ORDERING         Compound movements are placed before isolation work,
 *                      and no two consecutive exercises share a pattern.
 *
 *  R7 TIME BOUND       Exercises are added only while the running estimate
 *                      fits the user's session length. The finished session
 *                      never exceeds the requested duration.
 *
 *  R8 EQUIPMENT        A capped, escalating penalty is applied to implements
 *     VARIETY          already used in the session. Without it a full-gym
 *                      hypertrophy profile yields eight barbell movements,
 *                      since barbell work scores highest and nothing else
 *                      breaks the tie.
 *
 * Generation is deterministic: the same profile always produces the same plan.
 * Variation across the week comes from excluding already-used exercises, not
 * from randomness.
 */

import type { EnrichedExercise, MovementPattern, MuscleGroup } from '../types/exercise';
import type { UserProfile } from '../types/profile';
import type { PlannedExercise, SessionFocus, WorkoutPlan, WorkoutSession } from '../types/workout';
import { BALANCE, SPLITS, TIME_MODEL, VARIETY } from './config';
import { estimateExerciseSeconds, estimateSessionMinutes, prescribe, sessionBudgetSeconds } from './duration';
import { isEligible } from './recommend';
import { scoreExercise } from './scoring';
import { PULL_PATTERNS, PUSH_PATTERNS, MUSCLE_GROUP_LABELS } from './taxonomy';

/* ------------------------------------------------------------------ */
/* Focus definitions                                                  */
/* ------------------------------------------------------------------ */

interface FocusSpec {
  title: string;
  /** Muscle groups this session may draw from. Empty means "any". */
  groups: MuscleGroup[];
  /** Patterns to cover, in priority order (rule R1). */
  coverage: MovementPattern[];
}

const FOCUS: Record<SessionFocus, FocusSpec> = {
  'full-body': {
    title: 'Full Body',
    groups: [],
    coverage: BALANCE.fullBodyCoverage,
  },
  upper: {
    title: 'Upper Body',
    groups: ['chest', 'back', 'shoulders', 'arms'],
    coverage: ['horizontal-push', 'horizontal-pull', 'vertical-push', 'vertical-pull', 'isolation-upper'],
  },
  lower: {
    title: 'Lower Body',
    groups: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'core'],
    coverage: ['knee-dominant', 'hip-dominant', 'isolation-lower', 'core'],
  },
  push: {
    title: 'Push',
    groups: ['chest', 'shoulders', 'arms'],
    coverage: ['horizontal-push', 'vertical-push', 'isolation-upper'],
  },
  pull: {
    title: 'Pull',
    groups: ['back', 'arms'],
    coverage: ['vertical-pull', 'horizontal-pull', 'isolation-upper'],
  },
  legs: {
    title: 'Legs',
    groups: ['quadriceps', 'hamstrings', 'glutes', 'calves'],
    coverage: ['knee-dominant', 'hip-dominant', 'isolation-lower'],
  },
  mobility: {
    title: 'Mobility & Core',
    groups: [],
    coverage: ['mobility', 'core', 'mobility'],
  },
};

const DAY_LABELS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Candidate pool size for the fill pass. See the note at its use site. */
const FILL_POOL_SIZE = 80;

/** Goals for which a session ends with a cardiovascular component. */
const CARDIO_FINISHER_GOALS = new Set(['fat-loss', 'cardio', 'endurance']);

/* ------------------------------------------------------------------ */
/* Balance checks                                                     */
/* ------------------------------------------------------------------ */

interface SessionState {
  chosen: EnrichedExercise[];
  groupCount: Map<MuscleGroup, number>;
  patternCount: Map<MovementPattern, number>;
}

function newState(): SessionState {
  return { chosen: [], groupCount: new Map(), patternCount: new Map() };
}

/** Applies rules R2, R3 and R4. Returns null if the exercise is admissible. */
export function balanceViolation(state: SessionState, ex: EnrichedExercise): string | null {
  // R2 — muscle group cap
  if ((state.groupCount.get(ex.primaryGroup) ?? 0) >= BALANCE.maxPerMuscleGroup) {
    return `already has ${BALANCE.maxPerMuscleGroup} ${MUSCLE_GROUP_LABELS[ex.primaryGroup].toLowerCase()} exercises`;
  }

  // R3 — pattern cap
  if ((state.patternCount.get(ex.pattern) ?? 0) >= BALANCE.maxPerPattern) {
    return `already has ${BALANCE.maxPerPattern} ${ex.pattern} movements`;
  }

  // R4 — push/pull guard
  const pushes = PUSH_PATTERNS.reduce((n, p) => n + (state.patternCount.get(p) ?? 0), 0);
  const pulls = PULL_PATTERNS.reduce((n, p) => n + (state.patternCount.get(p) ?? 0), 0);
  if (PUSH_PATTERNS.includes(ex.pattern) && pushes >= BALANCE.pushPullMinimum && pulls < pushes) {
    return 'needs a pulling movement before another push';
  }
  if (PULL_PATTERNS.includes(ex.pattern) && pulls >= BALANCE.pushPullMinimum && pushes < pulls) {
    return 'needs a pushing movement before another pull';
  }

  return null;
}

function commit(state: SessionState, ex: EnrichedExercise): void {
  state.chosen.push(ex);
  state.groupCount.set(ex.primaryGroup, (state.groupCount.get(ex.primaryGroup) ?? 0) + 1);
  state.patternCount.set(ex.pattern, (state.patternCount.get(ex.pattern) ?? 0) + 1);
}

/* ------------------------------------------------------------------ */
/* Session generation                                                 */
/* ------------------------------------------------------------------ */

export interface GenerateSessionOptions {
  focus: SessionFocus;
  dayIndex?: number;
  /** Exercise ids already used elsewhere in the week (rule R5). */
  usedIds?: Set<string>;
  includeWarmup?: boolean;
  /** Override the profile's session length. */
  sessionMinutes?: number;
}

/**
 * Builds one balanced, time-bounded session.
 *
 * @param profile   the user
 * @param catalogue the exercise catalogue to draw from
 */
export function generateSession(
  profile: UserProfile,
  catalogue: EnrichedExercise[],
  options: GenerateSessionOptions
): WorkoutSession {
  const spec = FOCUS[options.focus];
  const dayIndex = options.dayIndex ?? 0;
  const sessionMinutes = options.sessionMinutes ?? profile.sessionMinutes;
  const includeWarmup =
    options.includeWarmup ??
    (TIME_MODEL.includeWarmupByDefault && sessionMinutes >= TIME_MODEL.warmupMinSessionMinutes);
  const usedIds = options.usedIds ?? new Set<string>();
  const budget = sessionBudgetSeconds(sessionMinutes, includeWarmup);
  const goal = profile.goals.primary;
  const notes: string[] = [];

  // Candidate pool: eligible for this profile and within the focus.
  const inFocus = (ex: EnrichedExercise) =>
    spec.groups.length === 0 || spec.groups.includes(ex.primaryGroup) || ex.pattern === 'cardio';

  const scored = catalogue
    .filter((ex) => isEligible(ex, profile) && inFocus(ex))
    .map((ex) => scoreExercise(ex, profile))
    .sort((a, b) => b.score - a.score || a.exercise.id.localeCompare(b.exercise.id));

  const state = newState();
  const planned: PlannedExercise[] = [];
  let spentSeconds = 0;
  const taken = new Set<string>();
  /** How many times each implement has been used, for rule R8. */
  const equipmentCount = new Map<string, number>();

  /**
   * R8 — EQUIPMENT VARIETY. Without this, a full-gym profile produces a session
   * of eight barbell movements, because barbell work scores highest for a
   * strength or hypertrophy goal and nothing else breaks the tie. The penalty
   * is capped so a genuinely better match still wins.
   */
  const varietyPenalty = (ex: EnrichedExercise): number =>
    Math.min(
      VARIETY.maxEquipmentPenalty,
      (equipmentCount.get(ex.equipmentId) ?? 0) * VARIETY.perEquipmentRepeat
    );

  /**
   * Picks the highest-scoring admissible candidate after the variety penalty,
   * rather than walking the list in raw score order.
   */
  const pickBest = (
    predicate: (s: (typeof scored)[number]) => boolean,
    pool: typeof scored = scored
  ): (typeof scored)[number] | undefined => {
    let best: (typeof scored)[number] | undefined;
    let bestAdjusted = -Infinity;
    for (const s of pool) {
      if (taken.has(s.exercise.id)) continue;
      if (!predicate(s)) continue;
      if (balanceViolation(state, s.exercise)) continue;
      const adjusted = s.score - varietyPenalty(s.exercise);
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        best = s;
      }
    }
    return best;
  };

  /** Attempts to add an exercise, respecting balance and the time budget. */
  const tryAdd = (scoredEx: (typeof scored)[number], enforceBalance = true): boolean => {
    const ex = scoredEx.exercise;
    if (taken.has(ex.id)) return false; // R5
    if (planned.length >= BALANCE.maxExercises) return false;
    if (enforceBalance && balanceViolation(state, ex)) return false;

    const p = prescribe(ex, goal);
    const seconds = estimateExerciseSeconds(ex, p);
    if (spentSeconds + seconds > budget) return false; // R7

    planned.push({
      exerciseId: ex.id,
      sets: p.sets,
      repMin: p.repMin,
      repMax: p.repMax,
      restSeconds: p.restSeconds,
      durationSeconds: p.durationSeconds,
      estimatedSeconds: seconds,
      score: scoredEx.score,
      reasons: scoredEx.reasons,
    });
    commit(state, ex);
    taken.add(ex.id);
    equipmentCount.set(ex.equipmentId, (equipmentCount.get(ex.equipmentId) ?? 0) + 1);
    spentSeconds += seconds;
    return true;
  };

  // ── Cardio finisher for goals where it belongs ─────────────────────
  // Selected BEFORE the coverage pass so its (comparatively large) time cost is
  // reserved rather than squeezed out by resistance work. `orderSession` places
  // it near the end of the session regardless of when it was chosen.
  if (CARDIO_FINISHER_GOALS.has(goal)) {
    const cardio =
      scored.find((s) => s.exercise.pattern === 'cardio' && !usedIds.has(s.exercise.id)) ??
      scored.find((s) => s.exercise.pattern === 'cardio');
    if (cardio && tryAdd(cardio, false)) {
      notes.push('Includes a cardiovascular component, which suits your primary goal.');
    }
  }

  // ── R1: cover the focus's priority patterns first ──────────────────
  const covered: MovementPattern[] = [];
  for (const pattern of spec.coverage) {
    // Prefer an exercise not already used elsewhere this week.
    const pick =
      pickBest((s) => s.exercise.pattern === pattern && !usedIds.has(s.exercise.id)) ??
      pickBest((s) => s.exercise.pattern === pattern);
    if (pick && tryAdd(pick)) covered.push(pattern);
  }

  const missing = spec.coverage.filter((p) => !covered.includes(p));
  if (missing.length > 0) {
    notes.push(
      `No ${missing.join(', ')} movement available from your equipment and preferences — the session is balanced around what is.`
    );
  }

  // ── Fill remaining time with the best admissible exercises ─────────
  // Re-picking each round rather than walking a fixed list, so the equipment
  // variety penalty (R8) is recomputed as the session takes shape.
  // A candidate rejected only for being too long is set aside rather than
  // ending the pass — a shorter exercise may still fit the remaining budget.
  const rejected = new Set<string>();

  // Only the strongest candidates can ever win a slot: a session holds at most
  // `maxExercises`, and the variety penalty is capped, so an exercise ranked
  // below this cut can never overtake the top of the list. Bounding the pool
  // keeps re-picking each round linear rather than quadratic.
  const fillPool = scored.slice(0, FILL_POOL_SIZE);

  while (spentSeconds < budget && planned.length < BALANCE.maxExercises) {
    const pick = pickBest(
      (s) => !usedIds.has(s.exercise.id) && !rejected.has(s.exercise.id),
      fillPool
    );
    if (!pick) break;
    if (!tryAdd(pick)) rejected.add(pick.exercise.id);
  }

  // Second pass, now allowing exercises already used earlier in the week — only
  // if the session is still under the minimum length.
  while (planned.length < BALANCE.minExercises && spentSeconds < budget) {
    const pick = pickBest((s) => !rejected.has(s.exercise.id), fillPool);
    if (!pick) break;
    if (!tryAdd(pick)) rejected.add(pick.exercise.id);
  }

  if (planned.length < BALANCE.minExercises) {
    notes.push(
      `Only ${planned.length} exercise${planned.length === 1 ? '' : 's'} fit your equipment, preferences and ${sessionMinutes}-minute session.`
    );
  }

  // ── R6: order compounds first, then break up consecutive patterns ──
  const ordered = orderSession(planned, catalogue);

  return {
    id: `${options.focus}-${dayIndex}`,
    dayIndex,
    dayLabel: DAY_LABELS[dayIndex % 7],
    focus: options.focus,
    title: spec.title,
    exercises: ordered,
    estimatedMinutes: estimateSessionMinutes(ordered, includeWarmup),
    includesWarmup: includeWarmup,
    balanceNotes: notes,
  };
}

/**
 * Rule R6 — compound movements lead, isolation and cardio follow, and no two
 * neighbours share a movement pattern where that can be avoided.
 */
export function orderSession(
  planned: PlannedExercise[],
  catalogue: EnrichedExercise[]
): PlannedExercise[] {
  const lookup = new Map(catalogue.map((e) => [e.id, e]));
  const rank = (p: PlannedExercise): number => {
    const ex = lookup.get(p.exerciseId);
    if (!ex) return 3;
    if (ex.pattern === 'cardio') return 4;
    if (ex.pattern === 'mobility') return 5;
    return ex.traits.compound ? 0 : 2;
  };

  const byPriority = [...planned].sort((a, b) => rank(a) - rank(b) || b.score - a.score);

  // Greedy de-clustering: walk the list and, when a neighbour shares a pattern,
  // pull forward the next entry of the same rank with a different pattern.
  const result: PlannedExercise[] = [];
  const pool = [...byPriority];
  let lastPattern: string | null = null;

  while (pool.length > 0) {
    let idx = pool.findIndex((p) => lookup.get(p.exerciseId)?.pattern !== lastPattern);
    if (idx === -1) idx = 0; // nothing differs — keep the original order
    const [next] = pool.splice(idx, 1);
    result.push(next);
    lastPattern = lookup.get(next.exerciseId)?.pattern ?? null;
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Weekly plan                                                        */
/* ------------------------------------------------------------------ */

/**
 * Builds a full week using the split configured for the user's training
 * frequency. Sessions are generated in order, each aware of what earlier
 * sessions already used, so the week has variety without randomness.
 */
export function generateWeeklyPlan(
  profile: UserProfile,
  catalogue: EnrichedExercise[]
): WorkoutPlan {
  const days = Math.min(7, Math.max(1, profile.daysPerWeek));
  const split = SPLITS[days] ?? SPLITS[3];

  // Training days are spread across the week rather than stacked at the start.
  const dayIndices = spreadDays(days);

  const usedIds = new Set<string>();
  const sessions: WorkoutSession[] = split.days.map((focus, i) => {
    const session = generateSession(profile, catalogue, {
      focus: focus as SessionFocus,
      dayIndex: dayIndices[i],
      usedIds,
    });
    session.exercises.forEach((e) => usedIds.add(e.exerciseId));
    return session;
  });

  return {
    id: `plan-${profile.id}`,
    profileId: profile.id,
    splitName: split.name,
    daysPerWeek: days,
    sessions,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Distributes N training days across a 7-day week as evenly as possible,
 * e.g. 3 days → Mon/Wed/Fri. Deterministic.
 */
export function spreadDays(count: number): number[] {
  if (count >= 7) return [0, 1, 2, 3, 4, 5, 6].slice(0, count);
  const step = 7 / count;
  // Floor rather than round: rounding pushes a 3-day week to Mon/Wed/Sat,
  // where the conventional spacing is Mon/Wed/Fri.
  return Array.from({ length: count }, (_, i) => Math.floor(i * step) % 7);
}

/** The focus specs, exposed for the UI and tests. */
export { FOCUS as SESSION_FOCUS };
