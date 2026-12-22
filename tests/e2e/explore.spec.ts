// Explore products: results and paging, search and filters, cards and the List, the product
// and ingredient dialogs, label links, exports, and tags that filter.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Catalog } from '../../src/lib/types';
import {
  chips,
  closeMenu,
  counted,
  dialogBody,
  downloadText,
  fixtureCatalog,
  isFocused,
  openApp,
  openDownloads,
  pick,
  productCards,
  productNames,
  productRows,
} from './fixture';

const fixture = fixtureCatalog();
const labelProduct = fixture.products.find((p) => p.safety?.label_url)!;

test.describe('products', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('pages 25 products, each with label access', async ({ page }) => {
    await expect(productCards(page)).toHaveCount(25);
    await expect(productCards(page).getByTestId('label-action')).toHaveCount(25);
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
    expect(await isFocused(page.getByRole('link', { name: 'Skip to database' }))).toBe(true);
    await page.keyboard.press('Enter');
    expect(await isFocused(page.locator('#main'))).toBe(true);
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
    await expect(chips(page)).toHaveText(['Barley×']);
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
    await expect(chips(page)).toHaveText(['Distributor products hidden×']);
    await page.locator('#reset').click();
    await expect(page.locator('#hide-distributors')).not.toBeChecked();
    // Active ingredient: any of the chosen ones.
    await pick(page, 'ingredient-filter', 'Thiram');
    await expect(chips(page)).toHaveText(['Ingredient: Thiram×']);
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
    const rupBadge = (scope: Locator) =>
      scope.getByRole('button', { name: /^Filter by Restricted-use flag/, includeHidden: true });
    await expect(rupBadge(productCards(page).first())).toHaveText('Restricted-use flag: Yes');
    await pick(page, 'rup', 'Yes', 'No');
    await expect(page.locator('#rup')).toHaveText('No');
    await expect(rupBadge(productCards(page))).toHaveCount(0);
    // User decision: no state registration UI.
    await expect(page.locator('#state, #state-status, #state-help, #matrix-state')).toHaveCount(0);
  });

  test('applied filters include search and dates, and each chip removes its filter', async ({
    page,
  }) => {
    // The date range is no longer in the sidebar; a link can still carry it.
    await page.goto('./?q=fludioxonil&rup=no&from=2020-01-01');
    await productCards(page).first().waitFor();
    await expect(chips(page)).toHaveText([
      'Search: “fludioxonil”×',
      'Restricted-use flag: No×',
      'Status date: Jan 1, 2020 – Oct 19, 2026×',
    ]);
    const before = await page.locator('#count').textContent();
    await page.getByRole('button', { name: 'Remove filter: Search: “fludioxonil”' }).click();
    await expect(page.locator('#query')).toHaveValue('');
    await expect(page.locator('#count')).not.toHaveText(before!);
    await expect(chips(page).first()).toBeFocused();
    await page.getByRole('button', { name: /Remove filter: Status date/ }).click();
    expect(new URL(page.url()).searchParams.get('from')).toBeNull();
    await page.getByRole('button', { name: /Remove filter: Restricted-use/ }).click();
    await expect(chips(page)).toHaveCount(0);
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
    const card = productCards(page);
    await expect(card.getByTestId('resistance-groups')).toHaveText('FRAC 4, 7, 12 · IRAC 4A');
    await expect(card).not.toContainText('reviewed FRAC/IRAC assignment');
    await expect(card).not.toContainText('No reviewed assignment');
    await expect(card.getByText(/· EPA status date /)).toBeVisible();
    await page.locator('#query').fill('5905-491-38167');
    await expect(card.getByTestId('resistance-groups')).toHaveCount(0);
    await productNames(page).click();
    await expect(page.locator('#dialog-body')).toContainText('Ingredients missing; groups unknown');
    await page.keyboard.press('Escape');
  });

  test('cards show at most three of a long ingredient list, plus a count', async ({ page }) => {
    // Many stacked Bt-trait products list more than four ingredients.
    /** The "+N more" button of a card with more ingredients than it shows. */
    const moreButton = (scope: Page | Locator) =>
      scope.getByRole('button', { name: /^\+\d+ more ingredients/, includeHidden: true });
    const card = productCards(page)
      .filter({ has: moreButton(page) })
      .first();
    await expect(card.locator('[data-ingredient]')).toHaveCount(3);
    const more = moreButton(card);
    const extra = Number((await more.textContent())!.match(/\d+/)![0]);
    await more.click();
    await expect(page.locator('#dialog-body table tbody tr')).toHaveCount(3 + extra);
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
    await page.locator('#query').fill('100-1508');
    await expect(productCards(page).locator('[data-ingredient]')).toHaveCount(4);
    await expect(moreButton(productCards(page))).toHaveCount(0);
  });

  test('records without ingredients carry their own flag, in both views', async ({ page }) => {
    await page.locator('#query').fill('5905-491-38167');
    await expect(productCards(page).getByTestId('record-flag')).toHaveText('Ingredients missing');
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(productRows(page).getByTestId('record-flag')).toBeVisible();
    await page.locator('#query').fill('100-1508');
    await expect(page.getByTestId('record-flag')).toHaveCount(0);
  });

  test('label links: exact EPA PDF and distributor lookup', async ({ page, context }) => {
    await page.locator('#query').fill(labelProduct.id);
    const link = productCards(page).getByTestId('label-action');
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
    await expect(link).toContainText('Find product label');
    // The per-product note is in the dialog; the cards share one explanation.
    await expect(productCards(page)).not.toContainText('No direct distributor PDF');
    // Explained once, in the footer (no disclosure).
    await expect(page.getByRole('contentinfo').locator('#label-help')).toContainText(
      'acceptance letter',
    );
    await expect(page.locator('#label-links-title')).toHaveText('About label links');
    await productNames(page).click();
    await expect(dialogBody(page).getByTestId('label-panel')).toContainText('5905-491-38167');
    await expect(dialogBody(page).getByTestId('label-panel')).toContainText(
      'No direct distributor PDF',
    );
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
    await expect(productCards(page)).toHaveCount(1);
    await productNames(page).click();
    await expect(page.locator('#dialog-body')).toContainText('Metalaxyl-M');
    await expect(page.locator('#dialog-body')).toContainText('Workbook created');
    await expect(
      dialogBody(page).getByTestId('label-panel').getByTestId('label-action'),
    ).toBeVisible();
    await expect(page.locator('#dialog-title')).toBeFocused();
    await expect(page.locator('#dialog-note')).toHaveText(
      'EPA workbook created Sep 21, 2026. Follow the current product label.',
    );
    await expect(dialogBody(page).getByTestId('safety-panel')).toContainText(
      'Exact registration match',
    );
    await page.keyboard.press('Tab');
    await expect(page.locator('#close-dialog')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(productNames(page)).toBeFocused();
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
    await openApp(page, './', { catalog: c, ready: false });
    for (const [p, shown] of [
      [corrected, 2],
      [plain, 0],
    ] as const) {
      await page.locator('#query').fill(p.id);
      await expect(productCards(page)).toHaveCount(1);
      await productNames(page).click();
      await expect(page.locator('#dialog-title')).toHaveText(p.name);
      const rows = dialogBody(page).getByTestId('epa-spelling');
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
    await openApp(page, './', { catalog: c, ready: false });
    await page.locator('#query').fill(dp.id);
    await productNames(page).first().click();
    const body = page.locator('#dialog-body');
    await expect(body).toContainText(
      /Technology \(EPA pesticide type\)\s*Plant-Incorp\. Protectant/,
    );
    await expect(body.getByTestId('epa-type')).toContainText('Biochemical');
    await expect(body.getByTestId('epa-type')).toContainText(
      `its base registration’s (EPA ${dp.base_registration})`,
    );
    await page.keyboard.press('Escape');
    await page.locator('#query').fill(plain.id);
    await productNames(page).first().click();
    await expect(body).toContainText(
      new RegExp('Technology \\(EPA pesticide type\\)\\s*' + plain.pesticide_type),
    );
    await expect(body.getByTestId('epa-type')).toHaveCount(0);
  });

  test('ingredient dialog links to products', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    const pill = productCards(page).locator('[data-ingredient="Sedaxane"]');
    await pill.click();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expect(page.locator('#dialog-body')).toContainText('catalog product');
    await page.locator('#dialog-body [data-detail="100-1508"]').click();
    await expect(page.locator('#dialog-title')).toHaveText('Cruisermaxx Vibrance');
    await page.locator('#close-dialog').click();
    await expect(pill).toBeFocused();
  });

  test('disclosures for missing formulations and signal words', async ({ page }) => {
    await page.locator('#query').fill('5905-491-38167');
    await productNames(page).click();
    await expect(page.locator('#dialog-body')).toContainText(
      'exclusion cannot be independently confirmed',
    );
    await expect(page.locator('#dialog-body')).toContainText('EPA signal: Not supplied');
    // A distributor never gets the workbook-file link or its "exact match" claim.
    await expect(dialogBody(page).getByTestId('safety-panel')).not.toContainText(
      'Exact registration match',
    );
    await page.keyboard.press('Escape');
  });
});

