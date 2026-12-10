// SPDX-License-Identifier: AGPL-3.0-only
// The editor: content, design and LaTeX on the left, the live PDF on the right.

import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Resume, ResumeMeta } from '../model/types.ts';
import { cloneResume } from '../model/presets.ts';
import { exampleResume, fileBase, keepPrevious, loadPrevious, parseResume, saveDraft, saveOrigin, startingResume } from '../model/store.ts';
import { getDesign, renderResume } from '../latex/render.ts';
import { CompileQueue, TexEngine } from '../engine/engine.ts';
import type { CompileOutcome } from '../engine/engine.ts';
import { ContentPanel } from './ContentPanel.tsx';
import { DesignPanel } from './DesignPanel.tsx';
import { CodePanel } from './CodePanel.tsx';
import { Preview } from './Preview.tsx';
import { Help } from './Help.tsx';
import type { EngineProblem, PreviewStatus } from './Preview.tsx';
import { ConfirmDialog, Menu, Segmented } from './fields.tsx';
import { countPages } from './pdf.ts';
import { LATEX_EXPORT, LATEX_VIEW, config, preview } from '../config.ts';
import { compileErrorLabel, flushEvents, track, trackError, trackOnce } from '../analytics.ts';
import { IconAlert, IconCheck, IconCheckCircle, IconChevronDown, IconChevronLeft, IconCode, IconDoc, IconDownload, IconEllipsis, IconExternal, IconFolder, IconReset, IconUndo } from './icons.tsx';

type Tab = 'content' | 'design' | 'code';
type View = 'edit' | 'preview';

const engine = new TexEngine();
// For the "first PDF" timing: when this module, and so the editor, started.
const startedAt = performance.now();
// Start downloading the engine the moment the editor opens.
void engine.start().catch(() => {
  /* reported through the first compile */
});

// In development only: lets a test reach the engine from the browser console.
if (import.meta.env.DEV) (window as unknown as { __tll?: unknown }).__tll = { engine };

const params = new URLSearchParams(location.search);
const start = startingResume({ preset: params.get('preset'), design: params.get('template') });
// The template in the address has done its job. Without it, a reload opens the resume
// kept in this browser instead of the example again.
if (params.has('preset') || params.has('template')) {
  params.delete('preset');
  params.delete('template');
  const rest = params.toString();
  try {
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  } catch {
    /* not allowed here: the address just stays as it was */
  }
}

// An example opened from the gallery has a ready-made picture of its first page. It stands in
// as the page while the engine starts, so the editor looks ready at once. A reload of an
// example nobody has changed is still exactly that page, so it gets the picture too.
const placeholder = (!start.fromDraft || start.untouched) && start.presetId !== 'blank' ? preview(`${start.resume.meta.design}-${start.presetId}`) : null;

const UPDATING: PreviewStatus = { kind: 'updating', text: 'Updating' };
/** The first PDF is slow to come: the engine is still downloading (a slow connection, first visit). */
const SLOW_START: PreviewStatus = { kind: 'updating', text: 'Getting the LaTeX engine ready', detail: 'first visit only' };
// With the picture on screen there is nothing to say yet. Without one, a short note.
const FIRST_STATUS: PreviewStatus = placeholder ? { kind: 'quiet', text: '' } : { kind: 'updating', text: 'Opening your resume' };

/** Why the engine could not start, as far as the browser can tell. */
function engineProblem(): EngineProblem {
  if (typeof WebAssembly !== 'object') return 'no_webassembly';
  if (navigator.onLine === false) return 'offline';
  return 'other';
}

/** The engine's first error line, in plain words: "Line 59: Undefined control sequence." */
function shortError(outcome: CompileOutcome): string {
  const first = (outcome.error || 'Unknown error').split('\n').find(line => line.trim()) || 'Unknown error';
  const text = first.trim().replace(/^\/?[\w.-]+\.tex:(\d+):\s*/, 'Line $1: ');
  return text.length > 220 ? text.slice(0, 220) + '...' : text;
}

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Overleaf's documented "Open in Overleaf" form, as the LaTeXdiff tool already uses it. */
function openInOverleaf(tex: string) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = 'https://www.overleaf.com/docs';
  form.target = '_blank';
  form.rel = 'noopener';
  const snip = document.createElement('input');
  snip.type = 'hidden';
  snip.name = 'encoded_snip';
  snip.value = encodeURIComponent(tex);
  form.appendChild(snip);
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

