// SPDX-License-Identifier: AGPL-3.0-only
// Usage events, sent two ways:
//  1. Google Analytics 4, through the site's own global gtag(). The site loads gtag on every
//     page and handles consent itself (Consent Mode). Where it is missing (the Local copy of the
//     site, the dev server, a blocker) nothing goes there.
//  2. Our own product log, in small batches to the site's own address, so
//     blockers and declined cookies do not hide the product numbers. Only where the page sets
//     a statsUrl. No cookies: a random id per visit lives only in memory; a random id per
//     browser (to count people who come back) is kept only where the cookie banner allows
//     analytics, and is removed when it does not.
//
// No resume content is ever sent: the only values that pass are short strings (40 characters
// at most), finite numbers and booleans, and callers only ever pass ids and fixed labels.
// Nothing in this file may throw: counting must never break the editor.

export type EventValue = string | number | boolean;
export type EventParams = Record<string, unknown>;

/** A bug in a loop can never flood the account. */
const MAX_EVENTS = 60;
const MAX_ERRORS = 3;
const MAX_STRING = 40;

let sent = 0;
let errorsSent = 0;
const onceKeys = new Set<string>();
const errorKeys = new Set<string>();

/* Leaving the page. Safari stops a page's downloads and its engine as soon as another page is
   asked for, before "pagehide" fires, so the engine reported that it could not start, or that a
   PDF failed to build, for visitors who were only leaving: on staging every quick exit from the
   editor counted as an engine failure, and on Local a PDF in progress counted as a template bug,
   in Safari only (20 Nov 2026). Those two failures are therefore reported a few seconds later,
   and only if the page is still open: a page that has gone runs no timers. A crash is still
   reported at once (the visitor may reload from the recovery screen straight away). */
const DEFERRED: ReadonlySet<ErrorKind> = new Set<ErrorKind>(['engine_start', 'compile']);
const ENGINE_REPORT_DELAY = 4000;
let leaving = false;
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', () => {
    leaving = true;
  });
  addEventListener('pageshow', () => {
    leaving = false;
  });
}

interface Host {
  gtag?: unknown;
  /** Set by the browser tests only: every event is copied here as well. */
  __tllEvents?: unknown;
}

/** Keeps only short strings, finite numbers and booleans. Everything else is dropped. */
export function cleanParams(params: EventParams | undefined): Record<string, EventValue> {
  const out: Record<string, EventValue> = {};
  if (!params || typeof params !== 'object') return out;
  for (const key of Object.keys(params)) {
    if (!/^[a-z_]{1,40}$/.test(key)) continue;
    const value = params[key];
    if (typeof value === 'string' ? value.length <= MAX_STRING : typeof value === 'number' ? Number.isFinite(value) : typeof value === 'boolean') {
      out[key] = value as EventValue;
    }
  }
  return out;
}

/** Where our own log is, from the page's settings (theme page-latex-resume-editor.php), read when
 *  needed so this file also loads where there is no window (the checks in qa/). '' when off. */
function statsUrl(): string {
  try {
    const url = (window as unknown as { TLL_RESUME?: { statsUrl?: unknown } }).TLL_RESUME?.statsUrl;
    return typeof url === 'string' && /^(https?:\/\/|\/)/.test(url) ? url.replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
}

/** Sends one event to GA4 (when gtag is on the page) and to our own log (when switched on). Never throws. */
export function track(name: string, params?: EventParams): void {
  try {
    if (sent >= MAX_EVENTS || typeof window === 'undefined') return;
    if (!/^[a-z_]{1,40}$/.test(name)) return;
    const host = window as unknown as Host;
    const gtag = typeof host.gtag === 'function' ? (host.gtag as (...args: unknown[]) => void) : null;
    const list = Array.isArray(host.__tllEvents) ? (host.__tllEvents as unknown[]) : null;
    if (!gtag && !list && !statsUrl()) return;
    sent++;
    const clean = cleanParams(params);
    if (list) list.push({ name, params: clean });
    if (gtag) gtag('event', name, clean);
    enqueue(name, clean);
  } catch {
    /* counting must never break the page */
  }
}

/* ---------------------------------------------------------------- our own product log */

interface Queued {
  n: string;
  t: number;
  p: Record<string, EventValue>;
}

const opened = Date.now();
let queue: Queued[] = [];
let timer = 0;
let flushed = 0;
let visit = '';
let source: { ref: string; tpl: string } | null = null;

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The same test as the site's cookie banner (theme inc/consent.php): Europe by time zone, with the
 *  EU and EEA places whose zone is not Europe/* (Cyprus, Ceuta, the outermost regions, the Atlantic islands). */
function inEurope(): boolean {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return /^Europe\//.test(zone) || /^(Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe)|Arctic\/Longyearbyen|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|America\/(Cayenne|Guadeloupe|Martinique|St_Barthelemy|Marigot)|Indian\/(Reunion|Mayotte))$/.test(zone);
  } catch {
    return false;
  }
}

