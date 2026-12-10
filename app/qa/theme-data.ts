// SPDX-License-Identifier: AGPL-3.0-only
// Builds what the WordPress theme needs to show the templates, from the same designs
// and examples the editor uses, so the site cannot drift from the product:
//
//   theme/assets/resume/previews/<design>-<example>.webp       page 1 at 144 dpi (1224 px wide on US Letter, 1191 on A4)
//   theme/assets/resume/previews/<design>-<example>-640.webp   the same at 640 px
//   theme/assets/resume/previews/thumb-<design>.webp           small, for the editor's picker
//   theme/assets/resume/templates.json                         the named templates, the styles, the
//                                                              examples, the blank start, and one
//                                                              "render" per style and example (its
//                                                              picture name and ATS check results)
//
// Run with: npm run theme-data     (needs the local TeX install and poppler)
// The .tex files are compiled in a temporary folder and are not published.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLANK, PRESETS, cloneResume } from '../src/model/presets.ts';
import { TEMPLATES } from '../src/model/templates.ts';
import { DESIGNS, renderResume } from '../src/latex/render.ts';
import { texEnv } from './tex-env.ts';

// Stop before any work if a template points at something that does not exist: the site
// would otherwise link to a page or picture that is never made.
{
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const t of TEMPLATES) {
    if (seen.has(t.id)) problems.push(`two templates share the id "${t.id}"`);
    seen.add(t.id);
    if (!DESIGNS.some(d => d.id === t.design)) problems.push(`template "${t.id}" names the style "${t.design}", which does not exist`);
    for (const p of t.presets) if (!PRESETS.some(x => x.id === p)) problems.push(`template "${t.id}" names the example "${p}", which does not exist`);
  }
  if (problems.length) {
    console.error('Theme data not written:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'public');
const previews = join(outDir, 'previews');
rmSync(previews, { recursive: true, force: true });
mkdirSync(previews, { recursive: true });

// texEnv(): the engine folder's extra packages and fonts, as the browser has them.
const run = (cmd: string, args: string[], cwd: string) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: texEnv() });
const work = mkdtempSync(join(tmpdir(), 'tll-theme-data-'));

interface RenderRecord {
  design: string;
  example: string;
  image: string;
  /** The big picture's size in pixels (the 640 px one has the same shape). */
  width: number;
  height: number;
  pages: number;
  fonts: number;
  fontsOk: boolean;
  atsText: string;
}
const renders: RenderRecord[] = [];

for (const design of DESIGNS) {
  for (const preset of PRESETS) {
    const name = `${design.id}-${preset.id}`;
    const resume = cloneResume(preset.resume);
    resume.meta.design = design.id;
    const dir = join(work, name);
    mkdirSync(dir);
    writeFileSync(join(dir, 'resume.tex'), renderResume(resume).tex);
    run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'resume.tex'], dir);
    run('pdftoppm', ['-r', '144', '-png', '-singlefile', 'resume.pdf', 'page'], dir);
    // The picture's real size (A4 and US Letter differ), for the width and height the pages write.
    const png = readFileSync(join(dir, 'page.png'));
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    run('cwebp', ['-quiet', '-q', '82', '-m', '6', 'page.png', '-o', join(previews, `${name}.webp`)], dir);
    run('cwebp', ['-quiet', '-q', '80', '-m', '6', '-resize', '640', '0', 'page.png', '-o', join(previews, `${name}-640.webp`)], dir);
    const fontLines = run('pdffonts', ['resume.pdf'], dir).split('\n').slice(2).filter(l => l.trim());
    renders.push({
      design: design.id,
      example: preset.id,
      image: name,
      width,
      height,
      pages: Number(/Pages:\s+(\d+)/.exec(run('pdfinfo', ['resume.pdf'], dir))?.[1] ?? 1),
      fonts: fontLines.length,
      fontsOk: fontLines.length > 0 && fontLines.every(l => !/Type 3/.test(l) && /\byes\s+(yes|no)\s+yes\b/.test(l)),
      atsText: run('pdftotext', ['-enc', 'UTF-8', '-raw', 'resume.pdf', '-'], dir).trim(),
    });
  }
  const first = join(work, `${design.id}-${PRESETS[0].id}`);
  run('pdftoppm', ['-r', '44', '-png', '-singlefile', 'resume.pdf', 'thumb'], first);
  run('cwebp', ['-quiet', '-q', '80', '-m', '6', 'thumb.png', '-o', join(previews, `thumb-${design.id}.webp`)], first);
}
rmSync(work, { recursive: true, force: true });

const data = {
  note: 'Generated by app/qa/theme-data.ts. Do not edit by hand.',
  templates: TEMPLATES.map(t => ({ id: t.id, name: t.name, short: t.short, blurb: t.blurb, design: t.design, examples: t.presets, credit: t.credit ?? '' })),
  designs: DESIGNS.map(d => ({ id: d.id, name: d.name, blurb: d.blurb, credit: d.credit ?? '', layout: d.layout ?? 'One column', multiPage: !!d.multiPage, docName: d.docName ?? 'Resume' })),
  examples: PRESETS.map(p => ({ id: p.id, field: p.field, level: p.level, label: p.label, suits: p.suits, design: p.look })),
  blank: { id: BLANK.id, label: BLANK.label, field: BLANK.field, design: BLANK.look },
  renders,
};
writeFileSync(join(outDir, 'templates.json'), JSON.stringify(data, null, 2) + '\n');
console.log(`Theme data: ${TEMPLATES.length} templates, ${DESIGNS.length} styles, ${PRESETS.length} examples, ${renders.length} renders.`);
