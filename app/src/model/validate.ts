// SPDX-License-Identifier: AGPL-3.0-only
// Checks and repairs a resume that was loaded from the browser or from a saved file.
//
// A copy that is slightly damaged or was edited by hand (a missing list, a number where
// text should be) must never reach the editor as it is: one wrong type can make a
// component throw and leave the visitor with a blank page. repairResume builds a new,
// well-formed resume field by field and says whether anything had to change.

import { DESIGN_IDS } from './types.ts';
import type {
  Basics,
  DesignId,
  EntriesSection,
  Entry,
  EntryVariant,
  FontSize,
  Link,
  ListSection,
  Paper,
  Resume,
  ResumeMeta,
  Section,
  SkillGroup,
  SkillsSection,
  SummarySection,
} from './types.ts';
import { DEFAULT_META } from './presets.ts';

// Size limits, so that an enormous file cannot freeze the page.
const MAX_SECTIONS = 40;
const MAX_ENTRIES = 100; //     per section
const MAX_BULLETS = 60; //      per entry
const MAX_SKILL_GROUPS = 40; // per section
const MAX_LIST_ITEMS = 100; //  per section
const MAX_LINKS = 20;
const MAX_TEXT = 5000; //       characters per text field

// The ranges of the Margins and Spacing sliders in the design panel.
const MARGIN_MIN = 0.35;
const MARGIN_MAX = 1;
const SPACING_MIN = 0.8;
const SPACING_MAX = 1.25;

const PAPERS: readonly Paper[] = ['letter', 'a4'];
const FONT_SIZES: readonly FontSize[] = [10, 11, 12];
const VARIANTS: readonly EntryVariant[] = ['experience', 'education', 'projects', 'generic'];
const KINDS: readonly Section['kind'][] = ['summary', 'entries', 'skills', 'list'];

let counter = 0;
/** A new id, unique on this page. Lives here (and is re-exported by store.ts) so that
 *  this file does not import store.ts, which imports this file. */
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Any object, or an empty one, so that reading a field from it never throws. */
function obj(value: unknown): Obj {
  return isObject(value) ? value : {};
}

/** Text as it is. A number becomes its digits: a phone or a year typed without quotes in
 *  a hand-edited file should not be lost. Anything else becomes empty text. */
function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  if (value.length <= MAX_TEXT) return value;
  let cut = value.slice(0, MAX_TEXT);
  // Do not leave half of a character that takes two code units (an emoji, for example).
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

/** The first `max` objects of a list. Items that are not objects (null, stray text) carry
 *  nothing an entry, a link or a skill group could keep, so they are left out rather than
 *  turned into empty rows. */
function objects(value: unknown, max: number): Obj[] {
  return Array.isArray(value) ? value.filter(isObject).slice(0, max) : [];
}

/** The first `max` lines of a list of text (bullets, list items). Text and numbers are
 *  kept, an empty line included; anything else is left out. */
function texts(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(item => typeof item === 'string' || (typeof item === 'number' && Number.isFinite(item)))
    .slice(0, max)
    .map(text);
}

/** A number, also when it was saved as text ("11"). NaN when it is neither. */
function numberFrom(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return NaN;
}

