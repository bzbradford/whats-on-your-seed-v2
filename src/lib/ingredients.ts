// Ingredient guide: every ingredient named in the catalog with its reviewed
// classification and the products listing it; search, filters (with counts), sorting and
// the applied-filter chips of the guide tab (PLAN 4e). Group by is in
// `ingredient-groups.ts`, the CSV export in `ingredient-csv.ts`. Framework-free.
//
// Three kinds of facts, kept apart in the wording:
//   - from the reviewed classification (`ingredient_reference`): purposes, FRAC / IRAC
//     group, chemical group / mode of action, and whether it has been reviewed at all;
//   - the ingredient's type (`ingredient_types`, pipeline/ingredient_types.py): what kind
//     of ingredient the name is, whatever products list it;
//   - from the EPA product records listing the ingredient: crops (EPA sites) and the
//     products' EPA pesticide types (CSV only).
// Ingredients show by their short name (`shortIngredientName`); the full EPA name stays
// the key and is searched.

import {
  matchesFacets,
  searchChipLabel,
  valueChips,
  withoutValue,
  type FacetModel,
  type ValueChip,
} from './facets';
import { matchesQuery } from './filters';
import { aToZ, compareBase, compareText, norm, searchText, shortSite } from './format';
import { ingredientIdentities, productsWithIngredient } from './ingredient-identity';
import { shortIngredientName, traitProteins } from './ingredient-names';
import { filterChoices, type FilterControl, type MultiOption } from './multi-select';
import { chemicalGroup, compareMoaCodes, ingredientPurposes, moaLabel, ref } from './product-facts';
import type { IngredientGroupBy } from './ingredient-groups';
import { byTextKey, type SortTable } from './sorts';
import type { Catalog, IngredientReference, IngredientTypeName, Product } from './types';

export interface IngredientEntry {
  /** Ingredient name as written in product records (unique key). */
  key: string;
  info: IngredientReference;
  /** The short display name ("Bt Cry1F (PHI8999)"; most names are already short). */
  short: string;
  /** Reviewed purposes, one or more ("Fungicide", "Nematicide"); "Unclassified" if none. */
  purposes: string[];
  /** The ingredient's type, independent of the products listing it. */
  type: IngredientTypeName;
  /** Why it has that type ("Rule: …", "Reviewed: …"; how it was inferred, for old catalogs). */
  typeBasis: string;
  /** Plant-incorporated protectants: the trait proteins (or RNA) it names. */
  traits: string[];
  /** Has a reviewed classification (an `ingredient_reference` entry). */
  reviewed: boolean;
  /** Catalog products listing it. */
  products: readonly Product[];
  count: number;
  /** EPA sites of those products, in catalog scope order. */
  sites: string[];
  /** EPA pesticide types (technology) of those products, A–Z (CSV only). */
  technologies: string[];
}

/** Ingredient types, in the order the filter, groups and tags list them. */
export const INGREDIENT_TYPES: readonly IngredientTypeName[] = [
  'Conventional chemical',
  'Biochemical',
  'Microbial',
  'Plant-incorporated protectant',
];

/** EPA product pesticide types → ingredient types (old `ing-tech` links; old catalogs). */
export const EPA_TYPE_TO_INGREDIENT_TYPE: Record<string, IngredientTypeName> = {
  'Conventional Chemical': 'Conventional chemical',
  Antimicrobial: 'Conventional chemical',
  Biochemical: 'Biochemical',
  Microbial: 'Microbial',
  'Plant-Incorp. Protectant': 'Plant-incorporated protectant',
};

/**
 * An ingredient's type: the published `ingredient_types` entry, or (catalogs from before
 * 2026-11-30) the type most of its Section 3 products have (distributor records only when
 * there are none: EPA's typing of those is unreliable), ties in `INGREDIENT_TYPES` order.
 */
