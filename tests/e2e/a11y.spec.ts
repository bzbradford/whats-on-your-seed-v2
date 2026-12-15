// Automated accessibility checks (axe-core, WCAG 2.0/2.1 A and AA) over each tab and the
// app's open states: dialogs, menus, the List view, the matrix, the phone drawer, ?embed.
// Each test asserts no violations; failures print the rule, impact and offending targets.
// A test's first scan covers the whole page; a later scan after a change confined to one
// region (a popup list, a menu, the filter row) scans that region only.

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  PINNED,
  chips,
  groupHeadings,
  PRODUCTS,
  ingredientCards,
  ingredientRows,
  openApp,
  productCards,
  productNames,
  productRows,
} from './fixture';

// Axe scans of the whole page and 40-120 key presses with a check after each are slow,
// more so when the whole suite runs in parallel.
test.describe.configure({ timeout: 90_000 });

/** Open `url` once the first product (Ingredient guide links: ingredient) shows, as a card
 *  or a List row (phones always show the List). */
const open = (page: Page, url = './') =>
  openApp(page, url, {
    ready: url.includes('tab=ingredients')
      ? (p) => ingredientCards(p).or(ingredientRows(p))
      : PRODUCTS,
  });

/** Axe `include` selectors for regions scanned on their own. */
const FILTER_POPUP = '[data-testid="filter-popup"]';
const MENU = '[role="menu"]';
const INGREDIENT_HEAD = '[data-testid="ingredient-head"]';

/**
 * Run axe over the whole page, or only the regions matching `include` (CSS selectors),
 * and expect no WCAG A/AA violations.
 */
async function expectNoViolations(page: Page, ...include: string[]) {
  const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  for (const selector of include) axe.include(selector);
  const results = await axe.analyze();
  const found = results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.map((n) => n.target.join(' ')),
  }));
  expect(found, JSON.stringify(found, null, 2)).toEqual([]);
}

async function showTab(page: Page, id: string) {
  await page.locator('#tab-' + id).click();
  await expect(page.locator('#tab-' + id)).toHaveAttribute('aria-selected', 'true');
}

test.describe('axe: tabs', () => {
  test.beforeEach(async ({ page }) => open(page));

  for (const tab of ['products', 'matrix', 'ingredients', 'guide', 'data'])
    test(`${tab} tab`, async ({ page }) => {
      await showTab(page, tab);
      await expectNoViolations(page);
    });
});

