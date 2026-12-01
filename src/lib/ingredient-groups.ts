// The Ingredient guide's Group by (PLAN 4i): headed sections of the filtered, sorted
// entries, built with the shared grouping rules (`grouping.ts`, as Explore's). Framework-free.

import { compareMoaCodes, chemicalGroup, moaGroupName, type ReferenceMap } from './product-facts';
import { groupRows, moaGroupKey, NO_MOA_KEY, type GroupKey, type Section } from './grouping';
import { INGREDIENT_TYPES, moaCode, type IngredientEntry, type IngredientRow } from './ingredients';

/** How the guide can be divided into headed sections. */
export const INGREDIENT_GROUPS = {
  none: 'None',
  purpose: 'Purpose',
  type: 'Type',
  moa: 'MOA group',
  chemistry: 'Chemical group',
} as const;
export type IngredientGroupBy = keyof typeof INGREDIENT_GROUPS;

export type IngredientGroup<T extends IngredientEntry = IngredientRow> = Section<T>;

/** The sections an entry is listed under (`groupRows`). */
function ingredientGroupKeys(
  row: IngredientEntry,
  by: Exclude<IngredientGroupBy, 'none'>,
  reference: ReferenceMap,
): GroupKey[] {
  switch (by) {
    case 'purpose':
      return row.purposes.map((p) => ({ key: p, label: p, rank: p === 'Unclassified' ? 1 : 0 }));
    case 'type':
      return [{ key: row.type, label: row.type, rank: INGREDIENT_TYPES.indexOf(row.type) }];
    case 'moa': {
      const code = moaCode(row);
      if (code)
        return [
          moaGroupKey(reference, code.field, code.value, moaGroupName(row.info.classification)),
        ];
      return row.reviewed
        ? [NO_MOA_KEY]
        : [{ key: 'awaiting', label: 'Not classified (awaiting review)', rank: 3 }];
    }
    case 'chemistry': {
      if (!row.reviewed) return [{ key: 'awaiting', label: 'Awaiting review', rank: 1 }];
      const group = chemicalGroup(row.info.classification);
      return [{ key: group, label: group, rank: 0 }];
    }
  }
}

/**
 * Divide the (filtered, sorted) rows into sections (`groupRows`: the sort applies within
 * sections; an ingredient with several purposes is listed under each). Section order:
 * purposes A–Z, "Unclassified" last; types in `INGREDIENT_TYPES` order; FRAC then IRAC
 * groups in code order, then those without a group, then those awaiting review;
 * chemical groups A–Z, "Awaiting review" last. `traits` (the List view) sub-groups
 * plant-incorporated protectants by trait protein. `none` gives one section without a
 * label.
 */
export function groupIngredients<T extends IngredientEntry>(
  rows: readonly T[],
  by: IngredientGroupBy,
  { reference = {}, traits = false }: { reference?: ReferenceMap; traits?: boolean } = {},
): IngredientGroup<T>[] {
  if (by === 'none')
    return [{ id: 'all', key: 'all', label: '', count: rows.length, items: [...rows] }];
  const sections = groupRows(
    rows,
    (row) => ingredientGroupKeys(row, by, reference),
    by,
    by === 'moa' ? compareMoaCodes : undefined,
  );
  if (by === 'type' && traits)
    for (const section of sections)
      if (section.key === 'Plant-incorporated protectant')
        section.subsections = traitGroups(section.items, section.id);
  return sections;
}

/** Trait sub-sections: one per protein combination ("Cry1F", "Cry34Ab1/Cry35Ab1"), A–Z. */
function traitGroups<T extends IngredientEntry>(rows: readonly T[], parent: string) {
  return groupRows(
    rows,
    (row) => {
      const key = row.traits.join('/') || 'Other';
      return [{ key, label: key, rank: key === 'Other' ? 1 : 0 }];
    },
    parent,
    (a, b) => a.localeCompare(b, 'en', { numeric: true }),
  );
}