export function ingredientType(
  catalog: Catalog,
  name: string,
  products: readonly Product[],
): { type: IngredientTypeName; basis: string } {
  const published = catalog.ingredient_types?.[norm(name)];
  if (published && INGREDIENT_TYPES.includes(published.type)) return published;
  const sec3 = products.filter((p) => p.record_type !== 'DP');
  const votes = new Map<IngredientTypeName, number>();
  for (const p of sec3.length ? sec3 : products) {
    const t = EPA_TYPE_TO_INGREDIENT_TYPE[p.pesticide_type];
    if (t) votes.set(t, (votes.get(t) ?? 0) + 1);
  }
  const best = [...INGREDIENT_TYPES].sort((a, b) => (votes.get(b) ?? 0) - (votes.get(a) ?? 0))[0];
  return {
    type: votes.size ? best : 'Conventional chemical',
    basis: 'Inferred from the EPA types of its products',
  };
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
  // One entry per ingredient (`ingredient-identity.ts`), keyed by its record name.
  entries = ingredientIdentities(catalog).map(({ name: key, reviewed }) => {
    const products = productsWithIngredient(catalog.products, key);
    const info = ref(reference, { name: key });
    const type = ingredientType(catalog, key, products);
    return {
      key,
      info,
      short: shortIngredientName(info.name),
      purposes: ingredientPurposes(info),
      type: type.type,
      typeBasis: type.basis,
      traits: type.type === 'Plant-incorporated protectant' ? traitProteins(key) : [],
      reviewed,
      products,
      count: products.length,
      sites: [...new Set(products.flatMap((p) => p.sites))].sort(
        (a, b) => rank(a) - rank(b) || compareText(a, b),
      ),
      technologies: aToZ(products.map((p) => p.pesticide_type).filter(Boolean)),
    };
  });
  entryCache.set(catalog, entries);
  return entries;
}

/** The guide entry of an ingredient, by its EPA or reviewed name (any case or spacing). */
export function findIngredientEntry(
  entries: readonly IngredientEntry[],
  name: string,
): IngredientEntry | undefined {
  const n = norm(name);
  return entries.find((e) => norm(e.key) === n) ?? entries.find((e) => norm(e.info.name) === n);
}

