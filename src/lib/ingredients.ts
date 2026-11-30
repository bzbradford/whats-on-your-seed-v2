// Ingredient guide: every ingredient named in the catalog with its reviewed
// classification and the products listing it; search, filters (with counts), sorting,
// the applied-filter chips and the CSV export of the guide tab (PLAN 4e). Framework-free.
//
// Two kinds of facts, kept apart in the wording:
//   - from the reviewed classification (`ingredient_reference`): purpose, FRAC / IRAC
//     group, chemical group / mode of action, and whether it has been reviewed at all;
//   - from the EPA product records listing the ingredient: crops (EPA sites) and
//     technology (EPA pesticide type), of any of its products.

import { DATA_USE_NOTICE, toCsv } from './csv';
import { matchesQuery } from './filters';
import { count, localDate, norm, s, shortSite } from './format';
import { compareMoaCodes, productsWithIngredient, ref } from './product-facts';
import type { Catalog, IngredientReference, Product } from './types';

export interface IngredientEntry {
  /** Ingredient name as written in product records (unique key). */
  key: string;
  info: IngredientReference;
  /** Has a reviewed classification (an `ingredient_reference` entry). */
  reviewed: boolean;
  /** Catalog products listing it. */
  products: Product[];
  count: number;
  /** EPA sites of those products, in catalog scope order. */
  sites: string[];
  /** EPA pesticide types (technology) of those products, A–Z. */
  technologies: string[];
}

export function ingredientNames(catalog: Catalog): string[] {
  return [...new Set(catalog.products.flatMap((p) => p.ingredients.map((a) => a.name)))].sort();
}

const entryCache = new WeakMap<Catalog, IngredientEntry[]>();

/** Every ingredient of the catalog with its classification and products (cached per catalog). */
export function ingredientEntries(catalog: Catalog): IngredientEntry[] {
  let entries = entryCache.get(catalog);
  if (entries) return entries;
  const reference = catalog.ingredient_reference || {};
  const scope = catalog.scope?.sites ?? [];
  const rank = (site: string) => {
    const i = scope.indexOf(site);
    return i < 0 ? scope.length : i;
  };
  entries = ingredientNames(catalog).map((key) => {
    const products = productsWithIngredient(catalog.products, key);
    return {
      key,
      info: ref(reference, { name: key }),
      reviewed: !!reference[norm(key)],
      products,
      count: products.length,
      sites: [...new Set(products.flatMap((p) => p.sites))].sort(
        (a, b) => rank(a) - rank(b) || a.localeCompare(b),
      ),
      technologies: aToZ(products.map((p) => p.pesticide_type).filter(Boolean)),
    };
  });
  entryCache.set(catalog, entries);
  return entries;
}

/** The guide narrowed by a search text only, A–Z. */
export function ingredientGuide(catalog: Catalog, query: string): IngredientRow[] {
  return filterIngredients(ingredientEntries(catalog), { ...emptyIngredientFilters(), query })
    .entries;
}

export function ingredientCountText(n: number): string {
  return `${n} ingredient${s(n)}`;
}

// ---- filters ----------------------------------------------------------------

/** Values of the classification-status filter. */
export const REVIEW_VALUES = ['reviewed', 'awaiting'] as const;
export type ReviewValue = (typeof REVIEW_VALUES)[number];
export const REVIEW_LABELS: Record<ReviewValue, string> = {
  reviewed: 'Reviewed classification',
  awaiting: 'Awaiting review',
};

/** The guide's list filters (any of a filter's values matches; every filter must match). */
export const INGREDIENT_FILTERS = [
  'purpose',
  'frac',
  'irac',
  'chemistry',
  'sites',
  'technology',
  'review',
] as const;
export type IngredientFilter = (typeof INGREDIENT_FILTERS)[number];

/**
 * Orders of the guide. Each List column sorts by a key and its reverse; the Sort menu
 * offers them all. Entries without a value (no group, awaiting review) always come last.
 */
