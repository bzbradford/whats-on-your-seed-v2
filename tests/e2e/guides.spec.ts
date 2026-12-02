// The reading tabs (Treatment guide, Sources & updates): table of contents and
// `#section` links, links into Explore with counts, the glossary filter, the citation
// copy button, and the phone layout.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { chips, fixtureCatalog, frames, hash, openApp, search } from './fixture';

/** Open `url` once the product list is in the DOM (it is hidden on the reading tabs). */
const open = (page: Page, url = './') => openApp(page, url, { state: 'attached' });

/** The number at the end of a tag's text ("FRAC 4 · 52" → 52). */
async function tagCount(tag: Locator) {
  const text = (await tag.textContent()) ?? '';
  return Number(/·\s*([\d,]+)\s*$/.exec(text)![1].replace(/,/g, ''));
}

/** Top of an element relative to the bottom of the (pinned) tab bar. */
const belowTabs = (target: Locator) =>
  target.evaluate((el) => {
    const bar = document.querySelector('[role="tablist"]')!.getBoundingClientRect().bottom;
    return el.getBoundingClientRect().top - bar;
  });

test.describe('table of contents and section links', () => {
  test('the guide lists its sections; a link scrolls below the tab bar and marks it', async ({
    page,
  }) => {
    await open(page, './?tab=guide');
    const toc = page.getByRole('navigation', { name: 'Treatment guide sections' });
    await expect(toc.getByRole('link')).toHaveText([
      'Treatment types',
      'FRAC & IRAC groups',
      'Signal words & warnings',
      'Best management practices',
      'Abbreviations & terms',
      'References & review dates',
    ]);
    await toc.getByRole('link', { name: 'Best management practices' }).click();
    await expect.poll(() => hash(page)).toBe('#guide-bmps');
    await expect.poll(() => belowTabs(page.locator('#guide-bmps'))).toBeGreaterThanOrEqual(0);
    expect(await belowTabs(page.locator('#guide-bmps'))).toBeLessThan(40);
    await expect(toc.getByRole('link', { name: 'Best management practices' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    // The contents stay in view beside the sections (desktop).
    await expect(toc).toBeInViewport();
    expect(await belowTabs(toc)).toBeGreaterThanOrEqual(0);
  });

  test('reading down the guide marks each section without re-adding scroll listeners', async ({
    page,
  }) => {
    // Count scroll listeners added (onScrollFrame's): re-subscribing removes and re-adds.
    await page.addInitScript(() => {
      const w = window as unknown as { scrollListeners: number };
      w.scrollListeners = 0;
      const add = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, fn, opts) {
        if (type === 'scroll') w.scrollListeners++;
        return add.call(this, type, fn, opts);
      };
    });
    await open(page, './?tab=guide');
    const toc = page.getByRole('navigation', { name: 'Treatment guide sections' });
    await expect(toc.locator('[aria-current="location"]')).toHaveText('Treatment types');
    const listeners = () =>
      page.evaluate(() => (window as unknown as { scrollListeners: number }).scrollListeners);
    const before = await listeners();
    const adds: number[] = [];
    for (const id of ['guide-signals', 'guide-frac', 'guide-terms']) {
      await page.evaluate((s) => document.getElementById(s)?.scrollIntoView(), id);
      // The section becomes current (what used to re-subscribe), then a frame for its effects.
      await expect(toc.locator(`a[href="#${id}"]`)).toHaveAttribute('aria-current', 'location');
      await frames(page, 1);
      adds.push(await listeners());
    }
    expect(adds).toEqual([before, before, before]);
  });

  test('a link to a section opens its tab there; leaving the tab drops it', async ({ page }) => {
    await open(page, './?tab=guide#guide-terms');
    await expect(page.locator('#guide-terms')).toBeInViewport();
    // Only the fragment: the section's tab opens.
    await open(page, './#sources-cite');
    await expect(page.locator('#tab-data')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#sources-cite')).toBeInViewport();
    await page.locator('#tab-products').click();
    await expect.poll(() => hash(page)).toBe('');
    await expect.poll(() => search(page)).toBe('');
  });

  test('Sources links to the guide’s signal-word section', async ({ page }) => {
    await open(page, './?tab=data');
    await page.locator('#sources-signals a[href="#guide-signals"]').click();
    await expect(page.locator('#tab-guide')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#guide-signals')).toBeInViewport();
  });
});

test.describe('links into Explore', () => {
  test('a FRAC group opens Explore with just that filter and the same count', async ({ page }) => {
    await open(page, './?q=maxim&tab=guide');
    const tag = page.locator('#guide-frac').getByRole('button', { name: /^FRAC 4\b/ });
    const n = await tagCount(tag);
    expect(n).toBeGreaterThan(0);
    await tag.click();
    await expect(page.locator('#tab-products')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#count')).toHaveText(`${n} products`);
    await expect(page.locator('#count')).toBeFocused();
    await expect(chips(page)).toHaveCount(1);
    await expect(page.locator('#query')).toHaveValue('');
  });

  test('treatment types, signal words and the glossary link to their products', async ({
    page,
  }) => {
    await open(page, './?tab=guide');
    for (const [selector, text] of [
      ['#guide-types', 'Fungicide'],
      ['#guide-signals', 'DANGER'],
      ['#guide-terms', 'FRAC 3'],
    ] as const) {
      await page.locator('#tab-guide').click();
      const tag = page
        .locator(selector)
        .getByTestId('explore-tag')
        .filter({ hasText: text })
        .first();
      const n = await tagCount(tag);
      await tag.click();
      await expect(page.locator('#count')).toHaveText(`${n} products`);
    }
  });

  test('a tag with no products stays focusable but leads nowhere', async ({ page }) => {
    // No restricted-use products: the Sources tab's "Restricted-use flag: Yes" tag counts 0.
    const catalog = fixtureCatalog() as unknown as {
      products: { safety?: { restricted_use?: boolean | null } }[];
    };
    for (const p of catalog.products) if (p.safety) p.safety.restricted_use = false;
    await openApp(page, './?tab=data', { state: 'attached', catalog });
    const tag = page
      .locator('#sources-signals')
      .getByRole('button', { name: /^Restricted-use flag/ });
    await expect(tag).toHaveText(/·\s*0$/);
    await expect(tag).toHaveAttribute('aria-disabled', 'true');
    // Not natively disabled (Playwright's toBeEnabled counts aria-disabled as disabled).
    await expect(tag).not.toHaveAttribute('disabled');
    await expect(tag).toHaveAttribute('title', /Show 0 products/);
    await tag.focus();
    await expect(tag).toBeFocused();
    await page.keyboard.press('Enter');
    await tag.click({ force: true });
    await expect(page.locator('#tab-data')).toHaveAttribute('aria-selected', 'true');
    // A tag with products is a plain button.
    const other = page.locator('#sources-signals').getByTestId('explore-tag').first();
    await expect(other).not.toHaveAttribute('aria-disabled');
  });

  test('each EPA site links to its products', async ({ page }) => {
    await open(page, './?tab=data');
    const rows = page.locator('#sources-sites tbody tr');
    await expect(rows).toHaveCount(14);
    const row = rows.filter({ hasText: 'Soybeans (seed treatment)' }).first();
    const n = (await row.locator('td').textContent())!.trim();
    await row.getByRole('button', { name: 'Soybeans (seed treatment)' }).click();
    await expect(page.locator('#count')).toHaveText(`${n} products`);
    await expect(chips(page)).toHaveCount(1);
  });
});

test.describe('abbreviations filter', () => {
  test('narrows the terms, announces the count and can be cleared', async ({ page }) => {
    await open(page, './?tab=guide');
    const terms = page.locator('#guide-terms dt');
    await expect(terms).toHaveCount(23);
    await page.getByLabel('Filter abbreviations and terms').fill('rup');
    await expect(terms).toHaveText(['RUP']);
    await expect(page.locator('#term-count')).toHaveText('1 of 23 terms');
    await expect(page.locator('#a11y-status')).toContainText('1 of 23 terms shown.');
    await page.getByLabel('Filter abbreviations and terms').fill('zzz');
    await expect(terms).toHaveCount(0);
    await expect(page.locator('#guide-terms')).toContainText('No terms match “zzz”.');
    await page.getByRole('button', { name: 'Clear filter' }).click();
    await expect(terms).toHaveCount(23);
  });
});

test.describe('citation', () => {
  test('Copy citation copies the text', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, './?tab=data');
    await page.locator('#copy-citation').click();
    await expect(page.locator('#toast')).toHaveText('Citation copied to the clipboard.');
    const text = await page.locator('#tool-citation').textContent();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  });

  test('where copying is blocked, the citation is selected instead', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new DOMException('no', 'NotAllowedError')) },
      });
      document.execCommand = () => false;
    });
    await open(page, './?tab=data');
    await page.locator('#copy-citation').click();
    await expect(page.locator('#toast')).toContainText('The citation is selected');
    const text = await page.locator('#tool-citation').textContent();
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(text);
  });
});

test.describe('phones (390 px)', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  for (const tab of ['guide', 'data'])
    test(`${tab}: no sideways overflow; the contents are a list above the sections`, async ({
      page,
    }) => {
      await open(page, './?tab=' + tab);
      const toc = page.getByRole('navigation', {
        name: tab === 'guide' ? 'Treatment guide sections' : 'Sources and updates sections',
      });
      await expect(toc).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      expect(await toc.evaluate((el) => getComputedStyle(el).position)).toBe('static');
    });
});
