// SPDX-License-Identifier: AGPL-3.0-only
// The right-hand side: the real PDF, drawn page by page, or the text an ATS reads.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Paper } from '../model/types.ts';
import { closePdf, extractText, openPdf, renderPage } from './pdf.ts';
import { Segmented } from './fields.tsx';
import { IconAlert, IconCheckCircle, IconFit, IconMinus, IconPlus } from './icons.tsx';
import { errorName, trackError, trackOnce } from '../analytics.ts';

/** Why the LaTeX engine could not start. Not the visitor's mistake, so not shown as an error. */
export type EngineProblem = 'no_webassembly' | 'offline' | 'other';

const PROBLEM_TEXT: Record<EngineProblem, string> = {
  no_webassembly: 'This browser cannot make the PDF preview. Your resume is saved. Try a current version of Chrome, Edge, Firefox or Safari.',
  offline: 'You are offline. Your resume is saved. The preview will work again when you are back online.',
  other: 'The PDF preview could not start. Your resume is saved.',
};

export interface PreviewStatus {
  /** 'quiet' shows nothing but keeps the line's room: the engine is starting out of sight. */
  kind: 'quiet' | 'updating' | 'ready' | 'error';
  text: string;
  /** Small secondary text, for example how long the last update took. */
  detail?: string;
}

interface Props {
  pdf: Uint8Array | null;
  /** Goes up by one each time a new PDF arrives. */
  rev: number;
  /** Picture of page 1 shown as the page until the first PDF is drawn. Without one, a blank sheet. */
  placeholder: string | null;
  /** Paper size, so the sheet shown before the first PDF has the real page's shape. */
  paper: Paper;
  status: PreviewStatus;
  pages: number;
  onPages: (pages: number) => void;
  onFit: () => void;
  fitting: boolean;
  canFit: boolean;
  /** More than one page is normal for this style: no warning, no "Fit to one page" nudge. */
  manyPagesOk?: boolean;
  error: string | null;
  /** Set when the engine could not start. Shown as a calm note where the error line goes. */
  problem: EngineProblem | null;
  /** True while "Try again" is under way. */
  retrying: boolean;
  onRetry: () => void;
}

type Mode = 'pdf' | 'text';

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5];
const PAGE_MAX = 820; // widest a page is drawn at 100%
// Page shapes in PDF points, the same numbers the drawn canvas takes its height from.
const PAPER_RATIO: Record<Paper, string> = { letter: '612 / 792', a4: '595.28 / 841.89' };

