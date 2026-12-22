// One identity for an active ingredient across the app (filters, links, the dialog, the
// guide, the matrix's suggestions). Framework-free.
//
// An ingredient is its key: the name as EPA's records write it, ignoring case and
// spacing (`norm`), which is also the key of its reviewed classification
// (`ingredient_reference`). Each key has
//   - `name`: the records' spelling (the first A–Z when they differ), which the dialog,
//     the guide's entries and `ref()` look up;
//   - `display`: the reviewed reference name when there is one, else `name`, which the
//     Explore filter, its options, chips and `ai=` / `ingredient=` links use.
// Lookups accept either name in any case or spacing, and match by key.

import { norm } from './format';
import type { Catalog, Product } from './types';

/** An ingredient's key: its name ignoring case and spacing. */
export function ingredientKey(name: string): string {
  return norm(name);
}

export interface IngredientIdentity {
  key: string;
  /** The name as the records write it. */
  name: string;
  /** The reviewed reference name, else `name`. */
  display: string;
  /** Has a reviewed classification. */
  reviewed: boolean;
}

interface Index {
  byKey: Map<string, IngredientIdentity>;
  /** By the key of the display name, when it differs from the record key. */
  byDisplay: Map<string, IngredientIdentity>;
}

const cache = new WeakMap<Catalog, Index>();

function index(catalog: Catalog): Index {
  let found = cache.get(catalog);
  if (found) return found;
  const reference = catalog.ingredient_reference || {};
  const names = [...new Set(catalog.products.flatMap((p) => p.ingredients.map((a) => a.name)))];
  const byKey = new Map<string, IngredientIdentity>();
  for (const name of names.sort()) {
    const key = ingredientKey(name);
    if (byKey.has(key)) continue;
    const reviewed = reference[key];
    byKey.set(key, { key, name, display: reviewed?.name || name, reviewed: !!reviewed });
  }
  const byDisplay = new Map<string, IngredientIdentity>();
  for (const id of byKey.values()) {
    const key = ingredientKey(id.display);
    if (key !== id.key && !byKey.has(key) && !byDisplay.has(key)) byDisplay.set(key, id);
  }
  found = { byKey, byDisplay };
  cache.set(catalog, found);
  return found;
}

/** Every ingredient the catalog's products list, one per key, by record name A–Z. */
export function ingredientIdentities(catalog: Catalog): IngredientIdentity[] {
  return [...index(catalog).byKey.values()];
}

/** An ingredient by its record or display name (any case or spacing), else undefined. */
export function findIngredient(catalog: Catalog, name: string): IngredientIdentity | undefined {
  const { byKey, byDisplay } = index(catalog);
  const key = ingredientKey(name);
  return byKey.get(key) ?? byDisplay.get(key);
}

/** The display name for a record's ingredient name (the name itself when it isn't listed). */
export function ingredientDisplay(catalog: Catalog, name: string): string {
  return findIngredient(catalog, name)?.display ?? name;
}

const listings = new WeakMap<readonly Product[], Map<string, Product[]>>();

/**
 * Products listing an ingredient (by key, so any spelling of it), in catalog order. The
 * index of a catalog's products is built once.
 */
export function productsWithIngredient(
  products: readonly Product[],
  name: string,
): readonly Product[] {
  let byKey = listings.get(products);
  if (!byKey) {
    byKey = new Map();
    for (const p of products)
      for (const key of new Set(p.ingredients.map((a) => ingredientKey(a.name)))) {
        const listing = byKey.get(key);
        if (listing) listing.push(p);
        else byKey.set(key, [p]);
      }
    listings.set(products, byKey);
  }
  return byKey.get(ingredientKey(name)) ?? [];
}
