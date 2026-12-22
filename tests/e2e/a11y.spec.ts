// Automated accessibility checks (axe-core, WCAG 2.0/2.1 A and AA) over each tab and the
// app's open states: dialogs, menus, the List view, the matrix, the phone drawer, ?embed.
// Each test asserts no violations; failures print the rule, impact and offending targets.
// A test's first scan covers the whole page; a later scan after a change confined to one
// region (a popup list, a menu, the filter row) scans that region only.

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  PINNED,
  chips,
  frames,
  groupHeadings,
  PRODUCTS,
  ingredientCards,
  ingredientRows,
  isFocused,
  openApp,
  productCards,
  productNames,
  productRows,
  rect,
} from './fixture';

// Axe scans of the whole page are slow, more so when the whole suite runs in parallel.
test.describe.configure({ timeout: 90_000 });

/** The matrix's product column headers. */
const matrixColumns = (page: Page) => page.locator('th[id^="matrix-col-"]');

/** Open `url` once the first product (Ingredient guide links: ingredient; matrix links:
 *  product column) shows; products and ingredients as a card or a List row (phones always
 *  show the List). */
const open = (page: Page, url = './') =>
  openApp(page, url, {
    ready: url.includes('tab=ingredients')
      ? (p) => ingredientCards(p).or(ingredientRows(p))
      : url.includes('tab=matrix')
        ? matrixColumns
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
});

test.describe('axe: matrix links', () => {
  const FOUR = './?tab=matrix&compare=100-1648,352-937,100-1508,7969-441';

  test('matrix with four products, scrolled, and its Download menu', async ({ page }) => {
    await open(page, FOUR);
    await expect(matrixColumns(page)).toHaveCount(4);
    await page.evaluate(() => scrollTo(0, 2000));
    await expectNoViolations(page);
    await page.locator('#matrix-download').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoViolations(page, MENU, '#matrix-download');
  });

  test('matrix with four products in a narrow window (sideways scrolling)', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await open(page, FOUR);
    const scroller = page.getByRole('region', { name: 'Selected product comparison' });
    await expect(scroller).toBeVisible();
    await expect(scroller).toHaveAttribute('tabindex', '0');
    await page.evaluate(() => scrollTo(0, 1500));
    await expectNoViolations(page);
  });

  test('phone: matrix with two products', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, './?tab=matrix&compare=100-1648,352-937');
    await expect(matrixColumns(page)).toHaveCount(2);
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

  test('no matches', async ({ page }) => {
    await page.locator('#ingredient-search').fill('zzzz');
    await expect(page.locator('#ingredients').getByText('No matching ingredients.')).toBeVisible();
    await expectNoViolations(page);
  });
});

