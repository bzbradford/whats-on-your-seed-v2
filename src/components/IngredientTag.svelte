<script lang="ts">
  import type { ComponentProps, Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import type { IngredientFilter } from '../lib/ingredients';
  import FilterTag from './FilterTag.svelte';

  // A FilterTag for the Ingredient guide: toggles `value` in one of the guide's filters
  // (`app.ingredientFilters`) instead of Explore's. Read out as `value` unless `label` is given.
  let {
    field,
    value,
    label = value,
    children,
    ...look
  }: {
    field: IngredientFilter;
    value: string;
    label?: string;
    children: Snippet;
  } & Pick<ComponentProps<typeof FilterTag>, 'variant' | 'tone' | 'class'> = $props();
  const app = getApp();
</script>

<FilterTag
  {...look}
  {label}
  pressed={allChosen(app.ingredientFilters[field], [value])}
  ontoggle={() => app.toggleIngredientFilter(field, [value])}
>
  {@render children()}
</FilterTag>
