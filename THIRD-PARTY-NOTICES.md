# Third-party notices

The builder uses software and fonts made by others. Each keeps its own licence.

## In the editor

These are bundled into the editor's files when it is built. Their full licence texts are in [app/THIRD-PARTY-NOTICES.txt](app/THIRD-PARTY-NOTICES.txt), which the editor shows under "Open-source licences" when the page sets `noticesUrl`.

| Part | Licence |
|---|---|
| Preact | MIT |
| Siglum engine and Siglum filesystem (the in-browser LaTeX engine's JavaScript) | MIT |
| PDF.js, and core-js inside its build | Apache 2.0 (PDF.js), MIT (core-js) |
| Vite's small runtime helpers | MIT |
| Jake's Resume, the base of the Classic design | MIT |

## Fonts of the editor's own screens

Inter, Source Serif 4 and Urbanist, under the SIL Open Font License 1.1: [app/src/assets/fonts/OFL.txt](app/src/assets/fonts/OFL.txt). The resumes do not use these fonts.

## The LaTeX engine folder

Not in this repository: `node engine/make-engine-folder.mjs` downloads it from the projects that publish it. The script writes a `NOTICE.txt` into the folder that lists every part and its licence:

- BusyTeX and the TeX Live programs built for WebAssembly (pdfTeX and others, several under the GNU General Public License; their source is at https://tug.org/texlive/svn/ and https://github.com/SiglumProject/busytex).
- TeX Live's LaTeX files and fonts: mostly the LaTeX Project Public Licence, the GUST Font Licence and Knuth's licence (https://tug.org/texlive/copying.html).
- titlesec and enumitem (MIT), xcolor and pdfcolmk (LPPL 1.3c), TeX Gyre Termes (GUST Font Licence).
- xzwasm (MIT).

If you host a copy of the engine folder, keep its `NOTICE.txt` with it.

## Tools used only to build and test

TypeScript (Apache 2.0), Vite and @preact/preset-vite (MIT), Playwright (Apache 2.0). They are not part of the built editor.
