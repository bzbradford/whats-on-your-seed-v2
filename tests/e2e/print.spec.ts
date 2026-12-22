// What the printouts hold: the header and footer, how much of Explore prints, and the
// List's repeated column headings. Print styles are emulated; the app follows the print
// media type as it does the browser's print events (watchPrinting).
import { expect, test, type Page } from '@playwright/test';
import {
  PRODUCTS,
  fixtureCatalog,
  ingredientRows,
  openApp,
  openDownloads,
  productCards,
  productRows,
} from './fixture';

const SITE = 'https://seed-treatments.cpn-tools.workers.dev/';
const print = (page: Page) => page.emulateMedia({ media: 'print' });
const header = (page: Page) => page.getByTestId('print-header');
const printedCount = (page: Page) => page.getByTestId('printed-count');

test('a long list prints the current page, labelled as one page of it', async ({ page }) => {
  const total = fixtureCatalog().products.length.toLocaleString();
  await openApp(page, './?page=2');
  await expect(printedCount(page)).toBeHidden();
  await openDownloads(page);
  await expect(page.locator('#print-results')).toContainText(`This page only (26–50 of ${total})`);
  await print(page);
  await expect(printedCount(page)).toBeVisible();
  await expect(printedCount(page)).toHaveText(`Products 26–50 of ${total}`);
  await expect(page.getByText('Filter to 100 or fewer to print them all')).toBeVisible();
  await expect(page.locator('#count')).toBeHidden();
  await expect(productCards(page)).toHaveCount(25);
});

for (const view of ['cards', 'list'])
  test(`a short list (${view}) prints every match and ingredient, then returns to the page`, async ({
    page,
  }) => {
    await openApp(page, `./?q=thiamethoxam&view=${view}`);
    const total = parseInt(await page.locator('#count').innerText());
    expect(total).toBeGreaterThan(25);
    expect(total).toBeLessThanOrEqual(100);
    const more = page.getByText(/^\+\d+ more/);
    await expect(PRODUCTS(page)).toHaveCount(25);
    expect(await more.count()).toBeGreaterThan(0);
    await print(page);
    await expect(PRODUCTS(page)).toHaveCount(total);
    await expect(printedCount(page)).toHaveText(`${total} products`);
    await expect(more).toHaveCount(0);
    await page.emulateMedia({ media: 'screen' });
    await expect(PRODUCTS(page)).toHaveCount(25);
    expect(await more.count()).toBeGreaterThan(0);
  });

test('the browser’s print events list every match too', async ({ page }) => {
  await openApp(page, './?q=thiamethoxam');
  await expect(productCards(page)).toHaveCount(25);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  expect(await productCards(page).count()).toBeGreaterThan(25);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(productCards(page)).toHaveCount(25);
});

test('the header names the tab, dates, filters and a link that reopens the view', async ({
  page,
}) => {
  await openApp(page, './?q=thiamethoxam&view=list');
  await expect(header(page)).toBeHidden();
  await print(page);
  await expect(header(page).getByRole('heading')).toHaveText('Explore products');
  await expect(header(page)).toContainText('Printed Oct 19, 2026 · EPA data as of');
  await expect(header(page)).toContainText('Search: “thiamethoxam”');
  await expect(header(page).getByRole('link')).toHaveAttribute(
    'href',
    SITE + '?q=thiamethoxam&view=list',
  );
  // The chips would repeat the filters.
  await expect(page.locator('#applied')).toBeHidden();
});

test('the footer prints its short form: notice, funding and a dated citation', async ({ page }) => {
  await openApp(page);
  await print(page);
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByText('Educational reference only.')).toBeVisible();
  await expect(footer.getByRole('heading', { name: 'Funding sources' })).toBeVisible();
  await expect(page.getByTestId('print-citation')).toContainText('Accessed Oct 19, 2026.');
  await expect(page.locator('#label-links-title')).toBeHidden();
  await expect(page.locator('#tool-disclaimer')).toBeHidden();
});

test('grouped List: headings are plain text, and the table has no empty column', async ({
  page,
}) => {
  await openApp(page, './?q=thiamethoxam&view=list&group=signal');
  await print(page);
  await expect(printedCount(page)).toBeVisible();
  // A button's box isn't drawn where the headings repeat on later pages.
  const sort = page.getByTestId('product-list').locator('[data-sort-column]');
  for (const button of await sort.all()) await expect(button).toHaveCSS('display', 'contents');
  // The last printed cell reaches the table's right edge.
  const gap = () =>
    page.getByTestId('product-list').evaluate((table) => {
      const cells = [...table.querySelectorAll('thead th')].filter((c) => c.checkVisibility());
      return table.getBoundingClientRect().right - cells.at(-1)!.getBoundingClientRect().right;
    });
  await expect.poll(gap).toBeLessThan(3);
  await expect(productRows(page).first()).toHaveCSS('break-inside', 'avoid');
});

test('the Ingredient guide’s List prints names in full', async ({ page }) => {
  await openApp(page, './?tab=ingredients&view=list', { ready: ingredientRows });
  await print(page);
  await expect(header(page).getByRole('heading')).toHaveText('Ingredient guide');
  const name = ingredientRows(page).first().locator('[data-ingredient]').first();
  await expect(name).toHaveCSS('-webkit-line-clamp', 'none');
});
