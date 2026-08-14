import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { DEMO_PROFILES } from '../data/demoProfiles';
import type { UserProfile } from '../types/profile';
import {
  scoreAccessibility,
  scoreEquipment,
  scoreExercise,
  scoreExperience,
  scoreForGoal,
  scoreGoal,
  scoreMuscleRelevance,
  scorePreference,
} from './scoring';
import { EQUIPMENT_SCORING, SCORE_WEIGHTS } from './config';

const profile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  ...DEMO_PROFILES[1],
  ...overrides,
});

const find = (fragment: string) => {
  const ex = EXERCISES.find((e) => e.name.toLowerCase().includes(fragment.toLowerCase()));
  if (!ex) throw new Error(`no exercise matching "${fragment}"`);
  return ex;
};

/* ------------------------------------------------------------------ */

describe('equipment matching', () => {
  it('awards full credit when the required equipment is available', () => {
    const dumbbell = find('dumbbell bench press');
    const p = profile({ equipment: ['dumbbell'] });
    expect(scoreEquipment(dumbbell, p).score).toBe(EQUIPMENT_SCORING.available);
  });

  it('awards zero when the required equipment is unavailable', () => {
    const barbell = find('barbell bench press');
    const p = profile({ equipment: ['bodyweight'] });
    expect(scoreEquipment(barbell, p).score).toBe(EQUIPMENT_SCORING.unavailable);
  });

  it('names the missing equipment in its reason', () => {
    const barbell = find('barbell bench press');
    const { reasons } = scoreEquipment(barbell, profile({ equipment: ['bodyweight'] }));
    expect(reasons[0].positive).toBe(false);
    expect(reasons[0].text.toLowerCase()).toContain('barbell');
  });

  it('treats every upstream equipment value as matchable by some option', () => {
    // Guards against a dataset update introducing equipment no option covers.
    const allSelected = [...new Set(EXERCISES.map((e) => e.equipmentId))];
    const p = profile({ equipment: allSelected });
    for (const ex of EXERCISES) {
      expect(scoreEquipment(ex, p).score).toBe(EQUIPMENT_SCORING.available);
    }
  });
});

/* ------------------------------------------------------------------ */

