// Ember Clash — entry program (Node 22, standard library only).
// The game is the static files under game/ (game/index.html and its ES
// modules, no library, no network request). This program hands the entry in:
// it copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json with the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
// A failed run must not leave a previous run's dossier behind: buildDossier
// writes dossier.json only on success, so without clearing first a stale
// dossier.json could be mistaken for this run's output.
rmSync(join(out, 'dossier.json'), { force: true });
// Rebuild the output exactly: a previous run's files must not survive into
// this entry. cpSync merges into an existing directory, so without clearing
// first a stale screenshot (or any file removed from game/ since) would still
// ship — or refuse the dossier outright once screenshots/ passes its cap.
rmSync(join(out, 'game'), { recursive: true, force: true });
rmSync(join(out, 'screenshots'), { recursive: true, force: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
// The output must be exactly this run's content: every source file present
// in the copy with the same size, and nothing else. A mismatch fails the
// run instead of handing in an entry this session did not build.
checkCopy(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  checkCopy(join(here, 'screenshots'), join(out, 'screenshots'));
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/** Fail the run unless `dst` holds exactly `src`'s files (same relative paths, same bytes). Size alone cannot prove that: two files can share a size with different bytes, so the copy is compared by content hash. */
function checkCopy(src: string, dst: string): void {
  const list = (dir: string, rel: string, into: Map<string, string>): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const childPath = join(dir, entry.name);
      if (entry.isDirectory()) list(childPath, childRel, into);
      else if (entry.isFile()) {
        into.set(childRel, createHash('sha256').update(readFileSync(childPath)).digest('hex'));
      }
    }
  };
  const want = new Map<string, string>();
  const got = new Map<string, string>();
  list(src, '', want);
  list(dst, '', got);
  const problems: string[] = [];
  for (const [rel, hash] of want) {
    if (!got.has(rel)) problems.push(`${rel} missing from the copy`);
    else if (got.get(rel) !== hash) problems.push(`${rel} differs from the source (sha256 ${String(got.get(rel)).slice(0, 12)} vs ${hash.slice(0, 12)})`);
  }
  for (const rel of got.keys()) {
    if (!want.has(rel)) problems.push(`${rel} is in the copy but not in the source`);
  }
  if (problems.length > 0) {
    console.error(`main.ts: copy check failed for ${dst} (${problems.length === 1 ? '1 problem' : `${problems.length} problems`}):`);
    for (const line of problems) console.error(`  ${line}`);
    process.exitCode = 1;
    throw new Error('copy check failed');
  }
}

/** Every problem buildDossier would find in `dir`, one line each. */
function dossierProblems(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let entries = 0;
  let gameBytes = 0;
  const walk = (path: string, rel: string): void => {
    let listing: ReturnType<typeof readdirSync>;
    try {
      listing = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${rel || 'game/'} cannot be read`);
      return;
    }
    for (const entry of listing) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(childRel) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: game/${childRel} is a path of ${fmt(Buffer.byteLength(childRel))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      const childPath = join(path, entry.name);
      const st = lstatSync(childPath);
      if (st.isDirectory()) walk(childPath, childRel);
      else if (st.isFile()) gameBytes += st.size;
      else found.push(`dossier: game/${childRel} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  };
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    walk(gameDir, '');
    if (entries > (caps.game_max_files ?? 993)) {
      found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files ?? 993)})`);
    }
    if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
      found.push(`dossier cap: game/'s files come to ${fmt(gameBytes)} bytes (max ${fmt(caps.game_max_bytes ?? 50331648)})`);
    }
    const indexPath = join(gameDir, 'index.html');
    if (!existsSync(indexPath)) {
      found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    } else if (lstatSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${fmt(lstatSync(indexPath).size)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const shotPath = join(shotsDir, name);
      if (lstatSync(shotPath).size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(lstatSync(shotPath).size)} bytes (max ${fmt(maxShotBytes)})`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every problem found, then buildDossier's own words. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierProblems(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
