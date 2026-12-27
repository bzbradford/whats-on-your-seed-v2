// The page around the tabs: guides and sources, printing, the dialog, loading, the
// favicon and ?embed.
// Pages build, on the frozen 2026-10-19 fixture and clock, so counts stay stable.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  closeMenu,
  dialogBody,
  download,
  fixtureCatalog,
  fixtureJson,
  freezeClock,
  hero,
  ingredientCards,
  openApp,
  toolNotes,
  openDownloads,
  productCards,
  productNames,
  productRows,
} from './fixture';

test.describe('guides and sources', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('the notes name EPA as the live source and the others as saved references', async ({
    page,
  }) => {
    await expect(
      toolNotes(page).getByText('EPA APPRIL data · saved Greenbook & CDMS references'),
    ).toBeVisible();
  });

  test('the notes link to the full disclaimer in the footer', async ({ page }) => {
    // The legacy decorative hero art (an <img>) is not shipped.
    await expect(hero(page).locator('img')).toHaveCount(0);
    await toolNotes(page)
      .getByRole('link', { name: /Full disclaimer/ })
      .click();
    await expect(page.locator('#tool-disclaimer')).toBeFocused();
    await expect(page.locator('#tool-disclaimer-title')).toBeInViewport();
    // No fragment in the address (the URL sync owns it).
    expect(new URL(page.url()).hash).toBe('');
  });

  test('ingredient guide search', async ({ page }) => {
    await page.locator('#tab-ingredients').click();
    await expect(page.locator('#ingredient-count')).toHaveText(/^\d+ ingredients$/);
    await page.locator('#ingredient-search').fill('metalaxyl');
    expect(await ingredientCards(page.locator('#ingredient-grid')).count()).toBeGreaterThan(0);
    await expect(page.locator('#a11y-status')).toContainText('found.');
    await page.locator('#ingredient-grid [data-ingredient]').first().click();
    await expect(page.locator('#dialog-body')).toContainText('catalog product');
  });

  test('treatment guide, its links and the fact sheet', async ({ page }) => {
    await page.locator('#tab-guide').click();
    for (const text of ['Best management practices', 'FRAC Code List 2026', 'EPA signal words'])
      await expect(page.locator('#guide')).toContainText(text);
    for (const term of ['DANGER', 'WARNING', 'CAUTION', 'Not supplied'])
      await expect(page.locator('#guide')).toContainText(term);
    await expect(page.locator('#guide')).toContainText('Keep treated seed out of food');
    const file = await download(page, () =>
      page
        .locator('#guide')
        .getByRole('link', { name: /fact sheet/ })
        .click(),
    );
    expect(file.bytes.subarray(0, 4).toString()).toBe('%PDF');
    await page.locator('#guide [data-tab="ingredients"]').click();
    await expect(page.locator('#tab-ingredients')).toBeFocused();
    await expect(page.locator('#ingredients')).toBeVisible();
  });

  test('abbreviations guide (brought forward) sits in the treatment guide', async ({ page }) => {
    await page.locator('#tab-guide').click();
    await expect(page.locator('#guide #guide-terms h3')).toHaveText('Abbreviations & terms');
    await expect(page.locator('#guide-terms dt')).toHaveCount(23);
    for (const term of ['PPE', 'SDS', 'RUP'])
      await expect(page.locator('#guide-terms dt', { hasText: term })).toHaveCount(1);
  });

  for (const view of ['products', 'ingredients', 'guide', 'data'])
    test(`Print this view prints the ${view} tab with the disclaimer`, async ({ page }) => {
      await page.locator(`#tab-${view}`).click();
      await page.evaluate(() => {
        const w = window as unknown as { prints: number };
        w.prints = 0;
        window.print = () => void w.prints++;
      });
      // Products: the Download menu; the other tabs keep a small Print this view button.
      if (view === 'products') {
        await openDownloads(page);
        await page.locator('#print-results').click();
      } else if (view === 'ingredients') {
        await page.locator('#ingredient-download').click();
        await page.locator('#ingredient-print').click();
      } else
        await page.locator(`#${view}`).getByRole('button', { name: 'Print this view' }).click();
      expect(await page.evaluate(() => (window as unknown as { prints: number }).prints)).toBe(1);
      // The print layout shows this view's content and hides the controls.
      await page.emulateMedia({ media: 'print' });
      /** Rendered (neither it nor an ancestor is display: none). */
      const shown = (target: Locator) => target.evaluate((el) => el.checkVisibility());
      const panel = page.locator(`#${view}`);
      const content = {
        products: page.getByTestId('workspace'),
        ingredients: page.locator('#ingredient-grid'),
        guide: panel.getByTestId('doc-body'),
        data: panel.getByTestId('doc-body'),
      }[view]!;
      expect(await shown(panel)).toBe(true);
      expect(await shown(content)).toBe(true);
      expect(await shown(page.locator('#filters'))).toBe(false);
      expect(await shown(page.getByRole('contentinfo'))).toBe(true);
      expect(
        await shown(
          view === 'products'
            ? page.locator('#download-menu')
            : view === 'ingredients'
              ? page.locator('#ingredient-download')
              : panel.getByRole('button', { name: 'Print this view', includeHidden: true }),
        ),
      ).toBe(false);
      await page.emulateMedia({ media: 'screen' });
    });

  test('printing: an open menu never prints; cards print portrait, tables landscape', async ({
    page,
  }) => {
    const bodyPage = () => page.evaluate(() => getComputedStyle(document.body).page);
    // An open Download menu (still open while the print dialog shows) isn't printed.
    await openDownloads(page);
    const menu = page.getByRole('menu', { includeHidden: true });
    await expect(menu).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    expect(await menu.evaluate((el) => el.checkVisibility())).toBe(false);
    expect(await bodyPage()).toBe('auto');
    await page.emulateMedia({ media: 'screen' });
    await page.keyboard.press('Escape');
    // The List view and the matrix print on the landscape page type; a dialog portrait.
    await page.getByRole('radio', { name: 'List' }).click();
    await productRows(page).first().waitFor();
    await page.emulateMedia({ media: 'print' });
    expect(await bodyPage()).toBe('wide');
    await page.emulateMedia({ media: 'screen' });
    await productNames(page).first().click();
    await page.emulateMedia({ media: 'print' });
    expect(await bodyPage()).toBe('auto');
    await page.emulateMedia({ media: 'screen' });
    await page.keyboard.press('Escape');
    // The matrix: portrait while empty (guidance only), landscape once it has a table.
    await page.locator('#tab-matrix').click();
    await page.emulateMedia({ media: 'print' });
    expect(await bodyPage()).toBe('auto');
    await page.emulateMedia({ media: 'screen' });
    await page.locator('#tab-products').click();
    await page.locator('[data-select]').first().check();
    await page.locator('#tab-matrix').click();
    await page.emulateMedia({ media: 'print' });
    expect(await bodyPage()).toBe('wide');
    await page.emulateMedia({ media: 'screen' });
  });

  test('the dialog links to the treatment guide', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await productNames(page).click();
    await page.locator('#dialog-body [data-tab="guide"]').click();
    await expect(page.locator('#dialog')).toBeHidden();
    await expect(page.locator('#guide')).toBeVisible();
    await expect(page.locator('#tab-guide')).toBeFocused();
  });

  test('data currency: EPA data date, last change and update history (no check time)', async ({
    page,
  }) => {
    await expect(page.locator('#data-mode')).toHaveText('EPA data as of Sep 21, 2026');
    // No notice when all is well; details above the tabs and the footer (the result
    // count line carries only the count and any grouping note).
    await expect(page.locator('#notice')).toHaveText('');
    await expect(page.locator('#notice')).toHaveClass(/\bsr-only\b/);
    await expect(page.locator('#products').getByTestId('result-status')).not.toContainText(
      'EPA data as of',
    );
    await expect(page.locator('#catalog-details')).toContainText('EPA workbook loaded');
    await expect(page.locator('#catalog-details')).toContainText('Catalog last changed');
    await expect(page.locator('#catalog-details')).not.toContainText('retrieval');
    await page.locator('#tab-data').click();
    const currency = page.locator('#sources-currency');
    await expect(currency.locator('h3')).toHaveText('Data currency & update history');
    expect(await currency.locator('tbody tr').count()).toBeGreaterThan(0);
    await expect(currency).toContainText('weekly, on Mondays at 6:30 a.m.');
    await expect(page.locator('#data')).not.toContainText('Latest official retrieval');
    await expect(page.locator('#data')).not.toContainText('daily');
    await expect(page.locator('#data')).not.toContainText('State registration');
  });

  test('about, citation and disclaimer (brought forward)', async ({ page }) => {
    await page.locator('#tab-data').click();
    await expect(page.locator('#sources-about h3')).toHaveText('About this tool and how to use it');
    await expect(page.locator('#tool-citation')).toContainText('Catalog imported Oct 19, 2026');
    await expect(page.locator('#tool-citation')).toContainText(
      'https://seed-treatments.cpn-tools.workers.dev/',
    );
    await expect(page.getByRole('contentinfo')).toContainText('Educational reference only.');
    await expect(page.getByRole('contentinfo')).not.toContainText('not been reviewed');
    await expect(page.locator('#tool-disclaimer-title')).toContainText(
      'Disclaimer & limitation of liability',
    );
    // Acknowledgments CPN asked for: EPA's data credit and the USDA NIFA funding statement.
    await expect(page.getByRole('contentinfo')).toContainText(
      'Active Pesticide Product Registration Informational Listing (APPRIL)',
    );
    await expect(page.getByRole('contentinfo')).toContainText('2026-70006-46985');
    await expect(page.locator('#tool-disclaimer')).toBeVisible();
    await expect(page.locator('#tool-disclaimer')).toContainText('is an educational reference');
    await expect(page.locator('#tool-disclaimer')).not.toContainText('Proposed language');
  });
});

