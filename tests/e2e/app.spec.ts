// Browser behaviour of the Pages build, ported from the legacy ui_test.cjs (the Oct 19
// version, upstream 435c0bf, and the later one in legacy/tests/).
// Uses the frozen 2026-10-19 fixture and clock so counts stay stable.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Catalog } from '../../src/lib/types';
import { fixtureCatalog, freezeClock, serveFixture } from './fixture';

const fixture = fixtureCatalog();
const labelProduct = fixture.products.find((p) => p.safety?.label_url)!;

async function open(page: Page, url = './') {
  await freezeClock(page);
  await serveFixture(page);
  await page.goto(url);
  await page.locator('.product, .product-row').first().waitFor();
}

/** An option's accessible name: its label, then its product count if it has one. */
const counted = (label: string) =>
  new RegExp('^' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: \\([\\d,]+\\))?$');

/** Pick an option in a Bits UI Select (the Sort control: a combobox button and a listbox). */
async function choose(page: Page, id: string, option: string) {
  await page.locator('#' + id).click();
  await page.getByRole('option', { name: counted(option) }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Check or uncheck options of a filter multi-select (FilterMultiSelect), then close it. */
async function pick(page: Page, id: string, ...options: string[]) {
  await page.locator('#' + id).click();
  for (const option of options) await page.getByRole('option', { name: counted(option) }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Open the products toolbar's Download menu. */
async function openDownloads(page: Page) {
  await page.locator('#download-menu').click();
  await expect(page.getByRole('menu')).toBeVisible();
}

/** Close an open menu with Escape. */
async function closeMenu(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
}

const isFocused = (page: Page, selector: string) =>
  page.locator(selector).evaluate((e) => e === document.activeElement);

async function downloadText(page: Page, click: () => Promise<void>) {
  const download = page.waitForEvent('download');
  await click();
  const path = await (await download).path();
  return readFileSync(path!, 'utf8');
}

test.describe('products', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('pages 25 products, each with label access', async ({ page }) => {
    await expect(page.locator('.product')).toHaveCount(25);
    await expect(page.locator('.product .label-action')).toHaveCount(25);
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(page.locator('#page-label')).toHaveText('1–25 of 880 · Page 1 of 36');
    await page.locator('#page-next').click();
    await expect(page.locator('#page-label')).toContainText('Page 2');
    await expect(page.locator('#count')).toBeFocused();
    await page.locator('#query').fill('fludioxonil');
    await expect(page.locator('#page-label')).toContainText('Page 1');
  });

  test('keyboard: skip link and tab navigation', async ({ page }) => {
    await expect(page.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press('Tab');
    expect(await isFocused(page, '.jump')).toBe(true);
    await page.keyboard.press('Enter');
    expect(await isFocused(page, '#main')).toBe(true);
    await page.locator('#tab-products').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#tab-matrix')).toBeFocused();
    await expect(page.locator('#tab-matrix')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(page.locator('#tab-data')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(page.locator('#tab-products')).toBeFocused();
    await expect(page.locator('[role="tab"]')).toHaveCount(5);
  });

  test('filters: exact crop, technology, provenance, signal words, restricted use', async ({
    page,
  }) => {
    await expect(page.locator('#filters')).toBeVisible();
    await expect(page.locator('#filters details[open]')).toHaveCount(0);
    await pick(page, 'crop', 'Barley (seed treatment)');
    await expect(page.locator('#count')).toHaveText('299 products');
    await expect(page.locator('#crop')).toHaveText('Barley');
    await expect(page.locator('#applied .chip')).toHaveText(['Barley×']);
    await page.locator('#reset').click();
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(page.locator('#crop')).toHaveText('All crops');
    await pick(page, 'technology', 'Plant-Incorp. Protectant');
    await expect(page.locator('#count')).toHaveText('85 products');
    await page.locator('#reset').click();
    // The × beside a changed filter clears just that filter and returns focus to it.
    await pick(page, 'purpose', 'Fungicide');
    await pick(page, 'crop', 'Barley (seed treatment)');
    await expect(page.locator('#purpose-clear')).toHaveAccessibleName('Clear Purpose filter');
    await page.locator('#purpose-clear').click();
    await expect(page.locator('#purpose')).toHaveText('All purposes');
    await expect(page.locator('#purpose')).toBeFocused();
    await expect(page.locator('#purpose-clear')).toHaveCount(0);
    await expect(page.locator('#count')).toHaveText('299 products');
    await page.locator('#reset').click();
    // Distributor products: hidden on request (the fixture has 187 DP records).
    await page.locator('#hide-distributors').check();
    await expect(page.locator('#count')).toHaveText('693 products');
    await expect(page.locator('#applied .chip')).toHaveText(['Distributor products hidden×']);
    await page.locator('#reset').click();
    await expect(page.locator('#hide-distributors')).not.toBeChecked();
    // Active ingredient: any of the chosen ones.
    await pick(page, 'ingredient-filter', 'Thiram');
    await expect(page.locator('#applied .chip')).toHaveText(['Ingredient: Thiram×']);
    await expect(page.locator('#ingredient-filter')).toHaveClass(/active/);
    await page.locator('#reset').click();
    await expect(page.locator('#ingredient-filter')).not.toHaveClass(/active/);
    await pick(page, 'signal', 'None reported by EPA');
    await expect(page.locator('#count')).toHaveText('25 products');
    // Any of the chosen signal words.
    await pick(page, 'signal', 'Not supplied / needs review');
    await expect(page.locator('#count')).toHaveText('212 products');
    await expect(page.locator('#signal')).toHaveText('2 selected');
    await pick(page, 'signal', 'None reported by EPA');
    await expect(page.locator('#count')).toHaveText('187 products');
    await page.locator('#reset').click();
    await pick(page, 'rup', 'Yes');
    await expect(page.locator('#count')).toHaveText('19 products');
    // Oct 19 cards show a restricted-use badge only when the flag is Yes.
    await expect(page.locator('.product').first().locator('.safety-badge.warning')).toHaveText(
      'Restricted-use flag: Yes',
    );
    await pick(page, 'rup', 'Yes', 'No');
    await expect(page.locator('#rup')).toHaveText('No');
    await expect(page.locator('.product .safety-badge', { hasText: 'Restricted-use' })).toHaveCount(
      0,
    );
    // User decision: no state registration UI.
    await expect(page.locator('#state, #state-status, #state-help, #matrix-state')).toHaveCount(0);
  });

  test('applied filters include search and dates, and each chip removes its filter', async ({
    page,
  }) => {
    // The date range is no longer in the sidebar; a link can still carry it.
    await page.goto('./?q=fludioxonil&rup=no&from=2020-01-01');
    await page.locator('.product').first().waitFor();
    await expect(page.locator('#applied .chip')).toHaveText([
      'Search: “fludioxonil”×',
      'Restricted-use flag: No×',
      'Status date: Jan 1, 2020 – Oct 19, 2026×',
    ]);
    const before = await page.locator('#count').textContent();
    await page.getByRole('button', { name: 'Remove filter: Search: “fludioxonil”' }).click();
    await expect(page.locator('#query')).toHaveValue('');
    await expect(page.locator('#count')).not.toHaveText(before!);
    await expect(page.locator('#applied .chip').first()).toBeFocused();
    await page.getByRole('button', { name: /Remove filter: Status date/ }).click();
    expect(new URL(page.url()).searchParams.get('from')).toBeNull();
    await page.getByRole('button', { name: /Remove filter: Restricted-use/ }).click();
    await expect(page.locator('#applied .chip')).toHaveCount(0);
    await expect(page.locator('#count')).toBeFocused();
    await expect(page.locator('#count')).toHaveText('880 products');
  });

  test('an invalid date range from a link says so', async ({ page }) => {
    await page.goto('./?from=2099-01-01');
    await expect(page.locator('#count')).toHaveText('Check your dates');
    await expect(page.locator('#results')).toContainText('Start date is after end date.');
    await expect(page.locator('#pager')).toBeHidden();
    await openDownloads(page);
    await expect(page.locator('#export-labels')).toBeDisabled();
    await closeMenu(page);
    await page.getByRole('button', { name: /Remove filter: Status date/ }).click();
    await expect(page.locator('#count')).toHaveText('880 products');
  });

  test('empty results', async ({ page }) => {
    await page.locator('#query').fill('no-product-matches-xyz');
    await expect(page.locator('#count')).toHaveText('0 products');
    await expect(page.locator('#results')).toContainText('No matching products.');
    await openDownloads(page);
    await expect(page.locator('#export-labels')).toBeDisabled();
    await closeMenu(page);
    await page.locator('[data-reset]').click();
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(page.locator('#query')).toBeFocused();
  });

  test('cards: FRAC/IRAC only when assigned, coverage in the dialog', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    const card = page.locator('.product');
    await expect(card.locator('.groups')).toHaveText('FRAC 4, 7, 12 · IRAC 4A');
    await expect(card).not.toContainText('reviewed FRAC/IRAC assignment');
    await expect(card).not.toContainText('No reviewed assignment');
    await expect(card.locator('.product-bottom')).toContainText('· Status ');
    await page.locator('#query').fill('5905-491-38167');
    await expect(page.locator('.product .groups')).toHaveCount(0);
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog-body')).toContainText('Ingredients missing; groups unknown');
    await page.keyboard.press('Escape');
  });

  test('cards show at most three of a long ingredient list, plus a count', async ({ page }) => {
    // Many stacked Bt-trait products list more than four ingredients.
    const card = page
      .locator('.product')
      .filter({ has: page.locator('.more-ingredients') })
      .first();
    await expect(card.locator('.ingredient-pill')).toHaveCount(3);
    const more = card.locator('.more-ingredients');
    const extra = Number((await more.textContent())!.match(/\d+/)![0]);
    await more.click();
    await expect(page.locator('#dialog-body table tbody tr')).toHaveCount(3 + extra);
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
    await page.locator('#query').fill('100-1508');
    await expect(page.locator('.product .ingredient-pill')).toHaveCount(4);
    await expect(page.locator('.product .more-ingredients')).toHaveCount(0);
  });

  test('records without ingredients carry their own flag, in both views', async ({ page }) => {
    await page.locator('#query').fill('5905-491-38167');
    await expect(page.locator('.product .record-flag')).toHaveText(
      'Ingredients missing · deltamethrin exclusion not confirmed',
    );
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.product-row .record-flag')).toBeVisible();
    await page.locator('#query').fill('100-1508');
    await expect(page.locator('.record-flag')).toHaveCount(0);
  });

  test('label links: exact EPA PDF and distributor lookup', async ({ page, context }) => {
    await page.locator('#query').fill(labelProduct.id);
    const link = page.locator('.product .label-action');
    await expect(link).toHaveAttribute('href', labelProduct.safety.label_url!);
    await expect(link).toHaveAttribute('target', '_blank');
    expect(await link.getAttribute('aria-label')).toContain(labelProduct.registration_number);
    await context.route('https://www3.epa.gov/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>EPA document fixture</h1>' }),
    );
    const popup = page.waitForEvent('popup');
    await link.focus();
    await page.keyboard.press('Enter');
    const opened = await popup;
    await opened.waitForLoadState();
    expect(opened.url()).toBe(labelProduct.safety.label_url);
    await opened.close();
    await page.locator('#query').fill('5905-491-38167');
    await expect(page.locator('.product .label-action')).toContainText('Find product label');
    // The per-product note is in the dialog; the cards share one explanation.
    await expect(page.locator('.product .label-meta')).toHaveCount(0);
    // Explained once, in the footer (no disclosure).
    await expect(page.locator('footer.disclaimer #label-help')).toContainText('acceptance letter');
    await expect(page.locator('#label-links-title')).toHaveText('About label links');
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog-body .label-panel')).toContainText('5905-491-38167');
    await page.keyboard.press('Escape');
  });

  test('exports: label links (filtered and all) and results CSV', async ({ page }) => {
    await page.locator('#query').fill('5905-491-38167');
    await openDownloads(page);
    await expect(page.locator('#export')).toContainText('Results (CSV)');
    await expect(page.locator('#export-labels')).toContainText('Label links (CSV)');
    await expect(page.locator('#print-results')).toHaveText('Print this view');
    const filtered = await downloadText(page, () => page.locator('#export-labels').click());
    expect(filtered.split('\r\n')).toHaveLength(2);
    expect(filtered).toContain('Lookup required');
    await expect(page.locator('#toast')).toContainText('1 product exported in the label-link CSV');
    await page.locator('#reset').click();
    await openDownloads(page);
    const all = await downloadText(page, () => page.locator('#export-labels').click());
    expect(all.split('\r\n')).toHaveLength(fixture.products.length + 1);
    await openDownloads(page);
    const results = await downloadText(page, () => page.locator('#export').click());
    expect(results.charCodeAt(0)).toBe(0xfeff);
    expect(results).toContain('Workbook created');
  });

  test('product dialog: formulation, label panel, focus handling', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await expect(page.locator('.product')).toHaveCount(1);
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog-body')).toContainText('Metalaxyl-M');
    await expect(page.locator('#dialog-body')).toContainText('Workbook created');
    await expect(page.locator('#dialog-body .label-panel .label-action')).toBeVisible();
    await expect(page.locator('#dialog-title')).toBeFocused();
    await expect(page.locator('#dialog-note')).toHaveText(
      'EPA workbook created Sep 21, 2026. Follow the current product label.',
    );
    await expect(page.locator('#dialog-body .safety-panel')).toContainText(
      'Exact registration match',
    );
    await page.keyboard.press('Tab');
    await expect(page.locator('#close-dialog')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('.product-name')).toBeFocused();
  });

  test("product dialog: EPA's spelling when a typo was corrected", async ({ page }) => {
    const c = fixtureCatalog();
    const corrected = c.products.find((p) => p.id === '100-1508')!;
    const plain = c.products.find((p) => p.id === '264-968')!;
    Object.assign(corrected, {
      name_raw: corrected.name.replace(/\w+$/, 'Typpo'),
      registrant_raw: 'Porter Hybrios, Inc.',
    });
    Object.assign(plain, { name_raw: plain.name.toUpperCase() + ' ' });
    await freezeClock(page);
    await serveFixture(page, c);
    await page.goto('./');
    for (const [p, shown] of [
      [corrected, 2],
      [plain, 0],
    ] as const) {
      await page.locator('#query').fill(p.id);
      await expect(page.locator('.product')).toHaveCount(1);
      await page.locator('.product-name').click();
      await expect(page.locator('#dialog-title')).toHaveText(p.name);
      const rows = page.locator('#dialog-body .epa-spelling');
      await expect(rows).toHaveCount(shown);
      if (shown) {
        await expect(rows.first()).toHaveText(corrected.name.replace(/\w+$/, 'Typpo'));
        await expect(rows.last()).toHaveText('Porter Hybrios, Inc.');
        await expect(page.locator('#dialog-body')).toContainText('EPA lists the registrant as');
      }
      await page.keyboard.press('Escape');
    }
  });

  test("product dialog: EPA's type of a distributor record that took its base's", async ({
    page,
  }) => {
    const c = fixtureCatalog() as unknown as Catalog;
    const dp = c.products.find((p) => p.record_type === 'DP' && p.base_registration)!;
    dp.pesticide_type_raw = 'Biochemical';
    dp.pesticide_type = 'Plant-Incorp. Protectant';
    const plain = c.products.find((p) => p.id === '264-968')!;
    await freezeClock(page);
    await serveFixture(page, c);
    await page.goto('./');
    await page.locator('#query').fill(dp.id);
    await page.locator('.product-name').first().click();
    const body = page.locator('#dialog-body');
    await expect(body).toContainText(
      /Technology \(EPA pesticide type\)\s*Plant-Incorp\. Protectant/,
    );
    await expect(body.locator('.epa-type')).toContainText('Biochemical');
    await expect(body.locator('.epa-type')).toContainText(
      `its base registration’s (EPA ${dp.base_registration})`,
    );
    await page.keyboard.press('Escape');
    await page.locator('#query').fill(plain.id);
    await page.locator('.product-name').first().click();
    await expect(body).toContainText(
      new RegExp('Technology \\(EPA pesticide type\\)\\s*' + plain.pesticide_type),
    );
    await expect(body.locator('.epa-type')).toHaveCount(0);
  });

  test('ingredient dialog links to products', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await page.locator('.ingredient-pill[data-ingredient="Sedaxane"]').click();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expect(page.locator('#dialog-body')).toContainText('catalog product');
    await page.locator('#dialog-body [data-detail="100-1508"]').click();
    await expect(page.locator('#dialog-title')).toHaveText('Cruisermaxx Vibrance');
    await page.locator('#close-dialog').click();
    await expect(page.locator('.ingredient-pill[data-ingredient="Sedaxane"]')).toBeFocused();
  });

  test('disclosures for missing formulations and signal words', async ({ page }) => {
    await page.locator('#query').fill('5905-491-38167');
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog-body')).toContainText(
      'exclusion cannot be independently confirmed',
    );
    await expect(page.locator('#dialog-body')).toContainText('EPA signal: Not supplied');
    // A distributor never gets the workbook-file link or its "exact match" claim.
    await expect(page.locator('#dialog-body .safety-panel')).not.toContainText(
      'Exact registration match',
    );
    await page.keyboard.press('Escape');
  });
});

