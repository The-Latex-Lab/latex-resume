// SPDX-License-Identifier: AGPL-3.0-only
// Writes templates/<id>/ (resume.tex, preview.webp, README.md) and the README gallery. These are the
// files people copy into Overleaf or their own TeX install. They are MIT (templates/LICENSE).
//
//   npm run templates
//
// The .tex files come from the same designs and examples the editor uses, so they cannot
// drift from the builder. The pictures are copied from public/previews/ (npm run previews
// remakes them; that needs TeX Live, poppler and cwebp).

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloneResume, getPreset } from '../src/model/presets.ts';
import { TEMPLATES } from '../src/model/templates.ts';
import { getDesign, renderResume } from '../src/latex/render.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const out = join(root, 'templates');
const previews = join(here, '..', 'public', 'previews');

const BEGIN = '<!-- templates:begin -->';
const END = '<!-- templates:end -->';

const rows: string[] = [];
for (const t of TEMPLATES) {
  const example = t.presets[0];
  const credit = getDesign(t.design).credit;
  const resume = cloneResume(getPreset(example).resume);
  resume.meta.design = t.design;
  const { tex } = renderResume(resume);
  const dir = join(out, t.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const header = [
    `% ${t.name}`,
    '% From the LaTeX resume builder by TheLaTeXLab: https://github.com/The-Latex-Lab/latex-resume',
    `% Edit it online, no LaTeX needed: https://thelatexlab.com/latex-resume/${t.id}/`,
    ...(credit ? [`% ${credit}`] : []),
    '% SPDX-License-Identifier: MIT (see templates/LICENSE). The example person is made up.',
    '% Compile with pdflatex.',
    '',
  ].join('\n');
  writeFileSync(join(dir, 'resume.tex'), header + tex);
  const picture = join(previews, `${t.design}-${example}.webp`);
  if (!existsSync(picture)) throw new Error(`No picture ${picture}. Run npm run previews first.`);
  copyFileSync(picture, join(dir, 'preview.webp'));
  writeFileSync(join(dir, 'README.md'), [
    `# ${t.name}`,
    '',
    `![${t.name}, first page](preview.webp)`,
    '',
    `${t.blurb}${credit ? ` ${credit}` : ''}`,
    '',
    '`resume.tex` is the complete file with a made-up example person. Replace the text with yours and compile it with pdflatex, on Overleaf or with TeX Live or MiKTeX.',
    '',
    `- Edit it in the browser without writing LaTeX: [${t.name} on thelatexlab.com](https://thelatexlab.com/latex-resume/${t.id}/)`,
    '- All templates: [LaTeX resume templates](https://thelatexlab.com/latex-resume/)',
    '- See what changed between two versions of your resume: [LaTeXdiff online](https://thelatexlab.com/latexdiff-online/)',
    '- Compile errors you can\'t fix: [LaTeX error fixing](https://thelatexlab.com/fix-latex-errors/)',
    '',
    'MIT licence, see [../LICENSE](../LICENSE).',
    '',
  ].join('\n'));
  rows.push(`| [${t.name}](templates/${t.id}/) | ${t.blurb}${t.credit ? ` ${t.credit}` : ''} | [Edit online](https://thelatexlab.com/latex-resume/${t.id}/) |`);
}

// The gallery in the top README: one picture per template, three to a row.
const cells = TEMPLATES.map(t => `<td align="center" valign="top" width="33%"><a href="templates/${t.id}/"><img src="templates/${t.id}/preview.webp" alt="${t.name}, first page" width="240"></a><br><b>${t.short}</b></td>`);
const gallery: string[] = ['<table>'];
for (let i = 0; i < cells.length; i += 3) gallery.push(`<tr>${cells.slice(i, i + 3).join('')}</tr>`);
gallery.push('</table>', '', '| Template | What it is | |', '|---|---|---|', ...rows);

const readmePath = join(root, 'README.md');
const readme = readFileSync(readmePath, 'utf8');
const a = readme.indexOf(BEGIN);
const b = readme.indexOf(END);
if (a < 0 || b < a) throw new Error(`README.md needs the markers ${BEGIN} and ${END}`);
writeFileSync(readmePath, readme.slice(0, a + BEGIN.length) + '\n' + gallery.join('\n') + '\n' + readme.slice(b));
console.log(`Wrote ${TEMPLATES.length} templates to templates/ and the gallery in README.md.`);
