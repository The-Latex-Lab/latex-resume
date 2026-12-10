// SPDX-License-Identifier: AGPL-3.0-only
// Turns what a person types into LaTeX that always compiles.
// Every piece of user text reaches a .tex file through tex(), rich() or href().
//
// This file is plain ASCII on purpose. Special characters are written as code
// point numbers (0x2019), never as literal characters, so nothing invisible can
// hide in the source.

export interface Warnings {
  add(message: string): void;
}

/** Characters LaTeX treats as commands. T1 font encoding is assumed. */
const SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  '$': '\\$',
  '&': '\\&',
  '#': '\\#',
  '%': '\\%',
  '_': '\\_',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
  '<': '\\textless{}',
  '>': '\\textgreater{}',
  '|': '\\textbar{}',
  '"': '\\textquotedbl{}',
};

/** Typed punctuation and symbols, by code point, mapped to their LaTeX form. */
const SYMBOLS = new Map<number, string>([
  [0x00a0, '~'], // no-break space
  [0x2018, '`'], // left single quote
  [0x2019, "'"], // right single quote, apostrophe
  [0x201c, '``'], // left double quote
  [0x201d, "''"], // right double quote
  [0x2013, '--'], // en dash
  [0x2014, '---'], // em dash
  [0x2212, '--'], // minus sign
  [0x2010, '-'], // hyphen
  [0x2011, '-'], // non-breaking hyphen
  [0x2026, '\\dots{}'], // ellipsis
  [0x2022, '\\textbullet{}'], // bullet
  [0x00b7, '\\textperiodcentered{}'], // middle dot
  [0x20ac, '\\texteuro{}'], // euro
  [0x00a3, '\\pounds{}'], // pound
  [0x00a5, '\\textyen{}'], // yen
  [0x00a2, '\\textcent{}'], // cent
  [0x00a9, '\\textcopyright{}'],
  [0x00ae, '\\textregistered{}'],
  [0x2122, '\\texttrademark{}'],
  [0x00b0, '\\textdegree{}'],
  [0x00b1, '\\textpm{}'],
  [0x00d7, '\\texttimes{}'],
  [0x00f7, '\\textdiv{}'],
  [0x00b5, '\\textmu{}'],
  [0x00a7, '\\S{}'],
  [0x00b6, '\\P{}'],
  [0x00ab, '\\guillemotleft{}'],
  [0x00bb, '\\guillemotright{}'],
  [0x00bf, '\\textquestiondown{}'],
  [0x00a1, '\\textexclamdown{}'],
  [0x00bd, '\\textonehalf{}'],
  [0x00bc, '\\textonequarter{}'],
  [0x00be, '\\textthreequarters{}'],
  [0x00b2, '\\texttwosuperior{}'],
  [0x00b3, '\\textthreesuperior{}'],
  [0x00b9, '\\textonesuperior{}'],
  [0x00aa, '\\textordfeminine{}'],
  [0x00ba, '\\textordmasculine{}'],
  [0x2192, '$\\rightarrow$'],
  [0x2190, '$\\leftarrow$'],
  [0x2265, '$\\geq$'],
  [0x2264, '$\\leq$'],
  [0x2248, '$\\approx$'],
  [0x2260, '$\\neq$'],
  [0x2009, ' '], // thin space
  [0x200a, ' '], // hair space
  [0x2002, ' '], // en space
  [0x2003, ' '], // em space
  [0x202f, '~'], // narrow no-break space
  // S and T with comma below (Romanian). T1 fonts only have the cedilla forms as single
  // letters, so we use those: they print nearly the same and software reads them as one letter.
  [0x0218, '\\c{S}'],
  [0x0219, '\\c{s}'],
  [0x021a, '\\c{T}'],
  [0x021b, '\\c{t}'],
]);

/** Every typed symbol the editor prints (the keys above). For the template checks (qa/tex-check.ts). */
export function symbolCodes(): number[] {
  return [...SYMBOLS.keys()];
}

/** Code points that never belong in the output: control characters and invisible marks. */
function isInvisible(code: number): boolean {
  return (
    code <= 0x08 ||
    code === 0x0b ||
    code === 0x0c ||
    (code >= 0x0e && code <= 0x1f) ||
    code === 0x7f ||
    (code >= 0x80 && code <= 0x9f) ||
    code === 0xad || // soft hyphen
    (code >= 0x200b && code <= 0x200f) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x2060 ||
    code === 0xfeff
  );
}

