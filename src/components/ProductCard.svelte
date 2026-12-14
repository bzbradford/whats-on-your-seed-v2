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

  // `level`: the name's heading level (4 inside Group by sections; the element stays an
  // h3 for the card styles, aria-level says the level).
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

<article class="product {selected ? 'selected' : ''}" data-testid="product-card">
  <div class="product-top">
    <div>
      <h3 aria-level={level === 3 ? undefined : level}>
        <button
          class="product-name"
          data-testid="product-name"
          aria-haspopup="dialog"
          data-detail={p.id}
          onclick={() => app.openDialog({ kind: 'product', id: p.id })}
        >
          {p.name}
        </button>
      </h3>
      <div class="product-sub">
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
    <div class="chips">
      {#each p.purposes as purpose, i (i)}{i ? ' ' : ''}<PurposeBadge {purpose} filter />{/each}
    </div>
  </div>
  <div class="product-main">
    <div>
      <div class="eyebrow">{ingredientsEyebrow(p)}</div>
      <div class="ingredients">
        {#each p.ingredients.slice(0, shown) as a, i (i)}
          <IngredientPill ingredient={a} />
        {:else}
          <span class="small muted">Not available in source entry</span>
        {/each}
        {#if p.ingredients.length > shown}<button
            class="more-ingredients"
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
      <div class="eyebrow">Matching crop sites</div>
      <div class="crop-text" data-testid="crop-sites">
        {#each p.sites as site (site)}<span class="crop-site">
            <FilterTag field="sites" values={[site]} label={shortSite(site)} variant="subtle">
              {shortSite(site)}
            </FilterTag>
          </span>{/each}
      </div>
    </div>
  </div>
  <div class="safety-strip">
    <SafetyBadges product={p} filter />{#if groups.length}<span
        class="groups"
        data-testid="resistance-groups"
      >
        {#each groups as g, gi (g.field)}{gi ? ' · ' : ''}{g.scheme}
          {#each g.codes as code, ci (code)}<span class="tag-item">
              <FilterTag field={g.field} values={[code]} label="{g.scheme} {code}" variant="subtle">
                {code}
              </FilterTag>{ci < g.codes.length - 1 ? ',' : ''}
            </span>{ci < g.codes.length - 1 ? ' ' : ''}{/each}{/each}
      </span>{/if}
  </div>
  <div class="product-labels">
    <LabelAction product={p} />{#each labelAccess(p).supplemental as s (s.url)}<span
        class="label-supplemental"
        data-testid="supplemental-label"
      >
        <ExtLink url={s.url} text={'Supplemental labeling · ' + fmt(s.date)} />
      </span>{/each}
  </div>
  <div class="product-bottom">
    <span class="muted">{quality(p)} · EPA status date {fmt(p.status_date)}</span><label
      class="comparecheck"
    >
      <input
        type="checkbox"
        data-select={p.id}
        checked={selected}
        aria-label="Compare {p.name}, EPA {p.registration_number}"
        onchange={onCompareChange}
      />Compare
    </label>
  </div>
</article>

<style>
  /* ---- The Oct 19 product card. */
  .product {
    background: var(--color-surface-raised);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    margin-bottom: 12px;
    overflow: hidden;
    transition: box-shadow var(--default-transition-duration)
      var(--default-transition-timing-function);
  }
  .product:hover {
    box-shadow: var(--shadow-card);
  }
  .product.selected {
    border-color: var(--color-control-hover);
    box-shadow: 0 0 0 1px var(--color-control-hover);
  }
  .product-top {
    display: flex;
    padding: 18px 20px 12px;
    justify-content: space-between;
    gap: 18px;
  }
  .product h3 {
    margin: 0;
    font: 700 23px/1.25 var(--font-heading);
    color: var(--color-brand-600);
    overflow-wrap: anywhere;
  }
  .product-name {
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    font: inherit;
    letter-spacing: inherit;
  }
  .product-name:hover:not(:disabled) {
    background: none;
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .product-sub {
    font-size: 12px;
    color: var(--color-ink-muted);
    margin-top: 4px;
  }
  .product-main {
    padding: 0 20px 15px;
    display: grid;
    grid-template-columns: 1fr 180px;
    gap: 20px;
  }
  .eyebrow {
    font-size: 10px;
    letter-spacing: 0.8px;
    font-weight: 650;
    color: var(--color-ink-muted);
    text-transform: uppercase;
    margin: 7px 0;
  }
  .ingredients {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .crop-text {
    font-size: 12px;
  }
  .product-bottom {
    border-top: 1px solid var(--color-line-subtle);
    padding: 10px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: var(--color-ink-muted);
    background: var(--color-surface-soft);
  }
  .comparecheck {
    display: flex;
    gap: 7px;
    align-items: center;
    font-size: 12px;
    white-space: nowrap;
    cursor: pointer;
  }
  .comparecheck input {
    accent-color: var(--color-brand-600);
    width: 16px;
    height: 16px;
  }
  @media (max-width: 1000px) {
    .product-main {
      grid-template-columns: 1fr;
    }
    .product-main > div:last-child {
      display: none;
    }
    .product-top {
      gap: 10px;
    }
    .product-top > .chips {
      display: none;
    }
  }
  @media (max-width: 700px) {
    .product h3 {
      font-size: 22px;
    }
    .product-top {
      padding: 16px 15px 10px;
    }
    .product-main {
      padding: 0 15px 13px;
    }
    .product-bottom {
      padding: 10px 15px;
    }
    .product-bottom > .muted {
      max-width: 58%;
    }
  }
  .safety-strip {
    padding: 0 20px 16px;
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    align-items: center;
    font-size: 12px;
  }
  @media (max-width: 700px) {
    .safety-strip {
      padding-left: 15px;
      padding-right: 15px;
    }
  }
  .product-sub,
  .crop-text,
  .product-bottom,
  .comparecheck,
  .safety-strip {
    font-size: 0.875rem;
  }
  .eyebrow {
    font-size: 0.8125rem;
    letter-spacing: 0.04em;
  }
  .product-top > *,
  .product-main > * {
    min-width: 0;
  }
  .product-top {
    flex-wrap: wrap;
  }
  .product-top > .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .product-main {
    grid-template-columns: minmax(0, 1fr) minmax(140px, 180px);
  }
  .product-main > div:last-child {
    display: block;
  }
  .product-name {
    color: var(--color-brand-600);
    min-height: 44px;
  }
  .product-bottom {
    flex-wrap: wrap;
  }
  .product-bottom > .muted {
    max-width: 100%;
    flex: 1 1 220px;
  }
  .comparecheck {
    min-height: 44px;
    cursor: pointer;
  }
  .comparecheck input {
    width: 22px;
    height: 22px;
    margin: 0;
    flex-shrink: 0;
  }
  .comparecheck {
    gap: 10px;
    padding: 6px 2px;
    white-space: normal;
  }
  @media (max-width: 1000px) {
    .product-main {
      grid-template-columns: minmax(0, 1fr);
    }
    .product-top > .chips {
      display: flex;
    }
    .product-main > div:last-child {
      display: block;
    }
  }
  @media (max-width: 700px) {
    .product-bottom > .muted {
      max-width: 100%;
    }
  }
  @media (forced-colors: active) {
    .product.selected {
      border: 3px solid Highlight;
    }
  }
  @media screen {
    .product {
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-line-strong);
      margin-bottom: 18px;
      box-shadow: var(--shadow-card);
    }
    .product.selected {
      border-color: var(--color-brand-600);
      box-shadow: 0 0 0 1px var(--color-brand-600);
    }
    .product-top {
      padding: 22px 24px 14px;
      gap: 12px;
    }
    .product-top > div:first-child {
      flex: 1 1 320px;
    }
    .product-top > .chips {
      align-items: flex-start;
      gap: 6px;
      flex: 0 1 auto;
    }
    .product h3 {
      font-size: 1.75rem;
      line-height: 1.16;
    }
    .product-name {
      color: var(--color-brand-700);
      line-height: 1.2;
      min-height: 44px;
    }
    .product-sub {
      font-size: 0.8125rem;
      line-height: 1.65;
      margin-top: 3px;
    }
    .product-main {
      padding: 0 24px 20px;
      grid-template-columns: minmax(0, 1.25fr) minmax(180px, 1fr);
      gap: 24px;
    }
    .eyebrow {
      font-size: 0.6875rem;
      letter-spacing: 0.09em;
      font-weight: 700;
      margin: 8px 0;
      color: var(--color-ink-muted);
    }
    .ingredients {
      gap: 7px;
    }
    .crop-text {
      font-size: 0.875rem;
      line-height: 1.75;
      color: var(--color-ink-soft);
    }
    .crop-site {
      display: inline;
    }
    .crop-site + .crop-site::before {
      content: ' · ';
      color: var(--color-ink-muted);
    }
    .safety-strip {
      margin: 0 24px;
      padding: 14px 0 16px;
      border-top: 1px solid var(--color-line-subtle);
      font-size: 0.8125rem;
      gap: 8px 12px;
      line-height: 1.65;
    }
    .product-bottom {
      padding: 12px 24px;
      gap: 14px;
      background: var(--color-surface-tint);
      border-top: 1px solid var(--color-line-subtle);
      font-size: 0.8125rem;
      line-height: 1.6;
    }
    .comparecheck {
      border: 1px solid var(--color-control);
      background: var(--color-surface-raised);
      border-radius: var(--radius-md);
      padding: 8px 12px;
      color: var(--color-brand-700);
      font-weight: 600;
      font-size: 0.875rem;
      flex-shrink: 0;
    }
    .selected .comparecheck {
      background: var(--color-brand-100);
      border-color: var(--color-brand-600);
    }
    @media (prefers-reduced-motion: no-preference) {
      .product {
        transition:
          background-color var(--default-transition-duration)
            var(--default-transition-timing-function),
          border-color var(--default-transition-duration) var(--default-transition-timing-function),
          box-shadow var(--default-transition-duration) var(--default-transition-timing-function);
      }
      .product:hover {
        box-shadow: var(--shadow-card-hover);
      }
      .product.selected:hover {
        box-shadow:
          0 0 0 1px var(--color-brand-600),
          var(--shadow-card-hover);
      }
    }
    @media (max-width: 1100px) {
      .product-main {
        grid-template-columns: minmax(0, 1fr);
      }
      .product-top > div:first-child {
        flex-basis: 100%;
      }
      .product-top {
        padding: 20px 20px 12px;
      }
      .product-main {
        padding-inline: 20px;
        gap: 10px;
      }
      .safety-strip {
        margin-inline: 20px;
      }
      .product-bottom {
        padding-inline: 20px;
      }
    }
    @media (max-width: 700px) {
      .product {
        margin-bottom: 16px;
      }
      .product-top {
        padding: 18px 18px 10px;
      }
      .product h3 {
        font-size: 1.6rem;
      }
      .product-sub {
        font-size: 0.8125rem;
      }
      .product-top > .chips {
        flex-basis: 100%;
      }
      .product-main {
        padding: 0 18px 16px;
        gap: 9px;
      }
      .safety-strip {
        margin-inline: 18px;
        padding-block: 14px;
      }
      .product-bottom {
        padding: 12px 18px;
        gap: 8px;
      }
      .product-bottom > .muted {
        flex-basis: 100%;
      }
      .comparecheck {
        margin-top: 4px;
        width: 100%;
        justify-content: center;
      }
    }
    @media (forced-colors: active) {
      .product.selected {
        border: 3px solid Highlight;
      }
      .comparecheck {
        border: 1px solid CanvasText;
      }
    }
  }
  .product-labels {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    padding: 0 24px 18px;
  }
  @media (max-width: 700px) {
    .product-labels {
      padding: 0 18px 16px;
    }
    .product-labels :global(.label-action) {
      width: 100%;
    }
  }
  /*
   * Slimmed card (4a.2): tighter spacing, no repeated label explanation (it is once above
   * the results), FRAC/IRAC only when assigned, coverage detail in the dialog.
   */
  .product {
    margin-bottom: 14px;
  }
  .product .product-top {
    padding: 16px 20px 6px;
  }
  .product :global(h3) {
    font-size: 1.5rem;
  }
  .product .product-main {
    padding: 0 20px 10px;
    gap: 16px;
  }
  .product .product-main :global(.eyebrow) {
    margin: 4px 0;
  }
  .product .safety-strip {
    margin: 0 20px;
    padding: 10px 0;
    gap: 6px 12px;
  }
  .product .product-labels {
    padding: 0 20px 12px;
    gap: 6px 14px;
  }
  .product .product-bottom {
    padding: 6px 20px;
  }
  /* A tag keeps its comma: lines break between tags, never before a comma. */
  .tag-item {
    white-space: nowrap;
  }
  .groups {
    font-weight: 600;
    color: var(--color-ink-soft);
  }
  .label-supplemental {
    font-size: 0.8125rem;
  }
  @media screen and (max-width: 700px) {
    .product .product-top {
      padding: 14px 16px 6px;
    }
    .product .product-main {
      padding: 0 16px 8px;
    }
    .product .safety-strip {
      margin: 0 16px;
    }
    .product .product-labels {
      padding: 0 16px 10px;
    }
    .product .product-bottom {
      padding: 6px 16px;
    }
  }
  .more-ingredients {
    min-height: 32px;
    padding: 2px 0;
    border: 0;
    background: none;
    color: var(--color-brand-700);
    font-size: 0.875rem;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .more-ingredients:hover:not(:disabled) {
    background: none;
  }
</style>
