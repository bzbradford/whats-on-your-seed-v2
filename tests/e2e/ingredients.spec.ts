// The Ingredient guide tab (PLAN 4e): search, the filter bar with counts, clickable tags,
// chips and Reset, sorting, Cards / List, the CSV export, links to Explore, URL state,
// the pinned head (and its share of --head-h with Explore's) and the phone layout.

import { expect, test, type Page } from '@playwright/test';
import {
  counted,
  download,
  fixtureCatalog,
  frames,
  headH,
  openApp,
  pick,
  rect,
  search,
} from './fixture';

const fixture = fixtureCatalog() as unknown as {
  products: { ingredients: { name: string }[]; sites: string[] }[];
};
const SOY = 'Soybeans (seed treatment)';

/**
 * Open the guide (or another `url`) once its result count (`count`) shows a number; the
 * guide's filter row (folded away by default) is shown unless `filters` is false.
 */
async function open(
  page: Page,
  url = './?tab=ingredients',
  { count = '#ingredients h3#ingredient-count', filters = true } = {},
) {
  await openApp(page, url, { ready: () => expect(page.locator(count)).toHaveText(/\d/) });
  if (filters && url.includes('tab=ingredients'))
    await page.locator('#ingredient-filters-toggle').click();
}

const total = async (page: Page) =>
  Number((await page.locator('#ingredient-count').innerText()).match(/\d+/)![0]);

