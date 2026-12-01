// Keeping the address bar and history in step with the app (PLAN 4b). Framework-free:
// `AppState.startUrlSync()` feeds it the serialized state (`url-state.ts`) from an effect,
// and applies popped entries itself.
//
// History rules: switching tab or opening a dialog pushes an entry, so Back returns to
// the previous tab or closes the dialog. Filters, search, sort, page, view and the
// comparison replace the current entry (search typing after a pause). Closing a dialog
// from the page steps back over the entry its opening pushed, so Back doesn't reopen
// it. In `?embed` (someone else's page) every change replaces: the host page's Back
// button stays theirs.

import { onlySearchDiffers, ownedQuery, withState, type View } from './url-state';

/**
 * The page's location and history, injectable for tests. History calls may throw (some
 * browsers restrict them on file://); then the URL just isn't updated.
 */
export interface UrlHost {
  search(): string;
  /** Whether the current history entry is one a dialog pushed (`history.state` marker). */
  dialogEntry(): boolean;
  replace(search: string, dialogEntry: boolean): void;
  push(search: string, dialogEntry: boolean): void;
  back(): void;
  /** Subscribe to popstate; returns the unsubscribe function. */
  listen(onPop: () => void): () => void;
}

const DIALOG_MARK = 'cpnSeedDialog';

/** The real location/history, or null outside a browser (unit tests of other glue). */
export function browserHost(): UrlHost | null {
  if (typeof window === 'undefined' || !window.history) return null;
  const url = (search: string) => window.location.pathname + search + window.location.hash;
  const mark = (dialog: boolean) => (dialog ? { [DIALOG_MARK]: true } : null);
  const safely = (fn: () => void) => {
    try {
      fn();
    } catch {
      // History blocked (sandboxed frame, file:// restrictions): the URL stays as it is.
    }
  };
  return {
    search: () => window.location.search,
    dialogEntry: () => {
      const state: unknown = window.history.state;
      return !!(state && typeof state === 'object' && DIALOG_MARK in state);
    },
    replace: (search, dialog) =>
      safely(() => window.history.replaceState(mark(dialog), '', url(search))),
    push: (search, dialog) => safely(() => window.history.pushState(mark(dialog), '', url(search))),
    back: () => window.history.back(),
    listen: (onPop) => {
      window.addEventListener('popstate', onPop);
      return () => window.removeEventListener('popstate', onPop);
    },
  };
}

/** Search typing is written to the URL once the viewer pauses. */
export const SEARCH_URL_DELAY_MS = 400;

/** What is on screen when a query is written: the tab, and whether a dialog is open. */
export interface Shown {
  tab: View;
  dialog: boolean;
}

export class UrlSync {
  readonly #host: UrlHost;
  /** Inside someone else's page (`?embed`): never push. */
  readonly #embed: boolean;
  readonly #shown: () => Shown;
  /** The state last written to (or read from) the URL. */
  #written: ({ query: string } & Shown) | null = null;
  #pendingSearch: { timer: ReturnType<typeof setTimeout>; query: string } | null = null;
  #leaveDialogEntry = false;

  constructor(host: UrlHost, opts: { embed: boolean; shown: () => Shown }) {
    this.#host = host;
    this.#embed = opts.embed;
    this.#shown = opts.shown;
  }

  /**
   * The open dialog is leading somewhere new ("show these products"): the next write
   * replaces the dialog's entry with that view, so Back returns to where the dialog was
   * opened.
   */
  leaveDialogEntry(): void {
    this.#leaveDialogEntry = true;
  }

  /** Write the state's query (null: nothing to write yet, the catalog is loading). */
  write(query: string | null): void {
    if (query === null) return;
    const host = this.#host;
    const before = this.#written;
    if (before?.query === query) return;
    const now = { query, ...this.#shown() };
    this.#written = now;
    if (!before) {
      // First write after loading: tidy the link (drop invalid or default values).
      this.#replace(query);
      return;
    }
    const navigable = !this.#embed;
    const inDialogEntry = before.dialog && host.dialogEntry();
    if (this.#leaveDialogEntry) {
      this.#leaveDialogEntry = false;
      this.cancel();
      this.#replace(query);
      return;
    }
    if (navigable && inDialogEntry && !now.dialog && before.tab === now.tab) {
      // Closed from the page: go back over the dialog's entry (the previous entry is this
      // same view without the dialog), so Back doesn't reopen it. popstate re-applies it.
      this.cancel();
      host.back();
      return;
    }
    const opened = !before.dialog && now.dialog;
    // A tab switch from inside a pushed dialog entry reuses that entry: Back then returns
    // to the page the dialog was opened from.
    const switched = before.tab !== now.tab && !inDialogEntry;
    if (navigable && (opened || switched)) {
      this.#flushPendingSearch();
      host.push(withState(host.search(), query), now.dialog);
      return;
    }
    if (onlySearchDiffers(before.query, query)) {
      this.cancel();
      const timer = setTimeout(() => this.#flushPendingSearch(), SEARCH_URL_DELAY_MS);
      this.#pendingSearch = { timer, query };
      return;
    }
    this.cancel();
    this.#replace(query);
  }

  /**
   * After Back/Forward was applied: `query` is the state now shown. A catalog refresh may
   * have dropped values the entry had, so an entry that differs is tidied.
   */
  popped(query: string): void {
    this.#written = { query, ...this.#shown() };
    if (ownedQuery(this.#host.search()) !== query) this.#replace(query);
  }

  /** Drop a search waiting to be written. */
  cancel(): void {
    if (this.#pendingSearch) clearTimeout(this.#pendingSearch.timer);
    this.#pendingSearch = null;
  }

  #replace(query: string): void {
    const host = this.#host;
    host.replace(withState(host.search(), query), this.#shown().dialog && host.dialogEntry());
  }

  #flushPendingSearch(): void {
    const pending = this.#pendingSearch;
    if (!pending) return;
    this.cancel();
    this.#replace(pending.query);
  }
}
