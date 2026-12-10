// SPDX-License-Identifier: AGPL-3.0-only
// Checks that loaded resume data is checked and repaired before the editor sees it
// (src/model/validate.ts and parseResume in src/model/store.ts). Run with: npm run qa:model
//
// No TeX needed: repaired resumes are only rendered to .tex text here.
//
// Plain ASCII file: special characters are written as code points through u().

import { BLANK, PRESETS, cloneResume, getPreset } from '../src/model/presets.ts';
import { TEMPLATES, getTemplate } from '../src/model/templates.ts';
import { DESIGNS, renderResume } from '../src/latex/render.ts';
import { repairResume } from '../src/model/validate.ts';
import { DEFAULT_PRESET, exampleResume, keepPrevious, loadDraft, loadOrigin, loadPrevious, parseResume, rawDraftText, saveDraft, saveOrigin, startingResume } from '../src/model/store.ts';
import type { Resume } from '../src/model/types.ts';
import { cleanParams, compileErrorLabel, errorName, track, trackError, trackOnce } from '../src/analytics.ts';

const u = (...codes: number[]) => String.fromCodePoint(...codes);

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

/** Same data, key order ignored. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => k in b && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const base = (): Resume => cloneResume(PRESETS[0].resume);
/** A preset as loose data, so a test can put any value anywhere. */
const loose = (): any => json(base());

/** Every repaired resume collected here is rendered in every design at the end. */
const repairedResults: { name: string; resume: Resume }[] = [];

/** Repairs a value that must be accepted, records the outcome and returns the resume. */
function repairOk(name: string, input: unknown, expectRepaired: boolean): Resume | null {
  const out = repairResume(input);
  if (!out) {
    record(name, false, 'returned null');
    return null;
  }
  record(name, out.repaired === expectRepaired && out.resume !== input, `repaired=${out.repaired}, expected ${expectRepaired}`);
  repairedResults.push({ name, resume: out.resume });
  return out.resume;
}

/** Every text field is a string, every list an array, every visible a boolean. */
function wellFormed(r: Resume): string | null {
  const isStr = (v: unknown) => typeof v === 'string';
  const b = r.basics;
  if (![b.name, b.headline, b.email, b.phone, b.location].every(isStr)) return 'basics text';
  if (!Array.isArray(b.links) || !b.links.every(l => isStr(l.id) && l.id && isStr(l.label) && isStr(l.url))) return 'links';
  if (!Array.isArray(r.sections)) return 'sections';
  for (const s of r.sections) {
    if (!isStr(s.id) || !s.id || !isStr(s.title) || typeof s.visible !== 'boolean') return `section ${s.id}`;
    if (s.kind === 'summary' && !isStr(s.text)) return 'summary text';
    if (s.kind === 'list' && !(Array.isArray(s.items) && s.items.every(isStr))) return 'list items';
    if (s.kind === 'skills' && !(Array.isArray(s.groups) && s.groups.every(g => isStr(g.id) && g.id && isStr(g.label) && isStr(g.items)))) return 'skill groups';
    if (s.kind === 'entries') {
      if (!Array.isArray(s.items)) return 'entries';
      for (const e of s.items) {
        if (![e.id, e.title, e.subtitle, e.location, e.date].every(isStr) || !e.id) return 'entry text';
        if (!Array.isArray(e.bullets) || !e.bullets.every(isStr)) return 'bullets';
      }
    }
  }
  return null;
}

/** Every id list holds unique, non-empty ids. */
function uniqueIds(r: Resume): boolean {
  const unique = (ids: string[]) => ids.every(id => id !== '') && new Set(ids).size === ids.length;
  if (!unique(r.basics.links.map(l => l.id)) || !unique(r.sections.map(s => s.id))) return false;
  return r.sections.every(s => {
    if (s.kind === 'entries') return unique(s.items.map(e => e.id));
    if (s.kind === 'skills') return unique(s.groups.map(g => g.id));
    return true;
  });
}

// ---- Not resumes --------------------------------------------------------------------

const notResumes: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['a number', 42],
  ['a string', 'resume'],
  ['an array', [base()]],
  ['an empty object', {}],
  ['schema 2', { ...base(), schema: 2 }],
  ['schema "1" as text', { ...base(), schema: '1' }],
  ['no schema', { basics: base().basics, sections: base().sections }],
  ['schema 1 with neither basics nor sections', { schema: 1, meta: base().meta }],
  ['schema 1 with basics as an array and no sections', { schema: 1, basics: [] }],
];
for (const [name, value] of notResumes) record(`not a resume: ${name}`, repairResume(value) === null);

// ---- Presets come back untouched ----------------------------------------------------

for (const preset of PRESETS) {
  const out = repairResume(preset.resume);
  record(`preset ${preset.id}: accepted unchanged`, !!out && !out.repaired && same(out.resume, preset.resume), out ? `repaired=${out.repaired}` : 'null');
  record(`preset ${preset.id}: a new object`, !!out && out.resume !== preset.resume && out.resume.basics !== preset.resume.basics);
  const viaJson = repairResume(json(preset.resume));
  record(`preset ${preset.id}: via JSON accepted unchanged`, !!viaJson && !viaJson.repaired && same(viaJson.resume, preset.resume));
  record(`preset ${preset.id}: unique ids`, !!out && uniqueIds(out.resume));
  if (out) repairedResults.push({ name: `preset ${preset.id}`, resume: out.resume });
}

