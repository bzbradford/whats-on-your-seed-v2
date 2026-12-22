// The comparison: choosing products, the compare tray, the matrix tab and its picker.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import { expect, test, type Page } from '@playwright/test';
import {
  chips,
  compareBox,
  downloadText,
  fixtureCatalog,
  matrixScroller,
  matrixTable,
  openApp,
  productCards,
  tabBar,
} from './fixture';

const fixture = fixtureCatalog();

test.describe('comparison', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('select from products, then fill the matrix to four with the picker', async ({ page }) => {
    for (const reg of ['100-1648', '7969-441']) {
      await page.locator('#query').fill(reg);
      await compareBox(page).focus();
      await page.keyboard.press('Space');
      await expect(compareBox(page)).toBeChecked();
      await expect(compareBox(page)).toBeFocused();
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
    await expect(page.locator('#matrix-body').getByTestId('label-action')).toHaveCount(4);
    await expect(page.locator('#matrix-matches')).toHaveText(
      'Four products selected. Remove one to add another.',
    );
    await page.locator('#matrix-search').fill('cruiser');
    await expect(page.locator('#matrix-picker-list [role=option]')).toHaveCount(0);
    await expect(page.getByTestId('picker-note')).toHaveText(
      'Four products selected. Remove one to add another.',
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('#matrix-search')).toHaveValue('');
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
    await productCards(page).first().waitFor();
    await expect(page.locator('#selected-names')).toHaveText('Cruisermaxx Vibrance');
  });
});

