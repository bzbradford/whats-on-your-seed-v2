<script lang="ts">
  import { getApp } from '../lib/context';
  import { s } from '../lib/format';
  import {
    ingredientValuesChosen,
    type IngredientFilter,
    type IngredientRow,
  } from '../lib/ingredients';
  import { purposeIcon } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';
  import Icon from './Icon.svelte';

  // An ingredient card (Oct 19 layout: group chip, name, purpose, classification,
  // explanation, products). Its group chip, purpose badge and classification are tags
  // that toggle the guide's filters, like the tags on Explore's product cards.
  let { row }: { row: IngredientRow } = $props();
  const app = getApp();
  const a = $derived(row.info);

  /** The group chip's filter: the FRAC or IRAC code, or "awaiting review" when unclassified. */
  const groupFilter = $derived<{ field: IngredientFilter; value: string } | null>(
    a.frac_code
      ? { field: 'frac', value: a.frac_code }
      : a.irac_code
        ? { field: 'irac', value: a.irac_code }
        : row.reviewed
          ? null
          : { field: 'review', value: 'awaiting' },
  );

  const on = (field: IngredientFilter, value: string) =>
    ingredientValuesChosen(app.ingredientFilters, field, [value]);
  const toggle = (field: IngredientFilter, value: string) =>
    app.toggleIngredientFilter(field, [value]);

  function showProducts() {
    const f = app.ingredientFilters;
    void app.showIngredientProducts(a.name, { sites: [...f.sites], technology: [...f.technology] });
  }
</script>

<article class="ingredient-card">
  {#if groupFilter}
    {@const g = groupFilter}
    <FilterTag
      class="chip"
      label={a.group}
      pressed={on(g.field, g.value)}
      ontoggle={() => toggle(g.field, g.value)}
    >
      {a.group}
    </FilterTag>
  {:else}
    <span class="chip">{a.group}</span>
  {/if}
  <h3>{a.name}</h3>
  <FilterTag
    class="purpose-badge"
    label={a.purpose}
    pressed={on('purpose', a.purpose)}
    ontoggle={() => toggle('purpose', a.purpose)}
  >
    <Icon name={purposeIcon(a.purpose)} />{a.purpose}
  </FilterTag>
  <p class="classification">
    {#if row.reviewed}<FilterTag
        variant="text"
        label={a.classification}
        pressed={on('chemistry', a.classification)}
        ontoggle={() => toggle('chemistry', a.classification)}
      >
        {a.classification}
      </FilterTag>{:else}{a.classification}{/if}
  </p>
  <p>{a.explanation}</p>
  <footer>
    <button
      class="quiet small ingredient-products"
      data-show-products={a.name}
      onclick={showProducts}
    >
      {row.shown} product{s(row.shown)}<span class="sr-only">
        with {a.name}{app.ingredientResult.narrowed
          ? ' for the chosen crops and technologies'
          : ''}: show in Explore products
      </span>
    </button><button
      class="quiet small"
      data-ingredient={a.name}
      aria-haspopup="dialog"
      aria-label="Explore {a.name}"
      onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
    >
      Explore →
    </button>
  </footer>
</article>

<style>
  /* The tags keep the Oct 19 chip and badge looks (FilterTag adds hover and pressed). */
  .ingredient-card :global(.filter-tag.chip) {
    font-size: 0.875rem;
    font-weight: 400;
    border-radius: 30px;
    padding: 4px 9px;
  }
  .classification :global(.filter-tag.text) {
    font-weight: 600;
    text-align: left;
  }
</style>
