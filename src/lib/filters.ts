// Products tab: search, filters, sort, pagination, applied-filter summary.
// Ported from legacy `render()`; semantics (token search over a haystack, exact
// site matching, signal "None reported" vs "Not supplied", date range) unchanged.

import {
  countFacets,
  emptyFacetCounts,
  keepValid,
  matchesFacets,
  searchChipLabel,
  valueChips,
  withoutValue,
  type FacetCounts,
  type FacetModel,
} from './facets';
import {
  aToZ,
  compareBase,
  compareText,
  count,
  cropFamily,
  fmt,
  localDate,
  searchText,
  shortSite,
} from './format';
import {
  findIngredient,
  ingredientDisplay,
  ingredientIdentities,
  ingredientKey,
} from './ingredient-identity';
import { shortIngredientName } from './ingredient-names';
import { filterChoices, type FilterControl, type MultiOption } from './multi-select';
import {
  compareMoaCodes,
  moaGroups,
  moaLabel,
  productPurposes,
  asSignalKey,
  ref,
  rupKey,
  RUP_LABELS,
  RUP_VALUES,
  signalKey,
  SIGNAL_VALUES,
  SIGNAL_WORDING,
  type ReferenceMap,
  type RupKey,
  type SignalKey,
} from './product-facts';
import type { ProductGroupBy } from './product-groups';
import { byTextKey, type SortTable } from './sorts';
import type { Catalog, Product } from './types';

export const PAGE_SIZE = 25;

export type SortKey =
  | 'name'
  | 'name-desc'
  | 'updated'
  | 'updated-asc'
  | 'registrant'
  | 'registrant-desc'
  | 'ingredient'
  | 'ingredient-desc'
  | 'purpose'
  | 'purpose-desc'
  | 'signal'
  | 'signal-asc';
export type SortColumn = 'name' | 'ingredient' | 'purpose' | 'signal';

/**
 * Result orders (`sorts.ts`). Each list column sorts by a key and its reverse (`-desc` /
 * `-asc`); the Sort menu offers all of them. `name` and `updated` are the legacy options.
 * Severity: "most severe first" reads as descending.
 */
export const SORTS: SortTable<SortKey, SortColumn> = {
  name: { label: 'Product name A–Z', column: 'name', reverse: 'name-desc' },
  'name-desc': { label: 'Product name Z–A', column: 'name', reverse: 'name', descending: true },
  updated: { label: 'Status date, newest', column: null, reverse: 'updated-asc' },
  'updated-asc': { label: 'Status date, oldest', column: null, reverse: 'updated' },
  registrant: { label: 'Registrant A–Z', column: null, reverse: 'registrant-desc' },
  'registrant-desc': { label: 'Registrant Z–A', column: null, reverse: 'registrant' },
  ingredient: { label: 'Active ingredient A–Z', column: 'ingredient', reverse: 'ingredient-desc' },
  'ingredient-desc': {
    label: 'Active ingredient Z–A',
    column: 'ingredient',
    reverse: 'ingredient',
    descending: true,
  },
  purpose: { label: 'Purpose A–Z', column: 'purpose', reverse: 'purpose-desc' },
  'purpose-desc': {
    label: 'Purpose Z–A',
    column: 'purpose',
    reverse: 'purpose',
    descending: true,
  },
  signal: {
    label: 'Signal word, most severe first',
    column: 'signal',
    reverse: 'signal-asc',
    descending: true,
  },
  'signal-asc': { label: 'Signal word, least severe first', column: 'signal', reverse: 'signal' },
};

const firstIngredient = (p: Product) =>
  p.ingredients.map((a) => a.name.toLowerCase()).sort()[0] ?? '';

/** Values of the ingredient-data filter (`needs-review`: missing or partial ingredients). */
const QUALITY_VALUES = ['verified', 'base-linked', 'needs-review'] as const;
export type QualityFilter = (typeof QUALITY_VALUES)[number];

/**
 * The filters that take a list of values: a product matches a filter when it has any of
 * its values, and must match every filter that has values (any-of within, all-of across).
 * An empty list doesn't filter.
 */
