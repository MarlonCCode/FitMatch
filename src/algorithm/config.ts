/**
 * FitMatch scoring configuration — the ONLY place tunable numbers live.
 *
 * Rule for this codebase: if a number influences a recommendation, a workout or
 * a duration estimate, it belongs in this file. No magic numbers in the
 * algorithm modules, and none at all in components.
 *
 * Everything here is deterministic. There is no model, no randomness that isn't
 * seeded, and no external service in the scoring path.
 */

import type { Goal, MovementConsideration, TrainingExperience } from '../types/profile';
import type { DifficultyLevel, MovementPattern } from '../types/exercise';

/* ------------------------------------------------------------------ */
/* Top-level score composition                                        */
/* ------------------------------------------------------------------ */

/**
 * Weights of the six scoring components. Must sum to 1.
 * A guard test asserts this so a bad edit fails CI rather than silently
 * rescaling every score in the app.
 */
export const SCORE_WEIGHTS = {
  goal: 0.3,
  equipment: 0.2,
  experience: 0.15,
  muscleRelevance: 0.15,
  accessibility: 0.1,
  preference: 0.1,
} as const;

export type ScoreComponent = keyof typeof SCORE_WEIGHTS;

/** Display labels for each component, used in the score breakdown UI. */
export const COMPONENT_LABELS: Record<ScoreComponent, string> = {
  goal: 'Goal fit',
  equipment: 'Equipment',
  experience: 'Experience',
  muscleRelevance: 'Muscle focus',
  accessibility: 'Accessibility',
  preference: 'Preferences',
};

/** Score bands used for the badge on each exercise card. */
export const SCORE_BANDS = [
  { min: 85, label: 'Excellent match', tone: 'excellent' },
  { min: 70, label: 'Strong match', tone: 'strong' },
  { min: 55, label: 'Good match', tone: 'good' },
  { min: 40, label: 'Fair match', tone: 'fair' },
  { min: 0, label: 'Low match', tone: 'low' },
] as const;

export type ScoreTone = (typeof SCORE_BANDS)[number]['tone'];

/* ------------------------------------------------------------------ */
/* Equipment                                                          */
/* ------------------------------------------------------------------ */

/**
 * Equipment compatibility is binary, because the dataset assigns each exercise
 * exactly one required implement: either the user has it or they do not.
 *
 * Exercises scoring `unavailable` are excluded from recommendations and from
 * workout generation outright — a user who selects only Bodyweight is never
 * offered a barbell movement as a primary option.
 *
 * Equipment the user lacks is not a dead end: `algorithm/alternatives.ts` uses
 * the substitution graph to surface real dataset exercises that train the same
 * pattern with gear the user does have.
 */
export const EQUIPMENT_SCORING = {
  /** The required equipment is available. */
  available: 100,
  /** The required equipment is unavailable. */
  unavailable: 0,
  /** Exercises at or below this equipment score are excluded entirely. */
  hardFloor: 20,
} as const;

/* ------------------------------------------------------------------ */
/* Experience                                                         */
/* ------------------------------------------------------------------ */

/**
 * Experience match matrix: score for a user of experience X meeting an
 * exercise of difficulty Y.
 *
 * The shape is deliberate — an exercise below the user's level is mildly
 * penalised (it under-serves them), while one above is penalised harder (it is
 * a poorer match), but never zeroed. Nothing is forbidden; it is a ranking.
 */
export const EXPERIENCE_MATRIX: Record<TrainingExperience, Record<DifficultyLevel, number>> = {
  beginner: { beginner: 100, intermediate: 45, advanced: 10 },
  novice: { beginner: 90, intermediate: 65, advanced: 20 },
  intermediate: { beginner: 70, intermediate: 100, advanced: 55 },
  advanced: { beginner: 50, intermediate: 85, advanced: 100 },
};

/** Where each experience level sits on the 1–10 difficulty scale. */
export const EXPERIENCE_CEILING: Record<TrainingExperience, number> = {
  beginner: 4,
  novice: 5.5,
  intermediate: 7.5,
  advanced: 10,
};

/* ------------------------------------------------------------------ */
/* Difficulty derivation (see algorithm/exerciseDifficulty.ts)         */
/* ------------------------------------------------------------------ */

/**
 * Difficulty is a 1–10 score built additively from a base determined by
 * equipment, plus documented modifiers. Every constant used by the classifier
 * is here so the rules can be audited and tuned in one place.
 */
