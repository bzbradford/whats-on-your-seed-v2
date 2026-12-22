// AppState glue: initial load, five-minute refresh, failure handling, and that a
// refresh keeps the user's filters, page and comparison (legacy logic_test's
// refresh harness). Runs the real runes-based class with a stubbed fetch.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { AppState } from '../../src/lib/app-state.svelte';
import { SEARCH_URL_DELAY_MS, type UrlHost } from '../../src/lib/url-sync';
import { POLL_INTERVAL_MS } from '../../src/lib/currency';
import type { Catalog, SyncStatus } from '../../src/lib/types';
import { fixtureCatalog, publishedHistory } from './fixtures';

const PUBLISHED_AT = fixtureCatalog().meta.imported_at!;
const NEWER_AT = '2026-10-26T12:00:00Z';

let files: Record<string, unknown>;
const requests: string[] = [];
const status = (
  state: 'success' | 'failed' = 'success',
  message = 'Fixture status.',
): SyncStatus => ({
  state,
  message,
  // The fixture catalog's import time: the two files are of one publication.
  last_publication_at: PUBLISHED_AT,
  sources: { EPA: { state: 'checked', checked_at: '2026-10-19T11:00:00Z' } },
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearTimeout'] });
  requests.length = 0;
  const current = fixtureCatalog();
  current.mode = 'live';
  files = {
    'catalog.json': current,
    'sync-status.json': status(),
    'update-history.json': publishedHistory(),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      requests.push(url);
      const value = files[url.split('/').pop()!];
      if (value === undefined) throw new TypeError('Failed to fetch');
      return Response.json(structuredClone(value));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function started() {
  const app = new AppState({ standalone: false, baseUrl: './' });
  await app.load();
  flushSync();
  return app;
}

/** A newer publication: new time and hash in the status, newer catalog. */
function publishNewer(rename?: { id: string; name: string }) {
  const newer = fixtureCatalog();
  newer.mode = 'live';
  newer.meta.last_successful_sync = newer.meta.imported_at = NEWER_AT;
  if (rename) newer.products.find((p) => p.id === rename.id)!.name = rename.name;
  files['catalog.json'] = newer;
  files['sync-status.json'] = {
    ...status(),
    last_publication_at: NEWER_AT,
    workbook_sha256: 'newer',
  };
}
const catalogRequests = () => requests.filter((u) => u.endsWith('catalog.json')).length;

describe('AppState loading and refresh', () => {
  it('loads data/ relatively, then polls only the small status file every five minutes', async () => {
    const app = await started();
    expect(app.loadState).toBe('ready');
    expect(requests).toContain('./data/catalog.json');
    expect(app.result.products).toHaveLength(880);
    expect(app.filters.end).toBe('2026-10-19');
    expect(app.status?.message).toBe('Fixture status.');
    requests.length = 0;
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(requests).toContain('./data/sync-status.json');
    expect(catalogRequests()).toBe(0);
  });

  it('refetches the catalog only when the status shows a new publication', async () => {
    const app = await started();
    requests.length = 0;
    await app.poll();
    expect(catalogRequests()).toBe(0);
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    await app.poll();
    expect(catalogRequests()).toBe(1);
    expect(app.catalog.products.find((p) => p.id === '100-1508')?.name).toBe(
      'Updated fixture product',
    );
    expect(app.status?.last_publication_at).toBe(NEWER_AT);
    await app.poll();
    expect(catalogRequests()).toBe(1);
  });

  it('shows the unavailable state, then recovers on the next poll', async () => {
    delete files['catalog.json'];
    const app = await started();
    expect(app.loadState).toBe('unavailable');
    expect(app.flags.catalogPollFailed).toBe(true);
    files['catalog.json'] = fixtureCatalog();
    (files['catalog.json'] as Catalog).mode = 'live';
    await app.poll();
    expect(app.loadState).toBe('ready');
    expect(app.flags.catalogPollFailed).toBe(false);
  });

  it('keeps search, page and comparison through a status-only refresh', async () => {
    const app = await started();
    app.filters.query = 'fludioxonil';
    flushSync();
    app.page = 2;
    app.setComparison('100-1508', true);
    files['sync-status.json'] = { ...status('failed', 'Source check failed fixture.') };
    await app.poll();
    flushSync();
    expect(app.status?.state).toBe('failed');
    expect(app.filters.query).toBe('fludioxonil');
    expect(app.page).toBe(2);
    expect(app.selected).toEqual(['100-1508']);
  });

  it('flags a failed status fetch without touching the catalog', async () => {
    const app = await started();
    files['sync-status.json'] = { state: 'success' };
    requests.length = 0;
    await app.poll();
    expect(app.flags.statusPollFailed).toBe(true);
    expect(app.flags.catalogPollFailed).toBe(false);
    expect(catalogRequests()).toBe(0);
  });

  it('keeps the displayed catalog when the new one is malformed, and retries', async () => {
    const app = await started();
    publishNewer();
    const malformed = structuredClone(files['catalog.json']) as {
      products: Record<string, unknown>[];
    };
    delete malformed.products[0].ingredients;
    files['catalog.json'] = malformed;
    await app.poll();
    expect(app.flags.catalogPollFailed).toBe(true);
    expect(app.catalog.products[0].ingredients).toBeDefined();
    expect(app.status?.last_publication_at).toBe(PUBLISHED_AT);
    publishNewer({ id: '100-1508', name: 'Fixed' });
    await app.poll();
    expect(app.flags.catalogPollFailed).toBe(false);
    expect(app.catalog.products.find((p) => p.id === '100-1508')?.name).toBe('Fixed');
  });

  it('replaces a changed catalog, keeping filters and selection, and says so', async () => {
    const app = await started();
    app.filters.query = '100-1508';
    app.filters.start = '2020-01-01';
    app.filters.end = '2026-10-01';
    app.setComparison('100-1508', true);
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    await app.poll();
    flushSync();
    expect(app.catalog.products.find((p) => p.id === '100-1508')?.name).toBe(
      'Updated fixture product',
    );
    expect(app.filters).toMatchObject({
      query: '100-1508',
      start: '2020-01-01',
      end: '2026-10-01',
    });
    expect(app.selected).toEqual(['100-1508']);
    expect(app.toast).toEqual({
      message: 'The published catalog has been updated.',
      visible: true,
    });
  });
});

describe('AppState when the published files are of different publications', () => {
  it('a status ahead of its catalog: waits, asks again, and moves on when they agree', async () => {
    const app = await started();
    const old = files['catalog.json'];
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    const newer = files['catalog.json'];
    files['catalog.json'] = old;
    requests.length = 0;
    await app.poll();
    // The displayed catalog keeps its own status; nothing failed, nothing to warn about.
    expect(app.status?.last_publication_at).toBe(PUBLISHED_AT);
    expect(app.flags).toMatchObject({ catalogPollFailed: false, statusPollFailed: false });
    await app.poll();
    expect(catalogRequests()).toBe(2);
    files['catalog.json'] = newer;
    await app.poll();
    expect(app.catalog.products.find((p) => p.id === '100-1508')?.name).toBe(
      'Updated fixture product',
    );
    expect(app.status?.last_publication_at).toBe(NEWER_AT);
    requests.length = 0;
    await app.poll();
    expect(catalogRequests()).toBe(0);
  });

  it('the same at startup: the old catalog shows without the new status, then catches up', async () => {
    const old = files['catalog.json'];
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    const newer = files['catalog.json'];
    files['catalog.json'] = old;
    const app = await started();
    expect(app.loadState).toBe('ready');
    expect(app.status).toBeNull();
    files['catalog.json'] = newer;
    await app.poll();
    expect(app.catalog.meta.imported_at).toBe(NEWER_AT);
    expect(app.status?.last_publication_at).toBe(NEWER_AT);
  });

  it('files that never agree still update: a new catalog is always taken', async () => {
    const app = await started();
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    files['sync-status.json'] = { ...status(), last_publication_at: '2026-10-25T00:00:00Z' };
    await app.poll();
    expect(app.catalog.meta.imported_at).toBe(NEWER_AT);
    // The old status isn't about this catalog, and neither is the new one.
    expect(app.status).toBeNull();
    expect(app.flags).toMatchObject({ catalogPollFailed: false, statusPollFailed: false });
  });

  it('a status rewritten without a new catalog is shown without downloading it', async () => {
    const app = await started();
    files['sync-status.json'] = { ...status(), message: 'Headers only.' };
    requests.length = 0;
    await app.poll();
    expect(app.status?.message).toBe('Headers only.');
    expect(catalogRequests()).toBe(0);
  });
});

describe('AppState refresh while grouped or with a dialog open', () => {
  it('a new catalog while grouped keeps the grouping and starts again at page 1', async () => {
    const app = await started();
    app.filters.group = 'crop';
    flushSync();
    app.page = 3;
    flushSync();
    expect(app.page).toBe(3);
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    await app.poll();
    flushSync();
    expect(app.filters.group).toBe('crop');
    expect(app.page).toBe(1);
    expect(app.pageInfo.pages).toBeGreaterThan(Math.ceil(app.result.products.length / 25));
    const shown = app.pageGroups!.flatMap((part) => part.items);
    expect(shown.length).toBeGreaterThan(0);
    expect(app.pageProducts).toEqual([...new Set(shown)]);
    // The sections hold the new catalog's records, not the old ones.
    const all = app.productSections!.flatMap((s) => s.items);
    expect(all.every((p) => app.catalog.products.includes(p))).toBe(true);
    expect(all.find((p) => p.id === '100-1508')?.name).toBe('Updated fixture product');
  });

  it('a status-only refresh while grouped keeps the page', async () => {
    const app = await started();
    app.filters.group = 'purpose';
    flushSync();
    app.page = 2;
    flushSync();
    files['sync-status.json'] = { ...status('failed', 'Source check failed fixture.') };
    await app.poll();
    flushSync();
    expect(app.filters.group).toBe('purpose');
    expect(app.page).toBe(2);
  });

  it('a new catalog closes an open dialog (its record may have changed) and says so', async () => {
    const app = await started();
    app.openDialog({ kind: 'product', id: '100-1508' });
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    await app.poll();
    flushSync();
    expect(app.dialog).toBeNull();
    expect(app.toast.message).toBe('The published catalog has been updated.');
  });

  it('a status-only refresh leaves an open dialog alone', async () => {
    const app = await started();
    app.openDialog({ kind: 'ingredient', name: 'Thiram' });
    await app.poll();
    flushSync();
    expect(app.dialog).toEqual({ kind: 'ingredient', name: 'Thiram' });
  });
});

describe('AppState date', () => {
  it("moves today on when the open page crosses midnight (the matrix's date)", async () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'setTimeout', 'clearTimeout', 'Date'],
      now: new Date('2026-10-19T12:00:00Z'),
    });
    const app = await started();
    expect(app.today).toBe('2026-10-19');
    vi.setSystemTime(new Date('2026-10-20T12:00:00Z'));
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(app.today).toBe('2026-10-20');
  });
});

