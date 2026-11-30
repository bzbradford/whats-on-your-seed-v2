<script lang="ts">
  import { getApp } from '../lib/context';
  import { s } from '../lib/format';
  import {
    chemicalGroup,
    ingredientAriaSort,
    ingredientColumnSort,
    ingredientValuesChosen,
    type IngredientFilter,
    type IngredientRow,
    type IngredientSortColumn,
  } from '../lib/ingredients';
  import FilterTag from './FilterTag.svelte';

  // The guide's List view: one dense row per ingredient. The name button opens the
  // ingredient dialog (a click elsewhere on the row is a mouse shortcut to it); the
  // product count opens those products in Explore. Tags toggle the guide's filters.
  let { rows }: { rows: IngredientRow[] } = $props();
  const app = getApp();

  const COLUMNS: { key: IngredientSortColumn; label: string; className: string }[] = [
    { key: 'name', label: 'Ingredient', className: 'col-name' },
    { key: 'purpose', label: 'Purpose', className: 'col-purpose' },
    { key: 'group', label: 'FRAC / IRAC', className: 'col-group' },
    { key: 'chemistry', label: 'Chemical group / mode of action', className: 'col-chemistry' },
    { key: 'products', label: 'Products', className: 'col-products' },
  ];

  const sort = $derived(app.ingredientFilters.sort);

  function sortMark(key: IngredientSortColumn): string {
    const dir = ingredientAriaSort(sort, key);
    return dir === 'ascending' ? '▲' : dir === 'descending' ? '▼' : '↕';
  }

  const on = (field: IngredientFilter, value: string) =>
    ingredientValuesChosen(app.ingredientFilters, field, [value]);
  const toggle = (field: IngredientFilter, value: string) =>
    app.toggleIngredientFilter(field, [value]);

  function code(
    row: IngredientRow,
  ): { field: IngredientFilter; scheme: string; value: string } | null {
    if (row.info.frac_code) return { field: 'frac', scheme: 'FRAC', value: row.info.frac_code };
    if (row.info.irac_code) return { field: 'irac', scheme: 'IRAC', value: row.info.irac_code };
    return null;
  }

  function onRowClick(event: MouseEvent, row: IngredientRow) {
    const target = event.target as HTMLElement;
    if (target.closest('a, button, input, label')) return;
    if (window.getSelection()?.toString()) return; // let people select text
    app.openDialog({ kind: 'ingredient', name: row.info.name });
  }

  function showProducts(row: IngredientRow) {
    const f = app.ingredientFilters;
    void app.showIngredientProducts(row.info.name, {
      sites: [...f.sites],
      technology: [...f.technology],
    });
  }
</script>