export type ListFilter =
  | 'ingredient'
  | 'sites'
  | 'purpose'
  | 'technology'
  | 'manufacturer'
  | 'quality'
  | 'frac'
  | 'irac'
  | 'signal'
  | 'rup';

export const LIST_FILTERS: readonly ListFilter[] = [
  'ingredient',
  'sites',
  'purpose',
  'technology',
  'manufacturer',
  'quality',
  'frac',
  'irac',
  'signal',
  'rup',
];

export interface Filters {
  query: string;
  /**
   * Active ingredients, by display name (`ingredient-identity.ts`; matched by key, so any
   * spelling of one ingredient matches it).
   */
  ingredient: string[];
  /** EPA seed-treatment sites, in catalog order. */
  sites: string[];
  /** EPA purposes; combined ones by their parts (`purposeParts`). */
  purpose: string[];
  technology: string[];
  manufacturer: string[];
  quality: QualityFilter[];
  /** FRAC / IRAC group codes. */
  frac: string[];
  irac: string[];
  /** `SIGNAL_VALUES` (product-facts.ts) */
  signal: string[];
  /** `RUP_VALUES` (product-facts.ts) */
  rup: RupKey[];
  /** Leave out distributor products (EPA supplemental distributor registrations, `DP`). */
  hideDistributors: boolean;
  /** YYYY-MM-DD or '' */
  start: string;
  end: string;
  sort: SortKey;
  /** Sections of the results (`PRODUCT_GROUPS`); not a filter (Reset keeps it). */
  group: ProductGroupBy;
}

/** Default end date: the catalog's import cutoff, else today (America/Chicago). */
export function defaultEnd(catalog: Pick<Catalog, 'meta'>, today = localDate()): string {
  return catalog.meta.status_date_end || today;
}

/**
 * Filters after "Clear filters": everything blank except the end date. The sort and the
 * grouping are kept.
 */
export function resetFilters(
  current: Pick<Filters, 'sort'> & Partial<Pick<Filters, 'group'>>,
  catalog: Pick<Catalog, 'meta'>,
  today = localDate(),
): Filters {
  return {
    query: '',
    ingredient: [],
    hideDistributors: false,
    sites: [],
    purpose: [],
    technology: [],
    manufacturer: [],
    quality: [],
    frac: [],
    irac: [],
    signal: [],
    rup: [],
    start: '',
    end: defaultEnd(catalog, today),
    sort: current.sort,
    group: current.group ?? 'none',
  };
}

export function emptyFilters(): Filters {
  return resetFilters({ sort: 'name' }, { meta: {} as Catalog['meta'] }, '');
}

/** Start after end is invalid (both must be set). */
export function invalidDateRange(f: Pick<Filters, 'start' | 'end'>): boolean {
  return !!(f.start && f.end && f.start > f.end);
}

export const DATE_ERROR = 'Start date must be on or before the end date.';

const haystacks = new WeakMap<Product, { names: string; all: string }>();

/**
 * The text (`searchText`) searched by the product search box: names, EPA number, registrant,
 * ingredients (record, short and synonym names) and, unless `groups` is false, the
 * ingredients' FRAC / IRAC group text. The matrix's product picker leaves the groups out.
 * Cached per product.
 */
export function haystack(
  reference: ReferenceMap,
  p: Product,
  { groups = true }: { groups?: boolean } = {},
): string {
  let hay = haystacks.get(p);
  if (hay === undefined) {
    const names = searchText(
      [
        p.name,
        p.name_raw || '',
        p.registration_number,
        p.registrant,
        p.registrant_raw || '',
        p.alternate_names_raw || '',
        ...(p.aliases || []),
        ...p.ingredients.flatMap((a) => [
          a.name,
          shortIngredientName(a.name),
          ...(ref(reference, a).synonyms || []),
        ]),
      ].join(' '),
    );
    const groupText = p.ingredients.map((a) => ref(reference, a).group);
    hay = {
      names,
      all: groupText.length ? names + ' ' + searchText(groupText.join(' ')) : names,
    };
    haystacks.set(p, hay);
  }
  return groups ? hay.all : hay.names;
}

