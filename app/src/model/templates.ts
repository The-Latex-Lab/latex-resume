// SPDX-License-Identifier: AGPL-3.0-only
// Named templates: the starting points the gallery shows once each, and that each get a page.
// A template is one style (a design) plus the examples it is shown with. Styles keep their
// own names inside the editor; these names are for visitors, taken from what people search for.

import type { DesignId } from './types.ts';
import { getDesign } from '../latex/render.ts';

export interface Template {
  /** Also the page address: /latex-resume/<id>/. Every id ends in -template, so the
   *  address says what the page is (checked in qa/model-check.ts). */
  id: string;
  /** Full name, as on its page and in the gallery. */
  name: string;
  /** Short name, for a breadcrumb or a tight spot. */
  short: string;
  /** The style it uses. */
  design: DesignId;
  /** The examples it is shown with. The first is the one on its gallery card. */
  presets: string[];
  /** Who it is for, one sentence, for the gallery card. */
  blurb: string;
  /** A credit line, when the style is based on someone else's work. */
  credit?: string;
}

export const TEMPLATES: Template[] = [
  {
    id: 'harvard-latex-resume-template',
    name: 'Harvard LaTeX Resume Template',
    short: 'Harvard',
    design: 'harvard',
    presets: ['biz-student', 'swe-new-grad', 'data-0-2'],
    blurb: "The classic one-page format from Harvard's career office guides, rebuilt in LaTeX. Clean and traditional.",
  },
  {
    id: 'mit-latex-resume-template',
    name: 'MIT LaTeX Resume Template',
    short: 'MIT',
    design: 'mit',
    presets: ['eng-student', 'swe-new-grad', 'data-0-2'],
    blurb: "The layout of MIT's career office sample resumes, rebuilt in LaTeX. Section names on the left, set in Times.",
  },
  {
    id: 'jakes-latex-resume-template',
    name: "Jake's LaTeX Resume Template",
    short: "Jake's Resume",
    design: 'classic',
    presets: ['swe-new-grad', 'swe-2-5', 'data-0-2'],
    blurb: 'The one-page LaTeX resume that students and engineers know by name. Serif, centred name, ruled headings.',
    // Read from the design, so the licence credit is written in one place only.
    credit: getDesign('classic').credit,
  },
  {
    id: 'latex-cv-template',
    name: 'LaTeX CV Template',
    short: 'LaTeX CV',
    design: 'cv',
    presets: ['eng-experienced', 'swe-2-5', 'general'],
    blurb: 'A CV in the classic LaTeX look. Dates on the left, a coloured bar by each heading, and room for two pages.',
  },
  {
    id: 'academic-latex-cv-template',
    name: 'Academic LaTeX CV Template',
    short: 'Academic CV',
    design: 'academic',
    presets: ['academic-postdoc'],
    blurb: 'A multi-page academic CV in LaTeX, with dates on the left and room for publications, grants, teaching and talks.',
  },
  {
    id: 'software-engineer-latex-resume-template',
    name: 'Software Engineer LaTeX Resume Template',
    short: 'Software Engineer',
    design: 'compact',
    presets: ['swe-2-5', 'swe-new-grad'],
    blurb: 'For engineers with a few years behind them. One-line job headings and tight spacing fit more on one page.',
  },
  {
    id: 'data-scientist-latex-resume-template',
    name: 'Data Scientist LaTeX Resume Template',
    short: 'Data Scientist',
    design: 'modern',
    presets: ['data-0-2'],
    blurb: 'Clean and modern, with one accent colour. Room for models, experiments and measured results.',
  },
];

export function getTemplate(id: string): Template | undefined {
  return TEMPLATES.find(t => t.id === id);
}
