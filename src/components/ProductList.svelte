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
  import { nameLink } from './ui/variants';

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

  // Column widths go on the header cells (the table's layout is fixed).
  const COLUMNS: { key: SortColumn | null; label: string; className: string; tip?: string }[] = [
    { key: 'name', label: 'Product', className: 'w-[20%]' },
    { key: 'ingredient', label: 'Active ingredients', className: 'w-[23%]' },
    { key: 'purpose', label: 'Purpose', className: 'w-[11%] wrap-normal' },
    {
      key: 'signal',
      label: 'Signal / RUP',
      className: 'w-[9%]',
      tip: 'EPA signal word (DANGER, WARNING, CAUTION, none reported, or not supplied) and whether EPA flags the product as a restricted-use pesticide (RUP).',
    },
    {
      key: null,
      label: 'FRAC / IRAC',
      className: 'w-[8%]',
      tip: 'Fungicide (FRAC) and insecticide (IRAC) resistance-group codes of the ingredients, where reviewed. Groups describe mode of action, not efficacy.',
    },
    { key: null, label: 'Crops', className: 'w-[10%]' },
    { key: null, label: 'Label', className: 'w-[11%]' },
    { key: null, label: 'Compare', className: 'w-[8%] wrap-normal' },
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

  const SIGNAL_COLOUR = { danger: 'text-danger', warning: 'text-caution', '': '' } as const;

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
    class={['list-row', selected && 'selected']}
    data-testid="product-row"
    onclick={(e) => onRowClick(e, p)}
  >
    <th scope="row">
      <button
        class={nameLink({ class: 'block font-heading text-lg/tight font-bold text-brand-700' })}
        data-testid="product-name"
        aria-haspopup="dialog"
        data-detail={p.id}
        onclick={() => app.openDialog({ kind: 'product', id: p.id })}
      >
        {p.name}
      </button>
      <span class="mt-0.5 block text-xs text-ink-muted">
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
    <td data-testid="ingredients">
      {#each p.ingredients.slice(0, shown(p)) as a, i (i)}
        <span class="flex items-baseline gap-1.5">
          <span class="line-clamp-2 min-w-0" title={a.name}>
            {shortIngredientName(a.name)}
          </span>{#if a.percent != null}<span class="flex-none font-bold whitespace-nowrap">
              {a.percent}%
            </span>{/if}
        </span>
      {:else}
        <span class="text-ink-muted">Not in source entry</span>
      {/each}
      {#if p.ingredients.length > shown(p)}<span class="block text-xs text-ink-muted">
          +{p.ingredients.length - shown(p)} more
        </span>{/if}
    </td>
    <td
      class="wrap-normal phone:flex phone:flex-wrap phone:items-center phone:gap-x-2 phone:gap-y-1"
    >
      {#each p.purposes as purpose (purpose)}<span
          class="row-purpose block phone:inline"
          data-testid="purpose"
        >
          <FilterTag field="purpose" values={[purpose]} label={purpose} variant="subtle">
            {#each purpose.split('/') as part, k (k)}{#if k}/<wbr />{/if}{part}{/each}
          </FilterTag>
        </span>{/each}
    </td>
    <td class="phone:flex phone:flex-wrap phone:items-center phone:gap-x-2 phone:gap-y-1">
      <span
        class={['block font-semibold phone:inline', SIGNAL_COLOUR[signalClass(p)]]}
        data-testid="signal-word"
      >
        <FilterTag field="signal" values={[signalKey(p)]} label={signalText(p)} variant="subtle">
          {signalText(p)}
        </FilterTag>
      </span>
      {#if p.safety?.restricted_use === true}<FilterTag
          field="rup"
          values={['yes']}
          label="Restricted use"
          tone="caution"
          size="sm"
          class="mt-1 phone:mt-0"
        >
          Restricted use
        </FilterTag>{/if}
    </td>
    <td class={['text-ink-soft', !g.length && 'phone:hidden']} data-label="FRAC/IRAC">
      {#each g as group, gi (group.field)}{gi ? ' · ' : ''}{group.scheme}
        {#each group.codes as code, ci (code)}<span class="whitespace-nowrap">
            <FilterTag
              field={group.field}
              values={[code]}
              label="{group.scheme} {code}"
              variant="subtle"
            >
              {code}
            </FilterTag>{ci < group.codes.length - 1 ? ',' : ''}
          </span>{ci < group.codes.length - 1 ? ' ' : ''}{/each}{:else}<span
          class="text-ink-muted"
          aria-label="None assigned"
        >
          —
        </span>{/each}
    </td>
    <td
      class="text-ink-soft"
      data-testid="crops"
      data-label="Crops"
      title={p.sites.map(shortSite).join('; ')}
    >
      {#each cropFamilies(p.sites) as family, fi (family)}<span class="whitespace-nowrap">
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
          class="mt-1 block text-xs"
          data-testid="supplemental-label"
        >
          <ExtLink url={s.url} text={'Supplemental · ' + fmt(s.date)} />
        </span>{/each}
    </td>
    <td class="phone:col-start-2 phone:row-start-1">
      <label
        class="inline-flex min-h-11 cursor-pointer flex-col items-center gap-0.5 text-xs text-brand-700"
      >
        <input
          class="m-0 size-5 accent-brand-600"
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
  <table class="list-table" data-testid="product-list" bind:this={table}>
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
  /* LabelAction (compact) as a plain link in its cell. */
  .col-label :global(.label-action) {
    display: inline;
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    font-size: 0.875rem;
    line-height: 1.5;
  }
  .col-label :global(.label-action .icon) {
    width: 14px;
    height: 14px;
    margin-right: 4px;
  }
  /* Phones: the purposes run on one line, separated by a dot. */
  @media screen and (max-width: 700px) {
    .row-purpose + .row-purpose::before {
      content: '· ';
    }
  }
</style>
