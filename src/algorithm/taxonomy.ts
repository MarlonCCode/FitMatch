/**
 * Taxonomy — the deterministic bridge between the upstream dataset's raw
 * vocabulary and the concepts FitMatch reasons about.
 *
 * The dataset gives us, per exercise: body part (10 values), target muscle (19),
 * primary synergist group (29), secondary muscles (40), equipment (28) and an
 * ordered list of instruction steps. Everything in this file is derived from
 * those fields plus the exercise name. No external data is used.
 *
 * All three derivations are pure functions and are unit-tested:
 *   - `toMuscleGroup`    upstream muscle token → coarse UI group
 *   - `derivePattern`    → movement pattern (used for workout balance)
 *   - `deriveTraits`     → movement characteristics (used for preferences)
 */

import type {
  Exercise,
  MovementPattern,
  MovementTraits,
  MuscleGroup,
} from '../types/exercise';

/* ------------------------------------------------------------------ */
/* Muscle vocabulary                                                  */
/* ------------------------------------------------------------------ */

/**
 * Maps every muscle token that appears upstream (as `target`, `muscle_group`
 * or in `secondary_muscles`) onto one of the coarse groups FitMatch shows.
 *
 * Built from the complete observed vocabulary of the dataset — 19 targets,
 * 29 muscle groups and 40 secondary muscles. Tokens are matched lowercase.
 */
const MUSCLE_TO_GROUP: Record<string, MuscleGroup> = {
  // chest
  pectorals: 'chest',
  chest: 'chest',
  'upper chest': 'chest',
  'serratus anterior': 'chest',

  // back
  lats: 'back',
  'latissimus dorsi': 'back',
  'upper back': 'back',
  back: 'back',
  traps: 'back',
  trapezius: 'back',
  rhomboids: 'back',
  spine: 'back',
  'lower back': 'back',
  'levator scapulae': 'back',
  sternocleidomastoid: 'back',

  // shoulders
  delts: 'shoulders',
  deltoids: 'shoulders',
  shoulders: 'shoulders',
  'rear deltoids': 'shoulders',
  'rotator cuff': 'shoulders',

  // arms
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  brachialis: 'arms',
  'wrist flexors': 'arms',
  'wrist extensors': 'arms',
  wrists: 'arms',
  'grip muscles': 'arms',
  hands: 'arms',

  // core
  abs: 'core',
  abdominals: 'core',
  'lower abs': 'core',
  obliques: 'core',
  core: 'core',
  // Hip flexors are trained chiefly by leg-raise style core work in this
  // dataset, so they map to core rather than quadriceps.
  'hip flexors': 'core',

  // glutes / hips
  glutes: 'glutes',
  abductors: 'glutes',

  // quads
  quads: 'quadriceps',
  quadriceps: 'quadriceps',

  // hamstrings and adductors
  hamstrings: 'hamstrings',
  adductors: 'hamstrings',
  'inner thighs': 'hamstrings',
  groin: 'hamstrings',

  // lower leg
  calves: 'calves',
  soleus: 'calves',
  ankles: 'calves',
  'ankle stabilizers': 'calves',
  shins: 'calves',
  feet: 'calves',

  // cardio
  'cardiovascular system': 'cardio',
};

/** Display labels for the coarse groups. */
export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  core: 'Core',
  glutes: 'Glutes',
  quadriceps: 'Quadriceps',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
  cardio: 'Cardio',
};

/** Order muscle groups are presented in the UI. */
export const MUSCLE_GROUP_ORDER: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'core',
  'glutes',
  'quadriceps',
  'hamstrings',
  'calves',
  'cardio',
];

/**
 * Maps an upstream muscle token to a coarse group.
 * Returns null for tokens outside the known vocabulary rather than guessing.
 */
export function toMuscleGroup(muscle: string | null | undefined): MuscleGroup | null {
  if (!muscle) return null;
  return MUSCLE_TO_GROUP[muscle.trim().toLowerCase()] ?? null;
}

/** Every coarse group an exercise touches, primary target first, deduplicated. */
export function deriveGroups(ex: Exercise): { primary: MuscleGroup; all: MuscleGroup[] } {
  const primary =
    toMuscleGroup(ex.target) ??
    toMuscleGroup(ex.muscleGroup) ??
    bodyPartToGroup(ex.bodyPart) ??
    'core';

  const all: MuscleGroup[] = [primary];
  for (const token of [ex.muscleGroup, ...ex.secondaryMuscles]) {
    const g = toMuscleGroup(token);
    if (g && !all.includes(g)) all.push(g);
  }
  return { primary, all };
}

