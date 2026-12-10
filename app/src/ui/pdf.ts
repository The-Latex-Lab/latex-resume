// SPDX-License-Identifier: AGPL-3.0-only
// Reading PDFs in the browser with pdf.js (Mozilla, Apache 2.0): page count, pictures
// of the pages, and the text as software reads it.

// pdf.js's build for older browsers ("legacy"), after the two features it still expects
// (pdf-support.ts). Its main build needs features only the newest browsers have: before Safari
// 18.4 the editor did not start at all, and the preview stayed blank in browsers a few months
// old (stats review, 5 Dec 2026). Order matters: the support file runs first.
import './pdf-support.ts';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { trackError } from '../analytics.ts';

export type PdfDocument = pdfjs.PDFDocumentProxy;

/** pdf.js's worker, with the same support file, started with the first PDF and then kept for
 *  every PDF after it. It is handed to each document as a PDFWorker of our own: a document given
 *  only the port (GlobalWorkerOptions.workerPort) takes the shared PDFWorker as its own and shuts
 *  it down when it is closed, which broke a preview, ATS text or page count still being read. */
let pdfWorker: pdfjs.PDFWorker | null = null;
function sharedWorker(): pdfjs.PDFWorker {
  if (pdfWorker) return pdfWorker;
  const worker = new Worker(new URL('./pdf-worker.ts', import.meta.url), { type: 'module', name: 'pdf' });
  // A worker file that cannot load or run leaves pdf.js waiting with no error of its own: counted.
  worker.addEventListener('error', () => trackError('preview', 'worker_error'), { once: true });
  // pdf.js's own type file gives `port` the type null; its code takes a Worker (as documented).
  type WorkerOptions = ConstructorParameters<typeof pdfjs.PDFWorker>[0];
  pdfWorker = new pdfjs.PDFWorker({ port: worker } as unknown as WorkerOptions);
  return pdfWorker;
}

/** Opens a PDF. The bytes are copied first, because pdf.js takes ownership of what it is given. */
export function openPdf(bytes: Uint8Array): Promise<PdfDocument> {
  return pdfjs.getDocument({ data: bytes.slice(), worker: sharedWorker() }).promise;
}

/** Releases a PDF once we are done with it. */
export function closePdf(doc: PdfDocument) {
  void doc.loadingTask.destroy().catch(() => undefined);
}

export async function countPages(bytes: Uint8Array): Promise<number> {
  const doc = await openPdf(bytes);
  const pages = doc.numPages;
  closePdf(doc);
  return pages;
}

/** Draws one page onto a new canvas, sharp on high-density screens. */
export async function renderPage(doc: PdfDocument, pageNumber: number, cssWidth: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const density = Math.min(window.devicePixelRatio || 1, 2.5);
  const scale = (cssWidth / base.width) * density;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.width = `${Math.round(cssWidth)}px`;
  canvas.style.height = `${Math.round((cssWidth * base.height) / base.width)}px`;
  canvas.className = 'page';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Page ${pageNumber} of your resume`);
  // The "print" intent draws straight away. The default waits for animation frames,
  // which never come while the tab is in the background, so the preview would go stale.
  await page.render({ canvas, viewport, intent: 'print' }).promise;
  return canvas;
}

/** The text of the PDF in the order it is stored, line by line. This is what an
 *  applicant tracking system starts from when it reads a resume. */
export async function extractText(bytes: Uint8Array): Promise<string> {
  const doc = await openPdf(bytes);
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      text += item.str;
      if (item.hasEOL) text += '\n';
    }
    pages.push(text.replace(/[ \t]+\n/g, '\n').trim());
  }
  closePdf(doc);
  return pages.join('\n\n');
}
