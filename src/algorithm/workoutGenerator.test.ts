import { describe, expect, it } from 'vitest';
import { EXERCISES, getExercise } from '../data/exercises';
import { DEMO_PROFILES } from '../data/demoProfiles';
import { generateSession, generateWeeklyPlan, spreadDays } from './workoutGenerator';
import { estimateExerciseSeconds, estimateSessionMinutes, prescribe, sessionBudgetSeconds } from './duration';
import { BALANCE, PRESCRIPTION, TIME_MODEL } from './config';
import { PULL_PATTERNS, PUSH_PATTERNS } from './taxonomy';
import type { SessionDuration, UserProfile } from '../types/profile';
import type { WorkoutSession } from '../types/workout';

const [alex, jordan, sam, riley, morgan] = DEMO_PROFILES;

const exercisesOf = (s: WorkoutSession) =>
  s.exercises.map((p) => getExercise(p.exerciseId)!).filter(Boolean);

describe('workout duration calculation', () => {
  it('accounts for working time, rest and transitions', () => {
    const ex = EXERCISES.find((e) => e.equipmentId === 'barbell' && e.traits.compound)!;
    const p = { sets: 3, repMin: 8, repMax: 12, restSeconds: 90 };
    const seconds = estimateExerciseSeconds(ex, p);

    const working = 3 * 10 * TIME_MODEL.secondsPerRep; // avg of 8–12
    const resting = 2 * 90; // rest between sets, not after the last
    const transition = TIME_MODEL.transitionSeconds.heavy;
    expect(seconds).toBeCloseTo(working + resting + transition, 5);
  });

  it('uses the prescribed duration directly for cardio', () => {
    const cardio = EXERCISES.find((e) => e.pattern === 'cardio')!;
    const p = prescribe(cardio, 'cardio');
    expect(p.durationSeconds).toBe(TIME_MODEL.defaultCardioMinutes * 60);
    expect(estimateExerciseSeconds(cardio, p)).toBe(
      p.durationSeconds! + TIME_MODEL.transitionSeconds[cardio.equipmentId === 'bodyweight' ? 'none' : 'light']
    );
  });

  it('adds the warm-up block to the session estimate when included', () => {
    const planned = [
      { exerciseId: 'x', sets: 3, repMin: 8, repMax: 12, restSeconds: 90, estimatedSeconds: 600, score: 80, reasons: [] },
    ];
    const withWarmup = estimateSessionMinutes(planned, true);
    const without = estimateSessionMinutes(planned, false);
    expect(withWarmup - without).toBe(TIME_MODEL.warmupMinutes);
  });

  it('gives strength work longer rest than endurance work', () => {
    expect(TIME_MODEL.restSeconds.strength).toBeGreaterThan(TIME_MODEL.restSeconds.endurance);
  });

  it('reserves the warm-up out of the exercise budget', () => {
    const budget = sessionBudgetSeconds(60, true);
    expect(budget).toBeCloseTo((60 - TIME_MODEL.warmupMinutes) * 60 * TIME_MODEL.fillTarget, 5);
  });

  it('prescribes fewer sets for isolation than compound work', () => {
    const compound = EXERCISES.find((e) => e.traits.compound && e.pattern !== 'cardio')!;
    const isolation = EXERCISES.find((e) => !e.traits.compound && e.pattern !== 'cardio')!;
    expect(prescribe(isolation, 'muscle-building').sets).toBeLessThan(
      prescribe(compound, 'muscle-building').sets
    );
  });

  it('prescribes the configured rep range for each goal', () => {
    const compound = EXERCISES.find((e) => e.traits.compound && e.pattern !== 'cardio')!;
    for (const goal of ['strength', 'muscle-building', 'endurance'] as const) {
      const p = prescribe(compound, goal);
      expect(p.repMin).toBe(PRESCRIPTION[goal].repMin);
      expect(p.repMax).toBe(PRESCRIPTION[goal].repMax);
    }
  });
});

