<script lang="ts">
  import { getApp } from '../lib/context';
  import { fmt, shortSite } from '../lib/format';
  import { labelAccess } from '../lib/labels';
  import {
    ingredientsEyebrow,
    moaGroups,
    quality,
    shownIngredientCount,
  } from '../lib/product-facts';
  import type { Product } from '../lib/types';
  import ExtLink from './ExtLink.svelte';
  import FilterTag from './FilterTag.svelte';
  import IngredientPill from './IngredientPill.svelte';
  import LabelAction from './LabelAction.svelte';
  import PurposeBadge from './PurposeBadge.svelte';
  import RecordFlag from './RecordFlag.svelte';
  import SafetyBadges from './SafetyBadges.svelte';
  import Card from './ui/Card.svelte';
  import { button, eyebrow, heading, nameLink, textLink } from './ui/variants';

  // `level`: the name's heading level (4 inside Group by sections; the element stays an
  // h3, aria-level says the level). Class `product`: ProductsTab's Group by sections give
  // its controls a scroll margin.
  let { product: p, level = 3 }: { product: Product; level?: number } = $props();
  const app = getApp();
  const reference = $derived(app.catalog.ingredient_reference);
  const selected = $derived(app.selected.includes(p.id));
  const shown = $derived(shownIngredientCount(p.ingredients.length));
  /** FRAC / IRAC codes, only when the ingredients have reviewed assignments. */
  const groups = $derived(
    (['frac', 'irac'] as const)
      .map((field) => ({
        field,
        scheme: field.toUpperCase(),
        codes: moaGroups(reference, p, field),
      }))
      .filter((g) => g.codes.length),
  );

  function onCompareChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (!app.setComparison(p.id, input.checked)) input.checked = app.selected.includes(p.id);
  }
</script>

<!-- In a Group by section, focused controls scroll clear of its stuck heading
     (--group-head-h, published on the section by GroupHeading). -->
<Card
  as="article"
  raised
  {selected}
  class="mb-3.5 overflow-hidden transition-[border-color,box-shadow] **:scroll-mt-(--group-head-h,1rem) motion-safe:hover:shadow-card-hover print:mb-2 print:break-inside-avoid print:shadow-none {selected
    ? 'forced-colors:border-3 forced-colors:border-[Highlight]'
    : ''}"
  data-testid="product-card"
