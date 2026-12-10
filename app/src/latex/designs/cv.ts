// SPDX-License-Identifier: MIT
// CV: TheLaTeXLab's own design for the look many people picture when they think of a CV made
// in LaTeX: the name large in the accent colour, dates in a column on the left, and a bar in
// the accent colour across that column beside each section heading. Sans-serif. Two pages
// are normal for a CV in the UK, Europe and India, so every block is a list item that can
// break across pages, never a box that cannot. Our own code, not a copy of any CV class.
// The text reads in one order: the heading, then each entry's dates, then the entry.

import type { Entry, EntriesSection, Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, contactParts, bullets, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';

const plain = (t: string) => t;

// Between contact items. At a line break the dot is dropped and the next item starts the
// new line, so no line begins or ends with a stray dot.
const CONTACT_SEP = '\\discretionary{}{}{\\hbox{\\ {\\color{tllmuted}\\textperiodcentered}\\ }}';

function accentOf(resume: Resume): string {
  return /^[0-9a-fA-F]{6}$/.test(resume.meta.accent) ? resume.meta.accent.toUpperCase() : '2354FF';
}

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% CV design by TheLaTeXLab.
%% Made with the LaTeX resume tools at https://thelatexlab.com/latex-resume/
\documentclass[${paperOption(meta)},${meta.fontSize}pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\renewcommand{\familydefault}{\sfdefault}
\usepackage[${paperOption(meta)},margin=0.7in]{geometry}
\usepackage{xcolor}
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
\definecolor{tllaccent}{HTML}{${accentOf(resume)}}
\definecolor{tllmuted}{HTML}{5C5B56}
${CORE_MACROS}

% ---- CV look ----
\newlength{\tllcvcol}% the date column
\newlength{\tllcvgap}% between the date column and the text
% In em, so it grows with the type size: "Sep 2018 -- Feb 2022" fits on one line at every size.
\setlength{\tllcvcol}{8.6em}
\setlength{\tllcvgap}{0.16in}
% Each heading: a bar in the accent colour across the date column, then the name of the
% section in the text column. The bar is a drawn line, not text, so software skips it.
\newcommand{\tllcvbar}{\makebox[\dimexpr\tllcvcol+\tllcvgap\relax][l]{\rule[0.2ex]{\tllcvcol}{0.9ex}}}
\titleformat{\section}{\large\color{tllaccent}}{}{0em}{\tllcvbar}
\renewcommand{\labelitemi}{\raisebox{0.2ex}{\tiny\textbullet}}
% A block of items with the left column for dates (or a label) and the text to its right.
% A list, so a long block breaks across pages. #1 is the space between items.
\newenvironment{tllcv}[1]{%
  \begin{list}{}{\setlength{\leftmargin}{\dimexpr\tllcvcol+\tllcvgap\relax}%
    \setlength{\labelwidth}{\tllcvcol}\setlength{\labelsep}{\tllcvgap}%
    \setlength{\itemsep}{#1}\setlength{\parsep}{0pt}\setlength{\topsep}{0pt}%
    \setlength{\partopsep}{0pt}\setlength{\itemindent}{0pt}\setlength{\listparindent}{0pt}}}%
  {\end{list}}
% What goes in the left column: dates, or a label such as "Software" or "French", set flush
% against the text. It wraps when it is long. The strut comes first: a colour change at the
% very top of the box would drop the box half a line below the text it belongs to.
\newcommand{\tllcvleft}[1]{\parbox[t]{\tllcvcol}{\raggedleft\small\strut{\color{tllmuted}#1}}}`;
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const lines: string[] = [];
  lines.push(`\\noindent{\\fontsize{26}{30}\\selectfont\\color{tllaccent}${tex(basics.name.trim() || 'Your Name', warnings)}}\\par`);
  if (basics.headline.trim()) {
    lines.push(`\\vspace{4pt}\\noindent{\\large\\color{tllmuted}${tex(basics.headline.trim(), warnings)}}\\par`);
  }
  const contact = contactParts(basics, warnings, plain);
  if (contact.length) {
    lines.push(`\\vspace{7pt}\\noindent{\\small ${contact.join(CONTACT_SEP)}}\\par`);
  }
  return lines.join('\n');
}

/** An entry's heading, on one line that may wrap: what it is in bold (the role, the degree,
 *  the project), then where in italics (the employer, the school), then the place. Education
 *  stores the school in `title` and the degree in `subtitle`, so the two are swapped there:
 *  a CV leads with the degree. */
function entryText(section: EntriesSection, entry: Entry, warnings: Warnings): string {
  let what = entry.title.trim();
  let where = entry.subtitle.trim();
  if (section.variant === 'education') [what, where] = [where, what];
  // Never leave the bold part empty while the other one has text.
  if (!what && where) [what, where] = [where, ''];
  const parts = [what ? `\\textbf{${rich(what, warnings)}}` : '', where ? `\\textit{${rich(where, warnings)}}` : '', tex(entry.location.trim(), warnings)].filter(Boolean);
  return parts.length ? `${parts.join(', ')}\\par` : '';
}

function section(sec: Section, warnings: Warnings): string {
  const out: string[] = [`\\section{${tex(sec.title.trim(), warnings)}}`];
  switch (sec.kind) {
    case 'summary': {
      out.push('\\begin{tllcv}{0pt}', '\\item[]', paragraphs(sec.text, warnings).join('\\par\\vspace{3pt}\n'), '\\end{tllcv}');
      break;
    }
    case 'entries': {
      out.push('\\begin{tllcv}{\\tllentrygap}');
      const items = sec.items.filter(e => (e.title + e.subtitle + e.bullets.join('')).trim());
      for (const entry of items) {
        out.push(`\\item[{\\tllcvleft{${tex(entry.date.trim(), warnings)}}}]`);
        const text = entryText(sec, entry, warnings);
        if (text) out.push(text);
        const b = bullets(entry.bullets, warnings);
        if (b) out.push(b);
      }
      out.push('\\end{tllcv}');
      break;
    }
    case 'skills': {
      // The label in the left column ("Software", or a language), the items to its right.
      out.push('\\begin{tllcv}{2pt}');
      for (const g of sec.groups.filter(x => (x.label + x.items).trim())) {
        const label = g.label.trim() ? `\\tllcvleft{${tex(g.label.trim(), warnings)}}` : '';
        out.push(`\\item[{${label}}] ${rich(g.items.trim(), warnings)}`);
      }
      out.push('\\end{tllcv}');
      break;
    }
    case 'list': {
      // Certifications, interests: one line each in the text column.
      out.push(`\\begin{tllcv}{${num(2)}pt}`);
      for (const item of sec.items.map(i => i.trim()).filter(Boolean)) out.push(`\\item[] ${rich(item, warnings)}`);
      out.push('\\end{tllcv}');
      break;
    }
  }
  return out.join('\n');
}

export function renderCv(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 7, itemSep: 1, topSep: 2, bulletIndent: '1.2em', indent: '0pt' }),
    `\\titlespacing*{\\section}{0pt}{${num(13 * s)}pt}{${num(6 * s)}pt}`,
    pdfInfo(resume.basics, 'CV'),
    header(resume, warnings),
    ...visibleSections(resume.sections).map(sec => section(sec, warnings)),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