test.describe('list view', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('the Cards / List pill switches views and is remembered', async ({ page }) => {
    const pill = page.getByRole('group', { name: 'Results view' });
    await expect(pill.getByRole('radio', { name: 'Cards' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await pill.getByRole('radio', { name: 'List' }).click();
    await expect(productRows(page)).toHaveCount(25);
    await expect(productCards(page)).toHaveCount(0);
    // Clicking the chosen view again keeps it chosen (it used to toggle off).
    await pill.getByRole('radio', { name: 'List' }).click();
    await expect(pill.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
    await expect(pill.getByRole('radio', { name: 'List' })).toHaveAttribute('data-state', 'on');
    await expect(productRows(page)).toHaveCount(25);
    // Keyboard: arrow keys move between the two radios.
    await pill.getByRole('radio', { name: 'List' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(pill.getByRole('radio', { name: 'Cards' })).toBeFocused();
    await page.reload();
    await productRows(page).first().waitFor();
    await expect(pill.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
  });

  test('grouped: the List stays a list through the last page', async ({ page }) => {
    // Grouped paging counts listings (a product under each crop), so there are more pages
    // than the ungrouped results fill; the late pages used to fall back to cards.
    await openApp(page, './?group=crop&view=list&page=999');
    await expect(page.locator('#page-label')).toContainText(/Page (\d+) of \1/);
    await expect(productRows(page).first()).toBeVisible();
    await expect(productCards(page)).toHaveCount(0);
  });

  test('rows show the key facts, open the dialog, and compare', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.locator('#query').fill('100-1508');
    const row = productRows(page);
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
    await expect(row.getByTestId('label-action')).toHaveAttribute('target', '_blank');
    await row.getByTestId('crops').click();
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
    const header = page.getByRole('columnheader', { name: 'Product', exact: true });
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await header.getByRole('button').click();
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    const names = await productNames(productRows(page)).allTextContents();
    expect(names).toEqual([...names].sort((a, b) => b.localeCompare(a)));
    const signal = page.getByRole('columnheader', { name: 'Signal / RUP' });
    await signal.getByRole('button').click();
    await expect(signal).toHaveAttribute('aria-sort', 'descending');
    await expect(productRows(page).getByTestId('signal-word').first()).toHaveText('DANGER');
    expect(await header.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
  });

  test('purposes wrap at spaces or slashes, never mid-word', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.locator('#query').fill('Smartstax Pro Enlist');
    const purpose = productRows(page).getByTestId('purpose').first();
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

  test('phones: always the List, as compact cards, with no Cards / List pill', async ({ page }) => {
    // A saved or linked Cards view doesn't apply on a phone, and isn't overwritten.
    await openApp(page, './?view=cards');
    await expect(productCards(page).first()).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(productRows(page).first()).toBeVisible();
    await expect(productCards(page)).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Results view' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await expect(page.getByTestId('product-list').locator('thead')).toBeHidden();
    // The Ingredient guide too.
    await page.locator('#tab-ingredients').click();
    await expect(page.getByTestId('ingredient-list')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Ingredient guide view' })).toHaveCount(0);
    // Back on a wider screen, the chosen view returns.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('#tab-products').click();
    await expect(productCards(page).first()).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Cards' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});

test.describe('clickable tags filter the products', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('cards: a purpose tag toggles its filter, looks pressed, and is announced', async ({
    page,
  }) => {
    // First card with a Fungicide badge.
    const first = productCards(page)
      .filter({ has: page.getByRole('button', { name: 'Filter by Fungicide', exact: true }) })
      .first();
    const fungicide = first.getByRole('button', { name: 'Filter by Fungicide', exact: true });
    await expect(fungicide).toHaveAttribute('aria-pressed', 'false');
    await fungicide.click();
    await expect(page.locator('#count')).toHaveText('386 products');
    await expect(chips(page)).toHaveText(['Fungicide×']);
    await expect(page.locator('#purpose')).toHaveText('Fungicide');
    await expect(page.locator('#a11y-status')).toContainText('386 products');
    // Every Fungicide tag now looks pressed; clicking one again removes the filter.
    const pressed = page.getByRole('button', { name: 'Filter by Fungicide', exact: true });
    await expect(pressed.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(pressed.first()).toHaveAttribute('title', 'Remove the Fungicide filter');
    await pressed.first().click();
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(chips(page)).toHaveCount(0);
  });

  test('cards: signal word, restricted use, registrant, FRAC code and crop site tags', async ({
    page,
  }) => {
    await page.locator('#query').fill('100-1508');
    const card = productCards(page).first();
    await card.getByRole('button', { name: 'Filter by EPA signal: CAUTION' }).click();
    await page.locator('#query').fill('');
    await expect(chips(page)).toHaveText(['Signal: CAUTION×']);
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
    await expect(chips(page)).toHaveText([
      'Soybeans×',
      'Syngenta Crop Protection, Llc×',
      'FRAC 4×',
    ]);
    await page.locator('#reset').click();
    // Restricted use: only shown (and clickable) when the flag is Yes.
    await pick(page, 'rup', 'Yes');
    const rup = productCards(page)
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
    const row = productRows(page).first();
    await row.getByRole('button', { name: 'Filter by Corn', exact: true }).click();
    await expect(page.locator('#dialog')).toBeHidden();
    await page.locator('#query').fill('');
    // "Corn" in the List is the crop family: every corn site.
    await expect(chips(page)).toHaveText(['Corn×', 'Corn (field)×']);
    await expect(page.locator('#crop')).toHaveText('Corn, Corn (field)');
    // Pressed on every row with corn; another click removes the whole family.
    const corn = productRows(page)
      .first()
      .getByRole('button', { name: 'Filter by Corn', exact: true });
    await expect(corn).toHaveAttribute('aria-pressed', 'true');
    await corn.click();
    await expect(chips(page)).toHaveCount(0);
    await expect(page.locator('#dialog')).toBeHidden();
    // Purpose and signal word cells.
    await productRows(page).first().getByTestId('signal-word').getByRole('button').click();
    await expect(chips(page)).toHaveCount(1);
    await expect(chips(page)).toContainText(/^Signal: /);
    await productRows(page).first().getByTestId('purpose').first().getByRole('button').click();
    await expect(chips(page)).toHaveCount(2);
    await expect(page.locator('#dialog')).toBeHidden();
    // The row still opens the dialog elsewhere.
    await productRows(page).first().getByTestId('ingredients').click();
    await expect(page.locator('#dialog')).toBeVisible();
  });
});

test.describe('filter counts and ingredient links', () => {
  test('options show product counts that follow the other filters', async ({ page }) => {
    await openApp(page);
    /** The product count an open list shows for an option. */
    const optionCount = async (name: string) => {
      const option = page.getByRole('option', { name: counted(name) });
      return Number((await option.getByTestId('option-count').innerText()).replace(/\D/g, ''));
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
    await openApp(page);
    await productCards(page).locator('[data-ingredient]').first().click();
    const heading = page.locator('#dialog-body h3', { hasText: /^Listed in \d+ catalog product/ });
    const n = Number((await heading.innerText()).match(/\d+/)![0]);
    const name = (await page.locator('#dialog-title').innerText()).trim();
    await page.locator('#show-ingredient-products').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('#count')).toHaveText(`${n} product${n === 1 ? '' : 's'}`);
    await expect(page.locator('#count')).toBeFocused();
    await expect(chips(page).first()).toContainText('Ingredient: ');
    expect(new URL(page.url()).searchParams.get('ai')).toBeTruthy();
    expect(name.length).toBeGreaterThan(0);
    await page.goBack();
    await expect(page.locator('#count')).toHaveText('880 products');
    expect(new URL(page.url()).searchParams.get('ai')).toBeNull();
  });

  test('the ingredient guide links each ingredient to its products', async ({ page }) => {
    await openApp(page, './?tab=ingredients', { ready: false });
    const button = page.getByTestId('show-products').first();
    const n = Number((await button.innerText()).match(/\d+/)![0]);
    await button.click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#count')).toHaveText(`${n} product${n === 1 ? '' : 's'}`);
    await page.goBack();
    await expect(page.locator('#tab-ingredients')).toHaveAttribute('aria-selected', 'true');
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
  await openApp(page, './', { catalog, ready: false });
  await page.locator('#query').fill(product.id);
  await expect(productCards(page)).toHaveCount(1);
  const card = productCards(page).getByTestId('supplemental-label').getByRole('link');
  await expect(card).toHaveAttribute('href', url);
  await expect(card).toContainText('Supplemental labeling');
  await expect(productCards(page).getByTestId('label-action')).toHaveAttribute(
    'href',
    product.safety.label_url!,
  );
  await productNames(page).click();
  await expect(dialogBody(page).getByTestId('label-panel')).toContainText('acceptance letter');
  const item = dialogBody(page).getByTestId('supplemental-labels').getByRole('link');
  await expect(item).toHaveAttribute('href', url);
  await expect(item).toContainText('Supplemental label: new use');
});
