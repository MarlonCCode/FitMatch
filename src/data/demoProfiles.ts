/**
 * Preconfigured demo personas.
 *
 * These exist so the app can be demonstrated end-to-end without filling in
 * onboarding, and so the test suite can assert that meaningfully different
 * profiles produce meaningfully different recommendations.
 *
 * They double as the six test profiles the algorithm suite exercises.
 */

import type { UserProfile } from '../types/profile';

/** Fills in the boilerplate so each persona below reads as just its intent. */
function persona(partial: Omit<UserProfile, 'createdAt' | 'isDemo'>): UserProfile {
  return {
    ...partial,
    // Fixed date so demo data is deterministic and diffable.
    createdAt: '2026-01-01T00:00:00.000Z',
    isDemo: true,
  };
}

export interface DemoPersona {
  profile: UserProfile;
  /** One-line description shown on the persona switcher. */
  tagline: string;
  /** What this persona is meant to demonstrate about the engine. */
  demonstrates: string;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    tagline: 'Beginner · Home · Bodyweight + dumbbells',
    demonstrates:
      'Limited equipment and a beginner level: recommendations stay accessible and never require gear the user lacks.',
    profile: persona({
      id: 'demo-alex',
      name: 'Alex',
      metrics: { age: 28, heightCm: 175, weightKg: 90 },
      experience: 'beginner',
      activityLevel: 'lightly-active',
      goals: { primary: 'fat-loss', secondary: 'general-fitness', primaryWeight: 65 },
      equipment: ['bodyweight', 'dumbbell'],
      location: 'home',
      sessionMinutes: 30,
      daysPerWeek: 3,
      priorityMuscles: ['core', 'glutes'],
      dislikedExerciseIds: [],
      considerations: ['prefer-low-impact'],
      units: 'metric',
    }),
  },
  {
    tagline: 'Intermediate · Full gym · Muscle building',
    demonstrates:
      'A full gym and a hypertrophy goal: loadable compound and isolation work dominates the ranking.',
    profile: persona({
      id: 'demo-jordan',
      name: 'Jordan',
      metrics: { age: 32, heightCm: 180, weightKg: 82, bodyFatPercent: 18 },
      experience: 'intermediate',
      activityLevel: 'moderately-active',
      goals: { primary: 'muscle-building', secondary: 'strength', primaryWeight: 70 },
      equipment: ['bodyweight', 'dumbbell', 'barbell', 'cable', 'machine', 'smith', 'kettlebell', 'bands'],
      location: 'gym',
      sessionMinutes: 60,
      daysPerWeek: 4,
      priorityMuscles: ['chest', 'back', 'shoulders'],
      dislikedExerciseIds: [],
      considerations: [],
      units: 'metric',
    }),
  },
  {
    tagline: 'Advanced · Full gym · Strength',
    demonstrates:
      'An advanced lifter: heavy compound patterns rank highest and high-difficulty movements are no longer penalised.',
    profile: persona({
      id: 'demo-sam',
      name: 'Sam',
      metrics: { age: 35, heightCm: 178, weightKg: 88, bodyFatPercent: 14 },
      experience: 'advanced',
      activityLevel: 'very-active',
      goals: { primary: 'strength', secondary: 'muscle-building', primaryWeight: 75 },
      equipment: [
        'bodyweight',
        'dumbbell',
        'barbell',
        'cable',
        'machine',
        'smith',
        'kettlebell',
        'bands',
        'weighted',
        'medicine-ball',
      ],
      location: 'gym',
      sessionMinutes: 60,
      daysPerWeek: 5,
      priorityMuscles: ['back', 'quadriceps', 'glutes'],
      dislikedExerciseIds: [],
      considerations: [],
      units: 'metric',
    }),
  },
  {
    tagline: 'Novice · Anywhere · Cardiovascular fitness',
    demonstrates:
      'A cardio-first goal: continuous and full-body movements outrank isolation work entirely.',
    profile: persona({
      id: 'demo-riley',
      name: 'Riley',
      metrics: { age: 41, heightCm: 168, weightKg: 71 },
      experience: 'novice',
      activityLevel: 'lightly-active',
      goals: { primary: 'cardio', secondary: 'endurance', primaryWeight: 60 },
      equipment: ['bodyweight', 'rope', 'cardio-machine', 'bands'],
      location: 'anywhere',
      sessionMinutes: 30,
      daysPerWeek: 4,
      priorityMuscles: [],
      dislikedExerciseIds: [],
      considerations: [],
      units: 'metric',
    }),
  },
  {
    tagline: 'Beginner · Home · Bodyweight only, low impact',
    demonstrates:
      'The most constrained case: bodyweight only, jumping and high-impact movements excluded by choice.',
    profile: persona({
      id: 'demo-morgan',
      name: 'Morgan',
      metrics: { age: 52, heightCm: 163, weightKg: 68 },
      experience: 'beginner',
      activityLevel: 'sedentary',
      goals: { primary: 'general-fitness', secondary: 'mobility', primaryWeight: 60 },
      equipment: ['bodyweight'],
      location: 'home',
      sessionMinutes: 20,
      daysPerWeek: 3,
      priorityMuscles: ['core'],
      dislikedExerciseIds: [],
      considerations: ['avoid-jumping', 'avoid-high-impact', 'prefer-low-complexity'],
      units: 'metric',
    }),
  },
  {
    tagline: 'Intermediate · Gym · Hypertrophy, arms & shoulders',
    demonstrates:
      'Muscle prioritisation: the same equipment as Jordan, but the ranking shifts to the prioritised groups.',
    profile: persona({
      id: 'demo-casey',
      name: 'Casey',
      metrics: { age: 26, heightCm: 172, weightKg: 74, bodyFatPercent: 21 },
      experience: 'intermediate',
      activityLevel: 'moderately-active',
      goals: { primary: 'muscle-building', secondary: 'fat-loss', primaryWeight: 60 },
      equipment: ['bodyweight', 'dumbbell', 'barbell', 'cable', 'machine', 'bands'],
      location: 'gym',
      sessionMinutes: 45,
      daysPerWeek: 4,
      priorityMuscles: ['arms', 'shoulders'],
      dislikedExerciseIds: [],
      considerations: ['avoid-overhead'],
      units: 'metric',
    }),
  },
];

export const DEMO_PROFILES: UserProfile[] = DEMO_PERSONAS.map((p) => p.profile);

export function getDemoProfile(id: string): UserProfile | undefined {
  return DEMO_PROFILES.find((p) => p.id === id);
}

/** A blank profile used as the starting point for onboarding. */
export function emptyProfile(): UserProfile {
  return {
    id: `profile-${Date.now()}`,
    name: '',
    metrics: {},
    experience: 'beginner',
    activityLevel: 'lightly-active',
    goals: { primary: 'general-fitness', secondary: null, primaryWeight: 100 },
    equipment: ['bodyweight'],
    location: 'home',
    sessionMinutes: 30,
    daysPerWeek: 3,
    priorityMuscles: [],
    dislikedExerciseIds: [],
    considerations: [],
    units: 'metric',
    createdAt: new Date().toISOString(),
  };
}
