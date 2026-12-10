// SPDX-License-Identifier: AGPL-3.0-only
// Layer 3 of the editor: the LaTeX itself. Read it, copy it, or edit it directly.

import { useState } from 'preact/hooks';
import { IconCheck, IconCode, IconCopy } from './icons.tsx';
import { trackOnce } from '../analytics.ts';

/* Once per page load for each way of copying: someone copying piece after piece by hand would
   otherwise use up the page's event allowance (60) and their download would go uncounted
   (found 27 Nov 2026: one visitor copied 142 times in five visits). */
const trackCopy = (how: 'button' | 'keys') => trackOnce('resume_code_copy', { how }, `resume_code_copy:${how}`);

interface Props {
  /** The LaTeX made from the form. */
  generated: string;
  /** The hand-edited LaTeX, or null while the form is in charge. */
  code: string | null;
  onEdit: (code: string) => void;
  onStartEditing: () => void;
  onBackToForm: () => void;
}

export function CodePanel({ generated, code, onEdit, onStartEditing, onBackToForm }: Props) {
  const [copied, setCopied] = useState(false);
  const editing = code !== null;
  const source = editing ? code : generated;

  const copy = async () => {
    trackCopy('button');
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard not available: the text can still be selected by hand */
    }
  };

  return (
    <div class="panel-body panel-body--code">
      {editing ? (
        <div class="banner banner--accent">
          <div class="banner__text">
            <p class="banner__title">You are editing the LaTeX directly</p>
            <p>The preview follows this code. Your form version is kept as it was.</p>
          </div>
          <button type="button" class="btn btn--gray btn--sm" onClick={onBackToForm}>Back to the form</button>
        </div>
      ) : (
        <div class="banner">
          <div class="banner__text">
            <p class="banner__title">The LaTeX behind your resume</p>
            <p>It updates as you fill in the form. For full control, edit it here.</p>
          </div>
          <button type="button" class="btn btn--tinted btn--sm" onClick={onStartEditing}>
            <IconCode /> Edit the LaTeX
          </button>
        </div>
      )}

      <div class={'code' + (editing ? ' is-editing' : '')}>
        <div class="code__bar">
          <span class="code__name">resume.tex</span>
          <span class="code__state">{editing ? 'Editing' : 'Read only'}</span>
          <button type="button" class="text-btn" onClick={copy}>
            {copied ? <IconCheck /> : <IconCopy />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <textarea
          class="code__text"
          aria-label="LaTeX source of your resume"
          spellcheck={false}
          autocomplete="off"
          autocapitalize="off"
          wrap="off"
          readOnly={!editing}
          value={source}
          // Copying out of the box by hand counts the same as the Copy button.
          onCopy={() => trackCopy('keys')}
          onInput={e => onEdit((e.currentTarget as HTMLTextAreaElement).value)}
        />
      </div>
    </div>
  );
}
