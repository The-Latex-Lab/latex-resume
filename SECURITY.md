# Security

## Reporting

Email **help@thelatexlab.com** with "Security" in the subject. Don't open a public issue. You can also use GitHub's private vulnerability reporting on this repo.

Send what you found, how to reproduce it, and what someone could do with it. We'll confirm we got it, tell you what we're doing about it, and credit you in the fix if you want.

## Scope

- The code in this repo.
- The builder at thelatexlab.com/latex-resume/.

What we care about most:

- Anything that gets resume content out of the browser.
- Text typed into the form that turns into a LaTeX command (`app/src/latex/escape.ts`).
- A link in a resume that ends up as anything other than `https:`, `mailto:` or `tel:`.
- A saved resume or opened file that breaks the editor for good, freezes the tab, or pollutes prototypes.
- A way to make the editor load code from somewhere it shouldn't.

Don't point scanners or heavy traffic at the live site. Run your own copy (README, "Run it"). We'll ignore reports that are only scanner output.

## Threat model

The resume builder has no backend. That decides most of this.

| Threat | What stops it | Tested by |
|---|---|---|
| Form text injects LaTeX (`\input`, `\write18`, catcode, `^^` escapes, unbalanced braces) | Every character goes through `tex()`: specials escaped, control characters removed, unknown characters become `?` | `qa:security`: 26 payloads x every field x 7 designs x every example, compared against harmless text |
| Link injection (`javascript:`, `data:`, `file:`, breaking out of `\href{}`) | `safeUrl()` allows only `https:`, `mailto:`, `tel:`, prefixes anything else with `https://`, percent-encodes the rest | `qa:security` |
| Hostile saved file (prototype pollution, huge or deeply nested JSON, wrong types) | Files over 5 MB are refused. `repairResume()` rebuilds a new object from known fields only, with caps (40 sections, 100 entries, 5,000 characters per field) | `qa:security`, `qa:model` |
| Slow input (regex backtracking in `**bold**`, `*italic*`, `[text](url)`) | Patterns that cannot nest or backtrack across brackets | `qa:security`: every field at 5,000 characters must render in under 1.5 s |
| LaTeX typed into the code view | Runs only in the visitor's own browser, in WebAssembly, with no shell escape and no network for TeX. The worst it can do is crash their own tab | n/a |
| HTML injection in the editor | Preact escapes all text. No `innerHTML`, no `eval`, no `postMessage` handlers | code review, CodeQL |
| Resume content in analytics | Events accept ids, fixed labels, numbers and booleans only, strings capped at 40 characters. Off unless the host page turns them on | `qa:model` |
| Tampered engine files | The build script checks every engine file by SHA-256 against the release's file list, which is itself pinned by SHA-256, and every extra TeX Live package by its published SHA-512 | `make-engine-folder.mjs` stops on any mismatch |
| Supply chain | Exact versions in `package-lock.json`, `npm ci` in CI, every GitHub Action pinned to a commit SHA, read-only workflow tokens, Dependabot, gitleaks on every push | CI |

## Known and accepted

- `npm audit` reports a moderate issue in `css-what`, pulled in by `@preact/preset-vite`'s prerender plugin. It's build-time only and we don't use prerendering. Nothing from it ships to the browser. We'll take the fix when the preset updates.
- Without your own engine folder, the editor loads engine files from `packages.siglum.org`. If you care about that, host the folder yourself (README, "Host your own copy").
