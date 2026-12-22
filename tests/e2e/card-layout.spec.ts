// Explore's product cards as the window narrows: two columns down to 880px and one below
// it, in both views (the List's rows are cards from 1100px down), and the Cards view's
// signal word and label link on one row.
import { expect, test, type Locator } from '@playwright/test';
import { openApp, productCards, productRows, rect } from './fixture';

/** Where `b` sits against `a`: beside it (their heights overlap) or below it. */
async function placed(a: Locator, b: Locator) {
  const [x, y] = [await rect(a), await rect(b)];
  return y.top >= x.bottom - 1 ? 'below' : y.left >= x.right - 1 ? 'beside' : 'overlapping';
}

for (const [width, side] of [
  [1100, 'beside'],
  [880, 'beside'],
  [879, 'below'],
  [720, 'below'],
] as const) {
  test(`List at ${width}px: the facts sit ${side} the ingredients`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openApp(page, './?view=list&q=100-1508');
    const row = productRows(page).first();
    const ingredients = row.getByTestId('ingredients');
    expect(await placed(row.getByTestId('product-name'), ingredients)).toBe('below');
    expect(await placed(ingredients, row.getByTestId('signal-word'))).toBe(side);
    expect(await placed(ingredients, row.getByTestId('crops'))).toBe(side);
    // Compare stays top right, beside the name.
    expect(await placed(row.getByTestId('product-name'), row.getByRole('checkbox'))).toBe('beside');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

  test(`Cards at ${width}px: the crop sites sit ${side} the ingredients`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openApp(page, './?view=cards&q=100-1508');
    const card = productCards(page).first();
    const ingredient = card.locator('[data-ingredient]').first();
    expect(await placed(ingredient, card.getByTestId('crop-sites'))).toBe(side);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('Cards: the label link shares the signal word’s row, and wraps below when narrow', async ({
  page,
}) => {
  await openApp(page, './?view=cards&q=42750-75');
  const card = productCards(page).first();
  const signal = card.getByText('EPA signal: DANGER');
  const label = card.getByRole('link', { name: /EPA-accepted label/ });
  expect(await placed(signal, label)).toBe('beside');
  await page.setViewportSize({ width: 720, height: 900 });
  await expect.poll(() => placed(signal, label)).toBe('below');
});