// ---- Wrong types --------------------------------------------------------------------

{
  const r = loose();
  r.basics.name = 12345;
  r.basics.phone = 5550104821;
  r.basics.email = null;
  r.basics.headline = { text: 'x' };
  const out = repairOk('wrong types in basics: repaired', r, true);
  record('wrong types in basics: a number becomes its text, the rest empty text', !!out && out.basics.name === '12345' && out.basics.phone === '5550104821' && out.basics.email === '' && out.basics.headline === '');
  record('wrong types in basics: other fields kept', !!out && out.basics.location === base().basics.location);
}
{
  const r = loose();
  r.basics.links = 'https://example.com';
  const out = repairOk('links as a string: repaired', r, true);
  record('links as a string: becomes an empty list', !!out && Array.isArray(out.basics.links) && out.basics.links.length === 0);
}
{
  const r = loose();
  r.basics.links = [null, 7, { label: 3, url: ['x'] }, { id: 'ok', label: 'a', url: 'b' }];
  const out = repairOk('bad link items: repaired', r, true);
  const links = out?.basics.links ?? [];
  record('bad link items: items that are not objects are left out, the rest are well formed', links.length === 2 && links[0].label === '3' && links[0].url === '' && links[1].id === 'ok' && links[1].label === 'a');
}
{
  const r = loose();
  const entries = r.sections.find((s: any) => s.kind === 'entries');
  entries.items[0].bullets = [{ text: 'an object' }, 'kept', 99, null];
  entries.items[0].title = 3;
  const out = repairOk('object as a bullet: repaired', r, true);
  const e = out?.sections.find(s => s.kind === 'entries');
  const bullets = e && e.kind === 'entries' ? e.items[0].bullets : [];
  record('object as a bullet: left out, text and numbers kept', same(bullets, ['kept', '99']));
  record('number as an entry title: becomes its text', !!e && e.kind === 'entries' && e.items[0].title === '3');
}
{
  const r = loose();
  for (const s of r.sections) {
    if (s.kind === 'entries') s.items = 'not a list';
    if (s.kind === 'skills') s.groups = { a: 1 };
    if (s.kind === 'list') s.items = 5;
  }
  const out = repairOk('strings and objects where lists should be: repaired', r, true);
  record('strings and objects where lists should be: become empty lists', !!out && out.sections.every(s =>
    s.kind === 'entries' ? s.items.length === 0 : s.kind === 'skills' ? s.groups.length === 0 : s.kind === 'list' ? s.items.length === 0 : true));
}
{
  const r = loose();
  for (const s of r.sections) {
    if (s.kind === 'entries') for (const e of s.items) delete e.bullets;
    if (s.kind === 'entries') s.items.push({ id: 'bare' });
    if (s.kind === 'skills') s.groups.push({});
    if (s.kind === 'list') delete s.items;
    delete s.title;
  }
  delete r.basics.links;
  const out = repairOk('missing lists and fields: repaired', r, true);
  record('missing lists and fields: filled in', !!out && wellFormed(out) === null, out ? wellFormed(out) ?? '' : 'null');
}
{
  const r = loose();
  r.sections[0].visible = 'yes';
  r.sections[1].visible = 0;
  r.sections[2].visible = false;
  delete r.sections[3]?.visible;
  const out = repairOk('visible not a boolean: repaired', r, true);
  record('visible not a boolean: becomes true, false kept', !!out && out.sections[0].visible === true && out.sections[1].visible === true && out.sections[2].visible === false);
  record('missing visible: becomes true', !!out && (out.sections.length < 4 || out.sections[3].visible === true));
}
{
  const r = loose();
  r.sections.find((s: any) => s.kind === 'skills').groups[0].items = ['Python', 'Go'];
  const out = repairOk('skill items as a list: repaired', r, true);
  const s = out?.sections.find(x => x.kind === 'skills');
  record('skill items as a list: becomes empty text', !!s && s.kind === 'skills' && s.groups[0].items === '');
}
{
  const r = loose();
  r.sections.push({ id: 'sum', kind: 'summary', title: 'Summary', visible: true, text: ['a'] });
  const out = repairOk('summary text as a list: repaired', r, true);
  const s = out?.sections.find(x => x.id === 'sum');
  record('summary text as a list: becomes empty text', !!s && s.kind === 'summary' && s.text === '');
}
{
  const r = loose();
  r.sections[0] = 'a section as text';
  r.sections[1] = null;
  const out = repairOk('sections that are not objects: repaired', r, true);
  record('sections that are not objects: left out', !!out && out.sections.length === base().sections.length - 2);
}
{
  const r = loose();
  delete r.basics;
  const out = repairOk('missing basics: repaired', r, true);
  record('missing basics: empty basics', !!out && out.basics.name === '' && out.basics.links.length === 0 && out.sections.length === base().sections.length);
}
{
  const r = loose();
  r.basics = 'Maya';
  const out = repairOk('basics as text with sections: repaired', r, true);
  record('basics as text with sections: empty basics', !!out && out.basics.name === '');
}
{
  const r = loose();
  delete r.sections;
  const out = repairOk('missing sections: repaired', r, true);
  record('missing sections: empty list, basics kept', !!out && out.sections.length === 0 && out.basics.name === base().basics.name);
}
{
  const r = loose();
  delete r.meta;
  const out = repairOk('missing meta: repaired', r, true);
  record('missing meta: default meta', !!out && same(out.meta, (repairResume({ schema: 1, basics: {} }) as { resume: Resume }).resume.meta));
}
{
  const r = loose();
  r.extra = 'unknown field';
  r.basics.twitter = '@x';
  const out = repairOk('unknown extra fields: repaired', r, true);
  record('unknown extra fields: dropped', !!out && !('extra' in out) && !('twitter' in out.basics));
}

