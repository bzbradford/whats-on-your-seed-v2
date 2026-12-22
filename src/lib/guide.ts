// Links from the Treatment guide and the Sources tab into Explore products: which
// filters a guide entry stands for, and how many products that shows. Counts use the
// same filters `app.showProducts(patch)` applies (every filter reset, then the patch),
// so a tag's number is what Explore then shows.

import { compareText } from './format';
import {
  catalogFacetCounts,
  categoryOptions,
  countProducts,
  LIST_FILTERS,
  resetFilters,
  type Filters,
} from './filters';
import { moaClassifications, moaCodes, type Scheme, type SignalKey } from './product-facts';
import type { Catalog } from './types';

/** A guide entry's way into Explore: what it says, the filters it applies, the count. */
export interface ExploreLink {
  label: string;
  patch: Partial<Filters>;
  count: number;
}

/**
 * Products Explore shows for `patch` (all other filters reset, as `showProducts` does).
 * One value of one list filter, which is what nearly every link applies, is read from the
 * catalog's option counts; anything else is counted.
 */
export function exploreCount(catalog: Catalog, patch: Partial<Filters>): number {
  const [field, ...others] = Object.keys(patch);
  const list = LIST_FILTERS.find((f) => f === field);
  const values = list && patch[list];
  if (list && !others.length && values?.length === 1) {
    const known = catalogFacetCounts(catalog)[list].get(values[0]);
    if (known !== undefined) return known;
  }
  return countProducts(catalog, { ...resetFilters({ sort: 'name' }, catalog), ...patch });
}

function link(catalog: Catalog, label: string, patch: Partial<Filters>): ExploreLink {
  return { label, patch, count: exploreCount(catalog, patch) };
}

/**
 * Explore filters for a row of the guide's treatment-type table, by its type name:
 * fungicide, insecticide and nematicide are EPA product purposes of the same name;
 * "Biological biopesticide" maps to EPA's microbial and biochemical pesticide types
 * (EPA's biopesticide categories, apart from plant-incorporated protectants, which the
 * guide says are not seed coatings). Inoculants have no EPA category. Values the
 * catalog doesn't have are left out.
 */
export function treatmentLinks(catalog: Catalog, type: string): ExploreLink[] {
  const t = type.trim().toLowerCase();
  const options = categoryOptions(catalog);
  for (const purpose of ['Fungicide', 'Insecticide', 'Nematicide'])
    if (t === purpose.toLowerCase())
      return options.purpose.includes(purpose)
        ? [link(catalog, purpose, { purpose: [purpose] })]
        : [];
  if (t.startsWith('biological'))
    return ['Microbial', 'Biochemical']
      .filter((tech) => options.technology.includes(tech))
      .map((tech) => link(catalog, tech, { technology: [tech] }));
  return [];
}

/**
 * The signal-word filter value for a row of the guide's signal-word table ("DANGER",
 * "None reported by EPA", "Not supplied"), or null.
 */
export function signalWordKey(word: string): SignalKey | null {
  const w = word.trim().toUpperCase();
  if (w === 'DANGER' || w === 'WARNING' || w === 'CAUTION') return w;
  if (w.startsWith('NONE')) return 'NONE';
  if (w.startsWith('NOT SUPPLIED')) return 'NOT_SUPPLIED';
  return null;
}

/** A signal-word table row's way into Explore (null for a word the filter doesn't know). */
export function signalLink(catalog: Catalog, word: string): ExploreLink | null {
  const key = signalWordKey(word);
  return key ? link(catalog, word, { signal: [key] }) : null;
}

export interface MoaRow {
  code: string;
  /** The reviewed group and target ("MBC fungicides; tubulin assembly"). */
  classification: string;
  count: number;
}

/**
 * The FRAC or IRAC groups found in the catalog, in group order, with the reviewed
 * classification text of their ingredients and the products Explore shows for each.
 */
export function moaRows(catalog: Catalog, scheme: Scheme): MoaRow[] {
  const reference = catalog.ingredient_reference || {};
  return moaCodes(reference, scheme)
    .map((code) => ({
      code,
      classification: moaClassifications(reference, scheme, code).join(' / '),
      count: exploreCount(catalog, { [scheme]: [code] }),
    }))
    .filter((row) => row.count > 0);
}

/**
 * FRAC codes whose reviewed classification is named by an abbreviation ("DMI" → 3 from
 * "DMI fungicides; sterol biosynthesis"), for the glossary's links.
 */
export function codesForAbbreviation(rows: readonly MoaRow[], abbreviation: string): string[] {
  const a = abbreviation.toLowerCase();
  return rows.filter((r) => r.classification.toLowerCase().startsWith(a + ' ')).map((r) => r.code);
}

/** EPA pesticide types (Explore's Technology filter) with their product counts, most first. */
export function technologyLinks(catalog: Catalog): ExploreLink[] {
  return categoryOptions(catalog)
    .technology.map((tech) => link(catalog, tech, { technology: [tech] }))
    .sort((a, b) => b.count - a.count || compareText(a.label, b.label));
}
