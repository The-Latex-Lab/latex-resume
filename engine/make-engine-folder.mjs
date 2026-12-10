#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Makes our own copy of the LaTeX engine's files, so the editor never has to load
// them from the engine project's public server (packages.siglum.org).
//
//   node engine/make-engine-folder.mjs      (from the repository root, needs the network the first time)
//
// It writes engine/releases/<folder id>/ in exactly the layout the editor asks for
// (app/src/engine/engine.ts): that folder is uploaded to the web hosting as
// wp-content/uploads/latex-resume-engine/releases/<folder id>/ (see engine/README.md).
// The folder id is printed at the end; TLL_RESUME_ENGINE_RELEASE in theme/inc/resume.php
// must name it.
//
// Every file is checked: the engine files by size and SHA-256 against
// engine/runtime.json (the release's own file list), and the extra LaTeX packages by
// the SHA-512 that TeX Live publishes for them. The engine files are kept in
// engine/upstream/<release>/ (never uploaded), so a second run downloads nothing.
// Plain Node, no packages; the extra packages are .tar.xz archives, which are read with
// the system's `tar`.
//
// Since 5 Dec 2026 the two big font bundles are repacked (FIRST_DOWNLOAD_FONTS below):
// the fonts our templates use stay in them, every other file of the two goes to small
// "ondemand-" bundles that the engine fetches only when a document reads one of their
// files. The folder id is worked out from everything that goes into the folder, so a
// change to any list below gives a new folder, and an existing folder is never changed:
// a file that is already there must come out the same, or the script stops.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, createReadStream, createWriteStream } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================================================
// THE FILE LIST. Everything this script fetches is named here and only here.
// ============================================================================
//
// How it was worked out (13 Nov 2026, engine 0.2.2, release below):
// The engine decides what to download from three lists in the release:
// bundles.json ("engines" -> the bundles every pdfLaTeX run needs, "packages" ->
// which bundle holds a package, "bundles" -> what a bundle "requires"),
// package-deps.json (packages a package loads) and file-manifest.json (where every
// file sits). Its own BundleManager (checkPackages + prescanForCtanPackages in
// node_modules/@siglum/engine/src/bundles.js) was run over the LaTeX of every
// design with every example. It names the 14 bundles below, and four packages that
// are in no bundle (titlesec, enumitem, xcolor, pdfcolmk), which the engine would
// otherwise fetch through its package service. The same list was seen in the
// browser before. The "deferred" bundle cm-super (60 MB) is not included: it only
// holds fonts that Latin Modern (lmodern, T1) already covers.
//
// To add something when a design needs a new package or font:
// 1. Look the package up in bundles.json "packages" (in a copy of the release).
//    If a bundle holds it, add that bundle and the bundles in its "requires" to
//    BUNDLES. Check package-deps.json "packages" for what it loads in turn.
// 2. If no bundle holds it, add it to EXTRA_PACKAGES: find "name <package>" in
//    <TEXLIVE>tlpkg/texlive.tlpdb and copy its "revision" and "containerchecksum"
//    (that is the SHA-512 of the archive) and "catalogue-license".
// 3. Run this script, sync-local.sh, and the browser checks with TLL_OWN_ENGINE=1.
//    If they pass, the folder is complete. Upload it again.
//
// Fonts work the same way: give the package a `members` pattern so only the font
// files the design uses are taken (metrics .tfm, virtual fonts .vf, Type 1 .pfb).
// Leave out the package's .map file when the release's pdftex.map already has its
// lines (a second copy of a map line makes pdfTeX complain); otherwise include it,
// and the engine adds it to pdftex.map. The engine indexes every added file, so
// pdfTeX finds them like any installed font.

/** The engine project's release our folder is made from. Must match engine/latest.json and engine/runtime.json.
 *  (Until 5 Dec 2026 our folder had this same name; now the folder has its own id, worked out below.) */
const UPSTREAM = 'tl2026-0cc2592f50103429';

/** Where the release is downloaded from. */
const SOURCE = `https://packages.siglum.org/releases/${UPSTREAM}`;

/** The engine itself and the lists it reads at start. Names as in runtime.json. */
const ENGINE_FILES = [
  'wasm/busytex.wasm', // the TeX programs (32 MB)
  'wasm/busytex.js', // their loader
  'xzwasm.js', // only used by the package service, which we switch off; tiny, kept so no address points elsewhere
  'bundles.json',
  'file-manifest.json',
  'package-deps.json',
];

