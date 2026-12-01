// The URL is rebuilt on every state change, so its option lists are built once per
// catalog, not per call (categoryOptions alone takes ~20 ms on the full catalog).
import { describe, expect, it, vi } from 'vitest';
import { emptyFilters } from '../../src/lib/filters';
import { emptyIngredientFilters } from '../../src/lib/ingredients';
import { serializeState } from '../../src/lib/url-state';
import { fixtureCatalog } from './fixtures';

vi.mock('../../src/lib/filters', async (original) => {
  const actual = await original<typeof import('../../src/lib/filters')>();
  return { ...actual, categoryOptions: vi.fn(actual.categoryOptions) };
});
vi.mock('../../src/lib/ingredients', async (original) => {
  const actual = await original<typeof import('../../src/lib/ingredients')>();
  return { ...actual, ingredientFilterOptions: vi.fn(actual.ingredientFilterOptions) };
});

const { categoryOptions } = await import('../../src/lib/filters');
const { ingredientFilterOptions } = await import('../../src/lib/ingredients');

describe('URL rebuild cost', () => {
  it('builds the option lists once per catalog', () => {
    const catalog = fixtureCatalog();
    for (const tab of ['products', 'ingredients', 'products'] as const)
      serializeState(
        {
          tab,
          filters: emptyFilters(),
          productView: 'cards',
          page: 1,
          compare: [],
          dialog: { kind: 'ingredient', name: 'Thiram' },
          ingredients: { filters: emptyIngredientFilters(), view: 'cards' },
        },
        catalog,
      );
    expect(vi.mocked(categoryOptions)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(ingredientFilterOptions)).toHaveBeenCalledTimes(1);
    serializeState(
      {
        tab: 'products',
        filters: emptyFilters(),
        productView: 'cards',
        page: 1,
        compare: [],
        dialog: null,
      },
      fixtureCatalog(),
    );
    expect(vi.mocked(categoryOptions)).toHaveBeenCalledTimes(2);
  });
});
