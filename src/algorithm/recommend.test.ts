import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { DEMO_PERSONAS, DEMO_PROFILES } from '../data/demoProfiles';
import { ineligibility, isEligible, recommendExercises } from './recommend';
import { findAlternatives, findSimilar } from './similarity';
import type { UserProfile } from '../types/profile';

const [alex, jordan, sam, riley, morgan, casey] = DEMO_PROFILES;

const profile = (base: UserProfile, overrides: Partial<UserProfile> = {}): UserProfile => ({
  ...base,
  ...overrides,
});

describe('exercise ranking', () => {
  it('returns results in descending score order for every demo profile', () => {
    for (const p of DEMO_PROFILES) {
      const recs = recommendExercises(p, EXERCISES, { limit: 20 });
      expect(recs.length).toBeGreaterThan(0);
      for (let i = 1; i < recs.length; i++) {
        expect(recs[i - 1].score).toBeGreaterThanOrEqual(recs[i].score);
      }
    }
  });

  it('is deterministic — the same profile always yields the same list', () => {
    const a = recommendExercises(jordan, EXERCISES, { limit: 30 }).map((r) => r.exercise.id);
    const b = recommendExercises(jordan, EXERCISES, { limit: 30 }).map((r) => r.exercise.id);
    expect(a).toEqual(b);
  });

  it('never recommends the same exercise twice', () => {
    for (const p of DEMO_PROFILES) {
      const ids = recommendExercises(p, EXERCISES, { limit: 40 }).map((r) => r.exercise.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('attaches an explanation to every recommendation', () => {
    for (const rec of recommendExercises(jordan, EXERCISES, { limit: 25 })) {
      expect(rec.reasons.some((r) => r.positive)).toBe(true);
    }
  });

  it('honours the requested limit', () => {
    expect(recommendExercises(jordan, EXERCISES, { limit: 7 })).toHaveLength(7);
  });

  it('respects explicit exclusions', () => {
    const first = recommendExercises(jordan, EXERCISES, { limit: 1 })[0];
    const next = recommendExercises(jordan, EXERCISES, { limit: 5, exclude: [first.exercise.id] });
    expect(next.map((r) => r.exercise.id)).not.toContain(first.exercise.id);
  });
});

describe('equipment gating', () => {
  it('never recommends equipment the user does not have', () => {
    for (const p of DEMO_PROFILES) {
      for (const rec of recommendExercises(p, EXERCISES, { limit: 50 })) {
        expect(p.equipment).toContain(rec.exercise.equipmentId);
      }
    }
  });

  it('a bodyweight-only user is never offered a barbell or dumbbell movement', () => {
    const p = profile(morgan, { equipment: ['bodyweight'], considerations: [] });
    const recs = recommendExercises(p, EXERCISES, { limit: 100 });
    expect(recs.length).toBeGreaterThan(20);
    for (const rec of recs) {
      expect(rec.exercise.equipmentId).toBe('bodyweight');
    }
  });

  it('reports "equipment" as the reason an unavailable exercise was dropped', () => {
    const barbellEx = EXERCISES.find((e) => e.equipmentId === 'barbell')!;
    const p = profile(morgan, { equipment: ['bodyweight'] });
    expect(ineligibility(barbellEx, p)).toBe('equipment');
  });

  it('surfaces the full catalogue when equipment gating is switched off', () => {
    const p = profile(morgan, { equipment: ['bodyweight'], considerations: [] });
    const gated = recommendExercises(p, EXERCISES, { limit: 1000 });
    const ungated = recommendExercises(p, EXERCISES, { limit: 1000, includeUnavailableEquipment: true });
    expect(ungated.length).toBeGreaterThan(gated.length);
  });
});

describe('user preferences and exclusions', () => {
  it('never recommends a disliked exercise', () => {
    const top = recommendExercises(jordan, EXERCISES, { limit: 5 }).map((r) => r.exercise.id);
    const p = profile(jordan, { dislikedExerciseIds: top });
    const recs = recommendExercises(p, EXERCISES, { limit: 50 });
    for (const id of top) {
      expect(recs.map((r) => r.exercise.id)).not.toContain(id);
    }
  });

  it('excludes jumping movements when the user asked to avoid them', () => {
    const p = profile(alex, { considerations: ['avoid-jumping'] });
    for (const rec of recommendExercises(p, EXERCISES, { limit: 100 })) {
      expect(rec.exercise.traits.jumping).toBe(false);
    }
  });

  it('excludes overhead movements when the user asked to avoid them', () => {
    const p = profile(casey, { considerations: ['avoid-overhead'] });
    for (const rec of recommendExercises(p, EXERCISES, { limit: 100 })) {
      expect(rec.exercise.traits.overhead).toBe(false);
    }
  });

  it('treats "prefer" considerations as ranking, not exclusion', () => {
    const p = profile(alex, { considerations: ['prefer-seated'] });
    const recs = recommendExercises(p, EXERCISES, { limit: 100 });
    // Standing movements should still appear — they are simply ranked lower.
    expect(recs.some((r) => !r.exercise.traits.seated)).toBe(true);
  });
});

describe('variety and balance in the list', () => {
  it('does not let one muscle group dominate the top of the list', () => {
    for (const p of DEMO_PROFILES) {
      const recs = recommendExercises(p, EXERCISES, { limit: 12 });
      const counts = new Map<string, number>();
      for (const r of recs) {
        counts.set(r.exercise.primaryGroup, (counts.get(r.exercise.primaryGroup) ?? 0) + 1);
      }
      const dominant = Math.max(...counts.values());
      expect(dominant, `${p.name}: one group took ${dominant}/12 slots`).toBeLessThanOrEqual(6);
    }
  });

  it('surfaces multiple distinct muscle groups in a 12-item list', () => {
    for (const p of DEMO_PROFILES) {
      const groups = new Set(
        recommendExercises(p, EXERCISES, { limit: 12 }).map((r) => r.exercise.primaryGroup)
      );
      expect(groups.size, `${p.name} only produced ${groups.size} groups`).toBeGreaterThanOrEqual(3);
    }
  });

  it('records the variety penalty transparently', () => {
    const recs = recommendExercises(jordan, EXERCISES, { limit: 20 });
    for (const r of recs) {
      expect(r.score).toBe(Math.max(0, Math.round(r.baseScore - r.varietyPenalty)));
    }
  });

  it('skipVariety returns a pure score ordering', () => {
    const recs = recommendExercises(jordan, EXERCISES, { limit: 20, skipVariety: true });
    for (const r of recs) expect(r.varietyPenalty).toBe(0);
  });
});

describe('profiles produce appropriately different recommendations', () => {
  const top = (p: UserProfile, n = 20) =>
    recommendExercises(p, EXERCISES, { limit: n }).map((r) => r.exercise.id);

  it('every demo persona produces a distinct top-20', () => {
    const lists = DEMO_PROFILES.map((p) => top(p).join(','));
    expect(new Set(lists).size).toBe(DEMO_PROFILES.length);
  });

  it('the cardio-focused user gets cardio work the strength user does not', () => {
    const rileyRecs = recommendExercises(riley, EXERCISES, { limit: 20 });
    const samRecs = recommendExercises(sam, EXERCISES, { limit: 20 });
    const cardioCount = (rs: typeof rileyRecs) => rs.filter((r) => r.exercise.pattern === 'cardio').length;
    expect(cardioCount(rileyRecs)).toBeGreaterThan(cardioCount(samRecs));
  });

  it('the strength user gets more loadable compound work than the cardio user', () => {
    const loadableCompound = (p: UserProfile) =>
      recommendExercises(p, EXERCISES, { limit: 20 }).filter(
        (r) => r.exercise.traits.loadable && r.exercise.traits.compound
      ).length;
    expect(loadableCompound(sam)).toBeGreaterThan(loadableCompound(riley));
  });

  it('the beginner gets easier movements on average than the advanced user', () => {
    const avgDifficulty = (p: UserProfile) => {
      const recs = recommendExercises(p, EXERCISES, { limit: 20 });
      return recs.reduce((s, r) => s + r.exercise.difficultyScore, 0) / recs.length;
    };
    expect(avgDifficulty(morgan)).toBeLessThan(avgDifficulty(sam));
  });

  it('muscle priorities visibly shift the ranking between two similar profiles', () => {
    // Casey and Jordan have similar equipment but different priorities.
    const caseyArms = recommendExercises(casey, EXERCISES, { limit: 20 }).filter((r) =>
      ['arms', 'shoulders'].includes(r.exercise.primaryGroup)
    ).length;
    const jordanArms = recommendExercises(jordan, EXERCISES, { limit: 20 }).filter((r) =>
      ['arms', 'shoulders'].includes(r.exercise.primaryGroup)
    ).length;
    expect(caseyArms).toBeGreaterThan(jordanArms);
  });

  it('produces a workable number of options even for the most constrained profile', () => {
    const recs = recommendExercises(morgan, EXERCISES, { limit: 100 });
    expect(recs.length).toBeGreaterThanOrEqual(30);
  });

  it('every persona documents what it demonstrates', () => {
    for (const persona of DEMO_PERSONAS) {
      expect(persona.demonstrates.length).toBeGreaterThan(20);
      expect(persona.tagline.length).toBeGreaterThan(5);
    }
  });
});

describe('similar exercises and alternatives', () => {
  const bench = EXERCISES.find((e) => e.name === 'barbell bench press')!;

  it('finds similar exercises from dataset metadata alone', () => {
    const similar = findSimilar(bench, EXERCISES);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.map((e) => e.id)).not.toContain(bench.id);
    // A bench press's nearest neighbours should share its target muscle.
    expect(similar.filter((e) => e.target === bench.target).length).toBeGreaterThan(2);
  });

  it('only ever returns real catalogue entries', () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    for (const s of findSimilar(bench, EXERCISES)) expect(ids.has(s.id)).toBe(true);
  });

  it('offers alternatives the user can actually perform', () => {
    const p = profile(morgan, { equipment: ['bodyweight'], considerations: [] });
    const alts = findAlternatives(bench, p, EXERCISES);
    expect(alts.length).toBeGreaterThan(0);
    for (const alt of alts) {
      expect(alt.exercise.equipmentId).toBe('bodyweight');
      expect(isEligible(alt.exercise, p)).toBe(true);
    }
  });

  it('never offers a disliked or avoided movement as an alternative', () => {
    const p = profile(alex, { considerations: ['avoid-jumping'] });
    for (const alt of findAlternatives(bench, p, EXERCISES, { limit: 10 })) {
      expect(alt.exercise.traits.jumping).toBe(false);
    }
  });

  it('excludes exercises already in use when replacing', () => {
    const p = profile(jordan);
    const inUse = recommendExercises(p, EXERCISES, { limit: 5 }).map((r) => r.exercise.id);
    const alts = findAlternatives(bench, p, EXERCISES, { exclude: inUse, limit: 10 });
    for (const alt of alts) expect(inUse).not.toContain(alt.exercise.id);
  });
});
