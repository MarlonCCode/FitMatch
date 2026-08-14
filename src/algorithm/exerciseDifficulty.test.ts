import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { classifyDifficulty, toLevel } from './exerciseDifficulty';
import { DIFFICULTY } from './config';
import { enrich } from '../data/exercises';
import type { Exercise } from '../types/exercise';

const byName = (fragment: string) =>
  EXERCISES.filter((e) => e.name.toLowerCase().includes(fragment.toLowerCase()));

const first = (fragment: string) => {
  const found = byName(fragment)[0];
  if (!found) throw new Error(`no exercise matching "${fragment}" in the dataset`);
  return found;
};

describe('difficulty classification', () => {
  it('bounds every score to the configured 1–10 range', () => {
    for (const ex of EXERCISES) {
      expect(ex.difficultyScore).toBeGreaterThanOrEqual(DIFFICULTY.min);
      expect(ex.difficultyScore).toBeLessThanOrEqual(DIFFICULTY.max);
    }
  });

  it('assigns a tier consistent with the score for every exercise', () => {
    for (const ex of EXERCISES) {
      expect(ex.difficulty).toBe(toLevel(ex.difficultyScore));
    }
  });

  it('explains every rating with at least one reason', () => {
    for (const ex of EXERCISES) {
      expect(ex.difficultyReasons.length).toBeGreaterThan(0);
    }
  });

  it('buckets scores at the documented tier boundaries', () => {
    expect(toLevel(DIFFICULTY.tiers.beginner)).toBe('beginner');
    expect(toLevel(DIFFICULTY.tiers.beginner + 0.5)).toBe('intermediate');
    expect(toLevel(DIFFICULTY.tiers.intermediate)).toBe('intermediate');
    expect(toLevel(DIFFICULTY.tiers.intermediate + 0.5)).toBe('advanced');
  });

  it('rates machine-guided work below free-weight work on the same pattern', () => {
    const machine = first('lever chest press');
    const barbell = first('barbell bench press');
    expect(machine.difficultyScore).toBeLessThan(barbell.difficultyScore);
  });

  it('rates elite calisthenics as advanced', () => {
    for (const name of ['front lever', 'planche']) {
      const matches = byName(name);
      expect(matches.length, `expected dataset entries for ${name}`).toBeGreaterThan(0);
      expect(matches.some((e) => e.difficulty === 'advanced')).toBe(true);
    }
  });

  it('rates olympic lifts above the same equipment used conventionally', () => {
    const snatch = first('barbell one arm snatch');
    const curl = first('barbell curl');
    expect(snatch.difficultyScore).toBeGreaterThan(curl.difficultyScore);
  });

  it('does not apply the bodyweight-strength surcharge to assisted variants', () => {
    const assisted = EXERCISES.filter((e) => e.equipment === 'assisted' && /pull-up|chin-up|dip/i.test(e.name));
    const unassisted = EXERCISES.filter((e) => e.equipment === 'body weight' && /pull-up/i.test(e.name));
    if (assisted.length > 0 && unassisted.length > 0) {
      const avg = (xs: typeof assisted) => xs.reduce((s, e) => s + e.difficultyScore, 0) / xs.length;
      expect(avg(assisted)).toBeLessThan(avg(unassisted));
    }
  });

  it('does not rate hanging and ring work as beginner movements', () => {
    // The dataset labels these "body weight", which understates them: the arms
    // support the whole body. Caught in review when a beginner profile was
    // served "skin the cat" as a top match.
    const hanging = EXERCISES.filter(
      (e) => /^(hanging|inverted row|ring dips|skin the cat)/i.test(e.name) && e.equipment === 'body weight'
    );
    expect(hanging.length).toBeGreaterThan(5);
    for (const ex of hanging) {
      expect(ex.difficulty, `${ex.name} rated ${ex.difficulty}`).not.toBe('beginner');
    }
  });

  it('rates mobility work as the least demanding', () => {
    const stretches = EXERCISES.filter((e) => e.traits.mobility);
    expect(stretches.length).toBeGreaterThan(0);
    const advanced = stretches.filter((e) => e.difficulty === 'advanced');
    expect(advanced).toHaveLength(0);
  });

  it('is a pure function of its inputs', () => {
    const ex = first('barbell bench press');
    const a = classifyDifficulty(ex, ex.traits, ex.pattern, ex.equipmentId);
    const b = classifyDifficulty(ex, ex.traits, ex.pattern, ex.equipmentId);
    expect(a).toEqual(b);
  });

  it('falls back to the default base for unknown equipment', () => {
    const template = EXERCISES[0];
    const unknown: Exercise = {
      ...template,
      id: 'test-unknown',
      name: 'test movement',
      equipment: 'not-a-real-implement',
      instructions: ['step one', 'step two', 'step three', 'step four', 'step five'],
    };
    const result = enrich(unknown);
    // Should still produce a valid, bounded, explained rating rather than NaN.
    expect(Number.isFinite(result.difficultyScore)).toBe(true);
    expect(result.difficultyReasons.length).toBeGreaterThan(0);
  });

  it('produces a usable spread across all three tiers', () => {
    const counts = { beginner: 0, intermediate: 0, advanced: 0 };
    for (const ex of EXERCISES) counts[ex.difficulty] += 1;
    // Each tier must be non-trivially populated or the matrix can't discriminate.
    expect(counts.beginner).toBeGreaterThan(100);
    expect(counts.intermediate).toBeGreaterThan(100);
    expect(counts.advanced).toBeGreaterThan(10);
  });
});