<table class="ingredient-list">
  <caption class="sr-only">
    Ingredients, {rows.length} shown. Select an ingredient name for its classification and products.
  </caption>
  <thead>
    <tr>
      {#each COLUMNS as col (col.key)}
        <th scope="col" class={col.className} aria-sort={ingredientAriaSort(sort, col.key)}>
          <button
            type="button"
            class="sort-button"
            data-sort-column={col.key}
            onclick={() => (app.ingredientFilters.sort = ingredientColumnSort(sort, col.key))}
          >
            {col.label}<span class="sort-mark" aria-hidden="true">{sortMark(col.key)}</span>
          </button>
        </th>
      {/each}
    </tr>
  </thead>
  <tbody>
    {#each rows as row (row.key)}
      {@const a = row.info}
      {@const c = code(row)}
      <tr class="ingredient-row" onclick={(e) => onRowClick(e, row)}>
        <th scope="row" class="col-name">
          <button
            class="row-name"
            aria-haspopup="dialog"
            data-ingredient={a.name}
            title={a.name}
            onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
          >
            {a.name}
          </button>
        </th>
        <td class="col-purpose">
          <FilterTag
            variant="text"
            label={a.purpose}
            pressed={on('purpose', a.purpose)}
            ontoggle={() => toggle('purpose', a.purpose)}
          >
            {#each a.purpose.split('/') as part, k (k)}{#if k}/<wbr />{/if}{part}{/each}
          </FilterTag>
        </td>
        <td class="col-group" data-label="Group">
          {#if c}<FilterTag
              variant="text"
              label="{c.scheme} {c.value}"
              pressed={on(c.field, c.value)}
              ontoggle={() => toggle(c.field, c.value)}
            >
              {c.scheme}
              {c.value}
            </FilterTag>{:else}<span class="none" aria-label="None assigned">—</span>{/if}
        </td>
        <td class="col-chemistry">
          {#if row.reviewed}<FilterTag
              variant="text"
              label={a.classification}
              pressed={on('chemistry', a.classification)}
              ontoggle={() => toggle('chemistry', a.classification)}
            >
              <strong>{chemicalGroup(a.classification)}</strong>{a.classification.slice(
                chemicalGroup(a.classification).length,
              )}
            </FilterTag>{:else}<FilterTag
              variant="text"
              class="awaiting"
              label="Awaiting review"
              pressed={on('review', 'awaiting')}
              ontoggle={() => toggle('review', 'awaiting')}
            >
              Awaiting review
            </FilterTag>{/if}
        </td>
        <td class="col-products">
          <button
            type="button"
            class="row-products ingredient-products"
            data-show-products={a.name}
            onclick={() => showProducts(row)}
          >
            {row.shown} product{s(row.shown)}<span class="sr-only">
              with {a.name}: show in Explore products
            </span>
          </button>
        </td>
      </tr>
    {/each}
  </tbody>
</table>

<style>
  .ingredient-list {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
    font-size: 0.875rem;
    background: #fff;
    border: 1px solid #d5ded0;
    border-radius: 10px;
  }
  .ingredient-list th,
  .ingredient-list td {
    padding: 10px 8px;
    border-bottom: 1px solid #e5e9df;
    vertical-align: top;
    text-align: left;
    overflow-wrap: anywhere;
  }
  /* Sticky column headers, just below the pinned tab bar and the guide's head. */
  .ingredient-list thead th {
    position: sticky;
    top: calc(var(--tabs-h, 51px) + var(--head-h, 0px));
    z-index: 2;
    background: #25472f;
    color: #fff;
    font-weight: 600;
    font-size: 0.8125rem;
  }
  .ingredient-list thead th:first-child {
    border-top-left-radius: 9px;
  }
  .ingredient-list thead th:last-child {
    border-top-right-radius: 9px;
  }
  .col-name {
    width: 32%;
  }
  .col-purpose {
    width: 15%;
  }
  .col-group {
    width: 12%;
  }
  .col-chemistry {
    width: 29%;
  }
  .col-products {
    width: 12%;
  }
  .sort-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 2px 4px;
    margin: -2px -4px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  .sort-button:hover:not(:disabled) {
    background: #33593d;
  }
  .sort-mark {
    font-size: 0.6875rem;
    opacity: 0.85;
  }
  .ingredient-row {
    cursor: pointer;
  }
  .ingredient-row:hover > :global(*) {
    background: #f4f6ef;
  }
  .ingredient-list tbody th {
    background: #fff;
    font-weight: 400;
  }
  /* Long plant-incorporated-protectant names: two lines, the full name in the title. */
  .row-name {
    display: -webkit-box;
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--green-dark);
    font: 700 1.0625rem/1.25 var(--font-heading);
    text-align: left;
    text-decoration: underline;
    text-decoration-color: transparent;
    text-underline-offset: 3px;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .row-name:hover:not(:disabled) {
    background: none;
    text-decoration-color: currentColor;
  }
  .ingredient-list .col-purpose {
    overflow-wrap: normal;
    word-break: normal;
  }
  .col-chemistry {
    color: #354936;
  }
  .col-chemistry :global(.awaiting) {
    color: var(--muted);
    font-style: italic;
  }
  .none {
    color: var(--muted);
  }
  .row-products {
    min-height: 32px;
    padding: 2px 8px;
    border: 1px solid #87967f;
    border-radius: 5px;
    background: #fff;
    color: var(--green-dark);
    font-size: 0.8125rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .row-products:hover:not(:disabled) {
    background: #edf1e8;
  }

  /* Phones: each row becomes a compact stacked block; sort with the Sort menu. */
  @media (max-width: 700px) {
    .ingredient-list,
    .ingredient-list tbody,
    .ingredient-list tr,
    .ingredient-list th,
    .ingredient-list td {
      display: block;
      width: auto;
    }
    .ingredient-list {
      border: 0;
      background: transparent;
    }
    .ingredient-list thead {
      display: none;
    }
    .ingredient-list .ingredient-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
      margin-bottom: 10px;
      padding: 12px;
      background: #fff;
      border: 1px solid #d5ded0;
      border-radius: 8px;
    }
    .ingredient-list .ingredient-row > :global(*) {
      grid-column: 1;
      padding: 0;
      border: 0;
      background: transparent;
    }
    .ingredient-list .ingredient-row > .col-products {
      grid-column: 2;
      grid-row: 1;
    }
    .ingredient-list .ingredient-row > .col-group:has(.none) {
      display: none;
    }
    [data-label]::before {
      content: attr(data-label) ': ';
      font-weight: 600;
      color: var(--ink);
    }
  }
  @media print {
    .sort-mark {
      display: none;
    }
    .ingredient-list thead th {
      position: static;
    }
  }
</style>