test.describe('axe: open states', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('product detail dialog', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await productNames(page).click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await expectNoViolations(page);
  });

  test('ingredient dialog', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await productCards(page).locator('[data-ingredient="Sedaxane"]').click();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expectNoViolations(page);
  });

  test('ingredient dialog from the ingredients tab', async ({ page }) => {
    await showTab(page, 'ingredients');
    await page.locator('#ingredients [data-ingredient]').first().click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await expectNoViolations(page);
  });

  test('open filter multi-select, filtered and with choices', async ({ page }) => {
    await page.locator('#signal').click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expectNoViolations(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.type('n');
    await expect(page.getByRole('option', { selected: true })).toHaveCount(1);
    await expectNoViolations(page, FILTER_POPUP, '#filters', '#applied');
    await page.keyboard.type('zzz');
    await expect(page.getByRole('option')).toHaveCount(0);
    await expectNoViolations(page, FILTER_POPUP, '#filters');
  });

  test('Download menu open', async ({ page }) => {
    await page.locator('#download-menu').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoViolations(page, MENU, '#download-menu');
  });

  test('List view', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByTestId('product-list')).toBeVisible();
    await expectNoViolations(page);
  });

  test('applied filters and the compare tray', async ({ page }) => {
    await page.locator('#query').fill('100-1648');
    await page.locator('[data-select="100-1648"]').check();
    await expect(page.locator('#comparebar')).toBeVisible();
    await expect(chips(page)).toHaveCount(1);
    await expectNoViolations(page);
  });

  test('matrix with two products', async ({ page }) => {
    for (const reg of ['100-1648', '7969-441']) {
      await page.locator('#query').fill(reg);
      await page.locator(`[data-select="${reg}"]`).check();
    }
    await page.locator('#compare').click();
    await expect(page.getByRole('table', { name: /^Selected products/ })).toBeVisible();
    await page.locator('#matrix-body details summary').first().click();
    await expectNoViolations(page);
  });

  test('matrix empty, with the picker list open', async ({ page }) => {
    await showTab(page, 'matrix');
    await expect(page.locator('[data-suggest]').first()).toBeVisible();
    await expectNoViolations(page);
    await page.locator('#matrix-search').fill('cruiser');
    await expect(page.locator('#matrix-picker-list [role=option]').first()).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expectNoViolations(page, '[data-testid="matrix-picker"]');
  });

  test('matrix with four products, scrolled, and its Download menu', async ({ page }) => {
    await page.goto('./?tab=matrix&compare=100-1648,352-937,100-1508,7969-441');
    await expect(page.locator('th[id^="matrix-col-"]')).toHaveCount(4);
    await page.evaluate(() => scrollTo(0, 2000));
    await expectNoViolations(page);
    await page.locator('#matrix-download').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoViolations(page, MENU, '#matrix-download');
  });

  test('matrix with four products in a narrow window (sideways scrolling)', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto('./?tab=matrix&compare=100-1648,352-937,100-1508,7969-441');
    const scroller = page.getByRole('region', { name: 'Selected product comparison' });
    await expect(scroller).toBeVisible();
    await expect(scroller).toHaveAttribute('tabindex', '0');
    await page.evaluate(() => scrollTo(0, 1500));
    await expectNoViolations(page);
  });
});

test.describe('axe: Ingredient guide states', () => {
  test.beforeEach(async ({ page }) => open(page, './?tab=ingredients'));

  test('filters applied (active fields, chips, pressed tags) and a filter list open', async ({
    page,
  }) => {
    await ingredientCards(page)
      .first()
      .getByRole('button', { name: /^Filter by / })
      .first()
      .click();
    await page.locator('#ingredient-search').fill('a');
    await expect(chips(page, 'ingredient-applied')).toHaveCount(2);
    await expectNoViolations(page);
    await page.locator('#ingredient-filters-toggle').click();
    await expect(page.locator('#ingredient-filters-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expectNoViolations(page, INGREDIENT_HEAD);
    await page.locator('#ig-frac').click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expectNoViolations(page, FILTER_POPUP, INGREDIENT_HEAD);
  });

  test('List view, pinned head, Download menu', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await page.evaluate(() => window.scrollTo(0, 2000));
    await expect(page.getByTestId('ingredient-head')).toHaveClass(PINNED);
    await expectNoViolations(page);
    await page.locator('#ingredient-download').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoViolations(page, MENU, '#ingredient-download');
  });

  test('grouped by type: cards, then the List', async ({ page }) => {
    await page.goto('./?tab=ingredients&group=type');
    await expect(groupHeadings(page)).toHaveCount(4);
    await expectNoViolations(page);
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(groupHeadings(page.getByTestId('ingredient-list'))).toHaveCount(4);
    await expectNoViolations(page, '#ingredients');
  });

  test('no matches', async ({ page }) => {
    await page.locator('#ingredient-search').fill('zzzz');
    await expect(page.locator('#ingredients').getByText('No matching ingredients.')).toBeVisible();
    await expectNoViolations(page);
  });
});

test.describe('axe: Explore grouped', () => {
  test.beforeEach(async ({ page }) => open(page, './?group=crop&page=2'));

  test('cards, then the List, with continued sections and a stuck heading', async ({ page }) => {
    await expect(groupHeadings(page.locator('#results')).first()).toContainText('(continued)');
    await expectNoViolations(page);
    await page.evaluate(() => window.scrollTo(0, 1800));
    await expectNoViolations(page);
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(groupHeadings(page.getByTestId('product-list')).first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1800));
    await expectNoViolations(page);
  });
});

