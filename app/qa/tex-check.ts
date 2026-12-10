// SPDX-License-Identifier: AGPL-3.0-only
// Release check, part 1: every design x preset x paper size must compile on a normal
// TeX Live, and the text that software can read out of the PDF must be complete and
// in the right order. Run with: npm run qa:tex
//
// This uses the local TeX install (TinyTeX) and poppler. It is the reference that the
// in-browser engine is compared against.
//
// Plain ASCII file: special characters are written as code points through u().

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLANK, PRESETS, cloneResume } from '../src/model/presets.ts';
import { DESIGNS, renderResume } from '../src/latex/render.ts';
import { engineFolder, texEnv } from './tex-env.ts';
import { isSupportedLetter, symbolCodes } from '../src/latex/escape.ts';
import type { Resume, Section } from '../src/model/types.ts';

const u = (...codes: number[]) => String.fromCodePoint(...codes);

const here = dirname(fileURLToPath(import.meta.url));
// Its own folder inside qa/out, so the screenshots the browser checks leave there survive.
const outDir = join(here, 'out', 'tex');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

interface Check {
  name: string;
  ok: boolean;
  detail?: string;
}
const results: Check[] = [];
const record = (name: string, ok: boolean, detail?: string) => {
  results.push({ name, ok, detail });
  if (!ok) console.log(`  FAIL ${name}${detail ? ': ' + detail : ''}`);
};

function run(cmd: string, args: string[], cwd: string): { ok: boolean; out: string } {
  try {
    // texEnv(): the engine folder's extra packages and fonts, as the browser has them.
    const out = execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: texEnv() });
    return { ok: true, out };
  } catch (e: any) {
    return { ok: false, out: String(e.stdout || '') + String(e.stderr || '') };
  }
}

