<script lang="ts">
  import { getApp } from '../lib/context';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { purposeIcon, ref } from '../lib/product-facts';
  import Icon from './Icon.svelte';

  // An active ingredient of a product (cards, matrix cells): the icon of its reviewed
  // purpose, its short name (the full EPA name as the title when they differ) and its
  // percentage; opens the ingredient dialog. The legacy `.ingredient-pill` look;
  // `compact` is the matrix's shorter pill.
  let {
    ingredient,
    compact = false,
  }: {
    /** A product's ingredient (with its percentage) or a matrix cell's (without). */
    ingredient: { name: string; percent?: number | null };
    compact?: boolean;
  } = $props();
  const app = getApp();
  const short = $derived(shortIngredientName(ingredient.name));
</script>

<button
  class="ingredient-pill"
  class:compact
  aria-haspopup="dialog"
  data-ingredient={ingredient.name}
  title={short === ingredient.name ? undefined : ingredient.name}
  onclick={() => app.openDialog({ kind: 'ingredient', name: ingredient.name })}
>
  <Icon
    name={purposeIcon(ref(app.catalog.ingredient_reference || {}, ingredient).purpose)}
  />{short}{#if ingredient.percent != null}<span class="pct">{ingredient.percent}%</span>{/if}
</button>

<style>
  .ingredient-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .ingredient-pill.compact {
    min-height: 34px;
    padding: 4px 9px;
  }
  .ingredient-pill :global(.icon) {
    flex: none;
    width: 14px;
    height: 14px;
  }
</style>