/** The bundles our designs load. Each is downloaded as <name>.data.gz. */
const BUNDLES = [
  // Every pdfLaTeX run: bundles.json engines.pdflatex.required
  'core', 'fmt-pdflatex', 'l3', 'fonts-cm', 'fonts-misc', 'fonts-lm-tfm', 'fonts-lm-type1', 'dvips', 'extra-maps',
  'utils', // required by l3
  'tex-latex-misc', // lmodern, geometry
  'graphics', // required by tex-latex-misc and hyperref; also color.cfg and pdftex.def for xcolor
  'hyperref', // hyperref, url, kvoptions
  'tex-generic', // required by hyperref; also glyphtounicode.tex
];

/**
 * The TeX Live server the extra packages come from: the main one, which the engine's
 * own package code also uses. It keeps each package's archive under its revision
 * number until a newer revision comes out.
 *
 * The release itself was built from the snapshot of 5 Jun 2026
 * (texlive.info/tlnet-archive/2026/06/05). That archive turns away scripted
 * downloads, so the revisions below are the ones current on 13 Nov 2026. Their TeX
 * files were compared with the 5 Jun ones and are byte for byte the same (enumitem
 * and pdfcolmk only had their catalogue entries changed).
 */
const TEXLIVE = 'https://tug.ctan.org/systems/texlive/tlnet/';

/** Packages in no bundle. Their files go into one file, extra-packages.json, which the editor loads.
 *  `members` picks which files of the archive are taken; without it, everything under tex/. */
const EXTRA_PACKAGES = [
  { name: 'titlesec', revision: 77682, licence: 'MIT', sha512: '28a8326efdce33ae5f957c19488db30c45d332be0c7f8912a3f98cf7025d5ec04eb52024ae18e825d98af7ddaffe985248f4974a0499e81be505945b262065b0' },
  { name: 'enumitem', revision: 79618, licence: 'MIT', sha512: '6bbdd89a92a18e8b59c9a9f1a2da203da7c34a73fefd4974a5b4dcd8c9ab457c20e8555a2f6c01eb55ef722ae8ee4a943dbca41b905d83c8eceba2b87917baa0' },
  { name: 'xcolor', revision: 77682, licence: 'LPPL 1.3c', sha512: '3ba03742b310e82e5d51df140ac1322afd46d0e18700e3b827f6d5771fd94ee2d82e3d284c548c8159f1360a8ec0c085c65e33c03dc71fb9f308ad66e4f930aa' },
  { name: 'pdfcolmk', revision: 79461, licence: 'LPPL 1.3c', sha512: '73018fd6fa70215b5ab2e5dafc94370e36457891034e7476a5cb1f0f993fc7bdd21c5d165095caf60f89495ac2ac847371e40cd44125bd51693f67b2c3fe319a' },
  // Times for the Harvard and MIT styles (\rmdefault{qtm}): TeX Gyre Termes, the modern free Times for
  // LaTeX. Not the older psnfss Times (ptm): that one has no real euro sign (it fakes one
  // from a "C") and draws letters such as r-caron as a letter plus a floating accent, so
  // an ATS reads "C50" and "Dvo^rak". Termes has every T1 letter and the TS1 symbols as
  // real glyphs. Only regular, italic, bold and bold italic: the T1 (ec-) and TS1 (ts1-)
  // metrics, the four Type 1 files, their two encodings, the two font descriptions, and
  // the EC and TS1 map files, which the engine adds to pdftex.map (the release's map has
  // no Termes lines). Small caps in regular and bold only (the MIT style sets the name in
  // bold small caps): their two metrics and their encoding. No slanted shapes.
  {
    name: 'tex-gyre',
    revision: 68624,
    licence: 'GUST Font Licence',
    sha512: '5422f349d15233e6f49576fe3a65f8afb5cae6a3c51e5ad7cb56617d7d064e9cf574f233f789c029c04bbfc24e5948c115b2d33569e881373d68615ac709153f',
    members: /^(fonts\/enc\/dvips\/tex-gyre\/q-(ec|ts1|ec-sc)\.enc|fonts\/map\/dvips\/tex-gyre\/qtm-(ec|ts1)\.map|fonts\/tfm\/public\/tex-gyre\/((ec|ts1)-qtm(r|ri|b|bi)|ec-qtm(r|b)-sc)\.tfm|fonts\/type1\/public\/tex-gyre\/qtm(r|ri|b|bi)\.pfb|tex\/latex\/tex-gyre\/(t1|ts1)qtm\.fd)$/,
    expect: 21,
  },
];

