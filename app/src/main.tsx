// SPDX-License-Identifier: AGPL-3.0-only
// The editor page's plain-script fallback (theme page-latex-resume-editor.php) looks for this:
// when it is missing after the page has loaded, the browser could not run the editor.
(window as unknown as { __tllEditorStarted?: boolean }).__tllEditorStarted = true;

import { render } from 'preact';
import { App } from './ui/App.tsx';
import { ErrorBoundary } from './ui/ErrorBoundary.tsx';
import { errorName, trackError } from './analytics.ts';
import './styles/editor.css';

// The WordPress page supplies the font rules itself. Everywhere else, load ours.
if (import.meta.env.VITE_TLL_HOST !== 'wp') void import('./styles/fonts.css');

// Uncaught errors in the editor's own files, by type name only. Errors from other scripts on
// the page (the site's, a browser extension's) are not ours to count, and anything after the
// page starts to unload is the browser tearing things down.
// Worked out when the page runs, on purpose (the folder differs on Local, staging and live).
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
  // A rejection carries no file name; its stack says where it came from.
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
