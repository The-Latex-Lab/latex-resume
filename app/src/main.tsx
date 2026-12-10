// SPDX-License-Identifier: AGPL-3.0-only
// The host page checks for this flag to detect browsers that cannot run the editor.
(window as unknown as { __tllEditorStarted?: boolean }).__tllEditorStarted = true;

import { render } from 'preact';
import { App } from './ui/App.tsx';
import { ErrorBoundary } from './ui/ErrorBoundary.tsx';
import { errorName, trackError } from './analytics.ts';
import './styles/editor.css';

if (import.meta.env.VITE_TLL_HOST !== 'wp') void import('./styles/fonts.css');

// Uncaught errors from our own files only, type name only, ignoring unload teardown.
const ownFiles = new URL(/* @vite-ignore */ '.', import.meta.url).href;
let leaving = false;
window.addEventListener('pagehide', () => {
  leaving = true;
});
window.addEventListener('error', event => {
  if (leaving || !event.filename || !event.filename.startsWith(ownFiles)) return;
  trackError('script', errorName(event.error));
});
window.addEventListener('unhandledrejection', event => {
  const reason: unknown = event.reason;
  if (leaving || !(reason instanceof Error) || !(reason.stack ?? '').includes(ownFiles)) return;
  trackError('script', errorName(reason));
});

render(
  <ErrorBoundary onError={error => trackError('crash', errorName(error))}>
    <App />
  </ErrorBoundary>,
  document.getElementById('app') as HTMLElement,
);