test.describe('comparison matrix', () => {
  const FOUR = './?tab=matrix&compare=100-1648,352-937,100-1508,7969-441';
  /** Open a matrix link (the products tab, which `openApp` waits for, is hidden). */
  const openMatrix = (page: Page, url: string) =>
    openApp(page, url, {
      ready: async () => {
        await page.locator('#matrix-search').waitFor();
        await expect(page.locator('#matrix-count')).not.toHaveText('');
      },
    });

  test('four products: every cell names its headers; CSV; fits phones; prints whole', async ({
    page,
  }) => {
    await openMatrix(page, FOUR);
    expect(await page.locator('#matrix').innerText()).not.toMatch(/efficacy/i);
    await expect(page.locator('#matrix-body')).toContainText('0.25 fl oz');
    await expect(matrixTable(page).locator('tbody')).toHaveCount(4);
    expect(
      await matrixTable(page)
        .locator('td')
        .evaluateAll((cells) =>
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
    expect(await matrixScroller(page).evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    await page.setViewportSize({ width: 320, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await page.setViewportSize({ width: 1440, height: 1100 });

    // Print: no clipping; product names stay (the legacy print CSS hides buttons); pest
    // lists expanded during printing only.
    await page.emulateMedia({ media: 'print' });
    expect(await matrixScroller(page).evaluate((e) => getComputedStyle(e).maxHeight)).toBe('none');
    await expect(page.locator('#matrix-body')).toBeVisible();
    // Each product column header: the name (opens the product), then a remove button.
    await expect(matrixTable(page).locator('th [data-detail]').first()).toBeVisible();
    await expect(matrixTable(page).locator('[data-matrix-remove]').first()).toBeHidden();
    await expect(page.getByTestId('matrix-head')).toBeHidden();
    const lists = page.locator('#matrix-body details');
    const open = page.locator('#matrix-body details[open]');
    const total = await lists.count();
    expect(total).toBeGreaterThan(1);
    await expect(open).toHaveCount(total);
    await page.emulateMedia({ media: 'screen' });
    await expect(open).toHaveCount(0);
    // The browser's print events (Ctrl+P, our menu) too; a list the viewer opened stays open.
    await lists.first().locator('summary').click();
    await expect(open).toHaveCount(1);
    await page.evaluate(() => {
      const w = window as unknown as { printedOpen: number };
      window.print = () => {
        window.dispatchEvent(new Event('beforeprint'));
        w.printedOpen = document.querySelectorAll('#matrix-body details[open]').length;
        window.dispatchEvent(new Event('afterprint'));
      };
    });
    await page.locator('#matrix-download').click();
    await page.locator('#matrix-print').click();
    expect(
      await page.evaluate(() => (window as unknown as { printedOpen: number }).printedOpen),
    ).toBe(total);
    await expect(open).toHaveCount(1);
    await expect(lists.first()).toHaveAttribute('open');
  });

  test('removing columns and clearing keep the focus and disable the downloads', async ({
    page,
  }) => {
    await openMatrix(page, FOUR);
    // Removing a column moves focus to the next column's remove button.
    await page.locator('[data-matrix-remove="352-937"]').click();
    await expect(page.locator('#matrix-count')).toHaveText('3 of 4 products selected');
    await expect(page.locator('[data-matrix-remove="100-1508"]')).toBeFocused();
    await page.locator('#matrix-clear').click();
    await expect(page.locator('#matrix-body')).toContainText('Build your side-by-side comparison');
    await expect(page.locator('#matrix-search')).toBeFocused();
    // No products: the Download button stays reachable; its items are disabled.
    await expect(page.locator('#matrix-download')).toBeEnabled();
    await page.locator('#matrix-download').click();
    await expect(page.locator('#matrix-export')).toBeDisabled();
    await expect(page.locator('#matrix-print')).toBeDisabled();
    await page.keyboard.press('Escape');
  });

  test('the picker: type to search, keys move, Enter or a click adds', async ({ page }) => {
    await openMatrix(page, './?tab=matrix');
    const box = page.locator('#matrix-search');
    await expect(box).toHaveAttribute('role', 'combobox');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await box.fill('cruiser');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    const options = page.locator('#matrix-picker-list [role=option]');
    expect(await options.count()).toBeGreaterThan(2);
    // Names starting with the text come first; the first is highlighted.
    // An option reads: name, registrant and EPA number, ingredients.
    expect((await options.first().innerText()).toLowerCase()).toMatch(/^cruiser/);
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
    await expect(page.getByTestId('picker-note')).toContainText('No products match');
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
    await openMatrix(page, './?tab=matrix');
    await expect(page.locator('#matrix-body')).toContainText('Search above');
    await expect(page.locator('#matrix-note')).toBeHidden();
    const suggestion = page.locator('[data-suggest]').first();
    const name = (await suggestion.getAttribute('data-suggest'))!;
    await suggestion.click();
    await expect(page.locator('#matrix-search')).toBeFocused();
    await expect(page.locator('#matrix-search')).toHaveValue(name);
    await expect(page.locator('#matrix-picker-list [role=option]').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(matrixTable(page)).toBeVisible();
    await expect(page.locator('#matrix-note li')).toHaveCount(6);
  });

  test('column headers: the name opens the product; tags open Explore filtered', async ({
    page,
  }) => {
    await openMatrix(page, FOUR);
    await expect(page.locator('#matrix-col-100-1648')).toContainText('EPA 100-1648');
    const name = fixture.products.find((p) => p.id === '100-1648')!.name;
    const nameButton = page
      .locator('#matrix-col-100-1648')
      .getByRole('button', { name, exact: true });
    await nameButton.click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await expect(page.locator('#dialog-title')).toHaveText(name);
    await page.keyboard.press('Escape');
    await expect(nameButton).toBeFocused();
    // An ingredient opens its dialog.
    await page.locator('#matrix-body [data-ingredient]').first().click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    // A FRAC code: Explore with just that filter.
    const frac = page.locator(
      '#matrix-body td[headers^="matrix-col-100-1648 "] [data-explore=frac]',
    );
    await expect(frac).toHaveAccessibleName('Explore products with FRAC 7');
    await frac.click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(chips(page)).toHaveCount(1);
    await expect(chips(page)).toContainText('FRAC 7');
    await expect(page.locator('#count')).toBeFocused();
  });

  for (const width of [1440, 1024])
    test(`column headers stay under the tab bar while scrolling (${width} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openMatrix(page, FOUR);
      const head = matrixTable(page).getByRole('columnheader').nth(1);
      // 1440: the table fits (no sideways scrolling); 1024: it scrolls sideways.
      const sideways = await matrixScroller(page).evaluate((e) => e.scrollWidth > e.clientWidth);
      expect(sideways).toBe(width < 1100);
      // Only a table that scrolls sideways is a tab stop (arrow keys scroll it).
      if (sideways) await expect(matrixScroller(page)).toHaveAttribute('tabindex', '0');
      else await expect(matrixScroller(page)).not.toHaveAttribute('tabindex');
      for (const y of [1500, 3000]) {
        await page.evaluate((top) => scrollTo(0, top), y);
        await expect
          .poll(async () => {
            const tabs = await tabBar(page).boundingBox();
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
    await openMatrix(page, FOUR);
    await page.evaluate(() => scrollTo(0, 2500));
    const box = await matrixTable(page).getByRole('columnheader').nth(1).boundingBox();
    expect(box!.y + box!.height).toBeLessThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });
});