// ============================================================================
// FONT TRIMMING (5 Dec 2026). The bundles fonts-lm-type1 (9.0 MB) and fonts-cm (4.1 MB) are
// in every pdfLaTeX run's list, so every first visit downloaded them, yet our templates
// use 33 of their 235 Type 1 fonts. They are repacked:
// - The two bundles keep their names and keep every file that is not a Type 1 font
//   (metrics .tfm, bitmaps .pk), plus the Type 1 fonts named in FIRST_DOWNLOAD_FONTS.
// - Every other file of the two goes into one of the ONDEMAND bundles. They are listed in
//   bundles.json "deferred", like the engine project's own cm-super: the engine knows
//   every file in them from the start (so TeX finds the file), and fetches the bundle the
//   first time a compile reads one of its files (pdfTeX stops at the empty file, the
//   engine fetches the bundle and runs the compile again). The theme leaves them out of
//   the warm-up list (theme/inc/resume.php skips names starting with "ondemand-").
// No file is changed or dropped: file-manifest.json says where each one now sits.
//
// FIRST_DOWNLOAD_FONTS is what `npm run qa:tex` records (pdflatex -recorder) over every
// style x example x paper size, every font size, and every character and mark-up the
// form can produce in every field. Its last check fails when a template reads a font that
// is only in an ondemand bundle: then add the file here and make a new folder.
// The Times fonts (TeX Gyre Termes) are not in these bundles: they are in extra-packages.json.

/** The bundles that are repacked. */
const SPLIT_BUNDLES = ['fonts-lm-type1', 'fonts-cm'];

/** Type 1 fonts (file names) that stay in the first download. Recorded 5 Dec 2026. */
const FIRST_DOWNLOAD_FONTS = [
  // Latin Modern Roman: regular, bold, italic, bold italic, small caps, in the sizes the styles use
  // (5 to 7 pt: the cedilla LaTeX builds under Latvian letters such as G, K, L, N, R)
  'lmr5.pfb', 'lmr6.pfb', 'lmr9.pfb', 'lmr10.pfb', 'lmr12.pfb', 'lmr17.pfb',
  'lmbx5.pfb', 'lmbx6.pfb', 'lmbx7.pfb', 'lmbx9.pfb', 'lmbx10.pfb', 'lmbx12.pfb',
  'lmri7.pfb', 'lmri9.pfb', 'lmri10.pfb', 'lmri12.pfb',
  'lmbxi10.pfb', 'lmcsc10.pfb',
  // Latin Modern Sans (Modern and CV styles): regular, bold, oblique, bold oblique
  'lmss8.pfb', 'lmss9.pfb', 'lmss10.pfb', 'lmss12.pfb', 'lmss17.pfb',
  'lmsso8.pfb', 'lmsso9.pfb', 'lmsso10.pfb', 'lmsso12.pfb',
  'lmssbx10.pfb', 'lmssbo10.pfb',
  // Latin Modern maths symbols: bullets, arrows, comparisons
  'lmsy5.pfb', 'lmsy6.pfb', 'lmsy9.pfb', 'lmsy10.pfb',
];

/**
 * Where a file of a repacked bundle goes that does not stay: the first group whose test
 * matches its file name. Small groups, so a hand-typed font fetches only its family.
 * Packed sizes (5 Dec 2026) in the comments.
 */
const ONDEMAND = [
  // Never read by pdfLaTeX (font metrics for other programs, METAFONT sources): kept for completeness.
  { name: 'ondemand-font-extras', test: /\.(afm|pfm|mf)$/ }, // 0.4 MB
  { name: 'ondemand-lm-math', test: /^lm(mi|mib|sy|bsy|ex)\d*\.pfb$/ }, // 0.4 MB: maths typed by hand ($x^2$)
  { name: 'ondemand-lm-mono', test: /^lm(t|vt)[a-z]*\d*\.pfb$/ }, // 2.2 MB: \texttt, \url
  { name: 'ondemand-lm-sans', test: /^lmss[a-z]*\d*\.pfb$/ }, // 0.8 MB: other sans shapes and sizes
  { name: 'ondemand-lm-roman', test: /^lm[a-z]*\d*\.pfb$/ }, // 1.9 MB: other roman shapes and sizes (7 pt in a superscript)
  { name: 'ondemand-cm-math', test: /^(cmmi|cmmib|cmsy|cmbsy|cmex|msam|msbm|eu[a-z]+|lasy[a-z]*)\d*\.pfb$/ }, // 1.5 MB: Computer Modern and AMS maths
  { name: 'ondemand-cm-text', test: /\.pfb$/ }, // 1.8 MB: Computer Modern text, Cyrillic, LaTeX picture fonts
];

