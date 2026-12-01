// Shareable URL state (PLAN 4b): what's on screen <-> the query string, so a pasted
// link reproduces the view. Pure: no window, no runes. `app-state.svelte.ts` decides
// when to read and write (push vs replace, popstate).
//
// Parameters (only non-default values are written; a fresh page has a clean URL):
//
//   tab=matrix              tab: matrix | ingredients | guide | data (products is the default)
//   product=264-929         open product dialog (EPA registration id)
//   ingredient=thiram       open ingredient dialog (ingredient name, slugged)
//
//   Products tab only (other tabs don't carry them, so their links stay short):
//   q=thiram+metalaxyl      search
//
//   The list filters take one value or a comma list (any of them matches; a repeated
//   parameter is accepted too, as are the single-value links written before 4c):
//   ai=thiram,metalaxyl     active ingredients (reference name, slugged)
//   crop=soybeans,corn      seed-treatment sites (short site name, slugged)
//   purpose=fungicide,insecticide   purposes
//   technology=microbial    technology (pesticide type)
//   manufacturer=bayer-cropscience-lp,syngenta-crop-protection-llc   registrants
//   quality=verified        verified | base-linked | needs-review
//   frac=3,11  irac=4a      FRAC / IRAC group codes
//   signal=danger,warning   danger | warning | caution | none | not-supplied
//   rup=yes                 yes | no | unknown
//   distributors=hide       leave out distributor products (EPA `DP` records)
//   from=2020-01-01         status date from (no longer in the sidebar; links still work)
//   to=2025-12-31           status date to; omitted when it is the catalog's default end
//                           date (`defaultEnd`); `to=none` means a cleared end date
//   sort=updated            any key of SORTS except the default `name`
//   group=crop              sections (PRODUCT_GROUPS) other than the default `none`
//   view=list               List view (Cards is the default)
//   page=3                  results page (> 1)
//
//   Comparison matrix tab only:
//   compare=264-929,70506-625   compared product ids, in column order
//
//   Ingredient guide tab only (`tab=ingredients`). The same names as Explore's where the
//   meaning matches; parsing is tab-scoped, so a guide link never sets Explore's filters
//   and an Explore link never sets the guide's:
//   q=bacillus              search
//   purpose=fungicide       reviewed purposes (comma lists, as above)
//   frac=3,11  irac=4a      FRAC / IRAC group codes
//   chem=sdhi-fungicides    chemical groups (the reviewed classification, slugged by
//                           its part before ";")
//   type=microbial          ingredient types (INGREDIENT_TYPES)
//   crop=soybeans           crops of the products listing the ingredient
//   review=awaiting         reviewed | awaiting (classification status)
//   sort=products           any key of INGREDIENT_SORTS except the default `name`
//   group=type              sections (INGREDIENT_GROUPS) other than the default `none`
//   view=list               List view (Cards is the default)
//
//   Read only (links from before 2026-12): the guide's old prefixed names `ing-q`,
//   `ing-purpose`, `ing-frac`, `ing-irac`, `ing-chem`, `ing-type`, `ing-crop`,
//   `ing-review`, `ing-sort`, `ing-group`, `ing-view` (they name the guide whatever the
//   tab; a new name wins over its old one) and `ing-tech` (EPA pesticide types, read as
//   the matching ingredient types, EPA_TYPE_TO_INGREDIENT_TYPE; Antimicrobial ->
//   Conventional chemical, when there is no type). The first write after loading
//   rewrites them to the new names.
//
// Category values are written as slugs ("Fungicide And Nematicide" ->
// fungicide-and-nematicide) when the slug is unique among the options, else verbatim.
// Parsing accepts the exact value, any letter case, or the slug. A verbatim value may
// contain commas ("Albaugh, Llc."): list items are read as the longest run of
// comma-separated pieces that names an option. Values come back in option order. Every value is checked
// against the catalog and the option lists: anything unknown is dropped, never thrown.
// Parameters this module doesn't own (`embed`, analytics tags, ...) are kept verbatim.