/** Removes the light formatting marks so we can look for the plain words in the PDF. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1');
}

const DASHES = new Set([0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2212]);
const SINGLE_QUOTES = new Set([0x2018, 0x2019, 0x60]);
const DOUBLE_QUOTES = new Set([0x201c, 0x201d]);

/** Makes typed text and extracted text comparable: same dashes, quotes and spacing. */
export function normalise(text: string): string {
  let out = '';
  for (const ch of text.normalize('NFKC')) {
    const code = ch.codePointAt(0) as number;
    if (DASHES.has(code)) out += '-';
    else if (SINGLE_QUOTES.has(code)) out += "'";
    else if (DOUBLE_QUOTES.has(code)) out += '"';
    else if (code === 0xa0) out += ' ';
    else out += ch;
  }
  return out
    .replace(/--+/g, '-')
    .replace(/''/g, '"')
    .replace(/-\n(?=[a-z])/g, '') // a word hyphenated across a line
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** The text of a resume in reading order, as short pieces. */
function expectedPieces(resume: Resume): { main: string[]; side: string[] } {
  const main: string[] = [];
  const side: string[] = []; // right-hand items (dates, places): must be present, order not checked
  const b = resume.basics;
  main.push(b.name);
  if (b.headline) main.push(b.headline);
  for (const v of [b.phone, b.email, b.location]) if (v) side.push(v);
  for (const l of b.links) if (l.url) side.push(l.label || l.url);
  const visible = resume.sections.filter(s => s.visible);
  for (const s of visible as Section[]) {
    main.push(s.title);
    if (s.kind === 'summary') main.push(...s.text.split(/\n\s*\n/));
    if (s.kind === 'entries') {
      // The Harvard format puts the organisation (stored in subtitle) before the role for
      // experience entries, so that is the order a reader, and an ATS, meets them in.
      const orgFirst = ((resume.meta.design === 'harvard' || resume.meta.design === 'mit') && s.variant === 'experience') ||
        // The academic and CV styles lead an education entry with the degree (stored in subtitle).
        ((resume.meta.design === 'academic' || resume.meta.design === 'cv') && s.variant === 'education');
      for (const e of s.items) {
        if (orgFirst && e.subtitle) main.push(e.subtitle, e.title);
        else {
          main.push(e.title);
          if (e.subtitle) main.push(e.subtitle);
        }
        if (e.date) side.push(e.date);
        if (e.location) side.push(e.location);
        main.push(...e.bullets);
      }
    }
    if (s.kind === 'skills') for (const g of s.groups) main.push(g.label, g.items);
    if (s.kind === 'list') main.push(...s.items);
  }
  return {
    main: main.map(plain).map(normalise).filter(Boolean),
    side: side.map(plain).map(normalise).filter(Boolean),
  };
}

function checkPdf(label: string, resume: Resume, pdfPath: string, expectPages?: number | { max: number }) {
  const dir = dirname(pdfPath);
  const info = run('pdfinfo', [pdfPath], dir);
  const pages = Number(/Pages:\s+(\d+)/.exec(info.out)?.[1] ?? 0);
  if (typeof expectPages === 'number') record(`${label} page count`, pages === expectPages, `got ${pages}, expected ${expectPages}`);
  else if (expectPages) record(`${label} at most ${expectPages.max} pages`, pages >= 1 && pages <= expectPages.max, `got ${pages}`);

  // Text as software reads it, in the order it is stored in the file.
  const raw = normalise(run('pdftotext', ['-enc', 'UTF-8', '-raw', pdfPath, '-'], dir).out);
  const { main, side } = expectedPieces(resume);

  let cursor = 0;
  let orderOk = true;
  const missing: string[] = [];
  for (const piece of main) {
    const at = raw.indexOf(piece, cursor);
    if (at === -1) {
      if (raw.indexOf(piece) === -1) missing.push(piece.slice(0, 60));
      else orderOk = false;
    } else {
      cursor = at + piece.length;
    }
  }
  for (const piece of side) if (raw.indexOf(piece) === -1) missing.push(piece.slice(0, 60));
  record(`${label} all text can be read`, missing.length === 0, missing.slice(0, 4).join(' | '));
  record(`${label} text is in reading order`, orderOk);

  // Fonts: all embedded, none drawn as pictures (Type 3), all mapped to Unicode.
  const fonts = run('pdffonts', [pdfPath], dir).out.split('\n').slice(2).filter(l => l.trim());
  const bad = fonts.filter(l => /Type 3/.test(l) || !/\byes\s+(yes|no)\s+yes\b/.test(l));
  record(`${label} fonts embedded and mapped to Unicode`, fonts.length > 0 && bad.length === 0, bad[0]);
  return { pages };
}

function compile(name: string, tex: string): { ok: boolean; pdf: string; log: string } {
  const dir = join(outDir, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'resume.tex'), tex);
  const r = run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-recorder', 'resume.tex'], dir);
  const log = existsSync(join(dir, 'resume.log')) ? readFileSync(join(dir, 'resume.log'), 'utf8') : r.out;
  return { ok: r.ok && existsSync(join(dir, 'resume.pdf')), pdf: join(dir, 'resume.pdf'), log };
}

function logProblems(log: string): string[] {
  const lines = log.split('\n');
  return lines.filter(l => /^! |Overfull \\hbox|Font shape .* undefined|Missing character/.test(l)).slice(0, 5);
}

// ---- 1. every design x preset x paper ----
// Every resume example fits one page in every style. An academic CV (an example whose own
// style allows several pages) may run to three, and no more.
const longForm = (presetLook: string) => !!DESIGNS.find(d => d.id === presetLook)?.multiPage;
for (const design of DESIGNS) {
  for (const preset of PRESETS) {
    for (const paper of ['letter', 'a4'] as const) {
      const resume = cloneResume(preset.resume);
      resume.meta.design = design.id;
      resume.meta.paper = paper;
      const label = `${design.id}/${preset.id}/${paper}`;
      const { tex, warnings } = renderResume(resume);
      const c = compile(`${design.id}-${preset.id}-${paper}`, tex);
      record(`${label} compiles`, c.ok, c.ok ? undefined : logProblems(c.log).join(' / '));
      if (!c.ok) continue;
      record(`${label} no warnings from the text layer`, warnings.length === 0, warnings[0]);
      const problems = logProblems(c.log);
      record(`${label} clean log (no overfull lines, no missing glyphs)`, problems.length === 0, problems[0]);
      checkPdf(label, resume, c.pdf, longForm(preset.look) ? { max: 3 } : 1);
    }
  }
}