test.describe('before the catalog loads', () => {
  test('pager is hidden and exports are disabled', async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await freezeClock(page);
    await page.route('**/data/catalog.json', async (route) => {
      await gate;
      await route.fulfill({
        contentType: 'application/json',
        body: fixtureJson(),
      });
    });
    await page.goto('./');
    await expect(page.locator('#notice')).toHaveText('Loading the database…');
    await expect(page.locator('#pager')).toBeHidden();
    await openDownloads(page);
    await expect(page.locator('#export')).toBeDisabled();
    await expect(page.locator('#export-labels')).toBeDisabled();
    await closeMenu(page);
    release();
    await expect(page.locator('#count')).toHaveText('880 products');
    await expect(page.locator('#pager')).toBeVisible();
    await openDownloads(page);
    await expect(page.locator('#export')).toBeEnabled();
    await closeMenu(page);
  });

  test('a search typed while it loads is kept', async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await freezeClock(page);
    await page.route('**/data/catalog.json', async (route) => {
      await gate;
      await route.fulfill({ contentType: 'application/json', body: fixtureJson() });
    });
    await page.goto('./');
    await page.locator('#query').fill('cruiser');
    release();
    await expect(page.locator('#count')).toHaveText(/^\d{1,2} products$/);
    await expect(page.locator('#query')).toHaveValue('cruiser');
  });
});