import {
  categoryOptions,
  defaultEnd,
  filterOptions,
  LIST_FILTERS,
  SORTS,
  type Filters,
  type ListFilter,
  type SortKey,
} from './filters';
import { norm, shortSite } from './format';
import {
  chemicalGroup,
  emptyIngredientFilters,
  EPA_TYPE_TO_INGREDIENT_TYPE,
  INGREDIENT_FILTERS,
  INGREDIENT_GROUPS,
  INGREDIENT_SORTS,
  ingredientFilterOptions,
  ingredientNames,
  type IngredientFilter,
  type IngredientFilters,
  type IngredientGroupBy,
  type IngredientSortKey,
} from './ingredients';
import { MAX_COMPARE } from './compare';
import { PRODUCT_GROUPS, type ProductGroupBy } from './product-groups';
import type { ProductView } from './preferences';
import type { Catalog, IngredientTypeName } from './types';

/** The five tabs of the Oct 19 reference. */
export const VIEWS = ['products', 'matrix', 'ingredients', 'guide', 'data'] as const;
export type View = (typeof VIEWS)[number];
export type DialogContent =
  { kind: 'product'; id: string } | { kind: 'ingredient'; name: string } | null;

/** Everything a link reproduces. */
export interface UrlState {
  tab: View;
  filters: Filters;
  page: number;
  productView: ProductView;
  dialog: DialogContent;
  compare: readonly string[];
  /** The Ingredient guide's search, filters, order and view (written on its tab only). */
  ingredients?: IngredientUrlState;
}

export interface IngredientUrlState {
  filters: IngredientFilters;
  view: ProductView;
}

/** Ingredient-guide state described by a URL (complete: absent values are defaults). */
export interface ParsedIngredients {
  filters: IngredientFilters;
  /** Only when the URL names it, so a clean URL keeps the viewer's saved preference. */
  view?: ProductView;
}

/** Products-tab state described by a URL (complete: absent values are defaults). */
export interface ParsedProducts {
  filters: Filters;
  page: number;
  /** Only when the URL names it, so a clean URL keeps the viewer's saved preference. */
  productView?: ProductView;
}

export interface ParsedUrl {
  tab: View;
  dialog: DialogContent;
  /**
   * Present when the URL describes the products tab (it is the tab, or a products
   * parameter is given). Absent: another tab's link, which leaves the filters alone.
   */
  products?: ParsedProducts;
  /** Present only with a valid `compare=`; absent leaves the selection alone. */
  compare?: string[];
  /**
   * Present when the URL describes the Ingredient guide (it is the tab, or an `ing-`
   * parameter is given). Absent leaves the guide's filters alone.
   */
  ingredients?: ParsedIngredients;
}

/** Parameters that describe the products tab. */
const PRODUCTS_PARAMS = [
  'q',
  'ai',
  'crop',
  'purpose',
  'technology',
  'manufacturer',
  'quality',
  'frac',
  'irac',
  'signal',
  'rup',
  'distributors',
  'from',
  'to',
  'sort',
  'group',
  'view',
  'page',
] as const;

/** The Ingredient guide's own parameters (only read on `tab=ingredients`). */
const INGREDIENT_PARAMS = [
  'q',
  'purpose',
  'frac',
  'irac',
  'chem',
  'type',
  'crop',
  'review',
  'sort',
  'group',
  'view',
] as const;

/** The guide's names before they were shared with Explore ("ing-frac"); read only. */
const OLD_INGREDIENT_PARAMS = [...INGREDIENT_PARAMS.map((k) => 'ing-' + k), 'ing-tech'];

/** The URL parameter of each Ingredient guide filter. */
const INGREDIENT_PARAM: Record<IngredientFilter, string> = {
  purpose: 'purpose',
  frac: 'frac',
  irac: 'irac',
  chemistry: 'chem',
  type: 'type',
  sites: 'crop',
  review: 'review',
};

/** How a guide filter's options are slugged (crops by short name, chemistry by group). */
const ingredientLabel = (field: IngredientFilter) =>
  field === 'sites' ? shortSite : field === 'chemistry' ? chemicalGroup : (o: string) => o;

/** Every parameter this module reads or writes. */
export const PARAMS = [
  ...new Set([
    'tab',
    'product',
    'ingredient',
    ...PRODUCTS_PARAMS,
    'compare',
    ...INGREDIENT_PARAMS,
    ...OLD_INGREDIENT_PARAMS,
  ]),
];

const NO_END = 'none';

