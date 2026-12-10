// SPDX-License-Identifier: AGPL-3.0-only
// The Help button next to Download PDF: a small panel with our email address, so people can
// write to us about a problem, a question or a feature they would like.

import { useEffect, useRef, useState } from 'preact/hooks';
import { trackOnce } from '../analytics.ts';
import { IconCheck, IconCopy, IconHelp } from './icons.tsx';

export const HELP_EMAIL = 'help@thelatexlab.com';
// The subject says where the message comes from.
const MAILTO = `mailto:${HELP_EMAIL}?subject=${encodeURIComponent('LaTeX resume builder')}`;

export function Help() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const link = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    link.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    // Tabbing past the panel closes it, as a click outside does.
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && wrap.current && !wrap.current.contains(next)) setOpen(false);
    };
    const box = wrap.current;
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    box?.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      box?.removeEventListener('focusout', onFocusOut);
    };
  }, [open]);

  const toggle = () => {
    setOpen(o => !o);
    setCopied(false);
    if (!open) trackOnce('resume_help_open');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(HELP_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // No clipboard (an older browser, or permission refused): select the address so it can be copied by hand.
      const range = document.createRange();
      if (link.current) {
        range.selectNodeContents(link.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
  };

  return (
    <div class="menu menu--end help" ref={wrap}>
      <button
        ref={button}
        type="button"
        class={'btn btn--gray help__btn' + (open ? ' is-active' : '')}
        aria-expanded={open}
        aria-controls={open ? 'tll-help' : undefined}
        onClick={toggle}
      >
        <IconHelp size={18} />
        <span class="help__word">Help</span>
      </button>
      {open ? (
        <div class="popover help__panel" id="tll-help" role="dialog" aria-labelledby="tll-help-title">
          <p class="help__title" id="tll-help-title">Write to us</p>
          <p class="help__text">Email us about a problem, a question or a feature you would like.</p>
          <div class="help__row">
            <a ref={link} class="help__email" href={MAILTO}>{HELP_EMAIL}</a>
            <button type="button" class="btn btn--gray btn--sm help__copy" onClick={copy}>
              {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
              <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
