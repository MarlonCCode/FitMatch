import { describe, expect, it } from 'vitest';
import { GOAL_ORDER, GOAL_RULES, PRESCRIPTION, SCORE_WEIGHTS, SPLITS } from './config';

describe('scoring configuration', () => {
  it('component weights sum to exactly 1', () => {
    const sum = Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
    // Guards against an edit that would silently rescale every score in the app.
    expect(sum).toBeCloseTo(1, 10);
  });

  it('declares a rule for every goal in the UI order', () => {
    for (const goal of GOAL_ORDER) {
      expect(GOAL_RULES[goal]).toBeDefined();
      expect(GOAL_RULES[goal].label.length).toBeGreaterThan(0);
    }
    expect(GOAL_ORDER).toHaveLength(Object.keys(GOAL_RULES).length);
  });

  it('declares a set/rep prescription for every goal', () => {
    for (const goal of GOAL_ORDER) {
      const p = PRESCRIPTION[goal];
      expect(p.sets).toBeGreaterThan(0);
      expect(p.repMax).toBeGreaterThanOrEqual(p.repMin);
    }
  });

  it('declares a split for every supported training frequency', () => {
    for (let days = 1; days <= 7; days++) {
      expect(SPLITS[days], `missing split for ${days} days`).toBeDefined();
      expect(SPLITS[days].days).toHaveLength(days);
    }
  });
});
