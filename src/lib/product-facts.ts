// Per-product derived facts: ingredient classification lookup, FRAC/IRAC grouping,
// EPA signal word / restricted-use classification and ingredient-data quality.

import { compareBase, compareText, count, norm } from './format';
import type { IngredientReference, Product } from './types';

export type ReferenceMap = Record<string, IngredientReference>;

/** Reviewed classification for an ingredient, or the "Awaiting review" placeholder. */
export function ref(reference: ReferenceMap, ai: { name: string }): IngredientReference {
  return (
    reference[norm(ai.name)] || {
      name: ai.name,
      purpose: 'Unclassified',
      group: 'Not classified',
      classification: 'Awaiting review',
      explanation: 'This ingredient has not yet been assigned a reviewed classification.',
    }
  );
}

/**
 * An ingredient's reviewed purposes, one or more ("Fungicide", "Nematicide"). Catalogs
 * before 2026-11-30 have only `purpose`, a string joined with "/" ("Fungicide /
 * nematicide"); each part is capitalised.
 */
export function ingredientPurposes(r: Pick<IngredientReference, 'purpose' | 'purposes'>): string[] {
  if (r.purposes?.length) return r.purposes;
  const parts = (r.purpose || 'Unclassified')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1));
}

/**
 * The purposes a combined EPA product purpose names: "Fungicide/Fungistat" → Fungicide,
 * Fungistat; "Fungicide And Nematicide" → Fungicide, Nematicide. Only where every part is
 * a purpose by its name (-cide or -stat): "Nonviable Microbial/Transgenic Plant" is one
 * category, and any other value is itself. Filters, counts, links and Group by go by the
 * parts; the display and the exports keep EPA's wording.
 */
export function purposeParts(purpose: string): string[] {
  const parts = purpose.split(/\s*\/\s*|\s+and\s+/i);
  return parts.length > 1 && parts.every((x) => /(?:cide|stat)$/i.test(x)) ? parts : [purpose];
}

/** A product's purposes as filters and groups use them (`purposeParts`), each once. */
export function productPurposes(p: Pick<Product, 'purposes'>): string[] {
  return [...new Set(p.purposes.flatMap(purposeParts))];
}

/** Whether an ingredient has a reviewed classification. */
export function isReviewed(reference: ReferenceMap, ai: { name: string }): boolean {
  return norm(ai.name) in reference;
}

/**
 * A FRAC or IRAC code as the CSV exports write it: a reviewed ingredient without one has
 * "None"; "Not reviewed" is only for ingredients awaiting review.
 */
export function moaCodeText(code: string | null | undefined, reviewed: boolean): string {
  return code || (reviewed ? 'None' : 'Not reviewed');
}

export type Scheme = 'frac' | 'irac';

/** Distinct FRAC or IRAC codes across a product's ingredients, in numeric-aware order. */
export function moaGroups(reference: ReferenceMap, p: Product, scheme: Scheme): string[] {
  const codes = p.ingredients
    .map((a) => ref(reference, a)[`${scheme}_code`])
    .filter((x): x is string => Boolean(x));
  return [...new Set(codes)].sort(compareMoaCodes);
}

/** One scheme's codes on a product, as cards and List rows show them ("FRAC 4, 7"). */
export interface ResistanceGroup {
  field: Scheme;
  /** "FRAC" or "IRAC". */
  scheme: string;
  codes: string[];
}

/** A product's FRAC and IRAC codes, leaving out a scheme without reviewed assignments. */
export function resistanceGroups(reference: ReferenceMap, p: Product): ResistanceGroup[] {
  return (['frac', 'irac'] as const)
    .map((field) => ({
      field,
      scheme: field.toUpperCase(),
      codes: moaGroups(reference, p, field),
    }))
    .filter((g) => g.codes.length);
}

/**
 * Order of FRAC / IRAC group codes: numeric codes first, by number then suffix
 * (1, 1A, 1B, 2, 3, 4A, 11, 28), then letter-prefixed groups by prefix, then number
 * (BM02, M01, M03, P07, U12). Used wherever the codes are listed.
 */