test.describe('filters stay at hand', () => {
  test('desktop: the sidebar stays in view while scrolling the results', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.scrollTo(0, 4000));
    // It pins beside the search + toolbar row (which spans only the results column),
    // level with the search box, just under the pinned tab bar.
    const box = (await page.locator('#filters').boundingBox())!;
    const head = (await page.locator('.results-head').boundingBox())!;
    const tabs = (await page.locator('.tabs').boundingBox())!;
    expect(Math.abs(box.y - (tabs.y + tabs.height + 6))).toBeLessThanOrEqual(2);
    expect(box.y).toBeLessThan(head.y + head.height);
    expect(box.x + box.width).toBeLessThanOrEqual(head.x);
    expect(await page.locator('#filters').evaluate((e) => getComputedStyle(e).position)).toBe(
      'sticky',
    );
  });

  test('phones: Show filters is pinned to the bottom, above the compare tray', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.evaluate(() => window.scrollTo(0, 3000));
    const button = page.locator('#mobile-filter');
    const box = await button.boundingBox();
    expect(box!.y + box!.height).toBeGreaterThan(844 - 80);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    await page.locator('[data-select]').first().check();
    await expect(page.locator('#comparebar')).toBeVisible();
    await expect
      .poll(async () => {
        const b = (await button.boundingBox())!;
        const bar = (await page.locator('#comparebar').boundingBox())!;
        return b.y + b.height <= bar.y;
      })
      .toBe(true);
    await button.click();
    await expect(page.locator('#filters')).toBeVisible();
    await expect(page.locator('#filter-title')).toBeFocused();
    await expect(button).toHaveText('Hide filters');
  });
});

