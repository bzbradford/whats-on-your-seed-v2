<script lang="ts">
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import { count, s } from '../lib/format';
  import {
    chemicalGroup,
    INGREDIENT_SORTS,
    moaCode,
    type IngredientFilter,
    type IngredientRow,
    type IngredientSortColumn,
  } from '../lib/ingredients';
  import type { IngredientGroup } from '../lib/ingredient-groups';
  import FilterTag from './FilterTag.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import { ariaSort, columnSort } from '../lib/sorts';
  import { listHeadHeight } from '../lib/sticky';

  // The guide's List view: one dense row per ingredient. The name button opens the
  // ingredient dialog (a click elsewhere on the row is a mouse shortcut to it); the
  // product count opens those products in Explore. Tags toggle the guide's filters.
  // Grouped (`groups` with labels), each section is a <tbody> led by a row holding its
  // heading (h3; trait sub-sections h4), so headings navigation reaches them.
  // Section headings stick below the column headers (`--list-head-h`, measured here) and
  // carry the ↑ / ↓ toolbar (`onjump(index)`).
  let { groups, onjump }: { groups: IngredientGroup[]; onjump?: (index: number) => void } =
    $props();
  let table: HTMLTableElement | undefined = $state();
  $effect(() => listHeadHeight(table));
  const app = getApp();
  const shown = $derived(new Set(groups.flatMap((g) => g.items)).size);

  const COLUMNS: { key: IngredientSortColumn; label: string; className: string }[] = [
    { key: 'name', label: 'Ingredient', className: 'col-name' },
    { key: 'purpose', label: 'Purpose', className: 'col-purpose' },
    { key: 'type', label: 'Type', className: 'col-type' },
    { key: 'group', label: 'FRAC / IRAC', className: 'col-group' },
    { key: 'chemistry', label: 'Chemical group / mode of action', className: 'col-chemistry' },
    { key: 'products', label: 'Products', className: 'col-products' },
  ];

  const sort = $derived(app.ingredientFilters.sort);

  function sortMark(key: IngredientSortColumn): string {
    const dir = ariaSort(INGREDIENT_SORTS, sort, key);
    return dir === 'ascending' ? '▲' : dir === 'descending' ? '▼' : '↕';
  }

  const on = (field: IngredientFilter, value: string) =>
    allChosen(app.ingredientFilters[field], [value]);
  const toggle = (field: IngredientFilter, value: string) =>
    app.toggleIngredientFilter(field, [value]);

  function onRowClick(event: MouseEvent, row: IngredientRow) {
    const target = event.target as HTMLElement;
    if (target.closest('a, button, input, label')) return;
    if (window.getSelection()?.toString()) return; // let people select text
    app.openDialog({ kind: 'ingredient', name: row.key });
  }

  function showProducts(row: IngredientRow) {
    void app.showIngredientProducts(row.info.name, { sites: [...app.ingredientFilters.sites] });
  }
</script>