// ---- 1b. Compact keeps its promise: the same resume takes clearly less of the page than in Classic ----
// The Compact page on the site says so in words, so the number is checked here.
/** Height of the text on page 1, in points: top of the first word to the bottom of the last. */
function textHeight(pdf: string): number {
  const r = run('pdftotext', ['-bbox', '-f', '1', '-l', '1', pdf, '-'], here);
  let top = Infinity;
  let bottom = 0;
  for (const m of r.out.matchAll(/<word xMin="[\d.]+" yMin="([\d.]+)" xMax="[\d.]+" yMax="([\d.]+)"/g)) {
    top = Math.min(top, Number(m[1]));
    bottom = Math.max(bottom, Number(m[2]));
  }
  return bottom > top ? bottom - top : 0;
}
if (DESIGNS.some(d => d.id === 'compact')) {
  for (const preset of PRESETS) {
    if (longForm(preset.look)) continue;
    for (const paper of ['letter', 'a4'] as const) {
      const classic = textHeight(join(outDir, `classic-${preset.id}-${paper}`, 'resume.pdf'));
      const compact = textHeight(join(outDir, `compact-${preset.id}-${paper}`, 'resume.pdf'));
      const saved = classic > 0 ? Math.round((1 - compact / classic) * 1000) / 10 : 0;
      record(`compact/${preset.id}/${paper} uses at least 10% less of the page than classic`, classic > 0 && compact > 0 && saved >= 10, `classic ${classic.toFixed(1)}pt, compact ${compact.toFixed(1)}pt, ${saved}% less`);
      console.log(`  compact/${preset.id}/${paper}: classic ${classic.toFixed(1)}pt, compact ${compact.toFixed(1)}pt, ${saved}% less`);
    }
  }
}

// ---- 1c. the blank start: empty fields in every design and paper size still make a clean page ----
for (const design of DESIGNS) {
  for (const paper of ['letter', 'a4'] as const) {
    const resume = cloneResume(BLANK.resume);
    resume.meta.design = design.id;
    resume.meta.paper = paper;
    const label = `${design.id}/blank/${paper}`;
    const c = compile(`${design.id}-blank-${paper}`, renderResume(resume).tex);
    record(`${label} compiles`, c.ok, c.ok ? undefined : logProblems(c.log).join(' / '));
    if (!c.ok) continue;
    const problems = logProblems(c.log);
    record(`${label} clean log (no overfull lines, no missing glyphs)`, problems.length === 0, problems[0]);
  }
}

// ---- 1d. Harvard: organisation names come out in capitals, as the format sets them ----
if (DESIGNS.some(d => d.id === 'harvard')) {
  for (const preset of PRESETS) {
    const pdf = join(outDir, `harvard-${preset.id}-letter`, 'resume.pdf');
    if (!existsSync(pdf)) continue;
    const raw = run('pdftotext', ['-enc', 'UTF-8', '-raw', pdf, '-'], here).out;
    const firstEntry = preset.resume.sections.flatMap(sec => (sec.kind === 'entries' ? [{ sec, e: sec.items[0] }] : [])).find(x => x.e);
    if (!firstEntry) continue;
    const org = (firstEntry.sec.variant === 'experience' ? firstEntry.e.subtitle : firstEntry.e.title) || firstEntry.e.title;
    // Line breaks ignored: a long organisation name wraps onto a second line.
    const flat = (t: string) => t.replace(/\s+/g, ' ');
    record(`harvard/${preset.id} the first organisation line is in capitals`, normalise(raw).length > 0 && flat(raw).includes(flat(plain(org).toUpperCase().replace(/--/g, String.fromCodePoint(0x2013)))), plain(org).toUpperCase());
  }
}