test.describe('filter controls: keyboard and screen readers', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('filters are labelled multi-selects operable from the keyboard', async ({ page }) => {
    // Name: the label, then the current choice; it opens a dialog with a filterable list.
    const signal = page.locator('#signal');
    await expect(signal).toHaveAccessibleName('EPA signal word All signal words');
    await expect(signal).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(signal).toHaveAttribute('aria-expanded', 'false');
    await signal.focus();
    await page.keyboard.press('Enter');
    await expect(signal).toHaveAttribute('aria-expanded', 'true');
    const dialog = page.getByRole('dialog', { name: 'EPA signal word' });
    const box = dialog.getByRole('combobox', { name: 'EPA signal word' });
    const list = dialog.getByRole('listbox', { name: 'EPA signal word' });
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute('aria-controls', (await list.getAttribute('id'))!);
    await expect(list).toHaveAttribute('aria-multiselectable', 'true');
    await expect(list.getByRole('option')).toHaveCount(5);
    // End, then Enter checks the last option; the list stays open for more.
    await page.keyboard.press('End');
    const last = list.getByRole('option', { name: counted('Not supplied / needs review') });
    await expect(box).toHaveAttribute('aria-activedescendant', (await last.getAttribute('id'))!);
    await page.keyboard.press('Enter');
    await expect(last).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#count')).toHaveText('187 products');
    // Arrow up, Space checks a second one (any of them matches).
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await expect(list.getByRole('option', { selected: true })).toHaveCount(2);
    await expect(page.locator('#count')).toHaveText('212 products');
    // Typing narrows the list; Enter toggles the first match; Space then types.
    await page.keyboard.type('dan');
    await expect(list.getByRole('option')).toHaveCount(1);
    await expect(dialog.getByRole('status')).toHaveText('1 of 5 options');
    await page.keyboard.press('Enter');
    await expect(list.getByRole('option', { name: counted('DANGER') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('Space');
    await expect(box).toHaveValue('dan ');
    await page.keyboard.type('zzz');
    await expect(list.getByRole('option')).toHaveCount(0);
    await expect(dialog).toContainText('No options match');
    // Escape closes and returns focus to the button, which summarises the choice.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(signal).toBeFocused();
    await expect(signal).toHaveText('3 selected');
    await expect(signal).toHaveAccessibleName('EPA signal word 3 selected');
    await expect(signal).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#applied .chip')).toHaveText([
      'Signal: DANGER×',
      'Signal: None reported×',
      'Signal: Not supplied×',
    ]);
    // Reopening starts unfiltered, at the first checked option; unchecking works the same.
    await page.keyboard.press('ArrowDown');
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('');
    await expect(list.getByRole('option')).toHaveCount(5);
    await expect(box).toHaveAttribute(
      'aria-activedescendant',
      (await list.getByRole('option', { name: counted('DANGER') }).getAttribute('id'))!,
    );
    await page.keyboard.press('Space');
    await expect(list.getByRole('option', { selected: true })).toHaveCount(2);
    // Tab closes and moves on to the next control: this filter's clear button, then the next.
    await page.keyboard.press('Tab');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#signal-clear')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#rup')).toBeFocused();
    // A click on an option toggles it and keeps the list open.
    await page.locator('#rup').click();
    await page.getByRole('option', { name: counted('Yes') }).click();
    await expect(page.getByRole('option', { name: counted('Yes') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('listbox')).toBeVisible();
    // A click outside closes it (the page ignores the pointer while a list is open).
    const outside = (await page.locator('#count').boundingBox())!;
    await page.mouse.click(outside.x + 5, outside.y + 5);
    await expect(page.getByRole('listbox')).toHaveCount(0);
  });

  test('the crop list is an overlay that doesn’t move the sidebar', async ({ page }) => {
    /** The purpose control's offset below the crop control. */
    const gap = async () =>
      (await page.locator('#purpose').boundingBox())!.y -
      (await page.locator('#crop').boundingBox())!.y;
    const before = await gap();
    await page.locator('#crop').click();
    const list = page.getByRole('listbox', { name: 'Crop' });
    await expect(list.getByRole('option')).toHaveCount(14);
    expect(await gap()).toBe(before);
    // It is portalled out of the sidebar, over the page.
    await expect(page.locator('#filters .multi-content')).toHaveCount(0);
    await page.keyboard.type('corn');
    await expect(list.getByRole('option')).toHaveCount(2);
    // The first match is highlighted as you type.
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(page.locator('#crop')).toHaveText('Corn, Corn (field)');
    await expect(page.locator('#applied .chip')).toHaveText(['Corn×', 'Corn (field)×']);
    // A chip removes just its value.
    await page.getByRole('button', { name: 'Remove filter: Corn (field)' }).click();
    await expect(page.locator('#crop')).toHaveText('Corn');
  });

  test('scrolling a popup list never scrolls the page behind it', async ({ page }) => {
    /** Wheel well past the end of the open list; the page and the list must stay put. */
    const wheelPast = async (list: ReturnType<Page['getByRole']>) => {
      await expect(list).toBeVisible();
      const before = await page.evaluate(() => scrollY);
      const box = (await list.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 60));
      for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 400);
      await page.mouse.wheel(0, -100);
      expect(await page.evaluate(() => scrollY)).toBe(before);
      expect((await list.boundingBox())!.y).toBeCloseTo(box.y, 0);
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);
    };
    // A long list (it scrolls inside itself), a short one, the Sort menu, the Download menu.
    await page.locator('#manufacturer').click();
    await wheelPast(page.getByRole('listbox'));
    await page.locator('#crop').click();
    await wheelPast(page.getByRole('listbox'));
    await page.locator('#signal').click();
    await wheelPast(page.getByRole('listbox'));
    await page.evaluate(() => scrollTo(0, 1500));
    await page.locator('#sort').click();
    await wheelPast(page.getByRole('listbox'));
    await page.locator('#download-menu').click();
    await wheelPast(page.getByRole('menu'));
  });

  test('the sort menu offers every order, including the list columns', async ({ page }) => {
    const sort = page.getByRole('combobox', { name: 'Sort' });
    await sort.click();
    await expect(page.getByRole('option')).toHaveCount(12);
    await page.getByRole('option', { name: 'Signal word, most severe first' }).click();
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('thead th.col-signal')).toHaveAttribute('aria-sort', 'descending');
  });

  test('Sort: the label above names the control, and clicking it opens the list', async ({
    page,
  }) => {
    const sort = page.locator('#sort');
    await expect(sort).toHaveAccessibleName('Sort Product name A–Z');
    const label = page.locator('#sort-label');
    const [labelBox, sortBox] = [await label.boundingBox(), await sort.boundingBox()];
    expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(sortBox!.y + 1);
    await label.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(sort).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(sort).toBeFocused();
  });

  test('the Download menu works from the keyboard', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'Download' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveCount(3);
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#export-labels')).toHaveAttribute('data-highlighted', '');
    const download = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    expect((await download).suggestedFilename()).toMatch(/^CPN-label-links-/);
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('terse list headers explain themselves on focus', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.locator('thead th.col-groups [tabindex="0"]').focus();
    await expect(page.locator('.header-tip')).toContainText('resistance-group codes');
    await page.keyboard.press('Escape');
    await expect(page.locator('.header-tip')).toHaveCount(0);
  });
});

test.describe('sticky stack (4a follow-up 4)', () => {
  const rect = (page: Page, sel: string) =>
    page.locator(sel).evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height, left: r.left, right: r.right };
    });

  test('desktop: the tab bar and the search + toolbar row stay pinned', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    for (const view of ['Cards', 'List']) {
      await page.getByRole('radio', { name: view }).click();
      // Mid-page (the List is short; at its end the sidebar's container pushes it up).
      await page.evaluate(() => window.scrollTo(0, 1200));
      await expect(page.locator('.tabs')).toHaveClass(/stuck/);
      await expect(page.locator('.results-head')).toHaveClass(/pinned/);
      const tabs = await rect(page, '.tabs');
      const head = await rect(page, '.results-head');
      const filters = await rect(page, '#filters');
      expect(tabs.top).toBe(0);
      expect(head.top).toBeCloseTo(tabs.bottom, 0);
      // Tab bar + one row of controls + the result-count line.
      expect(head.bottom).toBeLessThanOrEqual(145);
      // The sidebar sits beside the pinned row, level with the search box.
      expect(Math.abs(filters.top - (tabs.bottom + 6))).toBeLessThanOrEqual(2);
      expect(filters.right).toBeLessThanOrEqual(head.left);
      await expect(page.locator('#query')).toBeInViewport();
      await expect(page.locator('#download-menu')).toBeInViewport();
      await expect(page.getByRole('tab', { name: 'Treatment guide' })).toBeInViewport();
      if (view === 'List') {
        // The list's column headers stick just below the pinned stack.
        const th = await rect(page, 'thead th.col-product');
        expect(th.top).toBeCloseTo(head.bottom, 0);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  });

  test('phones: only the tab bar is pinned', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.evaluate(() => window.scrollTo(0, 3000));
    await expect(page.locator('.tabs')).toHaveClass(/stuck/);
    expect((await rect(page, '.tabs')).top).toBe(0);
    await expect(page.locator('.results-head')).not.toHaveClass(/pinned/);
    await expect(page.locator('#query')).not.toBeInViewport();
    await expect(page.locator('#mobile-filter')).toBeInViewport();
  });

  test('focus returns below the pinned header', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    const button = page.locator('.product-name').nth(12);
    await button.click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    const pinned = (await rect(page, '.results-head')).bottom;
    expect((await button.boundingBox())!.y).toBeGreaterThanOrEqual(pinned);
  });
});

test.describe('list view', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('the Cards / List pill switches views and is remembered', async ({ page }) => {
    const pill = page.getByRole('group', { name: 'Results view' });
    await expect(pill.getByRole('radio', { name: 'Cards' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await pill.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.product-row')).toHaveCount(25);
    await expect(page.locator('.product')).toHaveCount(0);
    // Keyboard: arrow keys move between the two radios.
    await pill.getByRole('radio', { name: 'List' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(pill.getByRole('radio', { name: 'Cards' })).toBeFocused();
    await page.reload();
    await page.locator('.product-row').first().waitFor();
    await expect(pill.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
  });

  test('grouped: the List stays a list through the last page', async ({ page }) => {
    // Grouped paging counts listings (a product under each crop), so there are more pages
    // than the ungrouped results fill; the late pages used to fall back to cards.
    await open(page, './?group=crop&view=list&page=999');
    await expect(page.locator('#page-label')).toContainText(/Page (\d+) of \1/);
    await expect(page.locator('.product-row').first()).toBeVisible();
    await expect(page.locator('.product')).toHaveCount(0);
  });

  test('rows show the key facts, open the dialog, and compare', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.locator('#query').fill('100-1508');
    const row = page.locator('.product-row');
    await expect(row).toHaveCount(1);
    for (const text of [
      'Cruisermaxx Vibrance',
      'EPA 100-1508',
      'Thiamethoxam',
      '20.8%',
      'Fungicide',
      'CAUTION',
      'IRAC 4A',
      'Corn',
    ])
      await expect(row).toContainText(text);
    await expect(row.locator('.label-action')).toHaveAttribute('target', '_blank');
    await row.locator('.col-crops').click();
    await expect(page.locator('#dialog-title')).toHaveText('Cruisermaxx Vibrance');
    await page.keyboard.press('Escape');
    // Keyboard path: the name button.
    await row.locator('[data-detail="100-1508"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#dialog-title')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(row.locator('[data-detail="100-1508"]')).toBeFocused();
    await row.locator('[data-select="100-1508"]').check();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('#selected-count')).toHaveText('1 of 4 products selected');
  });

  test('column headers sort, with aria-sort, and stick to the top', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    const header = page.locator('thead th.col-product');
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await header.getByRole('button').click();
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    const names = await page.locator('.row-name').allTextContents();
    expect(names).toEqual([...names].sort((a, b) => b.localeCompare(a)));
    await page.locator('thead th.col-signal button').click();
    await expect(page.locator('thead th.col-signal')).toHaveAttribute('aria-sort', 'descending');
    await expect(page.locator('.row-signal').first()).toHaveText('DANGER');
    expect(
      await page
        .locator('thead th')
        .first()
        .evaluate((e) => getComputedStyle(e).position),
    ).toBe('sticky');
  });

  test('purposes wrap at spaces or slashes, never mid-word', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.locator('#query').fill('Smartstax Pro Enlist');
    const purpose = page.locator('.product-row .row-purpose').first();
    await expect(purpose).toHaveText('Nonviable Microbial/Transgenic Plant');
    expect(await purpose.locator('wbr').count()).toBe(1);
    // Every line break falls at a space or right after "/".
    const breaksMidWord = await purpose.evaluate((el) => {
      const text = el.textContent!;
      const range = document.createRange();
      let lastTop = -1;
      let offset = 0;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.textContent!.length; i++, offset++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const top = Math.round(range.getBoundingClientRect().top);
          if (lastTop >= 0 && top > lastTop) {
            const before = text[offset - 1];
            if (before !== ' ' && before !== '/' && text[offset] !== ' ') return true;
          }
          lastTop = top;
        }
      }
      return false;
    });
    expect(breaksMidWord).toBe(false);
  });

  test('phones: rows stack without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.product-row').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await expect(page.locator('.product-list thead')).toBeHidden();
  });
});

