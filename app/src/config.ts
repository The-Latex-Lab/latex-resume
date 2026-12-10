// SPDX-License-Identifier: AGPL-3.0-only
// Settings that depend on where the editor runs and on product decisions.
// On the WordPress site the page sets window.TLL_RESUME before the app loads
// (theme: page-latex-resume-editor.php). On the dev server the defaults apply.

interface HostSettings {
  galleryUrl?: string;
  assetsUrl?: string;
  engineUrl?: string;
  noticesUrl?: string;
}

// The checks in qa/ load this file in Node, where there is no window.
const host: HostSettings = (typeof window !== 'undefined' ? (window as unknown as { TLL_RESUME?: HostSettings }).TLL_RESUME : undefined) ?? {};

export const config = {
  /** Where the "Templates" link goes. */
  galleryUrl: host.galleryUrl ?? ((import.meta.env.VITE_TLL_GALLERY_URL as string | undefined) || 'https://thelatexlab.com/latex-resume/'),

  /** The folder that holds previews/, with a trailing slash. */
  assetsUrl: host.assetsUrl ?? '/',

  /**
   * Our own copy of the LaTeX engine's files (made by engine/make-engine-folder.mjs).
   * Set by the page only when the copy is on the server, so one build works on Local, staging and
   * live. Empty: the engine project's public server is used. VITE_TLL_RUNTIME_BASE is for the dev server.
   */
  engineUrl: host.engineUrl || (import.meta.env.VITE_TLL_RUNTIME_BASE as string | undefined) || '',

  /** THIRD-PARTY-NOTICES.txt next to the built files, for "Open-source licences" in the menu. Empty: no menu item. */
  noticesUrl: host.noticesUrl ?? '',
};

/**
 * The LaTeX view in the editor: read the LaTeX behind your resume and change it by hand.
 *
 * ON by default. Build with VITE_TLL_LATEX_VIEW=0 to leave the view out.
 */
export const LATEX_VIEW: boolean = import.meta.env.VITE_TLL_LATEX_VIEW !== '0';

/**
 * Taking the source out of the tool: the .tex download and "Open in Overleaf".
 *
 * OFF by default. Build with
 * VITE_TLL_LATEX_EXPORT=1 to turn them on. Both switches are fixed when the editor is
 * built, so what is switched off is not in the files visitors download.
 */
export const LATEX_EXPORT: boolean = import.meta.env.VITE_TLL_LATEX_EXPORT === '1';

/** Address of a template picture, e.g. preview('classic-swe-new-grad') or preview('thumb-classic'). */
export function preview(name: string): string {
  return `${config.assetsUrl}previews/${name}.webp`;
}