describe('AppState comparison and filters', () => {
  it('refuses a fifth product with a toast', async () => {
    const app = await started();
    for (const id of ['100-1648', '7969-441', '352-937', '100-1508'])
      expect(app.setComparison(id, true)).toBe(true);
    expect(app.setComparison(app.catalog.products[0].id, true)).toBe(false);
    expect(app.toast.message).toBe('Compare up to four formulations. Remove one to add another.');
    expect(app.comparison.map((p) => p.id)).toEqual([
      '100-1648',
      '7969-441',
      '352-937',
      '100-1508',
    ]);
  });

  it('returns to page 1 when a filter changes', async () => {
    const app = await started();
    app.page = 3;
    flushSync();
    expect(app.page).toBe(3);
    app.filters.purpose = ['Fungicide'];
    flushSync();
    expect(app.page).toBe(1);
  });

  it('grouped: every page lists the products its sections show, through the last page', async () => {
    const app = await started();
    app.filters.group = 'crop';
    flushSync();
    // Listings (a product under each crop) outnumber products, so there are more pages.
    expect(app.pageInfo.pages).toBeGreaterThan(Math.ceil(app.result.products.length / 25));
    app.page = app.pageInfo.pages;
    flushSync();
    expect(app.page).toBe(app.pageInfo.pages);
    const shown = app.pageGroups!.flatMap((part) => part.items);
    expect(shown.length).toBeGreaterThan(0);
    // The List view renders `pageProducts`: the page's products, each once, never empty.
    expect(app.pageProducts).toEqual([...new Set(shown)]);
  });

  it('reset restores the defaults', async () => {
    const app = await started();
    app.filters.query = 'x';
    app.filters.start = '2099-01-01';
    flushSync();
    expect(app.count).toBe('Check your dates');
    app.reset();
    flushSync();
    expect(app.count).toBe('880 products');
    expect(app.filters.end).toBe('2026-10-19');
  });
});

