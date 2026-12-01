<script lang="ts">
  import { getApp } from '../lib/context';
  import { SORTS, type SortColumn } from '../lib/filters';
  import { ariaSort, columnSort } from '../lib/sorts';
  import { familySites } from '../lib/filters';
  import { cropFamilies, fmt, shortSite } from '../lib/format';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { labelAccess } from '../lib/labels';
  import {
    moaGroups,
    shownIngredientCount,
    signalClass,
    signalKey,
    signalText,
  } from '../lib/product-facts';
  import type { PageSection, Section } from '../lib/grouping';
  import { listHeadHeight } from '../lib/sticky';
  import { sectionCountText } from '../lib/product-groups';
  import type { Product } from '../lib/types';
  import { Tooltip } from 'bits-ui';
  import ExtLink from './ExtLink.svelte';
  import FilterTag from './FilterTag.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import HeaderTip from './HeaderTip.svelte';
  import LabelAction from './LabelAction.svelte';
  import RecordFlag from './RecordFlag.svelte';

  // List view: one dense row per product. The product name button is the keyboard path
  // to the detail dialog; clicking elsewhere on a row is a mouse shortcut to it.
  // Grouped (`sections`), each section of the page is a <tbody> led by a row holding its
  // heading (h3), as in the guide's List.
  // Section headings stick below the column headers (`--list-head-h`, measured here) and
  // carry the ↑ / ↓ toolbar: `all` names the adjacent sections (they may be on another
  // page); `onjump(index)` moves there.
  let {
    products,
    sections,
    all = [],
    onjump,
  }: {
    products: Product[];
    sections?: PageSection<Product>[] | null;
    all?: readonly Section<Product>[];
    onjump?: (index: number) => void;
  } = $props();
  let table: HTMLTableElement | undefined = $state();
  $effect(() => listHeadHeight(table));
  const app = getApp();
  const reference = $derived(app.catalog.ingredient_reference);
  const shown = (p: Product) => shownIngredientCount(p.ingredients.length);

  const COLUMNS: { key: SortColumn | null; label: string; className: string; tip?: string }[] = [
    { key: 'name', label: 'Product', className: 'col-product' },
    { key: 'ingredient', label: 'Active ingredients', className: 'col-ingredients' },
    { key: 'purpose', label: 'Purpose', className: 'col-purpose' },
    {
      key: 'signal',
      label: 'Signal / RUP',
      className: 'col-signal',
      tip: 'EPA signal word (DANGER, WARNING, CAUTION, none reported, or not supplied) and whether EPA flags the product as a restricted-use pesticide (RUP).',
    },
    {
      key: null,
      label: 'FRAC / IRAC',
      className: 'col-groups',
      tip: 'Fungicide (FRAC) and insecticide (IRAC) resistance-group codes of the ingredients, where reviewed. Groups describe mode of action, not efficacy.',
    },
    { key: null, label: 'Crops', className: 'col-crops' },
    { key: null, label: 'Label', className: 'col-label' },
    { key: null, label: 'Compare', className: 'col-compare' },
  ];

  /** FRAC / IRAC codes, only for schemes with reviewed assignments. */
  function groups(p: Product) {
    return (['frac', 'irac'] as const)
      .map((field) => ({
        field,
        scheme: field.toUpperCase(),
        codes: moaGroups(reference, p, field),
      }))
      .filter((g) => g.codes.length);
  }

  function sortMark(key: SortColumn): string {
    const dir = ariaSort(SORTS, app.filters.sort, key);
    return dir === 'ascending' ? '▲' : dir === 'descending' ? '▼' : '↕';
  }

  function onRowClick(event: MouseEvent, p: Product) {
    const target = event.target as HTMLElement;
    if (target.closest('a, button, input, label')) return;
    if (window.getSelection()?.toString()) return; // let people select text
    app.openDialog({ kind: 'product', id: p.id });
  }

  function onCompareChange(event: Event, p: Product) {
    const input = event.currentTarget as HTMLInputElement;
    if (!app.setComparison(p.id, input.checked)) input.checked = app.selected.includes(p.id);
  }
</script>

