// SPDX-License-Identifier: AGPL-3.0-only
// Host settings come from window.TLL_RESUME, set by the page that embeds the editor.

interface HostSettings {
  galleryUrl?: string;
  assetsUrl?: string;
  engineUrl?: string;
  noticesUrl?: string;
}

const host: HostSettings = (typeof window !== 'undefined' ? (window as unknown as { TLL_RESUME?: HostSettings }).TLL_RESUME : undefined) ?? {};

export const config = {
  galleryUrl: host.galleryUrl ?? ((import.meta.env.VITE_TLL_GALLERY_URL as string | undefined) || 'https://thelatexlab.com/latex-resume/'),

  /** Folder holding previews/, trailing slash. */
  assetsUrl: host.assetsUrl ?? '/',

  /** Self-hosted engine folder (engine/make-engine-folder.mjs). Empty: Siglum's public server. */
  engineUrl: host.engineUrl || (import.meta.env.VITE_TLL_RUNTIME_BASE as string | undefined) || '',

  /** THIRD-PARTY-NOTICES.txt URL for the menu. Empty hides the item. */
  noticesUrl: host.noticesUrl ?? '',
};

/** LaTeX code view. On unless built with VITE_TLL_LATEX_VIEW=0. */
export const LATEX_VIEW: boolean = import.meta.env.VITE_TLL_LATEX_VIEW !== '0';

/** .tex download and Open in Overleaf. Off unless built with VITE_TLL_LATEX_EXPORT=1 (dead code is dropped from the bundle). */
export const LATEX_EXPORT: boolean = import.meta.env.VITE_TLL_LATEX_EXPORT === '1';

export function preview(name: string): string {
  return `${config.assetsUrl}previews/${name}.webp`;
}