export const INGREDIENT_SORTS = {
  name: { label: 'Ingredient A–Z', column: 'name', reverse: 'name-desc' },
  'name-desc': { label: 'Ingredient Z–A', column: 'name', reverse: 'name' },
  products: { label: 'Most products first', column: 'products', reverse: 'products-asc' },
  'products-asc': { label: 'Fewest products first', column: 'products', reverse: 'products' },
  purpose: { label: 'Purpose A–Z', column: 'purpose', reverse: 'purpose-desc' },
  'purpose-desc': { label: 'Purpose Z–A', column: 'purpose', reverse: 'purpose' },
  group: { label: 'FRAC / IRAC group, in order', column: 'group', reverse: 'group-desc' },
  'group-desc': { label: 'FRAC / IRAC group, reversed', column: 'group', reverse: 'group' },
  chemistry: { label: 'Chemical group A–Z', column: 'chemistry', reverse: 'chemistry-desc' },
  'chemistry-desc': { label: 'Chemical group Z–A', column: 'chemistry', reverse: 'chemistry' },
} as const;
export type IngredientSortKey = keyof typeof INGREDIENT_SORTS;
export type IngredientSortColumn = 'name' | 'products' | 'purpose' | 'group' | 'chemistry';

export interface IngredientFilters {
  query: string;
  /** Reviewed purposes ("Fungicide", "Unclassified" …). */
  purpose: string[];
  /** FRAC / IRAC group codes. */
  frac: string[];
  irac: string[];
  /** Reviewed classification text ("SDHI fungicides; respiration complex II"). */
  chemistry: string[];
  /** EPA sites of the products listing the ingredient. */
  sites: string[];
  /** EPA pesticide types of the products listing the ingredient. */
  technology: string[];
  review: ReviewValue[];
  sort: IngredientSortKey;
}

export function emptyIngredientFilters(): IngredientFilters {
  return {
    query: '',
    purpose: [],
    frac: [],
    irac: [],
    chemistry: [],
    sites: [],
    technology: [],
    review: [],
    sort: 'name',
  };
}

/** Filters after Reset: everything cleared; the order is kept (as on Explore). */
export function resetIngredientFilters(f: Pick<IngredientFilters, 'sort'>): IngredientFilters {
  return { ...emptyIngredientFilters(), sort: f.sort };
}

/** The chemical group of a classification: the part before "; " ("SDHI fungicides"). */
export function chemicalGroup(classification: string): string {
  return classification.split(';')[0].trim();
}

/**
 * An entry's values for a filter. Crops and technologies come from its products, and
 * from the same products: with a technology chosen, its crops are those of its products
 * of that technology (and the reverse), so both filters together need one product
 * matching both.
 */
export function ingredientFacetValues(
  e: IngredientEntry,
  field: IngredientFilter,
  f?: Pick<IngredientFilters, 'sites' | 'technology'>,
): string[] {
  switch (field) {
    case 'purpose':
      return [e.info.purpose];
    case 'frac':
      return e.info.frac_code ? [e.info.frac_code] : [];
    case 'irac':
      return e.info.irac_code ? [e.info.irac_code] : [];
    case 'chemistry':
      return e.reviewed ? [e.info.classification] : [];
    case 'sites':
      return f?.technology.length
        ? [
            ...new Set(
              shownProducts(e, { sites: [], technology: f.technology }).flatMap((p) => p.sites),
            ),
          ]
        : e.sites;
    case 'technology':
      return f?.sites.length
        ? [
            ...new Set(
              shownProducts(e, { sites: f.sites, technology: [] }).map((p) => p.pesticide_type),
            ),
          ]
        : e.technologies;
    case 'review':
      return [e.reviewed ? 'reviewed' : 'awaiting'];
  }
}

const haystacks = new WeakMap<IngredientEntry, string>();

/** What the search box looks in: both spellings, synonyms, group, purpose, classification. */
function haystack(e: IngredientEntry): string {
  let hay = haystacks.get(e);
  if (hay === undefined) {
    const i = e.info;
    hay = norm(
      [e.key, i.name, ...(i.synonyms || []), i.group, i.purpose, e.reviewed ? i.classification : '']
        .filter(Boolean)
        .join(' '),
    );
    haystacks.set(e, hay);
  }
  return hay;
}

