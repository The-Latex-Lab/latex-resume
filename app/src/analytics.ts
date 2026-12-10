// SPDX-License-Identifier: AGPL-3.0-only
// Usage events. Off unless the host page provides gtag() (GA4) or TLL_RESUME.statsUrl.
// Never sends resume content: only ids, fixed labels, numbers and booleans pass cleanParams.
// Nothing here may throw.

export type EventValue = string | number | boolean;
export type EventParams = Record<string, unknown>;

const MAX_EVENTS = 60;
const MAX_ERRORS = 3;
const MAX_STRING = 40;

let sent = 0;
let errorsSent = 0;
const onceKeys = new Set<string>();
const errorKeys = new Set<string>();

// Safari kills downloads and workers before "pagehide" when the user navigates away, which
// looks like an engine or compile failure. Report those two late, and only if still on the page.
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
  /** Browser tests only. */
  __tllEvents?: unknown;
}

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

function statsUrl(): string {
  try {
    const url = (window as unknown as { TLL_RESUME?: { statsUrl?: unknown } }).TLL_RESUME?.statsUrl;
    return typeof url === 'string' && /^(https?:\/\/|\/)/.test(url) ? url.replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
}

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

// Own product log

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

/** Same rule as the site's cookie banner: EU/EEA by time zone. */
function inEurope(): boolean {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return /^Europe\//.test(zone) || /^(Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe)|Arctic\/Longyearbyen|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|America\/(Cayenne|Guadeloupe|Martinique|St_Barthelemy|Marigot)|Indian\/(Reunion|Mayotte))$/.test(zone);
  } catch {
    return false;
  }
}

/** Banner choice (kept 6 months), or allowed outside Europe. */
function analyticsAllowed(): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem('tll_consent') || 'null') as { v?: string; t?: number } | null;
    if (stored && typeof stored.t === 'number' && stored.t > Date.now() - 15552e6) return stored.v === 'granted';
  } catch {
    /* no stored choice */
  }
  return !inEurope();
}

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
  else if (!timer) timer = window.setTimeout(flushEvents, flushed === 0 ? 4000 : 15000);
}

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

export function trackOnce(name: string, params?: EventParams, key: string = name): void {
  if (onceKeys.has(key)) return;
  onceKeys.add(key);
  track(name, params);
}

// "unsupported" and "load_failed" come from the host page when this script cannot run.
export type ErrorKind = 'engine_start' | 'compile' | 'crash' | 'unreadable' | 'script' | 'preview' | 'unsupported' | 'load_failed';

/** At most three per page load, each failure once. */
export function trackError(kind: ErrorKind, detail?: string, extra?: EventParams): void {
  if (leaving) return;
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

/** The type name only: messages can quote the resume. */
export function errorName(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  return /^[A-Za-z]{1,40}$/.test(name) ? name : 'other';
}

const PACKAGE_LABELS: Record<string, string> = {
  hyperref: 'package_error_hyperref', geometry: 'package_error_geometry', fontenc: 'package_error_fontenc',
  enumitem: 'package_error_enumitem', titlesec: 'package_error_titlesec', xcolor: 'package_error_xcolor',
  inputenc: 'package_error_inputenc', babel: 'package_error_babel', graphics: 'package_error_graphics',
  graphicx: 'package_error_graphics', tabularx: 'package_error_tabularx', array: 'package_error_array',
  fontawesome5: 'package_error_fontawesome', fontspec: 'package_error_fontspec', pgfkeys: 'package_error_tikz',
  tikz: 'package_error_tikz', amsmath: 'package_error_amsmath', calc: 'package_error_calc',
  keyval: 'package_error_keyval', kvsetkeys: 'package_error_keyval', multicol: 'package_error_multicol',
};

/** Maps a TeX error line to a fixed label; the line itself can quote the resume. */
export function compileErrorLabel(message: string | undefined): string {
  const text = message ?? '';
  if (/Undefined control sequence/i.test(text)) return 'undefined_control_sequence';
  if (/Environment \S* ?undefined/i.test(text)) return 'undefined_environment';
  if (/Unicode character/i.test(text)) return 'unicode_character';
  if (/Missing \$ inserted|Display math should end with \$\$/i.test(text)) return 'missing_dollar';
  if (/Missing [{}] inserted|File ended while scanning|Runaway argument|Paragraph ended before/i.test(text)) return 'missing_brace';
  if (/Too many \}|Extra \}|has an extra \}/i.test(text)) return 'extra_brace';
  if (/Misplaced alignment tab|Extra alignment tab|Misplaced \\(noalign|cr|crcr)\b/i.test(text)) return 'alignment_tab';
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
  // Engine failures
  if (/Compilation timeout/i.test(text)) return 'timeout';
  if (/TeX rerun \d+ failed/i.test(text)) return 'rerun_failed';
  if (/Worker error|memory access out of bounds|RuntimeError/i.test(text)) return 'engine_crash';
  const pkg = /Package (\w+) Error/i.exec(text);
  if (pkg) return PACKAGE_LABELS[pkg[1].toLowerCase()] ?? 'package_error';
  if (/LaTeX Error/i.test(text)) return 'latex_error';
  if (/No PDF produced|exit code/i.test(text)) return 'no_error_line';
  return 'other';
}