/** Analytics allowed: the visitor's choice in the banner (kept 6 months), or outside Europe, where there is no banner. */
function analyticsAllowed(): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem('tll_consent') || 'null') as { v?: string; t?: number } | null;
    if (stored && typeof stored.t === 'number' && stored.t > Date.now() - 15552e6) return stored.v === 'granted';
  } catch {
    /* no stored choice */
  }
  return !inEurope();
}

/** A random id for this browser, only where analytics is allowed; removed where it is not. */
function visitorId(): string | null {
  try {
    if (!analyticsAllowed()) {
      localStorage.removeItem('tll-stats-id');
      return null;
    }
    let id = localStorage.getItem('tll-stats-id');
    if (!id || !/^[A-Za-z0-9-]{8,40}$/.test(id)) {
      id = randomId();
      localStorage.setItem('tll-stats-id', id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Where this visit came from, as one word, plus the template page when it was one of ours. */
export function referrerSource(referrer: string, here: string): { ref: string; tpl: string } {
  try {
    if (!referrer) return { ref: 'direct', tpl: '' };
    const from = new URL(referrer);
    if (from.host === new URL(here).host) {
      if (from.pathname === '/latex-resume-builder/') return { ref: 'builder', tpl: '' };
      const m = /^\/latex-resume\/(?:([a-z0-9-]+)\/)?$/.exec(from.pathname);
      if (m && !m[1]) return { ref: 'gallery', tpl: '' };
      if (m && m[1] === 'editor') return { ref: 'editor', tpl: '' };
      if (m) return { ref: 'template', tpl: m[1] };
      return { ref: 'site', tpl: '' };
    }
    const host = from.host.toLowerCase();
    if (/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|you\.com)$/.test(host)) return { ref: 'ai', tpl: '' };
    if (/(^|\.)(google|bing|duckduckgo|yahoo|yandex|baidu|ecosia|startpage|qwant|naver)\.[a-z.]+$/.test(host) || host === 'search.brave.com') return { ref: 'search', tpl: '' };
    return { ref: 'other', tpl: '' };
  } catch {
    return { ref: 'other', tpl: '' };
  }
}

function enqueue(name: string, params: Record<string, EventValue>): void {
  if (!statsUrl()) return;
  if (!visit) {
    visit = randomId();
    source = referrerSource(document.referrer, location.href);
    addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushEvents();
    });
    addEventListener('pagehide', flushEvents);
  }
  queue.push({ n: name, t: Date.now() - opened, p: params });
  if (queue.length >= 20) flushEvents();
  // The first batch goes soon, so an editor that fails to start is seen within minutes.
  else if (!timer) timer = window.setTimeout(flushEvents, flushed === 0 ? 4000 : 15000);
}

/** Sends what is queued, as one beacon. Called on a timer, at 20 events, and when the page is hidden or left. */
export function flushEvents(): void {
  try {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (!queue.length || !statsUrl()) return;
    const body = JSON.stringify({ v: 1, page: 'editor', visit, visitor: visitorId(), ref: source?.ref ?? 'other', tpl: source?.tpl ?? '', events: queue });
    queue = [];
    flushed++;
    const url = `${statsUrl()}/e`;
    const beacon = typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }));
    if (!beacon) void fetch(url, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => undefined);
  } catch {
    /* counting must never break the page */
  }
}

/** Sends an event at most once per page load. `key` defaults to the name (one per setting, say, needs its own key). */
export function trackOnce(name: string, params?: EventParams, key: string = name): void {
  if (onceKeys.has(key)) return;
  onceKeys.add(key);
  track(name, params);
}

// "unsupported" and "load_failed" are sent by the editor page itself when this code cannot run.
// "preview": the PDF was made but could not be drawn or read on screen.
export type ErrorKind = 'engine_start' | 'compile' | 'crash' | 'unreadable' | 'script' | 'preview' | 'unsupported' | 'load_failed';

/** Reports a failure: at most three per page load, and the same failure only once
 *  (a broken engine fails again on every keystroke; that is one problem, not twenty). */
export function trackError(kind: ErrorKind, detail?: string, extra?: EventParams): void {
  if (leaving) return;
  // Only a page can be left: without a document (the model checks in Node), report at once.
  if (DEFERRED.has(kind) && typeof document !== 'undefined' && typeof setTimeout === 'function') {
    setTimeout(() => {
      if (!leaving) reportError(kind, detail, extra);
    }, ENGINE_REPORT_DELAY);
    return;
  }
  reportError(kind, detail, extra);
}

function reportError(kind: ErrorKind, detail?: string, extra?: EventParams): void {
  const key = `${kind}:${detail ?? ''}`;
  if (errorsSent >= MAX_ERRORS || errorKeys.has(key)) return;
  errorKeys.add(key);
  errorsSent++;
  track('resume_error', { ...(extra ?? {}), kind, ...(detail === undefined ? {} : { detail }) });
}

