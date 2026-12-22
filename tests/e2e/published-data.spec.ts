// The site on the catalog it is published with (public/data, copied into dist/ by the build):
// no fixture and no frozen clock. The weekly data job runs this before it commits new data,
// so it checks that every part of the page works on that data and never what the data says:
// no counts, names or registration numbers here.
import { expect, test, type Page } from '@playwright/test';
import {
  dialogBody,
  ingredientCards,
  matrixTable,
  productCards,
  productNames,
  productRows,
  resultsHead,
} from './fixture';

/** Errors the page threw or logged, and data files that failed to load. */
let problems: string[];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('response', (r) => {
    if (r.url().includes('/data/') && !r.ok()) problems.push(`${r.status()} ${r.url()}`);
  });
  await page.goto('./');
  await productCards(page).first().waitFor();
});

test.afterEach(() => expect(problems).toEqual([]));

/** The first number in an element's text ("1,234 products"). */
const number = async (page: Page, selector: string) =>
  Number((await page.locator(selector).innerText()).match(/[\d,]+/)?.[0].replace(/,/g, ''));

test('Explore: products as cards and as a List, a search, a filter and a product dialog', async ({
  page,
}) => {
  const all = await number(page, '#count');
  expect(all).toBeGreaterThan(0);
  await resultsHead(page).getByRole('radio', { name: 'List' }).click();
  await expect(productRows(page).first()).toBeVisible();
  // A product is found by its id (names can repeat), and its dialog opens.
  const id = (await productNames(page).first().getAttribute('data-detail'))!;
  const name = productNames(page).and(page.locator(`[data-detail="${id}"]`));
  await page.locator('#query').fill(id);
  await expect(name).toBeVisible();
  const title = await name.innerText();
  await name.click();
  await expect(page.locator('#dialog-title')).toHaveText(title);
  await expect(dialogBody(page).getByTestId('label-panel')).toBeVisible();
  await expect(dialogBody(page).getByTestId('safety-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#query').fill('');
  await expect.poll(() => number(page, '#count')).toBe(all);
  // A crop with products narrows the results to some of them.
  await page.locator('#crop').click();
  await page
    .getByRole('option')
    .filter({ hasNotText: /\(0\)\s*$/ })
    .first()
    .click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#applied')).toBeVisible();
  const some = await number(page, '#count');
  expect(some).toBeGreaterThan(0);
  expect(some).toBeLessThanOrEqual(all);
});

test('the matrix compares two products', async ({ page }) => {
  for (const i of [0, 1]) await page.locator('[data-select]').nth(i).check();
  await page.locator('#compare').click();
  await expect(matrixTable(page)).toBeVisible();
  await expect(page.locator('[data-matrix-remove]')).toHaveCount(2);
  // Every column header names its product, and the rows are filled in.
  for (const name of await matrixTable(page).locator('th [data-detail]').allInnerTexts())
    expect(name.trim()).not.toBe('');
  expect(await matrixTable(page).locator('td').count()).toBeGreaterThan(0);
});

test('the Ingredient guide lists ingredients and opens one', async ({ page }) => {
  await page.locator('#tab-ingredients').click();
  await expect(ingredientCards(page).first()).toBeVisible();
  expect(await number(page, '#ingredient-count')).toBeGreaterThan(0);
  await ingredientCards(page).first().locator('[data-ingredient]').first().click();
  await expect(page.locator('#dialog-title')).not.toBeEmpty();
  await expect(dialogBody(page)).toContainText('catalog product');
});

test('the Treatment guide and Sources link to products that exist', async ({ page }) => {
  await page.locator('#tab-guide').click();
  await expect(page.locator('#guide').getByTestId('explore-tag').first()).toBeVisible();
  // The data's date and its update history.
  await expect(page.locator('#hero-mode')).toHaveText(/^EPA data as of \w{3} \d{1,2}, \d{4}$/);
  await page.locator('#tab-data').click();
  expect(await page.locator('#sources-currency tbody tr').count()).toBeGreaterThan(0);
  // One tag with products opens Explore with as many.
  const tag = page
    .locator('#data')
    .getByTestId('explore-tag')
    .and(page.locator(':not([aria-disabled="true"])'))
    .first();
  await tag.click();
  await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
  await expect(productCards(page).first()).toBeVisible();
  expect(await number(page, '#count')).toBeGreaterThan(0);
});
