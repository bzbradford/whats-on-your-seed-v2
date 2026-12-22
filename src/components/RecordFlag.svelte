<script lang="ts">
  import type { Product } from '../lib/types';
  import Badge from './ui/Badge.svelte';

  // Flags a record that EPA lists without ingredients.
  let { product }: { product: Product } = $props();
</script>

{#if product.ingredient_quality === 'missing'}
  <Badge tone="caution" class="mt-1.5 border-l-4 py-0.5" data-testid="record-flag">
    Ingredients missing
  </Badge>
{/if}
