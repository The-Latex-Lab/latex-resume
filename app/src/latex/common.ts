// SPDX-License-Identifier: AGPL-3.0-only

import type { Basics, Entry, EntriesSection, ResumeMeta, Section } from '../model/types.ts';
import type { Warnings } from './escape.ts';
import { displayUrl, href, num, pdfString, rich, tex } from './escape.ts';

/** Preamble macros. No user text here, so the engine can cache the compiled preamble. */
export const CORE_MACROS = String.raw`
% ---- shared building blocks (TheLaTeXLab resume core) ----
\newlength{\tllrightw}
\newlength{\tllleftw}
\newlength{\tllindent}
\newlength{\tllentrygap}
\newlength{\tllitemsep}
\newlength{\tlltopsep}
\newlength{\tllbulletindent}
% A row with a left part and a right part. The left part wraps when it is long.
\newcommand{\tllrow}[2]{%
  \settowidth{\tllrightw}{#2}%
  \setlength{\tllleftw}{\dimexpr\linewidth-\tllrightw-1.5em\relax}%
  \noindent\parbox[t]{\tllleftw}{\raggedright\leavevmode #1\strut}\hfill
  \parbox[t]{\tllrightw}{\raggedleft\leavevmode #2\strut}\par\nopagebreak[3]}
% A block of content, indented by \tllindent.
\newenvironment{tllblock}{%
  \begin{list}{}{\setlength{\leftmargin}{\tllindent}\setlength{\rightmargin}{0pt}%
    \setlength{\topsep}{0pt}\setlength{\partopsep}{0pt}\setlength{\parsep}{0pt}%
    \setlength{\itemsep}{0pt}\setlength{\listparindent}{0pt}\setlength{\itemindent}{0pt}%
    \setlength{\labelwidth}{0pt}\setlength{\labelsep}{0pt}}\item\relax}{\end{list}}
% Bullet points under an entry.
\newenvironment{tllbullets}{%
  \begin{itemize}[leftmargin=\tllbulletindent, labelsep=0.5em, itemsep=\tllitemsep,
    parsep=0pt, topsep=\tlltopsep, partopsep=0pt]\small}{\end{itemize}}
`.trim();

/** Makes extracted PDF text real Unicode, which is what ATS parsers read. */
export const ATS_SETUP = String.raw`
% Make the text in the PDF readable by software (ATS): real Unicode for every glyph.
\input{glyphtounicode}
\pdfgentounicode=1
`.trim();

export function paperOption(meta: ResumeMeta): string {
  return meta.paper === 'a4' ? 'a4paper' : 'letterpaper';
}

export function bodySetup(meta: ResumeMeta, base: { entryGap: number; itemSep: number; topSep: number; bulletIndent: string; indent: string }): string {
  const s = meta.spacing;
  return [
    `\\newgeometry{margin=${num(meta.margin)}in}`,
    `\\setlength{\\tllindent}{${base.indent}}`,
    `\\setlength{\\tllentrygap}{${num(base.entryGap * s)}pt}`,
    `\\setlength{\\tllitemsep}{${num(base.itemSep * s)}pt}`,
    `\\setlength{\\tlltopsep}{${num(base.topSep * s)}pt}`,
    `\\setlength{\\tllbulletindent}{${base.bulletIndent}}`,
  ].join('\n');
}

export function pdfInfo(basics: Basics, docName = 'Resume'): string {
  const name = pdfString(basics.name) || docName;
  return `\\hypersetup{pdftitle={${name} - ${docName}}, pdfauthor={${name}}}`;
}

export function contactParts(basics: Basics, warnings: Warnings, linkStyle: (t: string) => string): string[] {
  const parts: string[] = [];
  if (basics.phone.trim()) parts.push(tex(basics.phone.trim(), warnings));
  if (basics.email.trim()) parts.push(href('mailto:' + basics.email.trim(), linkStyle(tex(basics.email.trim(), warnings))));
  if (basics.location.trim()) parts.push(tex(basics.location.trim(), warnings));
  for (const link of basics.links) {
    if (!link.url.trim()) continue;
    const label = link.label.trim() || displayUrl(link.url);
    parts.push(href(link.url, linkStyle(tex(label, warnings))));
  }
  // Each item stays on one line; a long contact line breaks only between items.
  return parts.map(part => `\\mbox{${part}}`);
}

export interface EntryParts {
  title: string;
  right1: string;
  subtitle: string;
  right2: string;
}

export function entryParts(section: EntriesSection, entry: Entry, warnings: Warnings): EntryParts {
  const title = rich(entry.title.trim(), warnings);
  const subtitle = rich(entry.subtitle.trim(), warnings);
  const date = tex(entry.date.trim(), warnings);
  const location = tex(entry.location.trim(), warnings);
  if (section.variant === 'education') {
    return { title, right1: location, subtitle, right2: date };
  }
  return { title, right1: date, subtitle, right2: location };
}

export function bullets(items: string[], warnings: Warnings, linkStyle?: (t: string) => string): string {
  const lines = items.map(b => b.trim()).filter(Boolean);
  if (!lines.length) return '';
  // "\item [x]" would make "x" the item's own label in place of the bullet: a leading "[" is braced.
  const item = (b: string) => {
    const body = rich(b, warnings, linkStyle);
    return `  \\item ${body.startsWith('[') ? `{[}${body.slice(1)}` : body}`;
  };
  return ['\\begin{tllbullets}', ...lines.map(item), '\\end{tllbullets}'].join('\n');
}

export function visibleSections(sections: Section[]): Section[] {
  return sections.filter(s => s.visible && sectionHasContent(s));
}

function sectionHasContent(section: Section): boolean {
  switch (section.kind) {
    case 'summary':
      return section.text.trim().length > 0;
    case 'entries':
      return section.items.some(e => (e.title + e.subtitle + e.bullets.join('')).trim().length > 0);
    case 'skills':
      return section.groups.some(g => (g.label + g.items).trim().length > 0);
    case 'list':
      return section.items.some(i => i.trim().length > 0);
  }
}

export function paragraphs(text: string, warnings: Warnings): string[] {
  return text
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => rich(p, warnings));
}