test.describe('ingredient guide filters button', () => {
  test('folded away by default; the button opens them, shows the count, chips stay', async ({
    page,
  }) => {
    await open(page, undefined, { filters: false });
    const toggle = page.locator('#ingredient-filters-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveAttribute('aria-controls', 'ingredient-filters');
    await expect(toggle).toHaveAccessibleName('Filters');
    await expect(page.locator('#ingredient-filters')).toBeHidden();
    // A tag applies a filter while the row is folded: the badge and the chip show it.
    await page.locator('.ingredient-card .moa-tag').first().click();
    await expect(toggle.locator('.filter-badge')).toHaveText('1');
    await expect(toggle).toHaveAccessibleName('Filters (1 in use)');
    await expect(page.locator('#ingredient-applied .chip')).toHaveCount(1);
    // The search isn't counted; a second value in the same filter isn't either.
    await page.locator('#ingredient-search').fill('a');
    await expect(toggle.locator('.filter-badge')).toHaveText('1');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveClass(/open/);
    await expect(page.locator('#ig-purpose')).toBeVisible();
    await pick(page, 'ig-purpose', 'Fungicide');
    await expect(toggle.locator('.filter-badge')).toHaveText('2');
    // Kept open while moving between tabs.
    await page.locator('#tab-products').click();
    await page.locator('#tab-ingredients').click();
    await expect(page.locator('#ig-purpose')).toBeVisible();
    await toggle.click();
    await expect(page.locator('#ingredient-filters')).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(page.locator('#ingredient-applied .chip')).toHaveCount(3);
  });
});

test.describe('ingredient guide controls', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('filters with counts, the active look, × clear, chips and Reset', async ({ page }) => {
    const all = await total(page);
    expect(all).toBe(187);
    // Each option shows how many ingredients it would show.
    await page.locator('#ig-purpose').click();
    const option = page.getByRole('option', { name: /^Insecticide \(\d+\)$/ });
    await expect(option).toBeVisible();
    const n = Number((await option.innerText()).match(/\((\d+)\)/)![1]);
    await option.click();
    await page.keyboard.press('Escape');
    await expect(page.locator('#ingredient-count')).toHaveText(`${n} ingredients`);
    await expect(page.locator('#ig-purpose')).toHaveClass(/active/);
    await expect(page.locator('#ig-purpose')).toBeFocused();
    await expect(page.locator('#ingredient-applied .chip')).toHaveText(['Insecticide×']);
    // FRAC options name their chemical group, and narrow by the other filters (none left).
    await page.locator('#ig-frac').click();
    await expect(page.getByRole('option', { name: counted('3 · DMI') })).toHaveText(/\(0\)/);
    await page.keyboard.press('Escape');
    // × clears just that filter and returns focus to it.
    await page.locator('#ig-purpose-clear').click();
    await expect(page.locator('#ig-purpose')).toBeFocused();
    await expect(page.locator('#ig-purpose')).not.toHaveClass(/active/);
    expect(await total(page)).toBe(all);
    // Chips remove their value; Reset clears everything and focuses the search.
    await pick(page, 'ig-frac', '3 · DMI', '11 · QoI');
    await page.locator('#ingredient-search').fill('azole');
    await expect(page.locator('#ingredient-applied .chip')).toHaveCount(3);
    await page.getByRole('button', { name: 'Remove filter: FRAC 11' }).click();
    await expect(page.locator('#ingredient-applied .chip')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Remove filter: FRAC 3' })).toBeFocused();
    for (const card of await page.locator('.ingredient-card .moa-tag').allInnerTexts())
      expect(card).toMatch(/^FRAC 3 · DMI$/);
    await page.locator('#ingredient-reset').click();
    expect(await total(page)).toBe(all);
    await expect(page.locator('#ingredient-search')).toBeFocused();
    await expect(page.locator('#ingredient-search')).toHaveValue('');
    await expect(page.locator('#ingredient-reset')).toHaveCount(0);
  });

  test('tags on a card toggle the matching filters', async ({ page }) => {
    await page.locator('#ingredient-search').fill('sedaxane');
    const card = page.locator('.ingredient-card').first();
    const group = card.getByRole('button', { name: 'Filter by FRAC 7' });
    await group.click();
    await expect(group).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ig-frac')).toHaveText(/^7/);
    await expect(page.locator('#ingredient-applied .chip')).toContainText(['FRAC 7']);
    await card.getByRole('button', { name: 'Filter by Fungicide' }).click();
    await card.getByRole('button', { name: /^Filter by SDHI fungicides/ }).click();
    await expect(
      page.getByRole('button', { name: /Remove filter: Chemical group: SDHI/ }),
    ).toBeVisible();
    await expect(page.locator('#ig-chem')).toHaveText(/SDHI fungicides/);
    // A second click removes the filter again.
    await group.click();
    await expect(group).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#ig-frac')).not.toHaveClass(/active/);
    // Unclassified ingredients: the group chip filters to those awaiting review.
    await page.locator('#ingredient-reset').click();
    await page.locator('#ingredient-search').fill('bacillus firmus');
    await page
      .locator('.ingredient-card')
      .first()
      .getByRole('button', { name: 'Filter by Not classified' })
      .click();
    await expect(page.locator('#ig-review')).toHaveText(/Awaiting review/);
  });

  test('crop filter narrows the product counts, and the count opens Explore with them', async ({
    page,
  }) => {
    await pick(page, 'ig-crop', 'Soybeans');
    await expect(page.locator('#ingredient-narrowed')).toBeVisible();
    await page.locator('#ingredient-search').fill('thiamethoxam');
    const button = page.locator('.ingredient-products').first();
    const n = Number((await button.innerText()).match(/\d+/)![0]);
    const expected = fixture.products.filter(
      (p) =>
        p.sites.includes(SOY) && p.ingredients.some((a) => a.name.toLowerCase() === 'thiamethoxam'),
    ).length;
    expect(n).toBe(expected);
    await button.click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#count')).toHaveText(`${n} products`);
    expect(await search(page)).toBe('?ai=thiamethoxam&crop=soybeans');
    await page.goBack();
    await expect(page.locator('#tab-ingredients')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#ig-crop')).toHaveText(/Soybeans/);
  });

  test('sorting and the List view (sortable headers, remembered)', async ({ page }) => {
    // Sort menu: most products first.
    await page.locator('#ingredient-sort').click();
    await page.getByRole('option', { name: 'Most products first' }).click();
    const counts = (await page.locator('.ingredient-products').allInnerTexts())
      .slice(0, 10)
      .map((t) => Number(t.match(/\d+/)![0]));
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    await expect.poll(() => search(page)).toBe('?tab=ingredients&sort=products');
    // List view.
    const pill = page.getByRole('group', { name: 'Ingredient guide view' });
    await pill.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.ingredient-row')).toHaveCount(187);
    await expect(page.locator('th.col-products')).toHaveAttribute('aria-sort', 'descending');
    await page.locator('[data-sort-column="group"]').click();
    await expect(page.locator('th.col-group')).toHaveAttribute('aria-sort', 'ascending');
    await expect(page.locator('.ingredient-row .col-group').first()).toHaveText('FRAC 1');
    await page.locator('[data-sort-column="group"]').click();
    await expect(page.locator('th.col-group')).toHaveAttribute('aria-sort', 'descending');
    await expect(page.locator('.ingredient-row .col-group').first()).toHaveText(/^IRAC/);
    // The name opens the dialog; a tag filters.
    await page.locator('.ingredient-row .row-name').first().click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('.ingredient-row .col-group').first().getByRole('button').click();
    await expect(page.locator('#ig-irac')).toHaveClass(/active/);
    // Remembered separately from Explore's view.
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-ingredient-view'))).toBe(
      'list',
    );
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-view'))).toBeNull();
    await page.goto('./?tab=ingredients');
    await expect(page.locator('.ingredient-row').first()).toBeVisible();
    await page.locator('#tab-products').click();
    await expect(page.locator('.product').first()).toBeVisible();
  });

  test('Download: the ingredient list as CSV, and print', async ({ page }) => {
    await pick(page, 'ig-irac', '4A · Neonicotinoids');
    const n = await total(page);
    await page.locator('#ingredient-download').click();
    const file = await download(page, () => page.locator('#ingredient-export').click());
    expect(file.name).toBe('CPN-ingredient-guide-2026-10-19.csv');
    const text = file.text.replace(/^\uFEFF/, '');
    const lines = text.split('\r\n');
    expect(lines).toHaveLength(n + 1);
    expect(lines[0]).toMatch(
      /^"Ingredient","Short name","Name in EPA product records","Purpose","Ingredient type"/,
    );
    expect(lines.slice(1).every((l) => l.includes('"4A"'))).toBe(true);
    await expect(page.locator('#toast')).toContainText(`${n} ingredient`);
  });

  test('keyboard: a filter opens, checks and closes from the keyboard', async ({ page }) => {
    await page.locator('#ig-review').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('combobox', { name: 'Classification' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: counted('Awaiting review') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('#ig-review')).toBeFocused();
    await expect(page.locator('#ig-review')).toHaveText(/Awaiting review/);
    await expect(page.locator('#a11y-status')).toContainText('ingredients found.');
  });
});

test.describe('ingredient guide: names, purposes, types and sections', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('cards show short names; the dialog and search keep the full EPA name', async ({ page }) => {
    const full =
      'Bacillus thuringiensis Cry1F protein and the genetic material necessary for its production (plasmid insert PHI8999) in corn';
    // Search by words of the full EPA name, and by the short name.
    await page.locator('#ingredient-search').fill('plasmid insert PHI8999');
    const card = page.locator('.ingredient-card');
    await expect(card).toHaveCount(1);
    await expect(card.locator('.card-name')).toHaveText('Bt Cry1F (PHI8999)');
    await page.locator('#ingredient-search').fill('bt cry1f');
    await expect(card.filter({ hasText: 'Bt Cry1F (PHI8999)' })).toHaveCount(1);
    await card.filter({ hasText: 'Bt Cry1F (PHI8999)' }).locator('.card-name-button').click();
    await expect(page.locator('#dialog-title')).toHaveText('Bt Cry1F (PHI8999)');
    await expect(page.locator('#dialog-body .epa-name')).toHaveText('EPA name: ' + full);
    await expect(page.locator('#dialog-body')).toContainText(
      'Type: Plant-incorporated protectant.',
    );
    await page.keyboard.press('Escape');
    await expect(
      card.filter({ hasText: 'Bt Cry1F (PHI8999)' }).locator('.card-name-button'),
    ).toBeFocused();
  });

  test('a card: purpose tags, MOA and type tags, the classification and Explore', async ({
    page,
  }) => {
    await page.locator('#ingredient-search').fill('fluopyram');
    const card = page.locator('.ingredient-card').first();
    // Two purposes, one tag each; the purpose filter finds it under either.
    await expect(card.locator('.purpose-badge')).toHaveText(['Fungicide', 'Nematicide']);
    await expect(card.locator('.moa-tag')).toHaveText('FRAC 7 · SDHI');
    await expect(card.locator('.type-tag')).toHaveText('Conventional chemical');
    await expect(card.locator('dt')).toHaveText(['Purpose:', 'MOA:', 'Type:']);
    await expect(card).not.toContainText('group membership is not an efficacy rating');
    await card.getByRole('button', { name: 'Filter by Nematicide' }).click();
    await expect(page.locator('#ig-purpose')).toHaveText(/Nematicide/);
    await card.getByRole('button', { name: 'Filter by Conventional chemical' }).click();
    await expect(page.locator('#ig-type')).toHaveText(/Conventional chemical/);
    await expect(page.locator('#ingredient-applied .chip')).toContainText([
      'Search: “fluopyram”',
      'Nematicide',
      'Type: Conventional chemical',
    ]);
    await expect(card.locator('.product-count')).toHaveText(/^In \d+ products?$/);
    await card.locator('.ingredient-products').click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    expect(await search(page)).toBe('?ai=fluopyram');
  });

  test('the Type filter uses the ingredient, not its products', async ({ page }) => {
    // Bacillus firmus is in combination products typed Conventional Chemical by EPA.
    await pick(page, 'ig-type', 'Conventional chemical');
    await page.locator('#ingredient-search').fill('bacillus firmus');
    await expect(page.locator('.ingredient-card')).toHaveCount(0);
    await page.locator('#ig-type-clear').click();
    await pick(page, 'ig-type', 'Microbial');
    await expect(page.locator('.ingredient-card')).toHaveCount(1);
    await expect.poll(() => search(page)).toBe('?tab=ingredients&q=bacillus+firmus&type=microbial');
  });

  test('Group by: headed sections with counts, in cards and in the List', async ({ page }) => {
    await page.locator('#ingredient-group').click();
    await page.getByRole('option', { name: 'Type' }).click();
    await expect.poll(() => search(page)).toBe('?tab=ingredients&group=type');
    const headings = page.locator('#ingredient-results h3.group-heading');
    await expect(headings).toHaveText([
      /^Conventional chemical\d+ ingredients$/,
      /^Biochemical\d+ ingredients$/,
      /^Microbial\d+ ingredients$/,
      /^Plant-incorporated protectant\d+ ingredients$/,
    ]);
    // Sections are labelled regions; the card names sit one level below their heading.
    await expect(page.getByRole('region', { name: /^Microbial/ })).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: /^Microbial/ })
        .getByRole('heading', { level: 4 })
        .first(),
    ).toBeVisible();
    // Cards list all plant-incorporated protectants together (no protein sub-groups).
    await expect(page.locator('#ingredient-results h4.group-heading')).toHaveCount(0);
    const cards = await page.locator('.ingredient-card').count();
    expect(cards).toBe(187);
    // The List view: a heading row per section; traits sub-grouped by protein.
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.ingredient-list h3.group-heading')).toHaveCount(4);
    await expect(
      page.locator('.ingredient-list h4.group-heading', { hasText: /^Cry1F/ }),
    ).toBeVisible();
    await expect(page.locator('.ingredient-row')).toHaveCount(187);
    // Purpose grouping lists a two-purpose ingredient under each of its purposes.
    await page.locator('#ingredient-group').click();
    await page.getByRole('option', { name: 'Purpose' }).click();
    await expect(page.locator('.ingredient-row')).toHaveCount(189);
    await expect(page.locator('.ingredient-list h3.group-heading').last()).toHaveText(
      /^Unclassified/,
    );
    // MOA groups: FRAC in code order first.
    await page.locator('#ingredient-group').click();
    await page.getByRole('option', { name: 'MOA group' }).click();
    await expect(page.locator('.ingredient-list h3.group-heading').first()).toHaveText(
      /^FRAC 1 · MBC/,
    );
    // Reset keeps the grouping, as it keeps the order.
    await page.locator('#ingredient-search').fill('azole');
    await page.locator('#ingredient-reset').click();
    await expect(page.locator('#ingredient-group')).toHaveText(/MOA group/);
  });

  test('grouped: ↑ / ↓ on a heading focus the adjacent group, clear of the pinned head', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?tab=ingredients&group=moa');
    const first = page.locator('#ingredient-results .group-head').first();
    await first.getByRole('button', { name: /^Next group: FRAC 2/ }).click();
    const next = page.locator('h3.group-heading', { hasText: /^FRAC 2 · / });
    await expect(next).toBeFocused();
    const head = (await page.locator('.ingredient-head').boundingBox())!;
    expect((await next.boundingBox())!.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
    // The List: the same, from a heading row.
    await page.getByRole('radio', { name: 'List' }).click();
    const row = page.locator('.ingredient-list .group-row').nth(2);
    await row.getByRole('button', { name: /^Previous group/ }).click();
    const target = page.locator('.ingredient-list h3.group-heading').nth(1);
    await expect(target).toBeFocused();
    const th = (await page.locator('thead th.col-name').boundingBox())!;
    expect((await target.boundingBox())!.y).toBeGreaterThanOrEqual(th.y + th.height - 1);
  });

  test('grouped List: trait sub-headings leave the section its sticky heading height', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?tab=ingredients&group=type&view=list');
    const body = page.locator('tbody.ingredient-group', { has: page.locator('.subgroup-row') });
    await expect(body.locator('h4.group-heading').first()).toBeVisible();
    await expect
      .poll(() =>
        body.evaluate((b) => ({
          published: getComputedStyle(b).getPropertyValue('--group-head-h'),
          sticky:
            b.querySelector<HTMLElement>('.group-row:not(.subgroup-row) td')!.offsetHeight + 'px',
        })),
      )
      .toEqual(
        await body.evaluate((b) => {
          const h = b.querySelector<HTMLElement>('.group-row:not(.subgroup-row) td')!.offsetHeight;
          return { published: h + 'px', sticky: h + 'px' };
        }),
      );
  });

  test('old ing-tech links read as the ingredient type', async ({ page }) => {
    await page.goto('./?tab=ingredients&ing-tech=microbial');
    await expect(page.locator('#ig-type')).toHaveText(/Microbial/);
    await expect.poll(() => search(page)).toBe('?tab=ingredients&type=microbial');
  });
});