export function compareMoaCodes(a: string, b: string): number {
  const parse = (code: string) => {
    const [, prefix = '', num = '', rest = ''] = /^([A-Za-z]*)(\d*)(.*)$/.exec(code.trim()) ?? [];
    return { prefix: prefix.toUpperCase(), num: num ? Number(num) : -1, rest };
  };
  const x = parse(a);
  const y = parse(b);
  if (x.prefix !== y.prefix) {
    if (!x.prefix || !y.prefix) return x.prefix ? 1 : -1;
    return x.prefix < y.prefix ? -1 : 1;
  }
  return x.num - y.num || compareText(x.rest, y.rest) || compareText(a, b);
}

/** The chemical group of a classification: the part before "; " ("SDHI fungicides"). */
export function chemicalGroup(classification: string): string {
  return classification.split(';')[0].trim();
}

/**
 * The name of a FRAC / IRAC group as tags and options read it: the chemical group without
 * a trailing "fungicides" / "insecticides" ("SDHI fungicides; …" → "SDHI").
 */
export function moaGroupName(classification: string): string {
  const group = chemicalGroup(classification);
  return group.replace(/\s+(?:fungicides|insecticides)$/i, '') || group;
}

/** What the reviewed reference says about one FRAC or IRAC group. */
interface MoaGroup {
  /** Group names of its ingredients (`moaGroupName`), A–Z, joined with " / "; or ''. */
  name: string;
  /** Its ingredients' classification texts, each once, in reference order. */
  classifications: string[];
}

const moaIndexCache = new WeakMap<ReferenceMap, Map<string, MoaGroup>>();

/** The reference's FRAC / IRAC groups by `scheme:code`, in reference order (cached). */
function moaIndex(reference: ReferenceMap): Map<string, MoaGroup> {
  let index = moaIndexCache.get(reference);
  if (index) return index;
  const sets = new Map<string, { names: Set<string>; classifications: Set<string> }>();
  for (const r of Object.values(reference)) {
    for (const s of ['frac', 'irac'] as const) {
      const c = r[`${s}_code`];
      if (!c) continue;
      const key = `${s}:${c}`;
      if (!sets.has(key)) sets.set(key, { names: new Set(), classifications: new Set() });
      if (!r.classification) continue;
      sets.get(key)!.names.add(moaGroupName(r.classification));
      sets.get(key)!.classifications.add(r.classification);
    }
  }
  index = new Map(
    [...sets].map(([key, set]) => [
      key,
      {
        name: [...set.names].sort(compareBase).join(' / '),
        classifications: [...set.classifications],
      },
    ]),
  );
  moaIndexCache.set(reference, index);
  return index;
}

/**
 * The name of a FRAC or IRAC group from the reviewed reference ("4A" → "Neonicotinoids"):
 * the group names of its reviewed ingredients (`moaGroupName`), A–Z, joined with " / ".
 * '' when no reviewed ingredient has the code.
 */
export function moaName(reference: ReferenceMap, scheme: Scheme, code: string): string {
  return moaIndex(reference).get(`${scheme}:${code}`)?.name ?? '';
}

/** The FRAC or IRAC codes the reviewed reference assigns, in group order. */
export function moaCodes(reference: ReferenceMap, scheme: Scheme): string[] {
  return [...moaIndex(reference).keys()]
    .filter((key) => key.startsWith(scheme + ':'))
    .map((key) => key.slice(scheme.length + 1))
    .sort(compareMoaCodes);
}

/** The classification texts of a group's reviewed ingredients ("MBC fungicides; …"). */
export function moaClassifications(
  reference: ReferenceMap,
  scheme: Scheme,
  code: string,
): string[] {
  return moaIndex(reference).get(`${scheme}:${code}`)?.classifications ?? [];
}

/**
 * How a FRAC / IRAC group reads in option lists, tags and headings: its code and name
 * ("4A · Neonicotinoids", "3 · DMI"), or the bare code when the reference has no name.
 * One source for both tabs; the code stays the filter and URL value.
 */