test('axe: Ingredient guide grouped by type: cards, then the List', async ({ page }) => {
  await open(page, './?tab=ingredients&group=type');
  await expect(groupHeadings(page)).toHaveCount(4);
  await expectNoViolations(page);
  await page.getByRole('radio', { name: 'List' }).click();
  await expect(groupHeadings(page.getByTestId('ingredient-list'))).toHaveCount(4);
  await expectNoViolations(page, '#ingredients');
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
  /** The parts of the page that pin or float over it. Group by headings stick too (cards:
   *  the band; the List: its heading row's cell, except the Ingredient guide's trait
   *  sub-group rows, which don't stick). The `stuck` / `pinned` classes are the sticky state
   *  under test. */
  const TRAY = '#comparebar';
  const TABS = '[role="tablist"].stuck';
  const EXPLORE_HEAD = '[data-testid="results-head"].pinned';
  const GUIDE_HEAD = '[data-testid="ingredient-head"].pinned';
  const GROUP_BAND = '[data-testid="group-head"]:not(td > *)';
  const GROUP_ROW = '[data-testid="group-row"]:not(:has(h4)) > td';

  /** `hidden`: where the focused element is under one of those parts, if anywhere;
   *  `pinned`: the parts in their pinned place now; `bottom`: the lowest edge of those
   *  pinned to the top. */
  const obscured = (page: Page) =>
    page.evaluate(
      (selectors) => {
        const e = document.activeElement as HTMLElement;
        const a = e.getBoundingClientRect();
        const parts = selectors.flatMap((sel) =>
          [...document.querySelectorAll<HTMLElement>(sel)].map((o) => ({
            sel,
            o,
            b: o.getBoundingClientRect(),
          })),
        );
        const hidden = parts.filter(({ sel, o, b }) => {
          if (o.contains(e) || o.closest('tr')?.contains(e)) return false;
          const overlaps =
            b.height > 0 &&
            Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) &&
            Math.min(a.right, b.right) > Math.max(a.left, b.left);
          if (!overlaps || !sel.includes('group')) return overlaps;
          // Stuck List headings pile up (each covers the one before): only the one drawn
          // over the focused element's centre hides it.
          const top = document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2);
          return !!top && o.contains(top);
        });
        const pinned = parts.filter(
          ({ sel, o, b }) =>
            b.height > 0 &&
            (!sel.includes('group') || Math.abs(b.top - parseFloat(getComputedStyle(o).top)) <= 1),
        );
        return {
          hidden: hidden.map(({ sel }) => `${e.outerHTML.slice(0, 80)} under ${sel}`),
          pinned: pinned.map(({ sel }) => sel),
          bottom: Math.max(
            0,
            ...pinned.filter((p) => p.sel !== '#comparebar').map((p) => p.b.bottom),
          ),
        };
      },
      [TRAY, TABS, EXPLORE_HEAD, GUIDE_HEAD, GROUP_BAND, GROUP_ROW],
    );

  /**
   * Tab over every part of a results page that can hide focus, `n` presses each: from the
   * search box through its toolbar; down from `item` at the bottom edge of the window (where
   * the compare tray floats); and back up from `item` at the top edge (under the pinned head
   * and group heading). `item` is a control some screens down the results. Expects focus
   * never hidden, and the parts in `over` pinned on the way up.
   */
  async function tabThrough(page: Page, n: number, search: Locator, item: Locator, over: string[]) {
    const hidden: string[] = [];
    const walk = async (key: 'Tab' | 'Shift+Tab') => {
      const pinned = new Set<string>();
      for (let i = 0; i < n; i++) {
        await page.keyboard.press(key);
        const now = await obscured(page);
        hidden.push(...now.hidden);
        now.pinned.forEach((sel) => pinned.add(sel));
      }
      return [...pinned];
    };
    const scrollY = () => page.evaluate(() => window.scrollY);
    /** Focus `item` and scroll it to an edge of the window. */
    const focusAt = async (block: ScrollLogicalPosition) => {
      await item.focus();
      await item.evaluate((el, block) => el.scrollIntoView({ block }), block);
      await frames(page);
    };
    await search.focus();
    await walk('Tab');

    await focusAt('end');
    const low = await scrollY();
    await walk('Tab');
    expect(await scrollY(), 'Tab went past the bottom edge').toBeGreaterThan(low);

    // Just below the pinned parts, so the controls before it are behind them.
    await focusAt('start');
    const gap = (await rect(item)).top - (await obscured(page)).bottom;
    await page.evaluate((y) => window.scrollBy(0, y), gap - 4);
    const high = await scrollY();
    expect(await walk('Shift+Tab')).toEqual(expect.arrayContaining(over));
    expect(await scrollY(), 'Shift+Tab went past the top edge').toBeLessThan(high);

    expect(hidden).toEqual([]);
  }

  /** A product's label link some screens down: the controls before it are right above it, so
   *  they start behind whatever is pinned there. */
  const labelLink = (page: Page) => page.getByTestId('label-action').nth(10);

  for (const [layout, width, over] of [
    ['desktop', 1280, [TRAY, TABS, EXPLORE_HEAD]],
    ['phone', 390, [TRAY, TABS]],
  ] as const)
    test(`${layout}: focus is never hidden under the pinned header or the trays`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await page.locator('[data-select]').first().check();
      await expect(page.locator('#comparebar')).toBeVisible();
      await tabThrough(page, 12, page.locator('#query'), labelLink(page), [...over]);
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
    await tabThrough(page, 12, page.locator('#query'), labelLink(page), [TABS]);
  });

  test('Ingredient guide: focus is never hidden under its pinned head', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, './?tab=ingredients&view=list');
    await tabThrough(
      page,
      12,
      page.locator('#ingredient-search'),
      page.getByTestId('show-products').nth(40),
      [TABS, GUIDE_HEAD],
    );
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
      // Phones have no Cards / List pill: always the List.
      for (const view of width > 700 ? ['Cards', 'List'] : ['List']) {
        if (width > 700) await page.getByRole('radio', { name: view }).click();
        await page.locator('#results').getByTestId('group-heading').first().waitFor();
        await tabThrough(page, 12, page.locator('#query'), labelLink(page), [
          TRAY,
          TABS,
          view === 'Cards' ? GROUP_BAND : GROUP_ROW,
        ]);
      }
    });

  test('Ingredient guide grouped: focus clears the stuck group headings', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, './?tab=ingredients&group=moa');
    for (const view of ['Cards', 'List']) {
      await page.getByRole('radio', { name: view }).click();
      await tabThrough(
        page,
        12,
        page.locator('#ingredient-search'),
        page.getByTestId('show-products').nth(30),
        [TABS, GUIDE_HEAD, view === 'Cards' ? GROUP_BAND : GROUP_ROW],
      );
    }
  });

  test('the dialog keeps focus inside and returns it on close', async ({ page }) => {
    await open(page);
    const opener = productNames(page).first();
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#dialog-title')).toBeFocused();
    // Back over the dialog's start to its last controls, then forward over its end again.
    const last = page.locator('#dialog').locator('a, button').last();
    let wrapped = false;
    for (const key of [...Array(4).fill('Shift+Tab'), ...Array(6).fill('Tab')]) {
      await page.keyboard.press(key);
      // Focus is in the dialog, or briefly on the browser's own UI (reported as body).
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            !!document.activeElement?.closest('#dialog'),
        ),
      ).toBe(true);
      wrapped ||= await isFocused(last);
    }
    expect(wrapped).toBe(true);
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