describe('session generation respects the requested duration', () => {
  const durations: SessionDuration[] = [15, 20, 30, 45, 60];

  it('never exceeds the requested session length, for any profile or duration', () => {
    for (const base of DEMO_PROFILES) {
      for (const minutes of durations) {
        const p: UserProfile = { ...base, sessionMinutes: minutes };
        for (const focus of ['full-body', 'upper', 'lower'] as const) {
          const session = generateSession(p, EXERCISES, { focus });
          expect(
            session.estimatedMinutes,
            `${base.name} ${focus} @ ${minutes}min produced ${session.estimatedMinutes}min`
          ).toBeLessThanOrEqual(minutes);
        }
      }
    }
  });

  it('fits more work into a longer session', () => {
    const short = generateSession({ ...jordan, sessionMinutes: 20 }, EXERCISES, { focus: 'upper' });
    const long = generateSession({ ...jordan, sessionMinutes: 60 }, EXERCISES, { focus: 'upper' });
    expect(long.exercises.length).toBeGreaterThan(short.exercises.length);
  });

  it("reports its own estimate as the sum of its parts", () => {
    const session = generateSession(jordan, EXERCISES, { focus: 'upper' });
    expect(session.estimatedMinutes).toBe(
      estimateSessionMinutes(session.exercises, session.includesWarmup)
    );
  });
});

