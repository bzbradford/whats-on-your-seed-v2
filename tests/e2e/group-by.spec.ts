// Group by on Explore: sections and paging, sticky headings and their toolbar.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import { expect, test, type Page } from '@playwright/test';
import {
  PINNED,
  choose,
  groupHeadings,
  openApp,
  productCards,
  productRows,
  resultsHead,
  tabBar,
} from './fixture';

test.describe('Group by (4i)', () => {
  test('sections with counts, paged as listings; continued headings; Cards and List', async ({
    page,
  }) => {
    await openApp(page);
    await choose(page, 'group', 'Crop');
    await expect.poll(() => page.evaluate(() => location.search)).toBe('?group=crop');
    const headings = groupHeadings(page.locator('#results'));
    await expect(headings.first()).toHaveText(/^Alfalfa\s*\d+ products$/);
    await expect(page.locator('#group-note')).toHaveText(
      /^· [\d,]+ listings: products with several crops appear under each$/,
    );
    await expect(page.locator('#page-label')).toHaveText(/^1–25 of [\d,]+ listings · Page 1 of/);
    // Sections are labelled regions; product names sit one level below their heading
    // (aria-level: the element stays an h3 for the legacy styles).
    const first = page.getByRole('region', { name: /^Alfalfa/ });
    await expect(productCards(first).locator('h3').first()).toHaveAttribute('aria-level', '4');
    await expect(productCards(page.locator('#results'))).toHaveCount(25);
    // Page 2 starts in the middle of a section: its heading repeats as "(continued)".
    await page.locator('#page-next').click();
    await expect(headings.first()).toHaveText(/^Alfalfa\s\(continued\)\s*\d+ products$/);
    // The List: a heading row per section; Reset keeps the grouping.
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(groupHeadings(page.getByTestId('product-list')).first()).toHaveText(/continued/);
    await page.locator('#query').fill('thiram');
    await page.locator('#reset').click();
    await expect(page.locator('#group')).toHaveText(/Crop/);
    await choose(page, 'group', 'None');
    await expect(page.locator('#group-note')).toHaveCount(0);
    await expect(headings).toHaveCount(0);
    await expect(page.locator('#page-label')).toHaveText(/^1–25 of 880 · Page 1 of 36$/);
  });

  test('MOA group: FRAC then IRAC with the shared labels; signal word: one listing each', async ({
    page,
  }) => {
    await openApp(page, './?group=moa');
    const headings = groupHeadings(page.locator('#results'));
    await expect(headings.first()).toHaveText(/^FRAC 1 · MBC/);
    await choose(page, 'group', 'Signal word');
    await expect(page.locator('#group-note')).toHaveCount(0);
    await expect(page.locator('#page-label')).toHaveText(/ of 880 · /);
    await expect(headings.first()).toHaveText(/^DANGER/);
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
    await openApp(page, './?group=crop');
    const alfalfa = page.locator('#results').getByTestId('group-head').first();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(resultsHead(page)).toHaveClass(PINNED);
    const top = (await alfalfa.boundingBox())!.y;
    expect(Math.abs(top - (await stackBottom(page)))).toBeLessThanOrEqual(1);
    // One tab stop per heading: ↑ is disabled on the first group, ↓ holds the stop.
    const up = alfalfa.getByRole('button', { name: 'Previous group' });
    const down = alfalfa.getByRole('button', { name: /^Next group: Barley$/ });
    await expect(up).toBeDisabled();
    await expect(down).toHaveAttribute('tabindex', '0');
    // Each heading's toolbar is named after its group.
    await expect(alfalfa.getByRole('toolbar')).toHaveAccessibleName('Alfalfa: other groups');
    await expect(page.getByRole('toolbar', { name: 'Groups', exact: true })).toHaveCount(0);
    // Barley starts on a later page: ↓ goes there and focuses its heading below the stack.
    await down.click();
    await expect(page.locator('#page-label')).toHaveText(/Page 4 of/);
    const barley = groupHeadings(page).filter({ hasText: /^Barley/ });
    await expect(barley).toBeFocused();
    // Its section starts just below the stack (scroll-padding's 1rem).
    const gap = (await barley.boundingBox())!.y - (await stackBottom(page));
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(30);
    // Keyboard: the toolbar's stop, arrows between ↑ and ↓, Enter jumps back.
    const bar = page
      .locator('#results')
      .getByTestId('group-head')
      .filter({ has: barley })
      .getByRole('toolbar');
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('button', { name: /^Next group/ })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(bar.getByRole('button', { name: /^Previous group: Alfalfa$/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#page-label')).toHaveText(/Page 1 of/);
    await expect(groupHeadings(page).filter({ hasText: /^Alfalfa/ })).toBeFocused();
  });

  test('the List: heading rows stick below the column headers', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, './?group=signal&view=list');
    await page.evaluate(() => window.scrollTo(0, 2500));
    const th = (await page
      .getByRole('columnheader', { name: 'Product', exact: true })
      .boundingBox())!;
    const cells = page.getByTestId('product-list').getByTestId('group-row').locator(':scope > td');
    const tops = await cells.evaluateAll((tds) => tds.map((td) => td.getBoundingClientRect().top));
    expect(tops.some((t) => Math.abs(t - (th.y + th.height)) <= 1)).toBe(true);
    // ↓ lands the next heading row exactly where it sticks (not the root scroll-padding's
    // 1rem lower), so no strip of the previous section's stuck heading shows above it.
    const heads = page.getByTestId('product-list').getByTestId('group-head');
    await heads
      .first()
      .getByRole('button', { name: /^Next group/ })
      .click();
    await expect(groupHeadings(page).nth(1)).toBeFocused();
    const rowTop = await cells.nth(1).evaluate((td) => td.getBoundingClientRect().top);
    expect(Math.abs(rowTop - (th.y + th.height))).toBeLessThanOrEqual(1);
  });

  test('phones: headings stick below the tab bar; no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, './?group=crop');
    await page.evaluate(() => window.scrollTo(0, 3000));
    const tabs = (await tabBar(page).boundingBox())!;
    const head = (await page.locator('#results').getByTestId('group-head').first().boundingBox())!;
    expect(Math.abs(head.y - (tabs.y + tabs.height))).toBeLessThanOrEqual(1);
    // Phones always show the List (no Cards / List pill).
    await expect(productRows(page).first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
