# Contributing

## Issues

Open one for a template that compiles wrong, a character that comes out wrong, a broken layout, or an idea for the editor.

Tell us the template, the browser, and the smallest resume that shows the problem. Use made-up details. Issues are public, and we don't edit out personal details for you.

## Pull requests

- We read every pull request. We review when we can. There is no promised response time.
- Anything bigger than a small fix: open an issue first. If you build a big feature nobody agreed to, expect it to be closed.
- One change per pull request.
- Before you send it, run `npm run typecheck`, `npm run qa:model`, `npm run qa:security` and `npm run build` in `app/`. CI runs them too, and we don't review a pull request until they pass.
- Changed a template design? Also run `npm run qa:tex` if you have TeX Live, and `npm run templates`.
- Nothing a person types leaves their browser. A pull request that sends resume content anywhere will not be merged, whatever the reason.
- No new runtime dependency without a reason in the pull request. Every dependency is code we then have to keep checking.

## Contributor licence agreement

Before your first pull request is merged, you sign our CLA ([CLA.md](CLA.md)). A bot comments on your pull request; you reply with the sentence it gives you. That covers everything you send after that.

Why: the builder is AGPL 3.0, and we run it ourselves at thelatexlab.com. The CLA lets us use your contribution in our hosted version, including paid features we may add later. The code here stays AGPL. You keep the copyright in your work.

Template-only changes (`templates/`, `app/src/latex/designs/`) are MIT like the templates, but the same CLA applies. One process for every pull request.

## Conduct

Be decent. Abusive comments get deleted and the issue gets closed.


