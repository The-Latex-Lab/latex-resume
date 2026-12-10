// SPDX-License-Identifier: AGPL-3.0-only
// The environment for local pdflatex runs (template checks, template pictures), so they see
// the same extra files the browser engine gets: the packages and fonts in our engine folder's
// extra-packages.json (for example TeX Gyre Termes for the Harvard style), which a normal TeX
// install may not have. Nothing is installed: the files are written to qa/out/texmf-overlay
// and laid over the local TeX tree for these runs only, and any .map files among them are
// added to a copy of pdfTeX's map, exactly as the engine does in the browser.
//
// Make the engine folder first: node ../engine/make-engine-folder.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const engineDir = join(here, '..', '..', 'engine');
const overlay = join(here, 'out', 'texmf-overlay');
const PREFIX = '/texlive/texmf-dist/';

let cached: NodeJS.ProcessEnv | null = null;

/** The engine folder to test against: TLL_ENGINE_RELEASE when set, otherwise the only folder in
 *  engine/releases/ (made by node engine/make-engine-folder.mjs). */
export function engineFolder(): string {
  const releases = join(engineDir, 'releases');
  const named = process.env.TLL_ENGINE_RELEASE;
  if (named) return join(releases, named);
  const found = existsSync(releases) ? readdirSync(releases).filter(n => /^tl\d{4}-[0-9a-f]+$/.test(n)) : [];
  if (found.length !== 1) throw new Error(`Expected one engine folder in ${releases}, found ${found.length}. Run node engine/make-engine-folder.mjs, or set TLL_ENGINE_RELEASE.`);
  return join(releases, found[0]);
}

/** process.env plus the overlay. Built once per run. */
export function texEnv(): NodeJS.ProcessEnv {
  if (cached) return cached;
  const extrasPath = join(engineFolder(), 'extra-packages.json');
  if (!existsSync(extrasPath)) {
    throw new Error(`No engine folder yet (${extrasPath}). Run: node ../engine/make-engine-folder.mjs`);
  }
  const extras = JSON.parse(readFileSync(extrasPath, 'utf8')) as { files: Record<string, string> };

  rmSync(overlay, { recursive: true, force: true });
  const maps: string[] = [];
  for (const [path, base64] of Object.entries(extras.files)) {
    if (!path.startsWith(PREFIX)) continue;
    const rel = path.slice(PREFIX.length);
    const dest = join(overlay, rel);
    mkdirSync(dirname(dest), { recursive: true });
    const bytes = Buffer.from(base64, 'base64');
    writeFileSync(dest, bytes);
    if (rel.startsWith('fonts/map/') && rel.endsWith('.map')) maps.push(bytes.toString('latin1'));
  }

  // pdfTeX's own map plus the overlay's map files, found before the system one.
  const mapDir = join(overlay, 'maps');
  mkdirSync(mapDir, { recursive: true });
  const systemMap = execFileSync('kpsewhich', ['pdftex.map'], { encoding: 'utf8' }).trim();
  writeFileSync(join(mapDir, 'pdftex.map'), readFileSync(systemMap, 'latin1') + maps.map(m => `\n${m}\n`).join(''), 'latin1');

  cached = {
    ...process.env,
    // Searched by kpathsea like a personal tree (no file index needed).
    TEXMFHOME: overlay,
    // Our map first; the trailing separator keeps the default search after it.
    TEXFONTMAPS: `${mapDir}:`,
  };
  return cached;
}
