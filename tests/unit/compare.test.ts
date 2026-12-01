import { describe, expect, it } from 'vitest';
import {
  MAX_COMPARE,
  STORAGE_KEY,
  comparisonProducts,
  loadSelection,
  matrixMatches,
  pickerMatches,
  pickerStatus,
  commonIngredients,
  saveSelection,
  selectedInCatalogOrder,
  setSelection,
} from '../../src/lib/compare';
import { haystack } from '../../src/lib/filters';
import { ref } from '../../src/lib/product-facts';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const ids = ['100-1648', '7969-441', '352-937', '100-1508'];

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

describe('comparison selection (ported from legacy logic_test)', () => {
  it('caps at four and keeps selection order', () => {
    let selected: string[] = [];
    for (const id of ids) {
      const r = setSelection(selected, catalog.products, id, true);
      expect(r.result).toBe('ok');
      selected = r.selected;
    }
    expect(selected).toHaveLength(MAX_COMPARE);
    const fifth = setSelection(selected, catalog.products, catalog.products[0].id, true);
    expect(fifth).toEqual({ selected, result: 'full' });
    expect(comparisonProducts(catalog, selected).map((p) => p.id)).toEqual(ids);
    // Re-adding a selected product is a no-op, not a refusal.
    expect(setSelection(selected, catalog.products, '100-1648', true)).toEqual({
      selected,
      result: 'ok',
    });
  });

  it('removes while preserving the order of the rest', () => {
    const r = setSelection(ids, catalog.products, '7969-441', false);
    expect(r.selected).toEqual(['100-1648', '352-937', '100-1508']);
  });

  it('refuses unknown products', () => {
    expect(setSelection([], catalog.products, 'nope', true).result).toBe('unknown');
  });

  it('lists the compare bar in catalog order', () => {
    const order = catalog.products.map((p) => p.id);
    const bar = selectedInCatalogOrder(catalog, ids).map((p) => p.id);
    expect(bar).toEqual([...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  });
});

describe('saved selection', () => {
  it('round-trips through storage, dropping unknown ids and capping at four', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(['gone', ...ids, '100-1585']) });
    expect(loadSelection(catalog.products, storage)).toEqual(ids);
    saveSelection(['100-1508'], storage);
    expect(storage.getItem(STORAGE_KEY)).toBe('["100-1508"]');
  });

  it('drops duplicate ids (a duplicate would break the keyed matrix columns)', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(['100-1508', '100-1508']) });
    expect(loadSelection(catalog.products, storage)).toEqual(['100-1508']);
  });

  it('survives blocked or broken storage (cross-origin iframes)', () => {
    const throwing = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;
    expect(loadSelection(catalog.products, throwing)).toEqual([]);
    expect(() => saveSelection(ids, throwing)).not.toThrow();
    expect(loadSelection(catalog.products, memoryStorage({ [STORAGE_KEY]: '{not json' }))).toEqual(
      [],
    );
    expect(loadSelection(catalog.products, null)).toEqual([]);
  });
});

describe('matrix picker', () => {
  it('searches names, alternate names and registration numbers, excluding selected', () => {
    expect(matrixMatches(catalog, [], 'Ilevo').map((p) => p.id)).toContain('7969-441');
    expect(matrixMatches(catalog, ['7969-441'], 'Ilevo').map((p) => p.id)).not.toContain(
      '7969-441',
    );
    expect(matrixMatches(catalog, [], 'no-such-product-xyz')).toHaveLength(0);
    expect(matrixMatches(catalog, ids, '')).toHaveLength(catalog.products.length - 4);
  });

  it("uses the product search's text without the FRAC / IRAC group text", () => {
    const reference = catalog.ingredient_reference;
    const p = catalog.products.find((x) => x.ingredients.some((a) => ref(reference, a).group))!;
    const names = haystack(reference, p, { groups: false });
    const all = haystack(reference, p);
    expect(all.startsWith(names + ' ')).toBe(true);
    expect(all).toContain(ref(reference, p.ingredients[0]).group.toLowerCase());
    // Spaces and case don't matter to the picker's terms.
    expect(matrixMatches(catalog, [], `  ${p.registration_number.toUpperCase()} `)).toContain(p);
  });

  it('ranks picker matches: exact EPA number, name start, name contains, then others', () => {
    const products = [
      { name: 'Zeta Seed', registration_number: '1-1', ingredients: [] },
      { name: 'Alpha Max', registration_number: '1-2', ingredients: [] },
      { name: 'Max Guard', registration_number: '1-3', ingredients: [] },
      { name: 'Other', registration_number: 'max', ingredients: [] },
      { name: 'Unrelated', registration_number: '1-5', ingredients: [] },
    ].map((p, i) => ({
      ...catalog.products[0],
      ...p,
      id: 'p' + i,
      registrant: p.name === 'Zeta Seed' ? 'Maxwell Co' : 'Acme',
      name_raw: '',
      registrant_raw: '',
      alternate_names_raw: '',
      aliases: [],
    }));
    const small = { ...catalog, products };
    const { products: found, total } = pickerMatches(small, [], 'max');
    expect(found.map((p) => p.name)).toEqual(['Other', 'Max Guard', 'Alpha Max', 'Zeta Seed']);
    expect(total).toBe(4);
    expect(pickerMatches(small, ['p2'], 'max').products.map((p) => p.name)).not.toContain(
      'Max Guard',
    );
    expect(pickerMatches(small, [], 'max', 2)).toEqual({
      products: found.slice(0, 2),
      total: 4,
    });
    expect(pickerMatches(small, [], '  ')).toEqual({ products: [], total: 0 });
  });

  it('finds a product by EPA number first in the real catalog', () => {
    expect(pickerMatches(catalog, [], '100-1508').products[0].id).toBe('100-1508');
  });

  it('describes matches, the cap and the prompt', () => {
    expect(pickerStatus(0, 0, 1, '')).toBe(
      'Search by product name, active ingredient, company or EPA number.',
    );
    expect(pickerStatus(3, 3, 1, 'max')).toBe('3 matches.');
    expect(pickerStatus(1, 1, 1, 'max')).toBe('1 match.');
    expect(pickerStatus(50, 120, 0, 'a')).toBe(
      'Showing the first 50 of 120 matches. Keep typing to narrow the list.',
    );
    expect(pickerStatus(0, 0, 2, 'zzz')).toMatch(/^No products match/);
    expect(pickerStatus(3, 3, 4, 'max')).toBe('Four products selected. Remove one to add another.');
  });

  it('suggests the most common active ingredients', () => {
    const top = commonIngredients(catalog, 3);
    expect(top).toHaveLength(3);
    const count = (name: string) =>
      catalog.products.filter((p) =>
        p.ingredients.some((a) => a.name.toLowerCase() === name.toLowerCase()),
      ).length;
    expect(count(top[0])).toBeGreaterThanOrEqual(count(top[1]));
    expect(count(top[1])).toBeGreaterThanOrEqual(count(top[2]));
  });
});