export function moaLabel(reference: ReferenceMap, scheme: Scheme, code: string): string {
  const name = moaName(reference, scheme, code);
  return name ? `${code} · ${name}` : code;
}

function unmappedCount(reference: ReferenceMap, p: Product): number {
  return p.ingredients.filter((a) => !ref(reference, a).frac_code && !ref(reference, a).irac_code)
    .length;
}

export function groupText(reference: ReferenceMap, p: Product, scheme: Scheme): string {
  const groups = moaGroups(reference, p, scheme);
  return groups.length ? groups.join(', ') : 'No reviewed assignment';
}

export function coverageText(reference: ReferenceMap, p: Product): string {
  if (!p.ingredients.length) return 'Ingredients missing; groups unknown';
  const n = unmappedCount(reference, p);
  return n
    ? `${count(n, 'ingredient')} without a reviewed FRAC/IRAC assignment`
    : 'All listed ingredients have a reviewed FRAC/IRAC assignment';
}

/** Signal word key; a missing word is 'NOT_SUPPLIED', which differs from an explicit 'NONE'. */
export type SignalKey = 'DANGER' | 'WARNING' | 'CAUTION' | 'NONE' | 'NOT_SUPPLIED';

/** Signal-word keys, most severe first. */
export const SIGNAL_VALUES = ['DANGER', 'WARNING', 'CAUTION', 'NONE', 'NOT_SUPPLIED'] as const;

/**
 * How a signal-word key reads: on badges, in tables and exports (`text`), as an option of
 * the signal-word filter and its group headings (`option`), on the filter's chip after
 * "Signal: " (`chip`). An explicit "none" (`NONE`) differs from a missing word.
 */
export const SIGNAL_WORDING: Record<SignalKey, { text: string; option: string; chip: string }> = {
  DANGER: { text: 'DANGER', option: 'DANGER', chip: 'DANGER' },
  WARNING: { text: 'WARNING', option: 'WARNING', chip: 'WARNING' },
  CAUTION: { text: 'CAUTION', option: 'CAUTION', chip: 'CAUTION' },
  NONE: { text: 'None reported by EPA', option: 'None reported by EPA', chip: 'None reported' },
  NOT_SUPPLIED: {
    text: 'Not supplied',
    option: 'Not supplied / needs review',
    chip: 'Not supplied',
  },
};

/** A signal-word key, when `value` is one. */
export function asSignalKey(value: string | null | undefined): SignalKey | null {
  return (SIGNAL_VALUES as readonly string[]).includes(value ?? '') ? (value as SignalKey) : null;
}

/** The product's signal word; a missing or unrecognised value reads 'NOT_SUPPLIED'. */
export function signalKey(p: Product): SignalKey {
  return asSignalKey(p.safety?.signal_word) ?? 'NOT_SUPPLIED';
}

export function signalText(p: Product): string {
  return SIGNAL_WORDING[signalKey(p)].text;
}

/** CSS modifier for a signal badge: DANGER and WARNING are emphasised. */
export function signalTone(key: SignalKey | null): '' | 'danger' | 'warning' {
  return key === 'DANGER' ? 'danger' : key === 'WARNING' ? 'warning' : '';
}

/** CSS modifier for the product's signal badge (`signalTone`). */
export function signalClass(p: Product): '' | 'danger' | 'warning' {
  return signalTone(signalKey(p));
}

/** Values of the restricted-use flag (`unknown`: EPA doesn't supply it). */
export const RUP_VALUES = ['yes', 'no', 'unknown'] as const;
export type RupKey = (typeof RUP_VALUES)[number];

/** How a restricted-use value reads (filter options, chips, badges, exports). */
export const RUP_LABELS: Record<RupKey, string> = {
  yes: 'Yes',
  no: 'No',
  unknown: 'Not supplied',
};

/** The product's restricted-use flag as a filter value. */
export function rupKey(p: Product): RupKey {
  const r = p.safety?.restricted_use;
  return r === true ? 'yes' : r === false ? 'no' : 'unknown';
}

export function rupText(p: Product): string {
  return RUP_LABELS[rupKey(p)];
}