{#snippet productRow(p: Product)}
  {@const selected = app.selected.includes(p.id)}
  {@const access = labelAccess(p)}
  {@const g = groups(p)}
  <tr class="product-row" class:selected onclick={(e) => onRowClick(e, p)}>
    <th scope="row" class="col-product">
      <button
        class="row-name"
        aria-haspopup="dialog"
        data-detail={p.id}
        onclick={() => app.openDialog({ kind: 'product', id: p.id })}
      >
        {p.name}
      </button>
      <span class="row-sub">
        <FilterTag
          field="manufacturer"
          values={[p.registrant]}
          label={p.registrant}
          variant="subtle"
        >
          {p.registrant}
        </FilterTag> · EPA {p.registration_number}
      </span>
      <RecordFlag product={p} />
    </th>
    <td class="col-ingredients">
      {#each p.ingredients.slice(0, shown(p)) as a, i (i)}
        <span class="row-ingredient">
          <span class="row-ingredient-name" title={a.name}>
            {shortIngredientName(a.name)}
          </span>{#if a.percent != null}<span class="pct">{a.percent}%</span>{/if}
        </span>
      {:else}
        <span class="muted">Not in source entry</span>
      {/each}
      {#if p.ingredients.length > shown(p)}<span class="row-more">
          +{p.ingredients.length - shown(p)} more
        </span>{/if}
    </td>
    <td class="col-purpose">
      {#each p.purposes as purpose (purpose)}<span class="row-purpose">
          <FilterTag field="purpose" values={[purpose]} label={purpose} variant="subtle">
            {#each purpose.split('/') as part, k (k)}{#if k}/<wbr />{/if}{part}{/each}
          </FilterTag>
        </span>{/each}
    </td>
    <td class="col-signal">
      <span class="row-signal {signalClass(p)}">
        <FilterTag field="signal" values={[signalKey(p)]} label={signalText(p)} variant="subtle">
          {signalText(p)}
        </FilterTag>
      </span>
      {#if p.safety?.restricted_use === true}<FilterTag
          field="rup"
          values={['yes']}
          label="Restricted use"
          class="row-rup warning"
        >
          Restricted use
        </FilterTag>{/if}
    </td>
    <td class="col-groups" data-label="FRAC/IRAC">
      {#each g as group, gi (group.field)}{gi ? ' · ' : ''}{group.scheme}
        {#each group.codes as code, ci (code)}<span class="tag-item">
            <FilterTag
              field={group.field}
              values={[code]}
              label="{group.scheme} {code}"
              variant="subtle"
            >
              {code}
            </FilterTag>{ci < group.codes.length - 1 ? ',' : ''}
          </span>{ci < group.codes.length - 1 ? ' ' : ''}{/each}{:else}<span
          class="none"
          aria-label="None assigned"
        >
          —
        </span>{/each}
    </td>
    <td class="col-crops" data-label="Crops" title={p.sites.map(shortSite).join('; ')}>
      {#each cropFamilies(p.sites) as family, fi (family)}<span class="tag-item">
          <FilterTag
            field="sites"
            values={familySites(app.catalog.scope.sites, family)}
            label={family}
            variant="subtle"
          >
            {family}
          </FilterTag>{fi < cropFamilies(p.sites).length - 1 ? ',' : ''}
        </span>{fi < cropFamilies(p.sites).length - 1 ? ' ' : ''}{/each}
    </td>
    <td class="col-label">
      <LabelAction product={p} compact />
      {#each access.supplemental as s (s.url)}<span class="label-supplemental">
          <ExtLink url={s.url} text={'Supplemental · ' + fmt(s.date)} />
        </span>{/each}
    </td>
    <td class="col-compare">
      <label class="row-compare">
        <input
          type="checkbox"
          data-select={p.id}
          checked={selected}
          aria-label="Compare {p.name}, EPA {p.registration_number}"
          onchange={(e) => onCompareChange(e, p)}
        /><span>Compare</span>
      </label>
    </td>
  </tr>
{/snippet}

<Tooltip.Provider>
  <table class="product-list" bind:this={table}>
    <caption class="sr-only">
      Products, {app.pageInfo.label}. Select a product name for its full record.
    </caption>
    <thead>
      <tr>
        {#each COLUMNS as col (col.label)}
          <th
            scope="col"
            class={col.className}
            aria-sort={col.key ? ariaSort(SORTS, app.filters.sort, col.key) : undefined}
          >
            {#if col.key}
              {@const key = col.key}
              {#snippet sortLabel()}{col.label}<span class="sort-mark" aria-hidden="true">
                  {sortMark(key)}
                </span>{/snippet}
              {#if col.tip}
                <HeaderTip
                  tip={col.tip}
                  asButton
                  buttonClass="sort-button"
                  dataSortColumn={key}
                  onclick={() => (app.filters.sort = columnSort(SORTS, app.filters.sort, key))}
                >
                  {@render sortLabel()}
                </HeaderTip>
              {:else}
                <button
                  type="button"
                  class="sort-button"
                  data-sort-column={key}
                  onclick={() => (app.filters.sort = columnSort(SORTS, app.filters.sort, key))}
                >
                  {@render sortLabel()}
                </button>
              {/if}
            {:else if col.tip}
              <HeaderTip tip={col.tip}>{col.label}</HeaderTip>
            {:else}
              {col.label}
            {/if}
          </th>
        {/each}
      </tr>
    </thead>
    {#if sections}
      {#each sections as part (part.section.id)}
        <tbody class="product-group" data-group={part.section.id}>
          <tr class="group-row">
            <td colspan={COLUMNS.length}>
              <GroupHeading
                row
                id={part.section.id}
                label={part.section.label}
                count={sectionCountText(part.section.count)}
                continued={part.continued}
                prev={all[part.index - 1]?.label}
                next={all[part.index + 1]?.label}
                onjump={onjump && ((d) => onjump(part.index + d))}
              />
            </td>
          </tr>
          {#each part.items as p (p.id)}{@render productRow(p)}{/each}
        </tbody>
      {/each}
    {:else}
      <tbody>
        {#each products as p (p.id)}{@render productRow(p)}{/each}
      </tbody>
    {/if}
  </table>
</Tooltip.Provider>

<style>
  .product-list {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
    font-size: 0.875rem;
    background: #fff;
    border: 1px solid var(--border-soft);
    border-radius: 10px;
  }
  .product-list th,
  .product-list td {
    padding: 10px 8px;
    border-bottom: 1px solid #e5e9df;
    vertical-align: top;
    text-align: left;
    overflow-wrap: anywhere;
  }
  /* Sticky column headers, just below the pinned tab bar and search + toolbar row. */
  .product-list thead th {
    position: sticky;
    top: calc(var(--tabs-h, 51px) + var(--head-h, 58px));
    z-index: 2;
    background: var(--thead);
    color: #fff;
    font-weight: 600;
    font-size: 0.8125rem;
    white-space: normal;
  }
  .product-list thead th:first-child {
    border-top-left-radius: 9px;
  }
  .product-list thead th:last-child {
    border-top-right-radius: 9px;
  }
  .col-product {
    width: 20%;
  }
  .col-ingredients {
    width: 23%;
  }
  .col-purpose {
    width: 11%;
  }
  .col-signal {
    width: 9%;
  }
  .col-groups {
    width: 8%;
  }
  .col-crops {
    width: 10%;
  }
  .col-label {
    width: 11%;
  }
  .col-compare {
    width: 8%;
  }
  .product-list :global(.sort-button) {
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
  .product-list :global(.sort-button:hover:not(:disabled)) {
    background: #33593d;
  }
  .sort-mark {
    font-size: 0.6875rem;
    opacity: 0.85;
  }
  .product-row {
    cursor: pointer;
  }
  .product-row:hover > :global(*) {
    background: var(--row-hover);
  }
  .product-row.selected > :global(*) {
    background: var(--highlight);
  }
  .product-list tbody th {
    background: #fff;
    font-weight: 400;
  }
  .row-name {
    display: block;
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
  }
  .row-name:hover:not(:disabled) {
    background: none;
    text-decoration-color: currentColor;
  }
  .row-sub {
    display: block;
    margin-top: 2px;
    font-size: 0.8125rem;
    color: var(--muted);
  }
  .row-ingredient {
    display: flex;
    gap: 6px;
    align-items: baseline;
  }
  /* Long plant-incorporated-protectant names: two lines, full name in the title/dialog. */
  .row-ingredient-name {
    display: -webkit-box;
    min-width: 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .row-ingredient .pct {
    flex: none;
    font-weight: 700;
    white-space: nowrap;
  }
  .row-more,
  .row-purpose {
    display: block;
    font-size: 0.8125rem;
  }
  /* Purposes wrap at spaces or after "/" (a <wbr>), never mid-word. */
  .product-list .col-purpose {
    overflow-wrap: normal;
    word-break: normal;
  }
  .row-more {
    color: var(--muted);
  }
  .product-list thead th.col-compare {
    overflow-wrap: normal;
  }
  .row-signal {
    display: block;
    font-weight: 600;
  }
  .row-signal.danger {
    color: #8b1e13;
  }
  .row-signal.warning {
    color: #764100;
  }
  .product-list :global(.filter-tag.row-rup) {
    display: inline-block;
    margin-top: 4px;
    padding: 1px 6px;
    border: 1px solid #bf9958;
    border-radius: 4px;
    background: #fff5df;
    color: #764100;
    font-size: 0.75rem;
    font-weight: 600;
  }
  /* A tag keeps its comma: lines break between tags, never before a comma. */
  .tag-item {
    white-space: nowrap;
  }
  .col-crops,
  .col-groups {
    font-size: 0.8125rem;
    color: var(--ink-soft);
  }
  .col-label :global(.label-action) {
    display: inline;
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    font-size: 0.8125rem;
    line-height: 1.5;
  }
  .col-label :global(.label-action .icon) {
    width: 14px;
    height: 14px;
    margin-right: 4px;
  }
  .label-supplemental {
    display: block;
    margin-top: 4px;
    font-size: 0.75rem;
  }
  .row-compare {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    font-size: 0.75rem;
    color: var(--green-dark);
    cursor: pointer;
  }
  .row-compare input {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--green);
  }

  /* Phones: each row becomes a compact stacked block; sort with the Sort menu. */
  /* Group by: a heading row per section, a quiet band across the table (as the guide's). */
  .group-row td {
    padding: 14px 10px 8px;
    background: var(--row-hover);
    border-bottom-color: var(--border-soft);
  }
  @media (max-width: 700px) {
    .product-list .group-row td {
      margin: 16px 0 10px;
      padding: 0;
      border: 0;
      background: transparent;
    }
  }
  @media (max-width: 700px) {
    .product-list,
    .product-list tbody,
    .product-list tr,
    .product-list th,
    .product-list td {
      display: block;
      width: auto;
    }
    .product-list {
      border: 0;
      background: transparent;
    }
    .product-list thead {
      display: none;
    }
    .product-list .product-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 6px 12px;
      margin-bottom: 10px;
      padding: 12px;
      background: #fff;
      border: 1px solid var(--border-soft);
      border-radius: 8px;
    }
    .product-list .product-row > :global(*) {
      grid-column: 1;
      padding: 0;
      border: 0;
      background: transparent;
    }
    .product-list .product-row > .col-compare {
      grid-column: 2;
      grid-row: 1;
    }
    .product-list .product-row > .col-signal,
    .product-list .product-row > .col-purpose {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
      align-items: center;
    }
    .product-list .product-row > .col-groups:has(.none) {
      display: none;
    }
    .row-signal {
      display: inline;
    }
    .product-list :global(.filter-tag.row-rup) {
      margin-top: 0;
    }
    .row-purpose {
      display: inline;
    }
    .row-purpose + .row-purpose::before {
      content: '· ';
    }
    [data-label]::before {
      content: attr(data-label) ': ';
      font-weight: 600;
      color: var(--ink);
    }
    .product-list .product-row.selected {
      background: var(--highlight);
      border-color: var(--green);
    }
  }
  /* Group by: the current section's heading row sticks below the column headers; rows
     and the heading rows themselves scroll clear of what's stuck above them. */
  .group-row:not(.subgroup-row) td {
    position: sticky;
    top: calc(var(--tabs-h, 51px) + var(--head-h, 58px) + var(--list-head-h, 0px));
    z-index: 1;
  }
  .group-row {
    scroll-margin-top: var(--list-head-h, 0px);
  }
  .product-row :global(*) {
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
