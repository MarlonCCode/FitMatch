/**
 * Clones the upstream exercise dataset into vendor/.
 *
 * Kept separate from build-dataset.mjs so the build step stays offline and
 * deterministic once the data is present.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const REPO = 'https://github.com/hasaneyldrm/exercises-dataset.git';
const ROOT = path.resolve(import.meta.dirname, '..');
const DEST = path.join(ROOT, 'vendor/exercises-dataset');

if (existsSync(DEST) && !process.argv.includes('--force')) {
  console.log(`  Dataset already present at vendor/exercises-dataset (use --force to re-clone).`);
  process.exit(0);
}

await rm(DEST, { recursive: true, force: true });
console.log(`  Cloning ${REPO} …  (~150 MB of media, this takes a minute)`);
execFileSync('git', ['clone', '--depth', '1', REPO, DEST], { stdio: 'inherit' });
await rm(path.join(DEST, '.git'), { recursive: true, force: true });
console.log(`\n  Done. Media in this dataset is © Gym visual — see NOTICE.md.`);
console.log(`  Next: npm run data:build\n`);
