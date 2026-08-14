import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import {
  computeExerciseStats,
  personalRecords,
  startOfIsoWeek,
  suggestProgression,
  summarizeProgress,
} from './progression';
import { PROGRESSION } from './config';
import type { SessionLog, SetLog } from '../types/workout';

const barbellSquat = EXERCISES.find((e) => e.name === 'barbell full squat')!;
const bench = EXERCISES.find((e) => e.name === 'barbell bench press')!;
const pushup = EXERCISES.find((e) => e.equipmentId === 'bodyweight' && /push-up/i.test(e.name))!;

const set = (weightKg: number, reps: number): SetLog => ({
  weightKg,
  reps,
  completedAt: '2026-01-01T10:00:00.000Z',
});

/** Builds a completed session log for one exercise. */
const session = (id: string, date: string, exerciseId: string, sets: SetLog[]): SessionLog => ({
  id,
  profileId: 'p1',
  title: 'Test session',
  startedAt: date,
  completedAt: date,
  exercises: [{ exerciseId, sets }],
});

const range = { repMin: 8, repMax: 12 };

describe('progression suggestions', () => {
  it('reports insufficient data before any session is logged', () => {
    const s = suggestProgression(bench, [], range);
    expect(s.action).toBe('insufficient-data');
  });

  it('suggests adding load when every set reached the top of the range', () => {
    const logs = [session('s1', '2026-01-01', bench.id, [set(60, 12), set(60, 12), set(60, 12)])];
    const s = suggestProgression(bench, logs, range);
    expect(s.action).toBe('increase-load');
    expect(s.suggestedWeightKg).toBe(60 + PROGRESSION.upperBodyIncrementKg);
  });

  it('uses the larger increment for lower-body movements', () => {
    const logs = [session('s1', '2026-01-01', barbellSquat.id, [set(100, 12), set(100, 12), set(100, 12)])];
    const s = suggestProgression(barbellSquat, logs, range);
    expect(s.action).toBe('increase-load');
    expect(s.suggestedWeightKg).toBe(100 + PROGRESSION.lowerBodyIncrementKg);
  });

  it('does not suggest adding load when one set fell short', () => {
    const logs = [session('s1', '2026-01-01', bench.id, [set(60, 12), set(60, 12), set(60, 10)])];
    expect(suggestProgression(bench, logs, range).action).toBe('hold');
  });

  it('progresses bodyweight movements by reps rather than load', () => {
    const logs = [session('s1', '2026-01-01', pushup.id, [set(0, 12), set(0, 12), set(0, 12)])];
    const s = suggestProgression(pushup, logs, range);
    expect(s.action).toBe('increase-reps');
    expect(s.suggestedReps).toBe(range.repMax + PROGRESSION.bodyweightRepIncrement);
    expect(s.suggestedWeightKg).toBeUndefined();
  });

  it('suggests holding after consecutive sessions below the range', () => {
    const logs = [
      session('s1', '2026-01-01', bench.id, [set(80, 5), set(80, 4)]),
      session('s2', '2026-01-08', bench.id, [set(80, 5), set(80, 4)]),
    ];
    const s = suggestProgression(bench, logs, range);
    expect(s.action).toBe('hold');
    expect(s.rationale).toContain('Holding this load');
  });

  it('explains every suggestion in plain language', () => {
    const logs = [session('s1', '2026-01-01', bench.id, [set(60, 12), set(60, 12)])];
    const s = suggestProgression(bench, logs, range);
    expect(s.rationale.length).toBeGreaterThan(20);
    // No claim of medical or physiological optimality.
    expect(s.rationale.toLowerCase()).not.toContain('optimal');
  });

  it('is deterministic', () => {
    const logs = [session('s1', '2026-01-01', bench.id, [set(60, 12), set(60, 12), set(60, 12)])];
    expect(suggestProgression(bench, logs, range)).toEqual(suggestProgression(bench, logs, range));
  });

  it('ignores skipped exercises', () => {
    const logs: SessionLog[] = [
      {
        id: 's1',
        profileId: 'p1',
        title: 'x',
        startedAt: '2026-01-01',
        completedAt: '2026-01-01',
        exercises: [{ exerciseId: bench.id, sets: [set(60, 12)], skipped: true }],
      },
    ];
    expect(suggestProgression(bench, logs, range).action).toBe('insufficient-data');
  });
});

