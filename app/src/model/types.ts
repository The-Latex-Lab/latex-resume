// SPDX-License-Identifier: AGPL-3.0-only
// The resume data model. One JSON document per resume.
// Kept free of enums and other non-erasable TypeScript so Node can run it as is.

export const DESIGN_IDS = ['classic', 'modern', 'compact', 'harvard', 'academic', 'mit', 'cv'] as const;
export type DesignId = (typeof DESIGN_IDS)[number];
export type Paper = 'letter' | 'a4';
export type FontSize = 10 | 11 | 12;

export interface ResumeMeta {
  design: DesignId;
  paper: Paper;
  fontSize: FontSize;
  /** Page margin in inches. */
  margin: number;
  /** Vertical tightness. 1 is the design's own spacing; lower is tighter. */
  spacing: number;
  /** Accent colour as six hex digits, no "#". Used by designs that have colour. */
  accent: string;
}

export interface Link {
  id: string;
  label: string;
  url: string;
}

export interface Basics {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: Link[];
}

/** What the two heading lines of an entry mean depends on the section variant:
 *  experience: title = role,        subtitle = company
 *  education:  title = institution, subtitle = degree
 *  projects:   title = project,     subtitle = tools used
 *  generic:    title and subtitle are free text */
export interface Entry {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  date: string;
  bullets: string[];
}

export type EntryVariant = 'experience' | 'education' | 'projects' | 'generic';

export interface SummarySection {
  id: string;
  kind: 'summary';
  title: string;
  visible: boolean;
  text: string;
}

export interface EntriesSection {
  id: string;
  kind: 'entries';
  variant: EntryVariant;
  title: string;
  visible: boolean;
  items: Entry[];
}

export interface SkillGroup {
  id: string;
  label: string;
  items: string;
}

export interface SkillsSection {
  id: string;
  kind: 'skills';
  title: string;
  visible: boolean;
  groups: SkillGroup[];
}

export interface ListSection {
  id: string;
  kind: 'list';
  title: string;
  visible: boolean;
  items: string[];
}

export type Section = SummarySection | EntriesSection | SkillsSection | ListSection;

export interface Resume {
  schema: 1;
  meta: ResumeMeta;
  basics: Basics;
  sections: Section[];
}

export interface Preset {
  id: string;
  field: string;
  level: string;
  /** Short label for cards and menus. */
  label: string;
  /** One or two sentences on who this example is for. Shown on the template pages. */
  suits: string;
  /** The style this example opens in when none is named (an editor address with only `preset`). */
  look: DesignId;
  resume: Resume;
}

export interface RenderResult {
  tex: string;
  /** Things the person should know, for example a character we had to replace. */
  warnings: string[];
}
