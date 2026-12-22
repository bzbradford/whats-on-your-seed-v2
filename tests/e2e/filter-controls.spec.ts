// The controls around Explore's results: the filter sidebar and its phone panel, the
// multi-selects, Sort and Download menus, by pointer, keyboard and screen reader.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import { expect, test, type Page } from '@playwright/test';
import { chips, counted, download, openApp, productRows, resultsHead, tabBar } from './fixture';

test.describe('filters stay at hand', () => {
  test('desktop: the sidebar stays in view while scrolling the results', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => window.scrollTo(0, 4000));
    // It pins beside the search + toolbar row (which spans only the results column),
    // level with the search box, just under the pinned tab bar.
    const box = (await page.locator('#filters').boundingBox())!;
    const head = (await resultsHead(page).boundingBox())!;
    const tabs = (await tabBar(page).boundingBox())!;
    expect(Math.abs(box.y - (tabs.y + tabs.height + 6))).toBeLessThanOrEqual(2);
    expect(box.y).toBeLessThan(head.y + head.height);
    expect(box.x + box.width).toBeLessThanOrEqual(head.x);
    expect(await page.locator('#filters').evaluate((e) => getComputedStyle(e).position)).toBe(
      'sticky',
    );
  });

  test('phones: the Filters button in the toolbar opens the filters under the toolbar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, './?crop=corn&purpose=fungicide&frac=4');
    const button = page.locator('#mobile-filter');
    // The badge counts filters in use: crop, purpose and FRAC group.
    await expect(button).toHaveText(/^Filters\s*3\s*\(3 in use\)$/);
    await expect(page.locator('#filters')).toBeHidden();
    await button.click();
    await expect(page.locator('#filters')).toBeVisible();
    await expect(page.locator('#filter-title')).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    // Under the toolbar, above the applied chips and the count.
    const [b, panel, chips, count] = await Promise.all(
      ['#mobile-filter', '#filters', '#applied', '#count'].map(
        async (sel) => (await page.locator(sel).boundingBox())!,
      ),
    );
    expect(panel.y).toBeGreaterThanOrEqual(b.y + b.height);
    expect(chips.y).toBeGreaterThanOrEqual(panel.y + panel.height);
    expect(count.y).toBeGreaterThan(chips.y);
    // On desktop the sidebar is back and the button is gone.
    await page.setViewportSize({ width: 1280, height: 844 });
    await expect(button).toHaveCount(0);
    await expect(page.getByTestId('workspace').locator(':scope > #filters')).toBeVisible();
  });
});

test.describe('filter controls: keyboard and screen readers', () => {
  test.beforeEach(async ({ page }) => openApp(page));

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
    await expect(chips(page)).toHaveText([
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
    await expect(page.locator('#filters').getByTestId('filter-popup')).toHaveCount(0);
    await expect(page.getByTestId('filter-popup')).toBeVisible();
    await page.keyboard.type('corn');
    await expect(list.getByRole('option')).toHaveCount(2);
    // The first match is highlighted as you type.
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(page.locator('#crop')).toHaveText('Corn, Corn (field)');
    await expect(chips(page)).toHaveText(['Corn×', 'Corn (field)×']);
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
      for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 2400);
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
    await expect(page.getByRole('columnheader', { name: 'Signal / RUP' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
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
    const file = await download(page, () => page.keyboard.press('Enter'));
    expect(file.name).toMatch(/^CPN-label-links-/);
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('terse list headers explain themselves on focus', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.getByRole('columnheader', { name: 'FRAC / IRAC' }).locator('[tabindex="0"]').focus();
    await expect(page.getByTestId('header-tip')).toContainText('resistance-group codes');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('header-tip')).toHaveCount(0);
  });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }) => openApp(page));

  test('filter drawer, focus and reflow', async ({ page }) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await expect(page.locator('#filters')).toBeHidden();
    await page.locator('#mobile-filter').click();
    await expect(page.locator('#filters')).toBeVisible();
    await expect(page.locator('#mobile-filter')).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await expect(page.locator('#filter-title')).toBeFocused();
    // A filter list opens over the drawer, within the screen; Escape closes just the list.
    await page.locator('#crop').click();
    const list = page.getByRole('listbox', { name: 'Crop' });
    await expect(list).toBeVisible();
    const box = (await page.getByTestId('filter-popup').boundingBox())!;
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
    // Phones show the List as compact cards: crops and the label link on each.
    await expect(productRows(page).getByTestId('crops').first()).toBeVisible();
    await expect(productRows(page).getByTestId('label-action').first()).toBeVisible();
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
      await page.locator('#mobile-filter').evaluate((e) => getComputedStyle(e).transitionDuration),
    ).toBe('0s');
  });
});