// ---- Ids ----------------------------------------------------------------------------

{
  const r = loose();
  r.basics.links = [{ id: 'same', label: 'a', url: 'a' }, { id: 'same', label: 'b', url: 'b' }, { label: 'c', url: 'c' }, { id: '', label: 'd', url: 'd' }, { id: 4, label: 'e', url: 'e' }];
  for (const s of r.sections) s.id = 'dup';
  delete r.sections[0].id;
  const entries = r.sections.find((s: any) => s.kind === 'entries');
  entries.items = [{ ...entries.items[0], id: 'x' }, { ...entries.items[0], id: 'x' }, { ...entries.items[0], id: undefined }];
  const skills = r.sections.find((s: any) => s.kind === 'skills');
  skills.groups = [{ id: 'g', label: '', items: '' }, { id: 'g', label: '', items: '' }, { label: '', items: '' }];
  const out = repairOk('missing and repeated ids: repaired', r, true);
  record('missing and repeated ids: every list has unique ids', !!out && uniqueIds(out));
  record('missing and repeated ids: first good id kept', !!out && out.basics.links[0].id === 'same' && out.basics.links[1].id !== 'same');
  record('missing and repeated ids: lists keep their length', !!out && out.basics.links.length === 5 && out.sections.length === base().sections.length);
}
{
  // A made id must never equal a good id that comes later in the same list.
  const r = loose();
  r.basics.links = [{ label: 'a', url: 'a' }, { id: 'l1', label: 'b', url: 'b' }];
  const out = repairOk('missing id before a good one: repaired', r, true);
  record('missing id before a good one: unique', !!out && uniqueIds(out) && out.basics.links[1].id === 'l1');
}

// ---- Kinds and variants -------------------------------------------------------------

{
  const r = loose();
  r.sections.push({ id: 'weird', kind: 'timeline', title: 'T', visible: true, items: [] });
  r.sections.push({ id: 'nokind', title: 'T', visible: true, items: [] });
  const out = repairOk('unknown section kind: repaired', r, true);
  record('unknown section kind: left out', !!out && out.sections.length === base().sections.length && !out.sections.some(s => s.id === 'weird' || s.id === 'nokind'));
}
{
  const r = loose();
  r.sections.find((s: any) => s.kind === 'entries').variant = 'hobbies';
  const out = repairOk('unknown variant: repaired', r, true);
  const s = out?.sections.find(x => x.kind === 'entries');
  record('unknown variant: becomes generic', !!s && s.kind === 'entries' && s.variant === 'generic');
}

// ---- Meta ---------------------------------------------------------------------------

const defaults = (repairResume({ schema: 1, basics: {} }) as { resume: Resume }).resume.meta;
record('defaults: as in presets.ts', defaults.design === 'classic' && defaults.paper === 'letter' && defaults.fontSize === 11 && defaults.margin === 0.5 && defaults.spacing === 1 && defaults.accent === '2354FF');

function metaCase(name: string, field: string, value: unknown, expected: unknown) {
  const r = loose();
  r.meta[field] = value;
  const changed = !same(value, expected);
  const out = repairOk(`meta ${field} ${name}: repaired=${changed}`, r, changed);
  record(`meta ${field} ${name}: becomes ${String(expected)}`, !!out && (out.meta as any)[field] === expected, out ? String((out.meta as any)[field]) : 'null');
}