/** Whether an entry matches the search and every filter. */
export function matchesIngredient(e: IngredientEntry, f: IngredientFilters): boolean {
  if (!matchesQuery(haystack(e), f.query)) return false;
  return INGREDIENT_FILTERS.every((field) => {
    const wanted: readonly string[] = f[field];
    if (!wanted.length) return true;
    const values = ingredientFacetValues(e, field, f);
    return wanted.some((v) => values.includes(v));
  });
}

/**
 * The products of an entry that the crop and technology filters keep: the guide's
 * product count, and what "show these products" opens in Explore.
 */
export function shownProducts(
  e: IngredientEntry,
  f: Pick<IngredientFilters, 'sites' | 'technology'>,
): Product[] {
  if (!f.sites.length && !f.technology.length) return e.products;
  return e.products.filter(
    (p) =>
      (!f.sites.length || p.sites.some((site) => f.sites.includes(site))) &&
      (!f.technology.length || f.technology.includes(p.pesticide_type)),
  );
}

export interface IngredientRow extends IngredientEntry {
  /** Products shown for it given the crop / technology filters (`shownProducts`). */
  shown: number;
}

export interface IngredientResult {
  entries: IngredientRow[];
  /** Product counts are narrowed by the crop or technology filter. */
  narrowed: boolean;
}

/** Filter and sort the guide. */
export function filterIngredients(
  entries: readonly IngredientEntry[],
  f: IngredientFilters,
): IngredientResult {
  const rows = entries
    .filter((e) => matchesIngredient(e, f))
    .map((e) => ({ ...e, shown: shownProducts(e, f).length }));
  return {
    entries: sortIngredients(rows, f.sort),
    narrowed: f.sites.length > 0 || f.technology.length > 0,
  };
}

/** Sort key of an entry's resistance group: FRAC before IRAC, codes in group order. */
function groupKey(e: IngredientEntry): { scheme: number; code: string } | null {
  if (e.info.frac_code) return { scheme: 0, code: e.info.frac_code };
  if (e.info.irac_code) return { scheme: 1, code: e.info.irac_code };
  return null;
}

const byName = (a: IngredientEntry, b: IngredientEntry) =>
  a.info.name.localeCompare(b.info.name, 'en', { sensitivity: 'base' }) ||
  a.key.localeCompare(b.key);

export function sortIngredients<T extends IngredientEntry & { shown?: number }>(
  rows: T[],
  sort: IngredientSortKey,
): T[] {
  /** By a text key, empty values last whichever the direction; ties by name. */
  const byText = (key: (e: T) => string, dir: 1 | -1) => (a: T, b: T) => {
    const x = key(a);
    const y = key(b);
    if (!x !== !y) return x ? -1 : 1;
    return dir * x.localeCompare(y, 'en', { sensitivity: 'base' }) || byName(a, b);
  };
  const products = (dir: 1 | -1) => (a: T, b: T) =>
    dir * ((a.shown ?? a.count) - (b.shown ?? b.count)) || byName(a, b);
  const group = (dir: 1 | -1) => (a: T, b: T) => {
    const x = groupKey(a);
    const y = groupKey(b);
    if (!x || !y) return x ? -1 : y ? 1 : byName(a, b);
    return dir * (x.scheme - y.scheme || compareMoaCodes(x.code, y.code)) || byName(a, b);
  };
  const purpose = (e: T) => (e.reviewed ? e.info.purpose : '');
  const chemistry = (e: T) => (e.reviewed ? e.info.classification : '');
  const compare: Record<IngredientSortKey, (a: T, b: T) => number> = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    products: products(-1),
    'products-asc': products(1),
    purpose: byText(purpose, 1),
    'purpose-desc': byText(purpose, -1),
    group: group(1),
    'group-desc': group(-1),
    chemistry: byText(chemistry, 1),
    'chemistry-desc': byText(chemistry, -1),
  };
  return rows.sort(compare[sort] ?? byName);
}

/** The sort a List column header applies: its first key, or the reverse if already sorted by it. */
export function ingredientColumnSort(
  current: IngredientSortKey,
  column: IngredientSortColumn,
): IngredientSortKey {
  if (INGREDIENT_SORTS[current].column === column) return INGREDIENT_SORTS[current].reverse;
  return column;
}

