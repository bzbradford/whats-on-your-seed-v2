// Shareable links: the URL follows the state, a link restores it, Back and Forward.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import { expect, test, type Page } from '@playwright/test';
import {
  chips,
  choose,
  counted,
  openApp,
  pick,
  productCards,
  productNames,
  productRows,
} from './fixture';

test.describe('shareable links', () => {
  /** The query string, decoded for readable assertions. */
  const search = (page: Page) => decodeURIComponent(new URL(page.url()).search);

  test('a link reproduces the search, filters, sort, view and page', async ({ page }) => {
    await openApp(
      page,
      './?q=fludioxonil&crop=soybeans,corn&purpose=fungicide&rup=no&from=2015-01-01&sort=updated&view=list&page=2',
    );
    await expect(page.locator('#query')).toHaveValue('fludioxonil');
    await page.locator('#crop').click();
    await expect(
      page.getByRole('option', { name: counted('Soybeans (seed treatment)') }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByRole('option', { name: counted('Corn (seed treatment)') }),
    ).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#crop')).toHaveText('Corn, Soybeans');
    await expect(page.locator('#purpose')).toHaveText('Fungicide');
    await expect(page.locator('#sort')).toContainText('Status date, newest');
    await expect(chips(page)).toHaveText([
      'Search: “fludioxonil”×',
      'Corn×',
      'Soybeans×',
      'Fungicide×',
      'Restricted-use flag: No×',
      'Status date: Jan 1, 2015 – Oct 19, 2026×',
    ]);
    await expect(productRows(page).first()).toBeVisible();
    await expect(page.locator('#page-label')).toContainText('Page 2 of');
    // More than one page of results, so page 2 is real.
    const count = await page.locator('#count').textContent();
    expect(count).toMatch(/^\d+ products$/);
    expect(Number(count!.split(' ')[0])).toBeGreaterThan(25);
    // The link is already canonical, so it stays as it was.
    expect(search(page)).toBe(
      '?q=fludioxonil&crop=corn,soybeans&purpose=fungicide&rup=no&from=2015-01-01&sort=updated&view=list&page=2',
    );
  });

  test('changing filters updates the link without adding history', async ({ page }) => {
    await openApp(page);
    expect(new URL(page.url()).search).toBe('');
    const length = await page.evaluate(() => history.length);
    await pick(page, 'crop', 'Barley (seed treatment)');
    await expect.poll(() => search(page)).toBe('?crop=barley');
    await pick(page, 'technology', 'Plant-Incorp. Protectant');
    await expect.poll(() => search(page)).toBe('?crop=barley&technology=plant-incorp-protectant');
    await page.locator('#query').fill('corn rootworm');
    await expect
      .poll(() => search(page))
      .toBe('?q=corn+rootworm&crop=barley&technology=plant-incorp-protectant');
    await choose(page, 'sort', 'Registrant A–Z');
    await expect.poll(() => search(page)).toContain('&sort=registrant');
    await page
      .getByRole('group', { name: 'Results view' })
      .getByRole('radio', { name: 'List' })
      .click();
    await expect.poll(() => search(page)).toContain('&view=list');
    expect(await page.evaluate(() => history.length)).toBe(length);
    // Clearing the filters keeps the sort and view.
    await page.locator('#reset').click();
    await expect.poll(() => search(page)).toBe('?sort=registrant&view=list');
    // Pages.
    await page.locator('#page-next').click();
    await expect.poll(() => search(page)).toBe('?sort=registrant&view=list&page=2');
    // A reload shows the same thing.
    await page.reload();
    await productRows(page).first().waitFor();
    await expect(page.locator('#page-label')).toContainText('Page 2');
    await expect(page.locator('#sort')).toContainText('Registrant A–Z');
  });

  test('Back closes a dialog and returns to the previous tab', async ({ page }) => {
    await openApp(page, './?q=100-1508');
    await productNames(page).click();
    await expect(page.locator('#dialog-title')).toHaveText('Cruisermaxx Vibrance');
    await expect.poll(() => search(page)).toBe('?q=100-1508&product=100-1508');
    // Moving to an ingredient inside the dialog doesn't add a step.
    await page.locator('#dialog-body [data-ingredient="Sedaxane"]').first().click();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expect.poll(() => search(page)).toBe('?q=100-1508&ingredient=sedaxane');
    await page.goBack();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await expect(productNames(page)).toBeFocused();
    // Forward reopens it.
    await page.goForward();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await page.goBack();
    await expect(page.locator('#dialog')).toBeHidden();

    // Tabs.
    await page.locator('#tab-ingredients').click();
    await expect.poll(() => search(page)).toBe('?tab=ingredients');
    await page.locator('#tab-guide').click();
    await expect.poll(() => search(page)).toBe('?tab=guide');
    await page.goBack();
    await expect(page.locator('#tab-ingredients')).toHaveAttribute('aria-selected', 'true');
    await page.goBack();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#query')).toHaveValue('100-1508');
    await expect(page.locator('#tab-products')).toBeFocused();
  });

  test('closing a dialog from the page leaves no stale entry behind', async ({ page }) => {
    await openApp(page, './?q=100-1508');
    // History: products, data, products.
    await page.locator('#tab-data').click();
    await page.locator('#tab-products').click();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await productNames(page).click();
    await expect.poll(() => search(page)).toContain('product=100-1508');
    await page.locator('#close-dialog').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await expect(productNames(page)).toBeFocused();
    // Escape too.
    await productNames(page).click();
    await expect(page.locator('#dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await expect(productNames(page)).toBeFocused();
    // Back goes to the previous tab; it doesn't reopen the dialog.
    await page.goBack();
    await expect(page.locator('#tab-data')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?tab=data');
  });

  test('a product link opens its dialog; closing it cleans the link', async ({ page }) => {
    await openApp(page, './?product=100-1508');
    await expect(page.locator('#dialog-title')).toHaveText('Cruisermaxx Vibrance');
    await expect(page.locator('#dialog-title')).toBeFocused();
    await page.locator('#close-dialog').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => new URL(page.url()).search).toBe('');
    // An ingredient link on another tab.
    await page.goto('./?tab=ingredients&ingredient=SEDAXANE');
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expect(page.locator('#tab-ingredients')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => search(page)).toBe('?tab=ingredients&ingredient=sedaxane');
  });

  test('a link view wins over the remembered one, without replacing it', async ({ page }) => {
    await openApp(page, './?view=list');
    await expect(productRows(page)).toHaveCount(25);
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-view'))).toBeNull();
    await page.goto('./');
    await productCards(page).first().waitFor();
    await expect(productRows(page)).toHaveCount(0);
  });

  test('?embed is kept, and nothing is pushed onto the host page history', async ({ page }) => {
    await openApp(page, './?embed&crop=soybeans');
    await expect(page.locator('#crop')).toHaveText('Soybeans');
    const length = await page.evaluate(() => history.length);
    await productNames(page).first().click();
    await expect(page.locator('#dialog')).toBeVisible();
    await expect.poll(() => search(page)).toMatch(/^\?embed&crop=soybeans&product=[\w-]+$/);
    await page.keyboard.press('Escape');
    await page.locator('#tab-guide').click();
    await expect.poll(() => search(page)).toBe('?embed&tab=guide');
    expect(await page.evaluate(() => history.length)).toBe(length);
  });
});

test('Back keeps a product added to the comparison since', async ({ page }) => {
  await openApp(page, './?tab=matrix&compare=100-1648,352-937', {
    ready: (p) => p.locator('#comparison-count, #matrix table').first(),
  });
  const search = () => decodeURIComponent(new URL(page.url()).search);
  await page.locator('#tab-products').click();
  await page.locator('#query').fill('100-1508');
  await expect(page.locator('#count')).toHaveText(/^\d+ products?$/);
  await page
    .getByRole('checkbox', { name: /Cruisermaxx Vibrance/i })
    .first()
    .check();
  await page.goBack();
  await expect(page.locator('#tab-matrix')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(search).toContain('100-1508');
});