export function Preview({ pdf, rev, placeholder, paper, status, pages, onPages, onFit, fitting, canFit, manyPagesOk, error, problem, retrying, onRetry }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<Mode>('pdf');
  const [text, setText] = useState('');
  const [drawn, setDrawn] = useState(false);
  // Which PDF is on screen. Tests compare it with `rev` to know the picture is current.
  const [drawnRev, setDrawnRev] = useState(0);
  const [textRev, setTextRev] = useState(0);
  const revRef = useRef(rev);
  revRef.current = rev;

  // Track the room we have, so pages always fit the panel. Measured before the first paint,
  // so the sheet shown while the engine starts never appears at a wrong size first.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => setWidth(stage.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const baseWidth = Math.max(240, Math.min(PAGE_MAX, width - 64));

  // Draw the pages. Old pages stay on screen until the new ones are ready, so nothing flickers.
  useEffect(() => {
    if (!pdf || !width || mode !== 'pdf') return;
    let cancelled = false;
    const drawing = revRef.current;
    (async () => {
      const doc = await openPdf(pdf);
      const canvases: HTMLCanvasElement[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        if (cancelled) break;
        canvases.push(await renderPage(doc, n, baseWidth * zoom));
      }
      if (!cancelled && pagesRef.current) {
        pagesRef.current.replaceChildren(...canvases);
        onPages(doc.numPages);
        setDrawn(true);
        setDrawnRev(drawing);
      }
      closePdf(doc);
    })().catch(err => {
      console.error('Could not draw the PDF preview', err);
      // Counted: the visitor sees no preview, though the PDF was made (stats review, 5 Dec 2026).
      trackError('preview', errorName(err));
    });
    return () => {
      cancelled = true;
    };
  }, [pdf, width, zoom, mode]);

  // The text view.
  useEffect(() => {
    if (!pdf || mode !== 'text') return;
    let cancelled = false;
    const reading = revRef.current;
    extractText(pdf)
      .then(t => {
        if (cancelled) return;
        setText(t);
        setTextRev(reading);
      })
      .catch(err => {
        console.error('Could not read the text of the PDF', err);
        trackError('preview', errorName(err), { view: 'text' });
      });
    return () => {
      cancelled = true;
    };
  }, [pdf, mode]);

  const zoomIndex = ZOOMS.indexOf(zoom);
  const showPlaceholder = !drawn && mode === 'pdf';

  return (
    <div class="preview" data-rev={rev} data-drawn-rev={drawnRev} data-text-rev={textRev}>
      <div class="preview__bar">
        {/* Not a live region: it changes after every pause in typing. What matters is said once,
            by the editor's own announcement (App.tsx); errors have their own alert. */}
        <div class={'status status--' + status.kind}>
          {status.kind === 'quiet' ? (
            // Invisible stand-in that holds the room "Up to date" will take.
            <span class="status__hold" aria-hidden="true">
              <IconCheckCircle size={17} />
              <span class="status__text">Up to date</span>
            </span>
          ) : (
            <>
              {status.kind === 'ready' ? <IconCheckCircle size={17} /> : status.kind === 'error' ? <IconAlert size={17} /> : <span class="spinner" aria-hidden="true" />}
              <span class="status__text">{status.text}</span>
              {status.detail ? <span class="status__detail">{status.detail}</span> : null}
            </>
          )}
        </div>
        <div class="preview__tools">
          {pages > 0 ? <span class={'badge' + (pages > 1 && !manyPagesOk ? ' badge--warn' : '')}>{pages === 1 ? '1 page' : `${pages} pages`}</span> : null}
          {canFit && pages > 1 && !manyPagesOk ? (
            <button type="button" class="btn btn--tinted btn--sm" onClick={onFit} disabled={!pdf || fitting}>
              <IconFit /> {fitting ? 'Fitting...' : 'Fit to one page'}
            </button>
          ) : null}
          <Segmented<Mode>
            label="Preview"
            hideLabel
            value={mode}
            options={[
              { value: 'pdf', label: 'PDF' },
              { value: 'text', label: 'ATS text' },
            ]}
            onChange={next => {
              if (next === 'text') trackOnce('resume_ats_view');
              setMode(next);
            }}
          />
        </div>
      </div>

      {problem ? (
        <div class="banner banner--engine" role="status">
          <div class="banner__text">
            <p>{PROBLEM_TEXT[problem]}</p>
          </div>
          {/* Nothing to try again without WebAssembly: another browser is the only way. */}
          {problem !== 'no_webassembly' ? (
            <button type="button" class="btn btn--primary btn--sm" onClick={onRetry} disabled={retrying} aria-busy={retrying}>
              Try again
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div class="banner banner--error" role="alert">
          <div class="banner__text">
            <p class="banner__title">The last change could not be turned into a PDF</p>
            <p>The preview shows the last version that worked. {error}</p>
          </div>
        </div>
      ) : null}

      <div class="preview__stage" ref={stageRef}>
        {mode === 'text' ? (
          <div class="textview">
            <h2 class="textview__title">What an ATS reads</h2>
            <p class="textview__lead">
              This is the text stored inside your PDF, in the order software reads it. An applicant tracking system starts from exactly this. Every word should be here, in the same order as on the page.
            </p>
            {textRev > 0 ? (
              <pre class={'textview__text' + (textRev !== rev ? ' is-stale' : '')}>{text}</pre>
            ) : (
              <p class="textview__wait">The text will be here in a moment.</p>
            )}
          </div>
        ) : (
          <>
            {/* Stands exactly where the first drawn page will be (same width, shape, top and
                shadow), so the real page takes its place without a jump. */}
            {showPlaceholder ? (
              <div class="page placeholder" style={`width:${baseWidth}px;aspect-ratio:${PAPER_RATIO[paper]}`}>
                {placeholder ? <img class="placeholder__img" src={placeholder} alt="" /> : null}
              </div>
            ) : null}
            <div class="preview__pages" ref={pagesRef} hidden={showPlaceholder} />
          </>
        )}
      </div>

      {mode === 'pdf' && drawn ? (
        <div class="zoom" role="group" aria-label="Zoom">
          <button type="button" class="zoom__btn" aria-label="Zoom out" disabled={zoomIndex <= 0} onClick={() => setZoom(ZOOMS[zoomIndex - 1])}><IconMinus /></button>
          <button type="button" class="zoom__value" aria-label="Reset zoom to 100%" title="Reset zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" class="zoom__btn" aria-label="Zoom in" disabled={zoomIndex >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[zoomIndex + 1])}><IconPlus /></button>
        </div>
      ) : null}
    </div>
  );
}