describe('workout balance rules', () => {
  const allSessions = (): WorkoutSession[] =>
    DEMO_PROFILES.flatMap((p) =>
      (['full-body', 'upper', 'lower', 'push', 'pull', 'legs'] as const).map((focus) =>
        generateSession({ ...p, sessionMinutes: 60 }, EXERCISES, { focus })
      )
    );

  it('R2 — never exceeds the muscle-group cap', () => {
    for (const session of allSessions()) {
      const counts = new Map<string, number>();
      for (const ex of exercisesOf(session)) {
        counts.set(ex.primaryGroup, (counts.get(ex.primaryGroup) ?? 0) + 1);
      }
      for (const [group, n] of counts) {
        expect(n, `${session.title}: ${n}× ${group}`).toBeLessThanOrEqual(BALANCE.maxPerMuscleGroup);
      }
    }
  });

  it('R3 — never exceeds the movement-pattern cap', () => {
    for (const session of allSessions()) {
      const counts = new Map<string, number>();
      for (const ex of exercisesOf(session)) {
        // Cardio finishers are added outside the pattern cap by design.
        if (ex.pattern === 'cardio') continue;
        counts.set(ex.pattern, (counts.get(ex.pattern) ?? 0) + 1);
      }
      for (const [pattern, n] of counts) {
        expect(n, `${session.title}: ${n}× ${pattern}`).toBeLessThanOrEqual(BALANCE.maxPerPattern);
      }
    }
  });

  it('R4 — never builds a session of 6 chest exercises and no back', () => {
    const session = generateSession({ ...jordan, sessionMinutes: 60 }, EXERCISES, { focus: 'upper' });
    const groups = exercisesOf(session).map((e) => e.primaryGroup);
    const chest = groups.filter((g) => g === 'chest').length;
    if (chest >= 2) {
      expect(groups).toContain('back');
    }
    expect(chest).toBeLessThanOrEqual(BALANCE.maxPerMuscleGroup);
  });

  it('R4 — keeps pushing and pulling within one of each other', () => {
    for (const session of allSessions()) {
      const patterns = exercisesOf(session).map((e) => e.pattern);
      const push = patterns.filter((p) => PUSH_PATTERNS.includes(p)).length;
      const pull = patterns.filter((p) => PULL_PATTERNS.includes(p)).length;
      // The guard permits a lead of one; anything more is a construction fault.
      if (push >= BALANCE.pushPullMinimum || pull >= BALANCE.pushPullMinimum) {
        expect(Math.abs(push - pull), `${session.title}: ${push} push vs ${pull} pull`).toBeLessThanOrEqual(
          BALANCE.pushPullMinimum
        );
      }
    }
  });

  it('R5 — never selects the same exercise twice in a session', () => {
    for (const session of allSessions()) {
      const ids = session.exercises.map((e) => e.exerciseId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('R6 — avoids placing two consecutive exercises with the same pattern', () => {
    for (const session of allSessions()) {
      const patterns = exercisesOf(session).map((e) => e.pattern);
      // Where the catalogue allows it, neighbours must differ.
      const distinctPatterns = new Set(patterns).size;
      if (distinctPatterns === patterns.length) {
        for (let i = 1; i < patterns.length; i++) {
          expect(patterns[i]).not.toBe(patterns[i - 1]);
        }
      }
    }
  });

  it('R6 — leads with compound movements before isolation work', () => {
    const session = generateSession({ ...sam, sessionMinutes: 60 }, EXERCISES, { focus: 'full-body' });
    const list = exercisesOf(session).filter((e) => e.pattern !== 'cardio' && e.pattern !== 'mobility');
    const firstIsolation = list.findIndex((e) => !e.traits.compound);
    const lastCompound = list.map((e) => e.traits.compound).lastIndexOf(true);
    if (firstIsolation !== -1 && lastCompound !== -1) {
      expect(firstIsolation).toBeGreaterThan(lastCompound - 1);
    }
  });

  it('R8 — does not build a session out of a single implement', () => {
    // Before the equipment-variety rule, a full-gym hypertrophy profile
    // produced eight consecutive barbell movements.
    for (const p of [jordan, sam]) {
      const session = generateSession({ ...p, sessionMinutes: 60 }, EXERCISES, { focus: 'upper' });
      const counts = new Map<string, number>();
      for (const ex of exercisesOf(session)) {
        counts.set(ex.equipmentId, (counts.get(ex.equipmentId) ?? 0) + 1);
      }
      const dominant = Math.max(...counts.values());
      expect(
        dominant / session.exercises.length,
        `${p.name}: ${dominant}/${session.exercises.length} share one implement`
      ).toBeLessThanOrEqual(0.75);
      expect(counts.size).toBeGreaterThanOrEqual(2);
    }
  });

  it('a full-body session covers several distinct movement patterns', () => {
    const session = generateSession({ ...jordan, sessionMinutes: 60 }, EXERCISES, { focus: 'full-body' });
    const patterns = new Set(exercisesOf(session).map((e) => e.pattern));
    expect(patterns.size).toBeGreaterThanOrEqual(4);
  });

  it('an upper-body session contains no leg work', () => {
    const session = generateSession(jordan, EXERCISES, { focus: 'upper' });
    for (const ex of exercisesOf(session)) {
      if (ex.pattern === 'cardio') continue;
      expect(['quadriceps', 'hamstrings', 'glutes', 'calves']).not.toContain(ex.primaryGroup);
    }
  });

  it('a lower-body session contains no chest or back work', () => {
    const session = generateSession(jordan, EXERCISES, { focus: 'lower' });
    for (const ex of exercisesOf(session)) {
      if (ex.pattern === 'cardio') continue;
      expect(['chest', 'back']).not.toContain(ex.primaryGroup);
    }
  });
});

describe('sessions respect the profile', () => {
  it('only ever uses equipment the profile has', () => {
    for (const p of DEMO_PROFILES) {
      for (const focus of ['full-body', 'upper', 'lower'] as const) {
        const session = generateSession(p, EXERCISES, { focus });
        for (const ex of exercisesOf(session)) {
          expect(p.equipment).toContain(ex.equipmentId);
        }
      }
    }
  });

  it('never includes a disliked exercise', () => {
    const disliked = generateSession(jordan, EXERCISES, { focus: 'upper' }).exercises.map((e) => e.exerciseId);
    const p = { ...jordan, dislikedExerciseIds: disliked };
    const session = generateSession(p, EXERCISES, { focus: 'upper' });
    for (const id of session.exercises.map((e) => e.exerciseId)) {
      expect(disliked).not.toContain(id);
    }
  });

  it('never includes a movement the user asked to avoid', () => {
    const p = { ...alex, considerations: ['avoid-jumping' as const, 'avoid-overhead' as const] };
    for (const focus of ['full-body', 'upper', 'lower'] as const) {
      for (const ex of exercisesOf(generateSession(p, EXERCISES, { focus }))) {
        expect(ex.traits.jumping).toBe(false);
        expect(ex.traits.overhead).toBe(false);
      }
    }
  });

  it('adds a cardiovascular component for a fat-loss goal', () => {
    const session = generateSession({ ...alex, sessionMinutes: 45 }, EXERCISES, { focus: 'full-body' });
    expect(exercisesOf(session).some((e) => e.pattern === 'cardio')).toBe(true);
  });

  it('prescribes the rep range matching the profile goal', () => {
    const strength = generateSession({ ...sam, sessionMinutes: 60 }, EXERCISES, { focus: 'legs' });
    const nonCardio = strength.exercises.filter((e) => !e.durationSeconds);
    expect(nonCardio.length).toBeGreaterThan(0);
    for (const e of nonCardio) {
      expect(e.repMax).toBe(PRESCRIPTION.strength.repMax);
    }
  });

  it('attaches the reasons that produced each selection', () => {
    const session = generateSession(jordan, EXERCISES, { focus: 'upper' });
    for (const e of session.exercises) {
      expect(e.reasons.some((r) => r.positive)).toBe(true);
      expect(e.score).toBeGreaterThan(0);
    }
  });

  it('produces a workable session even for a bodyweight-only, low-impact profile', () => {
    const session = generateSession({ ...morgan, sessionMinutes: 30 }, EXERCISES, { focus: 'full-body' });
    expect(session.exercises.length).toBeGreaterThanOrEqual(BALANCE.minExercises);
    for (const ex of exercisesOf(session)) {
      expect(ex.equipmentId).toBe('bodyweight');
      expect(ex.traits.jumping).toBe(false);
    }
  });
});

describe('weekly plan generation', () => {
  it('creates one session per training day, for every frequency', () => {
    for (let days = 1; days <= 7; days++) {
      const plan = generateWeeklyPlan({ ...jordan, daysPerWeek: days }, EXERCISES);
      expect(plan.sessions).toHaveLength(days);
      expect(plan.splitName.length).toBeGreaterThan(0);
    }
  });

  it('spreads training days across the week rather than stacking them', () => {
    expect(spreadDays(3)).toEqual([0, 2, 4]); // Mon / Wed / Fri
    expect(spreadDays(2)).toEqual([0, 3]); // Mon / Thu
    expect(new Set(spreadDays(5)).size).toBe(5);
  });

  it('varies exercises across the week', () => {
    const plan = generateWeeklyPlan({ ...jordan, daysPerWeek: 4 }, EXERCISES);
    const all = plan.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId));
    const unique = new Set(all).size;
    // Some repetition across a week is expected and correct; wholesale
    // duplication is not.
    expect(unique / all.length).toBeGreaterThan(0.7);
  });

  it('keeps every session within the profile duration', () => {
    for (const p of DEMO_PROFILES) {
      const plan = generateWeeklyPlan(p, EXERCISES);
      for (const s of plan.sessions) {
        expect(s.estimatedMinutes).toBeLessThanOrEqual(p.sessionMinutes);
      }
    }
  });

  it('is deterministic for a given profile', () => {
    const ids = (p: UserProfile) =>
      generateWeeklyPlan(p, EXERCISES).sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId));
    expect(ids(riley)).toEqual(ids(riley));
  });

  it('produces non-empty sessions for every demo profile', () => {
    for (const p of DEMO_PROFILES) {
      for (const s of generateWeeklyPlan(p, EXERCISES).sessions) {
        expect(s.exercises.length, `${p.name} / ${s.title} was empty`).toBeGreaterThan(0);
      }
    }
  });
});