/** A type basis as read in the dialog: without its "Rule:" / "Reviewed:" prefix. */
export function typeBasisText(basis: string): string {
  const text = basis.replace(/^(?:Rule|Reviewed):\s*/, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---- filters ----------------------------------------------------------------

/** Values of the classification-status filter. */
const REVIEW_VALUES = ['reviewed', 'awaiting'] as const;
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
  'type',
  'sites',
  'review',
] as const;
export type IngredientFilter = (typeof INGREDIENT_FILTERS)[number];

export type IngredientSortColumn = 'name' | 'products' | 'purpose' | 'type' | 'group' | 'chemistry';
export type IngredientSortKey =
  | 'name'
  | 'name-desc'
  | 'products'
  | 'products-asc'
  | 'purpose'
  | 'purpose-desc'
  | 'type'
  | 'type-desc'
  | 'group'
  | 'group-desc'
  | 'chemistry'
  | 'chemistry-desc';

/**
 * Orders of the guide (`sorts.ts`). Each List column sorts by a key and its reverse; the
 * Sort menu offers them all. Entries without a value (no group, awaiting review) always
 * come last. "Most products first" reads as descending.
 */
export const INGREDIENT_SORTS: SortTable<IngredientSortKey, IngredientSortColumn> = {
  name: { label: 'Ingredient A–Z', column: 'name', reverse: 'name-desc' },
  'name-desc': { label: 'Ingredient Z–A', column: 'name', reverse: 'name', descending: true },
  products: {
    label: 'Most products first',
    column: 'products',
    reverse: 'products-asc',
    descending: true,
  },
  'products-asc': { label: 'Fewest products first', column: 'products', reverse: 'products' },
  purpose: { label: 'Purpose A–Z', column: 'purpose', reverse: 'purpose-desc' },
  'purpose-desc': {
    label: 'Purpose Z–A',
    column: 'purpose',
    reverse: 'purpose',
    descending: true,
  },
  type: { label: 'Type, in order', column: 'type', reverse: 'type-desc' },
  'type-desc': { label: 'Type, reversed', column: 'type', reverse: 'type', descending: true },
  group: { label: 'FRAC / IRAC group, in order', column: 'group', reverse: 'group-desc' },
  'group-desc': {
    label: 'FRAC / IRAC group, reversed',
    column: 'group',
    reverse: 'group',
    descending: true,
  },
  chemistry: { label: 'Chemical group A–Z', column: 'chemistry', reverse: 'chemistry-desc' },
  'chemistry-desc': {
    label: 'Chemical group Z–A',
    column: 'chemistry',
    reverse: 'chemistry',
    descending: true,
  },
};

export interface IngredientFilters {
  query: string;
  /** Reviewed purposes ("Fungicide", "Unclassified" …). */
  purpose: string[];
  /** FRAC / IRAC group codes. */
  frac: string[];
  irac: string[];
  /**
   * Chemical groups (`chemicalGroup` of the reviewed classification: "SDHI fungicides"),
   * as Group by, chips and links name them.
   */
  chemistry: string[];
  /** Ingredient types (`INGREDIENT_TYPES`). */
  type: string[];
  /** EPA sites of the products listing the ingredient. */
  sites: string[];
  review: ReviewValue[];
  sort: IngredientSortKey;
  /** Sections of the guide (`INGREDIENT_GROUPS`); not a filter. */
  group: IngredientGroupBy;
}

export function emptyIngredientFilters(): IngredientFilters {
  return {
    query: '',
    purpose: [],
    frac: [],
    irac: [],
    chemistry: [],
    type: [],
    sites: [],
    review: [],
    sort: 'name',
    group: 'none',
  };
}

/**
 * How many of the guide's filters have a choice (the Filters button's badge). The search
 * isn't counted: it has its own box in view.
 */
export function ingredientFilterCount(f: IngredientFilters): number {
  return INGREDIENT_FILTERS.filter((field) => f[field].length > 0).length;
}

/** Filters after Reset: everything cleared; the order and grouping are kept (as on Explore). */
export function resetIngredientFilters(
  f: Pick<IngredientFilters, 'sort' | 'group'>,
): IngredientFilters {
  return { ...emptyIngredientFilters(), sort: f.sort, group: f.group };
}

/** An entry's FRAC or IRAC code, as a filter field and value, or null. */
export function moaCode(
  e: Pick<IngredientEntry, 'info'>,
): { field: 'frac' | 'irac'; scheme: 'FRAC' | 'IRAC'; value: string } | null {
  if (e.info.frac_code) return { field: 'frac', scheme: 'FRAC', value: e.info.frac_code };
  if (e.info.irac_code) return { field: 'irac', scheme: 'IRAC', value: e.info.irac_code };
  return null;
}

/** An entry's values for a filter. Crops come from its products; the rest from the ingredient. */
function ingredientFacetValues(e: IngredientEntry, field: IngredientFilter): string[] {
  switch (field) {
    case 'purpose':
      return e.purposes;
    case 'frac':
      return e.info.frac_code ? [e.info.frac_code] : [];
    case 'irac':
      return e.info.irac_code ? [e.info.irac_code] : [];
    case 'chemistry':
      return e.reviewed ? [chemicalGroup(e.info.classification)] : [];
    case 'sites':
      return e.sites;
    case 'type':
      return [e.type];
    case 'review':
      return [e.reviewed ? 'reviewed' : 'awaiting'];
  }
}

const haystacks = new WeakMap<IngredientEntry, string>();

/**
 * What the search box looks in: the EPA name, the reviewed and short names, synonyms,
 * group, purposes, type and classification.
 */
function haystack(e: IngredientEntry): string {
  let hay = haystacks.get(e);
  if (hay === undefined) {
    const i = e.info;
    hay = searchText(
      [
        e.key,
        i.name,
        e.short,
        ...(i.synonyms || []),
        i.group,
        ...e.purposes,
        e.type,
        e.reviewed ? i.classification : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    haystacks.set(e, hay);
  }
  return hay;
}

/** The guide's list filters as a facet model (`facets.ts`). */
export const INGREDIENT_FACETS: FacetModel<IngredientEntry, IngredientFilter> = {
  fields: INGREDIENT_FILTERS,
  values: ingredientFacetValues,
};

/** Whether an entry matches the search and every filter. */
export function matchesIngredient(e: IngredientEntry, f: IngredientFilters): boolean {
  return matchesQuery(haystack(e), f.query) && matchesFacets(INGREDIENT_FACETS, e, f);
}

/**
 * The products of an entry that the crop filter keeps: the guide's product count, and
 * what "show these products" opens in Explore.
 */
export function shownProducts(
  e: IngredientEntry,
  f: Pick<IngredientFilters, 'sites'>,
): readonly Product[] {
  if (!f.sites.length) return e.products;
  return e.products.filter((p) => p.sites.some((site) => f.sites.includes(site)));
}

export interface IngredientRow extends IngredientEntry {
  /** Products shown for it given the crop filter (`shownProducts`). */
  shown: number;
}

export interface IngredientResult {
  entries: IngredientRow[];
  /** Product counts are narrowed by the crop filter. */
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
    narrowed: f.sites.length > 0,
  };
}

/** Order of resistance groups: FRAC before IRAC, codes in group order. */
function compareGroups(a: IngredientEntry, b: IngredientEntry): number | null {
  const x = moaCode(a);
  const y = moaCode(b);
  if (!x || !y) return null;
  return compareText(x.field, y.field) || compareMoaCodes(x.value, y.value);
}

/** By the name shown (short), then the full name. */
const byName = (a: IngredientEntry, b: IngredientEntry) =>
  compareBase(a.short, b.short) ||
  compareBase(a.info.name, b.info.name) ||
  compareText(a.key, b.key);

function sortIngredients<T extends IngredientEntry & { shown?: number }>(
  rows: T[],
  sort: IngredientSortKey,
): T[] {
  /** By a text key, empty values last whichever the direction; ties by name. */
  const byText = (key: (e: T) => string, dir: 1 | -1) => byTextKey(key, dir, byName, compareBase);
  const products = (dir: 1 | -1) => (a: T, b: T) =>
    dir * ((a.shown ?? a.count) - (b.shown ?? b.count)) || byName(a, b);
  const group = (dir: 1 | -1) => (a: T, b: T) => {
    const order = compareGroups(a, b);
    if (order === null) return moaCode(a) ? -1 : moaCode(b) ? 1 : byName(a, b);
    return dir * order || byName(a, b);
  };
  const purpose = (e: T) => (e.reviewed ? e.purposes.join(' / ') : '');
  const typeOrder = (dir: 1 | -1) => (a: T, b: T) =>
    dir * (INGREDIENT_TYPES.indexOf(a.type) - INGREDIENT_TYPES.indexOf(b.type)) || byName(a, b);
  const chemistry = (e: T) => (e.reviewed ? e.info.classification : '');
  const compare: Record<IngredientSortKey, (a: T, b: T) => number> = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    products: products(-1),
    'products-asc': products(1),
    purpose: byText(purpose, 1),
    'purpose-desc': byText(purpose, -1),
    type: typeOrder(1),
    'type-desc': typeOrder(-1),
    group: group(1),
    'group-desc': group(-1),
    chemistry: byText(chemistry, 1),
    'chemistry-desc': byText(chemistry, -1),
  };
  return rows.sort(compare[sort] ?? byName);
}

// ---- options, counts, chips -------------------------------------------------

export type IngredientOptions = Record<IngredientFilter, readonly string[]>;

const optionCache = new WeakMap<Catalog, IngredientOptions>();

/**
 * Each filter's choices, in display order ("Unclassified" last; codes in group order).
 * Cached per catalog.
 */
export function ingredientFilterOptions(catalog: Catalog): IngredientOptions {
  let options = optionCache.get(catalog);
  if (!options) optionCache.set(catalog, (options = buildFilterOptions(catalog)));
  return options;
}

function buildFilterOptions(catalog: Catalog): IngredientOptions {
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
    type: INGREDIENT_TYPES.filter((t) => entries.some((e) => e.type === t)),
    // Scope order, as Explore lists them; sites none of the products has are left out.
    sites: [
      ...scope.filter((x) => present.has(x)),
      ...aToZ([...present].filter((x) => !scope.includes(x))),
    ],
    review: REVIEW_VALUES,
  };
}