metaCase('unknown', 'design', 'fancy', defaults.design);
metaCase('kept', 'design', 'modern', 'modern');
metaCase('unknown', 'paper', 'legal', defaults.paper);
metaCase('kept', 'paper', 'a4', 'a4');
metaCase('9', 'fontSize', 9, defaults.fontSize);
metaCase('"11" as text', 'fontSize', '11', 11);
metaCase('"big" as text', 'fontSize', 'big', defaults.fontSize);
metaCase('kept', 'fontSize', 12, 12);
metaCase('NaN', 'margin', NaN, defaults.margin);
metaCase('-1', 'margin', -1, 0.35);
metaCase('99', 'margin', 99, 1);
metaCase('Infinity', 'margin', Infinity, defaults.margin);
metaCase('as text', 'margin', '0.75', 0.75);
metaCase('as words', 'margin', 'wide', defaults.margin);
metaCase('empty text', 'margin', '', defaults.margin);
metaCase('kept', 'margin', 0.75, 0.75);
metaCase('NaN', 'spacing', NaN, defaults.spacing);
metaCase('-1', 'spacing', -1, 0.8);
metaCase('99', 'spacing', 99, 1.25);
metaCase('Infinity', 'spacing', Infinity, defaults.spacing);
metaCase('as text', 'spacing', '0.9', 0.9);
metaCase('kept', 'spacing', 0.9, 0.9);
metaCase('with #', 'accent', '#0F766E', '0F766E');
metaCase('too short', 'accent', 'FFF', defaults.accent);
metaCase('not hex', 'accent', 'GGGGGG', defaults.accent);
metaCase('a number', 'accent', 123456, defaults.accent);
metaCase('lower case kept', 'accent', 'ab12ef', 'ab12ef');

// ---- Size limits --------------------------------------------------------------------

{
  const r = loose();
  r.basics.name = 'a'.repeat(6000);
  const entries = r.sections.find((s: any) => s.kind === 'entries');
  entries.items[0].bullets = Array.from({ length: 200 }, (_, i) => `b${i}`);
  entries.items = entries.items.concat(Array.from({ length: 300 }, (_, i) => ({ ...entries.items[0], id: `big${i}` })));
  r.basics.links = Array.from({ length: 50 }, (_, i) => ({ id: `k${i}`, label: 'x', url: 'y' }));
  r.sections.push({ id: 'skills-big', kind: 'skills', title: 'S', visible: true, groups: Array.from({ length: 90 }, (_, i) => ({ id: `g${i}`, label: '', items: '' })) });
  r.sections.push({ id: 'list-big', kind: 'list', title: 'L', visible: true, items: Array.from({ length: 500 }, () => 'item') });
  const out = repairOk('over-long text and lists: repaired', r, true);
  const e = out?.sections.find(s => s.kind === 'entries');
  const sk = out?.sections.find(s => s.id === 'skills-big');
  const li = out?.sections.find(s => s.id === 'list-big');
  record('long text: cut to 5000 characters', out?.basics.name.length === 5000);
  record('entries: cut to 100', !!e && e.kind === 'entries' && e.items.length === 100);
  record('bullets: cut to 60, first ones kept', !!e && e.kind === 'entries' && e.items[0].bullets.length === 60 && e.items[0].bullets[0] === 'b0');
  record('links: cut to 20', out?.basics.links.length === 20);
  record('skill groups: cut to 40', !!sk && sk.kind === 'skills' && sk.groups.length === 40);
  record('list items: cut to 100', !!li && li.kind === 'list' && li.items.length === 100);
}
{
  const r = loose();
  r.sections = Array.from({ length: 70 }, (_, i) => ({ id: `s${i}`, kind: 'summary', title: `S${i}`, visible: true, text: '' }));
  const out = repairOk('70 sections: repaired', r, true);
  record('sections: cut to 40, first ones kept', out?.sections.length === 40 && out.sections[0].id === 's0');
}
{
  // Exactly at the limit is not a repair.
  const r = loose();
  r.basics.name = 'a'.repeat(5000);
  repairOk('text of exactly 5000 characters: not repaired', r, false);
}
{
  // Cutting must not leave half of a two-unit character behind.
  const r = loose();
  r.basics.name = 'a'.repeat(4999) + u(0x1f600).repeat(3);
  const out = repairOk('long text ending in emoji: repaired', r, true);
  const name = out?.basics.name ?? '';
  const last = name.charCodeAt(name.length - 1);
  record('long text ending in emoji: no half character', name.length === 4999 && !(last >= 0xd800 && last <= 0xdbff));
}

// ---- Every repaired result is well formed and renders -------------------------------

for (const { name, resume } of repairedResults) {
  const problem = wellFormed(resume);
  record(`${name}: well formed`, problem === null, problem ?? '');
  record(`${name}: unique ids`, uniqueIds(resume));
  for (const design of DESIGNS) {
    const copy = cloneResume(resume);
    copy.meta.design = design.id;
    let ok = false;
    let detail = '';
    try {
      ok = renderResume(copy).tex.includes('\\begin{document}');
      if (!ok) detail = 'no \\begin{document}';
    } catch (err) {
      detail = String(err);
    }
    record(`${name}: renders in ${design.id}`, ok, detail);
  }
}

// ---- parseResume --------------------------------------------------------------------

for (const preset of PRESETS) {
  const parsed = parseResume(JSON.stringify(preset.resume));
  record(`parseResume: preset ${preset.id}`, !!parsed && same(parsed, preset.resume));
}
record('parseResume: not JSON', parseResume('{not json') === null);
record('parseResume: empty text', parseResume('') === null);
record('parseResume: JSON null', parseResume('null') === null);
record('parseResume: JSON of a non-resume', parseResume(JSON.stringify({ hello: 'world' })) === null);
record('parseResume: JSON of schema 2', parseResume(JSON.stringify({ ...base(), schema: 2 })) === null);
{
  const r = loose();
  r.basics.name = 7;
  r.basics.links = 'none';
  const parsed = parseResume(JSON.stringify(r));
  record('parseResume: damaged resume is repaired', !!parsed && parsed.basics.name === '7' && parsed.basics.links.length === 0 && wellFormed(parsed) === null);
}

