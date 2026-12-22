// What a printout covers: Explore's scope (every match, or one page of a long list), the
// switch between the two while printing, and the link in the print header.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { AppState } from '../../src/lib/app-state.svelte';
import { PAGE_SIZE } from '../../src/lib/filters';
import { PRINT_LIMIT, printScope, viewLink, watchPrinting } from '../../src/lib/print';
import type { Product } from '../../src/lib/types';
import { fixtureCatalog } from './fixtures';

describe('printScope', () => {
  it('prints every match up to the limit, under the result count', () => {
    const s = printScope(PRINT_LIMIT, { start: 0, end: 25 }, '100 products');
    expect(s).toMatchObject({ all: true, label: '100 products', note: null });
    expect(s.hint).toBe('All 100 products, from every page');
    expect(printScope(3, { start: 0, end: 3 }, '3 products').hint).toBe('Everything shown');
  });

  it('prints one labelled page above the limit, and says how to print all', () => {
    const s = printScope(1876, { start: 25, end: 50 }, '1,876 products');
    expect(s.all).toBe(false);
    expect(s.label).toBe('Products 26–50 of 1,876');
    expect(s.note).toContain('Filter to 100 or fewer');
    expect(s.hint).toContain('26–50 of 1,876');
    expect(printScope(101, { start: 0, end: 25 }, '90 products', true).label).toBe(
      'Listings 1–25 of 101',
    );
  });
});

it('viewLink: the website address, with the query when there is one', () => {
  expect(viewLink('https://x.org/', 'q=corn')).toBe('https://x.org/?q=corn');
  expect(viewLink('https://x.org/', '')).toBe('https://x.org/');
  expect(viewLink('https://x.org/', null)).toBe('https://x.org/');
});

it('watchPrinting follows the print events and the print media type, until stopped', () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  const win = Object.assign(new EventTarget(), { matchMedia: () => media });
  const calls: boolean[] = [];
  const stop = watchPrinting(win as unknown as Window, (on) => calls.push(on));
  win.dispatchEvent(new Event('beforeprint'));
  win.dispatchEvent(new Event('afterprint'));
  for (const matches of [true, false]) {
    media.matches = matches;
    media.dispatchEvent(new Event('change'));
  }
  expect(calls).toEqual([true, false, true, false]);
  stop();
  win.dispatchEvent(new Event('beforeprint'));
  media.dispatchEvent(new Event('change'));
  expect(calls).toHaveLength(4);
});

describe('Explore while printing', () => {
  /** The fixture's first product, `n` times over. */
  let count = 0;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearTimeout'] });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (!url.endsWith('catalog.json')) throw new TypeError('Failed to fetch');
        const catalog = fixtureCatalog();
        catalog.mode = 'live';
        const [first] = catalog.products;
        catalog.products = Array.from({ length: count }, (_, i): Product => ({
          ...first,
          id: `p-${i}`,
        }));
        return Response.json(catalog);
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  async function started(n: number) {
    count = n;
    const app = new AppState({ standalone: false, baseUrl: './', host: null });
    await app.load();
    flushSync();
    expect(app.result.products).toHaveLength(n);
    return app;
  }

  it('lists every match of a short list, then goes back to the page', async () => {
    const app = await started(60);
    app.page = 2;
    const page = app.pageProducts.map((p) => p.id);
    expect(page).toHaveLength(PAGE_SIZE);
    // Not told it is printing: one page is drawn, and labelled as one.
    expect(app.printLabel).toBe('Products 26–50 of 60');
    app.setPrinting(true);
    expect(app.printLabel).toBe('60 products');
    expect(app.pageProducts).toHaveLength(60);
    expect(app.pageInfo.page).toBe(2);
    app.setPrinting(false);
    expect(app.pageProducts.map((p) => p.id)).toEqual(page);
  });

  it('grouped: whole sections, none marked as continued', async () => {
    const app = await started(60);
    app.filters.group = 'signal';
    app.page = 2;
    expect(app.pageGroups!.some((part) => part.continued)).toBe(true);
    app.setPrinting(true);
    expect(app.pageGroups!.flatMap((part) => part.items)).toHaveLength(60);
    expect(app.pageGroups!.some((part) => part.continued)).toBe(false);
  });

  it('keeps to the current page of a long list', async () => {
    const app = await started(PRINT_LIMIT + 1);
    expect(app.printLabel).toBe('Products 1–25 of 101');
    app.setPrinting(true);
    expect(app.pageProducts).toHaveLength(PAGE_SIZE);
    expect(app.printLabel).toBe('Products 1–25 of 101');
  });
});
