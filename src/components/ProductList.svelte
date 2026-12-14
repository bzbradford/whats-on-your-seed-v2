<script lang="ts">
  import { getApp } from '../lib/context';
  import { SORTS, type SortColumn } from '../lib/filters';
  import { ariaSort, columnSort } from '../lib/sorts';
  import { rowClickOpens } from '../lib/page-dom';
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
  import SortHeader from './SortHeader.svelte';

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

  function onRowClick(event: MouseEvent, p: Product) {
    if (rowClickOpens(event)) app.openDialog({ kind: 'product', id: p.id });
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
  <tr
    class="list-row product-row"
    data-testid="product-row"
    class:selected
    onclick={(e) => onRowClick(e, p)}
  >
    <th scope="row" class="col-product">
      <button
        class="row-name"
        data-testid="product-name"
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
    <td class="col-ingredients" data-testid="ingredients">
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
      {#each p.purposes as purpose (purpose)}<span class="row-purpose" data-testid="purpose">
          <FilterTag field="purpose" values={[purpose]} label={purpose} variant="subtle">
            {#each purpose.split('/') as part, k (k)}{#if k}/<wbr />{/if}{part}{/each}
          </FilterTag>
        </span>{/each}
    </td>
    <td class="col-signal">
      <span class="row-signal {signalClass(p)}" data-testid="signal-word">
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
    <td
      class="col-crops"
      data-testid="crops"
      data-label="Crops"
      title={p.sites.map(shortSite).join('; ')}
    >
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
      {#each access.supplemental as s (s.url)}<span
          class="label-supplemental"
          data-testid="supplemental-label"
        >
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
  <table class="list-table product-list" data-testid="product-list" bind:this={table}>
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
              <SortHeader
                label={col.label}
                column={key}
                dir={ariaSort(SORTS, app.filters.sort, key)}
                tip={col.tip}
                onsort={() => (app.filters.sort = columnSort(SORTS, app.filters.sort, key))}
              />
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
        <tbody data-group={part.section.id}>
          <tr class="group-row" data-testid="group-row">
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
  .product-list thead th {
    white-space: normal;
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
  .row-name {
    display: block;
  }
  .row-sub {
    display: block;
    margin-top: 2px;
    font-size: 0.8125rem;
    color: var(--color-ink-muted);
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
    color: var(--color-ink-muted);
  }
  .product-list thead th.col-compare {
    overflow-wrap: normal;
  }
  .row-signal {
    display: block;
    font-weight: 600;
  }
  .row-signal.danger {
    color: var(--color-danger);
  }
  .row-signal.warning {
    color: var(--color-caution);
  }
  .product-list :global(.filter-tag.row-rup) {
    display: inline-block;
    margin-top: 4px;
    padding: 1px 6px;
    border: 1px solid var(--color-caution-border);
    border-radius: var(--radius-sm);
    background: var(--color-caution-bg);
    color: var(--color-caution);
    font-size: 0.75rem;
    font-weight: 600;
  }
  /* A tag keeps its comma: lines break between tags, never before a comma. */
  .tag-item {
    white-space: nowrap;
  }
  td.col-crops,
  td.col-groups {
    font-size: 0.8125rem;
    color: var(--color-ink-soft);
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
    color: var(--color-brand-700);
    cursor: pointer;
  }
  .row-compare input {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--color-brand-600);
  }

  /* Phones: the cards (list-table.css) put Compare at the top right. */
  @media screen and (max-width: 700px) {
    /* Full-width cells (outranks the column widths above). */
    .product-list th,
    .product-list td {
      width: auto;
    }
    .product-list .product-row {
      gap: 6px 12px;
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
    .product-list .product-row.selected {
      background: var(--color-brand-100);
      border-color: var(--color-brand-600);
    }
  }
</style>
