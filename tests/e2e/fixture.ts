// Shared e2e setup and helpers: the fixture catalog and clock, opening the app, the
// filter controls, downloads and layout measurements.
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = (path: string) => fileURLToPath(new URL('../../' + path, import.meta.url));

/** The frozen 2026-10-19 pipeline fixture the legacy UI tests used (stable counts). */
export function fixtureCatalog() {
  const c = JSON.parse(
    gunzipSync(readFileSync(root('pipeline/tests/fixtures/catalog-2026-10-19.json.gz'))).toString(),
  );
  c.mode = 'live';
  return c as {
    mode: string;
    products: {
      id: string;
      name: string;
      registration_number: string;
      record_type: string;
      safety: { label_url?: string | null };
    }[];
    meta: Record<string, unknown>;
  };
}

export function publishedJson(file: string): unknown {
  return JSON.parse(readFileSync(root('public/data/' + file), 'utf8'));
}

/** Freeze the clock (legacy ui_test used 2026-10-19 noon UTC). */
export async function freezeClock(page: Page, now = '2026-10-19T12:00:00Z') {
  await page.addInitScript((iso) => {
    const RealDate = Date;
    // @ts-expect-error -- replace the global Date with a frozen-clock subclass
    globalThis.Date = class extends RealDate {
      constructor(...args: ConstructorParameters<typeof Date>) {
        super(...((args.length ? args : [iso]) as [string]));
      }
      static now() {
        return new RealDate(iso).getTime();
      }
    };
  }, now);
}

/** Serve the fixture catalog plus the current status/history to the Pages build. */
export async function serveFixture(page: Page, catalog: unknown = fixtureCatalog()) {
  await page.route('**/data/catalog.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(catalog) }),
  );
}

/** The first product card or List row: what `openApp` waits for unless told otherwise. */
export const PRODUCTS = '.product, .product-row';

export interface OpenOptions {
  /**
   * What shows the page is ready: a selector whose first match must reach `state`
   * (default: the first product card or row), a function to await, or `false` to wait
   * for nothing after `goto`.
   */
  ready?: string | ((page: Page) => Promise<unknown>) | false;
  /** The state `ready` (a selector) waits for. Default 'visible'. */
  state?: 'visible' | 'attached';
  /** The catalog to serve. Default: the frozen fixture. */
  catalog?: unknown;
}

/** Freeze the clock, serve the fixture catalog, open `url` and wait until it is ready. */
export async function openApp(page: Page, url = './', options: OpenOptions = {}) {
  const { ready = PRODUCTS, state = 'visible', catalog = fixtureCatalog() } = options;
  await freezeClock(page);
  await serveFixture(page, catalog);
  await page.goto(url);
  if (typeof ready === 'string') await page.locator(ready).first().waitFor({ state });
  else if (ready) await ready(page);
}

/** An option's accessible name: its label, then its product count if it has one. */
export const counted = (label: string) =>
  new RegExp('^' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: \\([\\d,]+\\))?$');

/** Pick an option in a Bits UI Select (Sort, Group by: a combobox button and a listbox). */
export async function choose(page: Page, id: string, option: string) {
  await page.locator('#' + id).click();
  await page.getByRole('option', { name: counted(option) }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Check or uncheck options of a filter multi-select (FilterMultiSelect), then close it. */
export async function pick(page: Page, id: string, ...options: string[]) {
  await page.locator('#' + id).click();
  for (const option of options) await page.getByRole('option', { name: counted(option) }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Do `click`, wait for the download it starts, and return its file name and contents. */
export async function download(page: Page, click: () => Promise<unknown>) {
  const event = page.waitForEvent('download');
  await click();
  const file = await event;
  const bytes = readFileSync((await file.path())!);
  return { name: file.suggestedFilename(), bytes, text: bytes.toString('utf8') };
}

/** The text of the file `click` downloads. */
export const downloadText = async (page: Page, click: () => Promise<unknown>) =>
  (await download(page, click)).text;

/** An element's viewport box. */
export const rect = (page: Page, sel: string) =>
  page.locator(sel).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, left: r.left, right: r.right };
  });

/** The published `--head-h` (the visible tab's pinned head height), e.g. "52px". */
export const headH = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--head-h'));

export const search = (page: Page) => page.evaluate(() => location.search);
export const hash = (page: Page) => page.evaluate(() => location.hash);

/**
 * Resolve after `n` animation frames in the page: by then resize events, resize and
 * mutation observers and frame callbacks queued before the call have run.
 */
export const frames = (page: Page, n = 2) =>
  page.evaluate(
    (n) =>
      new Promise<void>((done) => {
        const step = (left: number) =>
          left ? requestAnimationFrame(() => step(left - 1)) : done();
        step(n);
      }),
    n,
  );