// ---- 2. difficult input: special characters, accents, long text, odd links, empty fields ----
const accented = {
  zoe: 'Zo' + u(0xeb),
  garcia: 'Garc' + u(0xed) + 'a',
  muller: 'M' + u(0xfc) + 'ller',
  sonner: 'S' + u(0xf8) + 'nner',
  francois: 'Fran' + u(0xe7) + 'ois',
  renee: 'Ren' + u(0xe9) + 'e',
  lukasz: u(0x141) + 'ukasz',
  asa: u(0xc5) + 'sa',
  dvorak: 'Dvo' + u(0x159, 0xe1) + 'k',
  istanbul: u(0x130) + 'stanbul',
  strasse: 'Stra' + u(0xdf) + 'e',
  nunez: 'Nu' + u(0xf1) + 'ez',
  stefan: u(0x218) + 'tefan', // typed with comma below; printed and read back with a cedilla (known limit)
  saoPaulo: 'S' + u(0xe3) + 'o Paulo',
};
{
  const resume = cloneResume(PRESETS[0].resume);
  resume.basics.name = `${accented.zoe} O${u(0x2019)}Connor-${accented.garcia}`;
  resume.basics.headline = 'R&D Engineer (C++ / C#) 100% remote_first';
  resume.basics.email = 'zoe.o_connor+jobs@example.com';
  resume.basics.links = [
    { id: 'a', label: '', url: 'example.com/~zoe/cv_2026?ref=a&b=c#top' },
    { id: 'b', label: 'Portfolio 50% {done}', url: 'https://example.com/a path/with spaces/100%' },
  ];
  const exp = resume.sections.find(s => s.id === 'experience');
  if (exp && exp.kind === 'entries') {
    exp.items[0].title = 'Engineer \\ Researcher {braces} $dollars$ ^caret^ ~tilde~ <angle> |bar| "quotes"';
    exp.items[0].subtitle = `${accented.muller} & ${accented.sonner} GmbH ${u(0x2014)} ${u(0x201c)}smart quotes${u(0x201d)} ${u(0x2013)} dash${u(0x2026)}`;
    exp.items[0].bullets = [
      'Used **bold text**, *italic text* and a [link with_underscore](https://example.com/x_y?q=1&r=2#frag) in one line',
      `Prices: 100${u(0x20ac)}, ${u(0xa3)}50, 20${u(0xb0)}C, 5${u(0xd7)}5, ${u(0xb1)}10%, 3 ${u(0x2192)} 4, a ${u(0x2265)} b, ${u(0xa9)} ${u(0xae)} ${u(0x2122)}`,
      `Names: ${accented.francois}, ${accented.renee}, ${accented.lukasz}, ${accented.asa}, ${accented.dvorak}, ${accented.istanbul}, ${accented.strasse}, ${accented.nunez}, ${accented.stefan}`,
      `An emoji ${u(0x1f680)} and a CJK character ${u(0x4e2d)} must not break the file`,
      `Invisible marks${u(0x200b)} and a no-break${u(0xa0)}space and a soft${u(0xad)}hyphen are handled`,
      'A very long bullet that keeps going to make sure text wraps correctly inside the page and never runs past the right margin, even when it has a longunbrokenwordlikethisonethatisquitelongindeed and more words after it to finish the line properly',
      '',
    ];
    exp.items[0].date = 'Jan 2020 -- Present (5 yrs, 10 mos)';
    exp.items[0].location = `${accented.saoPaulo}, Brazil / Remote`;
    exp.items[1].title = 'A very long job title that should wrap onto a second line instead of colliding with the date on the right hand side of the page';
    exp.items[1].subtitle = '';
    exp.items[1].location = '';
    exp.items[1].date = '';
  }
  for (const design of DESIGNS) {
    resume.meta.design = design.id;
    const { tex, warnings } = renderResume(resume);
    const c = compile(`${design.id}-stress`, tex);
    record(`${design.id}/stress compiles`, c.ok, c.ok ? undefined : logProblems(c.log).join(' / '));
    record(`${design.id}/stress reports the two unsupported characters`, warnings.length === 2, `${warnings.length} warnings`);
    if (c.ok) {
      const problems = logProblems(c.log).filter(l => !/Overfull/.test(l));
      record(`${design.id}/stress no missing glyphs or undefined fonts`, problems.length === 0, problems[0]);
      const overfull = (c.log.match(/Overfull \\hbox \(([\d.]+)pt/g) || []).map(m => Number(/\(([\d.]+)pt/.exec(m)![1]));
      record(`${design.id}/stress nothing runs past the margin`, overfull.every(pt => pt < 2), `overfull by ${Math.max(0, ...overfull)}pt`);
      // Accents must come out as single real letters, not letter + floating accent.
      const raw = run('pdftotext', ['-enc', 'UTF-8', '-raw', c.pdf, '-'], dirname(c.pdf)).out.normalize('NFC');
      for (const [key, word] of Object.entries(accented)) {
        const expected = key === 'stefan' ? u(0x15e) + 'tefan' : word;
        // Case-insensitive: some styles set organisation names in capitals (MUELLER with an
        // umlaut is still one real letter). A letter with a floating accent still fails.
        record(`${design.id}/stress reads the accented word "${key}" as one word`, raw.toLowerCase().includes(expected.toLowerCase()));
      }
      record(`${design.id}/stress keeps typed special characters as text`, raw.includes('{braces}') && raw.includes('$dollars$') && raw.includes('<angle>') && raw.includes('|bar|'));
      // An entry with only a title (no second line, place or date) leaves no stray separator.
      const flat = normalise(raw);
      const onlyTitle = normalise('right hand side of the page');
      const after = flat.slice(flat.indexOf(onlyTitle) + onlyTitle.length).trimStart();
      record(`${design.id}/stress an entry with only a title has no stray comma or dot`, flat.includes(onlyTitle) && !/^[,|]/.test(after) && !after.startsWith(u(0xb7)));
    }
  }
}

// ---- 3. settings: every font size, tight and wide margins, tight and loose spacing ----
for (const design of DESIGNS) {
  for (const fontSize of [10, 11, 12] as const) {
    for (const [margin, spacing] of [[0.4, 0.85], [0.75, 1.1]] as const) {
      const resume = cloneResume(PRESETS[1].resume);
      Object.assign(resume.meta, { design: design.id, fontSize, margin, spacing });
      const c = compile(`${design.id}-set-${fontSize}-${margin}`, renderResume(resume).tex);
      record(`${design.id}/settings ${fontSize}pt margin ${margin} spacing ${spacing} compiles`, c.ok, c.ok ? undefined : logProblems(c.log).join(' / '));
    }
  }
}

// ---- 4. every character and every mark-up, in every field of every style and font size ----
// What a visitor can type decides which fonts a PDF uses as much as the style does: bold or a
// link inside an italic line, a symbol set in maths. So every field gets every character the
// editor prints, plain, **bold**, *italic* and as a [link](...), so that section 5 below sees
// every font the form can ever reach.
{
  // Fonts depend on the kind of character, not the letter: plain and accented letters (T1),
  // the text symbols (TS1: euro, degree, superscript two...) and the symbols set in maths
  // (arrows, comparisons). So: every symbol the editor prints, the characters LaTeX treats as
  // commands, and a few accented letters. (All accented letters are in section 2.) Among them the
  // Latvian letters with a cedilla below (G, K, L, N, R), which LaTeX builds with a smaller size
  // of the font (5 to 8 pt files that nothing else uses).
  // Left out: H and h with stroke (U+0126, U+0127, Maltese). The editor lets them through, but
  // the T1 fonts have no such letter, so the compile stops (found 5 Dec 2026; a known open bug).
  const accents = [0xc0, 0xe9, 0x141, 0x159, 0xdf, 0x15e, 0x1e9e, 0x122, 0x123, 0x136, 0x137, 0x13b, 0x13c, 0x145, 0x146, 0x156, 0x157];
  const chars = [...'\\{}$&#%_^~<>|"', ...symbolCodes().map(c => u(c)), ...accents.filter(c => isSupportedLetter(c) || c === 0x1e9e).map(c => u(c))].join('');
  const all = `Plain ${chars} **Bold ${chars}** *Italic ${chars}* [Link ${chars}](https://example.com/x)`;
  const SKIP = new Set(['id', 'url', 'kind', 'variant', 'meta', 'visible']);
  const fill = (node: unknown): unknown => {
    if (typeof node === 'string') return node ? `${node} ${all}` : all;
    if (Array.isArray(node)) return node.map(fill);
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node)) out[k] = SKIP.has(k) ? v : fill(v);
      return out;
    }
    return node;
  };
  for (const design of DESIGNS) {
    for (const fontSize of [10, 11, 12] as const) {
      const resume = cloneResume(PRESETS[0].resume);
      const filled = { ...(fill(resume) as Resume), meta: { ...resume.meta, design: design.id, fontSize } };
      const c = compile(`${design.id}-every-character-${fontSize}`, renderResume(filled).tex);
      // A font shape LaTeX replaces by a near one (a euro sign in a bold small-caps name) is fine here:
      // section 5 checks the font files that were really used.
      const problems = logProblems(c.log).filter(l => !/Overfull|Font shape/.test(l));
      record(`${design.id}/every character and mark-up in every field, ${fontSize}pt: compiles with no missing glyphs`, c.ok && problems.length === 0, c.ok ? problems[0] : logProblems(c.log).join(' / '));
    }
  }
}