/** Every word of the query must appear in the haystack (`searchText` of both). */
export function matchesQuery(hay: string, query: string): boolean {
  const q = searchText(query);
  return !q || q.split(' ').every((t) => hay.includes(t));
}

function matchesFilters(catalog: Catalog, p: Product, f: Filters): boolean {
  const reference = catalog.ingredient_reference || {};
  const { start, end } = f;
  return (
    (!f.hideDistributors || p.record_type !== 'DP') &&
    matchesQuery(haystack(reference, p), f.query) &&
    matchesFacets(productFacets(catalog), p, f) &&
    (!start || !!(p.status_date && p.status_date >= start)) &&
    (!end || !!(p.status_date && p.status_date <= end))
  );
}

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const byName = (a: Product, b: Product) => compareText(a.name, b.name);
  /** Compare by a text key; empty values always last; ties by name. */
  const byText = (key: (p: Product) => string, dir: 1 | -1) => byTextKey(key, dir, byName);
  const rank = (p: Product) => SIGNAL_VALUES.indexOf(signalKey(p));
  const signal = (dir: 1 | -1) => (a: Product, b: Product) =>
    dir * (rank(a) - rank(b)) || byName(a, b);
  const compare: Record<SortKey, (a: Product, b: Product) => number> = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    // Legacy order: newest status date first; no tie-break (stable).
    updated: (a, b) => compareText(b.status_date || '', a.status_date || ''),
    'updated-asc': byText((p) => p.status_date, 1),
    registrant: byText((p) => p.registrant, 1),
    'registrant-desc': byText((p) => p.registrant, -1),
    ingredient: byText(firstIngredient, 1),
    'ingredient-desc': byText(firstIngredient, -1),
    purpose: byText((p) => p.purposes.join(', '), 1),
    'purpose-desc': byText((p) => p.purposes.join(', '), -1),
    signal: signal(1),
    'signal-asc': signal(-1),
  };
  return products.sort(compare[sort] ?? byName);
}

export interface FilterResult {
  invalidDates: boolean;
  products: Product[];
}

/** Filter and sort the catalog. An invalid date range yields no products. */
export function filterProducts(catalog: Catalog, f: Filters): FilterResult {
  if (invalidDateRange(f)) return { invalidDates: true, products: [] };
  const products = catalog.products.filter((p) => matchesFilters(catalog, p, f));
  return { invalidDates: false, products: sortProducts(products, f.sort) };
}

/** Products the filters show, without sorting them (counts on tags and links). */
export function countProducts(catalog: Catalog, f: Filters): number {
  if (invalidDateRange(f)) return 0;
  return catalog.products.filter((p) => matchesFilters(catalog, p, f)).length;
}

export function countText(result: FilterResult): string {
  if (result.invalidDates) return 'Check your dates';
  return count(result.products.length, 'product');
}

/**
 * What a closed multi-select shows: the "All …" label when nothing is chosen, the
 * choices when they fit (one, or two short ones), else "N selected".
 */
export function selectionSummary(labels: readonly string[], allLabel: string, room = 26): string {
  if (!labels.length) return allLabel;
  if (labels.length === 1) return labels[0];
  const joined = labels.join(', ');
  return labels.length === 2 && joined.length <= room ? joined : `${labels.length} selected`;
}

const QUALITY_LABELS: Record<QualityFilter, string> = {
  verified: 'EPA row · complete percentages',
  'base-linked': 'Related base formulation',
  'needs-review': 'Missing ingredients or percentages',
};

/**
 * How a value reads in its filter's option list ("None reported by EPA"; FRAC / IRAC
 * codes with their group names from the reviewed reference, "4A · Neonicotinoids").
 */
export function optionLabel(
  field: ListFilter,
  value: string,
  reference: ReferenceMap = {},
): string {
  if (field === 'frac' || field === 'irac') return moaLabel(reference, field, value);
  if (field === 'signal') {
    const key = asSignalKey(value);
    return key ? SIGNAL_WORDING[key].option : value;
  }
  if (field === 'rup') return RUP_LABELS[value as RupKey] ?? value;
  if (field === 'quality') return QUALITY_LABELS[value as QualityFilter] ?? value;
  if (field === 'ingredient') return shortIngredientName(value);
  return value;
}

