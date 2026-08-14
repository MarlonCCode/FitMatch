/**
 * FitMatch — dataset build step.
 *
 * Reads the upstream `hasaneyldrm/exercises-dataset` payload and emits a lean,
 * English-only JSON bundle plus the media the app serves.
 *
 * This step does NOT derive any fitness metadata (difficulty, movement pattern,
 * goal affinity). All of that lives in `src/algorithm/*` so it stays testable
 * and explainable. This script only strips, validates and copies.
 *
 * Upstream record shape (verified against data/exercises.schema.json):
 *   id, name, category, body_part, equipment, instructions{lang},
 *   instruction_steps{lang:[]}, muscle_group, secondary_muscles[], target,
 *   media_id, image, gif_url, attribution, created_at
 *
 * Media licensing: images/ and videos/ are © Gym visual and are NOT covered by
 * the dataset's MIT license. See README "Dataset & media licensing".
 */
import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = process.env.DATASET_DIR ?? path.join(ROOT, 'vendor/exercises-dataset');
const OUT_JSON = path.join(ROOT, 'src/data/exercises.json');
const OUT_MEDIA = path.join(ROOT, 'public/media');
const LANG = 'en';

/** Fields we keep. Anything not listed is intentionally dropped. */
function project(raw) {
  return {
    id: raw.id,
    name: raw.name,
    bodyPart: raw.body_part,
    target: raw.target,
    muscleGroup: raw.muscle_group,
    secondaryMuscles: Array.isArray(raw.secondary_muscles) ? raw.secondary_muscles : [],
    equipment: raw.equipment,
    // `instruction_steps` is the richer of the two instruction fields; the flat
    // `instructions` string is the same text unsplit, so we keep only the steps.
    instructions: raw.instruction_steps?.[LANG]?.filter(Boolean) ?? [],
    image: raw.image ? `/media/${path.basename(raw.image)}` : null,
    gif: raw.gif_url ? `/media/${path.basename(raw.gif_url)}` : null,
    attribution: raw.attribution ?? null,
  };
}

function assertUpstreamShape(rows) {
  if (!Array.isArray(rows)) throw new Error('exercises.json is not an array');
  const required = ['id', 'name', 'body_part', 'equipment', 'target'];
  const problems = [];
  const seen = new Set();
  for (const row of rows) {
    for (const key of required) {
      if (!row?.[key]) problems.push(`record ${row?.id ?? '?'} missing "${key}"`);
    }
    if (seen.has(row.id)) problems.push(`duplicate id ${row.id}`);
    seen.add(row.id);
  }
  if (problems.length) {
    throw new Error(`Upstream dataset failed validation:\n  ${problems.slice(0, 20).join('\n  ')}`);
  }
}

async function main() {
  if (!existsSync(SRC)) {
    console.error(
      `\n  Dataset not found at ${SRC}\n\n` +
        `  Fetch it first:\n    npm run data:fetch\n\n` +
        `  Or point DATASET_DIR at an existing checkout.\n`
    );
    process.exit(1);
  }

  const rows = JSON.parse(await readFile(path.join(SRC, 'data/exercises.json'), 'utf8'));
  assertUpstreamShape(rows);

  const exercises = rows.map(project);

  // Report, but never fabricate, gaps in the source data.
  const gaps = {
    noInstructions: exercises.filter((e) => e.instructions.length === 0).length,
    noSecondaryMuscles: exercises.filter((e) => e.secondaryMuscles.length === 0).length,
    noGif: exercises.filter((e) => !e.gif).length,
    noImage: exercises.filter((e) => !e.image).length,
  };

  await mkdir(path.dirname(OUT_JSON), { recursive: true });
  await writeFile(OUT_JSON, JSON.stringify(exercises));

  await rm(OUT_MEDIA, { recursive: true, force: true });
  await mkdir(OUT_MEDIA, { recursive: true });
  await cp(path.join(SRC, 'images'), OUT_MEDIA, { recursive: true });
  await cp(path.join(SRC, 'videos'), OUT_MEDIA, { recursive: true });

  // Vocabularies are emitted for reference only — the app derives its filter
  // options from the bundle at runtime so the two can never drift.
  const vocab = (field) =>
    [...new Set(exercises.flatMap((e) => (Array.isArray(e[field]) ? e[field] : [e[field]])))]
      .filter(Boolean)
      .sort();

  console.log(`\n  FitMatch dataset build`);
  console.log(`  ─────────────────────────────────────────`);
  console.log(`  exercises        ${exercises.length}`);
  console.log(`  equipment types  ${vocab('equipment').length}`);
  console.log(`  body parts       ${vocab('bodyPart').length}`);
  console.log(`  target muscles   ${vocab('target').length}`);
  console.log(`  secondary msc.   ${vocab('secondaryMuscles').length}`);
  console.log(`  bundle           ${(JSON.stringify(exercises).length / 1e6).toFixed(1)} MB`);
  console.log(`  gaps             ${JSON.stringify(gaps)}`);
  console.log(`  → ${path.relative(ROOT, OUT_JSON)}`);
  console.log(`  → ${path.relative(ROOT, OUT_MEDIA)}/ (media © Gym visual)\n`);
}

await main();