/** Changes when the way this script packs a folder changes, so the folder id changes too. (1 was the unsplit folder.) */
const PACKING = 2;

// ============================================================================

const here = dirname(fileURLToPath(import.meta.url));
const upstreamDir = join(here, 'upstream', UPSTREAM);
/** Our folder from before 5 Dec 2026 had the release's own name and holds its exact files: used to skip downloads. */
const seedDir = join(here, 'releases', UPSTREAM);
const EXTRAS = 'extra-packages.json';

function fail(message) {
  console.error(`\nSTOPPED: ${message}`);
  process.exit(1);
}

const mb = bytes => (bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const sha = (algorithm, data) => createHash(algorithm).update(data).digest('hex');

function fileSha256(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(path).on('data', chunk => hash.update(chunk)).on('error', reject).on('end', () => resolve(hash.digest('hex')));
  });
}

// --- The release's own file list, and proof that it is the real one.
const latest = JSON.parse(readFileSync(join(here, 'latest.json'), 'utf8'));
const runtimeText = readFileSync(join(here, 'runtime.json'), 'utf8');
const runtime = JSON.parse(runtimeText);
if (latest.releaseId !== UPSTREAM || runtime.releaseId !== UPSTREAM) {
  fail(`engine/latest.json and engine/runtime.json must both be release ${UPSTREAM}. Update UPSTREAM or the two files.`);
}
if (sha('sha256', runtimeText) !== latest.manifestSha256) {
  fail('engine/runtime.json does not match the SHA-256 in engine/latest.json. Download both again from the release.');
}

const wanted = [...ENGINE_FILES, ...BUNDLES.map(b => `${b}.data.gz`)];
for (const name of wanted) {
  if (!runtime.files[name]) fail(`${name} is not in this release (engine/runtime.json). Check the file list at the top of this script.`);
}
for (const b of SPLIT_BUNDLES) if (!BUNDLES.includes(b)) fail(`${b} (SPLIT_BUNDLES) is not in BUNDLES.`);

const extraSources = EXTRA_PACKAGES.map(p => ({ name: p.name, revision: p.revision, sha512: p.sha512, ...(p.members ? { members: String(p.members) } : {}) }));

// --- Our folder's id: "tl2026-" and 16 hex digits, the form the engine reads its cache names
// from (it names its browser caches after the id in ".../releases/<id>/", so a new folder
// never reuses what a visitor's browser kept for an older one). Worked out from everything
// that decides the folder's contents.
const RELEASE = 'tl2026-' + sha('sha256', JSON.stringify({
  PACKING,
  upstream: UPSTREAM,
  runtime: latest.manifestSha256,
  engineFiles: ENGINE_FILES,
  bundles: BUNDLES,
  extras: extraSources,
  split: SPLIT_BUNDLES,
  firstDownload: [...FIRST_DOWNLOAD_FONTS].sort(),
  ondemand: ONDEMAND.map(g => [g.name, String(g.test)]),
})).slice(0, 16);
const outDir = join(here, 'releases', RELEASE);