// ---- Start-up: which resume opens, and what is kept (store.ts) ----------------------
// The rule being checked: nothing a visitor saved is ever replaced without asking, and
// nothing they saved is ever thrown away, readable or not.

// A small stand-in for the browser's storage.
const memory = new Map<string, string>();
let storageFull = false;
(globalThis as any).localStorage = {
  getItem: (key: string) => (memory.has(key) ? (memory.get(key) as string) : null),
  setItem: (key: string, value: string) => {
    if (storageFull) throw new Error('storage is full');
    memory.set(key, String(value));
  },
  removeItem: (key: string) => {
    memory.delete(key);
  },
};
const DRAFT = 'tll-resume-draft-v1';
const ORIGIN = 'tll-resume-origin-v1';
const UNREADABLE = 'tll-resume-unreadable-v1';
const BEFORE_REPAIR = 'tll-resume-before-repair-v1';
const mine = (): Resume => {
  const r = cloneResume(PRESETS[1].resume);
  r.basics.name = 'Priya N. Raman';
  return r;
};

{
  memory.clear();
  const start = startingResume({});
  record('start: nothing saved, nothing picked: the first example', !start.fromDraft && start.presetId === DEFAULT_PRESET && start.offer === null && !start.unreadable && !start.pristine && start.resume.basics.name === PRESETS[0].resume.basics.name);
  record('start: nothing saved, nothing picked: nothing is written', memory.size === 0);
}
{
  memory.clear();
  saveDraft(mine());
  saveOrigin({ preset: 'swe-2-5', edited: true });
  const start = startingResume({});
  record('start: a saved resume and nothing picked: it opens', start.fromDraft && start.resume.basics.name === 'Priya N. Raman' && start.presetId === 'swe-2-5' && start.offer === null);
}
{
  memory.clear();
  const start = startingResume({ preset: 'data-0-2', design: 'modern' });
  record('start: a template picked, nothing saved: that example in that look', !start.fromDraft && start.resume.basics.name === 'Sofia Alvarez' && start.resume.meta.design === 'modern' && start.presetId === 'data-0-2' && start.offer === null);
  record('start: ...and it is saved at once, marked as not changed yet', start.pristine && loadDraft()?.basics.name === 'Sofia Alvarez' && same(loadOrigin(), { preset: 'data-0-2', edited: false }));
  // Picking another template over an example nobody changed replaces it without a question.
  const next = startingResume({ preset: 'swe-2-5', design: 'compact' });
  record('start: another template over an untouched example: replaced, no question', !next.fromDraft && next.offer === null && next.resume.basics.name === 'Arjun Mehta' && next.resume.meta.design === 'compact' && loadDraft()?.basics.name === 'Arjun Mehta');
  // A reload (nothing picked any more) of that example: the editor may show its picture.
  const reload = startingResume({});
  saveOrigin({ preset: 'swe-2-5', edited: true });
  const changed = startingResume({});
  record('start: a reload says whether the saved resume is still the untouched example', reload.fromDraft && reload.untouched && reload.presetId === 'swe-2-5' && reload.resume.basics.name === 'Arjun Mehta' && reload.resume.meta.design === 'compact' && changed.fromDraft && !changed.untouched);
}
{
  memory.clear();
  saveDraft(mine());
  saveOrigin({ preset: 'swe-2-5', edited: true });
  const before = memory.get(DRAFT);
  const start = startingResume({ preset: 'data-0-2', design: 'classic' });
  record('start: a template picked over a resume the person changed: their resume stays open', start.fromDraft && start.resume.basics.name === 'Priya N. Raman');
  record('start: ...and the choice is offered, not taken', same(start.offer, { presetId: 'data-0-2', design: 'classic' }) && memory.get(DRAFT) === before);
}
{
  memory.clear();
  saveDraft(mine()); // no note of where it came from
  const start = startingResume({ preset: 'data-0-2', design: 'modern' });
  record('start: a saved resume with no origin note counts as the person\'s own work', start.fromDraft && start.offer !== null && start.resume.basics.name === 'Priya N. Raman');
}
{
  memory.clear();
  const start = startingResume({ preset: 'no-such-example', design: 'no-such-look' });
  record('start: unknown names in the address fall back to the first example', start.presetId === DEFAULT_PRESET && start.resume.meta.design === PRESETS[0].resume.meta.design && start.resume.basics.name === PRESETS[0].resume.basics.name);
}
for (const [name, raw] of [['text that is not JSON', '{oops'], ['JSON that is not a resume', '{"hello":"world"}'], ['a resume from a later version', JSON.stringify({ ...base(), schema: 2 })]] as const) {
  memory.clear();
  memory.set(DRAFT, raw);
  memory.set(ORIGIN, JSON.stringify({ preset: 'swe-2-5', edited: true }));
  const start = startingResume({});
  record(`start: unreadable (${name}): the editor opens the example and says so`, !start.fromDraft && start.unreadable && start.resume.basics.name === PRESETS[0].resume.basics.name);
  record(`start: unreadable (${name}): the saved text is set aside exactly as it was, not deleted`, memory.get(UNREADABLE) === raw && !memory.has(DRAFT) && !memory.has(ORIGIN));
}
{
  memory.clear();
  memory.set(DRAFT, '{oops');
  const start = startingResume({ preset: 'data-0-2', design: 'modern' });
  record('start: unreadable, with a template picked: the picked example opens, the old text is kept', start.unreadable && start.resume.basics.name === 'Sofia Alvarez' && memory.get(UNREADABLE) === '{oops' && loadDraft()?.basics.name === 'Sofia Alvarez');
}
{
  // No room to write the copy: the original must stay where it is.
  memory.clear();
  memory.set(DRAFT, '{oops');
  storageFull = true;
  let threw = false;
  let start;
  try {
    start = startingResume({});
  } catch {
    threw = true;
  }
  storageFull = false;
  record('start: unreadable and storage full: nothing is lost and nothing throws', !threw && !!start && memory.get(DRAFT) === '{oops');
}
{
  memory.clear();
  const damaged = loose();
  damaged.basics.name = 'Priya N. Raman';
  damaged.basics.links = 'none';
  const raw = JSON.stringify(damaged);
  memory.set(DRAFT, raw);
  const start = startingResume({});
  record('start: a damaged resume opens repaired', start.fromDraft && !start.unreadable && start.resume.basics.name === 'Priya N. Raman' && start.resume.basics.links.length === 0);
  record('start: ...and the text as it was is kept beside it', memory.get(BEFORE_REPAIR) === raw);
}
{
  memory.clear();
  saveDraft(mine());
  startingResume({});
  record('start: a healthy resume leaves no repair copy behind', !memory.has(BEFORE_REPAIR) && !memory.has(UNREADABLE));
}
{
  memory.clear();
  const r = mine();
  record('previous: kept and read back', keepPrevious(r) && same(loadPrevious(), r));
  saveDraft(r);
  record('raw draft text: exactly what is stored', rawDraftText() === memory.get(DRAFT) && rawDraftText() === JSON.stringify(r));
  memory.clear();
  record('raw draft text: null when nothing is saved', rawDraftText() === null && loadPrevious() === null);
}

