// SPDX-License-Identifier: AGPL-3.0-only
// The controls the editor is built from. Each one has a visible label or an
// accessible name, works with the keyboard, and respects reduced motion (see editor.css).

import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';

interface TextProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'email' | 'tel' | 'url';
  hint?: string;
  autocomplete?: string;
}

export function TextField({ label, value, onChange, placeholder, type = 'text', hint, autocomplete = 'off' }: TextProps) {
  const id = useId();
  return (
    <div class="field">
      <label class="field__label" for={id}>{label}</label>
      <input
        id={id}
        class="field__input"
        // The JSX types want one exact input type per element; all four of ours behave as text boxes.
        type={type as 'text'}
        value={value}
        placeholder={placeholder}
        autocomplete={autocomplete}
        spellcheck={type === 'text'}
        onInput={e => onChange((e.currentTarget as HTMLInputElement).value)}
      />
      {hint ? <p class="field__hint">{hint}</p> : null}
    </div>
  );
}

interface AreaProps extends TextProps {
  rows?: number;
}

export function TextArea({ label, value, onChange, placeholder, hint, rows = 4 }: AreaProps) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);

  // Grow with the text, so nothing hides behind a scrollbar. Re-measured when the width changes.
  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    const fit = () => {
      area.style.height = 'auto';
      area.style.height = `${area.scrollHeight + 2}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div class="field">
      <label class="field__label" for={id}>{label}</label>
      <textarea
        ref={ref}
        id={id}
        class="field__input field__input--area"
        rows={rows}
        value={value}
        placeholder={placeholder}
        onInput={e => onChange((e.currentTarget as HTMLTextAreaElement).value)}
      />
      {hint ? <p class="field__hint field__hint--focus">{hint}</p> : null}
    </div>
  );
}

interface IconButtonProps {
  label: string;
  onClick: () => void;
  children: ComponentChildren;
  disabled?: boolean;
}

/** A round button with only an icon. The label is read by screen readers and shown on hover. */
export function IconButton({ label, onClick, children, disabled }: IconButtonProps) {
  return (
    <button type="button" class="icon-btn" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  /** Hide the text label when the surroundings already say what this is. */
  hideLabel?: boolean;
  size?: 'regular' | 'large';
}

/** One choice out of a few, with a thumb that slides to the selected one. */
export function Segmented<T extends string | number>({ label, value, options, onChange, hideLabel, size = 'regular' }: SegmentedProps<T>) {
  const index = Math.max(0, options.findIndex(o => o.value === value));
  const control = (
    <div
      class={'seg' + (size === 'large' ? ' seg--large' : '')}
      role="radiogroup"
      aria-label={label}
      style={`--seg-count:${options.length};--seg-index:${index}`}
      onKeyDown={e => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = (index + step + options.length) % options.length;
        onChange(options[next].value);
        // The focus moves with the choice, so it never stays on a button that is no longer chosen.
        (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
      }}
    >
      <span class="seg__thumb" aria-hidden="true" />
      {options.map((o, i) => (
        <button type="button" role="radio" key={String(o.value)} class={'seg__item' + (i === index ? ' is-selected' : '')} aria-checked={i === index} tabIndex={i === index ? 0 : -1} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
  if (hideLabel) return control;
  return (
    <div class="field">
      <span class="field__label">{label}</span>
      {control}
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step, format, onChange }: SliderProps) {
  const id = useId();
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <div class="field">
      <div class="field__row">
        <label class="field__label" for={id}>{label}</label>
        <span class="field__value">{format(value)}</span>
      </div>
      <input id={id} class="slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={format(value)} style={`--pct:${percent}%`} onInput={e => onChange(Number((e.currentTarget as HTMLInputElement).value))} />
    </div>
  );
}

export interface MenuItem {
  key: string;
  label?: string;
  hint?: string;
  icon?: ComponentChildren;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** A thin line instead of an item. */
  divider?: boolean;
}

interface MenuProps {
  /** Accessible name of the button that opens the menu. */
  label: string;
  trigger: ComponentChildren;
  triggerClass?: string;
  items: MenuItem[];
  align?: 'start' | 'end';
  width?: number;
}

/** A button that opens a small popover of actions. Closes on Escape, on a click elsewhere, and after a choice. */
export function Menu({ label, trigger, triggerClass = 'icon-btn', items, align = 'end', width }: MenuProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const itemsIn = () => Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
    // The keyboard starts on the first choice, as in any menu.
    itemsIn()[0]?.focus();
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const list = itemsIn();
        const at = list.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
        list[next]?.focus();
      } else if (e.key === 'Tab') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div class={'menu menu--' + align} ref={wrap}>
      <button ref={button} type="button" class={triggerClass + (open ? ' is-active' : '')} aria-label={label} title={triggerClass === 'icon-btn' ? label : undefined} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        {trigger}
      </button>
      {open ? (
        <div class="popover" role="menu" aria-label={label} style={width ? `width:${width}px` : undefined}>
          {items.map(item =>
            item.divider ? (
              <div class="popover__divider" role="separator" key={item.key} />
            ) : (
              <button
                type="button"
                role="menuitem"
                key={item.key}
                class={'popover__item' + (item.danger ? ' is-danger' : '')}
                disabled={item.disabled}
                onClick={() => {
                  // Back to the menu's button before the choice runs: the item is about to disappear,
                  // and a dialog the choice opens gives the focus back to where it was.
                  button.current?.focus();
                  setOpen(false);
                  item.onSelect?.();
                }}
              >
                {item.icon ? <span class="popover__icon">{item.icon}</span> : null}
                <span class="popover__text">
                  <span class="popover__label">{item.label}</span>
                  {item.hint ? <span class="popover__hint">{item.hint}</span> : null}
                </span>
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  /** The safe choice. Escape and a click outside mean the same thing. */
  cancelLabel?: string;
  danger?: boolean;
  /** Make the safe choice the blue button, for a question where it is the likely answer. */
  preferCancel?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A small alert that asks before something is replaced. Escape and a click outside both cancel. */
export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel = 'Cancel', danger, preferCancel, onConfirm, onCancel }: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      class="alert"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={e => {
        e.preventDefault();
        onCancel();
      }}
      onClick={e => {
        if (e.target === ref.current) onCancel();
      }}
    >
      <div class="alert__body">
        <h2 class="alert__title" id={titleId}>{title}</h2>
        <p class="alert__message" id={messageId}>{message}</p>
      </div>
      <div class="alert__actions">
        <button type="button" class={'btn ' + (preferCancel ? 'btn--primary' : 'btn--gray')} onClick={onCancel}>{cancelLabel}</button>
        <button type="button" class={'btn ' + (danger ? 'btn--danger' : preferCancel ? 'btn--gray' : 'btn--primary')} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}

/** True once `on` has stayed true for `delay` ms. Used to let an opening animation finish
 *  before popovers inside are allowed to spill outside their container. */
export function useSettled(on: boolean, delay = 380): boolean {
  const [settled, setSettled] = useState(on);
  useEffect(() => {
    if (!on) {
      setSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), delay);
    return () => window.clearTimeout(timer);
  }, [on, delay]);
  return settled;
}
