// The single-file build (dist-standalone/index.html) opened from file://, as a user
// would open a download. Ported from legacy ui_test's "standalone online refresh".
// It embeds a snapshot and polls the published Pages data every five minutes.

import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fixtureCatalog, productCards, productNames, publishedJson } from './fixture';

const FILE = fileURLToPath(new URL('../../dist-standalone/index.html', import.meta.url));
const PUBLISHED = 'https://seed-treatments.cpn-tools.workers.dev/data/';
const FIVE_MINUTES = 5 * 60 * 1000;

test.skip(!existsSync(FILE), 'run `pnpm build:standalone` first (pnpm test:e2e does)');

interface Remote {
  available: boolean;
  catalog: unknown;
  status: Record<string, unknown>;
  requests: string[];
}

async function serveRemote(page: Page, remote: Remote) {
  await page.route(PUBLISHED + '*', (route) => {
    const url = route.request().url();
    remote.requests.push(url);
    if (!remote.available) return route.abort();
    const file = url.slice(PUBLISHED.length);
    const body =
      file === 'catalog.json'
        ? remote.catalog
        : file === 'sync-status.json'
          ? remote.status
          : file === 'update-history.json'
            ? publishedJson('update-history.json')
            : null;
    if (!body) return route.abort();
    return route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  });
}

test('is one self-contained file', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) external.push(r.url());
  });
  await page.route('**/*', (route) =>
    route.request().url().startsWith('file:') ? route.continue() : route.abort(),
  );
  await page.goto('file://' + FILE);
  await productCards(page).first().waitFor();
  expect(
    await page
      .getByRole('img', { name: /^Crop Protection Network/ })
      .evaluate((e) => (e as HTMLImageElement).src),
  ).toMatch(/^data:image\/png/);
  // The favicons too.
  for (const href of await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((l) => l.getAttribute('href') ?? '')))
    expect(href).toMatch(/^data:image\/png;base64,/);
  // Roboto Condensed is inlined too.
  expect(
    await page.evaluate(() =>
      [...document.styleSheets].some((sheet) =>
        [...sheet.cssRules].some(
          (r) =>
            r instanceof CSSFontFaceRule &&
            r.style.getPropertyValue('src').includes('data:font/woff2'),
        ),
      ),
    ),
  ).toBe(true);
  // Only the published-data poll leaves the file.
  expect(external.every((url) => url.startsWith(PUBLISHED))).toBe(true);
});

test('offline: shows the embedded snapshot and says so', async ({ page }) => {
  const remote: Remote = { available: false, catalog: null, status: {}, requests: [] };
  await serveRemote(page, remote);
  await page.goto('file://' + FILE);
  await productCards(page).first().waitFor();
  await expect(page.locator('#notice')).toContainText('Offline snapshot displayed.');
  await expect(page.locator('#count')).toHaveText(/^\d+ products$/);
  await page.locator('#tab-data').click();
  await expect(page.locator('#data')).toContainText('Embedded snapshot; online checks enabled');
  await page.locator('#tab-guide').click();
  expect(
    await page
      .locator('#guide')
      .getByRole('link', { name: /fact sheet/ })
      .getAttribute('href'),
  ).toMatch(/^data:application\/pdf;base64,/);
  // Offline, it only got as far as the small status file.
  expect(remote.requests).toContain(PUBLISHED + 'sync-status.json');
});