test.describe('comparison', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('select from products, fill the matrix to four, export and print', async ({ page }) => {
    for (const reg of ['100-1648', '7969-441']) {
      await page.locator('#query').fill(reg);
      await page.locator('.comparecheck input').focus();
      await page.keyboard.press('Space');
      await expect(page.locator('.comparecheck input')).toBeChecked();
      await expect(page.locator('.comparecheck input')).toBeFocused();
    }
    await expect(page.locator('#comparebar')).toBeVisible();
    await expect(page.locator('#selected-count')).toHaveText('2 of 4 products selected');
    await page.locator('#compare').click();
    await expect(page.locator('#matrix-title')).toBeFocused();
    await expect(page.locator('#comparebar')).toBeHidden();
    await expect(page.locator('#matrix-body')).toContainText('FRAC fungicide groups');
    await expect(page.locator('#dialog')).toBeHidden();
    // The picker: type, Enter adds the best match (an exact EPA number first); the box
    // clears for the next one and keeps focus.
    for (const reg of ['352-937', '100-1508']) {
      await page.locator('#matrix-search').fill(reg);
      await page.keyboard.press('Enter');
      await expect(page.locator('#matrix-search')).toHaveValue('');
      await expect(page.locator('#matrix-search')).toBeFocused();
    }
    await expect(page.locator('#matrix-count')).toHaveText('4 of 4 products selected');
    await expect(page.locator('#matrix-body .label-action')).toHaveCount(4);
    await expect(page.locator('#matrix-matches')).toHaveText(
      'Four products selected. Remove one to add another.',
    );
    await page.locator('#matrix-search').fill('cruiser');
    await expect(page.locator('#matrix-picker-list [role=option]')).toHaveCount(0);
    await expect(page.locator('.picker-note')).toHaveText(
      'Four products selected. Remove one to add another.',
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('#matrix-search')).toHaveValue('');
    expect(await page.locator('#matrix').innerText()).not.toMatch(/efficacy/i);
    await expect(page.locator('#matrix-body')).toContainText('0.25 fl oz');
    await expect(page.locator('.matrix-table tbody')).toHaveCount(4);
    expect(
      await page.locator('.matrix-table td').evaluateAll((cells) =>
        cells.every((cell) => {
          const ids = (cell.getAttribute('headers') || '').split(' ').filter(Boolean);
          return ids.length === 3 && ids.every((id) => document.getElementById(id));
        }),
      ),
    ).toBe(true);
    await page.locator('#matrix-download').click();
    const csv = await downloadText(page, () => page.locator('#matrix-export').click());
    expect(csv).toContain('First EPA registration date');
    expect(csv).toContain('EPA 352-937');
    expect(csv).not.toMatch(/efficacy/i);

    // Mobile: the page never scrolls sideways; the matrix scrolls internally.
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    expect(
      await page.locator('.matrix-scroll').evaluate((e) => e.scrollWidth > e.clientWidth),
    ).toBe(true);
    await page.setViewportSize({ width: 320, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await page.setViewportSize({ width: 1440, height: 1100 });

    // Print: no clipping; product names stay (the legacy print CSS hides buttons); pest
    // lists expanded during printing only.
    await page.emulateMedia({ media: 'print' });
    expect(
      await page.locator('.matrix-scroll').evaluate((e) => getComputedStyle(e).maxHeight),
    ).toBe('none');
    await expect(page.locator('#matrix-body')).toBeVisible();
    await expect(page.locator('.matrix-table .col-name').first()).toBeVisible();
    await expect(page.locator('.matrix-table .col-remove').first()).toBeHidden();
    await expect(page.locator('.matrix-head')).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => {
      const w = window as unknown as { printedOpen: boolean | null };
      w.printedOpen = null;
      window.print = () => {
        w.printedOpen = [...document.querySelectorAll('#matrix-body details')].every(
          (d) => (d as HTMLDetailsElement).open,
        );
      };
    });
    await page.locator('#matrix-download').click();
    await page.locator('#matrix-print').click();
    expect(
      await page.evaluate(() => (window as unknown as { printedOpen: boolean | null }).printedOpen),
    ).toBe(true);
    expect(await page.locator('#matrix-body details[open]').count()).toBe(0);

    // Removing a column moves focus to the next column's remove button.
    await page.locator('[data-matrix-remove="352-937"]').click();
    await expect(page.locator('#matrix-count')).toHaveText('3 of 4 products selected');
    await expect(page.locator('[data-matrix-remove="100-1508"]')).toBeFocused();
    await page.locator('#matrix-clear').click();
    await expect(page.locator('#matrix-body')).toContainText('Build your side-by-side comparison');
    await expect(page.locator('#matrix-download')).toBeDisabled();
    await expect(page.locator('#matrix-search')).toBeFocused();
  });

  test('a fifth product is refused from the product list', async ({ page }) => {
    for (const reg of ['100-1648', '7969-441', '352-937', '100-1508']) {
      await page.locator('#query').fill(reg);
      await page.locator(`[data-select="${reg}"]`).check();
    }
    await page.locator('#query').fill('42750-75');
    await page.locator('[data-select="42750-75"]').click();
    await expect(page.locator('[data-select="42750-75"]')).not.toBeChecked();
    await expect(page.locator('#toast')).toHaveText(
      'Compare up to four formulations. Remove one to add another.',
    );
  });

  test('the selection is remembered across reloads', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await page.locator('[data-select="100-1508"]').check();
    await page.reload();
    await page.locator('.product').first().waitFor();
    await expect(page.locator('#selected-names')).toHaveText('Cruisermaxx Vibrance');
  });
});