function visible(value: unknown): boolean {
  return typeof value === 'boolean' ? value : true;
}

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function clamped(value: unknown, min: number, max: number, fallback: number): number {
  const n = numberFrom(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Hands out ids for one list: keeps a good id the first time it is seen, and makes a
 *  new one when it is missing, empty or already used in the same list. */
function idMaker(prefix: string): (value: unknown) => string {
  const used = new Set<string>();
  return value => {
    let id = typeof value === 'string' && value !== '' && !used.has(value) ? value : newId(prefix);
    while (used.has(id)) id = newId(prefix);
    used.add(id);
    return id;
  };
}

function repairMeta(value: unknown): ResumeMeta {
  const m = obj(value);
  // Six hex digits; a leading "#" is a natural thing to type and is dropped.
  const hex = typeof m.accent === 'string' ? m.accent.replace(/^#/, '') : '';
  const accent = /^[0-9a-fA-F]{6}$/.test(hex) ? hex : DEFAULT_META.accent;
  return {
    design: oneOf<DesignId>(m.design, DESIGN_IDS, DEFAULT_META.design),
    paper: oneOf(m.paper, PAPERS, DEFAULT_META.paper),
    fontSize: oneOf(numberFrom(m.fontSize), FONT_SIZES, DEFAULT_META.fontSize),
    margin: clamped(m.margin, MARGIN_MIN, MARGIN_MAX, DEFAULT_META.margin),
    spacing: clamped(m.spacing, SPACING_MIN, SPACING_MAX, DEFAULT_META.spacing),
    accent,
  };
}

function repairBasics(value: unknown): Basics {
  const b = obj(value);
  const linkId = idMaker('l');
  const links: Link[] = objects(b.links, MAX_LINKS).map(l => ({ id: linkId(l.id), label: text(l.label), url: text(l.url) }));
  return {
    name: text(b.name),
    headline: text(b.headline),
    email: text(b.email),
    phone: text(b.phone),
    location: text(b.location),
    links,
  };
}

function repairEntry(value: unknown, id: string): Entry {
  const e = obj(value);
  return {
    id,
    title: text(e.title),
    subtitle: text(e.subtitle),
    location: text(e.location),
    date: text(e.date),
    bullets: texts(e.bullets, MAX_BULLETS),
  };
}

/** One section, or null when its kind is not one the editor knows. */
function repairSection(value: unknown, id: string): Section | null {
  const s = obj(value);
  const title = text(s.title);
  const shown = visible(s.visible);
  switch (s.kind) {
    case 'summary': {
      const section: SummarySection = { id, kind: 'summary', title, visible: shown, text: text(s.text) };
      return section;
    }
    case 'entries': {
      const entryId = idMaker('e');
      const section: EntriesSection = {
        id,
        kind: 'entries',
        variant: oneOf(s.variant, VARIANTS, 'generic'),
        title,
        visible: shown,
        items: objects(s.items, MAX_ENTRIES).map(item => repairEntry(item, entryId(item.id))),
      };
      return section;
    }
    case 'skills': {
      const groupId = idMaker('g');
      const section: SkillsSection = {
        id,
        kind: 'skills',
        title,
        visible: shown,
        groups: objects(s.groups, MAX_SKILL_GROUPS).map(g => {
          const group: SkillGroup = { id: groupId(g.id), label: text(g.label), items: text(g.items) };
          return group;
        }),
      };
      return section;
    }
    case 'list': {
      const section: ListSection = { id, kind: 'list', title, visible: shown, items: texts(s.items, MAX_LIST_ITEMS) };
      return section;
    }
    default:
      return null;
  }
}

function repairSections(value: unknown): Section[] {
  const sectionId = idMaker('s');
  const sections: Section[] = [];
  if (!Array.isArray(value)) return sections;
  for (const item of value) {
    if (sections.length >= MAX_SECTIONS) break;
    // Only sections that are kept take an id, so a left-out one cannot block a good id.
    if (!KINDS.includes(obj(item).kind as Section['kind'])) continue;
    const section = repairSection(item, sectionId(obj(item).id));
    if (section) sections.push(section);
  }
  return sections;
}

/** True when two JSON values hold the same data. Key order does not matter. */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameData(item, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(key => Object.prototype.hasOwnProperty.call(b, key) && sameData(a[key], b[key]));
}

/**
 * Turns a loaded value into a well-formed resume.
 *
 * Returns null when the value is not recognisably one of our resumes: not an object,
 * `schema` is not 1 (a file from a later version is not half-read), or it has neither
 * `basics` nor `sections`. Otherwise returns a new resume, never the value itself.
 * `repaired` is false only when the new resume holds exactly the same data as the value;
 * anything changed, left out, shortened or defaulted makes it true.
 */
export function repairResume(input: unknown): { resume: Resume; repaired: boolean } | null {
  if (!isObject(input) || input.schema !== 1) return null;
  if (!isObject(input.basics) && !Array.isArray(input.sections)) return null;

  const resume: Resume = {
    schema: 1,
    meta: repairMeta(input.meta),
    basics: repairBasics(input.basics),
    sections: repairSections(input.sections),
  };
  // Comparing the finished result with the input catches every kind of change in one
  // place, including fields that were dropped because the editor does not know them.
  return { resume, repaired: !sameData(resume, input) };
}
