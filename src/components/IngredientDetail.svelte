<script lang="ts">
  import { getApp } from '../lib/context';
  import { fmt, norm, s } from '../lib/format';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { findIngredientEntry, typeBasisText } from '../lib/ingredients';
  import { productsWithIngredient } from '../lib/ingredient-identity';
  import { ingredientPurposes, quality } from '../lib/product-facts';
  import type { IngredientReference } from '../lib/types';
  import ExtLink from './ExtLink.svelte';
  import PurposeBadge from './PurposeBadge.svelte';

  // The ingredient dialog: its tags (purposes, group, type), the full EPA name when the
  // title shows a short one, the classification with its explanation, and its products.
  let { a }: { a: IngredientReference } = $props();
  const app = getApp();
  const ps = $derived(productsWithIngredient(app.catalog.products, a.name));
  const entry = $derived(findIngredientEntry(app.ingredients, a.name));
  /** EPA's full name, when the title (the short name) reads differently. */
  const epaName = $derived.by(() => {
    const full = entry?.key ?? a.name;
    return norm(full) === norm(shortIngredientName(a.name)) ? null : full;
  });
</script>

<div class="ingredient-tags" data-testid="ingredient-tags">
  {#each ingredientPurposes(a) as purpose (purpose)}<PurposeBadge {purpose} />{/each}<span
    class="chip"
  >
    {a.group}
  </span>{#if entry}<span class="chip type-chip">
      {entry.type}
    </span>{/if}
</div>
{#if epaName}<p class="epa-name"><strong>EPA name:</strong> {epaName}</p>{/if}
<h3>{a.classification}</h3>
<p>{a.explanation}</p>
{#if entry}<p class="small">
    <strong>Type: {entry.type}.</strong>
    <span class="muted">{typeBasisText(entry.typeBasis)}.</span>
  </p>{/if}
<p class="small muted">
  Mode-of-action groups are not efficacy ratings. Ingredient lists may be incomplete where flagged.
</p>
<div class="products-head">
  <h3>Listed in {ps.length} catalog product{s(ps.length)}</h3>
  {#if ps.length}<button
      class="solid small"
      id="show-ingredient-products"
      onclick={() => app.showIngredientProducts(a.name)}
    >
      Show {ps.length === 1 ? 'it' : `all ${ps.length}`} in Explore products →
    </button>{/if}
</div>
{#if ps.length}
  <ul class="product-links">
    {#each ps as p (p.id)}
      <li>
        <button
          class="product-link"
          data-detail={p.id}
          aria-haspopup="dialog"
          onclick={() => app.openDialog({ kind: 'product', id: p.id })}
        >
          {p.name}
        </button>
        <span class="small muted">
          {p.registrant} · EPA {p.registration_number}{#if p.ingredient_quality !== 'verified'}
            · {quality(p)}{/if}
        </span>
      </li>
    {/each}
  </ul>
{/if}
{#if a.source_version}
  <p class="small muted">{a.source_version} · reviewed {fmt(a.reviewed_on)}</p>
{/if}
{#if a.source_url}<ExtLink url={a.source_url} text="Classification source" />{/if}

<style>
  /* Heading with the one action (filter the products list), then the products as links. */
  .products-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-top: 24px;
  }
  .products-head h3 {
    margin: 0;
  }
  .product-links {
    margin: 12px 0 16px;
    padding: 0;
    list-style: none;
    border-top: 1px solid var(--color-line);
  }
  .product-links li {
    display: flex;
    flex-direction: column;
    gap: 0;
    padding: 8px 0;
    border-bottom: 1px solid var(--color-line);
  }
  .product-link {
    align-self: flex-start;
    min-height: 28px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-brand-700);
    font-weight: 700;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .product-link:hover {
    background: var(--color-brand-50);
    color: var(--color-brand-600);
    text-decoration-thickness: 2px;
  }
  .epa-name {
    overflow-wrap: anywhere;
  }
  .type-chip {
    background: var(--color-info-bg);
    border-color: var(--color-info-line);
    color: var(--color-info);
  }
  /* The purpose badge and the group chip differ in size: centre them on one line. */
  .ingredient-tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
</style>