/** An in-memory history: entries with a dialog marker, Back fires popstate later. */
function fakeHistory(initial = '') {
  const entries = [{ search: initial, dialog: false }];
  let index = 0;
  let onPop: (() => void) | null = null;
  const host: UrlHost = {
    search: () => entries[index].search,
    dialogEntry: () => entries[index].dialog,
    replace: (search, dialog) => void (entries[index] = { search, dialog }),
    push: (search, dialog) => {
      entries.splice(index + 1);
      entries.push({ search, dialog });
      index++;
    },
    back: () => {
      if (index === 0) return;
      index--;
      queueMicrotask(() => onPop?.());
    },
    listen: (fn) => {
      onPop = fn;
      return () => (onPop = null);
    },
  };
  return {
    host,
    entries,
    get index() {
      return index;
    },
    get search() {
      return entries[index].search;
    },
    /** The browser's Back button. */
    async back() {
      host.back();
      await Promise.resolve();
      flushSync();
    },
  };
}

function memoryStorage(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

async function startedAt(search: string, storage = memoryStorage()) {
  vi.stubGlobal('localStorage', storage);
  const history = fakeHistory(search);
  const app = new AppState({ standalone: false, baseUrl: './', host: history.host });
  const stop = app.startUrlSync();
  await app.load();
  flushSync();
  return { app, history, storage, stop };
}

describe('AppState URL state', () => {
  it('applies a link after the catalog loads, then tidies it', async () => {
    const { app, history } = await startedAt(
      '?embed&crop=WHEAT&purpose=fungicide&sort=updated&junk=1&page=2&product=100-1508&tab=nope',
    );
    expect(app.view).toBe('products');
    expect(app.filters).toMatchObject({
      sites: ['Wheat (seed treatment)'],
      purpose: ['Fungicide'],
      sort: 'updated',
      end: '2026-10-19',
    });
    expect(app.page).toBe(2);
    expect(app.dialog).toEqual({ kind: 'product', id: '100-1508' });
    expect(history.entries).toEqual([
      {
        search: '?embed&junk=1&crop=wheat&purpose=fungicide&sort=updated&page=2&product=100-1508',
        dialog: false,
      },
    ]);
  });

  it('keeps a clean URL clean', async () => {
    const { app, history } = await startedAt('');
    expect(app.result.products).toHaveLength(880);
    expect(history.entries).toEqual([{ search: '', dialog: false }]);
  });

  it('sets the tab before the catalog arrives', () => {
    const app = new AppState({
      standalone: false,
      baseUrl: './',
      host: fakeHistory('?tab=guide').host,
    });
    expect(app.view).toBe('guide');
  });

  it('a link view wins over the saved one, without replacing it', async () => {
    const storage = memoryStorage({ 'cpn-seed-view': 'cards' });
    const { app } = await startedAt('?view=list', storage);
    expect(app.productView).toBe('list');
    expect(storage.data.get('cpn-seed-view')).toBe('cards');
    app.setProductView('cards');
    expect(storage.data.get('cpn-seed-view')).toBe('cards');
    const saved = await startedAt('', memoryStorage({ 'cpn-seed-view': 'list' }));
    expect(saved.app.productView).toBe('list');
    expect(saved.history.search).toBe('?view=list');
  });

  it("a link's comparison is shown but saved only once the viewer changes it", async () => {
    const storage = memoryStorage({ 'cpn-seed-compare': JSON.stringify(['7969-441']) });
    const { app, history } = await startedAt('?tab=matrix&compare=100-1648,352-937,bogus', storage);
    expect(app.view).toBe('matrix');
    expect(app.selected).toEqual(['100-1648', '352-937']);
    expect(storage.data.get('cpn-seed-compare')).toBe('["7969-441"]');
    expect(history.search).toBe('?tab=matrix&compare=100-1648,352-937');
    app.setComparison('100-1508', true);
    flushSync();
    expect(storage.data.get('cpn-seed-compare')).toBe('["100-1648","352-937","100-1508"]');
    expect(history.search).toBe('?tab=matrix&compare=100-1648,352-937,100-1508');
    expect(history.entries).toHaveLength(1);
  });

  it('Back keeps products picked since, and the entry is rewritten with them', async () => {
    const { app, history, storage } = await startedAt('?tab=matrix&compare=100-1648,352-937');
    app.view = 'products';
    flushSync();
    app.setComparison('100-1508', true);
    flushSync();
    await history.back();
    expect(app.view).toBe('matrix');
    expect(app.selected).toEqual(['100-1648', '352-937', '100-1508']);
    expect(history.search).toBe('?tab=matrix&compare=100-1648,352-937,100-1508');
    expect(storage.data.get('cpn-seed-compare')).toBe('["100-1648","352-937","100-1508"]');
    // Cleared picks don't come back either.
    app.clearComparison();
    app.view = 'products';
    flushSync();
    await history.back();
    expect(app.selected).toEqual([]);
    expect(history.search).toBe('?tab=matrix');
  });

  it('without a compare link, the saved comparison is used', async () => {
    const storage = memoryStorage({ 'cpn-seed-compare': JSON.stringify(['7969-441']) });
    const { app, history } = await startedAt('?tab=matrix', storage);
    expect(app.selected).toEqual(['7969-441']);
    expect(history.search).toBe('?tab=matrix&compare=7969-441');
  });

  it('filters, sort and page replace the entry; search waits for a pause', async () => {
    const { app, history } = await startedAt('');
    app.filters.purpose = ['Fungicide'];
    flushSync();
    expect(history.search).toBe('?purpose=fungicide');
    app.filters.sort = 'name-desc';
    flushSync();
    app.page = 2;
    flushSync();
    expect(history.search).toBe('?purpose=fungicide&sort=name-desc&page=2');
    // The first letter also returns to page 1, which is written at once.
    app.filters.query = 'f';
    flushSync();
    expect(history.search).toBe('?q=f&purpose=fungicide&sort=name-desc');
    // Further typing is written after the pause.
    app.filters.query = 'flu';
    flushSync();
    app.filters.query = 'fludioxonil';
    flushSync();
    expect(history.search).toBe('?q=f&purpose=fungicide&sort=name-desc');
    await vi.advanceTimersByTimeAsync(SEARCH_URL_DELAY_MS);
    expect(history.search).toBe('?q=fludioxonil&purpose=fungicide&sort=name-desc');
    expect(history.entries).toHaveLength(1);
  });

  it('a tab switch pushes, and writes any pending search first', async () => {
    const { app, history } = await startedAt('');
    app.filters.query = 'thiram';
    flushSync();
    app.view = 'data';
    flushSync();
    expect(history.entries.map((e) => e.search)).toEqual(['?q=thiram', '?tab=data']);
    await vi.advanceTimersByTimeAsync(SEARCH_URL_DELAY_MS);
    expect(history.search).toBe('?tab=data');
  });

  it('opening a dialog pushes; moving within it replaces; Back closes it', async () => {
    const { app, history } = await startedAt('?crop=wheat');
    app.openDialog({ kind: 'product', id: '100-1508' });
    flushSync();
    expect(history.entries).toEqual([
      { search: '?crop=wheat', dialog: false },
      { search: '?crop=wheat&product=100-1508', dialog: true },
    ]);
    // Within the dialog, moving to an ingredient replaces the entry.
    app.openDialog({ kind: 'ingredient', name: 'Thiram' });
    flushSync();
    expect(history.entries).toHaveLength(2);
    expect(history.search).toBe('?crop=wheat&ingredient=thiram');
    await history.back();
    expect(app.dialog).toBeNull();
    expect(history.index).toBe(0);
    expect(app.filters.sites).toEqual(['Wheat (seed treatment)']);
  });

  it('"show these products" from an ingredient dialog filters to it and replaces the dialog entry', async () => {
    const { app, history } = await startedAt('?crop=wheat');
    app.openDialog({ kind: 'ingredient', name: 'Thiram' });
    flushSync();
    expect(history.entries).toHaveLength(2);
    await app.showIngredientProducts('Thiram');
    flushSync();
    await Promise.resolve();
    flushSync();
    expect(app.dialog).toBeNull();
    expect(app.filters.sites).toEqual([]);
    expect(app.filters.ingredient).toEqual(['Thiram']);
    expect(app.result.products.length).toBeGreaterThan(0);
    expect(
      app.result.products.every((p) =>
        p.ingredients.some((a) => a.name.toLowerCase() === 'thiram'),
      ),
    ).toBe(true);
    expect(history.entries).toHaveLength(2);
    expect(history.search).toBe('?ai=thiram');
    // Back returns to where the dialog was opened.
    await history.back();
    expect(app.filters.ingredient).toEqual([]);
    expect(app.filters.sites).toEqual(['Wheat (seed treatment)']);
  });

  it('showProducts clears the other filters and applies the patch', async () => {
    const { app } = await startedAt('?crop=wheat&tab=guide');
    await app.showProducts({ frac: ['4'] });
    flushSync();
    expect(app.view).toBe('products');
    expect(app.filters.sites).toEqual([]);
    expect(app.filters.frac).toEqual(['4']);
    expect(app.result.products.length).toBeGreaterThan(0);
  });

  it('"show these products" from another tab pushes a products entry', async () => {
    const { app, history } = await startedAt('?tab=ingredients');
    await app.showIngredientProducts('Thiram');
    flushSync();
    expect(app.view).toBe('products');
    expect(history.entries.map((e) => e.search)).toEqual(['?tab=ingredients', '?ai=thiram']);
  });

  it('closing a dialog from the page steps back over its entry', async () => {
    const { app, history } = await startedAt('?crop=wheat');
    app.openDialog({ kind: 'product', id: '100-1508' });
    flushSync();
    app.closeDialog();
    flushSync();
    await Promise.resolve();
    flushSync();
    expect(history.index).toBe(0);
    expect(history.search).toBe('?crop=wheat');
    expect(app.dialog).toBeNull();
  });

  it('closing a dialog that came with the link just removes it from the URL', async () => {
    const { app, history } = await startedAt('?product=100-1508');
    app.closeDialog();
    flushSync();
    expect(history.entries).toEqual([{ search: '', dialog: false }]);
  });

  it('Back restores the filters of an earlier entry', async () => {
    const { app, history } = await startedAt('?purpose=fungicide');
    app.view = 'guide';
    flushSync();
    app.filters.purpose = ['Insecticide'];
    flushSync();
    // Back to the products entry without switching tabs through the DOM-driven goTo.
    app.view = 'products';
    flushSync();
    expect(history.entries.map((e) => e.search)).toEqual([
      '?purpose=fungicide',
      '?tab=guide',
      '?purpose=insecticide',
    ]);
    await history.back(); // to ?tab=guide, which leaves the filters alone
    await history.back(); // to ?purpose=fungicide
    expect(app.filters.purpose).toEqual(['Fungicide']);
  });

  it('in ?embed nothing is pushed: dialogs and tabs replace the entry', async () => {
    const { app, history } = await startedAt('?embed');
    app.openDialog({ kind: 'product', id: '100-1508' });
    flushSync();
    expect(history.entries).toEqual([{ search: '?embed&product=100-1508', dialog: false }]);
    app.closeDialog();
    flushSync();
    app.view = 'data';
    flushSync();
    expect(history.entries).toEqual([{ search: '?embed&tab=data', dialog: false }]);
  });

  it('a catalog refresh keeps the URL state', async () => {
    const { app, history } = await startedAt('?crop=wheat&q=thiram&to=2026-10-01&sort=updated');
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    await app.poll();
    flushSync();
    expect(app.filters).toMatchObject({
      sites: ['Wheat (seed treatment)'],
      query: 'thiram',
      end: '2026-10-01',
      sort: 'updated',
    });
    expect(history.search).toBe('?q=thiram&crop=wheat&to=2026-10-01&sort=updated');
  });

  it('a catalog refresh with a dialog open steps back over its entry', async () => {
    const { app, history } = await startedAt('?crop=wheat&group=crop');
    app.openDialog({ kind: 'product', id: '100-1508' });
    flushSync();
    expect(history.entries).toHaveLength(2);
    publishNewer({ id: '100-1508', name: 'Updated fixture product' });
    await app.poll();
    flushSync();
    await Promise.resolve();
    flushSync();
    expect(app.dialog).toBeNull();
    expect(history.index).toBe(0);
    expect(history.search).toBe('?crop=wheat&group=crop');
    expect(app.filters.group).toBe('crop');
  });

  it('stops listening when stopped', async () => {
    const { app, history, stop } = await startedAt('');
    stop();
    app.filters.purpose = ['Fungicide'];
    flushSync();
    expect(history.search).toBe('');
  });
});

describe('AppState edits made before the catalog arrives', () => {
  /** An app at a link, with `edit` applied while the catalog is still loading. */
  async function editedWhileLoading(search: string, edit: (app: AppState) => void) {
    vi.stubGlobal('localStorage', memoryStorage());
    const history = fakeHistory(search);
    const app = new AppState({ standalone: false, baseUrl: './', host: history.host });
    app.startUrlSync();
    const loading = app.load();
    edit(app);
    flushSync();
    await loading;
    flushSync();
    return { app, history };
  }

  it('keeps the typed search on a clean URL', async () => {
    const { app, history } = await editedWhileLoading('', (a) => (a.filters.query = 'thiram'));
    expect(app.filters).toMatchObject({ query: 'thiram', end: '2026-10-19' });
    expect(app.result.products.length).toBeLessThan(880);
    expect(history.search).toBe('?q=thiram');
  });

  it("an edit wins over the link's value for that control; the link's others apply", async () => {
    const { app, history } = await editedWhileLoading(
      '?q=thiram&crop=wheat&sort=updated&view=list&page=2&product=100-1508',
      (a) => {
        a.filters.query = 'fludioxonil';
        a.filters.group = 'crop';
      },
    );
    expect(app.filters).toMatchObject({
      query: 'fludioxonil',
      sites: ['Wheat (seed treatment)'],
      sort: 'updated',
      group: 'crop',
    });
    expect(app.page).toBe(1);
    expect(app.dialog).toEqual({ kind: 'product', id: '100-1508' });
    expect(history.search).toBe(
      '?q=fludioxonil&crop=wheat&sort=updated&group=crop&view=list&product=100-1508',
    );
  });

  it("a view chosen while loading wins over the link's", async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const { app } = await editedWhileLoading('?view=cards', (a) => a.setProductView('list'));
    expect(app.productView).toBe('list');
  });

  it('keeps the Ingredient guide search too', async () => {
    const { app } = await editedWhileLoading(
      '?tab=ingredients&frac=3',
      (a) => (a.ingredientFilters.query = 'tebu'),
    );
    expect(app.ingredientFilters).toMatchObject({ query: 'tebu', frac: ['3'] });
  });

  it('keeps edits made while the data was unavailable, when a later poll recovers', async () => {
    const catalog = files['catalog.json'];
    delete files['catalog.json'];
    const { app, history } = await startedAt('?crop=wheat');
    expect(app.loadState).toBe('unavailable');
    // Reset with no catalog sets the end date to today; the catalog's cutoff replaces it.
    app.reset();
    app.filters.query = 'thiram';
    flushSync();
    files['catalog.json'] = catalog;
    await app.poll();
    flushSync();
    expect(app.filters).toMatchObject({
      query: 'thiram',
      sites: ['Wheat (seed treatment)'],
      end: '2026-10-19',
    });
    expect(history.search).toBe('?q=thiram&crop=wheat');
  });
});

