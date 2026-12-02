// The Ingredient guide tab (PLAN 4e): search, the filter bar with counts, clickable tags,
// chips and Reset, sorting, Cards / List, the CSV export, links to Explore, URL state,
// the pinned head (and its share of --head-h with Explore's) and the phone layout.

import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  chips,
  counted,
  download,
  fixtureCatalog,
  frames,
  groupHeadings,
  headH,
  ingredientCards,
  ingredientRows,
  openApp,
  pick,
  productCards,
  rect,
  search,
  tabBar,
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

/** The guide's pinned head (search, controls, chips, count). */
const head = (page: Page) => page.getByTestId('ingredient-head');
/** Explore's pinned head. */
const exploreHead = (page: Page) => page.getByTestId('results-head');
/** The MOA (FRAC/IRAC) tags of cards or List rows in `scope`. */
const moaTags = (scope: Page | Locator) => scope.getByTestId('moa').getByRole('button');
/** The buttons that open Explore with an ingredient's products (cards and List rows). */
const showProducts = (page: Page) => page.locator('[data-show-products]');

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
    await moaTags(ingredientCards(page)).first().click();
    await expect(toggle.getByTestId('filter-badge')).toHaveText('1');
    await expect(toggle).toHaveAccessibleName('Filters (1 in use)');
    await expect(chips(page, 'ingredient-applied')).toHaveCount(1);
    // The search isn't counted; a second value in the same filter isn't either.
    await page.locator('#ingredient-search').fill('a');
    await expect(toggle.getByTestId('filter-badge')).toHaveText('1');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveClass(/open/);
    await expect(page.locator('#ig-purpose')).toBeVisible();
    await pick(page, 'ig-purpose', 'Fungicide');
    await expect(toggle.getByTestId('filter-badge')).toHaveText('2');
    // Kept open while moving between tabs.
    await page.locator('#tab-products').click();
    await page.locator('#tab-ingredients').click();
    await expect(page.locator('#ig-purpose')).toBeVisible();
    await toggle.click();
    await expect(page.locator('#ingredient-filters')).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(chips(page, 'ingredient-applied')).toHaveCount(3);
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
    await expect(chips(page, 'ingredient-applied')).toHaveText(['Insecticide×']);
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
    await expect(chips(page, 'ingredient-applied')).toHaveCount(3);
    await page.getByRole('button', { name: 'Remove filter: FRAC 11' }).click();
    await expect(chips(page, 'ingredient-applied')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Remove filter: FRAC 3' })).toBeFocused();
    for (const card of await moaTags(ingredientCards(page)).allInnerTexts())
      expect(card).toMatch(/^FRAC 3 · DMI$/);
    await page.locator('#ingredient-reset').click();
    expect(await total(page)).toBe(all);
    await expect(page.locator('#ingredient-search')).toBeFocused();
    await expect(page.locator('#ingredient-search')).toHaveValue('');
    await expect(page.locator('#ingredient-reset')).toHaveCount(0);
  });

  test('tags on a card toggle the matching filters', async ({ page }) => {
    await page.locator('#ingredient-search').fill('sedaxane');
    const card = ingredientCards(page).first();
    const group = card.getByRole('button', { name: 'Filter by FRAC 7' });
    await group.click();
    await expect(group).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ig-frac')).toHaveText(/^7/);
    await expect(chips(page, 'ingredient-applied')).toContainText(['FRAC 7']);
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
    await ingredientCards(page)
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
    const button = showProducts(page).first();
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
    const counts = (await showProducts(page).allInnerTexts())
      .slice(0, 10)
      .map((t) => Number(t.match(/\d+/)![0]));
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    await expect.poll(() => search(page)).toBe('?tab=ingredients&sort=products');
    // List view.
    const pill = page.getByRole('group', { name: 'Ingredient guide view' });
    await pill.getByRole('radio', { name: 'List' }).click();
    await expect(ingredientRows(page)).toHaveCount(187);
    await expect(page.getByRole('columnheader', { name: 'Products', exact: true })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    const groupHeader = page.getByRole('columnheader', { name: 'FRAC / IRAC', exact: true });
    await groupHeader.getByRole('button').click();
    await expect(groupHeader).toHaveAttribute('aria-sort', 'ascending');
    const groupCell = ingredientRows(page).getByTestId('moa').first();
    await expect(groupCell).toHaveText('FRAC 1');
    await groupHeader.getByRole('button').click();
    await expect(groupHeader).toHaveAttribute('aria-sort', 'descending');
    await expect(groupCell).toHaveText(/^IRAC/);
    // The name opens the dialog; a tag filters.
    await ingredientRows(page).first().getByRole('rowheader').getByRole('button').click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await groupCell.getByRole('button').click();
    await expect(page.locator('#ig-irac')).toHaveClass(/active/);
    // Remembered separately from Explore's view.
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-ingredient-view'))).toBe(
      'list',
    );
    expect(await page.evaluate(() => localStorage.getItem('cpn-seed-view'))).toBeNull();
    await page.goto('./?tab=ingredients');
    await expect(ingredientRows(page).first()).toBeVisible();
    await page.locator('#tab-products').click();
    await expect(productCards(page).first()).toBeVisible();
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
    const card = ingredientCards(page);
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('heading')).toHaveText('Bt Cry1F (PHI8999)');
    await page.locator('#ingredient-search').fill('bt cry1f');
    const name = card
      .filter({ hasText: 'Bt Cry1F (PHI8999)' })
      .getByRole('heading')
      .getByRole('button');
    await expect(name).toHaveCount(1);
    await name.click();
    await expect(page.locator('#dialog-title')).toHaveText('Bt Cry1F (PHI8999)');
    await expect(page.locator('#dialog-body').getByText(/^EPA name: /)).toHaveText(
      'EPA name: ' + full,
    );
    await expect(page.locator('#dialog-body')).toContainText(
      'Type: Plant-incorporated protectant.',
    );
    await page.keyboard.press('Escape');
    await expect(name).toBeFocused();
  });

  test('a card: purpose tags, MOA and type tags, the classification and Explore', async ({
    page,
  }) => {
    await page.locator('#ingredient-search').fill('fluopyram');
    const card = ingredientCards(page).first();
    // Two purposes, one tag each; the purpose filter finds it under either.
    await expect(card.getByTestId('purposes').getByRole('button')).toHaveText([
      'Fungicide',
      'Nematicide',
    ]);
    await expect(moaTags(card)).toHaveText('FRAC 7 · SDHI');
    await expect(card.getByTestId('type').getByRole('button')).toHaveText('Conventional chemical');
    await expect(card.locator('dt')).toHaveText(['Purpose:', 'MOA:', 'Type:']);
    await expect(card).not.toContainText('group membership is not an efficacy rating');
    await card.getByRole('button', { name: 'Filter by Nematicide' }).click();
    await expect(page.locator('#ig-purpose')).toHaveText(/Nematicide/);
    await card.getByRole('button', { name: 'Filter by Conventional chemical' }).click();
    await expect(page.locator('#ig-type')).toHaveText(/Conventional chemical/);
    await expect(chips(page, 'ingredient-applied')).toContainText([
      'Search: “fluopyram”',
      'Nematicide',
      'Type: Conventional chemical',
    ]);
    await expect(card.getByText(/^In \d+ products?$/)).toBeVisible();
    await card.getByRole('button', { name: /^Show in Explore/ }).click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    expect(await search(page)).toBe('?ai=fluopyram');
  });

  test('the Type filter uses the ingredient, not its products', async ({ page }) => {
    // Bacillus firmus is in combination products typed Conventional Chemical by EPA.
    await pick(page, 'ig-type', 'Conventional chemical');
    await page.locator('#ingredient-search').fill('bacillus firmus');
    await expect(ingredientCards(page)).toHaveCount(0);
    await page.locator('#ig-type-clear').click();
    await pick(page, 'ig-type', 'Microbial');
    await expect(ingredientCards(page)).toHaveCount(1);
    await expect.poll(() => search(page)).toBe('?tab=ingredients&q=bacillus+firmus&type=microbial');
  });

  test('Group by: headed sections with counts, in cards and in the List', async ({ page }) => {
    await page.locator('#ingredient-group').click();
    await page.getByRole('option', { name: 'Type' }).click();
    await expect.poll(() => search(page)).toBe('?tab=ingredients&group=type');
    const headings = groupHeadings(page.locator('#ingredient-results'));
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
    await expect(groupHeadings(page.locator('#ingredient-results'), 4)).toHaveCount(0);
    const cards = await ingredientCards(page).count();
    expect(cards).toBe(187);
    // The List view: a heading row per section; traits sub-grouped by protein.
    await page.getByRole('radio', { name: 'List' }).click();
    const list = page.getByTestId('ingredient-list');
    await expect(groupHeadings(list)).toHaveCount(4);
    await expect(groupHeadings(list, 4).filter({ hasText: /^Cry1F/ })).toBeVisible();
    await expect(ingredientRows(page)).toHaveCount(187);
    // Purpose grouping lists a two-purpose ingredient under each of its purposes.
    await page.locator('#ingredient-group').click();
    await page.getByRole('option', { name: 'Purpose' }).click();
    await expect(ingredientRows(page)).toHaveCount(189);
    await expect(groupHeadings(list).last()).toHaveText(/^Unclassified/);
    // MOA groups: FRAC in code order first.
    await page.locator('#ingredient-group').click();
    await page.getByRole('option', { name: 'MOA group' }).click();
    await expect(groupHeadings(list).first()).toHaveText(/^FRAC 1 · MBC/);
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
    const first = page.locator('#ingredient-results').getByTestId('group-head').first();
    await first.getByRole('button', { name: /^Next group: FRAC 2/ }).click();
    const next = groupHeadings(page).filter({ hasText: /^FRAC 2 · / });
    await expect(next).toBeFocused();
    const box = (await head(page).boundingBox())!;
    expect((await next.boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height - 1);
    // The List: the same, from a heading row.
    await page.getByRole('radio', { name: 'List' }).click();
    const list = page.getByTestId('ingredient-list');
    const row = list.getByTestId('group-row').nth(2);
    await row.getByRole('button', { name: /^Previous group/ }).click();
    const target = groupHeadings(list).nth(1);
    await expect(target).toBeFocused();
    const th = (await page
      .getByRole('columnheader', { name: 'Ingredient', exact: true })
      .boundingBox())!;
    expect((await target.boundingBox())!.y).toBeGreaterThanOrEqual(th.y + th.height - 1);
  });

  test('grouped List: trait sub-headings leave the section its sticky heading height', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?tab=ingredients&group=type&view=list');
    // The section (a <tbody>) with trait sub-group rows (level-4 headings); its first row
    // is the section's own (sticky) heading row.
    const body = page
      .getByTestId('ingredient-list')
      .getByRole('rowgroup')
      .filter({ has: page.getByRole('heading', { level: 4 }) });
    await expect(groupHeadings(body, 4).first()).toBeVisible();
    await expect
      .poll(() =>
        body.evaluate((b) => ({
          published: getComputedStyle(b).getPropertyValue('--group-head-h'),
          sticky: (b as HTMLTableSectionElement).rows[0].cells[0].offsetHeight + 'px',
        })),
      )
      .toEqual(
        await body.evaluate((b) => {
          const h = (b as HTMLTableSectionElement).rows[0].cells[0].offsetHeight;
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
    await expect(ingredientRows(page)).not.toHaveCount(0);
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
    await expect(exploreHead(page)).toHaveClass(/pinned/);
    const exploreH = (await rect(exploreHead(page))).height;
    await expect.poll(() => headH(page)).toBe(`${Math.round(exploreH)}px`);
    // Switch tab while scrolled: the guide starts at the top of its content.
    await page.locator('#tab-ingredients').click();
    await expect(ingredientCards(page).first()).toBeVisible();
    await page.locator('#ingredient-filters-toggle').click();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(head(page)).toHaveClass(/pinned/);
    const box = await rect(head(page));
    const tabs = await rect(tabBar(page));
    expect(tabs.top).toBe(0);
    expect(box.top).toBeCloseTo(tabs.bottom, 0);
    expect(box.bottom).toBeLessThanOrEqual(180); // controls, chips row, count line
    await expect.poll(() => headH(page)).toBe(`${Math.round(box.height)}px`);
    await expect(page.locator('#ingredient-search')).toBeInViewport();
    // The open filter row folds away while pinned; Filters goes back to the full head.
    const toggle = page.locator('#ingredient-filters-toggle');
    await expect(page.locator('#ingredient-filters')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(head(page)).not.toHaveClass(/pinned/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#ig-crop')).toBeInViewport();
    await expect(page.locator('#ingredient-search')).toBeInViewport();
    await expect(toggle).toBeFocused();
    // Focus in the row when it folds away stays on the Filters button.
    await page.locator('#ig-crop').focus();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(head(page)).toHaveClass(/pinned/);
    await expect(toggle).toBeFocused();
    // A resize makes the hidden Explore head re-measure: it must not reset the value.
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(head(page)).toHaveClass(/pinned/);
    const resized = (await rect(head(page))).height;
    await expect.poll(() => headH(page)).toBe(`${Math.round(resized)}px`);
    // The List's column headers stick below the pinned head.
    await page.getByRole('radio', { name: 'List' }).click();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(head(page)).toHaveClass(/pinned/);
    const listHead = await rect(head(page));
    const th = await rect(page.getByRole('columnheader', { name: 'Ingredient', exact: true }));
    expect(th.top).toBeCloseTo(listHead.bottom, 0);
    // Back to Explore: its own head publishes again.
    await page.locator('#tab-products').click();
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect(exploreHead(page)).toHaveClass(/pinned/);
    const exploreAgain = (await rect(exploreHead(page))).height;
    await expect.poll(() => headH(page)).toBe(`${Math.round(exploreAgain)}px`);
    await expect(head(page)).not.toHaveClass(/pinned/);
    // The hidden guide head re-measures on a resize too (after Explore's): it must not
    // reset Explore's value.
    await page.setViewportSize({ width: 1400, height: 820 });
    await page.evaluate(() => window.scrollTo(0, 1500));
    // Let the resize event and the size observers run (both heads' updates) first.
    await frames(page);
    await expect(exploreHead(page)).toHaveClass(/pinned/);
    const exploreResized = (await rect(exploreHead(page))).height;
    expect(await headH(page)).toBe(`${Math.round(exploreResized)}px`);
  });

  test('narrower windows (701–959 px): only the tab bar pins, on both tabs', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page);
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(tabBar(page)).toHaveClass(/stuck/);
    await expect(head(page)).not.toHaveClass(/pinned/);
    await expect(page.locator('#ingredient-search')).not.toBeInViewport();
    expect(await headH(page)).toBe('0px');
    await page.locator('#tab-products').click();
    await page.evaluate(() => window.scrollTo(0, 2500));
    await expect(exploreHead(page)).not.toHaveClass(/pinned/);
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
        pinned: document
          .querySelector('[data-testid="ingredient-head"]')!
          .classList.contains('pinned'),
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
              pinned: document
                .querySelector('[data-testid="ingredient-head"]')!
                .classList.contains('pinned'),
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
    const box = async (target: Locator) => (await target.boundingBox())!;
    const [sort, group, pill, filters, download] = [
      await box(page.locator('#ingredient-sort')),
      await box(page.locator('#ingredient-group')),
      await box(page.getByRole('group', { name: 'Ingredient guide view' })),
      await box(page.locator('#ingredient-filters-toggle')),
      await box(page.locator('#ingredient-download')),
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
    await expect(tabBar(page)).toHaveClass(/stuck/);
    await expect(head(page)).not.toHaveClass(/pinned/);
    expect(await headH(page)).toBe('0px');
  });
});
