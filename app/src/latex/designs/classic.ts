// SPDX-License-Identifier: MIT
// Classic: the one-page look many software engineers use.
// Based on "Jake's Resume" by Jake Gutierrez (MIT licence), which is based on
// github.com/sb2nov/resume (MIT licence). The macros are rewritten so long text
// wraps instead of running off the page, and the fonts are set up for ATS reading.

import type { Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, bullets, contactParts, entryParts, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';

const underline = (t: string) => `\\underline{${t}}`;

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% Classic design.
%% Based on "Jake's Resume" by Jake Gutierrez (MIT licence),
%% which is based on github.com/sb2nov/resume (MIT licence).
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

% ---- Classic look ----
\titleformat{\section}{\scshape\raggedright\large}{}{0em}{}[\titlerule]
\renewcommand{\labelitemi}{$\vcenter{\hbox{\tiny$\bullet$}}$}
\newcommand{\tllentry}[4]{%
  \tllrow{\textbf{#1}}{#2}%
  \if\relax\detokenize{#3#4}\relax\else\tllrow{\textit{\small #3}}{\textit{\small #4}}\fi}
\newcommand{\tllproject}[3]{%
  \tllrow{\small\textbf{#1}\if\relax\detokenize{#2}\relax\else\ $|$ \emph{#2}\fi}{\small #3}}`;
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const lines: string[] = ['\\begin{center}'];
  lines.push(`  {\\Huge\\scshape ${tex(basics.name.trim() || 'Your Name', warnings)}}\\par`);
  if (basics.headline.trim()) {
    lines.push(`  \\vspace{2pt}{\\normalsize ${tex(basics.headline.trim(), warnings)}}\\par`);
  }
  const contact = contactParts(basics, warnings, underline);
  if (contact.length) {
    lines.push(`  \\vspace{3pt}{\\small ${contact.join(' $|$ ')}}\\par`);
  }
  lines.push('\\end{center}');
  return lines.join('\n');
}

function section(sec: Section, warnings: Warnings): string {
  const out: string[] = [`\\section{${tex(sec.title.trim(), warnings)}}`];
  switch (sec.kind) {
    case 'summary': {
      out.push('\\begin{tllblock}\\small', paragraphs(sec.text, warnings).join('\\par\\vspace{3pt}\n'), '\\end{tllblock}');
      break;
    }
    case 'entries': {
      out.push('\\begin{tllblock}');
      const items = sec.items.filter(e => (e.title + e.subtitle + e.bullets.join('')).trim());
      items.forEach((entry, i) => {
        if (i > 0) out.push('\\vspace{\\tllentrygap}');
        const p = entryParts(sec, entry, warnings);
        if (sec.variant === 'projects') {
          out.push(`\\tllproject{${p.title}}{${p.subtitle}}{${p.right1}}`);
        } else {
          out.push(`\\tllentry{${p.title}}{${p.right1}}{${p.subtitle}}{${p.right2}}`);
        }
        const b = bullets(entry.bullets, warnings, underline);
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
          .join('\\par\\vspace{1.5pt}\n'),
      );
      out.push('\\end{tllblock}');
      break;
    }
    case 'list': {
      out.push('\\begin{tllblock}', bullets(sec.items, warnings, underline), '\\end{tllblock}');
      break;
    }
  }
  return out.join('\n');
}

export function renderClassic(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 5, itemSep: 1.5, topSep: 2.5, bulletIndent: '1.4em', indent: '0.15in' }),
    `\\titlespacing*{\\section}{0pt}{${num(9 * s)}pt}{${num(5 * s)}pt}`,
    pdfInfo(resume.basics),
    header(resume, warnings),
    ...visibleSections(resume.sections).map(sec => section(sec, warnings)),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