/** Explore's sidebar filters, most used first (no group headings). */
export const PRODUCT_FILTER_CONTROLS: readonly FilterControl<ListFilter>[] = [
  { field: 'sites', id: 'crop', label: 'Crop', all: 'All crops' },
  {
    field: 'ingredient',
    id: 'ingredient-filter',
    label: 'Active ingredient',
    all: 'All active ingredients',
  },
  { field: 'purpose', id: 'purpose', label: 'Purpose', all: 'All purposes' },
  { field: 'frac', id: 'frac', label: 'FRAC group (fungicides)', all: 'All FRAC groups' },
  { field: 'irac', id: 'irac', label: 'IRAC group (insecticides)', all: 'All IRAC groups' },
  { field: 'manufacturer', id: 'manufacturer', label: 'Company', all: 'All companies' },
  { field: 'technology', id: 'technology', label: 'Technology', all: 'All technologies' },
  { field: 'signal', id: 'signal', label: 'EPA signal word', all: 'All signal words' },
  { field: 'rup', id: 'rup', label: 'Restricted use', all: 'All products' },
];

/**
 * A list filter's options as its control lists them (`optionLabel`; crops and FRAC / IRAC
 * groups summarised by their short name or code), with product counts when given.
 */
export function productChoices(
  field: ListFilter,
  values: readonly string[],
  reference: ReferenceMap,
  counts?: ReadonlyMap<string, number> | null,
): MultiOption[] {
  return filterChoices(
    values,
    (value) => ({
      label: optionLabel(field, value, reference),
      ...(field === 'sites' && { short: shortSite(value) }),
      ...((field === 'frac' || field === 'irac') && { short: value }),
    }),
    counts,
  );
}

/** How an applied value reads in the chip row ("FRAC 4", "Signal: DANGER", "Corn"). */
export function valueLabel(field: ListFilter, value: string): string {
  switch (field) {
    case 'sites':
      return shortSite(value);
    case 'frac':
      return 'FRAC ' + value;
    case 'irac':
      return 'IRAC ' + value;
    case 'ingredient':
      return 'Ingredient: ' + shortIngredientName(value);
    case 'signal':
      return 'Signal: ' + (asSignalKey(value) ? SIGNAL_WORDING[value as SignalKey].chip : value);
    case 'rup':
      return 'Restricted-use flag: ' + (RUP_LABELS[value as RupKey] ?? value);
    case 'quality':
      return QUALITY_LABELS[value as QualityFilter] ?? value;
    default:
      return value;
  }
}

/** Which filter a chip clears: the search, one value, the distributor toggle, or the dates. */
export type ChipKey =
  | { field: 'query' }
  | { field: ListFilter; value: string }
  | { distributors: true }
  | { dates: true };

export interface AppliedChip {
  label: string;
  key: ChipKey;
}

/**
 * Chip order of the list filters: ingredient and crop first, then purpose, technology,
 * company, FRAC / IRAC, signal word, restricted use and quality (not the sidebar's order).
 */
const CHIP_ORDER: readonly ListFilter[] = [
  'ingredient',
  'sites',
  'purpose',
  'technology',
  'manufacturer',
  'frac',
  'irac',
  'signal',
  'rup',
  'quality',
];

/**
 * Applied-filter summary, in display order: search, the list filters' values (in
 * `CHIP_ORDER`), the hidden-distributors toggle, then the date range (only when it differs
 * from the default: blank start, end at the import cutoff `defaultEndDate`).
 */
export function appliedFilters(f: Filters, defaultEndDate = ''): AppliedChip[] {
  const chips: AppliedChip[] = [];
  const add = (label: string, key: ChipKey) => label && chips.push({ label, key });
  add(searchChipLabel(f.query), { field: 'query' });
  chips.push(...valueChips(f, CHIP_ORDER, valueLabel));
  if (f.hideDistributors) add('Distributor products hidden', { distributors: true });
  const endChanged = f.end !== defaultEndDate;
  if (f.start || endChanged) {
    const label =
      f.start && f.end
        ? `Status date: ${fmt(f.start)} – ${fmt(f.end)}`
        : f.start
          ? `Status date: from ${fmt(f.start)}`
          : f.end
            ? `Status date: to ${fmt(f.end)}`
            : 'Status date: no end date';
    add(label, { dates: true });
  }
  return chips;
}