/**
 * How an option reads in its list: FRAC / IRAC codes with their group names
 * (`moaLabel`: "3 · DMI"), chemical groups by their classification text, crops by their
 * short site name, review states in words.
 */
export function ingredientOptionLabel(
  catalog: Catalog,
  field: IngredientFilter,
  value: string,
): string {
  if (field === 'review') return REVIEW_LABELS[value as ReviewValue] ?? value;
  if (field === 'sites') return shortSite(value);
  if (field === 'frac' || field === 'irac')
    return moaLabel(catalog.ingredient_reference || {}, field, value);
  if (field === 'chemistry') return chemistryClassifications(catalog).get(value) ?? value;
  return value;
}

const classificationCache = new WeakMap<Catalog, Map<string, string>>();

/**
 * A chemical group's option text: its reviewed classifications in the guide ("SDHI
 * fungicides; respiration complex II"), joined with " / " when there are several.
 */
function chemistryClassifications(catalog: Catalog): Map<string, string> {
  let texts = classificationCache.get(catalog);
  if (!texts) {
    const sets = new Map<string, Set<string>>();
    for (const e of ingredientEntries(catalog)) {
      if (!e.reviewed) continue;
      const group = chemicalGroup(e.info.classification);
      if (!sets.has(group)) sets.set(group, new Set());
      sets.get(group)!.add(e.info.classification);
    }
    texts = new Map([...sets].map(([group, set]) => [group, aToZ(set).join(' / ')]));
    classificationCache.set(catalog, texts);
  }
  return texts;
}

