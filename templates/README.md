# Templates

Each folder holds one template:

- `resume.tex`: the complete LaTeX file, filled in with a made-up example person. Replace the text with your own and compile it with pdfLaTeX.
- `preview.webp`: its first page.

They work on Overleaf (upload `resume.tex`, or paste it into a new blank project) and with TeX Live or MiKTeX. The packages they use are all in a full TeX Live. The Harvard and MIT templates use TeX Gyre Termes (a Times font), from the `tex-gyre` package. Small installs such as TinyTeX may not have it: the file still compiles, but in another font, with a "Font shape undefined" warning in the log. Install it with `tlmgr install tex-gyre`.

If you would rather not edit LaTeX, each template's page on [thelatexlab.com](https://thelatexlab.com/latex-resume/) opens it in the builder.

## Licence

MIT, see [LICENSE](LICENSE). Use them for your own resume, change them, or put them in your own project or product. Keep the licence file with the template code when you share the template itself. Your filled-in resume is yours and needs no credit or licence.

The Jake's Resume template is based on "Jake's Resume" by Jake Gutierrez and on sb2nov/resume, both MIT. The Harvard and MIT templates follow the formats in those universities' career office guides. They are not affiliated with or endorsed by either university.

These files are made from the builder's designs by `npm run templates` (in `app/`). To change a template, change its design in `app/src/latex/designs/` and run that again.
