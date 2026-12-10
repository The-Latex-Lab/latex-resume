# Does the builder send resume content anywhere?

No. This file lists the method that we used to check, so you can check it the same way.

Checked on 10 December 2026, on the code in this repository.

## 1. Every place the editor's own code can reach the network

We searched `app/src/` for every way a web page can send or fetch something: `fetch`, `sendBeacon`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.share`, `window.open`, form submits, changes to `location`, `postMessage`, and picture or link addresses. What we found:

| Where | What it does | Resume content? |
|---|---|---|
| `app/src/engine/engine.ts` | Fetches `extra-packages.json` from the engine folder | No: a fixed file name |
| `app/src/analytics.ts` | Usage counts. Off unless the page that hosts the editor turns them on (`window.gtag` for Google Analytics, or `window.TLL_RESUME.statsUrl` for our own count) | No, see section 3 |
| `app/src/ui/App.tsx`, `openInOverleaf` | "Open in Overleaf" sends the resume's LaTeX to overleaf.com | Yes, but only when the person clicks it, and only in a build made with `VITE_TLL_LATEX_EXPORT=1`. It is off by default and off on thelatexlab.com; a build without it does not contain the code at all (the word "overleaf" is not in the built files) |
| `app/src/ui/App.tsx`, licences menu item | Opens the licences file in a new tab | No |
| `app/src/ui/Help.tsx` | A `mailto:` link to our help address. It opens the person's own email app with an empty message | No |
| `app/src/ui/DesignPanel.tsx`, `App.tsx` | Template pictures (`previews/*.webp`) | No: fixed file names |

## 2. The LaTeX engine and the PDF viewer

- **The engine** (Siglum, in `node_modules/@siglum/engine/`) compiles in a Web Worker in the browser. We searched its source for the same calls. It fetches only its own files, by fixed name: the program (`busytex.wasm`), the bundles (`<name>.data.gz`, `<name>.raw` with a byte range), and its lists. Without an engine folder of your own, these come from `packages.siglum.org`, and it may also ask that server for a LaTeX package by its name (for example `titlesec`). The resume itself is passed to the worker with `postMessage`, which stays inside the browser.
- **The PDF viewer** (PDF.js) is given the PDF's bytes directly (`getDocument({ data })` in `app/src/ui/pdf.ts`). It is not given any address to load from.

## 3. The usage counts

When a hosting page turns them on, each event has a name from a fixed list (for example `resume_download_pdf`) and a few values. `cleanParams` in `app/src/analytics.ts` lets through only short strings (40 characters at most), finite numbers and true/false. We read every call site in `app/src/`: the values are always ids or fixed labels (the design id, the example id, a page count, "form" or "code", a LaTeX error kind from a fixed list, an error's type name such as `TypeError`, never its message). `npm run qa:model` includes checks of this.

On thelatexlab.com both are turned on: Google Analytics through the site's consent settings, and our own count (no cookies; a random id per browser only where analytics is allowed). In a copy you build and host yourself, neither is on unless you add them.

## 4. Saving

The resume is saved in the browser's own `localStorage` (`app/src/model/store.ts`: keys `tll-resume-draft-v1`, `tll-resume-origin-v1`, and a previous version for "bring back"). The engine keeps its downloaded files in the browser's own storage. "Save a copy" downloads a file to the person's computer; "Open a copy" reads one from it. Nothing is uploaded.

## 5. A test in a real browser

We built the editor as a self-hosted copy (`VITE_TLL_RUNTIME_BASE=/engine/<id>/ npm run build`), served it and the engine folder from a plain local web server, and opened the editor in Chromium. We typed a unique name ("Zqxmarker Privacycheck") into the form, waited for the PDF, switched the design, opened the LaTeX view and the Help panel, and downloaded the PDF.

Result: 31 requests, all `GET`, all to the local server (the editor's files, the engine folder and the template pictures). No `POST`, no beacon, no other host, and the marker appeared in no address. `localStorage` held only the draft, its origin and the engine's storage setting.

## 6. The built files

We listed every web address inside the built JavaScript (`app/dist/assets/*.js`). Besides addresses that are only text (XML name spaces inside PDF.js, the example links in the sample resumes, and our address in a comment line of each template), the only ones the code can request are the gallery link (a normal link the person can click) and `packages.siglum.org`, the engine's default source described above.

## How to repeat it

```bash
cd app
npm ci
grep -rnE "fetch\(|sendBeacon|XMLHttpRequest|WebSocket|EventSource|window\.open|\.submit\(" src
npm run build
grep -ohE "https?://[a-zA-Z0-9.-]+\.[a-z]{2,}" dist/assets/*.js | sort | uniq -c
```

Then open the editor with your browser's developer tools on the Network tab, type something distinctive, and watch the requests.
