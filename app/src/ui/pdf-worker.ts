// SPDX-License-Identifier: AGPL-3.0-only
// pdf.js's worker (it reads the PDF off the page's thread), after the two features it needs that
// older browsers lack (pdf-support.ts). Started by pdf.ts.
import './pdf-support.ts';
import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
