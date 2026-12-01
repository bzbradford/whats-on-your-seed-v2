// The tabs' filter controls and their options (moved out of ProductsTab / IngredientsTab).
import { describe, expect, it } from 'vitest';
import {
  categoryOptions,
  facetCounts,
  filterOptions,
  LIST_FILTERS,
  PRODUCT_FILTER_CONTROLS,
  productChoices,
  resetFilters,
} from '../../src/lib/filters';
import {
  INGREDIENT_FILTER_CONTROLS,
  INGREDIENT_FILTERS,
  ingredientChoices,
  ingredientFilterOptions,
} from '../../src/lib/ingredients';
import { filterChoices } from '../../src/lib/multi-select';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const reference = catalog.ingredient_reference;

describe('filter controls', () => {
  it('Explore: every list filter but data quality, ids unique', () => {
    const fields = PRODUCT_FILTER_CONTROLS.map((c) => c.field);
    expect(new Set(fields)).toEqual(new Set(LIST_FILTERS.filter((f) => f !== 'quality')));
    const ids = PRODUCT_FILTER_CONTROLS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PRODUCT_FILTER_CONTROLS[0]).toEqual({
      field: 'sites',
      id: 'crop',
      label: 'Crop',
      all: 'All crops',
    });
  });

  it('Ingredient guide: every filter in order, ids unique', () => {
    expect(INGREDIENT_FILTER_CONTROLS.map((c) => c.field)).toEqual([...INGREDIENT_FILTERS]);
    const ids = INGREDIENT_FILTER_CONTROLS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('filter options', () => {
  it('filterChoices: label and short name per value; counts only when given', () => {
    const describe = (v: string) => ({ label: v.toUpperCase(), ...(v === 'b' && { short: 'B!' }) });
    expect(filterChoices(['a', 'b'], describe)).toEqual([
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B', short: 'B!' },
    ]);
    expect(filterChoices(['a', 'b'], describe, new Map([['a', 3]]))).toEqual([
      { value: 'a', label: 'A', count: 3 },
      { value: 'b', label: 'B', short: 'B!', count: 0 },
    ]);
  });

  it('Explore: crops and FRAC / IRAC groups have short names; counts from the facets', () => {
    const options = filterOptions(categoryOptions(catalog));
    const counts = facetCounts(catalog, resetFilters({ sort: 'name' }, catalog));
    const crops = productChoices('sites', options.sites, reference, counts.sites);
    expect(crops[0]).toMatchObject({ short: 'Alfalfa', count: expect.any(Number) });
    expect(crops[0].label).toBe(crops[0].value);
    const frac = productChoices('frac', ['3'], reference);
    expect(frac).toEqual([{ value: '3', label: '3 · DMI', short: '3' }]);
    const signal = productChoices('signal', ['NONE'], reference);
    expect(signal).toEqual([{ value: 'NONE', label: 'None reported by EPA' }]);
  });

  it('Ingredient guide: crops, chemical groups and MOA groups have short names', () => {
    const options = ingredientFilterOptions(catalog);
    const chem = ingredientChoices(catalog, 'chemistry', ['SDHI fungicides']);
    expect(chem[0].short).toBe('SDHI fungicides');
    expect(chem[0].label).toMatch(/^SDHI fungicides; /);
    const crops = ingredientChoices(catalog, 'sites', options.sites.slice(0, 1), new Map());
    expect(crops[0]).toMatchObject({ count: 0 });
    expect(crops[0].short).not.toMatch(/seed treatment/i);
    expect(ingredientChoices(catalog, 'review', ['awaiting'])).toEqual([
      { value: 'awaiting', label: 'Awaiting review' },
    ]);
  });
});
