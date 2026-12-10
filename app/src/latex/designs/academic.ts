// SPDX-License-Identifier: MIT
// Academic: TheLaTeXLab's academic CV. Dates sit in a narrow column on the left and
// everything else to the right, the way academic CVs are usually set. Several pages are
// normal (publications, grants, teaching, talks), so every block is a list item that can
// break across pages, never a box that cannot. The text still reads in one order: dates,
// then the entry, line by line.

import type { Entry, EntriesSection, Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, bullets, contactParts, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';

const plain = (t: string) => t;

// Between contact items. At a line break the dot is dropped and the next item starts the
// new line, so no line begins or ends with a stray dot.
const CONTACT_SEP = '\\discretionary{}{}{\\hbox{\\ \\textperiodcentered\\ }}';

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% Academic CV design by TheLaTeXLab.
%% Made with the LaTeX resume tools at https://thelatexlab.com/latex-resume/
\documentclass[${paperOption(meta)},${meta.fontSize}pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage[${paperOption(meta)},margin=0.75in]{geometry}
\usepackage{titlesec}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
${ATS_SETUP}

\pagestyle{empty}
\urlstyle{same}
\raggedbottom
\raggedright
\setlength{\parindent}{0pt}
\setcounter{secnumdepth}{0}
${CORE_MACROS}

% ---- Academic look ----
\newlength{\tllacadcol}% the date column
\newlength{\tllacadgap}% between the date column and the text
\setlength{\tllacadcol}{1.05in}
\setlength{\tllacadgap}{0.18in}
\titleformat{\section}{\large\bfseries}{}{0em}{}[{\titlerule[0.4pt]}]
\renewcommand{\labelitemi}{$\vcenter{\hbox{\tiny$\bullet$}}$}
% A block of items with the left column for dates (or a label) and the text to its right.
% A list, so a long entry or a long publication list breaks across pages.
% #1 is the space between items.
\newenvironment{tllacad}[1]{%
  \begin{list}{}{\setlength{\leftmargin}{\dimexpr\tllacadcol+\tllacadgap\relax}%
    \setlength{\labelwidth}{\tllacadcol}\setlength{\labelsep}{\tllacadgap}%
    \setlength{\itemsep}{#1}\setlength{\parsep}{0pt}\setlength{\topsep}{0pt}%
    \setlength{\partopsep}{0pt}\setlength{\itemindent}{0pt}\setlength{\listparindent}{0pt}}}%
  {\end{list}}
% What goes in the left column: dates, or a skills label. It wraps when it is long.
\newcommand{\tllacadleft}[1]{\parbox[t]{\tllacadcol}{\raggedright\small\strut #1}}`;
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const lines: string[] = [];
  lines.push(`\\noindent{\\fontsize{24}{28}\\selectfont ${tex(basics.name.trim() || 'Your Name', warnings)}}\\par`);
  if (basics.headline.trim()) {
    lines.push(`\\vspace{4pt}\\noindent{\\large\\itshape ${tex(basics.headline.trim(), warnings)}}\\par`);
  }
  const contact = contactParts(basics, warnings, plain);
  if (contact.length) {
    lines.push(`\\vspace{6pt}\\noindent{\\small ${contact.join(CONTACT_SEP)}}\\par`);
  }
  return lines.join('\n');
}

/** The two lines of an entry. The bold first line is what the entry is (the role, the
 *  degree, the project); the italic second line is where (the institution, the school),
 *  followed by the place. Education stores the school in `title` and the degree in
 *  `subtitle`, so for education the two are swapped: an academic CV leads with the degree. */
function entryText(section: EntriesSection, entry: Entry, warnings: Warnings): string {
  let what = entry.title.trim();
  let where = entry.subtitle.trim();
  if (section.variant === 'education') [what, where] = [where, what];
  // Never leave the bold line empty while the other one has text.
  if (!what && where) [what, where] = [where, ''];
  const place = tex(entry.location.trim(), warnings);
  const out: string[] = [];
  if (what) out.push(`\\textbf{${rich(what, warnings)}}\\par`);
  const second = [where ? `\\textit{${rich(where, warnings)}}` : '', place].filter(Boolean).join(', ');
  if (second) out.push(`${second}\\par`);
  return out.join('\n');
}

function section(sec: Section, warnings: Warnings): string {
  const out: string[] = [`\\section{${tex(sec.title.trim(), warnings)}}`];
  switch (sec.kind) {
    case 'summary': {
      out.push('\\begin{tllacad}{0pt}', '\\item[]', paragraphs(sec.text, warnings).join('\\par\\vspace{3pt}\n'), '\\end{tllacad}');
      break;
    }
    case 'entries': {
      out.push('\\begin{tllacad}{\\tllentrygap}');
      const items = sec.items.filter(e => (e.title + e.subtitle + e.bullets.join('')).trim());
      for (const entry of items) {
        out.push(`\\item[{\\tllacadleft{${tex(entry.date.trim(), warnings)}}}]`);
        out.push(entryText(sec, entry, warnings));
        const b = bullets(entry.bullets, warnings);
        if (b) out.push(b);
      }
      out.push('\\end{tllacad}');
      break;
    }
    case 'skills': {
      // The label in the left column ("Methods", "Languages"), the items to its right.
      out.push('\\begin{tllacad}{2pt}');
      for (const g of sec.groups.filter(x => (x.label + x.items).trim())) {
        const label = g.label.trim() ? `\\tllacadleft{\\textbf{${tex(g.label.trim(), warnings)}}}` : '';
        out.push(`\\item[{${label}}] ${rich(g.items.trim(), warnings)}`);
      }
      out.push('\\end{tllacad}');
      break;
    }
    case 'list': {
      // Publications, grants, awards, talks: one paragraph each, in the text column, no
      // bullets, so a reference reads as it would in a paper.
      out.push(`\\begin{tllacad}{${num(4)}pt}`);
      for (const item of sec.items.map(i => i.trim()).filter(Boolean)) out.push(`\\item[] ${rich(item, warnings)}`);
      out.push('\\end{tllacad}');
      break;
    }
  }
  return out.join('\n');
}

export function renderAcademic(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 7, itemSep: 1, topSep: 2, bulletIndent: '1.3em', indent: '0pt' }),
    `\\titlespacing*{\\section}{0pt}{${num(14 * s)}pt}{${num(7 * s)}pt}`,
    pdfInfo(resume.basics, 'CV'),
    header(resume, warnings),
    ...visibleSections(resume.sections).map(sec => section(sec, warnings)),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
