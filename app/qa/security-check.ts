// SPDX-License-Identifier: AGPL-3.0-only
// Security checks: hostile text in every field, hostile saved files, worst-case timing.
// Run with: npm run qa:security

import { PRESETS, cloneResume } from '../src/model/presets.ts';
import { DESIGNS, renderResume } from '../src/latex/render.ts';
import { repairResume } from '../src/model/validate.ts';
import { parseResume } from '../src/model/store.ts';
import { safeUrl, tex } from '../src/latex/escape.ts';
import type { Resume } from '../src/model/types.ts';

let passed = 0;
let failed = 0;
const record = (name: string, ok: boolean, detail?: string) => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`  FAIL ${name}${detail ? ': ' + detail : ''}`);
  }
};

const PAYLOADS = [
  '\\input{/etc/passwd}',
  '}\\input{x}{',
  '\\immediate\\write18{rm -rf /}',
  '\\def\\x{y}\\x',
  '\\catcode`\\@=0 @input x',
  '^^5cinput{x}',
  '$x^2$ \\[ a \\] \\( b \\)',
  '%rest of line',
  '#1 ## &&',
  '\\\\[5pt] \\par \\newpage',
  '\\end{document}',
  '\\csname input\\endcsname{x}',
  '\\href{javascript:alert(1)}{x}',
  '[click](javascript:alert(1))',
  '[click](JaVaScRiPt:alert(1))',
  '[click](data:text/html,<script>alert(1)</script>)',
  '[click](https://a.b/}\\input{x})',
  '[click](https://a.b/%7D%5Cinput)',
  '[**\\input{x}**](https://a.b)',
  '**\\input{x}** *\\def* [x](y)',
  '<script>alert(1)</script>',
  '~ " | < > _',
  'a\u0000b\u0007c\u001bd\u202ee\u200bf\ufeffg',
  'line\r\n\\par next',
  '\u{1F600} \u0627\u0644 \u4e2d',
  'e\u0301 combining',
];

const CONTROL_WORDS = /\\(input|include|InputIfFileExists|write|immediate|openout|openin|read|catcode|def|edef|gdef|xdef|let|csname|special|pdfliteral|directlua|end\{document\}|documentclass|usepackage|newcommand|renewcommand|loop|expandafter)(?![a-zA-Z])/g;

function fillAll(base: Resume, text: string): Resume {
  const r = cloneResume(base);
  r.basics.name = text;
  r.basics.headline = text;
  r.basics.email = text;
  r.basics.phone = text;
  r.basics.location = text;
  r.basics.links = [{ id: 'l1', label: text, url: text }];
  for (const s of r.sections) {
    s.title = text;
    if (s.kind === 'summary') s.text = text;
    if (s.kind === 'list') s.items = [text, text];
    if (s.kind === 'skills') s.groups = s.groups.map(g => ({ ...g, label: text, items: text }));
    if (s.kind === 'entries')
      s.items = s.items.map(e => ({ ...e, title: text, subtitle: text, location: text, date: text, bullets: [text, text] }));
  }
  return r;
}

