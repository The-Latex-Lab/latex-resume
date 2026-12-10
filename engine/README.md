# The LaTeX engine folder

The editor makes the PDF inside the browser. For that it needs the LaTeX engine's files: one large program file (`wasm/busytex.wasm`, 31 MB), packed fonts and LaTeX files, and a few lists. About 53 MB in all, of which a first visit fetches about 20 MB to 30 MB, depending on how the server compresses the program file (the browser keeps them afterwards).

Without a folder of your own, the editor loads these files from the engine project's public server, `packages.siglum.org`. That is fine for trying it out. For a site of your own, make a fixed copy:

```bash
node engine/make-engine-folder.mjs
```

Run it from the repository root. It needs the network the first time. It:

1. downloads the engine release named at the top of the script (`UPSTREAM`), as listed in `engine/runtime.json` and `engine/latest.json`, into `engine/upstream/`;
2. downloads the few LaTeX packages the templates need that are in no engine bundle (titlesec, enumitem, xcolor, pdfcolmk, and TeX Gyre Termes for the Harvard and MIT templates) from TeX Live;
3. checks every file against its published checksum;
4. moves the fonts no template uses into small `ondemand-*.data.gz` bundles, fetched only when a resume asks for one of them (someone typing `\texttt` or maths into the LaTeX view);
5. writes the folder to `engine/releases/<id>/`, with `MANIFEST.txt` (every file with its size and SHA-256), `NOTICE.txt` (what each part is and its licence) and an `.htaccess` for Apache and LiteSpeed.

The folder id is worked out from everything that goes into it, so a different set of files always gets a new folder. Running the script again is safe: a folder that exists is never changed.

Which fonts stay in the first download is the list `FIRST_DOWNLOAD_FONTS` in the script. `npm run qa:tex` (in `app/`) records every font file the templates open, and fails if one of them is only in an on-demand bundle. Then add that file to the list and make a new folder.

## Serving it

Point the editor at the folder when you build it: `VITE_TLL_RUNTIME_BASE=/engine/<id>/ npm run build` (README, "Host your own copy"). The web server must:

- send `.wasm` as `application/wasm`;
- send the `.data.gz` files exactly as they are, with no `Content-Encoding` header (the engine unpacks them itself);
- never run anything from the folder.

The folder's `.htaccess` does all three on Apache and LiteSpeed. The files in a folder never change, so they can be cached for a year.

## Licences

The engine (Siglum) is MIT. BusyTeX, the TeX Live programs, LaTeX packages and fonts keep their own licences, listed in the folder's `NOTICE.txt`. Keep that file with the folder.
