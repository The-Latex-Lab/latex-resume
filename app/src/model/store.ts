// SPDX-License-Identifier: AGPL-3.0-only

import { DESIGN_IDS } from './types.ts';
import type { DesignId, Entry, EntriesSection, EntryVariant, Resume, Section } from './types.ts';
import { cloneResume, getPreset, isPresetId } from './presets.ts';
import { newId, repairResume } from './validate.ts';
import { getDesign } from '../latex/render.ts';

// newId lives in validate.ts to avoid an import cycle.
export { newId };

const DRAFT_KEY = 'tll-resume-draft-v1';
const ORIGIN_KEY = 'tll-resume-origin-v1'; // starting example + whether it was edited
const PREVIOUS_KEY = 'tll-resume-previous-v1'; // last replaced resume, for "bring back"
const UNREADABLE_KEY = 'tll-resume-unreadable-v1';
const BEFORE_REPAIR_KEY = 'tll-resume-before-repair-v1';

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

/** Null when the text is not a resume; damaged fields are repaired (validate.ts). */
export function parseResume(text: string): Resume | null {
  try {
    return repairResume(JSON.parse(text))?.resume ?? null;
  } catch {
    return null;
  }
}

/** Never discards saved text: unreadable or repaired drafts are copied aside first. */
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

/** Raw draft text, for the recovery screen. */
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

export interface Origin {
  preset: string;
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

export function exampleResume(presetId: string, design: DesignId | null): Resume {
  const preset = getPreset(presetId);
  const resume = cloneResume(preset.resume);
  resume.meta.design = design ?? preset.look;
  return resume;
}

export interface Pick {
  presetId: string;
  design: DesignId | null;
}

export interface Start {
  resume: Resume;
  fromDraft: boolean;
  presetId: string;
  pristine: boolean;
  untouched: boolean;
  /** A template picked while the user has their own resume: they choose which to keep. */
  offer: Pick | null;
  unreadable: boolean;
}

/** A picked template never replaces the user's own work without asking (see `offer`). */
export function startingResume(options: StartOptions): Start {
  const { resume: draft, unreadable } = readDraft();
  const origin = loadOrigin();
  const picked = options.preset || options.design;

  if (!picked) {
    if (draft) return { resume: draft, fromDraft: true, presetId: presetIdOr(origin?.preset, DEFAULT_PRESET), pristine: false, untouched: origin?.edited === false, offer: null, unreadable };
    return { resume: exampleResume(DEFAULT_PRESET, null), fromDraft: false, presetId: DEFAULT_PRESET, pristine: false, untouched: false, offer: null, unreadable };
  }

  const pick: Pick = { presetId: presetIdOr(options.preset, DEFAULT_PRESET), design: designOr(options.design) };
  if (draft && origin?.edited !== false) {
    return { resume: draft, fromDraft: true, presetId: presetIdOr(origin?.preset, DEFAULT_PRESET), pristine: false, untouched: false, offer: pick, unreadable };
  }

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

/** "Maya Chen" -> "Maya-Chen-Resume" (or "-CV"). */
export function fileBase(resume: Resume): string {
  const name = resume.basics.name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return (name || 'My') + '-' + (getDesign(resume.meta.design).docName ?? 'Resume');
}