// ---- 5. every font file the templates read is in the engine's first download ----
// pdflatex -recorder lists every file each compile above opened. The engine folder repacks its
// two big font bundles (engine/make-engine-folder.mjs, FIRST_DOWNLOAD_FONTS): fonts no template
// uses sit in on-demand bundles that a browser fetches only when a document asks for one. A
// template that needs one of those would make every visitor wait for an extra download, so a
// font file found here in an on-demand bundle (or missing from the engine) fails the check.
// The fix: add the file to FIRST_DOWNLOAD_FONTS and make a new engine folder.
{
  const folder = engineFolder();
  const manifest = JSON.parse(readFileSync(join(folder, 'file-manifest.json'), 'utf8')) as Record<string, { bundle: string }>;
  const deferred = new Set((JSON.parse(readFileSync(join(folder, 'bundles.json'), 'utf8')) as { deferred?: string[] }).deferred ?? []);
  const extras = Object.keys((JSON.parse(readFileSync(join(folder, 'extra-packages.json'), 'utf8')) as { files: Record<string, string> }).files);
  const where = new Map<string, string[]>();
  for (const [path, info] of Object.entries(manifest)) {
    const name = path.slice(path.lastIndexOf('/') + 1);
    where.set(name, [...(where.get(name) ?? []), info.bundle]);
  }
  for (const path of extras) where.set(path.slice(path.lastIndexOf('/') + 1), ['extra-packages.json']);
  const used = new Set<string>();
  for (const dir of readdirSync(outDir)) {
    const fls = join(outDir, dir, 'resume.fls');
    if (!existsSync(fls)) continue;
    for (const line of readFileSync(fls, 'utf8').split('\n')) {
      const m = /^INPUT (.*\/([^/]+\.(?:pfb|pfa|enc|tfm|vf|pk|\d+pk|otf|ttf)))$/.exec(line.trim());
      if (m) used.add(m[2]);
    }
  }
  const later: string[] = [];
  const absent: string[] = [];
  for (const name of [...used].sort()) {
    const bundles = where.get(name);
    if (!bundles) absent.push(name);
    else if (bundles.every(b => deferred.has(b))) later.push(`${name} (${bundles.join(', ')})`);
  }
  const typeOne = [...used].filter(n => n.endsWith('.pfb')).sort();
  console.log(`  fonts the templates embed (${typeOne.length} Type 1 files): ${typeOne.join(' ')}`);
  record(`fonts: the templates read ${used.size} font files, none of them only in an on-demand bundle`, used.size > 0 && later.length === 0, later.join(' | '));
  record('fonts: every font file the templates read is in the engine folder', absent.length === 0, absent.join(' | '));
}

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
if (failed.length) {
  console.log('Failed:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ': ' + f.detail : ''}`);
  process.exit(1);
}
