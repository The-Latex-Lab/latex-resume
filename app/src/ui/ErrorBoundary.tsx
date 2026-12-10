// SPDX-License-Identifier: AGPL-3.0-only
// A calm recovery screen instead of a blank page when a part of the editor throws.
// The resume itself is safe in localStorage, so the screen says so and offers a way out.

import { Component, createRef } from 'preact';
import type { ComponentChildren } from 'preact';
import { rawDraftText } from '../model/store.ts';
import { config } from '../config.ts';

interface Props {
  children?: ComponentChildren;
  /** Called once when an error is caught. For the error reporting that comes later. */
  onError?: (error: unknown) => void;
}

interface State {
  failed: boolean;
}

/** The saved draft as it is kept, or null. Never throws: the screen must stand. */
function savedText(): string | null {
  try {
    return rawDraftText();
  } catch {
    return null;
  }
}

// A copy of the helper in App.tsx: the app's own code may be what broke.
function saveCopy() {
  try {
    const text = savedText();
    if (text === null) return;
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'My-Resume.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch {
    /* nothing more to try; the screen stays and Reload still works */
  }
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };
  reported = false;
  reloadRef = createRef<HTMLButtonElement>();

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    // The error object only: it carries no visitor text.
    console.error(error);
    if (this.reported) return;
    this.reported = true;
    try {
      this.props.onError?.(error);
    } catch {
      /* a failing reporter must not take the screen down too */
    }
  }

  componentDidUpdate(_: Props, previous: State) {
    // Keyboard users land on the way out the moment the screen appears.
    if (this.state.failed && !previous.failed) this.reloadRef.current?.focus();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const hasDraft = savedText() !== null;
    return (
      <div class="recovery">
        <div class="recovery__card" role="alert">
          <h1 class="recovery__title">Something went wrong</h1>
          <p class="recovery__message">Your resume is still saved in this browser.</p>
          <div class="recovery__actions">
            <button type="button" class="btn btn--primary" ref={this.reloadRef} onClick={() => location.reload()}>
              Reload the editor
            </button>
            {hasDraft && (
              <button type="button" class="btn btn--gray" onClick={saveCopy}>
                Save a copy to a file
              </button>
            )}
          </div>
          <a class="text-btn recovery__link" href={config.galleryUrl}>
            Back to the templates
          </a>
        </div>
      </div>
    );
  }
}
