/**
 * The app-state context and its accessor hook.
 *
 * Kept in a separate module from `AppStore.tsx` deliberately: React Fast
 * Refresh can only preserve a module's state when that module exports *only*
 * components. A file exporting both `AppProvider` and `useApp` gets fully
 * re-evaluated on edit, which creates a new context object while mounted
 * consumers still hold the old one — surfacing as a spurious
 * "useApp must be used inside <AppProvider>" during development.
 */

import { createContext, useContext } from 'react';
import type { UserProfile } from '../types/profile';
import type { SessionLog, WorkoutPlan } from '../types/workout';
import type { Settings } from './persistence';

export interface AppState {
  /** True once IndexedDB has been read — used to gate the first render. */
  hydrated: boolean;
  profile: UserProfile | null;
  plan: WorkoutPlan | null;
  logs: SessionLog[];
  favorites: string[];
  settings: Settings;

  setProfile: (profile: UserProfile) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  /** Rebuilds the weekly plan from the current profile. */
  regeneratePlan: (profile?: UserProfile) => WorkoutPlan | null;
  setPlan: (plan: WorkoutPlan | null) => void;

  addLog: (log: SessionLog) => void;
  deleteLog: (id: string) => void;

  toggleFavorite: (exerciseId: string) => void;
  isFavorite: (exerciseId: string) => boolean;

  toggleDislike: (exerciseId: string) => void;
  isDisliked: (exerciseId: string) => boolean;

  updateSettings: (patch: Partial<Settings>) => void;
  resetAll: () => Promise<void>;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