// ---- Examples, the blank start and the named templates -------------------------------

const designIds = DESIGNS.map(d => d.id as string);
for (const preset of [...PRESETS, BLANK]) {
  record(`look: example ${preset.id} opens in a real style`, designIds.includes(preset.look), String(preset.look));
}
record('blank: kept out of the list of real examples', !PRESETS.some(p => p.id === BLANK.id));
record('blank: getPreset("blank") returns the blank start', getPreset('blank') === BLANK);
{
  const out = repairResume(json(BLANK.resume));
  record('blank: passes repairResume unchanged', !!out && out.repaired === false && same(out.resume, BLANK.resume), out ? `repaired=${out.repaired}` : 'returned null');
}
{
  const kinds = BLANK.resume.sections.map(s => (s.kind === 'entries' ? `${s.kind}/${s.variant}/${s.items.length}` : s.kind === 'skills' ? `${s.kind}/${s.groups.length}` : s.kind));
  record('blank: Experience, Education, Skills, each visible with one empty item', same(kinds, ['entries/experience/1', 'entries/education/1', 'skills/1']) && BLANK.resume.sections.every(s => s.visible), kinds.join(', '));
}
{
  const ids = TEMPLATES.map(t => t.id);
  record('templates: ids are unique', new Set(ids).size === ids.length, ids.join(', '));
  record('templates: no template is called "editor" (that address is the editor page)', !ids.includes('editor'));
  for (const t of TEMPLATES) {
    record(`template ${t.id}: id is lower-case letters, digits and hyphens`, /^[a-z0-9-]+$/.test(t.id));
    // The id is the page address, and the owner wants the word "template" in every one.
    record(`template ${t.id}: id ends in -template`, t.id.endsWith('-template'));
    record(`template ${t.id}: its style exists`, designIds.includes(t.design), t.design);
    record(`template ${t.id}: has at least one example, all real`, t.presets.length > 0 && t.presets.every(p => PRESETS.some(x => x.id === p)), t.presets.join(', '));
    record(`template ${t.id}: getTemplate finds it`, getTemplate(t.id) === t);
  }
  record('templates: getTemplate of an unknown id is undefined', getTemplate('no-such-template') === undefined);
  record('templates: the Jake\'s credit is the classic style\'s own credit', getTemplate('jakes-latex-resume-template')?.credit === DESIGNS.find(d => d.id === 'classic')?.credit && !!getTemplate('jakes-latex-resume-template')?.credit);
}
for (const preset of [...PRESETS, BLANK]) {
  record(`exampleResume: ${preset.id} with no style named opens in its look`, exampleResume(preset.id, null).meta.design === preset.look);
}
{
  memory.clear();
  const start = startingResume({ preset: 'swe-2-5' });
  record('start: only an example named: it opens in its own look', !start.fromDraft && start.presetId === 'swe-2-5' && start.resume.meta.design === 'compact' && start.resume.basics.name === 'Arjun Mehta');
  memory.clear();
  const named = startingResume({ preset: 'swe-2-5', design: 'modern' });
  record('start: an example and a style named: the named style wins', named.resume.meta.design === 'modern');
}
{
  memory.clear();
  const start = startingResume({ preset: 'blank' });
  record('start: "blank" is accepted as an example', !start.fromDraft && start.presetId === 'blank' && start.resume.basics.name === '' && start.resume.meta.design === BLANK.look && same(loadOrigin(), { preset: 'blank', edited: false }));
  memory.clear();
  saveDraft(mine());
  saveOrigin({ preset: 'blank', edited: true });
  const back = startingResume({});
  record('start: a resume begun from the blank start keeps "blank" as its origin', back.fromDraft && back.presetId === 'blank');
  memory.clear();
  saveDraft(mine());
  saveOrigin({ preset: 'swe-2-5', edited: true });
  const offered = startingResume({ preset: 'blank' });
  record('start: the blank start picked over changed work is offered, not taken', offered.fromDraft && same(offered.offer, { presetId: 'blank', design: null }));
  memory.clear();
}