/** aria-sort of a List column header. "Most products first" reads as descending. */
export function ingredientAriaSort(
  current: IngredientSortKey,
  column: IngredientSortColumn,
): 'ascending' | 'descending' | 'none' {
  if (INGREDIENT_SORTS[current].column !== column) return 'none';
  if (column === 'products') return current === 'products' ? 'descending' : 'ascending';
  return current.endsWith('-desc') ? 'descending' : 'ascending';
}

// ---- options, counts, chips -------------------------------------------------

export type IngredientOptions = Record<IngredientFilter, readonly string[]>;

function aToZ(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** Each filter's choices, in display order ("Unclassified" last; codes in group order). */
export function ingredientFilterOptions(catalog: Catalog): IngredientOptions {
  const entries = ingredientEntries(catalog);
  const all = (field: IngredientFilter) => entries.flatMap((e) => ingredientFacetValues(e, field));
  const purposes = aToZ(all('purpose'));
  const present = new Set(all('sites'));
  const scope = catalog.scope?.sites ?? [];
  return {
    purpose: [
      ...purposes.filter((p) => p !== 'Unclassified'),
      ...purposes.filter((p) => p === 'Unclassified'),
    ],
    frac: [...new Set(all('frac'))].sort(compareMoaCodes),
    irac: [...new Set(all('irac'))].sort(compareMoaCodes),
    chemistry: aToZ(all('chemistry')),
    // Scope order, as Explore lists them; sites none of the products has are left out.
    sites: [
      ...scope.filter((x) => present.has(x)),
      ...aToZ([...present].filter((x) => !scope.includes(x))),
    ],
    technology: aToZ(all('technology')),
    review: REVIEW_VALUES,
  };
}

/**
 * How an option reads in its list: FRAC / IRAC codes with their chemical groups
 * ("3 · DMI fungicides"), crops by their short site name, review states in words.
 */
export function ingredientOptionLabel(
  catalog: Catalog,
  field: IngredientFilter,
  value: string,
): string {
  if (field === 'review') return REVIEW_LABELS[value as ReviewValue] ?? value;
  if (field === 'sites') return shortSite(value);
  if (field === 'frac' || field === 'irac') {
    const groups = aToZ(
      ingredientEntries(catalog)
        .filter((e) => e.info[`${field}_code`] === value)
        .map((e) => chemicalGroup(e.info.classification)),
    );
    return groups.length ? `${value} · ${groups.join(' / ')}` : value;
  }
  return value;
}

/** How an applied value reads in the chip row ("FRAC 3", "Chemical group: SDHI fungicides"). */
export function ingredientValueLabel(field: IngredientFilter, value: string): string {
  switch (field) {
    case 'frac':
      return 'FRAC ' + value;
    case 'irac':
      return 'IRAC ' + value;
    case 'chemistry':
      return 'Chemical group: ' + chemicalGroup(value);
    case 'sites':
      return 'Crop: ' + shortSite(value);
    case 'technology':
      return 'Technology: ' + value;
    case 'review':
      return REVIEW_LABELS[value as ReviewValue] ?? value;
    default:
      return value;
  }
}

export type IngredientFacetCounts = Record<IngredientFilter, Map<string, number>>;

/** Ingredients per option: the search and the other filters applied, this one's own ignored. */
export function ingredientFacetCounts(
  entries: readonly IngredientEntry[],
  f: IngredientFilters,
): IngredientFacetCounts {
  const counts = {} as IngredientFacetCounts;
  for (const field of INGREDIENT_FILTERS) {
    const others: IngredientFilters = { ...f, [field]: [] };
    const tally = new Map<string, number>();
    for (const e of entries) {
      if (!matchesIngredient(e, others)) continue;
      for (const v of new Set(ingredientFacetValues(e, field, others)))
        tally.set(v, (tally.get(v) ?? 0) + 1);
    }
    counts[field] = tally;
  }
  return counts;
}

export type IngredientChipKey = { field: 'query' } | { field: IngredientFilter; value: string };

export interface IngredientChip {
  label: string;
  key: IngredientChipKey;
}

/** Applied-filter chips: the search, then each value in the filter bar's order. */
export function appliedIngredientFilters(f: IngredientFilters): IngredientChip[] {
  const chips: IngredientChip[] = [];
  const q = f.query.trim();
  if (q) chips.push({ label: `Search: “${q}”`, key: { field: 'query' } });
  for (const field of INGREDIENT_FILTERS)
    for (const value of f[field])
      chips.push({ label: ingredientValueLabel(field, value), key: { field, value } });
  return chips;
}

/** Filters with one chip's search or value cleared. */
export function clearIngredientChip(
  f: IngredientFilters,
  key: IngredientChipKey,
): IngredientFilters {
  if (key.field === 'query') return { ...f, query: '' };
  const { field, value } = key;
  return { ...f, [field]: (f[field] as string[]).filter((x) => x !== value) };
}

/** Every one of `values` is chosen in a filter (none given: false). */
export function ingredientValuesChosen(
  f: IngredientFilters,
  field: IngredientFilter,
  values: readonly string[],
): boolean {
  const chosen: readonly string[] = f[field];
  return values.length > 0 && values.every((v) => chosen.includes(v));
}

/**
 * A clicked tag: add its value(s) to a filter (kept in option order), or remove them
 * when they are all chosen already.
 */
export function toggleIngredientValues(
  f: IngredientFilters,
  field: IngredientFilter,
  values: readonly string[],
  order: readonly string[] = [],
): IngredientFilters {
  if (!values.length) return f;
  const current: readonly string[] = f[field];
  const rank = (v: string) => {
    const i = order.indexOf(v);
    return i < 0 ? order.length : i;
  };
  const next = ingredientValuesChosen(f, field, values)
    ? current.filter((x) => !values.includes(x))
    : [...new Set([...current, ...values])].sort((a, b) => rank(a) - rank(b));
  return { ...f, [field]: next };
}

/** After a catalog refresh: drop chosen values the new catalog no longer offers. */
export function keepValidIngredientFilters(
  f: IngredientFilters,
  options: IngredientOptions,
): IngredientFilters {
  const next = { ...f };
  for (const field of INGREDIENT_FILTERS)
    (next[field] as string[]) = (f[field] as string[]).filter((v) => options[field].includes(v));
  return next;
}

// ---- export -----------------------------------------------------------------

export const INGREDIENT_CSV_HEADERS = [
  'Ingredient',
  'Name in EPA product records',
  'Purpose',
  'Mode-of-action group',
  'FRAC fungicide group',
  'IRAC insecticide group',
  'Chemical group / mode of action',
  'Classification status',
  'Classification reference version',
  'Classification reviewed',
  'Classification source URL',
  'Catalog products listing it',
  'Products for the chosen crops / technologies',
  'Crops (EPA sites of those products)',
  'Technology (EPA types of those products)',
  'Explanation',
  'Data-use notice',
];

/** The guide as shown (filtered and sorted), one row per ingredient; injection-safe cells. */
export function ingredientCsv(rows: readonly IngredientRow[]): string {
  const out: unknown[][] = [INGREDIENT_CSV_HEADERS];
  for (const e of rows) {
    const i = e.info;
    out.push([
      i.name,
      e.key,
      i.purpose,
      i.group,
      i.frac_code || (e.reviewed ? 'None' : 'Not reviewed'),
      i.irac_code || (e.reviewed ? 'None' : 'Not reviewed'),
      e.reviewed ? i.classification : 'Awaiting review',
      REVIEW_LABELS[e.reviewed ? 'reviewed' : 'awaiting'],
      i.source_version,
      i.reviewed_on,
      i.source_url,
      e.count,
      e.shown,
      e.sites.map(shortSite).join('; '),
      e.technologies.join('; '),
      i.explanation,
      DATA_USE_NOTICE,
    ]);
  }
  return toCsv(out);
}

export function ingredientExportFileName(today = localDate()): string {
  return 'CPN-ingredient-guide-' + today + '.csv';
}

export function ingredientExportToast(n: number): string {
  return `${count(n, 'ingredient')} exported with classification and source fields.`;
}
