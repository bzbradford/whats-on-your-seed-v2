import { describe, expect, it } from 'vitest';
import { commonIngredients } from '../../src/lib/compare';
import { categoryOptions, facetCounts, filterProducts, resetFilters } from '../../src/lib/filters';
import { norm } from '../../src/lib/format';
import {
  findIngredient,
  ingredientDisplay,
  ingredientIdentities,
  ingredientKey,
  productsWithIngredient,
} from '../../src/lib/ingredient-identity';
import { findIngredientEntry, ingredientEntries } from '../../src/lib/ingredients';
import type { Catalog } from '../../src/lib/types';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();

/**
 * The fixture with a second spelling of one unreviewed ingredient on one product, and a
 * reviewed name that doesn't normalise to its key.
 */
function variants(): { catalog: Catalog; spelling: string; key: string } {
  const c = fixtureCatalog();
  const unreviewed = c.products
    .flatMap((p) => p.ingredients)
    .find((a) => !c.ingredient_reference[norm(a.name)])!;
  const key = norm(unreviewed.name);
  const spelling = unreviewed.name.toUpperCase() + '  ';
  const other = c.products.find((p) => !p.ingredients.some((a) => norm(a.name) === key))!;
  other.ingredients = [...other.ingredients, { ...unreviewed, name: spelling }];
  c.ingredient_reference['thiabendazole'] = {
    ...c.ingredient_reference['thiabendazole'],
    name: 'Thiabendazole (TBZ)',
  };
  return { catalog: c, spelling, key };
}

describe('ingredient identity', () => {
  it('one identity per key: record name, display name, reviewed', () => {
    const ids = ingredientIdentities(catalog);
    expect(new Set(ids.map((i) => i.key)).size).toBe(ids.length);
    const thiram = findIngredient(catalog, 'thiram')!;
    expect(thiram.key).toBe('thiram');
    expect(thiram.reviewed).toBe(true);
    expect(thiram.display).toBe(catalog.ingredient_reference.thiram.name);
    expect(ids.some((i) => !i.reviewed && i.display === i.name)).toBe(true);
    expect(ingredientIdentities(catalog)).toEqual(ids);
  });

  it('finds an ingredient by either name, in any case or spacing', () => {
    const { catalog: c } = variants();
    const tbz = findIngredient(c, ' THIABENDAZOLE (tbz) ')!;
    expect(tbz.key).toBe('thiabendazole');
    expect(findIngredient(c, 'thiabendazole')).toBe(tbz);
    expect(ingredientDisplay(c, 'Thiabendazole')).toBe('Thiabendazole (TBZ)');
    expect(findIngredient(c, 'not an ingredient')).toBeUndefined();
    expect(ingredientDisplay(c, 'not an ingredient')).toBe('not an ingredient');
    expect(ingredientKey('  Foo   Bar ')).toBe('foo bar');
  });

  it('spellings of one ingredient merge: one option, one guide entry, every product', () => {
    const { catalog: c, spelling, key } = variants();
    const listing = c.products.filter((p) => p.ingredients.some((a) => norm(a.name) === key));
    expect(productsWithIngredient(c.products, spelling)).toEqual(listing);
    const id = findIngredient(c, spelling)!;
    expect(categoryOptions(c).ingredient.filter((o) => norm(o) === key)).toEqual([id.display]);
    const f = resetFilters({ sort: 'name' }, c);
    expect(facetCounts(c, f).ingredient.get(id.display)).toBe(listing.length);
    for (const chosen of [id.display, spelling])
      expect(filterProducts(c, { ...f, ingredient: [chosen] }).products).toHaveLength(
        listing.length,
      );
    const entries = ingredientEntries(c).filter((e) => norm(e.key) === key);
    expect(entries).toHaveLength(1);
    expect(entries[0].count).toBe(listing.length);
    expect(findIngredientEntry(ingredientEntries(c), spelling)).toBe(entries[0]);
  });

  it('suggestions use reviewed display names only', () => {
    const { catalog: c } = variants();
    const names = commonIngredients(c, 50, 100);
    const reviewed = new Set(Object.values(c.ingredient_reference).map((r) => r.name));
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => reviewed.has(n))).toBe(true);
  });
});
