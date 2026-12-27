// Shared e2e setup and helpers: the fixture catalog and clock, opening the app, the
// filter controls, downloads and layout measurements.
import { expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = (path: string) => fileURLToPath(new URL('../../' + path, import.meta.url));

let fixtureText: string | undefined;

/** The frozen 2026-10-19 pipeline fixture the legacy UI tests used (stable counts), as the
 *  JSON to serve; read and written out once per worker. */
export function fixtureJson(): string {
  if (!fixtureText) {
    const c = JSON.parse(
      gunzipSync(
        readFileSync(root('pipeline/tests/fixtures/catalog-2026-10-19.json.gz')),
      ).toString(),
    );
    c.mode = 'live';
    fixtureText = JSON.stringify(c);
  }
  return fixtureText;
}

/** A copy of the fixture catalog, to look things up in or to change and serve. */
export function fixtureCatalog() {
  const c = JSON.parse(fixtureJson());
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

/** Serve the fixture (or `catalog`) plus the current status/history to the Pages build. */
export async function serveFixture(page: Page, catalog?: unknown) {
  const body = catalog ? JSON.stringify(catalog) : fixtureJson();
  await page.route('**/data/catalog.json', (route) =>
    route.fulfill({ contentType: 'application/json', body }),
  );
}

type Scope = Page | Locator;

// Locators for the app's repeated parts. Classes are for styling: where nothing
// user-facing (a role and name, a label, text) pins an element down, the component
// carries a `data-testid`.

/** Explore's product cards (Cards view). */
export const productCards = (scope: Scope) => scope.getByTestId('product-card');
/** Explore's List rows. */
export const productRows = (scope: Scope) => scope.getByTestId('product-row');
/** The name buttons that open a product's dialog (on cards, or in List rows). */
export const productNames = (scope: Scope) => scope.getByTestId('product-name');
/** The Ingredient guide's cards. */
export const ingredientCards = (scope: Scope) => scope.getByTestId('ingredient-card');
/** The Ingredient guide's List rows. */
export const ingredientRows = (scope: Scope) => scope.getByTestId('ingredient-row');

/** The removable chips of an applied-filters row (`#applied`, `#ingredient-applied`). */
export const chips = (scope: Scope, id = 'applied') =>
  scope
    .locator('#' + id)
    // includeHidden: chips on a hidden tab count too.
    .getByRole('button', { name: /^Remove filter: /, includeHidden: true });

/** The tab bar. */
export const tabBar = (scope: Scope) => scope.getByRole('tablist', { name: 'Database sections' });

/**
 * Group by section headings (GroupHeading) in `scope`: level 3, or 4 for the
 * Ingredient guide List's trait sub-groups.
 */
export const groupHeadings = (scope: Scope, level: 3 | 4 = 3) =>
  scope
    .getByTestId('group-heading')
    .and(scope.getByRole('heading', { level, includeHidden: true }));

/** The product cards or List rows: what `openApp` waits for unless told otherwise. */
export const PRODUCTS = (page: Page) => productCards(page).or(productRows(page));

export interface OpenOptions {
  /**
   * What shows the page is ready: a function giving a locator whose first match must
   * reach `state` (default: the first product card or row) or a promise to await, or
   * `false` to wait for nothing after `goto`.
   */
  ready?: ((page: Page) => Locator | Promise<unknown>) | false;
  /** The state a `ready` locator waits for. Default 'visible'. */
  state?: 'visible' | 'attached';
  /** The catalog to serve. Default: the frozen fixture. */
  catalog?: unknown;
}

const isLocator = (x: unknown): x is Locator =>
  !!x && typeof (x as Locator).waitFor === 'function' && typeof (x as Locator).first === 'function';

/** Freeze the clock, serve the fixture catalog, open `url` and wait until it is ready. */
export async function openApp(page: Page, url = './', options: OpenOptions = {}) {
  const { ready = PRODUCTS, state = 'visible', catalog } = options;
  await freezeClock(page);
  await serveFixture(page, catalog);
  await page.goto(url);
  if (!ready) return;
  const target = ready(page);
  if (isLocator(target)) await target.first().waitFor({ state });
  else await target;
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

/**
 * The `pinned` state class as a whole word (`toHaveClass(PINNED)`): a bare /pinned/ also
 * matches the `pinned:` utilities on the head.
 */
export const PINNED = /(?:^|\s)pinned(?:\s|$)/;

/** An element's viewport box. */
export const rect = (target: Locator) =>
  target.evaluate((e) => {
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

/** Open the products toolbar's Download menu. */
export async function openDownloads(page: Page) {
  await page.locator('#download-menu').click();
  await expect(page.getByRole('menu')).toBeVisible();
}

/** Close an open menu with Escape. */
export async function closeMenu(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
}

/** Whether `target` has the focus. */
export const isFocused = (target: Locator) => target.evaluate((e) => e === document.activeElement);

/** Explore's search + toolbar row (pinned on wide screens). */
export const resultsHead = (page: Page) => page.getByTestId('results-head');
/** The product dialog's body. */
export const dialogBody = (page: Page) => page.locator('#dialog-body');
/** The comparison matrix: its table, and the region that scrolls it sideways. */
export const matrixTable = (page: Page) => page.getByRole('table', { name: /^Selected products/ });
export const matrixScroller = (page: Page) =>
  page.getByRole('region', { name: 'Selected product comparison' });
/** The page hero (title and intro). */
export const hero = (page: Page) => page.getByRole('region', { name: /^What’s on your seed/ });
/** The notes above the tabs (short disclaimer, data sources and date). */
export const toolNotes = (page: Page) => page.getByRole('region', { name: 'About this database' });
/** A product card's compare checkbox. */
export const compareBox = (scope: Page | Locator) =>
  productCards(scope).getByRole('checkbox', { name: /^Compare / });