/** Short description of the ingredient evidence for a record. */
export function quality(p: Product): string {
  if (p.ingredient_quality === 'base-linked')
    return 'Related base formulation · check distributor label';
  if (p.ingredient_quality === 'missing') return 'Ingredients missing · exclusion check incomplete';
  if (p.ingredient_quality === 'partial') return 'EPA ingredient percentage missing';
  return p.epa_verified
    ? 'EPA source formulation'
    : p.ingredient_quality === 'label-reviewed'
      ? 'Label ingredients reviewed'
      : 'Source example';
}

/** Eyebrow above the ingredient list on a product card. */
export function ingredientsEyebrow(p: Product): string {
  return p.ingredient_quality === 'base-linked'
    ? 'Related base product ingredients'
    : p.ingredient_quality === 'partial'
      ? 'Ingredients · percentage missing'
      : 'Active ingredients listed';
}

/**
 * EPA's own pesticide type of a distributor record that shows its base registration's
 * type instead ("Blank" when EPA left it empty); null when the type shown is EPA's.
 */
export function epaTypeText(
  p: Pick<Product, 'pesticide_type' | 'pesticide_type_raw'>,
): string | null {
  if (p.pesticide_type_raw === undefined || p.pesticide_type_raw === p.pesticide_type) return null;
  return p.pesticide_type_raw || 'Blank';
}

/** The base registration of a record: "264-968-123" (a distributor product) → "264-968". */
export function baseRegistration(id: string): string {
  return id.split('-').slice(0, 2).join('-');
}

/** How a label document's type reads in the dialog's document list. */
export function documentTypeText(type: string): string {
  return type === 'sds'
    ? 'Safety data sheet'
    : type === 'supplemental_label'
      ? 'Supplemental label'
      : 'Specimen label';
}

export function recordTypeText(recordType: string, short = false): string {
  return recordType === 'DP'
    ? 'Distributor product'
    : recordType === 'Sec3'
      ? short
        ? 'Section 3'
        : 'Section 3 registration'
      : recordType;
}

// eslint-disable-next-line no-control-regex -- EPA has a few stray C0/C1 bytes
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

/**
 * EPA's own spelling of a display name, when the pipeline changed more than casing,
 * spacing or a legal-suffix period: a reviewed typo correction ("Monsnato'S" shown as
 * "Monsanto's") or punctuation. Null when they read the same or EPA left it blank.
 */
export function epaSpelling(shown: string, raw: string | undefined): string | null {
  const plain = (s: string) => s.replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  const key = (s: string) => plain(s).toLowerCase().replace(/[\s.]/g, '');
  if (!raw || !plain(raw)) return null;
  return key(raw) === key(shown) ? null : plain(raw);
}

/** Warning shown at the top of the product dialog. */
export function detailWarning(p: Product): string {
  let warning = p.notes || '';
  if (!p.epa_verified)
    warning = 'EPA active status and exact approved uses have not been verified. ' + warning;
  return warning;
}

/**
 * How many ingredients a card or list row shows: all of them up to four; longer lists
 * (mostly stacked Bt traits) show three and count the rest, which the dialog lists.
 */
export function shownIngredientCount(total: number, all = false): number {
  return total > 4 && !all ? 3 : total;
}

/** Icons of the inline sprite used for purposes (a subset of `IconName`). */
export type PurposeIcon = 'fungus' | 'bug' | 'worm' | 'seed' | 'flask';

/**
 * The icon for an EPA product purpose or a reviewed ingredient purpose: by the first purpose named, so "Fungicide / nematicide" and
 * "Fungicide/Fungistat" read as fungicides. Anything else gets the flask.
 */
export function purposeIcon(purpose: string): PurposeIcon {
  const first = purpose
    .split(/\s*(?:\/|\band\b)\s*/i)[0]
    .trim()
    .toLowerCase();
  if (first === 'fungicide') return 'fungus';
  if (first === 'insecticide') return 'bug';
  if (first === 'nematicide') return 'worm';
  if (first === 'biological') return 'seed';
  return 'flask';
}