test.describe('comparison matrix (4f)', () => {
  const FOUR = './?tab=matrix&compare=100-1648,352-937,100-1508,7969-441';
  /** Open a matrix link (the products tab, which `open` waits for, is hidden). */
  async function open(page: Page, url: string) {
    await freezeClock(page);
    await serveFixture(page);
    await page.goto(url);
    await page.locator('#matrix-search').waitFor();
    await expect(page.locator('#matrix-count')).not.toHaveText('');
  }

  test('the picker: type to search, keys move, Enter or a click adds', async ({ page }) => {
    await open(page, './?tab=matrix');
    const box = page.locator('#matrix-search');
    await expect(box).toHaveAttribute('role', 'combobox');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await box.fill('cruiser');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    const options = page.locator('#matrix-picker-list [role=option]');
    expect(await options.count()).toBeGreaterThan(2);
    // Names starting with the text come first; the first is highlighted.
    expect((await options.locator('.picker-name').first().innerText()).toLowerCase()).toMatch(
      /^cruiser/,
    );
    const first = await options.nth(0).getAttribute('id');
    await expect(box).toHaveAttribute('aria-activedescendant', first!);
    await page.keyboard.press('ArrowDown');
    const second = await options.nth(1).getAttribute('id');
    await expect(box).toHaveAttribute('aria-activedescendant', second!);
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    const secondId = await options.nth(1).getAttribute('data-pick');
    await page.keyboard.press('Enter');
    await expect(page.locator(`[data-matrix-remove="${secondId}"]`)).toHaveCount(1);
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    // Selected products leave the list; Escape closes, a second Escape clears.
    await box.fill('cruiser');
    await expect(page.locator(`[data-pick="${secondId}"]`)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(box).toHaveValue('cruiser');
    await page.keyboard.press('ArrowDown');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(box).toHaveValue('');
    // No match: a message, nothing to add.
    await box.fill('no-such-product-xyz');
    await expect(page.locator('.picker-note')).toContainText('No products match');
    await page.keyboard.press('Enter');
    await expect(page.locator('#matrix-count')).toHaveText('1 of 4 products selected');
    // A click adds too, and Tab closes the list.
    await box.fill('100-1648');
    await page.locator('[data-pick="100-1648"]').click();
    await expect(page.locator('#matrix-count')).toHaveText('2 of 4 products selected');
    await expect(box).toBeFocused();
    await box.fill('sedaxane');
    await page.keyboard.press('Tab');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
  });

  test('empty state: how to add products and ingredient starting points', async ({ page }) => {
    await open(page, './?tab=matrix');
    await expect(page.locator('#matrix-body')).toContainText('Search above');
    await expect(page.locator('#matrix-note')).toBeHidden();
    const suggestion = page.locator('[data-suggest]').first();
    const name = (await suggestion.getAttribute('data-suggest'))!;
    await suggestion.click();
    await expect(page.locator('#matrix-search')).toBeFocused();
    await expect(page.locator('#matrix-search')).toHaveValue(name);
    await expect(page.locator('#matrix-picker-list [role=option]').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('.matrix-table')).toBeVisible();
    await expect(page.locator('#matrix-note li')).toHaveCount(6);
  });

  test('column headers: the name opens the product; tags open Explore filtered', async ({
    page,
  }) => {
    await open(page, FOUR);
    await expect(page.locator('#matrix-col-100-1648')).toContainText('EPA 100-1648');
    await page.locator('#matrix-col-100-1648 .col-name').click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await expect(page.locator('#dialog-title')).toHaveText(
      fixture.products.find((p) => p.id === '100-1648')!.name,
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('#matrix-col-100-1648 .col-name')).toBeFocused();
    // An ingredient opens its dialog.
    await page.locator('#matrix-body .ingredient-pill').first().click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    // A FRAC code: Explore with just that filter.
    const frac = page.locator(
      '#matrix-body td[headers^="matrix-col-100-1648 "] [data-explore=frac]',
    );
    await expect(frac).toHaveAccessibleName('Explore products with FRAC 7');
    await frac.click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#applied .chip')).toHaveCount(1);
    await expect(page.locator('#applied .chip')).toContainText('FRAC 7');
    await expect(page.locator('#count')).toBeFocused();
  });

  for (const width of [1440, 1024])
    test(`column headers stay under the tab bar while scrolling (${width} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, FOUR);
      const head = page.locator('.matrix-table thead th').nth(1);
      // 1440: the table fits (no sideways scrolling); 1024: it scrolls sideways.
      const sideways = await page
        .locator('.matrix-scroll')
        .evaluate((e) => e.scrollWidth > e.clientWidth);
      expect(sideways).toBe(width < 1100);
      // Only a table that scrolls sideways is a tab stop (arrow keys scroll it).
      if (sideways) await expect(page.locator('.matrix-scroll')).toHaveAttribute('tabindex', '0');
      else await expect(page.locator('.matrix-scroll')).not.toHaveAttribute('tabindex');
      for (const y of [1500, 3000]) {
        await page.evaluate((top) => scrollTo(0, top), y);
        await expect
          .poll(async () => {
            const tabs = await page.locator('.tabs').boundingBox();
            const box = await head.boundingBox();
            return Math.round(box!.y - (tabs!.y + tabs!.height));
          })
          .toBe(0);
      }
      // Focus in the body lands below the pinned header.
      const link = page.locator('#matrix-body td a').last();
      await link.focus();
      const headBox = (await head.boundingBox())!;
      const linkBox = (await link.boundingBox())!;
      expect(linkBox.y).toBeGreaterThanOrEqual(headBox.y + headBox.height - 1);
      // The page itself never scrolls sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });

  test('phones pin only the tab bar: the column headers scroll away', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, FOUR);
    await page.evaluate(() => scrollTo(0, 2500));
    const box = await page.locator('.matrix-table thead th').nth(1).boundingBox();
    expect(box!.y + box!.height).toBeLessThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });
});

test.describe('guides and sources', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('the hero names EPA as the live source and the others as saved references', async ({
    page,
  }) => {
    await expect(page.locator('.hero-bottom')).toContainText(
      'EPA APPRIL data · saved Greenbook & CDMS references',
    );
  });

  test('hero shortcuts focus the product and ingredient searches', async ({ page }) => {
    await expect(page.locator('.hero-art')).toHaveCount(0);
    await page.locator('[data-start="ingredients"]').click();
    await expect(page.locator('#tab-ingredients')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#ingredient-search')).toBeFocused();
    await page.locator('[data-start="products"]').click();
    await expect(page.locator('#query')).toBeFocused();
  });

  test('ingredient guide search', async ({ page }) => {
    await page.locator('#tab-ingredients').click();
    await expect(page.locator('#ingredient-count')).toHaveText(/^\d+ ingredients$/);
    await page.locator('#ingredient-search').fill('metalaxyl');
    expect(await page.locator('#ingredient-grid .ingredient-card').count()).toBeGreaterThan(0);
    await expect(page.locator('#a11y-status')).toContainText('found.');
    await page.locator('#ingredient-grid [data-ingredient]').first().click();
    await expect(page.locator('#dialog-body')).toContainText('catalog product');
  });

  test('treatment guide, its links and the fact sheet', async ({ page }) => {
    await page.locator('#tab-guide').click();
    for (const text of ['Best management practices', 'FRAC Code List 2026', 'EPA signal words'])
      await expect(page.locator('#guide')).toContainText(text);
    for (const term of ['DANGER', 'WARNING', 'CAUTION', 'Not supplied'])
      await expect(page.locator('#guide')).toContainText(term);
    await expect(page.locator('#guide')).toContainText('Keep treated seed out of food');
    const download = page.waitForEvent('download');
    await page.locator('#guide a.guide-action').click();
    const path = await (await download).path();
    expect(readFileSync(path!).subarray(0, 4).toString()).toBe('%PDF');
    await page.locator('#guide [data-tab="ingredients"]').click();
    await expect(page.locator('#tab-ingredients')).toBeFocused();
    await expect(page.locator('#ingredients')).toBeVisible();
  });

  test('abbreviations guide (brought forward) sits in the treatment guide', async ({ page }) => {
    await page.locator('#tab-guide').click();
    await expect(page.locator('#guide #guide-terms h3')).toHaveText('Abbreviations & terms');
    await expect(page.locator('#guide-terms dt')).toHaveCount(23);
    for (const term of ['PPE', 'SDS', 'RUP'])
      await expect(page.locator('#guide-terms dt', { hasText: term })).toHaveCount(1);
  });

  for (const view of ['products', 'ingredients', 'guide', 'data'])
    test(`Print this view prints the ${view} tab with the disclaimer`, async ({ page }) => {
      await page.locator(`#tab-${view}`).click();
      // What is open at the moment of printing (then restored).
      await page.evaluate(() => {
        window.print = () => {
          (window as unknown as { printState: unknown }).printState = {
            openDetails: [...document.querySelectorAll('details')].filter((d) => d.open).length,
          };
        };
      });
      // Products: the Download menu; the other tabs keep a small Print this view button.
      if (view === 'products') {
        await openDownloads(page);
        await page.locator('#print-results').click();
      } else if (view === 'ingredients') {
        await page.locator('#ingredient-download').click();
        await page.locator('#ingredient-print').click();
      } else await page.locator(`#${view} .print-view`).click();
      expect(
        await page.evaluate(() => (window as unknown as { printState: unknown }).printState),
      ).toMatchObject({ openDetails: expect.any(Number) });
      // Restored afterwards: nothing left open that wasn't.
      expect(await page.locator('details[open]').count()).toBe(0);
      // The print layout shows this view's content and hides the controls.
      await page.emulateMedia({ media: 'print' });
      const shown = (sel: string) =>
        page.evaluate((s) => {
          const el = document.querySelector(s);
          return !!el && getComputedStyle(el).display !== 'none';
        }, sel);
      const content = {
        products: '.workspace',
        ingredients: '.ingredient-grid',
        guide: '#guide .doc-body',
        data: '#data .doc-body',
      }[view]!;
      expect(await shown(`#${view}`)).toBe(true);
      expect(await shown(content)).toBe(true);
      expect(await shown('#filters')).toBe(false);
      expect(await shown('footer.disclaimer')).toBe(true);
      expect(
        await shown(
          view === 'products'
            ? '.download'
            : view === 'ingredients'
              ? '#ingredients .download'
              : `#${view} .print-view`,
        ),
      ).toBe(false);
      await page.emulateMedia({ media: 'screen' });
    });

  test('the dialog links to the treatment guide', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await page.locator('.product-name').click();
    await page.locator('#dialog-body [data-tab="guide"]').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('#guide')).toBeVisible();
    await expect(page.locator('#tab-guide')).toBeFocused();
  });

  test('data currency: EPA data date, last change and update history (no check time)', async ({
    page,
  }) => {
    await expect(page.locator('#hero-mode')).toHaveText('EPA data as of Sep 21, 2026');
    // 4a.5: no notice when all is well; details in the hero and the footer (the result
    // count line carries only the count and any grouping note).
    await expect(page.locator('#notice')).toHaveText('');
    await expect(page.locator('#notice')).toHaveClass(/quiet-notice/);
    await expect(page.locator('#products .result-status')).not.toContainText('EPA data as of');
    await expect(page.locator('#catalog-details')).toContainText('EPA workbook loaded');
    await expect(page.locator('#catalog-details')).toContainText('Catalog last changed');
    await expect(page.locator('#catalog-details')).not.toContainText('retrieval');
    await page.locator('#tab-data').click();
    const currency = page.locator('#sources-currency');
    await expect(currency.locator('h3')).toHaveText('Data currency & update history');
    expect(await currency.locator('tbody tr').count()).toBeGreaterThan(0);
    await expect(currency).toContainText('weekly, on Mondays at 6:30 a.m.');
    await expect(page.locator('#data')).not.toContainText('Latest official retrieval');
    await expect(page.locator('#data')).not.toContainText('daily');
    await expect(page.locator('#data')).not.toContainText('State registration');
  });

  test('about, citation and draft disclaimer (brought forward)', async ({ page }) => {
    await page.locator('#tab-data').click();
    await expect(page.locator('#sources-about h3')).toHaveText('About this tool and how to use it');
    await expect(page.locator('#tool-citation')).toContainText('Catalog imported Oct 19, 2026');
    await expect(page.locator('#tool-citation')).toContainText(
      'https://bzbradford.github.io/whats-on-your-seed-v2/',
    );
    await expect(page.locator('footer.disclaimer')).toContainText('Educational reference only.');
    await expect(page.locator('footer.disclaimer')).not.toContainText('not been reviewed');
    await expect(page.locator('#tool-disclaimer-title')).toHaveText(
      'Draft disclaimer & limitation of liability',
    );
    await expect(page.locator('#tool-disclaimer')).toBeVisible();
    await expect(page.locator('#tool-disclaimer')).toContainText('pending CPN legal review');
  });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }) => open(page));

  test('filter drawer, focus and reflow', async ({ page }) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await expect(page.locator('#filters')).toBeHidden();
    await page.locator('#mobile-filter').click();
    await expect(page.locator('#filters')).toBeVisible();
    await expect(page.locator('#mobile-filter')).toHaveText('Hide filters');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await expect(page.locator('#filter-title')).toBeFocused();
    // A filter list opens over the drawer, within the screen; Escape closes just the list.
    await page.locator('#crop').click();
    const list = page.getByRole('listbox', { name: 'Crop' });
    await expect(list).toBeVisible();
    const box = (await page.locator('.multi-content').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await list.getByRole('option', { name: counted('Wheat (seed treatment)') }).click();
    await expect(page.locator('#count')).toHaveText(/^\d+ products$/);
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(page.locator('#filters')).toBeVisible();
    await expect(page.locator('#crop')).toBeFocused();
    await expect(page.locator('#crop')).toHaveText('Wheat');
    await page.locator('#filter-title').focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('#mobile-filter')).toBeFocused();
    await expect(page.locator('#mobile-filter')).toHaveAttribute('aria-expanded', 'false');
    await page.locator('#mobile-filter').click();
    await page.locator('#apply-filters').click();
    await expect(page.locator('#count')).toBeFocused();
    await expect(page.locator('#download-menu')).toBeVisible();
    await expect(page.locator('.crop-text').first()).toBeVisible();
    await expect(page.locator('.product .label-action').first()).toBeVisible();
    await page.setViewportSize({ width: 320, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  });

  for (const width of [390, 320])
    test(`no tab scrolls sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const tab of ['products', 'matrix', 'ingredients', 'guide', 'data']) {
        await page.locator(`#tab-${tab}`).click();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          `${tab} tab page width`,
        ).toBeLessThanOrEqual(width);
      }
    });

  test('respects reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(
      await page
        .locator('.product')
        .first()
        .evaluate((e) => getComputedStyle(e).transitionDuration),
    ).toBe('0s');
  });
});

