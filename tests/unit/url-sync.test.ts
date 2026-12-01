// UrlSync on its own: push vs replace, the dialog's entry, debounced search, ?embed.
// (app-state.test.ts covers the same rules end to end through AppState.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SEARCH_URL_DELAY_MS,
  UrlSync,
  browserHost,
  type Shown,
  type UrlHost,
} from '../../src/lib/url-sync';
import {
  activeElement,
  closeDialogElement,
  focusById,
  focusFollowsTab,
  restoreFocus,
  revealTab,
  tabBarScrollTarget,
} from '../../src/lib/page-dom';

/** An in-memory history with a call log. */
function fakeHost(initial = '') {
  const entries = [{ search: initial, dialog: false }];
  let index = 0;
  const calls: string[] = [];
  const host: UrlHost = {
    search: () => entries[index].search,
    dialogEntry: () => entries[index].dialog,
    replace: (search, dialog) => {
      calls.push(`replace ${search}${dialog ? ' (dialog)' : ''}`);
      entries[index] = { search, dialog };
    },
    push: (search, dialog) => {
      calls.push(`push ${search}${dialog ? ' (dialog)' : ''}`);
      entries.splice(index + 1);
      entries.push({ search, dialog });
      index++;
    },
    back: () => {
      calls.push('back');
      if (index > 0) index--;
    },
    listen: () => () => {},
  };
  return { host, calls, entries };
}

function setup(opts: { embed?: boolean; initial?: string } = {}) {
  const { host, calls, entries } = fakeHost(opts.initial);
  const shown: Shown = { tab: 'products', dialog: false };
  const sync = new UrlSync(host, { embed: !!opts.embed, shown: () => ({ ...shown }) });
  return { sync, host, calls, entries, shown };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('UrlSync', () => {
  it('waits for a query; the first write tidies the link in place, keeping foreign params', () => {
    const { sync, calls } = setup({ initial: '?embed&crop=nope' });
    sync.write(null);
    expect(calls).toEqual([]);
    sync.write('crop=corn');
    expect(calls).toEqual(['replace ?embed&crop=corn']);
    sync.write('crop=corn');
    expect(calls).toHaveLength(1);
  });

  it('filters replace; a tab switch pushes', () => {
    const { sync, calls, shown } = setup();
    sync.write('');
    sync.write('purpose=fungicide');
    shown.tab = 'matrix';
    sync.write('tab=matrix');
    expect(calls).toEqual(['replace ', 'replace ?purpose=fungicide', 'push ?tab=matrix']);
  });

  it('opening a dialog pushes a marked entry; closing it from the page steps back', () => {
    const { sync, calls, shown } = setup();
    sync.write('');
    shown.dialog = true;
    sync.write('product=1-2');
    expect(calls.at(-1)).toBe('push ?product=1-2 (dialog)');
    shown.dialog = false;
    sync.write('');
    expect(calls.at(-1)).toBe('back');
    // Back's popstate: the app applies the entry, then reports what it shows.
    sync.popped('');
    expect(calls.at(-1)).toBe('back');
  });

  it('a tab switch from inside a dialog entry reuses that entry', () => {
    const { sync, calls, shown } = setup();
    sync.write('');
    shown.dialog = true;
    sync.write('product=1-2');
    shown.dialog = false;
    shown.tab = 'matrix';
    sync.write('tab=matrix');
    expect(calls.at(-1)).toBe('replace ?tab=matrix');
  });

  it('a dialog leading somewhere new replaces its own entry', () => {
    const { sync, calls, shown } = setup();
    sync.write('');
    shown.dialog = true;
    sync.write('ingredient=thiram');
    sync.leaveDialogEntry();
    shown.dialog = false;
    sync.write('ai=thiram');
    expect(calls.at(-1)).toBe('replace ?ai=thiram');
    // Only once.
    sync.write('ai=thiram&crop=corn');
    expect(calls.at(-1)).toBe('replace ?ai=thiram&crop=corn');
  });

  it('search typing is written after a pause; a push writes it first', () => {
    const { sync, calls, shown } = setup();
    sync.write('');
    sync.write('q=a');
    sync.write('q=ab');
    expect(calls).toEqual(['replace ']);
    vi.advanceTimersByTime(SEARCH_URL_DELAY_MS);
    expect(calls).toEqual(['replace ', 'replace ?q=ab']);
    sync.write('q=abc');
    shown.tab = 'matrix';
    sync.write('tab=matrix');
    expect(calls.slice(-2)).toEqual(['replace ?q=abc', 'push ?tab=matrix']);
    sync.write('tab=matrix&q=x');
    sync.cancel();
    vi.advanceTimersByTime(SEARCH_URL_DELAY_MS);
    expect(calls.at(-1)).toBe('push ?tab=matrix');
  });

  it('?embed never pushes or steps back', () => {
    const { sync, calls, shown } = setup({ embed: true, initial: '?embed' });
    sync.write('');
    shown.tab = 'matrix';
    sync.write('tab=matrix');
    shown.dialog = true;
    sync.write('tab=matrix&product=1-2');
    shown.dialog = false;
    sync.write('tab=matrix');
    expect(calls.every((c) => c.startsWith('replace'))).toBe(true);
  });

  it('a popped entry that differs from the state shown is tidied', () => {
    const { sync, calls, entries } = setup({ initial: '?crop=gone&crop=corn' });
    sync.popped('crop=corn');
    expect(calls).toEqual(['replace ?crop=corn']);
    expect(entries[0].search).toBe('?crop=corn');
    sync.popped('crop=corn');
    expect(calls).toHaveLength(1);
  });
});

describe('outside a browser', () => {
  it('there is no host, and the DOM helpers do nothing', () => {
    expect(browserHost()).toBeNull();
    expect(tabBarScrollTarget()).toBeNull();
    expect(activeElement()).toBeNull();
    expect(focusFollowsTab('products')).toBe(false);
    expect(() => {
      focusById('x');
      revealTab('products');
      closeDialogElement();
      restoreFocus(null, 'products');
    }).not.toThrow();
  });
});
