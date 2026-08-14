/**
 * Local-first persistence.
 *
 * Everything FitMatch stores lives in the browser's IndexedDB on the user's own
 * device. There is no backend, no account and no network call anywhere in the
 * app — the exercise catalogue ships with the bundle and the recommendation
 * engine runs locally.
 *
 * `idb-keyval` is used rather than localStorage because session history and
 * plans are structured data that would otherwise need serialising by hand, and
 * because IndexedDB isn't subject to localStorage's ~5 MB ceiling.
 */

import { del, get, set } from 'idb-keyval';
import type { UserProfile } from '../types/profile';
import type { SessionLog, WorkoutPlan } from '../types/workout';

const KEYS = {
  profile: 'fitmatch:profile',
  plan: 'fitmatch:plan',
  logs: 'fitmatch:logs',
  favorites: 'fitmatch:favorites',
  settings: 'fitmatch:settings',
  activeSession: 'fitmatch:active-session',
} as const;

export type ThemePreference = 'light' | 'dark' | 'system';

export interface Settings {
  theme: ThemePreference;
  /** Whether onboarding has been completed at least once. */
  onboarded: boolean;
  /** Play a sound when a rest timer finishes. */
  restTimerSound: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  onboarded: false,
  restTimerSound: true,
};

/**
 * Reads a value, falling back to `fallback` if it is missing or if storage is
 * unavailable (private browsing, disabled IndexedDB). Storage failures must
 * never break the app — the engine works fine without persistence.
 */
async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const value = await get<T>(key);
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

async function write<T>(key: string, value: T): Promise<void> {
  try {
    await set(key, value);
  } catch {
    // Storage unavailable — the session continues in memory.
  }
}

export const storage = {
  loadProfile: () => read<UserProfile | null>(KEYS.profile, null),
  saveProfile: (p: UserProfile) => write(KEYS.profile, p),

  loadPlan: () => read<WorkoutPlan | null>(KEYS.plan, null),
  savePlan: (p: WorkoutPlan | null) => write(KEYS.plan, p),

  loadLogs: () => read<SessionLog[]>(KEYS.logs, []),
  saveLogs: (l: SessionLog[]) => write(KEYS.logs, l),

  loadFavorites: () => read<string[]>(KEYS.favorites, []),
  saveFavorites: (f: string[]) => write(KEYS.favorites, f),

  loadSettings: () => read<Settings>(KEYS.settings, DEFAULT_SETTINGS),
  saveSettings: (s: Settings) => write(KEYS.settings, s),

  loadActiveSession: <T>() => read<T | null>(KEYS.activeSession, null),
  saveActiveSession: <T>(s: T | null) => write(KEYS.activeSession, s),

  /** Wipes every FitMatch key. Used by "Reset all data" in settings. */
  async clearAll(): Promise<void> {
    await Promise.all(Object.values(KEYS).map((k) => del(k).catch(() => undefined)));
  },
};

/** Exports the user's data as a JSON blob so they can keep their own copy. */
export async function exportData(): Promise<string> {
  const [profile, plan, logs, favorites, settings] = await Promise.all([
    storage.loadProfile(),
    storage.loadPlan(),
    storage.loadLogs(),
    storage.loadFavorites(),
    storage.loadSettings(),
  ]);
  return JSON.stringify(
    { version: 1, exportedAt: new Date().toISOString(), profile, plan, logs, favorites, settings },
    null,
    2
  );
}