test.describe('axe: phone layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }) => open(page));

  test('filter drawer open, with a filter list open', async ({ page }) => {
    await page.locator('#mobile-filter').click();
    await expect(page.locator('#filters')).toBeVisible();
    await expectNoViolations(page);
    await page.locator('#crop').click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expectNoViolations(page, FILTER_POPUP, '#filters');
  });

  test('the List (always, on phones)', async ({ page }) => {
    await expect(productRows(page).first()).toBeVisible();
    await expectNoViolations(page);
  });

  test('matrix with two products', async ({ page }) => {
    await page.goto('./?tab=matrix&compare=100-1648,352-937');
    await expect(page.locator('th[id^="matrix-col-"]')).toHaveCount(2);
    await expectNoViolations(page);
  });

  test('Ingredient guide with its filters shown (the List)', async ({ page }) => {
    await showTab(page, 'ingredients');
    await page.locator('#ingredient-filters-toggle').click();
    await expect(page.locator('#ig-purpose')).toBeVisible();
    await expect(page.getByTestId('ingredient-list')).toBeVisible();
    await expectNoViolations(page);
  });
});

test('axe: ?embed', async ({ page }) => {
  await open(page, './?embed');
  await expectNoViolations(page);
});

test.describe('keyboard', () => {
  /** Where the focused element overlaps a pinned or fixed part of the page, if anywhere. */
  const obscured = (page: Page) =>
    page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      const a = e.getBoundingClientRect();
      // Group by headings stick too (cards: the band; the List: its heading row's cell,
      // except the Ingredient guide's trait sub-group rows, which don't stick). The
      // `stuck` / `pinned` classes are the sticky state under test.
      return [
        '#comparebar',
        '[role="tablist"].stuck',
        '[data-testid="results-head"].pinned',
        '[data-testid="ingredient-head"].pinned',
        '[data-testid="group-head"]:not(td > *)',
        '[data-testid="group-row"]:not(:has(h4)) > td',
      ]
        .flatMap((sel) =>
          [...document.querySelectorAll(sel)].map((o) => ({ sel, o: o as HTMLElement })),
        )
        .filter(({ sel, o }) => {
          if (o.contains(e) || o.closest('tr')?.contains(e)) return false;
          const b = o.getBoundingClientRect();
          const overlaps =
            b.height > 0 &&
            Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) &&
            Math.min(a.right, b.right) > Math.max(a.left, b.left);
          if (!overlaps || !sel.includes('group')) return overlaps;
          // Stuck List headings pile up (each covers the one before): only the one drawn
          // over the focused element's centre hides it.
          const top = document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2);
          return !!top && o.contains(top);
        })
        .map(({ sel }) => `${e.outerHTML.slice(0, 80)} under ${sel}`);
    });

  for (const [layout, width] of [
    ['desktop', 1280],
    ['phone', 390],
  ] as const)
    test(`${layout}: focus is never hidden under the pinned header or the trays`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await page.locator('[data-select]').first().check();
      await expect(page.locator('#comparebar')).toBeVisible();
      const hidden: string[] = [];
      await page.locator('#query').focus();
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press('Tab');
        hidden.push(...(await obscured(page)));
      }
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press('Shift+Tab');
        hidden.push(...(await obscured(page)));
      }
      expect(hidden).toEqual([]);
    });

  test('?embed phone (the body scrolls): a control focused under the compare tray moves clear', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, './?embed');
    await page.locator('[data-select]').first().check();
    await expect(page.locator('#comparebar')).toBeVisible();
    // Put a product name under the tray, then focus it without the browser's own scroll
    // (as a click or a script would): the tray's handler must scroll the body.
    const target = productNames(productRows(page)).nth(3);
    await target.evaluate((el) => {
      const bar = document.getElementById('comparebar')!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      document.body.scrollBy(0, r.top - (bar.top + 10));
      el.focus({ preventScroll: true });
    });
    await expect
      .poll(() =>
        target.evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <=
            document.getElementById('comparebar')!.getBoundingClientRect().top,
        ),
      )
      .toBe(true);
    // The body scrolled, not <html> (which embed.css clips: scrolling it shifts the frame).
    expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
  });

  test('phone, compare tray closed: focus is never hidden', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    await expect(page.locator('#comparebar')).toBeHidden();
    const hidden: string[] = [];
    await page.locator('#query').focus();
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      hidden.push(...(await obscured(page)));
    }
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Shift+Tab');
      hidden.push(...(await obscured(page)));
    }
    expect(hidden).toEqual([]);
  });

  test('Ingredient guide: focus is never hidden under its pinned head', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await showTab(page, 'ingredients');
    await page.getByRole('radio', { name: 'List' }).click();
    const hidden: string[] = [];
    await page.locator('#ingredient-search').focus();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      hidden.push(...(await obscured(page)));
    }
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Shift+Tab');
      hidden.push(...(await obscured(page)));
    }
    expect(hidden).toEqual([]);
  });

  for (const [layout, width] of [
    ['desktop', 1280],
    ['phone', 390],
  ] as const)
    test(`${layout}: grouped Explore, Cards and List: focus clears the stuck group headings`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, './?group=signal');
      // As above: the compare tray is open.
      await page.locator('[data-select]').first().check();
      const hidden: string[] = [];
      // Phones have no Cards / List pill: always the List.
      for (const view of width > 700 ? ['Cards', 'List'] : ['List']) {
        if (width > 700) await page.getByRole('radio', { name: view }).click();
        await page.locator('#results').getByTestId('group-heading').first().waitFor();
        await page.locator('#query').focus();
        for (let i = 0; i < 40; i++) {
          await page.keyboard.press('Tab');
          hidden.push(...(await obscured(page)));
        }
        for (let i = 0; i < 40; i++) {
          await page.keyboard.press('Shift+Tab');
          hidden.push(...(await obscured(page)));
        }
      }
      expect(hidden).toEqual([]);
    });

  test('Ingredient guide grouped: focus clears the stuck group headings', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, './?tab=ingredients&group=moa');
    const hidden: string[] = [];
    for (const view of ['Cards', 'List']) {
      await page.getByRole('radio', { name: view }).click();
      await page.locator('#ingredient-search').focus();
      for (let i = 0; i < 50; i++) {
        await page.keyboard.press('Tab');
        hidden.push(...(await obscured(page)));
      }
      for (let i = 0; i < 50; i++) {
        await page.keyboard.press('Shift+Tab');
        hidden.push(...(await obscured(page)));
      }
    }
    expect(hidden).toEqual([]);
  });

  test('the dialog keeps focus inside and returns it on close', async ({ page }) => {
    await open(page);
    const opener = productNames(page).first();
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#dialog-title')).toBeFocused();
    for (const key of ['Tab', 'Shift+Tab'])
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press(key);
        // Focus is in the dialog, or briefly on the browser's own UI (reported as body).
        expect(
          await page.evaluate(
            () =>
              document.activeElement === document.body ||
              !!document.activeElement?.closest('#dialog'),
          ),
        ).toBe(true);
      }
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe('axe: reading tabs', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('treatment guide with the glossary filtered, then empty', async ({ page }) => {
    await showTab(page, 'guide');
    await page.getByLabel('Filter abbreviations and terms').fill('label');
    await expectNoViolations(page);
    await page.getByLabel('Filter abbreviations and terms').fill('zzz');
    await expect(page.locator('#guide-terms dt')).toHaveCount(0);
    await expectNoViolations(page, '#guide-terms');
  });

  test('sources at phone width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await showTab(page, 'data');
    await expectNoViolations(page);
  });

  test('the contents links and Explore tags are reachable by keyboard', async ({ page }) => {
    await showTab(page, 'guide');
    const first = page
      .getByRole('navigation', { name: 'Treatment guide sections' })
      .getByRole('link')
      .first();
    await first.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'FRAC & IRAC groups' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#guide-frac')).toBeInViewport();
    const tag = page.locator('#guide-frac').getByTestId('explore-tag').first();
    await tag.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#count')).toBeFocused();
  });
});
