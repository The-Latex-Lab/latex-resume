// SPDX-License-Identifier: AGPL-3.0-only
// Two browser features pdf.js uses that its build for older browsers ("legacy", which brings
// the rest) leaves out: Promise.withResolvers and AbortSignal.any (Safari 17.4, Chrome 116 and
// 119, Firefox 121 and 124). Defined here only where the browser has none, before pdf.js loads,
// in the page and in pdf.js's worker. Stats review, 5 Dec 2026: with pdf.js's main build, the
// editor did not start at all before Safari 18.4, and the preview stayed blank in browsers
// older than the last few months.

interface Resolvers<T> {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

const P = Promise as unknown as { withResolvers?: <T>() => Resolvers<T> };
if (typeof P.withResolvers !== 'function') {
  P.withResolvers = function withResolvers<T>(): Resolvers<T> {
    let resolve!: Resolvers<T>['resolve'];
    let reject!: Resolvers<T>['reject'];
    const promise = new Promise<T>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  };
}

const A = (typeof AbortSignal === 'undefined' ? null : AbortSignal) as unknown as { any?: (signals: AbortSignal[]) => AbortSignal } | null;
if (A && typeof A.any !== 'function' && typeof AbortController !== 'undefined') {
  A.any = function any(signals: AbortSignal[]): AbortSignal {
    const controller = new AbortController();
    for (const signal of signals) {
      if (signal.aborted) {
        controller.abort(signal.reason);
        return controller.signal;
      }
    }
    const stop = (signal: AbortSignal) => () => controller.abort(signal.reason);
    for (const signal of signals) signal.addEventListener('abort', stop(signal), { once: true, signal: controller.signal });
    return controller.signal;
  };
}

export {};