test.describe('ingredient guide URL', () => {
  test('a link sets the guide; Explore and the dialog parameter keep working', async ({ page }) => {
    await open(page, './?tab=ingredients&frac=3&view=list&ingredient=tebuconazole', {
      filters: false,
    });
    await expect(page.locator('#dialog-title')).toHaveText('Tebuconazole');
    await page.keyboard.press('Escape');
    await page.locator('#ingredient-filters-toggle').click();
    await expect(page.locator('#ig-frac')).toHaveText(/^3/);
    await expect(page.locator('.ingredient-row')).not.toHaveCount(0);
    expect(await search(page)).toBe('?tab=ingredients&frac=3&view=list');
    // Typing is written after a pause; Explore's parameters aren't touched.
    await page.locator('#ingredient-search').fill('tebu');
    await expect.poll(() => search(page)).toBe('?tab=ingredients&q=tebu&frac=3&view=list');
    await page.locator('#tab-products').click();
    expect(await search(page)).toBe('');
    await expect(page.locator('#count')).toHaveText('880 products');
    await page.goBack();
    await expect(page.locator('#ingredient-search')).toHaveValue('tebu');
    await expect(page.locator('#ig-frac')).toHaveText(/^3/);
  });
});

test.describe('ingredient guide layout', () => {
  test('desktop: the head pins under the tab bar; --head-h follows the visible tab', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, './', { count: '#count' });
    // Explore pinned first.
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect(page.locator('.results-head')).toHaveClass(/pinned/);
    const exploreH = (await rect(page, '.results-head')).height;
    await expect.poll(() => headH(page)).toBe(`${Math.round(exploreH)}px`);
    // Switch tab while scrolled: the guide starts at the top of its content.
    await page.locator('#tab-ingredients').click();
    await expect(page.locator('.ingredient-card').first()).toBeVisible();
    await page.locator('#ingredient-filters-toggle').click();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.ingredient-head')).toHaveClass(/pinned/);
    const head = await rect(page, '.ingredient-head');
    const tabs = await rect(page, '.tabs');
    expect(tabs.top).toBe(0);
    expect(head.top).toBeCloseTo(tabs.bottom, 0);
    expect(head.bottom).toBeLessThanOrEqual(180); // controls, chips row, count line
    await expect.poll(() => headH(page)).toBe(`${Math.round(head.height)}px`);
    await expect(page.locator('#ingredient-search')).toBeInViewport();
    // The open filter row folds away while pinned; Filters goes back to the full head.
    const toggle = page.locator('#ingredient-filters-toggle');
    await expect(page.locator('#ingredient-filters')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(page.locator('.ingredient-head')).not.toHaveClass(/pinned/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#ig-crop')).toBeInViewport();
    await expect(page.locator('#ingredient-search')).toBeInViewport();
    await expect(toggle).toBeFocused();
    // Focus in the row when it folds away stays on the Filters button.
    await page.locator('#ig-crop').focus();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.ingredient-head')).toHaveClass(/pinned/);
    await expect(toggle).toBeFocused();
    // A resize makes the hidden Explore head re-measure: it must not reset the value.
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.ingredient-head')).toHaveClass(/pinned/);
    const resized = (await rect(page, '.ingredient-head')).height;
    await expect.poll(() => headH(page)).toBe(`${Math.round(resized)}px`);
    // The List's column headers stick below the pinned head.
    await page.getByRole('radio', { name: 'List' }).click();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.ingredient-head')).toHaveClass(/pinned/);
    const listHead = await rect(page, '.ingredient-head');
    const th = await rect(page, 'thead th.col-name');
    expect(th.top).toBeCloseTo(listHead.bottom, 0);
    // Back to Explore: its own head publishes again.
    await page.locator('#tab-products').click();
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect(page.locator('.results-head')).toHaveClass(/pinned/);
    const exploreAgain = (await rect(page, '.results-head')).height;
    await expect.poll(() => headH(page)).toBe(`${Math.round(exploreAgain)}px`);
    await expect(page.locator('.ingredient-head')).not.toHaveClass(/pinned/);
    // The hidden guide head re-measures on a resize too (after Explore's): it must not
    // reset Explore's value.
    await page.setViewportSize({ width: 1400, height: 820 });
    await page.evaluate(() => window.scrollTo(0, 1500));
    // Let the resize event and the size observers run (both heads' updates) first.
    await frames(page);
    await expect(page.locator('.results-head')).toHaveClass(/pinned/);
    const exploreResized = (await rect(page, '.results-head')).height;
    expect(await headH(page)).toBe(`${Math.round(exploreResized)}px`);
  });

  test('narrower windows (701–959 px): only the tab bar pins, on both tabs', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page);
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.tabs')).toHaveClass(/stuck/);
    await expect(page.locator('.ingredient-head')).not.toHaveClass(/pinned/);
    await expect(page.locator('#ingredient-search')).not.toBeInViewport();
    expect(await headH(page)).toBe('0px');
    await page.locator('#tab-products').click();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(page.locator('.results-head')).not.toHaveClass(/pinned/);
    expect(await headH(page)).toBe('0px');
    // Explore's sidebar still sticks beside the results, under the tab bar.
    await expect(page.locator('#filters')).toBeInViewport();
  });

  test('desktop: the page height stays put while the head pins (short result)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, './?tab=ingredients&irac=4a');
    const state = () =>
      page.evaluate(() => ({
        pinned: document.querySelector('.ingredient-head')!.classList.contains('pinned'),
        height: document.documentElement.scrollHeight,
      }));
    const before = await state();
    expect(before.pinned).toBe(false);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(async () => (await state()).pinned).toBe(true);
    // Stays pinned (no pin/unpin loop), within sub-pixel rounding of the height, in every
    // one of the next 20 frames (a loop would flip it frame by frame).
    const samples = await page.evaluate(
      () =>
        new Promise<{ pinned: boolean; height: number }[]>((done) => {
          const out: { pinned: boolean; height: number }[] = [];
          const sample = () => {
            out.push({
              pinned: document.querySelector('.ingredient-head')!.classList.contains('pinned'),
              height: document.documentElement.scrollHeight,
            });
            if (out.length < 20) requestAnimationFrame(sample);
            else done(out);
          };
          requestAnimationFrame(sample);
        }),
    );
    for (const after of samples) {
      expect(after.pinned).toBe(true);
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
    }
  });

  test('phones: filters fold behind a button, only the tab bar pins, no sideways scroll', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, undefined, { filters: false });
    const toggle = page.locator('#ingredient-filters-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#ig-purpose')).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await pick(page, 'ig-purpose', 'Fungicide');
    await expect(toggle).toHaveAccessibleName('Filters (1 in use)');
    await page.getByRole('radio', { name: 'List' }).click();
    for (let i = 0; i < 2; i++) {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.getByRole('radio', { name: 'Cards' }).click();
    }
    // Desktop's order, wrapped: Sort and Group by share a row, then the view pill,
    // Filters and Download (icon only).
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const [sort, group, pill, filters, download] = [
      await box('#ingredient-sort'),
      await box('#ingredient-group'),
      await box('.ingredient-controls .view-toggle'),
      await box('#ingredient-filters-toggle'),
      await box('#ingredient-download'),
    ];
    expect(sort.y).toBeCloseTo(group.y, 0);
    expect(sort.x + sort.width).toBeLessThanOrEqual(group.x);
    expect(pill.y).toBeGreaterThanOrEqual(sort.y + sort.height);
    expect(filters.y).toBeCloseTo(pill.y, 0);
    expect(pill.x + pill.width).toBeLessThanOrEqual(filters.x);
    expect(download.y).toBeCloseTo(pill.y, 0);
    expect(filters.x + filters.width).toBeLessThanOrEqual(download.x);
    expect(download.x + download.width).toBeLessThanOrEqual(390 - 16 + 1);
    await expect(page.locator('#ingredient-download')).toHaveAccessibleName('Download');
    await page.evaluate(() => window.scrollTo(0, 3000));
    await expect(page.locator('.tabs')).toHaveClass(/stuck/);
    await expect(page.locator('.ingredient-head')).not.toHaveClass(/pinned/);
    expect(await headH(page)).toBe('0px');
  });
});
