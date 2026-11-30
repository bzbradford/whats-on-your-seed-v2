// Automated accessibility checks (axe-core, WCAG 2.0/2.1 A and AA) over each tab and the
// app's open states: dialogs, menus, the List view, the matrix, the phone drawer, ?embed.
// Each test asserts no violations; failures print the rule, impact and offending targets.

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { freezeClock, serveFixture } from './fixture';

async function open(page: Page, url = './') {
  await freezeClock(page);
  await serveFixture(page);
  await page.goto(url);
  await page.locator('.product').first().waitFor();
}

/** Run axe over the whole page and expect no WCAG A/AA violations. */
async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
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
    await page.locator('.product-name').click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await expectNoViolations(page);
  });

  test('ingredient dialog', async ({ page }) => {
    await page.locator('#query').fill('100-1508');
    await page.locator('.ingredient-pill[data-ingredient="Sedaxane"]').click();
    await expect(page.locator('#dialog-title')).toHaveText('Sedaxane');
    await expectNoViolations(page);
  });

  test('ingredient dialog from the ingredients tab', async ({ page }) => {
    await showTab(page, 'ingredients');
    await page.locator('#ingredients [data-ingredient]').first().click();
    await expect(page.locator('#dialog[open]')).toBeVisible();
    await expectNoViolations(page);
  });

  test('open accordion and filter select', async ({ page }) => {
    await page.getByRole('button', { name: 'Groups & EPA hazards' }).click();
    await page.locator('.site-picker summary').click();
    await page.getByRole('combobox', { name: 'EPA signal word' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expectNoViolations(page);
  });

  test('Download menu open', async ({ page }) => {
    await page.locator('#download-menu').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoViolations(page);
  });

  test('List view', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.locator('.product-list')).toBeVisible();
    await expectNoViolations(page);
  });

  test('applied filters and the compare tray', async ({ page }) => {
    await page.locator('#query').fill('100-1648');
    await page.locator('[data-select="100-1648"]').check();
    await expect(page.locator('#comparebar')).toBeVisible();
    await expect(page.locator('#applied .chip')).toHaveCount(1);
    await expectNoViolations(page);
  });

  test('matrix with two products', async ({ page }) => {
    for (const reg of ['100-1648', '7969-441']) {
      await page.locator('#query').fill(reg);
      await page.locator(`[data-select="${reg}"]`).check();
    }
    await page.locator('#compare').click();
    await expect(page.locator('.matrix-table')).toBeVisible();
    await page.locator('#matrix-body details summary').first().click();
    await expectNoViolations(page);
  });
});

test.describe('axe: phone layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }) => open(page));

  test('filter drawer open', async ({ page }) => {
    await page.locator('#mobile-filter').click();
    await expect(page.locator('#filters')).toBeVisible();
    await expectNoViolations(page);
  });

  test('List view', async ({ page }) => {
    await page.getByRole('radio', { name: 'List' }).click();
    await expectNoViolations(page);
  });
});

test('axe: ?embed', async ({ page }) => {
  await open(page, './?embed');
  await expectNoViolations(page);
});