/** Last-resort mapping from the 10 upstream body parts. */
function bodyPartToGroup(bodyPart: string): MuscleGroup | null {
  switch (bodyPart) {
    case 'chest':
      return 'chest';
    case 'back':
      return 'back';
    case 'shoulders':
      return 'shoulders';
    case 'upper arms':
    case 'lower arms':
      return 'arms';
    case 'waist':
      return 'core';
    case 'upper legs':
      return 'quadriceps';
    case 'lower legs':
      return 'calves';
    case 'cardio':
      return 'cardio';
    case 'neck':
      return 'back';
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Equipment vocabulary                                               */
/* ------------------------------------------------------------------ */

/**
 * The 28 equipment values upstream are collapsed into the selectable options a
 * user actually thinks in terms of. Every upstream value maps to exactly one
 * option — nothing is dropped, and no option exists that the dataset can't fill.
 *
 * `id` is the FitMatch token; `matches` lists the upstream `equipment` strings.
 */
export interface EquipmentOption {
  id: string;
  label: string;
  /** Upstream `equipment` values this option covers. */
  matches: string[];
  /** Locations where this is realistically available. */
  locations: Array<'home' | 'gym' | 'outdoors'>;
  /** Relative setup overhead, feeding the duration and accessibility models. */
  setup: 'none' | 'light' | 'heavy';
}

export const EQUIPMENT_OPTIONS: EquipmentOption[] = [
  {
    id: 'bodyweight',
    label: 'Bodyweight',
    matches: ['body weight', 'assisted'],
    locations: ['home', 'gym', 'outdoors'],
    setup: 'none',
  },
  {
    id: 'dumbbell',
    label: 'Dumbbells',
    matches: ['dumbbell'],
    locations: ['home', 'gym'],
    setup: 'light',
  },
  {
    id: 'barbell',
    label: 'Barbell',
    matches: ['barbell', 'ez barbell', 'olympic barbell', 'trap bar'],
    locations: ['gym'],
    setup: 'heavy',
  },
  {
    id: 'kettlebell',
    label: 'Kettlebell',
    matches: ['kettlebell'],
    locations: ['home', 'gym', 'outdoors'],
    setup: 'light',
  },
  {
    id: 'bands',
    label: 'Resistance bands',
    matches: ['band', 'resistance band'],
    locations: ['home', 'gym', 'outdoors'],
    setup: 'light',
  },
  {
    id: 'cable',
    label: 'Cable machine',
    matches: ['cable'],
    locations: ['gym'],
    setup: 'light',
  },
  {
    id: 'machine',
    label: 'Machines',
    matches: ['leverage machine', 'sled machine'],
    locations: ['gym'],
    setup: 'heavy',
  },
  {
    id: 'smith',
    label: 'Smith machine',
    matches: ['smith machine'],
    locations: ['gym'],
    setup: 'heavy',
  },
  {
    id: 'stability-ball',
    label: 'Stability ball',
    matches: ['stability ball', 'bosu ball'],
    locations: ['home', 'gym'],
    setup: 'light',
  },
  {
    id: 'medicine-ball',
    label: 'Medicine ball',
    matches: ['medicine ball'],
    locations: ['home', 'gym', 'outdoors'],
    setup: 'light',
  },
  {
    id: 'weighted',
    label: 'Weight plates / weighted',
    matches: ['weighted', 'hammer', 'tire'],
    locations: ['gym', 'outdoors'],
    setup: 'light',
  },
  {
    id: 'roller',
    label: 'Foam / ab roller',
    matches: ['roller', 'wheel roller'],
    locations: ['home', 'gym'],
    setup: 'none',
  },
  {
    id: 'rope',
    label: 'Jump rope',
    matches: ['rope'],
    locations: ['home', 'gym', 'outdoors'],
    setup: 'none',
  },
  {
    id: 'cardio-machine',
    label: 'Cardio machines',
    matches: [
      'stationary bike',
      'elliptical machine',
      'stepmill machine',
      'skierg machine',
      'upper body ergometer',
    ],
    locations: ['gym'],
    setup: 'light',
  },
];

/** Upstream equipment string → FitMatch equipment id. Built once. */
const EQUIPMENT_LOOKUP: Record<string, string> = Object.fromEntries(
  EQUIPMENT_OPTIONS.flatMap((opt) => opt.matches.map((m) => [m, opt.id]))
);

const EQUIPMENT_BY_ID: Record<string, EquipmentOption> = Object.fromEntries(
  EQUIPMENT_OPTIONS.map((o) => [o.id, o])
);

/**
 * Normalizes an upstream equipment string. Unknown values fall back to their own
 * raw string so they stay visible and are never silently treated as bodyweight.
 */
export function toEquipmentId(equipment: string): string {
  return EQUIPMENT_LOOKUP[equipment.trim().toLowerCase()] ?? equipment.trim().toLowerCase();
}

export function equipmentLabel(id: string): string {
  return EQUIPMENT_BY_ID[id]?.label ?? id.replace(/(^|\s|-)\w/g, (c) => c.toUpperCase());
}

export function equipmentSetup(id: string): 'none' | 'light' | 'heavy' {
  return EQUIPMENT_BY_ID[id]?.setup ?? 'light';
}

/** True when the equipment is plausible at the given training location. */
export function equipmentAvailableAt(id: string, location: string): boolean {
  if (location === 'anywhere') return true;
  const opt = EQUIPMENT_BY_ID[id];
  if (!opt) return true; // unknown equipment: don't penalise on location
  return opt.locations.includes(location as 'home' | 'gym' | 'outdoors');
}

/**
 * Equipment substitution graph — which equipment can stand in for which when
 * looking for an alternative to an exercise the user can't perform.
 *
 * This never fabricates an exercise: it only widens the search to real dataset
 * entries that train the same pattern with gear the user actually owns.
 */
export const EQUIPMENT_SUBSTITUTES: Record<string, string[]> = {
  barbell: ['dumbbell', 'smith', 'kettlebell', 'machine', 'bodyweight'],
  dumbbell: ['kettlebell', 'barbell', 'bands', 'cable', 'bodyweight'],
  kettlebell: ['dumbbell', 'barbell', 'bands', 'bodyweight'],
  cable: ['bands', 'dumbbell', 'machine', 'bodyweight'],
  machine: ['cable', 'dumbbell', 'barbell', 'smith', 'bodyweight'],
  smith: ['barbell', 'machine', 'dumbbell', 'bodyweight'],
  bands: ['cable', 'dumbbell', 'bodyweight'],
  bodyweight: ['bands', 'dumbbell'],
  'stability-ball': ['bodyweight', 'bench'],
  'medicine-ball': ['dumbbell', 'kettlebell', 'bodyweight'],
  weighted: ['dumbbell', 'kettlebell', 'bodyweight'],
  'cardio-machine': ['rope', 'bodyweight'],
  rope: ['bodyweight', 'cardio-machine'],
  roller: ['bodyweight'],
};

/* ------------------------------------------------------------------ */
/* Keyword sets used by pattern + trait derivation                    */
/* ------------------------------------------------------------------ */

/** Matches whole words/phrases so "press" doesn't match "pressure". */
function has(text: string, terms: readonly string[]): boolean {
  return terms.some((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(text));
}

const KEYWORDS = {
  jumping: ['jump', 'jumps', 'jumping', 'hop', 'hops', 'hopping', 'leap', 'skip', 'bound', 'bounds'],
  plyometric: ['plyo', 'plyometric', 'explosive', 'clap', 'depth'],
  highImpact: ['burpee', 'burpees', 'sprint', 'sprints', 'bounding', 'slam', 'slams', 'run', 'running'],
  overhead: [
    'overhead',
    'shoulder press',
    'military press',
    'push press',
    'jerk',
    'snatch',
    'pullover',
    'handstand',
    'thruster',
    'wall ball',
  ],
  seated: ['seated', 'sitting', 'sit'],
  lying: ['lying', 'lie', 'supine', 'prone', 'floor', 'bench', 'reclined', 'decline', 'incline'],
  standing: ['standing', 'stand', 'upright'],
  unilateral: [
    'one arm',
    'single arm',
    'one leg',
    'single leg',
    'one-arm',
    'single-arm',
    'one-leg',
    'single-leg',
    'alternate',
    'alternating',
    'split',
    'lunge',
    'lunges',
    'step-up',
    'step up',
    'pistol',
    'unilateral',
    'side',
  ],
  mobility: ['stretch', 'stretches', 'mobility', 'foam roll', 'rollout', 'roll', 'circles', 'rotation', 'twist'],
  eliteSkill: [
    'muscle up',
    'muscle-up',
    'planche',
    'front lever',
    'back lever',
    'pistol',
    'handstand',
    'iron cross',
    'human flag',
    'one arm pull-up',
    'l-sit',
  ],
  explosive: ['snatch', 'clean', 'jerk', 'power', 'high pull', 'swing', 'swings', 'thruster'],
  unstable: ['stability ball', 'bosu', 'balance', 'suspension'],
  /**
   * Bodyweight movements whose difficulty comes from the strength-to-weight
   * ratio they demand rather than from any implement. Without this set, the
   * equipment base alone would rate a pull-up as easy as a wall push-up.
   */
  bodyweightStrength: [
    'pull-up',
    'pull up',
    'pullup',
    'chin-up',
    'chin up',
    'chinup',
    'dip',
    'dips',
    'muscle up',
    'muscle-up',
    'pistol',
    'handstand',
    'l-sit',
    'planche',
    'lever',
    'archer',
    'human flag',
    'one arm push-up',
    'sissy',
    // Hanging and ring work: the whole body is supported by the arms, which is
    // a strength demand the equipment field ("body weight") doesn't convey.
    'hanging',
    'inverted',
    'ring',
    'rings',
    'skin the cat',
  ],
  carry: ['carry', 'carries', 'farmer', 'walk', 'walking'],
  // Pattern keyword sets
  horizontalPush: ['bench press', 'push-up', 'push up', 'pushup', 'chest press', 'fly', 'flyes', 'flye', 'dip', 'dips', 'chest'],
  verticalPush: ['overhead press', 'shoulder press', 'military press', 'push press', 'handstand', 'jerk', 'thruster'],
  horizontalPull: ['row', 'rows', 'rowing', 'face pull', 'rear delt', 'reverse fly'],
  verticalPull: ['pull-up', 'pull up', 'pullup', 'chin-up', 'chin up', 'chinup', 'pulldown', 'pull-down', 'lat pulldown'],
  kneeDominant: ['squat', 'squats', 'lunge', 'lunges', 'leg press', 'step-up', 'step up', 'leg extension', 'sissy'],
  hipDominant: ['deadlift', 'hinge', 'good morning', 'hip thrust', 'glute bridge', 'bridge', 'swing', 'swings', 'romanian', 'rdl', 'hyperextension', 'back extension', 'leg curl', 'pull through'],
  core: ['crunch', 'crunches', 'sit-up', 'sit up', 'situp', 'plank', 'planks', 'russian twist', 'leg raise', 'leg raises', 'knee raise', 'hollow', 'v-up', 'rollout', 'woodchop', 'dead bug'],
} as const;

/* ------------------------------------------------------------------ */
/* Movement pattern derivation                                        */
/* ------------------------------------------------------------------ */

/**
 * Derives the movement pattern used for workout balance.
 *
 * Rule order (first match wins) — most specific signal first:
 *   1. Body part `cardio` or target `cardiovascular system` → cardio
 *   2. Name indicates a stretch / range-of-motion drill      → mobility
 *   3. Name matches a named pattern keyword set              → that pattern
 *   4. Fall back on the target muscle's coarse group
 *
 * Deriving from the name is necessary because the dataset has no movement
 * pattern field. The keyword sets are exhaustive over the observed names and
 * are exercised by unit tests.
 */
export function derivePattern(ex: Exercise, primaryGroup: MuscleGroup): MovementPattern {
  const n = ex.name.toLowerCase();

  if (ex.bodyPart === 'cardio' || ex.target === 'cardiovascular system') return 'cardio';
  if (has(n, KEYWORDS.mobility) && !has(n, KEYWORDS.core)) return 'mobility';
  if (has(n, KEYWORDS.carry) && !has(n, KEYWORDS.kneeDominant)) return 'carry';

  // Vertical variants are checked before horizontal ones because "overhead
  // press" also contains "press".
  if (has(n, KEYWORDS.verticalPull)) return 'vertical-pull';
  if (has(n, KEYWORDS.verticalPush)) return 'vertical-push';
  if (has(n, KEYWORDS.horizontalPull)) return 'horizontal-pull';
  if (has(n, KEYWORDS.hipDominant)) return 'hip-dominant';
  if (has(n, KEYWORDS.kneeDominant)) return 'knee-dominant';
  if (has(n, KEYWORDS.horizontalPush)) return 'horizontal-push';
  if (has(n, KEYWORDS.core)) return 'core';

  // Fall back on the muscle the dataset says is targeted.
  switch (primaryGroup) {
    case 'chest':
      return 'horizontal-push';
    case 'back':
      return 'horizontal-pull';
    case 'shoulders':
      return n.includes('press') ? 'vertical-push' : 'isolation-upper';
    case 'arms':
      return 'isolation-upper';
    case 'core':
      return 'core';
    case 'quadriceps':
      return 'knee-dominant';
    case 'hamstrings':
    case 'glutes':
      return 'hip-dominant';
    case 'calves':
      return 'isolation-lower';
    case 'cardio':
      return 'cardio';
    default:
      return 'core';
  }
}

/** Patterns considered "push" and "pull" for the balance guard. */
export const PUSH_PATTERNS: MovementPattern[] = ['horizontal-push', 'vertical-push'];
export const PULL_PATTERNS: MovementPattern[] = ['horizontal-pull', 'vertical-pull'];

export const PATTERN_LABELS: Record<MovementPattern, string> = {
  'horizontal-push': 'Horizontal push',
  'vertical-push': 'Vertical push',
  'horizontal-pull': 'Horizontal pull',
  'vertical-pull': 'Vertical pull',
  'knee-dominant': 'Knee dominant',
  'hip-dominant': 'Hip dominant',
  core: 'Core',
  cardio: 'Cardio',
  mobility: 'Mobility',
  'isolation-upper': 'Upper-body isolation',
  'isolation-lower': 'Lower-body isolation',
  carry: 'Carry',
};

/* ------------------------------------------------------------------ */
/* Movement traits derivation                                         */
/* ------------------------------------------------------------------ */

/** Equipment whose resistance can be increased in small, repeatable steps. */
const LOADABLE_EQUIPMENT = new Set([
  'dumbbell',
  'barbell',
  'kettlebell',
  'cable',
  'machine',
  'smith',
  'weighted',
  'medicine-ball',
  'bands',
]);

/** Patterns that inherently involve more than one joint. */
const COMPOUND_PATTERNS = new Set<MovementPattern>([
  'horizontal-push',
  'vertical-push',
  'horizontal-pull',
  'vertical-pull',
  'knee-dominant',
  'hip-dominant',
  'carry',
]);

/**
 * Derives the movement characteristics used for preference matching.
 *
 * Sources, in order of reliability:
 *   - dataset fields (body part, equipment, secondary muscle count)
 *   - the derived movement pattern
 *   - name keywords
 *
 * Each flag has a single documented meaning; none of them encodes a judgement
 * about the user.
 */
export function deriveTraits(
  ex: Exercise,
  pattern: MovementPattern,
  equipmentId: string
): MovementTraits {
  const n = ex.name.toLowerCase();

  const jumping = has(n, KEYWORDS.jumping) || has(n, KEYWORDS.plyometric);
  const highImpact = jumping || has(n, KEYWORDS.highImpact);
  const mobility = pattern === 'mobility';
  const seated = has(n, KEYWORDS.seated);
  const floor = has(n, KEYWORDS.lying);
  // Standing is the default posture when nothing else is indicated, but we only
  // claim it when the name says so or the pattern implies an upright position.
  const standing =
    has(n, KEYWORDS.standing) ||
    (!seated && !floor && ['knee-dominant', 'hip-dominant', 'carry', 'vertical-push'].includes(pattern));

  const compound =
    COMPOUND_PATTERNS.has(pattern) ||
    // A movement the dataset credits with three or more secondary muscles is
    // treated as compound even if its name doesn't match a pattern keyword.
    ex.secondaryMuscles.length >= 3;

  return {
    jumping,
    highImpact,
    overhead: has(n, KEYWORDS.overhead),
    seated,
    standing,
    floor,
    unilateral: has(n, KEYWORDS.unilateral),
    mobility,
    // Continuous = sustained rhythmic work rather than discrete heavy sets.
    continuous: pattern === 'cardio' || (equipmentId === 'bodyweight' && highImpact) || equipmentId === 'rope',
    compound,
    loadable: LOADABLE_EQUIPMENT.has(equipmentId),
  };
}

/** Exposed for the difficulty classifier, which shares these keyword sets. */
export const TAXONOMY_KEYWORDS = KEYWORDS;
export const keywordMatch = has;
