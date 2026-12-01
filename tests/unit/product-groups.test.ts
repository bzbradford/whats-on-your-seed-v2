import { describe, expect, it } from 'vitest';
import { emptyFilters, filterProducts, pageInfo, PAGE_SIZE } from '../../src/lib/filters';
import { listedRows, pageSections, sectionPage } from '../../src/lib/grouping';
import { cropFamily } from '../../src/lib/format';
import { groupNote, groupProducts, PRODUCT_GROUPS } from '../../src/lib/product-groups';
import { moaGroups, signalKey } from '../../src/lib/product-facts';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const products = filterProducts(catalog, { ...emptyFilters(), end: '' }).products;
const reference = catalog.ingredient_reference;
const labels = (by: keyof typeof PRODUCT_GROUPS) =>
  groupProducts(catalog, products, by)!.map((s) => s.label);

describe('Explore Group by', () => {
  it('none: not grouped', () => {
    expect(groupProducts(catalog, products, 'none')).toBeNull();
  });

  it('single-valued groupings list each product once', () => {
    for (const by of ['technology', 'manufacturer', 'signal'] as const)
      expect(listedRows(groupProducts(catalog, products, by)!)).toBe(products.length);
    expect(labels('signal')).toEqual(
      [
        'DANGER',
        'WARNING',
        'CAUTION',
        'None reported by EPA',
        'Not supplied / needs review',
      ].filter((l) => labels('signal').includes(l)),
    );
    const companies = labels('manufacturer');
    expect(companies).toEqual(
      [...companies].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
    );
  });

  it('several values: a product is listed under each; the sort holds within sections', () => {
    const crops = groupProducts(catalog, products, 'crop')!;
    const expected = products.reduce((n, p) => n + new Set(p.sites.map(cropFamily)).size, 0);
    expect(listedRows(crops)).toBe(expected);
    for (const s of crops) {
      const names = s.items.map((p) => p.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
    // Crop families in the catalog's site order.
    const order = [...new Set(catalog.scope.sites.map(cropFamily))];
    const shown = crops.map((s) => s.label);
    expect(shown).toEqual(order.filter((f) => shown.includes(f)));
  });

  it('MOA: FRAC then IRAC in code order, the shared labels, products without one last', () => {
    const moa = groupProducts(catalog, products, 'moa')!;
    const keys = moa.map((s) => s.label);
    expect(keys[0]).toBe('FRAC 1 · MBC');
    expect(keys).toContain('IRAC 4A · Neonicotinoids');
    expect(keys.at(-1)).toBe('No FRAC or IRAC group');
    const firstIrac = keys.findIndex((k) => k.startsWith('IRAC'));
    expect(keys.slice(firstIrac, -1).every((k) => k.startsWith('IRAC'))).toBe(true);
    const none = moa.at(-1)!.items;
    expect(
      none.every(
        (p) => !moaGroups(reference, p, 'frac').length && !moaGroups(reference, p, 'irac').length,
      ),
    ).toBe(true);
  });

  it('the note says when products are listed more than once', () => {
    const crops = groupProducts(catalog, products, 'crop')!;
    expect(groupNote('crop', products.length, crops)).toMatch(
      /^Products with several crops are listed under each: [\d,]+ products, [\d,]+ listings\.$/,
    );
    const signal = groupProducts(catalog, products, 'signal')!;
    expect(groupNote('signal', products.length, signal)).toBeNull();
    expect(groupNote('none', products.length, null)).toBeNull();
    expect(signalKey(products[0])).toBeTruthy();
  });

  it('paging: the listed rows, 25 a page; a section split by a page continues', () => {
    const crops = groupProducts(catalog, products, 'crop')!;
    const total = listedRows(crops);
    const info = pageInfo(total, 2, 'listings');
    expect(info.label).toBe(
      `26–50 of ${total.toLocaleString()} listings · Page 2 of ${Math.ceil(total / PAGE_SIZE)}`,
    );
    const page2 = pageSections(crops, 2, PAGE_SIZE);
    expect(page2.reduce((n, p) => n + p.items.length, 0)).toBe(PAGE_SIZE);
    if (crops[0].count > PAGE_SIZE) expect(page2[0].continued).toBe(true);
    const last = crops.length - 1;
    expect(pageSections(crops, sectionPage(crops, last, PAGE_SIZE), PAGE_SIZE).at(-1)!.index).toBe(
      last,
    );
  });
});
