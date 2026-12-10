// SPDX-License-Identifier: AGPL-3.0-only
// Layer 2 of the editor: how the resume looks. Template, paper, type size, margins, spacing, colour.

import type { FontSize, Paper, Resume } from '../model/types.ts';
import { DEFAULT_META } from '../model/presets.ts';
import { DESIGNS, getDesign } from '../latex/render.ts';
import { Segmented, Slider } from './fields.tsx';
import { IconCheck, IconFit, IconReset } from './icons.tsx';
import { preview } from '../config.ts';
import { track, trackOnce } from '../analytics.ts';

type Update = (change: (draft: Resume) => void) => void;

interface Props {
  resume: Resume;
  update: Update;
  onFit: () => void;
  fitting: boolean;
}

/** Which settings people touch: once per setting per page load, as a slider fires on every step. */
const setting = (name: 'paper' | 'font_size' | 'margin' | 'spacing' | 'accent') => trackOnce('resume_setting_change', { setting: name }, `setting:${name}`);

const ACCENTS: Array<{ value: string; name: string }> = [
  { value: '2354FF', name: 'Royal blue' },
  { value: '141413', name: 'Black' },
  { value: '0F766E', name: 'Teal' },
  { value: '9F1239', name: 'Burgundy' },
  { value: '166534', name: 'Forest green' },
  { value: 'B45309', name: 'Amber' },
];

export function DesignPanel({ resume, update, onFit, fitting }: Props) {
  const { meta } = resume;
  const design = getDesign(meta.design);
  const layoutChanged = meta.fontSize !== DEFAULT_META.fontSize || meta.margin !== DEFAULT_META.margin || meta.spacing !== DEFAULT_META.spacing;

  return (
    <div class="panel-body">
      <section class="sheet">
        <h3 class="sheet__title">Template</h3>
        <div class="templates" role="radiogroup" aria-label="Template">
          {DESIGNS.map(d => {
            const selected = d.id === meta.design;
            return (
              <button type="button" role="radio" key={d.id} class={'template' + (selected ? ' is-selected' : '')} aria-checked={selected} onClick={() => {
                if (d.id !== meta.design) track('resume_design_change', { design: d.id });
                update(r => { r.meta.design = d.id; });
              }}>
                <span class="template__frame">
                  <img class="template__thumb" src={preview(`thumb-${d.id}`)} alt="" width="120" height="155" loading="lazy" />
                  {selected ? <span class="template__check" aria-hidden="true"><IconCheck size={13} /></span> : null}
                </span>
                <span class="template__name">{d.name}</span>
              </button>
            );
          })}
        </div>
        <p class="sheet__text">{design.blurb}</p>
        <div class="chips">
          <span class="chip">ATS friendly</span>
          <span class="chip">{design.layout ?? 'One column'}</span>
          <span class="chip">Typeset in LaTeX</span>
        </div>
        <p class="sheet__foot">
          Your content stays as it is. Only the look changes. {design.credit ? design.credit + ' ' : ''}More templates are on the way.
        </p>
      </section>

      <section class="sheet">
        <h3 class="sheet__title">Page</h3>
        <Segmented<Paper> label="Paper size" value={meta.paper} options={[{ value: 'letter', label: 'US Letter' }, { value: 'a4', label: 'A4' }]} onChange={v => { setting('paper'); update(r => { r.meta.paper = v; }); }} />
        <Slider label="Margins" value={meta.margin} min={0.35} max={1} step={0.05} format={v => `${v.toFixed(2)} in`} onChange={v => { setting('margin'); update(r => { r.meta.margin = v; }); }} />
      </section>

      <section class="sheet">
        <h3 class="sheet__title">Text</h3>
        <Segmented<FontSize> label="Type size" value={meta.fontSize} options={[{ value: 10, label: '10 pt' }, { value: 11, label: '11 pt' }, { value: 12, label: '12 pt' }]} onChange={v => { setting('font_size'); update(r => { r.meta.fontSize = v; }); }} />
        <Slider label="Spacing" value={meta.spacing} min={0.8} max={1.25} step={0.05} format={v => (v < 0.97 ? 'Tighter' : v > 1.03 ? 'Looser' : 'Normal')} onChange={v => { setting('spacing'); update(r => { r.meta.spacing = v; }); }} />
      </section>

      {design.hasAccent ? (
        <section class="sheet">
          <h3 class="sheet__title">Colour</h3>
          <div class="swatches" role="radiogroup" aria-label="Accent colour">
            {ACCENTS.map(a => {
              const selected = meta.accent.toUpperCase() === a.value;
              return (
                <button type="button" role="radio" key={a.value} class={'swatch' + (selected ? ' is-selected' : '')} style={`--swatch:#${a.value}`} aria-label={a.name} aria-checked={selected} title={a.name} onClick={() => { setting('accent'); update(r => { r.meta.accent = a.value; }); }}>
                  {selected ? <IconCheck size={14} /> : null}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <div class="panel-actions">
        <button type="button" class="btn btn--tinted btn--block" onClick={onFit} disabled={fitting}>
          <IconFit /> {fitting ? 'Fitting...' : 'Fit to one page'}
        </button>
        {layoutChanged ? (
          <button type="button" class="text-btn text-btn--center" onClick={() => update(r => { r.meta = { ...DEFAULT_META, design: r.meta.design, paper: r.meta.paper, accent: r.meta.accent }; })}>
            <IconReset /> Reset size, margins and spacing
          </button>
        ) : null}
      </div>
    </div>
  );
}