/** Settings to try, from gentle to tight, when squeezing a resume onto one page. */
function fitLadder(meta: ResumeMeta): ResumeMeta[] {
  const steps: Array<Partial<ResumeMeta>> = [
    { spacing: 0.95 },
    { spacing: 0.9 },
    { spacing: 0.9, margin: 0.45 },
    { spacing: 0.85, margin: 0.45 },
    { spacing: 0.85, margin: 0.4 },
    { spacing: 0.8, margin: 0.4 },
    { fontSize: 10, spacing: 0.9, margin: 0.45 },
    { fontSize: 10, spacing: 0.85, margin: 0.4 },
    { fontSize: 10, spacing: 0.8, margin: 0.35 },
  ];
  return steps
    .map(step => ({
      ...meta,
      ...step,
      spacing: Math.min(meta.spacing, step.spacing ?? meta.spacing),
      margin: Math.min(meta.margin, step.margin ?? meta.margin),
      fontSize: (step.fontSize ? Math.min(meta.fontSize, step.fontSize) : meta.fontSize) as ResumeMeta['fontSize'],
    }))
    .filter(m => m.spacing !== meta.spacing || m.margin !== meta.margin || m.fontSize !== meta.fontSize);
}

interface Toast {
  text: string;
  tone: 'ok' | 'warn';
}

