<script lang="ts">
  import { ToggleGroup } from 'bits-ui';
  import { getApp } from '../lib/context';
  import type { ProductView } from '../lib/preferences';

  // Card / List pill (Bits UI ToggleGroup, single choice: items are radios). Explore's by
  // default; the Ingredient guide passes its own `value` and `onchange`.
  let {
    value,
    onchange,
    label = 'Results view',
    class: className = '',
  }: {
    value?: ProductView;
    onchange?: (view: ProductView) => void;
    label?: string;
    /** A class on the root, so a toolbar can lay its controls out by name. */
    class?: string;
  } = $props();
  const app = getApp();
  const current = $derived(value ?? app.productView);
  const VIEWS: { value: ProductView; label: string }[] = [
    { value: 'cards', label: 'Cards' },
    { value: 'list', label: 'List' },
  ];
</script>

<span class="pill {className}">
  <ToggleGroup.Root
    type="single"
    class="view-toggle"
    aria-label={label}
    value={current}
    onValueChange={(next) => {
      // Clicking the active item would clear the choice; keep one view selected.
      if (next !== 'cards' && next !== 'list') return;
      if (onchange) onchange(next);
      else app.setProductView(next);
    }}
  >
    {#each VIEWS as v (v.value)}
      <ToggleGroup.Item value={v.value} class="view-toggle-item">{v.label}</ToggleGroup.Item>
    {/each}
  </ToggleGroup.Root>
</span>

<style>
  /* Segmented pill in the CPN greens. Bits renders the elements; reach them from .pill. */
  /* Height: --control-h (44px; 40px in a pinned bar), like the toolbar's other controls. */
  .pill :global(.view-toggle) {
    display: inline-flex;
    box-sizing: border-box;
    height: var(--control-h, 44px);
    padding: 3px;
    gap: 2px;
    border: 1px solid var(--color-control);
    border-radius: var(--radius-full);
    background: var(--color-surface-raised);
  }
  .pill :global(.view-toggle-item) {
    min-height: 0;
    height: 100%;
    padding: 4px 16px;
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-brand-700);
    font-size: 0.875rem;
    font-weight: 600;
  }
  /* Phones: narrower, to share a row with Filters and Download. */
  @media screen and (max-width: 700px) {
    .pill :global(.view-toggle-item) {
      padding-inline: 12px;
    }
  }
  .pill :global(.view-toggle-item:hover:not([data-state='on'])) {
    background: var(--color-brand-50);
  }
  .pill :global(.view-toggle-item[data-state='on']) {
    background: var(--color-brand-700);
    color: white;
  }
</style>
