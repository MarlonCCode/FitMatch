/**
 * Application state.
 *
 * A single context holding the user's profile, plan, history, favourites and
 * settings, hydrated from IndexedDB on mount and written back on every change.
 *
 * The recommendation engine is deliberately NOT part of this store — it is a
 * set of pure functions in `src/algorithm/` that this layer calls. That keeps
 * the engine testable without React and makes it obvious that state changes
 * can't quietly alter how scoring works.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { UserProfile } from '../types/profile';
import type { SessionLog, WorkoutPlan } from '../types/workout';
import { DEFAULT_SETTINGS, storage, type Settings, type ThemePreference } from './persistence';
import { EXERCISES } from '../data/exercises';
import { generateWeeklyPlan } from '../algorithm/workoutGenerator';
import { AppContext, type AppState } from './appContext';

/** The longest session the app now offers. */
const MAX_SESSION_MINUTES = 60;

/**
 * Brings a stored profile up to date with the current `SessionDuration` union.
 * The 90-minute option was removed — it produced a session identical to the
 * 60-minute one for most goals, because the exercise cap bound before the time
 * budget did. Profiles saved with it are read back as 60 so the Plan and
 * Onboarding pickers still show a selected chip.
 */
function migrateProfile(p: UserProfile | null): UserProfile | null {
  if (!p || p.sessionMinutes <= MAX_SESSION_MINUTES) return p;
  return { ...p, sessionMinutes: MAX_SESSION_MINUTES };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  const [plan, setPlanState] = useState<WorkoutPlan | null>(null);
  const [logs, setLogs] = useState<SessionLog[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  // ── Hydrate once on mount ────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [p, pl, l, f, s] = await Promise.all([
        storage.loadProfile(),
        storage.loadPlan(),
        storage.loadLogs(),
        storage.loadFavorites(),
        storage.loadSettings(),
      ]);
      if (cancelled) return;
      setProfileState(migrateProfile(p));
      setPlanState(pl);
      setLogs(l);
      setFavorites(f);
      setSettings(s);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Theme application ────────────────────────────────────────────
  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [settings.theme]);

  // ── Mutations ────────────────────────────────────────────────────

  const setProfile = useCallback((next: UserProfile) => {
    setProfileState(next);
    void storage.saveProfile(next);
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfileState((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      void storage.saveProfile(next);
      return next;
    });
  }, []);

  const setPlan = useCallback((next: WorkoutPlan | null) => {
    setPlanState(next);
    void storage.savePlan(next);
  }, []);

  const regeneratePlan = useCallback(
    (override?: UserProfile) => {
      const target = override ?? profile;
      if (!target) return null;
      const next = generateWeeklyPlan(target, EXERCISES);
      setPlanState(next);
      void storage.savePlan(next);
      return next;
    },
    [profile]
  );

  const addLog = useCallback((log: SessionLog) => {
    setLogs((current) => {
      // Replace rather than duplicate if this session was already recorded.
      const next = [...current.filter((l) => l.id !== log.id), log];
      void storage.saveLogs(next);
      return next;
    });
  }, []);

  const deleteLog = useCallback((id: string) => {
    setLogs((current) => {
      const next = current.filter((l) => l.id !== id);
      void storage.saveLogs(next);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((exerciseId: string) => {
    setFavorites((current) => {
      const next = current.includes(exerciseId)
        ? current.filter((id) => id !== exerciseId)
        : [...current, exerciseId];
      void storage.saveFavorites(next);
      return next;
    });
  }, []);

  const toggleDislike = useCallback((exerciseId: string) => {
    setProfileState((current) => {
      if (!current) return current;
      const disliked = current.dislikedExerciseIds.includes(exerciseId);
      const next: UserProfile = {
        ...current,
        dislikedExerciseIds: disliked
          ? current.dislikedExerciseIds.filter((id) => id !== exerciseId)
          : [...current.dislikedExerciseIds, exerciseId],
      };
      void storage.saveProfile(next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      void storage.saveSettings(next);
      return next;
    });
  }, []);

  const resetAll = useCallback(async () => {
    await storage.clearAll();
    setProfileState(null);
    setPlanState(null);
    setLogs([]);
    setFavorites([]);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      hydrated,
      profile,
      plan,
      logs,
      favorites,
      settings,
      setProfile,
      updateProfile,
      regeneratePlan,
      setPlan,
      addLog,
      deleteLog,
      toggleFavorite,
      isFavorite: (id: string) => favorites.includes(id),
      toggleDislike,
      isDisliked: (id: string) => profile?.dislikedExerciseIds.includes(id) ?? false,
      updateSettings,
      resetAll,
    }),
    [
      hydrated,
      profile,
      plan,
      logs,
      favorites,
      settings,
      setProfile,
      updateProfile,
      regeneratePlan,
      setPlan,
      addLog,
      deleteLog,
      toggleFavorite,
      toggleDislike,
      updateSettings,
      resetAll,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function applyTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  const dark =
    preference === 'dark' ||
    (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
}
