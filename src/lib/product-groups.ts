// Explore's Group by (PLAN 4i): headed sections of the filtered products, built with
// the shared grouping rules (`grouping.ts`, as the Ingredient guide's). A product with
// several values (purposes, FRAC / IRAC groups, crops) is listed under each, so a
// grouped list can hold more rows than products; Explore pages through those rows.
// Framework-free.

import { SIGNAL_LABELS, SIGNAL_VALUES } from './filters';
import { cropFamily, count } from './format';
import {
  groupRows,
  listedRows,
  moaGroupKey,
  NO_MOA_KEY,
  type GroupKey,
  type Section,
} from './grouping';
import { compareMoaCodes, moaGroups, signalKey, type ReferenceMap } from './product-facts';
import type { Catalog, Product } from './types';

/**
 * How Explore can be divided into sections. Active ingredient isn't offered: ~190
 * sections, most products under several (the Ingredient guide and the Active ingredient
 * filter serve that question).
 */
export const PRODUCT_GROUPS = {
  none: 'None',
  purpose: 'Purpose',
  technology: 'Technology',
  manufacturer: 'Company',
  moa: 'MOA group',
  signal: 'Signal word',
  crop: 'Crop',
} as const;
export type ProductGroupBy = keyof typeof PRODUCT_GROUPS;

/** Groupings that can list a product more than once (it has several values). */
const MULTI: readonly ProductGroupBy[] = ['purpose', 'moa', 'crop'];

/** What a product with several values is listed under, for the note ("crops"). */
const PLURAL: Partial<Record<ProductGroupBy, string>> = {
  purpose: 'purposes',
  moa: 'FRAC / IRAC groups',
  crop: 'crops',
};

/** The sections a product is listed under. */
function productGroupKeys(
  p: Product,
  by: Exclude<ProductGroupBy, 'none'>,
  reference: ReferenceMap,
  cropOrder: (family: string) => number,
): GroupKey[] {
  switch (by) {
    case 'purpose':
      return p.purposes.length
        ? p.purposes.map((x) => ({ key: x, label: x, rank: 0 }))
        : [{ key: 'none', label: 'No purpose listed', rank: 1 }];
    case 'technology':
      return p.pesticide_type
        ? [{ key: p.pesticide_type, label: p.pesticide_type, rank: 0 }]
        : [{ key: 'none', label: 'Not supplied', rank: 1 }];
    case 'manufacturer':
      return [{ key: p.registrant, label: p.registrant, rank: 0 }];
    case 'moa': {
      const keys = (['frac', 'irac'] as const).flatMap((scheme) =>
        moaGroups(reference, p, scheme).map((code) => moaGroupKey(reference, scheme, code)),
      );
      return keys.length ? keys : [NO_MOA_KEY];
    }
    case 'signal': {
      const key = signalKey(p);
      return [{ key, label: SIGNAL_LABELS[key] ?? key, rank: SIGNAL_VALUES.indexOf(key) }];
    }
    case 'crop':
      return [...new Set(p.sites.map(cropFamily))].map((family) => ({
        key: family,
        label: family,
        rank: 0,
        sort: String(cropOrder(family)).padStart(4, '0'),
      }));
  }
}

/**
 * The (filtered, sorted) products in sections, or null when not grouped. Section order:
 * purposes, technologies and companies A–Z ("none" last); FRAC then IRAC groups in code
 * order, then products without one; signal words most severe first; crops in the
 * catalog's site order. The sort applies within sections.
 */
export function groupProducts(
  catalog: Catalog,
  products: readonly Product[],
  by: ProductGroupBy,
): Section<Product>[] | null {
  if (by === 'none') return null;
  const reference = catalog.ingredient_reference || {};
  const families = [...new Set((catalog.scope?.sites ?? []).map(cropFamily))];
  const cropOrder = (family: string) => {
    const i = families.indexOf(family);
    return i < 0 ? families.length : i;
  };
  return groupRows(
    products,
    (p) => productGroupKeys(p, by, reference, cropOrder),
    'pg-' + by,
    by === 'moa' ? compareMoaCodes : undefined,
  );
}

/**
 * The note under a grouped list when products appear more than once: "Products with
 * several crops are listed under each: 880 products, 1,204 listings." Null otherwise.
 */
export function groupNote(
  by: ProductGroupBy,
  products: number,
  sections: readonly Section<unknown>[] | null,
): string | null {
  if (!sections || !MULTI.includes(by)) return null;
  const listed = listedRows(sections);
  if (listed <= products) return null;
  return `Products with several ${PLURAL[by]} are listed under each: ${count(products, 'product')}, ${listed.toLocaleString()} listings.`;
}

/** A section heading's count ("412 products"). */
export function sectionCountText(n: number): string {
  return count(n, 'product');
}