mkdirSync(upstreamDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
const fetched = [];
const written = [];

/** Gets one engine file into engine/upstream/: already there, copied from the old folder, or downloaded (checked while it streams). */
async function download(name) {
  const { size, sha256 } = runtime.files[name];
  const dest = join(upstreamDir, ...name.split('/'));
  if (existsSync(dest) && statSync(dest).size === size && (await fileSha256(dest)) === sha256) return;
  mkdirSync(dirname(dest), { recursive: true });
  const seed = join(seedDir, ...name.split('/'));
  if (existsSync(seed) && statSync(seed).size === size && (await fileSha256(seed)) === sha256) {
    copyFileSync(seed, dest);
    return;
  }
  const part = `${dest}.part`;
  const response = await fetch(`${SOURCE}/${name}`).catch(e => fail(`could not download ${name}: ${e.message}`));
  if (!response.ok || !response.body) fail(`could not download ${name}: HTTP ${response.status}`);
  const hash = createHash('sha256');
  let got = 0;
  const out = createWriteStream(part);
  for await (const chunk of response.body) {
    hash.update(chunk);
    got += chunk.length;
    if (!out.write(chunk)) await new Promise(r => out.once('drain', r));
  }
  await new Promise((resolve, reject) => out.end(err => (err ? reject(err) : resolve())));
  const digest = hash.digest('hex');
  if (got !== size || digest !== sha256) {
    rmSync(part, { force: true });
    fail(`${name} does not match the release's file list.\n  expected ${size} bytes, sha256 ${sha256}\n  got      ${got} bytes, sha256 ${digest}`);
  }
  renameSync(part, dest);
  fetched.push(`${name} (${mb(size)})`);
  console.log(`  fetched ${name}  ${mb(size)}`);
}

/**
 * Puts one file into our folder. A folder is never changed once made: a file already there
 * must be the same (for a packed .gz bundle: the same unpacked bytes, so another zlib
 * version that packs a little differently does not count as a change), or the script stops.
 */
function place(name, bytes) {
  const dest = join(outDir, ...name.split('/'));
  if (existsSync(dest)) {
    const old = readFileSync(dest);
    const same = name.endsWith('.data.gz') ? gunzipSync(old).equals(gunzipSync(bytes)) : old.equals(bytes);
    if (same) return;
    fail(`${name} in ${relative(process.cwd(), outDir)} would change. A release folder is never changed. ` +
      'If this folder was never uploaded anywhere, delete it and run again; otherwise change a list above so a new folder is made.');
  }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes);
  written.push(name);
}

/** The TeX files of the extra packages, read from the pinned TeX Live archives (or reused from a folder made before with the same list). */
async function makeExtras() {
  for (const old of [join(outDir, EXTRAS), join(seedDir, EXTRAS)]) {
    if (!existsSync(old)) continue;
    try {
      const doc = JSON.parse(readFileSync(old, 'utf8'));
      if (JSON.stringify(doc.sources) === JSON.stringify(extraSources) && doc.files && Object.keys(doc.files).length > 0) {
        place(EXTRAS, readFileSync(old));
        return;
      }
    } catch {
      // Unreadable: made again below.
    }
  }
  const files = {};
  for (const p of EXTRA_PACKAGES) {
    const url = `${TEXLIVE}archive/${p.name}.r${p.revision}.tar.xz`;
    const response = await fetch(url).catch(e => fail(`could not download ${url}: ${e.message}`));
    if (response.status === 404) {
      fail(`TeX Live no longer has ${p.name} revision ${p.revision} (a newer one came out).\n` +
        `  The folder made before still works. To make it again, look up "name ${p.name}" in ${TEXLIVE}tlpkg/texlive.tlpdb,\n` +
        `  put its revision and containerchecksum in EXTRA_PACKAGES, run this again and run the browser checks with TLL_OWN_ENGINE=1.`);
    }
    if (!response.ok) fail(`could not download ${url}: HTTP ${response.status}`);
    const archive = Buffer.from(await response.arrayBuffer());
    const digest = sha('sha512', archive);
    if (digest !== p.sha512) fail(`${p.name}.r${p.revision}.tar.xz does not match the SHA-512 in the file list.\n  expected ${p.sha512}\n  got      ${digest}`);
    const tar = (args, input) => execFileSync('tar', args, { input, maxBuffer: 64 * 1024 * 1024 });
    let members;
    try {
      members = tar(['-tJf', '-'], archive).toString('utf8').split('\n').filter(Boolean);
    } catch (e) {
      fail(`could not read ${p.name}'s archive with tar (it needs xz support): ${e.message}`);
    }
    // Only what TeX reads. TeX Live archives hold paths relative to texmf-dist; the
    // engine keeps its tree at /texlive/texmf-dist, so the files go there too.
    const taken = members.filter(m => (p.members ? p.members.test(m) : m.startsWith('tex/')) && !m.endsWith('/'));
    if (p.expect && taken.length !== p.expect) {
      fail(`${p.name}: expected ${p.expect} files to match its pattern, found ${taken.length}. Check the pattern against the archive.`);
    }
    for (const member of taken) {
      files[`/texlive/texmf-dist/${member}`] = tar(['-xOJf', '-', member], archive).toString('base64');
    }
    console.log(`  fetched ${p.name} r${p.revision} from TeX Live (${mb(archive.length)} archive)`);
    fetched.push(`${p.name} r${p.revision}`);
  }
  const sorted = Object.fromEntries(Object.keys(files).sort().map(k => [k, files[k]]));
  const doc = {
    about: 'Files of TeX Live packages that are in no engine bundle (LaTeX packages, and the Times fonts for the Harvard style), read from TeX Live. The editor adds them to every compile. Made by engine/make-engine-folder.mjs.',
    texlive: TEXLIVE,
    sources: extraSources,
    files: sorted,
  };
  place(EXTRAS, Buffer.from(JSON.stringify(doc, null, 1) + '\n'));
}

