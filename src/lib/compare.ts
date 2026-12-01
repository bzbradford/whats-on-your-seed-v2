// Comparison selection (at most MAX_COMPARE, insertion order) and the matrix picker search.

import { capitalize, compareText, count as countOf, norm, numberWord } from './format';
import { shortIngredientName } from './ingredient-names';
import { ref } from './product-facts';
import type { Catalog, Product } from './types';

export const MAX_COMPARE = 4;
export const STORAGE_KEY = 'cpn-seed-compare';
export const CAP_MESSAGE = `Compare up to ${numberWord(MAX_COMPARE)} formulations. Remove one to add another.`;

export type SelectResult = 'ok' | 'unknown' | 'full';

/**
 * Add or remove a product id. Returns the new selection and an outcome; 'full'
 * means a fifth product was refused and the selection is unchanged.
 */
export function setSelection(
  selected: readonly string[],
  products: readonly Product[],
  id: string,
  checked: boolean,
): { selected: string[]; result: SelectResult } {
  if (!products.some((p) => p.id === id)) return { selected: [...selected], result: 'unknown' };
  const has = selected.includes(id);
  if (checked && !has && selected.length >= MAX_COMPARE)
    return { selected: [...selected], result: 'full' };
  if (checked) return { selected: has ? [...selected] : [...selected, id], result: 'ok' };
  return { selected: selected.filter((x) => x !== id), result: 'ok' };
}

/** Selected products in selection order (the matrix column order). */
export function comparisonProducts(catalog: Catalog, selected: readonly string[]): Product[] {
  return selected
    .map((id) => catalog.products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p))
    .slice(0, MAX_COMPARE);
}

/** Selected products in catalog order (the compare bar and tab count). */
export function selectedInCatalogOrder(catalog: Catalog, selected: readonly string[]): Product[] {
  const set = new Set(selected);
  return catalog.products.filter((p) => set.has(p.id));
}

/** Keep only ids present in the catalog, each once, capped at `MAX_COMPARE`. */
export function sanitizeSelection(ids: unknown, products: readonly Product[]): string[] {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids)]
    .filter((id): id is string => products.some((p) => p.id === id))
    .slice(0, MAX_COMPARE);
}

/** Read the saved selection. Storage may be unavailable in a cross-origin iframe. */
export function loadSelection(products: readonly Product[], storage?: Storage | null): string[] {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    return sanitizeSelection(JSON.parse(store?.getItem(STORAGE_KEY) || '[]'), products);
  } catch {
    return [];
  }
}

export function saveSelection(selected: readonly string[], storage?: Storage | null): void {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    store?.setItem(STORAGE_KEY, JSON.stringify(selected));
  } catch {
    // Storage blocked: the selection simply isn't remembered.
  }
}

/** Unselected products matching every term of the matrix search. */
export function matrixMatches(
  catalog: Catalog,
  selected: readonly string[],
  query: string,
): Product[] {
  const reference = catalog.ingredient_reference || {};
  const terms = norm(query).split(/\s+/);
  const set = new Set(selected);
  return catalog.products.filter((p) => {
    if (set.has(p.id)) return false;
    const hay = norm(
      [
        p.name,
        p.name_raw || '',
        p.registration_number,
        p.registrant,
        p.registrant_raw || '',
        p.alternate_names_raw,
        ...(p.aliases || []),
        ...p.ingredients.flatMap((a) => [
          a.name,
          shortIngredientName(a.name),
          ...(ref(reference, a).synonyms || []),
        ]),
      ].join(' '),
    );
    return terms.every((t) => hay.includes(t));
  });
}

/** The picker's list: matches for the typed text, best first, at most `limit` of them. */
export interface PickerMatches {
  products: Product[];
  /** All matches (the list may show fewer). */
  total: number;
}

/**
 * The product picker's suggestions: unselected products matching every typed word
 * (`matrixMatches`), an exact EPA number first, then names starting with the text, then
 * names containing it, then the rest (ingredient, registrant or alternate-name matches),
 * each group by name. Blank text suggests nothing.
 */
export function pickerMatches(
  catalog: Catalog,
  selected: readonly string[],
  query: string,
  limit = 50,
): PickerMatches {
  const q = norm(query);
  if (!q) return { products: [], total: 0 };
  const rank = (p: Product) => {
    const name = norm(p.name);
    if (p.registration_number.toLowerCase() === q) return 0;
    if (name.startsWith(q)) return 1;
    if (name.includes(q)) return 2;
    return 3;
  };
  const matches = matrixMatches(catalog, selected, query)
    .map((p) => ({ p, rank: rank(p) }))
    .sort((a, b) => a.rank - b.rank || compareText(a.p.name, b.p.name))
    .map((x) => x.p);
  return { products: matches.slice(0, limit), total: matches.length };
}

/** The picker's status line (also read out): matches, the cap, or a prompt. */
export function pickerStatus(
  shown: number,
  total: number,
  selectedCount: number,
  query: string,
): string {
  if (selectedCount >= MAX_COMPARE)
    return `${capitalize(numberWord(MAX_COMPARE))} products selected. Remove one to add another.`;
  if (!norm(query)) return 'Search by product name, active ingredient, company or EPA number.';
  if (!total) return 'No products match. Try a product name, an ingredient or an EPA number.';
  if (shown < total)
    return `Showing the first ${shown} of ${countOf(total, 'match', 'matches')}. Keep typing to narrow the list.`;
  return countOf(total, 'match', 'matches') + '.';
}

/**
 * Starting points for an empty comparison: the reviewed active ingredients (with a short
 * name; not the long Bt protein names) in the most products, most products first.
 * Neutral suggestions, not recommendations.
 */
export function commonIngredients(catalog: Catalog, n = 4, maxLength = 30): string[] {
  const reference = catalog.ingredient_reference || {};
  const counts = new Map<string, number>();
  for (const p of catalog.products) {
    const names = new Set(
      p.ingredients.map((a) => reference[norm(a.name)]?.name).filter((x) => x !== undefined),
    );
    for (const name of names)
      if (name.length <= maxLength) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || compareText(a[0], b[0]))
    .slice(0, n)
    .map(([name]) => name);
}