export const DIFFICULTY = {
  /** Starting difficulty implied by the equipment's coordination demand. */
  equipmentBase: {
    'body weight': 3,
    assisted: 2,
    band: 2.5,
    'resistance band': 2.5,
    roller: 3,
    'wheel roller': 5.5,
    rope: 3.5,
    dumbbell: 4,
    kettlebell: 5,
    barbell: 5.5,
    'ez barbell': 4.5,
    'olympic barbell': 6.5,
    'trap bar': 5,
    cable: 3.5,
    'leverage machine': 2.5,
    'smith machine': 3,
    'sled machine': 3.5,
    'stability ball': 4.5,
    'bosu ball': 5,
    'medicine ball': 4,
    weighted: 4.5,
    hammer: 4,
    tire: 5,
    'stationary bike': 1.5,
    'elliptical machine': 1.5,
    'stepmill machine': 2,
    'skierg machine': 2.5,
    'upper body ergometer': 2,
  } as Record<string, number>,

  /** Used when an equipment value is not in the table above. */
  defaultBase: 4,

  /** Additive modifiers. Documented individually in exerciseDifficulty.ts. */
  modifiers: {
    /** Name contains an elite-skill keyword (muscle up, planche, pistol…). */
    eliteSkill: 3.5,
    /** Name contains an explosive/olympic keyword (snatch, clean, jerk…). */
    explosive: 2,
    /**
     * Bodyweight movement whose demand is the strength-to-weight ratio itself
     * (pull-up, dip, pistol squat…). Applied only when the load really is the
     * body — an assisted or machine version does not qualify.
     */
    bodyweightStrength: 2.5,
    /** Loads one side at a time — higher stability and balance demand. */
    unilateral: 1,
    /** Performed on an unstable surface. */
    unstableSurface: 1,
    /** Arms travel overhead under load. */
    overhead: 0.5,
    /** Involves a jump or landing. */
    plyometric: 1.5,
    /** Machine-guided path removes stabilisation demand. */
    machineGuided: -1,
    /** Seated or lying — the base of support is provided. */
    supported: -0.5,
    /** Stretch / range-of-motion drill. */
    mobility: -1.5,
    /** Isolation movement — one joint, simpler to learn. */
    isolation: -0.5,
    /** Multi-joint compound movement. */
    compound: 0.5,
  },

  /**
   * Instruction-step count as a complexity proxy. This is dataset-derived:
   * exercises the dataset needs more steps to describe are, on average, more
   * involved. Small effect by design — it is a hint, not a verdict.
   */
  stepCount: {
    /** Steps at or below this suggest a simple movement. */
    simpleAtOrBelow: 4,
    simpleAdjust: -0.5,
    /** Steps at or above this suggest a more involved movement. */
    complexAtOrAbove: 7,
    complexAdjust: 0.5,
  },

  /** Inclusive upper bound of each tier on the 1–10 scale. */
  tiers: {
    beginner: 4,
    intermediate: 7,
    // anything above `intermediate` is advanced
  },

  min: 1,
  max: 10,
} as const;

/* ------------------------------------------------------------------ */
/* Goal scoring                                                       */
/* ------------------------------------------------------------------ */

/**
 * Each goal scores an exercise from a base value plus trait bonuses.
 * Values are points on the 0–100 goal scale and are clamped after summing.
 *
 * These encode training-selection heuristics only. They are not claims about
 * physiological outcomes, and no exercise is presented as targeting fat loss in
 * a specific body region.
 */
export const GOAL_RULES: Record<
  Goal,
  {
    label: string;
    icon: string;
    blurb: string;
    base: number;
    bonus: Partial<{
      cardio: number;
      continuous: number;
      compound: number;
      isolation: number;
      loadable: number;
      mobility: number;
      unilateral: number;
      fullBody: number;
      /** Applied per movement pattern when it matches. */
      patterns: Partial<Record<MovementPattern, number>>;
    }>;
  }