/** Latin letters with accents that pdfLaTeX prints directly with T1 fonts. */
export function isSupportedLetter(code: number): boolean {
  if (code >= 0x00c0 && code <= 0x017f) {
    // A few code points in this range have no T1 glyph.
    return ![0x0138, 0x013f, 0x0140, 0x0149, 0x0166, 0x0167, 0x017f].includes(code);
  }
  // Capital sharp s.
  return code === 0x1e9e;
}

export function stripInvisible(input: string): string {
  let out = '';
  for (const ch of input) {
    if (!isInvisible(ch.codePointAt(0) as number)) out += ch;
  }
  return out;
}

/** Plain text to LaTeX. Never produces a command the person did not type as text. */
export function tex(input: string, warnings?: Warnings): string {
  if (!input) return '';
  const text = input.normalize('NFC').replace(/[\t\r\n]+/g, ' ');
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0) as number;
    if (isInvisible(code)) continue;
    if (code < 0x80) {
      out += SPECIAL[ch] ?? ch;
    } else if (SYMBOLS.has(code)) {
      out += SYMBOLS.get(code);
    } else if (isSupportedLetter(code)) {
      out += ch;
    } else {
      out += '?';
      warnings?.add(`The character "${ch}" is not supported yet and was replaced with "?".`);
    }
  }
  return out;
}

/** Makes a web address safe both as a link target and inside a LaTeX macro argument. */
export function safeUrl(raw: string): string {
  let url = stripInvisible((raw || '').trim());
  if (!url) return '';
  if (/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(url)) url = 'mailto:' + url;
  if (!/^(https?:|mailto:|tel:)/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
  // Percent-encode everything outside the URL-safe set.
  const encoder = new TextEncoder();
  let encoded = '';
  for (const ch of url) {
    if (/[A-Za-z0-9\-._~:/?#\[\]@!&'()*+,;=%]/.test(ch)) {
      encoded += ch;
    } else {
      for (const byte of encoder.encode(ch)) encoded += '%' + byte.toString(16).toUpperCase().padStart(2, '0');
    }
  }
  return encoded;
}

/** The link target as it must be written inside \href{...}. */
function urlForHref(url: string): string {
  return url
    .replace(/%/g, '\\%')
    .replace(/#/g, '\\#')
    .replace(/&/g, '\\&')
    .replace(/_/g, '\\_')
    .replace(/~/g, '\\string~');
}

/** A clickable link. `textLatex` must already be LaTeX. */
export function href(rawUrl: string, textLatex: string): string {
  const url = safeUrl(rawUrl);
  if (!url) return textLatex;
  return `\\href{${urlForHref(url)}}{${textLatex}}`;
}

/** Shows a web address the short way people write it: no scheme, no trailing slash. */
export function displayUrl(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?/i, '')
    .replace(/^mailto:/i, '')
    .replace(/\/+$/, '');
}

interface Match {
  index: number;
  length: number;
  render: () => string;
}

/** Text with light formatting: **bold**, *italic* and [text](address). Everything else is escaped. */
export function rich(input: string, warnings?: Warnings, linkStyle: (t: string) => string = t => t): string {
  if (!input) return '';
  const text = input.replace(/[\t\r\n]+/g, ' ');
  const patterns: Array<{ re: RegExp; make: (m: RegExpExecArray) => string }> = [
    { re: /\[([^\]\n]+)\]\(([^)\s]+)\)/, make: m => href(m[2], linkStyle(rich(m[1], warnings))) },
    { re: /\*\*([^*\n]+)\*\*/, make: m => `\\textbf{${rich(m[1], warnings, linkStyle)}}` },
    { re: /\*([^*\n]+)\*/, make: m => `\\textit{${rich(m[1], warnings, linkStyle)}}` },
  ];
  let best: Match | null = null;
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (m && (best === null || m.index < best.index)) {
      best = { index: m.index, length: m[0].length, render: () => p.make(m) };
    }
  }
  if (!best) return tex(text, warnings);
  return tex(text.slice(0, best.index), warnings) + best.render() + rich(text.slice(best.index + best.length), warnings, linkStyle);
}

/** Text for PDF properties such as the title. Plain characters only. */
export function pdfString(input: string): string {
  return tex((input || '').replace(/[\\{}$&#%_^~<>|"]/g, ' ').replace(/\s+/g, ' ').trim());
}

/** A number written for LaTeX with at most two decimals and no trailing zeros. */
export function num(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function collectWarnings(): { warnings: Warnings; list: string[] } {
  const list: string[] = [];
  const seen = new Set<string>();
  return {
    list,
    warnings: {
      add(message: string) {
        if (!seen.has(message)) {
          seen.add(message);
          list.push(message);
        }
      },
    },
  };
}
