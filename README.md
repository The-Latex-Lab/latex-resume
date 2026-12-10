# LaTeX resume builder

A resume builder that writes LaTeX and makes the PDF inside your browser. You fill in a form, pick a template, and download a PDF. There is no server doing the work: TeX Live runs in the page as WebAssembly, and your resume is saved only in your own browser.

It is the builder behind [thelatexlab.com/latex-resume](https://thelatexlab.com/latex-resume/), made by TheLaTeXLab.

- **7 templates**, each also available as a plain `.tex` file under the MIT licence in [`templates/`](templates/).
- **Real LaTeX output.** The PDF is made by pdfLaTeX, the same as on Overleaf or your own TeX install. The text in the PDF can be read by applicant tracking systems (each template is checked for this).
- **Private by design.** Nothing you type is sent anywhere. How we checked: [PRIVACY-CHECK.md](PRIVACY-CHECK.md).
- **A LaTeX view** in the editor shows the code behind your resume, and you can change it by hand.

## Templates

<!-- templates:begin -->
<table>
<tr><td align="center" valign="top" width="33%"><a href="templates/harvard-latex-resume-template/"><img src="templates/harvard-latex-resume-template/preview.webp" alt="Harvard LaTeX Resume Template, first page" width="240"></a><br><b>Harvard</b></td><td align="center" valign="top" width="33%"><a href="templates/mit-latex-resume-template/"><img src="templates/mit-latex-resume-template/preview.webp" alt="MIT LaTeX Resume Template, first page" width="240"></a><br><b>MIT</b></td><td align="center" valign="top" width="33%"><a href="templates/jakes-latex-resume-template/"><img src="templates/jakes-latex-resume-template/preview.webp" alt="Jake's LaTeX Resume Template, first page" width="240"></a><br><b>Jake's Resume</b></td></tr>
<tr><td align="center" valign="top" width="33%"><a href="templates/latex-cv-template/"><img src="templates/latex-cv-template/preview.webp" alt="LaTeX CV Template, first page" width="240"></a><br><b>LaTeX CV</b></td><td align="center" valign="top" width="33%"><a href="templates/academic-latex-cv-template/"><img src="templates/academic-latex-cv-template/preview.webp" alt="Academic LaTeX CV Template, first page" width="240"></a><br><b>Academic CV</b></td><td align="center" valign="top" width="33%"><a href="templates/software-engineer-latex-resume-template/"><img src="templates/software-engineer-latex-resume-template/preview.webp" alt="Software Engineer LaTeX Resume Template, first page" width="240"></a><br><b>Software Engineer</b></td></tr>
<tr><td align="center" valign="top" width="33%"><a href="templates/data-scientist-latex-resume-template/"><img src="templates/data-scientist-latex-resume-template/preview.webp" alt="Data Scientist LaTeX Resume Template, first page" width="240"></a><br><b>Data Scientist</b></td></tr>
</table>

| Template | What it is | |
|---|---|---|
| [Harvard LaTeX Resume Template](templates/harvard-latex-resume-template/) | The classic one-page format from Harvard's career office guides, rebuilt in LaTeX. Clean and traditional. | [Edit online](https://thelatexlab.com/latex-resume/harvard-latex-resume-template/) |
| [MIT LaTeX Resume Template](templates/mit-latex-resume-template/) | The layout of MIT's career office sample resumes, rebuilt in LaTeX. Section names on the left, set in Times. | [Edit online](https://thelatexlab.com/latex-resume/mit-latex-resume-template/) |
| [Jake's LaTeX Resume Template](templates/jakes-latex-resume-template/) | The one-page LaTeX resume that students and engineers know by name. Serif, centred name, ruled headings. Based on "Jake's Resume" by Jake Gutierrez (MIT licence). | [Edit online](https://thelatexlab.com/latex-resume/jakes-latex-resume-template/) |
| [LaTeX CV Template](templates/latex-cv-template/) | A CV in the classic LaTeX look. Dates on the left, a coloured bar by each heading, and room for two pages. | [Edit online](https://thelatexlab.com/latex-resume/latex-cv-template/) |
| [Academic LaTeX CV Template](templates/academic-latex-cv-template/) | A multi-page academic CV in LaTeX, with dates on the left and room for publications, grants, teaching and talks. | [Edit online](https://thelatexlab.com/latex-resume/academic-latex-cv-template/) |
| [Software Engineer LaTeX Resume Template](templates/software-engineer-latex-resume-template/) | For engineers with a few years behind them. One-line job headings and tight spacing fit more on one page. | [Edit online](https://thelatexlab.com/latex-resume/software-engineer-latex-resume-template/) |
| [Data Scientist LaTeX Resume Template](templates/data-scientist-latex-resume-template/) | Clean and modern, with one accent colour. Room for models, experiments and measured results. | [Edit online](https://thelatexlab.com/latex-resume/data-scientist-latex-resume-template/) |
<!-- templates:end -->

The people in the examples are made up.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 24 or later.

```bash
git clone https://github.com/The-Latex-Lab/latex-resume.git
cd latex-resume/app
npm ci
npm run dev
```

Then open <http://127.0.0.1:5183/editor.html>.

The first PDF takes a little while: the browser downloads the LaTeX engine (about 20 MB to 30 MB, kept by the browser afterwards). On the dev server those files come from the engine project's public server, `packages.siglum.org`. To serve them yourself, see [Host your own copy](#host-your-own-copy).

## Checks

From `app/`:

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | TypeScript, every file | Node only |
| `npm run qa:model` | Saved resumes are read and repaired safely, every template renders, usage events never carry resume text | Node only |
| `npm run build` | The editor builds | Node only |
| `npm run qa:tex` | Every template with every example, paper size and font size compiles with pdfLaTeX, and the text read out of the PDF is complete and in order | TeX Live, poppler, and the engine folder (below) |
| `npm run previews` | Remakes the template pictures in `public/previews/` | TeX Live, poppler, cwebp, and the engine folder |
| `npm run templates` | Rewrites `templates/` and the gallery above | Node only |

The first three run on every push and pull request (GitHub Actions). Browser tests of the whole editor run before each release of the site; they need the site's own pages, so they are not in this repository yet.

## Host your own copy

1. **Make the engine folder.** From the repository root:

   ```bash
   node engine/make-engine-folder.mjs
   ```

   This downloads the engine release from `packages.siglum.org` and the few extra LaTeX packages the templates use from CTAN, checks every file against its published checksum, and writes a fixed folder to `engine/releases/<id>/` (about 53 MB). More in [engine/README.md](engine/README.md).

2. **Build the editor** with the address the folder will have on your server:

   ```bash
   cd app
   VITE_TLL_RUNTIME_BASE=/engine/<id>/ npm run build
   ```

3. **Put both on any static web server:** the contents of `app/dist/`, and the engine folder at the address you gave. Two server settings matter: `.wasm` files must be sent as `application/wasm`, and the `.data.gz` files must be sent exactly as they are, with no `Content-Encoding` header (the engine unpacks them itself). The folder carries an `.htaccess` that does this on Apache and LiteSpeed.

Settings you can give at build time:

| Variable | Default | What it does |
|---|---|---|
| `VITE_TLL_RUNTIME_BASE` | empty: `packages.siglum.org` | Where the engine folder is |
| `VITE_TLL_GALLERY_URL` | our template gallery | Where the editor's "Templates" link goes |
| `VITE_TLL_LATEX_VIEW` | `1` | `0` leaves out the LaTeX view |
| `VITE_TLL_LATEX_EXPORT` | `0` | `1` adds a `.tex` download and "Open in Overleaf". "Open in Overleaf" sends the LaTeX of the resume to overleaf.com, and only when the person clicks it |

A page can also set `window.TLL_RESUME` before the editor loads (see `app/src/config.ts`). That is how thelatexlab.com runs it inside WordPress.

## How it works

| Part | Where |
|---|---|
| The form, the preview and the menus (Preact) | `app/src/ui/` |
| The resume data, examples, saving in the browser, and repair of damaged saves | `app/src/model/` |
| Turning a resume into LaTeX: escaping, links, the 7 designs | `app/src/latex/` |
| The LaTeX engine (Siglum: BusyTeX and TeX Live 2026 in WebAssembly) | `app/src/engine/engine.ts` |
| Showing the PDF (PDF.js) | `app/src/ui/pdf.ts` |
| Usage counts, off unless the page turns them on | `app/src/analytics.ts` |

Everything the person types is escaped before it reaches LaTeX (`app/src/latex/escape.ts`), so a resume cannot run LaTeX commands by accident. The LaTeX view is the one place where people write LaTeX themselves, and it still runs only inside their own browser.

## Licences

- **The builder:** [GNU Affero General Public License 3.0](LICENSE) (AGPL-3.0-only). You can use, change and host it. If you run a changed copy as a website, you must offer your changed source to its users under the same licence.
- **The templates:** [MIT](templates/LICENSE). That covers the files in `templates/` and the design files they come from (`app/src/latex/designs/`). Copy a template into Overleaf or your own project without thinking about the AGPL.
- **Your resume is yours.** A resume you make with the builder belongs to you. Neither licence applies to it.
- **Other people's code and fonts** keep their own licences: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Our name and logo** are not covered by any of these licences: [TRADEMARKS.md](TRADEMARKS.md).

Every source file starts with an `SPDX-License-Identifier` line that says which licence applies to it.

## Official addresses

The builder runs at [thelatexlab.com/latex-resume](https://thelatexlab.com/latex-resume/), and its code is only at [github.com/The-Latex-Lab](https://github.com/The-Latex-Lab). Any other site using our name is not us.

## Contributing and security

Issues and pull requests are welcome: [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, please do not open an issue: [SECURITY.md](SECURITY.md).

Copyright 2026 TheLaTeXLab.