/**
 * Filters in use, for the phone Filters button's badge: each list filter with a choice,
 * "Hide distributor products" and a changed status-date range count once (values and the
 * search don't count).
 */
export function productFilterCount(f: Filters, defaultEndDate = ''): number {
  const lists = LIST_FILTERS.filter((field) => f[field].length > 0).length;
  const dates = f.start || f.end !== defaultEndDate ? 1 : 0;
  return lists + (f.hideDistributors ? 1 : 0) + dates;
}

/** Filters with one chip's filter or value cleared (dates go back to their defaults). */
export function clearChip(f: Filters, key: ChipKey, defaultEndDate: string): Filters {
  if ('dates' in key) return { ...f, start: '', end: defaultEndDate };
  if ('distributors' in key) return { ...f, hideDistributors: false };
  if ('value' in key) return withoutValue(f, key.field, key.value);
  return { ...f, query: '' };
}

/** The catalog's sites in a crop family ("Corn": Corn, Corn (field), Corn (pop) …). */
export function familySites(sites: readonly string[], family: string): string[] {
  return sites.filter((site) => cropFamily(site) === family);
}

export interface PageInfo {
  page: number;
  pages: number;
  start: number;
  end: number;
  label: string;
}

/**
 * Clamp the page to the available range and describe it. `unit` names what is counted
 * when it isn't products ("listings": a grouped list with products under several groups).
 */
export function pageInfo(total: number, requested: number, unit = ''): PageInfo {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requested, pages);
  const start = (page - 1) * PAGE_SIZE;
  const end = Math.min(page * PAGE_SIZE, total);
  return {
    page,
    pages,
    start,
    end,
    label: `${start + 1}–${end} of ${total.toLocaleString()}${unit ? ' ' + unit : ''} · Page ${page} of ${pages}`,
  };
}

export interface CategoryOptions {
  readonly ingredient: readonly string[];
  readonly sites: readonly string[];
  readonly purpose: readonly string[];
  readonly technology: readonly string[];
  readonly frac: readonly string[];
  readonly irac: readonly string[];
  readonly manufacturer: readonly string[];
}

const optionCache = new WeakMap<Catalog, CategoryOptions>();

/**
 * Filter options derived from the catalog: names A–Z ignoring case, FRAC / IRAC codes in
 * group order (`compareMoaCodes`). Cached per catalog (building them takes ~20 ms, and the
 * URL is written against them on every state change).
 */
export function categoryOptions(catalog: Catalog): CategoryOptions {
  let options = optionCache.get(catalog);
  if (!options) optionCache.set(catalog, (options = buildCategoryOptions(catalog)));
  return options;
}

function buildCategoryOptions(catalog: Catalog): CategoryOptions {
  const reference = catalog.ingredient_reference || {};
  // Case-insensitive: cleaned names keep acronyms ("AMVAC" files under A, not before "Aceto").
  const uniq = aToZ;
  return {
    // By the short name the list shows ("Bt Cry1F (PHI8999)"), then the full name.
    ingredient: [...new Set(ingredientIdentities(catalog).map((i) => i.display))]
      .map((name) => ({ name, short: shortIngredientName(name) }))
      .sort((a, b) => compareBase(a.short, b.short) || compareBase(a.name, b.name))
      .map((x) => x.name),
    sites: [...(catalog.scope?.sites ?? [])],
    purpose: uniq(catalog.products.flatMap(productPurposes)),
    technology: uniq(catalog.products.map((p) => p.pesticide_type).filter(Boolean)),
    frac: [...new Set(catalog.products.flatMap((p) => moaGroups(reference, p, 'frac')))].sort(
      compareMoaCodes,
    ),
    irac: [...new Set(catalog.products.flatMap((p) => moaGroups(reference, p, 'irac')))].sort(
      compareMoaCodes,
    ),
    manufacturer: uniq(catalog.products.map((p) => p.registrant)),
  };
}