// ---------------------------------------------------------------- usage events (src/analytics.ts)
{
  // The engine's error text as it arrives, and the label that may be sent instead.
  const labels: Array<[string | undefined, string]> = [
    ['/work/resume.tex:59: Undefined control sequence.\nl.59 \\undefinedcommand', 'undefined_control_sequence'],
    ['resume.tex:12: LaTeX Error: Environment itemz undefined.', 'undefined_environment'],
    ['resume.tex:30: Missing $ inserted.', 'missing_dollar'],
    ['resume.tex:30: Missing } inserted.', 'missing_brace'],
    ['resume.tex:30: File ended while scanning use of \\textbf.', 'missing_brace'],
    ['resume.tex:30: Paragraph ended before \\textbf was complete.', 'missing_brace'],
    ['resume.tex:30: Too many }\'s.', 'extra_brace'],
    ['resume.tex:30: LaTeX Error: Something\'s wrong--perhaps a missing \\item.', 'missing_item'],
    ["resume.tex:3: LaTeX Error: File `fontawesome5.sty' not found.", 'file_not_found'],
    ['resume.tex:80: LaTeX Error: \\begin{itemize} on input line 70 ended by \\end{document}.', 'mismatched_environment'],
    // T6 (30 Nov 2026): the kinds that used to come out "other".
    ['./resume.tex:14: LaTeX Error: Unicode character 😀 (U+1F600) not set up for use with LaTeX.', 'unicode_character'],
    ['./resume.tex:14: Package inputenc Error: Unicode character ✓ (U+2713)', 'unicode_character'],
    ['./resume.tex:22: Misplaced alignment tab character &.', 'alignment_tab'],
    ['./resume.tex:22: Extra alignment tab has been changed to \\cr.', 'alignment_tab'],
    ["./resume.tex:31: You can't use `macro parameter character #' in horizontal mode.", 'hash_character'],
    ['./resume.tex:31: Illegal parameter number in definition of \\x.', 'hash_character'],
    ["./resume.tex:9: You can't use `\\spacefactor' in vertical mode.", 'cant_use_here'],
    ['./resume.tex:40: Double superscript.', 'double_script'],
    ['./resume.tex:12: Missing number, treated as zero.', 'missing_number'],
    ['./resume.tex:12: Illegal unit of measure (pt inserted).', 'illegal_unit'],
    ['./resume.tex:50: LaTeX Error: Lonely \\item--perhaps a missing list environment.', 'lonely_item'],
    ["./resume.tex:50: LaTeX Error: There's no line here to end.", 'no_line_to_end'],
    ['./resume.tex:5: LaTeX Error: Missing \\begin{document}.', 'missing_begin_document'],
    ['resume.tex:90: Emergency stop.', 'emergency_stop'],
    ['./resume.tex:3: LaTeX Error: Can be used only in preamble.', 'preamble_only'],
    ['./resume.tex:3: LaTeX Error: Option clash for package xcolor.', 'option_clash'],
    ["./resume.tex:3: LaTeX Error: Unknown option `bold' for package `lmodern'.", 'unknown_option'],
    ['./resume.tex:7: LaTeX Error: Command \\name already defined.', 'already_defined'],
    ["./resume.tex:20: Package xcolor Error: Undefined color `brandblue'.", 'undefined_color'],
    ['./resume.tex:20: Dimension too large.', 'dimension_too_large'],
    ['./resume.tex:20: TeX capacity exceeded, sorry [input stack size=10000].', 'capacity_exceeded'],
    ['./resume.tex:20: Argument of \\textbf has an extra }.', 'extra_brace'],
    ['./resume.tex:20: Missing \\endcsname inserted.', 'missing_inserted'],
    ["./resume.tex:20: Package geometry Error: Over-specification in `h'-direction.", 'package_error_geometry'],
    ['./resume.tex:20: Package fontawesome5 Error: The requested icon was not found.', 'package_error_fontawesome'],
    ['./resume.tex:1: Font T1/cmr/m/n/10=ecrm1000 at 10.0pt not loadable: Metric (TFM) file not found.', 'file_not_found'],
    ['./resume.tex:20: Package somethingnew Error: Bad thing.', 'package_error'],
    ['./resume.tex:20: LaTeX Error: Bad math environment delimiter.', 'latex_error'],
    ['Compilation timeout', 'timeout'],
    ['TeX rerun 2 failed; check the full compiler log.', 'rerun_failed'],
    ['Worker error: memory access out of bounds', 'engine_crash'],
    ['No PDF produced for resume.tex', 'no_error_line'],
    ['TeX compilation failed for resume.tex (exit code 1)', 'no_error_line'],
    ['Priya N. Raman wrote something odd', 'other'],
    ['', 'other'],
    [undefined, 'other'],
  ];
  for (const [text, want] of labels) {
    const got = compileErrorLabel(text);
    record(`events: the LaTeX error "${(text ?? 'none').slice(0, 40)}" is labelled ${want}`, got === want, got);
  }
  const fixed = new Set(labels.map(([, want]) => want));
  record('events: every label is a short fixed word', [...fixed].every(l => /^[a-z_]{1,40}$/.test(l)));

  const kept = cleanParams({ design: 'classic', pages: 2, edited: true, long: 'x'.repeat(41), max: 'y'.repeat(40), nan: Number.NaN, inf: Infinity, obj: { a: 1 }, list: ['a'], none: null, nothing: undefined, 'Bad Key': 'a' });
  record('events: short strings, numbers and booleans are kept', kept.design === 'classic' && kept.pages === 2 && kept.edited === true && kept.max === 'y'.repeat(40));
  record('events: long strings and other values are dropped', same(Object.keys(kept).sort(), ['design', 'edited', 'max', 'pages']), Object.keys(kept).join(', '));
  record('events: no parameters is an empty set', same(cleanParams(undefined), {}));

  record('events: an error is reported by its type name only', errorName(new TypeError('Priya typed this')) === 'TypeError' && errorName(new RangeError('x')) === 'RangeError');
  record('events: a thrown value that is not an error is "other"', errorName('Priya') === 'other' && errorName(null) === 'other' && errorName({ name: 'Priya N. Raman' }) === 'other');
  const odd = new Error('x');
  odd.name = 'Priya N. Raman';
  record('events: an error with a made-up name is "other"', errorName(odd) === 'other');

  // Without gtag (and without the test list) nothing happens and nothing throws.
  let quiet = true;
  try {
    track('resume_editor_open', { design: 'classic' });
  } catch {
    quiet = false;
  }
  record('events: without a page or gtag, track does nothing and does not throw', quiet);

  // With a stand-in gtag and the test list, the way the browser test sets them up.
  const calls: unknown[][] = [];
  const events: Array<{ name: string; params: Record<string, unknown> }> = [];
  (globalThis as any).window = { gtag: (...args: unknown[]) => calls.push(args), __tllEvents: events };
  try {
    track('resume_download_pdf', { design: 'classic', pages: 1, edited: true, code_mode: false, name: 'Priya N. Raman, Software Engineer at Northwind' });
    record('events: gtag gets the event with the cleaned parameters', calls.length === 1 && calls[0][0] === 'event' && calls[0][1] === 'resume_download_pdf' && same(calls[0][2], { design: 'classic', pages: 1, edited: true, code_mode: false }), JSON.stringify(calls[0]));
    record('events: the test list gets the same event', events.length === 1 && events[0].name === 'resume_download_pdf' && same(events[0].params, calls[0][2]));
    track('Not An Event Name');
    record('events: a name that is not ours is not sent', calls.length === 1);
    trackOnce('resume_code_view');
    trackOnce('resume_code_view');
    trackOnce('resume_setting_change', { setting: 'paper' }, 'setting:paper');
    trackOnce('resume_setting_change', { setting: 'margin' }, 'setting:margin');
    trackOnce('resume_setting_change', { setting: 'paper' }, 'setting:paper');
    record('events: trackOnce sends once per key', events.filter(e => e.name === 'resume_code_view').length === 1 && events.filter(e => e.name === 'resume_setting_change').length === 2);
    trackError('compile', 'missing_brace');
    trackError('compile', 'missing_brace');
    trackError('engine_start', 'offline');
    trackError('crash', 'TypeError');
    trackError('script', 'RangeError');
    const errors = events.filter(e => e.name === 'resume_error');
    record('events: the same failure is reported once, and at most three per page', errors.length === 3 && same(errors.map(e => e.params.kind), ['compile', 'engine_start', 'crash']), JSON.stringify(errors.map(e => e.params)));
    for (let i = 0; i < 100; i++) track('resume_code_copy');
    record('events: at most 60 events per page load', events.length === 60 && calls.length === 60, `${events.length} events`);
  } finally {
    delete (globalThis as any).window;
  }
}

const passed = results.filter(r => r.ok).length;
console.log(`${passed} of ${results.length} checks passed.`);
process.exit(passed === results.length ? 0 : 1);