export function App() {
  const [resume, setResume] = useState<Resume>(start.resume);
  const [tab, setTab] = useState<Tab>('content');
  const [openSection, setOpenSection] = useState<string | null>('contact');
  const [view, setView] = useState<View>('edit');
  const [code, setCode] = useState<string | null>(null);
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [rev, setRev] = useState(0);
  const [pages, setPages] = useState(0);
  const [status, setStatus] = useState<PreviewStatus>(FIRST_STATUS);
  const [error, setError] = useState<string | null>(null);
  // The engine could not start: a calm note in place of the error line, with a way to try again.
  const [problem, setProblem] = useState<EngineProblem | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [fitting, setFitting] = useState(false);
  const [saved, setSaved] = useState(start.fromDraft || start.pristine);
  const [confirmReset, setConfirmReset] = useState(false);
  // A template was picked in the gallery while a resume was in progress: ask which to keep.
  const [offer, setOffer] = useState(start.offer);
  const [presetId, setPresetId] = useState(start.presetId);
  const [hasPrevious, setHasPrevious] = useState(() => loadPrevious() !== null);
  // True while the resume on screen is an example nobody has changed yet.
  const untouched = useRef(false);
  const [toast, setToast] = useState<Toast | null>(null);
  // Said once to screen readers (the status line itself stays quiet): the first PDF, a slow start.
  const [announcement, setAnnouncement] = useState('');
  // Download PDF was pressed before the first PDF existed: it waits, then downloads by itself.
  const [preparing, setPreparing] = useState(false);
  const hasPdf = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // For the usage events: true once the resume is no longer an untouched example.
  const edited = useRef(start.fromDraft && !start.untouched);
  // The style and example on screen, for events sent from callbacks made only once.
  const current = useRef({ design: resume.meta.design, preset: presetId, codeMode: false });
  current.current = { design: resume.meta.design, preset: presetId, codeMode: code !== null };

  const rendered = useMemo(() => renderResume(resume), [resume]);
  const source = code ?? rendered.tex;
  const design = getDesign(resume.meta.design);

  // Ids and fixed labels only: what the resume says never goes into an event.
  useEffect(() => {
    trackOnce('resume_editor_open', {
      design: start.resume.meta.design,
      preset: start.presetId,
      // Not "source": GA4 reads an event parameter of that name as the visit's traffic source,
      // and credited editor visits to "example" or "saved" (found 27 Nov 2026).
      opened_from: start.fromDraft ? 'saved' : start.presetId === 'blank' ? 'blank' : 'example',
      own_engine: config.engineUrl !== '',
    });
    if (start.unreadable) trackError('unreadable');
  }, []);

  /** The person changed the resume (the form, the design or the code), as opposed to the editor replacing it. */
  const noteEdit = useCallback(() => {
    edited.current = true;
    trackOnce('resume_first_edit', { design: current.current.design, preset: current.current.preset });
  }, []);

  const update = useCallback(
    (change: (draft: Resume) => void) => {
      noteEdit();
      setResume(prev => {
        const next = cloneResume(prev);
        change(next);
        return next;
      });
    },
    [noteEdit],
  );

  const say = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const next = { text, tone };
    setToast(next);
    window.setTimeout(() => setToast(current => (current === next ? null : current)), 4200);
  }, []);

  // A saved resume that could not be read has been set aside. Say so, once.
  useEffect(() => {
    if (start.unreadable) say('We could not read the resume saved in this browser. A copy of it has been kept.', 'warn');
  }, [say]);

  // One queue for the whole session: the newest request wins.
  const queue = useMemo(
    () =>
      new CompileQueue(
        engine,
        outcome => {
          if (outcome.ok && outcome.pdf) {
            const first = !hasPdf.current;
            hasPdf.current = true;
            if (first) {
              trackOnce('resume_first_pdf', { ms: Math.round((performance.now() - startedAt) / 100) * 100, design: current.current.design });
              setAnnouncement('Your PDF preview is ready');
            }
            setPdf(outcome.pdf);
            setRev(r => r + 1);
            setError(null);
            setProblem(null);
            setRetrying(false);
            // The time is only worth showing when a real compile ran (a cached PDF comes back at once).
            setStatus({ kind: 'ready', text: 'Up to date', detail: !first && outcome.ms >= 100 ? `${(outcome.ms / 1000).toFixed(1)} s` : undefined });
          } else if (outcome.stage === 'engine') {
            // Not the visitor's mistake: no LaTeX error line, a calm note instead.
            const why = engineProblem();
            setProblem(why);
            setRetrying(false);
            setError(null);
            setStatus({ kind: 'error', text: 'Preview paused' });
            trackError('engine_start', why);
          } else {
            setProblem(null);
            setRetrying(false);
            setError(shortError(outcome));
            setStatus({ kind: 'error', text: 'Could not update' });
            // "form": the LaTeX we wrote failed, which is our bug; "code": the visitor's own LaTeX.
            trackError('compile', compileErrorLabel(outcome.error), { mode: current.current.codeMode ? 'code' : 'form' });
          }
        },
        busy => {
          if (!busy) return;
          // Before the first PDF the engine starts out of sight: only a retry after an error says so.
          if (hasPdf.current) setStatus(UPDATING);
          else setStatus(current => (current.kind === 'error' ? UPDATING : current));
        },
      ),
    [],
  );

  /** "Try again" on the engine note: forget the failed start and compile what is on screen. */
  const retryEngine = useCallback(() => {
    setRetrying(true);
    engine.restart();
    queue.request(source);
  }, [queue, source]);

  // A change before the first PDF means the picture no longer matches what was typed.
  const firstSource = useRef(source);
  useEffect(() => {
    if (!hasPdf.current && source !== firstSource.current) setStatus(current => (current.kind === 'quiet' ? UPDATING : current));
  }, [source]);

  // The first visit downloads the LaTeX engine (about 30 MB with compression): seconds at home,
  // two to three minutes on a slow phone connection. When someone waits for the first PDF (they
  // typed, or pressed Download) and it has not come after a few seconds, say what is happening.
  const waitingForFirst = status.kind === 'updating' || preparing;
  useEffect(() => {
    if (hasPdf.current || !waitingForFirst) return;
    const timer = window.setTimeout(() => {
      if (!hasPdf.current) {
        setStatus(current => (current.kind === 'updating' || current.kind === 'quiet' ? SLOW_START : current));
        setAnnouncement(`${SLOW_START.text}, ${SLOW_START.detail}`);
      }
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [waitingForFirst]);

  // Compile shortly after the person stops typing. The very first compile starts at once.
  const firstCompile = useRef(true);
  useEffect(() => {
    const delay = firstCompile.current ? 0 : 400;
    firstCompile.current = false;
    const timer = window.setTimeout(() => queue.request(source), delay);
    return () => window.clearTimeout(timer);
  }, [source, queue]);

  // Keep the draft in this browser.
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    // An example that was only just opened is kept as "not changed yet", so that picking
    // another template later replaces it without a question. Anything else is the person's work.
    const edited = !untouched.current;
    untouched.current = false;
    const timer = window.setTimeout(
      () => {
        const ok = saveDraft(resume);
        if (ok) saveOrigin({ preset: presetId, edited });
        setSaved(ok);
      },
      edited ? 500 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [resume, presetId]);

  // People press save out of habit. Save, say so, and keep the browser's dialog away.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const ok = saveDraft(resume);
        if (ok) saveOrigin({ preset: presetId, edited: true });
        setSaved(ok);
        say(ok ? 'Saved in this browser' : 'This browser would not let us save', ok ? 'ok' : 'warn');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resume, presetId, say]);

  const fitToOnePage = useCallback(async () => {
    if (!pdf || code !== null) return;
    setFitting(true);
    try {
      if ((await countPages(pdf)) <= 1) {
        track('resume_fit_one_page', { result: 'already_fits' });
        say('It already fits on one page');
        return;
      }
      for (const meta of fitLadder(resume.meta)) {
        const candidate: Resume = { ...cloneResume(resume), meta };
        const outcome = await engine.compile(renderResume(candidate).tex);
        if (outcome.ok && outcome.pdf && (await countPages(outcome.pdf)) <= 1) {
          setResume(candidate);
          edited.current = true;
          track('resume_fit_one_page', { result: 'fitted' });
          say('Fitted to one page');
          return;
        }
      }
      track('resume_fit_one_page', { result: 'too_long' });
      say('Too much text for one page at a readable size. Try removing a few lines.', 'warn');
    } finally {
      setFitting(false);
    }
  }, [pdf, code, resume, say]);

  /** The PDF for exactly what is on screen now, compiling first if the preview is behind. */
  const freshPdf = useCallback(async (): Promise<Uint8Array | null> => {
    const outcome = await engine.compile(source);
    return outcome.ok && outcome.pdf ? outcome.pdf : null;
  }, [source]);

  const downloadPdf = async () => {
    if (preparing) return;
    // Before the first PDF this can take a few seconds, so the button shows it is working.
    const waiting = !hasPdf.current;
    if (waiting) setPreparing(true);
    try {
      const bytes = await freshPdf();
      if (!bytes) return say('The PDF could not be made. See the note above the preview.', 'warn');
      download(`${fileBase(resume)}.pdf`, bytes.slice(), 'application/pdf');
      // Counted at once and sent at once: people often close the tab right after a download, and
      // this is the number the product is steered by. The page count is the downloaded PDF's own:
      // the one on screen is 0 in the text view or before the preview is drawn (stats, 5 Dec 2026).
      // At most 3 seconds, so a PDF reader that never answers cannot cost us the download event.
      const pageCount = await Promise.race([countPages(bytes), new Promise<number>(resolve => setTimeout(() => resolve(pages), 3000))]).catch(() => pages);
      track('resume_download_pdf', { design: resume.meta.design, pages: pageCount, edited: edited.current, code_mode: code !== null });
      flushEvents();
      say('PDF downloaded');
    } finally {
      if (waiting) setPreparing(false);
    }
  };
  const downloadTex = () => {
    download(`${fileBase(resume)}.tex`, source, 'application/x-tex');
    say('LaTeX file downloaded');
  };
  const saveCopy = () => {
    download(`${fileBase(resume)}.json`, JSON.stringify(resume, null, 2), 'application/json');
    track('resume_save_copy');
    say('Copy saved to a file');
  };
  const openCopy = async (file: File | undefined) => {
    if (!file) return;
    // A resume saved from this editor is a few kilobytes. A file far larger than that is the
    // wrong file, and reading all of it could freeze the tab, so it is not read at all.
    if (file.size > 5 * 1024 * 1024) return say('That file is not a resume saved from this editor', 'warn');
    let text: string;
    try {
      text = await file.text();
    } catch {
      return say('That file could not be read', 'warn');
    }
    const loaded = parseResume(text);
    if (!loaded) return say('That file is not a resume saved from this editor', 'warn');
    setHasPrevious(keepPrevious(resume) || hasPrevious);
    setCode(null);
    setResume(loaded);
    edited.current = true;
    track('resume_open_copy');
    say('Resume opened');
  };

  /** Puts an example on screen in place of the current resume, which is kept so it can be brought back. */
  const openExample = (id: string, look: Resume['meta']['design'] | null) => {
    setHasPrevious(keepPrevious(resume) || hasPrevious);
    untouched.current = true;
    edited.current = false;
    setCode(null);
    setPresetId(id);
    setResume(exampleResume(id, look));
  };

  const reset = () => {
    // The look and the paper size are choices, not typing: they stay.
    const fresh = exampleResume(presetId, resume.meta.design);
    fresh.meta.paper = resume.meta.paper;
    setHasPrevious(keepPrevious(resume) || hasPrevious);
    untouched.current = true;
    edited.current = false;
    setCode(null);
    setResume(fresh);
    setConfirmReset(false);
    track('resume_start_over');
    say('Started over from the example');
  };

  /** Swaps the resume on screen with the one that was replaced last, so neither is lost. */
  const bringBack = () => {
    const earlier = loadPrevious();
    if (!earlier) return setHasPrevious(false);
    keepPrevious(resume);
    setCode(null);
    setResume(earlier);
    // Most likely the person's own work; an example brought back counts too, which is rare.
    edited.current = true;
    track('resume_bring_back');
    say('Your earlier resume is back');
  };

  // The answer to "you already have a resume": keep it (in the look that was picked), or use the example.
  const keepMine = () => {
    const look = offer?.design;
    setOffer(null);
    track('resume_keep_or_open', { choice: 'keep' });
    if (look && look !== resume.meta.design) {
      // The editor's doing, not an edit: setResume directly, so it is not counted as one.
      setResume(prev => ({ ...cloneResume(prev), meta: { ...prev.meta, design: look } }));
      say(`Your resume is now in the ${getDesign(look).name} template`);
    }
  };
  const openOffered = () => {
    if (!offer) return;
    track('resume_keep_or_open', { choice: 'open' });
    openExample(offer.presetId, offer.design);
    setOffer(null);
    say('Example opened. Your earlier resume is under More.');
  };

  const tabs: Array<{ value: Tab; label: string }> = [
    { value: 'content', label: 'Content' },
    { value: 'design', label: 'Design' },
  ];
  if (LATEX_VIEW) tabs.push({ value: 'code', label: 'LaTeX' });

  const openTab = (next: Tab) => {
    if (next === 'code') trackOnce('resume_code_view');
    setTab(next);
  };

  return (
    <div class={`app app--${view}`}>
      <h1 class="sr-only">LaTeX resume editor</h1>
      <div class="sr-only" role="status" aria-live="polite">{announcement}</div>
      <header class="toolbar">
        {/* The name is also the label: on phones the word is hidden and only the arrow shows. */}
        <a class="toolbar__back" href={config.galleryUrl} aria-label="Templates">
          <IconChevronLeft size={18} />
          <span>Templates</span>
        </a>
        <div class="toolbar__doc">
          <span class="toolbar__name">{resume.basics.name || 'Your resume'}</span>
          <span class="toolbar__meta">
            {design.name}
            {code !== null ? ' · Editing LaTeX' : ''}
            {saved ? (
              <span class="toolbar__saved">
                <IconCheck size={12} /> Saved
              </span>
            ) : null}
          </span>
        </div>
        <div class="toolbar__actions">
          <Menu
            label="More"
            trigger={<IconEllipsis size={20} />}
            width={250}
            items={[
              { key: 'save', label: 'Save a copy to a file', icon: <IconDownload />, onSelect: saveCopy },
              { key: 'open', label: 'Open a saved copy', icon: <IconFolder />, onSelect: () => fileInput.current?.click() },
              ...(hasPrevious ? [{ key: 'back', label: 'Bring back my earlier resume', icon: <IconUndo />, onSelect: bringBack }] : []),
              { key: 'line', divider: true },
              ...(config.noticesUrl ? [{ key: 'licences', label: 'Open-source licences', icon: <IconDoc />, onSelect: () => window.open(config.noticesUrl, '_blank', 'noopener') }] : []),
              { key: 'reset', label: 'Start over', icon: <IconReset />, danger: true, onSelect: () => setConfirmReset(true) },
            ]}
          />
          <Help />
          {LATEX_EXPORT ? (
            <Menu
              label="Download"
              triggerClass="btn btn--primary"
              trigger={
                <>
                  <IconDownload /> Download <IconChevronDown size={14} />
                </>
              }
              width={300}
              items={[
                { key: 'pdf', label: 'PDF', hint: 'The file you send to employers', icon: <IconDoc size={20} />, onSelect: downloadPdf },
                { key: 'tex', label: 'LaTeX source (.tex)', hint: 'Keep it, or compile it anywhere', icon: <IconCode size={20} />, onSelect: downloadTex },
                { key: 'overleaf', label: 'Open in Overleaf', hint: 'Continue with the code there', icon: <IconExternal size={20} />, onSelect: () => openInOverleaf(source) },
              ]}
            />
          ) : (
            <button type="button" class={'btn btn--primary btn--download' + (preparing ? ' is-busy' : '')} onClick={downloadPdf} disabled={preparing} aria-busy={preparing}>
              {preparing ? <span class="spinner spinner--light" aria-hidden="true" /> : <IconDownload />}
              {/* Both labels share one cell, so the button keeps its width when they swap. */}
              <span class="btn__swap">
                <span class={preparing ? 'is-off' : undefined}>Download PDF</span>
                <span class={preparing ? undefined : 'is-off'}>Preparing</span>
              </span>
            </button>
          )}
        </div>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={e => { const input = e.currentTarget as HTMLInputElement; void openCopy(input.files?.[0]); input.value = ''; }} />
      </header>

      <div class="viewswitch">
        <Segmented<View>
          label="Show"
          hideLabel
          size="large"
          value={view}
          options={[
            { value: 'edit', label: 'Edit' },
            { value: 'preview', label: 'Preview' },
          ]}
          onChange={setView}
        />
      </div>

      <main class="workspace">
        <aside class="side" aria-label="Editor">
          <div class="side__tabs">
            <Segmented<Tab>
              label="Editor section"
              hideLabel
              size="large"
              value={tab}
              options={tabs}
              onChange={openTab}
            />
          </div>
          <div class="panel">
            {code !== null && tab !== 'code' ? (
              <div class="panel-body">
                <div class="banner banner--accent banner--stack">
                  <div class="banner__text">
                    <p class="banner__title">The form is paused</p>
                    <p>You are editing the LaTeX directly, so the preview follows the code. Go back to the form to use these controls again.</p>
                  </div>
                  <div class="banner__actions">
                    <button type="button" class="btn btn--tinted btn--sm" onClick={() => openTab('code')}>Show the LaTeX</button>
                    <button type="button" class="btn btn--gray btn--sm" onClick={() => setCode(null)}>Back to the form</button>
                  </div>
                </div>
              </div>
            ) : tab === 'content' ? (
              <ContentPanel resume={resume} update={update} open={openSection} onOpen={setOpenSection} />
            ) : tab === 'design' ? (
              <DesignPanel resume={resume} update={update} onFit={fitToOnePage} fitting={fitting} />
            ) : LATEX_VIEW ? (
              <CodePanel
                generated={rendered.tex}
                code={code}
                onEdit={next => {
                  noteEdit();
                  setCode(next);
                }}
                onStartEditing={() => {
                  trackOnce('resume_code_edit');
                  setCode(rendered.tex);
                }}
                onBackToForm={() => setCode(null)}
              />
            ) : null}
          </div>
        </aside>

        <div class="main">
          {rendered.warnings.length && code === null ? (
            <div class="banner banner--flush" role="status">
              <div class="banner__text">
                <p>{rendered.warnings.length === 1 ? rendered.warnings[0] : `${rendered.warnings.length} characters are not supported yet and were replaced with "?".`}</p>
              </div>
            </div>
          ) : null}
          <Preview pdf={pdf} rev={rev} placeholder={placeholder} paper={resume.meta.paper} status={status} pages={pages} onPages={setPages} onFit={fitToOnePage} fitting={fitting} canFit={code === null} manyPagesOk={!!design.multiPage} error={error} problem={problem} retrying={retrying} onRetry={retryEngine} />
        </div>
      </main>

      <ConfirmDialog
        open={confirmReset}
        title="Start over?"
        message="Everything you typed is replaced with the example. If you change your mind, the More menu can bring it back."
        confirmLabel="Start over"
        danger
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />

      <ConfirmDialog
        open={offer !== null}
        title="You have a resume in progress"
        message={
          offer?.design && offer.design !== resume.meta.design
            ? `Keep it and switch it to the ${getDesign(offer.design).name} template, or open the example instead. Your content is not lost either way.`
            : 'Keep working on it, or open the example instead. Your content is not lost either way.'
        }
        cancelLabel="Keep my resume"
        confirmLabel="Open the example"
        preferCancel
        onConfirm={openOffered}
        onCancel={keepMine}
      />

      {/* Always on the page, so screen readers announce what appears in it. */}
      <div class="toast-region" role="status" aria-live="polite">
        {toast ? (
          <div class={'toast toast--' + toast.tone}>
            {toast.tone === 'ok' ? <IconCheckCircle size={18} /> : <IconAlert size={18} />}
            <span>{toast.text}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