function counts(texSource: string) {
  const words: Record<string, number> = {};
  for (const m of texSource.matchAll(CONTROL_WORDS)) words[m[1]] = (words[m[1]] ?? 0) + 1;
  const strip = texSource.replace(/\\[\\{}$&#%_]/g, '');
  return {
    words,
    open: (strip.match(/\{/g) ?? []).length,
    close: (strip.match(/\}/g) ?? []).length,
    percent: (strip.match(/%/g) ?? []).length,
    dollar: (strip.match(/\$/g) ?? []).length,
    hash: (strip.match(/#/g) ?? []).length,
    caret: (texSource.match(/\^\^/g) ?? []).length,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// 1. Hostile text in every field, every design, every example: the LaTeX around the text must
//    be exactly what harmless text produces, and every link must be https, mailto or tel.
for (const design of DESIGNS) {
  for (const preset of PRESETS) {
    const base = cloneResume(preset.resume);
    base.meta.design = design.id;
    const safe = counts(renderResume(fillAll(base, 'Safe text')).tex);
    for (const payload of PAYLOADS) {
      // Through the file loader too, as a shared file would arrive.
      const loaded = repairResume(JSON.parse(JSON.stringify(fillAll(base, payload))))?.resume;
      if (!loaded) {
        record(`${design.id}/${preset.id}: loader keeps a hostile resume`, false);
        continue;
      }
      const out = renderResume(loaded).tex;
      const c = counts(out);
      const name = `${design.id}/${preset.id}/${JSON.stringify(payload).slice(0, 40)}`;
      record(`${name}: no command from the text`, same(c.words, safe.words), JSON.stringify(c.words));
      record(`${name}: braces balanced as in the template`, c.open === c.close && c.open - safe.open === c.close - safe.close, `${c.open}/${c.close}`);
      record(`${name}: no comment, maths or parameter from the text`, c.percent === safe.percent && c.dollar === safe.dollar && c.hash === safe.hash && c.caret === 0);
      for (const m of out.matchAll(/\\href\{([^}]*)\}/g)) {
        record(`${name}: link target is https, mailto or tel`, /^(https?:|mailto:|tel:)/i.test(m[1]) && !/[\\{}\s]/.test(m[1].replace(/\\[%#&_]|\\string~/g, '')), m[1]);
      }
    }
  }
}

// 2. Link addresses on their own.
for (const [input, ok] of [
  ['javascript:alert(1)', (u: string) => u.startsWith('https://javascript')],
  ['  JAVASCRIPT:alert(1)', (u: string) => u.startsWith('https://')],
  ['data:text/html,x', (u: string) => u.startsWith('https://')],
  ['vbscript:x', (u: string) => u.startsWith('https://')],
  ['file:///etc/passwd', (u: string) => u.startsWith('https://')],
  ['//evil.example', (u: string) => u === 'https://evil.example'],
  ['java\u0000script:x', (u: string) => u.startsWith('https://')],
  ['https://ok.example/a b{c}', (u: string) => u === 'https://ok.example/a%20b%7Bc%7D'],
  ['me@example.com', (u: string) => u === 'mailto:me@example.com'],
] as Array<[string, (u: string) => boolean]>) {
  const out = safeUrl(input);
  record(`safeUrl ${JSON.stringify(input)}`, ok(out), out);
}

// Letters with no T1 glyph must not reach the .tex (pdfLaTeX would stop).
record('H with stroke is replaced', tex('\u0126\u0127') === '??', tex('\u0126\u0127'));

// 3. Hostile saved files: never throw, never pollute prototypes, always within the limits.
const deep = '['.repeat(100000) + ']'.repeat(100000);
const hostileFiles: string[] = [
  '{"schema":1,"basics":{"__proto__":{"polluted":true}},"sections":[]}',
  '{"schema":1,"__proto__":{"polluted":true},"basics":{},"sections":[{"kind":"list","items":[],"__proto__":{"polluted":true}}]}',
  '{"schema":1,"constructor":{"prototype":{"polluted":true}},"basics":{}}',
  `{"schema":1,"basics":{},"sections":${deep}}`,
  `{"schema":1,"basics":{"name":${JSON.stringify('x'.repeat(2_000_000))}},"sections":[]}`,
  `{"schema":1,"basics":{},"sections":[${Array(5000).fill('{"kind":"entries","items":[' + Array(200).fill('{"bullets":[]}').join(',') + ']}').join(',')}]}`,
  '{"schema":1,"meta":{"margin":"1e400","spacing":-1e400,"fontSize":"11px","accent":"#zzzzzz","design":"../../x"},"basics":{}}',
  '{"schema":1,"basics":{"links":[{"url":{"toString":"x"}},null,7,"x"]},"sections":"nope"}',
  'null',
  '[]',
  '"text"',
  '{"schema":"1"}',
  'not json',
];
for (const [i, file] of hostileFiles.entries()) {
  let threw = false;
  let resume: Resume | null = null;
  const t0 = performance.now();
  try {
    resume = parseResume(file);
  } catch {
    threw = true;
  }
  const ms = performance.now() - t0;
  record(`hostile file ${i}: no exception`, !threw);
  record(`hostile file ${i}: prototypes clean`, !('polluted' in Object.prototype) && !('polluted' in Array.prototype));
  record(`hostile file ${i}: read in under 2 s`, ms < 2000, `${Math.round(ms)} ms`);
  if (resume) {
    record(`hostile file ${i}: within limits`, resume.sections.length <= 40 && resume.sections.every(s => s.kind !== 'entries' || s.items.length <= 100) && resume.basics.name.length <= 5000);
    record(`hostile file ${i}: known design`, DESIGNS.some(d => d.id === resume.meta.design) && resume.meta.margin >= 0.35 && resume.meta.margin <= 1);
    record(`hostile file ${i}: renders`, (() => { try { return renderResume(resume).tex.length > 0; } catch { return false; } })());
  }
}

// 4. Worst-case text for the formatting rules ([text](link), **bold**, *italic*): every field
//    at the 5000-character limit must still render quickly in every design.
const nasty = [
  '['.repeat(5000),
  '[a]('.repeat(1250),
  '*a*'.repeat(1666),
  '**'.repeat(2500),
  '[*a*](b) '.repeat(555),
  ('*'.repeat(50) + '['.repeat(50)).repeat(50),
];
for (const design of DESIGNS) {
  for (const text of nasty) {
    const r = repairResume(JSON.parse(JSON.stringify(fillAll({ ...cloneResume(PRESETS[0].resume), meta: { ...PRESETS[0].resume.meta, design: design.id } }, text))))!.resume;
    const t0 = performance.now();
    let ok = true;
    try {
      renderResume(r);
    } catch {
      ok = false;
    }
    const ms = performance.now() - t0;
    record(`${design.id}: worst-case text ${JSON.stringify(text.slice(0, 12))} renders in under 1.5 s`, ok && ms < 1500, `${Math.round(ms)} ms`);
  }
}

console.log(`\n${passed} of ${passed + failed} checks passed.`);
if (failed) process.exit(1);