describe('AppState Ingredient guide', () => {
  it('applies an ingredient link, keeps its state in the URL, and Back restores it', async () => {
    const { app, history } = await startedAt('?tab=ingredients&frac=3&view=list');
    expect(app.view).toBe('ingredients');
    expect(app.ingredientFilters.frac).toEqual(['3']);
    expect(app.ingredientView).toBe('list');
    expect(app.ingredientResult.entries.every((e) => e.info.frac_code === '3')).toBe(true);
    // Tags toggle filters (in option order); the URL follows, replacing the entry.
    app.toggleIngredientFilter('frac', ['11']);
    flushSync();
    expect(app.ingredientFilters.frac).toEqual(['3', '11']);
    expect(history.search).toBe('?tab=ingredients&frac=3,11&view=list');
    // Typing waits for a pause.
    app.ingredientFilters.query = 'tebu';
    flushSync();
    expect(history.search).toBe('?tab=ingredients&frac=3,11&view=list');
    await vi.advanceTimersByTimeAsync(SEARCH_URL_DELAY_MS);
    expect(history.search).toBe('?tab=ingredients&q=tebu&frac=3,11&view=list');
    expect(history.entries).toHaveLength(1);
    // Products from a card: Explore with the ingredient (and the guide's crops).
    await app.showIngredientProducts('Tebuconazole', { sites: ['Wheat (seed treatment)'] });
    flushSync();
    expect(history.search).toBe('?ai=tebuconazole&crop=wheat');
    expect(app.filters.frac).toEqual([]);
    await history.back();
    expect(app.view).toBe('ingredients');
    expect(app.ingredientFilters).toMatchObject({ query: 'tebu', frac: ['3', '11'] });
  });

  it('the guide view is remembered separately; reset keeps the order', async () => {
    const storage = memoryStorage();
    const { app } = await startedAt('?tab=ingredients', storage);
    app.setIngredientView('list');
    expect(storage.data.get('cpn-seed-ingredient-view')).toBe('list');
    expect(app.productView).toBe('cards');
    app.ingredientFilters = { ...app.ingredientFilters, purpose: ['Fungicide'], sort: 'products' };
    app.resetIngredientFilters();
    expect(app.ingredientFilters.purpose).toEqual([]);
    expect(app.ingredientFilters.sort).toBe('products');
  });

  it('an old ing- link is applied, then rewritten with the shared names', async () => {
    const { app, history } = await startedAt('?tab=ingredients&ing-frac=3&ing-view=list&embed');
    expect(app.ingredientFilters.frac).toEqual(['3']);
    expect(app.ingredientView).toBe('list');
    expect(app.filters.frac).toEqual([]);
    expect(history.search).toBe('?embed&tab=ingredients&frac=3&view=list');
  });

  it('Explore links leave the guide filters alone', async () => {
    const { app, history } = await startedAt('?tab=ingredients&purpose=insecticide');
    app.view = 'products';
    flushSync();
    expect(history.search).toBe('');
    expect(app.ingredientFilters.purpose).toEqual(['Insecticide']);
  });
});
