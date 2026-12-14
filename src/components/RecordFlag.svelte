<script lang="ts">
  import type { Product } from '../lib/types';

  // 4a.5: records without EPA ingredients are flagged on the record itself (this replaced
  // the page-level "N records lack ingredients" notice).
  let { product }: { product: Product } = $props();
</script>

{#if product.ingredient_quality === 'missing'}
  <span class="record-flag" data-testid="record-flag">Ingredients missing</span>
{/if}

<style>
  .record-flag {
    display: inline-block;
    margin-top: 6px;
    padding: 2px 8px;
    border: 1px solid var(--color-caution-border);
    border-left-width: 4px;
    border-radius: var(--radius-sm);
    background: var(--color-caution-bg);
    color: var(--color-caution);
    font-size: 0.8125rem;
    font-weight: 600;
  }
</style>