test('site counts come from the catalog scope, not hard-coded copy', async ({ page }) => {
  const catalog = fixtureCatalog() as ReturnType<typeof fixtureCatalog> & {
    scope: { sites: string[] };
  };
  const used = new Set(catalog.products.flatMap((p) => (p as { sites?: string[] }).sites ?? []));
  catalog.scope.sites = catalog.scope.sites.filter((site) => used.has(site)).slice(0, 13);
  catalog.products = catalog.products.filter((p) =>
    ((p as { sites?: string[] }).sites ?? []).every((s) => catalog.scope.sites.includes(s)),
  );
  await openApp(page, './', { catalog, ready: productCards });
  await expect(toolNotes(page).getByText('13 seed-treatment sites')).toBeVisible();
  await page.getByRole('tab', { name: /Sources/ }).click();
  await expect(page.getByText('All 13 site names are matched exactly')).toBeVisible();
});

test.describe('detail dialog', () => {
  test('a click on the backdrop closes it; a click inside does not', async ({ page }) => {
    await openApp(page);
    await productCards(page).locator('[data-ingredient]').first().click();
    const dialog = page.locator('#dialog');
    await expect(dialog).toBeVisible();
    // Clicking the title: no focus ring (mouse), dialog stays open.
    await page.locator('#dialog-title').click();
    await expect(dialog).toBeVisible();
    expect(
      await page.locator('#dialog-title').evaluate((el) => getComputedStyle(el).outlineStyle),
    ).toBe('none');
    // Drag from inside to outside: stays open.
    const box = (await dialog.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    // Backdrop click: closes.
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
  });

  test('ingredient pills and the dialog tags show purpose icons, aligned', async ({ page }) => {
    await openApp(page);
    const pill = productCards(page).locator('[data-ingredient]').first();
    await expect(pill.locator('svg use')).toHaveAttribute(
      'href',
      /#icon-(fungus|bug|worm|seed|flask)/,
    );
    await pill.click();
    const tags = dialogBody(page).getByTestId('ingredient-tags').locator(':scope > *');
    const [a, b] = [(await tags.nth(0).boundingBox())!, (await tags.nth(1).boundingBox())!];
    expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(1.5);
  });
});

test('the CPN badge is the favicon (32 px and a 180 px touch icon)', async ({ page }) => {
  await openApp(page);
  for (const [rel, size] of [
    ['icon', 32],
    ['apple-touch-icon', 180],
  ] as const) {
    const href = await page.locator(`link[rel="${rel}"]`).getAttribute('href');
    const res = await page.request.get(new URL(href!, page.url()).href);
    expect(res.ok()).toBe(true);
    expect(res.headers()['content-type']).toBe('image/png');
    const png = await res.body();
    expect(png.readUInt32BE(16)).toBe(size); // IHDR width
  }
});

// On the CPN tools site the app is served under /seed-treatments/, by a router that strips the prefix.
test.describe('on the tools site', () => {
  const toolbar = (page: Page) => page.getByRole('navigation', { name: 'Tools' });

  test.beforeEach(async ({ page }) => {
    await page.route('**/seed-treatments/**', async (route) => {
      const url = route.request().url().replace('/seed-treatments/', '/');
      await route.fulfill({ response: await route.fetch({ url }) });
    });
  });

  test('the toolbar links the other tools and marks this one', async ({ page }) => {
    await openApp(page, './seed-treatments/');
    await expect(toolbar(page).locator('[aria-current=page]')).toHaveText('Seed treatments');
    await expect(toolbar(page).getByRole('link', { name: 'Fungicide ROI' })).toHaveAttribute(
      'href',
      '/fungicide-roi/',
    );
    await expect(hero(page)).toContainText('Seed treatment database');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What’s on your seed?');
    await expect(page.locator('#build-label')).toHaveCount(0);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
  });

  test('it scrolls away and leaves the tab bar pinned to the top', async ({ page }) => {
    await openApp(page, './seed-treatments/');
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(toolbar(page)).not.toBeInViewport();
    await expect
      .poll(async () => (await page.getByRole('tablist').boundingBox())!.y)
      .toBeLessThan(20);
  });

  test('it is not embedded or printed', async ({ page }) => {
    await openApp(page, './seed-treatments/');
    await page.emulateMedia({ media: 'print' });
    await expect(toolbar(page)).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await openApp(page, './seed-treatments/?embed');
    await expect(toolbar(page)).toBeHidden();
  });

  for (const width of [320, 700, 1100])
    test(`nothing overflows at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openApp(page, './seed-treatments/');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    });
});

test('elsewhere the page keeps its own header, with no links to the other tools', async ({
  page,
}) => {
  await openApp(page);
  await expect(page.locator('#build-label')).toHaveText('Seed treatment database');
  await expect(page.getByRole('navigation', { name: 'Tools' })).toHaveCount(0);
});

test.describe('embedding', () => {
  test('?embed hides the page header', async ({ page }) => {
    await openApp(page, './?embed');
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('#count')).toHaveText('880 products');
  });

  test('works with storage blocked (cross-origin iframe)', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openApp(page);
    await page.locator('#query').fill('100-1508');
    await page.locator('[data-select="100-1508"]').check();
    await expect(page.locator('#selected-count')).toHaveText('1 of 4 products selected');
    expect(errors).toEqual([]);
  });

  test('outbound links open in a new tab', async ({ page }) => {
    await openApp(page);
    const sameTab = await page
      .locator('a[href^="http"]')
      .evaluateAll((links) =>
        links
          .filter((a) => a.getAttribute('target') !== '_blank')
          .map((a) => a.getAttribute('href')),
      );
    expect(sameTab).toEqual([]);
    await expect(page.getByRole('link', { name: /^Crop Protection Network home/ })).toHaveAttribute(
      'rel',
      /noopener/,
    );
  });
});

test('?embed prints every page, not only the first screen', async ({ page }) => {
  await openApp(page, './?embed&view=cards');
  const pdf = (await page.pdf()).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g)!.length).toBeGreaterThan(3);
});
