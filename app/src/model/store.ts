// SPDX-License-Identifier: AGPL-3.0-only
// Small helpers around the resume data: ids, new items, and the draft kept in the browser.

import { DESIGN_IDS } from './types.ts';
import type { DesignId, Entry, EntriesSection, EntryVariant, Resume, Section } from './types.ts';
import { cloneResume, getPreset, isPresetId } from './presets.ts';
import { newId, repairResume } from './validate.ts';
import { getDesign } from '../latex/render.ts';

// newId lives in validate.ts (validate.ts cannot import this file without a cycle).
export { newId };

// What is kept in the browser:
const DRAFT_KEY = 'tll-resume-draft-v1'; //       the resume being worked on
const ORIGIN_KEY = 'tll-resume-origin-v1'; //     the example it started from, and whether the person has changed it
const PREVIOUS_KEY = 'tll-resume-previous-v1'; // the resume that was last replaced, so replacing one is never final
const UNREADABLE_KEY = 'tll-resume-unreadable-v1'; //       a saved resume the editor could not read, exactly as it was
const BEFORE_REPAIR_KEY = 'tll-resume-before-repair-v1'; // a saved resume as it was before the editor had to repair it

export const DEFAULT_PRESET = 'swe-new-grad';

export function newEntry(): Entry {
  return { id: newId('e'), title: '', subtitle: '', location: '', date: '', bullets: [] };
}

export interface SectionChoice {
  key: string;
  label: string;
  hint: string;
  make: () => Section;
}

/** What the "Add section" menu offers. */
export const SECTION_CHOICES: SectionChoice[] = [
  { key: 'experience', label: 'Experience', hint: 'Jobs and internships', make: () => entries('Experience', 'experience') },
  { key: 'education', label: 'Education', hint: 'Degrees and schools', make: () => entries('Education', 'education') },
  { key: 'projects', label: 'Projects', hint: 'Things you built', make: () => entries('Projects', 'projects') },
  { key: 'skills', label: 'Skills', hint: 'Grouped lists', make: () => ({ id: newId('s'), kind: 'skills', title: 'Skills', visible: true, groups: [{ id: newId('g'), label: '', items: '' }] }) },
  { key: 'summary', label: 'Summary', hint: 'A short paragraph', make: () => ({ id: newId('s'), kind: 'summary', title: 'Summary', visible: true, text: '' }) },
  { key: 'list', label: 'Simple list', hint: 'Awards, publications, certifications', make: () => ({ id: newId('s'), kind: 'list', title: 'Awards', visible: true, items: [''] }) },
  { key: 'generic', label: 'Custom section', hint: 'Your own heading and entries', make: () => entries('Custom section', 'generic') },
];

function entries(title: string, variant: EntryVariant): EntriesSection {
  return { id: newId('s'), kind: 'entries', variant, title, visible: true, items: [newEntry()] };
}

/** Field labels for the two heading lines, by kind of section. */
export function entryLabels(variant: EntryVariant): { title: string; subtitle: string; location: string; date: string; titleHint: string; subtitleHint: string } {
  switch (variant) {
    case 'education':
      return { title: 'School', subtitle: 'Degree', location: 'Location', date: 'Dates', titleHint: 'Lakeshore University', subtitleHint: 'B.S. in Computer Science' };
    case 'projects':
      return { title: 'Project name', subtitle: 'Tools used', location: 'Location', date: 'Date', titleHint: 'StudyRoom', subtitleHint: 'TypeScript, React' };
    case 'experience':
      return { title: 'Job title', subtitle: 'Company', location: 'Location', date: 'Dates', titleHint: 'Software Engineer', subtitleHint: 'Northwind Labs' };
    default:
      return { title: 'Title', subtitle: 'Second line', location: 'Right side, line 2', date: 'Right side, line 1', titleHint: '', subtitleHint: '' };
  }
}

export interface StartOptions {
  preset?: string | null;
  design?: string | null;
}

/** Reads a resume from saved text. Returns null when the text is not one of ours.
 *  Anything damaged inside it is repaired (see validate.ts), so the editor always gets
 *  a well-formed resume. */
export function parseResume(text: string): Resume | null {
  try {
    return repairResume(JSON.parse(text))?.resume ?? null;
  } catch {
    return null;
  }
}

/**
 * Reads the saved resume. A visitor's saved text is never thrown away here:
 * - text that cannot be read at all is moved, as it is, to its own key, and the editor
 *   starts clean (`unreadable` tells the caller, so the visitor can be told);
 * - text that had to be repaired is copied, as it was, to its own key before the repaired
 *   version takes its place at the next save.
 */
function readDraft(): { resume: Resume | null; unreadable: boolean } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(DRAFT_KEY);
  } catch {
    return { resume: null, unreadable: false };
  }
  if (raw === null) return { resume: null, unreadable: false };

  let checked: ReturnType<typeof repairResume> = null;
  try {
    checked = repairResume(JSON.parse(raw));
  } catch {
    /* not JSON: handled as unreadable below */
  }
  if (checked) {
    if (checked.repaired) {
      try {
        localStorage.setItem(BEFORE_REPAIR_KEY, raw);
      } catch {
        /* no room for the copy: the repaired resume still opens */
      }
    }
    return { resume: checked.resume, unreadable: false };
  }

  try {
    // The copy first. If it cannot be written, the original stays where it is.
    localStorage.setItem(UNREADABLE_KEY, raw);
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(ORIGIN_KEY);
  } catch {
    /* nothing more can be done from here */
  }
  return { resume: null, unreadable: true };
}

