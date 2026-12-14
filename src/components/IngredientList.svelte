<script lang="ts">
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import { count, s } from '../lib/format';
  import {
    INGREDIENT_SORTS,
    moaCode,
    type IngredientFilter,
    type IngredientRow,
    type IngredientSortColumn,
  } from '../lib/ingredients';
  import type { IngredientGroup } from '../lib/ingredient-groups';
  import { chemicalGroup } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import SortHeader from './SortHeader.svelte';
  import { rowClickOpens } from '../lib/page-dom';
  import { ariaSort, columnSort } from '../lib/sorts';
  import { listHeadHeight } from '../lib/sticky';
  import { nameLink } from './ui/variants';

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

  const on = (field: IngredientFilter, value: string) =>
    allChosen(app.ingredientFilters[field], [value]);
  const toggle = (field: IngredientFilter, value: string) =>
    app.toggleIngredientFilter(field, [value]);

  function onRowClick(event: MouseEvent, row: IngredientRow) {
    if (rowClickOpens(event)) app.openDialog({ kind: 'ingredient', name: row.key });
  }

  function showProducts(row: IngredientRow) {
    void app.showIngredientProducts(row.info.name, { sites: [...app.ingredientFilters.sites] });
  }
</script>

{#snippet rowView(row: IngredientRow)}
  {@const a = row.info}
  {@const c = moaCode(row)}
  <tr
    class="list-row ingredient-row"
    data-testid="ingredient-row"
    onclick={(e) => onRowClick(e, row)}
  >
    <th scope="row" class="col-name">
      <button
        class={nameLink({ class: 'row-name' })}
        aria-haspopup="dialog"
        data-ingredient={a.name}
        title={a.name}
        onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
      >
        {row.short}
      </button>
    </th>
    <td class="col-purpose">
      {#each row.purposes as purpose, i (purpose)}{#if i}<span aria-hidden="true">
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
    <td class="col-group" data-testid="moa" data-label="Group">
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
        class="row-products"
        data-testid="show-products"
        onclick={() => showProducts(row)}
      >
        {row.shown} product{s(row.shown)}<span class="sr-only">
          with {row.short}: show in Explore products
        </span>
      </button>
    </td>
  </tr>
{/snippet}

<table class="list-table ingredient-list" data-testid="ingredient-list" bind:this={table}>
  <caption class="sr-only">
    Ingredients, {shown} shown. Select an ingredient name for its classification and products.
  </caption>
  <thead>
    <tr>
      {#each COLUMNS as col (col.key)}
        <th scope="col" class={col.className} aria-sort={ariaSort(INGREDIENT_SORTS, sort, col.key)}>
          <SortHeader
            label={col.label}
            column={col.key}
            dir={ariaSort(INGREDIENT_SORTS, sort, col.key)}
            onsort={() =>
              (app.ingredientFilters.sort = columnSort(INGREDIENT_SORTS, sort, col.key))}
          />
        </th>
      {/each}
    </tr>
  </thead>
  {#each groups as group, i (group.id)}
    <tbody data-group={group.id}>
      {#if group.label}
        <tr class="group-row" data-testid="group-row">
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
          <tr class="group-row subgroup-row" data-testid="group-row">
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
  /* Long trait names: two lines (the full name is the title and in the dialog). */
  .row-name {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .ingredient-list .col-purpose,
  .ingredient-list .col-type {
    overflow-wrap: normal;
    word-break: normal;
  }
  td.col-chemistry {
    color: var(--color-ink-soft);
  }
  .col-chemistry :global(.awaiting) {
    color: var(--color-ink-muted);
    font-style: italic;
  }
  .none {
    color: var(--color-ink-muted);
  }
  .row-products {
    min-height: 32px;
    padding: 2px 8px;
    border: 1px solid var(--color-control);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
    color: var(--color-brand-700);
    font-size: 0.8125rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .row-products:hover:not(:disabled) {
    background: var(--color-brand-50);
    border-color: var(--color-line-hover);
  }

  /* Phones: the cards (list-table.css) put the product count at the top right. */
  @media screen and (max-width: 700px) {
    /* Full-width cells (outranks the column widths above). */
    .ingredient-list th,
    .ingredient-list td {
      width: auto;
    }
    .ingredient-list .ingredient-row {
      gap: 4px 12px;
    }
    .ingredient-list .ingredient-row > .col-products {
      grid-column: 2;
      grid-row: 1;
    }
    .ingredient-list .ingredient-row > .col-group:has(.none) {
      display: none;
    }
  }
</style>