> = {
  'fat-loss': {
    label: 'Fat Loss',
    icon: '🔥',
    blurb: 'Higher-volume, continuous and full-body work you can sustain.',
    base: 35,
    bonus: {
      cardio: 35,
      continuous: 22,
      compound: 18,
      fullBody: 12,
      isolation: -12,
      mobility: -10,
      patterns: { cardio: 10, 'knee-dominant': 6, 'hip-dominant': 6 },
    },
  },
  'muscle-building': {
    label: 'Muscle Building',
    icon: '💪',
    blurb: 'Resistance work across compound and isolation movements.',
    base: 30,
    bonus: {
      loadable: 30,
      compound: 20,
      isolation: 12,
      cardio: -25,
      mobility: -20,
      continuous: -8,
      patterns: {
        'horizontal-push': 8,
        'vertical-push': 8,
        'horizontal-pull': 8,
        'vertical-pull': 8,
        'knee-dominant': 8,
        'hip-dominant': 8,
        'isolation-upper': 6,
        'isolation-lower': 6,
      },
    },
  },
  strength: {
    label: 'Strength',
    icon: '🏋️',
    blurb: 'Compound movements that load progressively.',
    base: 25,
    bonus: {
      loadable: 32,
      compound: 30,
      isolation: -10,
      cardio: -25,
      mobility: -18,
      continuous: -12,
      patterns: {
        'horizontal-push': 10,
        'vertical-push': 10,
        'horizontal-pull': 10,
        'vertical-pull': 10,
        'knee-dominant': 12,
        'hip-dominant': 12,
        carry: 8,
      },
    },
  },
  cardio: {
    label: 'Cardiovascular Fitness',
    icon: '❤️',
    blurb: 'Continuous aerobic work that raises and holds heart rate.',
    base: 20,
    bonus: {
      cardio: 50,
      continuous: 30,
      compound: 10,
      fullBody: 10,
      loadable: -12,
      isolation: -20,
      mobility: -12,
      patterns: { cardio: 12 },
    },
  },
  endurance: {
    label: 'Endurance',
    icon: '⚡',
    blurb: 'Repeatable movement you can hold for longer working sets.',
    base: 28,
    bonus: {
      cardio: 34,
      continuous: 30,
      compound: 12,
      fullBody: 8,
      isolation: -10,
      mobility: -8,
      loadable: -4,
      patterns: { cardio: 8, core: 6 },
    },
  },
  'general-fitness': {
    label: 'General Fitness',
    icon: '🧘',
    blurb: 'A balanced spread of strength, cardio and mobility.',
    base: 55,
    bonus: {
      compound: 14,
      cardio: 8,
      continuous: 6,
      mobility: 6,
      loadable: 6,
      fullBody: 8,
      isolation: -2,
      patterns: { core: 6 },
    },
  },
  mobility: {
    label: 'Mobility',
    icon: '🤸',
    blurb: 'Range-of-motion and control work.',
    base: 22,
    bonus: {
      mobility: 50,
      unilateral: 8,
      compound: 4,
      loadable: -18,
      cardio: -12,
      isolation: -4,
      patterns: { mobility: 15, core: 8 },
    },
  },
};

/** Order goals appear in the onboarding grid. */
export const GOAL_ORDER: Goal[] = [
  'fat-loss',
  'muscle-building',
  'strength',
  'cardio',
  'general-fitness',
  'endurance',
  'mobility',
];

/* ------------------------------------------------------------------ */
/* Muscle relevance                                                   */
/* ------------------------------------------------------------------ */

export const MUSCLE_RELEVANCE = {
  /** No priorities selected — every exercise is equally relevant. */
  neutral: 65,
  /** Primary target is a prioritised group. */
  primaryHit: 100,
  /** A secondary muscle is a prioritised group. */
  secondaryHit: 78,
  /** Priorities exist and this exercise touches none of them. */
  miss: 30,
  /** Bonus when several prioritised groups are covered at once. */
  multiHitBonus: 6,
} as const;

/* ------------------------------------------------------------------ */
/* Accessibility                                                      */
/* ------------------------------------------------------------------ */

/**
 * "Accessibility" = how readily this exercise fits the user's stated context:
 * their training location, session length and current activity level.
 *
 * It deliberately does NOT consider body weight or body-fat percentage. Those
 * values never reduce an exercise's score. See README "Safety and framing".
 */
export const ACCESSIBILITY = {
  base: 70,

  /** Equipment that is impractical in a given location. */
  locationPenalty: {
    /** Home: heavy/large gym equipment is unlikely to be available. */
    home: 30,
    /** Outdoors: anything not portable. */
    outdoors: 35,
    /** Gym and "anywhere" apply no location penalty. */
    gym: 0,
    anywhere: 0,
  } as Record<string, number>,

  /** Bonus for movements that need no setup at all. */
  noSetupBonus: 12,

  /**
   * Short sessions favour exercises with low setup overhead.
   * Applied when the session is at or below `shortSessionMinutes`.
   */
  shortSessionMinutes: 20,
  shortSessionSetupPenalty: 10,

  /**
   * A user reporting a mostly sedentary routine gets a gentle nudge toward
   * lower-difficulty options. This is a ranking preference the user can see and
   * override — it never removes anything, and it is not a health judgement.
   */
  sedentaryHighDifficultyPenalty: 12,
  /** Difficulty above which that nudge applies. */
  sedentaryDifficultyThreshold: 7,
} as const;

