// The Ingredient guide's CSV export: the guide as shown (filtered and sorted), one row
// per ingredient, with classification and source fields. Framework-free.

import { DATA_USE_NOTICE, toCsv } from './csv';
import { count, localDate, shortSite } from './format';
import { REVIEW_LABELS, type IngredientRow } from './ingredients';
import { moaCodeText } from './product-facts';

export const INGREDIENT_CSV_HEADERS = [
  'Ingredient',
  'Short name',
  'Name in EPA product records',
  'Purpose',
  'Ingredient type',
  'Ingredient type basis',
  'Mode-of-action group',
  'FRAC fungicide group',
  'IRAC insecticide group',
  'Chemical group / mode of action',
  'Classification status',
  'Classification reference version',
  'Classification reviewed',
  'Classification source URL',
  'Catalog products listing it',
  'Products for the chosen crops',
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
      e.short,
      e.key,
      e.purposes.join('; '),
      e.type,
      e.typeBasis,
      i.group,
      moaCodeText(i.frac_code, e.reviewed),
      moaCodeText(i.irac_code, e.reviewed),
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
