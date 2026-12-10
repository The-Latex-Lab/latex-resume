# LaTeX resume builder

A resume builder that compiles LaTeX in the browser. You fill in a form, pick a template and download the PDF. The PDF is made by pdfLaTeX from TeX Live 2026, compiled to WebAssembly and running in the page. There is no server that compiles anything, and the resume is saved only in your browser.

This is the code of the builder at [thelatexlab.com/latex-resume](https://thelatexlab.com/latex-resume/), made by TheLaTeXLab.

- **Engine.** pdfLaTeX compiled to WebAssembly ([Siglum](https://github.com/SiglumProject/siglum), built on BusyTeX). The first PDF needs a download of 20 MB to 30 MB. After that, a change to the resume recompiles in 0.33 s (median on an Apple M2), because only the body of the document is compiled again and the preamble is cached.
- **Templates.** 7 templates. Each one is also in [`templates/`](templates/) as a `.tex` file under the MIT licence, which you can use on Overleaf or with your own TeX install without the builder.
- **Escaping.** All text from the form goes through one file, `app/src/latex/escape.ts`, before it reaches LaTeX. A test on every push puts 26 kinds of attack text (`\input`, `\write18`, catcode changes, `^^` escapes, unbalanced braces, `javascript:` links and others) into every field of every template, 17,341 checks in total. None of it reaches LaTeX as a command.
- **ATS check.** Every template is compiled with every example, paper size and font size, and the text is read back out of the PDF with pdftotext. The check fails if text comes out in the wrong order or a character is lost. There are 1,037 of these checks.
- **Privacy.** There is no account and no upload. How we checked that nothing is sent: [PRIVACY-CHECK.md](PRIVACY-CHECK.md).
- **Code view.** The editor shows the LaTeX of the resume. You can change it there and the PDF is made from your version.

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

## Run it

You need [Node.js](https://nodejs.org/) 24 or newer.

```bash
git clone https://github.com/The-Latex-Lab/latex-resume.git
cd latex-resume/app
npm ci
npm run dev
```

Open <http://127.0.0.1:5183/editor.html>.

The first PDF is slow because the browser has to download the engine. On the dev server those files come from Siglum's public server, `packages.siglum.org`. To serve them yourself, see [Host your own copy](#host-your-own-copy).

## Checks

Run these from `app/`.

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | TypeScript, every file | Node |
| `npm run qa:model` | Saved resumes are read and repaired safely, every template renders, usage events never carry resume text | Node |
| `npm run qa:security` | Hostile text in every field of every template, hostile saved files, worst-case input timing | Node |
| `npm run build` | The editor builds | Node |
| `npm run qa:tex` | Every template x example x paper size x font size compiles with pdfLaTeX, and the text read back from the PDF is complete and in order | TeX Live, poppler, the engine folder |
| `npm run previews` | Remakes the template pictures in `public/previews/` | TeX Live, poppler, cwebp, the engine folder |
| `npm run templates` | Rewrites `templates/` and the gallery above | Node |

GitHub Actions runs typecheck, qa:model, qa:security, build and a gitleaks secret scan on every push and pull request. CodeQL and OpenSSF Scorecard run weekly. Every action is pinned to a commit SHA.

Full browser tests of the editor run before every release of the site. They need the site's own pages, so they are not in this repo.

## Host your own copy

1. **Make the engine folder.** From the repo root:

   ```bash
   node engine/make-engine-folder.mjs
   ```

   It downloads the Siglum release and the few extra TeX Live packages the templates need, checks every file against its published SHA-256 or SHA-512, and writes a fixed folder to `engine/releases/<id>/` (about 53 MB). Details: [engine/README.md](engine/README.md).

2. **Build the editor** with the address the folder will have:

   ```bash
   cd app
   VITE_TLL_RUNTIME_BASE=/engine/<id>/ npm run build
   ```

3. **Put both on a static web server**: `app/dist/` and the engine folder. Two settings matter. `.wasm` must go out as `application/wasm`. The `.data.gz` files must go out as they are, with no `Content-Encoding` header, because the engine unpacks them itself. The folder's `.htaccess` handles both on Apache and LiteSpeed. On nginx you set them yourself.

Build-time settings:

| Variable | Default | What it does |
|---|---|---|
| `VITE_TLL_RUNTIME_BASE` | empty, so `packages.siglum.org` | Where the engine folder is |
| `VITE_TLL_GALLERY_URL` | our template gallery | Where the "Templates" link goes |
| `VITE_TLL_LATEX_VIEW` | `1` | `0` removes the code view |
| `VITE_TLL_LATEX_EXPORT` | `0` | `1` adds a `.tex` download and "Open in Overleaf". Overleaf gets the LaTeX only when the person clicks that button |

A page can also set `window.TLL_RESUME` before the editor loads (see `app/src/config.ts`). We use this to run the builder inside WordPress.

## How it works

| Part | Where |
|---|---|
| Form, preview, menus (Preact) | `app/src/ui/` |
| Resume data, examples, browser storage, repair of damaged saves | `app/src/model/` |
| Resume to LaTeX: escaping, links, the 7 designs | `app/src/latex/` |
| The engine wrapper (Siglum: BusyTeX + TeX Live 2026 in WASM) | `app/src/engine/engine.ts` |
| PDF preview and ATS text view (PDF.js) | `app/src/ui/pdf.ts` |
| Usage counts. Off unless the host page turns them on, and never resume text | `app/src/analytics.ts` |

The code view is the one place where people write LaTeX themselves. It still runs only in their own browser, inside the WASM sandbox, with no shell escape and no network for TeX.

## More from TheLaTeXLab

- [LaTeX resume builder](https://thelatexlab.com/latex-resume-builder/): this code, running.
- [LaTeX resume templates](https://thelatexlab.com/latex-resume/): every template with a preview and an example.
- [LaTeXdiff online](https://thelatexlab.com/latexdiff-online/): compare two versions of a .tex file in the browser.
- [BibTeX generator](https://thelatexlab.com/bibtex-generator/): makes BibTeX entries for your references.
- [LaTeX accessibility checker](https://thelatexlab.com/latex-accessibility-checker/): checks LaTeX documents for accessibility problems.
- [All free tools](https://thelatexlab.com/tools/), and [LaTeX services](https://thelatexlab.com/) when you need a person to do it.

## Licences

- **The builder:** [AGPL-3.0-only](LICENSE). You can use, change and host it. If you run a changed copy as a website, you must give its users your changed source under the same licence.
- **The templates:** [MIT](templates/LICENSE). This covers `templates/` and the design files they are made from (`app/src/latex/designs/`).
- **Your resume is yours.** Neither licence touches it.
- **Other people's code and fonts** keep their own licences: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Our name and logo** are not licensed to you: [TRADEMARKS.md](TRADEMARKS.md).

Every source file has an `SPDX-License-Identifier` line.

## Official addresses

The builder runs at [thelatexlab.com/latex-resume](https://thelatexlab.com/latex-resume/). The code lives at [github.com/The-Latex-Lab](https://github.com/The-Latex-Lab). Other sites or repositories using our name are not ours.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request. Security problems go by email, not issues: [SECURITY.md](SECURITY.md).

Copyright 2026 TheLaTeXLab.
