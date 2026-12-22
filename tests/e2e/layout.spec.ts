// Layout that measures: the sticky stack, the hero, the toolbar rows, and where a tab
// switch leaves the page.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import { expect, test, type Locator } from '@playwright/test';
import {
  PINNED,
  chips,
  hero,
  openApp,
  productCards,
  productNames,
  productRows,
  rect,
  resultsHead,
  tabBar,
} from './fixture';

test.describe('sticky stack', () => {
  test('desktop: the tab bar and the search + toolbar row stay pinned', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page);
    for (const view of ['Cards', 'List']) {
      await page.getByRole('radio', { name: view }).click();
      // Mid-page (the List is short; at its end the sidebar's container pushes it up).
      await page.evaluate(() => window.scrollTo(0, 1200));
      await expect(tabBar(page)).toHaveClass(/stuck/);
      await expect(resultsHead(page)).toHaveClass(PINNED);
      const tabs = await rect(tabBar(page));
      const head = await rect(resultsHead(page));
      const filters = await rect(page.locator('#filters'));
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
        const th = await rect(page.getByRole('columnheader', { name: 'Product', exact: true }));
        expect(th.top).toBeCloseTo(head.bottom, 0);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  });

  test('phones: only the tab bar is pinned', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await page.evaluate(() => window.scrollTo(0, 3000));
    await expect(tabBar(page)).toHaveClass(/stuck/);
    expect((await rect(tabBar(page))).top).toBe(0);
    await expect(resultsHead(page)).not.toHaveClass(PINNED);
    await expect(page.locator('#query')).not.toBeInViewport();
  });

  test('focus returns below the pinned header', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page);
    const button = productNames(page).nth(12);
    await button.click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    const pinned = (await rect(resultsHead(page))).bottom;
    expect((await button.boundingBox())!.y).toBeGreaterThanOrEqual(pinned);
  });
});

test.describe('hero and tabs', () => {
  test('the title is on one line and the step strip is gone', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page);
    // The legacy step strip ("How to use this tool") is gone.
    await expect(page.getByLabel('How to use this tool')).toHaveCount(0);
    const lines = await page.getByRole('heading', { level: 1 }).evaluate((h) => {
      const r = document.createRange();
      r.selectNodeContents(h);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    expect(lines).toBe(1);
    // The hero (its short disclaimer included) leaves room for results on the first screen.
    await expect(productCards(page).first()).toBeInViewport();
  });

  test('phones: the tabs are one row that scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    const tops = await page
      .locator('[role=tab]')
      .evaluateAll(
        (tabs) => new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size,
      );
    expect(tops).toBe(1);
    expect(await tabBar(page).evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    await page.locator('#tab-data').click();
    const box = (await page.locator('#tab-data').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });

  test('?embed shows a slim banner instead of the full hero', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await openApp(page, './?embed');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(hero(page).getByText('Get to know the ingredients')).toBeHidden();
    // In a typical 600 px high frame, results still start on the first screen.
    await expect(productCards(page).first()).toBeInViewport();
  });
});

