# Contributing

Thank you for wanting to help.

## Issues

Issues are welcome: a template that compiles wrongly, a character that comes out wrong, a layout problem, an idea for the editor. Please include the template, the browser, and if you can, the smallest resume that shows the problem (use made-up details, never your real ones).

## Pull requests

- Pull requests are welcome and we read every one. We review them when we can; there is no promised response time.
- For anything larger than a small fix, please open an issue first so we can agree on the approach before you spend time on it.
- Keep a pull request to one change. Run `npm run typecheck`, `npm run qa:model` and `npm run build` in `app/` before you send it. If you change a template design, also run `npm run qa:tex` if you have TeX Live, and `npm run templates`.
- Nothing a person types may leave their browser. A change that sends resume content anywhere will not be merged.

## Contributor licence agreement

Before your first pull request is merged, you will be asked to accept our contributor licence agreement ([CLA.md](CLA.md)). It is one click, through the CLA Assistant bot on the pull request, and it covers all your later contributions.

Why: the builder is AGPL 3.0, and we also run it ourselves at thelatexlab.com. The agreement lets us use contributions in our own hosted version, including any paid features we may add later, while the code here stays AGPL. You keep the copyright in your contribution.

Changes to the templates only (`templates/`, `app/src/latex/designs/`) are MIT, like the templates themselves, but the same agreement applies so that one process covers every pull request.

## Code of conduct

Be kind and assume good faith. We remove comments and close issues that are abusive.