/** The guide's filter bar, in order. */
export const INGREDIENT_FILTER_CONTROLS: readonly FilterControl<IngredientFilter>[] = [
  { field: 'purpose', id: 'ig-purpose', label: 'Purpose', all: 'All purposes' },
  { field: 'frac', id: 'ig-frac', label: 'FRAC group', all: 'All FRAC groups' },
  { field: 'irac', id: 'ig-irac', label: 'IRAC group', all: 'All IRAC groups' },
  { field: 'chemistry', id: 'ig-chem', label: 'Chemical group', all: 'All chemical groups' },
  { field: 'type', id: 'ig-type', label: 'Type', all: 'All types' },
  { field: 'sites', id: 'ig-crop', label: 'Crop', all: 'All crops' },
  { field: 'review', id: 'ig-review', label: 'Classification', all: 'All ingredients' },
];

/**
 * A guide filter's options as its control lists them (`ingredientOptionLabel`; crops,
 * chemical groups and FRAC / IRAC groups summarised by their short name), with ingredient
 * counts when given.
 */
export function ingredientChoices(
  catalog: Catalog,
  field: IngredientFilter,
  values: readonly string[],
  counts?: ReadonlyMap<string, number> | null,
): MultiOption[] {
  return filterChoices(
    values,
    (value) => ({
      label: ingredientOptionLabel(catalog, field, value),
      ...(field === 'sites' && { short: shortSite(value) }),
      ...(field === 'chemistry' && { short: value }),
      ...((field === 'frac' || field === 'irac') && { short: value }),
    }),
    counts,
  );
}

/** How an applied value reads in the chip row ("FRAC 3", "Chemical group: SDHI fungicides"). */
export function ingredientValueLabel(field: IngredientFilter, value: string): string {
  switch (field) {
    case 'frac':
      return 'FRAC ' + value;
    case 'irac':
      return 'IRAC ' + value;
    case 'chemistry':
      return 'Chemical group: ' + value;
    case 'sites':
      return 'Crop: ' + shortSite(value);
    case 'type':
      return 'Type: ' + value;
    case 'review':
      return REVIEW_LABELS[value as ReviewValue] ?? value;
    default:
      return value;
  }
}

export type IngredientChipKey = { field: 'query' } | ValueChip<IngredientFilter>['key'];

export interface IngredientChip {
  label: string;
  key: IngredientChipKey;
}

/** Applied-filter chips: the search, then each value in the filter bar's order. */
export function appliedIngredientFilters(f: IngredientFilters): IngredientChip[] {
  const search = searchChipLabel(f.query);
  return [
    ...(search ? [{ label: search, key: { field: 'query' as const } }] : []),
    ...valueChips(f, INGREDIENT_FILTERS, ingredientValueLabel),
  ];
}

/** Filters with one chip's search or value cleared. */
export function clearIngredientChip(
  f: IngredientFilters,
  key: IngredientChipKey,
): IngredientFilters {
  if (key.field === 'query') return { ...f, query: '' };
  return withoutValue(f, key.field, key.value);
}