test.describe('hero', () => {
  for (const width of [1280, 390])
    test(`uses the full width without the removed art (${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openApp(page);
      // The title, its copy block (the h1's parent) and the hero's page-width shell (the
      // copy block's parent).
      const sizes = await page.getByRole('heading', { level: 1 }).evaluate((h1) => {
        const copy = h1.parentElement!;
        const shell = copy.parentElement!;
        const width = (e: Element) => e.getBoundingClientRect().width;
        const style = getComputedStyle(shell);
        return {
          inner: width(shell) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
          copy: width(copy),
          h1: width(h1),
        };
      });
      expect(sizes.copy).toBeCloseTo(sizes.inner, 0);
      expect(sizes.h1).toBeCloseTo(sizes.inner, 0);
    });
});

test('toolbar controls share one height, bottoms aligned (44 px; 40 px pinned)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  // Same order at every width (and in the page, so focus follows it).
  const controls = [
    page.locator('#query'),
    page.locator('#sort'),
    page.locator('#group'),
    page.getByRole('group', { name: 'Results view' }),
    page.locator('#download-menu'),
  ];
  const elements = await Promise.all(controls.map((c) => c.elementHandle()));
  /** The controls' boxes, measured in one go. */
  const measure = () =>
    page.evaluate(
      (els) =>
        els.map((e) => {
          const r = e!.getBoundingClientRect();
          return { h: Math.round(r.height), bottom: Math.round(r.bottom), x: r.x };
        }),
      elements,
    );
  for (const [scroll, h] of [
    [0, 44],
    [2000, 40],
  ] as const) {
    await page.evaluate((y) => scrollTo(0, y), scroll);
    if (scroll) await expect(resultsHead(page)).toHaveClass(PINNED);
    const b = await measure();
    expect(b.map((x) => x.h)).toEqual(controls.map(() => h));
    expect(new Set(b.map((x) => x.bottom)).size).toBe(1);
    const xs = (await measure()).map((x) => x.x);
    expect(xs).toEqual([...xs].sort((a, c) => a - c));
  }
});

test('Group by looks like a filter in use when set, with a × that clears it', async ({ page }) => {
  await openApp(page, './?group=signal');
  await expect(page.locator('#group')).toHaveClass(/active/);
  await expect(page.locator('#group-clear')).toHaveAccessibleName('Clear Group by');
  await page.locator('#group-clear').click();
  await expect(page.locator('#group')).toContainText('None');
  await expect(page.locator('#group')).not.toHaveClass(/active/);
  await expect(page.locator('#group')).toBeFocused();
  await expect(page.locator('#group-clear')).toHaveCount(0);
  await expect(page.locator('#results').getByTestId('group-heading')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('group')).toBeNull();
  // The Sort select has no default-clear: never shaded.
  await expect(page.locator('#sort')).not.toHaveClass(/active/);
});

test('phones (390 px): Sort and Group by share a row, then Filters and Download', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Group by in use: its × must fit too.
  await openApp(page, './?group=signal');
  const box = async (target: Locator) => (await target.boundingBox())!;
  const [sort, group, clear, filters, download] = await Promise.all(
    [
      page.locator('#sort'),
      page.locator('#group'),
      page.locator('#group-clear'),
      page.locator('#mobile-filter'),
      page.locator('#download-menu'),
    ].map(box),
  );
  const row = (a: { y: number; height: number }, b: { y: number }) =>
    Math.abs(a.y - b.y) < a.height / 2;
  // Sort and Group by: one row, each a fair share of it, not overlapping.
  expect(row(sort, group)).toBe(true);
  expect(sort.x + sort.width).toBeLessThanOrEqual(group.x);
  expect(sort.width).toBeGreaterThan(130);
  expect(group.width + clear.width).toBeGreaterThan(130);
  expect(clear.x + clear.width).toBeLessThanOrEqual(390 - 16 + 1);
  // Filters (left, filling the row) and Download (right, icon only) share the next row;
  // no Cards / List pill on phones.
  await expect(resultsHead(page).getByRole('group', { name: 'Results view' })).toHaveCount(0);
  expect(filters.y).toBeGreaterThanOrEqual(sort.y + sort.height);
  expect(row(filters, download)).toBe(true);
  expect(filters.x).toBeLessThanOrEqual(sort.x + 1);
  expect(filters.x + filters.width).toBeLessThan(download.x);
  await expect(page.locator('#download-menu')).toHaveAccessibleName('Download');
  expect(download.x + download.width).toBeCloseTo(group.x + group.width, 0);
});

test('applied filters stay in view in the pinned search row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, './?purpose=fungicide');
  const head = resultsHead(page);
  await expect(chips(head)).toHaveText(['Fungicide×']);
  await page.evaluate(() => scrollTo(0, 3000));
  await expect(head).toHaveClass(PINNED);
  const chip = chips(head).first();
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
  await openApp(page, './?q=maxim&view=list');
  const state = () =>
    page.evaluate(() => ({
      pinned: document.querySelector('[data-testid="results-head"]')!.classList.contains('pinned'),
      height: document.documentElement.scrollHeight,
    }));
  const before = await state();
  expect(before.pinned).toBe(false);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => (await state()).pinned).toBe(true);
  // Within sub-pixel rounding (heights are fractional; scrollHeight is whole pixels).
  expect(Math.abs((await state()).height - before.height)).toBeLessThanOrEqual(1);
});

test('switching tabs starts at the top of the new tab, not mid-page', async ({ page }) => {
  await openApp(page);
  // The new tab's content must start just under the tab bar, inside the viewport.
  const gap = (id: string) =>
    page.evaluate((panel) => {
      const tabs = document.querySelector('[role="tablist"]')!.getBoundingClientRect();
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
  await openApp(page, './?embed');
  const body = () => page.evaluate(() => document.body.scrollTop);
  await page.evaluate(() => document.body.scrollTo(0, 4000));
  expect(await body()).toBeGreaterThan(1000);
  const box = (await page.locator('#tab-matrix').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const gap = await page.evaluate(
    () =>
      document.getElementById('matrix')!.getBoundingClientRect().top -
      document.querySelector('[role="tablist"]')!.getBoundingClientRect().bottom,
  );
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(40);
});

test.describe('where the page lands', () => {
  const COMPARED = './?tab=products&view=cards';

  test('with a product picked, clicking text in a card leaves the page where it is', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openApp(page, COMPARED);
    await productCards(page).first().getByRole('checkbox').check();
    await expect(page.locator('#comparebar')).toBeVisible();
    const heading = productCards(page)
      .nth(1)
      .getByText(/^Active ingredients?/)
      .first();
    await heading.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    await heading.click();
    await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(5);
  });

  for (const [name, url, width] of [
    ['desktop', './', 1280],
    ['phone', './', 390],
    ['?embed', './?embed', 1280],
  ] as const)
    test(`Next shows the top of the new page (${name})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openApp(page, url);
      await page.getByRole('button', { name: 'Next →' }).click();
      await expect(page.locator('#count')).toBeFocused();
      const first = productCards(page).or(productRows(page)).first();
      await expect(first).toBeInViewport();
      // Not covered by whatever is pinned above it.
      const head = await rect(resultsHead(page));
      await expect.poll(async () => (await rect(first)).top - head.top).toBeGreaterThan(0);
    });

  test('focus stays in the filters when the window crosses the phone width', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await openApp(page);
    await page.locator('#crop').focus();
    for (const width of [390, 900]) {
      await page.setViewportSize({ width, height: 800 });
      await expect
        .poll(() => page.evaluate(() => document.activeElement !== document.body))
        .toBe(true);
    }
  });

  test('phone: a link to the last tab shows that tab in the tab row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await openApp(page, './?tab=data', { ready: (p) => p.locator('#tab-data') });
    await expect(page.locator('#tab-data')).toBeInViewport({ ratio: 0.9 });
  });
});
