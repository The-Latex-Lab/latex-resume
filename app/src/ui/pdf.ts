// SPDX-License-Identifier: AGPL-3.0-only

// Legacy pdf.js build: the main one breaks Safari < 18.4. pdf-support.ts must load first.
import './pdf-support.ts';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { trackError } from '../analytics.ts';

export type PdfDocument = pdfjs.PDFDocumentProxy;

/** One shared worker. Passed as our own PDFWorker: with workerPort alone, closing any document
 *  shuts the worker down under the others. */
let pdfWorker: pdfjs.PDFWorker | null = null;
function sharedWorker(): pdfjs.PDFWorker {
  if (pdfWorker) return pdfWorker;
  const worker = new Worker(new URL('./pdf-worker.ts', import.meta.url), { type: 'module', name: 'pdf' });
  // pdf.js hangs silently if the worker fails to load.
  worker.addEventListener('error', () => trackError('preview', 'worker_error'), { once: true });
  // pdf.js types say null; the runtime takes a Worker.
  type WorkerOptions = ConstructorParameters<typeof pdfjs.PDFWorker>[0];
  pdfWorker = new pdfjs.PDFWorker({ port: worker } as unknown as WorkerOptions);
  return pdfWorker;
}

/** Copies the bytes: pdf.js detaches the buffer it is given. */
export function openPdf(bytes: Uint8Array): Promise<PdfDocument> {
  return pdfjs.getDocument({ data: bytes.slice(), worker: sharedWorker() }).promise;
}

export function closePdf(doc: PdfDocument) {
  void doc.loadingTask.destroy().catch(() => undefined);
}

export async function countPages(bytes: Uint8Array): Promise<number> {
  const doc = await openPdf(bytes);
  const pages = doc.numPages;
  closePdf(doc);
  return pages;
}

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
  // "print" renders without rAF, so background tabs still update.
  await page.render({ canvas, viewport, intent: 'print' }).promise;
  return canvas;
}

/** Text in stored order: what an ATS starts from. */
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
