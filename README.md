# FitMatch

**Personalised exercise and workout matching — deterministic, explainable, and local-first.**

FitMatch answers one question: *what exercises are the best match for me?* It scores all
**1,324 exercises** from an open dataset against your goal, equipment, experience, training
context and preferences, and it explains every score it produces.

There is **no AI, no LLM and no external service** anywhere in the product. The recommendation
engine is a documented weighted algorithm that runs entirely in your browser. The same profile
always produces the same result.

---

## Contents

- [Quick start](#quick-start)
- [What was implemented](#what-was-implemented)
- [Dataset structure](#dataset-structure)
- [The recommendation algorithm](#the-recommendation-algorithm)
- [Difficulty derivation](#difficulty-derivation)
- [Workout generation & balance rules](#workout-generation--balance-rules)
- [Time estimation](#time-estimation)
- [Progression rules](#progression-rules)
- [Safety and framing](#safety-and-framing)
- [Architecture](#architecture)
- [Testing](#testing)
- [Known limitations](#known-limitations)
- [Dataset & media licensing](#dataset--media-licensing)

---

## Quick start

```bash
npm install

# One-time: fetch the exercise dataset (~150 MB, mostly media)
npm run data:fetch

# Normalise it into src/data/exercises.json + public/media/
npm run data:build

npm run dev          # http://localhost:5173
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run test` | Run the algorithm test suite (132 tests) |
| `npm run test:watch` | Watch mode |
| `npm run test:coverage` | Coverage report |
| `npm run typecheck` | `tsc -b --noEmit` |
| `npm run build` | Typecheck + production build |
| `npm run vercel-build` | `data:fetch` + `data:build` + `build` — the deploy entry point |
| `npm run preview` | Serve the production build |
| `npm run lint` | oxlint |

The repository already contains a built `src/data/exercises.json`, so `npm run dev` works
immediately. `public/media/` is *not* committed — run `data:fetch` + `data:build` to populate it.
Without it the app still runs; exercise cards fall back to a placeholder.

**Try it fastest:** open the app and pick one of the six demo personas on the welcome screen.
The whole app — recommendations, plan, dashboard — populates instantly, and you can switch
personas from the header at any time.

---

## What was implemented

**Onboarding** — seven steps: profile & experience, goals with weighting, equipment, location,
session length & frequency, muscle priorities & disliked exercises, movement considerations. Every
field maps to a documented algorithm input; nothing is collected that isn't used.

**Recommendation engine** — a six-factor weighted score (0–100) with per-component breakdown and
plain-language reasons, plus eligibility filtering and list-level variety shaping.

**Discovery** — the ranked catalogue with search, four filter facets (muscle, body part, equipment,
difficulty), four sort orders, and an option to browse beyond your equipment.

**Exercise detail** — large animation, full dataset record, the complete score arithmetic, the
difficulty rationale, instructions, your logged history, alternatives and similar exercises.

**Workout generator** — a weekly plan across seven possible splits, each session balanced under
eight documented rules and fitted to your available time.

**Workout mode** — a distraction-free training surface with set logging, an automatic rest timer,
skip, and exercise replacement ranked by the same engine.

**Progression tracking** — volume, reps, personal records, per-exercise history charts, and a
deterministic double-progression suggestion.

**Dashboard** — greeting, goal weighting, today's session, progress statistics, recommendations,
upcoming sessions.

**Demo mode** — six preconfigured personas, switchable instantly, each demonstrating a different
property of the engine.

**Local-first & PWA** — everything in IndexedDB, installable, works offline after first load.
Dark and light themes, mobile-first responsive layout, and loading/empty/error states throughout.

---

## Dataset structure

Source: **[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)**

The upstream record shape, verified against the repository's own
`data/exercises.schema.json`:

```jsonc
{
  "id": "0001",                       // zero-padded, unique
  "name": "3/4 sit-up",
  "category": "waist",                // mirrors body_part
  "body_part": "waist",               // 10 values
  "equipment": "body weight",         // 28 values
  "target": "abs",                    // 19 values
  "muscle_group": "hip flexors",      // 29 values
  "secondary_muscles": ["obliques"],  // 40 distinct values
  "instructions":       { "en": "…", "es": "…", /* 10 languages */ },
  "instruction_steps":  { "en": ["…", "…"],     /* 10 languages */ },
  "media_id": "2gPfomN",
  "image":   "images/0001-2gPfomN.jpg",   // 180×180
  "gif_url": "videos/0001-2gPfomN.gif",   // 180×180
  "attribution": "© Gym visual — https://gymvisual.com/",
  "created_at": "2026-03-18T12:31:32.854798+00:00"
}
```

**Verified dataset facts** (from `scripts/build-dataset.mjs`, which fails the build if these break):

- 1,324 records, **0 duplicate ids**
- **0 missing** images or GIFs — every record has both
- **0 records** without English instructions
- 28 equipment values · 10 body parts · 19 target muscles · 29 muscle groups · 40 secondary muscles

### Normalisation

`scripts/build-dataset.mjs` projects the upstream shape onto FitMatch's internal schema. It keeps
only English (dropping nine other languages), drops the redundant flat `instructions` string in
favour of `instruction_steps`, and rewrites media paths:

```ts
interface Exercise {
  id; name; bodyPart; target; muscleGroup;
  secondaryMuscles: string[];
  equipment;
  instructions: string[];          // from instruction_steps.en
  image: string | null;            // /media/0001-2gPfomN.jpg
  gif: string | null;              // /media/0001-2gPfomN.gif
  attribution: string | null;
}
```

This takes the bundle from **17 MB → 1.1 MB**. The script derives *no* fitness metadata — all of
that lives in `src/algorithm/` so it stays testable and auditable. Missing fields are reported,
never invented.

`EnrichedExercise` adds the derived layer (`difficulty`, `difficultyScore`, `difficultyReasons`,
`pattern`, `primaryGroup`, `groups`, `traits`, `equipmentId`). Keeping derived data in a separate
type makes it always obvious which values are the dataset's and which are FitMatch's.

---

## The recommendation algorithm

`recommendExercises(profile, exercises, options) → Recommendation[]`

Pure functions over plain data, with no React dependency — the engine is fully testable without
rendering anything.

### Scoring formula

```
Final = Goal            × 30%
      + Equipment       × 20%
      + Experience      × 15%
      + Muscle relevance× 15%
      + Accessibility   × 10%
      + Preference      × 10%
```

Each component is scored 0–100, then weighted and summed to a 0–100 integer. **Every weight and
constant lives in [`src/algorithm/config.ts`](src/algorithm/config.ts)** — there are no magic
numbers in the algorithm modules and none at all in components. A test asserts the weights sum to
exactly 1, so a bad edit fails CI rather than silently rescaling every score in the app.

### The three stages

**1 · Eligibility** — the only place anything is filtered rather than ranked. Every filter traces
back to an explicit user choice:

| Removed | Why |
| --- | --- |
| `equipment` | The user doesn't have the required implement |
| `disliked` | The user excluded this exercise by name |
| `avoided-movement` | Contradicts an "Avoid …" consideration |

Nothing about age, body weight or body-fat percentage ever removes an exercise.

**2 · Scoring** — all six components, each returning a score *and* the reasons behind it.

**3 · Variety shaping** — the list is assembled greedily with a capped, escalating penalty for
muscle groups and equipment already well represented, so the top of a list can't collapse into ten
variations of one movement. The penalty is recorded on each result (`baseScore`, `varietyPenalty`)
rather than hidden.

Ties break on exercise id, so ordering is stable across runs and machines.

### Component detail

**Goal (30%)** — each goal declares a base score plus trait bonuses in `GOAL_RULES`:

| Goal | Rewards | Penalises |
| --- | --- | --- |
| 🔥 Fat loss | cardio, continuous, compound, full-body | isolation, mobility |
| 💪 Muscle building | loadable, compound, isolation, all major patterns | cardio, mobility |
| 🏋️ Strength | loadable, compound, knee/hip-dominant, carries | isolation, cardio, mobility |
| ❤️ Cardio | cardio, continuous, full-body | isolation, loadable |
| ⚡ Endurance | cardio, continuous, compound, core | isolation, mobility |
| 🧘 General fitness | balanced — mild bonuses across strength, cardio and mobility | — |
| 🤸 Mobility | mobility, unilateral, core | loadable, cardio |

Primary and secondary goals blend in **exactly** the proportion the user set:
`score = primary × w + secondary × (1 − w)`. A test verifies a 50/50 split is order-independent.

**Equipment (20%)** — binary, because the dataset assigns each exercise exactly one implement:
100 if available, 0 if not. Partial credit would be fiction. Exercises at 0 are excluded entirely,
so selecting only *Bodyweight* never yields a barbell movement. Missing equipment isn't a dead
end — `algorithm/similarity.ts` surfaces real catalogue exercises that train the same pattern with
gear you do have.

**Experience (15%)** — a matrix of user experience × exercise difficulty. Deliberately asymmetric:
an exercise below your level is mildly penalised (it under-serves you); one above is penalised
harder but **never zeroed**. Nothing is ever forbidden.

| | Beginner ex. | Intermediate ex. | Advanced ex. |
| --- | --- | --- | --- |
| **Beginner** | 100 | 45 | 10 |
| **Novice** | 90 | 65 | 20 |
| **Intermediate** | 70 | 100 | 55 |
| **Advanced** | 50 | 85 | 100 |

**Muscle relevance (15%)** — 100 for a direct hit on a prioritised group, 78 for a secondary hit,
30 for a miss, with a bonus for covering several at once. With no priorities set, every exercise
scores a flat 65 so the component stops influencing the ranking rather than distorting it.

**Accessibility (10%)** — how readily the exercise fits your *stated context*: training location,
session length, and self-reported activity level. It does **not** consider body weight or body-fat
percentage.

**Preference (10%)** — "Prefer …" considerations rank up or down; "Avoid …" considerations are
handled as hard exclusions in stage 1.

### Explainability

Reasons are part of the returned data structure, not an afterthought, so the UI is never in a
position where it can only say "recommended for you":

```
Dumbbell goblet squat — 93 / 100 · Excellent match

✓ Strong match for your muscle-building goal
✓ You have the required equipment (dumbbells)
✓ Suitable for your beginner experience level
✓ Directly targets quadriceps, one of your priorities
✓ No setup required — quick to start
```

The detail page goes further and shows the arithmetic: each component's raw score, its weight, and
the points it contributed.

---

## Difficulty derivation

The dataset has **no difficulty field**, so FitMatch derives one. All of it lives in
[`src/algorithm/exerciseDifficulty.ts`](src/algorithm/exerciseDifficulty.ts), and every rule
returns a human-readable reason alongside its numeric effect — so the UI can always answer *why is
this rated advanced?*

```
score = equipmentBase(equipment) + Σ modifiers + stepCountAdjustment
```

**1 · Equipment base** — how much coordination the implement itself demands. A leverage machine
fixes the movement path (2.5); a barbell must be stabilised in every plane (5.5); an olympic
barbell implies loaded technical lifting (6.5).

**2 · Modifiers**

| Effect | Rule |
| --- | --- |
| +3.5 | Elite skill — muscle-up, planche, front lever, pistol… |
| +2.5 | Bodyweight strength — the load *is* the body (pull-up, dip, hanging, rings). Assisted and machine variants are excluded, since that's the point of those variants |
| +2.0 | Explosive — snatch, clean, jerk, swing |
| +1.5 | Plyometric — a jump and a landing to absorb |
| +1.0 | Unilateral — one side loaded at a time |
| +1.0 | Unstable surface — stability ball, bosu, suspension |
| +0.5 | Overhead / compound |
| −0.5 | Isolation / seated or lying (base of support provided) |
| −1.0 | Machine-guided — the path is fixed for you |
| −1.5 | Mobility — range-of-motion work at low load |

**3 · Instruction step count** — a dataset-derived complexity hint: ≤4 steps → −0.5, ≥7 steps →
+0.5. Deliberately small; it's corroborating evidence, not a verdict.

Clamped to 1–10, then bucketed: **≤4 beginner · ≤7 intermediate · >7 advanced**.

Resulting distribution: **796 beginner · 479 intermediate · 49 advanced**.

> **Difficulty describes the exercise, never the person.** It is not derived from and never
> combined with age, body weight or body-fat percentage.

---

## Workout generation & balance rules

`generateWeeklyPlan(profile, exercises)` builds a week using the split configured for your
training frequency (1 day → Full Body; 4 → Upper/Lower ×2; 6 → Push/Pull/Legs ×2, and so on).
Sessions are generated in order, each aware of what earlier sessions used, so the week varies
without any randomness. Training days are spread across the week (3 days → Mon/Wed/Fri).

Each session is built by the **same scoring engine** as the recommendations — a workout is never a
different opinion, just a time-boxed and balanced selection. Eight documented rules prevent the
classic failure modes of naive "top N by score" generation:

| Rule | Guarantee |
| --- | --- |
| **R1 Coverage first** | Each focus declares priority movement patterns and fills those slots before anything else — a full-body session gets a push, pull, knee-dominant, hip-dominant and core movement before a second bicep exercise |
| **R2 Muscle cap** | ≤3 exercises share one primary muscle group. This is what stops *"6 chest exercises and no back"* |
| **R3 Pattern cap** | ≤2 exercises share one movement pattern |
| **R4 Push/pull guard** | Once a session holds 2 pushes it needs a pull before a third, and vice versa |
| **R5 No duplicates** | An exercise appears at most once per session, and repetition across the week is avoided where the catalogue allows |
| **R6 Ordering** | Compounds lead, isolation and cardio follow, and no two consecutive exercises share a pattern |
| **R7 Time bound** | The finished session never exceeds the requested duration |
| **R8 Equipment variety** | A capped penalty on already-used implements. Without it, a full-gym hypertrophy profile produced **eight consecutive barbell movements** — caught during verification |

Goals that warrant it (fat loss, cardio, endurance) get a cardiovascular component, selected
*before* the coverage pass so its larger time cost is reserved rather than squeezed out, and
placed near the end of the session by the ordering rule.

Every rule is enforced by tests across all six demo profiles × six durations × six focuses.

---

## Time estimation

```
exercise = transition + working + rest
  transition  20s bodyweight · 45s light · 90s heavy (barbell, machine setup)
  working     sets × average reps × 3.5s per rep   (or the prescribed duration, for cardio)
  rest        (sets − 1) × interval                 — rest happens between sets, not after the last
```

Rest intervals by training intent: **strength 180s · hypertrophy 90s · endurance 45s · cardio 30s**.

An 8-minute warm-up is added for sessions of 30 minutes or more (shorter sessions skip it — 8 of
15 available minutes would leave almost nothing behind it). The generator fills to 95% of the
remaining budget, leaving headroom so the estimate stays honest.

All of this is configurable in `TIME_MODEL`. Sets and reps come from `PRESCRIPTION`, per goal, with
isolation work getting one fewer set than the compounds it supports.

---

## Progression rules

Simple, transparent double progression:

- Every set reached the **top** of the rep range → suggest a small load increase
  (+2.5 kg upper body, +5 kg lower body) and reset to the bottom of the range.
- Bodyweight movements have no load to add → progress by **+2 reps** instead.
- Every set fell **below** the bottom of the range for 2 consecutive sessions → suggest holding the
  load steady.
- Otherwise → keep working within the range.

Alongside this, FitMatch tracks volume (Σ weight × reps), total sets and reps, personal records,
per-session volume history, week streaks, and a 30-day volume trend.

> These are conventional training heuristics, chosen because they're transparent and reproducible.
> FitMatch does not claim they are optimal for any individual.

---

## Safety and framing

This was a first-class design constraint, not a copy pass.

**Body composition never affects a score.** Age, height, body weight and body-fat percentage are
stored for your own tracking and are **not inputs to any of the six scoring components**. No
physical measurement can lower an exercise's score or exclude it. This is enforced by a test that
scores 200 exercises across four wildly different body-metric profiles and asserts the results are
*identical*:

```ts
it('produces identical scores regardless of height, weight, age or body fat', …)
it('never excludes an exercise on the basis of body metrics', …)
```

Body-fat percentage is fully optional, and absent is a first-class state.

**Language describes the exercise, not the person.** A test asserts the experience-mismatch copy
contains "movement demand" and never contains *cannot*, *can't*, *unable*, *too heavy* or
*overweight*.

- ❌ "You cannot do this because you are overweight."
- ✅ "Rated advanced — a higher movement demand than your current level."

**Movement considerations are selection filters**, phrased as preferences, never as diagnoses, and
shown with a persistent disclaimer:

> These preferences are for exercise selection only and are not medical advice. If you have pain,
> injury, or a medical condition, consult an appropriate healthcare professional.

**No unsupported physiological claims.** No exercise is described as burning fat in a body region.
Goal rules encode *exercise-selection* heuristics only.

Activity level *is* allowed a gentle nudge — but it's a statement the user makes about their
current training, not a physical attribute, and it only reorders suggestions; it never removes
anything.

---

## Architecture

```
scripts/
  fetch-dataset.mjs        clone upstream dataset
  build-dataset.mjs        validate → normalise → emit bundle + media
src/
  types/                   Exercise · UserProfile · Workout · Recommendation
  data/
    exercises.json         normalised bundle (1.1 MB)
    exercises.ts           enrichment + facets, computed once at load
    demoProfiles.ts        six personas (also the algorithm test profiles)
  algorithm/               ← no React import anywhere in this directory
    config.ts              every tunable number in the system
    taxonomy.ts            muscle mapping · equipment · patterns · traits
    exerciseDifficulty.ts  documented difficulty classifier
    scoring.ts             the six component scorers
    recommend.ts           eligibility → scoring → variety
    similarity.ts          similar exercises + alternatives
    duration.ts            time model + prescriptions
    workoutGenerator.ts    splits, balance rules, session assembly
    progression.ts         stats, records, progression suggestions
  components/              ui/ primitives + exercise-specific components
  pages/                   Welcome · Onboarding · Dashboard · Discover ·
                           ExerciseDetail · Plan · WorkoutMode · Progress · Settings
  hooks/                   thin memoised bindings to the engine
  store/                   IndexedDB persistence + app context
  utils/                   display formatting only
```

**The engine is independent of React.** `src/algorithm/` imports no React, touches no network, and
is exercised entirely through plain function calls. The hooks in `src/hooks/` are deliberately thin
— they memoise engine calls and nothing else.

**Stack:** TypeScript · React 19 · Vite 8 · Tailwind CSS 4 · Vitest 4 · idb-keyval · vite-plugin-pwa.

**Local-first:** profile, plan, history, favourites and settings live in IndexedDB. No account, no
server, no telemetry, no network request in the scoring path. Storage failures degrade gracefully —
the app runs in memory rather than breaking. Settings offers a full data export and reset.

The production build splits the catalogue into its own chunk (app shell ~370 KB, catalogue
~1,055 KB) so app updates don't force a re-download of the dataset. Media is cached lazily by the
service worker rather than forcing 137 MB onto the device up front.

---

## Testing

```
npm run test        →  6 files · 132 tests · all passing (~2.5s)
npm run typecheck   →  clean
npm run build       →  clean
```

| File | Covers |
| --- | --- |
| `config.test.ts` | Weights sum to 1; every goal has rules + a prescription; every frequency has a split |
| `exerciseDifficulty.test.ts` | Bounds, tier consistency, boundaries, explainability, machine vs free weight, elite calisthenics, olympic lifts, assisted variants, hanging/ring work, unknown equipment, purity, tier spread |
| `scoring.test.ts` | Equipment matching · goal scoring · goal weighting · experience · muscle relevance · **body-composition invariance** · preferences · composition & determinism |
| `recommend.test.ts` | Ranking order · determinism · equipment gating · dislikes · avoided movements · variety · **all six profiles differ appropriately** · similarity & alternatives |
| `workoutGenerator.test.ts` | Duration model · every balance rule R2–R8 · profile constraints · weekly plans across all 7 frequencies |
| `progression.test.ts` | All progression branches · statistics · records · summaries · week boundaries |

The six required test profiles are the six demo personas, so what's demonstrated in the UI is
exactly what's asserted in tests. `recommend.test.ts` verifies they produce genuinely different
output — distinct top-20s, more cardio for the cardio user, more loadable compounds for the
strength user, easier movements for the beginner, and a visible shift from muscle prioritisation.

### Verified in a real browser

The complete flow was driven end-to-end via Playwright: onboarding (all 7 steps) → demo persona
switching → dashboard → discovery with search and filters → exercise detail → plan generation →
workout mode (set logging, rest timer, exercise replacement) → session completion → progress
tracking. Desktop and mobile viewports, dark and light themes. **Zero console errors.**

Seven real defects were found and fixed this way — they're the interesting ones:

1. **Equipment monotony (R8).** A full-gym hypertrophy session generated *seven barbell movements
   out of eight*. Every balance rule passed; nothing broke tie-scores between implements. Fixed by
   adding the equipment-variety rule to generation, with a test.
2. **`skin the cat` rated beginner.** A hanging gymnastic movement was served as a top match to a
   beginner, because the dataset labels it "body weight". Fixed by extending the
   bodyweight-strength keyword set to hanging and ring work (17 exercises), with a test.
3. **Cardio finisher squeezed out.** For a fat-loss profile the coverage pass consumed the time
   budget before the cardio component was selected. Fixed by reserving it first.
4. **Media rendered as a stark white square in dark mode** — a blend mode that was wrong for
   white-background source art. Fixed with a themed media plate.
5. **Pages couldn't be scrolled to the end.** React Router doesn't reset scroll position on
   navigation, so the window kept the previous page's offset. Going from a long page to a short one
   clamped to the *bottom* of the new page — it looked like the page couldn't scroll any further
   and its top was never seen; going between two long pages landed somewhere arbitrary in the
   middle. Fixed with [`ScrollToTop`](src/components/ScrollToTop.tsx), which resets on `PUSH`/
   `REPLACE` in `useLayoutEffect` (before paint, so there's no visible jump) and deliberately
   leaves `POP` alone so back/forward still restores the user's place.
6. **`scroll-behavior: smooth` was set globally on `html`.** It animated *programmatic* scrolls
   too — including the scroll reset above, which would have visibly glided down from the old
   position instead of starting at the top — and made fast scroll gestures feel as though they
   wouldn't reach the end of a long page. Removed; anchor targets keep a `scroll-margin-top`
   instead.
7. **A 4px gap under the sticky header on Discover.** The header measured 61px while the sticky
   filter bar offset by a hardcoded `top-[57px]`, so content scrolled visibly through the seam.
   Both now derive from a single `--app-header-height` token, so they can't drift apart.

The fixed sidebar also gained `overflow-y-auto`, which was latent rather than reproduced: a
fixed full-height column with visible overflow becomes unscrollable if the viewport is short
enough to clip it.

Scroll behaviour was verified by measurement rather than by eye — for every route, asserting
`scrollHeight − (scrollTop + clientHeight) === 0` at the bottom, that no content overlaps the fixed
mobile tab bar, that a real link click lands at offset 0, and that back navigation restores the
previous offset.

---

## Known limitations

**Difficulty is a heuristic over exercise names.** Keyword classification can't catch every
idiomatic name in a 1,324-record catalogue. `skin the cat` needed an explicit rule; others may be
similarly under- or over-rated. Every rating shows its reasoning, so misclassifications are visible
rather than silent — but they exist.

**Movement patterns are name-derived.** The dataset has no movement-pattern field, so patterns come
from keyword matching over names plus the target muscle. Coverage is good over the observed names
but is not guaranteed for future dataset additions.

**Equipment is single-valued upstream.** Each exercise lists exactly one implement, so an exercise
that really needs a barbell *and* a bench is modelled as barbell only. A user with a barbell but no
bench may be offered bench work. This is a dataset limitation, not one FitMatch can fix without
inventing data.

**"Bodyweight" sometimes implies apparatus.** `skin the cat`, hanging leg raises and inverted rows
are labelled "body weight" upstream but need a bar or rings. They're rated harder now, but a
strictly equipment-free user may still see them.

**Muscle prioritisation is coarse.** 19 upstream targets and 40 secondary muscles map to 10 UI
groups, so "arms" can't distinguish biceps from triceps at the priority level. The underlying data
is preserved and shown on the detail page.

**Bodyweight volume reads as zero.** Volume is weight × reps, so unloaded sets contribute 0 kg.
Reps and sets are still tracked. This is honest but makes the volume statistic less useful for
bodyweight-focused users.

**No cross-device sync.** Local-first by design — clearing browser data clears everything. Settings
provides a JSON export.

**No component-level regression tests.** The test suite covers the algorithm layer, which runs in a
`node` environment with no DOM. Layout and navigation defects — the scroll-restoration bug above,
for instance — are currently caught by browser verification rather than by an automated guard.
Adding a jsdom environment plus `@testing-library/react` would close that gap; it's a deliberate
toolchain decision rather than an oversight.

**Rep prescriptions are conventional, not individualised.** They come from a static per-goal table.
FitMatch does not adapt them to your logged performance beyond the progression suggestion.

**Media is ~137 MB.** Cached lazily rather than precached, so the first view of an exercise needs
its file. The app shell and catalogue work offline immediately.

---

## Deployment

The host must run **`npm run vercel-build`**, not `npm run build`. Because `public/media/` is
gitignored, a plain `vite build` produces a deployment with no media at all and every exercise
image 404s — the dataset has to be fetched and normalised on the build machine first.

`vercel.json` pins this:

| Key | Why |
| --- | --- |
| `buildCommand` | Runs `data:fetch` + `data:build` before `vite build`. Set here rather than in the dashboard so the repo is the source of truth. |
| `rewrites` | Serves `index.html` for unmatched paths, so React Router deep links (`/discover`, `/plan/…`) survive a refresh or a shared link. `/media/` and `/assets/` are excluded by negative lookahead: a genuinely missing file there must 404 rather than resolve to HTML, or the service worker's `CacheFirst` media rule would cache that HTML under an `immutable` header. |
| `headers` | Immutable year-long caching for `/media/*`; the filenames are content-addressed upstream. |

Consequences worth knowing:

- Builds clone ~150 MB from upstream, adding roughly a minute.
- The deployment carries ~139 MB of static assets across ~2,650 files.
- Deploying this way serves Gym visual's media from your own domain — see the licensing section
  below before making a deployment public.

---

## Dataset & media licensing

> **Read this before deploying.** The code licence and the media licence are different, and the
> media is *not* freely licensed.

### Exercise data — MIT

The exercise **data** (names, categories, body parts, equipment, target and secondary muscles, and
multilingual instructions) comes from
**[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)** and is
released under the **MIT License**. Copyright © 2026 Hasan Emir Yıldırım.

### Exercise media — © Gym visual, licensed separately

The thumbnails and animation GIFs in `images/` and `videos/` are **NOT covered by that MIT
licence**. Per the upstream repository's `LICENSE` and `NOTICE.md`:

- The media is the property of **Gym visual** — <https://gymvisual.com/>
- It is redistributed in that repository under **separate written permission** granted to it
- It is distributed at **180×180 resolution only**
- Every use must carry the attribution **"© Gym visual — https://gymvisual.com/"**
- Use and reuse are governed by
  [Gym visual's Terms & Conditions](https://gymvisual.com/content/3-terms-and-conditions-of-use)

> **Cloning the dataset does not grant you a media licence.**

### What this means for deployment

| Scenario | Status |
| --- | --- |
| Running FitMatch locally to evaluate or develop | Fine |
| Publicly deploying it **with this media** | **Requires review of Gym visual's terms and, where required, your own licence obtained directly from them** |
| Redistributing the media at higher than 180×180 | Not permitted |
| Removing the attribution | Not permitted |

FitMatch honours these terms in-product: media is displayed at its native 180×180, the
**"© Gym visual"** attribution appears wherever media is shown at size (exercise detail, discovery),
the per-record `attribution` field is preserved through normalisation, and the full licensing
position is disclosed in **Settings → Dataset & licensing** rather than buried here.

If you need to deploy publicly without a media licence, the app degrades cleanly: the data layer
tolerates `image`/`gif` being `null` and renders a placeholder, so FitMatch remains fully
functional as a text-and-score product.

### FitMatch itself

The FitMatch application code in this repository is provided for evaluation. It bundles no media of
its own; `public/media/` is populated from the upstream dataset by `npm run data:build` and is not
committed.

---

## Disclaimer

FitMatch is not a medical service and does not provide medical advice, diagnosis or treatment. It
is an exercise-selection tool. If you have pain, injury, or a medical condition, consult an
appropriate healthcare professional.
