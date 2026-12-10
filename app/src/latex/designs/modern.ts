// SPDX-License-Identifier: MIT
// Modern: TheLaTeXLab's own single-column design. Sans-serif, name on the left,
// one accent colour for the section headings. Single column so software reads it in order.

import type { Resume, RenderResult, Section } from '../../model/types.ts';
import type { Warnings } from '../escape.ts';
import { collectWarnings, num, rich, tex } from '../escape.ts';
import { ATS_SETUP, CORE_MACROS, bodySetup, bullets, contactParts, entryParts, paperOption, paragraphs, pdfInfo, visibleSections } from '../common.ts';

const plain = (t: string) => t;

function preamble(resume: Resume): string {
  const { meta } = resume;
  return String.raw`%% Modern design by TheLaTeXLab.
%% Made with the LaTeX resume tools at https://thelatexlab.com/latex-resume/
\documentclass[${paperOption(meta)},${meta.fontSize}pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\renewcommand{\familydefault}{\sfdefault}
\usepackage[${paperOption(meta)},margin=0.6in]{geometry}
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
\definecolor{tllaccent}{HTML}{2354FF}
\definecolor{tllmuted}{HTML}{5C5B56}
\definecolor{tllrule}{HTML}{D4CCBD}
${CORE_MACROS}

% ---- Modern look ----
\titleformat{\section}{\normalsize\bfseries\color{tllaccent}}{}{0em}{\MakeUppercase}[{\color{tllrule}\titlerule[0.5pt]}]
\renewcommand{\labelitemi}{\raisebox{0.2ex}{\tiny\textbullet}}
\newcommand{\tllentry}[4]{%
  \tllrow{\textbf{#1}}{{\small\color{tllmuted}#2}}%
  \if\relax\detokenize{#3#4}\relax\else\tllrow{{\small #3}}{{\small\color{tllmuted}#4}}\fi}
\newcommand{\tllproject}[3]{%
  \tllrow{\textbf{#1}\if\relax\detokenize{#2}\relax\else{\small\color{tllmuted}\enspace #2}\fi}{{\small\color{tllmuted}#3}}}`;
}

function header(resume: Resume, warnings: Warnings): string {
  const { basics } = resume;
  const lines: string[] = [];
  lines.push(`\\noindent{\\fontsize{24}{28}\\selectfont\\bfseries ${tex(basics.name.trim() || 'Your Name', warnings)}}\\par`);
  if (basics.headline.trim()) {
    lines.push(`\\vspace{3pt}\\noindent{\\large\\color{tllaccent}${tex(basics.headline.trim(), warnings)}}\\par`);
  }
  const contact = contactParts(basics, warnings, plain);
  if (contact.length) {
    lines.push(`\\vspace{5pt}\\noindent{\\small\\color{tllmuted}${contact.join('\\enspace\\textperiodcentered\\hspace{0.5em}')}}\\par`);
  }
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
          .map(g => (g.label.trim() ? `\\textbf{${tex(g.label.trim(), warnings)}}\\enspace ` : '') + rich(g.items.trim(), warnings))
          .join('\\par\\vspace{2pt}\n'),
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

export function renderModern(resume: Resume): RenderResult {
  const { warnings, list } = collectWarnings();
  const s = resume.meta.spacing;
  const accent = /^[0-9a-fA-F]{6}$/.test(resume.meta.accent) ? resume.meta.accent.toUpperCase() : '2354FF';
  const body = [
    '\\begin{document}',
    bodySetup(resume.meta, { entryGap: 6, itemSep: 1.5, topSep: 3, bulletIndent: '1.2em', indent: '0pt' }),
    `\\definecolor{tllaccent}{HTML}{${accent}}`,
    `\\titlespacing*{\\section}{0pt}{${num(11 * s)}pt}{${num(6 * s)}pt}`,
    pdfInfo(resume.basics),
    header(resume, warnings),
    ...visibleSections(resume.sections).map(sec => section(sec, warnings)),
    '\\end{document}',
  ].join('\n\n');
  return { tex: preamble(resume) + '\n\n' + body + '\n', warnings: list };
}