/** The URL parameter of each list filter. */
const LIST_PARAM: Record<ListFilter, string> = {
  ingredient: 'ai',
  sites: 'crop',
  purpose: 'purpose',
  technology: 'technology',
  manufacturer: 'manufacturer',
  quality: 'quality',
  frac: 'frac',
  irac: 'irac',
  signal: 'signal',
  rup: 'rup',
};

/** How a list filter's options are slugged (sites by their short name). */
const listLabel = (field: ListFilter) => (field === 'sites' ? shortSite : (o: string) => o);

/**
 * The options a comma list names, in option order. Each item is the longest run of
 * pieces that names an option, so verbatim values with commas survive.
 */
function readList(
  pieces: string[],
  options: readonly string[],
  label?: (o: string) => string,
): string[] {
  const found = new Set<string>();
  for (let i = 0; i < pieces.length;) {
    let matched = 0;
    for (let j = pieces.length; j > i && !matched; j--) {
      const option = readOption(pieces.slice(i, j).join(',').trim(), options, label);
      if (option !== undefined) {
        found.add(option);
        matched = j - i;
      }
    }
    i += matched || 1;
  }
  return options.filter((o) => found.has(o));
}

/** Lowercase ASCII words joined by hyphens: "Corn (field)" -> "corn-field". */
export function slug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The URL form of an option: its slug if no other option shares it, else the value. */
function writeOption(value: string, options: readonly string[], label = (o: string) => o): string {
  const s = slug(label(value));
  return s && options.filter((o) => slug(label(o)) === s).length === 1 ? s : value;
}

/** The option a URL value names (exact, any case, or a unique slug), else undefined. */
function readOption(
  raw: string | null | undefined,
  options: readonly string[],
  label = (o: string) => o,
): string | undefined {
  if (!raw) return undefined;
  if (options.includes(raw)) return raw;
  const lower = raw.toLowerCase();
  const byCase = options.filter((o) => o.toLowerCase() === lower);
  if (byCase.length === 1) return byCase[0];
  const s = slug(raw);
  const bySlug = options.filter((o) => slug(label(o)) === s || slug(o) === s);
  return s && bySlug.length === 1 ? bySlug[0] : undefined;
}

/**
 * The option lists the URL is written and read against, built once per catalog: the
 * URL is rebuilt on every state change, and `categoryOptions` alone takes ~20 ms.
 */
const optionCache = new WeakMap<
  Catalog,
  {
    products: ReturnType<typeof filterOptions>;
    ingredients: ReturnType<typeof ingredientFilterOptions>;
    dialog: ReturnType<typeof ingredientOptions>;
  }
>();
function urlOptions(catalog: Catalog) {
  let options = optionCache.get(catalog);
  if (!options) {
    options = {
      products: filterOptions(categoryOptions(catalog)),
      ingredients: ingredientFilterOptions(catalog),
      dialog: ingredientOptions(catalog),
    };
    optionCache.set(catalog, options);
  }
  return options;
}

/**
 * Ingredients by their reference key (`norm(name)`): the name as written in the records
 * (the dialog's identity, what `ref()` and the guide look up) and one display name, the
 * reviewed reference name when there is one. A link may name either.
 */
function ingredientOptions(catalog: Catalog): Map<string, { name: string; display: string }> {
  const reference = catalog.ingredient_reference || {};
  const byKey = new Map<string, { name: string; display: string }>();
  for (const name of ingredientNames(catalog))
    if (!byKey.has(norm(name)))
      byKey.set(norm(name), { name, display: reference[norm(name)]?.name || name });
  return byKey;
}

/** An ingredient by its record or display name (any case or spacing). */
function findIngredientOption(
  options: Map<string, { name: string; display: string }>,
  name: string,
): { name: string; display: string } | undefined {
  const n = norm(name);
  return options.get(n) ?? [...options.values()].find((o) => norm(o.display) === n);
}

/** A real calendar date in YYYY-MM-DD form. */
function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function list(params: URLSearchParams, key: string): string[] {
  return params
    .getAll(key)
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
}

/** A parameter's comma-separated pieces, untrimmed (a value may hold ", "). */
function pieces(params: URLSearchParams, key: string): string[] {
  return params.getAll(key).flatMap((v) => v.split(','));
}

/** Query-string encoding that keeps commas, slashes, colons and spaces (+) readable. */
function encode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, '+')
    .replace(/%2C/gi, ',')
    .replace(/%2F/gi, '/')
    .replace(/%3A/gi, ':');
}

