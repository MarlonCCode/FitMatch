import { useState } from 'react';
import { useApp } from '../store/appContext';
import { exportData } from '../store/persistence';
import { EXERCISE_COUNT, EQUIPMENT_WITH_COUNTS, FACETS } from '../data/exercises';
import { SCORE_WEIGHTS, COMPONENT_LABELS, type ScoreComponent } from '../algorithm/config';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Field } from '../components/ui/Field';
import type { ThemePreference } from '../store/persistence';
import type { UnitSystem } from '../types/profile';

/**
 * Settings, plus the transparency and licensing disclosures.
 *
 * The dataset and media licensing notes live here rather than being buried in
 * the README, because the media terms materially affect what a user may do with
 * this app.
 */
export default function Settings() {
  const { profile, settings, updateSettings, updateProfile, resetAll, logs } = useApp();
  const [confirmReset, setConfirmReset] = useState(false);
  const [exported, setExported] = useState<string | null>(null);

  if (!profile) return null;

  const handleExport = async () => {
    const json = await exportData();
    setExported(json);
  };

  return (
    <div className="space-y-8 py-4">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Your data, how FitMatch works, and where its content comes from.
        </p>
      </header>

      {/* ── Appearance ───────────────────────────────────────────── */}
      <section className="surface space-y-5 p-5" aria-labelledby="appearance-heading">
        <h2 id="appearance-heading" className="text-lg font-black tracking-tight">
          Appearance
        </h2>

        <Field label="Theme">
          <div className="flex flex-wrap gap-2">
            {(['light', 'dark', 'system'] as ThemePreference[]).map((theme) => (
              <Chip
                key={theme}
                selected={settings.theme === theme}
                onClick={() => updateSettings({ theme })}
              >
                {theme === 'light' ? '☀ Light' : theme === 'dark' ? '☾ Dark' : '⚙ System'}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Units">
          <div className="flex flex-wrap gap-2">
            {(['metric', 'imperial'] as UnitSystem[]).map((units) => (
              <Chip
                key={units}
                selected={profile.units === units}
                onClick={() => updateProfile({ units })}
              >
                {units === 'metric' ? 'Metric (kg)' : 'Imperial (lb)'}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Rest timer">
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={settings.restTimerSound}
              onChange={(e) => updateSettings({ restTimerSound: e.target.checked })}
              className="h-4 w-4 rounded accent-[var(--color-accent)]"
            />
            Play a sound when rest finishes
          </label>
        </Field>
      </section>

      {/* ── How scoring works ────────────────────────────────────── */}
      <section className="surface space-y-4 p-5" aria-labelledby="algorithm-heading">
        <div>
          <h2 id="algorithm-heading" className="text-lg font-black tracking-tight">
            How your matches are scored
          </h2>
          <p className="mt-1 text-sm text-muted">
            Every score is a weighted sum of six factors. The engine is entirely deterministic —
            no AI, no model, no external service. The same profile always produces the same result.
          </p>
        </div>

        <div className="space-y-2">
          {(Object.keys(SCORE_WEIGHTS) as ScoreComponent[]).map((key) => (
            <div key={key} className="flex items-center gap-3">
              <span className="w-32 shrink-0 text-sm font-medium">{COMPONENT_LABELS[key]}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-surface-sunken)]">
                <div
                  className="h-full rounded-full bg-[var(--color-accent)]"
                  style={{ width: `${SCORE_WEIGHTS[key] * 100}%` }}
                />
              </div>
              <span className="w-10 shrink-0 text-right text-sm font-bold tabular-nums">
                {Math.round(SCORE_WEIGHTS[key] * 100)}%
              </span>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-sunken)] p-4">
          <p className="text-xs leading-relaxed text-muted">
            <strong className="text-[var(--color-text)]">On body composition.</strong> Age, height,
            body weight and body-fat percentage are stored for your own reference and are not
            inputs to any of the six factors above. No physical measurement you enter can lower an
            exercise's score or exclude it from your recommendations — the test suite asserts this
            directly. Body-fat percentage is optional and is not treated as a medical indicator.
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4">
          <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300">
            <strong>FitMatch is not a medical service.</strong> It does not diagnose, treat or give
            medical advice. Movement preferences are exercise-selection filters only. If you have
            pain, injury, or a medical condition, consult an appropriate healthcare professional.
          </p>
        </div>
      </section>

      {/* ── Dataset ──────────────────────────────────────────────── */}
      <section className="surface space-y-4 p-5" aria-labelledby="dataset-heading">
        <div>
          <h2 id="dataset-heading" className="text-lg font-black tracking-tight">
            Dataset &amp; licensing
          </h2>
          <p className="mt-1 text-sm text-muted">
            FitMatch is built on an open exercise dataset. Nothing in the catalogue is invented.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Fact label="Exercises" value={EXERCISE_COUNT.toLocaleString()} />
          <Fact label="Equipment types" value={String(EQUIPMENT_WITH_COUNTS.length)} />
          <Fact label="Body parts" value={String(FACETS.bodyParts.length)} />
          <Fact label="Target muscles" value={String(FACETS.targets.length)} />
        </dl>

        <div className="space-y-3 text-xs leading-relaxed text-muted">
          <p>
            <strong className="text-[var(--color-text)]">Source.</strong>{' '}
            <a
              href="https://github.com/hasaneyldrm/exercises-dataset"
              target="_blank"
              rel="noreferrer noopener"
              className="text-accent underline underline-offset-2"
            >
              hasaneyldrm/exercises-dataset
            </a>
            . The exercise data — names, categories, body parts, equipment, target and secondary
            muscles, and instructions — is released under the MIT License.
          </p>
          <p>
            <strong className="text-[var(--color-text)]">Media is licensed separately.</strong> The
            exercise animations and thumbnails are{' '}
            <strong className="text-[var(--color-text)]">© Gym visual</strong> (
            <a
              href="https://gymvisual.com/"
              target="_blank"
              rel="noreferrer noopener"
              className="text-accent underline underline-offset-2"
            >
              gymvisual.com
            </a>
            ) and are <em>not</em> covered by the MIT License. They are redistributed in the source
            dataset under a separate written permission granted to that repository, at 180×180
            resolution, with attribution required.
          </p>
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/8 p-3 text-amber-700 dark:text-amber-300">
            <strong>Deployment note.</strong> Cloning the dataset does not grant a media licence.
            Running FitMatch locally for evaluation is fine; publicly deploying it with this media
            requires reviewing{' '}
            <a
              href="https://gymvisual.com/content/3-terms-and-conditions-of-use"
              target="_blank"
              rel="noreferrer noopener"
              className="underline underline-offset-2"
            >
              Gym visual's terms
            </a>{' '}
            and, where required, obtaining your own licence.
          </p>
        </div>
      </section>

      {/* ── Data ─────────────────────────────────────────────────── */}
      <section className="surface space-y-4 p-5" aria-labelledby="data-heading">
        <div>
          <h2 id="data-heading" className="text-lg font-black tracking-tight">
            Your data
          </h2>
          <p className="mt-1 text-sm text-muted">
            Everything is stored in this browser's IndexedDB. There is no account, no server and no
            network request — your data never leaves this device.
          </p>
        </div>

        <p className="text-xs text-muted">
          Currently stored: 1 profile, {logs.length} logged session{logs.length === 1 ? '' : 's'}.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            Export my data
          </Button>
          <Button to="/onboarding" variant="secondary" size="sm">
            Edit my profile
          </Button>
          {!confirmReset ? (
            <Button variant="danger" size="sm" onClick={() => setConfirmReset(true)}>
              Reset everything
            </Button>
          ) : (
            <>
              <Button variant="danger" size="sm" onClick={() => void resetAll()}>
                Yes, delete it all
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            </>
          )}
        </div>

        {exported && (
          <div>
            <p className="mb-2 text-xs text-muted">
              Copy this to keep your own backup. Nothing was uploaded anywhere.
            </p>
            <textarea
              readOnly
              value={exported}
              rows={8}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Exported data"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-sunken)] p-3 font-mono text-[11px]"
            />
          </div>
        )}
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-bold uppercase tracking-wider text-faint">{label}</dt>
      <dd className="mt-0.5 text-xl font-black tabular-nums">{value}</dd>
    </div>
  );
}
