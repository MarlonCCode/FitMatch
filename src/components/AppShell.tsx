import clsx from 'clsx';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../store/appContext';
import { DEMO_PERSONAS } from '../data/demoProfiles';
import { EXERCISE_COUNT } from '../data/exercises';

const NAV = [
  { to: '/', label: 'Home', icon: '◈' },
  { to: '/discover', label: 'Discover', icon: '◎' },
  { to: '/plan', label: 'Plan', icon: '▤' },
  { to: '/progress', label: 'Progress', icon: '◪' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

/**
 * Application shell: a sidebar on desktop, a fixed tab bar on mobile.
 *
 * Mobile-first — the tab bar is the primary navigation and the sidebar is the
 * enhancement, not the other way round.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  // Workout mode is deliberately chrome-free, so the shell steps aside.
  const distractionFree = location.pathname.startsWith('/workout/');

  if (distractionFree) return <>{children}</>;

  return (
    <div className="min-h-dvh bg-canvas">
      <DesktopSidebar />
      <div className="lg:pl-60">
        <TopBar />
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pb-12">{children}</main>
      </div>
      <MobileTabBar />
    </div>
  );
}

function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--color-accent)] text-[var(--color-accent-contrast)] font-black text-sm"
        aria-hidden
      >
        FM
      </span>
      {!compact && (
        <span className="font-black tracking-tight text-lg leading-none">
          Fit<span className="text-accent">Match</span>
        </span>
      )}
    </div>
  );
}

function DesktopSidebar() {
  return (
    // `overflow-y-auto` so the nav stays reachable on a short viewport — a
    // fixed full-height column with visible overflow would clip unscrollably.
    <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col overflow-y-auto border-r border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-6">
      <NavLink to="/" className="px-2">
        <Wordmark />
      </NavLink>

      <nav className="mt-8 flex-1 space-y-1" aria-label="Main">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all',
                isActive
                  ? 'bg-[var(--color-accent)]/12 text-accent'
                  : 'text-muted hover:bg-[var(--color-surface-sunken)] hover:text-[var(--color-text)]'
              )
            }
          >
            <span aria-hidden className="text-base w-5 text-center">
              {item.icon}
            </span>
            {item.label}
          </NavLink>
        ))}
      </nav>

      <p className="px-3 text-[11px] leading-relaxed text-faint">
        {EXERCISE_COUNT.toLocaleString()} exercises · scored on device
      </p>
    </aside>
  );
}

function TopBar() {
  const { profile } = useApp();

  return (
    // Explicit height, shared with anything that sticks below it via
    // --app-header-height. Previously the header measured 61px while the
    // Discover filter bar offset by a hardcoded 57px, leaving a 4px gap that
    // content visibly scrolled through.
    <header className="sticky top-0 z-30 h-[var(--app-header-height)] border-b border-[var(--color-border)] bg-[var(--color-canvas)]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <NavLink to="/" className="lg:hidden">
          <Wordmark />
        </NavLink>
        <div className="hidden lg:block text-sm text-muted">
          {profile ? (
            <>
              Training as <span className="font-semibold text-[var(--color-text)]">{profile.name}</span>
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <DemoSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/**
 * Instant switching between the preconfigured demo personas.
 *
 * Switching regenerates the plan from the new profile immediately, so the whole
 * app — recommendations, workout, dashboard — reflects the persona at once.
 */
function DemoSwitcher() {
  const { profile, setProfile, regeneratePlan } = useApp();
  const [open, setOpen] = useState(false);

  const select = (index: number) => {
    const next = DEMO_PERSONAS[index].profile;
    setProfile(next);
    regeneratePlan(next);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full border border-[var(--color-border-strong)] px-3 h-9 text-xs font-semibold transition-colors hover:border-[var(--color-accent)]"
      >
        <span
          className="grid h-5 w-5 place-items-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-contrast)] text-[10px] font-black"
          aria-hidden
        >
          {profile?.name?.[0]?.toUpperCase() ?? '?'}
        </span>
        <span className="hidden sm:inline">{profile?.name ?? 'Profile'}</span>
        <span aria-hidden className="text-[8px] text-faint">
          ▼
        </span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-2 w-80 surface p-2 shadow-lifted animate-[var(--animate-scale-in)]"
          >
            <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-faint">
              Demo profiles
            </p>
            {DEMO_PERSONAS.map((persona, i) => {
              const active = profile?.id === persona.profile.id;
              return (
                <button
                  key={persona.profile.id}
                  role="menuitem"
                  onClick={() => select(i)}
                  className={clsx(
                    'w-full rounded-xl px-3 py-2.5 text-left transition-colors',
                    active ? 'bg-[var(--color-accent)]/12' : 'hover:bg-[var(--color-surface-sunken)]'
                  )}
                >
                  <p className={clsx('text-sm font-semibold', active && 'text-accent')}>
                    {persona.profile.name}
                  </p>
                  <p className="text-[11px] text-muted">{persona.tagline}</p>
                </button>
              );
            })}
            <NavLink
              to="/onboarding"
              onClick={() => setOpen(false)}
              className="mt-1 block rounded-xl px-3 py-2.5 text-sm font-semibold text-muted transition-colors hover:bg-[var(--color-surface-sunken)] hover:text-[var(--color-text)]"
            >
              + Build my own profile
            </NavLink>
          </div>
        </>
      )}
    </div>
  );
}

function ThemeToggle() {
  const { settings, updateSettings } = useApp();
  const next = settings.theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      onClick={() => updateSettings({ theme: next })}
      aria-label={`Switch to ${next} theme`}
      className="grid h-9 w-9 place-items-center rounded-full border border-[var(--color-border-strong)] text-sm transition-colors hover:border-[var(--color-accent)]"
    >
      <span aria-hidden>{settings.theme === 'dark' ? '☾' : '☀'}</span>
    </button>
  );
}

function MobileTabBar() {
  return (
    <nav
      aria-label="Main"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors',
                isActive ? 'text-accent' : 'text-faint'
              )
            }
          >
            <span aria-hidden className="text-lg leading-none">
              {item.icon}
            </span>
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
