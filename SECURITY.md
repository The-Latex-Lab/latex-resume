# Security

## Reporting a problem

Please email **help@thelatexlab.com** with "Security" in the subject. Do not open a public issue for a security problem.

Tell us what you found, how to reproduce it, and what someone could do with it. We will reply to say we have it, keep you informed, and credit you when it is fixed if you would like that.

## What is in scope

- The code in this repository.
- The builder as it runs at thelatexlab.com/latex-resume/.

Especially welcome: anything that lets resume content leave the browser, LaTeX typed into the form that escapes the escaping (`app/src/latex/escape.ts`), a saved resume or opened file that breaks the editor for good, or a way to make the editor load code from somewhere it should not.

Please do not test against the live site with automated scanners or heavy traffic. Run a copy on your own computer instead (README, "Run it on your computer").

## How the builder is kept safe

- The PDF is made in the visitor's own browser. No server compiles anything, so LaTeX typed into the editor can only ever run inside that browser's WebAssembly sandbox.
- Resumes are saved only in the browser's own storage. How we checked that nothing is sent: [PRIVACY-CHECK.md](PRIVACY-CHECK.md).
- Dependencies are locked to exact versions (`app/package-lock.json`).
- Every push and pull request runs a secret scan and the checks in the README.
