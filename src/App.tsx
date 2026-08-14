import { Component, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './store/AppStore';
import { useApp } from './store/appContext';
import { AppShell } from './components/AppShell';
import { ScrollToTop } from './components/ScrollToTop';
import { ErrorState, PageLoader } from './components/ui/States';
import Welcome from './pages/Welcome';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Discover from './pages/Discover';
import ExerciseDetail from './pages/ExerciseDetail';
import Plan from './pages/Plan';
import Progress from './pages/Progress';
import Settings from './pages/Settings';
import WorkoutMode from './pages/WorkoutMode';

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        {/* Outside <Router> so it applies to the standalone routes too. */}
        <ScrollToTop />
        <Router />
      </AppProvider>
    </ErrorBoundary>
  );
}

function Router() {
  const { hydrated, profile } = useApp();
  const location = useLocation();

  // Gate the first paint on IndexedDB so we never flash the welcome screen at a
  // returning user.
  if (!hydrated) return <PageLoader />;

  // Onboarding and welcome render outside the shell.
  const standalone = ['/welcome', '/onboarding'].includes(location.pathname);

  if (!profile && !standalone) {
    return <Navigate to="/welcome" replace />;
  }

  if (standalone) {
    return (
      <Routes>
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/onboarding" element={<Onboarding />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/exercise/:id" element={<ExerciseDetail />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/workout/:sessionId" element={<WorkoutMode />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

/**
 * Catches render errors so a failure in one view doesn't blank the app.
 * Nothing is reported anywhere — there is no telemetry in FitMatch.
 */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid min-h-dvh place-items-center bg-canvas p-6">
          <div className="w-full max-w-md">
            <ErrorState
              description={
                <>
                  FitMatch hit an unexpected error and stopped rendering. Your saved data is
                  untouched.
                  <br />
                  <code className="mt-3 block text-[11px] text-faint">
                    {this.state.error.message}
                  </code>
                </>
              }
              onRetry={() => window.location.reload()}
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
