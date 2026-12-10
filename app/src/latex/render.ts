// SPDX-License-Identifier: AGPL-3.0-only
// One entry point: a resume in, a complete .tex file out.

import type { DesignId, Resume, RenderResult } from '../model/types.ts';
import { renderClassic } from './designs/classic.ts';
import { renderModern } from './designs/modern.ts';
import { renderCompact } from './designs/compact.ts';
import { renderHarvard } from './designs/harvard.ts';
import { renderAcademic } from './designs/academic.ts';
import { renderMit } from './designs/mit.ts';
import { renderCv } from './designs/cv.ts';

export interface DesignInfo {
  id: DesignId;
  name: string;
  blurb: string;
  /** True when the design uses the accent colour. */
  hasAccent: boolean;
  credit?: string;
  /** True when more than one page is normal for this style (an academic CV), so the
   *  editor does not flag a second page or push "Fit to one page". */
  multiPage?: boolean;
  /** How the page is laid out, in a few words, for the template pages. Default "One column". */
  layout?: string;
  /** What the document is called, for the PDF's file name: "CV" for the CV styles. Default
   *  "Resume". The style's own file sets the same word in the PDF's title. */
  docName?: string;
}

export const DESIGNS: DesignInfo[] = [
  {
    id: 'classic',
    name: 'Classic',
    blurb: 'The one-page look many software engineers use. Serif, centred name, ruled headings.',
    hasAccent: false,
    credit: 'Based on "Jake\'s Resume" by Jake Gutierrez (MIT licence).',
  },
  {
    id: 'modern',
    name: 'Modern',
    blurb: 'Clean sans-serif with one accent colour. Name on the left, quiet grey dates.',
    hasAccent: true,
  },
  {
    id: 'compact',
    name: 'Compact',
    blurb: 'Fits more on one page. One-line entry headings, tight spacing, a rule beside each heading.',
    hasAccent: false,
  },
  {
    id: 'harvard',
    name: 'Harvard',
    blurb: 'The Harvard career office format. Centred headings with a rule, organisations in capitals, roles in italics.',
    hasAccent: false,
  },
  {
    id: 'academic',
    name: 'Academic',
    blurb: 'For an academic CV. Dates in a column on the left, room for publications, grants, teaching and talks over several pages.',
    hasAccent: false,
    multiPage: true,
    layout: 'Dates on the left',
    docName: 'CV',
  },
  {
    id: 'mit',
    name: 'MIT',
    blurb: "The MIT career office sample layout. Section names on the left, organisations in capitals, set in Times.",
    hasAccent: false,
    layout: 'Section names on the left',
  },
  {
    id: 'cv',
    name: 'CV',
    blurb: 'The look many people picture for a LaTeX CV. Dates in a column on the left, a coloured bar by each heading. Two pages are fine.',
    hasAccent: true,
    multiPage: true,
    layout: 'Dates on the left',
    docName: 'CV',
  },
];

export function getDesign(id: DesignId): DesignInfo {
  return DESIGNS.find(d => d.id === id) ?? DESIGNS[0];
}

export function renderResume(resume: Resume): RenderResult {
  switch (resume.meta.design) {
    case 'modern':
      return renderModern(resume);
    case 'compact':
      return renderCompact(resume);
    case 'harvard':
      return renderHarvard(resume);
    case 'academic':
      return renderAcademic(resume);
    case 'mit':
      return renderMit(resume);
    case 'cv':
      return renderCv(resume);
    case 'classic':
    default:
      return renderClassic(resume);
  }
}