/* ------------------------------------------------------------------ */
/* Preferences                                                        */
/* ------------------------------------------------------------------ */

export const PREFERENCE = {
  base: 75,

  /** Applied when a movement consideration is contradicted. */
  considerationPenalty: {
    'prefer-low-impact': 55,
    'prefer-low-complexity': 45,
    'avoid-jumping': 100,
    'avoid-overhead': 100,
    'avoid-high-impact': 100,
    'prefer-seated': 25,
    'prefer-standing': 25,
  } as Record<MovementConsideration, number>,

  /** Applied when a consideration is actively satisfied. */
  considerationBonus: {
    'prefer-low-impact': 15,
    'prefer-low-complexity': 15,
    'avoid-jumping': 0,
    'avoid-overhead': 0,
    'avoid-high-impact': 0,
    'prefer-seated': 25,
    'prefer-standing': 25,
  } as Record<MovementConsideration, number>,

  /**
   * "avoid-*" considerations are hard exclusions: the user asked not to see
   * them. These considerations remove the exercise instead of ranking it down.
   */
  hardExclusions: ['avoid-jumping', 'avoid-overhead', 'avoid-high-impact'] as MovementConsideration[],
} as const;

/* ------------------------------------------------------------------ */
/* Variety and balance in recommendation lists                        */
/* ------------------------------------------------------------------ */

export const VARIETY = {
  /**
   * Diminishing returns applied to repeated primary muscle groups as a ranked
   * list is assembled, so a list can't become ten chest exercises.
   * Penalty = `perRepeat` × (number already shown), capped at `maxPenalty`.
   */
  perRepeat: 4,
  maxPenalty: 20,
  /** Same idea for repeated equipment, so a list isn't all one machine. */
  perEquipmentRepeat: 2,
  maxEquipmentPenalty: 10,
} as const;

/* ------------------------------------------------------------------ */
/* Workout duration model                                             */
/* ------------------------------------------------------------------ */

/**
 * Time estimation assumptions. All configurable; all applied by
 * `algorithm/duration.ts`.
 */
export const TIME_MODEL = {
  /** Seconds to set up / transition into an exercise. */
  transitionSeconds: {
    /** Bodyweight or already-in-hand equipment. */
    none: 20,
    light: 45,
    /** Barbell, machine setup, plate loading. */
    heavy: 90,
  },

  /** Seconds spent performing one set, by goal-driven rep bracket. */
  secondsPerRep: 3.5,

  /** Rest between sets in seconds, by training intent. */
  restSeconds: {
    strength: 180,
    hypertrophy: 90,
    endurance: 45,
    cardio: 30,
  },

  /** Optional warm-up block. */
  warmupMinutes: 8,
  includeWarmupByDefault: true,
  /**
   * Sessions shorter than this skip the warm-up block. Spending 8 of 15
   * available minutes warming up would leave almost no session behind it.
   */
  warmupMinSessionMinutes: 30,

  /** Cardio prescriptions use their prescribed duration directly. */
  defaultCardioMinutes: 8,

  /**
   * The generator will not exceed the user's session length. It fills up to
   * this fraction before considering the session full, leaving headroom so the
   * estimate stays honest.
   */
  fillTarget: 0.95,
} as const;

/* ------------------------------------------------------------------ */
/* Set / rep prescriptions                                            */
/* ------------------------------------------------------------------ */

/**
 * Rep and set prescriptions per goal. These are conventional training ranges
 * used for programme construction — not individualised prescriptions.
 */
export const PRESCRIPTION: Record<
  Goal,
  { sets: number; repMin: number; repMax: number; rest: keyof typeof TIME_MODEL.restSeconds }
> = {
  'fat-loss': { sets: 3, repMin: 12, repMax: 15, rest: 'endurance' },
  'muscle-building': { sets: 3, repMin: 8, repMax: 12, rest: 'hypertrophy' },
  strength: { sets: 4, repMin: 4, repMax: 6, rest: 'strength' },
  cardio: { sets: 1, repMin: 0, repMax: 0, rest: 'cardio' },
  endurance: { sets: 3, repMin: 15, repMax: 20, rest: 'endurance' },
  'general-fitness': { sets: 3, repMin: 10, repMax: 12, rest: 'hypertrophy' },
  mobility: { sets: 2, repMin: 8, repMax: 12, rest: 'endurance' },
};

