<script lang="ts">
  import { labelAccess, labelActionText } from '../lib/labels';
  import type { Product } from '../lib/types';
  import Icon from './Icon.svelte';

  // `compact`: shorter visible text for the List view.
  let { product, compact = false }: { product: Product; compact?: boolean } = $props();
  const access = $derived(labelAccess(product));
  const action = $derived(labelActionText(product, access, compact));
</script>

<a
  class="label-action"
  data-testid="label-action"
  data-label-link={product.id}
  href={action.href}
  target="_blank"
  rel="noopener noreferrer"
  aria-label={action.ariaLabel}
>
  <Icon name={access.pdf ? 'download' : 'search'} />{action.title}<span aria-hidden="true">↗</span>
</a>

<style>
  .label-action {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 9px 12px;
    border: 1px solid var(--color-brand-600);
    border-radius: var(--radius-md);
    color: var(--color-brand-700);
    background: var(--color-surface-raised);
    font-size: 0.875rem;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    line-height: 1.5;
    position: relative;
  }
  .label-action:hover {
    background: var(--color-brand-50);
  }
  @media print {
    .label-action {
      border: 0;
      padding: 0;
      min-height: 0;
      color: black;
    }
  }
</style>