describe('exercise statistics', () => {
  const logs = [
    session('s1', '2026-01-01T10:00:00.000Z', bench.id, [set(20, 10), set(20, 9), set(20, 8)]),
    session('s2', '2026-01-08T10:00:00.000Z', bench.id, [set(20, 12), set(20, 11), set(20, 10)]),
    session('s3', '2026-01-15T10:00:00.000Z', bench.id, [set(22.5, 9), set(22.5, 8), set(22.5, 8)]),
  ];

  it('aggregates volume as the sum of weight × reps', () => {
    const stats = computeExerciseStats(logs, bench.id);
    const expected = 20 * (10 + 9 + 8) + 20 * (12 + 11 + 10) + 22.5 * (9 + 8 + 8);
    expect(stats.totalVolumeKg).toBeCloseTo(expected, 5);
  });

  it('counts sessions, sets and reps', () => {
    const stats = computeExerciseStats(logs, bench.id);
    expect(stats.sessions).toBe(3);
    expect(stats.totalSets).toBe(9);
    expect(stats.totalReps).toBe(10 + 9 + 8 + 12 + 11 + 10 + 9 + 8 + 8);
  });

  it('tracks personal records', () => {
    const stats = computeExerciseStats(logs, bench.id);
    expect(stats.bestWeightKg).toBe(22.5);
    expect(stats.bestReps).toBe(12);
    expect(stats.bestSetVolumeKg).toBe(20 * 12);
  });

  it('builds an oldest-first volume series for charting', () => {
    const stats = computeExerciseStats(logs, bench.id);
    expect(stats.volumeSeries).toHaveLength(3);
    expect(stats.volumeSeries[0].volumeKg).toBeLessThan(stats.volumeSeries[1].volumeKg);
    expect(stats.volumeSeries[2].topSetKg).toBe(22.5);
  });

  it('returns an empty result for an exercise never logged', () => {
    const stats = computeExerciseStats(logs, 'nonexistent');
    expect(stats.sessions).toBe(0);
    expect(stats.totalVolumeKg).toBe(0);
  });

  it('ignores sessions that were never completed', () => {
    const incomplete: SessionLog = {
      id: 's4',
      profileId: 'p1',
      title: 'x',
      startedAt: '2026-01-22T10:00:00.000Z',
      exercises: [{ exerciseId: bench.id, sets: [set(100, 10)] }],
    };
    expect(computeExerciseStats([...logs, incomplete], bench.id).sessions).toBe(3);
  });
});

describe('progress summary', () => {
  it('counts completed sessions and sessions in the current week', () => {
    const now = new Date('2026-02-04T12:00:00.000Z'); // a Wednesday
    const monday = startOfIsoWeek(now).toISOString();
    const logs = [
      session('s1', '2026-01-01T10:00:00.000Z', bench.id, [set(60, 10)]),
      session('s2', monday, bench.id, [set(60, 10)]),
      session('s3', '2026-02-03T10:00:00.000Z', bench.id, [set(60, 10)]),
    ];
    const summary = summarizeProgress(logs, now);
    expect(summary.totalSessions).toBe(3);
    expect(summary.sessionsThisWeek).toBe(2);
  });

  it('computes a volume trend against the previous 30-day window', () => {
    const now = new Date('2026-03-01T12:00:00.000Z');
    const logs = [
      session('old', '2026-01-15T10:00:00.000Z', bench.id, [set(50, 10)]), // previous window
      session('new', '2026-02-20T10:00:00.000Z', bench.id, [set(100, 10)]), // current window
    ];
    const summary = summarizeProgress(logs, now);
    expect(summary.volumeTrendPercent).toBeCloseTo(100, 5);
  });

  it('reports no trend when there is no prior window to compare against', () => {
    const now = new Date('2026-03-01T12:00:00.000Z');
    const logs = [session('s1', '2026-02-25T10:00:00.000Z', bench.id, [set(60, 10)])];
    expect(summarizeProgress(logs, now).volumeTrendPercent).toBeNull();
  });

  it('handles an empty history without throwing', () => {
    const summary = summarizeProgress([]);
    expect(summary.totalSessions).toBe(0);
    expect(summary.streakWeeks).toBe(0);
    expect(summary.volumeTrendPercent).toBeNull();
  });

  it('ranks personal records by set volume', () => {
    const logs = [
      session('s1', '2026-01-01T10:00:00.000Z', bench.id, [set(60, 10)]),
      session('s2', '2026-01-08T10:00:00.000Z', barbellSquat.id, [set(100, 10)]),
    ];
    const prs = personalRecords(logs);
    expect(prs[0].exerciseId).toBe(barbellSquat.id);
    expect(prs).toHaveLength(2);
  });

  it('starts the week on Monday', () => {
    // 2026-02-04 is a Wednesday; the week starts on the 2nd.
    expect(startOfIsoWeek(new Date('2026-02-04T12:00:00Z')).getDate()).toBe(2);
  });
});