>
  <div
    class="flex flex-wrap justify-between gap-3 px-5 pt-4 pb-1.5 print:gap-2 print:px-3 print:pt-2 print:pb-1 phone:px-4 phone:pt-3.5"
  >
    <div class="min-w-0 flex-[1_1_320px] tablet:basis-full">
      <h3
        class={heading({ level: 'section', class: 'm-0 wrap-anywhere print:text-base' })}
        aria-level={level === 3 ? undefined : level}
      >
        <button
          class={nameLink({ class: 'min-h-11 print:min-h-0' })}
          data-testid="product-name"
          aria-haspopup="dialog"
          data-detail={p.id}
          onclick={() => app.openDialog({ kind: 'product', id: p.id })}
        >
          {p.name}
        </button>
      </h3>
      <div class="mt-0.75 text-xs/[1.65] text-ink-muted">
        <FilterTag
          field="manufacturer"
          values={[p.registrant]}
          label={p.registrant}
          variant="subtle"
        >
          {p.registrant}
        </FilterTag>
        <span aria-hidden="true">·</span> EPA {p.registration_number}
      </div>
      <RecordFlag product={p} />
    </div>
    <div class="flex min-w-0 flex-[0_1_auto] flex-wrap items-start gap-1.5">
      {#each p.purposes as purpose, i (i)}{i ? ' ' : ''}<PurposeBadge {purpose} filter />{/each}
    </div>
  </div>
  <div
    class="grid grid-cols-[minmax(0,1.25fr)_minmax(180px,1fr)] gap-4 px-5 pb-2.5 *:min-w-0 print:gap-3 print:px-3 print:pb-1 phone:px-4 phone:pb-2 tablet:grid-cols-1"
  >
    <div>
      <div class={eyebrow({ class: 'my-1' })}>{ingredientsEyebrow(p)}</div>
      <div class="flex flex-wrap gap-1.75">
        {#each p.ingredients.slice(0, shown) as a, i (i)}
          <IngredientPill ingredient={a} />
        {:else}
          <span class="small muted">Not available in source entry</span>
        {/each}
        {#if p.ingredients.length > shown}<button
            class={textLink({ class: 'min-h-8 py-0.5 text-sm font-semibold' })}
            aria-haspopup="dialog"
            data-detail={p.id}
            onclick={() => app.openDialog({ kind: 'product', id: p.id })}
          >
            +{p.ingredients.length - shown} more<span class="sr-only">
              ingredients of {p.name} (all {p.ingredients.length})
            </span>
          </button>{/if}
      </div>
    </div>
    <div>
      <div class={eyebrow({ class: 'my-1' })}>Matching crop sites</div>
      <div class="text-sm/[1.75] text-ink-soft" data-testid="crop-sites">
        {#each p.sites as site (site)}<span class="crop-site">
            <FilterTag field="sites" values={[site]} label={shortSite(site)} variant="subtle">
              {shortSite(site)}
            </FilterTag>
          </span>{/each}
      </div>
    </div>
  </div>
  <div
    class="mx-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-2.5 text-xs/[1.65] print:mx-3 print:py-1 phone:mx-4"
  >
    <SafetyBadges product={p} filter />{#if groups.length}<span
        class="font-semibold text-ink-soft"
        data-testid="resistance-groups"
      >
        {#each groups as g, gi (g.field)}{gi ? ' · ' : ''}{g.scheme}
          {#each g.codes as code, ci (code)}<span class="whitespace-nowrap">
              <FilterTag field={g.field} values={[code]} label="{g.scheme} {code}" variant="subtle">
                {code}
              </FilterTag>{ci < g.codes.length - 1 ? ',' : ''}
            </span>{ci < g.codes.length - 1 ? ' ' : ''}{/each}{/each}
      </span>{/if}
  </div>
  <div
    class="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-5 pb-3 print:px-3 print:pb-1.5 phone:px-4 phone:pb-2.5"
  >
    <LabelAction
      product={p}
      class="phone:w-full"
    />{#each labelAccess(p).supplemental as s (s.url)}<span
        class="text-xs"
        data-testid="supplemental-label"
      >
        <ExtLink url={s.url} text={'Supplemental labeling · ' + fmt(s.date)} />
      </span>{/each}
  </div>
  <div
    class="flex flex-wrap items-center justify-between gap-3.5 border-t border-line-subtle bg-surface-tint px-5 py-1.5 text-xs/[1.6] text-ink-muted print:px-3 print:py-1 phone:gap-2 phone:px-4"
  >
    <span class="max-w-full flex-[1_1_220px] phone:basis-full">
      {quality(p)} · EPA status date {fmt(p.status_date)}
    </span><label
      class={button({
        size: 'sm',
        class: [
          'shrink-0 cursor-pointer gap-2.5 py-2 print:hidden forced-colors:border-[CanvasText] phone:mt-1 phone:w-full',
          selected && 'border-brand-600 bg-brand-100 not-disabled:hover:bg-brand-200',
        ],
      })}
    >
      <input
        class="m-0 size-5.5 shrink-0 accent-brand-600"
        type="checkbox"
        data-select={p.id}
        checked={selected}
        aria-label="Compare {p.name}, EPA {p.registration_number}"
        onchange={onCompareChange}
      />Compare
    </label>
  </div>
</Card>

<style>
  /* Crop sites run as text, separated by a dot. */
  .crop-site + .crop-site::before {
    content: ' · ';
    color: var(--color-ink-muted);
  }
</style>
