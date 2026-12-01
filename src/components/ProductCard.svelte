<script lang="ts">
  import { getApp } from '../lib/context';
  import { fmt, shortSite } from '../lib/format';
  import { labelAccess } from '../lib/labels';
  import {
    ingredientsEyebrow,
    moaGroups,
    purposeIcon,
    quality,
    ref,
    shownIngredientCount,
  } from '../lib/product-facts';
  import { shortIngredientName } from '../lib/ingredient-names';
  import type { Product } from '../lib/types';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';
  import FilterTag from './FilterTag.svelte';
  import LabelAction from './LabelAction.svelte';
  import PurposeBadge from './PurposeBadge.svelte';
  import RecordFlag from './RecordFlag.svelte';
  import SafetyBadges from './SafetyBadges.svelte';

  // `level`: the name's heading level (4 inside Group by sections; the element stays an
  // h3 for the legacy styles, aria-level says the level).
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

<article class="product {selected ? 'selected' : ''}">
  <div class="product-top">
    <div>
      <h3 aria-level={level === 3 ? undefined : level}>
        <button
          class="product-name"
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
          {@const short = shortIngredientName(a.name)}
          <button
            class="ingredient-pill"
            aria-haspopup="dialog"
            data-ingredient={a.name}
            title={short === a.name ? undefined : a.name}
            onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
          >
            <Icon
              name={purposeIcon(ref(reference, a).purpose)}
            />{short}{#if a.percent != null}<span class="pct">{a.percent}%</span>{/if}
          </button>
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
      <div class="crop-text">
        {#each p.sites as site (site)}<span class="crop-site">
            <FilterTag field="sites" values={[site]} label={shortSite(site)} variant="subtle">
              {shortSite(site)}
            </FilterTag>
          </span>{/each}
      </div>
    </div>
  </div>
  <div class="safety-strip">
    <SafetyBadges product={p} filter />{#if groups.length}<span class="groups">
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
      >
        <ExtLink url={s.url} text={'Supplemental labeling · ' + fmt(s.date)} />
      </span>{/each}
  </div>
  <div class="product-bottom">
    <span class="muted">{quality(p)} · Status {fmt(p.status_date)}</span><label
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
  /* Ingredient pills carry the icon of the ingredient's reviewed purpose. */
  .ingredient-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .ingredient-pill :global(.icon) {
    flex: none;
    width: 14px;
    height: 14px;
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
    color: var(--ink-soft);
  }
  .label-supplemental {
    font-size: 0.8125rem;
  }
  @media (max-width: 700px) {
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
    color: var(--green-dark);
    font-size: 0.875rem;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .more-ingredients:hover:not(:disabled) {
    background: none;
  }
</style>