/** An error's type name ("TypeError"), never its message, which can quote what was typed. */
export function errorName(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  return /^[A-Za-z]{1,40}$/.test(name) ? name : 'other';
}

// Package errors are named by the package only when it is one of these (a fixed list, so no
// typed text can reach the event); any other package is "package_error".
const PACKAGE_LABELS: Record<string, string> = {
  hyperref: 'package_error_hyperref', geometry: 'package_error_geometry', fontenc: 'package_error_fontenc',
  enumitem: 'package_error_enumitem', titlesec: 'package_error_titlesec', xcolor: 'package_error_xcolor',
  inputenc: 'package_error_inputenc', babel: 'package_error_babel', graphics: 'package_error_graphics',
  graphicx: 'package_error_graphics', tabularx: 'package_error_tabularx', array: 'package_error_array',
  fontawesome5: 'package_error_fontawesome', fontspec: 'package_error_fontspec', pgfkeys: 'package_error_tikz',
  tikz: 'package_error_tikz', amsmath: 'package_error_amsmath', calc: 'package_error_calc',
  keyval: 'package_error_keyval', kvsetkeys: 'package_error_keyval', multicol: 'package_error_multicol',
};

/** The LaTeX error, as one label from a fixed list. The message itself can quote the resume.
 *  T6 (30 Nov 2026): 31 of the first 61 compile errors came out "other", so more kinds are named,
 *  the specific ones first. The engine passes the first error line of the TeX log
 *  ("./resume.tex:12: Missing number, treated as zero.") or its own message. */
export function compileErrorLabel(message: string | undefined): string {
  const text = message ?? '';
  if (/Undefined control sequence/i.test(text)) return 'undefined_control_sequence';
  if (/Environment \S* ?undefined/i.test(text)) return 'undefined_environment';
  // A character pdfLaTeX has no letter for (an emoji, a symbol, another script).
  if (/Unicode character/i.test(text)) return 'unicode_character';
  if (/Missing \$ inserted|Display math should end with \$\$/i.test(text)) return 'missing_dollar';
  if (/Missing [{}] inserted|File ended while scanning|Runaway argument|Paragraph ended before/i.test(text)) return 'missing_brace';
  if (/Too many \}|Extra \}|has an extra \}/i.test(text)) return 'extra_brace';
  // An & typed as text ("R&D"), or a table row with too many columns.
  if (/Misplaced alignment tab|Extra alignment tab|Misplaced \\(noalign|cr|crcr)\b/i.test(text)) return 'alignment_tab';
  // A # typed as text ("C#").
  if (/macro parameter character #|Illegal parameter number/i.test(text)) return 'hash_character';
  if (/You can't use/i.test(text)) return 'cant_use_here';
  if (/Double (superscript|subscript)/i.test(text)) return 'double_script';
  if (/Missing number/i.test(text)) return 'missing_number';
  if (/Illegal unit of measure/i.test(text)) return 'illegal_unit';
  if (/missing \\item/i.test(text)) return 'missing_item';
  if (/Lonely \\item/i.test(text)) return 'lonely_item';
  if (/There's no line here to end/i.test(text)) return 'no_line_to_end';
  if (/Missing \\begin\s*\{?document/i.test(text)) return 'missing_begin_document';
  if (/Emergency stop|no legal \\end found/i.test(text)) return 'emergency_stop';
  if (/Can be used only in preamble/i.test(text)) return 'preamble_only';
  if (/Option clash/i.test(text)) return 'option_clash';
  if (/Unknown option|unknown key|I do not know the key/i.test(text)) return 'unknown_option';
  if (/already defined/i.test(text)) return 'already_defined';
  if (/Undefined colou?r/i.test(text)) return 'undefined_color';
  if (/Dimension too large/i.test(text)) return 'dimension_too_large';
  if (/TeX capacity exceeded/i.test(text)) return 'capacity_exceeded';
  if (/File `[^']*' not found|not loadable|file not found/i.test(text)) return 'file_not_found';
  if (/\\begin\{[^}]*\} (on input line \d+ )?ended by \\end/i.test(text)) return 'mismatched_environment';
  if (/Missing \S+ inserted/i.test(text)) return 'missing_inserted';
  // The engine's own failures, not a line of the TeX log.
  if (/Compilation timeout/i.test(text)) return 'timeout';
  if (/TeX rerun \d+ failed/i.test(text)) return 'rerun_failed';
  if (/Worker error|memory access out of bounds|RuntimeError/i.test(text)) return 'engine_crash';
  const pkg = /Package (\w+) Error/i.exec(text);
  if (pkg) return PACKAGE_LABELS[pkg[1].toLowerCase()] ?? 'package_error';
  if (/LaTeX Error/i.test(text)) return 'latex_error';
  if (/No PDF produced|exit code/i.test(text)) return 'no_error_line';
  return 'other';
}