/** Isolation work gets fewer sets than the primary compound movements. */
export const ISOLATION_SET_ADJUST = -1;
export const MIN_SETS = 1;

/* ------------------------------------------------------------------ */
/* Workout balance rules                                              */
/* ------------------------------------------------------------------ */

/**
 * Guardrails preventing badly constructed sessions. Documented in
 * README "Workout balance rules".
 */
export const BALANCE = {
  /** Max exercises sharing one primary muscle group in a single session. */
  maxPerMuscleGroup: 3,
  /** Max exercises sharing one movement pattern in a single session. */
  maxPerPattern: 2,
  /** Never place two exercises with the same pattern back to back. */
  avoidConsecutiveSamePattern: true,
  /**
   * Push/pull ratio guard. If a session has `pushPullMinimum` or more of one,
   * it must contain at least one of the other before adding a third.
   */
  pushPullMinimum: 2,

  /** Patterns a full-body session tries to cover, in priority order. */
  fullBodyCoverage: [
    'knee-dominant',
    'horizontal-push',
    'horizontal-pull',
    'hip-dominant',
    'vertical-push',
    'vertical-pull',
    'core',
  ] as MovementPattern[],

  /** Minimum and maximum exercises in a generated session. */
  minExercises: 3,
  maxExercises: 9,
} as const;

/* ------------------------------------------------------------------ */
/* Weekly split selection                                             */
/* ------------------------------------------------------------------ */

/**
 * Which split to use for a given number of training days. Each entry names the
 * session focuses in order. Focus keys map to muscle groups in
 * `algorithm/workoutGenerator.ts`.
 */
export const SPLITS: Record<number, { name: string; days: string[] }> = {
  1: { name: 'Full Body', days: ['full-body'] },
  2: { name: 'Upper / Lower', days: ['upper', 'lower'] },
  3: { name: 'Full Body ×3', days: ['full-body', 'full-body', 'full-body'] },
  4: { name: 'Upper / Lower ×2', days: ['upper', 'lower', 'upper', 'lower'] },
  5: { name: 'Push / Pull / Legs + Upper / Lower', days: ['push', 'pull', 'legs', 'upper', 'lower'] },
  6: { name: 'Push / Pull / Legs ×2', days: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] },
  7: { name: 'Push / Pull / Legs ×2 + Mobility', days: ['push', 'pull', 'legs', 'push', 'pull', 'legs', 'mobility'] },
};

/* ------------------------------------------------------------------ */
/* Progression                                                        */
/* ------------------------------------------------------------------ */

/**
 * Deterministic progression suggestions. These are simple, conventional
 * double-progression rules. FitMatch does not claim they are optimal for any
 * individual.
 */
export const PROGRESSION = {
  /**
   * Suggest adding resistance once every set in the last session reached the
   * top of the prescribed rep range.
   */
  increaseWhenAllSetsAtTopOfRange: true,
  /** Suggested increment for upper-body movements, kg. */
  upperBodyIncrementKg: 2.5,
  /** Suggested increment for lower-body movements, kg. */
  lowerBodyIncrementKg: 5,
  /** Bodyweight movements progress by reps instead of load. */
  bodyweightRepIncrement: 2,
  /**
   * If the user falls below the bottom of the range on every set for this many
   * consecutive sessions, suggest holding load steady.
   */
  deloadAfterMissedSessions: 2,
  /** Sessions of history required before any suggestion is offered. */
  minSessionsForSuggestion: 1,
} as const;

/* ------------------------------------------------------------------ */
/* Similar exercises                                                  */
/* ------------------------------------------------------------------ */

/** Weights for the similarity metric used by "Similar exercises". */
export const SIMILARITY_WEIGHTS = {
  sameTarget: 40,
  samePattern: 25,
  sameBodyPart: 12,
  sharedSecondaryMuscle: 4,
  maxSharedSecondary: 3,
  sameEquipment: 8,
  sameDifficulty: 8,
  /** Penalty per point of difficulty distance. */
  difficultyDistance: 3,
} as const;

/** How many similar exercises to surface on the detail page. */
export const SIMILAR_COUNT = 6;

/** How many alternatives to offer when equipment is missing or on replace. */
export const ALTERNATIVE_COUNT = 4;
