<script lang="ts">
  import type { Product } from '../lib/types';
  import Badge from './ui/Badge.svelte';

  // 4a.5: records without EPA ingredients are flagged on the record itself (this replaced
  // the page-level "N records lack ingredients" notice).
  let { product }: { product: Product } = $props();
</script>

{#if product.ingredient_quality === 'missing'}
  <Badge tone="caution" class="mt-1.5 border-l-4 py-0.5" data-testid="record-flag">
    Ingredients missing
  </Badge>
{/if}
