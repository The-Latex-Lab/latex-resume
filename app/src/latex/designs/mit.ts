// SPDX-License-Identifier: MIT
// MIT: our own LaTeX version of the layout in the sample resumes that MIT's career office
// (CAPD) publishes: the name centred in bold small capitals, section names in a column on
// the left, organisations and places in bold capitals, roles in bold with the dates in
// italics on the right, set in Times. A layout, not someone's code, so no credit line. Not
// affiliated with the Massachusetts Institute of Technology. Text reads in one order: the
// section name, then its entries, line by line.

import type { Entry, EntriesSection, Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, bullets, contactParts, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';
import { upperText } from './harvard.ts';

const plain = (t: string) => t;

// Between contact items. At a line break the bullet is dropped and the next item starts the
// new line.
const CONTACT_SEP = '\\discretionary{}{}{\\hbox{\\ \\textbullet\\ }}';

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% MIT career office layout, LaTeX version by TheLaTeXLab (not affiliated with MIT).
%% Made with the LaTeX resume tools at https://thelatexlab.com/latex-resume/
\documentclass[${paperOption(meta)},${meta.fontSize}pt]{article}
\usepackage[T1]{fontenc}
% ---- Font: Times, as MIT's samples are set: TeX Gyre Termes (qtm), with every accented
% letter and symbol as a real character. Latin Modern stays loaded for the few symbols.
\usepackage{lmodern}
\renewcommand{\rmdefault}{qtm}
\usepackage[${paperOption(meta)},margin=0.5in]{geometry}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
${ATS_SETUP}

\pagestyle{empty}
\urlstyle{same}
\raggedbottom
\raggedright
\setlength{\parindent}{0pt}
${CORE_MACROS}

% ---- MIT look ----
\newlength{\tllmitcol}% the column for section names
\newlength{\tllmitgap}% between it and the text
\setlength{\tllmitcol}{0.95in}
\setlength{\tllmitgap}{0.12in}
\renewcommand{\labelitemi}{$\vcenter{\hbox{\tiny$\bullet$}}$}
% One section: its name in the left column next to the first item, the items to the right.
% A list, so a long section breaks across pages. #1 is the space between items.
\newenvironment{tllmitsec}[1]{%
  \begin{list}{}{\setlength{\leftmargin}{\dimexpr\tllmitcol+\tllmitgap\relax}%
    \setlength{\labelwidth}{\tllmitcol}\setlength{\labelsep}{\tllmitgap}%
    \setlength{\itemsep}{#1}\setlength{\parsep}{0pt}\setlength{\topsep}{0pt}%
    \setlength{\partopsep}{0pt}\setlength{\itemindent}{0pt}\setlength{\listparindent}{0pt}}}%
  {\end{list}}
% The section name, wrapping in its column when long ("Awards & Interests").
\newcommand{\tllmitname}[1]{\parbox[t]{\tllmitcol}{\raggedright\bfseries\strut #1}}
% The same with no depth: a two-line name does not push the section's second line down.
% Used when the section has more than one line of its own, so nothing can overlap.
\newcommand{\tllmitnameflat}[1]{\raisebox{0pt}[\height][0pt]{\tllmitname{#1}}}`;
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const lines: string[] = ['\\begin{center}'];
  lines.push(`  {\\fontsize{20}{24}\\selectfont\\bfseries\\scshape ${tex(basics.name.trim() || 'Your Name', warnings)}}\\par`);
  if (basics.headline.trim()) {
    lines.push(`  \\vspace{2pt}{\\itshape ${tex(basics.headline.trim(), warnings)}}\\par`);
  }
  const contact = contactParts(basics, warnings, plain);
  if (contact.length) {
    lines.push(`  \\vspace{3pt}{\\bfseries ${contact.join(CONTACT_SEP)}}\\par`);
  }
  lines.push('\\end{center}');
  return lines.join('\n');
}

/** An entry's two lines. Line 1: the organisation (or school, or project) and the place, both
 *  in bold capitals. Line 2: the role in bold (the degree in plain text for education, as in
 *  MIT's samples) and the dates in italics. Experience stores the role in `title` and the
 *  organisation in `subtitle`, so they are swapped for line 1. A custom section keeps the
 *  editor's labels true: the date on line 1, the place on line 2. */
function entryLines(section: EntriesSection, entry: Entry, warnings: Warnings): string {
  let top = section.variant === 'experience' ? entry.subtitle.trim() : entry.title.trim();
  let second = section.variant === 'experience' ? entry.title.trim() : entry.subtitle.trim();
  if (!top && second) [top, second] = [second, ''];
  const custom = section.variant === 'generic';
  const date = entry.date.trim();
  const place = entry.location.trim();
  const topRight = custom ? (date ? `\\textit{${tex(date, warnings)}}` : '') : place ? `\\textbf{${tex(place.toUpperCase(), warnings)}}` : '';
  const secondRight = custom ? (place ? tex(place, warnings) : '') : date ? `\\textit{${tex(date, warnings)}}` : '';
  const out: string[] = [];
  if (top || topRight) out.push(`\\tllrow{${top ? `\\textbf{${rich(upperText(top), warnings)}}` : ''}}{${topRight}}`);
  if (second || secondRight) {
    const secondText = second ? (section.variant === 'education' ? rich(second, warnings) : `\\textbf{${rich(second, warnings)}}`) : '';
    out.push(`\\tllrow{${secondText}}{${secondRight}}`);
  }
  return out.join('\n');
}

function section(sec: Section, warnings: Warnings): string {
  // Entries always have two lines or more; other sections when they have two items or more.
  const tall = sec.kind === 'entries' || (sec.kind === 'skills' && sec.groups.length > 1) || (sec.kind === 'list' && sec.items.filter(i => i.trim()).length > 1);
  const name = `\\${tall ? 'tllmitnameflat' : 'tllmitname'}{${tex(sec.title.trim(), warnings)}}`;
  const out: string[] = [];
  let first = true;
  // The first item of a section carries its name in the left column; the rest carry none.
  const item = () => {
    const label = first ? name : '';
    first = false;
    return `\\item[{${label}}]`;
  };
  switch (sec.kind) {
    case 'summary': {
      out.push('\\begin{tllmitsec}{0pt}', item(), paragraphs(sec.text, warnings).join('\\par\\vspace{3pt}\n'), '\\end{tllmitsec}');
      break;
    }
    case 'entries': {
      out.push('\\begin{tllmitsec}{\\tllentrygap}');
      const items = sec.items.filter(e => (e.title + e.subtitle + e.bullets.join('')).trim());
      for (const entry of items) {
        out.push(item(), entryLines(sec, entry, warnings));
        const b = bullets(entry.bullets, warnings);
        if (b) out.push(b);
      }
      out.push('\\end{tllmitsec}');
      break;
    }
    case 'skills': {
      out.push('\\begin{tllmitsec}{1pt}');
      for (const g of sec.groups.filter(x => (x.label + x.items).trim())) {
        out.push(`${item()} ${g.label.trim() ? `\\textbf{${tex(g.label.trim(), warnings)}}: ` : ''}${rich(g.items.trim(), warnings)}`);
      }
      out.push('\\end{tllmitsec}');
      break;
    }
    case 'list': {
      // Awards, interests: plain lines, as in the samples.
      out.push('\\begin{tllmitsec}{1pt}');
      for (const text of sec.items.map(i => i.trim()).filter(Boolean)) out.push(`${item()} ${rich(text, warnings)}`);
      out.push('\\end{tllmitsec}');
      break;
    }
  }
  return out.join('\n');
}

export function renderMit(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const sectionGap = `\\vspace{${num(9 * s)}pt}`;
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 6, itemSep: 0.5, topSep: 1.5, bulletIndent: '1.6em', indent: '0pt' }),
    pdfInfo(resume.basics),
    header(resume, warnings),
    visibleSections(resume.sections)
      .map(sec => section(sec, warnings))
      .join(`\n${sectionGap}\n`),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
