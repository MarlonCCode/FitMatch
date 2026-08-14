import { useNavigate } from 'react-router-dom';
import { useApp } from '../store/appContext';
import { DEMO_PERSONAS } from '../data/demoProfiles';
import { EXERCISE_COUNT } from '../data/exercises';
import { Button } from '../components/ui/Button';

/**
 * First-run screen. Offers the two ways in: build a profile, or load a demo
 * persona and see the whole app populated immediately.
 */
export default function Welcome() {
  const navigate = useNavigate();
  const { setProfile, regeneratePlan, updateSettings } = useApp();

  const loadDemo = (index: number) => {
    const persona = DEMO_PERSONAS[index].profile;
    setProfile(persona);
    regeneratePlan(persona);
    updateSettings({ onboarded: true });
    navigate('/');
  };

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-20">
        <div className="animate-[var(--animate-fade-up)]">
          <div className="flex items-center gap-3">
            <span
              className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--color-accent)] text-lg font-black text-[var(--color-accent-contrast)]"
              aria-hidden
            >
              FM
            </span>
            <span className="text-2xl font-black tracking-tight">
              Fit<span className="text-accent">Match</span>
            </span>
          </div>

          <h1 className="mt-10 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            What exercises are the best match for{' '}
            <span className="text-accent">you</span>?
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            FitMatch scores all {EXERCISE_COUNT.toLocaleString()} exercises in an open dataset
            against your goal, equipment, experience and preferences — and explains every single
            recommendation.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => navigate('/onboarding')}>
              Build my profile
            </Button>
            <Button size="lg" variant="secondary" onClick={() => loadDemo(0)}>
              Try a demo profile
            </Button>
          </div>
        </div>

        <div
          className="mt-16 grid gap-4 sm:grid-cols-3 animate-[var(--animate-fade-up)]"
          style={{ animationDelay: '120ms' }}
        >
          <Feature
            icon="🧮"
            title="Deterministic"
            body="A transparent weighted algorithm — no AI, no model, no external service. The same profile always gives the same answer."
          />
          <Feature
            icon="💬"
            title="Explainable"
            body="Never just “recommended for you”. Every score shows its six components and the reasoning behind each one."
          />
          <Feature
            icon="🔒"
            title="Local-first"
            body="Your profile, workouts and history stay in this browser. No account, no server, works offline."
          />
        </div>

        <section
          className="mt-16 animate-[var(--animate-fade-up)]"
          style={{ animationDelay: '200ms' }}
          aria-labelledby="personas-heading"
        >
          <h2 id="personas-heading" className="text-lg font-black tracking-tight">
            Or start from a demo profile
          </h2>
          <p className="mt-1 text-sm text-muted">
            Six preconfigured personas. Each one demonstrates a different part of the engine.
          </p>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {DEMO_PERSONAS.map((persona, i) => (
              <button
                key={persona.profile.id}
                type="button"
                onClick={() => loadDemo(i)}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--color-accent)] hover:shadow-lifted"
              >
                <p className="font-bold">{persona.profile.name}</p>
                <p className="mt-0.5 text-xs font-medium text-accent">{persona.tagline}</p>
                <p className="mt-2 text-xs leading-relaxed text-muted">{persona.demonstrates}</p>
              </button>
            ))}
          </div>
        </section>

        <p className="mt-14 text-xs leading-relaxed text-faint">
          FitMatch is not a medical service and does not provide medical advice. Exercise data from{' '}
          <a
            href="https://github.com/hasaneyldrm/exercises-dataset"
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2"
          >
            hasaneyldrm/exercises-dataset
          </a>{' '}
          (MIT). Exercise media ©{' '}
          <a
            href="https://gymvisual.com/"
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2"
          >
            Gym visual
          </a>{' '}
          — licensed separately from the data.
        </p>
      </div>
    </div>
  );
}

function Feature({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="surface p-5">
      <div className="text-2xl" aria-hidden>
        {icon}
      </div>
      <h3 className="mt-3 font-bold">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">{body}</p>
    </div>
  );
}