test('online: loads the published catalog, survives an outage, recovers', async ({ page }) => {
  const catalog = fixtureCatalog();
  catalog.products[0].name = 'Browser online refresh fixture';
  catalog.meta.last_successful_sync = '2026-10-30T12:01:00Z';
  catalog.meta.imported_at = '2026-10-30T12:01:00Z';
  const status = {
    ...(publishedJson('sync-status.json') as object),
    message: 'Browser published status fixture.',
    // A newer publication than the embedded one, so the file fetches the catalog.
    last_publication_at: '2026-10-30T12:01:00Z',
  };
  const remote: Remote = { available: true, catalog, status, requests: [] };
  await page.clock.install({ time: new Date('2026-10-30T14:00:00Z') });
  await serveRemote(page, remote);
  await page.goto('file://' + FILE);
  const id = catalog.products[0].id;
  await page.locator('#query').fill(id);
  await expect(productCards(page).first()).toContainText('Browser online refresh fixture');
  await expect(page.locator('#notice')).toHaveText('');
  await expect(page.locator('#catalog-details')).toContainText('EPA workbook loaded');
  await expect(page.locator('#catalog-details')).not.toContainText('embedded snapshot');
  await page.locator(`[data-select="${id}"]`).check();
  for (const file of ['catalog.json', 'sync-status.json', 'update-history.json'])
    expect(remote.requests).toContain(PUBLISHED + file);

  // Unchanged publication: the poll reads the status only, not the 2.8 MB catalog.
  const catalogFetches = () => remote.requests.filter((u) => u.endsWith('catalog.json')).length;
  const before = catalogFetches();
  await page.clock.runFor(FIVE_MINUTES);
  await expect
    .poll(() => remote.requests.filter((u) => u.endsWith('sync-status.json')).length)
    .toBeGreaterThan(1);
  expect(catalogFetches()).toBe(before);

  // Outage: the newer data, search and selection stay; the notice says so.
  remote.available = false;
  await page.clock.runFor(FIVE_MINUTES);
  await expect(page.locator('#notice')).toContainText('Published updates unavailable.');
  await expect(productCards(page).first()).toContainText('Browser online refresh fixture');
  await expect(page.locator('#query')).toHaveValue(id);
  await expect(page.locator(`[data-select="${id}"]`)).toBeChecked();

  // Recovery clears the warning and refreshes the status panel.
  remote.available = true;
  remote.status = { ...status, message: 'Browser recovered status fixture.' };
  await page.clock.runFor(FIVE_MINUTES);
  await expect(page.locator('#notice')).toHaveText('');
  await page.locator('#tab-data').click();
  await expect(page.locator('#data')).toContainText('Browser recovered status fixture.');
  await expect(page.locator('#data')).toContainText('Online catalog; checks every five minutes');

  // A newer catalog replaces the data, keeps the search, and announces it.
  const newer = structuredClone(catalog);
  newer.products[0].name = 'Second refresh fixture';
  newer.meta.last_successful_sync = '2026-10-30T13:01:00Z';
  newer.meta.imported_at = '2026-10-30T13:01:00Z';
  remote.catalog = newer;
  remote.status = { ...status, last_publication_at: '2026-10-30T13:01:00Z' };
  await page.locator('#tab-products').click();
  await page.clock.runFor(FIVE_MINUTES);
  await expect(page.locator('#toast')).toHaveText('The published catalog has been updated.');
  await expect(productCards(page).first()).toContainText('Second refresh fixture');
  await expect(page.locator('#query')).toHaveValue(id);
});

test('links work from file://: the URL follows the state, Back closes the dialog', async ({
  page,
}) => {
  const remote: Remote = { available: false, catalog: null, status: {}, requests: [] };
  await serveRemote(page, remote);
  const search = () => decodeURIComponent(new URL(page.url()).search);
  await page.goto('file://' + FILE + '?crop=wheat&product=nope');
  await productCards(page).first().waitFor();
  await expect(page.locator('#crop')).toHaveText('Wheat');
  // replaceState: the invalid product is tidied away, and filters are written.
  await expect.poll(search).toBe('?crop=wheat');
  await page.locator('#query').fill('thiram');
  await expect.poll(search).toBe('?q=thiram&crop=wheat');
  expect(page.url()).toMatch(/^file:\/\/.*index\.html\?q=thiram&crop=wheat$/);
  // pushState: a dialog adds a step that Back removes.
  await productNames(page).first().click();
  await expect(page.locator('#dialog')).toBeVisible();
  await expect.poll(search).toMatch(/^\?q=thiram&crop=wheat&product=[\w-]+$/);
  await page.goBack();
  await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(search).toBe('?q=thiram&crop=wheat');
  await page.locator('#tab-guide').click();
  await expect.poll(search).toBe('?tab=guide');
  await page.goBack();
  await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#query')).toHaveValue('thiram');
});
