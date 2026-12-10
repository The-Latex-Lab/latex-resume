// SPDX-License-Identifier: AGPL-3.0-only
// Wrapper around Siglum (BusyTeX + TeX Live, WASM). The UI only talks to this file.

import { SiglumCompiler, resolveRuntime } from '@siglum/engine';
import workerUrl from '@siglum/engine/worker?url';
import { config } from '../config.ts';

export interface CompileOutcome {
  ok: boolean;
  stage?: 'engine' | 'latex';
  pdf?: Uint8Array;
  error?: string;
  log?: string;
  ms: number;
}

export type ProgressListener = (stage: string, detail: string) => void;

/** Options for a self-hosted engine folder (engine/make-engine-folder.mjs). No upstream requests. */
function ownRuntime(engineUrl: string): Record<string, unknown> {
  // Absolute: the worker resolves against its own script, not the page.
  const root = new URL(engineUrl, location.href).href.replace(/\/+$/, '');
  return {
    wasmUrl: `${root}/wasm/busytex.wasm`,
    bundlesUrl: root,
    xzwasmUrl: `${root}/xzwasm.js`,
    // Never used (package service is off); set so nothing falls back to upstream.
    ctanProxyUrl: root,
    enableCtan: false,
  };
}

/** Seeds packages missing from the bundles (titlesec, enumitem, xcolor...) into the engine's package cache. */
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

/** On-demand font bundles become eager once fetched, so later compiles don't stall on the same font. */
function keepOnDemandFonts(compiler: SiglumCompiler): void {
  const loaded = [...compiler.bundleManager.bundleCache.keys()].filter((name): name is string => typeof name === 'string' && name.startsWith('ondemand-'));
  if (loaded.length > 0) compiler.eagerBundles = { pdflatex: loaded };
}

export class TexEngine {
  private compiler: SiglumCompiler | null = null;
  private starting: Promise<void> | null = null;
  private listeners = new Set<ProgressListener>();
  startMs = 0;

  onProgress(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(stage: string, detail: string) {
    for (const l of this.listeners) l(stage, detail);
  }

  /** Idempotent. */
  start(): Promise<void> {
    if (!this.starting) {
      this.starting = this.doStart().catch(err => {
        this.starting = null;
        throw err;
      });
    }
    return this.starting;
  }

  /** Forget a failed start so the next compile retries. */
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
    if (typeof WebAssembly !== 'object') throw new Error('This browser has no WebAssembly');
    this.dropCompiler();
    this.emit('loading', 'Starting the LaTeX engine');
    // Self-hosted copy if configured, else Siglum's public server.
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

/** One compile at a time; only the newest pending request runs. */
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
      if (this.waiting === null || !outcome.ok) this.onResult(outcome, tex);
    }
    this.running = false;
    this.onBusy(false);
  }
}
