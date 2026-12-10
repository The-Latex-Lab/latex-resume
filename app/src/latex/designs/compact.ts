// SPDX-License-Identifier: MIT
// Compact: TheLaTeXLab's design for fitting more on one page. Serif, name and contact
// details in one band at the top, one-line entry headings, tight spacing and a thin rule
// beside each section heading. Single column so software reads it in order.

import type { Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, bullets, contactParts, entryParts, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';

const plain = (t: string) => t;

/** Between contact items, and before the place in an entry heading. When a line has to
 *  break here, the dot is dropped and the next item starts the new line. */
const DOT_SEP = '\\discretionary{}{}{\\hbox{\\ \\textperiodcentered\\ }}';
const CONTACT_SEP = DOT_SEP;
const PLACE_SEP = DOT_SEP;

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% Compact design by TheLaTeXLab.
%% Made with the LaTeX resume tools at https://thelatexlab.com/latex-resume/
\documentclass[${paperOption(meta)},${meta.fontSize}pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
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

% ---- Compact look ----
\newlength{\tllcontactw}
\newlength{\tllcontactmax}
\newlength{\tllnamew}
% The top band: name and headline on the left, contact details on the right.
% #1 name, #2 headline, then the contact details on one, two and three lines (split by \\).
% The name side keeps what it needs, but never less than 35% or more than 50% of the
% width; the contact block uses the first of its three forms that fits in the rest, and
% wraps inside it when none does. A long name wraps on its own side.
% (Tested one after another, not nested: TeX skips nested \if tests badly.)
\newcommand{\tllcontactmeasure}[1]{%
  \def\tllcontact{#1}%
  \settowidth{\tllcontactw}{\small\begin{tabular}{@{}r@{}}#1\end{tabular}}}
\newcommand{\tllheader}[5]{%
  \settowidth{\tllnamew}{\fontsize{20}{22}\selectfont\bfseries #1}%
  \settowidth{\tllcontactw}{\itshape #2}%
  \ifdim\tllcontactw>\tllnamew\setlength{\tllnamew}{\tllcontactw}\fi
  \ifdim\tllnamew<0.35\linewidth\setlength{\tllnamew}{0.35\linewidth}\fi
  \ifdim\tllnamew>0.5\linewidth\setlength{\tllnamew}{0.5\linewidth}\fi
  \setlength{\tllcontactmax}{\dimexpr\linewidth-\tllnamew-1.5em\relax}%
  \setlength{\tllcontactw}{0pt}\def\tllcontact{}%
  \if\relax\detokenize{#3}\relax\else\tllcontactmeasure{#3}\fi
  \ifdim\tllcontactw>\tllcontactmax\tllcontactmeasure{#4}\fi
  \ifdim\tllcontactw>\tllcontactmax\tllcontactmeasure{#5}\fi
  \ifdim\tllcontactw>\tllcontactmax\setlength{\tllcontactw}{\tllcontactmax}\fi
  \setlength{\tllleftw}{\dimexpr\linewidth-\tllcontactw\relax}%
  \ifdim\tllcontactw>0pt\addtolength{\tllleftw}{-1.5em}\fi
  \noindent\parbox[t]{\tllleftw}{\raggedright
    {\fontsize{20}{22}\selectfont\bfseries #1\par}%
    \if\relax\detokenize{#2}\relax\else\vspace{2pt}{\itshape #2\par}\fi}%
  \ifdim\tllcontactw>0pt\hfill\parbox[t]{\tllcontactw}{\raggedleft\small\tllcontact\par}\fi
  \par\vspace{2pt}}
% Section heading text, then a thin rule (0.5pt, so it survives small previews)
% filling the rest of the line.
\newcommand{\tllsectitle}[1]{\MakeUppercase{#1}\hspace{0.6em}%
  \leaders\hrule height \dimexpr0.6ex+0.25pt\relax depth \dimexpr-0.6ex+0.25pt\relax\hfill\kern0pt}
\titleformat{\section}{\small\bfseries}{}{0em}{\tllsectitle}
\renewcommand{\labelitemi}{$\vcenter{\hbox{\tiny$\bullet$}}$}
% One heading line per entry: the left part (already joined) and the dates.
% A break at the dot before the place is made free. Otherwise TeX treats it like a
% hyphenated word and breaks one word earlier instead, which leaves a hole before the
% dates. This way a heading that has to wrap fills its first line, and the place starts
% the second.
\newcommand{\tllentry}[2]{\tllrow{\exhyphenpenalty=0 \finalhyphendemerits=0 \doublehyphendemerits=0 #1}{#2}}`;
}

/** Rough printed length of a contact item: its text without commands, braces or link targets. */
function visibleLength(part: string): number {
  return part
    .replace(/\\href\{[^}]*\}/g, '')
    .replace(/\\[a-zA-Z]+/g, 'x')
    .replace(/[{}~]/g, '').length;
}

/** Splits the items, in order, into the given number of lines with the longest line as
 *  short as possible. */
function splitLines(parts: string[], lines: number): string {
  const len = parts.map(visibleLength);
  let best: number[] = [];
  let bestMax = Infinity;
  // Every way to choose the line breaks; there are only ever a handful of items.
  const tryBreaks = (from: number, left: number, breaks: number[]) => {
    if (left === 1) {
      const cuts = [0, ...breaks, parts.length];
      let max = 0;
      for (let i = 1; i < cuts.length; i++) {
        let sum = 0;
        for (let j = cuts[i - 1]; j < cuts[i]; j++) sum += len[j] + 3;
        max = Math.max(max, sum);
      }
      if (max < bestMax) {
        bestMax = max;
        best = breaks;
      }
      return;
    }
    for (let b = from + 1; b < parts.length; b++) tryBreaks(b, left - 1, [...breaks, b]);
  };
  tryBreaks(0, Math.min(lines, parts.length), []);
  const cuts = [0, ...best, parts.length];
  const out: string[] = [];
  for (let i = 1; i < cuts.length; i++) out.push(parts.slice(cuts[i - 1], cuts[i]).join(CONTACT_SEP));
  return out.join('\\\\');
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const name = tex(basics.name.trim() || 'Your Name', warnings);
  const headline = tex(basics.headline.trim(), warnings);
  // The same items in the same order on one, two or three lines; LaTeX picks the first
  // that fits beside the name.
  const parts = contactParts(basics, warnings, plain);
  const lines = [1, 2, 3].map(n => `{${splitLines(parts, n)}}`).join('');
  return `\\tllheader{${name}}{${headline}}${lines}`;
}

/** The left part of an entry heading: bold title, then the second line, then the place.
 *  Empty parts leave no stray comma or dot. */
function entryLeft(title: string, subtitle: string, place: string): string {
  let left = title ? `\\textbf{${title}}` : '';
  if (subtitle) left += (left ? ', ' : '') + subtitle;
  // The place stays on one line; a long heading breaks before it instead.
  if (place) left += (left ? PLACE_SEP : '') + `\\mbox{${place}}`;
  return left;
}

function section(sec: Section, warnings: Warnings): string {
  const out: string[] = [`\\section{${tex(sec.title.trim(), warnings)}}`];
  switch (sec.kind) {
    case 'summary': {
      out.push('\\begin{tllblock}\\small', paragraphs(sec.text, warnings).join('\\par\\vspace{2pt}\n'), '\\end{tllblock}');
      break;
    }
    case 'entries': {
      out.push('\\begin{tllblock}');
      const items = sec.items.filter(e => (e.title + e.subtitle + e.bullets.join('')).trim());
      items.forEach((entry, i) => {
        if (i > 0) out.push('\\vspace{\\tllentrygap}');
        const p = entryParts(sec, entry, warnings);
        if (sec.variant === 'projects') {
          // Projects: name, tools, date. Like the other designs, no place.
          out.push(`\\tllentry{${entryLeft(p.title, p.subtitle, '')}}{${p.right1}}`);
        } else {
          // entryParts puts the place first for education and the date first otherwise.
          const date = sec.variant === 'education' ? p.right2 : p.right1;
          const place = sec.variant === 'education' ? p.right1 : p.right2;
          out.push(`\\tllentry{${entryLeft(p.title, p.subtitle, place)}}{${date}}`);
        }
        const b = bullets(entry.bullets, warnings);
        if (b) out.push(b);
      });
      out.push('\\end{tllblock}');
      break;
    }
    case 'skills': {
      out.push('\\begin{tllblock}\\small');
      const groups = sec.groups.filter(g => (g.label + g.items).trim());
      out.push(
        groups
          .map(g => (g.label.trim() ? `\\textbf{${tex(g.label.trim(), warnings)}}: ` : '') + rich(g.items.trim(), warnings))
          .join('\\par\\vspace{1pt}\n'),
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

export function renderCompact(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 3, itemSep: 0.5, topSep: 1.5, bulletIndent: '1.2em', indent: '0pt' }),
    `\\titlespacing*{\\section}{0pt}{${num(7 * s)}pt}{${num(3 * s)}pt}`,
    pdfInfo(resume.basics),
    header(resume, warnings),
    ...visibleSections(resume.sections).map(sec => section(sec, warnings)),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