/** The choices of each list filter, in display order. */
export function filterOptions(options: CategoryOptions): Record<ListFilter, readonly string[]> {
  return { ...options, quality: QUALITY_VALUES, signal: SIGNAL_VALUES, rup: RUP_VALUES };
}

/**
 * After the catalog is replaced, drop chosen values that no longer exist (the legacy
 * select lost them when its options were rebuilt).
 */
export function keepValidSelections(f: Filters, options: CategoryOptions): Filters {
  return keepValid(f, LIST_FILTERS, filterOptions(options));
}

const catalogCounts = new WeakMap<Catalog, { end: string; counts: ProductFacetCounts }>();

/**
 * Products per option with no other filter set (`resetFilters`), counted once per catalog
 * (and default end date, which is today's for a catalog without a cutoff).
 */
export function catalogFacetCounts(catalog: Catalog): ProductFacetCounts {
  const end = defaultEnd(catalog);
  let cached = catalogCounts.get(catalog);
  if (cached?.end !== end) {
    cached = { end, counts: facetCounts(catalog, resetFilters({ sort: 'name' }, catalog)) };
    catalogCounts.set(catalog, cached);
  }
  return cached.counts;
}

/** Distributor products the other filters leave in (the "Hide distributor products" count). */
export function distributorCount(catalog: Catalog, f: Filters): number {
  if (invalidDateRange(f)) return 0;
  const shown: Filters = { ...f, hideDistributors: false };
  return catalog.products.filter((p) => p.record_type === 'DP' && matchesFilters(catalog, p, shown))
    .length;
}

/** Products per option of each list filter. */
export type ProductFacetCounts = FacetCounts<ListFilter>;

const facetModels = new WeakMap<Catalog, FacetModel<Product, ListFilter>>();

/** Explore's list filters as a facet model (`facets.ts`), per catalog. */
function productFacets(catalog: Catalog): FacetModel<Product, ListFilter> {
  let model = facetModels.get(catalog);
  if (!model) {
    const reference = catalog.ingredient_reference || {};
    model = {
      fields: LIST_FILTERS,
      values: (p, field) =>
        field === 'ingredient'
          ? p.ingredients.map((a) => ingredientDisplay(catalog, a.name))
          : facetValues(reference, p, field),
      // Ingredients match by key (`ingredient-identity.ts`): a display or record name in
      // any case or spacing names the same ingredient.
      identity: (field, value) =>
        field === 'ingredient'
          ? (findIngredient(catalog, value)?.key ?? ingredientKey(value))
          : value,
    };
    facetModels.set(catalog, model);
  }
  return model;
}

/**
 * Each product's values for a list filter (the option values it matches). "Missing
 * ingredients or percentages" (`needs-review`) covers only records with gaps (missing or
 * partial); base-linked distributor records have their own option (PLAN.md 3c).
 */
function facetValues(
  reference: ReferenceMap,
  p: Product,
  facet: Exclude<ListFilter, 'ingredient'>,
): string[] {
  switch (facet) {
    case 'sites':
      return p.sites;
    case 'purpose':
      return productPurposes(p);
    case 'technology':
      return p.pesticide_type ? [p.pesticide_type] : [];
    case 'manufacturer':
      return [p.registrant];
    case 'frac':
    case 'irac':
      return moaGroups(reference, p, facet);
    case 'signal':
      return [signalKey(p)];
    case 'rup':
      return [rupKey(p)];
    case 'quality': {
      const iq = p.ingredient_quality;
      return iq === 'verified' || iq === 'base-linked'
        ? [iq]
        : iq === 'missing' || iq === 'partial'
          ? ['needs-review']
          : [];
    }
  }
}

/**
 * How many products each option would show: every other filter applied, this facet's
 * own choice ignored. Filters are any-of lists, so an option's count is what choosing
 * it alone would match (and what adding it adds at most).
 */
export function facetCounts(catalog: Catalog, f: Filters): ProductFacetCounts {
  if (invalidDateRange(f)) return emptyFacetCounts(LIST_FILTERS);
  const model = productFacets(catalog);
  return countFacets(model, catalog.products, f, (p, others) => matchesFilters(catalog, p, others));
}
