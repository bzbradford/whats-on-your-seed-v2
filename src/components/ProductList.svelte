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
    purposeParts,
    resistanceGroups,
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
  import ResistanceTags from './ResistanceTags.svelte';
  import SortHeader from './SortHeader.svelte';
  import { heading, nameLink } from './ui/variants';

  // List view: one dense row per product; compact cards up to 1100px (`data-cards`), where
  // the columns don't fit beside the filter sidebar (sort with the Sort menu there).
  // The product name button is the keyboard path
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
  const shown = (p: Product) => shownIngredientCount(p.ingredients.length, app.printing);

  // Column widths go on the header cells (the table's layout is fixed): each narrow column
  // fits its longest word ("Bacteriocide", "WARNING", "Cereal crops,"), and the ingredients
  // take what is left.
  const COLUMNS: { key: SortColumn | null; label: string; className?: string; tip?: string }[] = [
    { key: 'name', label: 'Product', className: 'w-[20%] laptop:w-[16%]' },
    { key: 'ingredient', label: 'Active ingredients' },
    { key: 'purpose', label: 'Purpose', className: 'w-24 laptop:w-22' },
    {
      key: 'signal',
      label: 'Signal / RUP',
      className: 'w-23 laptop:w-22.5',
      tip: 'EPA signal word (DANGER, WARNING, CAUTION, none reported, or not supplied) and whether EPA flags the product as a restricted-use pesticide (RUP).',
    },
    {
      key: null,
      label: 'FRAC / IRAC',
      className: 'w-16 laptop:w-14',
      tip: 'Fungicide (FRAC) and insecticide (IRAC) resistance-group codes of the ingredients, where reviewed. Groups describe mode of action, not efficacy.',
    },
    { key: null, label: 'Crops', className: 'w-26 laptop:w-24' },
    { key: null, label: 'Label', className: 'w-23' },
    { key: null, label: 'Compare', className: 'w-18 print:hidden' },
  ];
  /** The short facts' cells: smaller where the table is tightest. */
  const factClass = 'wrap-normal laptop:text-xs';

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
  {@const groups = resistanceGroups(reference, p)}
  <tr
    class={['list-row', selected && 'selected']}
    data-testid="product-row"
    onclick={(e) => onRowClick(e, p)}
  >
    <th scope="row">
      <button
        class={nameLink({ class: heading({ level: 'sub', class: 'block' }) })}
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
        <span class="flex items-baseline gap-x-1.5 laptop:flex-wrap">
          <span class="line-clamp-2 min-w-0 print:line-clamp-none" title={a.name}>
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
      class={[
        'cards:flex cards:flex-wrap cards:items-center cards:gap-x-2 cards:gap-y-1',
        factClass,
      ]}
    >
      {#each p.purposes as purpose (purpose)}<span
          class="block cards:inline cards:not-first:before:content-['·_']"
          data-testid="purpose"
        >
          <FilterTag
            field="purpose"
            values={purposeParts(purpose)}
            label={purpose}
            variant="subtle"
          >
            {#each purpose.split('/') as part, k (k)}{#if k}/<wbr />{/if}{part}{/each}
          </FilterTag>
        </span>{/each}
    </td>
    <td
      class={[
        'cards:flex cards:flex-wrap cards:items-center cards:gap-x-2 cards:gap-y-1',
        factClass,
      ]}
    >
      <span
        class={['block font-semibold cards:inline', SIGNAL_COLOUR[signalClass(p)]]}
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
          class="mt-1 cards:mt-0"
        >
          Restricted use
        </FilterTag>{/if}
    </td>
    <td
      class={['text-ink-soft', factClass, !groups.length && 'cards:hidden']}
      data-label="FRAC/IRAC"
    >
      {#if groups.length}<ResistanceTags {groups} />{:else}<span
          class="text-ink-muted"
          aria-hidden="true"
        >
          —
        </span><span class="sr-only">None assigned</span>{/if}
    </td>
    <td
      class={['text-ink-soft', factClass]}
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
    <td>
      <LabelAction product={p} compact />
      {#each access.supplemental as s (s.url)}<span
          class="mt-1 block text-xs"
          data-testid="supplemental-label"
        >
          <ExtLink url={s.url} text={'Supplemental · ' + fmt(s.date)} />
        </span>{/each}
    </td>
    <td class="print:hidden cards:col-[auto/-1] cards:row-start-1">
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
  <table class="list-table" data-cards="tablet" data-testid="product-list" bind:this={table}>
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
            <!-- Compare isn't printed: a wider span would add an empty column on paper. -->
            <td colspan={COLUMNS.length - (app.printing ? 1 : 0)}>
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