{#snippet rowView(row: IngredientRow)}
  {@const a = row.info}
  {@const c = moaCode(row)}
  <tr class="ingredient-row" onclick={(e) => onRowClick(e, row)}>
    <th scope="row" class="col-name">
      <button
        class="row-name"
        aria-haspopup="dialog"
        data-ingredient={a.name}
        title={a.name}
        onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
      >
        {row.short}
      </button>
    </th>
    <td class="col-purpose">
      {#each row.purposes as purpose, i (purpose)}{#if i}<span class="sep" aria-hidden="true">
            ,
          </span>{/if}<FilterTag
          variant="subtle"
          label={purpose}
          pressed={on('purpose', purpose)}
          ontoggle={() => toggle('purpose', purpose)}
        >
          {purpose}
        </FilterTag>{/each}
    </td>
    <td class="col-type" data-label="Type">
      <FilterTag
        variant="subtle"
        label={row.type}
        pressed={on('type', row.type)}
        ontoggle={() => toggle('type', row.type)}
      >
        {row.type}
      </FilterTag>
    </td>
    <td class="col-group" data-label="Group">
      {#if c}<FilterTag
          variant="subtle"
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
          variant="subtle"
          label={a.classification}
          pressed={on('chemistry', chemicalGroup(a.classification))}
          ontoggle={() => toggle('chemistry', chemicalGroup(a.classification))}
        >
          <strong>{chemicalGroup(a.classification)}</strong>{a.classification.slice(
            chemicalGroup(a.classification).length,
          )}
        </FilterTag>{:else}<FilterTag
          variant="subtle"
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
          with {row.short}: show in Explore products
        </span>
      </button>
    </td>
  </tr>
{/snippet}

<table class="ingredient-list" bind:this={table}>
  <caption class="sr-only">
    Ingredients, {shown} shown. Select an ingredient name for its classification and products.
  </caption>
  <thead>
    <tr>
      {#each COLUMNS as col (col.key)}
        <th scope="col" class={col.className} aria-sort={ariaSort(INGREDIENT_SORTS, sort, col.key)}>
          <button
            type="button"
            class="sort-button"
            data-sort-column={col.key}
            onclick={() =>
              (app.ingredientFilters.sort = columnSort(INGREDIENT_SORTS, sort, col.key))}
          >
            {col.label}<span class="sort-mark" aria-hidden="true">{sortMark(col.key)}</span>
          </button>
        </th>
      {/each}
    </tr>
  </thead>
  {#each groups as group, i (group.id)}
    <tbody class="ingredient-group" data-group={group.id}>
      {#if group.label}
        <tr class="group-row">
          <td colspan={COLUMNS.length}>
            <GroupHeading
              row
              id="ig-group-{group.id}"
              label={group.label}
              count={count(group.count, 'ingredient')}
              prev={groups[i - 1]?.label}
              next={groups[i + 1]?.label}
              onjump={onjump && ((d) => onjump(i + d))}
            />
          </td>
        </tr>
      {/if}
      {#if group.subsections}
        {#each group.subsections as sub (sub.id)}
          <tr class="group-row subgroup-row">
            <td colspan={COLUMNS.length}>
              <GroupHeading
                row
                sticky={false}
                level={4}
                id="ig-group-{sub.id}"
                label={sub.label}
                count={count(sub.count, 'ingredient')}
              />
            </td>
          </tr>
          {#each sub.items as row (row.key)}{@render rowView(row)}{/each}
        {/each}
      {:else}
        {#each group.items as row (row.key)}{@render rowView(row)}{/each}
      {/if}
    </tbody>
  {/each}
</table>

<style>
  .ingredient-list {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
    font-size: 0.875rem;
    background: #fff;
    border: 1px solid var(--border-soft);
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
    background: var(--thead);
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
    width: 24%;
  }
  .col-purpose {
    width: 13%;
  }
  .col-type {
    width: 13%;
  }
  .col-group {
    width: 10%;
  }
  .col-chemistry {
    width: 28%;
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
  /* Section headings: a quiet band across the table. */
  .group-row td {
    padding: 14px 10px 8px;
    background: var(--row-hover);
    border-bottom-color: var(--border-soft);
  }
  .subgroup-row td {
    padding: 8px 10px 6px 22px;
    background: var(--paper-soft);
  }
  .ingredient-row {
    cursor: pointer;
  }
  .ingredient-row:hover > :global(*) {
    background: var(--row-hover);
  }
  .ingredient-list tbody th {
    background: #fff;
    font-weight: 400;
  }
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
  .ingredient-list .col-purpose,
  .ingredient-list .col-type {
    overflow-wrap: normal;
    word-break: normal;
  }
  .col-chemistry {
    color: var(--ink-soft);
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
    border: 1px solid var(--tool-border);
    border-radius: 5px;
    background: #fff;
    color: var(--green-dark);
    font-size: 0.8125rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .row-products:hover:not(:disabled) {
    background: var(--hover-tint);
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
    .ingredient-list .group-row td {
      margin: 16px 0 10px;
      padding: 0;
      border: 0;
      background: transparent;
    }
    .ingredient-list .subgroup-row td {
      margin-top: 8px;
      padding-left: 0;
    }
    .ingredient-list .ingredient-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
      margin-bottom: 10px;
      padding: 12px;
      background: #fff;
      border: 1px solid var(--border-soft);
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
  /* Group by: the current section's heading row sticks below the column headers; rows
     and the heading rows themselves scroll clear of what's stuck above them. */
  .group-row:not(.subgroup-row) td {
    position: sticky;
    top: calc(var(--tabs-h, 51px) + var(--head-h, 0px) + var(--list-head-h, 0px));
    z-index: 1;
  }
  .group-row {
    scroll-margin-top: var(--list-head-h, 0px);
  }
  .ingredient-row :global(*) {
    scroll-margin-top: calc(var(--list-head-h, 0px) + var(--group-head-h, 0px));
  }
  @media (max-width: 700px) {
    .group-row:not(.subgroup-row) td {
      position: static;
    }
    .group-row:not(.subgroup-row) {
      position: sticky;
      top: calc(var(--tabs-h, 51px) + var(--head-h, 0px));
      z-index: 1;
      background: var(--paper);
    }
  }
</style>
