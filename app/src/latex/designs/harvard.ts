// SPDX-License-Identifier: MIT
// Harvard: our own LaTeX version of the one-page resume format that Harvard's career
// office publishes for students (centred name and contact line, centred section headings
// with a rule, organisations in capitals, roles in italics, dates and places on the right).
// It is a format, not someone's code, so there is no credit line. Not affiliated with
// Harvard University. Single column so software reads it in order.

import type { Entry, EntriesSection, Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, bullets, contactParts, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';

const plain = (t: string) => t;

// Between contact items. When the line has to break here, the bullet is dropped and the
// next item starts the new line, so no line ever begins or ends with a stray bullet.
const CONTACT_SEP = '\\discretionary{}{}{\\hbox{\\ \\textbullet\\ }}';

// The same pattern rich() uses for [text](address) links.
const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** Capitals for the organisation line, made on the plain text before it is escaped
 *  (never with \MakeUppercase on LaTeX). In a link only the text is capitalised:
 *  a web address must keep its case. */
export function upperText(input: string): string {
  let out = '';
  let last = 0;
  for (const m of input.matchAll(LINK)) {
    const at = m.index ?? 0;
    out += input.slice(last, at).toUpperCase() + `[${m[1].toUpperCase()}](${m[2]})`;
    last = at + m[0].length;
  }
  return out + input.slice(last).toUpperCase();
}

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% Harvard format, LaTeX version by TheLaTeXLab (not affiliated with Harvard University).
%% Made with the LaTeX resume tools at https://thelatexlab.com/latex-resume/
\documentclass[${paperOption(meta)},${meta.fontSize}pt]{article}
\usepackage[T1]{fontenc}
% ---- Font: the one place to change it. Times, as the Harvard format is usually set:
% TeX Gyre Termes (qtm), the modern free Times for LaTeX, with every accented letter and
% symbol as a real character (so an ATS reads them). Latin Modern stays loaded for the
% few symbols and any sans or typewriter text.
\usepackage{lmodern}
\renewcommand{\rmdefault}{qtm}
\usepackage[${paperOption(meta)},margin=0.5in]{geometry}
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

% ---- Harvard look ----
% Centred, bold section headings with a thin rule across the page under them.
% (The rule is in braces so its own [0.5pt] does not end titlesec's optional argument.)
\titleformat{\section}{\centering\bfseries\large}{}{0em}{}[\vspace{1.5pt}{\titlerule[0.5pt]}]
\renewcommand{\labelitemi}{$\vcenter{\hbox{\tiny$\bullet$}}$}
% Two lines per entry: #1 the organisation (already in capitals) and #2 its place;
% #3 the role or degree and #4 the dates. An empty second line leaves nothing behind.
\newcommand{\tllentry}[4]{%
  \tllrow{\textbf{#1}}{#2}%
  \if\relax\detokenize{#3#4}\relax\else\tllrow{\textit{#3}}{#4}\fi}`;
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const lines: string[] = ['\\begin{center}'];
  lines.push(`  {\\fontsize{16}{19}\\selectfont\\bfseries ${tex(basics.name.trim() || 'Your Name', warnings)}}\\par`);
  if (basics.headline.trim()) {
    lines.push(`  \\vspace{2pt}{\\itshape ${tex(basics.headline.trim(), warnings)}}\\par`);
  }
  const contact = contactParts(basics, warnings, plain);
  if (contact.length) {
    lines.push(`  \\vspace{3pt}{\\small ${contact.join(CONTACT_SEP)}}\\par`);
  }
  lines.push('\\end{center}');
  return lines.join('\n');
}

interface HarvardLines {
  /** Line 1: the organisation (or school, or project) in capitals, and the right-hand text. */
  top: string;
  topRight: string;
  /** Line 2: the role (or degree, or tools) in italics, and the right-hand text. */
  second: string;
  secondRight: string;
}

/** What goes where on an entry's two lines, by kind of section. Experience stores the role
 *  in `title` and the organisation in `subtitle`; the Harvard format puts the organisation
 *  first. The right-hand side keeps the editor's labels true: places on line 1 and dates on
 *  line 2, except in a custom section, whose form says "Right side, line 1" for the date. */
function harvardLines(section: EntriesSection, entry: Entry, warnings: Warnings): HarvardLines {
  const title = entry.title.trim();
  const subtitle = entry.subtitle.trim();
  const date = tex(entry.date.trim(), warnings);
  const place = tex(entry.location.trim(), warnings);
  let first = section.variant === 'experience' ? subtitle : title;
  let second = section.variant === 'experience' ? title : subtitle;
  // Never leave line 1 empty while line 2 has text.
  if (!first && second) {
    first = second;
    second = '';
  }
  const custom = section.variant === 'generic';
  return {
    top: first ? rich(upperText(first), warnings) : '',
    topRight: custom ? date : place,
    second: second ? rich(second, warnings) : '',
    secondRight: custom ? place : date,
  };
}

function section(sec: Section, warnings: Warnings): string {
  const out: string[] = [`\\section{${tex(sec.title.trim(), warnings)}}`];
  switch (sec.kind) {
    case 'summary': {
      out.push('\\begin{tllblock}', paragraphs(sec.text, warnings).join('\\par\\vspace{3pt}\n'), '\\end{tllblock}');
      break;
    }
    case 'entries': {
      out.push('\\begin{tllblock}');
      const items = sec.items.filter(e => (e.title + e.subtitle + e.bullets.join('')).trim());
      items.forEach((entry, i) => {
        if (i > 0) out.push('\\vspace{\\tllentrygap}');
        const l = harvardLines(sec, entry, warnings);
        out.push(`\\tllentry{${l.top}}{${l.topRight}}{${l.second}}{${l.secondRight}}`);
        const b = bullets(entry.bullets, warnings);
        if (b) out.push(b);
      });
      out.push('\\end{tllblock}');
      break;
    }
    case 'skills': {
      // "Technical: ...", "Language: ...", "Interests: ..." as the format lists them.
      out.push('\\begin{tllblock}');
      const groups = sec.groups.filter(g => (g.label + g.items).trim());
      out.push(
        groups
          .map(g => (g.label.trim() ? `\\textbf{${tex(g.label.trim(), warnings)}}: ` : '') + rich(g.items.trim(), warnings))
          .join('\\par\\vspace{1.5pt}\n'),
      );
      out.push('\\end{tllblock}');
      break;
    }
    case 'list': {
      out.push('\\begin{tllblock}', bullets(sec.items, warnings), '\\end{tllblock}');
      break;
    }
  }
  return out.join('\n');
}

export function renderHarvard(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 4, itemSep: 1, topSep: 2, bulletIndent: '1.5em', indent: '0pt' }),
    `\\titlespacing*{\\section}{0pt}{${num(9 * s)}pt}{${num(4 * s)}pt}`,
    pdfInfo(resume.basics),
    header(resume, warnings),
    ...visibleSections(resume.sections).map(sec => section(sec, warnings)),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