test.describe('before the catalog loads', () => {
  test('pager is hidden and exports are disabled', async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await freezeClock(page);
    await page.route('**/data/catalog.json', async (route) => {
      await gate;
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(fixtureCatalog()),
      });
    });
    await page.goto('./');
    await expect(page.locator('#notice')).toHaveText('Loading the database…');
    await expect(page.locator('#pager')).toBeHidden();
    await openDownloads(page);
    await expect(page.locator('#export')).toBeDisabled();
    await expect(page.locator('#export-labels')).toBeDisabled();
    await closeMenu(page);
    release();
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(page.locator('#pager')).toBeVisible();
    await openDownloads(page);
    await expect(page.locator('#export')).toBeEnabled();
    await closeMenu(page);
  });
});

test.describe('hero and tabs (4a.4)', () => {
  test('the title is on one line and the step strip is gone', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    await expect(page.locator('.start-strip')).toHaveCount(0);
    const lines = await page.locator('.hero h1').evaluate((h) => {
      const r = document.createRange();
      r.selectNodeContents(h);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    expect(lines).toBe(1);
    expect((await page.locator('.hero').boundingBox())!.height).toBeLessThan(360);
  });

  test('phones: the tabs are one row that scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const tops = await page
      .locator('[role=tab]')
      .evaluateAll(
        (tabs) => new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size,
      );
    expect(tops).toBe(1);
    expect(await page.locator('.tabs').evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    await page.locator('#tab-data').click();
    const box = (await page.locator('#tab-data').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });

  test('?embed shows a slim banner instead of the full hero', async ({ page }) => {
    await open(page, './?embed');
    await expect(page.locator('.hero h1')).toBeVisible();
    await expect(page.locator('.hero p')).toBeHidden();
    await expect(page.locator('.hero-actions')).toBeHidden();
    expect((await page.locator('.hero').boundingBox())!.height).toBeLessThan(90);
  });
});

test.describe('hero', () => {
  for (const width of [1280, 390])
    test(`uses the full width without the removed art (${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const sizes = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect().width;
        const shell = document.querySelector('.hero .shell')!;
        const style = getComputedStyle(shell);
        return {
          inner:
            box('.hero .shell') - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
          copy: box('.hero-copy'),
          h1: box('.hero h1'),
        };
      });
      expect(sizes.copy).toBeCloseTo(sizes.inner, 0);
      expect(sizes.h1).toBeCloseTo(sizes.inner, 0);
    });
});

test('site counts come from the catalog scope, not hard-coded copy', async ({ page }) => {
  const catalog = fixtureCatalog() as ReturnType<typeof fixtureCatalog> & {
    scope: { sites: string[] };
  };
  const used = new Set(catalog.products.flatMap((p) => (p as { sites?: string[] }).sites ?? []));
  catalog.scope.sites = catalog.scope.sites.filter((site) => used.has(site)).slice(0, 13);
  catalog.products = catalog.products.filter((p) =>
    ((p as { sites?: string[] }).sites ?? []).every((s) => catalog.scope.sites.includes(s)),
  );
  await freezeClock(page);
  await serveFixture(page, catalog);
  await page.goto('./');
  await page.locator('.product').first().waitFor();
  await expect(page.locator('.hero-bottom')).toContainText('13 seed-treatment sites');
  await page.getByRole('tab', { name: /Sources/ }).click();
  await expect(page.getByText('All 13 site names are matched exactly')).toBeVisible();
});

test('the full page shows the CPN review banner above the header', async ({ page }) => {
  await open(page);
  const banner = page.locator('#preview-banner');
  await expect(banner).toContainText('Preview for CPN review.');
  const [b, h] = await Promise.all([banner.boundingBox(), page.locator('header').boundingBox()]);
  expect(b!.y + b!.height).toBeLessThanOrEqual(h!.y + 1);
});

test('toolbar controls share one height, bottoms aligned (44 px; 40 px pinned)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  // Same order at every width (and in the page, so focus follows it).
  const ids = ['#query', '#sort', '#group', '#products .view-toggle', '#download-menu'];
  const boxes = () =>
    page.evaluate(
      (sels) =>
        sels.map((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return { h: Math.round(r.height), bottom: Math.round(r.bottom) };
        }),
      ids,
    );
  for (const [scroll, h] of [
    [0, 44],
    [2000, 40],
  ] as const) {
    await page.evaluate((y) => scrollTo(0, y), scroll);
    if (scroll) await expect(page.locator('.results-head')).toHaveClass(/pinned/);
    const b = await boxes();
    expect(b.map((x) => x.h)).toEqual(ids.map(() => h));
    expect(new Set(b.map((x) => x.bottom)).size).toBe(1);
    const xs = await page.evaluate(
      (sels) => sels.map((s) => document.querySelector(s)!.getBoundingClientRect().x),
      ids,
    );
    expect(xs).toEqual([...xs].sort((a, c) => a - c));
  }
});

test('Group by looks like a filter in use when set, with a × that clears it', async ({ page }) => {
  await open(page, './?group=signal');
  await expect(page.locator('#group')).toHaveClass(/active/);
  await expect(page.locator('#group-clear')).toHaveAccessibleName('Clear Group by');
  await page.locator('#group-clear').click();
  await expect(page.locator('#group')).toContainText('None');
  await expect(page.locator('#group')).not.toHaveClass(/active/);
  await expect(page.locator('#group')).toBeFocused();
  await expect(page.locator('#group-clear')).toHaveCount(0);
  await expect(page.locator('#results .group-heading')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('group')).toBeNull();
  // The Sort select has no default-clear: never shaded.
  await expect(page.locator('#sort')).not.toHaveClass(/active/);
});

test('phones (390 px): Sort and Group by share a row, then the view pill and Download', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Group by in use: its × must fit too.
  await open(page, './?group=signal');
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const [sort, group, clear, pill, download] = await Promise.all(
    ['#sort', '#group', '#group-clear', '.results-head .view-toggle', '#download-menu'].map(box),
  );
  const row = (a: { y: number; height: number }, b: { y: number }) =>
    Math.abs(a.y - b.y) < a.height / 2;
  // Sort and Group by: one row, each a fair share of it, not overlapping.
  expect(row(sort, group)).toBe(true);
  expect(sort.x + sort.width).toBeLessThanOrEqual(group.x);
  expect(sort.width).toBeGreaterThan(130);
  expect(group.width + clear.width).toBeGreaterThan(130);
  expect(clear.x + clear.width).toBeLessThanOrEqual(390 - 16 + 1);
  // The pill (left) and Download (right) share the next row.
  expect(pill.y).toBeGreaterThanOrEqual(sort.y + sort.height);
  expect(row(pill, download)).toBe(true);
  expect(pill.x).toBeLessThanOrEqual(sort.x + 1);
  expect(pill.x + pill.width).toBeLessThan(download.x);
  expect(download.x + download.width).toBeCloseTo(group.x + group.width, 0);
});

test('applied filters stay in view in the pinned search row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, './?purpose=fungicide');
  const head = page.locator('.results-head');
  await expect(head.locator('#applied .chip')).toHaveText(['Fungicide×']);
  await page.evaluate(() => scrollTo(0, 3000));
  await expect(head).toHaveClass(/pinned/);
  const chip = head.locator('#applied .chip').first();
  await expect(chip).toBeInViewport();
  const [h, c] = [(await head.boundingBox())!, (await chip.boundingBox())!];
  expect(c.y + c.height).toBeLessThanOrEqual(h.y + h.height);
  // Removing it from the pinned row works and the row closes up.
  await chip.click();
  await expect(page.locator('#applied')).toBeHidden();
});

test('pinning the search row never changes the page height (short list pages)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, './?q=maxim&view=list');
  const state = () =>
    page.evaluate(() => ({
      pinned: document.querySelector('.results-head')!.classList.contains('pinned'),
      height: document.documentElement.scrollHeight,
    }));
  const before = await state();
  expect(before.pinned).toBe(false);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => (await state()).pinned).toBe(true);
  // Within sub-pixel rounding (heights are fractional; scrollHeight is whole pixels).
  expect(Math.abs((await state()).height - before.height)).toBeLessThanOrEqual(1);
});

test.describe('detail dialog', () => {
  test('a click on the backdrop closes it; a click inside does not', async ({ page }) => {
    await open(page);
    await page.locator('.product .ingredient-pill').first().click();
    const dialog = page.locator('#dialog');
    await expect(dialog).toBeVisible();
    // Clicking the title: no focus ring (mouse), dialog stays open.
    await page.locator('#dialog-title').click();
    await expect(dialog).toBeVisible();
    expect(
      await page.locator('#dialog-title').evaluate((el) => getComputedStyle(el).outlineStyle),
    ).toBe('none');
    // Drag from inside to outside: stays open.
    const box = (await dialog.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    // Backdrop click: closes.
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
  });

  test('ingredient pills and the dialog tags show purpose icons, aligned', async ({ page }) => {
    await open(page);
    const pill = page.locator('.product .ingredient-pill').first();
    await expect(pill.locator('svg.icon use')).toHaveAttribute(
      'href',
      /#icon-(fungus|bug|worm|seed|flask)/,
    );
    await pill.click();
    const tags = page.locator('#dialog-body .ingredient-tags > *');
    const [a, b] = [(await tags.nth(0).boundingBox())!, (await tags.nth(1).boundingBox())!];
    expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(1.5);
  });
});

test.describe('clickable tags filter the products', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('cards: a purpose tag toggles its filter, looks pressed, and is announced', async ({
    page,
  }) => {
    // First card with a Fungicide badge.
    const first = page
      .locator('.product', {
        has: page.getByRole('button', { name: 'Filter by Fungicide', exact: true }),
      })
      .first();
    const fungicide = first.getByRole('button', { name: 'Filter by Fungicide', exact: true });
    await expect(fungicide).toHaveAttribute('aria-pressed', 'false');
    await fungicide.click();
    await expect(page.locator('#count')).toHaveText('386 products');
    await expect(page.locator('#applied .chip')).toHaveText(['Fungicide×']);
    await expect(page.locator('#purpose')).toHaveText('Fungicide');
    await expect(page.locator('#a11y-status')).toContainText('386 products');
    // Every Fungicide tag now looks pressed; clicking one again removes the filter.
    const pressed = page.getByRole('button', { name: 'Filter by Fungicide', exact: true });
    await expect(pressed.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(pressed.first()).toHaveAttribute('title', 'Remove the Fungicide filter');
    await pressed.first().click();
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(page.locator('#applied .chip')).toHaveCount(0);
  });

  test('cards: signal word, restricted use, registrant, FRAC code and crop site tags', async ({
    page,
  }) => {
    await page.locator('#query').fill('100-1508');
    const card = page.locator('.product').first();
    await card.getByRole('button', { name: 'Filter by EPA signal: CAUTION' }).click();
    await page.locator('#query').fill('');
    await expect(page.locator('#applied .chip')).toHaveText(['Signal: CAUTION×']);
    await expect(page.locator('#signal')).toHaveText('CAUTION');
    await page.locator('#reset').click();
    await page.locator('#query').fill('100-1508');
    // From the keyboard too (Enter on a focused tag).
    for (const name of ['Syngenta Crop Protection, Llc', 'FRAC 4', 'Soybeans']) {
      await card.getByRole('button', { name: 'Filter by ' + name }).focus();
      await page.keyboard.press('Enter');
      await expect(card.getByRole('button', { name: 'Filter by ' + name })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
    await page.locator('#query').fill('');
    await expect(page.locator('#applied .chip')).toHaveText([
      'Soybeans×',
      'Syngenta Crop Protection, Llc×',
      'FRAC 4×',
    ]);
    await page.locator('#reset').click();
    // Restricted use: only shown (and clickable) when the flag is Yes.
    await pick(page, 'rup', 'Yes');
    const rup = page
      .locator('.product')
      .first()
      .getByRole('button', { name: 'Filter by Restricted-use flag: Yes' });
    await expect(rup).toHaveAttribute('aria-pressed', 'true');
    await rup.click();
    await expect(page.locator('#count')).toHaveText('880 products');
  });

  test('list: tags filter without opening the dialog; a crop family is all its sites', async ({
    page,
  }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.locator('#query').fill('100-1508');
    const row = page.locator('.product-row').first();
    await row.getByRole('button', { name: 'Filter by Corn', exact: true }).click();
    await expect(page.locator('#dialog')).toBeHidden();
    await page.locator('#query').fill('');
    // "Corn" in the List is the crop family: every corn site.
    await expect(page.locator('#applied .chip')).toHaveText(['Corn×', 'Corn (field)×']);
    await expect(page.locator('#crop')).toHaveText('Corn, Corn (field)');
    // Pressed on every row with corn; another click removes the whole family.
    const corn = page
      .locator('.product-row')
      .first()
      .getByRole('button', { name: 'Filter by Corn', exact: true });
    await expect(corn).toHaveAttribute('aria-pressed', 'true');
    await corn.click();
    await expect(page.locator('#applied .chip')).toHaveCount(0);
    await expect(page.locator('#dialog')).toBeHidden();
    // Purpose and signal word cells.
    await page.locator('.product-row').first().locator('.col-signal button').first().click();
    await expect(page.locator('#applied .chip')).toHaveCount(1);
    await expect(page.locator('#applied .chip')).toContainText(/^Signal: /);
    await page.locator('.product-row').first().locator('.col-purpose button').first().click();
    await expect(page.locator('#applied .chip')).toHaveCount(2);
    await expect(page.locator('#dialog')).toBeHidden();
    // The row still opens the dialog elsewhere.
    await page.locator('.product-row').first().locator('.col-ingredients').click();
    await expect(page.locator('#dialog')).toBeVisible();
  });
});

test.describe('filter counts and ingredient links', () => {
  test('options show product counts that follow the other filters', async ({ page }) => {
    await open(page);
    /** The product count an open list shows for an option. */
    const optionCount = async (name: string) => {
      const option = page.getByRole('option', { name: counted(name) });
      return Number((await option.locator('.multi-count').innerText()).replace(/\D/g, ''));
    };
    await page.locator('#crop').click();
    const cornBefore = await optionCount('Corn (seed treatment)');
    expect(cornBefore).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await page.locator('#purpose').click();
    const n = await optionCount('Fungicide');
    await page.getByRole('option', { name: counted('Fungicide') }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('#count')).toHaveText(`${n} products`);
    // The crop counts now count within fungicides.
    await page.locator('#crop').click();
    const cornAfter = await optionCount('Corn (seed treatment)');
    expect(cornAfter).toBeLessThan(cornBefore);
    await page.getByRole('option', { name: counted('Corn (seed treatment)') }).click();
    await expect(page.locator('#count')).toHaveText(`${cornAfter} products`);
  });

  test('an ingredient dialog shows its products in Explore products; Back returns', async ({
    page,
  }) => {
    await open(page);
    await page.locator('.product .ingredient-pill').first().click();
    const heading = page.locator('#dialog-body h3', { hasText: /^Listed in \d+ catalog product/ });
    const n = Number((await heading.innerText()).match(/\d+/)![0]);
    const name = (await page.locator('#dialog-title').innerText()).trim();
    await page.locator('#show-ingredient-products').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('#count')).toHaveText(`${n} product${n === 1 ? '' : 's'}`);
    await expect(page.locator('#count')).toBeFocused();
    await expect(page.locator('#applied .chip').first()).toContainText('Ingredient: ');
    expect(new URL(page.url()).searchParams.get('ai')).toBeTruthy();
    expect(name.length).toBeGreaterThan(0);
    await page.goBack();
    await expect(page.locator('#count')).toHaveText('880 products');
    expect(new URL(page.url()).searchParams.get('ai')).toBeNull();
  });

  test('the ingredient guide links each ingredient to its products', async ({ page }) => {
    await freezeClock(page);
    await serveFixture(page);
    await page.goto('./?tab=ingredients');
    const button = page.locator('.ingredient-products').first();
    const n = Number((await button.innerText()).match(/\d+/)![0]);
    await button.click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#count')).toHaveText(`${n} product${n === 1 ? '' : 's'}`);
    await page.goBack();
    await expect(page.locator('#tab-ingredients')).toHaveAttribute('aria-selected', 'true');
  });
});

test('the CPN badge is the favicon (32 px and a 180 px touch icon)', async ({ page }) => {
  await open(page);
  for (const [rel, size] of [
    ['icon', 32],
    ['apple-touch-icon', 180],
  ] as const) {
    const href = await page.locator(`link[rel="${rel}"]`).getAttribute('href');
    const res = await page.request.get(new URL(href!, page.url()).href);
    expect(res.ok()).toBe(true);
    expect(res.headers()['content-type']).toBe('image/png');
    const png = await res.body();
    expect(png.readUInt32BE(16)).toBe(size); // IHDR width
  }
});

test.describe('embedding', () => {
  test('?embed hides the page header and the preview banner', async ({ page }) => {
    await open(page, './?embed');
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('#preview-banner')).toBeHidden();
    await expect(page.locator('#count')).toHaveText('880 products');
  });

  test('works with storage blocked (cross-origin iframe)', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await page.locator('#query').fill('100-1508');
    await page.locator('[data-select="100-1508"]').check();
    await expect(page.locator('#selected-count')).toHaveText('1 of 4 products selected');
    expect(errors).toEqual([]);
  });

  test('outbound links open in a new tab', async ({ page }) => {
    await open(page);
    const sameTab = await page
      .locator('a[href^="http"]')
      .evaluateAll((links) =>
        links
          .filter((a) => a.getAttribute('target') !== '_blank')
          .map((a) => a.getAttribute('href')),
      );
    expect(sameTab).toEqual([]);
    await expect(page.locator('a.brand')).toHaveAttribute('rel', /noopener/);
  });
});

test('newer supplemental-only labeling is linked next to the full label', async ({ page }) => {
  const catalog = fixtureCatalog();
  const product = catalog.products.find((p) => p.id === labelProduct.id)!;
  const [a, b] = product.registration_number.split('-');
  const url = `https://www3.epa.gov/pesticides/chem_search/ppls/${a.padStart(6, '0')}-${b.padStart(5, '0')}-20260101.pdf`;
  Object.assign(product.safety, {
    supplemental_labels: [{ url, date: '2026-01-01', description: 'Supplemental label: new use' }],
  });
  await freezeClock(page);
  await serveFixture(page, catalog);
  await page.goto('./');
  await page.locator('#query').fill(product.id);
  await expect(page.locator('.product')).toHaveCount(1);
  const card = page.locator('.product .label-supplemental a');
  await expect(card).toHaveAttribute('href', url);
  await expect(card).toContainText('Supplemental labeling');
  await expect(page.locator('.product .label-action')).toHaveAttribute(
    'href',
    product.safety.label_url!,
  );
  await page.locator('.product-name').click();
  await expect(page.locator('#dialog-body .label-panel')).toContainText('acceptance letter');
  const item = page.locator('#dialog-body .label-supplemental-list a');
  await expect(item).toHaveAttribute('href', url);
  await expect(item).toContainText('Supplemental label: new use');
});

test('switching tabs starts at the top of the new tab, not mid-page', async ({ page }) => {
  await open(page);
  // The new tab's content must start just under the tab bar, inside the viewport.
  const gap = (id: string) =>
    page.evaluate((panel) => {
      const tabs = document.querySelector('.tabs')!.getBoundingClientRect();
      const top = document.getElementById(panel)!.getBoundingClientRect().top;
      return { gap: top - tabs.bottom, tabsBottom: tabs.bottom };
    }, id);
  // Click like a person: Playwright's locator.click() first scrolls the target into view,
  // which (with the pinned header's scroll-padding) moves the page and hides the bug.
  const clickTab = async (id: string) => {
    const box = (await page.locator('#tab-' + id).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  // From the hero, a tab switch leaves the scroll position alone.
  await page.evaluate(() => scrollTo(0, 0));
  await clickTab('guide');
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // Deep in the products list → Comparison matrix → scroll a bit → back to products.
  await clickTab('products');
  await page.evaluate(() => scrollTo(0, 4000));
  await clickTab('matrix');
  let g = await gap('matrix');
  expect(g.gap).toBeGreaterThanOrEqual(0);
  expect(g.gap).toBeLessThan(40);
  await page.evaluate(() => scrollBy(0, 200));
  await clickTab('products');
  g = await gap('products');
  expect(g.gap).toBeGreaterThanOrEqual(0);
  expect(g.gap).toBeLessThan(40);
  expect(g.tabsBottom).toBeLessThan(80); // the tab bar is pinned at the top of the window
});

test('?embed (the body scrolls): switching tabs starts at the top of the new tab', async ({
  page,
}) => {
  await open(page, './?embed');
  const body = () => page.evaluate(() => document.body.scrollTop);
  await page.evaluate(() => document.body.scrollTo(0, 4000));
  expect(await body()).toBeGreaterThan(1000);
  const box = (await page.locator('#tab-matrix').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const gap = await page.evaluate(
    () =>
      document.getElementById('matrix')!.getBoundingClientRect().top -
      document.querySelector('.tabs')!.getBoundingClientRect().bottom,
  );
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(40);
});

test.describe('Group by (4i)', () => {
  test('sections with counts, paged as listings; continued headings; Cards and List', async ({
    page,
  }) => {
    await open(page);
    await choose(page, 'group', 'Crop');
    await expect.poll(() => page.evaluate(() => location.search)).toBe('?group=crop');
    const headings = page.locator('#results h3.group-heading');
    await expect(headings.first()).toHaveText(/^Alfalfa\s*\d+ products$/);
    await expect(page.locator('#group-note')).toHaveText(
      /^· [\d,]+ listings: products with several crops appear under each$/,
    );
    await expect(page.locator('#page-label')).toHaveText(/^1–25 of [\d,]+ listings · Page 1 of/);
    // Sections are labelled regions; product names sit one level below their heading
    // (aria-level: the element stays an h3 for the legacy styles).
    const first = page.getByRole('region', { name: /^Alfalfa/ });
    await expect(first.locator('.product h3').first()).toHaveAttribute('aria-level', '4');
    await expect(page.locator('#results .product')).toHaveCount(25);
    // Page 2 starts in the middle of a section: its heading repeats as "(continued)".
    await page.locator('#page-next').click();
    await expect(headings.first()).toHaveText(/^Alfalfa\s\(continued\)\s*\d+ products$/);
    // The List: a heading row per section; Reset keeps the grouping.
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.product-list h3.group-heading').first()).toHaveText(/continued/);
    await page.locator('#query').fill('thiram');
    await page.locator('#reset').click();
    await expect(page.locator('#group')).toHaveText(/Crop/);
    await choose(page, 'group', 'None');
    await expect(page.locator('#group-note')).toHaveCount(0);
    await expect(page.locator('#results h3.group-heading')).toHaveCount(0);
    await expect(page.locator('#page-label')).toHaveText(/^1–25 of 880 · Page 1 of 36$/);
  });

  test('MOA group: FRAC then IRAC with the shared labels; signal word: one listing each', async ({
    page,
  }) => {
    await open(page, './?group=moa');
    await expect(page.locator('#results h3.group-heading').first()).toHaveText(/^FRAC 1 · MBC/);
    await choose(page, 'group', 'Signal word');
    await expect(page.locator('#group-note')).toHaveCount(0);
    await expect(page.locator('#page-label')).toHaveText(/ of 880 · /);
    await expect(page.locator('#results h3.group-heading').first()).toHaveText(/^DANGER/);
  });
});

test.describe('Group by: sticky, navigable headings (4i)', () => {
  const stackBottom = (page: Page) =>
    page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      return (
        parseFloat(css.getPropertyValue('--tabs-h')) + parseFloat(css.getPropertyValue('--head-h'))
      );
    });

  test('the current heading sticks below the pinned head; ↑ / ↓ move between groups across pages', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, './?group=crop');
    const alfalfa = page.locator('#results .group-head').first();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.results-head')).toHaveClass(/pinned/);
    const top = (await alfalfa.boundingBox())!.y;
    expect(Math.abs(top - (await stackBottom(page)))).toBeLessThanOrEqual(1);
    // One tab stop per heading: ↑ is disabled on the first group, ↓ holds the stop.
    const up = alfalfa.getByRole('button', { name: 'Previous group' });
    const down = alfalfa.getByRole('button', { name: /^Next group: Barley$/ });
    await expect(up).toBeDisabled();
    await expect(down).toHaveAttribute('tabindex', '0');
    await expect(page.getByRole('toolbar', { name: 'Groups' }).first()).toBeVisible();
    // Barley starts on a later page: ↓ goes there and focuses its heading below the stack.
    await down.click();
    await expect(page.locator('#page-label')).toHaveText(/Page 4 of/);
    const barley = page.locator('h3.group-heading', { hasText: /^Barley/ });
    await expect(barley).toBeFocused();
    // Its section starts just below the stack (scroll-padding's 1rem).
    const gap = (await barley.boundingBox())!.y - (await stackBottom(page));
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(30);
    // Keyboard: the toolbar's stop, arrows between ↑ and ↓, Enter jumps back.
    const bar = page.locator('#results .group-head', { has: barley }).getByRole('toolbar');
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('button', { name: /^Next group/ })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(bar.getByRole('button', { name: /^Previous group: Alfalfa$/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#page-label')).toHaveText(/Page 1 of/);
    await expect(page.locator('h3.group-heading', { hasText: /^Alfalfa/ })).toBeFocused();
  });

  test('the List: heading rows stick below the column headers', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, './?group=signal&view=list');
    await page.evaluate(() => window.scrollTo(0, 2500));
    const th = (await page.locator('thead th.col-product').boundingBox())!;
    const cells = page.locator('.product-list .group-row > td');
    const tops = await cells.evaluateAll((tds) => tds.map((td) => td.getBoundingClientRect().top));
    expect(tops.some((t) => Math.abs(t - (th.y + th.height)) <= 1)).toBe(true);
  });

  test('phones: headings stick below the tab bar; no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, './?group=crop');
    await page.evaluate(() => window.scrollTo(0, 3000));
    const tabs = (await page.locator('.tabs').boundingBox())!;
    const head = (await page.locator('#results .group-head').first().boundingBox())!;
    expect(Math.abs(head.y - (tabs.y + tabs.height))).toBeLessThanOrEqual(1);
    for (const view of ['List', 'Cards']) {
      await page.getByRole('radio', { name: view }).click();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('shareable links (4b)', () => {
  /** The query string, decoded for readable assertions. */
  const search = (page: Page) => decodeURIComponent(new URL(page.url()).search);

  test('a link reproduces the search, filters, sort, view and page', async ({ page }) => {
    await open(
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
    await expect(page.locator('#applied .chip')).toHaveText([
      'Search: “fludioxonil”×',
      'Corn×',
      'Soybeans×',
      'Fungicide×',
      'Restricted-use flag: No×',
      'Status date: Jan 1, 2015 – Oct 19, 2026×',
    ]);
    await expect(page.locator('.product-row').first()).toBeVisible();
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

  test('invalid values are dropped and the link tidied', async ({ page }) => {
    await open(page, './?crop=moon,wheat&sort=price&page=-1&tab=admin&product=nope&utm=x');
    await expect(page.locator('#crop')).toHaveText('Wheat');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => search(page)).toBe('?utm=x&crop=wheat');
  });

  test('changing filters updates the link without adding history', async ({ page }) => {
    await open(page);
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
    await page.locator('.product-row').first().waitFor();
    await expect(page.locator('#page-label')).toContainText('Page 2');
    await expect(page.locator('#sort')).toContainText('Registrant A–Z');
  });

  test('Back closes a dialog and returns to the previous tab', async ({ page }) => {
    await open(page, './?q=100-1508');
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog-title')).toHaveText('Cruisermaxx Vibrance');
    await expect.poll(() => search(page)).toBe('?q=100-1508&product=100-1508');
    // Moving to an ingredient inside the dialog doesn't add a step.
    await page.locator('#dialog-body [data-ingredient="Sedaxane"]').first().click();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expect.poll(() => search(page)).toBe('?q=100-1508&ingredient=sedaxane');
    await page.goBack();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await expect(page.locator('.product-name')).toBeFocused();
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
    await open(page, './?q=100-1508');
    // History: products, data, products.
    await page.locator('#tab-data').click();
    await page.locator('#tab-products').click();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await page.locator('.product-name').click();
    await expect.poll(() => search(page)).toContain('product=100-1508');
    await page.locator('#close-dialog').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await expect(page.locator('.product-name')).toBeFocused();
    // Escape too.
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?q=100-1508');
    await expect(page.locator('.product-name')).toBeFocused();
    // Back goes to the previous tab; it doesn't reopen the dialog.
    await page.goBack();
    await expect(page.locator('#tab-data')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => search(page)).toBe('?tab=data');
  });

  test('a product link opens its dialog; closing it cleans the link', async ({ page }) => {
    await open(page, './?product=100-1508');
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

  test('a matrix link shows its comparison without replacing the saved one', async ({ page }) => {
    await open(page);
    await page.locator('#query').fill('7969-441');
    await page.locator('[data-select="7969-441"]').check();
    await page.goto('./?tab=matrix&compare=100-1648,352-937');
    await expect(page.locator('#matrix-count')).toHaveText('2 of 4 products selected');
    await expect(page.locator('#matrix-body .label-action')).toHaveCount(2);
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-compare'))).toBe(
      '["7969-441"]',
    );
    // A change of the viewer's own is saved.
    await page.locator('#matrix-search').fill('100-1508');
    await page.keyboard.press('Enter');
    await expect.poll(() => search(page)).toBe('?tab=matrix&compare=100-1648,352-937,100-1508');
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-compare'))).toBe(
      '["100-1648","352-937","100-1508"]',
    );
  });

  test('a link view wins over the remembered one, without replacing it', async ({ page }) => {
    await open(page, './?view=list');
    await expect(page.locator('.product-row')).toHaveCount(25);
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-view'))).toBeNull();
    await page.goto('./');
    await page.locator('.product').first().waitFor();
    await expect(page.locator('.product-row')).toHaveCount(0);
  });

  test('?embed is kept, and nothing is pushed onto the host page history', async ({ page }) => {
    await open(page, './?embed&crop=soybeans');
    await expect(page.locator('#crop')).toHaveText('Soybeans');
    const length = await page.evaluate(() => history.length);
    await page.locator('.product-name').first().click();
    await expect(page.locator('#dialog')).toBeVisible();
    await expect.poll(() => search(page)).toMatch(/^\?embed&crop=soybeans&product=[\w-]+$/);
    await page.keyboard.press('Escape');
    await page.locator('#tab-guide').click();
    await expect.poll(() => search(page)).toBe('?embed&tab=guide');
    expect(await page.evaluate(() => history.length)).toBe(length);
  });
});