/** Our parameters for a state, in a stable order ('' when everything is default). */
export function serializeState(state: UrlState, catalog: Catalog): string {
  const pairs: [string, string][] = [];
  const add = (key: string, value: string | false | undefined | null) => {
    if (value) pairs.push([key, value]);
  };
  if (state.tab !== 'products') add('tab', state.tab);
  if (state.tab === 'products') {
    const f = state.filters;
    const options = urlOptions(catalog).products;
    add('q', f.query.trim());
    for (const field of LIST_FILTERS) {
      const opts = options[field];
      const chosen: readonly string[] = f[field];
      add(
        LIST_PARAM[field],
        opts
          .filter((o) => chosen.includes(o))
          .map((o) => writeOption(o, opts, listLabel(field)))
          .join(','),
      );
    }
    if (f.hideDistributors) add('distributors', 'hide');
    add('from', f.start);
    if (f.end !== defaultEnd(catalog)) add('to', f.end || NO_END);
    if (f.sort !== 'name') add('sort', f.sort);
    if (f.group !== 'none') add('group', f.group);
    if (state.productView !== 'cards') add('view', state.productView);
    if (state.page > 1) add('page', String(state.page));
  }
  if (state.tab === 'matrix') add('compare', state.compare.join(','));
  if (state.tab === 'ingredients' && state.ingredients) {
    const { filters: f, view } = state.ingredients;
    const options = urlOptions(catalog).ingredients;
    add('q', f.query.trim());
    for (const field of INGREDIENT_FILTERS) {
      const opts = options[field];
      const chosen: readonly string[] = f[field];
      add(
        INGREDIENT_PARAM[field],
        opts
          .filter((o) => chosen.includes(o))
          .map((o) => writeOption(o, opts, ingredientLabel(field)))
          .join(','),
      );
    }
    if (f.sort !== 'name') add('sort', f.sort);
    if (f.group !== 'none') add('group', f.group);
    if (view !== 'cards') add('view', view);
  }
  if (state.dialog?.kind === 'product') add('product', state.dialog.id);
  if (state.dialog?.kind === 'ingredient') {
    const options = urlOptions(catalog).dialog;
    const option = findIngredientOption(options, state.dialog.name);
    const displays = [...options.values()].map((o) => o.display);
    if (option) add('ingredient', writeOption(option.display, displays));
  }
  return pairs.map(([k, v]) => `${k}=${encode(v)}`).join('&');
}