/**
 * Repacks SPLIT_BUNDLES (see FONT TRIMMING above) and writes the two lists that say where
 * every file sits: file-manifest.json and bundles.json. Returns what moved, for the summary.
 */
function repackFonts() {
  const manifest = JSON.parse(readFileSync(join(upstreamDir, 'file-manifest.json'), 'utf8'));
  const bundlesDoc = JSON.parse(readFileSync(join(upstreamDir, 'bundles.json'), 'utf8'));
  const keep = new Set(FIRST_DOWNLOAD_FONTS);
  const found = new Set();
  const groups = new Map(); // target bundle -> [[path, bytes]]
  for (const bundle of SPLIT_BUNDLES) {
    const raw = gunzipSync(readFileSync(join(upstreamDir, `${bundle}.data.gz`)));
    if (raw.length !== bundlesDoc.bundles[bundle]?.size) fail(`${bundle}: unpacked size ${raw.length} is not the ${bundlesDoc.bundles[bundle]?.size} bytes bundles.json gives.`);
    const entries = Object.entries(manifest).filter(([, info]) => info.bundle === bundle).sort((a, b) => a[1].start - b[1].start);
    if (entries.length !== bundlesDoc.bundles[bundle].files) fail(`${bundle}: file-manifest.json lists ${entries.length} files, bundles.json ${bundlesDoc.bundles[bundle].files}.`);
    for (const [path, info] of entries) {
      const name = path.slice(path.lastIndexOf('/') + 1);
      let target = bundle;
      if (keep.has(name)) found.add(name);
      else if (/\.(pfb|afm|pfm|mf)$/.test(name)) {
        const group = ONDEMAND.find(g => g.test.test(name));
        if (!group) fail(`${path} matches no ONDEMAND group.`);
        target = group.name;
      }
      if (!groups.has(target)) groups.set(target, []);
      groups.get(target).push([path, raw.subarray(info.start, info.end)]);
    }
  }
  const missing = FIRST_DOWNLOAD_FONTS.filter(n => !found.has(n));
  if (missing.length) fail(`FIRST_DOWNLOAD_FONTS names files that are in none of ${SPLIT_BUNDLES.join(', ')}: ${missing.join(', ')}`);

  const ondemandNames = [];
  const summary = [];
  for (const [target, files] of groups) {
    if (bundlesDoc.bundles[target] && !SPLIT_BUNDLES.includes(target)) fail(`${target} is already a bundle of the release.`);
    const raw = Buffer.concat(files.map(([, bytes]) => bytes));
    let at = 0;
    for (const [path, bytes] of files) {
      manifest[path] = { ...manifest[path], bundle: target, start: at, end: at + bytes.length };
      at += bytes.length;
    }
    const packed = gzipSync(raw, { level: 9 });
    place(`${target}.data.gz`, packed);
    const onDisk = readFileSync(join(outDir, `${target}.data.gz`));
    bundlesDoc.bundles[target] = { ...(bundlesDoc.bundles[target] ?? {}), files: files.length, size: raw.length };
    if (!SPLIT_BUNDLES.includes(target)) ondemandNames.push(target);
    summary.push(`${target}: ${files.length} files, ${mb(onDisk.length)}`);
  }
  for (const target of ondemandNames) if (!bundlesDoc.deferred.includes(target)) bundlesDoc.deferred.push(target);

  // Proof: every file of the repacked bundles reads back, byte for byte, from where the lists now say it is.
  const unpacked = new Map([...groups.keys()].map(t => [t, gunzipSync(readFileSync(join(outDir, `${t}.data.gz`)))]));
  for (const bundle of SPLIT_BUNDLES) {
    const original = gunzipSync(readFileSync(join(upstreamDir, `${bundle}.data.gz`)));
    const oldManifest = JSON.parse(readFileSync(join(upstreamDir, 'file-manifest.json'), 'utf8'));
    for (const [path, info] of Object.entries(oldManifest)) {
      if (info.bundle !== bundle) continue;
      const now = manifest[path];
      if (!unpacked.get(now.bundle).subarray(now.start, now.end).equals(original.subarray(info.start, info.end))) fail(`${path} does not read back the same after repacking.`);
    }
  }
  place('file-manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));
  place('bundles.json', Buffer.from(JSON.stringify(bundlesDoc, null, 2)));
  return summary;
}

function noticeText() {
  return `LaTeX engine files for the LaTeX resume editor on thelatexlab.com
==================================================================

This folder is a fixed copy of the in-browser LaTeX engine's files, so the
editor can make PDFs without loading anything from another server.

Folder: ${RELEASE}
Made from the engine release ${UPSTREAM}: ${SOURCE}/
Made by: engine/make-engine-folder.mjs
MANIFEST.txt lists every file with its size and SHA-256.

What is in it, and the licences
-------------------------------

- The Siglum engine (the lists bundles.json, file-manifest.json,
  package-deps.json and the packed file bundles *.data.gz).
  MIT licence. https://github.com/SiglumProject/siglum

- wasm/busytex.wasm and wasm/busytex.js: BusyTeX, the TeX Live programs
  built for WebAssembly, from Siglum's fork of BusyTeX.
  https://github.com/busytex/busytex
  https://github.com/SiglumProject/busytex
  BusyTeX and the TeX Live programs inside it are under their own licences.

- The *.data.gz bundles hold files from TeX Live: LaTeX, its packages and
  the Computer Modern and Latin Modern fonts. Each is under its own licence
  (mostly the LaTeX Project Public Licence, the GUST Font Licence and
  Knuth's licence). https://tug.org/texlive/copying.html

- extra-packages.json: files of these TeX Live packages, unchanged, from TeX Live
  (${TEXLIVE}archive/). For "tex-gyre", only TeX Gyre Termes (regular, italic,
  bold, bold italic) with its metrics, encodings and map lines.
${EXTRA_PACKAGES.map(p => `    ${p.name} (revision ${p.revision}), ${p.licence}, https://ctan.org/pkg/${p.name}`).join('\n')}

- xzwasm.js: xzwasm, MIT licence. https://github.com/SteveSanderson/xzwasm

No file was changed. Every file is as published by its project, with one
difference in how they are packed: the font bundles ${SPLIT_BUNDLES.join(' and ')}
are split. The fonts the resume templates use stay in them; their other files
are in the ondemand-*.data.gz bundles, which the editor fetches only when a
document uses one. file-manifest.json and bundles.json say where each file
now sits.

Source code
-----------

Some of the TeX Live programs in wasm/busytex.wasm, such as pdfTeX, are free
software under the GNU General Public License. Their source code is public:
TeX Live at https://tug.org/texlive/svn/ and the WebAssembly build at
https://github.com/SiglumProject/busytex. We also send a copy of the complete
source code of the programs in this folder to anyone who asks, for at least
three years after we last publish this folder: email help@thelatexlab.com.
`;
}

/** Web server settings for the folder (LiteSpeed and Apache read .htaccess; nginx ignores it
 *  and needs the same settings in its own configuration). */
function htaccessText() {
  return `# LaTeX engine files for the resume editor: one fixed release per folder, never changed.
# Written by engine/make-engine-folder.mjs (see engine/README.md).

# WebAssembly must be sent as application/wasm. Otherwise browsers load the 31 MB program
# the slow way (a second time), cannot keep it compiled between visits, and Cloudflare does
# not compress it (as application/wasm it travels at about a third of its size).
AddType application/wasm .wasm

# The .gz files are gzip FILES that the editor unpacks itself. They must arrive exactly as
# they are: never with a Content-Encoding header, never compressed a second time.
RemoveEncoding .gz
AddType application/gzip .gz
<IfModule mod_setenvif.c>
	SetEnvIfNoCase Request_URI "\\.gz$" no-gzip dont-vary
</IfModule>

# Some sites refuse every .gz file in their main .htaccess (for example to keep archives
# private). These .data.gz files are public on purpose: allow them,
# only them (plain names like core.data.gz, never a second extension such as x.php.data.gz),
# and only in this folder.
<FilesMatch "^[a-z0-9][a-z0-9_-]*\\.data\\.gz$">
	Require all granted
</FilesMatch>

# Nothing here ever changes (a new release gets a new folder), so browsers and Cloudflare
# may keep every file for a year.
<IfModule mod_headers.c>
	Header set Cache-Control "public, max-age=31536000, immutable"
</IfModule>

# Never run a script from this folder. A plain Require, written like the site's own block,
# which this server is known to follow (an IfModule around it may be skipped by LiteSpeed).
<FilesMatch "\\.(php[0-9]?|pht|phps|phtml|phar|shtml|pl|py|cgi|sh)$">
	Require all denied
</FilesMatch>

# A missing file is a plain 404 here, not a WordPress page.
<IfModule mod_rewrite.c>
	RewriteEngine On
	RewriteCond %{REQUEST_FILENAME} !-f
	RewriteRule ^ - [R=404,L]
</IfModule>
`;
}

/** Every file in the folder, as paths with forward slashes. */
function listFolder(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFolder(full));
    else out.push(relative(outDir, full).split(sep).join('/'));
  }
  return out;
}

console.log(`Engine folder ${RELEASE} (from release ${UPSTREAM}) -> ${relative(process.cwd(), outDir) || outDir}`);
for (const name of wanted) await download(name);
await makeExtras();
const repacked = repackFonts();
// Everything else as published.
for (const name of wanted) {
  if (name === 'file-manifest.json' || name === 'bundles.json' || SPLIT_BUNDLES.some(b => name === `${b}.data.gz`)) continue;
  place(name, readFileSync(join(upstreamDir, ...name.split('/'))));
}
// Notes and server settings: not engine files, so these two may be written again.
writeFileSync(join(outDir, 'NOTICE.txt'), noticeText());
// Kept out of MANIFEST.txt (which the theme reads to know which files to fetch early).
writeFileSync(join(outDir, '.htaccess'), htaccessText());

const ondemand = ONDEMAND.map(g => `${g.name}.data.gz`).filter(n => existsSync(join(outDir, n)));
const expected = new Set([...wanted, ...ondemand, EXTRAS, 'NOTICE.txt', 'MANIFEST.txt']);
const present = listFolder(outDir);
const strays = present.filter(f => !expected.has(f) && f !== '.htaccess');
for (const f of strays) console.log(`  note: ${f} is not in the file list (left in place; delete it before uploading)`);

const lines = [];
let total = 0;
let first = 0;
for (const name of [...expected].filter(f => f !== 'MANIFEST.txt').sort()) {
  const path = join(outDir, ...name.split('/'));
  const size = statSync(path).size;
  total += size;
  if (!name.startsWith('ondemand-') && !name.endsWith('.txt') && name !== 'xzwasm.js') first += size;
  lines.push(`${await fileSha256(path)}  ${String(size).padStart(10)}  ${name}`);
}
const manifestText =
  `Files of the LaTeX engine folder ${RELEASE} (made from release ${UPSTREAM}): SHA-256, size in bytes, name.\n` +
  `Engine files are checked against the release's runtime.json; extra-packages.json is made from TeX Live archives checked by SHA-512.\n` +
  `The ondemand-*.data.gz bundles are fetched only when a document uses one of their fonts.\n\n` +
  lines.join('\n') +
  '\n';
writeFileSync(join(outDir, 'MANIFEST.txt'), manifestText);
total += statSync(join(outDir, 'MANIFEST.txt')).size;

console.log(fetched.length ? `Fetched ${fetched.length}: ${fetched.join(', ')}` : 'Nothing to download: every file was already there and correct.');
console.log(written.length ? `Wrote ${written.length} files into the folder.` : 'The folder already had every file, unchanged.');
console.log(`Font bundles: ${repacked.join('; ')}`);
console.log(`Done. ${expected.size} files, ${mb(total)} in ${relative(process.cwd(), outDir) || outDir}`);
console.log(`A first visit fetches ${mb(first)} of it as stored (the program file travels compressed, about 11 MB instead of 31 MB).`);
console.log(`\nTo use this folder, serve it and point the editor at it: VITE_TLL_RUNTIME_BASE=/engine/releases/${RELEASE}/ (see engine/README.md).`);
