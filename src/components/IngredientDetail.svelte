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
  import Badge from './ui/Badge.svelte';
  import Button from './ui/Button.svelte';
  import { heading, textLink } from './ui/variants';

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

<div class="flex flex-wrap items-center gap-2" data-testid="ingredient-tags">
  {#each ingredientPurposes(a) as purpose (purpose)}<PurposeBadge {purpose} />{/each}<Badge
    tone="green"
  >
    {a.group}
  </Badge>{#if entry}<Badge tone="info">
      {entry.type}
    </Badge>{/if}
</div>
{#if epaName}<p class="wrap-anywhere"><strong>EPA name:</strong> {epaName}</p>{/if}
<h3 class={heading({ level: 'section', class: 'mt-6 mb-3' })}>{a.classification}</h3>
<p>{a.explanation}</p>
{#if entry}<p class="small">
    <strong>Type: {entry.type}.</strong>
    <span class="muted">{typeBasisText(entry.typeBasis)}.</span>
  </p>{/if}
<p class="small muted">
  Mode-of-action groups are not efficacy ratings. Ingredient lists may be incomplete where flagged.
</p>
<div class="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
  <h3 class={heading({ level: 'section', class: 'm-0' })}>
    Listed in {ps.length} catalog product{s(ps.length)}
  </h3>
  {#if ps.length}<Button
      variant="solid"
      size="sm"
      id="show-ingredient-products"
      onclick={() => app.showIngredientProducts(a.name)}
    >
      Show {ps.length === 1 ? 'it' : `all ${ps.length}`} in Explore products →
    </Button>{/if}
</div>
{#if ps.length}
  <ul class="mt-3 mb-4 list-none border-t border-line p-0">
    {#each ps as p (p.id)}
      <li class="flex flex-col border-b border-line py-2">
        <button
          class={textLink({ class: 'min-h-7 self-start font-bold' })}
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