/** Read a query string against the catalog. Unknown or invalid values are dropped. */
export function parseState(search: string, catalog: Catalog): ParsedUrl {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    params = new URLSearchParams();
  }
  const get = (key: string) => params.get(key)?.trim() || '';
  const tab = (readOption(get('tab'), VIEWS) as View | undefined) ?? 'products';
  const products = catalog.products ?? [];
  const ids = new Set(products.map((p) => p.id));

  let dialog: DialogContent = null;
  const productId = get('product');
  const ingredients = urlOptions(catalog).dialog;
  const display = readOption(
    get('ingredient'),
    [...ingredients.values()].map((o) => o.display),
  );
  // The dialog names the ingredient as the records do (its key), not by its display name.
  const ingredient = display && findIngredientOption(ingredients, display)?.name;
  if (productId && ids.has(productId)) dialog = { kind: 'product', id: productId };
  else if (ingredient) dialog = { kind: 'ingredient', name: ingredient };

  const parsed: ParsedUrl = { tab, dialog };

  // Tab-scoped: Explore's parameters describe Explore on any tab but the guide's, whose
  // links use the same names for its own filters.
  if (tab === 'products' || (tab !== 'ingredients' && PRODUCTS_PARAMS.some((k) => params.has(k)))) {
    const options = urlOptions(catalog).products;
    const pick = <F extends ListFilter>(field: F) =>
      readList(pieces(params, LIST_PARAM[field]), options[field], listLabel(field)) as Filters[F];
    const from = get('from');
    const to = get('to');
    const filters: Filters = {
      query: params.get('q')?.slice(0, 200) ?? '',
      ingredient: pick('ingredient'),
      hideDistributors: get('distributors').toLowerCase() === 'hide',
      // Option order (sites: catalog order), as the lists show them.
      sites: pick('sites'),
      purpose: pick('purpose'),
      technology: pick('technology'),
      manufacturer: pick('manufacturer'),
      quality: pick('quality'),
      frac: pick('frac'),
      irac: pick('irac'),
      signal: pick('signal'),
      rup: pick('rup'),
      start: isDate(from) ? from : '',
      end: isDate(to) ? to : to.toLowerCase() === NO_END ? '' : defaultEnd(catalog),
      sort: (readOption(get('sort'), Object.keys(SORTS)) as SortKey | undefined) ?? 'name',
      group:
        (readOption(get('group'), Object.keys(PRODUCT_GROUPS)) as ProductGroupBy | undefined) ??
        'none',
    };
    const page = /^\d{1,5}$/.test(get('page')) ? Math.max(1, Number(get('page'))) : 1;
    const view = readOption(get('view'), ['cards', 'list']) as ProductView | undefined;
    parsed.products = { filters, page, ...(view ? { productView: view } : {}) };
  }

  const oldGuideLink = OLD_INGREDIENT_PARAMS.some((k) => params.has(k));
  if (tab === 'ingredients' || oldGuideLink) {
    // On the guide's tab, its shared names; an old `ing-` name where the new one is absent.
    const name = (key: string) =>
      tab === 'ingredients' && params.has(key) ? key : params.has('ing-' + key) ? 'ing-' + key : '';
    const value = (key: string) => (name(key) ? params.get(name(key))?.trim() || '' : '');
    const listOf = (key: string) => (name(key) ? pieces(params, name(key)) : []);
    const options = urlOptions(catalog).ingredients;
    const filters = emptyIngredientFilters();
    filters.query = name('q') ? (params.get(name('q'))?.slice(0, 200) ?? '') : '';
    for (const field of INGREDIENT_FILTERS)
      (filters[field] as string[]) = readList(
        listOf(INGREDIENT_PARAM[field]),
        options[field],
        ingredientLabel(field),
      );
    if (!filters.type.length && params.has('ing-tech')) {
      const old = readList(pieces(params, 'ing-tech'), Object.keys(EPA_TYPE_TO_INGREDIENT_TYPE));
      const types = new Set(old.map((t) => EPA_TYPE_TO_INGREDIENT_TYPE[t]));
      filters.type = options.type.filter((t) => types.has(t as IngredientTypeName));
    }
    filters.sort =
      (readOption(value('sort'), Object.keys(INGREDIENT_SORTS)) as IngredientSortKey | undefined) ??
      'name';
    filters.group =
      (readOption(value('group'), Object.keys(INGREDIENT_GROUPS)) as
        IngredientGroupBy | undefined) ?? 'none';
    const view = readOption(value('view'), ['cards', 'list']) as ProductView | undefined;
    parsed.ingredients = { filters, ...(view ? { view } : {}) };
  }

  if (params.has('compare')) {
    const wanted = [...new Set(list(params, 'compare'))].filter((id) => ids.has(id));
    if (wanted.length) parsed.compare = wanted.slice(0, MAX_COMPARE);
  }
  return parsed;
}

/** The parameters of a query string this module doesn't own, verbatim (e.g. `embed`). */
function foreignParts(search: string): string[] {
  const owned = new Set<string>(PARAMS);
  return search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => {
      if (!part) return false;
      let key = part.split('=')[0];
      try {
        key = decodeURIComponent(key.replace(/\+/g, ' '));
      } catch {
        // Keep a malformed foreign part as it is.
      }
      return !owned.has(key);
    });
}

/** `?…` for a state: the foreign parameters first (unchanged), then ours. '' when empty. */
export function withState(currentSearch: string, ours: string): string {
  const parts = [...foreignParts(currentSearch), ...(ours ? [ours] : [])];
  return parts.length ? '?' + parts.join('&') : '';
}

/** Our parameters of a query string, as `serializeState` would order them (for comparison). */
export function ownedQuery(search: string): string {
  const foreign = new Set(foreignParts(search));
  return search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => part && !foreign.has(part))
    .join('&');
}

/** True when two serialized states differ only in a search text (debounced writes). */
export function onlySearchDiffers(a: string, b: string): boolean {
  if (a === b) return false;
  const strip = (q: string) =>
    q
      .split('&')
      .filter((part) => part && !part.startsWith('q='))
      .join('&');
  return strip(a) === strip(b);
}
