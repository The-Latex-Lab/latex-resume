// SPDX-License-Identifier: AGPL-3.0-only
// A thin layer over the in-browser LaTeX engine (Siglum, MIT, built on BusyTeX and TeX Live).
// The rest of the app only talks to this file, so the engine can be swapped without touching the UI.

import { SiglumCompiler, resolveRuntime } from '@siglum/engine';
import workerUrl from '@siglum/engine/worker?url';
import { config } from '../config.ts';

export interface CompileOutcome {
  ok: boolean;
  /** Where a failure happened: starting the engine ('engine'), or the compile itself ('latex').
   *  An engine that cannot start is not the visitor's mistake, so it is shown differently. */
  stage?: 'engine' | 'latex';
  pdf?: Uint8Array;
  /** Short reason when the compile failed. */
  error?: string;
  log?: string;
  /** Time the compile took, in milliseconds. */
  ms: number;
}

export type ProgressListener = (stage: string, detail: string) => void;

/**
 * The engine options for our own copy of its files (engine/make-engine-folder.mjs
 * makes the folder; the layout is the release's own: wasm/, the lists and <bundle>.data.gz at the top).
 * Nothing is requested from the engine project's server: no pointer lookup, no package service.
 */
function ownRuntime(engineUrl: string): Record<string, unknown> {
  // Absolute, because the engine's worker resolves addresses against its own script, not the page.
  // The folder is .../releases/<release id>/, and the engine names its caches after the id it finds
  // there, so a later release never reuses files cached for this one.
  const root = new URL(engineUrl, location.href).href.replace(/\/+$/, '');
  return {
    wasmUrl: `${root}/wasm/busytex.wasm`,
    bundlesUrl: root,
    xzwasmUrl: `${root}/xzwasm.js`,
    // Set so that no part of the engine falls back to another address; never used, as the package
    // service is off. The packages it would have fetched come from extra-packages.json instead.
    ctanProxyUrl: root,
    enableCtan: false,
  };
}

/**
 * Puts the packages that are in no engine bundle (titlesec, enumitem, xcolor, ...) where the engine
 * keeps the files its package service fetched: every compile, and the cached preamble, gets them.
 */
async function loadExtraPackages(compiler: SiglumCompiler, root: string): Promise<void> {
  const response = await fetch(`${root}/extra-packages.json`);
  if (!response.ok) throw new Error(`The LaTeX packages could not be loaded (HTTP ${response.status})`);
  const data = (await response.json()) as { files?: Record<string, string> };
  for (const [path, base64] of Object.entries(data.files ?? {})) {
    const text = atob(base64);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    compiler.ctanFetcher.fileCache.set(path, bytes);
  }
}

/**
 * The font bundles no template uses (ondemand-*, see engine/make-engine-folder.mjs) are fetched
 * by the engine the first time a compile reads one of their fonts: that compile stops at the
 * font, the bundle arrives, and the compile runs again. Once a bundle is here, every later
 * compile loads it from the start ("eager"), instead of stopping at the same font each time.
 * The browser keeps the file, so it is never downloaded twice.
 */
function keepOnDemandFonts(compiler: SiglumCompiler): void {
  const loaded = [...compiler.bundleManager.bundleCache.keys()].filter((name): name is string => typeof name === 'string' && name.startsWith('ondemand-'));
  if (loaded.length > 0) compiler.eagerBundles = { pdflatex: loaded };
}

export class TexEngine {
  private compiler: SiglumCompiler | null = null;
  private starting: Promise<void> | null = null;
  private listeners = new Set<ProgressListener>();
  /** Milliseconds from start() to ready, once known. */
  startMs = 0;

