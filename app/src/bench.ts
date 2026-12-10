// SPDX-License-Identifier: AGPL-3.0-only
// Speed test for the in-browser engine. Open /bench.html and read the numbers,
// or let qa/measure.mjs drive it. Results are also left on window.__bench.

import { TexEngine } from './engine/engine.ts';
import { PRESETS, cloneResume } from './model/presets.ts';
import { renderResume } from './latex/render.ts';
import { DESIGN_IDS } from './model/types.ts';
import type { DesignId } from './model/types.ts';

interface Row {
  step: string;
  ms: number;
  ok: boolean;
  bytes?: number;
  note?: string;
}

/** The first PDF of each design, kept so a test can save it and inspect its text and fonts. */
const pdfs: Record<string, string> = {};
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const out = document.getElementById('out') as HTMLPreElement;
const rows: Row[] = [];
const show = () => {
  out.textContent = rows.map(r => `${r.ok ? 'ok  ' : 'FAIL'} ${String(r.ms).padStart(7)} ms  ${r.step}${r.bytes ? `  (${Math.round(r.bytes / 1024)} KB pdf)` : ''}${r.note ? '  ' + r.note : ''}`).join('\n');
};

async function main() {
  const engine = new TexEngine();
  const stages: string[] = [];
  engine.onProgress((stage, detail) => stages.push(`${Math.round(performance.now())}:${stage}:${detail}`));

  let t0 = performance.now();
  try {
    await engine.start();
    rows.push({ step: 'engine start (download + boot)', ms: Math.round(performance.now() - t0), ok: true });
  } catch (err) {
    rows.push({ step: 'engine start', ms: Math.round(performance.now() - t0), ok: false, note: String(err) });
    show();
    (window as any).__bench = { done: true, rows, stages };
    return;
  }
  show();

  const edits = (design: DesignId) => {
    const resume = cloneResume(PRESETS[0].resume);
    resume.meta.design = design;
    return resume;
  };

  // Every design, so a new one is measured without a change here.
  for (const design of DESIGN_IDS) {
    const resume = edits(design);
    let r = await engine.compile(renderResume(resume).tex);
    rows.push({ step: `${design}: first compile`, ms: r.ms, ok: r.ok, bytes: r.pdf?.length, note: r.error });
    if (r.pdf) pdfs[design] = toBase64(r.pdf);
    show();
    // Six small edits, like someone typing in a bullet point.
    for (let i = 1; i <= 6; i++) {
      const section = resume.sections.find(s => s.id === 'experience');
      if (section && section.kind === 'entries') section.items[0].bullets[0] += ` edit${i}`;
      r = await engine.compile(renderResume(resume).tex);
      rows.push({ step: `${design}: recompile after edit ${i}`, ms: r.ms, ok: r.ok, bytes: r.pdf?.length, note: r.error });
      show();
    }
    // A layout change that stays in the body (margin and spacing).
    resume.meta.margin = 0.6;
    resume.meta.spacing = 0.9;
    r = await engine.compile(renderResume(resume).tex);
    rows.push({ step: `${design}: recompile after margin + spacing change`, ms: r.ms, ok: r.ok, note: r.error });
    // A change that touches the preamble (font size).
    resume.meta.fontSize = 10;
    r = await engine.compile(renderResume(resume).tex);
    rows.push({ step: `${design}: recompile after font size change (new preamble)`, ms: r.ms, ok: r.ok, note: r.error });
    r = await engine.compile(renderResume(resume).tex.replace('Maya', 'Mayaa'));
    rows.push({ step: `${design}: recompile after edit at the new font size`, ms: r.ms, ok: r.ok, note: r.error });
    show();
  }

  const recompiles = rows.filter(r => /recompile after edit \d/.test(r.step) && r.ok).map(r => r.ms).sort((a, b) => a - b);
  const median = recompiles.length ? recompiles[Math.floor(recompiles.length / 2)] : 0;
  rows.push({ step: 'MEDIAN recompile after a small edit', ms: median, ok: recompiles.length > 0 });
  show();
  (window as any).__bench = { done: true, rows, stages, median, pdfs, isolated: self.crossOriginIsolated, cores: navigator.hardwareConcurrency };
}

void main();