export function loadDraft(): Resume | null {
  return readDraft().resume;
}

/** The saved resume exactly as it is stored, or null. For the recovery screen, which has
 *  to offer the visitor their data even when the editor itself cannot start. */
export function rawDraftText(): string | null {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

export function saveDraft(resume: Resume): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(resume));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** Where the resume in the browser came from. */
export interface Origin {
  /** The example it was started from. "Start over" goes back to it. */
  preset: string;
  /** False while it is still the untouched example, so opening another template loses nothing. */
  edited: boolean;
}

export function loadOrigin(): Origin | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(ORIGIN_KEY) || 'null');
    return parsed && typeof parsed.preset === 'string' ? { preset: parsed.preset, edited: parsed.edited !== false } : null;
  } catch {
    return null;
  }
}

export function saveOrigin(origin: Origin) {
  try {
    localStorage.setItem(ORIGIN_KEY, JSON.stringify(origin));
  } catch {
    /* the draft itself reports whether saving works */
  }
}

/** The resume that was replaced last (by "Start over" or by opening another example). */
export function loadPrevious(): Resume | null {
  try {
    const raw = localStorage.getItem(PREVIOUS_KEY);
    return raw ? parseResume(raw) : null;
  } catch {
    return null;
  }
}

export function keepPrevious(resume: Resume): boolean {
  try {
    localStorage.setItem(PREVIOUS_KEY, JSON.stringify(resume));
    return true;
  } catch {
    return false;
  }
}

function presetIdOr(id: string | null | undefined, fallback: string): string {
  return isPresetId(id) ? id : fallback;
}

function designOr(id: string | null | undefined): DesignId | null {
  return (DESIGN_IDS as readonly string[]).includes(id ?? '') ? (id as DesignId) : null;
}

/** A fresh copy of an example, in the given look when one is named, else in the example's own look. */
export function exampleResume(presetId: string, design: DesignId | null): Resume {
  const preset = getPreset(presetId);
  const resume = cloneResume(preset.resume);
  resume.meta.design = design ?? preset.look;
  return resume;
}

/** A template picked in the gallery: an example, and the look to show it in. */
export interface Pick {
  presetId: string;
  design: DesignId | null;
}

export interface Start {
  resume: Resume;
  /** True when this is the person's own saved resume. */
  fromDraft: boolean;
  /** The example "Start over" goes back to. */
  presetId: string;
  /** True when the resume is the untouched example and is already kept in the browser. */
  pristine: boolean;
  /** True when the saved resume is still an example nobody has changed (its origin says
   *  `edited: false`), so the example's ready-made picture can stand in on a reload. */
  untouched: boolean;
  /** Set when a template was picked while a resume was already in progress. The person
   *  decides which one to keep; until then their own resume stays open and untouched. */
  offer: Pick | null;
  /** True when a saved resume was found but could not be read. It has been set aside, not deleted. */
  unreadable: boolean;
}

/**
 * The resume to open with.
 *
 * No template picked: the saved resume, or the first example.
 * A template picked in the gallery: that example, unless the person already has a resume
 * they have worked on. Their work is never replaced without asking (see `offer`).
 */
export function startingResume(options: StartOptions): Start {
  const { resume: draft, unreadable } = readDraft();
  const origin = loadOrigin();
  const picked = options.preset || options.design;

  if (!picked) {
    if (draft) return { resume: draft, fromDraft: true, presetId: presetIdOr(origin?.preset, DEFAULT_PRESET), pristine: false, untouched: origin?.edited === false, offer: null, unreadable };
    return { resume: exampleResume(DEFAULT_PRESET, null), fromDraft: false, presetId: DEFAULT_PRESET, pristine: false, untouched: false, offer: null, unreadable };
  }

  const pick: Pick = { presetId: presetIdOr(options.preset, DEFAULT_PRESET), design: designOr(options.design) };
  // A saved resume with no note of where it came from is treated as the person's own work.
  if (draft && origin?.edited !== false) {
    return { resume: draft, fromDraft: true, presetId: presetIdOr(origin?.preset, DEFAULT_PRESET), pristine: false, untouched: false, offer: pick, unreadable };
  }

  // Nothing of theirs to lose. Keep the example in the browser straight away, so a reload
  // (the template is no longer in the address by then) opens the same one.
  const resume = exampleResume(pick.presetId, pick.design);
  const kept = saveDraft(resume);
  if (kept) saveOrigin({ preset: pick.presetId, edited: false });
  return { resume, fromDraft: false, presetId: pick.presetId, pristine: kept, untouched: false, offer: null, unreadable };
}

export function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = list.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

/** A file name from the person's name: "Maya Chen" becomes "Maya-Chen-Resume", or
 *  "Maya-Chen-CV" in a CV style. */
export function fileBase(resume: Resume): string {
  const name = resume.basics.name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return (name || 'My') + '-' + (getDesign(resume.meta.design).docName ?? 'Resume');
}