  onProgress(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(stage: string, detail: string) {
    for (const l of this.listeners) l(stage, detail);
  }

  /** Downloads and starts the engine. Safe to call many times. */
  start(): Promise<void> {
    if (!this.starting) {
      this.starting = this.doStart().catch(err => {
        this.starting = null;
        throw err;
      });
    }
    return this.starting;
  }

  /**
   * Clears a start that failed, so the next compile tries again from the beginning.
   * Does nothing while a start is under way or once the engine is ready.
   */
  restart(): void {
    if (this.starting || this.ready) return;
    this.dropCompiler();
  }

  private dropCompiler() {
    try {
      this.compiler?.unload();
    } catch {
      /* a half-started engine may have nothing to unload */
    }
    this.compiler = null;
  }

  private async doStart() {
    const t0 = performance.now();
    // Checked first: without it the engine fails later with a message nobody can act on.
    if (typeof WebAssembly !== 'object') throw new Error('This browser has no WebAssembly');
    // A failed start leaves its worker behind. Let it go before starting a new one.
    this.dropCompiler();
    this.emit('loading', 'Starting the LaTeX engine');
    // Our own copy when the page names one; otherwise the engine project's public server
    // (fine for development, and the fallback while the copy is not on a server yet).
    const own = config.engineUrl ? ownRuntime(config.engineUrl) : null;
    const options = own ?? ((await resolveRuntime()) as unknown as Record<string, unknown>);
    const compiler = new SiglumCompiler({
      ...options,
      workerUrl,
      verbose: false,
      onProgress: (stage: string, detail: string) => this.emit(stage, detail),
    });
    this.compiler = compiler;
    await Promise.all([compiler.init(), own ? loadExtraPackages(compiler, own.bundlesUrl as string) : null]);
    this.startMs = Math.round(performance.now() - t0);
    this.emit('ready', `Engine ready in ${this.startMs} ms`);
  }

  get ready(): boolean {
    return this.compiler !== null && this.compiler.isReady();
  }

  private chain: Promise<unknown> = Promise.resolve();

  /** Compiles LaTeX to PDF. Calls are run one after another, in the order they arrive. */
  compile(tex: string): Promise<CompileOutcome> {
    const run = this.chain.then(() => this.compileNow(tex));
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async compileNow(tex: string): Promise<CompileOutcome> {
    const t0 = performance.now();
    const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
    try {
      await this.start();
    } catch (err) {
      return { ok: false, stage: 'engine', error: message(err), ms: Math.round(performance.now() - t0) };
    }
    try {
      const compiler = this.compiler as SiglumCompiler;
      const result = await compiler.compile(tex, { engine: 'pdflatex' });
      keepOnDemandFonts(compiler);
      const ms = Math.round(performance.now() - t0);
      if (result.success) return { ok: true, pdf: result.pdf, log: result.log, ms };
      return { ok: false, stage: 'latex', error: result.error, log: result.log, ms };
    } catch (err) {
      return { ok: false, stage: 'latex', error: message(err), ms: Math.round(performance.now() - t0) };
    }
  }
}

/** Runs compiles one at a time and always moves on to the newest request,
 *  so fast typing never queues up stale work. */
export class CompileQueue {
  private running = false;
  private waiting: string | null = null;
  private engine: TexEngine;
  private onResult: (outcome: CompileOutcome, tex: string) => void;
  private onBusy: (busy: boolean) => void;

  constructor(engine: TexEngine, onResult: (outcome: CompileOutcome, tex: string) => void, onBusy: (busy: boolean) => void = () => {}) {
    this.engine = engine;
    this.onResult = onResult;
    this.onBusy = onBusy;
  }

  request(tex: string) {
    this.waiting = tex;
    if (!this.running) void this.drain();
  }

  private async drain() {
    this.running = true;
    this.onBusy(true);
    while (this.waiting !== null) {
      const tex = this.waiting;
      this.waiting = null;
      const outcome = await this.engine.compile(tex);
      // Skip the result when something newer is already waiting, unless it is an error worth showing.
      if (this.waiting === null || !outcome.ok) this.onResult(outcome, tex);
    }
    this.running = false;
    this.onBusy(false);
  }
}