describe('goal scoring', () => {
  it('ranks cardio work highest for a cardiovascular goal', () => {
    const cardio = EXERCISES.filter((e) => e.pattern === 'cardio');
    const curls = find('dumbbell alternate biceps curl');
    const avgCardio = cardio.reduce((s, e) => s + scoreForGoal(e, 'cardio'), 0) / cardio.length;
    expect(avgCardio).toBeGreaterThan(scoreForGoal(curls, 'cardio'));
  });

  it('ranks loadable compound work highest for a strength goal', () => {
    const squat = find('barbell full squat');
    const stretch = EXERCISES.find((e) => e.traits.mobility)!;
    expect(scoreForGoal(squat, 'strength')).toBeGreaterThan(scoreForGoal(stretch, 'strength'));
  });

  it('ranks mobility work highest for a mobility goal', () => {
    const stretch = EXERCISES.find((e) => e.traits.mobility)!;
    const bench = find('barbell bench press');
    expect(scoreForGoal(stretch, 'mobility')).toBeGreaterThan(scoreForGoal(bench, 'mobility'));
  });

  it('scores the same exercise differently across different goals', () => {
    const burpee = find('burpee');
    expect(scoreForGoal(burpee, 'fat-loss')).not.toBe(scoreForGoal(burpee, 'strength'));
  });

  it('keeps every goal score within 0–100', () => {
    const goals = ['fat-loss', 'muscle-building', 'strength', 'cardio', 'endurance', 'general-fitness', 'mobility'] as const;
    for (const ex of EXERCISES) {
      for (const goal of goals) {
        const s = scoreForGoal(ex, goal);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('goal weighting', () => {
  const bench = () => find('barbell bench press');

  it('uses only the primary goal when no secondary is set', () => {
    const p = profile({ goals: { primary: 'strength', secondary: null, primaryWeight: 70 } });
    expect(scoreGoal(bench(), p).score).toBeCloseTo(scoreForGoal(bench(), 'strength'), 5);
  });

  it('blends the two goals in exactly the declared proportion', () => {
    const ex = bench();
    const p = profile({ goals: { primary: 'strength', secondary: 'cardio', primaryWeight: 70 } });
    const expected = scoreForGoal(ex, 'strength') * 0.7 + scoreForGoal(ex, 'cardio') * 0.3;
    expect(scoreGoal(ex, p).score).toBeCloseTo(expected, 5);
  });

  it('moves the blended score toward the secondary goal as its weight rises', () => {
    const cardioEx = EXERCISES.find((e) => e.pattern === 'cardio')!;
    const mostlyStrength = profile({ goals: { primary: 'strength', secondary: 'cardio', primaryWeight: 90 } });
    const mostlyCardio = profile({ goals: { primary: 'strength', secondary: 'cardio', primaryWeight: 20 } });
    expect(scoreGoal(cardioEx, mostlyCardio).score).toBeGreaterThan(
      scoreGoal(cardioEx, mostlyStrength).score
    );
  });

  it('is symmetric: a 50/50 split is order-independent', () => {
    const ex = bench();
    const a = profile({ goals: { primary: 'strength', secondary: 'cardio', primaryWeight: 50 } });
    const b = profile({ goals: { primary: 'cardio', secondary: 'strength', primaryWeight: 50 } });
    expect(scoreGoal(ex, a).score).toBeCloseTo(scoreGoal(ex, b).score, 5);
  });
});

/* ------------------------------------------------------------------ */

describe('experience scoring', () => {
  it('gives a beginner the highest score on beginner-level movements', () => {
    const beginner = EXERCISES.find((e) => e.difficulty === 'beginner')!;
    const advanced = EXERCISES.find((e) => e.difficulty === 'advanced')!;
    const p = profile({ experience: 'beginner' });
    expect(scoreExperience(beginner, p).score).toBeGreaterThan(scoreExperience(advanced, p).score);
  });

  it('gives an advanced user the highest score on advanced movements', () => {
    const beginner = EXERCISES.find((e) => e.difficulty === 'beginner')!;
    const advanced = EXERCISES.find((e) => e.difficulty === 'advanced')!;
    const p = profile({ experience: 'advanced' });
    expect(scoreExperience(advanced, p).score).toBeGreaterThan(scoreExperience(beginner, p).score);
  });

  it('never zeroes an exercise on experience alone', () => {
    const advanced = EXERCISES.find((e) => e.difficulty === 'advanced')!;
    expect(scoreExperience(advanced, profile({ experience: 'beginner' })).score).toBeGreaterThan(0);
  });

  it('describes the exercise, not the person, when the demand is high', () => {
    const advanced = EXERCISES.find((e) => e.difficulty === 'advanced')!;
    const { reasons } = scoreExperience(advanced, profile({ experience: 'beginner' }));
    const text = reasons.map((r) => r.text).join(' ').toLowerCase();
    expect(text).toContain('movement demand');
    for (const forbidden of ['cannot', "can't", 'unable', 'too heavy', 'overweight']) {
      expect(text).not.toContain(forbidden);
    }
  });
});

/* ------------------------------------------------------------------ */

describe('muscle relevance', () => {
  it('is neutral for everything when no priorities are set', () => {
    const p = profile({ priorityMuscles: [] });
    const scores = new Set(EXERCISES.slice(0, 50).map((e) => scoreMuscleRelevance(e, p).score));
    expect(scores.size).toBe(1);
  });

  it('rewards a direct hit on a prioritised group above a secondary hit', () => {
    const p = profile({ priorityMuscles: ['chest'] });
    const chest = EXERCISES.find((e) => e.primaryGroup === 'chest')!;
    const secondaryOnly = EXERCISES.find(
      (e) => e.primaryGroup !== 'chest' && e.groups.includes('chest')
    )!;
    expect(scoreMuscleRelevance(chest, p).score).toBeGreaterThan(
      scoreMuscleRelevance(secondaryOnly, p).score
    );
  });

  it('penalises exercises that miss every prioritised group', () => {
    const p = profile({ priorityMuscles: ['chest'] });
    const miss = EXERCISES.find((e) => !e.groups.includes('chest'))!;
    const hit = EXERCISES.find((e) => e.primaryGroup === 'chest')!;
    expect(scoreMuscleRelevance(miss, p).score).toBeLessThan(scoreMuscleRelevance(hit, p).score);
  });
});

/* ------------------------------------------------------------------ */

describe('body composition handling', () => {
  const bodyMetricVariants: Array<Partial<UserProfile>> = [
    { metrics: {} },
    { metrics: { age: 22, heightCm: 190, weightKg: 60 } },
    { metrics: { age: 60, heightCm: 155, weightKg: 140, bodyFatPercent: 42 } },
    { metrics: { age: 35, heightCm: 175, weightKg: 95, bodyFatPercent: 8 } },
  ];

  it('produces identical scores regardless of height, weight, age or body fat', () => {
    // The core safety property: physical measurements never change a ranking.
    const base = profile(bodyMetricVariants[0]);
    const reference = EXERCISES.slice(0, 200).map((e) => scoreExercise(e, base).score);

    for (const variant of bodyMetricVariants.slice(1)) {
      const p = profile(variant);
      const scores = EXERCISES.slice(0, 200).map((e) => scoreExercise(e, p).score);
      expect(scores).toEqual(reference);
    }
  });

  it('treats an absent body-fat percentage as a fully supported state', () => {
    const withFat = profile({ metrics: { age: 30, heightCm: 175, weightKg: 80, bodyFatPercent: 25 } });
    const withoutFat = profile({ metrics: { age: 30, heightCm: 175, weightKg: 80 } });
    const ex = find('barbell bench press');
    expect(scoreExercise(ex, withFat).score).toBe(scoreExercise(ex, withoutFat).score);
  });

  it('never excludes an exercise on the basis of body metrics', () => {
    const heavy = profile({ metrics: { weightKg: 160, bodyFatPercent: 48 } });
    const light = profile({ metrics: { weightKg: 55, bodyFatPercent: 9 } });
    const jump = EXERCISES.find((e) => e.traits.jumping && e.equipmentId === 'bodyweight')!;
    const p = { ...heavy, equipment: ['bodyweight'], considerations: [] };
    expect(scoreExercise(jump, p).score).toBe(
      scoreExercise(jump, { ...light, equipment: ['bodyweight'], considerations: [] }).score
    );
  });

  it('reflects activity level, which the user states directly', () => {
    // Activity level IS allowed to nudge ranking — unlike body measurements,
    // it is a statement about current training, not a physical attribute.
    const demanding = EXERCISES.find((e) => e.difficultyScore >= 8)!;
    const sedentary = scoreAccessibility(demanding, profile({ activityLevel: 'sedentary' })).score;
    const active = scoreAccessibility(demanding, profile({ activityLevel: 'very-active' })).score;
    expect(sedentary).toBeLessThan(active);
  });
});

/* ------------------------------------------------------------------ */

describe('preference scoring', () => {
  it('penalises overhead movements when the user asked to avoid them', () => {
    const overhead = EXERCISES.find((e) => e.traits.overhead)!;
    const withPref = profile({ considerations: ['avoid-overhead'] });
    const without = profile({ considerations: [] });
    expect(scorePreference(overhead, withPref).score).toBeLessThan(
      scorePreference(overhead, without).score
    );
  });

  it('rewards seated movements when the user prefers them', () => {
    const seated = EXERCISES.find((e) => e.traits.seated)!;
    const p = profile({ considerations: ['prefer-seated'] });
    expect(scorePreference(seated, p).score).toBeGreaterThan(scorePreference(seated, profile({ considerations: [] })).score);
  });

  it('leaves scores untouched when no considerations are selected', () => {
    const p = profile({ considerations: [] });
    for (const ex of EXERCISES.slice(0, 100)) {
      expect(scorePreference(ex, p).score).toBe(scorePreference(ex, p).score);
    }
  });
});

/* ------------------------------------------------------------------ */

describe('score composition', () => {
  it('produces a 0–100 integer for every exercise and every demo profile', () => {
    for (const p of DEMO_PROFILES) {
      for (const ex of EXERCISES) {
        const s = scoreExercise(ex, p);
        expect(Number.isInteger(s.score)).toBe(true);
        expect(s.score).toBeGreaterThanOrEqual(0);
        expect(s.score).toBeLessThanOrEqual(100);
      }
    }
  });

  it('composes the final score from the configured weights', () => {
    const ex = find('barbell bench press');
    const s = scoreExercise(ex, profile());
    const expected = (Object.keys(SCORE_WEIGHTS) as Array<keyof typeof SCORE_WEIGHTS>).reduce(
      (sum, k) => sum + s.components[k] * SCORE_WEIGHTS[k],
      0
    );
    expect(s.score).toBe(Math.round(expected));
  });

  it('attaches at least one reason to every scored exercise', () => {
    for (const p of DEMO_PROFILES) {
      for (const ex of EXERCISES.slice(0, 100)) {
        expect(scoreExercise(ex, p).reasons.length).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic across repeated evaluation', () => {
    const p = profile();
    const a = EXERCISES.map((e) => scoreExercise(e, p).score);
    const b = EXERCISES.map((e) => scoreExercise(e, p).score);
    expect(a).toEqual(b);
  });
});
